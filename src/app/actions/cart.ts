"use server";

import type { RevalidatePublicCartResult } from "@/lib/cart-validation";
import { executeRateLimitedRevalidatePublicCart } from "@/lib/cart-validation.server";

/**
 * Read-only public server action to revalidate cart items against live published products.
 * Applies shared sliding-window rate limiting, uses standard SSR Supabase client
 * (never service_role), and exposes only public-safe fields on published products.
 */
export async function revalidatePublicCartAction(
  productIds: string[]
): Promise<RevalidatePublicCartResult> {
  return executeRateLimitedRevalidatePublicCart(productIds);
}
