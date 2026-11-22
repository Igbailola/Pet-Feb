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
}): boolean {
  const docSt = (submission.document_type_status || "not_checked") as DocumentTypeStatus;
  const qualSt = (submission.document_quality_status || "not_checked") as DocumentQualityStatus;

  return (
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
