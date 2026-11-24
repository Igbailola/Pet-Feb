"use client";

import { History, RotateCcw, CheckCircle2, Sparkles } from "lucide-react";
import type { BannerVersionRow } from "@/services/banners/types";

interface BannerVersionHistoryProps {
  versions: BannerVersionRow[];
  disabled: boolean;
  canPublish?: boolean;
  onRestoreVersion: (versionId: string, publishImmediately: boolean) => void;
}

const ACTION_BADGE_MAP: Record<
  BannerVersionRow["action_type"],
  { label: string; className: string }
> = {
  uploaded: {
    label: "Uploaded Media",
    className: "bg-blue-50 text-blue-700 border-blue-200",
  },
  draft_saved: {
    label: "Saved Draft",
    className: "bg-gray-100 text-gray-700 border-gray-200",
  },
  published: {
    label: "Published Live",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  unpublished: {
    label: "Unpublished",
    className: "bg-amber-50 text-amber-800 border-amber-200",
  },
  restored_version: {
    label: "Restored Version",
    className: "bg-purple-50 text-purple-700 border-purple-200",
  },
  restored_default: {
    label: "Restored Default",
    className: "bg-slate-100 text-slate-700 border-slate-200",
  },
};

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-NG", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function BannerVersionHistory({
  versions,
  disabled,
  canPublish = true,
  onRestoreVersion,
}: BannerVersionHistoryProps) {
  return (
    <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <History size={16} className="text-[#47701E]" />
          <h4 className="font-heading text-sm font-semibold text-[#111827]">
            Version History & Rollback
          </h4>
        </div>
        <span className="text-xs text-[#6B7280]">
          {versions.length} {versions.length === 1 ? "entry" : "entries"} (Assets preserved)
        </span>
      </div>

      {versions.length === 0 ? (
        <p className="text-xs text-[#6B7280] py-4 text-center border border-dashed border-[#E5E7EB] rounded-lg">
          No edits recorded yet. Uploading or saving this placement creates a restorable version snapshot.
        </p>
      ) : (
        <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
          {versions.map((ver) => {
            const badge = ACTION_BADGE_MAP[ver.action_type];
            return (
              <div
                key={ver.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB]"
              >
                <div className="flex items-start gap-3 min-w-0">
                  {ver.desktop_url ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={ver.desktop_url}
                      alt={`Version ${ver.version_number}`}
                      className="w-16 h-10 rounded-md object-cover border border-[#D1D5DB] shrink-0 bg-white"
                    />
                  ) : (
                    <div className="w-16 h-10 rounded-md border border-dashed border-[#D1D5DB] bg-white flex items-center justify-center text-[10px] text-[#6B7280] shrink-0">
                      Default
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-[#111827]">
                        v{ver.version_number}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[11px] font-medium ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      {ver.desktop_is_animated && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#47701E]/10 text-[#23410C] inline-flex items-center gap-0.5">
                          <Sparkles size={10} /> GIF
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#4B5563] mt-0.5 truncate">
                      {ver.notes || "Banner update"}
                      {ver.desktop_width && ver.desktop_height
                        ? ` · ${ver.desktop_width}×${ver.desktop_height}px`
                        : ""}
                    </p>
                    <p className="text-[11px] text-[#6B7280] mt-0.5">
                      By {ver.created_by_name || "Admin"} · {formatDateTime(ver.created_at)}
                    </p>
                  </div>
                </div>

                {ver.desktop_url && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onRestoreVersion(ver.id, false)}
                      className="px-2.5 py-1.5 rounded-lg border border-[#D1D5DB] bg-white text-xs font-medium text-[#111827] hover:bg-[#F3F4F6] disabled:opacity-50 inline-flex items-center gap-1"
                    >
                      <RotateCcw size={12} />
                      Load Draft
                    </button>
                    <button
                      type="button"
                      disabled={disabled || !canPublish}
                      onClick={() => onRestoreVersion(ver.id, true)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#47701E] text-white text-xs font-medium hover:bg-[#3B5E18] disabled:opacity-50 inline-flex items-center gap-1"
                    >
                      <CheckCircle2 size={12} />
                      Restore Live
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
