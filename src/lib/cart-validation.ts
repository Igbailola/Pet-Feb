import { z } from "zod";
import type { PublicStockStatus } from "@/services/inventory";

export const MIN_CART_QUANTITY = 1;
export const MAX_CART_QUANTITY = 10;
export const MAX_CART_REVALIDATE_IDS = 50;

export const BULK_ORDER_WHATSAPP_URL =
  "https://wa.me/2348135854054?text=" +
  encodeURIComponent(
    "Hello Pet-Feb Solar Sales Team, I would like to request a bulk order quote for more than 10 units."
  );

export interface SanitizedCartItem {
  id: string;
  name: string;
  slug: string;
  price: number;
  quantity: number;
  imageUrl?: string | null;
  category?: string;
  specsSummary?: string;
}

export const cartProductIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .refine((id) => !id.startsWith("bos-"), "Unapproved accessory item.");

/**
 * Converts a Naira monetary value to integer kobo (2 decimal places).
 */
export function toKobo(amount: number): number {
  return Math.round(amount * 100);
}

/**
 * Compares two Naira monetary values accurately to two decimal places using integer kobo.
 */
export function arePricesEqualInKobo(a: number, b: number): boolean {
  if (
    typeof a !== "number" ||
    typeof b !== "number" ||
    !Number.isFinite(a) ||
    !Number.isFinite(b)
  ) {
    return false;
  }
  return toKobo(a) === toKobo(b);
}

/**
 * Parses and clamps a quantity to a positive integer between 1 and MAX_CART_QUANTITY (10).
 * Returns null for zero, negative, decimal, NaN, or non-numeric inputs.
 */
export function sanitizeCartQuantity(raw: unknown): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw) || !Number.isInteger(raw)) {
    return null;
  }
  if (raw < MIN_CART_QUANTITY) return null;
  return Math.min(raw, MAX_CART_QUANTITY);
}

/**
 * Validates and normalizes a single incoming cart item payload (used by both
 * in-memory CartContext.addItem() and localStorage sanitization).
 * Rejects malformed IDs, bos-* upsells, kit-* synthetic IDs on add, blank names/slugs,
 * negative/non-finite prices, and invalid quantities.
 */
export function sanitizeSingleCartItemInput(
  rawItem: unknown,
  rawQuantity: unknown = 1,
  options?: { allowLegacyProjectKitId?: boolean }
): SanitizedCartItem | null {
  if (!rawItem || typeof rawItem !== "object") return null;
  const obj = rawItem as Record<string, unknown>;

  const idRes = cartProductIdSchema.safeParse(obj.id);
  if (!idRes.success) return null;
  const id = idRes.data;

  if (!options?.allowLegacyProjectKitId && id.startsWith("kit-")) {
    return null;
  }

  const name = typeof obj.name === "string" ? obj.name.trim() : "";
  const slug = typeof obj.slug === "string" ? obj.slug.trim() : "";
  if (!name || !slug) return null;

  if (
    typeof obj.price !== "number" ||
    !Number.isFinite(obj.price) ||
    obj.price < 0
  ) {
    return null;
  }

  const qty = sanitizeCartQuantity(rawQuantity);
  if (qty === null) return null;

  const trimmedImage =
    typeof obj.imageUrl === "string" ? obj.imageUrl.trim() : "";
  const trimmedCategory =
    typeof obj.category === "string" ? obj.category.trim() : "";
  const trimmedSpecs =
    typeof obj.specsSummary === "string" ? obj.specsSummary.trim() : "";

  return {
    id,
    name: name.slice(0, 200),
    slug: slug.slice(0, 200),
    price: obj.price,
    quantity: qty,
    imageUrl: trimmedImage ? trimmedImage : null,
    category: trimmedCategory ? trimmedCategory : undefined,
    specsSummary: trimmedSpecs ? trimmedSpecs : undefined,
  };
}

/**
 * Validates and sanitizes raw cart items loaded from localStorage.
 * Drops malformed entries, invalid prices, non-integer/non-positive quantities,
 * and retired hardcoded BOS upsells without inventing prices.
 * Preserves legacy kit-* entries in storage only so Cart/Checkout can surface
 * an explicit project-quote message rather than silently losing the user's context.
 */
export function sanitizeStoredCartItems(raw: unknown): SanitizedCartItem[] {
  if (!Array.isArray(raw)) return [];

  const deduped = new Map<string, SanitizedCartItem>();
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    const sanitized = sanitizeSingleCartItemInput(obj, obj.quantity, {
      allowLegacyProjectKitId: true,
    });
    if (!sanitized) continue;

    const existing = deduped.get(sanitized.id);
    if (existing) {
      deduped.set(sanitized.id, {
        ...existing,
        quantity: Math.min(MAX_CART_QUANTITY, existing.quantity + sanitized.quantity),
      });
    } else {
      deduped.set(sanitized.id, sanitized);
    }
  }

  return Array.from(deduped.values());
}

/**
 * Computes a deterministic order-independent fingerprint of cart product IDs and quantities.
 * Used to detect concurrent cross-tab or mid-flight cart mutations during async validation.
 */
export function computeCartFingerprint(
  items: ReadonlyArray<Pick<SanitizedCartItem, "id" | "quantity">>
): string {
  if (!Array.isArray(items) || items.length === 0) return "";
  return items
    .map((item) => `${item.id}:${item.quantity}`)
    .slice()
    .sort()
    .join("|");
}

export function hasCartSnapshotChanged(
  expectedFingerprint: string,
  currentItems: ReadonlyArray<Pick<SanitizedCartItem, "id" | "quantity">>
): boolean {
  return expectedFingerprint !== computeCartFingerprint(currentItems);
}

export type CartItemValidationStatus =
  | "valid"
  | "out_of_stock"
  | "unpublished"
  | "removed"
  | "project_enquiry_only";

export interface RevalidatedCartProduct {
  id: string;
  status: CartItemValidationStatus;
  name?: string;
  slug?: string;
  price?: number;
  inStock?: boolean;
  stockStatus?: PublicStockStatus;
  message?: string;
}

export interface RevalidatePublicCartResult {
  ok: boolean;
  error?: string;
  rateLimited?: boolean;
  retryAfterSeconds?: number;
  items: Record<string, RevalidatedCartProduct>;
}

export interface CartPriceChange {
  id: string;
  name: string;
  oldPrice: number;
  newPrice: number;
  quantity: number;
}

/**
 * Merges newly detected price changes into existing unconfirmed price changes by product ID:
 * - Preserves the original unconfirmed `oldPrice` baseline when a product changes price multiple times.
 * - Retains earlier unconfirmed changes for other products still present in the cart.
 * - Drops an entry if the latest price returned to the original `oldPrice` (in integer kobo)
 *   or if the product was removed from the cart.
 */
export function mergePendingPriceChanges(
  existing: ReadonlyArray<CartPriceChange>,
  incoming: ReadonlyArray<CartPriceChange>,
  activeCartItems?: ReadonlyArray<Pick<SanitizedCartItem, "id" | "quantity">>
): CartPriceChange[] {
  const activeQtyById = activeCartItems
    ? new Map(activeCartItems.map((i) => [i.id, i.quantity]))
    : null;

  const merged = new Map<string, CartPriceChange>();

  for (const prev of existing) {
    if (activeQtyById && !activeQtyById.has(prev.id)) {
      continue;
    }
    merged.set(prev.id, {
      ...prev,
      quantity: activeQtyById?.get(prev.id) ?? prev.quantity,
    });
  }

  for (const next of incoming) {
    if (activeQtyById && !activeQtyById.has(next.id)) {
      continue;
    }
    const prev = merged.get(next.id);
    const baselineOldPrice = prev ? prev.oldPrice : next.oldPrice;
    const latestQuantity = activeQtyById?.get(next.id) ?? next.quantity;

    if (arePricesEqualInKobo(baselineOldPrice, next.newPrice)) {
      merged.delete(next.id);
    } else {
      merged.set(next.id, {
        id: next.id,
        name: next.name,
        oldPrice: baselineOldPrice,
        newPrice: next.newPrice,
        quantity: latestQuantity,
      });
    }
  }

  return Array.from(merged.values());
}

/**
 * Returns all pending price changes whose latest `newPrice` (in integer kobo) has NOT been
 * explicitly acknowledged by the customer.
 */
export function getUnconfirmedPriceChanges(
  pending: ReadonlyArray<CartPriceChange>,
  acknowledgedKoboById: Readonly<Record<string, number>>,
  activeCartItems?: ReadonlyArray<Pick<SanitizedCartItem, "id" | "quantity">>
): CartPriceChange[] {
  const activeIds = activeCartItems
    ? new Set(activeCartItems.map((i) => i.id))
    : null;

  return pending.filter((change) => {
    if (activeIds && !activeIds.has(change.id)) return false;
    const ackedKobo = acknowledgedKoboById[change.id];
    return typeof ackedKobo !== "number" || ackedKobo !== toKobo(change.newPrice);
  });
}

/**
 * Records customer confirmation strictly for the exact `(id, toKobo(newPrice))` versions
 * displayed when the customer clicked "Confirm Updated Prices".
 * Any concurrent or subsequent change to a different price remains unconfirmed.
 */
export function confirmDisplayedPriceChanges(
  pending: ReadonlyArray<CartPriceChange>,
  acknowledgedKoboById: Readonly<Record<string, number>>,
  displayedChangesToConfirm: ReadonlyArray<Pick<CartPriceChange, "id" | "newPrice">>
): {
  nextPending: CartPriceChange[];
  nextAcknowledgedKoboById: Record<string, number>;
} {
  const nextAcknowledgedKoboById: Record<string, number> = {
    ...acknowledgedKoboById,
  };
  for (const confirmed of displayedChangesToConfirm) {
    nextAcknowledgedKoboById[confirmed.id] = toKobo(confirmed.newPrice);
  }

  const nextPending = pending.filter(
    (entry) => nextAcknowledgedKoboById[entry.id] !== toKobo(entry.newPrice)
  );

  return {
    nextPending,
    nextAcknowledgedKoboById,
  };
}

export interface UnavailableCartItem {
  id: string;
  name: string;
  slug: string;
  status: Exclude<CartItemValidationStatus, "valid">;
  message: string;
}

export interface CartEvaluationSummary {
  ok: boolean;
  canProceed: boolean;
  validationError: string | null;
  unavailableItems: UnavailableCartItem[];
  priceChanges: CartPriceChange[];
  catalogSyncUpdates: Record<
    string,
    { name?: string; slug?: string; price?: number }
  >;
  itemStatuses: Record<string, RevalidatedCartProduct>;
}

function defaultUnavailableMessage(
  status: Exclude<CartItemValidationStatus, "valid">
): string {
  switch (status) {
    case "out_of_stock":
      return "This product is currently Out of Stock. Remove it from your cart or enquire via WhatsApp.";
    case "unpublished":
      return "This product is currently unpublished and cannot be purchased online.";
    case "project_enquiry_only":
      return "Custom project installations require an engineering quote and cannot be purchased directly online.";
    case "removed":
    default:
      return "This product is no longer available in our online catalogue. Please remove it from your cart.";
  }
}

/**
 * Pure, client-safe evaluation of a server cart revalidation response against current cart items.
 * Fails closed if the server response failed or omitted any requested cart item.
 */
export function evaluateCartRevalidation(
  cartItems: SanitizedCartItem[],
  result: RevalidatePublicCartResult
): CartEvaluationSummary {
  if (cartItems.length === 0) {
    return {
      ok: true,
      canProceed: true,
      validationError: null,
      unavailableItems: [],
      priceChanges: [],
      catalogSyncUpdates: {},
      itemStatuses: {},
    };
  }

  if (!result.ok) {
    return {
      ok: false,
      canProceed: false,
      validationError:
        result.error ||
        "Unable to verify live product availability and prices. Please retry before proceeding.",
      unavailableItems: [],
      priceChanges: [],
      catalogSyncUpdates: {},
      itemStatuses: {},
    };
  }

  const unavailableItems: UnavailableCartItem[] = [];
  const priceChanges: CartPriceChange[] = [];
  const catalogSyncUpdates: Record<
    string,
    { name?: string; slug?: string; price?: number }
  > = {};
  const itemStatuses: Record<string, RevalidatedCartProduct> = {};

  for (const item of cartItems) {
    const live = result.items[item.id];
    if (!live) {
      return {
        ok: false,
        canProceed: false,
        validationError:
          "Cart verification returned incomplete product data. Please retry before proceeding.",
        unavailableItems: [],
        priceChanges: [],
        catalogSyncUpdates: {},
        itemStatuses: {},
      };
    }

    itemStatuses[item.id] = live;

    if (live.status !== "valid") {
      unavailableItems.push({
        id: item.id,
        name: live.name ?? item.name,
        slug: live.slug ?? item.slug,
        status: live.status,
        message: live.message ?? defaultUnavailableMessage(live.status),
      });

      if (live.status === "out_of_stock") {
        catalogSyncUpdates[item.id] = {
          name: live.name,
          slug: live.slug,
          price: live.price,
        };
      }
      continue;
    }

    if (
      typeof live.price === "number" &&
      Number.isFinite(live.price) &&
      live.price >= 0 &&
      !arePricesEqualInKobo(live.price, item.price)
    ) {
      priceChanges.push({
        id: item.id,
        name: live.name ?? item.name,
        oldPrice: item.price,
        newPrice: live.price,
        quantity: item.quantity,
      });
    }

    catalogSyncUpdates[item.id] = {
      name: live.name,
      slug: live.slug,
      price: live.price,
    };
  }

  return {
    ok: true,
    canProceed: unavailableItems.length === 0 && priceChanges.length === 0,
    validationError: null,
    unavailableItems,
    priceChanges,
    catalogSyncUpdates,
    itemStatuses,
  };
}
