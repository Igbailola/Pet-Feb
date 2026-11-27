import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { revalidateBannerPaths } from "@/services/banners/server-helpers";
import { formatBannerMutationError } from "@/services/banners/server-helpers";
import {
  canManageBannerPlacement,
  canPerformBannerAction,
  getBannerPlacementDefinition,
  isEditablePromotionalBanner,
} from "@/services/banners/placements";
import {
  appendBannerVersionRecord,
  formatBannerActorName,
  resolveEffectiveDraftSnapshot,
} from "@/services/banners/server-helpers";
import type {
  BannerSlot,
  BannerVersionRow,
  SiteBannerRow,
} from "@/services/banners/types";
import { getSessionUser } from "@/lib/session";
import { logActivity } from "@/lib/activity-log";
import {
  MEDIA_CATEGORY_LIMITS,
  validateClientImageSelection,
} from "@/services/media/formats";
import { validateProcessAndUploadMedia } from "@/services/media/storage-upload";

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json(
        { error: "Staff authentication required." },
        { status: 401 }
      );
    }

    const formData = await request.formData().catch(() => null);
    if (!formData) {
      return NextResponse.json(
        { error: "Invalid multipart upload request." },
        { status: 400 }
      );
    }

    const placementKey = String(formData.get("placementKey") ?? "").trim();
    const slot = String(formData.get("slot") ?? "").trim() as BannerSlot;
    const file = formData.get("file") as File | null;

    const def = getBannerPlacementDefinition(placementKey);
    if (!def) {
      return NextResponse.json(
        { error: "Unknown banner placement key." },
        { status: 400 }
      );
    }

    if (!isEditablePromotionalBanner(placementKey)) {
      return NextResponse.json(
        {
          error:
            "This banner placement is locked to static page content. Only Shop and Training promotional hero banners can be modified.",
        },
        { status: 403 }
      );
    }

    if (!canManageBannerPlacement(user, placementKey)) {
      return NextResponse.json(
        { error: "You do not have permission to upload banners for this placement." },
        { status: 403 }
      );
    }

    if (!canPerformBannerAction(user, placementKey, "create")) {
      return NextResponse.json(
        { error: 'Forbidden: missing permission "banners.create" to upload banner assets.' },
        { status: 403 }
      );
    }

    if (slot !== "desktop" && slot !== "mobile") {
      return NextResponse.json(
        { error: "Invalid banner slot. Expected desktop or mobile." },
        { status: 400 }
      );
    }

    if (slot === "mobile" && !def.supports_mobile_asset) {
      return NextResponse.json(
        { error: "This banner placement does not support a separate mobile image." },
        { status: 400 }
      );
    }

    if (!file || typeof file.arrayBuffer !== "function") {
      return NextResponse.json(
        { error: "No image file provided." },
        { status: 400 }
      );
    }

    const mediaCategory = slot === "desktop" ? "banner_desktop" : "banner_mobile";
    const categoryLimits = MEDIA_CATEGORY_LIMITS[mediaCategory];
    const maxAllowedBytes = Math.max(categoryLimits.maxRawBytes, categoryLimits.maxGifBytes);
    if (file.size > maxAllowedBytes) {
      return NextResponse.json(
        { error: `File exceeds the maximum ${Math.round(maxAllowedBytes / (1024 * 1024))} MB upload limit.` },
        { status: 413 }
      );
    }

    const preCheck = validateClientImageSelection(file, mediaCategory);
    if (!preCheck.valid) {
      return NextResponse.json({ error: preCheck.error }, { status: 400 });
    }

    // Authenticated SSR client — respects Postgres & Storage RLS (never service role)
    const supabase = await createClient();

    const uploadRes = await validateProcessAndUploadMedia({
      supabase,
      userId: user.id,
      category: mediaCategory,
      folder: `banners/${placementKey}`,
      fixedStem: slot,
      file,
      entityType: "banner",
      entityId: placementKey,
    });

    if (!uploadRes.success) {
      return NextResponse.json(
        { error: formatBannerMutationError(uploadRes.error) },
        { status: 400 }
      );
    }

    const {
      storagePath,
      publicUrl,
      processed,
      cleanup: cleanupNewUpload,
    } = uploadRes.data;

    const { data: existingRowRaw, error: fetchErr } = await supabase
      .from("site_banners")
      .select("*")
      .eq("placement_key", placementKey)
      .maybeSingle();

    if (fetchErr) {
      await cleanupNewUpload();
      return NextResponse.json(
        { error: formatBannerMutationError(fetchErr.message) },
        { status: 400 }
      );
    }

    const existing = (existingRowRaw as SiteBannerRow | null) ?? null;
    const effective = resolveEffectiveDraftSnapshot(existing);
    const actorName = formatBannerActorName(user);

    const nextDraft = {
      draft_desktop_url: slot === "desktop" ? publicUrl : effective.desktopUrl,
      draft_desktop_storage_path:
        slot === "desktop" ? storagePath : effective.desktopStoragePath,
      draft_desktop_mime_type:
        slot === "desktop" ? processed.outputMimeType : effective.desktopMimeType,
      draft_desktop_size_bytes:
        slot === "desktop" ? processed.outputSizeBytes : effective.desktopSizeBytes,
      draft_desktop_width:
        slot === "desktop" ? processed.width : effective.desktopWidth,
      draft_desktop_height:
        slot === "desktop" ? processed.height : effective.desktopHeight,
      draft_desktop_is_animated:
        slot === "desktop" ? processed.isAnimated : effective.desktopIsAnimated,

      draft_mobile_url: slot === "mobile" ? publicUrl : effective.mobileUrl,
      draft_mobile_storage_path:
        slot === "mobile" ? storagePath : effective.mobileStoragePath,
      draft_mobile_mime_type:
        slot === "mobile" ? processed.outputMimeType : effective.mobileMimeType,
      draft_mobile_size_bytes:
        slot === "mobile" ? processed.outputSizeBytes : effective.mobileSizeBytes,
      draft_mobile_width:
        slot === "mobile" ? processed.width : effective.mobileWidth,
      draft_mobile_height:
        slot === "mobile" ? processed.height : effective.mobileHeight,
      draft_mobile_is_animated:
        slot === "mobile" ? processed.isAnimated : effective.mobileIsAnimated,

      draft_alt_text: effective.altText ?? def.default_alt_text,
      draft_cta_label: def.supports_cta_label
        ? effective.ctaLabel ?? def.default_cta_label
        : null,
      draft_cta_url: def.supports_destination_url
        ? effective.ctaUrl ?? def.default_cta_url
        : null,
    };

    const draftPayload = {
      ...nextDraft,
      has_unpublished_changes: true,
      updated_by: user.id,
      updated_by_name: actorName,
    };

    const { data: savedRow, error: upsertErr } = existing
      ? await supabase
          .from("site_banners")
          .update(draftPayload)
          .eq("placement_key", placementKey)
          .select("*")
          .single()
      : await supabase
          .from("site_banners")
          .insert({
            placement_key: placementKey,
            ...draftPayload,
          })
          .select("*")
          .single();

    if (upsertErr) {
      await cleanupNewUpload();
      return NextResponse.json(
        { error: formatBannerMutationError(upsertErr.message) },
        { status: 400 }
      );
    }

    const kindLabel =
      processed.outputFormat === "gif" && processed.isAnimated
        ? `animated GIF (${processed.frameCount} frames)`
        : processed.wasConverted
        ? `${processed.originalFormat.toUpperCase()} -> ${processed.outputFormat.toUpperCase()}`
        : processed.outputFormat.toUpperCase();

    await appendBannerVersionRecord(supabase, {
      placementKey,
      actionType: "uploaded",
      status: "draft",
      user,
      desktopUrl: nextDraft.draft_desktop_url,
      desktopStoragePath: nextDraft.draft_desktop_storage_path,
      desktopMimeType: nextDraft.draft_desktop_mime_type,
      desktopSizeBytes: nextDraft.draft_desktop_size_bytes,
      desktopWidth: nextDraft.draft_desktop_width,
      desktopHeight: nextDraft.draft_desktop_height,
      desktopIsAnimated: nextDraft.draft_desktop_is_animated,
      mobileUrl: nextDraft.draft_mobile_url,
      mobileStoragePath: nextDraft.draft_mobile_storage_path,
      mobileMimeType: nextDraft.draft_mobile_mime_type,
      mobileSizeBytes: nextDraft.draft_mobile_size_bytes,
      mobileWidth: nextDraft.draft_mobile_width,
      mobileHeight: nextDraft.draft_mobile_height,
      mobileIsAnimated: nextDraft.draft_mobile_is_animated,
      altText: nextDraft.draft_alt_text,
      ctaLabel: nextDraft.draft_cta_label,
      ctaUrl: nextDraft.draft_cta_url,
      notes: `Uploaded ${slot} ${kindLabel} (${processed.width}x${processed.height}px)`,
    });

    await logActivity({
      userId: user.id,
      section: def.activity_section,
      action: `uploaded ${slot} banner draft`,
      entityType: "banner",
      entityId: placementKey,
      entityName: `${def.page_label} — ${def.placement_name}`,
    });

    const { data: versions } = await supabase
      .from("banner_versions")
      .select("*")
      .eq("placement_key", placementKey)
      .order("version_number", { ascending: false })
      .limit(15);

    revalidateBannerPaths(def, false);

    return NextResponse.json({
      success: true,
      slot,
      url: publicUrl,
      thumbnailUrl: uploadRes.data.thumbnailUrl,
      mobileVariantUrl: uploadRes.data.mobileUrl,
      storagePath,
      mimeType: processed.outputMimeType,
      byteLength: processed.outputSizeBytes,
      width: processed.width,
      height: processed.height,
      isAnimated: processed.isAnimated,
      frameCount: processed.frameCount,
      originalFormat: processed.originalFormat,
      outputFormat: processed.outputFormat,
      wasConverted: processed.wasConverted,
      wasOptimised: processed.wasOptimised,
      record: savedRow as SiteBannerRow,
      versions: (versions ?? []) as BannerVersionRow[],
    });
  } catch (err: unknown) {
    console.error("[banners/upload] Unexpected error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Unexpected banner upload error.",
      },
      { status: 500 }
    );
  }
}
