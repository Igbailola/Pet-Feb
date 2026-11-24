import type { AdminSection, BuySmallPermission, StaffPermission } from "@/lib/rbac";

export type BannerPlacementKey =
  | "home.hero"
  | "home.training_cta"
  | "shop.hero"
  | "shop.promo_carousel"
  | "buy_small.hero"
  | "training.hero"
  | "installation.hero"
  | "projects.training_cta"
  | "blog.training_cta"
  | "about.hero"
  | "contact.hero"
  | "support.hero"
  | "cart.hero"
  | "track_order.hero";

export type BannerFormat =
  | "jpeg"
  | "png"
  | "webp"
  | "gif"
  | "heic"
  | "heif"
  | "avif"
  | "tiff"
  | "bmp";
export type BannerStatus = "draft" | "published";
export type BannerSlot = "desktop" | "mobile";

export type BannerVersionAction =
  | "uploaded"
  | "draft_saved"
  | "published"
  | "unpublished"
  | "restored_version"
  | "restored_default";

export interface BannerDimensionsHint {
  width: number;
  height: number;
  aspectRatio: string;
}

export interface BannerPlacementDefinition {
  placement_key: BannerPlacementKey;
  page_key: string;
  page_label: string;
  placement_name: string;
  description: string;
  recommended_desktop: BannerDimensionsHint;
  recommended_mobile: BannerDimensionsHint | null;
  supports_mobile_asset: boolean;
  supports_destination_url: boolean;
  supports_cta_label: boolean;
  cta_note?: string;
  default_media_url: string;
  default_media_type: "image" | "gif" | "video";
  default_alt_text: string;
  default_cta_label: string | null;
  default_cta_url: string | null;
  original_is_video?: boolean;
  revalidation_paths: string[];
  allowed_sections: AdminSection[];
  allowed_permissions?: (BuySmallPermission | StaffPermission)[];
  activity_section: AdminSection;
}

export interface SiteBannerRow {
  placement_key: string;
  draft_desktop_url: string | null;
  draft_desktop_storage_path: string | null;
  draft_desktop_mime_type: string | null;
  draft_desktop_size_bytes: number | null;
  draft_desktop_width: number | null;
  draft_desktop_height: number | null;
  draft_desktop_is_animated: boolean;
  draft_mobile_url: string | null;
  draft_mobile_storage_path: string | null;
  draft_mobile_mime_type: string | null;
  draft_mobile_size_bytes: number | null;
  draft_mobile_width: number | null;
  draft_mobile_height: number | null;
  draft_mobile_is_animated: boolean;
  draft_alt_text: string | null;
  draft_cta_label: string | null;
  draft_cta_url: string | null;
  published_desktop_url: string | null;
  published_desktop_storage_path: string | null;
  published_desktop_mime_type: string | null;
  published_desktop_size_bytes: number | null;
  published_desktop_width: number | null;
  published_desktop_height: number | null;
  published_desktop_is_animated: boolean;
  published_mobile_url: string | null;
  published_mobile_storage_path: string | null;
  published_mobile_mime_type: string | null;
  published_mobile_size_bytes: number | null;
  published_mobile_width: number | null;
  published_mobile_height: number | null;
  published_mobile_is_animated: boolean;
  published_alt_text: string | null;
  published_cta_label: string | null;
  published_cta_url: string | null;
  is_published: boolean;
  has_unpublished_changes: boolean;
  updated_by: string | null;
  updated_by_name: string | null;
  updated_at: string | null;
  published_by: string | null;
  published_by_name: string | null;
  published_at: string | null;
}

export interface BannerVersionRow {
  id: string;
  placement_key: string;
  version_number: number;
  action_type: BannerVersionAction;
  desktop_url: string | null;
  desktop_storage_path: string | null;
  desktop_mime_type: string | null;
  desktop_size_bytes: number | null;
  desktop_width: number | null;
  desktop_height: number | null;
  desktop_is_animated: boolean;
  mobile_url: string | null;
  mobile_storage_path: string | null;
  mobile_mime_type: string | null;
  mobile_size_bytes: number | null;
  mobile_width: number | null;
  mobile_height: number | null;
  mobile_is_animated: boolean;
  alt_text: string | null;
  cta_label: string | null;
  cta_url: string | null;
  status: BannerStatus;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
  notes: string | null;
}

export interface PublishedBannerPublicRow {
  placement_key: string;
  desktop_url: string;
  desktop_mime_type: string | null;
  desktop_width: number | null;
  desktop_height: number | null;
  desktop_is_animated: boolean;
  mobile_url: string | null;
  mobile_mime_type: string | null;
  mobile_width: number | null;
  mobile_height: number | null;
  mobile_is_animated: boolean;
  alt_text: string | null;
  cta_label: string | null;
  cta_url: string | null;
  published_at: string;
}

export interface ResolvedPublicBanner {
  placementKey: BannerPlacementKey;
  isCustomPublished: boolean;
  desktopUrl: string;
  mobileUrl: string | null;
  altText: string;
  ctaLabel: string | null;
  ctaUrl: string | null;
  isAnimatedGif: boolean;
  mobileIsAnimatedGif: boolean;
  useOriginalVideo: boolean;
}

export interface BannerUploadLimitsConfig {
  maxImageBytes: number;
  maxGifBytes: number;
  minWidth: number;
  minHeight: number;
  maxWidth: number;
  maxHeight: number;
}

export interface BannerMediaValidationResult {
  valid: boolean;
  error?: string;
  format: BannerFormat | "svg" | "unsupported";
  canonicalMimeType: string | null;
  canonicalExt: string | null;
  byteLength: number;
  width: number | null;
  height: number | null;
  isAnimated: boolean;
  frameCount: number;
}

export function isBannerSchemaPendingError(message?: string | null): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    (lower.includes("site_banners") ||
      lower.includes("banner_versions") ||
      lower.includes("can_manage_banner_placement")) &&
    (lower.includes("does not exist") ||
      lower.includes("could not find the table") ||
      lower.includes("schema cache") ||
      lower.includes("undefined function"))
  );
}
