import { requireSection } from "@/lib/require-section";
import { hasAnyPermission, hasPermission } from "@/lib/rbac";
import { createClient } from "@/lib/supabase/server";
import { ProductsList } from "@/components/admin/products-list";

export default async function ProductsPage() {
  const viewer = await requireSection("products");
  const supabase = await createClient();

  const { data: products } = await supabase
    .from("products")
    .select("*, product_images(id, url, alt_text, sort_order, is_main)")
    .order("created_at", { ascending: false });

  const { data: accessories } = await supabase
    .from("accessories")
    .select("*")
    .order("name");

  const canViewInventory = hasAnyPermission(
    viewer.permissions,
    ["inventory.view", "inventory.update", "inventory.manage"],
    viewer.isSuperAdmin
  );

  // Gracefully read verified product IDs from M15 inventory_items only when viewer has inventory access
  let verifiedProductIds: string[] = [];
  if (canViewInventory) {
    const { data: invRows, error: invErr } = await supabase
      .from("inventory_items")
      .select("item_id, stock_is_verified")
      .eq("item_type", "product")
      .eq("stock_is_verified", true);
    if (!invErr && Array.isArray(invRows)) {
      verifiedProductIds = invRows.map((r: { item_id: string }) => r.item_id);
    }
  }

  return (
    <ProductsList
      products={products ?? []}
      accessories={accessories ?? []}
      verifiedProductIds={verifiedProductIds}
      canCreate={hasPermission(viewer.permissions, "products.create", viewer.isSuperAdmin)}
      canEdit={hasPermission(viewer.permissions, "products.edit", viewer.isSuperAdmin)}
      canDelete={hasPermission(viewer.permissions, "products.delete", viewer.isSuperAdmin)}
      canViewInventory={canViewInventory}
      canUpdateStock={hasAnyPermission(
        viewer.permissions,
        ["inventory.update", "inventory.manage"],
        viewer.isSuperAdmin
      )}
    />
  );
}
