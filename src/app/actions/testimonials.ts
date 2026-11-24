"use server";

import { createClient } from "@/lib/supabase/server";
import { requirePermissionAction, requireAnyPermissionAction } from "@/lib/require-section";
import { hasPermission } from "@/lib/rbac";
import { revalidatePath } from "next/cache";
import { testimonialSchema } from "@/schemas/content";
import { logActivity } from "@/lib/activity-log";
import { validateProcessAndUploadMedia } from "@/services/media/storage-upload";

export type ActionResult = { success?: boolean; error?: string };

function revalidateTestimonialsPages(id?: string) {
  revalidatePath("/", "layout");
  revalidatePath("/");
  revalidatePath("/about");
  revalidatePath("/admin/testimonials");
  if (id) {
    revalidatePath(`/admin/testimonials/${id}`);
  }
  revalidatePath("/admin");
}

export async function createTestimonial(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  let user;
  try {
    user = await requirePermissionAction("testimonials.create");
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Access denied" };
  }

  const targetStatus = formData.get("status") as string;
  if (targetStatus === "published" && !hasPermission(user.permissions, "testimonials.publish", user.isSuperAdmin)) {
    return { error: 'Forbidden: missing permission "testimonials.publish". Save as hidden instead.' };
  }

  const raw = {
    author_name: formData.get("author_name") as string,
    author_role: (formData.get("author_role") as string) || undefined,
    message: formData.get("message") as string,
    photo_url: (formData.get("photo_url") as string) || undefined,
    status: targetStatus,
  };
  const parsed = testimonialSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues.map((e: { message: string }) => e.message).join(", ") };

  const supabase = await createClient();
  const { data, error } = await supabase.from("testimonials").insert(parsed.data).select("id").single();
  if (error) return { error: error.message };

  await logActivity({
    userId: user.id,
    section: "testimonials",
    action: parsed.data.status === "published" ? "created and published" : "created",
    entityType: "testimonial",
    entityId: data?.id,
    entityName: `Testimonial by ${parsed.data.author_name}`,
  });

  revalidateTestimonialsPages(data?.id);
  return { success: true };
}

export async function updateTestimonial(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  let user;
  try {
    user = await requirePermissionAction("testimonials.edit");
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Access denied" };
  }

  const id = formData.get("id") as string;
  const raw = {
    author_name: formData.get("author_name") as string,
    author_role: (formData.get("author_role") as string) || undefined,
    message: formData.get("message") as string,
    photo_url: (formData.get("photo_url") as string) || undefined,
    status: formData.get("status") as string,
  };
  const parsed = testimonialSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues.map((e: { message: string }) => e.message).join(", ") };

  const supabase = await createClient();
  const { data: existing } = await supabase.from("testimonials").select("status").eq("id", id).single();

  if (existing && existing.status !== parsed.data.status && !hasPermission(user.permissions, "testimonials.publish", user.isSuperAdmin)) {
    return { error: 'Forbidden: missing permission "testimonials.publish" to change visibility.' };
  }

  const { error } = await supabase.from("testimonials").update(parsed.data).eq("id", id);
  if (error) return { error: error.message };

  let action = "updated";
  if (existing && existing.status !== parsed.data.status) {
    action = parsed.data.status === "published" ? "published" : "hidden";
  }

  await logActivity({
    userId: user.id,
    section: "testimonials",
    action,
    entityType: "testimonial",
    entityId: id,
    entityName: `Testimonial by ${parsed.data.author_name}`,
  });

  revalidateTestimonialsPages(id);
  return { success: true };
}

export async function deleteTestimonial(id: string): Promise<ActionResult> {
  let user;
  try {
    user = await requirePermissionAction("testimonials.delete");
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Access denied" };
  }

  const supabase = await createClient();
  const { data: item } = await supabase.from("testimonials").select("author_name").eq("id", id).single();
  const authorName = item?.author_name ?? "Testimonial";

  const { error } = await supabase.from("testimonials").delete().eq("id", id);
  if (error) return { error: error.message };

  await logActivity({
    userId: user.id,
    section: "testimonials",
    action: "deleted",
    entityType: "testimonial",
    entityId: id,
    entityName: `Testimonial by ${authorName}`,
  });

  revalidateTestimonialsPages(id);
  return { success: true };
}

export async function uploadTestimonialPhoto(
  _prev: ActionResult,
  formData: FormData
): Promise<ActionResult & { url?: string; thumbnailUrl?: string | null; originalFormat?: string; outputFormat?: string; wasConverted?: boolean }> {
  let user;
  try {
    user = await requireAnyPermissionAction(["testimonials.create", "testimonials.edit"]);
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
    category: "testimonial",
    folder: "testimonials",
    file,
    entityType: "testimonial",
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
