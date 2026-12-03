import { requireAnyPermission } from "@/lib/require-section";
import { hasAnyPermission, hasPermission } from "@/lib/rbac";
import { getAdminInventoryOverview } from "@/lib/inventory-queries";
import { createClient } from "@/lib/supabase/server";
import {
  InventoryManager,
  type CatalogInventoryItem,
} from "@/components/admin/inventory/inventory-manager";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Inventory Management - Pet-Feb Solar Admin",
};

const ITEM_QUERY_LIMIT = 500;
const MOVEMENT_QUERY_LIMIT = 150;

export default async function AdminInventoryPage() {
  const viewer = await requireAnyPermission([
    "inventory.view",
    "inventory.update",
    "inventory.manage",
  ]);

  const overview = await getAdminInventoryOverview({
    itemLimit: ITEM_QUERY_LIMIT,
    movementLimit: MOVEMENT_QUERY_LIMIT,
  });

  let catalogItems: CatalogInventoryItem[] = [];
  if (overview.schemaPending) {
    const supabase = await createClient();
    const [productsRes, accessoriesRes] = await Promise.all([
      supabase
        .from("products")
        .select("id, name, slug, category, status, in_stock, price, updated_at, product_images(url, is_main)")
        .order("name", { ascending: true })
        .limit(ITEM_QUERY_LIMIT),
      supabase
        .from("accessories")
        .select("id, name, status, price, image_url")
        .order("name", { ascending: true })
        .limit(ITEM_QUERY_LIMIT),
    ]);

    const productRows: CatalogInventoryItem[] = (productsRes.data ?? []).map((p) => {
      const imgs = Array.isArray(p.product_images) ? p.product_images : [];
      const mainImg = imgs.find((img: { is_main?: boolean }) => img.is_main) ?? imgs[0];
      return {
        id: p.id,
        itemType: "product",
        name: p.name ?? "Untitled Product",
        slug: p.slug ?? null,
        category: p.category ?? "Solar Product",
        status: p.status ?? "draft",
        inStock: p.in_stock !== false,
        price: typeof p.price === "number" ? p.price : Number(p.price ?? 0),
        imageUrl: (mainImg as { url?: string } | undefined)?.url ?? null,
        updatedAt: p.updated_at ?? null,
      };
    });

    const accessoryRows: CatalogInventoryItem[] = (accessoriesRes.data ?? []).map((a) => ({
      id: a.id,
      itemType: "accessory",
      name: a.name ?? "Untitled Accessory",
      slug: null,
      category: "Accessory",
      status: a.status ?? "published",
      inStock: a.status !== "out_of_stock",
      price: typeof a.price === "number" ? a.price : Number(a.price ?? 0),
      imageUrl: a.image_url ?? null,
      updatedAt: null,
    }));

    catalogItems = [...productRows, ...accessoryRows];
  }

  const canAdjustStock = hasAnyPermission(
    viewer.permissions,
    ["inventory.update", "inventory.manage"],
    viewer.isSuperAdmin
  );
  const canManageThresholds = hasPermission(
    viewer.permissions,
    "inventory.manage",
    viewer.isSuperAdmin
  );

  return (
    <InventoryManager
      overview={overview}
      catalogItems={catalogItems}
      canAdjustStock={canAdjustStock}
      canManageThresholds={canManageThresholds}
      itemQueryLimit={ITEM_QUERY_LIMIT}
      movementQueryLimit={MOVEMENT_QUERY_LIMIT}
    />
  );
}
