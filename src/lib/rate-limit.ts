import crypto from "node:crypto";
import { headers } from "next/headers";

/**
 * Shared in-memory sliding-window rate limit and cooldown helpers.
 * Note: single-instance serverless runtimes enforce per-isolate limits cleanly
 * alongside Supabase auth rate limits and Postgres uniqueness guards.
 */

type RateLimitStore = {
  hits: Map<string, number[]>;
  cooldowns: Map<string, number>;
};

const globalRateStore = globalThis as unknown as {
  __petfebRateLimitStore?: RateLimitStore;
};

function getStore(): RateLimitStore {
  if (!globalRateStore.__petfebRateLimitStore) {
    globalRateStore.__petfebRateLimitStore = {
      hits: new Map<string, number[]>(),
      cooldowns: new Map<string, number>(),
    };
  }
  return globalRateStore.__petfebRateLimitStore;
}

export function clearRateLimitStateForTests(): void {
  const store = getStore();
  store.hits.clear();
  store.cooldowns.clear();
}

export function hashRateLimitIdentifier(raw: string): string {
  return crypto.createHash("sha256").update(raw.trim().toLowerCase()).digest("hex");
}

export async function resolveRequestIdentityKey(): Promise<string> {
  try {
    const h = await headers();
    const fwd = h.get("x-forwarded-for") || h.get("x-real-ip") || "unknown-ip";
    const ip = fwd.split(",")[0]?.trim() || "unknown-ip";
    const ua = h.get("user-agent") || "unknown-ua";
    return hashRateLimitIdentifier(`${ip}|${ua}`);
  } catch {
    return "local-invocation";
  }
}

export function checkSlidingWindowRateLimit(input: {
  namespace: string;
  key: string;
  maxHits: number;
  windowMs: number;
  now?: number;
}): { allowed: boolean; retryAfterSeconds: number; remaining: number; hitTimestamp?: number } {
  const now = input.now ?? Date.now();
  const store = getStore();

  if (store.hits.size > 3000) {
    for (const [k, stamps] of store.hits.entries()) {
      if (stamps.every((ts) => now - ts > 60 * 60 * 1000)) {
        store.hits.delete(k);
      }
    }
  }

  const scopedKey = `${input.namespace}:${input.key}`;
  const recent = (store.hits.get(scopedKey) ?? []).filter(
    (ts) => now - ts < input.windowMs
  );

  if (recent.length >= input.maxHits) {
    store.hits.set(scopedKey, recent);
    const oldest = recent[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + input.windowMs - now) / 1000)
    );
    return { allowed: false, retryAfterSeconds, remaining: 0 };
  }

  recent.push(now);
  store.hits.set(scopedKey, recent);
  return {
    allowed: true,
    retryAfterSeconds: 0,
    remaining: Math.max(0, input.maxHits - recent.length),
    hitTimestamp: now,
  };
}

export function releaseSlidingWindowRateLimitHit(input: {
  namespace: string;
  key: string;
  hitTimestamp?: number;
}): void {
  if (typeof input.hitTimestamp !== "number") return;
  const store = getStore();
  const scopedKey = `${input.namespace}:${input.key}`;
  const existing = store.hits.get(scopedKey);
  if (!existing || existing.length === 0) return;

  const idx = existing.lastIndexOf(input.hitTimestamp);
  if (idx === -1) return;

  existing.splice(idx, 1);
  if (existing.length === 0) {
    store.hits.delete(scopedKey);
  } else {
    store.hits.set(scopedKey, existing);
  }
}

export function checkCooldownLimit(input: {
  namespace: string;
  key: string;
  cooldownMs: number;
  now?: number;
  recordIfAllowed?: boolean;
}): { allowed: boolean; retryAfterSeconds: number } {
  const now = input.now ?? Date.now();
  const store = getStore();

  if (store.cooldowns.size > 3000) {
    for (const [k, exp] of store.cooldowns.entries()) {
      if (now >= exp) store.cooldowns.delete(k);
    }
  }

  const scopedKey = `${input.namespace}:${input.key}`;
  const blockedUntil = store.cooldowns.get(scopedKey);
  if (typeof blockedUntil === "number" && now < blockedUntil) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((blockedUntil - now) / 1000)),
    };
  }

  if (input.recordIfAllowed !== false) {
    store.cooldowns.set(scopedKey, now + input.cooldownMs);
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export function resetCooldownLimit(namespace: string, key: string): void {
  const store = getStore();
  store.cooldowns.delete(`${namespace}:${key}`);
}
