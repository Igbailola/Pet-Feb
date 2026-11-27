"use server";

/**
 * Server actions for customer profile-photo (avatar) management.
 *
 * Security model
 * ─────────────
 * • Never trusts a customer ID supplied by the browser.
 * • All identity is derived from the server-side Supabase Auth session via
 *   requireVerifiedCustomer() — the same mechanism used by every other
 *   authenticated customer server action.
 * • The service-role client is used ONLY to perform signed-URL generation
 *   (read access) for the private bucket; uploads and deletes run under
 *   the customer's own auth session so Supabase RLS enforces ownership.
 * • The service role key is never sent to the browser.
 *
 * Remote bucket requirement (PENDING APPROVAL)
 * ─────────────────────────────────────────────
 * Bucket : customer-avatars   (private)
 * RLS policies required:
 *   INSERT  → auth.uid()::text = (storage.foldername(name))[1]
 *   UPDATE  → auth.uid()::text = (storage.foldername(name))[1]
 *   DELETE  → auth.uid()::text = (storage.foldername(name))[1]
 *   SELECT (signed URL only, no public read)
 *
 * profiles table requirement (PENDING APPROVAL)
 * ───────────────────────────────────────────────
 * ALTER TABLE profiles ADD COLUMN IF NOT EXISTS avatar_path TEXT;
 * RLS: users may UPDATE their own row's avatar_path.
 */

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireVerifiedCustomer } from "@/lib/customer-session";

const AVATAR_BUCKET = "customer-avatars";
const SIGNED_URL_TTL_SECONDS = 3600; // 1 hour
const MAX_AVATAR_BYTES = 5 * 1024 * 1024; // 5 MiB
const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];

export type AvatarActionResult = {
  success?: boolean;
  signedUrl?: string;
  avatarPath?: string | null;
  error?: string;
};

/**
 * Upload or replace the signed-in customer's profile photo.
 * Returns the storage path (not a URL) to be persisted.
 */
export async function uploadCustomerAvatarAction(
  formData: FormData
): Promise<AvatarActionResult> {
  // 1. Identify caller server-side — never trust browser-supplied ID
  let customer;
  try {
    customer = await requireVerifiedCustomer();
  } catch {
    return { error: "You must be signed in to upload a profile photo." };
  }

  const file = formData.get("avatar") as File | null;
  if (!file || typeof file.arrayBuffer !== "function") {
    return { error: "No file was provided." };
  }
  if (file.size === 0) {
    return { error: "The uploaded file is empty." };
  }
  if (file.size > MAX_AVATAR_BYTES) {
    return { error: "File must be 5 MiB or smaller." };
  }
  if (!ALLOWED_MIME_TYPES.includes(file.type)) {
    return { error: "Only JPEG, PNG and WebP images are supported." };
  }

  // 2. Determine storage path — scoped to the authenticated user's folder
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const storagePath = `${customer.id}/avatar.${ext}`;

  // 3. Upload via the customer's own Supabase auth session so RLS enforces ownership
  const supabase = await createClient();
  const buffer = Buffer.from(await file.arrayBuffer());

  // Minimal magic-byte check: JPEG starts with FF D8 FF, PNG with 89 50 4E 47, WebP has RIFF...WEBP
  if (!isValidImageMagic(buffer, file.type)) {
    return { error: "The uploaded file does not appear to be a valid image." };
  }

  const { error: uploadError } = await supabase.storage
    .from(AVATAR_BUCKET)
    .upload(storagePath, buffer, {
      contentType: file.type,
      upsert: true, // replace previous avatar
      cacheControl: "3600",
    });

  if (uploadError) {
    // Surface bucket-not-found errors clearly so they can be tracked
    if (
      uploadError.message.includes("Bucket not found") ||
      uploadError.message.includes("bucket")
    ) {
      return {
        error:
          "The avatar storage bucket has not been created yet. Please contact support or try again later.",
      };
    }
    return { error: uploadError.message };
  }

  // 4. Persist the storage path in the profiles table (not a URL)
  const { error: updateError } = await supabase
    .from("profiles")
    .update({ avatar_path: storagePath })
    .eq("id", customer.id);

  if (updateError) {
    // If the column doesn't exist yet, clean up the uploaded object and report clearly
    await supabase.storage.from(AVATAR_BUCKET).remove([storagePath]).catch(() => {});
    return {
      error:
        "Avatar uploaded but could not be saved to your profile. The database column may not exist yet — please contact support.",
    };
  }

  // 5. Generate a fresh signed URL for immediate display
  const signedUrlResult = await getCustomerAvatarSignedUrlInternal(customer.id, storagePath);

  return {
    success: true,
    avatarPath: storagePath,
    signedUrl: signedUrlResult ?? undefined,
  };
}

/**
 * Remove the signed-in customer's profile photo.
 * Deletes the storage object and clears avatar_path in profiles.
 */
export async function removeCustomerAvatarAction(): Promise<AvatarActionResult> {
  let customer;
  try {
    customer = await requireVerifiedCustomer();
  } catch {
    return { error: "You must be signed in to remove your profile photo." };
  }

  if (!customer.avatarPath) {
    return { success: true, avatarPath: null }; // Nothing to remove
  }

  // Safety: ensure the path belongs to the authenticated user
  if (!customer.avatarPath.startsWith(`${customer.id}/`)) {
    return { error: "Avatar path ownership mismatch." };
  }

  const supabase = await createClient();

  const { error: deleteError } = await supabase.storage
    .from(AVATAR_BUCKET)
    .remove([customer.avatarPath]);

  if (deleteError && !deleteError.message.includes("Not Found")) {
    return { error: deleteError.message };
  }

  const { error: updateError } = await supabase
    .from("profiles")
    .update({ avatar_path: null })
    .eq("id", customer.id);

  if (updateError) {
    return { error: "Could not clear your avatar from your profile." };
  }

  return { success: true, avatarPath: null };
}

/**
 * Generate a short-lived signed URL for the authenticated customer's avatar.
 * Returns null if no avatar path is stored or the bucket is unavailable.
 * Uses the admin client for signed URL generation (service-role, server only).
 */
export async function getCustomerAvatarSignedUrlAction(): Promise<string | null> {
  let customer;
  try {
    customer = await requireVerifiedCustomer();
  } catch {
    return null;
  }

  if (!customer.avatarPath) return null;
  return getCustomerAvatarSignedUrlInternal(customer.id, customer.avatarPath);
}

/**
 * Internal helper — generates a signed URL.
 * Accepts explicit userId+path so it can be called from upload action too.
 */
async function getCustomerAvatarSignedUrlInternal(
  userId: string,
  path: string
): Promise<string | null> {
  if (!path.startsWith(`${userId}/`)) return null; // Ownership check

  try {
    const admin = createAdminClient();
    const { data, error } = await admin.storage
      .from(AVATAR_BUCKET)
      .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
    if (error || !data?.signedUrl) return null;
    return data.signedUrl;
  } catch {
    return null;
  }
}

/**
 * Minimal magic-byte validation to verify declared MIME matches file content.
 */
function isValidImageMagic(buf: Buffer, mimeType: string): boolean {
  if (buf.length < 12) return false;
  if (mimeType === "image/jpeg") {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === "image/png") {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47
    );
  }
  if (mimeType === "image/webp") {
    // RIFF....WEBP
    return (
      buf[0] === 0x52 &&
      buf[1] === 0x49 &&
      buf[2] === 0x46 &&
      buf[3] === 0x46 &&
      buf[8] === 0x57 &&
      buf[9] === 0x45 &&
      buf[10] === 0x42 &&
      buf[11] === 0x50
    );
  }
  return false;
}
