export const STAFF_SESSION_VERSION_COOKIE = "petfeb_staff_sv";

const MIN_STAFF_SESSION_SECRET_LENGTH = 32;
const DISALLOWED_SECRET_FRAGMENTS = [
  "petfeb-staff-session-fallback",
  "replace-with",
  "changeme",
  "your-secret",
  "example-secret",
];

function getSigningSecret(): string | null {
  const secret = process.env.STAFF_SESSION_SECRET?.trim() ?? "";
  if (secret.length < MIN_STAFF_SESSION_SECRET_LENGTH) {
    return null;
  }
  const lower = secret.toLowerCase();
  if (DISALLOWED_SECRET_FRAGMENTS.some((frag) => lower.includes(frag))) {
    return null;
  }
  return secret;
}

export function isStaffSessionSecretConfigured(): boolean {
  return getSigningSecret() !== null;
}

function requireSigningSecret(): string {
  const secret = getSigningSecret();
  if (!secret) {
    throw new Error(
      "STAFF_SESSION_SECRET is not configured with a valid secret of at least 32 characters."
    );
  }
  return secret;
}

async function computeHmacHex(
  userId: string,
  version: number,
  secret: string
): Promise<string> {
  const enc = new TextEncoder();
  const keyData = enc.encode(secret);
  const msgData = enc.encode(`${userId}:${version}`);
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyData,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", cryptoKey, msgData);
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function signStaffSessionVersion(
  userId: string,
  sessionVersion: number
): Promise<string> {
  const secret = requireSigningSecret();
  const sigHex = await computeHmacHex(userId, sessionVersion, secret);
  return `${sessionVersion}.${sigHex}`;
}

export async function verifyStaffSessionVersion(
  cookieValue: string | undefined | null,
  userId: string,
  expectedSessionVersion: number
): Promise<{
  valid: boolean;
  reason?: "missing" | "malformed" | "mismatch" | "forged" | "missing_secret";
}> {
  const secret = getSigningSecret();
  if (!secret) {
    return { valid: false, reason: "missing_secret" };
  }
  if (!cookieValue) {
    return { valid: false, reason: "missing" };
  }

  const dotIdx = cookieValue.indexOf(".");
  if (dotIdx <= 0) return { valid: false, reason: "malformed" };

  const versionPart = Number(cookieValue.slice(0, dotIdx));
  const providedSig = cookieValue.slice(dotIdx + 1);
  if (!Number.isInteger(versionPart) || versionPart < 1 || !providedSig) {
    return { valid: false, reason: "malformed" };
  }

  const expectedSig = await computeHmacHex(userId, versionPart, secret);
  if (!timingSafeEqualStr(providedSig, expectedSig)) {
    return { valid: false, reason: "forged" };
  }

  if (versionPart !== expectedSessionVersion) {
    return { valid: false, reason: "mismatch" };
  }

  return { valid: true };
}
