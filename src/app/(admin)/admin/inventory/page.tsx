import { requireAnyPermission } from "@/lib/require-section";
import { hasAnyPermission, hasPermission } from "@/lib/rbac";
import { getAdminInventoryOverview } from "@/lib/inventory-queries";
import { InventoryManager } from "@/components/admin/inventory/inventory-manager";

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
      canAdjustStock={canAdjustStock}
      canManageThresholds={canManageThresholds}
      itemQueryLimit={ITEM_QUERY_LIMIT}
      movementQueryLimit={MOVEMENT_QUERY_LIMIT}
    />
  );
}
