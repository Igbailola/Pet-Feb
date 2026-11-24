import { decodeBmpToRgba, parseBmpHeader } from "@/services/media/bmp-decoder";
import {
  SUPPORTED_IMAGE_FORMATS_LABEL,
  mapExtensionToApprovedFormat,
  mapMimeToApprovedFormat,
} from "@/services/media/formats";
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

const DEFAULT_MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB final static banner budget
const DEFAULT_MAX_GIF_BYTES = 10 * 1024 * 1024; // 10 MB animated GIF budget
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
  const head = buf.subarray(0, Math.min(1024, buf.length)).toString("utf8").trimStart().toLowerCase();
  return (
    head.startsWith("<svg") ||
    head.startsWith("<?xml") ||
    head.startsWith("<!doctype html") ||
    head.startsWith("<html") ||
    head.startsWith("<script") ||
    head.startsWith("<!doctype svg") ||
    head.includes("<svg")
  );
}

function isGifHeader(buf: Buffer): boolean {
  if (buf.length < 14) return false;
  const sig = buf.subarray(0, 6).toString("ascii");
  return sig === "GIF87a" || sig === "GIF89a";
}

function detectIsobmffFormat(buf: Buffer): "heic" | "heif" | "avif" | null {
  if (buf.length < 16 || buf.subarray(4, 8).toString("ascii") !== "ftyp") return null;
  const boxSize = buf.readUInt32BE(0);
  const ftypEnd = Math.min(buf.length, Math.max(16, boxSize));
  const major = buf.subarray(8, 12).toString("ascii");
  const brands = [major];
  for (let off = 16; off + 4 <= ftypEnd; off += 4) {
    brands.push(buf.subarray(off, off + 4).toString("ascii"));
  }
  const hasHeic = brands.some((b) => ["heic", "heix", "hevc", "hevx"].includes(b));
  const hasHeif = brands.some((b) => ["mif1", "msf1", "heif"].includes(b));
  const hasAvif = brands.some((b) => ["avif", "avis"].includes(b));

  if (major === "avif" || major === "avis") return "avif";
  if (["heic", "heix", "hevc", "hevx"].includes(major) || hasHeic) return "heic";
  if (hasAvif && !hasHeif) return "avif";
  if (hasAvif && major === "mif1" && !hasHeic) return "avif";
  if (hasHeif) return "heif";
  return null;
}

function parseIsobmffDimensions(buf: Buffer): { width: number | null; height: number | null } {
  // Scan ISOBMFF `ispe` box (version+flags 4 bytes, uint32BE width, uint32BE height)
  const tag = Buffer.from("ispe", "ascii");
  const limit = Math.min(buf.length, 64 * 1024);
  let pos = 0;
  let width: number | null = null;
  let height: number | null = null;

  while (pos < limit) {
    const idx = buf.indexOf(tag, pos);
    if (idx === -1 || idx < 4 || idx + 16 > buf.length) break;
    const boxSize = buf.readUInt32BE(idx - 4);
    if (boxSize >= 20 && boxSize <= 64) {
      const w = buf.readUInt32BE(idx + 8);
      const h = buf.readUInt32BE(idx + 12);
      if (w > 0 && h > 0 && w <= 32768 && h <= 32768) {
        width = w;
        height = h;
        break;
      }
    }
    pos = idx + 4;
  }

  // Respect ISOBMFF 90/270-degree `irot` rotation when computing logical dimensions
  const irotTag = Buffer.from("irot", "ascii");
  const irotIdx = buf.indexOf(irotTag);
  if (width && height && irotIdx >= 4 && irotIdx + 5 <= buf.length) {
    const boxSize = buf.readUInt32BE(irotIdx - 4);
    if (boxSize === 9) {
      const angle = buf[irotIdx + 4] & 0x03;
      if (angle === 1 || angle === 3) {
        return { width: height, height: width };
      }
    }
  }

  return { width, height };
}

function parseTiffDimensions(buf: Buffer): { width: number | null; height: number | null } {
  if (buf.length < 16) return { width: null, height: null };
  const le = buf[0] === 0x49 && buf[1] === 0x49 && buf[2] === 0x2a && buf[3] === 0x00;
  const be = buf[0] === 0x4d && buf[1] === 0x4d && buf[2] === 0x00 && buf[3] === 0x2a;
  if (!le && !be) return { width: null, height: null };

  const readU16 = (off: number) => (le ? buf.readUInt16LE(off) : buf.readUInt16BE(off));
  const readU32 = (off: number) => (le ? buf.readUInt32LE(off) : buf.readUInt32BE(off));

  const ifdOff = readU32(4);
  if (ifdOff < 8 || ifdOff + 2 > buf.length) return { width: null, height: null };
  const count = readU16(ifdOff);
  let width: number | null = null;
  let height: number | null = null;

  for (let i = 0; i < count; i++) {
    const entryOff = ifdOff + 2 + i * 12;
    if (entryOff + 12 > buf.length) break;
    const tagId = readU16(entryOff);
    const fieldType = readU16(entryOff + 2);
    const valueOffset = entryOff + 8;
    const val = fieldType === 3 ? readU16(valueOffset) : readU32(valueOffset);
    if (tagId === 256) width = val;
    if (tagId === 257) height = val;
  }

  return { width, height };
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
      break;
    } else if (blockId === 0x21) {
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
      if (label === 0xfe) {
        offset -= 1 + size;
      }
      if (!skipSubBlocks()) {
        corrupt = true;
        break;
      }
    } else if (blockId === 0x2c) {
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

const FORMAT_METADATA: Record<BannerFormat, { mime: string; ext: string }> = {
  jpeg: { mime: "image/jpeg", ext: "jpg" },
  png: { mime: "image/png", ext: "png" },
  webp: { mime: "image/webp", ext: "webp" },
  gif: { mime: "image/gif", ext: "gif" },
  heic: { mime: "image/heic", ext: "heic" },
  heif: { mime: "image/heif", ext: "heif" },
  avif: { mime: "image/avif", ext: "avif" },
  tiff: { mime: "image/tiff", ext: "tiff" },
  bmp: { mime: "image/bmp", ext: "bmp" },
};

function compatibleFormatPair(a: BannerFormat, b: BannerFormat): boolean {
  if (a === b) return true;
  if ((a === "heic" || a === "heif") && (b === "heic" || b === "heif")) return true;
  return false;
}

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
      error: `Uploaded file is empty. Please choose a valid image (${SUPPORTED_IMAGE_FORMATS_LABEL}).`,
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

  const extFormat = mapExtensionToApprovedFormat(options?.filename);
  const mimeFormat = mapMimeToApprovedFormat(options?.declaredMimeType);

  if (extFormat === "svg" || mimeFormat === "svg" || isSvgOrTextMarkup(buf)) {
    return {
      valid: false,
      error: `SVG and HTML/XML files are blocked for security reasons. Please upload ${SUPPORTED_IMAGE_FORMATS_LABEL}.`,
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

  let detectedFormat: BannerFormat | "unsupported" = "unsupported";
  if (isGifHeader(buf)) {
    detectedFormat = "gif";
  } else {
    const kycDetected = detectMagicFormat(buf);
    if (kycDetected === "jpeg" || kycDetected === "png" || kycDetected === "webp") {
      detectedFormat = kycDetected;
    } else if (
      buf.length >= 12 &&
      ((buf[0] === 0x49 && buf[1] === 0x49 && buf[2] === 0x2a && buf[3] === 0x00) ||
        (buf[0] === 0x4d && buf[1] === 0x4d && buf[2] === 0x00 && buf[3] === 0x2a))
    ) {
      detectedFormat = "tiff";
    } else if (buf.length >= 26 && buf[0] === 0x42 && buf[1] === 0x4d && parseBmpHeader(buf)) {
      detectedFormat = "bmp";
    } else {
      const iso = detectIsobmffFormat(buf);
      if (iso) detectedFormat = iso;
    }
  }

  if (detectedFormat === "unsupported") {
    return {
      valid: false,
      error: `Unsupported or disguised file format. Allowed formats: ${SUPPORTED_IMAGE_FORMATS_LABEL}.`,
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

  if (extFormat === "other" || (extFormat !== null && !compatibleFormatPair(extFormat, detectedFormat))) {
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

  if (mimeFormat === "other" || (mimeFormat !== null && !compatibleFormatPair(mimeFormat, detectedFormat))) {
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
  } else if (detectedFormat === "tiff") {
    const tiffInfo = parseTiffDimensions(buf);
    width = tiffInfo.width;
    height = tiffInfo.height;
    corrupt = !width || !height;
  } else if (detectedFormat === "bmp") {
    const bmpHdr = parseBmpHeader(buf);
    width = bmpHdr?.width ?? null;
    height = bmpHdr?.absHeight ?? null;
    if (bmpHdr) {
      try {
        decodeBmpToRgba(buf, {
          maxWidth: limits.maxWidth,
          maxHeight: limits.maxHeight,
          maxPixels: limits.maxWidth * limits.maxHeight,
        });
      } catch {
        corrupt = true;
      }
    } else {
      corrupt = true;
    }
  } else {
    const isoDims = parseIsobmffDimensions(buf);
    width = isoDims.width;
    height = isoDims.height;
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
