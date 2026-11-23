import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { SessionUser } from "@/lib/session";
import {
  isBannerSchemaPendingError,
  type BannerPlacementDefinition,
  type BannerStatus,
  type BannerVersionAction,
  type SiteBannerRow,
} from "./types";

type ServerSupabaseClient = Awaited<ReturnType<typeof createClient>>;

export function formatBannerActorName(user: SessionUser): string {
  return (user.fullName ?? "").trim() || user.email || "Admin";
}

export function revalidateBannerPaths(
  def: BannerPlacementDefinition,
  includePublicPages: boolean
): void {
  revalidatePath("/admin/banners");
  revalidatePath("/admin");
  if (!includePublicPages) return;

  for (const path of def.revalidation_paths) {
    if (path.includes("[slug]")) {
      revalidatePath(path, "page");
    } else {
      revalidatePath(path);
    }
  }
}

export function formatBannerMutationError(message?: string | null): string {
  if (!message) return "Banner operation failed. Please try again.";
  if (isBannerSchemaPendingError(message)) {
    return "Banner management database tables are pending migration approval. Apply migration 20261123000001_banner_placements_and_versions.sql first.";
  }
  const lower = message.toLowerCase();
  if (
    lower.includes("row-level security") ||
    lower.includes("permission denied") ||
    lower.includes("violates row-level")
  ) {
    return "You do not have database permission to modify this banner placement or upload to this storage folder.";
  }
  return message;
}

export async function appendBannerVersionRecord(
  supabase: ServerSupabaseClient,
  params: {
    placementKey: string;
    actionType: BannerVersionAction;
    status: BannerStatus;
    user: SessionUser;
    desktopUrl?: string | null;
    desktopStoragePath?: string | null;
    desktopMimeType?: string | null;
    desktopSizeBytes?: number | null;
    desktopWidth?: number | null;
    desktopHeight?: number | null;
    desktopIsAnimated?: boolean;
    mobileUrl?: string | null;
    mobileStoragePath?: string | null;
    mobileMimeType?: string | null;
    mobileSizeBytes?: number | null;
    mobileWidth?: number | null;
    mobileHeight?: number | null;
    mobileIsAnimated?: boolean;
    altText?: string | null;
    ctaLabel?: string | null;
    ctaUrl?: string | null;
    notes?: string | null;
  }
): Promise<{ error?: string }> {
  const actorName = formatBannerActorName(params.user);
  const { error } = await supabase.from("banner_versions").insert({
    placement_key: params.placementKey,
    action_type: params.actionType,
    status: params.status,
    desktop_url: params.desktopUrl ?? null,
    desktop_storage_path: params.desktopStoragePath ?? null,
    desktop_mime_type: params.desktopMimeType ?? null,
    desktop_size_bytes: params.desktopSizeBytes ?? null,
    desktop_width: params.desktopWidth ?? null,
    desktop_height: params.desktopHeight ?? null,
    desktop_is_animated: Boolean(params.desktopIsAnimated),
    mobile_url: params.mobileUrl ?? null,
    mobile_storage_path: params.mobileStoragePath ?? null,
    mobile_mime_type: params.mobileMimeType ?? null,
    mobile_size_bytes: params.mobileSizeBytes ?? null,
    mobile_width: params.mobileWidth ?? null,
    mobile_height: params.mobileHeight ?? null,
    mobile_is_animated: Boolean(params.mobileIsAnimated),
    alt_text: params.altText ?? null,
    cta_label: params.ctaLabel ?? null,
    cta_url: params.ctaUrl ?? null,
    created_by: params.user.id,
    created_by_name: actorName,
    notes: params.notes ?? null,
  });

  if (error) {
    return { error: formatBannerMutationError(error.message) };
  }
  return {};
}

export function resolveEffectiveDraftSnapshot(existing: SiteBannerRow | null) {
  return {
    desktopUrl: existing?.draft_desktop_url ?? existing?.published_desktop_url ?? null,
    desktopStoragePath:
      existing?.draft_desktop_storage_path ??
      existing?.published_desktop_storage_path ??
      null,
    desktopMimeType:
      existing?.draft_desktop_mime_type ?? existing?.published_desktop_mime_type ?? null,
    desktopSizeBytes:
      existing?.draft_desktop_size_bytes ?? existing?.published_desktop_size_bytes ?? null,
    desktopWidth:
      existing?.draft_desktop_width ?? existing?.published_desktop_width ?? null,
    desktopHeight:
      existing?.draft_desktop_height ?? existing?.published_desktop_height ?? null,
    desktopIsAnimated: Boolean(
      existing?.draft_desktop_url
        ? existing?.draft_desktop_is_animated
        : existing?.published_desktop_is_animated
    ),
    mobileUrl: existing?.draft_mobile_url ?? existing?.published_mobile_url ?? null,
    mobileStoragePath:
      existing?.draft_mobile_storage_path ??
      existing?.published_mobile_storage_path ??
      null,
    mobileMimeType:
      existing?.draft_mobile_mime_type ?? existing?.published_mobile_mime_type ?? null,
    mobileSizeBytes:
      existing?.draft_mobile_size_bytes ?? existing?.published_mobile_size_bytes ?? null,
    mobileWidth:
      existing?.draft_mobile_width ?? existing?.published_mobile_width ?? null,
    mobileHeight:
      existing?.draft_mobile_height ?? existing?.published_mobile_height ?? null,
    mobileIsAnimated: Boolean(
      existing?.draft_mobile_url
        ? existing?.draft_mobile_is_animated
        : existing?.published_mobile_is_animated
    ),
    altText: existing?.draft_alt_text ?? existing?.published_alt_text ?? null,
    ctaLabel: existing?.draft_cta_label ?? existing?.published_cta_label ?? null,
    ctaUrl: existing?.draft_cta_url ?? existing?.published_cta_url ?? null,
  };
}
