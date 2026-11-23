"use server";

import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSessionUser, requireStaff } from "@/lib/session";
import { logActivity } from "@/lib/activity-log";
import {
  signStaffSessionVersion,
  STAFF_SESSION_VERSION_COOKIE,
} from "@/lib/staff-session-token";
import { redirect } from "next/navigation";
import { z } from "zod";

const loginSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

export type LoginState = {
  error?: string;
  fieldErrors?: Record<string, string[]>;
};

export async function loginAction(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    email: (formData.get("email") as string)?.trim().toLowerCase(),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const { email, password } = parsed.data;
  const supabase = await createClient();

  let signInRes = await supabase.auth.signInWithPassword({ email, password });
  if (signInRes.error && /fetch failed|network|timeout/i.test(signInRes.error.message)) {
    await new Promise((r) => setTimeout(r, 600));
    signInRes = await supabase.auth.signInWithPassword({ email, password });
  }

  if (signInRes.error) {
    const error = signInRes.error;
    if (error.status === 400 || /invalid login credentials/i.test(error.message)) {
      return {
        error: "Invalid email or password.",
      };
    }
    if (error.status === 429 || /rate limit|too many/i.test(error.message)) {
      return { error: "Too many sign-in attempts. Please wait a minute and try again." };
    }
    if (/email not confirmed/i.test(error.message)) {
      return { error: "This email is not confirmed. Check your inbox for the activation link." };
    }
    if (/fetch failed/i.test(error.message)) {
      return {
        error:
          "Network connection issue reaching authentication service. Please check your internet connection and try again.",
      };
    }
    return { error: "Sign-in failed. Please verify your credentials and try again." };
  }

  const signedAuthUser = signInRes.data.user;
  let profileSessionVersion = 1;
  if (signedAuthUser) {
    const statusRes = await supabase
      .from("profiles")
      .select("is_staff, account_status, full_name, session_version")
      .eq("id", signedAuthUser.id)
      .maybeSingle();

    if (typeof statusRes.data?.session_version === "number") {
      profileSessionVersion = statusRes.data.session_version;
    }

    const accountStatus = statusRes.data?.account_status as string | undefined;
    if (statusRes.data?.is_staff && accountStatus && accountStatus !== "active") {
      try {
        const adminClient = createAdminClient();
        await adminClient.from("activity_logs").insert({
          user_id: signedAuthUser.id,
          section: "cms",
          action: `blocked staff login (${accountStatus})`,
          entity_type: "staff_auth",
          entity_id: signedAuthUser.id,
          entity_name: `Account status: ${accountStatus}`,
          actor_name_snapshot: statusRes.data.full_name ?? email,
          actor_email_snapshot: email,
          outcome: "denied",
        });
      } catch {
        // Graceful if new log columns are pending remote migration
      }
      await supabase.auth.signOut();
      (await cookies()).delete(STAFF_SESSION_VERSION_COOKIE);
      if (accountStatus === "suspended") {
        return {
          error:
            "Your staff account is temporarily suspended. Contact a Super Admin to review your access.",
        };
      }
      if (accountStatus === "deactivated") {
        return {
          error:
            "Your staff account has been deactivated. Contact a Super Admin if reactivation is required.",
        };
      }
      return {
        error:
          "Your staff account has not completed invitation activation yet. Use your activation email link.",
      };
    }

    // Bind signed session_version cookie BEFORE calling getSessionUser(); fail closed if signing secret is unconfigured
    try {
      const signedSv = await signStaffSessionVersion(signedAuthUser.id, profileSessionVersion);
      (await cookies()).set(STAFF_SESSION_VERSION_COOKIE, signedSv, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
        maxAge: 60 * 60 * 24 * 14,
      });
    } catch {
      await supabase.auth.signOut();
      (await cookies()).delete(STAFF_SESSION_VERSION_COOKIE);
      return {
        error:
          "Staff session signing is not configured in this environment. Contact a system administrator.",
      };
    }
  }

  // Verify active staff account & resolve permissions
  const staffUser = await getSessionUser();
  if (!staffUser) {
    await supabase.auth.signOut();
    (await cookies()).delete(STAFF_SESSION_VERSION_COOKIE);
    return {
      error: "This account does not have active staff portal access.",
    };
  }

  try {
    const nowIso = new Date().toISOString();
    const adminClient = createAdminClient();
    await adminClient
      .from("profiles")
      .update({ last_login_at: nowIso, last_activity_at: nowIso })
      .eq("id", staffUser.id);
  } catch {
    // Non-fatal if pre-migration or service key unset
  }

  await logActivity({
    userId: staffUser.id,
    section: "cms",
    action: "signed in to staff portal",
    entityType: "staff_auth",
    entityId: staffUser.id,
    entityName: staffUser.fullName ?? staffUser.email,
    actorName: staffUser.fullName,
    actorEmail: staffUser.email,
    department: staffUser.department,
    outcome: "success",
  });

  const next = formData.get("next");
  const safeNext =
    typeof next === "string" && next.startsWith("/admin") && !next.startsWith("//")
      ? next
      : "/admin";
  redirect(safeNext);
}

export async function logoutAction() {
  const supabase = await createClient();
  const staffUser = await getSessionUser();
  if (staffUser) {
    await logActivity({
      userId: staffUser.id,
      section: "cms",
      action: "signed out of staff portal",
      entityType: "staff_auth",
      entityId: staffUser.id,
      entityName: staffUser.fullName ?? staffUser.email,
      actorName: staffUser.fullName,
      actorEmail: staffUser.email,
      department: staffUser.department,
      outcome: "success",
    });
  }
  await supabase.auth.signOut();
  (await cookies()).delete(STAFF_SESSION_VERSION_COOKIE);
  redirect("/staff/login?logged_out=true");
}

export async function changePasswordAction(
  _prev: { success?: boolean; error?: string },
  formData: FormData
): Promise<{ success?: boolean; error?: string }> {
  const user = await requireStaff();

  const password = formData.get("password") as string;
  const confirmPassword = formData.get("confirm_password") as string;

  if (!password || password.length < 8) {
    return { error: "Password must be at least 8 characters" };
  }
  if (password !== confirmPassword) {
    return { error: "Passwords do not match" };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    return { error: error.message };
  }

  await logActivity({
    userId: user.id,
    section: "cms",
    action: "updated staff password",
    entityType: "staff_auth",
    entityId: user.id,
    entityName: user.fullName ?? user.email,
    actorName: user.fullName,
    actorEmail: user.email,
    department: user.department,
    outcome: "success",
  });

  return { success: true };
}
