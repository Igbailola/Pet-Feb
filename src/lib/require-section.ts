import { requireStaff, type SessionUser } from "@/lib/session";
import { forbidden } from "next/navigation";
import type { AdminSection } from "@/lib/rbac";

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
