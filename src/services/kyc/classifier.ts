import type { FileInspectionResult } from "./file-inspector";
import type { OcrExtractionResult } from "./ocr";
import {
  formatDocumentTypeLabel,
  type DetectedDocumentType,
  type DocumentTypeStatus,
  type KycDocumentType,
  type KycThresholdConfig,
} from "./types";

interface SignalGroupRule {
  id: string;
  weight: number;
  patterns: RegExp[];
}

export interface DocumentTypeRuleDefinition {
  type: KycDocumentType;
  label: string;
  supportedForAutoMatch: boolean;
  authoritySignals: SignalGroupRule;
  headerSignals: SignalGroupRule;
  fieldSignals: SignalGroupRule;
  structuralSignals: SignalGroupRule[];
}

/**
 * Extensible Nigerian KYC document rule registry.
 * Uses multi-category evidence (Authority + Header + Field Labels + Structure)
 * rather than single-keyword heuristics, preventing false positives from
 * standalone 11-digit numbers or generic text.
 */
export const DOCUMENT_CLASSIFICATION_RULES: Record<
  KycDocumentType,
  DocumentTypeRuleDefinition
> = {
  nin: {
    type: "nin",
    label: "National Identification Number (NIN)",
    supportedForAutoMatch: true,
    authoritySignals: {
      id: "authority:nimc",
      weight: 0.34,
      patterns: [
        /\bnational\s+identity\s+management\s+commission\b/i,
        /\bnimc\b/i,
      ],
    },
    headerSignals: {
      id: "header:nin_document",
      weight: 0.3,
      patterns: [
        /\bnational\s+identification\s+number\b/i,
        /\bnin\s+slip\b/i,
        /\bdigital\s+nin\b/i,
        /\bnational\s+identity\s+card\b/i,
        /\bimproved\s+nin\b/i,
        /\bverification\s+slip\b/i,
      ],
    },
    fieldSignals: {
      id: "fields:nin_labels",
      weight: 0.24,
      patterns: [
        /\btracking\s*id\b/i,
        /\b(?:nin|national\s+id)\s*[:#-]?\s*\d{4}\s*\d{3}\s*\d{4}\b/i,
        /\bmiddle\s*name\b/i,
        /\bissue\s*date\b/i,
        /\bsurname\b/i,
        /\bgiven\s*name|\bfirst\s*name\b/i,
      ],
    },
    structuralSignals: [
      {
        id: "pattern:contextual_11_digit_nin",
        weight: 0.14,
        // Guarded during scoring: only awarded when Authority or Header already hit
        patterns: [/\b\d{11}\b/],
      },
    ],
  },
  international_passport: {
    type: "international_passport",
    label: "International Passport",
    supportedForAutoMatch: true,
    authoritySignals: {
      id: "authority:nis_ecowas",
      weight: 0.32,
      patterns: [
        /\bnigeria\s+immigration\s+service\b/i,
        /\becowas\b/i,
        /\beconomic\s+community\s+of\s+west\s+african\s+states\b/i,
      ],
    },
    headerSignals: {
      id: "header:passport",
      weight: 0.28,
      patterns: [
        /\binternational\s+passport\b/i,
        /\bpasseport\b/i,
        /\be-?passport\b/i,
        /\bpassport\s+no\.?\b/i,
      ],
    },
    fieldSignals: {
      id: "fields:passport_biodata",
      weight: 0.22,
      patterns: [
        /\bnationality\b/i,
        /\bnigerian\b/i,
        /\bdate\s+of\s+expiry\b/i,
        /\bdate\s+of\s+issue\b/i,
        /\bplace\s+of\s+birth\b/i,
        /\bcountry\s+code\s*[:/]?\s*nga\b/i,
        /\bgiven\s+names?\b/i,
        /\bsurname\b/i,
      ],
    },
    structuralSignals: [
      {
        id: "structure:icao_td3_mrz",
        weight: 0.34,
        patterns: [
          /p[<a-z]nga[a-z<]{6,}/i,
          /[a-z0-9<]{8,}\dnga\d{6}[0-9mf<]\d{7}[a-z0-9<]{3,}/i,
        ],
      },
    ],
  },
  drivers_license: {
    type: "drivers_license",
    label: "Driver's Licence",
    supportedForAutoMatch: false,
    authoritySignals: {
      id: "authority:frsc",
      weight: 0.35,
      patterns: [
        /\bfederal\s+road\s+safety\s+corps\b/i,
        /\bfrsc\b/i,
      ],
    },
    headerSignals: {
      id: "header:drivers_license",
      weight: 0.35,
      patterns: [/\bdriver'?s?\s+licen[cs]e\b/i, /\bnational\s+driver'?s\s+licen[cs]e\b/i],
    },
    fieldSignals: {
      id: "fields:drivers_license",
      weight: 0.2,
      patterns: [/\blicen[cs]e\s+no\b/i, /\bclass\s*[:/]/i, /\bissuing\s+state\b/i],
    },
    structuralSignals: [],
  },
  voters_card: {
    type: "voters_card",
    label: "Voter's Card (PVC)",
    supportedForAutoMatch: false,
    authoritySignals: {
      id: "authority:inec",
      weight: 0.35,
      patterns: [
        /\bindependent\s+national\s+electoral\s+commission\b/i,
        /\binec\b/i,
      ],
    },
    headerSignals: {
      id: "header:voters_card",
      weight: 0.35,
      patterns: [/\bvoter'?s?\s+card\b/i, /\bpermanent\s+voter'?s?\s+card\b/i, /\bpvc\b/i],
    },
    fieldSignals: {
      id: "fields:voters_card",
      weight: 0.2,
      patterns: [/\bvin\b/i, /\bpolling\s+unit\b/i, /\bdelimit\b/i],
    },
    structuralSignals: [],
  },
};

export interface DocumentClassificationResult {
  selectedDocumentType: KycDocumentType;
  detectedDocumentType: DetectedDocumentType;
  documentTypeStatus: DocumentTypeStatus;
  confidence: number;
  reason: string;
  signals: string[];
}

interface CandidateScore {
  type: KycDocumentType;
  score: number;
  categoryHits: number;
  matchedSignals: string[];
  hasStrongAnchor: boolean;
}

const UNRELATED_NON_ID_HINTS: RegExp[] = [
  /\bselfie\b/i,
  /\bportrait\b/i,
  /\binvoice\b/i,
  /\breceipt\b/i,
  /\bbank\s+statement\b/i,
  /\butility\s+bill\b/i,
  /\bpet-feb\b/i,
  /\bvaccination\b/i,
  /\bscreenshot\b/i,
  /\bcurriculum\s+vitae\b/i,
  /\bresume\b/i,
];

function countPatternMatches(text: string, patterns: RegExp[]): number {
  let count = 0;
  for (const p of patterns) {
    if (p.test(text)) {
      count += 1;
    }
  }
  return count;
}

function scoreCandidate(
  rule: DocumentTypeRuleDefinition,
  text: string
): CandidateScore {
  const matchedSignals: string[] = [];
  let score = 0;
  let categoryHits = 0;

  const authMatches = countPatternMatches(text, rule.authoritySignals.patterns);
  if (authMatches > 0) {
    categoryHits += 1;
    score += rule.authoritySignals.weight;
    matchedSignals.push(rule.authoritySignals.id);
  }

  const headerMatches = countPatternMatches(text, rule.headerSignals.patterns);
  if (headerMatches > 0) {
    categoryHits += 1;
    score += rule.headerSignals.weight;
    matchedSignals.push(rule.headerSignals.id);
  }

  const fieldMatches = countPatternMatches(text, rule.fieldSignals.patterns);
  if (fieldMatches >= 2) {
    categoryHits += 1;
    score += rule.fieldSignals.weight;
    matchedSignals.push(`${rule.fieldSignals.id}(x${fieldMatches})`);
  } else if (fieldMatches === 1 && (authMatches > 0 || headerMatches > 0)) {
    categoryHits += 1;
    score += rule.fieldSignals.weight * 0.5;
    matchedSignals.push(`${rule.fieldSignals.id}(x1)`);
  }

  const hasStrongAnchor = authMatches > 0 || headerMatches > 0;

  for (const structRule of rule.structuralSignals) {
    const structMatches = countPatternMatches(text, structRule.patterns);
    if (structMatches > 0) {
      // Prevent a standalone 11-digit number from contributing without Authority or Header context
      if (structRule.id === "pattern:contextual_11_digit_nin" && !hasStrongAnchor) {
        continue;
      }
      categoryHits += 1;
      score += structRule.weight;
      matchedSignals.push(structRule.id);
    }
  }

  // Bonus coherence boost when 3+ distinct signal categories agree
  if (categoryHits >= 3) {
    score = Math.min(0.99, score + 0.08);
  }

  return {
    type: rule.type,
    score: Number(Math.min(0.99, score).toFixed(2)),
    categoryHits,
    matchedSignals,
    hasStrongAnchor,
  };
}

export function classifyKycDocument(params: {
  selectedDocumentType: KycDocumentType;
  fileInspection: FileInspectionResult;
  ocr: OcrExtractionResult;
  thresholds: KycThresholdConfig;
}): DocumentClassificationResult {
  const { selectedDocumentType, fileInspection, ocr, thresholds } = params;
  const signals: string[] = [];

  if (fileInspection.format === "unsupported") {
    return {
      selectedDocumentType,
      detectedDocumentType: "unknown",
      documentTypeStatus: "unreadable",
      confidence: 0,
      reason: "Uploaded file format is unsupported or corrupted.",
      signals: ["format:unsupported"],
    };
  }

  signals.push(`format:${fileInspection.format}`);
  if (fileInspection.width && fileInspection.height) {
    signals.push(`dimensions:${fileInspection.width}x${fileInspection.height}`);
  }
  signals.push(`quality:${fileInspection.qualityStatus}`);

  // Stage 2 hard-readability / manipulation gates take precedence over optimistic matching
  if (
    fileInspection.qualityStatus === "unreadable" ||
    fileInspection.qualityStatus === "low_resolution" ||
    fileInspection.qualityStatus === "blurry"
  ) {
    return {
      selectedDocumentType,
      detectedDocumentType: "unknown",
      documentTypeStatus: "unreadable",
      confidence: 0.15,
      reason:
        fileInspection.qualityIssues[0] ||
        "Uploaded document is blurry, low-resolution, or unreadable. Please upload a clearer document.",
      signals,
    };
  }

  if (fileInspection.qualityStatus === "suspected_manipulation") {
    signals.push(
      ...fileInspection.manipulationSoftware.map((sw) => `editor_meta:${sw}`)
    );
    return {
      selectedDocumentType,
      detectedDocumentType: "unknown",
      documentTypeStatus: "manual_review",
      confidence: 0.3,
      reason:
        fileInspection.qualityIssues[0] ||
        "Image metadata suggests external editing software; routed to manual review.",
      signals,
    };
  }

  const ocrText = ocr.text.trim();
  const normalizedText = ocrText.replace(/\s+/g, " ");

  if (ocr.available && normalizedText.length >= 10) {
    signals.push(`ocr_source:${ocr.source}`);

    const scores: CandidateScore[] = Object.values(DOCUMENT_CLASSIFICATION_RULES)
      .map((rule) => scoreCandidate(rule, normalizedText))
      .sort((a, b) => b.score - a.score);

    const best = scores[0];
    const runnerUp = scores[1];
    const hasUnrelatedHint = UNRELATED_NON_ID_HINTS.some((p) =>
      p.test(normalizedText)
    );
    const hasNigeriaContext =
      /\bfederal\s+republic\s+of\s+nigeria\b/i.test(normalizedText);
    if (hasNigeriaContext) {
      signals.push("context:nigeria_official");
    }

    // Conflict guard: two different doc types both strongly present -> manual_review
    if (
      best &&
      runnerUp &&
      best.score >= 0.5 &&
      runnerUp.score >= 0.45 &&
      best.score - runnerUp.score < 0.15
    ) {
      return {
        selectedDocumentType,
        detectedDocumentType: "unknown",
        documentTypeStatus: "manual_review",
        confidence: 0.4,
        reason: `Conflicting document cues detected between ${formatDocumentTypeLabel(
          best.type
        )} and ${formatDocumentTypeLabel(
          runnerUp.type
        )}. Routed to manual administrator review.`,
        signals: [...signals, ...best.matchedSignals, ...runnerUp.matchedSignals],
      };
    }

    // Selected type is currently manual-review-only (Driver's Licence / Voter's Card)
    const selectedRule = DOCUMENT_CLASSIFICATION_RULES[selectedDocumentType];
    if (!selectedRule.supportedForAutoMatch) {
      // If a clearly different supported document (e.g. NIN or Passport) is strongly detected,
      // preserve detected type insight while keeping status at manual_review or mismatch if unmistakable.
      if (
        best &&
        best.type !== selectedDocumentType &&
        best.score >= thresholds.mismatchConfidenceThreshold &&
        best.categoryHits >= 2
      ) {
        return {
          selectedDocumentType,
          detectedDocumentType: best.type,
          documentTypeStatus: "mismatch",
          confidence: best.score,
          reason: `You selected ${formatDocumentTypeLabel(
            selectedDocumentType
          )}, but the uploaded document appears to be a ${formatDocumentTypeLabel(
            best.type
          )}.`,
          signals: [...signals, ...best.matchedSignals],
        };
      }

      return {
        selectedDocumentType,
        detectedDocumentType:
          best && best.score >= 0.5 && best.categoryHits >= 2
            ? best.type
            : "unknown",
        documentTypeStatus: "manual_review",
        confidence: best?.score ?? 0.35,
        reason: `${formatDocumentTypeLabel(
          selectedDocumentType
        )} is routed to manual administrator review in this environment.`,
        signals: [...signals, ...(best?.matchedSignals ?? [])],
      };
    }

    // Unrelated document or photo explicitly detected via OCR
    const bestIsWeak =
      !best || best.categoryHits < 2 || best.score < 0.35 || !best.hasStrongAnchor;

    if (bestIsWeak) {
      const zeroIdSignals = !best || best.categoryHits === 0;
      const hasAnyIdDomainWord =
        /\b(?:nin|national\s+id|identity\s+card|passport|ecowas|frsc|inec|pvc|nimc|driver'?s?\s+licen[cs]e|voter'?s?\s+card)\b/i.test(
          normalizedText
        );
      if (
        hasUnrelatedHint ||
        (ocr.source === "external_http" && normalizedText.length < 25) ||
        (zeroIdSignals &&
          !hasAnyIdDomainWord &&
          !hasNigeriaContext &&
          normalizedText.length >= 35)
      ) {
        return {
          selectedDocumentType,
          detectedDocumentType: "unrelated_or_photo",
          documentTypeStatus: "mismatch",
          confidence: 0.78,
          reason: `The uploaded file does not contain recognized ${formatDocumentTypeLabel(
            selectedDocumentType
          )} document structure and appears to be an unrelated document or photo.`,
          signals: [
            ...signals,
            hasUnrelatedHint
              ? "negative:unrelated_document_cues"
              : zeroIdSignals
              ? "negative:zero_id_signals"
              : "negative:no_id_structure",
          ],
        };
      }

      return {
        selectedDocumentType,
        detectedDocumentType: "unknown",
        documentTypeStatus: "manual_review",
        confidence: best?.score ?? 0.25,
        reason:
          "Document text could not conclusively confirm the selected ID type (single or weak cues only); routed for manual review.",
        signals: [...signals, ...(best?.matchedSignals ?? ["weak_or_single_cue"])],
      };
    }

    // Strong multi-category detection succeeded
    signals.push(...best.matchedSignals);

    // Quality degradation still prevents clean 'matched' status when visual legibility failed
    if (fileInspection.qualityStatus !== "passed") {
      return {
        selectedDocumentType,
        detectedDocumentType: best.type,
        documentTypeStatus: "manual_review",
        confidence: best.score,
        reason: `${
          fileInspection.qualityIssues[0] || "Visual quality requires inspection."
        } Routed to manual review.`,
        signals,
      };
    }

    if (best.type === selectedDocumentType) {
      if (best.score >= thresholds.matchConfidenceThreshold && best.categoryHits >= 2) {
        return {
          selectedDocumentType,
          detectedDocumentType: best.type,
          documentTypeStatus: "matched",
          confidence: best.score,
          reason: `Detected multi-signal ${formatDocumentTypeLabel(
            best.type
          )} markers matching your selected verification method.`,
          signals,
        };
      }

      return {
        selectedDocumentType,
        detectedDocumentType: best.type,
        documentTypeStatus: "manual_review",
        confidence: best.score,
        reason:
          "Some markers match the selected ID type, but confidence is below the automatic match threshold. Routed to manual review.",
        signals,
      };
    }

    // Detected document differs from selected document type
    if (best.score >= thresholds.mismatchConfidenceThreshold && best.categoryHits >= 2) {
      const detectedLabel = formatDocumentTypeLabel(best.type);
      const article = /^[aeiou]/i.test(detectedLabel) ? "an" : "a";
      return {
        selectedDocumentType,
        detectedDocumentType: best.type,
        documentTypeStatus: "mismatch",
        confidence: best.score,
        reason: `Document type mismatch: you selected ${formatDocumentTypeLabel(
          selectedDocumentType
        )}, but the uploaded file appears to be ${article} ${detectedLabel}.`,
        signals,
      };
    }

    return {
      selectedDocumentType,
      detectedDocumentType: "unknown",
      documentTypeStatus: "manual_review",
      confidence: best.score,
      reason:
        "Document cues are ambiguous against your selected verification method; routed for manual review.",
      signals,
    };
  }

  // Fallback path when OCR was unavailable (e.g., plain raster smartphone upload without external OCR
  // OR scanned-only PDF with no embedded text stream)
  signals.push(`ocr_unavailable:${ocr.source}`);

  if (fileInspection.qualityStatus !== "passed") {
    return {
      selectedDocumentType,
      detectedDocumentType: "unknown",
      documentTypeStatus: "manual_review",
      confidence: 0.2,
      reason:
        fileInspection.qualityIssues[0] ||
        "Image quality warning detected without readable OCR text; routed to manual review.",
      signals,
    };
  }

  // Strong visual indicator of an external OCR result returning zero text from a real image scan
  if (ocr.available && normalizedText.length < 10) {
    return {
      selectedDocumentType,
      detectedDocumentType: "unrelated_or_photo",
      documentTypeStatus: "mismatch",
      confidence: 0.72,
      reason: `No readable ${formatDocumentTypeLabel(
        selectedDocumentType
      )} text could be extracted; the upload appears to be a photo without ID text.`,
      signals: [...signals, "negative:no_extractable_text"],
    };
  }

  // If a raster image has a strict portrait photo aspect ratio (like a selfie headshot) AND zero
  // card/green/dark-band cues, flag clearly in manual_review reason (never auto-approve!)
  if (
    fileInspection.format !== "pdf" &&
    fileInspection.layoutHints.hasPortraitPhotoRatio &&
    fileInspection.layoutHints.darkBandBottomRatio < 0.08 &&
    fileInspection.layoutHints.greenRatio < 0.04
  ) {
    signals.push("layout:portrait_photo_hint");
    return {
      selectedDocumentType,
      detectedDocumentType: "unknown",
      documentTypeStatus: "manual_review",
      confidence: 0.35,
      reason:
        "Uploaded image proportions resemble a standalone photo rather than an ID card or passport page, and automated OCR is not enabled. Manual administrator inspection required.",
      signals,
    };
  }

  return {
    selectedDocumentType,
    detectedDocumentType: "unknown",
    documentTypeStatus: "manual_review",
    confidence: 0.4,
    reason:
      fileInspection.format === "pdf"
        ? "Uploaded PDF contains no embedded text layer (scanned document). Routed to manual administrator review."
        : "Raster image passed basic legibility checks; automated text OCR is not enabled in this environment, so manual administrator review is required.",
    signals,
  };
}
