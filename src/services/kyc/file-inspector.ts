import zlib from "node:zlib";
import type { DocumentQualityStatus, KycThresholdConfig } from "./types";

export type DetectedFileFormat = "jpeg" | "png" | "webp" | "pdf" | "unsupported";

export interface VisualLayoutHints {
  hasPortraitPhotoRatio: boolean;
  hasCardOrPageRatio: boolean;
  greenRatio: number;
  darkBandBottomRatio: number;
  sharpnessScore: number | null;
  contrastRange: number | null;
  borderClippedRatio: number | null;
}

export interface FileInspectionResult {
  format: DetectedFileFormat;
  canonicalMimeType: string | null;
  canonicalExt: string | null;
  byteLength: number;
  width: number | null;
  height: number | null;
  qualityStatus: DocumentQualityStatus;
  qualityIssues: string[];
  manipulationSoftware: string[];
  extractedPdfOrMetaText: string;
  layoutHints: VisualLayoutHints;
}

const EDITING_SOFTWARE_SIGNATURES = [
  "adobe photoshop",
  "photoshop",
  "canva",
  "gimp",
  "figma",
  "coreldraw",
  "illustrator",
  "snapseed",
  "picsart",
  "lightroom",
  "fotor",
  "pixelmator",
];

function detectEditingSoftware(rawAscii: string): string[] {
  const lower = rawAscii.toLowerCase();
  const hits = new Set<string>();
  for (const sig of EDITING_SOFTWARE_SIGNATURES) {
    if (lower.includes(sig)) {
      hits.add(sig);
    }
  }
  return [...hits];
}

export function detectMagicFormat(buf: Buffer): DetectedFileFormat {
  if (buf.length < 12) return "unsupported";
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "jpeg";
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "png";
  }
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }
  // PDF: %PDF-
  if (buf.subarray(0, 5).toString("ascii") === "%PDF-") {
    return "pdf";
  }
  return "unsupported";
}

export function parseJpegDimensions(buf: Buffer): {
  width: number | null;
  height: number | null;
  metaText: string;
  truncated: boolean;
} {
  let offset = 2;
  let width: number | null = null;
  let height: number | null = null;
  const metaChunks: string[] = [];
  let foundEoi = false;

  while (offset + 3 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset++;
      continue;
    }
    const marker = buf[offset + 1];
    offset += 2;
    if (marker === 0xd9) {
      foundEoi = true;
      break;
    }
    if (marker === 0xda) {
      // SOS marker starts compressed scan data; scan trailing bytes for EOI
      foundEoi = buf.subarray(Math.max(offset, buf.length - 64)).includes(Buffer.from([0xff, 0xd9]));
      break;
    }
    if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd8)) continue;
    if (offset + 2 > buf.length) break;
    const segLen = buf.readUInt16BE(offset);
    if (segLen < 2 || offset + segLen > buf.length) {
      return { width, height, metaText: metaChunks.join(" "), truncated: true };
    }
    // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
    if (
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf)
    ) {
      if (segLen >= 7) {
        height = buf.readUInt16BE(offset + 3);
        width = buf.readUInt16BE(offset + 5);
      }
    } else if (marker === 0xfe || (marker >= 0xe1 && marker <= 0xef)) {
      const segText = buf
        .subarray(offset + 2, offset + segLen)
        .toString("latin1")
        .replace(/[^\x20-\x7e\n]/g, " ")
        .trim();
      if (segText.length > 3) metaChunks.push(segText);
    }
    offset += segLen;
  }

  return {
    width,
    height,
    metaText: metaChunks.join(" "),
    truncated: !foundEoi,
  };
}

export function parseWebpDimensions(buf: Buffer): {
  width: number | null;
  height: number | null;
  metaText: string;
} {
  let width: number | null = null;
  let height: number | null = null;
  let offset = 12;
  const metaChunks: string[] = [];

  while (offset + 8 <= buf.length) {
    const fourcc = buf.subarray(offset, offset + 4).toString("ascii");
    const size = buf.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    const dataEnd = Math.min(buf.length, dataStart + size);

    if (fourcc === "VP8X" && dataEnd - dataStart >= 10 && width === null) {
      width = 1 + (buf[dataStart + 4] | (buf[dataStart + 5] << 8) | (buf[dataStart + 6] << 16));
      height = 1 + (buf[dataStart + 7] | (buf[dataStart + 8] << 8) | (buf[dataStart + 9] << 16));
    } else if (fourcc === "VP8 " && dataEnd - dataStart >= 10 && width === null) {
      width = buf.readUInt16LE(dataStart + 6) & 0x3fff;
      height = buf.readUInt16LE(dataStart + 8) & 0x3fff;
    } else if (fourcc === "VP8L" && dataEnd - dataStart >= 5 && width === null) {
      const b1 = buf[dataStart + 1];
      const b2 = buf[dataStart + 2];
      const b3 = buf[dataStart + 3];
      const b4 = buf[dataStart + 4];
      width = 1 + (((b2 & 0x3f) << 8) | b1);
      height = 1 + (((b4 & 0x0f) << 10) | (b3 << 2) | ((b2 & 0xc0) >> 6));
    } else if (fourcc === "EXIF" || fourcc === "XMP ") {
      metaChunks.push(
        buf
          .subarray(dataStart, dataEnd)
          .toString("latin1")
          .replace(/[^\x20-\x7e\n]/g, " ")
      );
    }
    offset = dataStart + size + (size % 2);
  }
  return { width, height, metaText: metaChunks.join(" ") };
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function inspectPng(buf: Buffer): {
  width: number | null;
  height: number | null;
  metaText: string;
  sharpnessScore: number | null;
  contrastRange: number | null;
  borderClippedRatio: number | null;
  greenRatio: number;
  darkBandBottomRatio: number;
  corrupt: boolean;
} {
  if (buf.length < 33) {
    return {
      width: null,
      height: null,
      metaText: "",
      sharpnessScore: null,
      contrastRange: null,
      borderClippedRatio: null,
      greenRatio: 0,
      darkBandBottomRatio: 0,
      corrupt: true,
    };
  }

  let offset = 8;
  let width: number | null = null;
  let height: number | null = null;
  let bitDepth = 8;
  let colorType = 2;
  const idatParts: Buffer[] = [];
  const metaChunks: string[] = [];
  let sawIend = false;

  while (offset + 12 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString("ascii");
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > buf.length) {
      return {
        width,
        height,
        metaText: metaChunks.join(" "),
        sharpnessScore: null,
        contrastRange: null,
        borderClippedRatio: null,
        greenRatio: 0,
        darkBandBottomRatio: 0,
        corrupt: true,
      };
    }

    if (type === "IHDR" && length >= 13) {
      width = buf.readUInt32BE(dataStart);
      height = buf.readUInt32BE(dataStart + 4);
      bitDepth = buf[dataStart + 8];
      colorType = buf[dataStart + 9];
    } else if (type === "IDAT") {
      idatParts.push(buf.subarray(dataStart, dataEnd));
    } else if (type === "tEXt" || type === "iTXt") {
      metaChunks.push(
        buf
          .subarray(dataStart, dataEnd)
          .toString("latin1")
          .replace(/\0/g, ": ")
          .replace(/[^\x20-\x7e\n]/g, " ")
      );
    } else if (type === "zTXt") {
      const nul = buf.subarray(dataStart, dataEnd).indexOf(0);
      if (nul > 0 && nul + 2 < length) {
        try {
          const kw = buf.subarray(dataStart, dataStart + nul).toString("latin1");
          const val = zlib
            .inflateSync(buf.subarray(dataStart + nul + 2, dataEnd))
            .toString("latin1");
          metaChunks.push(`${kw}: ${val}`);
        } catch {
          // Ignore invalid compressed text chunk
        }
      }
    } else if (type === "IEND") {
      sawIend = true;
      break;
    }

    offset = dataEnd + 4;
  }

  let sharpnessScore: number | null = null;
  let contrastRange: number | null = null;
  let borderClippedRatio: number | null = null;
  let greenRatio = 0;
  let darkBandBottomRatio = 0;

  const channels =
    colorType === 0 ? 1 : colorType === 2 ? 3 : colorType === 4 ? 2 : colorType === 6 ? 4 : 0;

  // Decode PNG raster pixels when standard 8-bit non-paletted and reasonable size
  if (
    sawIend &&
    width &&
    height &&
    width > 0 &&
    height > 0 &&
    width * height <= 6_000_000 &&
    bitDepth === 8 &&
    channels > 0 &&
    idatParts.length > 0
  ) {
    try {
      const raw = zlib.inflateSync(Buffer.concat(idatParts));
      const stride = width * channels;
      const expectedBytes = height * (stride + 1);
      if (raw.length >= expectedBytes) {
        const pixels = Buffer.allocUnsafe(height * stride);
        const luma = new Float32Array(width * height);

        let greenHits = 0;
        let darkBottomHits = 0;
        let bottomCount = 0;
        let minLuma = 255;
        let maxLuma = 0;

        for (let y = 0; y < height; y++) {
          const rowIn = y * (stride + 1);
          const filter = raw[rowIn];
          const rowOut = y * stride;

          for (let xByte = 0; xByte < stride; xByte++) {
            const rawVal = raw[rowIn + 1 + xByte];
            const left = xByte >= channels ? pixels[rowOut + xByte - channels] : 0;
            const up = y > 0 ? pixels[rowOut - stride + xByte] : 0;
            const upLeft =
              y > 0 && xByte >= channels ? pixels[rowOut - stride + xByte - channels] : 0;

            let val = rawVal;
            if (filter === 1) val = (rawVal + left) & 0xff;
            else if (filter === 2) val = (rawVal + up) & 0xff;
            else if (filter === 3) val = (rawVal + ((left + up) >> 1)) & 0xff;
            else if (filter === 4) val = (rawVal + paethPredictor(left, up, upLeft)) & 0xff;
            pixels[rowOut + xByte] = val;
          }

          for (let x = 0; x < width; x++) {
            const p = rowOut + x * channels;
            const r = pixels[p];
            const g = channels >= 3 ? pixels[p + 1] : r;
            const b = channels >= 3 ? pixels[p + 2] : r;
            const yVal = 0.299 * r + 0.587 * g + 0.114 * b;
            luma[y * width + x] = yVal;
            if (yVal < minLuma) minLuma = yVal;
            if (yVal > maxLuma) maxLuma = yVal;

            if (channels >= 3 && g > r + 15 && g > b + 15 && g > 70) {
              greenHits++;
            }
            if (y >= height * 0.72) {
              bottomCount++;
              if (yVal < 75) darkBottomHits++;
            }
          }
        }

        greenRatio = greenHits / (width * height);
        darkBandBottomRatio = bottomCount > 0 ? darkBottomHits / bottomCount : 0;
        contrastRange = maxLuma - minLuma;

        // Compute sampled Laplacian energy for sharpness/blur evaluation
        const stepX = Math.max(1, Math.floor(width / 160));
        const stepY = Math.max(1, Math.floor(height / 160));
        let lapSum = 0;
        let lapSqSum = 0;
        let lapCount = 0;

        for (let y = 1; y < height - 1; y += stepY) {
          for (let x = 1; x < width - 1; x += stepX) {
            const c = luma[y * width + x];
            const lap =
              luma[(y - 1) * width + x] +
              luma[(y + 1) * width + x] +
              luma[y * width + x - 1] +
              luma[y * width + x + 1] -
              4 * c;
            lapSum += lap;
            lapSqSum += lap * lap;
            lapCount++;
          }
        }

        if (lapCount > 0) {
          const mean = lapSum / lapCount;
          sharpnessScore = Math.sqrt(Math.max(0, lapSqSum / lapCount - mean * mean));
        }

        // Check edge gradient ratio across top/bottom/left/right borders:
        // High transitions running directly along the outer edge indicate content was cropped mid-frame.
        let borderHighDiff = 0;
        let borderSamples = 0;
        for (let x = 1; x < width - 1; x += 1) {
          borderSamples += 2;
          const topEdgeDiff =
            Math.abs(luma[x] - luma[x - 1]) > 25 ||
            (height > 8 && Math.abs(luma[x] - luma[4 * width + x]) > 25);
          const bottomRow = (height - 1) * width;
          const bottomInset = (height - 5) * width;
          const bottomEdgeDiff =
            Math.abs(luma[bottomRow + x] - luma[bottomRow + x - 1]) > 25 ||
            (height > 8 && Math.abs(luma[bottomRow + x] - luma[bottomInset + x]) > 25);
          if (topEdgeDiff) borderHighDiff++;
          if (bottomEdgeDiff) borderHighDiff++;
        }
        for (let y = 1; y < height - 1; y += 1) {
          borderSamples += 2;
          const leftEdgeDiff =
            Math.abs(luma[y * width] - luma[(y - 1) * width]) > 25 ||
            (width > 8 && Math.abs(luma[y * width] - luma[y * width + 4]) > 25);
          const rightEdgeDiff =
            Math.abs(luma[y * width + width - 1] - luma[(y - 1) * width + width - 1]) > 25 ||
            (width > 8 && Math.abs(luma[y * width + width - 1] - luma[y * width + width - 5]) > 25);
          if (leftEdgeDiff) borderHighDiff++;
          if (rightEdgeDiff) borderHighDiff++;
        }
        borderClippedRatio = borderSamples > 0 ? borderHighDiff / borderSamples : 0;
      }
    } catch {
      return {
        width,
        height,
        metaText: metaChunks.join(" "),
        sharpnessScore: null,
        contrastRange: null,
        borderClippedRatio: null,
        greenRatio: 0,
        darkBandBottomRatio: 0,
        corrupt: true,
      };
    }
  }

  return {
    width,
    height,
    metaText: metaChunks.join(" "),
    sharpnessScore,
    contrastRange,
    borderClippedRatio,
    greenRatio,
    darkBandBottomRatio,
    corrupt: !sawIend,
  };
}

function unescapePdfString(raw: string): string {
  return raw
    .replace(/\\n/g, " ")
    .replace(/\\r/g, " ")
    .replace(/\\t/g, " ")
    .replace(/\\\(/g, "(")
    .replace(/\\\)/g, ")")
    .replace(/\\\\/g, "\\");
}

function extractTextFromPdfBuffer(buf: Buffer): {
  text: string;
  metaText: string;
  validStructure: boolean;
} {
  const latin = buf.toString("latin1");
  const validStructure = latin.includes("%PDF-") && latin.includes("%%EOF");
  const textParts: string[] = [];

  // 1. Metadata / uncompressed Info literals
  const infoMatches = latin.match(/\(([^()]{3,120})\)/g) ?? [];
  for (const m of infoMatches.slice(0, 120)) {
    const clean = unescapePdfString(m.slice(1, -1)).replace(/[^\x20-\x7e]/g, " ").trim();
    if (clean.length >= 2) textParts.push(clean);
  }

  // 2. Decompress FlateDecode streams safely and extract PDF text operators
  let searchFrom = 0;
  let streamCount = 0;
  while (streamCount < 40) {
    const streamIdx = buf.indexOf("stream", searchFrom, "latin1");
    if (streamIdx === -1) break;
    let dataStart = streamIdx + 6;
    if (buf[dataStart] === 0x0d && buf[dataStart + 1] === 0x0a) dataStart += 2;
    else if (buf[dataStart] === 0x0a || buf[dataStart] === 0x0d) dataStart += 1;

    const endIdx = buf.indexOf("endstream", dataStart, "latin1");
    if (endIdx === -1) break;
    searchFrom = endIdx + 9;
    streamCount++;

    const headerSlice = buf
      .subarray(Math.max(0, streamIdx - 220), streamIdx)
      .toString("latin1");
    const isFlate = headerSlice.includes("/FlateDecode");
    const hasBinaryImageFilter =
      /\/(?:DCTDecode|JPXDecode|CCITTFaxDecode|JBIG2Decode)/.test(headerSlice);
    if (!isFlate && hasBinaryImageFilter) continue;

    let streamBytes = buf.subarray(dataStart, endIdx);
    // Trim trailing newline before endstream
    while (
      streamBytes.length > 0 &&
      (streamBytes[streamBytes.length - 1] === 0x0a ||
        streamBytes[streamBytes.length - 1] === 0x0d)
    ) {
      streamBytes = streamBytes.subarray(0, streamBytes.length - 1);
    }

    try {
      const streamText = isFlate
        ? zlib.inflateSync(streamBytes).toString("latin1")
        : streamBytes.toString("latin1");
      const literals = streamText.match(/\((?:\\.|[^\\()])+\)\s*(?=Tj|'|")/g) ?? [];
      for (const lit of literals) {
        const inner = lit.replace(/\)\s*$/, "").slice(1);
        textParts.push(unescapePdfString(inner));
      }
      const tjArrays = streamText.match(/\[[^\]]*\]\s*TJ/g) ?? [];
      for (const arr of tjArrays) {
        const innerLits = arr.match(/\((?:\\.|[^\\()])+\)/g) ?? [];
        const joined = innerLits
          .map((item) => unescapePdfString(item.slice(1, -1)))
          .join("");
        if (joined.trim()) textParts.push(joined);
      }
    } catch {
      // Non-zlib or predictor-encoded image stream; ignore safely
    }
  }

  return {
    text: textParts.join(" ").replace(/\s+/g, " ").trim(),
    metaText: latin.slice(0, 8192).replace(/[^\x20-\x7e\n]/g, " "),
    validStructure,
  };
}

export function inspectKycDocumentBuffer(
  buf: Buffer,
  thresholds: KycThresholdConfig
): FileInspectionResult {
  const format = detectMagicFormat(buf);
  const qualityIssues: string[] = [];

  if (format === "unsupported") {
    return {
      format: "unsupported",
      canonicalMimeType: null,
      canonicalExt: null,
      byteLength: buf.length,
      width: null,
      height: null,
      qualityStatus: "unreadable",
      qualityIssues: [
        "Unsupported or corrupted binary header. Only genuine JPEG, PNG, WebP, or PDF documents are accepted.",
      ],
      manipulationSoftware: [],
      extractedPdfOrMetaText: "",
      layoutHints: {
        hasPortraitPhotoRatio: false,
        hasCardOrPageRatio: false,
        greenRatio: 0,
        darkBandBottomRatio: 0,
        sharpnessScore: null,
        contrastRange: null,
        borderClippedRatio: null,
      },
    };
  }

  let width: number | null = null;
  let height: number | null = null;
  let metaText = "";
  let extractedText = "";
  let sharpnessScore: number | null = null;
  let contrastRange: number | null = null;
  let borderClippedRatio: number | null = null;
  let greenRatio = 0;
  let darkBandBottomRatio = 0;
  let corruptFile = false;

  if (format === "jpeg") {
    const parsed = parseJpegDimensions(buf);
    width = parsed.width;
    height = parsed.height;
    metaText = parsed.metaText;
    extractedText = parsed.metaText;
    corruptFile = parsed.truncated || width === null || height === null;
  } else if (format === "webp") {
    const parsed = parseWebpDimensions(buf);
    width = parsed.width;
    height = parsed.height;
    metaText = parsed.metaText;
    extractedText = parsed.metaText;
    corruptFile = width === null || height === null;
  } else if (format === "png") {
    const parsed = inspectPng(buf);
    width = parsed.width;
    height = parsed.height;
    metaText = parsed.metaText;
    extractedText = parsed.metaText;
    sharpnessScore = parsed.sharpnessScore;
    contrastRange = parsed.contrastRange;
    borderClippedRatio = parsed.borderClippedRatio;
    greenRatio = parsed.greenRatio;
    darkBandBottomRatio = parsed.darkBandBottomRatio;
    corruptFile = parsed.corrupt || width === null || height === null;
  } else if (format === "pdf") {
    const parsed = extractTextFromPdfBuffer(buf);
    metaText = parsed.metaText;
    extractedText = parsed.text;
    corruptFile = !parsed.validStructure;
  }

  // Inspect header/metadata chunks only (avoid false positives from document body words)
  const manipulationSoftware = detectEditingSoftware(metaText);

  // Determine image/document quality status (ordered by severity)
  let qualityStatus: DocumentQualityStatus = "passed";

  if (corruptFile) {
    qualityStatus = "unreadable";
    qualityIssues.push("Document file structure appears truncated or unreadable.");
  } else if (
    format !== "pdf" &&
    (width === null ||
      height === null ||
      width < thresholds.minResolutionPx ||
      height < Math.round(thresholds.minResolutionPx * 0.65))
  ) {
    qualityStatus = "low_resolution";
    qualityIssues.push(
      `Image resolution (${width ?? 0}x${height ?? 0}px) is below minimum readable threshold.`
    );
  } else if (manipulationSoftware.length > 0) {
    qualityStatus = "suspected_manipulation";
    qualityIssues.push(
      `Metadata references image/design software (${manipulationSoftware.join(
        ", "
      )}). Note: cropping, resizing, format conversion, or print-to-PDF tools can also leave metadata, so this is flagged neutrally for manual review rather than treated as proof of fraud.`
    );
  } else if (
    contrastRange !== null &&
    contrastRange < thresholds.minContrastRange
  ) {
    qualityStatus = "poor_contrast";
    qualityIssues.push(
      `Low dynamic range / contrast (${Math.round(contrastRange)}); document appears blank, dark, or overexposed.`
    );
  } else if (
    sharpnessScore !== null &&
    sharpnessScore < thresholds.minSharpnessScore
  ) {
    qualityStatus = "blurry";
    qualityIssues.push(
      `Edge sharpness score (${sharpnessScore.toFixed(1)}) is below readability threshold (${thresholds.minSharpnessScore}).`
    );
  } else if (borderClippedRatio !== null && borderClippedRatio > 0.25) {
    qualityStatus = "cropped_or_incomplete";
    qualityIssues.push(
      "Document edges show heavy high-contrast clipping indicating an incomplete crop."
    );
  }

  const aspect =
    width && height && height > 0 ? width / height : null;
  const hasPortraitPhotoRatio =
    aspect !== null && aspect >= 0.65 && aspect <= 1.05;
  const hasCardOrPageRatio =
    aspect !== null && ((aspect >= 1.25 && aspect <= 1.85) || aspect >= 0.68);

  return {
    format,
    canonicalMimeType:
      format === "jpeg"
        ? "image/jpeg"
        : format === "png"
        ? "image/png"
        : format === "webp"
        ? "image/webp"
        : "application/pdf",
    canonicalExt: format === "jpeg" ? "jpg" : format,
    byteLength: buf.length,
    width,
    height,
    qualityStatus,
    qualityIssues,
    manipulationSoftware,
    extractedPdfOrMetaText: extractedText,
    layoutHints: {
      hasPortraitPhotoRatio,
      hasCardOrPageRatio,
      greenRatio,
      darkBandBottomRatio,
      sharpnessScore,
      contrastRange,
      borderClippedRatio,
    },
  };
}
