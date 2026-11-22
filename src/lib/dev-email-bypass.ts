import crypto from "node:crypto";

export const DEV_EMAIL_BYPASS_COOKIE = "petfeb_dev_email_bypass_ctx";
export const DEV_EMAIL_BYPASS_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const DEV_EMAIL_BYPASS_MAX_USER_AGE_MS = 30 * 60 * 1000; // 30 minutes

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface DevEmailBypassPayload {
  uid: string;
  email: string;
  iat: number;
  exp: number;
  nonce: string;
  redirectTo: string;
}

/**
 * Strictly server-side gate for the local development email verification bypass.
 * Unconditionally disabled in production regardless of env configuration.
 */
export function isDevEmailVerificationBypassEnabled(): boolean {
  if (process.env.NODE_ENV === "production") {
    return false;
  }
  return process.env.PETFEB_ENABLE_DEV_EMAIL_VERIFICATION_BYPASS === "true";
}

function getSigningKey(): Buffer | null {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey || serviceKey.trim().length < 16) {
    return null;
  }
  return crypto
    .createHash("sha256")
    .update(`petfeb-dev-email-bypass-v1:${serviceKey}`)
    .digest();
}

export function signDevBypassToken(payload: DevEmailBypassPayload): string | null {
  if (!isDevEmailVerificationBypassEnabled()) {
    return null;
  }
  const key = getSigningKey();
  if (!key) {
    return null;
  }
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", key)
    .update(encodedPayload)
    .digest("base64url");
  return `${encodedPayload}.${sig}`;
}

export function verifyDevBypassToken(
  rawToken: string | undefined | null
): DevEmailBypassPayload | null {
  if (!isDevEmailVerificationBypassEnabled() || !rawToken) {
    return null;
  }
  const key = getSigningKey();
  if (!key) {
    return null;
  }

  const parts = rawToken.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return null;
  }

  const [encodedPayload, providedSig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", key)
    .update(encodedPayload)
    .digest();

  let providedSigBuf: Buffer;
  try {
    providedSigBuf = Buffer.from(providedSig, "base64url");
  } catch {
    return null;
  }

  if (
    providedSigBuf.length !== expectedSig.length ||
    !crypto.timingSafeEqual(providedSigBuf, expectedSig)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    ) as Partial<DevEmailBypassPayload>;

    if (
      !parsed ||
      typeof parsed.uid !== "string" ||
      !UUID_REGEX.test(parsed.uid) ||
      typeof parsed.email !== "string" ||
      !parsed.email.includes("@") ||
      typeof parsed.iat !== "number" ||
      typeof parsed.exp !== "number" ||
      typeof parsed.nonce !== "string" ||
      parsed.nonce.length < 8 ||
      typeof parsed.redirectTo !== "string"
    ) {
      return null;
    }

    const now = Date.now();
    if (now > parsed.exp || parsed.iat > now + 60_000) {
      return null;
    }

    return {
      uid: parsed.uid,
      email: parsed.email.trim().toLowerCase(),
      iat: parsed.iat,
      exp: parsed.exp,
      nonce: parsed.nonce,
      redirectTo: parsed.redirectTo,
    };
  } catch {
    return null;
  }
}
