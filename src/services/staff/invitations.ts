import crypto from "node:crypto";
import { ADMIN_SECTIONS, type AdminSection } from "@/lib/rbac";
import { LEGACY_SECTION_TO_PERMISSIONS } from "@/services/staff/permissions";

export const DEFAULT_INVITATION_TTL_HOURS = 48;

export function hashInvitationToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken.trim()).digest("hex");
}

export function generateInvitationToken(): {
  rawToken: string;
  tokenHash: string;
} {
  const rawToken = crypto.randomBytes(32).toString("base64url");
  return {
    rawToken,
    tokenHash: hashInvitationToken(rawToken),
  };
}

export function getStaffPortalBaseUrl(): string {
  const explicit =
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.VERCEL_URL ||
    "http://localhost:3000";
  const normalized = explicit.startsWith("http") ? explicit : `https://${explicit}`;
  return normalized.replace(/\/+$/, "");
}

/**
 * Computes compatible legacy `staff_sections` from a staff member's resolved
 * permissions (ONLY for module compatibility without escalating permissions).
 */
export function deriveLegacySectionsFromPermissions(
  permissions: readonly string[],
  isSuperAdmin: boolean
): AdminSection[] {
  if (isSuperAdmin) return [...ADMIN_SECTIONS];
  const permSet = new Set(permissions);
  const derived: AdminSection[] = [];
  for (const section of ADMIN_SECTIONS) {
    const mapped = LEGACY_SECTION_TO_PERMISSIONS[section];
    if (mapped.some((p) => permSet.has(p))) {
      derived.push(section);
    }
  }
  // Map explicit banner permissions to legacy "cms" activity-log compatibility without implying banner access via cms
  if (
    !derived.includes("cms") &&
    permissions.some((p) => p.startsWith("banners."))
  ) {
    derived.push("cms");
  }
  return derived;
}
