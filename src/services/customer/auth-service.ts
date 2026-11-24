import { getAppBaseUrl, sanitizeRelativeRedirectPath } from "@/lib/app-url";
import {
  checkCooldownLimit,
  checkSlidingWindowRateLimit,
  hashRateLimitIdentifier,
} from "@/lib/rate-limit";

export const CUSTOMER_VERIFICATION_RESEND_COOLDOWN_SECONDS = 60;
export const CUSTOMER_RESET_COOLDOWN_SECONDS = 60;

const REGISTER_WINDOW_MS = 15 * 60 * 1000;
const REGISTER_MAX_PER_IP = 8;
const REGISTER_MAX_PER_EMAIL = 4;

const RESEND_WINDOW_MS = 60 * 60 * 1000;
const RESEND_MAX_PER_IP = 15;
const RESEND_MAX_PER_EMAIL = 6;

const RESET_WINDOW_MS = 60 * 60 * 1000;
const RESET_MAX_PER_IP = 10;
const RESET_MAX_PER_EMAIL = 5;

export interface CustomerAuthSupabaseAdapter {
  signUp: (params: {
    email: string;
    password: string;
    fullName: string;
    phone: string;
    emailRedirectTo: string;
  }) => Promise<{
    user: {
      id: string;
      email_confirmed_at?: string | null;
      identities?: unknown[] | null;
    } | null;
    error: { message: string } | null;
  }>;
  resendSignup: (params: {
    email: string;
    emailRedirectTo: string;
  }) => Promise<{ error: { message: string; status?: number } | null }>;
  resetPasswordForEmail: (params: {
    email: string;
    redirectTo: string;
  }) => Promise<{ error: { message: string; status?: number } | null }>;
  signOut: () => Promise<void>;
}

export interface CustomerRegisterCoreResult {
  requiresEmailVerification?: boolean;
  pendingEmail?: string;
  verificationMessage?: string;
  cooldownSeconds?: number;
  devOtpHint?: string;
  devBypassEligible?: boolean;
  redirectTo?: string;
  error?: string;
}

export interface CustomerResendCoreResult {
  success?: boolean;
  message?: string;
  error?: string;
  cooldownSeconds?: number;
  devOtpHint?: string;
}

export function isNetworkFetchError(msg?: string): boolean {
  if (!msg) return false;
  return /fetch failed|enotfound|econnrefused|etimedout|network|und_err/i.test(msg);
}

function isSupabaseRateLimitError(error: { message?: string; status?: number }): boolean {
  if (error.status === 429) return true;
  return /rate limit|too many|security purposes|after \d+ seconds/i.test(
    error.message || ""
  );
}

function isNonEnumeratingAccountError(message?: string): boolean {
  if (!message) return false;
  return /already|registered|exists|confirmed|verified|not found|user_not_found|invalid/i.test(
    message
  );
}

const NEUTRAL_RESEND_MESSAGE =
  "If an unverified customer account exists for that email address, a fresh verification link and 6-digit code have been sent. Check your inbox and spam folder, or sign in if you have already verified.";

const NEUTRAL_RESET_MESSAGE =
  "If an eligible customer account exists for that email address, password reset instructions have been sent.";

export function buildCustomerConfirmRedirectUrl(safeNextPath: string): string {
  return `${getAppBaseUrl()}/auth/confirm?next=${encodeURIComponent(safeNextPath)}`;
}

export async function registerCustomerCore(input: {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  redirectTo?: string;
  requesterKey: string;
  supabaseConfigured: boolean;
  allowDemoFallback: boolean;
  devBypassEnabled: boolean;
  createSupabase: () => Promise<CustomerAuthSupabaseAdapter>;
  bindDevBypass: (userId: string, email: string, safeRedirect: string) => Promise<boolean>;
  clearDevBypass: () => Promise<void>;
  createLocalPendingVerification: (
    email: string,
    fullName: string,
    phone: string,
    safeRedirect: string
  ) => Promise<CustomerRegisterCoreResult>;
  now?: number;
}): Promise<CustomerRegisterCoreResult> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const safeRedirect = sanitizeRelativeRedirectPath(input.redirectTo, "/account");
  const emailHash = hashRateLimitIdentifier(normalizedEmail);
  const now = input.now ?? Date.now();

  const ipLimit = checkSlidingWindowRateLimit({
    namespace: "customer-register-ip",
    key: input.requesterKey,
    maxHits: REGISTER_MAX_PER_IP,
    windowMs: REGISTER_WINDOW_MS,
    now,
  });
  const emailLimit = checkSlidingWindowRateLimit({
    namespace: "customer-register-email",
    key: emailHash,
    maxHits: REGISTER_MAX_PER_EMAIL,
    windowMs: REGISTER_WINDOW_MS,
    now,
  });

  if (!ipLimit.allowed || !emailLimit.allowed) {
    return {
      error: "Too many registration attempts detected. Please wait a few minutes and try again.",
    };
  }

  if (!input.supabaseConfigured) {
    if (input.allowDemoFallback) {
      return input.createLocalPendingVerification(
        normalizedEmail,
        input.fullName,
        input.phone,
        safeRedirect
      );
    }
    return { error: "Registration service is currently unavailable." };
  }

  try {
    const supabase = await input.createSupabase();
    const emailRedirectTo = buildCustomerConfirmRedirectUrl(safeRedirect);
    const { user, error } = await supabase.signUp({
      email: normalizedEmail,
      password: input.password,
      fullName: input.fullName,
      phone: input.phone,
      emailRedirectTo,
    });

    if (error) {
      if (isNetworkFetchError(error.message)) {
        if (input.allowDemoFallback) {
          return input.createLocalPendingVerification(
            normalizedEmail,
            input.fullName,
            input.phone,
            safeRedirect
          );
        }
        return {
          error:
            "Unable to reach the authentication service right now. Please check your internet connection and try again.",
        };
      }

      if (isSupabaseRateLimitError(error)) {
        return {
          error: "Too many verification emails requested recently. Please wait before trying again.",
        };
      }

      // Anti-enumeration: never expose whether an email already exists during signup
      if (isNonEnumeratingAccountError(error.message)) {
        await input.clearDevBypass();
        return {
          requiresEmailVerification: true,
          pendingEmail: normalizedEmail,
          verificationMessage: `We processed your registration for ${normalizedEmail}. Check your inbox for a confirmation link or verification code, or sign in if your email is already verified.`,
          cooldownSeconds: CUSTOMER_VERIFICATION_RESEND_COOLDOWN_SECONDS,
          devBypassEligible: false,
          redirectTo: safeRedirect,
        };
      }

      return { error: error.message || "Unable to complete registration. Please try again." };
    }

    const isObfuscatedDuplicate =
      Boolean(user) && Array.isArray(user?.identities) && user.identities.length === 0;

    // Never leave an unverified session signed in
    if (!user?.email_confirmed_at) {
      await supabase.signOut().catch(() => {});
    }

    let devBypassEligible = false;
    if (
      !isObfuscatedDuplicate &&
      input.devBypassEnabled &&
      user?.id &&
      !user.email_confirmed_at
    ) {
      devBypassEligible = await input.bindDevBypass(user.id, normalizedEmail, safeRedirect);
    } else {
      await input.clearDevBypass();
    }

    // Start initial resend cooldown so newly registered accounts see accurate wait timer
    checkCooldownLimit({
      namespace: "customer-resend-cooldown",
      key: emailHash,
      cooldownMs: CUSTOMER_VERIFICATION_RESEND_COOLDOWN_SECONDS * 1000,
      now,
    });

    return {
      requiresEmailVerification: true,
      pendingEmail: normalizedEmail,
      verificationMessage: isObfuscatedDuplicate
        ? `We processed your registration for ${normalizedEmail}. Check your inbox for a confirmation link or verification code, or sign in if your email is already verified.`
        : `We sent a verification confirmation link and 6-digit code to ${normalizedEmail}. Verify your email before signing in.`,
      cooldownSeconds: CUSTOMER_VERIFICATION_RESEND_COOLDOWN_SECONDS,
      devBypassEligible,
      redirectTo: safeRedirect,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (isNetworkFetchError(msg) && input.allowDemoFallback) {
      return input.createLocalPendingVerification(
        normalizedEmail,
        input.fullName,
        input.phone,
        safeRedirect
      );
    }
    return {
      error: isNetworkFetchError(msg)
        ? "Unable to reach the authentication service right now. Please check your internet connection and try again."
        : "Unable to complete registration. Please try again.",
    };
  }
}

export async function resendCustomerVerificationCore(input: {
  email: string;
  redirectTo?: string;
  requesterKey: string;
  supabaseConfigured: boolean;
  allowDemoFallback: boolean;
  hasLocalPendingForEmail: boolean;
  refreshLocalPendingOtp: (email: string) => Promise<CustomerResendCoreResult>;
  createSupabase: () => Promise<CustomerAuthSupabaseAdapter>;
  now?: number;
}): Promise<CustomerResendCoreResult> {
  const normalizedEmail = input.email.trim().toLowerCase();
  if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return { error: "Please provide a valid email address." };
  }

  const now = input.now ?? Date.now();
  const emailHash = hashRateLimitIdentifier(normalizedEmail);

  const cooldown = checkCooldownLimit({
    namespace: "customer-resend-cooldown",
    key: emailHash,
    cooldownMs: CUSTOMER_VERIFICATION_RESEND_COOLDOWN_SECONDS * 1000,
    now,
    recordIfAllowed: false,
  });
  if (!cooldown.allowed) {
    return {
      error: `Please wait ${cooldown.retryAfterSeconds}s before requesting another verification email.`,
      cooldownSeconds: cooldown.retryAfterSeconds,
    };
  }

  const ipLimit = checkSlidingWindowRateLimit({
    namespace: "customer-resend-ip",
    key: input.requesterKey,
    maxHits: RESEND_MAX_PER_IP,
    windowMs: RESEND_WINDOW_MS,
    now,
  });
  const emailLimit = checkSlidingWindowRateLimit({
    namespace: "customer-resend-email",
    key: emailHash,
    maxHits: RESEND_MAX_PER_EMAIL,
    windowMs: RESEND_WINDOW_MS,
    now,
  });
  if (!ipLimit.allowed || !emailLimit.allowed) {
    return {
      error: "Too many verification resend attempts. Please wait before requesting another email.",
      cooldownSeconds: Math.max(ipLimit.retryAfterSeconds, emailLimit.retryAfterSeconds),
    };
  }

  if (input.hasLocalPendingForEmail) {
    checkCooldownLimit({
      namespace: "customer-resend-cooldown",
      key: emailHash,
      cooldownMs: CUSTOMER_VERIFICATION_RESEND_COOLDOWN_SECONDS * 1000,
      now,
      recordIfAllowed: true,
    });
    return input.refreshLocalPendingOtp(normalizedEmail);
  }

  if (!input.supabaseConfigured) {
    return { error: "Verification service is currently unavailable." };
  }

  const safeRedirect = sanitizeRelativeRedirectPath(input.redirectTo, "/account");
  const emailRedirectTo = buildCustomerConfirmRedirectUrl(safeRedirect);

  try {
    const supabase = await input.createSupabase();
    const { error } = await supabase.resendSignup({
      email: normalizedEmail,
      emailRedirectTo,
    });

    if (error) {
      if (isNetworkFetchError(error.message)) {
        if (input.allowDemoFallback) {
          checkCooldownLimit({
            namespace: "customer-resend-cooldown",
            key: emailHash,
            cooldownMs: CUSTOMER_VERIFICATION_RESEND_COOLDOWN_SECONDS * 1000,
            now,
            recordIfAllowed: true,
          });
          return input.refreshLocalPendingOtp(normalizedEmail);
        }
        return {
          error:
            "Unable to reach the verification email service right now. Please check your connection and try again.",
        };
      }

      if (isSupabaseRateLimitError(error)) {
        checkCooldownLimit({
          namespace: "customer-resend-cooldown",
          key: emailHash,
          cooldownMs: CUSTOMER_VERIFICATION_RESEND_COOLDOWN_SECONDS * 1000,
          now,
          recordIfAllowed: true,
        });
        return {
          error: "Please wait a minute before requesting another verification email.",
          cooldownSeconds: CUSTOMER_VERIFICATION_RESEND_COOLDOWN_SECONDS,
        };
      }

      // Anti-enumeration: confirmed / missing accounts return identical neutral success
      if (isNonEnumeratingAccountError(error.message)) {
        checkCooldownLimit({
          namespace: "customer-resend-cooldown",
          key: emailHash,
          cooldownMs: CUSTOMER_VERIFICATION_RESEND_COOLDOWN_SECONDS * 1000,
          now,
          recordIfAllowed: true,
        });
        return {
          success: true,
          message: NEUTRAL_RESEND_MESSAGE,
          cooldownSeconds: CUSTOMER_VERIFICATION_RESEND_COOLDOWN_SECONDS,
        };
      }

      return { error: "Unable to resend verification email right now. Please try again later." };
    }

    checkCooldownLimit({
      namespace: "customer-resend-cooldown",
      key: emailHash,
      cooldownMs: CUSTOMER_VERIFICATION_RESEND_COOLDOWN_SECONDS * 1000,
      now,
      recordIfAllowed: true,
    });

    return {
      success: true,
      message: NEUTRAL_RESEND_MESSAGE,
      cooldownSeconds: CUSTOMER_VERIFICATION_RESEND_COOLDOWN_SECONDS,
    };
  } catch {
    return { error: "Unable to resend verification email right now." };
  }
}

export async function requestCustomerPasswordResetCore(input: {
  email: string;
  redirectTo?: string;
  requesterKey: string;
  supabaseConfigured: boolean;
  createSupabase: () => Promise<CustomerAuthSupabaseAdapter>;
  now?: number;
}): Promise<CustomerResendCoreResult> {
  const normalizedEmail = input.email.trim().toLowerCase();
  if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return { error: "Please enter a valid email address." };
  }

  const now = input.now ?? Date.now();
  const emailHash = hashRateLimitIdentifier(normalizedEmail);

  const cooldown = checkCooldownLimit({
    namespace: "customer-reset-cooldown",
    key: emailHash,
    cooldownMs: CUSTOMER_RESET_COOLDOWN_SECONDS * 1000,
    now,
    recordIfAllowed: false,
  });
  if (!cooldown.allowed) {
    return {
      error: `Please wait ${cooldown.retryAfterSeconds}s before requesting another password reset email.`,
      cooldownSeconds: cooldown.retryAfterSeconds,
    };
  }

  const ipLimit = checkSlidingWindowRateLimit({
    namespace: "customer-reset-ip",
    key: input.requesterKey,
    maxHits: RESET_MAX_PER_IP,
    windowMs: RESET_WINDOW_MS,
    now,
  });
  const emailLimit = checkSlidingWindowRateLimit({
    namespace: "customer-reset-email",
    key: emailHash,
    maxHits: RESET_MAX_PER_EMAIL,
    windowMs: RESET_WINDOW_MS,
    now,
  });

  if (!ipLimit.allowed || !emailLimit.allowed) {
    return {
      error: "Too many password reset requests. Please try again later.",
    };
  }

  if (!input.supabaseConfigured) {
    return { error: "Password recovery service is currently unavailable." };
  }

  const safeRedirect = sanitizeRelativeRedirectPath(input.redirectTo, "/account");
  const callbackUrl = buildCustomerConfirmRedirectUrl(safeRedirect);

  try {
    const supabase = await input.createSupabase();
    const { error } = await supabase.resetPasswordForEmail({
      email: normalizedEmail,
      redirectTo: callbackUrl,
    });

    if (error) {
      if (isNetworkFetchError(error.message)) {
        return {
          error: "Unable to reach the recovery email service right now. Please try again shortly.",
        };
      }
      if (isSupabaseRateLimitError(error)) {
        return {
          error: "Please wait a minute before requesting another password reset link.",
          cooldownSeconds: CUSTOMER_RESET_COOLDOWN_SECONDS,
        };
      }
      if (!isNonEnumeratingAccountError(error.message)) {
        return { error: "Unable to initiate password recovery right now." };
      }
    }

    checkCooldownLimit({
      namespace: "customer-reset-cooldown",
      key: emailHash,
      cooldownMs: CUSTOMER_RESET_COOLDOWN_SECONDS * 1000,
      now,
      recordIfAllowed: true,
    });

    return {
      success: true,
      message: NEUTRAL_RESET_MESSAGE,
      cooldownSeconds: CUSTOMER_RESET_COOLDOWN_SECONDS,
    };
  } catch {
    return { error: "Unable to initiate password recovery right now." };
  }
}
