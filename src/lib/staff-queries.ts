import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { SessionUser } from "@/lib/session";
import type { AdminSection } from "@/lib/rbac";
import type { ActivityLogEntry } from "@/lib/activity-log";
import {
  ALL_GRANULAR_PERMISSIONS,
  LEGACY_SECTION_TO_PERMISSIONS,
  type StaffAccountStatus,
} from "@/services/staff/permissions";

export function isStaffSchemaPendingError(message?: string | null): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    (lower.includes("staff_roles") ||
      lower.includes("staff_user_roles") ||
      lower.includes("staff_access_requests") ||
      lower.includes("staff_invitations") ||
      lower.includes("account_status")) &&
    (lower.includes("does not exist") ||
      lower.includes("could not find the table") ||
      lower.includes("schema cache") ||
      lower.includes("column"))
  );
}

export interface StaffRoleItem {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  department: string | null;
  is_system: boolean;
  is_super_admin: boolean;
  is_active: boolean;
  permissions: string[];
  memberCount: number;
  created_at: string;
}

export interface StaffDirectoryMember {
  id: string;
  email: string;
  full_name: string | null;
  phone: string | null;
  department: string | null;
  account_status: StaffAccountStatus;
  invited_at: string | null;
  activated_at: string | null;
  suspended_at: string | null;
  deactivated_at: string | null;
  status_reason: string | null;
  last_login_at: string | null;
  last_activity_at: string | null;
  created_at: string;
  isSuperAdmin: boolean;
  roles: Array<{
    id: string;
    slug: string;
    name: string;
    department: string | null;
    is_super_admin: boolean;
  }>;
  directPermissions: string[];
  effectivePermissions: string[];
  legacySections: string[];
}

export interface PendingStaffInvitationItem {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  department: string | null;
  status: "pending" | "accepted" | "revoked" | "expired";
  assigned_role_ids: string[];
  assigned_permissions: string[];
  roleNames: string[];
  invited_by_name: string | null;
  expires_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

export interface StaffAccessRequestItem {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  department: string;
  requested_responsibilities: string;
  message: string | null;
  status: "pending" | "approved" | "rejected";
  reviewed_by: string | null;
  reviewer_name_snapshot: string | null;
  reviewer_note: string | null;
  decided_at: string | null;
  created_at: string;
}

export interface TeamManagementBundle {
  schemaPending: boolean;
  schemaMessage?: string;
  staffMembers: StaffDirectoryMember[];
  roles: StaffRoleItem[];
  invitations: PendingStaffInvitationItem[];
  accessRequests: StaffAccessRequestItem[];
  recentActivity: ActivityLogEntry[];
}

export async function getTeamManagementBundle(
  viewer: SessionUser
): Promise<TeamManagementBundle> {
  const supabase = viewer.isSuperAdmin ? createAdminClient() : await createClient();

  // Always read staff profiles safely
  const profRes = await supabase
    .from("profiles")
    .select(
      "id, email, full_name, phone, is_staff, account_status, department, invited_at, activated_at, suspended_at, deactivated_at, status_reason, last_login_at, last_activity_at, created_at"
    )
    .eq("is_staff", true)
    .order("created_at", { ascending: false });

  if (profRes.error && isStaffSchemaPendingError(profRes.error.message)) {
    return {
      schemaPending: true,
      schemaMessage:
        "Staff RBAC & Onboarding tables are pending migration approval. Apply migration 20261124000001_staff_rbac_invitations_and_accountability.sql before managing configurable roles or invitations.",
      staffMembers: [],
      roles: [],
      invitations: [],
      accessRequests: [],
      recentActivity: [],
    };
  }

  const [rolesRes, rpRes, urRes, spRes, ssRes, reqRes, invRes, actRes] =
    await Promise.all([
      supabase.from("staff_roles").select("*").order("is_super_admin", { ascending: false }).order("name"),
      supabase.from("staff_role_permissions").select("role_id, permission"),
      supabase.from("staff_user_roles").select("user_id, role_id"),
      supabase.from("staff_permissions").select("user_id, permission"),
      supabase.from("staff_sections").select("user_id, section"),
      viewer.isSuperAdmin
        ? supabase.from("staff_access_requests").select("*").order("created_at", { ascending: false }).limit(100)
        : Promise.resolve({ data: [], error: null }),
      viewer.isSuperAdmin || viewer.permissions.includes("team.view")
        ? supabase
            .from("staff_invitations")
            .select(
              "id, email, full_name, phone, department, status, assigned_role_ids, assigned_permissions, invited_by_name, expires_at, accepted_at, revoked_at, created_at"
            )
            .order("created_at", { ascending: false })
            .limit(100)
        : Promise.resolve({ data: [], error: null }),
      supabase
        .from("activity_logs")
        .select(
          "id, user_id, section, action, entity_type, entity_id, entity_name, actor_name_snapshot, actor_email_snapshot, department, outcome, metadata, created_at, profiles(full_name, email)"
        )
        .order("created_at", { ascending: false })
        .limit(60),
    ]);

  if (rolesRes.error && isStaffSchemaPendingError(rolesRes.error.message)) {
    return {
      schemaPending: true,
      schemaMessage:
        "Staff RBAC & Onboarding tables are pending migration approval. Apply migration 20261124000001_staff_rbac_invitations_and_accountability.sql before managing configurable roles or invitations.",
      staffMembers: [],
      roles: [],
      invitations: [],
      accessRequests: [],
      recentActivity: [],
    };
  }

  const rolePermMap = new Map<string, string[]>();
  for (const row of (rpRes.data ?? []) as Array<{ role_id: string; permission: string }>) {
    const arr = rolePermMap.get(row.role_id) ?? [];
    arr.push(row.permission);
    rolePermMap.set(row.role_id, arr);
  }

  const roleMemberCount = new Map<string, number>();
  const userRoleIdsMap = new Map<string, string[]>();
  for (const row of (urRes.data ?? []) as Array<{ user_id: string; role_id: string }>) {
    roleMemberCount.set(row.role_id, (roleMemberCount.get(row.role_id) ?? 0) + 1);
    const arr = userRoleIdsMap.get(row.user_id) ?? [];
    arr.push(row.role_id);
    userRoleIdsMap.set(row.user_id, arr);
  }

  const rolesById = new Map<string, StaffRoleItem>();
  const roles: StaffRoleItem[] = ((rolesRes.data ?? []) as Array<Record<string, unknown>>).map((r) => {
    const item: StaffRoleItem = {
      id: String(r.id),
      slug: String(r.slug),
      name: String(r.name),
      description: r.description ? String(r.description) : null,
      department: r.department ? String(r.department) : null,
      is_system: Boolean(r.is_system),
      is_super_admin: Boolean(r.is_super_admin),
      is_active: r.is_active !== false,
      permissions: rolePermMap.get(String(r.id)) ?? [],
      memberCount: roleMemberCount.get(String(r.id)) ?? 0,
      created_at: String(r.created_at),
    };
    rolesById.set(item.id, item);
    return item;
  });

  const userPermMap = new Map<string, string[]>();
  for (const row of (spRes.data ?? []) as Array<{ user_id: string; permission: string }>) {
    const arr = userPermMap.get(row.user_id) ?? [];
    arr.push(row.permission);
    userPermMap.set(row.user_id, arr);
  }

  const userSecMap = new Map<string, string[]>();
  for (const row of (ssRes.data ?? []) as Array<{ user_id: string; section: string }>) {
    const arr = userSecMap.get(row.user_id) ?? [];
    arr.push(row.section);
    userSecMap.set(row.user_id, arr);
  }

  const staffMembers: StaffDirectoryMember[] = ((profRes.data ?? []) as Array<Record<string, unknown>>).map(
    (p) => {
      const uid = String(p.id);
      const roleIds = userRoleIdsMap.get(uid) ?? [];
      const memberRoles = roleIds
        .map((rid) => rolesById.get(rid))
        .filter((r): r is StaffRoleItem => Boolean(r && r.is_active));
      const directPerms = userPermMap.get(uid) ?? [];
      const legacySecs = userSecMap.get(uid) ?? [];
      const isSuperAdmin = memberRoles.some((r) => r.is_super_admin);

      const effectiveSet = new Set<string>(directPerms);
      for (const mr of memberRoles) {
        for (const perm of mr.permissions) effectiveSet.add(perm);
      }
      if (isSuperAdmin) {
        for (const perm of ALL_GRANULAR_PERMISSIONS) effectiveSet.add(perm);
      } else if (roleIds.length === 0) {
        for (const sec of legacySecs) {
          for (const perm of LEGACY_SECTION_TO_PERMISSIONS[sec as AdminSection] ?? []) {
            effectiveSet.add(perm);
          }
        }
      }

      return {
        id: uid,
        email: String(p.email),
        full_name: p.full_name ? String(p.full_name) : null,
        phone: p.phone ? String(p.phone) : null,
        department: p.department ? String(p.department) : memberRoles[0]?.department ?? null,
        account_status: (p.account_status ? String(p.account_status) : "active") as StaffAccountStatus,
        invited_at: p.invited_at ? String(p.invited_at) : null,
        activated_at: p.activated_at ? String(p.activated_at) : null,
        suspended_at: p.suspended_at ? String(p.suspended_at) : null,
        deactivated_at: p.deactivated_at ? String(p.deactivated_at) : null,
        status_reason: p.status_reason ? String(p.status_reason) : null,
        last_login_at: p.last_login_at ? String(p.last_login_at) : null,
        last_activity_at: p.last_activity_at ? String(p.last_activity_at) : null,
        created_at: String(p.created_at),
        isSuperAdmin,
        roles: memberRoles.map((r) => ({
          id: r.id,
          slug: r.slug,
          name: r.name,
          department: r.department,
          is_super_admin: r.is_super_admin,
        })),
        directPermissions: directPerms,
        effectivePermissions: [...effectiveSet],
        legacySections: legacySecs,
      };
    }
  );

  const invitations: PendingStaffInvitationItem[] = (
    (invRes.data ?? []) as Array<Record<string, unknown>>
  ).map((inv) => {
    const rIds = Array.isArray(inv.assigned_role_ids)
      ? inv.assigned_role_ids.map(String)
      : [];
    const nowExpired =
      inv.status === "pending" &&
      inv.expires_at &&
      new Date(String(inv.expires_at)).getTime() <= Date.now();
    return {
      id: String(inv.id),
      email: String(inv.email),
      full_name: String(inv.full_name),
      phone: inv.phone ? String(inv.phone) : null,
      department: inv.department ? String(inv.department) : null,
      status: (nowExpired ? "expired" : String(inv.status)) as PendingStaffInvitationItem["status"],
      assigned_role_ids: rIds,
      assigned_permissions: Array.isArray(inv.assigned_permissions)
        ? inv.assigned_permissions.map(String)
        : [],
      roleNames: rIds.map((id) => rolesById.get(id)?.name ?? "Assigned Role"),
      invited_by_name: inv.invited_by_name ? String(inv.invited_by_name) : null,
      expires_at: String(inv.expires_at),
      accepted_at: inv.accepted_at ? String(inv.accepted_at) : null,
      revoked_at: inv.revoked_at ? String(inv.revoked_at) : null,
      created_at: String(inv.created_at),
    };
  });

  const accessRequests = (reqRes.data ?? []) as StaffAccessRequestItem[];

  const recentActivity: ActivityLogEntry[] = (
    (actRes.data ?? []) as Record<string, unknown>[]
  ).map((l) => {
    const prof = l.profiles;
    const profileObj = Array.isArray(prof)
      ? (prof[0] ?? null)
      : (prof as { full_name: string | null; email: string } | null);
    return {
      id: String(l.id),
      user_id: String(l.user_id),
      section: l.section as ActivityLogEntry["section"],
      action: String(l.action),
      entity_type: String(l.entity_type),
      entity_id: l.entity_id ? String(l.entity_id) : null,
      entity_name: String(l.entity_name),
      actor_name_snapshot: l.actor_name_snapshot ? String(l.actor_name_snapshot) : null,
      actor_email_snapshot: l.actor_email_snapshot ? String(l.actor_email_snapshot) : null,
      department: l.department ? String(l.department) : null,
      outcome: (l.outcome as ActivityLogEntry["outcome"]) ?? "success",
      metadata:
        l.metadata && typeof l.metadata === "object"
          ? (l.metadata as Record<string, unknown>)
          : null,
      created_at: String(l.created_at),
      profiles: profileObj ?? null,
    };
  });

  return {
    schemaPending: false,
    staffMembers,
    roles,
    invitations,
    accessRequests,
    recentActivity,
  };
}
