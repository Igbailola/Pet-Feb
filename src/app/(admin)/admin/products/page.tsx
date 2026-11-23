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

  return (
    <ProductsList
      products={products ?? []}
      accessories={accessories ?? []}
      canCreate={hasPermission(viewer.permissions, "products.create", viewer.isSuperAdmin)}
      canEdit={hasPermission(viewer.permissions, "products.edit", viewer.isSuperAdmin)}
      canDelete={hasPermission(viewer.permissions, "products.delete", viewer.isSuperAdmin)}
      canUpdateStock={hasAnyPermission(
        viewer.permissions,
        ["inventory.update", "inventory.manage", "products.edit"],
        viewer.isSuperAdmin
      )}
    />
  );
}
