"use server";

import { createClient } from "@/lib/supabase/server";
import { getSessionUser, requireStaff } from "@/lib/session";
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

  // Try initial sign in with retry for transient fetch failed / network blip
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
      return { error: "This email is not confirmed. Check your inbox for the confirmation link." };
    }
    if (/fetch failed/i.test(error.message)) {
      return {
        error:
          "Network connection issue reaching authentication service. Please check your internet connection and try again.",
      };
    }
    return { error: "Sign-in failed. Please verify your credentials and try again." };
  }

  // Verify that the authenticated user is an authorized staff member via RLS
  const staffUser = await getSessionUser();
  if (!staffUser) {
    await supabase.auth.signOut();
    return {
      error: "This account does not have staff portal access.",
    };
  }

  const next = formData.get("next");
  const safeNext =
    typeof next === "string" && next.startsWith("/admin") && !next.startsWith("//")
      ? next
      : "/admin";
  redirect(safeNext);
}

export async function logoutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/staff/login?logged_out=true");
}

export async function changePasswordAction(
  _prev: { success?: boolean; error?: string },
  formData: FormData
): Promise<{ success?: boolean; error?: string }> {
  await requireStaff();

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

  return { success: true };
}
