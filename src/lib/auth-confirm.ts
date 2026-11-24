import type { EmailOtpType } from "@supabase/supabase-js";
import { sanitizeRelativeRedirectPath } from "@/lib/app-url";

export const SUPPORTED_EMAIL_OTP_TYPES = [
  "signup",
  "email",
  "recovery",
  "email_change",
] as const satisfies readonly EmailOtpType[];

export interface AuthConfirmSupabaseLike {
  auth: {
    verifyOtp: (params: {
      type: EmailOtpType;
      token_hash: string;
    }) => Promise<{ data?: { user?: { id: string } | null }; error: { message?: string } | null }>;
    exchangeCodeForSession?: (
      authCode: string
    ) => Promise<{ data?: { user?: { id: string } | null }; error: { message?: string } | null }>;
    getUser?: () => Promise<{ data: { user: { id: string } | null } }>;
    signOut: () => Promise<{ error?: unknown }>;
  };
  isUserStaff?: (userId: string) => Promise<boolean>;
}

export interface HandleAuthConfirmResult {
  redirectPath: string;
  clearDevBypassCookie: boolean;
  verifiedType?: EmailOtpType | "pkce";
  errorCode?:
    | "expired_link"
    | "already_verified"
    | "invalid_or_expired_link"
    | "staff_portal_required";
}

function classifyAuthError(
  errorMessage?: string | null,
  errorCodeParam?: string | null
): "expired_link" | "already_verified" | "invalid_or_expired_link" {
  const combined = `${errorCodeParam || ""} ${errorMessage || ""}`.toLowerCase();
  if (combined.includes("expired") || combined.includes("otp_expired")) {
    return "expired_link";
  }
  if (
    combined.includes("already confirmed") ||
    combined.includes("already verified") ||
    combined.includes("user already")
  ) {
    return "already_verified";
  }
  return "invalid_or_expired_link";
}

function appendQueryParam(path: string, key: string, value: string): string {
  const hashIndex = path.indexOf("#");
  const baseAndQuery = hashIndex >= 0 ? path.slice(0, hashIndex) : path;
  const hash = hashIndex >= 0 ? path.slice(hashIndex) : "";
  const sep = baseAndQuery.includes("?") ? "&" : "?";
  return `${baseAndQuery}${sep}${encodeURIComponent(key)}=${encodeURIComponent(value)}${hash}`;
}

export function isSupportedOtpType(value: string | null): value is EmailOtpType {
  if (!value) return false;
  return (SUPPORTED_EMAIL_OTP_TYPES as readonly string[]).includes(value);
}

/**
 * Handles Supabase Auth email confirmation, PKCE code exchange, and password recovery callbacks.
 * Rejects open redirects and keeps staff logins isolated from customer portal access.
 */
export async function handleAuthConfirmRequest(input: {
  searchParams: URLSearchParams;
  supabaseConfigured: boolean;
  createSupabase: () => Promise<AuthConfirmSupabaseLike>;
}): Promise<HandleAuthConfirmResult> {
  const { searchParams, supabaseConfigured } = input;

  const safeNext = sanitizeRelativeRedirectPath(
    searchParams.get("next"),
    "/account",
    ["/admin", "/staff", "/api"]
  );

  // Check explicit error parameters forwarded by Supabase Auth redirect
  const upstreamError = searchParams.get("error");
  const upstreamErrorCode = searchParams.get("error_code");
  const upstreamErrorDesc = searchParams.get("error_description");
  if (upstreamError || upstreamErrorCode) {
    const classified = classifyAuthError(
      upstreamErrorDesc || upstreamError,
      upstreamErrorCode
    );
    if (classified === "already_verified") {
      return {
        redirectPath: `/account?mode=signin&notice=already_verified&next=${encodeURIComponent(
          safeNext
        )}`,
        clearDevBypassCookie: false,
        errorCode: "already_verified",
      };
    }
    return {
      redirectPath: `/account?mode=verify&error=${classified}&next=${encodeURIComponent(
        safeNext
      )}`,
      clearDevBypassCookie: false,
      errorCode: classified,
    };
  }

  const tokenHash = searchParams.get("token_hash")?.trim() || null;
  const rawType = searchParams.get("type")?.trim() || null;
  const code = searchParams.get("code")?.trim() || null;

  if (!supabaseConfigured || (!tokenHash && !code) || (tokenHash && !isSupportedOtpType(rawType))) {
    return {
      redirectPath: `/account?mode=verify&error=invalid_or_expired_link&next=${encodeURIComponent(
        safeNext
      )}`,
      clearDevBypassCookie: false,
      errorCode: "invalid_or_expired_link",
    };
  }

  try {
    const supabase = await input.createSupabase();
    let verifiedUserId: string | null = null;
    let errorMessage: string | null = null;
    let verifiedKind: EmailOtpType | "pkce" = "signup";

    if (tokenHash && isSupportedOtpType(rawType)) {
      const res = await supabase.auth.verifyOtp({
        type: rawType,
        token_hash: tokenHash,
      });
      if (res.error) {
        errorMessage = res.error.message || "Invalid or expired verification link.";
      } else {
        verifiedUserId = res.data?.user?.id ?? null;
        verifiedKind = rawType;
      }
    } else if (code && supabase.auth.exchangeCodeForSession) {
      const res = await supabase.auth.exchangeCodeForSession(code);
      if (res.error) {
        errorMessage = res.error.message || "Invalid or expired verification code.";
      } else {
        verifiedUserId = res.data?.user?.id ?? null;
        verifiedKind = rawType === "recovery" ? "recovery" : "pkce";
      }
    } else {
      return {
        redirectPath: `/account?mode=verify&error=invalid_or_expired_link&next=${encodeURIComponent(
          safeNext
        )}`,
        clearDevBypassCookie: false,
        errorCode: "invalid_or_expired_link",
      };
    }

    if (errorMessage) {
      const classified = classifyAuthError(errorMessage, null);
      if (classified === "already_verified") {
        return {
          redirectPath: `/account?mode=signin&notice=already_verified&next=${encodeURIComponent(
            safeNext
          )}`,
          clearDevBypassCookie: false,
          errorCode: "already_verified",
        };
      }
      return {
        redirectPath: `/account?mode=verify&error=${classified}&next=${encodeURIComponent(
          safeNext
        )}`,
        clearDevBypassCookie: false,
        errorCode: classified,
      };
    }

    if (!verifiedUserId && supabase.auth.getUser) {
      const uRes = await supabase.auth.getUser();
      verifiedUserId = uRes.data?.user?.id ?? null;
    }

    if (verifiedUserId && supabase.isUserStaff) {
      const isStaff = await supabase.isUserStaff(verifiedUserId);
      if (isStaff) {
        await supabase.auth.signOut().catch(() => {});
        return {
          redirectPath: "/staff/login?reason=staff_portal_required",
          clearDevBypassCookie: true,
          errorCode: "staff_portal_required",
        };
      }
    }

    if (verifiedKind === "recovery") {
      return {
        redirectPath: `/account?mode=reset_password&next=${encodeURIComponent(safeNext)}`,
        clearDevBypassCookie: true,
        verifiedType: "recovery",
      };
    }

    return {
      redirectPath: appendQueryParam(safeNext, "verified", "1"),
      clearDevBypassCookie: true,
      verifiedType: verifiedKind,
    };
  } catch {
    return {
      redirectPath: `/account?mode=verify&error=invalid_or_expired_link&next=${encodeURIComponent(
        safeNext
      )}`,
      clearDevBypassCookie: false,
      errorCode: "invalid_or_expired_link",
    };
  }
}
