import type { FileInspectionResult } from "./file-inspector";

export interface OcrExtractionResult {
  text: string;
  lines: string[];
  source: "pdf_and_metadata" | "external_http" | "none";
  available: boolean;
  errorReason?: string;
}

export interface KycOcrProvider {
  readonly name: string;
  extractText(params: {
    buffer: Buffer;
    mimeType: string;
    fileInspection: FileInspectionResult;
  }): Promise<OcrExtractionResult>;
}

/**
 * Built-in zero-dependency OCR/text extractor.
 * Extracts text streams from native PDFs (FlateDecode + literal TJ/Tj operators)
 * and structured image metadata if present. For raw camera/raster images with no
 * embedded text, returns `available: false` unless an approved external OCR provider
 * is configured, so the classifier routes uncertain camera uploads to manual_review
 * rather than falsely triggering a mismatch.
 */
export class BuiltInPdfAndMetaOcrProvider implements KycOcrProvider {
  readonly name = "built_in_pdf_and_metadata";

  async extractText(params: {
    buffer: Buffer;
    mimeType: string;
    fileInspection: FileInspectionResult;
  }): Promise<OcrExtractionResult> {
    const raw = (params.fileInspection.extractedPdfOrMetaText || "").trim();
    const lines = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    // Strip pure software/camera-only noise so metadata alone doesn't impersonate document text
    const meaningfulAlphaChars = raw.replace(/[^A-Za-z]/g, "").length;

    if (params.fileInspection.format === "pdf") {
      return {
        text: raw,
        lines,
        source: "pdf_and_metadata",
        // PDFs with readable text streams are directly searchable without external OCR
        available: meaningfulAlphaChars >= 12,
        errorReason:
          meaningfulAlphaChars < 12
            ? "PDF appears to contain scanned images without an embedded text layer."
            : undefined,
      };
    }

    // For raster images (JPEG/PNG/WebP), only treat embedded text as OCR if substantial text chunks exist
    return {
      text: raw,
      lines,
      source: meaningfulAlphaChars >= 20 ? "pdf_and_metadata" : "none",
      available: meaningfulAlphaChars >= 20,
      errorReason:
        meaningfulAlphaChars < 20
          ? "Local raster OCR engine is not enabled; camera images require manual or external OCR review."
          : undefined,
    };
  }
}

/**
 * Privacy-gated external HTTP OCR provider adapter.
 * Disabled by default; requires BOTH `KYC_ENABLE_EXTERNAL_OCR=true` and
 * `KYC_OCR_ENDPOINT` to be explicitly set by the operator.
 * Never logs or persists raw returned text.
 */
export class ApprovedExternalHttpOcrProvider implements KycOcrProvider {
  readonly name = "external_http_ocr";
  private readonly fallback = new BuiltInPdfAndMetaOcrProvider();

  constructor(
    private readonly endpoint: string,
    private readonly apiKey?: string
  ) {}

  async extractText(params: {
    buffer: Buffer;
    mimeType: string;
    fileInspection: FileInspectionResult;
  }): Promise<OcrExtractionResult> {
    // Always try fast in-process PDF text extraction first before sending bytes externally
    if (params.fileInspection.format === "pdf") {
      const localResult = await this.fallback.extractText(params);
      if (localResult.available) {
        return localResult;
      }
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    try {
      const res = await fetch(this.endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}),
        },
        body: JSON.stringify({
          mimeType: params.mimeType,
          contentBase64: params.buffer.toString("base64"),
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        return {
          text: "",
          lines: [],
          source: "none",
          available: false,
          errorReason: `External OCR endpoint responded with HTTP ${res.status}.`,
        };
      }

      const data = (await res.json()) as { text?: string };
      const text = typeof data?.text === "string" ? data.text.trim() : "";
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0);

      return {
        text,
        lines,
        source: "external_http",
        available: true,
      };
    } catch {
      return {
        text: "",
        lines: [],
        source: "none",
        available: false,
        errorReason: "External OCR endpoint unavailable or timed out.",
      };
    } finally {
      clearTimeout(timeout);
    }
  }
}

export function resolveOcrProvider(override?: KycOcrProvider): KycOcrProvider {
  if (override) {
    return override;
  }

  const mode = (process.env.KYC_OCR_PROVIDER || "built_in").trim().toLowerCase();
  const externalAllowed =
    process.env.KYC_ENABLE_EXTERNAL_OCR?.trim().toLowerCase() === "true";
  const endpoint = process.env.KYC_OCR_ENDPOINT?.trim();

  if (mode === "external_http" && externalAllowed && endpoint) {
    return new ApprovedExternalHttpOcrProvider(
      endpoint,
      process.env.KYC_OCR_API_KEY?.trim()
    );
  }

  return new BuiltInPdfAndMetaOcrProvider();
}
