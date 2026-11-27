import { createClient } from "@/lib/supabase/server";
import { allowDemoFallback, isSupabaseConfigured } from "@/lib/public-data";
import type { SessionUser } from "@/lib/session";
import {
  getEditableBannerPlacements,
  isEditablePromotionalBanner,
  resolvePublicBannerFromPublishedTable,
  resolvePublicBannerFromRow,
} from "@/services/banners/placements";
import { getBannerUploadLimits } from "@/services/banners/media-validator";
import {
  isBannerSchemaPendingError,
  type BannerPlacementDefinition,
  type BannerPlacementKey,
  type BannerUploadLimitsConfig,
  type BannerVersionRow,
  type PublishedBannerPublicRow,
  type ResolvedPublicBanner,
  type SiteBannerRow,
} from "@/services/banners/types";

export async function getPublishedBanners(
  keys: BannerPlacementKey[]
): Promise<Partial<Record<BannerPlacementKey, ResolvedPublicBanner>>> {
  const result: Partial<Record<BannerPlacementKey, ResolvedPublicBanner>> = {};
  for (const key of keys) {
    result[key] = resolvePublicBannerFromRow(key, null);
  }

  const editableKeys = keys.filter((key) => isEditablePromotionalBanner(key));
  if (editableKeys.length === 0) return result;
  if (!isSupabaseConfigured()) {
    return result;
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("published_banners")
      .select("*")
      .in("placement_key", editableKeys);

    if (error) {
      if (!isBannerSchemaPendingError(error.message) && !allowDemoFallback()) {
        console.warn("[banners] Failed reading published_banners:", error.message);
      }
      return result;
    }

    for (const row of (data ?? []) as PublishedBannerPublicRow[]) {
      const key = row.placement_key as BannerPlacementKey;
      result[key] = resolvePublicBannerFromPublishedTable(key, row);
    }
  } catch (err) {
    if (!allowDemoFallback()) {
      console.warn("[banners] Exception reading published_banners:", err);
    }
  }

  return result;
}

export async function getPublishedBanner(
  placementKey: BannerPlacementKey
): Promise<ResolvedPublicBanner> {
  const map = await getPublishedBanners([placementKey]);
  return map[placementKey] ?? resolvePublicBannerFromRow(placementKey, null);
}

export interface AdminBannerPlacementItem {
  definition: BannerPlacementDefinition;
  record: SiteBannerRow | null;
  versions: BannerVersionRow[];
}

export interface AdminBannersOverviewResult {
  schemaPending: boolean;
  schemaMessage?: string;
  items: AdminBannerPlacementItem[];
  limits: BannerUploadLimitsConfig;
}

export async function getAdminBannersOverview(
  user: Pick<SessionUser, "sections" | "permissions" | "isSuperAdmin" | "roles">
): Promise<AdminBannersOverviewResult> {
  const definitions = getEditableBannerPlacements(user);
  const limits = getBannerUploadLimits();

  if (definitions.length === 0 || !isSupabaseConfigured()) {
    return {
      schemaPending: !isSupabaseConfigured(),
      schemaMessage: !isSupabaseConfigured()
        ? "Supabase environment variables are not configured in this runtime."
        : undefined,
      items: definitions.map((definition) => ({
        definition,
        record: null,
        versions: [],
      })),
      limits,
    };
  }

  const allowedKeys = definitions.map((d) => d.placement_key);
  const supabase = await createClient();

  const { data: bannerRows, error: bannerErr } = await supabase
    .from("site_banners")
    .select("*")
    .in("placement_key", allowedKeys);

  if (bannerErr) {
    if (isBannerSchemaPendingError(bannerErr.message)) {
      return {
        schemaPending: true,
        schemaMessage:
          "Banner management database tables are pending migration approval. Apply migration 20261123000001_banner_placements_and_versions.sql before saving live changes.",
        items: definitions.map((definition) => ({
          definition,
          record: null,
          versions: [],
        })),
        limits,
      };
    }
    throw new Error(`Failed to load banners: ${bannerErr.message}`);
  }

  const { data: versionRows } = await supabase
    .from("banner_versions")
    .select("*")
    .in("placement_key", allowedKeys)
    .order("version_number", { ascending: false })
    .limit(200);

  const rowMap = new Map<string, SiteBannerRow>();
  for (const r of (bannerRows ?? []) as SiteBannerRow[]) {
    rowMap.set(r.placement_key, r);
  }

  const versionMap = new Map<string, BannerVersionRow[]>();
  for (const v of (versionRows ?? []) as BannerVersionRow[]) {
    const existing = versionMap.get(v.placement_key) ?? [];
    if (existing.length < 15) {
      existing.push(v);
      versionMap.set(v.placement_key, existing);
    }
  }

  return {
    schemaPending: false,
    items: definitions.map((definition) => ({
      definition,
      record: rowMap.get(definition.placement_key) ?? null,
      versions: versionMap.get(definition.placement_key) ?? [],
    })),
    limits,
  };
}
