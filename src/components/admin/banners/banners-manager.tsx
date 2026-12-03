"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  Upload,
  Globe,
  RotateCcw,
  EyeOff,
  Save,
  ExternalLink,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Search,
  Sparkles,
  Image as ImageIcon,
  Trash2,
  History,
  ChevronDown,
} from "lucide-react";
import type { AdminBannerPlacementItem } from "@/lib/banner-queries";
import { Sheet } from "@/components/ui/sheet";
import { ConfirmActionDialog } from "@/components/admin/confirm-action-dialog";
import {
  publishBannerAction,
  restoreBannerVersionAction,
  restoreOriginalBannerAction,
  saveBannerDraftAction,
  unpublishBannerAction,
} from "@/app/actions/banners";
import type {
  BannerPlacementKey,
  BannerSlot,
  BannerUploadLimitsConfig,
  BannerVersionRow,
  SiteBannerRow,
} from "@/services/banners/types";
import { BannerPreviewFrame } from "./banner-preview-frame";
import { BannerVersionHistory } from "./banner-version-history";
import {
  ADMIN_IMAGE_ACCEPT_ATTR,
  MEDIA_CATEGORY_LIMITS,
  validateClientImageSelection,
} from "@/services/media/formats";
import { formatProcessingSummary, postMultipartWithProgress } from "@/lib/admin-media-upload";

interface BannersManagerProps {
  initialItems: AdminBannerPlacementItem[];
  schemaPending: boolean;
  schemaMessage?: string;
  limits: BannerUploadLimitsConfig;
  permissions?: {
    canCreate: boolean;
    canEdit: boolean;
    canPublish: boolean;
    canRestore: boolean;
  };
}

type StatusFilter = "all" | "published" | "draft" | "default";

function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatMbLimit(bytes: number): string {
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

function formatTimestamp(iso?: string | null): string {
  if (!iso) return "Never";
  try {
    return new Intl.DateTimeFormat("en-NG", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function BannersManager({
  initialItems,
  schemaPending,
  schemaMessage,
  limits,
  permissions = {
    canCreate: true,
    canEdit: true,
    canPublish: true,
    canRestore: true,
  },
}: BannersManagerProps) {
  const [items, setItems] = useState<AdminBannerPlacementItem[]>(initialItems);
  const [selectedKey, setSelectedKey] = useState<BannerPlacementKey>(
    initialItems[0]?.definition.placement_key ?? "shop.hero"
  );
  const [pageFilter, setPageFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [historyDrawerOpen, setHistoryDrawerOpen] = useState<boolean>(false);

  const activeItem =
    items.find((item) => item.definition.placement_key === selectedKey) ?? items[0];

  const [altTextInput, setAltTextInput] = useState<string>(
    activeItem?.record?.draft_alt_text ??
      activeItem?.record?.published_alt_text ??
      activeItem?.definition.default_alt_text ??
      ""
  );
  const [ctaLabelInput, setCtaLabelInput] = useState<string>(
    activeItem?.record?.draft_cta_label ??
      activeItem?.record?.published_cta_label ??
      activeItem?.definition.default_cta_label ??
      ""
  );
  const [ctaUrlInput, setCtaUrlInput] = useState<string>(
    activeItem?.record?.draft_cta_url ??
      activeItem?.record?.published_cta_url ??
      activeItem?.definition.default_cta_url ??
      ""
  );

  const [uploadingSlot, setUploadingSlot] = useState<BannerSlot | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [dragOverSlot, setDragOverSlot] = useState<BannerSlot | null>(null);
  const [confirmRestoreDefault, setConfirmRestoreDefault] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSelectPlacement = (key: BannerPlacementKey) => {
    const target = items.find((i) => i.definition.placement_key === key);
    setSelectedKey(key);
    setConfirmRestoreDefault(false);
    setFeedback(null);
    if (target) {
      setAltTextInput(
        target.record?.draft_alt_text ??
          target.record?.published_alt_text ??
          target.definition.default_alt_text
      );
      setCtaLabelInput(
        target.record?.draft_cta_label ??
          target.record?.published_cta_label ??
          target.definition.default_cta_label ??
          ""
      );
      setCtaUrlInput(
        target.record?.draft_cta_url ??
          target.record?.published_cta_url ??
          target.definition.default_cta_url ??
          ""
      );
    }
  };

  const updateItemState = (
    key: BannerPlacementKey,
    record: SiteBannerRow | null | undefined,
    versions: BannerVersionRow[] | undefined,
    syncTextInputs = true
  ) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.definition.placement_key !== key) return item;
        const nextRecord = record !== undefined ? record : item.record;
        const nextVersions = versions !== undefined ? versions : item.versions;
        return {
          ...item,
          record: nextRecord,
          versions: nextVersions,
        };
      })
    );

    if (syncTextInputs && key === selectedKey && record) {
      const def = activeItem?.definition;
      setAltTextInput(
        record.draft_alt_text ?? record.published_alt_text ?? def?.default_alt_text ?? ""
      );
      setCtaLabelInput(
        record.draft_cta_label ??
          record.published_cta_label ??
          def?.default_cta_label ??
          ""
      );
      setCtaUrlInput(
        record.draft_cta_url ?? record.published_cta_url ?? def?.default_cta_url ?? ""
      );
    }
  };

  const uniquePages = Array.from(
    new Map(
      items.map((item) => [item.definition.page_key, item.definition.page_label])
    ).entries()
  );

  const filteredItems = items.filter((item) => {
    if (pageFilter !== "all" && item.definition.page_key !== pageFilter) {
      return false;
    }
    const isPublished = Boolean(item.record?.is_published);
    const hasDraft = Boolean(item.record?.has_unpublished_changes);
    if (statusFilter === "published" && !isPublished) return false;
    if (statusFilter === "draft" && !hasDraft) return false;
    if (statusFilter === "default" && (isPublished || hasDraft)) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        item.definition.placement_name.toLowerCase().includes(q) ||
        item.definition.page_label.toLowerCase().includes(q) ||
        item.definition.placement_key.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const publishedCount = items.filter((i) => i.record?.is_published).length;
  const draftCount = items.filter((i) => i.record?.has_unpublished_changes).length;

  const uploadBannerFile = async (file: File, slot: BannerSlot) => {
    if (!activeItem || schemaPending) return;
    setFeedback(null);

    const mediaCategory = slot === "desktop" ? "banner_desktop" : "banner_mobile";
    const check = validateClientImageSelection(file, mediaCategory);
    if (!check.valid) {
      setFeedback({ type: "error", text: check.error });
      return;
    }

    setUploadingSlot(slot);
    setUploadProgress(8);

    const formData = new FormData();
    formData.append("placementKey", activeItem.definition.placement_key);
    formData.append("slot", slot);
    formData.append("file", file);

    const res = await postMultipartWithProgress<{
      success: true;
      record: SiteBannerRow;
      versions: BannerVersionRow[];
      width: number;
      height: number;
      originalFormat?: string;
      outputFormat?: string;
      wasConverted?: boolean;
      isAnimated?: boolean;
      sizeBytes?: number;
    }>({
      url: "/api/admin/banners/upload",
      formData,
      onProgress: setUploadProgress,
      fallbackError: "Banner upload failed validation.",
    });

    setUploadingSlot(null);
    setUploadProgress(0);

    if (res.ok) {
      updateItemState(
        activeItem.definition.placement_key,
        res.data.record,
        res.data.versions,
        false
      );
      setFeedback({
        type: "success",
        text: `Uploaded ${slot} banner — ${formatProcessingSummary(res.data)} to Draft. The live website remains unchanged until you click Publish Live.`,
      });
    } else {
      setFeedback({ type: "error", text: res.error });
    }
  };

  const handleSaveDraft = () => {
    if (!activeItem || schemaPending) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await saveBannerDraftAction({
        placementKey: activeItem.definition.placement_key,
        altText: altTextInput,
        ctaLabel: ctaLabelInput,
        ctaUrl: ctaUrlInput,
      });
      if (res.error) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      updateItemState(activeItem.definition.placement_key, res.record, res.versions);
      setFeedback({
        type: "success",
        text: "Draft settings saved. Public visitors continue seeing the live banner until published.",
      });
    });
  };

  const handleClearMobileDraft = () => {
    if (!activeItem || schemaPending) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await saveBannerDraftAction({
        placementKey: activeItem.definition.placement_key,
        altText: altTextInput,
        ctaLabel: ctaLabelInput,
        ctaUrl: ctaUrlInput,
        clearDraftMobile: true,
      });
      if (res.error) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      updateItemState(activeItem.definition.placement_key, res.record, res.versions);
      setFeedback({
        type: "success",
        text: "Cleared mobile override in draft. Publish to apply on live mobile viewports.",
      });
    });
  };

  const handlePublish = () => {
    if (!activeItem || schemaPending) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await publishBannerAction({
        placementKey: activeItem.definition.placement_key,
        ...(permissions.canEdit
          ? {
              altText: altTextInput,
              ctaLabel: ctaLabelInput,
              ctaUrl: ctaUrlInput,
            }
          : {}),
      });
      if (res.error) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      updateItemState(activeItem.definition.placement_key, res.record, res.versions);
      setFeedback({
        type: "success",
        text: `Published "${activeItem.definition.placement_name}" live and revalidated public pages.`,
      });
    });
  };

  const handleUnpublish = () => {
    if (!activeItem || schemaPending) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await unpublishBannerAction(activeItem.definition.placement_key);
      if (res.error) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      updateItemState(activeItem.definition.placement_key, res.record, res.versions);
      setFeedback({
        type: "success",
        text: "Unpublished custom banner. The website immediately reverted to the original Pet-Feb banner while keeping your draft intact.",
      });
    });
  };

  const handleRestoreDefault = () => {
    if (!activeItem || schemaPending) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await restoreOriginalBannerAction(
        activeItem.definition.placement_key
      );
      setConfirmRestoreDefault(false);
      if (res.error) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      updateItemState(activeItem.definition.placement_key, res.record, res.versions);
      setAltTextInput(activeItem.definition.default_alt_text);
      setCtaLabelInput(activeItem.definition.default_cta_label ?? "");
      setCtaUrlInput(activeItem.definition.default_cta_url ?? "");
      setFeedback({
        type: "success",
        text: "Restored the original Pet-Feb banner on the live website. Previous uploaded assets remain recoverable in Version History.",
      });
    });
  };

  const handleRestoreVersion = (versionId: string, publishImmediately: boolean) => {
    if (!activeItem || schemaPending) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await restoreBannerVersionAction({
        placementKey: activeItem.definition.placement_key,
        versionId,
        publishImmediately,
      });
      if (res.error) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      updateItemState(activeItem.definition.placement_key, res.record, res.versions);
      setFeedback({
        type: "success",
        text: publishImmediately
          ? "Restored selected historical banner version and published live."
          : "Loaded selected historical banner version into Draft.",
      });
    });
  };

  if (!activeItem) {
    return (
      <div className="bg-white rounded-xl border border-[#E5E7EB] p-8 text-center">
        <p className="text-sm text-[#6B7280]">
          No website banner placements are assigned to your account.
        </p>
      </div>
    );
  }

  const def = activeItem.definition;
  const rec = activeItem.record;
  const busy = isPending || uploadingSlot !== null || schemaPending;
  const hasDesktopAsset = Boolean(
    rec?.draft_desktop_url || rec?.published_desktop_url
  );

  return (
    <div className="space-y-6">
      {/* Header & Summary */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] p-5">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="min-w-0 max-w-2xl">
            <h2 className="font-heading text-lg font-bold text-[#111827]">
              Promotional Hero Banners (Shop &amp; Training)
            </h2>
            <p className="text-sm text-[#6B7280] mt-1">
              Upload, preview, publish, unpublish, or restore promotional hero banners for the Shop and Training pages. All other public pages preserve their static hero content.
            </p>
          </div>

          <div className="shrink-0 flex flex-wrap sm:flex-nowrap items-center gap-2 text-xs">
            <span className="whitespace-nowrap px-3 py-1.5 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] font-medium text-[#111827]">
              {items.length} Accessible Placements
            </span>
            <span className="whitespace-nowrap px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 font-medium text-emerald-800">
              {publishedCount} Live Custom
            </span>
            <span className="whitespace-nowrap px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 font-medium text-amber-800">
              {draftCount} Pending Drafts
            </span>
          </div>
        </div>

        {schemaPending && (
          <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3 text-amber-900">
            <AlertTriangle size={18} className="shrink-0 mt-0.5 text-amber-700" />
            <div className="text-xs leading-relaxed">
              <p className="font-semibold text-sm">Banner Migration Pending</p>
              <p className="mt-0.5">{schemaMessage}</p>
            </div>
          </div>
        )}
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] p-4 flex flex-col md:flex-row items-stretch md:items-center gap-3 justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <select
              aria-label="Filter by website page"
              value={pageFilter}
              onChange={(e) => setPageFilter(e.target.value)}
              className="appearance-none rounded-lg border border-[#D1D5DB] bg-white pl-3 pr-9 py-2 text-sm text-[#111827] focus:outline-none focus:border-[#47701E] cursor-pointer"
            >
              <option value="all">All Website Pages ({items.length})</option>
              {uniquePages.map(([pageKey, pageLabel]) => (
                <option key={pageKey} value={pageKey}>
                  {pageLabel}
                </option>
              ))}
            </select>
            <ChevronDown
              size={14}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B7280] pointer-events-none"
              aria-hidden="true"
            />
          </div>

          <div className="relative">
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="appearance-none rounded-lg border border-[#D1D5DB] bg-white pl-3 pr-9 py-2 text-sm text-[#111827] focus:outline-none focus:border-[#47701E] cursor-pointer"
            >
              <option value="all">All Statuses</option>
              <option value="published">Custom Published</option>
              <option value="draft">Has Pending Draft</option>
              <option value="default">Original Default</option>
            </select>
            <ChevronDown
              size={14}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B7280] pointer-events-none"
              aria-hidden="true"
            />
          </div>
        </div>

        <div className="relative w-full md:w-64">
          <Search
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF]"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search placements..."
            className="w-full rounded-lg border border-[#D1D5DB] bg-white pl-9 pr-3 py-2 text-sm text-[#111827] focus:outline-none focus:border-[#47701E]"
          />
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Placement Selector List */}
        <div className="xl:col-span-4 bg-white rounded-xl border border-[#E5E7EB] p-3 space-y-2 max-h-[820px] overflow-y-auto">
          {filteredItems.length === 0 ? (
            <p className="text-xs text-[#6B7280] text-center py-8">
              No banner placements match the selected filters.
            </p>
          ) : (
            filteredItems.map((item) => {
              const pKey = item.definition.placement_key;
              const isSelected = pKey === activeItem.definition.placement_key;
              const pRec = item.record;
              const thumbUrl =
                pRec?.draft_desktop_url ||
                (pRec?.is_published ? pRec.published_desktop_url : null) ||
                item.definition.default_media_url;
              const isAnimated = Boolean(
                pRec?.draft_desktop_is_animated || pRec?.published_desktop_is_animated
              );

              return (
                <button
                  key={pKey}
                  type="button"
                  onClick={() => handleSelectPlacement(pKey)}
                  className={`w-full text-left rounded-xl border p-3 transition flex items-start gap-3 ${
                    isSelected
                      ? "border-[#47701E] bg-[#47701E]/5 ring-1 ring-[#47701E]"
                      : "border-[#E5E7EB] bg-white hover:bg-[#F9FAFB]"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={thumbUrl}
                    alt={item.definition.placement_name}
                    className="w-16 h-12 rounded-lg object-cover border border-[#D1D5DB] shrink-0 bg-[#111827]"
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-[#47701E]">
                        {item.definition.page_label}
                      </span>
                      <div className="flex items-center gap-1">
                        {isAnimated && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#47701E] text-white">
                            GIF
                          </span>
                        )}
                        {pRec?.is_published ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Published
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-100 text-gray-600 border border-gray-200">
                            Default
                          </span>
                        )}
                      </div>
                    </div>

                    <p className="text-sm font-semibold text-[#111827] truncate mt-0.5">
                      {item.definition.placement_name}
                    </p>
                    <p className="text-[11px] font-mono text-[#6B7280] truncate">
                      {pKey}
                    </p>

                    {pRec?.has_unpublished_changes && (
                      <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                        Unpublished draft
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Right: Active Placement Editor */}
        <div className="xl:col-span-8 space-y-5">
          <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-5">
            {/* Placement Heading */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-[#E5E7EB] pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-md bg-[#F3F4F6] text-[#111827] text-xs font-semibold">
                    {def.page_label}
                  </span>
                  <span className="text-xs font-mono text-[#6B7280]">
                    {def.placement_key}
                  </span>
                  {rec?.is_published ? (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Custom Banner Live
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700 border border-gray-200">
                      Original Default Active
                    </span>
                  )}
                  {rec?.has_unpublished_changes && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200">
                      Unsaved / Unpublished Draft
                    </span>
                  )}
                </div>
                <h3 className="font-heading text-xl font-bold text-[#111827] mt-2">
                  {def.placement_name}
                </h3>
                <p className="text-sm text-[#4B5563] mt-1">{def.description}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setHistoryDrawerOpen(true)}
                  className="no-btn-slide px-3 py-2 rounded-lg border border-[#D1D5DB] bg-white text-xs font-medium text-[#111827] hover:bg-[#F9FAFB] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <History size={13} />
                  <span>History ({activeItem.versions.length})</span>
                </button>
                <Link
                  href={def.revalidation_paths[0] || "/"}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-2 rounded-lg border border-[#D1D5DB] text-xs font-medium text-[#111827] hover:bg-[#F9FAFB] inline-flex items-center gap-1.5"
                >
                  <span>Open Public Page</span>
                  <ExternalLink size={13} />
                </Link>
              </div>
            </div>

            {feedback && (
              <div
                role="status"
                className={`rounded-xl border p-3.5 text-sm flex items-start gap-2.5 ${
                  feedback.type === "success"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                    : "bg-red-50 border-red-200 text-red-900"
                }`}
              >
                {feedback.type === "success" ? (
                  <CheckCircle2 size={17} className="shrink-0 mt-0.5 text-emerald-700" />
                ) : (
                  <XCircle size={17} className="shrink-0 mt-0.5 text-red-700" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}

            {/* Live Responsive Preview */}
            <BannerPreviewFrame
              definition={def}
              record={rec}
              draftAltText={altTextInput}
              draftCtaLabel={ctaLabelInput}
            />

            {/* Media Specs & Upload Controls */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Desktop Upload Card */}
              <div className="rounded-xl border border-[#E5E7EB] p-4 bg-white space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ImageIcon size={16} className="text-[#47701E]" />
                    <h4 className="font-heading text-sm font-semibold text-[#111827]">
                      Primary Desktop Banner
                    </h4>
                  </div>
                  <span className="text-[11px] font-medium text-[#6B7280]">
                    Rec: {def.recommended_desktop.width}×{def.recommended_desktop.height} ({def.recommended_desktop.aspectRatio})
                  </span>
                </div>

                <label
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (!busy && permissions.canCreate) setDragOverSlot("desktop");
                  }}
                  onDragLeave={() => setDragOverSlot(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverSlot(null);
                    if (busy || !permissions.canCreate) return;
                    const f = e.dataTransfer.files?.[0];
                    if (f) void uploadBannerFile(f, "desktop");
                  }}
                  className={`block border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition ${
                    dragOverSlot === "desktop"
                      ? "border-[#47701E] bg-[#E8F3DA]/60"
                      : "border-[#D1D5DB] hover:border-[#47701E] bg-[#F9FAFB]"
                  }`}
                >
                  <Upload size={18} className="mx-auto text-[#47701E] mb-1.5" />
                  <p className="text-xs font-semibold text-[#111827]">
                    Click or drag &amp; drop desktop image or GIF
                  </p>
                  <p className="text-[11px] text-[#6B7280] mt-1">
                    JPG, PNG, WebP, HEIC, HEIF, AVIF, TIFF, BMP ≤{" "}
                    {formatMbLimit(MEDIA_CATEGORY_LIMITS.banner_desktop.maxRawBytes)} · GIF ≤{" "}
                    {formatMbLimit(limits.maxGifBytes)} · Auto-optimised · SVG blocked
                  </p>
                  <input
                    type="file"
                    disabled={busy || !permissions.canCreate}
                    accept={ADMIN_IMAGE_ACCEPT_ATTR}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) void uploadBannerFile(f, "desktop");
                    }}
                    className="sr-only"
                  />
                </label>

                {uploadingSlot === "desktop" && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs text-[#47701E] font-medium">
                      <span>Uploading desktop banner...</span>
                      <span>{uploadProgress}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#E5E7EB] overflow-hidden">
                      <div
                        className="h-full bg-[#47701E] transition-all"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  </div>
                )}

                {rec?.draft_desktop_url && (
                  <div className="text-xs text-[#4B5563] bg-[#F9FAFB] rounded-lg px-3 py-2 border border-[#E5E7EB] flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Draft:{" "}
                      {rec.draft_desktop_width && rec.draft_desktop_height
                        ? `${rec.draft_desktop_width}×${rec.draft_desktop_height}px`
                        : "Uploaded"}{" "}
                      · {formatFileSize(rec.draft_desktop_size_bytes)}
                    </span>
                    {rec.draft_desktop_is_animated && (
                      <span className="text-[#23410C] font-medium inline-flex items-center gap-1">
                        <Sparkles size={11} /> GIF Animation Intact
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Optional Mobile Upload Card */}
              <div className="rounded-xl border border-[#E5E7EB] p-4 bg-white space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-heading text-sm font-semibold text-[#111827]">
                    Optional Mobile Override
                  </h4>
                  {def.recommended_mobile && (
                    <span className="text-[11px] font-medium text-[#6B7280]">
                      Rec: {def.recommended_mobile.width}×{def.recommended_mobile.height} ({def.recommended_mobile.aspectRatio})
                    </span>
                  )}
                </div>

                <label
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (!busy && def.supports_mobile_asset && permissions.canCreate) {
                      setDragOverSlot("mobile");
                    }
                  }}
                  onDragLeave={() => setDragOverSlot(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverSlot(null);
                    if (busy || !def.supports_mobile_asset || !permissions.canCreate) return;
                    const f = e.dataTransfer.files?.[0];
                    if (f) void uploadBannerFile(f, "mobile");
                  }}
                  className={`block border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition ${
                    dragOverSlot === "mobile"
                      ? "border-[#47701E] bg-[#E8F3DA]/60"
                      : "border-[#D1D5DB] hover:border-[#47701E] bg-[#F9FAFB]"
                  }`}
                >
                  <Upload size={18} className="mx-auto text-[#6B7280] mb-1.5" />
                  <p className="text-xs font-semibold text-[#111827]">
                    Click or drag &amp; drop mobile-specific banner (optional)
                  </p>
                  <p className="text-[11px] text-[#6B7280] mt-1">
                    Leave empty to use primary desktop asset across all screen sizes (≤{" "}
                    {formatMbLimit(MEDIA_CATEGORY_LIMITS.banner_mobile.maxRawBytes)})
                  </p>
                  <input
                    type="file"
                    disabled={busy || !def.supports_mobile_asset || !permissions.canCreate}
                    accept={ADMIN_IMAGE_ACCEPT_ATTR}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) void uploadBannerFile(f, "mobile");
                    }}
                    className="sr-only"
                  />
                </label>

                {uploadingSlot === "mobile" && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs text-[#47701E] font-medium">
                      <span>Uploading mobile banner...</span>
                      <span>{uploadProgress}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#E5E7EB] overflow-hidden">
                      <div
                        className="h-full bg-[#47701E] transition-all"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  </div>
                )}

                {rec?.draft_mobile_url && (
                  <div className="text-xs text-[#4B5563] bg-[#F9FAFB] rounded-lg px-3 py-2 border border-[#E5E7EB] flex items-center justify-between gap-2">
                    <span>
                      Mobile override:{" "}
                      {rec.draft_mobile_width && rec.draft_mobile_height
                        ? `${rec.draft_mobile_width}×${rec.draft_mobile_height}px`
                        : "Active"}{" "}
                      · {formatFileSize(rec.draft_mobile_size_bytes)}
                    </span>
                    <button
                      type="button"
                      disabled={busy || !permissions.canEdit}
                      onClick={handleClearMobileDraft}
                      className="text-red-700 hover:underline font-medium inline-flex items-center gap-1 disabled:opacity-50"
                    >
                      <Trash2 size={12} /> Clear
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Metadata & Destination URL */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className={def.supports_destination_url ? "" : "md:col-span-2"}>
                <label className="block text-xs font-semibold text-[#111827] mb-1.5">
                  Alt Text (Accessibility & SEO)
                </label>
                <input
                  type="text"
                  value={altTextInput}
                  onChange={(e) => setAltTextInput(e.target.value)}
                  disabled={busy || !permissions.canEdit}
                  placeholder={def.default_alt_text}
                  className="w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm text-[#111827] focus:outline-none focus:border-[#47701E] disabled:bg-[#F9FAFB]"
                />
              </div>

              {def.supports_destination_url ? (
                <div>
                  <label className="block text-xs font-semibold text-[#111827] mb-1.5">
                    CTA Destination URL (Optional)
                  </label>
                  <input
                    type="text"
                    value={ctaUrlInput}
                    onChange={(e) => setCtaUrlInput(e.target.value)}
                    disabled={busy || !permissions.canEdit}
                    placeholder={def.default_cta_url || "/shop or https://..."}
                    className="w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm text-[#111827] focus:outline-none focus:border-[#47701E] disabled:bg-[#F9FAFB]"
                  />
                </div>
              ) : (
                <div className="md:col-span-2 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] px-3 py-2 text-xs text-[#6B7280]">
                  CTA Link: N/A — {def.cta_note || "This placement uses fixed page controls."}
                </div>
              )}

              {def.supports_cta_label && (
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-[#111827] mb-1.5">
                    CTA Button Label (Optional)
                  </label>
                  <input
                    type="text"
                    value={ctaLabelInput}
                    onChange={(e) => setCtaLabelInput(e.target.value)}
                    disabled={busy || !permissions.canEdit}
                    placeholder={def.default_cta_label || "Explore Now"}
                    className="w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm text-[#111827] focus:outline-none focus:border-[#47701E] disabled:bg-[#F9FAFB]"
                  />
                </div>
              )}
            </div>

            {/* Workflow Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E5E7EB]">
              <div className="flex flex-wrap items-center gap-2">
                {permissions.canEdit && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSaveDraft}
                    className="no-btn-slide px-4 py-2 rounded-lg border border-[#D1D5DB] bg-white text-sm font-medium text-[#111827] hover:bg-[#F9FAFB] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Save size={15} />
                    Save Draft
                  </button>
                )}

                {permissions.canPublish && (
                  <button
                    type="button"
                    disabled={busy || !hasDesktopAsset}
                    onClick={handlePublish}
                    className="no-btn-slide px-4 py-2 rounded-lg bg-[#47701E] text-white text-sm font-semibold hover:bg-[#3B5E18] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Globe size={15} />
                    {rec?.is_published ? "Publish Updated Live" : "Publish Live"}
                  </button>
                )}

                {permissions.canPublish && rec?.is_published && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleUnpublish}
                    className="no-btn-slide px-4 py-2 rounded-lg border border-amber-300 bg-amber-50 text-sm font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <EyeOff size={15} />
                    Unpublish
                  </button>
                )}
              </div>

              {permissions.canRestore && (
                <button
                  type="button"
                  disabled={busy || (!rec?.is_published && !rec?.draft_desktop_url)}
                  onClick={() => setConfirmRestoreDefault(true)}
                  className="no-btn-slide px-3 py-2 rounded-lg border border-[#E5E7EB] text-xs font-medium text-[#4B5563] hover:text-[#111827] hover:bg-[#F9FAFB] disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw size={14} />
                  Restore Original Default
                </button>
              )}
            </div>

            {/* Attribution Metadata */}
            <div className="text-xs text-[#6B7280] flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F3F4F6]">
              <span>
                Last updated:{" "}
                {rec?.updated_by_name
                  ? `${rec.updated_by_name} · ${formatTimestamp(rec.updated_at)}`
                  : "Original built-in state"}
              </span>
              <span>
                Last published:{" "}
                {rec?.published_by_name
                  ? `${rec.published_by_name} · ${formatTimestamp(rec.published_at)}`
                  : "Not customized live"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Revision History Slide-Over Drawer */}
      <Sheet
        open={historyDrawerOpen}
        onClose={() => setHistoryDrawerOpen(false)}
        title={`Revision History · ${def.placement_name}`}
        subtitle={`${activeItem.versions.length} immutable snapshot(s)`}
        size="lg"
      >
        <BannerVersionHistory
          versions={activeItem.versions}
          disabled={busy || !permissions.canRestore}
          canPublish={permissions.canPublish}
          onRestoreVersion={async (versionId, publishImmediately) => {
            await handleRestoreVersion(versionId, publishImmediately);
            setHistoryDrawerOpen(false);
          }}
        />
      </Sheet>

      <ConfirmActionDialog
        open={confirmRestoreDefault}
        onClose={() => setConfirmRestoreDefault(false)}
        title={`Restore original default for "${def.placement_name}"?`}
        description="Removes custom draft and live banner images on this placement and restores Pet-Feb's built-in default artwork."
        confirmLabel="Confirm Restore"
        variant="warning"
        loading={isPending}
        onConfirm={async () => {
          await handleRestoreDefault();
          setConfirmRestoreDefault(false);
        }}
      />
    </div>
  );
}
