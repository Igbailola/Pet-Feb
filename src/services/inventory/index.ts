export type PublicStockStatus = "in_stock" | "few_left" | "out_of_stock";

export type InventoryItemType = "product" | "accessory";

export type InventoryMovementType =
  | "initial_stock_count"
  | "manual_adjustment"
  | "restock"
  | "order_payment_deduction"
  | "buy_small_dispatch_deduction"
  | "authorized_reversal";

export const DEFAULT_LOW_STOCK_THRESHOLD = 3;

export const PUBLIC_STOCK_STATUS_META: Record<
  PublicStockStatus,
  { label: string; tone: "green" | "warning" | "red" }
> = {
  in_stock: { label: "In Stock", tone: "green" },
  few_left: { label: "Few Left", tone: "warning" },
  out_of_stock: { label: "Out of Stock", tone: "red" },
};

/**
 * Resolves the 3-state public stock status without exposing numeric quantities.
 * Unverified legacy items preserve their existing boolean `in_stock` flag rather
 * than being forced out of stock before physical stock reconciliation.
 */
export function resolvePublicStockStatus(input: {
  in_stock?: boolean | null;
  stock_status?: string | null;
  stock_is_verified?: boolean | null;
  stock_quantity?: number | null;
  low_stock_threshold?: number | null;
}): PublicStockStatus {
  if (
    input.stock_status === "in_stock" ||
    input.stock_status === "few_left" ||
    input.stock_status === "out_of_stock"
  ) {
    return input.stock_status;
  }

  if (input.stock_is_verified) {
    const qty = typeof input.stock_quantity === "number" ? input.stock_quantity : 0;
    const threshold =
      typeof input.low_stock_threshold === "number" && input.low_stock_threshold >= 0
        ? input.low_stock_threshold
        : DEFAULT_LOW_STOCK_THRESHOLD;
    if (qty <= 0) return "out_of_stock";
    if (qty <= threshold) return "few_left";
    return "in_stock";
  }

  return input.in_stock === false ? "out_of_stock" : "in_stock";
}
