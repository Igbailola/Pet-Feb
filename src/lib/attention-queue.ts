import { createClient } from "@/lib/supabase/server";
import type { SessionUser } from "@/lib/session";
import { hasAnyPermission, hasPermission } from "@/lib/rbac";

export type AttentionTask = {
  id: string;
  type:
    | "verification_pending"
    | "product_out_of_stock"
    | "product_draft"
    | "product_missing_image"
    | "blog_draft"
    | "blog_missing_cover"
    | "testimonial_hidden";
  title: string;
  tag: string;
  tagColor: "red" | "amber" | "gray" | "green" | "blue";
  description: string;
  href: string;
  actionLabel: string;
};

export async function getAttentionQueue(user: SessionUser): Promise<AttentionTask[]> {
  if (!user.isSuperAdmin && user.sections.length === 0 && user.permissions.length === 0) return [];

  const supabase = await createClient();
  const tasks: AttentionTask[] = [];

  // 1. Pending Verifications
  if (
    user.isSuperAdmin ||
    user.sections.includes("verifications") ||
    hasAnyPermission(user.permissions, ["verifications.view", "verifications.review"], user.isSuperAdmin)
  ) {
    try {
      const { data: verifs } = await supabase
        .from("verification_submissions")
        .select("id, submitted_at, profiles:user_id(full_name)")
        .eq("decision", "pending")
        .order("submitted_at", { ascending: true })
        .limit(10);

      for (const v of verifs ?? []) {
        const prof = Array.isArray(v.profiles) ? v.profiles[0] : v.profiles;
        const refCode = `PET-BSV-2026-${v.id.slice(0, 6).toUpperCase()}`;
        const clientName = prof?.full_name?.trim() || `Applicant ${refCode}`;
        tasks.push({
          id: `verif-pending-${v.id}`,
          type: "verification_pending",
          title: `Verification: ${clientName}`,
          tag: "Pending Review",
          tagColor: "amber",
          description: `Identity verification ${refCode} awaiting review for Buy Small eligibility.`,
          href: `/admin/verifications/${v.id}`,
          actionLabel: "Review",
        });
      }
    } catch (e) {
      console.error("Error fetching verification attention items:", e);
    }
  }

  // 2. Products & Inventory Attention (strictly separated)
  const canEditProducts = hasPermission(user.permissions, "products.edit", user.isSuperAdmin);
  const canViewInventory = hasAnyPermission(
    user.permissions,
    ["inventory.view", "inventory.update", "inventory.manage"],
    user.isSuperAdmin
  );
  const hasProductsOrInventory =
    canViewInventory ||
    canEditProducts ||
    user.sections.includes("products") ||
    hasAnyPermission(
      user.permissions,
      ["products.view", "products.create", "products.publish", "products.delete"],
      user.isSuperAdmin
    );

  if (hasProductsOrInventory) {
    try {
      const [{ data: prods }, accRes, invRes] = await Promise.all([
        supabase
          .from("products")
          .select("id, name, status, in_stock, product_images(id, is_main)")
          .limit(50),
        canViewInventory
          ? supabase.from("accessories").select("id, name, status").limit(50)
          : Promise.resolve({ data: null, error: null }),
        canViewInventory
          ? supabase
              .from("inventory_items")
              .select("item_type, item_id, stock_quantity, low_stock_threshold, stock_is_verified")
              .limit(100)
          : Promise.resolve({ data: null, error: null }),
      ]);

      const accs = accRes.data;
      const invRows = invRes.data;
      const invErr = invRes.error;

      const invMap = new Map<
        string,
        { stock_quantity: number | null; low_stock_threshold: number; stock_is_verified: boolean }
      >();
      if (canViewInventory && !invErr && Array.isArray(invRows)) {
        for (const r of invRows as Array<{
          item_type: string;
          item_id: string;
          stock_quantity: number | null;
          low_stock_threshold: number;
          stock_is_verified: boolean;
        }>) {
          invMap.set(`${r.item_type}:${r.item_id}`, r);
        }
      }

      for (const p of prods ?? []) {
        const isDraft = p.status === "draft";
        const isPublished = p.status === "published";
        const images = (p.product_images as { id: string; is_main: boolean }[]) ?? [];
        const hasMainImage = images.some((img) => img.is_main);

        if (canViewInventory) {
          const inv = invMap.get(`product:${p.id}`);
          const isOut = inv?.stock_is_verified
            ? (inv.stock_quantity ?? 0) <= 0
            : p.in_stock === false;
          const isFewLeft = Boolean(
            inv?.stock_is_verified &&
              (inv.stock_quantity ?? 0) > 0 &&
              (inv.stock_quantity ?? 0) <= inv.low_stock_threshold
          );
          const isUnverified = Boolean(!invErr && inv && !inv.stock_is_verified);

          if (isPublished && isOut) {
            tasks.push({
              id: `prod-oos-${p.id}`,
              type: "product_out_of_stock",
              title: p.name,
              tag: "Out of Stock",
              tagColor: "red",
              description: "Published product is currently out of stock.",
              href: "/admin/inventory",
              actionLabel: "Inventory",
            });
          } else if (isPublished && isFewLeft) {
            tasks.push({
              id: `prod-low-${p.id}`,
              type: "product_out_of_stock",
              title: p.name,
              tag: "Few Left",
              tagColor: "amber",
              description: "Verified product stock is at or below its low-stock threshold.",
              href: "/admin/inventory",
              actionLabel: "Inventory",
            });
          } else if (isPublished && isUnverified) {
            tasks.push({
              id: `prod-unv-${p.id}`,
              type: "product_out_of_stock",
              title: p.name,
              tag: "Unverified Stock",
              tagColor: "gray",
              description: "Legacy product awaits initial physical stock count.",
              href: "/admin/inventory",
              actionLabel: "Record Count",
            });
          }
        }

        // Draft & missing image alerts only link to product editor when staff can edit products
        if (isDraft && canEditProducts) {
          tasks.push({
            id: `prod-draft-${p.id}`,
            type: "product_draft",
            title: p.name,
            tag: "Draft Product",
            tagColor: "gray",
            description: "Product is in draft status awaiting review and publishing.",
            href: `/admin/products/${p.id}`,
            actionLabel: "Open",
          });
        }

        if (isPublished && !hasMainImage && canEditProducts) {
          tasks.push({
            id: `prod-no-img-${p.id}`,
            type: "product_missing_image",
            title: p.name,
            tag: "Missing Image",
            tagColor: "amber",
            description: "Published product has no primary image configured.",
            href: `/admin/products/${p.id}`,
            actionLabel: "Open",
          });
        }
      }

      if (canViewInventory && !invErr) {
        for (const a of accs ?? []) {
          if (a.status !== "published") continue;
          const inv = invMap.get(`accessory:${a.id}`);
          if (!inv) continue;
          if (inv.stock_is_verified && (inv.stock_quantity ?? 0) <= 0) {
            tasks.push({
              id: `acc-oos-${a.id}`,
              type: "product_out_of_stock",
              title: `${a.name} (Accessory)`,
              tag: "Out of Stock",
              tagColor: "red",
              description: "Accessory is currently out of stock.",
              href: "/admin/inventory",
              actionLabel: "Inventory",
            });
          } else if (
            inv.stock_is_verified &&
            (inv.stock_quantity ?? 0) > 0 &&
            (inv.stock_quantity ?? 0) <= inv.low_stock_threshold
          ) {
            tasks.push({
              id: `acc-low-${a.id}`,
              type: "product_out_of_stock",
              title: `${a.name} (Accessory)`,
              tag: "Few Left",
              tagColor: "amber",
              description: "Accessory stock is at or below its low-stock threshold.",
              href: "/admin/inventory",
              actionLabel: "Inventory",
            });
          } else if (!inv.stock_is_verified) {
            tasks.push({
              id: `acc-unv-${a.id}`,
              type: "product_out_of_stock",
              title: `${a.name} (Accessory)`,
              tag: "Unverified Stock",
              tagColor: "gray",
              description: "Accessory awaits initial physical stock count.",
              href: "/admin/inventory",
              actionLabel: "Record Count",
            });
          }
        }
      }
    } catch (e) {
      console.error("Error fetching product attention items:", e);
    }
  }

  // 3. Blog Attention
  if (
    user.isSuperAdmin ||
    user.sections.includes("blog") ||
    hasAnyPermission(user.permissions, ["blog.view"], user.isSuperAdmin)
  ) {
    try {
      const { data: posts } = await supabase
        .from("blog_posts")
        .select("id, title, status, cover_image")
        .limit(50);

      for (const b of posts ?? []) {
        if (b.status === "draft") {
          tasks.push({
            id: `blog-draft-${b.id}`,
            type: "blog_draft",
            title: b.title,
            tag: "Draft Post",
            tagColor: "gray",
            description: "Blog article is in draft awaiting publication.",
            href: `/admin/blog/${b.id}`,
            actionLabel: "Open",
          });
        }
        if (b.status === "published" && !b.cover_image) {
          tasks.push({
            id: `blog-no-cover-${b.id}`,
            type: "blog_missing_cover",
            title: b.title,
            tag: "Missing Cover",
            tagColor: "amber",
            description: "Published blog article has no cover image.",
            href: `/admin/blog/${b.id}`,
            actionLabel: "Open",
          });
        }
      }
    } catch (e) {
      console.error("Error fetching blog attention items:", e);
    }
  }

  // 4. Testimonials Attention
  if (
    user.isSuperAdmin ||
    user.sections.includes("testimonials") ||
    hasAnyPermission(user.permissions, ["testimonials.view"], user.isSuperAdmin)
  ) {
    try {
      const { data: tests } = await supabase
        .from("testimonials")
        .select("id, author_name, status")
        .eq("status", "hidden")
        .limit(20);

      for (const t of tests ?? []) {
        tasks.push({
          id: `test-hidden-${t.id}`,
          type: "testimonial_hidden",
          title: `Testimonial by ${t.author_name}`,
          tag: "Hidden",
          tagColor: "amber",
          description: "Testimonial is currently hidden from public display.",
          href: `/admin/testimonials/${t.id}`,
          actionLabel: "Open",
        });
      }
    } catch (e) {
      console.error("Error fetching testimonial attention items:", e);
    }
  }

  return tasks;
}
