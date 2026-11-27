"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  requireAnyPermissionAction,
  requirePermissionAction,
} from "@/lib/require-section";
import {
  executeAdjustInventoryStock,
  executeRecordInitialStockCount,
  executeUpdateGlobalInventorySettings,
  executeUpdateItemLowStockThreshold,
  getItemInventoryMovements,
  writeSupplementaryInventoryActivity,
  type InventoryActionDeps,
  type InventoryActionResult,
  type InventoryMovementRecord,
  type InventorySettingsRecord,
  type ItemInventoryMovementsResult,
  type ManualInventoryMovementType,
} from "@/lib/inventory-queries";
import type { InventoryItemType } from "@/services/inventory";

function revalidateInventoryPaths(
  productSlug?: string | null,
  productId?: string | null
) {
  revalidatePath("/admin/inventory");
  revalidatePath("/admin/products");
  if (productId) {
    revalidatePath(`/admin/products/${productId}`);
  }
  revalidatePath("/admin");
  revalidatePath("/shop");
  if (productSlug) {
    revalidatePath(`/shop/${productSlug}`);
  }
}

const serverActionDeps: InventoryActionDeps = {
  requireInventoryWrite: async () => {
    const user = await requireAnyPermissionAction([
      "inventory.update",
      "inventory.manage",
    ]);
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      department: user.department,
    };
  },
  requireInventoryManage: async () => {
    const user = await requirePermissionAction("inventory.manage");
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      department: user.department,
    };
  },
  getClient: () => createClient(),
  writeSupplementaryActivity: writeSupplementaryInventoryActivity,
  revalidate: revalidateInventoryPaths,
};

export async function recordInitialStockCountAction(input: {
  itemType: InventoryItemType;
  itemId: string;
  countedQuantity: number;
  reason: string;
  referenceId?: string | null;
}): Promise<InventoryActionResult<InventoryMovementRecord>> {
  return executeRecordInitialStockCount(input, serverActionDeps);
}

export async function adjustInventoryStockAction(input: {
  itemType: InventoryItemType;
  itemId: string;
  movementType: ManualInventoryMovementType;
  quantity: number;
  reason: string;
  referenceType?: string | null;
  referenceId?: string | null;
}): Promise<InventoryActionResult<InventoryMovementRecord>> {
  return executeAdjustInventoryStock(input, serverActionDeps);
}

export async function updateItemLowStockThresholdAction(input: {
  itemType: InventoryItemType;
  itemId: string;
  lowStockThreshold: number;
}): Promise<
  InventoryActionResult<{
    itemType: InventoryItemType;
    itemId: string;
    lowStockThreshold: number;
  }>
> {
  return executeUpdateItemLowStockThreshold(input, serverActionDeps);
}

export async function updateGlobalInventorySettingsAction(input: {
  defaultLowStockThreshold: number;
  reservationWindowMinutes?: number;
}): Promise<InventoryActionResult<InventorySettingsRecord>> {
  return executeUpdateGlobalInventorySettings(input, serverActionDeps);
}

export async function fetchItemInventoryMovementsAction(input: {
  itemType: InventoryItemType;
  itemId: string;
  limit?: number;
  offset?: number;
}): Promise<{ data?: ItemInventoryMovementsResult; error?: string }> {
  try {
    await requireAnyPermissionAction([
      "inventory.view",
      "inventory.update",
      "inventory.manage",
    ]);
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Forbidden" };
  }

  try {
    const data = await getItemInventoryMovements(input.itemType, input.itemId, {
      limit: input.limit,
      offset: input.offset,
    });
    return { data };
  } catch (err: unknown) {
    return {
      error:
        err instanceof Error
          ? err.message
          : "Unable to load inventory movement history.",
    };
  }
}
