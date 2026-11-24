import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { sanitizeMediaStem, type MediaUploadCategory } from "./formats";
import {
  processUploadedImage,
  type ProcessedImageResult,
} from "./image-processor";

export interface UploadProcessedMediaInput {
  supabase: SupabaseClient;
  userId: string;
  category: MediaUploadCategory;
  folder: string; // e.g. 'products/<id>', 'accessories', 'blog', 'testimonials', 'cms/projects', 'banners/home.hero'
  file: File;
  altText?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  /** Optional override of stem (e.g. 'desktop' / 'mobile' for banner slots) */
  fixedStem?: string;
}

export interface UploadedMediaBundle {
  storagePath: string;
  publicUrl: string;
  thumbnailPath: string | null;
  thumbnailUrl: string | null;
  mobilePath: string | null;
  mobileUrl: string | null;
  processed: ProcessedImageResult;
  cleanup: () => Promise<void>;
}

const CACHE_CONTROL_IMMUTABLE = "31536000";

function isMissingMediaAssetsTableError(message?: string | null): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes("media_assets") &&
    (lower.includes("does not exist") ||
      lower.includes("schema cache") ||
      lower.includes("could not find"))
  );
}

/**
 * Validates, converts/optimises, generates responsive variants & thumbnails,
 * and uploads them to Supabase Storage using the caller's authenticated RLS session.
 * Automatically cleans up partial uploads on any failure.
 */
export async function validateProcessAndUploadMedia(
  input: UploadProcessedMediaInput
): Promise<{ success: true; data: UploadedMediaBundle } | { success: false; error: string }> {
  const { supabase, userId, category, folder, file } = input;

  if (!file || typeof file.arrayBuffer !== "function" || file.size <= 0) {
    return { success: false, error: "Please select a valid non-empty image file." };
  }

  const cleanFolder = folder.replace(/^\/+|\/+$/g, "");
  if (!cleanFolder || cleanFolder.includes("..")) {
    return { success: false, error: "Invalid destination media folder path." };
  }

  const rawBuf = Buffer.from(await file.arrayBuffer());
  const processed = await processUploadedImage(rawBuf, {
    category,
    filename: file.name,
    declaredMimeType: file.type,
  });

  if (!processed.valid) {
    return { success: false, error: processed.error };
  }

  const stem = input.fixedStem || sanitizeMediaStem(file.name, category);
  const uid = crypto.randomUUID().slice(0, 8);
  const ts = Date.now();
  const baseKey = `${cleanFolder}/${ts}-${uid}-${stem}`;

  // Use deterministic `-opt.<ext>` suffix on static images so client components
  // can derive `-sm.webp` and `-thumb.webp` siblings without breaking legacy URLs
  const primaryPath = processed.isAnimated
    ? `${baseKey}.${processed.outputExt}`
    : `${baseKey}-opt.${processed.outputExt}`;

  const uploadedPaths: string[] = [];
  const cleanup = async () => {
    if (uploadedPaths.length === 0) return;
    await supabase.storage.from("media").remove(uploadedPaths).catch(() => {});
  };

  // 1. Upload primary asset
  const { error: primaryErr } = await supabase.storage
    .from("media")
    .upload(primaryPath, processed.buffer, {
      contentType: processed.outputMimeType,
      upsert: false,
      cacheControl: CACHE_CONTROL_IMMUTABLE,
    });

  if (primaryErr) {
    return { success: false, error: primaryErr.message };
  }
  uploadedPaths.push(primaryPath);

  const {
    data: { publicUrl },
  } = supabase.storage.from("media").getPublicUrl(primaryPath);

  // 2. Upload thumbnail variant (best-effort / cleans up all if hard failure)
  let thumbnailPath: string | null = null;
  let thumbnailUrl: string | null = null;
  if (processed.thumbnail) {
    const tPath = `${baseKey}-thumb.webp`;
    const { error: thumbErr } = await supabase.storage
      .from("media")
      .upload(tPath, processed.thumbnail.buffer, {
        contentType: "image/webp",
        upsert: false,
        cacheControl: CACHE_CONTROL_IMMUTABLE,
      });
    if (thumbErr) {
      await cleanup();
      return { success: false, error: thumbErr.message };
    }
    uploadedPaths.push(tPath);
    thumbnailPath = tPath;
    thumbnailUrl = supabase.storage.from("media").getPublicUrl(tPath).data.publicUrl;
  }

  // 3. Upload mobile responsive variant
  let mobilePath: string | null = null;
  let mobileUrl: string | null = null;
  if (processed.mobileVariant) {
    const mPath = `${baseKey}-sm.webp`;
    const { error: mobErr } = await supabase.storage
      .from("media")
      .upload(mPath, processed.mobileVariant.buffer, {
        contentType: "image/webp",
        upsert: false,
        cacheControl: CACHE_CONTROL_IMMUTABLE,
      });
    if (mobErr) {
      await cleanup();
      return { success: false, error: mobErr.message };
    }
    uploadedPaths.push(mPath);
    mobilePath = mPath;
    mobileUrl = supabase.storage.from("media").getPublicUrl(mPath).data.publicUrl;
  }

  // 4. Record metadata in public.media_assets when M13 schema is present (non-fatal pre-M13)
  try {
    const { error: metaErr } = await supabase.from("media_assets").insert({
      bucket_id: "media",
      folder: cleanFolder,
      storage_path: primaryPath,
      public_url: publicUrl,
      thumbnail_path: thumbnailPath,
      thumbnail_url: thumbnailUrl,
      mobile_path: mobilePath,
      mobile_url: mobileUrl,
      original_filename: (file.name || "").slice(0, 180) || null,
      original_format: processed.originalFormat,
      original_mime_type: processed.originalMimeType,
      original_size_bytes: processed.originalSizeBytes,
      output_format: processed.outputFormat,
      output_mime_type: processed.outputMimeType,
      output_size_bytes: processed.outputSizeBytes,
      width: processed.width,
      height: processed.height,
      is_animated: processed.isAnimated,
      alt_text: input.altText ?? null,
      entity_type: input.entityType ?? null,
      entity_id: input.entityId ?? null,
      uploaded_by: userId,
    });
    if (metaErr && !isMissingMediaAssetsTableError(metaErr.message)) {
      console.warn("[media] Non-fatal media_assets insert warning:", metaErr.message);
    }
  } catch {
    // Graceful pre-M13 fallback
  }

  return {
    success: true,
    data: {
      storagePath: primaryPath,
      publicUrl,
      thumbnailPath,
      thumbnailUrl,
      mobilePath,
      mobileUrl,
      processed,
      cleanup,
    },
  };
}
