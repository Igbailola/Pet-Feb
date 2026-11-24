import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/session";
import { hasAnyPermission, type StaffPermission } from "@/lib/rbac";
import { logActivity } from "@/lib/activity-log";
import { productImageSchema } from "@/schemas/content";
import {
  MEDIA_CATEGORY_LIMITS,
  validateClientImageSelection,
  type MediaUploadCategory,
} from "@/services/media/formats";
import { validateProcessAndUploadMedia } from "@/services/media/storage-upload";

const UUID_REGEX =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

const CATEGORY_PERMISSION_MAP: Record<
  Exclude<MediaUploadCategory, "banner_desktop" | "banner_mobile">,
  { perms: StaffPermission[]; folder: string }
> = {
  product: { perms: ["products.create", "products.edit"], folder: "products" },
  accessory: { perms: ["products.create", "products.edit"], folder: "accessories" },
  blog: { perms: ["blog.create", "blog.edit"], folder: "blog" },
  testimonial: {
    perms: ["testimonials.create", "testimonials.edit"],
    folder: "testimonials",
  },
  project: {
    perms: ["projects.create", "projects.edit", "projects.publish"],
    folder: "cms/projects",
  },
  training: { perms: ["training.manage"], folder: "cms/training" },
  cms: { perms: ["cms.edit", "cms.publish"], folder: "cms" },
};

function isMissingProductImageMetaColumnError(message?: string | null): boolean {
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

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json(
        { error: "Staff authentication required." },
        { status: 401 }
      );
    }

    const formData = await request.formData().catch(() => null);
    if (!formData) {
      return NextResponse.json(
        { error: "Invalid multipart upload request." },
        { status: 400 }
      );
    }

    const rawCategory = String(formData.get("category") ?? "").trim();
    if (
      rawCategory === "banner_desktop" ||
      rawCategory === "banner_mobile" ||
      !(rawCategory in CATEGORY_PERMISSION_MAP)
    ) {
      return NextResponse.json(
        { error: "Unsupported media upload category." },
        { status: 400 }
      );
    }

    const category = rawCategory as Exclude<
      MediaUploadCategory,
      "banner_desktop" | "banner_mobile"
    >;
    const cfg = CATEGORY_PERMISSION_MAP[category];

    if (!hasAnyPermission(user.permissions, cfg.perms, user.isSuperAdmin)) {
      return NextResponse.json(
        { error: `Forbidden: missing required permission (${cfg.perms.join(" or ")}).` },
        { status: 403 }
      );
    }

    const file = formData.get("file") as File | null;
    if (!file || typeof file.arrayBuffer !== "function") {
      return NextResponse.json({ error: "No image file provided." }, { status: 400 });
    }

    const categoryLimits = MEDIA_CATEGORY_LIMITS[category];
    const maxAllowedBytes = Math.max(categoryLimits.maxRawBytes, categoryLimits.maxGifBytes);
    if (file.size > maxAllowedBytes) {
      return NextResponse.json(
        { error: `File exceeds the maximum ${Math.round(maxAllowedBytes / (1024 * 1024))} MB upload limit.` },
        { status: 413 }
      );
    }

    const preCheck = validateClientImageSelection(file, category);
    if (!preCheck.valid) {
      return NextResponse.json({ error: preCheck.error }, { status: 400 });
    }

    const entityId = String(formData.get("entityId") ?? "").trim() || null;
    const altText = String(formData.get("altText") ?? "").trim() || null;
    const sortOrder = Number(formData.get("sortOrder") ?? "0") || 0;
    const isMain = String(formData.get("isMain") ?? "") === "true";

    if (category === "product" && (!entityId || !UUID_REGEX.test(entityId))) {
      return NextResponse.json(
        { error: "Valid product ID (entityId) is required for product image uploads." },
        { status: 400 }
      );
    }

    const folder =
      category === "product" && entityId ? `products/${entityId}` : cfg.folder;

    const supabase = await createClient();

    if (category === "product" && entityId) {
      const { data: prodExists, error: prodLookupErr } = await supabase
        .from("products")
        .select("id")
        .eq("id", entityId)
        .maybeSingle();
      if (prodLookupErr || !prodExists) {
        return NextResponse.json(
          { error: prodLookupErr?.message || "Product not found or not accessible." },
          { status: 404 }
        );
      }
    }

    const uploadRes = await validateProcessAndUploadMedia({
      supabase,
      userId: user.id,
      category,
      folder,
      file,
      altText,
      entityType: category,
      entityId,
    });

    if (!uploadRes.success) {
      return NextResponse.json({ error: uploadRes.error }, { status: 400 });
    }

    const {
      storagePath,
      publicUrl,
      thumbnailUrl,
      mobileUrl,
      processed,
      cleanup,
    } = uploadRes.data;

    let imageId: string | undefined;

    if (category === "product" && entityId) {
      if (isMain) {
        await supabase
          .from("product_images")
          .update({ is_main: false })
          .eq("product_id", entityId)
          .eq("is_main", true);
      }

      const fullPayload = {
        product_id: entityId,
        url: publicUrl,
        alt_text: altText || file.name,
        sort_order: sortOrder,
        is_main: isMain,
        thumbnail_url: thumbnailUrl,
        mobile_url: mobileUrl,
        width: processed.width,
        height: processed.height,
        mime_type: processed.outputMimeType,
        size_bytes: processed.outputSizeBytes,
      };

      const parsed = productImageSchema.safeParse(fullPayload);
      if (!parsed.success) {
        await cleanup();
        return NextResponse.json(
          { error: parsed.error.issues.map((e) => e.message).join(", ") },
          { status: 400 }
        );
      }

      let { data: inserted, error: insertErr } = await supabase
        .from("product_images")
        .insert(parsed.data)
        .select("id")
        .single();

      if (insertErr && isMissingProductImageMetaColumnError(insertErr.message)) {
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
        ({ data: inserted, error: insertErr } = await supabase
          .from("product_images")
          .insert(legacyPayload)
          .select("id")
          .single());
      }

      if (insertErr) {
        await cleanup();
        return NextResponse.json({ error: insertErr.message }, { status: 400 });
      }

      imageId = inserted?.id;

      await logActivity({
        userId: user.id,
        section: "products",
        action: "uploaded image",
        entityType: "product_image",
        entityId: imageId,
        entityName: altText || file.name || "Product image",
      });

      revalidatePath("/shop");
      revalidatePath(`/admin/products/${entityId}`);
      revalidatePath("/admin/products");
    }

    return NextResponse.json({
      success: true,
      url: publicUrl,
      thumbnailUrl,
      mobileUrl,
      storagePath,
      imageId,
      width: processed.width,
      height: processed.height,
      mimeType: processed.outputMimeType,
      sizeBytes: processed.outputSizeBytes,
      originalFormat: processed.originalFormat,
      outputFormat: processed.outputFormat,
      wasConverted: processed.wasConverted,
      wasOptimised: processed.wasOptimised,
      orientationNormalized: processed.orientationNormalized,
      isAnimated: processed.isAnimated,
    });
  } catch (err: unknown) {
    console.error("[media/upload] Unexpected error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unexpected media upload error." },
      { status: 500 }
    );
  }
}
