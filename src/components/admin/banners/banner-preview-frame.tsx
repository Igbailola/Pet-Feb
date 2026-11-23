"use client";

import { useState } from "react";
import { Monitor, Tablet, Smartphone, Play, Sparkles, Eye } from "lucide-react";
import type {
  BannerPlacementDefinition,
  SiteBannerRow,
} from "@/services/banners/types";

type ViewportMode = "desktop" | "tablet" | "mobile";
type SourceMode = "draft" | "live";

interface BannerPreviewFrameProps {
  definition: BannerPlacementDefinition;
  record: SiteBannerRow | null;
  draftAltText: string;
  draftCtaLabel: string;
}

export function BannerPreviewFrame({
  definition,
  record,
  draftAltText,
  draftCtaLabel,
}: BannerPreviewFrameProps) {
  const [viewport, setViewport] = useState<ViewportMode>("desktop");
  const [sourceMode, setSourceMode] = useState<SourceMode>("draft");

  const draftDesktop = record?.draft_desktop_url || record?.published_desktop_url || null;
  const draftMobile = record?.draft_mobile_url || record?.published_mobile_url || null;
  const liveDesktop = record?.is_published ? record.published_desktop_url : null;
  const liveMobile = record?.is_published ? record.published_mobile_url : null;

  const usingDraftDesktop = draftDesktop || definition.default_media_url;
  const usingLiveDesktop = liveDesktop || definition.default_media_url;

  const activeDesktopUrl =
    sourceMode === "draft" ? usingDraftDesktop : usingLiveDesktop;
  const activeMobileUrl =
    sourceMode === "draft" ? draftMobile : liveMobile;

  const displayedUrl =
    viewport === "mobile" && activeMobileUrl ? activeMobileUrl : activeDesktopUrl;

  const isUsingCustomAsset =
    sourceMode === "draft" ? Boolean(draftDesktop) : Boolean(liveDesktop);

  const isGif =
    sourceMode === "draft"
      ? viewport === "mobile" && draftMobile
        ? record?.draft_mobile_is_animated ||
          record?.draft_mobile_mime_type === "image/gif"
        : record?.draft_desktop_is_animated ||
          record?.draft_desktop_mime_type === "image/gif"
      : viewport === "mobile" && liveMobile
      ? record?.published_mobile_is_animated ||
        record?.published_mobile_mime_type === "image/gif"
      : record?.published_desktop_is_animated ||
        record?.published_desktop_mime_type === "image/gif";

  const dimsLabel =
    sourceMode === "draft"
      ? viewport === "mobile" && record?.draft_mobile_width
        ? `${record.draft_mobile_width}×${record.draft_mobile_height}px`
        : record?.draft_desktop_width
        ? `${record.draft_desktop_width}×${record.draft_desktop_height}px`
        : `${definition.recommended_desktop.width}×${definition.recommended_desktop.height}px (Default)`
      : viewport === "mobile" && record?.published_mobile_width
      ? `${record.published_mobile_width}×${record.published_mobile_height}px`
      : record?.published_desktop_width
      ? `${record.published_desktop_width}×${record.published_desktop_height}px`
      : `${definition.recommended_desktop.width}×${definition.recommended_desktop.height}px (Default)`;

  const containerWidthClass =
    viewport === "desktop"
      ? "w-full"
      : viewport === "tablet"
      ? "w-full max-w-[540px] mx-auto"
      : "w-full max-w-[320px] mx-auto";

  const heightClass =
    viewport === "mobile"
      ? "h-[240px]"
      : viewport === "tablet"
      ? "h-[250px]"
      : "h-[280px]";

  const effectiveAlt =
    sourceMode === "draft"
      ? draftAltText || definition.default_alt_text
      : record?.published_alt_text || definition.default_alt_text;

  const effectiveCta =
    sourceMode === "draft"
      ? draftCtaLabel || definition.default_cta_label
      : record?.published_cta_label || definition.default_cta_label;

  return (
    <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-1.5 bg-white border border-[#E5E7EB] rounded-lg p-1">
          <button
            type="button"
            onClick={() => setSourceMode("draft")}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition inline-flex items-center gap-1.5 ${
              sourceMode === "draft"
                ? "bg-[#23410C] text-white"
                : "text-[#4B5563] hover:text-[#111827]"
            }`}
          >
            <Eye size={13} />
            Working Draft
          </button>
          <button
            type="button"
            onClick={() => setSourceMode("live")}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition inline-flex items-center gap-1.5 ${
              sourceMode === "live"
                ? "bg-[#47701E] text-white"
                : "text-[#4B5563] hover:text-[#111827]"
            }`}
          >
            Currently Live
          </button>
        </div>

        <div className="flex items-center gap-1 bg-white border border-[#E5E7EB] rounded-lg p-1">
          {(
            [
              { key: "desktop", label: "Desktop", Icon: Monitor },
              { key: "tablet", label: "Tablet", Icon: Tablet },
              { key: "mobile", label: "Mobile", Icon: Smartphone },
            ] as const
          ).map(({ key, label, Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setViewport(key)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition inline-flex items-center gap-1 ${
                viewport === key
                  ? "bg-[#111827] text-white"
                  : "text-[#4B5563] hover:text-[#111827]"
              }`}
            >
              <Icon size={13} />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className={containerWidthClass}>
        <div
          className={`relative ${heightClass} rounded-xl overflow-hidden border border-[#D1D5DB] bg-[#111827]`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={displayedUrl}
            alt={effectiveAlt}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />

          <div className="absolute top-2.5 left-2.5 flex flex-wrap items-center gap-1.5">
            <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-black/75 text-white border border-white/15">
              {viewport.toUpperCase()}
              {viewport === "mobile" && activeMobileUrl ? " (Custom Mobile)" : ""}
            </span>
            {isGif && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#47701E] text-white inline-flex items-center gap-1">
                <Sparkles size={11} /> Animated GIF
              </span>
            )}
            {!isUsingCustomAsset && definition.original_is_video && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#F5B82E] text-[#111827] inline-flex items-center gap-1">
                <Play size={11} /> Original Ambient Video Active
              </span>
            )}
          </div>

          <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-end justify-between gap-2 text-white">
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-wider text-white/75">
                {definition.page_label} · {definition.placement_name}
              </p>
              <p className="text-xs text-white/90 truncate max-w-[360px]">
                Alt: {effectiveAlt}
              </p>
            </div>
            {definition.supports_cta_label && effectiveCta && (
              <span className="px-3 py-1 rounded-md bg-[#47701E] text-white text-xs font-medium shrink-0">
                {effectiveCta}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#6B7280]">
        <span>Resolution: {dimsLabel}</span>
        <span>
          Source:{" "}
          {isUsingCustomAsset
            ? sourceMode === "draft"
              ? "Draft Custom Asset"
              : "Published Custom Asset"
            : "Built-in Pet-Feb Original"}
        </span>
      </div>
    </div>
  );
}
