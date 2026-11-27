import {
  hasPermission,
  type AdminSection,
  type StaffPermission,
} from "@/lib/rbac";
import type {
  BannerPlacementDefinition,
  BannerPlacementKey,
  PublishedBannerPublicRow,
  ResolvedPublicBanner,
  SiteBannerRow,
} from "./types";

export const BANNER_PLACEMENTS: BannerPlacementDefinition[] = [
  {
    placement_key: "home.hero",
    page_key: "home",
    page_label: "Homepage",
    placement_name: "Hero Banner",
    description:
      "Full-bleed above-the-fold backdrop behind the main Pet-Feb headline and primary CTAs. Falls back to the original ambient solar video when unpublished or restored.",
    recommended_desktop: { width: 1920, height: 1080, aspectRatio: "16:9" },
    recommended_mobile: { width: 1080, height: 1350, aspectRatio: "4:5" },
    supports_mobile_asset: true,
    supports_destination_url: true,
    supports_cta_label: true,
    default_media_url: "/hero-poster.jpg",
    default_media_type: "video",
    default_alt_text: "Pet-Feb sustainable solar energy installations in Nigeria",
    default_cta_label: "View Shop",
    default_cta_url: "/shop",
    original_is_video: true,
    revalidation_paths: ["/"],
    allowed_sections: ["cms"],
    activity_section: "cms",
  },
  {
    placement_key: "home.training_cta",
    page_key: "home",
    page_label: "Homepage",
    placement_name: "Solar Training CTA Banner",
    description:
      "Split-panel feature banner showcasing the Pet-Feb Solar Academy Training section on the homepage.",
    recommended_desktop: { width: 1920, height: 814, aspectRatio: "21:9" },
    recommended_mobile: { width: 1080, height: 1080, aspectRatio: "1:1" },
    supports_mobile_asset: true,
    supports_destination_url: true,
    supports_cta_label: true,
    default_media_url:
      "https://framerusercontent.com/images/3nbXbY6KeeNsRkGhg0TmSY1jlU.png?width=3906&height=1656",
    default_media_type: "image",
    default_alt_text: "Hands-on Pet-Feb Solar Academy training workshop",
    default_cta_label: "Join Training",
    default_cta_url: "/training",
    revalidation_paths: ["/"],
    allowed_sections: ["cms"],
    activity_section: "cms",
  },
  {
    placement_key: "shop.hero",
    page_key: "shop",
    page_label: "Shop",
    placement_name: "Shop Hero Banner",
    description:
      "Full-width hero header at the top of the Pet-Feb Solar Shop catalog.",
    recommended_desktop: { width: 2752, height: 1536, aspectRatio: "16:9" },
    recommended_mobile: { width: 1080, height: 1080, aspectRatio: "1:1" },
    supports_mobile_asset: true,
    supports_destination_url: false,
    supports_cta_label: false,
    cta_note: "Display-only hero backdrop — heading and catalog badge render directly over this banner.",
    default_media_url: "/bannerimages/shop-page-banner.jpg",
    default_media_type: "image",
    default_alt_text: "Pet-Feb clean energy solar products and systems",
    default_cta_label: null,
    default_cta_url: null,
    revalidation_paths: ["/shop"],
    allowed_sections: ["products"],
    activity_section: "products",
  },
  {
    placement_key: "shop.promo_carousel",
    page_key: "shop",
    page_label: "Shop",
    placement_name: "Promotional Flyer / Carousel Spotlight",
    description:
      "Featured promotional slide in the Shop campaign carousel with optional click-through destination URL and enquiry button.",
    recommended_desktop: { width: 1600, height: 900, aspectRatio: "16:9" },
    recommended_mobile: { width: 1080, height: 1350, aspectRatio: "4:5" },
    supports_mobile_asset: true,
    supports_destination_url: true,
    supports_cta_label: true,
    default_media_url: "/anniversary/anniv-01.jpg",
    default_media_type: "image",
    default_alt_text: "Pet-Feb special solar promotional campaign banner",
    default_cta_label: "Enquire Now",
    default_cta_url: null,
    revalidation_paths: ["/shop"],
    allowed_sections: ["products"],
    activity_section: "products",
  },
  {
    placement_key: "buy_small.hero",
    page_key: "buy-small",
    page_label: "Buy Small",
    placement_name: "Buy Small Hero Banner",
    description:
      "Featured showcase banner at the top of the Pay Small Small financing page behind calculator metrics.",
    recommended_desktop: { width: 2752, height: 1536, aspectRatio: "16:9" },
    recommended_mobile: { width: 1080, height: 1080, aspectRatio: "1:1" },
    supports_mobile_asset: true,
    supports_destination_url: false,
    supports_cta_label: false,
    cta_note: "Overlay metrics and '#calculator' / '#how-it-works' buttons remain fixed in the page layout.",
    default_media_url: "/bannerimages/buysmall-page-banner.jpg",
    default_media_type: "image",
    default_alt_text: "Pet-Feb Buy Small family enjoying clean solar energy",
    default_cta_label: null,
    default_cta_url: null,
    revalidation_paths: ["/buy-small"],
    allowed_sections: ["other_updates"],
    allowed_permissions: ["buy_small.manage"],
    activity_section: "other_updates",
  },
  {
    placement_key: "training.hero",
    page_key: "training",
    page_label: "Training",
    placement_name: "Training Hero Banner",
    description:
      "Visual showcase card inside the Pet-Feb Solar Academy hero banner alongside the enrollment CTA.",
    recommended_desktop: { width: 1920, height: 814, aspectRatio: "21:9" },
    recommended_mobile: { width: 1080, height: 1080, aspectRatio: "1:1" },
    supports_mobile_asset: true,
    supports_destination_url: true,
    supports_cta_label: true,
    default_media_url:
      "https://framerusercontent.com/images/3nbXbY6KeeNsRkGhg0TmSY1jlU.png?width=3906&height=1656",
    default_media_type: "image",
    default_alt_text: "Pet-Feb hands-on solar technician training session",
    default_cta_label: "Enquire for Next Cohort",
    default_cta_url: "/contact?service=training",
    revalidation_paths: ["/training"],
    allowed_sections: ["other_updates"],
    activity_section: "other_updates",
  },
  {
    placement_key: "installation.hero",
    page_key: "installation",
    page_label: "Installation",
    placement_name: "Installation Hero Banner",
    description:
      "Primary engineering photograph in the Solar Installation Services hero header.",
    recommended_desktop: { width: 1920, height: 814, aspectRatio: "21:9" },
    recommended_mobile: { width: 1080, height: 1080, aspectRatio: "1:1" },
    supports_mobile_asset: true,
    supports_destination_url: false,
    supports_cta_label: false,
    cta_note: "Survey booking CTA points to the interactive assessment flow on the Installation page.",
    default_media_url:
      "https://framerusercontent.com/images/T17xko4xI33fpTlQYYKXJeZJwk.png?width=3906&height=1656",
    default_media_type: "image",
    default_alt_text: "Pet-Feb engineers conducting solar rooftop installation",
    default_cta_label: null,
    default_cta_url: null,
    revalidation_paths: ["/installation"],
    allowed_sections: ["other_updates"],
    activity_section: "other_updates",
  },
  {
    placement_key: "projects.training_cta",
    page_key: "projects",
    page_label: "Projects",
    placement_name: "Projects Training CTA Banner",
    description:
      "Amber split CTA banner at the bottom of the Portfolio & Completed Installations page.",
    recommended_desktop: { width: 1920, height: 814, aspectRatio: "21:9" },
    recommended_mobile: { width: 1080, height: 1080, aspectRatio: "1:1" },
    supports_mobile_asset: true,
    supports_destination_url: true,
    supports_cta_label: true,
    default_media_url:
      "https://framerusercontent.com/images/3nbXbY6KeeNsRkGhg0TmSY1jlU.png?width=3906&height=1656",
    default_media_type: "image",
    default_alt_text: "Pet-Feb Academy solar engineering workshop",
    default_cta_label: "Join Training",
    default_cta_url: "/training",
    revalidation_paths: ["/projects"],
    allowed_sections: ["other_updates"],
    activity_section: "other_updates",
  },
  {
    placement_key: "blog.training_cta",
    page_key: "blog",
    page_label: "Blog",
    placement_name: "Journal Training CTA Banner",
    description:
      "Amber training feature banner displayed at the bottom of the Journal index and article pages.",
    recommended_desktop: { width: 1920, height: 814, aspectRatio: "21:9" },
    recommended_mobile: { width: 1080, height: 1080, aspectRatio: "1:1" },
    supports_mobile_asset: true,
    supports_destination_url: true,
    supports_cta_label: true,
    default_media_url:
      "https://framerusercontent.com/images/3nbXbY6KeeNsRkGhg0TmSY1jlU.png?width=3906&height=1656",
    default_media_type: "image",
    default_alt_text: "Pet-Feb Academy training program banner",
    default_cta_label: "Join Training",
    default_cta_url: "/training",
    revalidation_paths: ["/blog", "/blog/[slug]"],
    allowed_sections: ["blog"],
    activity_section: "blog",
  },
  {
    placement_key: "about.hero",
    page_key: "about",
    page_label: "About",
    placement_name: "About Us Hero Banner",
    description:
      "Rounded hero feature banner showcasing Pet-Feb's team and mission on the About Us page.",
    recommended_desktop: { width: 2752, height: 1536, aspectRatio: "16:9" },
    recommended_mobile: { width: 1080, height: 1080, aspectRatio: "1:1" },
    supports_mobile_asset: true,
    supports_destination_url: false,
    supports_cta_label: false,
    cta_note: "Visual hero showcase banner without an inline CTA link.",
    default_media_url: "/bannerimages/about-page-banner.jpg",
    default_media_type: "image",
    default_alt_text: "Pet-Feb solar leadership and clean energy mission",
    default_cta_label: null,
    default_cta_url: null,
    revalidation_paths: ["/about"],
    allowed_sections: ["cms"],
    activity_section: "cms",
  },
  {
    placement_key: "contact.hero",
    page_key: "contact",
    page_label: "Contact",
    placement_name: "Contact Hero Banner",
    description:
      "Left-column visual banner paired with the customer contact form on /contact.",
    recommended_desktop: { width: 1524, height: 764, aspectRatio: "2:1" },
    recommended_mobile: { width: 1080, height: 1080, aspectRatio: "1:1" },
    supports_mobile_asset: true,
    supports_destination_url: false,
    supports_cta_label: false,
    cta_note: "Display backdrop paired with the Contact inquiry form.",
    default_media_url:
      "https://framerusercontent.com/images/ouN3rsXAKyw7PjwEu9a9id2jDhk.png?width=1524&height=764",
    default_media_type: "image",
    default_alt_text: "Pet-Feb customer care and solar support desk",
    default_cta_label: null,
    default_cta_url: null,
    revalidation_paths: ["/contact"],
    allowed_sections: ["cms"],
    activity_section: "cms",
  },
  {
    placement_key: "support.hero",
    page_key: "support",
    page_label: "Support",
    placement_name: "Support Center Hero Banner",
    description:
      "Technician field photo card displayed at the bottom of the Customer Support & Warranty page.",
    recommended_desktop: { width: 1920, height: 814, aspectRatio: "21:9" },
    recommended_mobile: { width: 1080, height: 1080, aspectRatio: "1:1" },
    supports_mobile_asset: true,
    supports_destination_url: false,
    supports_cta_label: false,
    cta_note: "WhatsApp / Phone / Contact links remain fixed inside the Support panel.",
    default_media_url:
      "https://framerusercontent.com/images/CWkdJA2gAFDbAqRSfKsMSs3EJU.png?width=3906&height=1656",
    default_media_type: "image",
    default_alt_text: "Pet-Feb field technician supporting a customer solar site",
    default_cta_label: null,
    default_cta_url: null,
    revalidation_paths: ["/support"],
    allowed_sections: ["cms"],
    activity_section: "cms",
  },
  {
    placement_key: "cart.hero",
    page_key: "cart",
    page_label: "Cart",
    placement_name: "Shopping Bag Hero Banner",
    description:
      "Wide header banner framing the Shopping Bag items and order summary.",
    recommended_desktop: { width: 2752, height: 1536, aspectRatio: "16:9" },
    recommended_mobile: { width: 1080, height: 720, aspectRatio: "3:2" },
    supports_mobile_asset: true,
    supports_destination_url: false,
    supports_cta_label: false,
    cta_note: "Header visual backdrop for the Shopping Bag workflow.",
    default_media_url: "/bannerimages/cart-page-banner.jpg",
    default_media_type: "image",
    default_alt_text: "Pet-Feb Solar Bag header banner",
    default_cta_label: null,
    default_cta_url: null,
    revalidation_paths: ["/cart"],
    allowed_sections: ["products"],
    activity_section: "products",
  },
  {
    placement_key: "track_order.hero",
    page_key: "track-order",
    page_label: "Track Order",
    placement_name: "Track Order Hero Banner",
    description:
      "Header banner framing the customer delivery & order tracking lookup page.",
    recommended_desktop: { width: 1472, height: 552, aspectRatio: "8:3" },
    recommended_mobile: { width: 1080, height: 720, aspectRatio: "3:2" },
    supports_mobile_asset: true,
    supports_destination_url: false,
    supports_cta_label: false,
    cta_note: "Header backdrop behind the order code lookup form.",
    default_media_url: "/bannerimages/track-order-page-banner.jpg",
    default_media_type: "image",
    default_alt_text: "Pet-Feb solar logistics and delivery tracking",
    default_cta_label: null,
    default_cta_url: null,
    revalidation_paths: ["/track-order"],
    allowed_sections: ["other_updates"],
    activity_section: "other_updates",
  },
];

export const BANNER_PLACEMENT_MAP: Record<
  BannerPlacementKey,
  BannerPlacementDefinition
> = BANNER_PLACEMENTS.reduce(
  (acc, item) => {
    acc[item.placement_key] = item;
    return acc;
  },
  {} as Record<BannerPlacementKey, BannerPlacementDefinition>
);

export function getBannerPlacementDefinition(
  placementKey: string
): BannerPlacementDefinition | null {
  return (
    BANNER_PLACEMENTS.find((p) => p.placement_key === placementKey) ?? null
  );
}

export type BannerAccessUser = {
  sections?: readonly AdminSection[] | null;
  permissions?: readonly (StaffPermission | string)[] | null;
  isSuperAdmin?: boolean | null;
  roles?: readonly unknown[] | null;
  hasExplicitRbac?: boolean | null;
};

const BANNER_PERMISSION_KEYS = [
  "banners.view",
  "banners.create",
  "banners.edit",
  "banners.publish",
  "banners.restore",
] as const;

function hasAnyBannerPermission(permissions: readonly (StaffPermission | string)[]): boolean {
  return permissions.some((perm) =>
    (BANNER_PERMISSION_KEYS as readonly string[]).includes(perm)
  );
}

function hasExplicitRbacContext(user: BannerAccessUser): boolean {
  if (typeof user.hasExplicitRbac === "boolean") {
    return user.hasExplicitRbac;
  }
  return (user.roles?.length ?? 0) > 0 || (user.permissions?.length ?? 0) > 0;
}

export function canManageBannerPlacement(
  user: BannerAccessUser,
  placementKey: string
): boolean {
  const def = getBannerPlacementDefinition(placementKey);
  if (!def) return false;
  if (user.isSuperAdmin) return true;
  const sections = user.sections ?? [];
  const permissions = user.permissions ?? [];

  if (hasAnyBannerPermission(permissions)) {
    return true;
  }

  if (
    def.allowed_permissions &&
    def.allowed_permissions.some((perm) => hasPermission(permissions, perm))
  ) {
    return true;
  }

  // Accounts with explicit RBAC roles or explicit granular permissions NEVER inherit banners via synced staff_sections
  if (hasExplicitRbacContext(user)) {
    return false;
  }

  // Backward-compatible section scoping strictly for pure pre-RBAC legacy section accounts
  if (sections.some((sec) => def.allowed_sections.includes(sec))) {
    return true;
  }
  return false;
}

/**
 * Approved promotional hero banners that staff may edit in the admin dashboard.
 * All other placements in BANNER_PLACEMENTS remain defined for static hero fallback
 * rendering and historical record preservation, and cannot be modified via admin.
 */
export const EDITABLE_PROMOTIONAL_BANNER_KEYS: readonly BannerPlacementKey[] = [
  "shop.hero",
  "training.hero",
] as const;

const EDITABLE_PROMOTIONAL_BANNER_SET = new Set<string>(
  EDITABLE_PROMOTIONAL_BANNER_KEYS
);

export function isEditablePromotionalBanner(
  placementKey: string
): placementKey is "shop.hero" | "training.hero" {
  return EDITABLE_PROMOTIONAL_BANNER_SET.has(placementKey);
}

export function getAccessibleBannerPlacements(
  user: BannerAccessUser
): BannerPlacementDefinition[] {
  return BANNER_PLACEMENTS.filter((item) =>
    canManageBannerPlacement(user, item.placement_key)
  );
}

export function getEditableBannerPlacements(
  user: BannerAccessUser
): BannerPlacementDefinition[] {
  return getAccessibleBannerPlacements(user).filter((item) =>
    isEditablePromotionalBanner(item.placement_key)
  );
}

export function canAccessAnyBannerPlacement(user: BannerAccessUser): boolean {
  return getAccessibleBannerPlacements(user).length > 0;
}

export function canAccessAnyEditableBannerPlacement(
  user: BannerAccessUser
): boolean {
  return getEditableBannerPlacements(user).length > 0;
}

export type BannerPermissionAction = "view" | "create" | "edit" | "publish" | "restore";

export function canEditPromotionalBannerPlacement(
  user: BannerAccessUser,
  placementKey: string,
  action: BannerPermissionAction
): boolean {
  if (!isEditablePromotionalBanner(placementKey)) return false;
  return canPerformBannerAction(user, placementKey, action);
}

export function canPerformBannerAction(
  user: BannerAccessUser,
  placementKey: string,
  action: BannerPermissionAction
): boolean {
  if (!canManageBannerPlacement(user, placementKey)) return false;
  if (user.isSuperAdmin) return true;
  const def = getBannerPlacementDefinition(placementKey);
  if (!def) return false;

  const permissions = user.permissions ?? [];
  if (hasAnyBannerPermission(permissions)) {
    if (action === "view") {
      return hasAnyBannerPermission(permissions);
    }
    return permissions.includes(`banners.${action}`);
  }

  if (
    def.allowed_permissions &&
    def.allowed_permissions.some((perm) => hasPermission(permissions, perm))
  ) {
    return true;
  }

  if (hasExplicitRbacContext(user)) {
    return false;
  }

  // Pure pre-RBAC legacy section account
  return true;
}

export function resolveBannerUiPermissions(user: BannerAccessUser): {
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canPublish: boolean;
  canRestore: boolean;
} {
  const accessible = getAccessibleBannerPlacements(user);
  return {
    canView: accessible.some((p) => canPerformBannerAction(user, p.placement_key, "view")),
    canCreate: accessible.some((p) => canPerformBannerAction(user, p.placement_key, "create")),
    canEdit: accessible.some((p) => canPerformBannerAction(user, p.placement_key, "edit")),
    canPublish: accessible.some((p) => canPerformBannerAction(user, p.placement_key, "publish")),
    canRestore: accessible.some((p) => canPerformBannerAction(user, p.placement_key, "restore")),
  };
}

export function resolveEditableBannerUiPermissions(user: BannerAccessUser): {
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canPublish: boolean;
  canRestore: boolean;
} {
  const editable = getEditableBannerPlacements(user);
  return {
    canView: editable.some((p) => canEditPromotionalBannerPlacement(user, p.placement_key, "view")),
    canCreate: editable.some((p) => canEditPromotionalBannerPlacement(user, p.placement_key, "create")),
    canEdit: editable.some((p) => canEditPromotionalBannerPlacement(user, p.placement_key, "edit")),
    canPublish: editable.some((p) => canEditPromotionalBannerPlacement(user, p.placement_key, "publish")),
    canRestore: editable.some((p) => canEditPromotionalBannerPlacement(user, p.placement_key, "restore")),
  };
}

export function sanitizeBannerDestinationUrl(
  rawUrl?: string | null
): { valid: boolean; value: string | null; error?: string } {
  const trimmed = (rawUrl ?? "").trim();
  if (!trimmed) {
    return { valid: true, value: null };
  }
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return { valid: true, value: trimmed };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return { valid: true, value: parsed.toString() };
    }
    return {
      valid: false,
      value: null,
      error: "Destination URL must start with /, https://, or http://",
    };
  } catch {
    return {
      valid: false,
      value: null,
      error: "Destination URL must be a relative path (/shop) or valid https:// link.",
    };
  }
}

export function resolvePublicBannerFromRow(
  placementKey: BannerPlacementKey,
  row?: SiteBannerRow | null
): ResolvedPublicBanner {
  const def = BANNER_PLACEMENT_MAP[placementKey];
  if (!row || !row.is_published || !row.published_desktop_url) {
    return {
      placementKey,
      isCustomPublished: false,
      desktopUrl: def.default_media_url,
      mobileUrl: null,
      altText: def.default_alt_text,
      ctaLabel: def.default_cta_label,
      ctaUrl: def.default_cta_url,
      isAnimatedGif: def.default_media_type === "gif",
      mobileIsAnimatedGif: false,
      useOriginalVideo: Boolean(def.original_is_video),
    };
  }

  return {
    placementKey,
    isCustomPublished: true,
    desktopUrl: row.published_desktop_url,
    mobileUrl: row.published_mobile_url || null,
    altText: (row.published_alt_text ?? "").trim() || def.default_alt_text,
    ctaLabel: def.supports_cta_label
      ? (row.published_cta_label ?? "").trim() || def.default_cta_label
      : null,
    ctaUrl: def.supports_destination_url
      ? (row.published_cta_url ?? "").trim() || def.default_cta_url
      : null,
    isAnimatedGif: Boolean(
      row.published_desktop_is_animated ||
        row.published_desktop_mime_type === "image/gif"
    ),
    mobileIsAnimatedGif: Boolean(
      row.published_mobile_is_animated ||
        row.published_mobile_mime_type === "image/gif"
    ),
    useOriginalVideo: false,
  };
}

export function resolvePublicBannerFromPublishedTable(
  placementKey: BannerPlacementKey,
  pub?: PublishedBannerPublicRow | null
): ResolvedPublicBanner {
  if (!pub || !pub.desktop_url) {
    return resolvePublicBannerFromRow(placementKey, null);
  }
  return resolvePublicBannerFromRow(placementKey, {
    placement_key: pub.placement_key,
    draft_desktop_url: null,
    draft_desktop_storage_path: null,
    draft_desktop_mime_type: null,
    draft_desktop_size_bytes: null,
    draft_desktop_width: null,
    draft_desktop_height: null,
    draft_desktop_is_animated: false,
    draft_mobile_url: null,
    draft_mobile_storage_path: null,
    draft_mobile_mime_type: null,
    draft_mobile_size_bytes: null,
    draft_mobile_width: null,
    draft_mobile_height: null,
    draft_mobile_is_animated: false,
    draft_alt_text: null,
    draft_cta_label: null,
    draft_cta_url: null,
    published_desktop_url: pub.desktop_url,
    published_desktop_storage_path: null,
    published_desktop_mime_type: pub.desktop_mime_type,
    published_desktop_size_bytes: null,
    published_desktop_width: pub.desktop_width,
    published_desktop_height: pub.desktop_height,
    published_desktop_is_animated: pub.desktop_is_animated,
    published_mobile_url: pub.mobile_url,
    published_mobile_storage_path: null,
    published_mobile_mime_type: pub.mobile_mime_type,
    published_mobile_size_bytes: null,
    published_mobile_width: pub.mobile_width,
    published_mobile_height: pub.mobile_height,
    published_mobile_is_animated: pub.mobile_is_animated,
    published_alt_text: pub.alt_text,
    published_cta_label: pub.cta_label,
    published_cta_url: pub.cta_url,
    is_published: true,
    has_unpublished_changes: false,
    updated_by: null,
    updated_by_name: null,
    updated_at: null,
    published_by: null,
    published_by_name: null,
    published_at: pub.published_at,
  });
}
