"use client";

import type { MediaUploadCategory } from "@/services/media/formats";

export interface AdminMediaUploadResponse {
  success: true;
  url: string;
  thumbnailUrl?: string | null;
  mobileUrl?: string | null;
  storagePath: string;
  imageId?: string;
  width: number;
  height: number;
  mimeType: string;
  sizeBytes: number;
  originalFormat: string;
  outputFormat: string;
  wasConverted: boolean;
  wasOptimised: boolean;
  orientationNormalized: boolean;
  isAnimated: boolean;
}

export function formatBytesCompact(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getExtensionLabel(filename: string): string {
  const ext = filename.split(".").pop()?.trim().toUpperCase();
  return ext && ext.length <= 6 ? ext : "IMG";
}

export function formatProcessingSummary(data: {
  width?: number;
  height?: number;
  originalFormat?: string;
  outputFormat?: string;
  wasConverted?: boolean;
  isAnimated?: boolean;
  sizeBytes?: number;
}): string {
  const dims = data.width && data.height ? `${data.width}×${data.height}px` : "Processed";
  const fmtNote = data.isAnimated
    ? "animated GIF preserved"
    : data.wasConverted && data.originalFormat && data.outputFormat
      ? `converted ${data.originalFormat.toUpperCase()} → ${data.outputFormat.toUpperCase()}`
      : data.outputFormat
        ? `${data.outputFormat.toUpperCase()} optimised`
        : "optimised";
  const sizeNote = data.sizeBytes ? `, ${formatBytesCompact(data.sizeBytes)}` : "";
  return `${dims} (${fmtNote}${sizeNote})`;
}

export function postMultipartWithProgress<TResponse = AdminMediaUploadResponse>(opts: {
  url: string;
  formData: FormData;
  onProgress?: (percent: number) => void;
  fallbackError?: string;
}): Promise<{ ok: true; data: TResponse } | { ok: false; error: string }> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", opts.url);

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        const pct = Math.min(95, Math.max(8, Math.round((ev.loaded / ev.total) * 90)));
        opts.onProgress?.(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status === 413) {
        resolve({
          ok: false,
          error:
            "Upload payload exceeded the server request size limit. Try an image under 15 MB or upload fewer files at once.",
        });
        return;
      }

      try {
        const data = JSON.parse(xhr.responseText || "{}");
        if (xhr.status >= 200 && xhr.status < 300 && data?.success) {
          opts.onProgress?.(100);
          resolve({ ok: true, data: data as TResponse });
          return;
        }
        resolve({
          ok: false,
          error: data?.error || opts.fallbackError || `Upload failed (HTTP ${xhr.status}).`,
        });
      } catch {
        resolve({
          ok: false,
          error:
            xhr.status >= 500
              ? "Server error while processing the image. Please verify the file and try again."
              : opts.fallbackError || "Unexpected response from upload server.",
        });
      }
    };

    xhr.onerror = () => {
      resolve({
        ok: false,
        error: "Network error while uploading image. Please check your connection and try again.",
      });
    };

    xhr.send(opts.formData);
  });
}

export function uploadAdminMediaFile(opts: {
  category: Exclude<MediaUploadCategory, "banner_desktop" | "banner_mobile">;
  file: File;
  entityId?: string;
  altText?: string;
  sortOrder?: number;
  isMain?: boolean;
  onProgress?: (percent: number) => void;
}) {
  const fd = new FormData();
  fd.append("category", opts.category);
  fd.append("file", opts.file);
  if (opts.entityId) fd.append("entityId", opts.entityId);
  if (opts.altText) fd.append("altText", opts.altText);
  if (opts.sortOrder !== undefined) fd.append("sortOrder", String(opts.sortOrder));
  if (opts.isMain) fd.append("isMain", "true");

  return postMultipartWithProgress<AdminMediaUploadResponse>({
    url: "/api/admin/media/upload",
    formData: fd,
    onProgress: opts.onProgress,
    fallbackError: "Image upload failed validation.",
  });
}
