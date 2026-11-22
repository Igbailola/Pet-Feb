import { createClient } from "@supabase/supabase-js";

export const ADMIN_SECTIONS = [
  "cms",
  "blog",
  "products",
  "verifications",
  "testimonials",
  "other_updates",
] as const;

export type AdminSection = (typeof ADMIN_SECTIONS)[number];

export const SECTION_LABELS: Record<AdminSection, string> = {
  cms: "CMS and site content",
  blog: "Blog",
  products: "Products",
  verifications: "Client verifications",
  testimonials: "Testimonials",
  other_updates: "Other updates",
};

export const BUY_SMALL_PERMISSIONS = [
  "buy_small.view",
  "buy_small.review",
  "buy_small.approve",
  "buy_small.manage",
  "buy_small.payments.view",
  "buy_small.reports.view",
] as const;

export type BuySmallPermission = (typeof BUY_SMALL_PERMISSIONS)[number];
export type StaffPermission = BuySmallPermission;

export const BUY_SMALL_PERMISSION_LABELS: Record<BuySmallPermission, string> = {
  "buy_small.view": "View Buy Small applications and customers",
  "buy_small.review": "Mark Buy Small applications under review",
  "buy_small.approve": "Approve or reject Buy Small applications",
  "buy_small.manage": "Full Buy Small customer & plan management",
  "buy_small.payments.view": "View Buy Small payment history & schedules",
  "buy_small.reports.view": "View Buy Small overview metrics & reports",
};

export function hasPermission(
  permissions: readonly string[] | undefined | null,
  permission: StaffPermission
): boolean {
  if (!permissions || permissions.length === 0) return false;
  return permissions.includes(permission) || permissions.includes("buy_small.manage");
}

export function hasAnyBuySmallPermission(
  permissions: readonly string[] | undefined | null
): boolean {
  if (!permissions || permissions.length === 0) return false;
  return BUY_SMALL_PERMISSIONS.some((p) => permissions.includes(p));
}

export class ForbiddenError extends Error {
  constructor(resource: string) {
    super(`Forbidden: missing permission or section "${resource}"`);
    this.name = "ForbiddenError";
  }
}

/**
 * Server-side: sections held by the user behind this access token.
 * Uses the caller's own JWT so database RLS applies; never the service-role key.
 * Returns [] for anonymous or non-staff users.
 */
export async function getMySections(
  accessToken: string | null | undefined
): Promise<AdminSection[]> {
  if (!accessToken) return [];
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { global: { headers: { Authorization: `Bearer ${accessToken}` } } }
  );
  const { data, error } = await supabase.rpc("my_sections");
  if (error || !data) return [];
  return data as AdminSection[];
}

/** Use at the top of every admin route handler / server action. Throws ForbiddenError. */
export async function requireSection(
  accessToken: string | null | undefined,
  section: AdminSection
): Promise<void> {
  const sections = await getMySections(accessToken);
  if (!sections.includes(section)) throw new ForbiddenError(section);
}
