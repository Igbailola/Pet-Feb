export type KycDocumentType =
  | "nin"
  | "international_passport"
  | "drivers_license"
  | "voters_card";

export type DetectedDocumentType =
  | KycDocumentType
  | "unrelated_or_photo"
  | "unknown";

export type DocumentTypeStatus =
  | "not_checked"
  | "matched"
  | "mismatch"
  | "manual_review"
  | "unreadable";

export type DocumentQualityStatus =
  | "not_checked"
  | "passed"
  | "blurry"
  | "low_resolution"
  | "cropped_or_incomplete"
  | "poor_contrast"
  | "suspected_manipulation"
  | "unreadable";

export type AuthenticityStatus =
  | "pending_authenticity_check"
  | "authenticity_verified"
  | "authenticity_failed";

export interface KycThresholdConfig {
  matchConfidenceThreshold: number;
  mismatchConfidenceThreshold: number;
  minResolutionPx: number;
  minSharpnessScore: number;
  minContrastRange: number;
}

export function getKycThresholdConfig(): KycThresholdConfig {
  const parseNum = (envVal: string | undefined, fallback: number) => {
    const n = Number(envVal);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  };
  return {
    matchConfidenceThreshold: Math.min(
      0.99,
      parseNum(process.env.KYC_MATCH_CONFIDENCE_THRESHOLD, 0.7)
    ),
    mismatchConfidenceThreshold: Math.min(
      0.99,
      parseNum(process.env.KYC_MISMATCH_CONFIDENCE_THRESHOLD, 0.62)
    ),
    minResolutionPx: parseNum(process.env.KYC_MIN_RESOLUTION_PX, 300),
    minSharpnessScore: parseNum(process.env.KYC_MIN_SHARPNESS_SCORE, 12),
    minContrastRange: parseNum(process.env.KYC_MIN_CONTRAST_RANGE, 35),
  };
}

export function normalizeSelectedDocumentType(rawType: string): KycDocumentType {
  const s = rawType.trim().toLowerCase();
  if (s === "international_passport" || s.includes("passport")) {
    return "international_passport";
  }
  if (s === "drivers_license" || s.includes("driver")) {
    return "drivers_license";
  }
  if (s === "voters_card" || s.includes("voter") || s.includes("pvc")) {
    return "voters_card";
  }
  return "nin";
}

export function formatDocumentTypeLabel(
  type: DetectedDocumentType | string | null | undefined
): string {
  switch (type) {
    case "nin":
      return "National Identification Number (NIN)";
    case "international_passport":
      return "International Passport";
    case "drivers_license":
      return "Driver's Licence";
    case "voters_card":
      return "Voter's Card (PVC)";
    case "unrelated_or_photo":
      return "Unrelated Image / Photo";
    case "unknown":
      return "Unidentified / Inconclusive";
    default:
      return "Not Detected";
  }
}

export const DOCUMENT_TYPE_STATUS_LABELS: Record<DocumentTypeStatus, string> = {
  not_checked: "Not Checked",
  matched: "Matched",
  mismatch: "Mismatch",
  manual_review: "Manual Review",
  unreadable: "Unreadable",
};

export const DOCUMENT_QUALITY_STATUS_LABELS: Record<DocumentQualityStatus, string> = {
  not_checked: "Not Checked",
  passed: "Quality Passed",
  blurry: "Blurry Image",
  low_resolution: "Low Resolution",
  cropped_or_incomplete: "Cropped / Incomplete",
  poor_contrast: "Poor Contrast / Glare",
  suspected_manipulation: "Suspected Editing / Manipulation",
  unreadable: "Unreadable File",
};

export const AUTHENTICITY_STATUS_LABELS: Record<AuthenticityStatus, string> = {
  pending_authenticity_check: "Pending Authenticity Check",
  authenticity_verified: "Authenticity Verified",
  authenticity_failed: "Authenticity Failed",
};

export const FLAGGED_DOC_STATUSES: readonly DocumentTypeStatus[] = [
  "mismatch",
  "unreadable",
  "manual_review",
];

export const FLAGGED_QUALITY_STATUSES: readonly DocumentQualityStatus[] = [
  "blurry",
  "low_resolution",
  "cropped_or_incomplete",
  "poor_contrast",
  "suspected_manipulation",
  "unreadable",
];

export type KycLifecycleState =
  | "legacy_approved"
  | "awaiting_detection"
  | "manual_review_required"
  | "document_mismatch"
  | "document_quality_concerns"
  | "pending_authenticity"
  | "approved"
  | "rejected";

export type KycUiTone = "success" | "legacy" | "warning" | "danger" | "neutral";

export interface KycLifecyclePresentation {
  state: KycLifecycleState;
  isLegacy: boolean;
  overallLabel: string;
  overallTone: KycUiTone;
  docStageLabel: string;
  docStageTone: KycUiTone;
  selectedMethodLabel: string;
  detectedTypeLabel: string;
  qualityStageLabel: string;
  detectionExplanation: string;
  authStageLabel: string;
  authStageTone: KycUiTone;
  authExplanation: string;
  hasIncompleteChecks: boolean;
}

export function resolveSelectedDocumentLabel(input: {
  selected_document_type?: string | null;
  id_type?: string | null;
}): string {
  if (input.selected_document_type) {
    return formatDocumentTypeLabel(input.selected_document_type);
  }
  const raw = input.id_type?.trim();
  if (raw) {
    const lower = raw.toLowerCase();
    if (lower === "drivers license" || lower === "driver's license") {
      return "Driver's Licence";
    }
    if (lower === "voters card" || lower === "voter's card") {
      return "Voter's Card (PVC)";
    }
    return raw;
  }
  return "Not Provided";
}

export function hasIncompleteKycDetection(submission: {
  hasExtendedSchema?: boolean;
  detected_document_type?: string | null;
  document_type_status?: string | null;
  document_quality_status?: string | null;
}): boolean {
  if (submission.hasExtendedSchema === false) return true;
  const docSt = submission.document_type_status || "not_checked";
  const qualSt = submission.document_quality_status || "not_checked";
  return docSt === "not_checked" || qualSt === "not_checked";
}

export function isLegacyKycSubmission(submission: {
  decision?: string | null;
  hasExtendedSchema?: boolean;
  detected_document_type?: string | null;
  document_type_status?: string | null;
  document_quality_status?: string | null;
}): boolean {
  if (submission.decision === "pending") return false;
  const docUnset =
    !submission.detected_document_type &&
    (!submission.document_type_status ||
      submission.document_type_status === "not_checked") &&
    (!submission.document_quality_status ||
      submission.document_quality_status === "not_checked");
  return submission.hasExtendedSchema === false || docUnset;
}

export function resolveKycLifecyclePresentation(input: {
  decision?: string | null;
  hasExtendedSchema?: boolean;
  id_type?: string | null;
  selected_document_type?: string | null;
  detected_document_type?: string | null;
  document_type_status?: string | null;
  document_detection_reason?: string | null;
  document_quality_status?: string | null;
  authenticity_status?: string | null;
  authenticity_provider?: string | null;
  authenticity_notes?: string | null;
  manual_override_used?: boolean | null;
}): KycLifecyclePresentation {
  const decision = input.decision || "pending";
  const selectedMethodLabel = resolveSelectedDocumentLabel(input);
  const incomplete = hasIncompleteKycDetection(input);
  const isLegacy =
    decision === "approved" &&
    isLegacyKycSubmission({
      decision,
      hasExtendedSchema: input.hasExtendedSchema,
      detected_document_type: input.detected_document_type,
      document_type_status: input.document_type_status,
      document_quality_status: input.document_quality_status,
    });

  const docStatus = (input.document_type_status ||
    "not_checked") as DocumentTypeStatus;
  const qualityStatus = (input.document_quality_status ||
    "not_checked") as DocumentQualityStatus;
  const authStatus = (input.authenticity_status ||
    "pending_authenticity_check") as AuthenticityStatus;

  // Stage 3 authenticity presentation (never misrepresents 'none' / unconfigured as failed)
  let authStageLabel = AUTHENTICITY_STATUS_LABELS[authStatus] || authStatus;
  let authStageTone: KycUiTone = "neutral";
  let authExplanation =
    input.authenticity_notes ||
    "No authorized external identity authenticity check has completed yet. Unconfigured registry verification does not indicate document invalidity or failure.";

  if (authStatus === "authenticity_verified") {
    authStageTone = "success";
  } else if (authStatus === "authenticity_failed") {
    authStageTone = "danger";
  } else if (isLegacy) {
    authStageLabel = "Not Run (Previous Workflow)";
    authStageTone = "legacy";
    authExplanation =
      input.authenticity_notes ||
      "Approved under the previous verification workflow before automated registry authenticity checks were introduced. An unconfigured or unrun registry check does not indicate failure.";
  }

  if (decision === "rejected") {
    return {
      state: "rejected",
      isLegacy: false,
      overallLabel: "Rejected",
      overallTone: "danger",
      docStageLabel: incomplete
        ? "Previous / Incomplete Checks"
        : DOCUMENT_TYPE_STATUS_LABELS[docStatus] || docStatus,
      docStageTone: incomplete ? "neutral" : docStatus === "matched" ? "success" : "danger",
      selectedMethodLabel,
      detectedTypeLabel: input.detected_document_type
        ? formatDocumentTypeLabel(input.detected_document_type)
        : incomplete
        ? "Not Recorded"
        : "Not analyzed yet",
      qualityStageLabel: incomplete
        ? "Not Recorded"
        : DOCUMENT_QUALITY_STATUS_LABELS[qualityStatus] || qualityStatus,
      detectionExplanation:
        input.document_detection_reason ||
        "Submission was rejected during administrator review.",
      authStageLabel:
        authStatus === "authenticity_failed"
          ? "Authenticity Failed"
          : incomplete
          ? "Not Run"
          : authStageLabel,
      authStageTone: authStatus === "authenticity_failed" ? "danger" : "neutral",
      authExplanation,
      hasIncompleteChecks: incomplete,
    };
  }

  if (isLegacy) {
    return {
      state: "legacy_approved",
      isLegacy: true,
      overallLabel: "Legacy Approved",
      overallTone: "legacy",
      docStageLabel: "Not Recorded (Legacy Approval)",
      docStageTone: "legacy",
      selectedMethodLabel,
      detectedTypeLabel: input.detected_document_type
        ? formatDocumentTypeLabel(input.detected_document_type)
        : "Not Recorded (Previous Workflow)",
      qualityStageLabel: "Not Recorded (Previous Workflow)",
      detectionExplanation:
        input.document_detection_reason ||
        "Approved under the previous KYC workflow before automated document-type detection and image quality scoring existed. Historical approval and original document method remain intact.",
      authStageLabel,
      authStageTone,
      authExplanation,
      hasIncompleteChecks: false,
    };
  }

  if (decision === "approved") {
    return {
      state: "approved",
      isLegacy: false,
      overallLabel: "Approved",
      overallTone: "success",
      docStageLabel: DOCUMENT_TYPE_STATUS_LABELS[docStatus] || docStatus,
      docStageTone:
        docStatus === "matched"
          ? "success"
          : docStatus === "mismatch"
          ? "danger"
          : "warning",
      selectedMethodLabel,
      detectedTypeLabel: input.detected_document_type
        ? formatDocumentTypeLabel(input.detected_document_type)
        : "Not Recorded",
      qualityStageLabel:
        DOCUMENT_QUALITY_STATUS_LABELS[qualityStatus] || qualityStatus,
      detectionExplanation:
        input.document_detection_reason ||
        "Document inspection and approval were recorded under the updated verification workflow.",
      authStageLabel:
        authStatus === "authenticity_verified"
          ? "Authenticity Verified"
          : "Manual Review (Auth Pending)",
      authStageTone:
        authStatus === "authenticity_verified" ? "success" : "neutral",
      authExplanation,
      hasIncompleteChecks: incomplete,
    };
  }

  // Pending decisions broken down cleanly across the distinct pipeline states
  if (incomplete) {
    return {
      state: "awaiting_detection",
      isLegacy: false,
      overallLabel: "Awaiting Document Detection",
      overallTone: "neutral",
      docStageLabel: "Awaiting Detection",
      docStageTone: "neutral",
      selectedMethodLabel,
      detectedTypeLabel: input.detected_document_type
        ? formatDocumentTypeLabel(input.detected_document_type)
        : "Awaiting analysis",
      qualityStageLabel:
        qualityStatus === "not_checked"
          ? "Awaiting Quality Check"
          : DOCUMENT_QUALITY_STATUS_LABELS[qualityStatus] || qualityStatus,
      detectionExplanation:
        input.document_detection_reason ||
        (input.hasExtendedSchema === false
          ? "Extended KYC detection columns are pending remote database migration. Explicit manual inspection and notes are required before approving."
          : "Automated document detection has not completed for this submission yet."),
      authStageLabel,
      authStageTone,
      authExplanation,
      hasIncompleteChecks: true,
    };
  }

  if (docStatus === "mismatch") {
    return {
      state: "document_mismatch",
      isLegacy: false,
      overallLabel: "Document Mismatch",
      overallTone: "danger",
      docStageLabel: "Mismatch",
      docStageTone: "danger",
      selectedMethodLabel,
      detectedTypeLabel: input.detected_document_type
        ? formatDocumentTypeLabel(input.detected_document_type)
        : "Unidentified",
      qualityStageLabel:
        DOCUMENT_QUALITY_STATUS_LABELS[qualityStatus] || qualityStatus,
      detectionExplanation:
        input.document_detection_reason ||
        "Uploaded document does not match the customer's selected verification method.",
      authStageLabel,
      authStageTone,
      authExplanation,
      hasIncompleteChecks: false,
    };
  }

  if (docStatus === "unreadable" || FLAGGED_QUALITY_STATUSES.includes(qualityStatus)) {
    return {
      state: "document_quality_concerns",
      isLegacy: false,
      overallLabel: "Document Quality Concerns",
      overallTone: "warning",
      docStageLabel: DOCUMENT_TYPE_STATUS_LABELS[docStatus] || docStatus,
      docStageTone: "warning",
      selectedMethodLabel,
      detectedTypeLabel: input.detected_document_type
        ? formatDocumentTypeLabel(input.detected_document_type)
        : "Unidentified",
      qualityStageLabel:
        DOCUMENT_QUALITY_STATUS_LABELS[qualityStatus] || qualityStatus,
      detectionExplanation:
        input.document_detection_reason ||
        "Image quality or manipulation signals require administrator inspection or clearer re-upload.",
      authStageLabel,
      authStageTone,
      authExplanation,
      hasIncompleteChecks: false,
    };
  }

  if (docStatus === "manual_review") {
    return {
      state: "manual_review_required",
      isLegacy: false,
      overallLabel: "Manual Review Required",
      overallTone: "warning",
      docStageLabel: "Manual Review",
      docStageTone: "warning",
      selectedMethodLabel,
      detectedTypeLabel: input.detected_document_type
        ? formatDocumentTypeLabel(input.detected_document_type)
        : "Requires Inspection",
      qualityStageLabel:
        DOCUMENT_QUALITY_STATUS_LABELS[qualityStatus] || qualityStatus,
      detectionExplanation:
        input.document_detection_reason ||
        "Automated text extraction was unavailable or inconclusive; manual document inspection is required.",
      authStageLabel,
      authStageTone,
      authExplanation,
      hasIncompleteChecks: false,
    };
  }

  return {
    state: "pending_authenticity",
    isLegacy: false,
    overallLabel:
      authStatus === "authenticity_failed"
        ? "Authenticity Failed"
        : authStatus === "authenticity_verified"
        ? "Ready to Approve"
        : "Pending Authenticity Verification",
    overallTone:
      authStatus === "authenticity_failed"
        ? "danger"
        : authStatus === "authenticity_verified"
        ? "success"
        : "neutral",
    docStageLabel: DOCUMENT_TYPE_STATUS_LABELS[docStatus] || docStatus,
    docStageTone: "success",
    selectedMethodLabel,
    detectedTypeLabel: input.detected_document_type
      ? formatDocumentTypeLabel(input.detected_document_type)
      : "Matched",
    qualityStageLabel:
      DOCUMENT_QUALITY_STATUS_LABELS[qualityStatus] || qualityStatus,
    detectionExplanation:
      input.document_detection_reason ||
      "Document structure matches the selected verification method.",
    authStageLabel,
    authStageTone,
    authExplanation,
    hasIncompleteChecks: false,
  };
}

export function isAuthenticityFailed(submission: {
  authenticity_status?: string | null;
}): boolean {
  return submission.authenticity_status === "authenticity_failed";
}

export function requiresManualReviewForPendingAuthenticity(submission: {
  authenticity_status?: string | null;
}): boolean {
  return (
    (submission.authenticity_status || "pending_authenticity_check") ===
    "pending_authenticity_check"
  );
}

export function requiresManualOverrideForApproval(submission: {
  document_type_status?: string | null;
  document_quality_status?: string | null;
  authenticity_status?: string | null;
  hasExtendedSchema?: boolean;
}): boolean {
  if (submission.hasExtendedSchema === false) {
    return true;
  }
  const docSt = (submission.document_type_status || "not_checked") as DocumentTypeStatus;
  const qualSt = (submission.document_quality_status || "not_checked") as DocumentQualityStatus;

  return (
    docSt === "not_checked" ||
    qualSt === "not_checked" ||
    FLAGGED_DOC_STATUSES.includes(docSt) ||
    FLAGGED_QUALITY_STATUSES.includes(qualSt)
  );
}

export function isKycDetectionSchemaPendingError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const anyErr = err as { code?: string; message?: string };
  const code = String(anyErr.code || "");
  const msg = String(anyErr.message || "").toLowerCase();
  return (
    code === "42703" ||
    code === "42P01" ||
    code === "PGRST204" ||
    msg.includes("does not exist") ||
    msg.includes("schema cache")
  );
}
