"use server";

import { createClient } from "@/lib/supabase/server";
import {
  requireAnyPermissionAction,
  requirePermissionAction,
} from "@/lib/require-section";
import { hasPermission } from "@/lib/rbac";
import { revalidatePath } from "next/cache";
import { productSchema, accessorySchema, productImageSchema } from "@/schemas/content";
import { logActivity } from "@/lib/activity-log";
import { isShsCategory } from "@/lib/products-store";
import { formatInventoryDbError } from "@/lib/inventory-queries";
import { validateProcessAndUploadMedia } from "@/services/media/storage-upload";

function isMissingProductImageMetaCol(message?: string | null): boolean {
  if (!message) return false;
  return (
    message.includes("thumbnail_url") ||
    message.includes("mobile_url") ||
    message.includes("mime_type") ||
    message.includes("size_bytes") ||
    message.includes("width") ||
    message.includes("height")
  );
}

export type ActionResult = { success?: boolean; error?: string; id?: string };

const BUNDLE_COLUMN = "compatibility_bundle_accessory_id";
const UUID_REGEX = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

/**
 * Resolves the Compatibility Bundle Accessory id from the form.
 * The product category is the source of truth: only Solar Home System (SHS)
 * products may carry a bundle; every other category is forced to null (N/A).
 */
function resolveBundleAccessoryId(formData: FormData, category: string): string | null {
  if (!isShsCategory(category)) return null;
  const raw = (formData.get(BUNDLE_COLUMN) as string | null)?.trim();
  return raw ? raw : null;
}

function isMissingBundleColumnOrTypeError(message?: string): boolean {
  if (!message) return false;
  return (
    message.includes(BUNDLE_COLUMN) ||
    message.toLowerCase().includes("invalid input syntax for type uuid")
  );
}

function revalidateProductPages(productId?: string, slug?: string) {
  revalidatePath("/", "layout");
  revalidatePath("/");
  revalidatePath("/shop");
  revalidatePath("/buy-small");
  revalidatePath("/projects");
  revalidatePath("/cart");
  if (slug) {
    revalidatePath(`/shop/${slug}`);
  }
  revalidatePath("/admin/products");
  if (productId) {
    revalidatePath(`/admin/products/${productId}`);
  }
  revalidatePath("/admin");
}

// ─── Products ───────────────────────────────────────────────

export async function createProduct(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  let user;
  try {
    user = await requirePermissionAction("products.create");
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Access denied" };
  }

  const desiredStatus = (formData.get("status") as string) || "draft";
  if (
    desiredStatus === "published" &&
    !hasPermission(user.permissions, "products.publish", user.isSuperAdmin)
  ) {
    return { error: "Forbidden: creating an immediately published product requires products.publish permission." };
  }

  const inStockVal = formData.get("in_stock");
  let parsedSpecs: Record<string, unknown> = {};
  const specsRaw = (formData.get("specs") as string)?.trim();
  if (specsRaw) {
    try {
      parsedSpecs = JSON.parse(specsRaw);
      if (typeof parsedSpecs !== "object" || parsedSpecs === null || Array.isArray(parsedSpecs)) {
        return { error: "Technical Specifications must be a JSON object (e.g. {\"inverter\":\"1kVA\"})" };
      }
    } catch {
      return { error: "Invalid JSON format in Technical Specifications" };
    }
  }

  const categoryVal = formData.get("category") as string;
  const resolvedBundleId = resolveBundleAccessoryId(formData, categoryVal);
  if (resolvedBundleId) {
    parsedSpecs.compatibilityBundleAccessoryId = resolvedBundleId;
  } else {
    delete parsedSpecs.compatibilityBundleAccessoryId;
  }

  const raw = {
    name: formData.get("name") as string,
    slug: formData.get("slug") as string,
    description: formData.get("description") as string,
    price: Number(formData.get("price")),
    category: categoryVal,
    status: formData.get("status") as string,
    in_stock: inStockVal === "false" ? false : true,
    specs: parsedSpecs,
    [BUNDLE_COLUMN]: resolvedBundleId && UUID_REGEX.test(resolvedBundleId) ? resolvedBundleId : null,
  };
  const parsed = productSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues.map((e: {message: string}) => e.message).join(", ") };

  const supabase = await createClient();
  let { data, error } = await supabase.from("products").insert(parsed.data).select("id").single();
  if (error && isMissingBundleColumnOrTypeError(error.message)) {
    const { [BUNDLE_COLUMN]: _omit, ...withoutBundle } = parsed.data;
    void _omit;
    ({ data, error } = await supabase.from("products").insert(withoutBundle).select("id").single());
  }
  if (error) return { error: error.message };

  await logActivity({
    userId: user.id,
    section: "products",
    action: parsed.data.status === "published" ? "created and published" : "created",
    entityType: "product",
    entityId: data?.id,
    entityName: parsed.data.name,
  });

  revalidateProductPages(data?.id, parsed.data.slug);
  return { success: true, id: data?.id };
}

export async function updateProduct(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  let user;
  try {
    user = await requirePermissionAction("products.edit");
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Access denied" };
  }

  const id = formData.get("id") as string;
  if (!id) return { error: "Missing product ID" };

  const inStockVal = formData.get("in_stock");
  let parsedSpecs: Record<string, unknown> = {};
  const specsRaw = (formData.get("specs") as string)?.trim();
  if (specsRaw) {
    try {
      parsedSpecs = JSON.parse(specsRaw);
      if (typeof parsedSpecs !== "object" || parsedSpecs === null || Array.isArray(parsedSpecs)) {
        return { error: "Technical Specifications must be a JSON object (e.g. {\"inverter\":\"1kVA\"})" };
      }
    } catch {
      return { error: "Invalid JSON format in Technical Specifications" };
    }
  }

  const categoryVal = formData.get("category") as string;
  const resolvedBundleId = resolveBundleAccessoryId(formData, categoryVal);
  if (resolvedBundleId) {
    parsedSpecs.compatibilityBundleAccessoryId = resolvedBundleId;
  } else {
    delete parsedSpecs.compatibilityBundleAccessoryId;
  }

  const raw = {
    name: formData.get("name") as string,
    slug: formData.get("slug") as string,
    description: formData.get("description") as string,
    price: Number(formData.get("price")),
    category: categoryVal,
    status: formData.get("status") as string,
    in_stock: inStockVal === "false" ? false : true,
    specs: parsedSpecs,
    [BUNDLE_COLUMN]: resolvedBundleId && UUID_REGEX.test(resolvedBundleId) ? resolvedBundleId : null,
  };
  const parsed = productSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues.map((e: {message: string}) => e.message).join(", ") };

  const supabase = await createClient();
  const { data: existing } = await supabase.from("products").select("status, in_stock, name").eq("id", id).single();

  if (
    existing &&
    existing.status !== parsed.data.status &&
    !hasPermission(user.permissions, "products.publish", user.isSuperAdmin)
  ) {
    return { error: "Forbidden: changing publication status requires products.publish permission." };
  }

  if (
    existing &&
    existing.in_stock !== parsed.data.in_stock &&
    !hasPermission(user.permissions, "inventory.update", user.isSuperAdmin) &&
    !hasPermission(user.permissions, "inventory.manage", user.isSuperAdmin)
  ) {
    return { error: "Forbidden: changing product stock availability requires inventory.update permission." };
  }

  let { error } = await supabase.from("products").update(parsed.data).eq("id", id);
  if (error && isMissingBundleColumnOrTypeError(error.message)) {
    const { [BUNDLE_COLUMN]: _omit, ...withoutBundle } = parsed.data;
    void _omit;
    ({ error } = await supabase.from("products").update(withoutBundle).eq("id", id));
  }
  if (error) return { error: error.message };

  let action = "updated";
  if (existing) {
    if (existing.status !== parsed.data.status) {
      action = parsed.data.status === "published" ? "published" : "unpublished";
    } else if (existing.in_stock !== parsed.data.in_stock) {
      action = parsed.data.in_stock ? "marked in stock" : "marked out of stock";
    }
  }

  await logActivity({
    userId: user.id,
    section: "products",
    action,
    entityType: "product",
    entityId: id,
    entityName: parsed.data.name,
  });

  revalidateProductPages(id, parsed.data.slug);
  return { success: true };
}

export async function toggleProductStock(id: string, inStock: boolean): Promise<ActionResult> {
  let user;
  try {
    user = await requireAnyPermissionAction(["inventory.update", "inventory.manage"]);
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Access denied" };
  }
  const supabase = await createClient();
  const { data: prod } = await supabase.from("products").select("name, slug").eq("id", id).single();
  const prodName = prod?.name ?? "Product";

  const { error } = await supabase.from("products").update({ in_stock: inStock }).eq("id", id);
  if (error) return { error: formatInventoryDbError(error.message, error.code) };

  await logActivity({
    userId: user.id,
    section: "products",
    action: inStock ? "marked in stock" : "marked out of stock",
    entityType: "product",
    entityId: id,
    entityName: prodName,
  });

  revalidateProductPages(id, prod?.slug);
  return { success: true };
}

export async function deleteProduct(id: string): Promise<ActionResult> {
  let user;
  try {
    user = await requirePermissionAction("products.delete");
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Access denied" };
  }
  const supabase = await createClient();
  const { data: prod } = await supabase.from("products").select("name, slug").eq("id", id).single();
  const prodName = prod?.name ?? "Product";

  const { error } = await supabase.from("products").delete().eq("id", id);
  if (error) return { error: error.message };

  await logActivity({
    userId: user.id,
    section: "products",
    action: "deleted",
    entityType: "product",
    entityId: id,
    entityName: prodName,
  });

  revalidateProductPages(id, prod?.slug);
  return { success: true };
}

// ─── Product images ─────────────────────────────────────────

export async function addProductImage(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  let user;
  try {
    user = await requireAnyPermissionAction(["products.create", "products.edit"]);
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Access denied" };
  }

  const productId = formData.get("product_id") as string;
  if (!productId) return { error: "Missing product ID" };

  // Support both "files" (multiple) and "file" (single)
  const filesList = formData.getAll("files") as File[];
  const fileSingles = formData.getAll("file") as File[];
  const rawFiles = filesList.length > 0 ? filesList : fileSingles;
  const validFiles = rawFiles.filter((f) => f && typeof f === "object" && f.size > 0);

  if (validFiles.length === 0) {
    return { error: "Please select at least one valid image file." };
  }

  const supabase = await createClient();
  const { data: prod } = await supabase.from("products").select("name, slug").eq("id", productId).single();

  const isMain = formData.get("is_main") === "true";
  const baseSortOrder = Number(formData.get("sort_order") || "0");
  let uploadedCount = 0;

  for (let i = 0; i < validFiles.length; i++) {
    const file = validFiles[i];
    const uploadRes = await validateProcessAndUploadMedia({
      supabase,
      userId: user.id,
      category: "product",
      folder: `products/${productId}`,
      file,
      altText: (formData.get("alt_text") as string) || file.name,
      entityType: "product",
      entityId: productId,
    });

    if (!uploadRes.success) {
      if (uploadedCount === 0) return { error: uploadRes.error };
      break;
    }

    const { publicUrl, thumbnailUrl, mobileUrl, processed, cleanup } = uploadRes.data;

    const makeThisMain = isMain && i === 0;
    if (makeThisMain) {
      await supabase.from("product_images").update({ is_main: false }).eq("product_id", productId).eq("is_main", true);
    }

    const imgData = {
      product_id: productId,
      url: publicUrl,
      alt_text: (formData.get("alt_text") as string) || file.name,
      sort_order: baseSortOrder + i,
      is_main: makeThisMain,
      thumbnail_url: thumbnailUrl,
      mobile_url: mobileUrl,
      width: processed.width,
      height: processed.height,
      mime_type: processed.outputMimeType,
      size_bytes: processed.outputSizeBytes,
    };
    const parsed = productImageSchema.safeParse(imgData);
    if (!parsed.success) {
      await cleanup();
      if (uploadedCount === 0) return { error: parsed.error.issues.map((e: {message: string}) => e.message).join(", ") };
      break;
    }

    let { data: inserted, error: insertErr } = await supabase.from("product_images").insert(parsed.data).select("id").single();
    if (insertErr && isMissingProductImageMetaCol(insertErr.message)) {
      const {
        thumbnail_url: _t,
        mobile_url: _m,
        width: _w,
        height: _h,
        mime_type: _mt,
        size_bytes: _sb,
        ...legacyPayload
      } = parsed.data;
      void _t;
      void _m;
      void _w;
      void _h;
      void _mt;
      void _sb;
      ({ data: inserted, error: insertErr } = await supabase.from("product_images").insert(legacyPayload).select("id").single());
    }
    if (insertErr) {
      await cleanup();
      if (uploadedCount === 0) return { error: insertErr.message };
      break;
    }

    uploadedCount++;
    await logActivity({
      userId: user.id,
      section: "products",
      action: "uploaded image",
      entityType: "product_image",
      entityId: inserted?.id,
      entityName: `${prod?.name ?? "Product"} image`,
    });
  }

  revalidateProductPages(productId, prod?.slug);
  return { success: true };
}

export const uploadProductImages = addProductImage;

export async function deleteProductImage(id: string): Promise<ActionResult> {
  let user;
  try {
    user = await requirePermissionAction("products.edit");
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Access denied" };
  }
  const supabase = await createClient();
  const { data: img } = await supabase.from("product_images").select("product_id").eq("id", id).single();
  const { error } = await supabase.from("product_images").delete().eq("id", id);
  if (error) return { error: error.message };

  await logActivity({
    userId: user.id,
    section: "products",
    action: "deleted image",
    entityType: "product_image",
    entityId: id,
    entityName: "Product image",
  });

  revalidateProductPages(img?.product_id);
  return { success: true };
}

export async function setMainImage(imageId: string, productId: string): Promise<ActionResult> {
  let user;
  try {
    user = await requirePermissionAction("products.edit");
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Access denied" };
  }
  const supabase = await createClient();
  await supabase.from("product_images").update({ is_main: false }).eq("product_id", productId).eq("is_main", true);
  const { error } = await supabase.from("product_images").update({ is_main: true }).eq("id", imageId);
  if (error) return { error: error.message };

  const { data: prod } = await supabase.from("products").select("name, slug").eq("id", productId).single();

  await logActivity({
    userId: user.id,
    section: "products",
    action: "set main image",
    entityType: "product_image",
    entityId: imageId,
    entityName: `${prod?.name ?? "Product"} image`,
  });

  revalidateProductPages(productId, prod?.slug);
  return { success: true };
}

// ─── Accessories ────────────────────────────────────────────

export async function createAccessory(_prev: ActionResult, formData: FormData): Promise<ActionResult & { accessory?: Record<string, unknown> }> {
  let user;
  try {
    user = await requireAnyPermissionAction(["products.create", "products.edit"]);
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Access denied" };
  }
  const supabase = await createClient();

  let imageUrl = (formData.get("image_url") as string) || undefined;
  const imageFile = formData.get("image_file") as File | null;
  let cleanupAccUpload: (() => Promise<void>) | null = null;

  if (imageFile && imageFile.size > 0 && typeof imageFile.name === "string") {
    const uploadRes = await validateProcessAndUploadMedia({
      supabase,
      userId: user.id,
      category: "accessory",
      folder: "accessories",
      file: imageFile,
      entityType: "accessory",
    });
    if (!uploadRes.success) {
      return { error: uploadRes.error };
    }
    imageUrl = uploadRes.data.publicUrl;
    cleanupAccUpload = uploadRes.data.cleanup;
  }

  const raw = {
    name: formData.get("name") as string,
    description: (formData.get("description") as string) || undefined,
    price: Number(formData.get("price")),
    image_url: imageUrl,
    status: (formData.get("status") as string) || "published",
  };
  const parsed = accessorySchema.safeParse(raw);
  if (!parsed.success) {
    if (cleanupAccUpload) await cleanupAccUpload();
    return { error: parsed.error.issues.map((e: {message: string}) => e.message).join(", ") };
  }

  const { data, error } = await supabase.from("accessories").insert(parsed.data).select("*").single();
  if (error) {
    if (cleanupAccUpload) await cleanupAccUpload();
    return { error: error.message };
  }

  const attachToProductId = formData.get("attach_to_product_id") as string | null;
  if (attachToProductId) {
    await supabase.from("product_accessories").insert({ product_id: attachToProductId, accessory_id: data.id });
  }

  await logActivity({
    userId: user.id,
    section: "products",
    action: parsed.data.status === "published" ? "created and published" : "created",
    entityType: "accessory",
    entityId: data?.id,
    entityName: parsed.data.name,
  });

  revalidateProductPages(attachToProductId || undefined);
  return { success: true, accessory: data };
}

export async function updateAccessory(_prev: ActionResult, formData: FormData): Promise<ActionResult & { accessory?: Record<string, unknown> }> {
  let user;
  try {
    user = await requirePermissionAction("products.edit");
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Access denied" };
  }
  const id = formData.get("id") as string;
  const supabase = await createClient();

  let imageUrl = (formData.get("image_url") as string) || undefined;
  const imageFile = formData.get("image_file") as File | null;
  let cleanupAccUpload: (() => Promise<void>) | null = null;

  if (imageFile && imageFile.size > 0 && typeof imageFile.name === "string") {
    const uploadRes = await validateProcessAndUploadMedia({
      supabase,
      userId: user.id,
      category: "accessory",
      folder: "accessories",
      file: imageFile,
      entityType: "accessory",
      entityId: id,
    });
    if (!uploadRes.success) {
      return { error: uploadRes.error };
    }
    imageUrl = uploadRes.data.publicUrl;
    cleanupAccUpload = uploadRes.data.cleanup;
  }

  const raw = {
    name: formData.get("name") as string,
    description: (formData.get("description") as string) || undefined,
    price: Number(formData.get("price")),
    image_url: imageUrl,
    status: (formData.get("status") as string) || "published",
  };
  const parsed = accessorySchema.safeParse(raw);
  if (!parsed.success) {
    if (cleanupAccUpload) await cleanupAccUpload();
    return { error: parsed.error.issues.map((e: {message: string}) => e.message).join(", ") };
  }

  const { data, error } = await supabase.from("accessories").update(parsed.data).eq("id", id).select("*").single();
  if (error) {
    if (cleanupAccUpload) await cleanupAccUpload();
    return { error: error.message };
  }

  await logActivity({
    userId: user.id,
    section: "products",
    action: parsed.data.status === "published" ? "published" : "updated",
    entityType: "accessory",
    entityId: id,
    entityName: parsed.data.name,
  });

  revalidateProductPages();
  return { success: true, accessory: data };
}

export async function deleteAccessory(id: string): Promise<ActionResult> {
  let user;
  try {
    user = await requirePermissionAction("products.delete");
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Access denied" };
  }
  const supabase = await createClient();
  const { data: acc } = await supabase.from("accessories").select("name").eq("id", id).single();
  const accName = acc?.name ?? "Accessory";

  const { error } = await supabase.from("accessories").delete().eq("id", id);
  if (error) return { error: error.message };

  await logActivity({
    userId: user.id,
    section: "products",
    action: "deleted",
    entityType: "accessory",
    entityId: id,
    entityName: accName,
  });

  revalidateProductPages();
  return { success: true };
}

export async function attachAccessory(productId: string, accessoryId: string): Promise<ActionResult> {
  let user;
  try {
    user = await requirePermissionAction("products.edit");
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Access denied" };
  }
  const supabase = await createClient();
  const { error } = await supabase.from("product_accessories").insert({ product_id: productId, accessory_id: accessoryId });
  if (error) return { error: error.message };

  const { data: acc } = await supabase.from("accessories").select("name").eq("id", accessoryId).single();
  const { data: prod } = await supabase.from("products").select("name, slug").eq("id", productId).single();

  await logActivity({
    userId: user.id,
    section: "products",
    action: "attached accessory",
    entityType: "accessory",
    entityId: accessoryId,
    entityName: `${acc?.name ?? "Accessory"} to ${prod?.name ?? "Product"}`,
  });

  revalidateProductPages(productId, prod?.slug);
  return { success: true };
}

export async function detachAccessory(productId: string, accessoryId: string): Promise<ActionResult> {
  let user;
  try {
    user = await requirePermissionAction("products.edit");
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Access denied" };
  }
  const supabase = await createClient();
  const { error } = await supabase.from("product_accessories").delete().eq("product_id", productId).eq("accessory_id", accessoryId);
  if (error) return { error: error.message };

  const { data: acc } = await supabase.from("accessories").select("name").eq("id", accessoryId).single();
  const { data: prod } = await supabase.from("products").select("name, slug").eq("id", productId).single();

  await logActivity({
    userId: user.id,
    section: "products",
    action: "detached accessory",
    entityType: "accessory",
    entityId: accessoryId,
    entityName: `${acc?.name ?? "Accessory"} from ${prod?.name ?? "Product"}`,
  });

  revalidateProductPages(productId, prod?.slug);
  return { success: true };
}
