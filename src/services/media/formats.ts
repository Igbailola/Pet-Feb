/**
 * Client- and server-safe media format definitions, upload category limits,
 * and client pre-validation helpers for Pet-Feb admin image workflows.
 *
 * Keep zero Node-only imports in this file so Client Components can import it directly.
 * KYC verification documents remain intentionally separate in `@/services/kyc/`.
 */

export type ApprovedImageFormat =
  | "jpeg"
  | "png"
  | "webp"
  | "gif"
  | "heic"
  | "heif"
  | "avif"
  | "tiff"
  | "bmp";

export type MediaUploadCategory =
  | "product"
  | "accessory"
  | "banner_desktop"
  | "banner_mobile"
  | "blog"
  | "testimonial"
  | "project"
  | "training"
  | "cms";

export interface MediaCategoryLimits {
  category: MediaUploadCategory;
  label: string;
  folder: string;
  maxRawBytes: number;
  maxGifBytes: number;
  maxInputWidth: number;
  maxInputHeight: number;
  minWidth: number;
  minHeight: number;
  maxInputPixels: number;
  maxDeliveryWidth: number;
  maxDeliveryHeight: number;
  thumbnailWidth: number;
  mobileVariantWidth: number | null;
  webpQuality: number;
}

export const APPROVED_IMAGE_EXTENSIONS = [
  "jpg",
  "jpeg",
  "png",
  "webp",
  "gif",
  "heic",
  "heif",
  "avif",
  "tif",
  "tiff",
  "bmp",
] as const;

export const APPROVED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
  "image/avif",
  "image/tiff",
  "image/bmp",
] as const;

/** HTML file input `accept` string covering all 9 approved formats (excluding SVG). */
export const ADMIN_IMAGE_ACCEPT_ATTR = [
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".gif",
  ".heic",
  ".heif",
  ".avif",
  ".tif",
  ".tiff",
  ".bmp",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
  "image/heic-sequence",
  "image/heif-sequence",
  "image/avif",
  "image/tiff",
  "image/bmp",
  "image/x-ms-bmp",
].join(",");

export const SUPPORTED_IMAGE_FORMATS_LABEL =
  "JPG, JPEG, PNG, WebP, GIF, HEIC, HEIF, AVIF, TIFF, BMP";

const MB = 1024 * 1024;
const DEFAULT_MAX_INPUT_PIXELS = 40_000_000; // 40 MP decompression-bomb ceiling

export const MEDIA_CATEGORY_LIMITS: Record<MediaUploadCategory, MediaCategoryLimits> = {
  banner_desktop: {
    category: "banner_desktop",
    label: "Desktop Banner",
    folder: "banners",
    maxRawBytes: 15 * MB,
    maxGifBytes: 10 * MB,
    minWidth: 320,
    minHeight: 120,
    maxInputWidth: 8000,
    maxInputHeight: 8000,
    maxInputPixels: DEFAULT_MAX_INPUT_PIXELS,
    maxDeliveryWidth: 2400,
    maxDeliveryHeight: 1600,
    thumbnailWidth: 480,
    mobileVariantWidth: 960,
    webpQuality: 85,
  },
  banner_mobile: {
    category: "banner_mobile",
    label: "Mobile Banner",
    folder: "banners",
    maxRawBytes: 12 * MB,
    maxGifBytes: 10 * MB,
    minWidth: 320,
    minHeight: 120,
    maxInputWidth: 6000,
    maxInputHeight: 6000,
    maxInputPixels: DEFAULT_MAX_INPUT_PIXELS,
    maxDeliveryWidth: 1200,
    maxDeliveryHeight: 1600,
    thumbnailWidth: 360,
    mobileVariantWidth: null,
    webpQuality: 84,
  },
  product: {
    category: "product",
    label: "Product Image",
    folder: "products",
    maxRawBytes: 15 * MB,
    maxGifBytes: 10 * MB,
    minWidth: 64,
    minHeight: 64,
    maxInputWidth: 8000,
    maxInputHeight: 8000,
    maxInputPixels: DEFAULT_MAX_INPUT_PIXELS,
    maxDeliveryWidth: 1800,
    maxDeliveryHeight: 1800,
    thumbnailWidth: 360,
    mobileVariantWidth: 760,
    webpQuality: 85,
  },
  accessory: {
    category: "accessory",
    label: "Accessory Image",
    folder: "accessories",
    maxRawBytes: 10 * MB,
    maxGifBytes: 8 * MB,
    minWidth: 48,
    minHeight: 48,
    maxInputWidth: 6000,
    maxInputHeight: 6000,
    maxInputPixels: DEFAULT_MAX_INPUT_PIXELS,
    maxDeliveryWidth: 1200,
    maxDeliveryHeight: 1200,
    thumbnailWidth: 280,
    mobileVariantWidth: 640,
    webpQuality: 84,
  },
  blog: {
    category: "blog",
    label: "Blog Cover Image",
    folder: "blog",
    maxRawBytes: 15 * MB,
    maxGifBytes: 10 * MB,
    minWidth: 120,
    minHeight: 80,
    maxInputWidth: 8000,
    maxInputHeight: 8000,
    maxInputPixels: DEFAULT_MAX_INPUT_PIXELS,
    maxDeliveryWidth: 1920,
    maxDeliveryHeight: 1400,
    thumbnailWidth: 400,
    mobileVariantWidth: 800,
    webpQuality: 84,
  },
  testimonial: {
    category: "testimonial",
    label: "Testimonial Avatar",
    folder: "testimonials",
    maxRawBytes: 10 * MB,
    maxGifBytes: 6 * MB,
    minWidth: 48,
    minHeight: 48,
    maxInputWidth: 6000,
    maxInputHeight: 6000,
    maxInputPixels: DEFAULT_MAX_INPUT_PIXELS,
    maxDeliveryWidth: 720,
    maxDeliveryHeight: 720,
    thumbnailWidth: 200,
    mobileVariantWidth: null,
    webpQuality: 84,
  },
  project: {
    category: "project",
    label: "Project Showcase Image",
    folder: "cms/projects",
    maxRawBytes: 15 * MB,
    maxGifBytes: 10 * MB,
    minWidth: 120,
    minHeight: 80,
    maxInputWidth: 8000,
    maxInputHeight: 8000,
    maxInputPixels: DEFAULT_MAX_INPUT_PIXELS,
    maxDeliveryWidth: 1920,
    maxDeliveryHeight: 1400,
    thumbnailWidth: 400,
    mobileVariantWidth: 800,
    webpQuality: 84,
  },
  training: {
    category: "training",
    label: "Training Program Image",
    folder: "cms/training",
    maxRawBytes: 15 * MB,
    maxGifBytes: 10 * MB,
    minWidth: 120,
    minHeight: 80,
    maxInputWidth: 8000,
    maxInputHeight: 8000,
    maxInputPixels: DEFAULT_MAX_INPUT_PIXELS,
    maxDeliveryWidth: 1920,
    maxDeliveryHeight: 1400,
    thumbnailWidth: 400,
    mobileVariantWidth: 800,
    webpQuality: 84,
  },
  cms: {
    category: "cms",
    label: "CMS Media",
    folder: "cms",
    maxRawBytes: 15 * MB,
    maxGifBytes: 10 * MB,
    minWidth: 48,
    minHeight: 48,
    maxInputWidth: 8000,
    maxInputHeight: 8000,
    maxInputPixels: DEFAULT_MAX_INPUT_PIXELS,
    maxDeliveryWidth: 1920,
    maxDeliveryHeight: 1400,
    thumbnailWidth: 400,
    mobileVariantWidth: 800,
    webpQuality: 84,
  },
};

export function mapExtensionToApprovedFormat(
  filename?: string | null
): ApprovedImageFormat | "svg" | "other" | null {
  if (!filename) return null;
  const base = filename.split(/[/\\]/).pop() ?? filename;
  const idx = base.lastIndexOf(".");
  if (idx <= 0 || idx === base.length - 1) return null;
  const ext = base.slice(idx + 1).toLowerCase();
  switch (ext) {
    case "jpg":
    case "jpeg":
    case "jfif":
      return "jpeg";
    case "png":
      return "png";
    case "webp":
      return "webp";
    case "gif":
      return "gif";
    case "heic":
      return "heic";
    case "heif":
      return "heif";
    case "avif":
      return "avif";
    case "tif":
    case "tiff":
      return "tiff";
    case "bmp":
    case "dib":
      return "bmp";
    case "svg":
    case "svgz":
      return "svg";
    default:
      return "other";
  }
}

export function mapMimeToApprovedFormat(
  mime?: string | null
): ApprovedImageFormat | "svg" | "other" | null {
  if (!mime) return null;
  const clean = mime.toLowerCase().split(";")[0].trim();
  if (!clean || clean === "application/octet-stream" || clean === "binary/octet-stream") {
    return null;
  }
  switch (clean) {
    case "image/jpeg":
    case "image/jpg":
    case "image/pjpeg":
      return "jpeg";
    case "image/png":
    case "image/x-png":
      return "png";
    case "image/webp":
      return "webp";
    case "image/gif":
      return "gif";
    case "image/heic":
    case "image/heic-sequence":
      return "heic";
    case "image/heif":
    case "image/heif-sequence":
      return "heif";
    case "image/avif":
      return "avif";
    case "image/tiff":
    case "image/tif":
      return "tiff";
    case "image/bmp":
    case "image/x-ms-bmp":
    case "image/x-bmp":
      return "bmp";
    case "image/svg+xml":
    case "text/xml":
    case "application/xml":
    case "text/html":
      return "svg";
    default:
      return "other";
  }
}

/**
 * Client-side pre-validation helper that supports HEIC/HEIF/TIFF/BMP/AVIF even
 * when browsers omit `file.type` (empty string or application/octet-stream),
 * while strictly blocking SVG and oversize/disguised files.
 */
export function validateClientImageSelection(
  file: Pick<File, "name" | "type" | "size">,
  category: MediaUploadCategory
): { valid: true } | { valid: false; error: string } {
  const limits = MEDIA_CATEGORY_LIMITS[category];
  if (!file || file.size <= 0) {
    return { valid: false, error: "Selected file is empty." };
  }

  const extFmt = mapExtensionToApprovedFormat(file.name);
  const mimeFmt = mapMimeToApprovedFormat(file.type);

  if (extFmt === "svg" || mimeFmt === "svg") {
    return {
      valid: false,
      error: `SVG and active HTML/XML files are blocked for security reasons. Supported formats: ${SUPPORTED_IMAGE_FORMATS_LABEL}.`,
    };
  }

  if (extFmt === "other" || mimeFmt === "other") {
    return {
      valid: false,
      error: `Unsupported file type. Supported formats: ${SUPPORTED_IMAGE_FORMATS_LABEL}.`,
    };
  }

  if (!extFmt && !mimeFmt) {
    return {
      valid: false,
      error: `Could not identify an approved image extension or MIME type. Supported formats: ${SUPPORTED_IMAGE_FORMATS_LABEL}.`,
    };
  }

  const isGif = extFmt === "gif" || mimeFmt === "gif";
  const maxBytes = isGif ? limits.maxGifBytes : limits.maxRawBytes;
  if (file.size > maxBytes) {
    const limitMb = (maxBytes / MB).toFixed(maxBytes % MB === 0 ? 0 : 1);
    const sizeMb = (file.size / MB).toFixed(2);
    return {
      valid: false,
      error: `File exceeds the ${limitMb} MB limit for ${limits.label} (${sizeMb} MB selected).`,
    };
  }

  return { valid: true };
}

/**
 * Sanitizes a user-supplied filename stem into a flat ASCII slug without
 * path separators, traversal sequences, control characters, or extension.
 */
export function sanitizeMediaStem(filename?: string | null, fallback = "image"): string {
  const base = (filename ?? "")
    .split(/[/\\]/)
    .pop()
    ?.replace(/\.[^.]+$/, "")
    .normalize("NFKD")
    .replace(/[^\x20-\x7e]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return base && base.length > 0 ? base : fallback;
}

/**
 * Derives deterministic sibling variant URLs ONLY for newly processed URLs that
 * follow Pet-Feb's `-opt.<ext>` naming convention (never guesses variants for legacy
 * URLs or external CDN images).
 */
export function deriveProcessedImageVariants(url: string | null | undefined): {
  primaryUrl: string | null;
  mobileUrl: string | null;
  thumbnailUrl: string | null;
  srcSet: string | undefined;
} {
  if (!url) {
    return { primaryUrl: null, mobileUrl: null, thumbnailUrl: null, srcSet: undefined };
  }
  const match = url.match(/^(.*)-opt\.(webp|jpg|jpeg|png|avif)(\?.*)?$/i);
  if (!match) {
    return { primaryUrl: url, mobileUrl: url, thumbnailUrl: url, srcSet: undefined };
  }
  const [, prefix, , query = ""] = match;
  const mobileUrl = `${prefix}-sm.webp${query}`;
  const thumbnailUrl = `${prefix}-thumb.webp${query}`;
  return {
    primaryUrl: url,
    mobileUrl,
    thumbnailUrl,
    srcSet: `${thumbnailUrl} 360w, ${mobileUrl} 760w, ${url} 1800w`,
  };
}

export function formatCategoryUploadHint(category: MediaUploadCategory): string {
  const l = MEDIA_CATEGORY_LIMITS[category];
  const staticMb = Math.round(l.maxRawBytes / MB);
  const gifMb = Math.round(l.maxGifBytes / MB);
  return `${SUPPORTED_IMAGE_FORMATS_LABEL} · Up to ${staticMb} MB (GIF ${gifMb} MB) · Auto-optimised to WebP on upload · SVG blocked`;
}
