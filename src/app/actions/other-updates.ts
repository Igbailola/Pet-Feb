"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  requireAnyPermissionAction,
  requirePermissionAction,
} from "@/lib/require-section";
import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity-log";
import { validateProcessAndUploadMedia } from "@/services/media/storage-upload";

export type OtherUpdateActionResult = {
  success?: boolean;
  error?: string;
  id?: string;
};

function revalidateOtherUpdatePaths() {
  revalidatePath("/", "layout");
  revalidatePath("/");
  revalidatePath("/projects");
  revalidatePath("/training");
  revalidatePath("/admin/other-updates");
  revalidatePath("/admin");
}

/**
 * Publish / update a showcase project on the website
 */
export async function publishProjectAction(formData: FormData): Promise<OtherUpdateActionResult> {
  const status = (formData.get("status") as string) || "published";
  let user;
  try {
    user = await requireAnyPermissionAction(
      status === "published"
        ? ["projects.publish"]
        : ["projects.create", "projects.edit", "projects.publish"]
    );
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Access denied" };
  }

  const title = (formData.get("title") as string)?.trim();
  const category = (formData.get("category") as string)?.trim() || "Commercial Solar";
  const capacity = (formData.get("capacity") as string)?.trim();
  const location = (formData.get("location") as string)?.trim();
  const summary = (formData.get("summary") as string)?.trim();
  const impact = (formData.get("impact") as string)?.trim();
  let imageUrl = (formData.get("imageUrl") as string)?.trim() || "";

  if (!title || !capacity || !location) {
    return { error: "Please provide the project title, capacity, and location." };
  }

  const projectKey = `project.${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}`;
  const supabase = await createClient();
  let cleanupUploadedMedia: (() => Promise<void>) | null = null;

  // Validate, process, and upload project showcase image via authenticated RLS session
  const imageFile = formData.get("image_file") as File | null;
  if (imageFile && imageFile.size > 0) {
    const uploadRes = await validateProcessAndUploadMedia({
      supabase,
      userId: user.id,
      category: "project",
      folder: "cms/projects",
      file: imageFile,
      altText: title,
      entityType: "project",
      entityId: projectKey,
    });
    if (!uploadRes.success) {
      return { error: uploadRes.error };
    }
    imageUrl = uploadRes.data.publicUrl;
    cleanupUploadedMedia = uploadRes.data.cleanup;
  }

  try {
    // Upsert into site_content so it's persisted in the system
    const normalizedStatus = status === "draft" ? "draft" : "published";
    const { error } = await supabase.from("site_content").upsert({
      key: projectKey,
      status: normalizedStatus,
      value: {
        title,
        category,
        capacity,
        location,
        summary,
        impact,
        imageUrl:
          imageUrl ||
          "https://framerusercontent.com/images/Pe6chdzlkxNa92G279oCEMkkpc.png?width=3906&height=1656",
        status: normalizedStatus,
        published_at: new Date().toISOString(),
      },
    });

    if (error) {
      if (cleanupUploadedMedia) await cleanupUploadedMedia();
      return { error: error.message };
    }

    await logActivity({
      userId: user.id,
      section: "other_updates",
      action: status === "published" ? "published project" : "saved project draft",
      entityType: "project",
      entityId: projectKey,
      entityName: title,
    });

    revalidatePath("/", "layout");
    revalidatePath("/");
    revalidatePath("/projects");
    revalidatePath("/admin/other-updates");
    revalidatePath("/admin");

    return { success: true, id: projectKey };
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Failed to publish project" };
  }
}

/**
 * Publish / update technical training details on the website
 */
export async function publishTrainingAction(formData: FormData): Promise<OtherUpdateActionResult> {
  let user;
  try {
    user = await requirePermissionAction("training.manage");
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Access denied" };
  }

  const cohortName = (formData.get("cohortName") as string)?.trim();
  const duration = (formData.get("duration") as string)?.trim();
  const fee = (formData.get("fee") as string)?.trim();
  const location = (formData.get("location") as string)?.trim();
  const schedule = (formData.get("schedule") as string)?.trim();
  const curriculum = (formData.get("curriculum") as string)?.trim();
  let imageUrl = (formData.get("imageUrl") as string)?.trim() || "";
  const status = (formData.get("status") as string) || "published";

  if (!cohortName || !duration) {
    return { error: "Please provide the cohort name and course duration." };
  }

  const trainingKey = `training.${cohortName.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}`;
  const supabase = await createClient();
  let cleanupTrainingMedia: (() => Promise<void>) | null = null;

  // Validate, process, and upload training feature image via authenticated RLS session
  const imageFile = formData.get("image_file") as File | null;
  if (imageFile && imageFile.size > 0) {
    const uploadRes = await validateProcessAndUploadMedia({
      supabase,
      userId: user.id,
      category: "training",
      folder: "cms/training",
      file: imageFile,
      altText: cohortName,
      entityType: "training",
      entityId: trainingKey,
    });
    if (!uploadRes.success) {
      return { error: uploadRes.error };
    }
    imageUrl = uploadRes.data.publicUrl;
    cleanupTrainingMedia = uploadRes.data.cleanup;
  }

  try {
    const normalizedStatus = status === "draft" ? "draft" : "published";
    const { error } = await supabase.from("site_content").upsert({
      key: trainingKey,
      status: normalizedStatus,
      value: {
        cohortName,
        duration,
        fee,
        location,
        schedule,
        curriculum,
        imageUrl:
          imageUrl ||
          "/bannerimages/training-page-banner.jpg",
        status: normalizedStatus,
        published_at: new Date().toISOString(),
      },
    });

    if (error) {
      if (cleanupTrainingMedia) await cleanupTrainingMedia();
      return { error: error.message };
    }

    await logActivity({
      userId: user.id,
      section: "other_updates",
      action: normalizedStatus === "published" ? "published training details" : "saved training draft",
      entityType: "training",
      entityId: trainingKey,
      entityName: cohortName,
    });

    revalidateOtherUpdatePaths();

    return { success: true, id: trainingKey };
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Failed to publish training details" };
  }
}

/**
 * Toggle publish/draft status of a showcase project or training program
 */
export async function toggleOtherUpdateStatusAction(
  key: string,
  nextStatus: "published" | "draft"
): Promise<OtherUpdateActionResult> {
  const isProject = key.startsWith("project.");
  const isTraining = key.startsWith("training.");
  if (!isProject && !isTraining) {
    return { error: "Invalid project or training key." };
  }

  let user;
  try {
    user = await requireAnyPermissionAction(
      isProject
        ? nextStatus === "published"
          ? ["projects.publish"]
          : ["projects.publish", "projects.edit"]
        : ["training.manage"]
    );
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Access denied" };
  }

  const supabase = await createClient();
  const { data: existing, error: fetchError } = await supabase
    .from("site_content")
    .select("value")
    .eq("key", key)
    .maybeSingle();

  if (fetchError) {
    return { error: fetchError.message };
  }
  if (!existing) {
    return { error: "Item not found." };
  }

  const prevValue =
    typeof existing.value === "object" && existing.value !== null
      ? (existing.value as Record<string, unknown>)
      : {};
  const nextValue: Record<string, unknown> = {
    ...prevValue,
    status: nextStatus,
  };
  if (nextStatus === "published" && !prevValue.published_at) {
    nextValue.published_at = new Date().toISOString();
  }

  const { error: updateError } = await supabase
    .from("site_content")
    .update({ status: nextStatus, value: nextValue })
    .eq("key", key);

  if (updateError) {
    return { error: updateError.message };
  }

  const displayName = String(
    isTraining
      ? prevValue.cohortName || key
      : prevValue.title || key
  );

  await logActivity({
    userId: user.id,
    section: "other_updates",
    action: `${nextStatus === "published" ? "published" : "unpublished"} ${
      isTraining ? "training program" : "project"
    }`,
    entityType: isTraining ? "training" : "project",
    entityId: key,
    entityName: displayName,
  });

  revalidateOtherUpdatePaths();
  return { success: true, id: key };
}

/**
 * Permanently delete a showcase project or training program entry
 */
export async function deleteOtherUpdateAction(
  key: string
): Promise<OtherUpdateActionResult> {
  const isProject = key.startsWith("project.");
  const isTraining = key.startsWith("training.");
  if (!isProject && !isTraining) {
    return { error: "Invalid project or training key." };
  }

  let user;
  try {
    user = await requireAnyPermissionAction(
      isProject
        ? ["projects.publish", "projects.edit", "cms.publish"]
        : ["training.manage", "cms.publish"]
    );
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Access denied" };
  }

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("site_content")
    .select("value")
    .eq("key", key)
    .maybeSingle();

  if (!existing) {
    return { error: "Item not found or already deleted." };
  }

  const prevValue =
    typeof existing.value === "object" && existing.value !== null
      ? (existing.value as Record<string, unknown>)
      : {};
  const displayName = String(
    isTraining
      ? prevValue.cohortName || key
      : prevValue.title || key
  );

  // Attempt session-authenticated delete first; fall back to service role only if RLS
  // requires cms.publish even though the staff member holds training.manage / projects.publish.
  const { error: deleteError } = await supabase
    .from("site_content")
    .delete()
    .eq("key", key);

  if (deleteError) {
    const adminClient = createAdminClient();
    const { error: adminDeleteError } = await adminClient
      .from("site_content")
      .delete()
      .eq("key", key);

    if (adminDeleteError) {
      return { error: adminDeleteError.message };
    }
  }

  await logActivity({
    userId: user.id,
    section: "other_updates",
    action: `deleted ${isTraining ? "training program" : "project"}`,
    entityType: isTraining ? "training" : "project",
    entityId: key,
    entityName: displayName,
  });

  revalidateOtherUpdatePaths();
  return { success: true, id: key };
}
