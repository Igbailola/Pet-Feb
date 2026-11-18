"use server";

import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSectionAction } from "@/lib/require-section";
import {
  getVerifiedCustomer,
  requireVerifiedCustomer,
  CUSTOMER_SESSION_COOKIE,
  type CustomerProfile,
} from "@/lib/customer-session";
import { allowDemoFallback, isSupabaseConfigured } from "@/lib/public-data";
import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity-log";

export type BuySmallApplicationInput = {
  fullName?: string;
  email?: string;
  phone?: string;
  address?: string;
  state?: string;
  idType: string;
  idNumber: string;
  employmentStatus?: string;
  monthlyIncome?: string;
  systemName?: string;
  downPayment?: number;
  monthlyRepayment?: number;
  documentFile?: File | null;
};

export type VerificationActionResult = {
  success?: boolean;
  error?: string;
  refCode?: string;
  submissionId?: string;
  status?: string;
};

function isNetworkFetchError(msg?: string): boolean {
  if (!msg) return false;
  return /fetch failed|enotfound|econnrefused|etimedout|network|und_err/i.test(msg);
}

/**
 * Authenticated Customer KYC Action (FormData variant supporting private document upload).
 * Only authenticated, email-verified customers with 'not_started' or 'rejected' KYC may submit.
 */
export async function submitCustomerKycAction(
  _prev: VerificationActionResult,
  formData: FormData
): Promise<VerificationActionResult> {
  const idType = (formData.get("idType") as string)?.trim() || "National ID (NIN)";
  const idNumber = (formData.get("idNumber") as string)?.trim() || "";
  const address = (formData.get("address") as string)?.trim() || undefined;
  const state = (formData.get("state") as string)?.trim() || undefined;
  const employmentStatus =
    (formData.get("employmentStatus") as string)?.trim() || undefined;
  const monthlyIncome =
    (formData.get("monthlyIncome") as string)?.trim() || undefined;
  const documentFile = formData.get("document_file") as File | null;

  return submitBuySmallVerificationAction({
    idType,
    idNumber,
    address,
    state,
    employmentStatus,
    monthlyIncome,
    documentFile,
  });
}

/**
 * Authenticated Customer KYC Submission.
 * Enforces:
 * 1. Caller is signed in and has verified email ownership (requireVerifiedCustomer).
 * 2. Caller is not a staff account.
 * 3. Current verification_status is 'not_started' or 'rejected' (blocks duplicates while 'pending' or 'verified').
 * 4. Uploads ID document to private 'kyc-documents/{uid}/...' bucket under caller's own RLS session.
 * 5. Keeps employmentStatus, monthlyIncome, address, and state optional.
 */
export async function submitBuySmallVerificationAction(
  input: BuySmallApplicationInput
): Promise<VerificationActionResult> {
  let customer: CustomerProfile;
  try {
    customer = await requireVerifiedCustomer();
  } catch {
    return {
      error:
        "Please sign in and verify your email address in your Customer Account before submitting identity verification.",
    };
  }

  if (customer.verificationStatus === "pending") {
    return {
      error:
        "You already have an identity verification submission under review. Duplicate submissions are not permitted while pending.",
    };
  }

  if (customer.verificationStatus === "verified") {
    return {
      error: "Your identity verification is already approved.",
    };
  }

  const idType = input.idType?.trim() || "National ID (NIN)";
  const idNumber = input.idNumber?.trim();

  if (!idNumber || idNumber.length < 4) {
    return { error: "Please provide a valid government ID / NIN number." };
  }

  const saveLocalPendingFallback = async (): Promise<VerificationActionResult> => {
    const fakeId = `${Date.now().toString(16).slice(-6)}00-0000-4000-8000-000000000000`;
    const refCode = `PET-BSV-2026-${fakeId.slice(0, 6).toUpperCase()}`;
    const updatedCustomer: CustomerProfile = {
      ...customer,
      verificationStatus: "pending",
      latestSubmission: {
        id: fakeId,
        refCode,
        submittedAt: new Date().toISOString(),
        decision: "pending",
        rejectionReason: null,
        idType,
      },
    };
    try {
      const cookieStore = await cookies();
      cookieStore.set(CUSTOMER_SESSION_COOKIE, JSON.stringify(updatedCustomer), {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
      });
    } catch {
      // Ignore
    }
    return {
      success: true,
      submissionId: fakeId,
      refCode,
      status: "pending",
    };
  };

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();

      // Upload ID document to private kyc-documents bucket if file provided
      let docPath = `${customer.id}/${Date.now()}-${idType
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "-")}.pdf`;

      if (input.documentFile && input.documentFile.size > 0) {
        if (input.documentFile.size > 5 * 1024 * 1024) {
          return { error: "Identity document file must be 5 MB or smaller." };
        }
        const ext =
          input.documentFile.name.split(".").pop()?.toLowerCase() || "jpg";
        const allowedExts = ["jpg", "jpeg", "png", "webp", "pdf"];
        const safeExt = allowedExts.includes(ext) ? ext : "jpg";
        docPath = `${customer.id}/${Date.now()}-${idType
          .toLowerCase()
          .replace(/[^a-z0-9]/g, "-")}.${safeExt}`;

        const { error: uploadErr } = await supabase.storage
          .from("kyc-documents")
          .upload(docPath, input.documentFile, {
            contentType: input.documentFile.type || "application/octet-stream",
            upsert: false,
          });

        if (uploadErr) {
          if (isNetworkFetchError(uploadErr.message) && allowDemoFallback()) {
            return saveLocalPendingFallback();
          }
          return {
            error: `Could not upload identity document: ${uploadErr.message}`,
          };
        }
      }

      const baseSubmission = {
        user_id: customer.id,
        id_document_path: docPath,
        decision: "pending" as const,
      };

      const submissionPayload = {
        ...baseSubmission,
        id_type: idType,
        id_number: idNumber,
        employment_status: input.employmentStatus?.trim() || null,
        monthly_income: input.monthlyIncome?.trim() || null,
        address: input.address?.trim() || null,
        state: input.state?.trim() || null,
        system_name: input.systemName?.trim() || null,
        down_payment:
          typeof input.downPayment === "number" &&
          Number.isFinite(input.downPayment)
            ? input.downPayment
            : null,
        monthly_repayment:
          typeof input.monthlyRepayment === "number" &&
          Number.isFinite(input.monthlyRepayment)
            ? input.monthlyRepayment
            : null,
      };

      let { data: submission, error: subError } = await supabase
        .from("verification_submissions")
        .insert(submissionPayload)
        .select("id")
        .single();

      if (subError && subError.message?.includes("does not exist")) {
        const retry = await supabase
          .from("verification_submissions")
          .insert(baseSubmission)
          .select("id")
          .single();
        submission = retry.data;
        subError = retry.error;
      }

      if (subError) {
        if (isNetworkFetchError(subError.message) && allowDemoFallback()) {
          return saveLocalPendingFallback();
        }
        return { error: `Submission failed: ${subError.message}` };
      }

      if (!submission) {
        return { error: "Submission failed: no submission record returned." };
      }

      const refCode = `PET-BSV-2026-${submission.id.slice(0, 6).toUpperCase()}`;

      revalidatePath("/account");
      revalidatePath("/buy-small");
      revalidatePath("/admin/verifications");
      revalidatePath("/admin");

      return {
        success: true,
        submissionId: submission.id,
        refCode,
        status: "pending",
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "";
      if (isNetworkFetchError(msg) && allowDemoFallback()) {
        return saveLocalPendingFallback();
      }
      return {
        error: "Unable to submit identity verification right now. Please try again.",
      };
    }
  }

  if (allowDemoFallback()) {
    return saveLocalPendingFallback();
  }

  return {
    error: "Verification service is currently unavailable.",
  };
}

/**
 * Admin action: Approve or reject customer verification submission.
 * Restricted strictly to staff holding the 'verifications' section.
 */
export async function reviewVerificationAction({
  submissionId,
  decision,
  rejectionReason,
}: {
  submissionId: string;
  decision: "approved" | "rejected";
  rejectionReason?: string;
}): Promise<VerificationActionResult> {
  const staff = await requireSectionAction("verifications");

  if (decision === "rejected" && !rejectionReason?.trim()) {
    return {
      error: "A rejection reason is required when rejecting verification.",
    };
  }

  const supabase = await createClient();

  const updateData = {
    decision,
    reviewer_id: staff.id,
    decided_at: new Date().toISOString(),
    rejection_reason: decision === "rejected" ? rejectionReason?.trim() : null,
  };

  const { error } = await supabase
    .from("verification_submissions")
    .update(updateData)
    .eq("id", submissionId);

  if (error) {
    return { error: error.message };
  }

  await logActivity({
    userId: staff.id,
    section: "verifications",
    action:
      decision === "approved"
        ? "approved customer verification"
        : "rejected customer verification",
    entityType: "verification",
    entityId: submissionId,
    entityName: `Decision: ${decision.toUpperCase()}`,
  });

  revalidatePath("/admin/verifications");
  revalidatePath(`/admin/verifications/${submissionId}`);
  revalidatePath("/admin");
  revalidatePath("/account");
  revalidatePath("/buy-small");

  return { success: true };
}

/**
 * Admin action: Delete customer verification submission.
 * Restricted strictly to staff holding the 'verifications' section.
 */
export async function deleteVerificationAction(
  submissionId: string
): Promise<VerificationActionResult> {
  const staff = await requireSectionAction("verifications");

  const adminClient = createAdminClient();

  const { data: sub } = await adminClient
    .from("verification_submissions")
    .select("id, id_document_path, profiles(full_name, email)")
    .eq("id", submissionId)
    .maybeSingle();

  const applicant = (
    Array.isArray(sub?.profiles) ? sub?.profiles[0] : sub?.profiles
  ) as {
    full_name?: string | null;
    email?: string | null;
  } | null;

  const applicantName =
    applicant?.full_name || applicant?.email || "Verification record";

  const { error } = await adminClient
    .from("verification_submissions")
    .delete()
    .eq("id", submissionId);

  if (error) {
    return { error: error.message };
  }

  await logActivity({
    userId: staff.id,
    section: "verifications",
    action: "deleted customer verification",
    entityType: "verification",
    entityId: submissionId,
    entityName: `Applicant: ${applicantName}`,
  });

  revalidatePath("/admin/verifications");
  revalidatePath("/admin");
  revalidatePath("/account");
  revalidatePath("/buy-small");

  return { success: true };
}

/**
 * Authenticated-only verification status lookup.
 * Never queries arbitrary emails, phones, or IDs for unauthenticated visitors.
 * Only returns the currently authenticated customer's own verification status.
 */
export async function lookupVerificationStatusAction(): Promise<{
  found: boolean;
  status?: string;
  fullName?: string;
  email?: string;
  submittedAt?: string;
  rejectionReason?: string | null;
  refCode?: string;
  message?: string;
}> {
  const customer = await getVerifiedCustomer();
  if (!customer) {
    return {
      found: false,
      message:
        "Please sign in to your verified Customer Account (/account) to view your identity verification status.",
    };
  }

  return {
    found: true,
    status: customer.verificationStatus,
    fullName: customer.fullName,
    email: customer.email,
    submittedAt: customer.latestSubmission?.submittedAt,
    rejectionReason: customer.latestSubmission?.rejectionReason,
    refCode: customer.latestSubmission?.refCode,
    message:
      customer.verificationStatus === "verified"
        ? "Your identity verification is approved and active for Buy Small financing!"
        : customer.verificationStatus === "pending"
        ? "Your identity verification is currently under review by the Pet-Feb verification desk."
        : customer.verificationStatus === "rejected"
        ? `Your identity verification was not approved: ${
            customer.latestSubmission?.rejectionReason || "Please review and resubmit."
          }`
        : "You have not submitted identity verification for Buy Small yet.",
  };
}
