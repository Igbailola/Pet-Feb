import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import {
  ADMIN_SECTIONS,
  BUY_SMALL_PERMISSIONS,
  type AdminSection,
  type StaffPermission,
} from "@/lib/rbac";

export type SessionUser = {
  id: string;
  email: string;
  fullName: string | null;
  isStaff: boolean;
  sections: AdminSection[];
  permissions: StaffPermission[];
};

/**
 * Server-side: get the signed-in staff user, admin sections, and granular permissions.
 * Returns null if not authenticated or not staff.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, is_staff")
    .eq("id", user.id)
    .single();

  if (!profile?.is_staff) return null;

  const [{ data: sectionRows }, { data: permissionRows, error: permErr }] =
    await Promise.all([
      supabase.rpc("my_sections"),
      supabase.rpc("my_permissions"),
    ]);

  const sections = (sectionRows as AdminSection[]) ?? [];
  const isSuperAdmin = sections.length === ADMIN_SECTIONS.length;

  let permissions: StaffPermission[] = [];
  if (!permErr && Array.isArray(permissionRows)) {
    permissions = permissionRows.filter((p): p is StaffPermission =>
      (BUY_SMALL_PERMISSIONS as readonly string[]).includes(String(p))
    );
  } else if (isSuperAdmin) {
    // Graceful pre-migration fallback ONLY for full 6-section Super Admin
    permissions = [...BUY_SMALL_PERMISSIONS];
  }

  return {
    id: user.id,
    email: user.email ?? "",
    fullName: profile.full_name,
    isStaff: true,
    sections,
    permissions,
  };
}

/**
 * Require the user to be an authenticated staff member. Redirects to login if not.
 */
export async function requireStaff(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/staff/login");
  return user;
}
