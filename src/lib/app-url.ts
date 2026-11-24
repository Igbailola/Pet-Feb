/**
 * Shared URL resolution and open-redirect sanitization helpers.
 * Prefers `NEXT_PUBLIC_APP_URL`, falls back to `NEXT_PUBLIC_SITE_URL` / `VERCEL_URL`
 * for backward compatibility with existing environment configurations.
 */

export function getAppBaseUrl(): string {
  const candidates = [
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.VERCEL_URL,
  ];

  const raw = candidates.find((v) => typeof v === "string" && v.trim().length > 0)?.trim();
  if (!raw) {
    return "http://localhost:3000";
  }

  let normalized = raw;
  if (!/^https?:\/\//i.test(normalized)) {
    const isLocal =
      normalized.startsWith("localhost") ||
      normalized.startsWith("127.0.0.1") ||
      normalized.startsWith("[::1]");
    normalized = `${isLocal ? "http" : "https"}://${normalized}`;
  }

  return normalized.replace(/\/+$/, "");
}

export function sanitizeRelativeRedirectPath(
  raw?: string | null,
  fallback = "/account",
  blockedPrefixes: readonly string[] = ["/admin", "/staff", "/api"]
): string {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;

  // Reject control chars, backslashes, protocol-relative //, or absolute URLs
  if (
    /[\u0000-\u001f\u007f\\]/.test(trimmed) ||
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//")
  ) {
    return fallback;
  }

  const lower = trimmed.toLowerCase();
  for (const prefix of blockedPrefixes) {
    const normalizedPrefix = prefix.toLowerCase();
    if (
      lower === normalizedPrefix ||
      lower.startsWith(`${normalizedPrefix}/`) ||
      lower.startsWith(`${normalizedPrefix}?`) ||
      lower.startsWith(`${normalizedPrefix}#`)
    ) {
      return fallback;
    }
  }

  return trimmed;
}
