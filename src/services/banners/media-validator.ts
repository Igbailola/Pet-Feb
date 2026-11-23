import {
  detectMagicFormat,
  parseJpegDimensions,
  parseWebpDimensions,
} from "@/services/kyc/file-inspector";
import type {
  BannerFormat,
  BannerMediaValidationResult,
  BannerUploadLimitsConfig,
} from "./types";

const DEFAULT_MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const DEFAULT_MAX_GIF_BYTES = 10 * 1024 * 1024; // 10 MB
const DEFAULT_MIN_WIDTH = 320;
const DEFAULT_MIN_HEIGHT = 120;
const DEFAULT_MAX_WIDTH = 6000;
const DEFAULT_MAX_HEIGHT = 6000;

function readEnvPositiveInt(key: string, fallback: number): number {
  const raw = process.env[key];
  if (!raw) return fallback;
  const num = Number(raw);
  return Number.isFinite(num) && num > 0 ? Math.floor(num) : fallback;
}

export function getBannerUploadLimits(): BannerUploadLimitsConfig {
  return {
    maxImageBytes: readEnvPositiveInt(
      "BANNER_MAX_IMAGE_BYTES",
      DEFAULT_MAX_IMAGE_BYTES
    ),
    maxGifBytes: readEnvPositiveInt("BANNER_MAX_GIF_BYTES", DEFAULT_MAX_GIF_BYTES),
    minWidth: readEnvPositiveInt("BANNER_MIN_WIDTH", DEFAULT_MIN_WIDTH),
    minHeight: readEnvPositiveInt("BANNER_MIN_HEIGHT", DEFAULT_MIN_HEIGHT),
    maxWidth: readEnvPositiveInt("BANNER_MAX_WIDTH", DEFAULT_MAX_WIDTH),
    maxHeight: readEnvPositiveInt("BANNER_MAX_HEIGHT", DEFAULT_MAX_HEIGHT),
  };
}

function formatBytesToMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(bytes % (1024 * 1024) === 0 ? 0 : 1)} MB`;
}

function isSvgOrTextMarkup(buf: Buffer): boolean {
  const head = buf.subarray(0, Math.min(512, buf.length)).toString("utf8").trimStart().toLowerCase();
  if (
    head.startsWith("<svg") ||
    head.startsWith("<?xml") ||
    head.startsWith("<!doctype html") ||
    head.startsWith("<html") ||
    head.startsWith("<script") ||
    head.startsWith("<!doctype svg")
  ) {
    return true;
  }
  return head.includes("<svg");
}

function isGifHeader(buf: Buffer): boolean {
  if (buf.length < 14) return false;
  const sig = buf.subarray(0, 6).toString("ascii");
  return sig === "GIF87a" || sig === "GIF89a";
}

function parsePngDimensions(buf: Buffer): {
  width: number | null;
  height: number | null;
  corrupt: boolean;
} {
  if (buf.length < 24) return { width: null, height: null, corrupt: true };
  const ihdrTag = buf.subarray(12, 16).toString("ascii");
  if (ihdrTag !== "IHDR") return { width: null, height: null, corrupt: true };
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  if (width <= 0 || height <= 0) {
    return { width: null, height: null, corrupt: true };
  }
  return { width, height, corrupt: false };
}

export function inspectGifStructure(buf: Buffer): {
  width: number | null;
  height: number | null;
  frameCount: number;
  isAnimated: boolean;
  corrupt: boolean;
} {
  if (!isGifHeader(buf)) {
    return {
      width: null,
      height: null,
      frameCount: 0,
      isAnimated: false,
      corrupt: true,
    };
  }

  const width = buf.readUInt16LE(6);
  const height = buf.readUInt16LE(8);
  const packed = buf[10];
  let offset = 13;

  // Global Color Table if bit 7 is set
  if ((packed & 0x80) !== 0) {
    const gctSize = 3 * (1 << ((packed & 0x07) + 1));
    offset += gctSize;
  }

  if (offset > buf.length) {
    return {
      width: null,
      height: null,
      frameCount: 0,
      isAnimated: false,
      corrupt: true,
    };
  }

  let frameCount = 0;
  let corrupt = false;

  const skipSubBlocks = (): boolean => {
    while (offset < buf.length) {
      const blockSize = buf[offset];
      offset += 1;
      if (blockSize === 0) return true;
      if (offset + blockSize > buf.length) return false;
      offset += blockSize;
    }
    return false;
  };

  while (offset < buf.length) {
    const blockId = buf[offset];
    if (blockId === 0x3b) {
      // GIF Trailer
      break;
    } else if (blockId === 0x21) {
      // Extension block
      if (offset + 2 >= buf.length) {
        corrupt = true;
        break;
      }
      const label = buf[offset + 1];
      const size = buf[offset + 2];
      offset += 3 + size;
      if (offset > buf.length) {
        corrupt = true;
        break;
      }
      // Comment extension (0xFE) has size byte directly as sub-block start
      if (label === 0xfe) {
        offset -= 1 + size;
      }
      if (!skipSubBlocks()) {
        corrupt = true;
        break;
      }
    } else if (blockId === 0x2c) {
      // Image Descriptor
      if (offset + 10 >= buf.length) {
        corrupt = true;
        break;
      }
      frameCount += 1;
      const imgPacked = buf[offset + 9];
      offset += 10;
      if ((imgPacked & 0x80) !== 0) {
        const lctSize = 3 * (1 << ((imgPacked & 0x07) + 1));
        offset += lctSize;
      }
      if (offset >= buf.length) {
        corrupt = true;
        break;
      }
      // LZW minimum code size byte
      offset += 1;
      if (!skipSubBlocks()) {
        corrupt = true;
        break;
      }
    } else {
      corrupt = true;
      break;
    }
  }

  return {
    width,
    height,
    frameCount,
    isAnimated: frameCount > 1,
    corrupt: corrupt || width <= 0 || height <= 0 || frameCount === 0,
  };
}

function mapExtensionToFormat(filename?: string): BannerFormat | "svg" | "other" | null {
  if (!filename) return null;
  const parts = filename.toLowerCase().split(".");
  if (parts.length < 2) return null;
  const ext = parts[parts.length - 1];
  if (ext === "jpg" || ext === "jpeg") return "jpeg";
  if (ext === "png") return "png";
  if (ext === "webp") return "webp";
  if (ext === "gif") return "gif";
  if (ext === "svg" || ext === "svgz") return "svg";
  return "other";
}

function mapMimeToFormat(mime?: string): BannerFormat | "svg" | "other" | null {
  if (!mime) return null;
  const clean = mime.toLowerCase().split(";")[0].trim();
  if (!clean || clean === "application/octet-stream") return null;
  if (clean === "image/jpeg" || clean === "image/jpg" || clean === "image/pjpeg") {
    return "jpeg";
  }
  if (clean === "image/png") return "png";
  if (clean === "image/webp") return "webp";
  if (clean === "image/gif") return "gif";
  if (clean === "image/svg+xml" || clean === "text/xml" || clean === "application/xml") {
    return "svg";
  }
  return "other";
}

const FORMAT_METADATA: Record<
  BannerFormat,
  { mime: string; ext: string }
> = {
  jpeg: { mime: "image/jpeg", ext: "jpg" },
  png: { mime: "image/png", ext: "png" },
  webp: { mime: "image/webp", ext: "webp" },
  gif: { mime: "image/gif", ext: "gif" },
};

export function validateBannerMediaBuffer(
  buf: Buffer,
  options?: {
    filename?: string;
    declaredMimeType?: string;
    limits?: Partial<BannerUploadLimitsConfig>;
  }
): BannerMediaValidationResult {
  const defaults = getBannerUploadLimits();
  const limits: BannerUploadLimitsConfig = {
    ...defaults,
    ...(options?.limits ?? {}),
  };

  if (!buf || buf.length === 0) {
    return {
      valid: false,
      error: "Uploaded file is empty. Please choose a JPG, PNG, WebP, or GIF banner.",
      format: "unsupported",
      canonicalMimeType: null,
      canonicalExt: null,
      byteLength: 0,
      width: null,
      height: null,
      isAnimated: false,
      frameCount: 0,
    };
  }

  const extFormat = mapExtensionToFormat(options?.filename);
  const mimeFormat = mapMimeToFormat(options?.declaredMimeType);

  // Explicit SVG / HTML rejection before anything else
  if (extFormat === "svg" || mimeFormat === "svg" || isSvgOrTextMarkup(buf)) {
    return {
      valid: false,
      error:
        "SVG and HTML/XML files are blocked for security reasons. Please upload a JPG, PNG, WebP, or GIF banner.",
      format: "svg",
      canonicalMimeType: null,
      canonicalExt: null,
      byteLength: buf.length,
      width: null,
      height: null,
      isAnimated: false,
      frameCount: 0,
    };
  }

  // Binary magic-byte inspection
  let detectedFormat: BannerFormat | "unsupported" = "unsupported";
  if (isGifHeader(buf)) {
    detectedFormat = "gif";
  } else {
    const kycDetected = detectMagicFormat(buf);
    if (kycDetected === "jpeg" || kycDetected === "png" || kycDetected === "webp") {
      detectedFormat = kycDetected;
    }
  }

  if (detectedFormat === "unsupported") {
    return {
      valid: false,
      error:
        "Unsupported or disguised file format. Only valid JPG, PNG, WebP, or GIF files are allowed.",
      format: "unsupported",
      canonicalMimeType: null,
      canonicalExt: null,
      byteLength: buf.length,
      width: null,
      height: null,
      isAnimated: false,
      frameCount: 0,
    };
  }

  // Reject disguised extensions / mismatched MIME declarations
  if (extFormat === "other" || (extFormat !== null && extFormat !== detectedFormat)) {
    return {
      valid: false,
      error: `Disguised file rejected: file extension does not match the actual ${detectedFormat.toUpperCase()} image content.`,
      format: "unsupported",
      canonicalMimeType: null,
      canonicalExt: null,
      byteLength: buf.length,
      width: null,
      height: null,
      isAnimated: false,
      frameCount: 0,
    };
  }

  if (mimeFormat === "other" || (mimeFormat !== null && mimeFormat !== detectedFormat)) {
    return {
      valid: false,
      error: `Disguised MIME type rejected: declared content type does not match the actual ${detectedFormat.toUpperCase()} image content.`,
      format: "unsupported",
      canonicalMimeType: null,
      canonicalExt: null,
      byteLength: buf.length,
      width: null,
      height: null,
      isAnimated: false,
      frameCount: 0,
    };
  }

  // Enforce format-specific file size limits
  const maxAllowedBytes =
    detectedFormat === "gif" ? limits.maxGifBytes : limits.maxImageBytes;
  if (buf.length > maxAllowedBytes) {
    return {
      valid: false,
      error:
        detectedFormat === "gif"
          ? `GIF file exceeds the ${formatBytesToMb(maxAllowedBytes)} limit (${formatBytesToMb(buf.length)} uploaded).`
          : `Banner image exceeds the ${formatBytesToMb(maxAllowedBytes)} limit (${formatBytesToMb(buf.length)} uploaded).`,
      format: detectedFormat,
      canonicalMimeType: FORMAT_METADATA[detectedFormat].mime,
      canonicalExt: FORMAT_METADATA[detectedFormat].ext,
      byteLength: buf.length,
      width: null,
      height: null,
      isAnimated: false,
      frameCount: 0,
    };
  }

  // Parse actual dimensions & animation metadata
  let width: number | null = null;
  let height: number | null = null;
  let isAnimated = false;
  let frameCount = 1;
  let corrupt = false;

  if (detectedFormat === "gif") {
    const gifInfo = inspectGifStructure(buf);
    width = gifInfo.width;
    height = gifInfo.height;
    isAnimated = gifInfo.isAnimated;
    frameCount = gifInfo.frameCount;
    corrupt = gifInfo.corrupt;
  } else if (detectedFormat === "png") {
    const pngInfo = parsePngDimensions(buf);
    width = pngInfo.width;
    height = pngInfo.height;
    corrupt = pngInfo.corrupt;
  } else if (detectedFormat === "jpeg") {
    const jpgInfo = parseJpegDimensions(buf);
    width = jpgInfo.width;
    height = jpgInfo.height;
    corrupt = jpgInfo.truncated || !width || !height;
  } else if (detectedFormat === "webp") {
    const webpInfo = parseWebpDimensions(buf);
    width = webpInfo.width;
    height = webpInfo.height;
    corrupt = !width || !height;
  }

  if (corrupt || !width || !height || width <= 0 || height <= 0) {
    return {
      valid: false,
      error: `Corrupt or unreadable ${detectedFormat.toUpperCase()} banner dimensions.`,
      format: detectedFormat,
      canonicalMimeType: FORMAT_METADATA[detectedFormat].mime,
      canonicalExt: FORMAT_METADATA[detectedFormat].ext,
      byteLength: buf.length,
      width,
      height,
      isAnimated,
      frameCount,
    };
  }

  if (
    width < limits.minWidth ||
    height < limits.minHeight ||
    width > limits.maxWidth ||
    height > limits.maxHeight
  ) {
    return {
      valid: false,
      error: `Banner dimensions (${width}×${height}px) must be between ${limits.minWidth}×${limits.minHeight}px and ${limits.maxWidth}×${limits.maxHeight}px.`,
      format: detectedFormat,
      canonicalMimeType: FORMAT_METADATA[detectedFormat].mime,
      canonicalExt: FORMAT_METADATA[detectedFormat].ext,
      byteLength: buf.length,
      width,
      height,
      isAnimated,
      frameCount,
    };
  }

  return {
    valid: true,
    format: detectedFormat,
    canonicalMimeType: FORMAT_METADATA[detectedFormat].mime,
    canonicalExt: FORMAT_METADATA[detectedFormat].ext,
    byteLength: buf.length,
    width,
    height,
    isAnimated,
    frameCount,
  };
}
