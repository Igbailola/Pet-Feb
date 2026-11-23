import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/session";
import { logActivity } from "@/lib/activity-log";
import {
  canManageBannerPlacement,
  canPerformBannerAction,
  getBannerPlacementDefinition,
} from "@/services/banners/placements";
import {
  getBannerUploadLimits,
  validateBannerMediaBuffer,
} from "@/services/banners/media-validator";
import {
  appendBannerVersionRecord,
  formatBannerActorName,
  formatBannerMutationError,
  resolveEffectiveDraftSnapshot,
  revalidateBannerPaths,
} from "@/services/banners/server-helpers";
import type { BannerSlot, BannerVersionRow, SiteBannerRow } from "@/services/banners/types";

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json(
        { error: "Staff authentication required." },
        { status: 401 }
      );
    }

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return NextResponse.json(
        { error: "Invalid multipart upload request." },
        { status: 400 }
      );
    }

    const placementKey = String(formData.get("placementKey") ?? "").trim();
    const slotRaw = String(formData.get("slot") ?? "desktop").trim();
    const file = formData.get("file");

    const def = getBannerPlacementDefinition(placementKey);
    if (!def) {
      return NextResponse.json(
        { error: "Unknown banner placement key." },
        { status: 400 }
      );
    }

    if (
      !canManageBannerPlacement(user, placementKey) ||
      !canPerformBannerAction(user, placementKey, "create")
    ) {
      return NextResponse.json(
        { error: "You do not have permission to upload banners for this placement." },
        { status: 403 }
      );
    }

    if (slotRaw !== "desktop" && slotRaw !== "mobile") {
      return NextResponse.json(
        { error: "Invalid banner asset slot. Must be 'desktop' or 'mobile'." },
        { status: 400 }
      );
    }
    const slot: BannerSlot = slotRaw;

    if (slot === "mobile" && !def.supports_mobile_asset) {
      return NextResponse.json(
        { error: "This placement does not support a separate mobile banner asset." },
        { status: 400 }
      );
    }

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "No image or GIF file was attached." },
        { status: 400 }
      );
    }

    const limits = getBannerUploadLimits();
    if (file.size <= 0) {
      return NextResponse.json(
        { error: "Uploaded banner file is empty." },
        { status: 400 }
      );
    }
    if (file.size > limits.maxGifBytes) {
      return NextResponse.json(
        {
          error: `Banner file exceeds maximum allowed size (${Math.round(
            limits.maxGifBytes / (1024 * 1024)
          )} MB).`,
        },
        { status: 400 }
      );
    }
    const lowerFilename = (file.name || "").toLowerCase();
    const isDeclaredGif = file.type === "image/gif" || lowerFilename.endsWith(".gif");
    if (!isDeclaredGif && file.size > limits.maxImageBytes) {
      return NextResponse.json(
        {
          error: `Static banner image exceeds maximum allowed size (${Math.round(
            limits.maxImageBytes / (1024 * 1024)
          )} MB).`,
        },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buf = Buffer.from(arrayBuffer);

    const validation = validateBannerMediaBuffer(buf, {
      filename: file.name,
      declaredMimeType: file.type,
    });

    if (!validation.valid || !validation.canonicalMimeType || !validation.canonicalExt) {
      return NextResponse.json(
        { error: validation.error || "Banner file validation failed." },
        { status: 400 }
      );
    }

    // Authenticated SSR client — respects Postgres & Storage RLS (never service role)
    const supabase = await createClient();
    const storagePath = `banners/${placementKey}/${slot}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${validation.canonicalExt}`;

    const cleanupNewUpload = async () => {
      await supabase.storage.from("media").remove([storagePath]).catch(() => {});
    };

    const { error: uploadErr } = await supabase.storage
      .from("media")
      .upload(storagePath, buf, {
        contentType: validation.canonicalMimeType,
        upsert: false,
        cacheControl: "31536000",
      });

    if (uploadErr) {
      return NextResponse.json(
        { error: formatBannerMutationError(uploadErr.message) },
        { status: 400 }
      );
    }

    const {
      data: { publicUrl },
    } = supabase.storage.from("media").getPublicUrl(storagePath);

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
        slot === "desktop" ? validation.canonicalMimeType : effective.desktopMimeType,
      draft_desktop_size_bytes:
        slot === "desktop" ? validation.byteLength : effective.desktopSizeBytes,
      draft_desktop_width:
        slot === "desktop" ? validation.width : effective.desktopWidth,
      draft_desktop_height:
        slot === "desktop" ? validation.height : effective.desktopHeight,
      draft_desktop_is_animated:
        slot === "desktop" ? validation.isAnimated : effective.desktopIsAnimated,

      draft_mobile_url: slot === "mobile" ? publicUrl : effective.mobileUrl,
      draft_mobile_storage_path:
        slot === "mobile" ? storagePath : effective.mobileStoragePath,
      draft_mobile_mime_type:
        slot === "mobile" ? validation.canonicalMimeType : effective.mobileMimeType,
      draft_mobile_size_bytes:
        slot === "mobile" ? validation.byteLength : effective.mobileSizeBytes,
      draft_mobile_width:
        slot === "mobile" ? validation.width : effective.mobileWidth,
      draft_mobile_height:
        slot === "mobile" ? validation.height : effective.mobileHeight,
      draft_mobile_is_animated:
        slot === "mobile" ? validation.isAnimated : effective.mobileIsAnimated,

      draft_alt_text: effective.altText ?? def.default_alt_text,
      draft_cta_label: def.supports_cta_label
        ? effective.ctaLabel ?? def.default_cta_label
        : null,
      draft_cta_url: def.supports_destination_url
        ? effective.ctaUrl ?? def.default_cta_url
        : null,
    };

    const { data: savedRow, error: upsertErr } = await supabase
      .from("site_banners")
      .upsert(
        {
          placement_key: placementKey,
          ...nextDraft,
          has_unpublished_changes: true,
          updated_by: user.id,
          updated_by_name: actorName,
        },
        { onConflict: "placement_key" }
      )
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
      validation.format === "gif"
        ? validation.isAnimated
          ? `animated GIF (${validation.frameCount} frames)`
          : "GIF"
        : validation.format.toUpperCase();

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
      notes: `Uploaded ${slot} ${kindLabel} (${validation.width}x${validation.height}px)`,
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
      storagePath,
      mimeType: validation.canonicalMimeType,
      byteLength: validation.byteLength,
      width: validation.width,
      height: validation.height,
      isAnimated: validation.isAnimated,
      frameCount: validation.frameCount,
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
