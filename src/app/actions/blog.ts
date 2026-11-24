"use server";

import { createClient } from "@/lib/supabase/server";
import {
  requireAnyPermissionAction,
  requirePermissionAction,
} from "@/lib/require-section";
import { hasPermission } from "@/lib/rbac";
import { revalidatePath } from "next/cache";
import { blogPostSchema } from "@/schemas/content";
import { logActivity } from "@/lib/activity-log";
import { validateProcessAndUploadMedia } from "@/services/media/storage-upload";

export type ActionResult = { success?: boolean; error?: string };

function revalidateBlogPages(id?: string, slug?: string) {
  revalidatePath("/", "layout");
  revalidatePath("/");
  revalidatePath("/blog");
  if (slug) {
    revalidatePath(`/blog/${slug}`);
  }
  revalidatePath("/admin/blog");
  if (id) {
    revalidatePath(`/admin/blog/${id}`);
  }
  revalidatePath("/admin");
}

export async function createBlogPost(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  let user;
  try {
    user = await requirePermissionAction("blog.create");
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Access denied" };
  }

  const targetStatus = (formData.get("status") as string) || "draft";
  if (targetStatus === "published" && !hasPermission(user.permissions, "blog.publish", user.isSuperAdmin)) {
    return { error: 'Forbidden: missing permission "blog.publish". Save as draft for publisher approval.' };
  }

  const raw = {
    title: formData.get("title") as string,
    slug: formData.get("slug") as string,
    cover_image: (formData.get("cover_image") as string) || undefined,
    body: formData.get("body") as string,
    category: (formData.get("category") as string) || undefined,
    status: targetStatus,
    published_at:
      (formData.get("published_at") as string)?.trim() ||
      (targetStatus === "published" ? new Date().toISOString() : undefined),
  };
  const parsed = blogPostSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues.map((e: { message: string }) => e.message).join(", ") };

  const supabase = await createClient();
  const { data, error } = await supabase.from("blog_posts").insert(parsed.data).select("id").single();
  if (error) return { error: error.message };

  await logActivity({
    userId: user.id,
    section: "blog",
    action: parsed.data.status === "published" ? "created and published" : "created",
    entityType: "blog_post",
    entityId: data?.id,
    entityName: parsed.data.title,
  });

  revalidateBlogPages(data?.id, parsed.data.slug);
  return { success: true };
}

export async function updateBlogPost(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  let user;
  try {
    user = await requirePermissionAction("blog.edit");
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Access denied" };
  }

  const id = formData.get("id") as string;
  const targetStatus = (formData.get("status") as string) || "draft";
  const raw = {
    title: formData.get("title") as string,
    slug: formData.get("slug") as string,
    cover_image: (formData.get("cover_image") as string) || undefined,
    body: formData.get("body") as string,
    category: (formData.get("category") as string) || undefined,
    status: targetStatus,
    published_at:
      (formData.get("published_at") as string)?.trim() ||
      (targetStatus === "published" ? new Date().toISOString() : undefined),
  };
  const parsed = blogPostSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues.map((e: { message: string }) => e.message).join(", ") };

  const supabase = await createClient();
  const { data: existing } = await supabase.from("blog_posts").select("status").eq("id", id).single();

  if (existing && existing.status !== parsed.data.status) {
    if (parsed.data.status === "published" && !hasPermission(user.permissions, "blog.publish", user.isSuperAdmin)) {
      return { error: 'Forbidden: missing permission "blog.publish" to publish articles.' };
    }
    if (
      parsed.data.status === "draft" &&
      !hasPermission(user.permissions, "blog.archive", user.isSuperAdmin) &&
      !hasPermission(user.permissions, "blog.publish", user.isSuperAdmin)
    ) {
      return { error: 'Forbidden: missing permission "blog.archive" to unpublish articles.' };
    }
  }

  const { error } = await supabase.from("blog_posts").update(parsed.data).eq("id", id);
  if (error) return { error: error.message };

  let action = "updated";
  if (existing && existing.status !== parsed.data.status) {
    action = parsed.data.status === "published" ? "published" : "unpublished";
  }

  await logActivity({
    userId: user.id,
    section: "blog",
    action,
    entityType: "blog_post",
    entityId: id,
    entityName: parsed.data.title,
  });

  revalidateBlogPages(id, parsed.data.slug);
  return { success: true };
}

export async function deleteBlogPost(id: string): Promise<ActionResult> {
  let user;
  try {
    user = await requirePermissionAction("blog.delete");
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Access denied" };
  }

  const supabase = await createClient();
  const { data: post } = await supabase.from("blog_posts").select("title, slug").eq("id", id).single();
  const title = post?.title ?? "Blog post";

  const { error } = await supabase.from("blog_posts").delete().eq("id", id);
  if (error) return { error: error.message };

  await logActivity({
    userId: user.id,
    section: "blog",
    action: "deleted",
    entityType: "blog_post",
    entityId: id,
    entityName: title,
  });

  revalidateBlogPages(id, post?.slug);
  return { success: true };
}

export async function uploadBlogCover(
  _prev: ActionResult,
  formData: FormData
): Promise<ActionResult & { url?: string; thumbnailUrl?: string | null; originalFormat?: string; outputFormat?: string; wasConverted?: boolean }> {
  let user;
  try {
    user = await requireAnyPermissionAction(["blog.create", "blog.edit"]);
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Access denied" };
  }

  const file = formData.get("file") as File | null;
  if (!file || file.size <= 0) {
    return { error: "Please select an image file to upload." };
  }

  const supabase = await createClient();
  const uploadRes = await validateProcessAndUploadMedia({
    supabase,
    userId: user.id,
    category: "blog",
    folder: "blog",
    file,
    entityType: "blog_post",
  });
  if (!uploadRes.success) {
    return { error: uploadRes.error };
  }

  return {
    success: true,
    url: uploadRes.data.publicUrl,
    thumbnailUrl: uploadRes.data.thumbnailUrl,
    originalFormat: uploadRes.data.processed.originalFormat,
    outputFormat: uploadRes.data.processed.outputFormat,
    wasConverted: uploadRes.data.processed.wasConverted,
  };
}
