import { requireStaff, type SessionUser } from "@/lib/session";
import { forbidden } from "next/navigation";
import {
  hasAnyBuySmallPermission,
  hasPermission,
  type AdminSection,
  type StaffPermission,
} from "@/lib/rbac";

/**
 * Call at the top of any admin section page. Requires
 * the signed-in staff member to hold the given section.
 * Renders the forbidden.tsx boundary if not.
 */
export async function requireSection(section: AdminSection): Promise<SessionUser> {
  const user = await requireStaff();
  if (!user.sections.includes(section)) {
    forbidden();
  }
  return user;
}

/**
 * Call at the top of any admin Server Action. Verifies that the caller
 * is an authenticated staff member holding the specified section.
 * Throws an Error if unauthorized.
 */
export async function requireSectionAction(
  section: AdminSection
): Promise<SessionUser> {
  const user = await requireStaff();
  if (!user.sections.includes(section)) {
    throw new Error(`Forbidden: missing section "${section}"`);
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
  if (!hasPermission(user.permissions, permission)) {
    forbidden();
  }
  return user;
}

/**
 * Require at least one Buy Small permission on an admin overview/landing page.
 */
export async function requireAnyBuySmallPermission(): Promise<SessionUser> {
  const user = await requireStaff();
  if (!hasAnyBuySmallPermission(user.permissions)) {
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
  if (!hasPermission(user.permissions, permission)) {
    throw new Error(`Forbidden: missing permission "${permission}"`);
  }
  return user;
}
