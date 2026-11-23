import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { redirect } from "next/navigation";
import {
  STAFF_SESSION_VERSION_COOKIE,
  verifyStaffSessionVersion,
} from "@/lib/staff-session-token";
import {
  ADMIN_SECTIONS,
  BUY_SMALL_PERMISSIONS,
  isValidGranularPermission,
  type AdminSection,
  type StaffPermission,
} from "@/lib/rbac";
import {
  ALL_GRANULAR_PERMISSIONS,
  LEGACY_SECTION_TO_PERMISSIONS,
  type StaffAccountStatus,
} from "@/services/staff/permissions";

export type SessionRoleSummary = {
  id: string;
  slug: string;
  name: string;
  department: string | null;
  isSuperAdmin: boolean;
};

export type SessionUser = {
  id: string;
  email: string;
  fullName: string | null;
  phone: string | null;
  isStaff: boolean;
  accountStatus: StaffAccountStatus;
  department: string | null;
  isSuperAdmin: boolean;
  hasExplicitRbac?: boolean;
  roles: SessionRoleSummary[];
  roleNames: string[];
  sections: AdminSection[];
  permissions: StaffPermission[];
};

const ACTIVITY_TOUCH_WINDOW_MS = 5 * 60 * 1000;

function isMissingStaffColumnError(message?: string | null): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes("account_status") ||
    lower.includes("department") ||
    lower.includes("staff_user_roles") ||
    lower.includes("is_super_admin") ||
    lower.includes("does not exist") ||
    lower.includes("schema cache")
  );
}

/**
 * Server-side: get the signed-in ACTIVE staff user, assigned roles, admin sections,
 * and resolved granular permissions. Returns null if unauthenticated, non-staff,
 * suspended, deactivated, or pending activation.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  let profileData: {
    full_name?: string | null;
    phone?: string | null;
    is_staff?: boolean;
    account_status?: string | null;
    department?: string | null;
    last_activity_at?: string | null;
    session_version?: number | null;
  } | null = null;

  const fullProfileRes = await supabase
    .from("profiles")
    .select("full_name, phone, is_staff, account_status, department, last_activity_at, session_version")
    .eq("id", user.id)
    .maybeSingle();

  if (!fullProfileRes.error) {
    profileData = fullProfileRes.data;
  } else if (isMissingStaffColumnError(fullProfileRes.error.message)) {
    const basicProfileRes = await supabase
      .from("profiles")
      .select("full_name, phone, is_staff")
      .eq("id", user.id)
      .maybeSingle();
    if (basicProfileRes.error) return null;
    profileData = basicProfileRes.data;
  } else {
    return null;
  }

  if (!profileData?.is_staff) return null;

  const accountStatus = (profileData.account_status ?? "active") as StaffAccountStatus;
  if (accountStatus !== "active") {
    return null;
  }

  // Verify HMAC-signed session_version binding so revoked/rotated/unsigned sessions fail closed immediately
  if (typeof profileData.session_version === "number") {
    let cookieStore: Awaited<ReturnType<typeof cookies>> | null = null;
    try {
      cookieStore = await cookies();
    } catch {
      cookieStore = null;
    }
    if (!cookieStore) {
      return null;
    }
    const svCookie = cookieStore.get(STAFF_SESSION_VERSION_COOKIE)?.value;
    const svCheck = await verifyStaffSessionVersion(
      svCookie,
      user.id,
      profileData.session_version
    );
    if (!svCheck.valid) {
      return null;
    }
  }

  const [{ data: sectionRows }, { data: permissionRows, error: permErr }, superRes, rolesRes, directPermRes] =
    await Promise.all([
      supabase.rpc("my_sections"),
      supabase.rpc("my_permissions"),
      supabase.rpc("is_super_admin"),
      supabase
        .from("staff_user_roles")
        .select("role_id, staff_roles(id, slug, name, department, is_super_admin, is_active)")
        .eq("user_id", user.id),
      supabase
        .from("staff_permissions")
        .select("permission", { count: "exact", head: true })
        .eq("user_id", user.id)
        .not("permission", "like", "buy_small.%"),
    ]);

  const sections = ((sectionRows as AdminSection[]) ?? []).filter((s) =>
    (ADMIN_SECTIONS as readonly string[]).includes(s)
  );

  const roles: SessionRoleSummary[] = [];
  if (!rolesRes.error && Array.isArray(rolesRes.data)) {
    for (const row of rolesRes.data as Array<Record<string, unknown>>) {
      const rawRole = Array.isArray(row.staff_roles)
        ? (row.staff_roles[0] as Record<string, unknown> | undefined)
        : (row.staff_roles as Record<string, unknown> | null | undefined);
      if (rawRole && rawRole.is_active !== false) {
        roles.push({
          id: String(rawRole.id),
          slug: String(rawRole.slug),
          name: String(rawRole.name),
          department: rawRole.department ? String(rawRole.department) : null,
          isSuperAdmin: Boolean(rawRole.is_super_admin),
        });
      }
    }
  }

  // Super Admin resolution: strictly from explicit Super Admin role assignment,
  // NEVER automatically promoted solely because an account holds all 6 legacy sections.
  const isSuperAdmin =
    !superRes.error && typeof superRes.data === "boolean"
      ? superRes.data
      : roles.some((r) => r.isSuperAdmin);

  const hasExplicitRbac = roles.length > 0 || (!directPermRes.error && (directPermRes.count ?? 0) > 0);

  const permSet = new Set<StaffPermission>();
  if (isSuperAdmin) {
    for (const p of ALL_GRANULAR_PERMISSIONS) {
      permSet.add(p);
    }
  } else if (!permErr && Array.isArray(permissionRows)) {
    for (const p of permissionRows) {
      const key = String(p);
      if (isValidGranularPermission(key)) {
        permSet.add(key);
      }
    }
    // Bridge legacy sections cleanly ONLY when account has no explicit role assignments yet
    if (!hasExplicitRbac && permSet.size === 0 && sections.length > 0) {
      for (const sec of sections) {
        for (const p of LEGACY_SECTION_TO_PERMISSIONS[sec]) {
          permSet.add(p);
        }
      }
      if (sections.length === ADMIN_SECTIONS.length) {
        for (const p of BUY_SMALL_PERMISSIONS) {
          permSet.add(p);
        }
      }
    }
  } else if (!hasExplicitRbac) {
    // Graceful fallback strictly for pre-migration legacy section accounts while migration 20261124000001 is pending
    for (const sec of sections) {
      for (const p of LEGACY_SECTION_TO_PERMISSIONS[sec]) {
        permSet.add(p);
      }
    }
    if (sections.length === ADMIN_SECTIONS.length) {
      for (const p of BUY_SMALL_PERMISSIONS) {
        permSet.add(p);
      }
    }
    if (Array.isArray(permissionRows)) {
      for (const p of permissionRows) {
        if ((BUY_SMALL_PERMISSIONS as readonly string[]).includes(String(p))) {
          permSet.add(String(p) as StaffPermission);
        }
      }
    }
  }

  // Throttled non-blocking last_activity_at stamp for accountability overview
  if (profileData.account_status !== undefined) {
    const lastMs = profileData.last_activity_at
      ? new Date(profileData.last_activity_at).getTime()
      : 0;
    if (!lastMs || Date.now() - lastMs > ACTIVITY_TOUCH_WINDOW_MS) {
      try {
        const adminClient = createAdminClient();
        void adminClient
          .from("profiles")
          .update({ last_activity_at: new Date().toISOString() })
          .eq("id", user.id);
      } catch {
        // Ignore if service key absent in restricted local runtimes
      }
    }
  }

  return {
    id: user.id,
    email: user.email ?? "",
    fullName: profileData.full_name ?? null,
    phone: profileData.phone ?? null,
    isStaff: true,
    accountStatus,
    department: profileData.department ?? roles[0]?.department ?? null,
    isSuperAdmin,
    hasExplicitRbac,
    roles,
    roleNames: roles.map((r) => r.name),
    sections,
    permissions: [...permSet],
  };
}

/**
 * Require the user to be an authenticated ACTIVE staff member. Redirects to login if not.
 */
export async function requireStaff(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/staff/login");
  return user;
}
