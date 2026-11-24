"use client";

import { useEffect, useRef, useState } from "react";
import { Upload, X, CheckCircle2, AlertCircle, ImageIcon, FileImage } from "lucide-react";
import {
  ADMIN_IMAGE_ACCEPT_ATTR,
  deriveProcessedImageVariants,
  formatCategoryUploadHint,
  validateClientImageSelection,
  type MediaUploadCategory,
} from "@/services/media/formats";
import {
  formatBytesCompact,
  formatProcessingSummary,
  getExtensionLabel,
  uploadAdminMediaFile,
  type AdminMediaUploadResponse,
} from "@/lib/admin-media-upload";
import { useToast } from "./toast";

interface AdminImageDropzoneProps {
  category: Exclude<MediaUploadCategory, "banner_desktop" | "banner_mobile">;
  currentUrl?: string | null;
  altText?: string;
  onUploaded: (res: AdminMediaUploadResponse) => void;
  onClear?: () => void;
  onUploadingChange?: (uploading: boolean) => void;
  avatarCircle?: boolean;
  emptyLabel?: string;
  disabled?: boolean;
  compact?: boolean;
}

export function AdminImageDropzone({
  category,
  currentUrl,
  altText,
  onUploaded,
  onClear,
  onUploadingChange,
  avatarCircle = false,
  emptyLabel = "Click to browse or drag & drop an image",
  disabled = false,
  compact = false,
}: AdminImageDropzoneProps) {
  const { showToast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);

  const [isDragOver, setIsDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [localFileMeta, setLocalFileMeta] = useState<{
    name: string;
    size: number;
    ext: string;
  } | null>(null);
  const [previewRenderFailed, setPreviewRenderFailed] = useState(false);
  const [lastSummary, setLastSummary] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (localPreview) URL.revokeObjectURL(localPreview);
    };
  }, [localPreview]);

  const setUploadingSafe = (next: boolean) => {
    setUploading(next);
    onUploadingChange?.(next);
  };

  const handleFile = async (file: File) => {
    setErrorMsg(null);
    const check = validateClientImageSelection(file, category);
    if (!check.valid) {
      setErrorMsg(check.error);
      showToast(check.error, "error");
      return;
    }

    if (localPreview) URL.revokeObjectURL(localPreview);
    const objUrl = URL.createObjectURL(file);
    setLocalPreview(objUrl);
    setPreviewRenderFailed(false);
    setLocalFileMeta({
      name: file.name,
      size: file.size,
      ext: getExtensionLabel(file.name),
    });

    setUploadingSafe(true);
    setProgress(8);

    const res = await uploadAdminMediaFile({
      category,
      file,
      altText,
      onProgress: setProgress,
    });

    setUploadingSafe(false);
    setProgress(0);

    if (!res.ok) {
      setErrorMsg(res.error);
      showToast(res.error, "error");
      return;
    }

    const summary = formatProcessingSummary(res.data);
    setLastSummary(summary);
    setPreviewRenderFailed(false);
    URL.revokeObjectURL(objUrl);
    setLocalPreview(null);
    onUploaded(res.data);
    showToast(`Image ready: ${summary}`, "success");
  };

  const activePreviewUrl =
    localPreview ||
    (currentUrl ? deriveProcessedImageVariants(currentUrl).thumbnailUrl ?? currentUrl : null);

  return (
    <div className="space-y-3">
      <div className={compact ? "flex items-start gap-3" : "flex flex-col sm:flex-row items-start gap-3.5"}>
        {/* Preview tile */}
        <div
          className={`${
            avatarCircle ? "w-16 h-16 rounded-full" : compact ? "w-14 h-14 rounded-lg" : "w-24 h-24 rounded-xl"
          } bg-white border border-[#D9D9D9] flex items-center justify-center overflow-hidden shrink-0 relative`}
        >
          {activePreviewUrl && !previewRenderFailed ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={activePreviewUrl}
              alt={altText || "Uploaded image preview"}
              onError={() => {
                if (localPreview) setPreviewRenderFailed(true);
              }}
              className="w-full h-full object-cover"
            />
          ) : localFileMeta && previewRenderFailed ? (
            <div className="flex flex-col items-center justify-center p-1.5 text-center bg-[#F2F7EC] w-full h-full">
              <FileImage size={18} className="text-[#47701E] mb-0.5" />
              <span className="text-[10px] font-bold text-[#2F5212] leading-tight">
                {localFileMeta.ext}
              </span>
              <span className="text-[9px] text-[#5C5C5C] leading-tight">
                {formatBytesCompact(localFileMeta.size)}
              </span>
            </div>
          ) : (
            <ImageIcon size={20} className="text-[#9CA3AF]" />
          )}
        </div>

        {/* Drag-and-drop area */}
        <div className="flex-1 w-full space-y-2">
          <label
            onDragOver={(e) => {
              e.preventDefault();
              if (!disabled && !uploading) setIsDragOver(true);
            }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragOver(false);
              if (disabled || uploading) return;
              const f = e.dataTransfer.files?.[0];
              if (f) void handleFile(f);
            }}
            className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed ${
              compact ? "px-3 py-2.5" : "px-4 py-4"
            } text-center transition cursor-pointer ${
              isDragOver
                ? "border-[#47701E] bg-[#E8F3DA]/60"
                : "border-[#D1D5DB] bg-white hover:border-[#7BB042] hover:bg-[#F9FBF6]"
            } ${disabled || uploading ? "opacity-60 pointer-events-none" : ""}`}
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-[#111827]">
              <Upload size={15} className="text-[#47701E]" />
              <span>{uploading ? `Processing & uploading (${progress}%)…` : emptyLabel}</span>
            </div>
            <p className="text-[11px] text-[#6B7280] mt-1 leading-relaxed">
              {formatCategoryUploadHint(category)}
            </p>
            <input
              ref={inputRef}
              type="file"
              disabled={disabled || uploading}
              accept={ADMIN_IMAGE_ACCEPT_ATTR}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void handleFile(f);
              }}
              className="sr-only"
            />
          </label>

          {uploading && (
            <div className="space-y-1">
              <div className="h-2 rounded-full bg-[#E5E7EB] overflow-hidden">
                <div
                  className="h-full bg-[#47701E] transition-all duration-200"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <p className="text-[11px] text-[#47701E] font-medium">
                {progress >= 90
                  ? "Decoding, normalizing orientation, and generating WebP variants…"
                  : `Uploading ${localFileMeta?.name ?? "image"}…`}
              </p>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-lg border border-[#F2B8B5] bg-[#FCE8E6] px-3 py-2 text-xs text-[#8C1D18]">
              <AlertCircle size={14} className="shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {lastSummary && !errorMsg && !uploading && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-[#C3E49E] bg-[#F2F7EC] px-3 py-1.5 text-[11px] text-[#2F5212]">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <CheckCircle2 size={13} className="shrink-0" />
                {lastSummary}
              </span>
              {(currentUrl || onClear) && (
                <button
                  type="button"
                  onClick={() => {
                    setLastSummary(null);
                    setErrorMsg(null);
                    if (localPreview) URL.revokeObjectURL(localPreview);
                    setLocalPreview(null);
                    setLocalFileMeta(null);
                    onClear?.();
                  }}
                  className="inline-flex items-center gap-0.5 text-[#5C5C5C] hover:text-[#B3261E] font-semibold cursor-pointer"
                  title="Clear image"
                >
                  <X size={13} /> Clear
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
