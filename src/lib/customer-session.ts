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
  selectedDocumentType?: string | null;
  detectedDocumentType?: string | null;
  documentTypeStatus?: string | null;
  documentDetectionConfidence?: number | null;
  documentDetectionReason?: string | null;
  documentQualityStatus?: string | null;
  documentQualityIssues?: string[] | null;
  authenticityStatus?: string | null;
  replacementRequested?: boolean | null;
  replacementRequestReason?: string | null;
}

export interface CustomerProfile {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  emailVerified: boolean;
  verificationStatus: KycVerificationStatus;
  latestSubmission?: CustomerSubmissionSummary | null;
  /**
   * Storage path of the customer's avatar in the `customer-avatars` bucket,
   * e.g. `<user_id>/avatar.webp`. Never a signed URL — always resolve at render time.
   * Null when no avatar has been uploaded.
   */
  avatarPath?: string | null;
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
        avatarPath: parsed.avatarPath ?? null,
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
          .select("id, email, full_name, phone, is_staff, verification_status, avatar_path")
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
            .select("id, email, full_name, phone, is_staff, verification_status, avatar_path")
            .maybeSingle();
          profile = inserted ?? null;
        }

        // Fetch customer's own latest KYC submission via RLS (with pre-migration fallback)
        type LatestSubmissionRow = {
          id: string;
          submitted_at: string;
          decision: string;
          rejection_reason: string | null;
          id_type: string | null;
          selected_document_type?: string | null;
          detected_document_type?: string | null;
          document_type_status?: string | null;
          document_detection_confidence?: number | null;
          document_detection_reason?: string | null;
          document_quality_status?: string | null;
          document_quality_issues?: unknown;
          authenticity_status?: string | null;
          replacement_requested?: boolean | null;
          replacement_request_reason?: string | null;
        };

        let latestSub: LatestSubmissionRow | null = null;
        const extendedQuery = await supabase
          .from("verification_submissions")
          .select(
            "id, submitted_at, decision, rejection_reason, id_type, selected_document_type, detected_document_type, document_type_status, document_detection_confidence, document_detection_reason, document_quality_status, document_quality_issues, authenticity_status, replacement_requested, replacement_request_reason"
          )
          .eq("user_id", user.id)
          .order("submitted_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (!extendedQuery.error) {
          latestSub = extendedQuery.data as LatestSubmissionRow | null;
        } else {
          const fallbackQuery = await supabase
            .from("verification_submissions")
            .select("id, submitted_at, decision, rejection_reason, id_type")
            .eq("user_id", user.id)
            .order("submitted_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          latestSub = fallbackQuery.data as LatestSubmissionRow | null;
        }

        const verificationStatus: KycVerificationStatus =
          (profile?.verification_status as KycVerificationStatus) ||
          (latestSub?.decision === "approved"
            ? "verified"
            : latestSub?.decision === "pending"
            ? "pending"
            : latestSub?.decision === "rejected"
            ? "rejected"
            : "not_started");

        const qualityIssues = Array.isArray(latestSub?.document_quality_issues)
          ? latestSub.document_quality_issues.filter(
              (item): item is string => typeof item === "string"
            )
          : null;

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
          avatarPath: (profile as { avatar_path?: string | null } | null)?.avatar_path ?? null,
          latestSubmission: latestSub
            ? {
                id: latestSub.id,
                refCode: `PET-BSV-2026-${latestSub.id.slice(0, 6).toUpperCase()}`,
                submittedAt: latestSub.submitted_at,
                decision: latestSub.decision as "pending" | "approved" | "rejected",
                rejectionReason: latestSub.rejection_reason,
                idType: latestSub.id_type,
                selectedDocumentType: latestSub.selected_document_type ?? null,
                detectedDocumentType: latestSub.detected_document_type ?? null,
                documentTypeStatus: latestSub.document_type_status ?? null,
                documentDetectionConfidence:
                  latestSub.document_detection_confidence ?? null,
                documentDetectionReason:
                  latestSub.document_detection_reason ?? null,
                documentQualityStatus: latestSub.document_quality_status ?? null,
                documentQualityIssues: qualityIssues,
                authenticityStatus: latestSub.authenticity_status ?? null,
                replacementRequested: latestSub.replacement_requested ?? null,
                replacementRequestReason:
                  latestSub.replacement_request_reason ?? null,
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
