"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  requireAnyPermissionAction,
  requirePermissionAction,
  requireSuperAdminAction,
} from "@/lib/require-section";
import { isValidGranularPermission } from "@/lib/rbac";
import { logActivity } from "@/lib/activity-log";
import { sendTransactionalEmail, isResendConfigured } from "@/services/resend";
import type { EmailDeliveryStatus } from "@/services/buy-small/types";
import { buildStaffInvitationEmail } from "@/emails/staff-onboarding";
import {
  DEFAULT_INVITATION_TTL_HOURS,
  deriveLegacySectionsFromPermissions,
  generateInvitationToken,
  getStaffPortalBaseUrl,
} from "@/services/staff/invitations";
import {
  resendOrReissueStaffInvitationCore,
  type StaffInvitationRecordRow,
} from "@/services/staff/invitation-service";
import { isStaffSchemaPendingError } from "@/lib/staff-queries";
import {
  ALL_GRANULAR_PERMISSIONS,
  isRetiredPermission,
  type StaffAccountStatus,
} from "@/services/staff/permissions";

export type TeamActionResult = {
  success?: boolean;
  error?: string;
  message?: string;
  emailStatus?: EmailDeliveryStatus;
  emailPreviewUrl?: string;
  roleId?: string;
};

function revalidateTeamPaths(staffId?: string) {
  revalidatePath("/admin/staff");
  revalidatePath("/admin/team");
  revalidatePath("/admin/team/staff");
  revalidatePath("/admin/team/roles");
  revalidatePath("/admin/activity");
  revalidatePath("/admin");
  if (staffId) {
    revalidatePath(`/admin/team/staff/${staffId}`);
  }
}

async function countActiveSuperAdmins(
  adminClient: ReturnType<typeof createAdminClient>,
  excludeUserId?: string
): Promise<number> {
  const { data: superRoles } = await adminClient
    .from("staff_roles")
    .select("id")
    .eq("is_super_admin", true)
    .eq("is_active", true);

  const superRoleIds = new Set((superRoles ?? []).map((r) => String(r.id)));
  const [{ data: activeProfiles }, { data: surRows }] = await Promise.all([
    adminClient
      .from("profiles")
      .select("id, is_staff, account_status")
      .eq("is_staff", true)
      .eq("account_status", "active"),
    adminClient.from("staff_user_roles").select("user_id, role_id"),
  ]);

  const userRolesMap = new Map<string, string[]>();
  for (const row of (surRows ?? []) as Array<{ user_id: string; role_id: string }>) {
    const arr = userRolesMap.get(row.user_id) ?? [];
    arr.push(row.role_id);
    userRolesMap.set(row.user_id, arr);
  }

  let count = 0;
  for (const p of (activeProfiles ?? []) as Array<{ id: string }>) {
    if (excludeUserId && p.id === excludeUserId) continue;
    const assigned = userRolesMap.get(p.id) ?? [];
    if (assigned.some((rid) => superRoleIds.has(rid))) {
      count++;
    }
  }
  return count;
}

async function isTargetSuperAdmin(
  adminClient: ReturnType<typeof createAdminClient>,
  userId: string
): Promise<boolean> {
  const { data: urRows } = await adminClient
    .from("staff_user_roles")
    .select("role_id, staff_roles(is_super_admin, is_active)")
    .eq("user_id", userId);

  const rows = (urRows ?? []) as Array<{
    role_id: string;
    staff_roles?: { is_super_admin?: boolean; is_active?: boolean } | Array<{ is_super_admin?: boolean; is_active?: boolean }> | null;
  }>;

  return rows.some((r) => {
    const sr = Array.isArray(r.staff_roles) ? r.staff_roles[0] : r.staff_roles;
    return Boolean(sr?.is_super_admin && sr?.is_active !== false);
  });
}

const inviteSchema = z.object({
  fullName: z.string().trim().min(2, "Enter the staff member's full name.").max(120),
  email: z.string().trim().email("Enter a valid email address.").max(180),
  phone: z.string().trim().max(40).optional(),
  department: z.string().trim().min(2, "Specify a department.").max(80),
  roleIds: z.array(z.string().uuid()),
  directPermissions: z.array(z.string()).default([]),
  expiresInHours: z.number().int().min(1).max(336).optional(),
  replaceExisting: z.boolean().optional(),
});

export async function inviteStaffMemberAction(input: {
  fullName: string;
  email: string;
  phone?: string;
  department: string;
  roleIds: string[];
  directPermissions?: string[];
  expiresInHours?: number;
  replaceExisting?: boolean;
}): Promise<TeamActionResult> {
  let actor;
  try {
    actor = await requireSuperAdminAction();
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Only an active Super Admin may invite staff members." };
  }

  const parsed = inviteSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Invalid invitation details." };
  }

  const normalizedEmail = parsed.data.email.toLowerCase();
  const safeDirectPerms = Array.from(
    new Set(
      parsed.data.directPermissions.filter(
        (p) => isValidGranularPermission(p) && !isRetiredPermission(p)
      )
    )
  );

  if (parsed.data.roleIds.length === 0 && safeDirectPerms.length === 0) {
    return { error: "Assign at least one role or explicit permission." };
  }

  try {
    const adminClient = createAdminClient();

    // Verify all requested roles exist and are active
    let roleNames: string[] = [];
    if (parsed.data.roleIds.length > 0) {
      const uniqueRoleIds = Array.from(new Set(parsed.data.roleIds));
      const { data: selectedRoles, error: roleErr } = await adminClient
        .from("staff_roles")
        .select("id, name, is_super_admin, is_active")
        .in("id", uniqueRoleIds);

      if (roleErr) {
        if (isStaffSchemaPendingError(roleErr.message)) {
          return { error: "Staff RBAC tables are pending migration approval." };
        }
        return { error: roleErr.message };
      }

      const activeSelected = (selectedRoles ?? []).filter((r) => r.is_active !== false);
      if (activeSelected.length !== uniqueRoleIds.length) {
        return { error: "One or more selected roles are inactive or do not exist." };
      }
      if (activeSelected.some((r) => r.is_super_admin) && !actor.isSuperAdmin) {
        return { error: "Only an active Super Admin can invite another Super Admin." };
      }
      roleNames = activeSelected.map((r) => String(r.name));
    }

    // Check existing profile (block active staff duplicates and prevent customer-account conversion)
    const { data: existingProfile } = await adminClient
      .from("profiles")
      .select("id, is_staff, account_status")
      .ilike("email", normalizedEmail)
      .maybeSingle();

    if (existingProfile && existingProfile.is_staff === false) {
      return {
        error:
          "This email already belongs to a customer account and cannot be invited to the staff portal. Use a dedicated work email address.",
      };
    }

    if (
      existingProfile &&
      existingProfile.is_staff &&
      (existingProfile.account_status ?? "active") === "active"
    ) {
      return {
        error: "An active staff account already exists for this email. Edit their profile instead.",
      };
    }

    // Check existing pending invite
    const { data: existingPending } = await adminClient
      .from("staff_invitations")
      .select("id, expires_at")
      .ilike("email", normalizedEmail)
      .eq("status", "pending")
      .maybeSingle();

    let replacedExistingPending: { id: string; previousStatus: "pending" | "expired" } | null =
      null;

    if (existingPending) {
      const stillValid = new Date(existingPending.expires_at).getTime() > Date.now();
      if (stillValid && !parsed.data.replaceExisting) {
        return {
          error:
            "A valid pending invitation already exists for this email. Revoke it first or resend.",
        };
      }
      await adminClient
        .from("staff_invitations")
        .update({
          status: "revoked",
          revoked_at: new Date().toISOString(),
        })
        .eq("id", existingPending.id);
      replacedExistingPending = {
        id: existingPending.id,
        previousStatus: stillValid ? "pending" : "expired",
      };
    }

    const ttlHours = parsed.data.expiresInHours ?? DEFAULT_INVITATION_TTL_HOURS;
    const { rawToken, tokenHash } = generateInvitationToken();
    const expiresAtIso = new Date(Date.now() + ttlHours * 3600 * 1000).toISOString();

    const { data: inv, error: invErr } = await adminClient
      .from("staff_invitations")
      .insert({
        email: normalizedEmail,
        full_name: parsed.data.fullName,
        phone: parsed.data.phone?.trim() || null,
        department: parsed.data.department,
        token_hash: tokenHash,
        assigned_role_ids: parsed.data.roleIds,
        assigned_permissions: safeDirectPerms,
        invited_by: actor.id,
        invited_by_name: actor.fullName || actor.email,
        status: "pending",
        expires_at: expiresAtIso,
      })
      .select("id")
      .single();

    if (invErr || !inv) {
      return { error: invErr?.message ?? "Failed to create invitation." };
    }

    const activationUrl = `${getStaffPortalBaseUrl()}/staff/activate?token=${encodeURIComponent(
      rawToken
    )}`;
    const emailPayload = buildStaffInvitationEmail({
      recipientName: parsed.data.fullName,
      recipientEmail: normalizedEmail,
      department: parsed.data.department,
      roleNames: roleNames.length > 0 ? roleNames : ["Custom Permission Set"],
      activationUrl,
      expiresHours: ttlHours,
      expiresAtIso,
      invitedByName: actor.fullName || actor.email,
    });

    const emailRes = await sendTransactionalEmail({
      to: normalizedEmail,
      subject: emailPayload.subject,
      html: emailPayload.html,
      text: emailPayload.text,
    });

    if (emailRes.status === "failed") {
      // Remove unsent invitation and restore any replaced prior invite cleanly
      await adminClient.from("staff_invitations").delete().eq("id", inv.id);
      if (replacedExistingPending) {
        await adminClient
          .from("staff_invitations")
          .update({
            status: replacedExistingPending.previousStatus,
            revoked_at: null,
          })
          .eq("id", replacedExistingPending.id);
      }

      await logActivity({
        userId: actor.id,
        section: "cms",
        action: "failed to deliver staff invitation",
        entityType: "staff_invitation",
        entityId: inv.id,
        entityName: `${parsed.data.fullName} (${normalizedEmail})`,
        actorName: actor.fullName,
        actorEmail: actor.email,
        department: actor.department,
        outcome: "failed",
        metadata: {
          targetEmail: normalizedEmail,
          targetDepartment: parsed.data.department,
          roleNames,
          emailStatus: "failed",
          errorSummary: emailRes.error || "Resend provider error",
        },
      });

      revalidateTeamPaths();
      return {
        error:
          "Invitation email delivery failed via Resend. No pending invitation was committed — check Resend configuration and retry.",
        emailStatus: "failed",
      };
    }

    await logActivity({
      userId: actor.id,
      section: "cms",
      action: "invited staff member",
      entityType: "staff_invitation",
      entityId: inv.id,
      entityName: `${parsed.data.fullName} (${normalizedEmail})`,
      actorName: actor.fullName,
      actorEmail: actor.email,
      department: actor.department,
      outcome: "success",
      metadata: {
        targetEmail: normalizedEmail,
        targetDepartment: parsed.data.department,
        roleNames,
        emailStatus: emailRes.status,
        providerId: emailRes.providerId ?? null,
      },
    });

    revalidateTeamPaths();

    return {
      success: true,
      emailStatus: emailRes.status,
      emailPreviewUrl:
        emailRes.status === "not_configured" && !isResendConfigured()
          ? activationUrl
          : undefined,
      message:
        emailRes.status === "sent"
          ? `Invitation sent to ${normalizedEmail}.`
          : `Invitation recorded for ${normalizedEmail}. Email delivery is disabled in this environment — share the single-use activation link securely.`,
    };
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Failed to invite staff member." };
  }
}

const resendInviteSchema = z.object({
  invitationId: z.string().uuid("Invalid invitation ID."),
  expiresInHours: z.number().int().min(1).max(336).optional(),
});

export async function resendStaffInvitationAction(input: {
  invitationId: string;
  expiresInHours?: number;
}): Promise<TeamActionResult & { cooldownSeconds?: number }> {
  let actor;
  try {
    actor = await requireSuperAdminAction();
  } catch (err: unknown) {
    return {
      error:
        err instanceof Error
          ? err.message
          : "Only an active Super Admin may resend staff invitations.",
    };
  }

  const parsed = resendInviteSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Invalid invitation details." };
  }

  try {
    const adminClient = createAdminClient();
    const res = await resendOrReissueStaffInvitationCore({
      actor: {
        id: actor.id,
        email: actor.email,
        fullName: actor.fullName,
        department: actor.department,
        isSuperAdmin: actor.isSuperAdmin,
      },
      invitationId: parsed.data.invitationId,
      expiresInHours: parsed.data.expiresInHours,
      sendEmail: sendTransactionalEmail,
      isEmailProviderConfigured: isResendConfigured,
      store: {
        async getInvitationById(id) {
          const { data } = await adminClient
            .from("staff_invitations")
            .select(
              "id, email, full_name, phone, department, token_hash, assigned_role_ids, assigned_permissions, status, invited_by, invited_by_name, expires_at, accepted_at, revoked_at"
            )
            .eq("id", id)
            .maybeSingle();
          return (data as StaffInvitationRecordRow | null) ?? null;
        },
        async getProfileByEmail(email) {
          const { data } = await adminClient
            .from("profiles")
            .select("id, is_staff, account_status")
            .ilike("email", email)
            .maybeSingle();
          return data
            ? {
                id: String(data.id),
                is_staff:
                  typeof data.is_staff === "boolean" ? data.is_staff : null,
                account_status: data.account_status
                  ? String(data.account_status)
                  : null,
              }
            : null;
        },
        async getActiveRolesByIds(roleIds) {
          const { data } = await adminClient
            .from("staff_roles")
            .select("id, name, is_active")
            .in("id", roleIds);
          return (data ?? []).map((r) => ({
            id: String(r.id),
            name: String(r.name),
            is_active: typeof r.is_active === "boolean" ? r.is_active : null,
          }));
        },
        async updateInvitationPendingToken({
          invitationId,
          tokenHash,
          expiresAtIso,
          invitedById,
          invitedByName,
        }) {
          const { data, error } = await adminClient
            .from("staff_invitations")
            .update({
              status: "pending",
              token_hash: tokenHash,
              expires_at: expiresAtIso,
              invited_by: invitedById,
              invited_by_name: invitedByName,
            })
            .eq("id", invitationId)
            .in("status", ["pending", "expired"])
            .select("id")
            .maybeSingle();
          if (error) return { updated: false, error: error.message };
          return { updated: Boolean(data) };
        },
        async restoreInvitationSnapshot(invitationId, snapshot) {
          await adminClient
            .from("staff_invitations")
            .update({
              status: snapshot.status,
              token_hash: snapshot.token_hash,
              expires_at: snapshot.expires_at,
              invited_by: snapshot.invited_by,
              invited_by_name: snapshot.invited_by_name,
            })
            .eq("id", invitationId);
        },
        async logActivity(entry) {
          await logActivity({
            userId: entry.userId,
            section: "cms",
            action: entry.action,
            entityType: "staff_invitation",
            entityId: entry.entityId,
            entityName: entry.entityName,
            actorName: entry.actorName,
            actorEmail: entry.actorEmail,
            department: entry.department,
            outcome: entry.outcome,
            metadata: entry.metadata,
          });
        },
      },
    });

    revalidateTeamPaths();
    return res;
  } catch (err: unknown) {
    return {
      error:
        err instanceof Error ? err.message : "Failed to resend staff invitation.",
    };
  }
}

export async function revokeStaffInvitationAction(
  invitationId: string
): Promise<TeamActionResult> {
  let actor;
  try {
    actor = await requireSuperAdminAction();
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Only an active Super Admin may revoke invitations." };
  }

  try {
    const adminClient = createAdminClient();
    const { data: inv, error: fetchErr } = await adminClient
      .from("staff_invitations")
      .select("id, email, full_name, status")
      .eq("id", invitationId)
      .maybeSingle();

    if (fetchErr || !inv) {
      return { error: fetchErr?.message ?? "Invitation not found." };
    }
    if (inv.status !== "pending") {
      return { error: `Invitation is already ${inv.status}.` };
    }

    const { error: updErr } = await adminClient
      .from("staff_invitations")
      .update({
        status: "revoked",
        revoked_at: new Date().toISOString(),
      })
      .eq("id", invitationId);

    if (updErr) return { error: updErr.message };

    await logActivity({
      userId: actor.id,
      section: "cms",
      action: "revoked staff invitation",
      entityType: "staff_invitation",
      entityId: inv.id,
      entityName: `${inv.full_name} (${inv.email})`,
      actorName: actor.fullName,
      actorEmail: actor.email,
      department: actor.department,
    });

    revalidateTeamPaths();
    return { success: true, message: `Invitation for ${inv.email} revoked.` };
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Failed to revoke invitation." };
  }
}

export async function updateStaffAccessAction(input: {
  staffId: string;
  department: string;
  roleIds: string[];
  directPermissions: string[];
}): Promise<TeamActionResult> {
  let actor;
  try {
    actor = await requirePermissionAction("team.manage");
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Forbidden" };
  }

  if (!input.staffId) return { error: "Missing staff ID." };
  if (input.staffId === actor.id) {
    return {
      error: "Self-escalation and self-modification are blocked. Another Super Admin must update your access.",
    };
  }

  const department = input.department.trim();
  if (department.length < 2) {
    return { error: "Specify a valid department name." };
  }

  const safeDirectPerms = Array.from(
    new Set(
      input.directPermissions.filter(
        (p) => isValidGranularPermission(p) && !isRetiredPermission(p)
      )
    )
  );
  const safeRoleIds = Array.from(new Set(input.roleIds.filter(Boolean)));

  try {
    const adminClient = createAdminClient();
    const { data: targetProfile, error: profErr } = await adminClient
      .from("profiles")
      .select("id, email, full_name, is_staff, account_status, department, session_version")
      .eq("id", input.staffId)
      .maybeSingle();

    if (profErr || !targetProfile || !targetProfile.is_staff) {
      return { error: profErr?.message ?? "Staff member not found." };
    }

    const currentlySuperAdmin = await isTargetSuperAdmin(adminClient, input.staffId);
    if (currentlySuperAdmin && !actor.isSuperAdmin) {
      return { error: "Only an active Super Admin can edit another Super Admin's permissions." };
    }

    let selectedRoles: Array<{ id: string; name: string; is_super_admin: boolean }> = [];
    if (safeRoleIds.length > 0) {
      const { data: roleRows, error: roleErr } = await adminClient
        .from("staff_roles")
        .select("id, name, is_super_admin, is_active")
        .in("id", safeRoleIds);
      if (roleErr) return { error: roleErr.message };
      selectedRoles = (roleRows ?? [])
        .filter((r) => r.is_active !== false)
        .map((r) => ({
          id: String(r.id),
          name: String(r.name),
          is_super_admin: Boolean(r.is_super_admin),
        }));
      if (selectedRoles.length !== safeRoleIds.length) {
        return { error: "One or more selected roles are inactive or do not exist." };
      }
    }

    const willBeSuperAdmin = selectedRoles.some((r) => r.is_super_admin);
    if (willBeSuperAdmin && !actor.isSuperAdmin) {
      return { error: "Only an active Super Admin can assign Super Admin privileges." };
    }

    // Never allow demoting the last active Super Admin
    if (
      currentlySuperAdmin &&
      !willBeSuperAdmin &&
      (targetProfile.account_status ?? "active") === "active"
    ) {
      const remaining = await countActiveSuperAdmins(adminClient, input.staffId);
      if (remaining < 1) {
        return { error: "Cannot remove Super Admin from the last active Super Admin account." };
      }
    }

    // Collect effective permissions to validate governance boundaries and synchronize legacy staff_sections bridge cleanly
    let rolePerms: string[] = [];
    if (safeRoleIds.length > 0) {
      const { data: srpRows } = await adminClient
        .from("staff_role_permissions")
        .select("permission")
        .in("role_id", safeRoleIds);
      rolePerms = (srpRows ?? []).map((r) => String(r.permission));
    }

    const combinedPermissions = willBeSuperAdmin
      ? [...ALL_GRANULAR_PERMISSIONS]
      : Array.from(new Set([...rolePerms, ...safeDirectPerms]));

    if (!actor.isSuperAdmin) {
      const [{ data: existingRoles }, { data: existingDirect }] = await Promise.all([
        adminClient.from("staff_user_roles").select("role_id").eq("user_id", input.staffId),
        adminClient.from("staff_permissions").select("permission").eq("user_id", input.staffId),
      ]);
      const existingRoleIds = (existingRoles ?? []).map((r) => String(r.role_id));
      let existingRolePerms: string[] = [];
      if (existingRoleIds.length > 0) {
        const { data: erp } = await adminClient
          .from("staff_role_permissions")
          .select("permission")
          .in("role_id", existingRoleIds);
        existingRolePerms = (erp ?? []).map((r) => String(r.permission));
      }
      const existingTeamHeld = [
        ...existingRolePerms,
        ...(existingDirect ?? []).map((p) => String(p.permission)),
      ].some((p) => p.startsWith("team."));

      if (existingTeamHeld || combinedPermissions.some((p) => p.startsWith("team."))) {
        return {
          error:
            "Only an active Super Admin may manage team governance roles or unrestricted team.* permissions.",
        };
      }
    }

    const syncedSections = willBeSuperAdmin
      ? ["cms", "blog", "products", "verifications", "testimonials", "other_updates"]
      : deriveLegacySectionsFromPermissions(combinedPermissions, false);

    // Execute atomic DB replacement of roles, direct permissions, sections, and session_version bump
    const { error: rpcErr } = await adminClient.rpc("admin_replace_staff_access", {
      p_staff_id: input.staffId,
      p_actor_id: actor.id,
      p_department: department,
      p_role_ids: safeRoleIds,
      p_direct_permissions: safeDirectPerms,
      p_legacy_sections: syncedSections,
      p_bump_session: true,
    });
    if (rpcErr) {
      return { error: rpcErr.message };
    }

    await logActivity({
      userId: actor.id,
      section: "cms",
      action: "updated staff roles and permissions",
      entityType: "staff_profile",
      entityId: input.staffId,
      entityName: `${targetProfile.full_name || targetProfile.email}`,
      actorName: actor.fullName,
      actorEmail: actor.email,
      department: actor.department,
      metadata: {
        targetEmail: targetProfile.email,
        previousDepartment: targetProfile.department,
        newDepartment: department,
        roleNames: selectedRoles.map((r) => r.name),
        directPermissionCount: safeDirectPerms.length,
        effectivePermissionCount: combinedPermissions.length,
      },
    });

    revalidateTeamPaths(input.staffId);
    return {
      success: true,
      message: `Access configuration updated for ${targetProfile.full_name || targetProfile.email}.`,
    };
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Failed to update staff access." };
  }
}

export async function updateStaffAccountStatusAction(input: {
  staffId: string;
  status: Extract<StaffAccountStatus, "active" | "suspended" | "deactivated">;
  reason?: string;
}): Promise<TeamActionResult> {
  let actor;
  try {
    actor = await requirePermissionAction("team.manage");
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Forbidden" };
  }

  if (!input.staffId) return { error: "Missing staff ID." };
  if (input.staffId === actor.id) {
    return { error: "You cannot suspend or deactivate your own administrator account." };
  }

  const cleanReason = input.reason?.trim() || "";
  if ((input.status === "suspended" || input.status === "deactivated") && cleanReason.length < 4) {
    return { error: "Provide an operational reason (at least 4 characters) for the audit log." };
  }

  try {
    const adminClient = createAdminClient();
    const { data: targetProfile, error: profErr } = await adminClient
      .from("profiles")
      .select("id, email, full_name, is_staff, account_status, session_version")
      .eq("id", input.staffId)
      .maybeSingle();

    if (profErr || !targetProfile || !targetProfile.is_staff) {
      return { error: profErr?.message ?? "Staff member not found." };
    }

    const currentlySuperAdmin = await isTargetSuperAdmin(adminClient, input.staffId);
    if (currentlySuperAdmin && !actor.isSuperAdmin) {
      return { error: "Only an active Super Admin can change another Super Admin's status." };
    }

    if (!actor.isSuperAdmin) {
      const [{ data: existingRoles }, { data: existingDirect }] = await Promise.all([
        adminClient.from("staff_user_roles").select("role_id").eq("user_id", input.staffId),
        adminClient.from("staff_permissions").select("permission").eq("user_id", input.staffId),
      ]);
      const roleIdsHeld = (existingRoles ?? []).map((r) => String(r.role_id));
      let rolePermsHeld: string[] = [];
      if (roleIdsHeld.length > 0) {
        const { data: rpRows } = await adminClient
          .from("staff_role_permissions")
          .select("permission")
          .in("role_id", roleIdsHeld);
        rolePermsHeld = (rpRows ?? []).map((r) => String(r.permission));
      }
      const holdsTeamPerms = [
        ...rolePermsHeld,
        ...(existingDirect ?? []).map((p) => String(p.permission)),
      ].some((p) => p.startsWith("team."));
      if (holdsTeamPerms) {
        return {
          error: "Only an active Super Admin can suspend, deactivate, or reactivate team governance staff.",
        };
      }
    }

    if (
      currentlySuperAdmin &&
      input.status !== "active" &&
      (targetProfile.account_status ?? "active") === "active"
    ) {
      const remaining = await countActiveSuperAdmins(adminClient, input.staffId);
      if (remaining < 1) {
        return { error: "Cannot suspend or deactivate the last active Super Admin account." };
      }
    }

    const nowIso = new Date().toISOString();
    const profilePatch: Record<string, unknown> = {
      account_status: input.status,
      status_reason: cleanReason || null,
      session_version: Number(targetProfile.session_version ?? 1) + 1,
    };

    if (input.status === "suspended") {
      profilePatch.suspended_at = nowIso;
    } else if (input.status === "deactivated") {
      profilePatch.deactivated_at = nowIso;
    } else {
      profilePatch.activated_at = nowIso;
      profilePatch.suspended_at = null;
      profilePatch.deactivated_at = null;
    }

    const { error: updErr } = await adminClient
      .from("profiles")
      .update(profilePatch)
      .eq("id", input.staffId);

    if (updErr) return { error: updErr.message };

    // Immediately enforce or lift Supabase Auth login ban alongside profile lockout
    try {
      await adminClient.auth.admin.updateUserById(input.staffId, {
        ban_duration: input.status === "active" ? "none" : "876000h",
      });
    } catch (authErr) {
      console.warn("Non-fatal auth ban sync warning:", authErr);
    }

    const actionWord =
      input.status === "suspended"
        ? "suspended staff account"
        : input.status === "deactivated"
        ? "deactivated staff account"
        : "reactivated staff account";

    await logActivity({
      userId: actor.id,
      section: "cms",
      action: actionWord,
      entityType: "staff_profile",
      entityId: input.staffId,
      entityName: `${targetProfile.full_name || targetProfile.email}`,
      actorName: actor.fullName,
      actorEmail: actor.email,
      department: actor.department,
      metadata: {
        targetEmail: targetProfile.email,
        previousStatus: targetProfile.account_status,
        newStatus: input.status,
        reason: cleanReason || null,
      },
    });

    revalidateTeamPaths(input.staffId);
    return {
      success: true,
      message: `${targetProfile.full_name || targetProfile.email} status set to ${input.status}.`,
    };
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Failed to update staff status." };
  }
}

const upsertRoleSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2, "Enter a role name (min 2 characters).").max(80),
  slug: z.string().trim().max(80).optional(),
  description: z.string().trim().max(300).optional(),
  department: z.string().trim().min(2, "Specify a department.").max(80),
  isActive: z.boolean().default(true),
  permissions: z.array(z.string()),
});

export async function upsertStaffRoleAction(input: {
  id?: string;
  name: string;
  slug?: string;
  description?: string;
  department: string;
  isActive?: boolean;
  permissions: string[];
}): Promise<TeamActionResult> {
  let actor;
  try {
    actor = await requireAnyPermissionAction(["team.roles.manage", "team.manage"]);
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Forbidden" };
  }

  const parsed = upsertRoleSchema.safeParse({
    ...input,
    isActive: input.isActive ?? true,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Invalid role data." };
  }

  const safePerms = Array.from(
    new Set(
      parsed.data.permissions.filter(
        (p) => isValidGranularPermission(p) && !isRetiredPermission(p)
      )
    )
  );

  if (!actor.isSuperAdmin && safePerms.some((p) => p.startsWith("team."))) {
    return {
      error: "Only an active Super Admin can assign team governance permissions (team.*) to a role.",
    };
  }

  try {
    const adminClient = createAdminClient();
    let roleId = parsed.data.id;
    let isSuperAdminRole = false;

    if (roleId) {
      const { data: existing, error: exErr } = await adminClient
        .from("staff_roles")
        .select("id, slug, is_super_admin, is_system")
        .eq("id", roleId)
        .maybeSingle();
      if (exErr || !existing) {
        return { error: exErr?.message ?? "Role not found." };
      }
      isSuperAdminRole = Boolean(existing.is_super_admin);
      if (isSuperAdminRole && !actor.isSuperAdmin) {
        return { error: "Only an active Super Admin can edit the Super Admin role." };
      }
      if (!actor.isSuperAdmin) {
        const { data: existingRolePerms } = await adminClient
          .from("staff_role_permissions")
          .select("permission")
          .eq("role_id", roleId);
        if ((existingRolePerms ?? []).some((p) => String(p.permission).startsWith("team."))) {
          return {
            error: "Only an active Super Admin can edit a role holding team governance permissions.",
          };
        }
      }
      if (isSuperAdminRole && !parsed.data.isActive) {
        return { error: "The Super Admin role cannot be deactivated." };
      }

      const { error: updErr } = await adminClient
        .from("staff_roles")
        .update({
          name: parsed.data.name,
          description: parsed.data.description || null,
          department: parsed.data.department,
          is_active: isSuperAdminRole ? true : parsed.data.isActive,
        })
        .eq("id", roleId);
      if (updErr) return { error: updErr.message };
    } else {
      const generatedSlug = (
        parsed.data.slug?.trim() ||
        parsed.data.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "_")
          .replace(/^_|_$/g, "")
      ).slice(0, 60);

      if (!generatedSlug || generatedSlug === "super_admin") {
        return { error: "Choose a unique non-reserved role slug." };
      }

      const { data: inserted, error: insErr } = await adminClient
        .from("staff_roles")
        .insert({
          slug: generatedSlug,
          name: parsed.data.name,
          description: parsed.data.description || null,
          department: parsed.data.department,
          is_system: false,
          is_super_admin: false,
          is_active: parsed.data.isActive,
          created_by: actor.id,
        })
        .select("id")
        .single();

      if (insErr || !inserted) {
        return { error: insErr?.message ?? "Failed to create role." };
      }
      roleId = inserted.id;
    }

    const permsToSave = isSuperAdminRole ? [...ALL_GRANULAR_PERMISSIONS] : safePerms;
    const { error: rolePermRpcErr } = await adminClient.rpc("admin_replace_role_permissions", {
      p_role_id: roleId,
      p_permissions: permsToSave,
    });
    if (rolePermRpcErr) {
      return { error: rolePermRpcErr.message };
    }

    // Sync staff_sections bridge & bump sessions atomically for any users carrying this role
    const { data: assignedUsers } = await adminClient
      .from("staff_user_roles")
      .select("user_id")
      .eq("role_id", roleId);

    for (const row of (assignedUsers ?? []) as Array<{ user_id: string }>) {
      const [{ data: uRoles }, { data: uDirect }] = await Promise.all([
        adminClient
          .from("staff_user_roles")
          .select("role_id, staff_roles(is_super_admin, is_active)")
          .eq("user_id", row.user_id),
        adminClient
          .from("staff_permissions")
          .select("permission")
          .eq("user_id", row.user_id),
      ]);

      const allRoleIds = (uRoles ?? []).map((ur) => String(ur.role_id));
      const activeRoleIds = (uRoles ?? [])
        .filter((ur) => {
          const sr = Array.isArray(ur.staff_roles) ? ur.staff_roles[0] : ur.staff_roles;
          return sr?.is_active !== false;
        })
        .map((ur) => String(ur.role_id));

      const hasSuper = (uRoles ?? []).some((ur) => {
        const sr = Array.isArray(ur.staff_roles) ? ur.staff_roles[0] : ur.staff_roles;
        return Boolean(sr?.is_super_admin && sr?.is_active !== false);
      });

      let rPerms: string[] = [];
      if (activeRoleIds.length > 0) {
        const { data: rp } = await adminClient
          .from("staff_role_permissions")
          .select("permission")
          .in("role_id", activeRoleIds);
        rPerms = (rp ?? []).map((x) => String(x.permission));
      }

      const directPermStrings = (uDirect ?? []).map((x) => String(x.permission));
      const combined = hasSuper
        ? [...ALL_GRANULAR_PERMISSIONS]
        : Array.from(new Set([...rPerms, ...directPermStrings]));
      const nextSections = hasSuper
        ? ["cms", "blog", "products", "verifications", "testimonials", "other_updates"]
        : deriveLegacySectionsFromPermissions(combined, false);

      await adminClient.rpc("admin_replace_staff_access", {
        p_staff_id: row.user_id,
        p_actor_id: actor.id,
        p_department: "",
        p_role_ids: allRoleIds,
        p_direct_permissions: directPermStrings,
        p_legacy_sections: nextSections,
        p_bump_session: row.user_id !== actor.id,
      });
    }

    await logActivity({
      userId: actor.id,
      section: "cms",
      action: parsed.data.id ? "updated staff role" : "created staff role",
      entityType: "staff_role",
      entityId: roleId,
      entityName: parsed.data.name,
      actorName: actor.fullName,
      actorEmail: actor.email,
      department: actor.department,
      metadata: {
        roleDepartment: parsed.data.department,
        permissionCount: permsToSave.length,
        isActive: parsed.data.isActive,
      },
    });

    revalidateTeamPaths();
    return {
      success: true,
      roleId,
      message: parsed.data.id
        ? `Role "${parsed.data.name}" updated.`
        : `Role "${parsed.data.name}" created.`,
    };
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Failed to save role." };
  }
}

export async function deleteStaffRoleAction(roleId: string): Promise<TeamActionResult> {
  let actor;
  try {
    actor = await requireAnyPermissionAction(["team.roles.manage", "team.manage"]);
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Forbidden" };
  }

  try {
    const adminClient = createAdminClient();
    const { data: role, error: rErr } = await adminClient
      .from("staff_roles")
      .select("id, name, is_system, is_super_admin")
      .eq("id", roleId)
      .maybeSingle();

    if (rErr || !role) {
      return { error: rErr?.message ?? "Role not found." };
    }
    if (role.is_system || role.is_super_admin) {
      return { error: "System-critical roles such as Super Admin cannot be deleted." };
    }

    if (!actor.isSuperAdmin) {
      const { data: rolePerms } = await adminClient
        .from("staff_role_permissions")
        .select("permission")
        .eq("role_id", roleId);
      if ((rolePerms ?? []).some((p) => String(p.permission).startsWith("team."))) {
        return {
          error: "Only an active Super Admin may delete roles containing team governance permissions.",
        };
      }
    }

    const { count } = await adminClient
      .from("staff_user_roles")
      .select("user_id", { count: "exact", head: true })
      .eq("role_id", roleId);

    if ((count ?? 0) > 0) {
      return {
        error: `Reassign all ${count} staff member(s) out of "${role.name}" before deleting it.`,
      };
    }

    const { error: delErr } = await adminClient.from("staff_roles").delete().eq("id", roleId);
    if (delErr) return { error: delErr.message };

    await logActivity({
      userId: actor.id,
      section: "cms",
      action: "deleted staff role",
      entityType: "staff_role",
      entityId: roleId,
      entityName: String(role.name),
      actorName: actor.fullName,
      actorEmail: actor.email,
      department: actor.department,
    });

    revalidateTeamPaths();
    return { success: true, message: `Role "${role.name}" deleted.` };
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : "Failed to delete role." };
  }
}
