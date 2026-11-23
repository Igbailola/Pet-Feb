import { requireStaff, type SessionUser } from "@/lib/session";
import { forbidden } from "next/navigation";
import {
  hasAnyBuySmallPermission,
  hasAnyPermission,
  hasPermission,
  type AdminSection,
  type StaffPermission,
} from "@/lib/rbac";

const SECTION_VIEW_PERMISSIONS: Record<AdminSection, StaffPermission[]> = {
  products: [
    "products.view",
    "products.create",
    "products.edit",
    "products.publish",
    "products.delete",
    "inventory.view",
    "inventory.update",
    "inventory.manage",
  ],
  blog: ["blog.view", "blog.create", "blog.edit", "blog.publish", "blog.delete"],
  testimonials: [
    "testimonials.view",
    "testimonials.create",
    "testimonials.edit",
    "testimonials.publish",
    "testimonials.delete",
  ],
  cms: ["cms.view", "cms.edit", "cms.publish"],
  verifications: [
    "verifications.view",
    "verifications.review",
    "verifications.approve",
    "verifications.reject",
  ],
  other_updates: [
    "projects.view",
    "projects.create",
    "projects.edit",
    "projects.publish",
    "training.view",
    "training.manage",
  ],
};

function canAccessSection(user: SessionUser, section: AdminSection): boolean {
  if (user.isSuperAdmin) return true;
  if (user.sections.includes(section)) return true;
  return hasAnyPermission(user.permissions, SECTION_VIEW_PERMISSIONS[section], user.isSuperAdmin);
}

/**
 * Call at the top of any admin section page. Requires active staff holding the
 * legacy section OR equivalent granular permission.
 */
export async function requireSection(section: AdminSection): Promise<SessionUser> {
  const user = await requireStaff();
  if (!canAccessSection(user, section)) {
    forbidden();
  }
  return user;
}

/**
 * Call at the top of any admin Server Action. Throws an Error if unauthorized.
 */
export async function requireSectionAction(
  section: AdminSection
): Promise<SessionUser> {
  const user = await requireStaff();
  if (!canAccessSection(user, section)) {
    throw new Error(`Forbidden: missing permission for "${section}"`);
  }
  return user;
}

/**
 * Require a specific granular permission on an admin page.
 */
export async function requirePermission(
  permission: StaffPermission
): Promise<SessionUser> {
  const user = await requireStaff();
  if (!hasPermission(user.permissions, permission, user.isSuperAdmin)) {
    forbidden();
  }
  return user;
}

/**
 * Require at least one permission from a set on an admin page.
 */
export async function requireAnyPermission(
  permissions: readonly StaffPermission[]
): Promise<SessionUser> {
  const user = await requireStaff();
  if (!hasAnyPermission(user.permissions, permissions, user.isSuperAdmin)) {
    forbidden();
  }
  return user;
}

/**
 * Require at least one Buy Small permission on an admin overview/landing page.
 */
export async function requireAnyBuySmallPermission(): Promise<SessionUser> {
  const user = await requireStaff();
  if (!hasAnyBuySmallPermission(user.permissions, user.isSuperAdmin)) {
    forbidden();
  }
  return user;
}

/**
 * Require a specific granular permission in an admin Server Action.
 */
export async function requirePermissionAction(
  permission: StaffPermission
): Promise<SessionUser> {
  const user = await requireStaff();
  if (!hasPermission(user.permissions, permission, user.isSuperAdmin)) {
    throw new Error(`Forbidden: missing permission "${permission}"`);
  }
  return user;
}

/**
 * Require any one of the specified granular permissions inside a Server Action.
 */
export async function requireAnyPermissionAction(
  permissions: readonly StaffPermission[]
): Promise<SessionUser> {
  const user = await requireStaff();
  if (!hasAnyPermission(user.permissions, permissions, user.isSuperAdmin)) {
    throw new Error(`Forbidden: missing required permission (${permissions.join(" or ")})`);
  }
  return user;
}

/**
 * Require Super Admin authorization for a page.
 */
export async function requireSuperAdmin(): Promise<SessionUser> {
  const user = await requireStaff();
  if (!user.isSuperAdmin) {
    forbidden();
  }
  return user;
}

/**
 * Require Super Admin authorization inside a Server Action.
 */
export async function requireSuperAdminAction(): Promise<SessionUser> {
  const user = await requireStaff();
  if (!user.isSuperAdmin) {
    throw new Error("Forbidden: Super Admin privileges are required for this action.");
  }
  return user;
}
