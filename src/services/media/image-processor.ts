import sharp, { type Metadata, type Sharp } from "sharp";
import { inspectGifStructure } from "@/services/banners/media-validator";
import { decodeBmpToRgba, parseBmpHeader } from "./bmp-decoder";
import {
  MEDIA_CATEGORY_LIMITS,
  SUPPORTED_IMAGE_FORMATS_LABEL,
  mapExtensionToApprovedFormat,
  mapMimeToApprovedFormat,
  type ApprovedImageFormat,
  type MediaCategoryLimits,
  type MediaUploadCategory,
} from "./formats";

export interface ProcessedImageResult {
  valid: true;
  originalFormat: ApprovedImageFormat;
  originalMimeType: string;
  originalSizeBytes: number;
  outputFormat: "webp" | "jpeg" | "png" | "gif" | "avif";
  outputMimeType: string;
  outputExt: string;
  buffer: Buffer;
  outputSizeBytes: number;
  width: number;
  height: number;
  wasConverted: boolean;
  wasOptimised: boolean;
  orientationNormalized: boolean;
  hasAlpha: boolean;
  isAnimated: boolean;
  frameCount: number;
  thumbnail?: {
    buffer: Buffer;
    width: number;
    height: number;
    mimeType: string;
    ext: string;
  };
  mobileVariant?: {
    buffer: Buffer;
    width: number;
    height: number;
    mimeType: string;
    ext: string;
  };
}

export interface RejectedImageResult {
  valid: false;
  error: string;
  detectedFormat: ApprovedImageFormat | "svg" | "executable" | "unsupported";
}

export type ImageProcessingOutcome = ProcessedImageResult | RejectedImageResult;

const FORMAT_CANONICAL_MIME: Record<ApprovedImageFormat, string> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  heic: "image/heic",
  heif: "image/heif",
  avif: "image/avif",
  tiff: "image/tiff",
  bmp: "image/bmp",
};

const OPTIMIZED_PASSTHROUGH_MAX_BYTES = 1_500_000; // 1.5 MB for non-rotated fitting raster images
const RECOMPRESS_PNG_THRESHOLD_BYTES = 350_000; // Convert larger photos saved as PNG -> WebP

function formatBytesToMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(bytes % (1024 * 1024) === 0 ? 0 : 1)} MB`;
}

function isSvgOrActiveMarkup(buf: Buffer): boolean {
  const sample = buf.subarray(0, Math.min(1024, buf.length)).toString("utf8").trimStart().toLowerCase();
  return (
    sample.startsWith("<svg") ||
    sample.startsWith("<?xml") ||
    sample.startsWith("<!doctype") ||
    sample.startsWith("<html") ||
    sample.startsWith("<script") ||
    sample.startsWith("<iframe") ||
    sample.includes("<svg") ||
    sample.includes("<script")
  );
}

function isExecutableOrDisguisedNonImage(buf: Buffer): boolean {
  if (buf.length < 4) return false;
  // Windows PE/MZ executable
  if (buf[0] === 0x4d && buf[1] === 0x5a) return true;
  // Linux ELF
  if (buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46) return true;
  // PDF
  if (buf.subarray(0, 5).toString("ascii") === "%PDF-") return true;
  // ZIP / OOXML / JAR
  if (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) return true;
  // Mach-O / Java class
  const u32be = buf.readUInt32BE(0);
  if (
    u32be === 0xfeedface ||
    u32be === 0xfeedfacf ||
    u32be === 0xcafebabe ||
    u32be === 0xcefaedfe ||
    u32be === 0xcffaedfe
  ) {
    return true;
  }
  // Shebang script
  if (buf[0] === 0x23 && buf[1] === 0x21) return true;
  return false;
}

/** Checks ISO Base Media File Format (ISOBMFF) `ftyp` brands for HEIC, HEIF, or AVIF. */
function detectIsobmffBrand(buf: Buffer): "heic" | "heif" | "avif" | null {
  if (buf.length < 16) return null;
  if (buf.subarray(4, 8).toString("ascii") !== "ftyp") return null;

  const boxSize = buf.readUInt32BE(0);
  const ftypEnd = Math.min(buf.length, Math.max(16, boxSize));
  const majorBrand = buf.subarray(8, 12).toString("ascii");
  const compatible: string[] = [majorBrand];

  for (let off = 16; off + 4 <= ftypEnd; off += 4) {
    compatible.push(buf.subarray(off, off + 4).toString("ascii"));
  }

  const hasHeic = compatible.some((b) => ["heic", "heix", "hevc", "hevx"].includes(b));
  const hasHeif = compatible.some((b) => ["mif1", "msf1", "heif"].includes(b));
  const hasAvif = compatible.some((b) => ["avif", "avis"].includes(b));

  if (majorBrand === "avif" || majorBrand === "avis") return "avif";
  if (["heic", "heix", "hevc", "hevx"].includes(majorBrand)) return "heic";
  if (hasHeic) return "heic";
  if (hasAvif && !hasHeif) return "avif";
  if (hasAvif && majorBrand === "mif1" && !hasHeic) return "avif";
  if (hasHeif) return "heif";
  return null;
}

/** Detects whether an ISOBMFF file embeds a container-level `irot` or `imir` transform box. */
function hasIsobmffTransformBox(buf: Buffer): boolean {
  const scanLimit = Math.min(buf.length, 32 * 1024);
  const slice = buf.subarray(0, scanLimit);
  return slice.includes(Buffer.from("irot", "ascii")) || slice.includes(Buffer.from("imir", "ascii"));
}

export function detectBinaryImageFormat(buf: Buffer): ApprovedImageFormat | "svg" | "executable" | "unsupported" {
  if (!buf || buf.length < 4) return "unsupported";

  if (isSvgOrActiveMarkup(buf)) return "svg";
  if (isExecutableOrDisguisedNonImage(buf)) return "executable";

  if (buf.length >= 12) {
    // JPEG
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpeg";
    // PNG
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
    // WebP
    if (buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") {
      return "webp";
    }
    // GIF
    const gifSig = buf.subarray(0, 6).toString("ascii");
    if (gifSig === "GIF87a" || gifSig === "GIF89a") return "gif";
    // TIFF (little-endian II* or big-endian MM\0*)
    if (
      (buf[0] === 0x49 && buf[1] === 0x49 && buf[2] === 0x2a && buf[3] === 0x00) ||
      (buf[0] === 0x4d && buf[1] === 0x4d && buf[2] === 0x00 && buf[3] === 0x2a)
    ) {
      return "tiff";
    }
    // ISOBMFF (HEIC / HEIF / AVIF)
    const isobmff = detectIsobmffBrand(buf);
    if (isobmff) return isobmff;
  }

  // BMP (min 26 bytes verified by parseBmpHeader)
  if (buf[0] === 0x42 && buf[1] === 0x4d && parseBmpHeader(buf)) {
    return "bmp";
  }

  return "unsupported";
}

function formatsAreCompatible(
  declared: ApprovedImageFormat,
  actual: ApprovedImageFormat
): boolean {
  if (declared === actual) return true;
  // Apple/Android tools frequently pair .heic extension with mif1 HEIF brand or vice versa
  if (
    (declared === "heic" || declared === "heif") &&
    (actual === "heic" || actual === "heif")
  ) {
    return true;
  }
  return false;
}

async function decodeHeicWithLibheif(
  buf: Buffer,
  limits: MediaCategoryLimits
): Promise<{ width: number; height: number; rgba: Buffer; hasAlpha: boolean }> {
  // Dynamically require bundled WASM build so Next.js/Vercel never fails resolving external .wasm paths
  const libheif = (await import("libheif-js/wasm-bundle")).default;
  const decoder = new libheif.HeifDecoder();
  let images: ReturnType<InstanceType<typeof libheif.HeifDecoder>["decode"]> = [];
  try {
    images = decoder.decode(buf);
  } catch {
    throw new Error("Corrupted or unreadable HEIC/HEIF container.");
  }

  if (!Array.isArray(images) || images.length === 0) {
    throw new Error("HEIC/HEIF file contains no decodable image frames.");
  }

  const primary = images.find((im) => im.is_primary?.()) ?? images[0];
  try {
    const width = primary.get_width();
    const height = primary.get_height();

    if (!width || !height || width <= 0 || height <= 0) {
      throw new Error("HEIC/HEIF image reported invalid zero dimensions.");
    }
    if (
      width > limits.maxInputWidth ||
      height > limits.maxInputHeight ||
      width * height > limits.maxInputPixels
    ) {
      throw new Error(
        `HEIC/HEIF dimensions (${width}×${height}px) exceed safe processing limits (max ${limits.maxInputWidth}×${limits.maxInputHeight}px).`
      );
    }

    const hasAlpha = Boolean(primary.has_alpha_channel?.());
    const outArray = new Uint8ClampedArray(width * height * 4);
    const decoded = await new Promise<{ data: Uint8ClampedArray; width: number; height: number }>(
      (resolve, reject) => {
        primary.display({ data: outArray, width, height }, (result) => {
          if (!result || !result.data) {
            reject(new Error("Failed decoding HEIC/HEIF pixel data. The bitstream may use an unsupported 10-bit/proprietary codec or be corrupted."));
            return;
          }
          resolve(result);
        });
      }
    );

    const rgba = Buffer.from(
      decoded.data.buffer,
      decoded.data.byteOffset,
      decoded.data.byteLength
    );
    return { width: decoded.width, height: decoded.height, rgba, hasAlpha };
  } finally {
    for (const im of images) {
      try {
        im.free();
      } catch {
        // Ignore WASM free error
      }
    }
  }
}

function applyManualExifOrientation(
  pipeline: Sharp,
  orientation?: number
): { pipeline: Sharp; normalized: boolean } {
  switch (orientation) {
    case 2:
      return { pipeline: pipeline.flop(), normalized: true };
    case 3:
      return { pipeline: pipeline.rotate(180), normalized: true };
    case 4:
      return { pipeline: pipeline.flip(), normalized: true };
    case 5:
      return { pipeline: pipeline.rotate(90).flop(), normalized: true };
    case 6:
      return { pipeline: pipeline.rotate(90), normalized: true };
    case 7:
      return { pipeline: pipeline.rotate(270).flop(), normalized: true };
    case 8:
      return { pipeline: pipeline.rotate(270), normalized: true };
    default:
      return { pipeline, normalized: false };
  }
}

export async function processUploadedImage(
  buf: Buffer,
  options: {
    category: MediaUploadCategory;
    filename?: string | null;
    declaredMimeType?: string | null;
    limitsOverride?: Partial<MediaCategoryLimits>;
  }
): Promise<ImageProcessingOutcome> {
  const baseLimits = MEDIA_CATEGORY_LIMITS[options.category];
  const limits: MediaCategoryLimits = {
    ...baseLimits,
    ...(options.limitsOverride ?? {}),
  };

  if (!buf || buf.length === 0) {
    return {
      valid: false,
      error: `Uploaded file is empty. Supported formats: ${SUPPORTED_IMAGE_FORMATS_LABEL}.`,
      detectedFormat: "unsupported",
    };
  }

  const extFmt = mapExtensionToApprovedFormat(options.filename);
  const mimeFmt = mapMimeToApprovedFormat(options.declaredMimeType);
  const detected = detectBinaryImageFormat(buf);

  if (extFmt === "svg" || mimeFmt === "svg" || detected === "svg") {
    return {
      valid: false,
      error: `SVG, XML, and HTML files are blocked for security reasons. Upload ${SUPPORTED_IMAGE_FORMATS_LABEL}.`,
      detectedFormat: "svg",
    };
  }

  if (detected === "executable") {
    return {
      valid: false,
      error: "Disguised executable, PDF, or archive file rejected for security reasons.",
      detectedFormat: "executable",
    };
  }

  if (detected === "unsupported") {
    return {
      valid: false,
      error: `Unrecognized or corrupted image signature. Supported formats: ${SUPPORTED_IMAGE_FORMATS_LABEL}.`,
      detectedFormat: "unsupported",
    };
  }

  // Enforce extension consistency
  if (extFmt === "other" || (extFmt !== null && !formatsAreCompatible(extFmt, detected))) {
    return {
      valid: false,
      error: `Disguised file rejected: file extension does not match actual ${detected.toUpperCase()} image content.`,
      detectedFormat: "unsupported",
    };
  }

  // Enforce MIME consistency (allowing empty or application/octet-stream from HEIC/TIFF/BMP pickers)
  if (mimeFmt === "other" || (mimeFmt !== null && !formatsAreCompatible(mimeFmt, detected))) {
    return {
      valid: false,
      error: `Disguised MIME type rejected: declared content type does not match actual ${detected.toUpperCase()} image content.`,
      detectedFormat: "unsupported",
    };
  }

  // Enforce raw byte limit BEFORE expensive decode
  const maxRaw = detected === "gif" ? limits.maxGifBytes : limits.maxRawBytes;
  if (buf.length > maxRaw) {
    return {
      valid: false,
      error: `${limits.label} exceeds the ${formatBytesToMb(maxRaw)} limit (${formatBytesToMb(buf.length)} uploaded).`,
      detectedFormat: detected,
    };
  }

  try {
    // ── Animated / Static GIF Handling ──────────────────────────────────────
    if (detected === "gif") {
      const gifInfo = inspectGifStructure(buf);
      if (gifInfo.corrupt || !gifInfo.width || !gifInfo.height) {
        return {
          valid: false,
          error: "Corrupted or unreadable GIF file structure.",
          detectedFormat: "gif",
        };
      }
      if (
        gifInfo.width < limits.minWidth ||
        gifInfo.height < limits.minHeight
      ) {
        return {
          valid: false,
          error: `${limits.label} dimensions (${gifInfo.width}×${gifInfo.height}px) must be at least ${limits.minWidth}×${limits.minHeight}px.`,
          detectedFormat: "gif",
        };
      }
      if (
        gifInfo.width > limits.maxInputWidth ||
        gifInfo.height > limits.maxInputHeight ||
        gifInfo.width * gifInfo.height > limits.maxInputPixels
      ) {
        return {
          valid: false,
          error: `GIF dimensions (${gifInfo.width}×${gifInfo.height}px) exceed max ${limits.maxInputWidth}×${limits.maxInputHeight}px.`,
          detectedFormat: "gif",
        };
      }

      // Preserve animated GIF intact so frame timing and transparency never flatten
      if (gifInfo.isAnimated) {
        let thumb: ProcessedImageResult["thumbnail"];
        try {
          const thumbResult = await sharp(buf, {
            limitInputPixels: limits.maxInputPixels,
            animated: false,
            pages: 1,
          })
            .resize({ width: limits.thumbnailWidth, withoutEnlargement: true })
            .webp({ quality: 80 })
            .toBuffer({ resolveWithObject: true });
          thumb = {
            buffer: thumbResult.data,
            width: thumbResult.info.width,
            height: thumbResult.info.height,
            mimeType: "image/webp",
            ext: "webp",
          };
        } catch {
          thumb = undefined;
        }

        return {
          valid: true,
          originalFormat: "gif",
          originalMimeType: "image/gif",
          originalSizeBytes: buf.length,
          outputFormat: "gif",
          outputMimeType: "image/gif",
          outputExt: "gif",
          buffer: buf,
          outputSizeBytes: buf.length,
          width: gifInfo.width,
          height: gifInfo.height,
          wasConverted: false,
          wasOptimised: false,
          orientationNormalized: false,
          hasAlpha: true,
          isAnimated: true,
          frameCount: gifInfo.frameCount,
          thumbnail: thumb,
        };
      }
    }

    // ── Build Base Sharp Pipeline (pre-checking dimensions for bomb safety) ──
    let workPipeline: Sharp;
    let sourceHasAlpha = false;
    let sourceOrientation: number | undefined;
    let orientationNormalized = false;

    if (detected === "bmp") {
      const hdr = parseBmpHeader(buf);
      if (!hdr) {
        return {
          valid: false,
          error: "Corrupted or invalid BMP image header.",
          detectedFormat: "bmp",
        };
      }
      if (hdr.width < limits.minWidth || hdr.absHeight < limits.minHeight) {
        return {
          valid: false,
          error: `${limits.label} dimensions (${hdr.width}×${hdr.absHeight}px) must be at least ${limits.minWidth}×${limits.minHeight}px.`,
          detectedFormat: "bmp",
        };
      }
      const decodedBmp = decodeBmpToRgba(buf, {
        maxWidth: limits.maxInputWidth,
        maxHeight: limits.maxInputHeight,
        maxPixels: limits.maxInputPixels,
      });
      sourceHasAlpha = decodedBmp.hasAlpha;
      workPipeline = sharp(decodedBmp.rgba, {
        raw: { width: decodedBmp.width, height: decodedBmp.height, channels: 4 },
      });
      if (!decodedBmp.hasAlpha) {
        workPipeline = workPipeline.removeAlpha();
      }
    } else if (detected === "heic" || detected === "heif") {
      // Inspect EXIF orientation first via Sharp header reader (fast, does not invoke HEVC decoder)
      let containerMeta: Metadata | null = null;
      try {
        containerMeta = await sharp(buf, { limitInputPixels: limits.maxInputPixels }).metadata();
      } catch {
        containerMeta = null;
      }

      const decodedHeic = await decodeHeicWithLibheif(buf, limits);
      sourceHasAlpha = decodedHeic.hasAlpha;
      sourceOrientation = containerMeta?.orientation;

      workPipeline = sharp(decodedHeic.rgba, {
        raw: { width: decodedHeic.width, height: decodedHeic.height, channels: 4 },
      });
      if (!decodedHeic.hasAlpha) {
        workPipeline = workPipeline.removeAlpha();
      }

      // libheif already executes `irot`/`imir` box transforms. Only apply EXIF orientation
      // manually if no ISOBMFF `irot` box exists AND EXIF specifies orientation > 1.
      const irotPresent = hasIsobmffTransformBox(buf);
      if (!irotPresent && sourceOrientation && sourceOrientation > 1) {
        const rotated = applyManualExifOrientation(workPipeline, sourceOrientation);
        workPipeline = rotated.pipeline;
        orientationNormalized = rotated.normalized;
      } else if (irotPresent) {
        // Record that orientation metadata existed (container transform already applied)
        orientationNormalized =
          Boolean(containerMeta?.width && containerMeta?.height &&
            (containerMeta.width !== decodedHeic.width || containerMeta.height !== decodedHeic.height));
      }
    } else {
      // JPEG, PNG, WebP, Static GIF, AVIF, TIFF via native Sharp libvips
      const meta = await sharp(buf, {
        limitInputPixels: limits.maxInputPixels,
        sequentialRead: true,
      }).metadata();

      if (!meta.width || !meta.height || meta.width <= 0 || meta.height <= 0) {
        return {
          valid: false,
          error: `Corrupted or unreadable ${detected.toUpperCase()} image metadata.`,
          detectedFormat: detected,
        };
      }

      sourceHasAlpha = Boolean(meta.hasAlpha);
      sourceOrientation = meta.orientation;

      if (
        meta.width > limits.maxInputWidth ||
        meta.height > limits.maxInputHeight ||
        meta.width * meta.height > limits.maxInputPixels
      ) {
        return {
          valid: false,
          error: `Image dimensions (${meta.width}×${meta.height}px) exceed max allowed input limits (${limits.maxInputWidth}×${limits.maxInputHeight}px).`,
          detectedFormat: detected,
        };
      }

      // Verify full pixel decoding catches truncated/corrupt streams early
      workPipeline = sharp(buf, {
        limitInputPixels: limits.maxInputPixels,
        sequentialRead: true,
      });

      if (sourceOrientation && sourceOrientation > 1) {
        workPipeline = workPipeline.rotate();
        orientationNormalized = true;
      }
    }

    // Materialize normalised raw RGBA pixel stream ONCE to verify decoding & exact post-rotation dimensions
    const normalizedRaw = await workPipeline
      .toColorspace("srgb")
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const normWidth = normalizedRaw.info.width;
    const normHeight = normalizedRaw.info.height;
    const effectiveHasAlpha = sourceHasAlpha && normalizedRaw.info.channels >= 4;

    if (normWidth < limits.minWidth || normHeight < limits.minHeight) {
      return {
        valid: false,
        error: `${limits.label} dimensions (${normWidth}×${normHeight}px) must be at least ${limits.minWidth}×${limits.minHeight}px.`,
        detectedFormat: detected,
      };
    }

    const needsResize =
      normWidth > limits.maxDeliveryWidth || normHeight > limits.maxDeliveryHeight;

    // Decide whether to pass through already-optimised web files untouched
    // to avoid generational quality loss
    const isNativeWebFormat =
      detected === "webp" || detected === "avif" || detected === "jpeg" || detected === "png";
    const canPassthrough =
      isNativeWebFormat &&
      !needsResize &&
      !orientationNormalized &&
      (detected === "webp" ||
        detected === "avif" ||
        (detected === "jpeg" && buf.length <= OPTIMIZED_PASSTHROUGH_MAX_BYTES) ||
        (detected === "png" && buf.length <= RECOMPRESS_PNG_THRESHOLD_BYTES));

    let primaryBuffer: Buffer;
    let outputFormat: ProcessedImageResult["outputFormat"];
    let outputMimeType: string;
    let outputExt: string;
    let finalWidth = normWidth;
    let finalHeight = normHeight;
    let wasConverted = false;
    let wasOptimised = false;

    const makeBaseSharp = () => {
      const s = sharp(normalizedRaw.data, {
        raw: {
          width: normalizedRaw.info.width,
          height: normalizedRaw.info.height,
          channels: normalizedRaw.info.channels,
        },
      });
      return effectiveHasAlpha ? s : s.removeAlpha();
    };

    if (canPassthrough) {
      primaryBuffer = buf;
      outputFormat = detected;
      outputMimeType = FORMAT_CANONICAL_MIME[detected];
      outputExt = detected === "jpeg" ? "jpg" : detected;
    } else {
      let pipeline = makeBaseSharp();
      if (needsResize) {
        pipeline = pipeline.resize({
          width: limits.maxDeliveryWidth,
          height: limits.maxDeliveryHeight,
          fit: "inside",
          withoutEnlargement: true,
        });
      }

      // Preserve AVIF as AVIF when resizing AVIF, otherwise encode to WebP for maximum web perf + alpha
      if (detected === "avif") {
        const out = await pipeline
          .avif({ quality: Math.max(60, limits.webpQuality - 15), effort: 4 })
          .toBuffer({ resolveWithObject: true });
        primaryBuffer = out.data;
        outputFormat = "avif";
        outputMimeType = "image/avif";
        outputExt = "avif";
        finalWidth = out.info.width;
        finalHeight = out.info.height;
        wasConverted = false;
        wasOptimised = true;
      } else {
        const out = await pipeline
          .webp({
            quality: limits.webpQuality,
            alphaQuality: 92,
            effort: 4,
          })
          .toBuffer({ resolveWithObject: true });
        primaryBuffer = out.data;
        outputFormat = "webp";
        outputMimeType = "image/webp";
        outputExt = "webp";
        finalWidth = out.info.width;
        finalHeight = out.info.height;
        wasConverted = detected !== "webp";
        wasOptimised = true;
      }
    }

    // Check banner-like size ceiling on final stored artifact (e.g. ensure <= bucket limit)
    if (
      (options.category === "banner_desktop" || options.category === "banner_mobile") &&
      primaryBuffer.length > 5 * 1024 * 1024
    ) {
      // Re-encode slightly more aggressively to fit the 5 MB banner delivery budget
      const out = await makeBaseSharp()
        .resize({
          width: limits.maxDeliveryWidth,
          height: limits.maxDeliveryHeight,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 76, alphaQuality: 85, effort: 5 })
        .toBuffer({ resolveWithObject: true });
      primaryBuffer = out.data;
      outputFormat = "webp";
      outputMimeType = "image/webp";
      outputExt = "webp";
      finalWidth = out.info.width;
      finalHeight = out.info.height;
      wasConverted = detected !== "webp";
      wasOptimised = true;
    }

    // Generate lightweight WebP thumbnail & responsive mobile variants once on upload
    let thumbnail: ProcessedImageResult["thumbnail"];
    let mobileVariant: ProcessedImageResult["mobileVariant"];

    if (finalWidth > limits.thumbnailWidth) {
      const thumbOut = await makeBaseSharp()
        .resize({ width: limits.thumbnailWidth, withoutEnlargement: true })
        .webp({ quality: 78, alphaQuality: 85, effort: 4 })
        .toBuffer({ resolveWithObject: true });
      thumbnail = {
        buffer: thumbOut.data,
        width: thumbOut.info.width,
        height: thumbOut.info.height,
        mimeType: "image/webp",
        ext: "webp",
      };
    }

    if (limits.mobileVariantWidth && finalWidth > limits.mobileVariantWidth) {
      const mobOut = await makeBaseSharp()
        .resize({ width: limits.mobileVariantWidth, withoutEnlargement: true })
        .webp({ quality: 82, alphaQuality: 88, effort: 4 })
        .toBuffer({ resolveWithObject: true });
      mobileVariant = {
        buffer: mobOut.data,
        width: mobOut.info.width,
        height: mobOut.info.height,
        mimeType: "image/webp",
        ext: "webp",
      };
    }

    return {
      valid: true,
      originalFormat: detected,
      originalMimeType: FORMAT_CANONICAL_MIME[detected],
      originalSizeBytes: buf.length,
      outputFormat,
      outputMimeType,
      outputExt,
      buffer: primaryBuffer,
      outputSizeBytes: primaryBuffer.length,
      width: finalWidth,
      height: finalHeight,
      wasConverted,
      wasOptimised,
      orientationNormalized,
      hasAlpha: effectiveHasAlpha,
      isAnimated: false,
      frameCount: 1,
      thumbnail,
      mobileVariant,
    };
  } catch (err: unknown) {
    const message =
      err instanceof Error
        ? err.message
        : `Corrupted or unprocessable ${detected.toUpperCase()} image.`;
    return {
      valid: false,
      error: message,
      detectedFormat: detected,
    };
  }
}
