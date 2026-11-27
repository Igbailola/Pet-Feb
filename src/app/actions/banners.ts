"use server";

import { createClient } from "@/lib/supabase/server";
import { getSessionUser, type SessionUser } from "@/lib/session";
import { logActivity } from "@/lib/activity-log";
import {
  canManageBannerPlacement,
  canPerformBannerAction,
  getBannerPlacementDefinition,
  isEditablePromotionalBanner,
  sanitizeBannerDestinationUrl,
  type BannerPermissionAction,
} from "@/services/banners/placements";
import {
  appendBannerVersionRecord,
  formatBannerActorName,
  formatBannerMutationError,
  resolveEffectiveDraftSnapshot,
  revalidateBannerPaths,
} from "@/services/banners/server-helpers";
import type {
  BannerPlacementDefinition,
  BannerVersionRow,
  SiteBannerRow,
} from "@/services/banners/types";

export interface BannerActionResult {
  success?: boolean;
  error?: string;
  record?: SiteBannerRow | null;
  versions?: BannerVersionRow[];
}

async function authorizePlacement(
  placementKey: string,
  requiredAction: BannerPermissionAction = "edit"
): Promise<
  | { error: string }
  | { user: SessionUser; def: BannerPlacementDefinition }
> {
  const user = await getSessionUser();
  if (!user) {
    return { error: "Staff authentication required." };
  }
  const def = getBannerPlacementDefinition(placementKey);
  if (!def) {
    return { error: "Unknown banner placement." };
  }
  if (!isEditablePromotionalBanner(placementKey)) {
    return {
      error:
        "This banner placement is locked to static page content. Only Shop and Training promotional hero banners can be modified.",
    };
  }
  if (!canManageBannerPlacement(user, placementKey)) {
    return {
      error: "You do not have permission to manage this banner placement.",
    };
  }
  if (!canPerformBannerAction(user, placementKey, requiredAction)) {
    return {
      error: `Forbidden: missing permission "banners.${requiredAction}".`,
    };
  }
  return { user, def };
}

async function fetchPlacementVersions(
  supabase: Awaited<ReturnType<typeof createClient>>,
  placementKey: string
): Promise<BannerVersionRow[]> {
  const { data } = await supabase
    .from("banner_versions")
    .select("*")
    .eq("placement_key", placementKey)
    .order("version_number", { ascending: false })
    .limit(15);
  return (data ?? []) as BannerVersionRow[];
}

export async function saveBannerDraftAction(input: {
  placementKey: string;
  altText?: string | null;
  ctaLabel?: string | null;
  ctaUrl?: string | null;
  clearDraftMobile?: boolean;
}): Promise<BannerActionResult> {
  const auth = await authorizePlacement(input.placementKey);
  if ("error" in auth) return { error: auth.error };
  const { user, def } = auth;

  const urlCheck = sanitizeBannerDestinationUrl(input.ctaUrl);
  if (!urlCheck.valid) {
    return { error: urlCheck.error };
  }

  const supabase = await createClient();
  const { data: existingRaw, error: fetchErr } = await supabase
    .from("site_banners")
    .select("*")
    .eq("placement_key", def.placement_key)
    .maybeSingle();

  if (fetchErr) {
    return { error: formatBannerMutationError(fetchErr.message) };
  }

  const existing = (existingRaw as SiteBannerRow | null) ?? null;
  const effective = resolveEffectiveDraftSnapshot(existing);
  const actorName = formatBannerActorName(user);

  const nextAltText =
    (input.altText ?? "").trim() || effective.altText || def.default_alt_text;
  const nextCtaLabel = def.supports_cta_label
    ? (input.ctaLabel ?? "").trim() || null
    : null;
  const nextCtaUrl = def.supports_destination_url ? urlCheck.value : null;

  const mobileCleared = Boolean(input.clearDraftMobile);

  const draftFields = {
    draft_desktop_url: effective.desktopUrl,
    draft_desktop_storage_path: effective.desktopStoragePath,
    draft_desktop_mime_type: effective.desktopMimeType,
    draft_desktop_size_bytes: effective.desktopSizeBytes,
    draft_desktop_width: effective.desktopWidth,
    draft_desktop_height: effective.desktopHeight,
    draft_desktop_is_animated: effective.desktopIsAnimated,
    draft_mobile_url: mobileCleared ? null : effective.mobileUrl,
    draft_mobile_storage_path: mobileCleared ? null : effective.mobileStoragePath,
    draft_mobile_mime_type: mobileCleared ? null : effective.mobileMimeType,
    draft_mobile_size_bytes: mobileCleared ? null : effective.mobileSizeBytes,
    draft_mobile_width: mobileCleared ? null : effective.mobileWidth,
    draft_mobile_height: mobileCleared ? null : effective.mobileHeight,
    draft_mobile_is_animated: mobileCleared ? false : effective.mobileIsAnimated,
    draft_alt_text: nextAltText,
    draft_cta_label: nextCtaLabel,
    draft_cta_url: nextCtaUrl,
  };

  const savePayload = {
    ...draftFields,
    has_unpublished_changes: true,
    updated_by: user.id,
    updated_by_name: actorName,
  };

  const { data: savedRow, error: saveErr } = existing
    ? await supabase
        .from("site_banners")
        .update(savePayload)
        .eq("placement_key", def.placement_key)
        .select("*")
        .single()
    : await supabase
        .from("site_banners")
        .insert({
          placement_key: def.placement_key,
          ...savePayload,
        })
        .select("*")
        .single();

  if (saveErr) {
    return { error: formatBannerMutationError(saveErr.message) };
  }

  await appendBannerVersionRecord(supabase, {
    placementKey: def.placement_key,
    actionType: "draft_saved",
    status: "draft",
    user,
    desktopUrl: draftFields.draft_desktop_url,
    desktopStoragePath: draftFields.draft_desktop_storage_path,
    desktopMimeType: draftFields.draft_desktop_mime_type,
    desktopSizeBytes: draftFields.draft_desktop_size_bytes,
    desktopWidth: draftFields.draft_desktop_width,
    desktopHeight: draftFields.draft_desktop_height,
    desktopIsAnimated: draftFields.draft_desktop_is_animated,
    mobileUrl: draftFields.draft_mobile_url,
    mobileStoragePath: draftFields.draft_mobile_storage_path,
    mobileMimeType: draftFields.draft_mobile_mime_type,
    mobileSizeBytes: draftFields.draft_mobile_size_bytes,
    mobileWidth: draftFields.draft_mobile_width,
    mobileHeight: draftFields.draft_mobile_height,
    mobileIsAnimated: draftFields.draft_mobile_is_animated,
    altText: nextAltText,
    ctaLabel: nextCtaLabel,
    ctaUrl: nextCtaUrl,
    notes: mobileCleared
      ? "Saved draft settings and cleared mobile override"
      : "Saved draft settings",
  });

  await logActivity({
    userId: user.id,
    section: def.activity_section,
    action: "saved banner draft",
    entityType: "banner",
    entityId: def.placement_key,
    entityName: `${def.page_label} — ${def.placement_name}`,
  });

  revalidateBannerPaths(def, false);

  return {
    success: true,
    record: savedRow as SiteBannerRow,
    versions: await fetchPlacementVersions(supabase, def.placement_key),
  };
}

export async function publishBannerAction(input: {
  placementKey: string;
  altText?: string | null;
  ctaLabel?: string | null;
  ctaUrl?: string | null;
}): Promise<BannerActionResult> {
  const auth = await authorizePlacement(input.placementKey, "publish");
  if ("error" in auth) return { error: auth.error };
  const { user, def } = auth;

  const urlCheck = sanitizeBannerDestinationUrl(input.ctaUrl);
  if (!urlCheck.valid) {
    return { error: urlCheck.error };
  }

  const supabase = await createClient();
  const { data: existingRaw, error: fetchErr } = await supabase
    .from("site_banners")
    .select("*")
    .eq("placement_key", def.placement_key)
    .maybeSingle();

  if (fetchErr) {
    return { error: formatBannerMutationError(fetchErr.message) };
  }

  const existing = (existingRaw as SiteBannerRow | null) ?? null;
  const effective = resolveEffectiveDraftSnapshot(existing);

  if (!existing || !effective.desktopUrl) {
    return {
      error:
        "Upload a custom banner image or animated GIF before publishing this placement.",
    };
  }

  const canEditDraft = canPerformBannerAction(user, def.placement_key, "edit");
  const actorName = formatBannerActorName(user);
  const existingSnapshotAlt =
    existing.draft_alt_text ?? existing.published_alt_text ?? null;
  const existingSnapshotCtaLabel = def.supports_cta_label
    ? existing.draft_cta_label ?? existing.published_cta_label ?? null
    : null;
  const existingSnapshotCtaUrl = def.supports_destination_url
    ? existing.draft_cta_url ?? existing.published_cta_url ?? null
    : null;

  if (!canEditDraft) {
    if (
      input.altText !== undefined &&
      (input.altText ?? "").trim() !==
        (existingSnapshotAlt ?? def.default_alt_text)
    ) {
      return {
        error:
          'Forbidden: missing permission "banners.edit" to modify alt text while publishing.',
      };
    }
    if (
      def.supports_cta_label &&
      input.ctaLabel !== undefined &&
      ((input.ctaLabel ?? "").trim() || null) !== existingSnapshotCtaLabel
    ) {
      return {
        error:
          'Forbidden: missing permission "banners.edit" to modify CTA label while publishing.',
      };
    }
    if (
      def.supports_destination_url &&
      input.ctaUrl !== undefined &&
      urlCheck.value !== existingSnapshotCtaUrl
    ) {
      return {
        error:
          'Forbidden: missing permission "banners.edit" to modify CTA URL while publishing.',
      };
    }
  }

  const nextAltText = canEditDraft
    ? (input.altText !== undefined
        ? (input.altText ?? "").trim()
        : effective.altText) || def.default_alt_text
    : existingSnapshotAlt;
  const nextCtaLabel = canEditDraft
    ? def.supports_cta_label
      ? input.ctaLabel !== undefined
        ? (input.ctaLabel ?? "").trim() || null
        : effective.ctaLabel
      : null
    : existingSnapshotCtaLabel;
  const nextCtaUrl = canEditDraft
    ? def.supports_destination_url
      ? input.ctaUrl !== undefined
        ? urlCheck.value
        : effective.ctaUrl
      : null
    : existingSnapshotCtaUrl;

  const nowIso = new Date().toISOString();

  const publishPayload: Record<string, unknown> = {
    ...(canEditDraft
      ? {
          draft_desktop_url: effective.desktopUrl,
          draft_desktop_storage_path: effective.desktopStoragePath,
          draft_desktop_mime_type: effective.desktopMimeType,
          draft_desktop_size_bytes: effective.desktopSizeBytes,
          draft_desktop_width: effective.desktopWidth,
          draft_desktop_height: effective.desktopHeight,
          draft_desktop_is_animated: effective.desktopIsAnimated,
          draft_mobile_url: effective.mobileUrl,
          draft_mobile_storage_path: effective.mobileStoragePath,
          draft_mobile_mime_type: effective.mobileMimeType,
          draft_mobile_size_bytes: effective.mobileSizeBytes,
          draft_mobile_width: effective.mobileWidth,
          draft_mobile_height: effective.mobileHeight,
          draft_mobile_is_animated: effective.mobileIsAnimated,
          draft_alt_text: nextAltText,
          draft_cta_label: nextCtaLabel,
          draft_cta_url: nextCtaUrl,
        }
      : {}),

    published_desktop_url: effective.desktopUrl,
    published_desktop_storage_path: effective.desktopStoragePath,
    published_desktop_mime_type: effective.desktopMimeType,
    published_desktop_size_bytes: effective.desktopSizeBytes,
    published_desktop_width: effective.desktopWidth,
    published_desktop_height: effective.desktopHeight,
    published_desktop_is_animated: effective.desktopIsAnimated,
    published_mobile_url: effective.mobileUrl,
    published_mobile_storage_path: effective.mobileStoragePath,
    published_mobile_mime_type: effective.mobileMimeType,
    published_mobile_size_bytes: effective.mobileSizeBytes,
    published_mobile_width: effective.mobileWidth,
    published_mobile_height: effective.mobileHeight,
    published_mobile_is_animated: effective.mobileIsAnimated,
    published_alt_text: nextAltText,
    published_cta_label: nextCtaLabel,
    published_cta_url: nextCtaUrl,

    is_published: true,
    has_unpublished_changes: false,
    updated_by: user.id,
    updated_by_name: actorName,
    published_by: user.id,
    published_by_name: actorName,
    published_at: nowIso,
  };

  const { data: savedRow, error: pubErr } = await supabase
    .from("site_banners")
    .update(publishPayload)
    .eq("placement_key", def.placement_key)
    .select("*")
    .single();

  if (pubErr) {
    return { error: formatBannerMutationError(pubErr.message) };
  }

  await appendBannerVersionRecord(supabase, {
    placementKey: def.placement_key,
    actionType: "published",
    status: "published",
    user,
    desktopUrl: effective.desktopUrl,
    desktopStoragePath: effective.desktopStoragePath,
    desktopMimeType: effective.desktopMimeType,
    desktopSizeBytes: effective.desktopSizeBytes,
    desktopWidth: effective.desktopWidth,
    desktopHeight: effective.desktopHeight,
    desktopIsAnimated: effective.desktopIsAnimated,
    mobileUrl: effective.mobileUrl,
    mobileStoragePath: effective.mobileStoragePath,
    mobileMimeType: effective.mobileMimeType,
    mobileSizeBytes: effective.mobileSizeBytes,
    mobileWidth: effective.mobileWidth,
    mobileHeight: effective.mobileHeight,
    mobileIsAnimated: effective.mobileIsAnimated,
    altText: nextAltText,
    ctaLabel: nextCtaLabel,
    ctaUrl: nextCtaUrl,
    notes: "Published live to public website",
  });

  await logActivity({
    userId: user.id,
    section: def.activity_section,
    action: "published banner",
    entityType: "banner",
    entityId: def.placement_key,
    entityName: `${def.page_label} — ${def.placement_name}`,
  });

  revalidateBannerPaths(def, true);

  return {
    success: true,
    record: savedRow as SiteBannerRow,
    versions: await fetchPlacementVersions(supabase, def.placement_key),
  };
}

export async function unpublishBannerAction(
  placementKey: string
): Promise<BannerActionResult> {
  const auth = await authorizePlacement(placementKey, "publish");
  if ("error" in auth) return { error: auth.error };
  const { user, def } = auth;

  const supabase = await createClient();
  const { data: existingRaw, error: fetchErr } = await supabase
    .from("site_banners")
    .select("*")
    .eq("placement_key", def.placement_key)
    .maybeSingle();

  if (fetchErr) {
    return { error: formatBannerMutationError(fetchErr.message) };
  }

  const existing = (existingRaw as SiteBannerRow | null) ?? null;
  if (!existing) {
    return {
      error: "This banner placement is not initialized with a live banner.",
    };
  }

  const effective = resolveEffectiveDraftSnapshot(existing);
  const actorName = formatBannerActorName(user);
  const needsDraftFallbackPreserve =
    !existing.draft_desktop_url && Boolean(existing.published_desktop_url);

  const unpublishPayload: Record<string, unknown> = {
    ...(needsDraftFallbackPreserve
      ? {
          draft_desktop_url: effective.desktopUrl,
          draft_desktop_storage_path: effective.desktopStoragePath,
          draft_desktop_mime_type: effective.desktopMimeType,
          draft_desktop_size_bytes: effective.desktopSizeBytes,
          draft_desktop_width: effective.desktopWidth,
          draft_desktop_height: effective.desktopHeight,
          draft_desktop_is_animated: effective.desktopIsAnimated,
          draft_mobile_url: effective.mobileUrl,
          draft_mobile_storage_path: effective.mobileStoragePath,
          draft_mobile_mime_type: effective.mobileMimeType,
          draft_mobile_size_bytes: effective.mobileSizeBytes,
          draft_mobile_width: effective.mobileWidth,
          draft_mobile_height: effective.mobileHeight,
          draft_mobile_is_animated: effective.mobileIsAnimated,
          draft_alt_text: effective.altText,
          draft_cta_label: effective.ctaLabel,
          draft_cta_url: effective.ctaUrl,
        }
      : {}),

    published_desktop_url: null,
    published_desktop_storage_path: null,
    published_desktop_mime_type: null,
    published_desktop_size_bytes: null,
    published_desktop_width: null,
    published_desktop_height: null,
    published_desktop_is_animated: false,
    published_mobile_url: null,
    published_mobile_storage_path: null,
    published_mobile_mime_type: null,
    published_mobile_size_bytes: null,
    published_mobile_width: null,
    published_mobile_height: null,
    published_mobile_is_animated: false,
    published_alt_text: null,
    published_cta_label: null,
    published_cta_url: null,

    is_published: false,
    has_unpublished_changes: Boolean(effective.desktopUrl),
    updated_by: user.id,
    updated_by_name: actorName,
  };

  const { data: savedRow, error: unpubErr } = await supabase
    .from("site_banners")
    .update(unpublishPayload)
    .eq("placement_key", def.placement_key)
    .select("*")
    .single();

  if (unpubErr) {
    return { error: formatBannerMutationError(unpubErr.message) };
  }

  await appendBannerVersionRecord(supabase, {
    placementKey: def.placement_key,
    actionType: "unpublished",
    status: "draft",
    user,
    desktopUrl: effective.desktopUrl,
    desktopStoragePath: effective.desktopStoragePath,
    desktopMimeType: effective.desktopMimeType,
    desktopSizeBytes: effective.desktopSizeBytes,
    desktopWidth: effective.desktopWidth,
    desktopHeight: effective.desktopHeight,
    desktopIsAnimated: effective.desktopIsAnimated,
    mobileUrl: effective.mobileUrl,
    mobileStoragePath: effective.mobileStoragePath,
    mobileMimeType: effective.mobileMimeType,
    mobileSizeBytes: effective.mobileSizeBytes,
    mobileWidth: effective.mobileWidth,
    mobileHeight: effective.mobileHeight,
    mobileIsAnimated: effective.mobileIsAnimated,
    altText: effective.altText,
    ctaLabel: effective.ctaLabel,
    ctaUrl: effective.ctaUrl,
    notes: "Unpublished live custom banner (retained in draft and history)",
  });

  await logActivity({
    userId: user.id,
    section: def.activity_section,
    action: "unpublished banner",
    entityType: "banner",
    entityId: def.placement_key,
    entityName: `${def.page_label} — ${def.placement_name}`,
  });

  revalidateBannerPaths(def, true);

  return {
    success: true,
    record: savedRow as SiteBannerRow,
    versions: await fetchPlacementVersions(supabase, def.placement_key),
  };
}

export async function restoreOriginalBannerAction(
  placementKey: string
): Promise<BannerActionResult> {
  const auth = await authorizePlacement(placementKey, "restore");
  if ("error" in auth) return { error: auth.error };
  const { user, def } = auth;

  const supabase = await createClient();
  const actorName = formatBannerActorName(user);

  const { data: existingRaw, error: fetchErr } = await supabase
    .from("site_banners")
    .select("placement_key")
    .eq("placement_key", def.placement_key)
    .maybeSingle();

  if (fetchErr) {
    return { error: formatBannerMutationError(fetchErr.message) };
  }

  let savedRow: SiteBannerRow | null = null;
  if (existingRaw) {
    const { data: updatedRow, error: resetErr } = await supabase
      .from("site_banners")
      .update({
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

        published_desktop_url: null,
        published_desktop_storage_path: null,
        published_desktop_mime_type: null,
        published_desktop_size_bytes: null,
        published_desktop_width: null,
        published_desktop_height: null,
        published_desktop_is_animated: false,
        published_mobile_url: null,
        published_mobile_storage_path: null,
        published_mobile_mime_type: null,
        published_mobile_size_bytes: null,
        published_mobile_width: null,
        published_mobile_height: null,
        published_mobile_is_animated: false,
        published_alt_text: null,
        published_cta_label: null,
        published_cta_url: null,

        is_published: false,
        has_unpublished_changes: false,
        updated_by: user.id,
        updated_by_name: actorName,
      })
      .eq("placement_key", def.placement_key)
      .select("*")
      .single();

    if (resetErr) {
      return { error: formatBannerMutationError(resetErr.message) };
    }
    savedRow = updatedRow as SiteBannerRow;
  }

  await appendBannerVersionRecord(supabase, {
    placementKey: def.placement_key,
    actionType: "restored_default",
    status: "draft",
    user,
    notes: "Restored original built-in default banner",
  });

  await logActivity({
    userId: user.id,
    section: def.activity_section,
    action: "restored default banner",
    entityType: "banner",
    entityId: def.placement_key,
    entityName: `${def.page_label} — ${def.placement_name}`,
  });

  revalidateBannerPaths(def, true);

  return {
    success: true,
    record: savedRow as SiteBannerRow,
    versions: await fetchPlacementVersions(supabase, def.placement_key),
  };
}

export async function restoreBannerVersionAction(input: {
  placementKey: string;
  versionId: string;
  publishImmediately: boolean;
}): Promise<BannerActionResult> {
  const auth = await authorizePlacement(input.placementKey, "restore");
  if ("error" in auth) return { error: auth.error };
  const { user, def } = auth;

  if (
    input.publishImmediately &&
    !canPerformBannerAction(user, def.placement_key, "publish")
  ) {
    return { error: 'Forbidden: missing permission "banners.publish".' };
  }

  const supabase = await createClient();
  const { data: existingBannerRaw, error: bannerFetchErr } = await supabase
    .from("site_banners")
    .select("placement_key")
    .eq("placement_key", def.placement_key)
    .maybeSingle();

  if (bannerFetchErr) {
    return { error: formatBannerMutationError(bannerFetchErr.message) };
  }

  const { data: versionRaw, error: verErr } = await supabase
    .from("banner_versions")
    .select("*")
    .eq("id", input.versionId)
    .eq("placement_key", def.placement_key)
    .maybeSingle();

  if (verErr) {
    return { error: formatBannerMutationError(verErr.message) };
  }

  const version = (versionRaw as BannerVersionRow | null) ?? null;
  if (!version) {
    return { error: "Selected version could not be found for this placement." };
  }

  if (!version.desktop_url) {
    return restoreOriginalBannerAction(def.placement_key);
  }

  const actorName = formatBannerActorName(user);
  const nowIso = new Date().toISOString();

  const updatePayload: Record<string, unknown> = {
    draft_desktop_url: version.desktop_url,
    draft_desktop_storage_path: version.desktop_storage_path,
    draft_desktop_mime_type: version.desktop_mime_type,
    draft_desktop_size_bytes: version.desktop_size_bytes,
    draft_desktop_width: version.desktop_width,
    draft_desktop_height: version.desktop_height,
    draft_desktop_is_animated: version.desktop_is_animated,
    draft_mobile_url: version.mobile_url,
    draft_mobile_storage_path: version.mobile_storage_path,
    draft_mobile_mime_type: version.mobile_mime_type,
    draft_mobile_size_bytes: version.mobile_size_bytes,
    draft_mobile_width: version.mobile_width,
    draft_mobile_height: version.mobile_height,
    draft_mobile_is_animated: version.mobile_is_animated,
    draft_alt_text: version.alt_text,
    draft_cta_label: def.supports_cta_label ? version.cta_label : null,
    draft_cta_url: def.supports_destination_url ? version.cta_url : null,
    has_unpublished_changes: !input.publishImmediately,
    updated_by: user.id,
    updated_by_name: actorName,
  };

  if (input.publishImmediately) {
    Object.assign(updatePayload, {
      published_desktop_url: version.desktop_url,
      published_desktop_storage_path: version.desktop_storage_path,
      published_desktop_mime_type: version.desktop_mime_type,
      published_desktop_size_bytes: version.desktop_size_bytes,
      published_desktop_width: version.desktop_width,
      published_desktop_height: version.desktop_height,
      published_desktop_is_animated: version.desktop_is_animated,
      published_mobile_url: version.mobile_url,
      published_mobile_storage_path: version.mobile_storage_path,
      published_mobile_mime_type: version.mobile_mime_type,
      published_mobile_size_bytes: version.mobile_size_bytes,
      published_mobile_width: version.mobile_width,
      published_mobile_height: version.mobile_height,
      published_mobile_is_animated: version.mobile_is_animated,
      published_alt_text: version.alt_text,
      published_cta_label: def.supports_cta_label ? version.cta_label : null,
      published_cta_url: def.supports_destination_url ? version.cta_url : null,
      is_published: true,
      published_by: user.id,
      published_by_name: actorName,
      published_at: nowIso,
    });
  }

  const { data: savedRow, error: restoreErr } = existingBannerRaw
    ? await supabase
        .from("site_banners")
        .update(updatePayload)
        .eq("placement_key", def.placement_key)
        .select("*")
        .single()
    : await supabase
        .from("site_banners")
        .insert({
          placement_key: def.placement_key,
          ...updatePayload,
        })
        .select("*")
        .single();

  if (restoreErr) {
    return { error: formatBannerMutationError(restoreErr.message) };
  }

  await appendBannerVersionRecord(supabase, {
    placementKey: def.placement_key,
    actionType: "restored_version",
    status: input.publishImmediately ? "published" : "draft",
    user,
    desktopUrl: version.desktop_url,
    desktopStoragePath: version.desktop_storage_path,
    desktopMimeType: version.desktop_mime_type,
    desktopSizeBytes: version.desktop_size_bytes,
    desktopWidth: version.desktop_width,
    desktopHeight: version.desktop_height,
    desktopIsAnimated: version.desktop_is_animated,
    mobileUrl: version.mobile_url,
    mobileStoragePath: version.mobile_storage_path,
    mobileMimeType: version.mobile_mime_type,
    mobileSizeBytes: version.mobile_size_bytes,
    mobileWidth: version.mobile_width,
    mobileHeight: version.mobile_height,
    mobileIsAnimated: version.mobile_is_animated,
    altText: version.alt_text,
    ctaLabel: def.supports_cta_label ? version.cta_label : null,
    ctaUrl: def.supports_destination_url ? version.cta_url : null,
    notes: `Restored v${version.version_number} (${input.publishImmediately ? "and published live" : "into draft"})`,
  });

  await logActivity({
    userId: user.id,
    section: def.activity_section,
    action: input.publishImmediately
      ? `restored & published banner v${version.version_number}`
      : `restored banner v${version.version_number} to draft`,
    entityType: "banner",
    entityId: def.placement_key,
    entityName: `${def.page_label} — ${def.placement_name}`,
  });

  revalidateBannerPaths(def, input.publishImmediately);

  return {
    success: true,
    record: savedRow as SiteBannerRow,
    versions: await fetchPlacementVersions(supabase, def.placement_key),
  };
}
