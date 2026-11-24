"use server";

import crypto from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { allowDemoFallback, isSupabaseConfigured } from "@/lib/public-data";
import {
  DEV_EMAIL_BYPASS_COOKIE,
  DEV_EMAIL_BYPASS_MAX_USER_AGE_MS,
  DEV_EMAIL_BYPASS_TTL_MS,
  isDevEmailVerificationBypassEnabled,
  signDevBypassToken,
  verifyDevBypassToken,
  type DevEmailBypassPayload,
} from "@/lib/dev-email-bypass";
import {
  getVerifiedCustomer,
  CUSTOMER_SESSION_COOKIE,
  CUSTOMER_PENDING_COOKIE,
  type CustomerProfile,
} from "@/lib/customer-session";
import { sanitizeRelativeRedirectPath } from "@/lib/app-url";
import { resolveRequestIdentityKey } from "@/lib/rate-limit";
import {
  isNetworkFetchError as isCoreNetworkFetchError,
  registerCustomerCore,
  requestCustomerPasswordResetCore,
  resendCustomerVerificationCore,
} from "@/services/customer/auth-service";

export type { CustomerProfile };

export type CustomerAuthState = {
  error?: string;
  success?: boolean;
  requiresEmailVerification?: boolean;
  pendingEmail?: string;
  verificationMessage?: string;
  noticeMessage?: string;
  passwordResetSent?: boolean;
  cooldownSeconds?: number;
  devOtpHint?: string;
  devBypassEligible?: boolean;
  bypassVerified?: boolean;
  customer?: CustomerProfile;
  redirectTo?: string;
};

interface PendingRegistrationCookie {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  otp: string;
  expiresAt: number;
  redirectTo?: string;
}

const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  password: z.string().min(1, "Please enter your password."),
  redirectTo: z.string().optional(),
});

const registerSchema = z
  .object({
    full_name: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters.")
      .max(120, "Full name is too long."),
    email: z.string().trim().email("Please enter a valid email address."),
    phone: z
      .string()
      .trim()
      .min(7, "Please enter a valid phone number.")
      .max(25, "Phone number is too long."),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(72, "Password must be at most 72 characters."),
    confirm_password: z.string(),
    redirectTo: z.string().optional(),
  })
  .refine((data) => data.password === data.confirm_password, {
    message: "Passwords do not match.",
    path: ["confirm_password"],
  });

const otpSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  otp: z
    .string()
    .trim()
    .min(6, "Enter the 6-digit verification code.")
    .max(10, "Verification code is too long."),
  redirectTo: z.string().optional(),
});

const updatePasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(72, "Password must be at most 72 characters."),
    confirm_password: z.string(),
    redirectTo: z.string().optional(),
  })
  .refine((data) => data.password === data.confirm_password, {
    message: "Passwords do not match.",
    path: ["confirm_password"],
  });

function sanitizeRedirectPath(raw?: string): string {
  return sanitizeRelativeRedirectPath(raw, "/account", ["/admin", "/staff", "/api"]);
}

function isNetworkFetchError(msg?: string): boolean {
  return isCoreNetworkFetchError(msg);
}

async function createCustomerAuthAdapter() {
  const supabase = await createClient();
  return {
    async signUp(params: {
      email: string;
      password: string;
      fullName: string;
      phone: string;
      emailRedirectTo: string;
    }) {
      const { data, error } = await supabase.auth.signUp({
        email: params.email,
        password: params.password,
        options: {
          data: { full_name: params.fullName, phone: params.phone },
          emailRedirectTo: params.emailRedirectTo,
        },
      });
      return {
        user: data.user
          ? {
              id: data.user.id,
              email_confirmed_at: data.user.email_confirmed_at,
              identities: data.user.identities,
            }
          : null,
        error: error ? { message: error.message } : null,
      };
    },
    async resendSignup(params: { email: string; emailRedirectTo: string }) {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: params.email,
        options: { emailRedirectTo: params.emailRedirectTo },
      });
      return {
        error: error ? { message: error.message, status: error.status } : null,
      };
    },
    async resetPasswordForEmail(params: { email: string; redirectTo: string }) {
      const { error } = await supabase.auth.resetPasswordForEmail(params.email, {
        redirectTo: params.redirectTo,
      });
      return {
        error: error ? { message: error.message, status: error.status } : null,
      };
    },
    async signOut() {
      await supabase.auth.signOut();
    },
  };
}

async function setDevBypassContextCookie(payload: DevEmailBypassPayload): Promise<boolean> {
  if (!isDevEmailVerificationBypassEnabled()) return false;
  const token = signDevBypassToken(payload);
  if (!token) return false;
  try {
    const cookieStore = await cookies();
    cookieStore.set(DEV_EMAIL_BYPASS_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: false,
      path: "/",
      maxAge: Math.floor(DEV_EMAIL_BYPASS_TTL_MS / 1000),
    });
    return true;
  } catch {
    return false;
  }
}

async function readDevBypassContextCookie(): Promise<DevEmailBypassPayload | null> {
  if (!isDevEmailVerificationBypassEnabled()) return null;
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(DEV_EMAIL_BYPASS_COOKIE)?.value;
    return verifyDevBypassToken(raw);
  } catch {
    return null;
  }
}

async function clearDevBypassContextCookie(): Promise<void> {
  try {
    const cookieStore = await cookies();
    cookieStore.delete(DEV_EMAIL_BYPASS_COOKIE);
  } catch {
    // Ignore
  }
}

async function setFallbackVerifiedCookie(customer: CustomerProfile): Promise<void> {
  if (!allowDemoFallback()) return;
  try {
    const cookieStore = await cookies();
    cookieStore.set(CUSTOMER_SESSION_COOKIE, JSON.stringify(customer), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    cookieStore.delete(CUSTOMER_PENDING_COOKIE);
  } catch {
    // Ignore
  }
}

async function setPendingVerificationCookie(pending: PendingRegistrationCookie): Promise<void> {
  if (!allowDemoFallback()) return;
  try {
    const cookieStore = await cookies();
    cookieStore.set(CUSTOMER_PENDING_COOKIE, JSON.stringify(pending), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 15, // 15 minutes expiry
    });
  } catch {
    // Ignore
  }
}

async function getPendingVerificationCookie(): Promise<PendingRegistrationCookie | null> {
  if (!allowDemoFallback()) return null;
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(CUSTOMER_PENDING_COOKIE)?.value;
    if (!raw) return null;
    return JSON.parse(raw) as PendingRegistrationCookie;
  } catch {
    return null;
  }
}

export async function getCustomerProfileAction(): Promise<CustomerProfile | null> {
  return getVerifiedCustomer();
}

export async function customerRegisterAction(
  _prevState: CustomerAuthState,
  formData: FormData
): Promise<CustomerAuthState> {
  const parsed = registerSchema.safeParse({
    full_name: formData.get("full_name"),
    email: formData.get("email"),
    phone: formData.get("phone"),
    password: formData.get("password"),
    confirm_password: formData.get("confirm_password"),
    redirectTo: formData.get("redirectTo") || undefined,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const { full_name, email, phone, password, redirectTo } = parsed.data;
  const requesterKey = await resolveRequestIdentityKey();

  const createLocalPendingVerification = async (
    normEmail: string,
    name: string,
    phoneNumber: string,
    safeRedirect: string
  ): Promise<CustomerAuthState> => {
    const otp = String(Math.floor(100000 + Math.random() * 900000));
    await setPendingVerificationCookie({
      id: `local-${normEmail}`,
      email: normEmail,
      fullName: name,
      phone: phoneNumber,
      otp,
      expiresAt: Date.now() + 15 * 60 * 1000,
      redirectTo: safeRedirect,
    });
    return {
      requiresEmailVerification: true,
      pendingEmail: normEmail,
      verificationMessage: `A 6-digit verification code has been sent to ${normEmail}. Enter it below to verify ownership and activate your account.`,
      cooldownSeconds: 60,
      devOtpHint: otp,
      redirectTo: safeRedirect,
    };
  };

  return registerCustomerCore({
    fullName: full_name,
    email,
    phone,
    password,
    redirectTo,
    requesterKey,
    supabaseConfigured: isSupabaseConfigured(),
    allowDemoFallback: allowDemoFallback(),
    devBypassEnabled: isDevEmailVerificationBypassEnabled(),
    createSupabase: createCustomerAuthAdapter,
    bindDevBypass: async (userId, normEmail, safeRedirect) => {
      const now = Date.now();
      return setDevBypassContextCookie({
        uid: userId,
        email: normEmail,
        iat: now,
        exp: now + DEV_EMAIL_BYPASS_TTL_MS,
        nonce: crypto.randomBytes(16).toString("hex"),
        redirectTo: safeRedirect,
      });
    },
    clearDevBypass: clearDevBypassContextCookie,
    createLocalPendingVerification,
  });
}

/**
 * Local development-only email verification bypass.
 * Confirms ONLY the newly registered customer account bound in the signed httpOnly context cookie.
 * Unconditionally disabled in production (NODE_ENV === "production") or when flag !== "true".
 * Leaves Buy Small KYC status untouched ('not_started').
 */
export async function devBypassCustomerEmailVerificationAction(
  _prevState: CustomerAuthState,
  formData: FormData
): Promise<CustomerAuthState> {
  if (!isDevEmailVerificationBypassEnabled()) {
    await clearDevBypassContextCookie();
    return {
      error: "Development email verification bypass is disabled.",
    };
  }

  const ctx = await readDevBypassContextCookie();
  if (!ctx) {
    await clearDevBypassContextCookie();
    return {
      requiresEmailVerification: true,
      error:
        "No eligible newly registered test account was found in this session. Please register a new account first.",
    };
  }

  // Reject any attempt to supply a different userId or email outside the bound session cookie
  const suppliedUserId = String(
    formData.get("userId") || formData.get("uid") || ""
  ).trim();
  if (suppliedUserId && suppliedUserId !== ctx.uid) {
    return {
      requiresEmailVerification: true,
      pendingEmail: ctx.email,
      devBypassEligible: true,
      error:
        "Development verification can only confirm the newly registered account from your current session.",
    };
  }

  const submittedEmail = String(formData.get("email") || "")
    .trim()
    .toLowerCase();
  if (submittedEmail && submittedEmail !== ctx.email) {
    return {
      requiresEmailVerification: true,
      pendingEmail: ctx.email,
      devBypassEligible: true,
      error:
        "Development verification can only confirm the newly registered account from your current session.",
    };
  }

  const requestedRedirect = sanitizeRedirectPath(
    String(formData.get("redirectTo") || "") || ctx.redirectTo
  );

  try {
    const adminClient = createAdminClient();
    const { data: userRes, error: getUserErr } =
      await adminClient.auth.admin.getUserById(ctx.uid);

    if (getUserErr || !userRes?.user) {
      await clearDevBypassContextCookie();
      return {
        requiresEmailVerification: true,
        error: "Unable to locate the pending test registration. Please register again.",
      };
    }

    const authUser = userRes.user;
    if ((authUser.email || "").trim().toLowerCase() !== ctx.email) {
      await clearDevBypassContextCookie();
      return {
        requiresEmailVerification: true,
        error: "Registration context mismatch. Please register again.",
      };
    }

    if (authUser.email_confirmed_at) {
      await clearDevBypassContextCookie();
      return {
        requiresEmailVerification: true,
        error: "This account email is already confirmed. Please sign in directly.",
      };
    }

    const createdAtMs = Date.parse(authUser.created_at);
    if (
      !Number.isFinite(createdAtMs) ||
      Date.now() - createdAtMs > DEV_EMAIL_BYPASS_MAX_USER_AGE_MS
    ) {
      await clearDevBypassContextCookie();
      return {
        requiresEmailVerification: true,
        error:
          "This test registration window has expired. Please create a fresh test account.",
      };
    }

    // Ensure bypass can never touch staff profiles
    const { data: profileCheck } = await adminClient
      .from("profiles")
      .select("is_staff")
      .eq("id", ctx.uid)
      .maybeSingle();

    if (profileCheck?.is_staff) {
      await clearDevBypassContextCookie();
      return {
        error: "Staff accounts cannot use the customer email verification bypass.",
      };
    }

    const { error: confirmErr } = await adminClient.auth.admin.updateUserById(
      ctx.uid,
      { email_confirm: true }
    );

    if (confirmErr) {
      return {
        requiresEmailVerification: true,
        pendingEmail: ctx.email,
        devBypassEligible: true,
        error: "Unable to confirm test account email right now.",
      };
    }

    // Single-use token cleanup
    await clearDevBypassContextCookie();

    return {
      success: true,
      bypassVerified: true,
      pendingEmail: ctx.email,
      verificationMessage:
        "Test account email verified for local development. Sign in below with your password to continue.",
      redirectTo: requestedRedirect,
    };
  } catch {
    return {
      requiresEmailVerification: true,
      pendingEmail: ctx.email,
      devBypassEligible: true,
      error: "Unable to confirm test account email right now.",
    };
  }
}

export async function verifyCustomerEmailOtpAction(
  _prevState: CustomerAuthState,
  formData: FormData
): Promise<CustomerAuthState> {
  const parsed = otpSchema.safeParse({
    email: formData.get("email"),
    otp: formData.get("otp"),
    redirectTo: formData.get("redirectTo") || undefined,
  });

  if (!parsed.success) {
    return {
      requiresEmailVerification: true,
      pendingEmail: String(formData.get("email") || ""),
      error: parsed.error.issues[0].message,
    };
  }

  const { email, otp, redirectTo } = parsed.data;
  const normalizedEmail = email.toLowerCase();

  // Check local pending verification cookie first if in demo/dev fallback
  const pendingLocal = await getPendingVerificationCookie();
  if (pendingLocal && pendingLocal.email === normalizedEmail) {
    if (Date.now() > pendingLocal.expiresAt) {
      return {
        requiresEmailVerification: true,
        pendingEmail: normalizedEmail,
        error: "Your verification code has expired. Please request a new code.",
      };
    }
    if (pendingLocal.otp !== otp.trim()) {
      return {
        requiresEmailVerification: true,
        pendingEmail: normalizedEmail,
        devOtpHint: pendingLocal.otp,
        error: "Invalid verification code. Please check the 6-digit code and try again.",
      };
    }

    const verifiedCustomer: CustomerProfile = {
      id: pendingLocal.id,
      email: pendingLocal.email,
      fullName: pendingLocal.fullName,
      phone: pendingLocal.phone,
      emailVerified: true,
      verificationStatus: "not_started",
      latestSubmission: null,
    };
    await setFallbackVerifiedCookie(verifiedCustomer);
    await clearDevBypassContextCookie();
    return {
      success: true,
      customer: verifiedCustomer,
      redirectTo: sanitizeRedirectPath(redirectTo || pendingLocal.redirectTo),
    };
  }

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { data, error } = await supabase.auth.verifyOtp({
        email: normalizedEmail,
        token: otp.trim(),
        type: "signup",
      });

      if (error || !data.user) {
        return {
          requiresEmailVerification: true,
          pendingEmail: normalizedEmail,
          error:
            error?.message ||
            "Invalid or expired verification code. Please request a new code.",
        };
      }

      await clearDevBypassContextCookie();

      // Enforce strict customer/staff separation before exposing profile
      const { data: profileCheck } = await supabase
        .from("profiles")
        .select("is_staff")
        .eq("id", data.user.id)
        .maybeSingle();

      if (profileCheck?.is_staff) {
        await supabase.auth.signOut().catch(() => {});
        return {
          error:
            "This is a staff account. Please sign in through the Staff Portal (/staff/login).",
        };
      }

      const verifiedProfile = await getVerifiedCustomer();
      if (!verifiedProfile) {
        await supabase.auth.signOut().catch(() => {});
        return {
          requiresEmailVerification: true,
          pendingEmail: normalizedEmail,
          error: "Verification succeeded, please sign in with your email and password.",
        };
      }

      return {
        success: true,
        customer: verifiedProfile,
        redirectTo: sanitizeRedirectPath(redirectTo),
      };
    } catch {
      return {
        requiresEmailVerification: true,
        pendingEmail: normalizedEmail,
        error: "Unable to verify code right now. Please try again.",
      };
    }
  }

  return {
    requiresEmailVerification: true,
    pendingEmail: normalizedEmail,
    error: "Verification session expired or not found. Please register or request a new code.",
  };
}

export async function resendCustomerVerificationAction(
  email: string,
  redirectTo?: string
): Promise<{
  success?: boolean;
  message?: string;
  error?: string;
  cooldownSeconds?: number;
  devOtpHint?: string;
}> {
  const normalizedEmail = email.trim().toLowerCase();
  const pendingLocal = await getPendingVerificationCookie();
  const hasLocalPending = Boolean(
    pendingLocal && pendingLocal.email === normalizedEmail
  );
  const requesterKey = await resolveRequestIdentityKey();

  return resendCustomerVerificationCore({
    email: normalizedEmail,
    redirectTo,
    requesterKey,
    supabaseConfigured: isSupabaseConfigured(),
    allowDemoFallback: allowDemoFallback(),
    hasLocalPendingForEmail: hasLocalPending,
    refreshLocalPendingOtp: async (normEmail) => {
      const newOtp = String(Math.floor(100000 + Math.random() * 900000));
      await setPendingVerificationCookie({
        id: pendingLocal?.id || `local-${normEmail}`,
        email: normEmail,
        fullName: pendingLocal?.fullName || normEmail.split("@")[0],
        phone: pendingLocal?.phone || "",
        otp: newOtp,
        expiresAt: Date.now() + 15 * 60 * 1000,
        redirectTo: pendingLocal?.redirectTo || sanitizeRedirectPath(redirectTo),
      });
      return {
        success: true,
        message: `A fresh 6-digit verification code has been sent to ${normEmail}.`,
        cooldownSeconds: 60,
        devOtpHint: newOtp,
      };
    },
    createSupabase: createCustomerAuthAdapter,
  });
}

export async function requestCustomerPasswordResetAction(
  _prevState: CustomerAuthState,
  formData: FormData
): Promise<CustomerAuthState> {
  const email = String(formData.get("email") || "").trim();
  const redirectTo = String(formData.get("redirectTo") || "").trim() || undefined;
  const requesterKey = await resolveRequestIdentityKey();

  const res = await requestCustomerPasswordResetCore({
    email,
    redirectTo,
    requesterKey,
    supabaseConfigured: isSupabaseConfigured(),
    createSupabase: createCustomerAuthAdapter,
  });

  if (res.error) {
    return { error: res.error, cooldownSeconds: res.cooldownSeconds };
  }

  return {
    success: true,
    passwordResetSent: true,
    noticeMessage: res.message,
    cooldownSeconds: res.cooldownSeconds,
    pendingEmail: email.toLowerCase(),
  };
}

export async function updateCustomerPasswordAction(
  _prevState: CustomerAuthState,
  formData: FormData
): Promise<CustomerAuthState> {
  const parsed = updatePasswordSchema.safeParse({
    password: formData.get("password"),
    confirm_password: formData.get("confirm_password"),
    redirectTo: formData.get("redirectTo") || undefined,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  if (!isSupabaseConfigured()) {
    return { error: "Password reset service is currently unavailable." };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return {
        error:
          "Your password recovery session has expired. Please request a new reset link.",
      };
    }

    const { data: prof } = await supabase
      .from("profiles")
      .select("is_staff")
      .eq("id", user.id)
      .maybeSingle();

    if (prof?.is_staff) {
      await supabase.auth.signOut();
      return {
        error: "Staff passwords must be managed through the Staff Portal.",
      };
    }

    const { error } = await supabase.auth.updateUser({
      password: parsed.data.password,
    });
    if (error) {
      return { error: error.message || "Unable to update password right now." };
    }

    const verifiedProfile = await getVerifiedCustomer();
    return {
      success: true,
      customer: verifiedProfile ?? undefined,
      noticeMessage: "Your customer password has been updated successfully.",
      redirectTo: sanitizeRedirectPath(parsed.data.redirectTo),
    };
  } catch {
    return { error: "Unable to update password right now. Please try again." };
  }
}

export async function customerLoginAction(
  _prevState: CustomerAuthState,
  formData: FormData
): Promise<CustomerAuthState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    redirectTo: formData.get("redirectTo") || undefined,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const { email, password, redirectTo } = parsed.data;
  const normalizedEmail = email.toLowerCase();

  // If there is an unverified local pending registration for this email, block sign-in until verified
  const pendingLocal = await getPendingVerificationCookie();
  if (pendingLocal && pendingLocal.email === normalizedEmail) {
    return {
      requiresEmailVerification: true,
      pendingEmail: normalizedEmail,
      devOtpHint: pendingLocal.otp,
      error:
        "Your email address has not been verified yet. Please enter your 6-digit verification code below to activate your account.",
    };
  }

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });

      if (error) {
        if (/email not confirmed/i.test(error.message)) {
          return {
            requiresEmailVerification: true,
            pendingEmail: normalizedEmail,
            error:
              "Please verify ownership of your email address before signing in.",
          };
        }

        if (isNetworkFetchError(error.message)) {
          if (allowDemoFallback()) {
            const existingVerified = await getVerifiedCustomer();
            if (existingVerified && existingVerified.email === normalizedEmail) {
              return {
                success: true,
                customer: existingVerified,
                redirectTo: sanitizeRedirectPath(redirectTo),
              };
            }
            return {
              error:
                "No verified account found for this email in local offline mode. Please create an account and verify your email first.",
            };
          }
          return {
            error:
              "Unable to reach the authentication service right now. Please check your internet connection and try again.",
          };
        }

        return {
          error:
            error.message === "Invalid login credentials"
              ? "Invalid email or password."
              : error.message || "Unable to sign in. Please try again.",
        };
      }

      if (!data.user?.email_confirmed_at) {
        await supabase.auth.signOut();
        return {
          requiresEmailVerification: true,
          pendingEmail: normalizedEmail,
          error:
            "Please verify ownership of your email address before signing in.",
        };
      }

      // Check staff isolation
      const { data: profileCheck } = await supabase
        .from("profiles")
        .select("is_staff")
        .eq("id", data.user.id)
        .maybeSingle();

      if (profileCheck?.is_staff) {
        await supabase.auth.signOut();
        return {
          error:
            "This is a staff account. Please sign in through the Staff Portal (/staff/login).",
        };
      }

      const verifiedCustomer = await getVerifiedCustomer();
      if (!verifiedCustomer) {
        await supabase.auth.signOut();
        return {
          error: "Unable to load verified customer profile.",
        };
      }

      return {
        success: true,
        customer: verifiedCustomer,
        redirectTo: sanitizeRedirectPath(redirectTo),
      };
    } catch {
      return {
        error: "Authentication service error. Please try again.",
      };
    }
  }

  return {
    error: "Authentication service is currently unavailable.",
  };
}

export async function customerLogoutAction(): Promise<{ success: boolean }> {
  try {
    const cookieStore = await cookies();
    cookieStore.delete(CUSTOMER_SESSION_COOKIE);
    cookieStore.delete(CUSTOMER_PENDING_COOKIE);
    cookieStore.delete(DEV_EMAIL_BYPASS_COOKIE);
  } catch {
    // Ignore
  }
  try {
    if (isSupabaseConfigured()) {
      const supabase = await createClient();
      await supabase.auth.signOut();
    }
    return { success: true };
  } catch {
    return { success: true };
  }
}
