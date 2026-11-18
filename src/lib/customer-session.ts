import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { allowDemoFallback, isSupabaseConfigured } from "@/lib/public-data";

export type KycVerificationStatus =
  | "not_started"
  | "pending"
  | "verified"
  | "rejected";

export interface CustomerSubmissionSummary {
  id: string;
  refCode: string;
  submittedAt: string;
  decision: "pending" | "approved" | "rejected";
  rejectionReason?: string | null;
  idType?: string | null;
}

export interface CustomerProfile {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  emailVerified: boolean;
  verificationStatus: KycVerificationStatus;
  latestSubmission?: CustomerSubmissionSummary | null;
}

export const CUSTOMER_SESSION_COOKIE = "petfeb_customer_session";
export const CUSTOMER_PENDING_COOKIE = "petfeb_customer_pending_verify";

export async function getFallbackVerifiedCustomer(): Promise<CustomerProfile | null> {
  if (!allowDemoFallback()) return null;
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(CUSTOMER_SESSION_COOKIE)?.value;
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CustomerProfile>;
    if (
      parsed &&
      typeof parsed.email === "string" &&
      typeof parsed.fullName === "string" &&
      parsed.emailVerified === true
    ) {
      return {
        id: parsed.id || `local-${parsed.email}`,
        email: parsed.email,
        fullName: parsed.fullName,
        phone: parsed.phone || "",
        emailVerified: true,
        verificationStatus: parsed.verificationStatus || "not_started",
        latestSubmission: parsed.latestSubmission ?? null,
      };
    }
  } catch {
    // Ignore malformed cookie
  }
  return null;
}

/**
 * Returns the currently signed-in, email-verified customer profile.
 * Returns null for unauthenticated visitors, unverified email accounts, or staff accounts.
 */
export async function getVerifiedCustomer(): Promise<CustomerProfile | null> {
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser();

      if (!error && user) {
        // Must have verified email ownership
        if (!user.email_confirmed_at) {
          return null;
        }

        let { data: profile } = await supabase
          .from("profiles")
          .select("id, email, full_name, phone, is_staff, verification_status")
          .eq("id", user.id)
          .maybeSingle();

        // Staff accounts are strictly separated from customer accounts
        if (profile?.is_staff) {
          return null;
        }

        const meta = (user.user_metadata || {}) as Record<string, unknown>;
        const metaName =
          typeof meta.full_name === "string" ? meta.full_name.trim() : "";
        const metaPhone =
          typeof meta.phone === "string" ? meta.phone.trim() : "";

        // If profile row was not yet created, insert baseline row via RLS profiles_insert_own
        if (!profile && user.email) {
          const { data: inserted } = await supabase
            .from("profiles")
            .insert({
              id: user.id,
              email: user.email.toLowerCase(),
              full_name: metaName || user.email.split("@")[0],
              phone: metaPhone || null,
              is_staff: false,
              verification_status: "not_started",
            })
            .select("id, email, full_name, phone, is_staff, verification_status")
            .maybeSingle();
          profile = inserted ?? null;
        }

        // Fetch customer's own latest KYC submission via RLS
        const { data: latestSub } = await supabase
          .from("verification_submissions")
          .select("id, submitted_at, decision, rejection_reason, id_type")
          .eq("user_id", user.id)
          .order("submitted_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        const verificationStatus: KycVerificationStatus =
          (profile?.verification_status as KycVerificationStatus) ||
          (latestSub?.decision === "approved"
            ? "verified"
            : latestSub?.decision === "pending"
            ? "pending"
            : latestSub?.decision === "rejected"
            ? "rejected"
            : "not_started");

        return {
          id: user.id,
          email: profile?.email || user.email || "",
          fullName:
            profile?.full_name ||
            metaName ||
            (user.email ? user.email.split("@")[0] : "Customer"),
          phone: profile?.phone || metaPhone || "",
          emailVerified: true,
          verificationStatus,
          latestSubmission: latestSub
            ? {
                id: latestSub.id,
                refCode: `PET-BSV-2026-${latestSub.id.slice(0, 6).toUpperCase()}`,
                submittedAt: latestSub.submitted_at,
                decision: latestSub.decision as "pending" | "approved" | "rejected",
                rejectionReason: latestSub.rejection_reason,
                idType: latestSub.id_type,
              }
            : null,
        };
      }
    } catch {
      // Fall through to local dev fallback if permitted
    }
  }

  return getFallbackVerifiedCustomer();
}

/**
 * Enforces that the caller is an authenticated, email-verified customer (non-staff).
 */
export async function requireVerifiedCustomer(): Promise<CustomerProfile> {
  const customer = await getVerifiedCustomer();
  if (!customer || !customer.emailVerified) {
    throw new Error("Unauthorized: verified customer account required.");
  }
  return customer;
}

/**
 * Enforces that the caller is an authenticated, email-verified customer
 * whose Buy Small identity verification (KYC) has been approved by staff.
 */
export async function requireKycApprovedCustomer(): Promise<CustomerProfile> {
  const customer = await requireVerifiedCustomer();
  if (customer.verificationStatus !== "verified") {
    throw new Error(
      "Forbidden: Buy Small identity verification approval is required before accessing this feature."
    );
  }
  return customer;
}
