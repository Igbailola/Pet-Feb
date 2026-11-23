"use server";

import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  requireAnyPermissionAction,
  requirePermissionAction,
} from "@/lib/require-section";
import type { SessionUser } from "@/lib/session";
import {
  getVerifiedCustomer,
  requireVerifiedCustomer,
  CUSTOMER_SESSION_COOKIE,
  type CustomerProfile,
} from "@/lib/customer-session";
import { allowDemoFallback, isSupabaseConfigured } from "@/lib/public-data";
import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity-log";
import { dispatchBuySmallNotification } from "@/services/buy-small/notifications";
import { runKycDocumentAnalysis } from "@/services/kyc/pipeline";
import { runAuthenticityStage } from "@/services/kyc/authenticity";
import {
  formatDocumentTypeLabel,
  isAuthenticityFailed,
  isKycDetectionSchemaPendingError,
  requiresManualOverrideForApproval,
  requiresManualReviewForPendingAuthenticity,
  type AuthenticityStatus,
  type DetectedDocumentType,
  type DocumentQualityStatus,
  type DocumentTypeStatus,
  type KycDocumentType,
} from "@/services/kyc/types";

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
  documentTypeStatus?: DocumentTypeStatus;
  detectedDocumentType?: DetectedDocumentType;
  selectedDocumentType?: KycDocumentType;
  documentQualityStatus?: DocumentQualityStatus;
  documentDetectionReason?: string;
  documentDetectionConfidence?: number;
  authenticityStatus?: AuthenticityStatus;
  canReplaceDocument?: boolean;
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

  const latestSub = customer.latestSubmission;
  const isReplacementAllowed =
    customer.verificationStatus === "pending" &&
    Boolean(
      latestSub?.replacementRequested ||
        latestSub?.documentTypeStatus === "mismatch" ||
        latestSub?.documentTypeStatus === "unreadable"
    );

  if (customer.verificationStatus === "pending" && !isReplacementAllowed) {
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

  if (!input.documentFile || input.documentFile.size === 0) {
    return {
      error:
        "Please upload a clear photo or PDF copy of your selected identity document.",
    };
  }

  if (input.documentFile.size > 5 * 1024 * 1024) {
    return { error: "Identity document file must be 5 MB or smaller." };
  }

  const fileBuffer = Buffer.from(await input.documentFile.arrayBuffer());
  const analysis = await runKycDocumentAnalysis({
    buffer: fileBuffer,
    selectedRawType: idType,
    userId: customer.id,
  });

  if (!analysis.fileSupported || !analysis.canonicalExt) {
    return {
      error:
        analysis.detectionReason ||
        "Unsupported file type. Please upload a valid JPG, PNG, WebP, or PDF identity document.",
    };
  }

  const canReplaceDocument =
    analysis.documentTypeStatus === "mismatch" ||
    analysis.documentTypeStatus === "unreadable";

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
        selectedDocumentType: analysis.selectedDocumentType,
        detectedDocumentType: analysis.detectedDocumentType,
        documentTypeStatus: analysis.documentTypeStatus,
        documentDetectionConfidence: analysis.confidence,
        documentDetectionReason: analysis.detectionReason,
        documentQualityStatus: analysis.qualityStatus,
        documentQualityIssues: analysis.qualityIssues,
        authenticityStatus: analysis.authenticityStatus,
        replacementRequested: false,
        replacementRequestReason: null,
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
      documentTypeStatus: analysis.documentTypeStatus,
      detectedDocumentType: analysis.detectedDocumentType,
      selectedDocumentType: analysis.selectedDocumentType,
      documentQualityStatus: analysis.qualityStatus,
      documentDetectionReason: analysis.detectionReason,
      documentDetectionConfidence: analysis.confidence,
      authenticityStatus: analysis.authenticityStatus,
      canReplaceDocument,
    };
  };

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const adminClient = createAdminClient();

      const safeTypeSlug = analysis.selectedDocumentType.replace(/[^a-z0-9_]/g, "-");
      const docPath = `${customer.id}/${Date.now()}-${safeTypeSlug}.${analysis.canonicalExt}`;

      // Upload under caller's own RLS session to private 'kyc-documents' bucket
      const { error: uploadErr } = await supabase.storage
        .from("kyc-documents")
        .upload(docPath, fileBuffer, {
          contentType: analysis.canonicalMimeType || "application/octet-stream",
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

      const baseSubmission = {
        user_id: customer.id,
        id_document_path: docPath,
        decision: "pending" as const,
      };

      const legacySubmissionPayload = {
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

      // Enforce ownership & customer eligibility strictly before writing submission
      const cleanupUploadedDoc = async () => {
        if (!docPath.startsWith(`${customer.id}/`)) return;
        await adminClient.storage.from("kyc-documents").remove([docPath]).catch(() => {});
      };

      const { data: eligibilityData, error: eligibilityErr } = await supabase.rpc(
        "can_customer_submit_kyc",
        { uid: customer.id }
      );
      if (!eligibilityErr && eligibilityData === false) {
        await cleanupUploadedDoc();
        return {
          error:
            "You are not currently eligible to submit a new identity verification record.",
        };
      }

      let validatedPreviousSubId: string | null = null;
      if (isReplacementAllowed && latestSub?.id) {
        const { data: ownedPrev } = await adminClient
          .from("verification_submissions")
          .select("id")
          .eq("id", latestSub.id)
          .eq("user_id", customer.id)
          .neq("decision", "approved")
          .maybeSingle();
        if (!ownedPrev) {
          await cleanupUploadedDoc();
          return { error: "Invalid replacement reference for this account." };
        }
        validatedPreviousSubId = ownedPrev.id;
      }

      const fullSubmissionPayload = {
        ...legacySubmissionPayload,
        selected_document_type: analysis.selectedDocumentType,
        detected_document_type: analysis.detectedDocumentType,
        document_type_status: analysis.documentTypeStatus,
        document_detection_confidence: analysis.confidence,
        document_detection_reason: analysis.detectionReason,
        document_detection_signals: analysis.detectionSignals,
        document_quality_status: analysis.qualityStatus,
        document_quality_issues: analysis.qualityIssues,
        authenticity_status: analysis.authenticityStatus,
        authenticity_provider: analysis.authenticityProvider,
        authenticity_reference: analysis.authenticityReference,
        authenticity_checked_at: analysis.authenticityCheckedAt,
        authenticity_notes: analysis.authenticityNotes,
        previous_submission_id: validatedPreviousSubId,
      };

      let { data: submission, error: subError } = await adminClient
        .from("verification_submissions")
        .insert(fullSubmissionPayload)
        .select("id")
        .single();

      if (subError && isKycDetectionSchemaPendingError(subError)) {
        const legacyRetry = await supabase
          .from("verification_submissions")
          .insert(legacySubmissionPayload)
          .select("id")
          .single();
        submission = legacyRetry.data;
        subError = legacyRetry.error;

        if (subError && subError.message?.includes("does not exist")) {
          const minimalRetry = await supabase
            .from("verification_submissions")
            .insert(baseSubmission)
            .select("id")
            .single();
          submission = minimalRetry.data;
          subError = minimalRetry.error;
        }
      }

      if (subError) {
        await cleanupUploadedDoc();
        if (isNetworkFetchError(subError.message) && allowDemoFallback()) {
          return saveLocalPendingFallback();
        }
        return { error: `Submission failed: ${subError.message}` };
      }

      if (!submission) {
        await cleanupUploadedDoc();
        return { error: "Submission failed: no submission record returned." };
      }

      if (isReplacementAllowed && latestSub?.id) {
        try {
          await adminClient
            .from("verification_submissions")
            .update({ replacement_requested: false })
            .eq("id", latestSub.id);
          await adminClient.from("verification_events").insert({
            submission_id: latestSub.id,
            user_id: customer.id,
            actor_id: customer.id,
            event_type: "replacement_superseded",
            summary: `Customer uploaded a replacement document (${submission.id.slice(
              0,
              8
            )}).`,
            metadata: { newSubmissionId: submission.id },
          });
        } catch {
          // Non-fatal if verification_events table is pending migration
        }
      }

      try {
        await adminClient.from("verification_events").insert([
          {
            submission_id: submission.id,
            user_id: customer.id,
            actor_id: customer.id,
            event_type: isReplacementAllowed
              ? "replacement_submitted"
              : "document_submitted",
            summary: isReplacementAllowed
              ? `Replacement KYC document submitted for ${formatDocumentTypeLabel(
                  analysis.selectedDocumentType
                )}.`
              : `KYC document submitted for ${formatDocumentTypeLabel(
                  analysis.selectedDocumentType
                )}.`,
            metadata: {
              selectedDocumentType: analysis.selectedDocumentType,
              format: analysis.detectedFormat,
              previousSubmissionId:
                isReplacementAllowed && latestSub ? latestSub.id : null,
            },
          },
          {
            submission_id: submission.id,
            user_id: customer.id,
            actor_id: null,
            event_type: "document_detection_completed",
            summary: `Stage 1: ${analysis.documentTypeStatus} (${analysis.detectedDocumentType}); Stage 2: ${analysis.qualityStatus}; Stage 3: ${analysis.authenticityStatus}.`,
            metadata: {
              selectedDocumentType: analysis.selectedDocumentType,
              detectedDocumentType: analysis.detectedDocumentType,
              documentTypeStatus: analysis.documentTypeStatus,
              confidence: analysis.confidence,
              signals: analysis.detectionSignals,
              qualityStatus: analysis.qualityStatus,
              authenticityStatus: analysis.authenticityStatus,
              authenticityProvider: analysis.authenticityProvider,
            },
          },
        ]);
      } catch {
        // Non-fatal if verification_events table is pending migration
      }

      if (
        analysis.documentTypeStatus === "mismatch" ||
        analysis.documentTypeStatus === "unreadable"
      ) {
        try {
          await dispatchBuySmallNotification(
            {
              userId: customer.id,
              recipientEmail: customer.email,
              eventType:
                analysis.documentTypeStatus === "mismatch"
                  ? "kyc_document_mismatch"
                  : "kyc_document_unreadable",
              title:
                analysis.documentTypeStatus === "mismatch"
                  ? "Action Needed: KYC Document Mismatch Detected"
                  : "Action Needed: Uploaded KYC Document Needs Re-upload",
              message: analysis.detectionReason,
            },
            adminClient
          );
        } catch {
          // Non-fatal if buy_small_notifications table is not yet deployed remotely
        }
      }

      const refCode = `PET-BSV-2026-${submission.id.slice(0, 6).toUpperCase()}`;

      revalidatePath("/account");
      revalidatePath("/buy-small");
      revalidatePath("/admin/verifications");
      revalidatePath(`/admin/verifications/${submission.id}`);
      revalidatePath("/admin");

      return {
        success: true,
        submissionId: submission.id,
        refCode,
        status: "pending",
        documentTypeStatus: analysis.documentTypeStatus,
        detectedDocumentType: analysis.detectedDocumentType,
        selectedDocumentType: analysis.selectedDocumentType,
        documentQualityStatus: analysis.qualityStatus,
        documentDetectionReason: analysis.detectionReason,
        documentDetectionConfidence: analysis.confidence,
        authenticityStatus: analysis.authenticityStatus,
        canReplaceDocument,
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
function resolveReviewerSnapshot(staff: SessionUser) {
  const reviewerName = staff.fullName?.trim() || staff.email;
  const reviewerRole = staff.isSuperAdmin
    ? "Super Admin"
    : staff.roleNames.join(", ") || staff.department || "Verification Officer";
  return {
    reviewer_name_snapshot: reviewerName,
    reviewer_email_snapshot: staff.email,
    reviewer_role_snapshot: reviewerRole,
  };
}

function isAttributionSnapshotColumnError(err: { message?: string | null } | null): boolean {
  if (!err?.message) return false;
  const msg = err.message.toLowerCase();
  return (
    (msg.includes("reviewer_name_snapshot") ||
      msg.includes("reviewer_email_snapshot") ||
      msg.includes("reviewer_role_snapshot") ||
      msg.includes("actor_name_snapshot") ||
      msg.includes("actor_email_snapshot") ||
      msg.includes("actor_role_snapshot")) &&
    (msg.includes("column") || msg.includes("schema cache") || msg.includes("does not exist"))
  );
}

export async function reviewVerificationAction({
  submissionId,
  decision,
  rejectionReason,
  reviewNotes,
  confirmManualReviewWhileAuthenticityPending,
  allowManualOverride,
  manualOverrideReason,
}: {
  submissionId: string;
  decision: "approved" | "rejected";
  rejectionReason?: string;
  reviewNotes?: string;
  confirmManualReviewWhileAuthenticityPending?: boolean;
  allowManualOverride?: boolean;
  manualOverrideReason?: string;
}): Promise<VerificationActionResult> {
  let staff: SessionUser;
  try {
    staff = await requirePermissionAction(
      decision === "approved" ? "verifications.approve" : "verifications.reject"
    );
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Access denied" };
  }

  if (decision === "rejected" && !rejectionReason?.trim()) {
    return {
      error: "A rejection reason is required when rejecting verification.",
    };
  }

  const supabase = await createClient();
  const adminClient = createAdminClient();

  let hasExtendedSchema = true;
  let needsOverride = false;
  let needsPendingAuthenticityReview = false;
  let customerUserId: string | null = null;
  let existingDecision: string | null = null;
  let existingRow: {
    user_id?: string | null;
    decision?: string | null;
    document_type_status?: string | null;
    document_quality_status?: string | null;
    authenticity_status?: string | null;
    review_notes?: string | null;
  } | null = null;

  const fullExisting = await adminClient
    .from("verification_submissions")
    .select(
      "user_id, decision, document_type_status, document_quality_status, authenticity_status, review_notes"
    )
    .eq("id", submissionId)
    .maybeSingle();

  if (!fullExisting.error) {
    existingRow = fullExisting.data;
    customerUserId = fullExisting.data?.user_id ?? null;
    existingDecision = fullExisting.data?.decision ?? null;
  } else if (isKycDetectionSchemaPendingError(fullExisting.error)) {
    hasExtendedSchema = false;
    const basicExisting = await adminClient
      .from("verification_submissions")
      .select("user_id, decision")
      .eq("id", submissionId)
      .maybeSingle();
    customerUserId = basicExisting.data?.user_id ?? null;
    existingDecision = basicExisting.data?.decision ?? null;
  } else {
    return { error: fullExisting.error.message };
  }

  if (!customerUserId && !existingDecision) {
    return { error: "Verification submission not found." };
  }

  // Safeguard: never overwrite, reverse, or re-review an already-approved record
  // through ordinary review actions; preserve reviewer attribution & history intact.
  if (existingDecision === "approved") {
    return {
      error:
        "This submission has already been approved. Already-approved KYC records cannot be re-reviewed or reversed through ordinary review actions.",
    };
  }

  if (decision === "approved") {
    if (existingRow && isAuthenticityFailed(existingRow)) {
      return {
        error:
          "Approval is blocked because identity authenticity verification failed (authenticity_failed). Reject this submission or request a new identity document.",
      };
    }
    needsOverride = requiresManualOverrideForApproval({
      ...(existingRow || {}),
      hasExtendedSchema,
    });
    needsPendingAuthenticityReview =
      !needsOverride &&
      requiresManualReviewForPendingAuthenticity(existingRow || {});
  }

  const cleanOverrideReason = manualOverrideReason?.trim() || "";
  const cleanReviewNotes = (reviewNotes ?? existingRow?.review_notes ?? "").trim();

  if (decision === "approved") {
    if (needsOverride) {
      const effectiveReason =
        cleanOverrideReason.length >= 10 ? cleanOverrideReason : cleanReviewNotes;
      if (
        (!allowManualOverride && !confirmManualReviewWhileAuthenticityPending) ||
        effectiveReason.length < 10
      ) {
        return {
          error: !hasExtendedSchema
            ? "Extended KYC detection metadata is pending database migration. Ordinary approval is blocked; confirm manual inspection and provide a detailed audit note (min 10 chars)."
            : "Manual override confirmation and an explicit audit reason (at least 10 characters) are required to approve a submission with incomplete, flagged, mismatched, or quality-concern checks.",
        };
      }
    } else if (needsPendingAuthenticityReview) {
      if (!confirmManualReviewWhileAuthenticityPending || cleanReviewNotes.length < 10) {
        return {
          error:
            "Identity authenticity verification is still pending (no registry verification on record). Confirm manual document inspection and provide a detailed review note (at least 10 characters) before approving.",
        };
      }
    }
  }

  const nowIso = new Date().toISOString();
  const reviewerSnapshot = resolveReviewerSnapshot(staff);
  const baseUpdateData = {
    decision,
    reviewer_id: staff.id,
    decided_at: nowIso,
    rejection_reason: decision === "rejected" ? rejectionReason?.trim() : null,
  };

  const extendedUpdateData = {
    ...baseUpdateData,
    reviewed_by: staff.id,
    reviewed_at: nowIso,
    review_notes: cleanReviewNotes || null,
    manual_override_used: decision === "approved" && needsOverride,
    manual_override_reason:
      decision === "approved" && needsOverride ? cleanOverrideReason : null,
    replacement_requested: false,
  };

  const extendedWithSnapshots = {
    ...extendedUpdateData,
    ...reviewerSnapshot,
  };

  let { error } = await supabase
    .from("verification_submissions")
    .update(extendedWithSnapshots)
    .eq("id", submissionId);

  if (error && isAttributionSnapshotColumnError(error)) {
    const withoutSnapshot = await supabase
      .from("verification_submissions")
      .update(extendedUpdateData)
      .eq("id", submissionId);
    error = withoutSnapshot.error;
  }

  if (error && isKycDetectionSchemaPendingError(error)) {
    const fallbackUpdate = await supabase
      .from("verification_submissions")
      .update(baseUpdateData)
      .eq("id", submissionId);
    error = fallbackUpdate.error;
  }

  if (error) {
    return { error: error.message };
  }

  if (customerUserId) {
    try {
      const eventBase = {
        submission_id: submissionId,
        user_id: customerUserId,
        actor_id: staff.id,
        event_type:
          decision === "approved" && needsOverride
            ? "approved_with_manual_override"
            : decision === "approved" && needsPendingAuthenticityReview
            ? "approved_manual_review_pending_authenticity"
            : decision === "approved"
            ? "approved_with_verified_authenticity"
            : "rejected",
        summary:
          decision === "approved" && needsOverride
            ? `Approved via explicit manual override by ${reviewerSnapshot.reviewer_name_snapshot}: ${cleanOverrideReason}`
            : decision === "approved" && needsPendingAuthenticityReview
            ? `Manually reviewed & approved by ${reviewerSnapshot.reviewer_name_snapshot} while authenticity remains pending: ${cleanReviewNotes}`
            : decision === "approved"
            ? `KYC submission approved by ${reviewerSnapshot.reviewer_name_snapshot} after authenticity verification.`
            : `KYC submission rejected by ${reviewerSnapshot.reviewer_name_snapshot}: ${rejectionReason?.trim()}`,
        metadata: {
          decision,
          manualOverrideUsed: decision === "approved" && needsOverride,
          authenticityStatus: existingRow?.authenticity_status ?? null,
          documentTypeStatus: existingRow?.document_type_status ?? null,
          qualityStatus: existingRow?.document_quality_status ?? null,
          reviewerName: reviewerSnapshot.reviewer_name_snapshot,
          reviewerEmail: reviewerSnapshot.reviewer_email_snapshot,
          reviewerRole: reviewerSnapshot.reviewer_role_snapshot,
        },
      };
      const evInsert = await adminClient.from("verification_events").insert({
        ...eventBase,
        actor_name_snapshot: reviewerSnapshot.reviewer_name_snapshot,
        actor_email_snapshot: reviewerSnapshot.reviewer_email_snapshot,
        actor_role_snapshot: reviewerSnapshot.reviewer_role_snapshot,
      });
      if (evInsert.error && isAttributionSnapshotColumnError(evInsert.error)) {
        await adminClient.from("verification_events").insert(eventBase);
      }
    } catch {
      // Non-fatal if verification_events table is pending migration
    }
  }

  if (customerUserId) {
    try {
      await dispatchBuySmallNotification(
        {
          userId: customerUserId,
          eventType:
            decision === "approved" ? "kyc_approved" : "kyc_rejected",
          title:
            decision === "approved"
              ? "Identity Verification Approved"
              : "Identity Verification Requires Action",
          message:
            decision === "approved"
              ? "Your Buy Small identity verification has been approved by our verification team."
              : `Your identity verification was declined: ${rejectionReason?.trim()}`,
        },
        adminClient
      );
    } catch {
      // Non-fatal if buy_small_notifications table is not yet deployed remotely
    }
  }

  await logActivity({
    userId: staff.id,
    section: "verifications",
    action:
      decision === "approved" && needsOverride
        ? "approved customer verification with manual override"
        : decision === "approved"
        ? "approved customer verification"
        : "rejected customer verification",
    entityType: "verification",
    entityId: submissionId,
    entityName:
      decision === "approved" && needsOverride
        ? `Override: ${cleanOverrideReason.slice(0, 80)}`
        : `Decision: ${decision.toUpperCase()}`,
  });

  revalidatePath("/admin/verifications");
  revalidatePath(`/admin/verifications/${submissionId}`);
  revalidatePath("/admin");
  revalidatePath("/account");
  revalidatePath("/buy-small");

  return { success: true };
}

/**
 * Admin action: Request a replacement KYC document from a customer without forcing full rejection.
 */
export async function requestKycReplacementAction({
  submissionId,
  reason,
}: {
  submissionId: string;
  reason: string;
}): Promise<VerificationActionResult> {
  let staff: SessionUser;
  try {
    staff = await requireAnyPermissionAction(["verifications.review", "verifications.reject"]);
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Access denied" };
  }
  const cleanReason = reason?.trim() || "";
  if (cleanReason.length < 8) {
    return {
      error:
        "Please provide a clear instruction (at least 8 characters) explaining why a replacement document is required.",
    };
  }

  const supabase = await createClient();
  const adminClient = createAdminClient();
  const nowIso = new Date().toISOString();

  const { data: sub } = await adminClient
    .from("verification_submissions")
    .select("user_id, decision")
    .eq("id", submissionId)
    .maybeSingle();

  if (!sub) {
    return { error: "Verification submission not found." };
  }
  if (sub.decision !== "pending") {
    return {
      error: "Replacement documents can only be requested on pending submissions.",
    };
  }

  const { error } = await supabase
    .from("verification_submissions")
    .update({
      replacement_requested: true,
      replacement_request_reason: cleanReason,
      replacement_requested_by: staff.id,
      replacement_requested_at: nowIso,
      reviewed_by: staff.id,
      reviewed_at: nowIso,
    })
    .eq("id", submissionId);

  if (error) {
    return { error: error.message };
  }

  try {
    await adminClient.from("verification_events").insert({
      submission_id: submissionId,
      user_id: sub.user_id,
      actor_id: staff.id,
      event_type: "replacement_requested",
      summary: `${staff.fullName} requested a replacement document: ${cleanReason}`,
      metadata: { requestedAt: nowIso },
    });
  } catch {
    // Non-fatal
  }

  if (sub.user_id) {
    try {
      await dispatchBuySmallNotification(
        {
          userId: sub.user_id,
          eventType: "kyc_replacement_requested",
          title: "Replacement Identity Document Requested",
          message: cleanReason,
        },
        adminClient
      );
    } catch {
      // Non-fatal
    }
  }

  await logActivity({
    userId: staff.id,
    section: "verifications",
    action: "requested replacement kyc document",
    entityType: "verification",
    entityId: submissionId,
    entityName: cleanReason.slice(0, 80),
  });

  revalidatePath("/admin/verifications");
  revalidatePath(`/admin/verifications/${submissionId}`);
  revalidatePath("/account");

  return { success: true };
}

/**
 * Admin action: Save an internal review note on a KYC submission.
 */
export async function recordManualKycReviewNoteAction({
  submissionId,
  reviewNotes,
}: {
  submissionId: string;
  reviewNotes: string;
}): Promise<VerificationActionResult> {
  let staff: SessionUser;
  try {
    staff = await requirePermissionAction("verifications.review");
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Access denied" };
  }
  const cleanNote = reviewNotes?.trim() || "";
  if (cleanNote.length < 3) {
    return { error: "Review note cannot be empty." };
  }

  const supabase = await createClient();
  const adminClient = createAdminClient();
  const nowIso = new Date().toISOString();

  const { data: existingNoteSub } = await adminClient
    .from("verification_submissions")
    .select("decision")
    .eq("id", submissionId)
    .maybeSingle();

  if (!existingNoteSub) {
    return { error: "Verification submission not found." };
  }
  if (existingNoteSub.decision === "approved") {
    return {
      error:
        "Historical review notes and reviewer attribution on already-approved records are locked.",
    };
  }

  const { data: updatedNoteRow, error } = await supabase
    .from("verification_submissions")
    .update({
      review_notes: cleanNote,
      reviewed_by: staff.id,
      reviewed_at: nowIso,
    })
    .eq("id", submissionId)
    .select("user_id")
    .maybeSingle();

  if (error) {
    return { error: error.message };
  }

  if (updatedNoteRow?.user_id) {
    try {
      await adminClient.from("verification_events").insert({
        submission_id: submissionId,
        user_id: updatedNoteRow.user_id,
        actor_id: staff.id,
        event_type: "review_note_recorded",
        summary: `${staff.fullName} updated internal review notes.`,
        metadata: { noteLength: cleanNote.length },
      });
    } catch {
      // Non-fatal
    }
  }

  await logActivity({
    userId: staff.id,
    section: "verifications",
    action: "updated kyc review note",
    entityType: "verification",
    entityId: submissionId,
    entityName: "Internal review note recorded",
  });

  revalidatePath(`/admin/verifications/${submissionId}`);
  return { success: true };
}

/**
 * Admin action: Re-run external authenticity provider check (strictly requires
 * an authorized provider to be configured; never fabricates authenticity_verified).
 */
export async function retryKycAuthenticityAction(
  submissionId: string
): Promise<VerificationActionResult> {
  let staff: SessionUser;
  try {
    staff = await requirePermissionAction("verifications.review");
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Access denied" };
  }
  const adminClient = createAdminClient();

  const { data: sub, error: loadErr } = await adminClient
    .from("verification_submissions")
    .select(
      "id, user_id, decision, selected_document_type, detected_document_type, document_type_status"
    )
    .eq("id", submissionId)
    .maybeSingle();

  if (loadErr) {
    return { error: loadErr.message };
  }
  if (!sub) {
    return { error: "Verification submission not found." };
  }
  if (sub.decision === "approved") {
    return {
      error:
        "Approved KYC verification submissions are permanently locked and cannot be re-verified or overwritten.",
    };
  }

  const result = await runAuthenticityStage({
    input: {
      submissionId: sub.id,
      userId: sub.user_id,
      selectedDocumentType: (sub.selected_document_type || "nin") as KycDocumentType,
      detectedDocumentType: (sub.detected_document_type || "unknown") as DetectedDocumentType,
      documentTypeStatus: (sub.document_type_status || "not_checked") as DocumentTypeStatus,
    },
  });

  const { error: updErr } = await adminClient
    .from("verification_submissions")
    .update({
      authenticity_status: result.status,
      authenticity_provider: result.provider,
      authenticity_reference: result.reference,
      authenticity_checked_at: result.checkedAt,
      authenticity_notes: result.notes,
    })
    .eq("id", submissionId)
    .neq("decision", "approved");

  if (updErr) {
    return { error: updErr.message };
  }

  try {
    await adminClient.from("verification_events").insert({
      submission_id: submissionId,
      user_id: sub.user_id,
      actor_id: staff.id,
      event_type: "authenticity_check_run",
      summary: `Authenticity stage ran (${result.provider}): ${result.status}.`,
      metadata: {
        status: result.status,
        provider: result.provider,
        unavailableReason: result.unavailableReason ?? null,
      },
    });
  } catch {
    // Non-fatal
  }

  revalidatePath(`/admin/verifications/${submissionId}`);
  revalidatePath("/admin/verifications");

  return {
    success: true,
    authenticityStatus: result.status,
    documentDetectionReason: result.notes,
  };
}

/**
 * Admin action: Delete customer verification submission.
 * Restricted strictly to staff holding the 'verifications' section.
 */
export async function deleteVerificationAction(
  submissionId: string
): Promise<VerificationActionResult> {
  let staff: SessionUser;
  try {
    staff = await requirePermissionAction("verifications.delete");
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Access denied" };
  }

  const adminClient = createAdminClient();

  const { data: sub } = await adminClient
    .from("verification_submissions")
    .select("id, decision, id_document_path, profiles(full_name, email)")
    .eq("id", submissionId)
    .maybeSingle();

  if (!sub) {
    return { error: "Verification record not found." };
  }
  if (sub.decision === "approved") {
    return {
      error:
        "Already-approved KYC records cannot be deleted so existing verification standing and audit history are preserved.",
    };
  }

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
