"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  ShieldCheck,
  ShieldAlert,
  FileSearch,
  ExternalLink,
  MessageSquare,
  History,
  Lock,
  Loader2,
} from "lucide-react";
import {
  reviewVerificationAction,
  requestKycReplacementAction,
  recordManualKycReviewNoteAction,
  retryKycAuthenticityAction,
} from "@/app/actions/verifications";
import { useToast } from "./toast";
import {
  isAuthenticityFailed,
  requiresManualOverrideForApproval,
  requiresManualReviewForPendingAuthenticity,
  resolveKycLifecyclePresentation,
  type AuthenticityStatus,
  type DocumentQualityStatus,
  type DocumentTypeStatus,
  type KycUiTone,
} from "@/services/kyc/types";

export interface VerificationEventRow {
  id: string;
  event_type: string;
  summary: string;
  created_at: string;
}

export interface VerificationDetailReviewProps {
  submission: {
    id: string;
    id_type?: string | null;
    id_document_path: string;
    decision: string;
    rejection_reason?: string | null;
    selected_document_type?: string | null;
    detected_document_type?: string | null;
    document_type_status?: string | null;
    document_detection_confidence?: number | null;
    document_detection_reason?: string | null;
    document_detection_signals?: string[] | null;
    document_quality_status?: string | null;
    document_quality_issues?: string[] | null;
    authenticity_status?: string | null;
    authenticity_provider?: string | null;
    authenticity_reference?: string | null;
    authenticity_checked_at?: string | null;
    authenticity_notes?: string | null;
    replacement_requested?: boolean | null;
    replacement_request_reason?: string | null;
    review_notes?: string | null;
    manual_override_used?: boolean | null;
    manual_override_reason?: string | null;
  };
  signedDocumentUrl: string | null;
  events: VerificationEventRow[];
  hasExtendedSchema: boolean;
  supersededById?: string | null;
  reviewerName?: string | null;
  reviewerEmail?: string | null;
  reviewerRole?: string | null;
  decidedDate?: string | null;
  canReview?: boolean;
  canApprove?: boolean;
  canReject?: boolean;
}

function tonePillClasses(tone: KycUiTone): string {
  switch (tone) {
    case "success":
      return "bg-[#E8F3DA] text-[#23410C] border-[#C5E0A0]";
    case "danger":
      return "bg-rose-50 text-rose-700 border-rose-200";
    case "warning":
      return "bg-amber-50 text-amber-800 border-amber-200";
    case "legacy":
      return "bg-[#F3F4F6] text-[#374151] border-[#D1D5DB]";
    default:
      return "bg-[#F9FAFB] text-[#4B5563] border-[#E5E7EB]";
  }
}

export function VerificationDetailReview({
  submission,
  signedDocumentUrl,
  events,
  hasExtendedSchema,
  supersededById,
  reviewerName,
  reviewerEmail,
  reviewerRole,
  decidedDate,
  canReview = true,
  canApprove = true,
  canReject = true,
}: VerificationDetailReviewProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const [isPending, startTransition] = useTransition();

  const [reviewNotes, setReviewNotes] = useState(submission.review_notes || "");
  const [rejectionReason, setRejectionReason] = useState(
    submission.rejection_reason || ""
  );
  const [replacementReason, setReplacementReason] = useState(
    submission.replacement_request_reason || ""
  );
  const [allowOverride, setAllowOverride] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");
  const [confirmPendingAuthReview, setConfirmPendingAuthReview] = useState(false);
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [showReplaceBox, setShowReplaceBox] = useState(false);

  const docStatus = (submission.document_type_status ||
    "not_checked") as DocumentTypeStatus;
  const qualityStatus = (submission.document_quality_status ||
    "not_checked") as DocumentQualityStatus;
  const authStatus = (submission.authenticity_status ||
    "pending_authenticity_check") as AuthenticityStatus;
  const isApprovedLocked = submission.decision === "approved";
  const lifecycle = resolveKycLifecyclePresentation({
    decision: submission.decision,
    id_type: submission.id_type,
    selected_document_type: submission.selected_document_type,
    detected_document_type: submission.detected_document_type,
    document_type_status: submission.document_type_status,
    document_quality_status: submission.document_quality_status,
    document_detection_reason: submission.document_detection_reason,
    authenticity_status: submission.authenticity_status,
    authenticity_provider: submission.authenticity_provider,
    authenticity_notes: submission.authenticity_notes,
    hasExtendedSchema,
  });
  const authFailed = isAuthenticityFailed(submission);
  const needsOverride = requiresManualOverrideForApproval({
    document_type_status: submission.document_type_status,
    document_quality_status: submission.document_quality_status,
    authenticity_status: submission.authenticity_status,
    hasExtendedSchema,
  });
  const needsPendingAuthAttestation =
    !authFailed && !needsOverride && requiresManualReviewForPendingAuthenticity(submission);
  const isPdf = submission.id_document_path.toLowerCase().endsWith(".pdf");

  const handleApprove = () => {
    if (authFailed) {
      showToast(
        "Approval is blocked because identity authenticity check failed.",
        "error"
      );
      return;
    }

    if (needsOverride && (!allowOverride || overrideReason.trim().length < 10)) {
      showToast(
        "Check the manual override confirmation and enter an audit reason (min 10 chars).",
        "error"
      );
      return;
    }

    if (
      needsPendingAuthAttestation &&
      (!confirmPendingAuthReview || reviewNotes.trim().length < 10)
    ) {
      showToast(
        "Confirm manual inspection while authenticity is pending and enter an inspection note (min 10 chars).",
        "error"
      );
      return;
    }

    startTransition(async () => {
      const res = await reviewVerificationAction({
        submissionId: submission.id,
        decision: "approved",
        reviewNotes: reviewNotes.trim() || undefined,
        confirmManualReviewWhileAuthenticityPending: confirmPendingAuthReview,
        allowManualOverride: allowOverride,
        manualOverrideReason: overrideReason.trim() || undefined,
      });

      if (res.error) {
        showToast(res.error, "error");
        return;
      }

      showToast("Customer verification approved.", "success");
      router.refresh();
    });
  };

  const handleReject = () => {
    if (!rejectionReason.trim()) {
      showToast("Please enter a clear rejection reason.", "error");
      return;
    }

    startTransition(async () => {
      const res = await reviewVerificationAction({
        submissionId: submission.id,
        decision: "rejected",
        rejectionReason: rejectionReason.trim(),
        reviewNotes: reviewNotes.trim() || undefined,
      });

      if (res.error) {
        showToast(res.error, "error");
        return;
      }

      showToast("Verification submission rejected.", "info");
      setShowRejectBox(false);
      router.refresh();
    });
  };

  const handleRequestReplacement = () => {
    if (replacementReason.trim().length < 8) {
      showToast("Provide an instruction of at least 8 characters.", "error");
      return;
    }

    startTransition(async () => {
      const res = await requestKycReplacementAction({
        submissionId: submission.id,
        reason: replacementReason.trim(),
      });
      if (res.error) {
        showToast(res.error, "error");
        return;
      }
      showToast("Replacement document request sent to customer.", "success");
      setShowReplaceBox(false);
      router.refresh();
    });
  };

  const handleSaveNote = () => {
    if (reviewNotes.trim().length < 3) {
      showToast("Enter a review note before saving.", "error");
      return;
    }

    startTransition(async () => {
      const res = await recordManualKycReviewNoteAction({
        submissionId: submission.id,
        reviewNotes: reviewNotes.trim(),
      });
      if (res.error) {
        showToast(res.error, "error");
        return;
      }
      showToast("Internal review note saved.", "success");
      router.refresh();
    });
  };

  const handleRetryAuthenticity = () => {
    startTransition(async () => {
      const res = await retryKycAuthenticityAction(submission.id);
      if (res.error) {
        showToast(res.error, "error");
        return;
      }
      showToast(
        res.documentDetectionReason || "Authenticity stage updated.",
        "info"
      );
      router.refresh();
    });
  };

  return (
    <div className="space-y-6">
      {supersededById && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs sm:text-sm text-amber-900 flex items-center justify-between gap-3">
          <span>
            <strong>Superseded Submission:</strong> The customer uploaded a newer
            replacement document for review.
          </span>
        </div>
      )}

      {lifecycle.isLegacy && (
        <div
          data-testid="kyc-legacy-banner"
          className="rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-4 text-xs sm:text-sm text-[#374151] space-y-1.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold text-black">
              <History size={15} className="text-[#4B5563]" />
              <span>Legacy Approved Record (Previous KYC Workflow)</span>
            </div>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border bg-[#F3F4F6] text-[#374151] border-[#D1D5DB]">
              {lifecycle.overallLabel}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-[#4B5563]">
            This submission was approved before automated document-type detection, image
            quality checks, and registry authenticity tracking were introduced. Customer-selected
            method (<strong>{lifecycle.selectedMethodLabel}</strong>) and historical verification
            access remain intact; unrecorded automated checks do not indicate a failed check.
            {reviewerName || decidedDate ? (
              <>
                {" "}
                Reviewed by <strong className="text-black">{reviewerName || "Administrator"}</strong>
                {decidedDate ? ` on ${decidedDate}` : ""}.
              </>
            ) : null}
          </p>
        </div>
      )}

      {/* Stage 1 & Stage 2 Detection Summary */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F3F4F6]">
          <div className="flex items-center gap-2">
            <FileSearch size={16} className="text-[#47701E]" />
            <h2
              className="text-sm font-bold text-black"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              Document Type Detection &amp; Quality Checks
            </h2>
          </div>
          <span
            data-testid="kyc-doc-stage-badge"
            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${tonePillClasses(
              lifecycle.docStageTone
            )}`}
          >
            {lifecycle.docStageLabel}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-3">
            <p className="text-[#6B7280] font-medium">Customer Selected Method</p>
            <p data-testid="kyc-selected-method" className="text-sm font-semibold text-black mt-0.5">
              {lifecycle.selectedMethodLabel}
            </p>
          </div>
          <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-3">
            <p className="text-[#6B7280] font-medium">
              Automated Detected Type{" "}
              {submission.document_detection_confidence != null
                ? `(${Math.round(submission.document_detection_confidence * 100)}%)`
                : ""}
            </p>
            <p data-testid="kyc-detected-type" className="text-sm font-semibold text-black mt-0.5">
              {lifecycle.detectedTypeLabel}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="rounded-lg border border-[#E5E7EB] p-3">
            <p className="text-[#6B7280] font-medium">Document Quality Check (Stage 2)</p>
            <p data-testid="kyc-quality-stage" className="font-semibold text-black mt-0.5">
              {lifecycle.qualityStageLabel}
            </p>
            {submission.document_quality_issues &&
              submission.document_quality_issues.length > 0 && (
                <ul className="list-disc pl-4 mt-1.5 text-[#7D221D] space-y-0.5">
                  {submission.document_quality_issues.map((issue, idx) => (
                    <li key={idx}>{issue}</li>
                  ))}
                </ul>
              )}
          </div>

          <div className="rounded-lg border border-[#E5E7EB] p-3">
            <p className="text-[#6B7280] font-medium">Detection Explanation</p>
            <p data-testid="kyc-detection-explanation" className="text-[#374151] mt-0.5 leading-relaxed">
              {lifecycle.detectionExplanation}
            </p>
          </div>
        </div>

        {submission.document_detection_signals &&
          submission.document_detection_signals.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {submission.document_detection_signals.map((sig, idx) => (
                <span
                  key={idx}
                  className="px-2 py-0.5 rounded bg-[#F3F4F6] text-[#374151] text-[11px] font-mono"
                >
                  {sig}
                </span>
              ))}
            </div>
          )}
      </div>

      {/* Stage 3: Separated Authenticity Verification Card */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F3F4F6]">
          <div className="flex items-center gap-2">
            {authStatus === "authenticity_verified" ? (
              <ShieldCheck size={16} className="text-[#47701E]" />
            ) : (
              <ShieldAlert size={16} className="text-[#6B7280]" />
            )}
            <h2
              className="text-sm font-bold text-black"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              Identity Authenticity Verification (Stage 3 — Separate)
            </h2>
          </div>
          <span
            data-testid="kyc-auth-stage-badge"
            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${tonePillClasses(
              lifecycle.authStageTone
            )}`}
          >
            {lifecycle.authStageLabel}
          </span>
        </div>

        <p data-testid="kyc-auth-explanation" className="text-xs text-[#4B5563] leading-relaxed">
          {lifecycle.authExplanation}
        </p>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-[#6B7280]">
          <span>
            Provider:{" "}
            <strong className="text-black">
              {submission.authenticity_provider ||
                (lifecycle.isLegacy ? "not run (previous workflow)" : "none (not configured)")}
            </strong>
            {submission.authenticity_reference && (
              <> · Ref: {submission.authenticity_reference}</>
            )}
          </span>
          {hasExtendedSchema && !isApprovedLocked && (
            <button
              type="button"
              disabled={isPending}
              onClick={handleRetryAuthenticity}
              className="no-btn-slide inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[#D1D5DB] bg-white text-[#374151] hover:bg-[#F9FAFB] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={12} />
              <span>Run Authenticity Provider Check</span>
            </button>
          )}
        </div>
      </div>

      {/* Private Signed Document Preview */}
      {signedDocumentUrl ? (
        <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#F3F4F6]">
            <h2
              className="text-sm font-bold text-black"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              Private Document Preview (Signed URL — 60s expiry)
            </h2>
            <a
              href={signedDocumentUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#47701E] hover:underline"
            >
              <span>Open in new tab</span>
              <ExternalLink size={12} />
            </a>
          </div>
          {isPdf ? (
            <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] overflow-hidden">
              <object
                data={signedDocumentUrl}
                type="application/pdf"
                aria-label="KYC PDF Document Preview"
                className="w-full h-[460px] bg-white"
              >
                <div className="p-8 text-center space-y-2 text-xs text-[#4B5563]">
                  <p className="font-semibold text-black">
                    Inline PDF preview is unavailable in this browser viewer.
                  </p>
                  <p>
                    Use the private time-limited signed URL (60s expiry) to open the
                    uploaded PDF document directly.
                  </p>
                  <a
                    href={signedDocumentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#47701E] text-white font-semibold hover:bg-[#3B5E18]"
                  >
                    <span>Open Signed PDF</span>
                    <ExternalLink size={12} />
                  </a>
                </div>
              </object>
            </div>
          ) : (
            <div className="bg-[#F9FAFB] rounded-lg border border-[#E5E7EB] p-3 flex justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={signedDocumentUrl}
                alt="Submitted customer identity document"
                className="max-h-[460px] object-contain rounded"
              />
            </div>
          )}
        </div>
      ) : !canReview && !canApprove && !canReject ? (
        <div
          data-testid="kyc-preview-restricted"
          className="bg-[#F9FAFB] rounded-xl border border-[#E5E7EB] p-4 text-xs text-[#4B5563]"
        >
          <strong className="text-black">Identity Document Preview Restricted:</strong>{" "}
          Signed identity files and unmasked ID numbers are only accessible to staff holding{" "}
          <span className="font-mono">verifications.review</span>,{" "}
          <span className="font-mono">verifications.approve</span>, or{" "}
          <span className="font-mono">verifications.reject</span> permissions.
        </div>
      ) : null}

      {/* Administrator Decision, Override & Replacement Controls */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-4">
        <h2
          className="text-sm font-bold text-black pb-2 border-b border-[#F3F4F6]"
          style={{ fontFamily: "'Space Grotesk', sans-serif" }}
        >
          Verification Officer Controls
        </h2>

        {isApprovedLocked ? (
          <div
            data-testid="kyc-approved-locked-panel"
            className="rounded-lg border border-[#D1D5DB] bg-[#F9FAFB] p-4 text-xs text-[#374151] space-y-2"
          >
            <div className="flex items-center gap-2 font-semibold text-black">
              <Lock size={15} className="text-[#47701E] shrink-0" />
              <span>
                {lifecycle.isLegacy
                  ? "Legacy Approved — Record Locked"
                  : "Approved Verification — Record Locked"}
              </span>
            </div>
            <p className="leading-relaxed">
              This KYC verification has been approved and locked to protect customer verified
              status and audit history. Rejection, reversal, note overwrites, and deletion
              are disabled.
            </p>
            {(reviewerName || decidedDate) && (
              <div className="rounded-md border border-[#E5E7EB] bg-white p-2.5 text-[#374151] space-y-1">
                <p>
                  Reviewed by <strong className="text-black">{reviewerName || "Administrator"}</strong>
                  {reviewerEmail ? ` (${reviewerEmail})` : ""}
                  {decidedDate ? ` on ${decidedDate}` : ""}.
                </p>
                {reviewerRole && (
                  <p className="text-[11px] text-[#6B7280]">
                    Recorded Role: <strong className="text-[#374151]">{reviewerRole}</strong>
                  </p>
                )}
              </div>
            )}
            {submission.review_notes && (
              <div className="rounded-md border border-[#E5E7EB] bg-white p-2.5 text-[#374151]">
                <strong className="text-black">Recorded Reviewer Notes: </strong>
                {submission.review_notes}
              </div>
            )}
            {submission.manual_override_used && submission.manual_override_reason && (
              <div className="rounded-md border border-[#E5E7EB] bg-white p-2.5 text-[#374151]">
                <strong className="text-black">Manual Override Audit Reason: </strong>
                {submission.manual_override_reason}
              </div>
            )}
          </div>
        ) : (
          <>
            {authFailed && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900 space-y-1.5">
                <div className="flex items-start gap-2 font-semibold">
                  <XCircle size={15} className="shrink-0 mt-0.5 text-rose-700" />
                  <span>Approval Blocked — Identity Authenticity Verification Failed</span>
                </div>
                <p className="leading-relaxed">
                  This submission failed external identity authenticity verification. Per
                  Pet-Feb verification policy, approval is blocked; reject this submission or
                  request a valid replacement document.
                </p>
              </div>
            )}

            {!authFailed && needsOverride && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-2">
                <div className="flex items-start gap-2 font-semibold">
                  <AlertTriangle size={15} className="shrink-0 mt-0.5 text-amber-700" />
                  <span>
                    {lifecycle.hasIncompleteChecks
                      ? "Incomplete Detection Checks — Silent Approval Blocked"
                      : "Flagged Submission — Silent Approval Blocked"}
                  </span>
                </div>
                <p className="leading-relaxed">
                  {lifecycle.hasIncompleteChecks ? (
                    <>
                      Automated document detection has not completed for this submission (Document
                      Check: <strong>{docStatus}</strong>, Quality:{" "}
                      <strong>{qualityStatus}</strong>). Wait for detection or record an explicit
                      manual inspection override below.
                    </>
                  ) : (
                    <>
                      This upload was flagged during automated checks (Document Check:{" "}
                      <strong>{docStatus}</strong>, Quality: <strong>{qualityStatus}</strong>
                      , Authenticity: <strong>{authStatus}</strong>). Request a replacement
                      document or reject, or complete explicit override verification below.
                    </>
                  )}
                </p>
                <label className="flex items-start gap-2 pt-1 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={allowOverride}
                    onChange={(e) => setAllowOverride(e.target.checked)}
                    className="mt-0.5 accent-[#47701E]"
                  />
                  <span className="font-medium">
                    I have manually inspected the identity file and take responsibility for
                    approving despite {lifecycle.hasIncompleteChecks ? "incomplete automated checks" : "automated flags"}.
                  </span>
                </label>
                <textarea
                  rows={2}
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="Required override audit reason (minimum 10 characters)…"
                  className="w-full p-2.5 rounded-lg border border-amber-300 bg-white text-xs text-black"
                />
              </div>
            )}

            {needsPendingAuthAttestation && (
              <div className="rounded-lg border border-[#D1D5DB] bg-[#F9FAFB] p-3.5 text-xs text-[#374151] space-y-2">
                <div className="flex items-start gap-2 font-semibold text-black">
                  <ShieldAlert size={15} className="shrink-0 mt-0.5 text-amber-700" />
                  <span>Manual Review Required Before Approval (Authenticity Pending)</span>
                </div>
                <p className="leading-relaxed">
                  No authorized registry authenticity check has verified this identity yet (
                  <span className="font-mono text-[11px]">pending_authenticity_check</span>).
                  Document-type matching does not verify identity authenticity. Inspect the
                  signed preview and enter an inspection note below (min 10 chars) to approve.
                </p>
                <label className="flex items-start gap-2 pt-0.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={confirmPendingAuthReview}
                    onChange={(e) => setConfirmPendingAuthReview(e.target.checked)}
                    className="mt-0.5 accent-[#47701E]"
                  />
                  <span className="font-medium text-black">
                    I inspected the signed ID file manually and confirm final KYC approval
                    while authenticity remains pending.
                  </span>
                </label>
              </div>
            )}

            {submission.manual_override_used && submission.manual_override_reason && (
              <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-3 text-xs text-[#374151]">
                <strong className="text-black">Manual Override Audit Reason: </strong>
                {submission.manual_override_reason}
              </div>
            )}

            {hasExtendedSchema && canReview && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#374151] block">
                  Internal Reviewer Notes{needsPendingAuthAttestation ? " (Required for approval, min 10 chars)" : ""}
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <textarea
                    rows={2}
                    value={reviewNotes}
                    onChange={(e) => setReviewNotes(e.target.value)}
                    placeholder="Document what visual details and ID numbers you verified (min 10 chars)…"
                    className="flex-1 p-2.5 rounded-lg border border-[#D1D5DB] text-xs text-black"
                  />
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={handleSaveNote}
                    className="no-btn-slide inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D1D5DB] bg-white hover:bg-[#F9FAFB] text-xs font-medium text-[#374151] cursor-pointer disabled:opacity-50 self-start"
                  >
                    <MessageSquare size={13} />
                    <span>Save Note</span>
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[#F3F4F6]">
              {canApprove && !authFailed && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={handleApprove}
                  className="no-btn-slide inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#47701E] text-white hover:bg-[#3B5E18] cursor-pointer disabled:opacity-50"
                >
                  {isPending ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <CheckCircle2 size={13} />
                  )}
                  <span>
                    {needsOverride
                      ? "Approve with Manual Override"
                      : needsPendingAuthAttestation
                      ? "Confirm Manual Review & Approve"
                      : "Approve KYC Verification"}
                  </span>
                </button>
              )}

              {(canReview || canReject) && submission.decision === "pending" && hasExtendedSchema && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => setShowReplaceBox((v) => !v)}
                  className="no-btn-slide inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw size={13} />
                  <span>Request Replacement Document</span>
                </button>
              )}

              {canReject && submission.decision !== "rejected" && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => setShowRejectBox((v) => !v)}
                  className="no-btn-slide inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                >
                  <XCircle size={13} />
                  <span>Reject Verification</span>
                </button>
              )}

              {!canApprove && !canReject && !canReview && (
                <span className="text-xs text-[#6B7280] italic">
                  Read-only KYC visibility (`verifications.view`). Contact a Super Admin for review actions.
                </span>
              )}
            </div>
          </>
        )}

        {showReplaceBox && (
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3.5 space-y-2">
            <label className="text-xs font-semibold text-amber-950 block">
              Replacement Instruction Shown to Customer
            </label>
            <textarea
              rows={2}
              value={replacementReason}
              onChange={(e) => setReplacementReason(e.target.value)}
              placeholder="e.g., You selected International Passport but uploaded a blurry image. Please upload the clear bio-data page."
              className="w-full p-2.5 rounded-lg border border-amber-300 bg-white text-xs text-black"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowReplaceBox(false)}
                className="px-3 py-1.5 text-xs rounded-lg border border-[#D1D5DB] bg-white text-[#4B5563]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={handleRequestReplacement}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#47701E] text-white hover:bg-[#3B5E18] cursor-pointer disabled:opacity-50"
              >
                Send Replacement Request
              </button>
            </div>
          </div>
        )}

        {showRejectBox && (
          <div className="rounded-lg border border-rose-200 bg-rose-50/60 p-3.5 space-y-2">
            <label className="text-xs font-semibold text-rose-950 block">
              Rejection Reason (Required)
            </label>
            <textarea
              rows={2}
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="Explain clearly why the submission could not be approved…"
              className="w-full p-2.5 rounded-lg border border-rose-200 bg-white text-xs text-black"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRejectBox(false)}
                className="px-3 py-1.5 text-xs rounded-lg border border-[#D1D5DB] bg-white text-[#4B5563]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={handleReject}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-rose-600 text-white hover:bg-rose-700 cursor-pointer disabled:opacity-50"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Audit Timeline */}
      {events.length > 0 && (
        <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-[#F3F4F6]">
            <History size={15} className="text-[#6B7280]" />
            <h2
              className="text-sm font-bold text-black"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              Verification Audit Timeline
            </h2>
          </div>
          <div className="space-y-2.5">
            {events.map((ev) => (
              <div
                key={ev.id}
                className="flex items-start justify-between gap-3 text-xs border-b border-[#F3F4F6] last:border-0 pb-2 last:pb-0"
              >
                <div>
                  <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[#F3F4F6] text-[#374151] mr-2">
                    {ev.event_type}
                  </span>
                  <span className="text-[#374151]">{ev.summary}</span>
                </div>
                <span className="text-[#9CA3AF] whitespace-nowrap shrink-0">
                  {new Date(ev.created_at).toLocaleString("en-NG", {
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
