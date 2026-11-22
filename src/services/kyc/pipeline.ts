import {
  classifyKycDocument,
  type DocumentClassificationResult,
} from "./classifier";
import {
  inspectKycDocumentBuffer,
  type DetectedFileFormat,
} from "./file-inspector";
import {
  resolveOcrProvider,
  type KycOcrProvider,
} from "./ocr";
import {
  runAuthenticityStage,
  type AuthenticityCheckResult,
  type KycAuthenticityProvider,
} from "./authenticity";
import {
  getKycThresholdConfig,
  normalizeSelectedDocumentType,
  type AuthenticityStatus,
  type DetectedDocumentType,
  type DocumentQualityStatus,
  type DocumentTypeStatus,
  type KycDocumentType,
  type KycThresholdConfig,
} from "./types";

export interface KycAnalysisResult {
  fileSupported: boolean;
  detectedFormat: DetectedFileFormat;
  canonicalMimeType: string | null;
  canonicalExt: string | null;
  selectedDocumentType: KycDocumentType;
  detectedDocumentType: DetectedDocumentType;
  documentTypeStatus: DocumentTypeStatus;
  confidence: number;
  detectionReason: string;
  detectionSignals: string[];
  qualityStatus: DocumentQualityStatus;
  qualityIssues: string[];
  authenticityStatus: AuthenticityStatus;
  authenticityProvider: string;
  authenticityReference: string | null;
  authenticityCheckedAt: string | null;
  authenticityNotes: string;
}

/**
 * Executes the complete separated KYC analysis pipeline:
 * 0. Binary magic-byte validation
 * 1. Document Type Detection (OCR/PDF extraction + multi-signal classifier)
 * 2. Document Quality / Manipulation checks
 * 3. Authenticity Verification (separate provider interface; honest pending state when unconfigured)
 *
 * Raw OCR text is strictly ephemeral and never returned or persisted in any field.
 */
export async function runKycDocumentAnalysis(params: {
  buffer: Buffer;
  selectedRawType: string;
  submissionId?: string;
  userId?: string;
  ocrProvider?: KycOcrProvider;
  authenticityProvider?: KycAuthenticityProvider;
  thresholds?: KycThresholdConfig;
}): Promise<KycAnalysisResult> {
  const thresholds = params.thresholds ?? getKycThresholdConfig();
  const selectedDocumentType = normalizeSelectedDocumentType(
    params.selectedRawType
  );

  // Stage 0 & 2: Binary signature, dimensions, pixel sharpness/contrast, editing metadata, PDF text
  const fileInspection = inspectKycDocumentBuffer(params.buffer, thresholds);

  if (fileInspection.format === "unsupported") {
    return {
      fileSupported: false,
      detectedFormat: "unsupported",
      canonicalMimeType: null,
      canonicalExt: null,
      selectedDocumentType,
      detectedDocumentType: "unknown",
      documentTypeStatus: "unreadable",
      confidence: 0,
      detectionReason:
        fileInspection.qualityIssues[0] ||
        "Unsupported file format. Upload a valid JPG, PNG, WebP, or PDF document.",
      detectionSignals: ["format:unsupported"],
      qualityStatus: "unreadable",
      qualityIssues: fileInspection.qualityIssues,
      authenticityStatus: "pending_authenticity_check",
      authenticityProvider: "none",
      authenticityReference: null,
      authenticityCheckedAt: null,
      authenticityNotes:
        "Document rejected prior to authenticity check because the file format is invalid or unsupported.",
    };
  }

  // Stage 1a: Pluggable OCR / PDF stream extraction (raw text discarded after Stage 1b)
  const ocrProvider = resolveOcrProvider(params.ocrProvider);
  const ocrResult = await ocrProvider.extractText({
    buffer: params.buffer,
    mimeType: fileInspection.canonicalMimeType || "application/octet-stream",
    fileInspection,
  });

  // Stage 1b: Multi-signal classification & mismatch/uncertainty decision
  const classification: DocumentClassificationResult = classifyKycDocument({
    selectedDocumentType,
    fileInspection,
    ocr: ocrResult,
    thresholds,
  });

  // Explicit scrub of ephemeral OCR references
  ocrResult.text = "";
  ocrResult.lines = [];

  // Stage 3: Separate Authenticity Verification interface
  const authenticity: AuthenticityCheckResult = await runAuthenticityStage({
    input: {
      submissionId: params.submissionId || "pending-insert",
      userId: params.userId || "unknown-user",
      selectedDocumentType,
      detectedDocumentType: classification.detectedDocumentType,
      documentTypeStatus: classification.documentTypeStatus,
    },
    provider: params.authenticityProvider,
  });

  return {
    fileSupported: true,
    detectedFormat: fileInspection.format,
    canonicalMimeType: fileInspection.canonicalMimeType,
    canonicalExt: fileInspection.canonicalExt,
    selectedDocumentType,
    detectedDocumentType: classification.detectedDocumentType,
    documentTypeStatus: classification.documentTypeStatus,
    confidence: classification.confidence,
    detectionReason: classification.reason,
    detectionSignals: classification.signals,
    qualityStatus: fileInspection.qualityStatus,
    qualityIssues: fileInspection.qualityIssues,
    authenticityStatus: authenticity.status,
    authenticityProvider: authenticity.provider,
    authenticityReference: authenticity.reference,
    authenticityCheckedAt: authenticity.checkedAt,
    authenticityNotes: authenticity.notes,
  };
}
