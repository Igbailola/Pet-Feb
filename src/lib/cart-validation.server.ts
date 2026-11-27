import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/public-data";
import {
  checkSlidingWindowRateLimit,
  resolveRequestIdentityKey,
} from "@/lib/rate-limit";
import { resolvePublicStockStatus } from "@/services/inventory";
import {
  MAX_CART_REVALIDATE_IDS,
  type RevalidatedCartProduct,
  type RevalidatePublicCartResult,
} from "@/lib/cart-validation";

export const PUBLIC_CART_REVALIDATE_RATE_LIMIT = {
  namespace: "public-cart-revalidate",
  maxHits: 30,
  windowMs: 60_000,
} as const;

const PUBLIC_CART_COLUMNS_M15 =
  "id, slug, name, price, status, in_stock, stock_status";
const PUBLIC_CART_COLUMNS_LEGACY = "id, slug, name, price, status, in_stock";

type RawPublicCartRow = {
  id: string;
  slug: string;
  name: string;
  price: number;
  status: string;
  in_stock: boolean;
  stock_status?: string | null;
};

type PublicSupabaseClient = Awaited<ReturnType<typeof createClient>>;

function isMissingStockStatusError(message?: string | null): boolean {
  const msg = (message ?? "").toLowerCase();
  return (
    msg.includes("stock_status") &&
    (msg.includes("does not exist") || msg.includes("schema cache"))
  );
}

/**
 * Authoritative read-only server validation of cart product IDs.
 * Queries ONLY public-safe columns on public.products (never inventory_items or stock_quantity).
 * Never exposes unpublished product names, slugs, prices, or stock metadata.
 * Explicitly distinguishes unapproved project-kit showcase IDs (`kit-*`) from deleted catalogue products
 * without weakening UUID validation for ordinary products.
 * Fails safely on network/database errors so checkout cannot proceed with unverified cart data.
 */
export async function executeRevalidatePublicCart(
  rawProductIds: unknown,
  clientOverride?: PublicSupabaseClient
): Promise<RevalidatePublicCartResult> {
  const parsed = z
    .array(z.string().trim().min(1).max(120))
    .max(MAX_CART_REVALIDATE_IDS, "Too many items in cart to validate at once.")
    .safeParse(rawProductIds);

  if (!parsed.success) {
    return {
      ok: false,
      error: "Invalid cart items submitted for validation.",
      items: {},
    };
  }

  const uniqueIds = Array.from(new Set(parsed.data));
  if (uniqueIds.length === 0) {
    return { ok: true, items: {} };
  }

  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const dbIds = uniqueIds.filter((id) => uuidRegex.test(id));
  const resultMap: Record<string, RevalidatedCartProduct> = {};

  for (const id of uniqueIds) {
    if (!uuidRegex.test(id)) {
      if (id.startsWith("kit-")) {
        resultMap[id] = {
          id,
          status: "project_enquiry_only",
          message:
            "Custom project showcase systems require an engineering assessment and quote rather than online checkout. Remove this item and request an installation quote.",
        };
      } else {
        resultMap[id] = {
          id,
          status: "removed",
          message:
            "This item is no longer available for online checkout. Please remove it from your cart.",
        };
      }
    }
  }

  if (dbIds.length === 0) {
    return { ok: true, items: resultMap };
  }

  if (!clientOverride && !isSupabaseConfigured()) {
    return {
      ok: false,
      error:
        "Unable to verify live product availability right now. Please try again shortly.",
      items: {},
    };
  }

  try {
    const supabase = clientOverride ?? (await createClient());

    let { data, error } = await supabase
      .from("products")
      .select(PUBLIC_CART_COLUMNS_M15)
      .in("id", dbIds);

    if (error && isMissingStockStatusError(error.message)) {
      const legacyRes = await supabase
        .from("products")
        .select(PUBLIC_CART_COLUMNS_LEGACY)
        .in("id", dbIds);
      data = legacyRes.data as typeof data;
      error = legacyRes.error;
    }

    if (error) {
      return {
        ok: false,
        error:
          "Unable to verify live product prices and stock availability. Please retry before checking out.",
        items: {},
      };
    }

    const rowMap = new Map<string, RawPublicCartRow>();
    for (const row of (data ?? []) as RawPublicCartRow[]) {
      rowMap.set(row.id, row);
    }

    for (const id of dbIds) {
      const row = rowMap.get(id);
      if (!row) {
        resultMap[id] = {
          id,
          status: "removed",
          message:
            "This product is no longer available or has been removed from our catalogue.",
        };
        continue;
      }

      if (row.status !== "published") {
        // Never return unpublished product names, slugs, prices, or stock details.
        resultMap[id] = {
          id,
          status: "unpublished",
          message:
            "This product is currently unpublished and cannot be purchased online.",
        };
        continue;
      }

      const stockStatus = resolvePublicStockStatus({
        in_stock: row.in_stock,
        stock_status: row.stock_status,
      });

      if (stockStatus === "out_of_stock") {
        resultMap[id] = {
          id,
          status: "out_of_stock",
          name: row.name,
          slug: row.slug,
          price: Number(row.price),
          inStock: false,
          stockStatus: "out_of_stock",
          message:
            "This product is currently Out of Stock. Remove it from your cart or enquire via WhatsApp.",
        };
        continue;
      }

      resultMap[id] = {
        id,
        status: "valid",
        name: row.name,
        slug: row.slug,
        price: Number(row.price),
        inStock: true,
        stockStatus,
      };
    }

    return { ok: true, items: resultMap };
  } catch {
    return {
      ok: false,
      error:
        "Unable to verify live product prices and stock availability. Please check your connection and retry.",
      items: {},
    };
  }
}

/**
 * Rate-limited wrapper around executeRevalidatePublicCart using the shared
 * sliding-window rate-limiting infrastructure. Fails closed when rate-limited.
 */
export async function executeRateLimitedRevalidatePublicCart(
  rawProductIds: unknown,
  options?: {
    identityKey?: string;
    now?: number;
    clientOverride?: PublicSupabaseClient;
  }
): Promise<RevalidatePublicCartResult> {
  const key = options?.identityKey ?? (await resolveRequestIdentityKey());
  const limit = checkSlidingWindowRateLimit({
    namespace: PUBLIC_CART_REVALIDATE_RATE_LIMIT.namespace,
    key,
    maxHits: PUBLIC_CART_REVALIDATE_RATE_LIMIT.maxHits,
    windowMs: PUBLIC_CART_REVALIDATE_RATE_LIMIT.windowMs,
    now: options?.now,
  });

  if (!limit.allowed) {
    return {
      ok: false,
      rateLimited: true,
      retryAfterSeconds: limit.retryAfterSeconds,
      error: `Too many cart verification requests. Please wait ${limit.retryAfterSeconds}s and retry.`,
      items: {},
    };
  }

  return executeRevalidatePublicCart(rawProductIds, options?.clientOverride);
}
