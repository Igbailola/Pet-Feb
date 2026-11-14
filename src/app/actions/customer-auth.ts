"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export interface CustomerProfile {
  id: string;
  email: string;
  fullName: string;
  phone: string;
}

export type CustomerAuthState = {
  error?: string;
  success?: boolean;
  customer?: CustomerProfile;
  redirectTo?: string;
};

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
      .min(6, "Password must be at least 6 characters.")
      .max(72, "Password must be at most 72 characters."),
    confirm_password: z.string(),
    redirectTo: z.string().optional(),
  })
  .refine((data) => data.password === data.confirm_password, {
    message: "Passwords do not match.",
    path: ["confirm_password"],
  });

function sanitizeRedirectPath(raw?: string): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return "/account";
  }
  return raw;
}

export async function getCustomerProfileAction(): Promise<CustomerProfile | null> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) return null;

    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", user.id)
      .maybeSingle();

    const meta = (user.user_metadata || {}) as Record<string, unknown>;
    const fullName =
      profile?.full_name ||
      (typeof meta.full_name === "string" ? meta.full_name : "") ||
      (user.email ? user.email.split("@")[0] : "Customer");
    const phone = typeof meta.phone === "string" ? meta.phone : "";

    return {
      id: user.id,
      email: user.email ?? "",
      fullName,
      phone,
    };
  } catch {
    return null;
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

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });

    if (error || !data.user) {
      return {
        error:
          error?.message === "Invalid login credentials"
            ? "Invalid email or password. Please check your credentials or create a new account."
            : error?.message || "Unable to sign in. Please try again.",
      };
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", data.user.id)
      .maybeSingle();

    const meta = (data.user.user_metadata || {}) as Record<string, unknown>;
    const customer: CustomerProfile = {
      id: data.user.id,
      email: data.user.email ?? parsed.data.email,
      fullName:
        profile?.full_name ||
        (typeof meta.full_name === "string" ? meta.full_name : "") ||
        parsed.data.email.split("@")[0],
      phone: typeof meta.phone === "string" ? meta.phone : "",
    };

    return {
      success: true,
      customer,
      redirectTo: sanitizeRedirectPath(parsed.data.redirectTo),
    };
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : "Authentication service error. Please try again.",
    };
  }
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

  try {
    let createdUserId: string | null = null;

    // Use admin client if service role key is present so customer email is confirmed immediately for Buy Now
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const admin = createAdminClient();
      const { data: created, error: createErr } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name, phone },
      });

      if (createErr || !created.user) {
        const msg = createErr?.message ?? "Could not create customer account.";
        if (/already|registered|exists/i.test(msg)) {
          return {
            error:
              "An account with this email already exists. Please switch to the Sign In tab to continue.",
          };
        }
        return { error: msg };
      }

      createdUserId = created.user.id;

      // Ensure customer profile row exists with is_staff = false
      await admin.from("profiles").upsert(
        {
          id: createdUserId,
          full_name,
          is_staff: false,
        },
        { onConflict: "id" }
      );
    } else {
      const supabase = await createClient();
      const { data: signUpData, error: signUpErr } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name, phone },
        },
      });

      if (signUpErr || !signUpData.user) {
        return {
          error: signUpErr?.message || "Could not create customer account.",
        };
      }
      createdUserId = signUpData.user.id;
    }

    // Sign in the newly registered customer
    const supabase = await createClient();
    const { error: signInErr } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (signInErr) {
      return {
        error:
          "Your account was created, but automatic sign-in failed. Please sign in with your email and password.",
      };
    }

    return {
      success: true,
      customer: {
        id: createdUserId || "",
        email,
        fullName: full_name,
        phone,
      },
      redirectTo: sanitizeRedirectPath(redirectTo),
    };
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : "Unable to complete registration. Please try again.",
    };
  }
}

export async function customerLogoutAction(): Promise<{ success: boolean }> {
  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
    return { success: true };
  } catch {
    return { success: false };
  }
}

