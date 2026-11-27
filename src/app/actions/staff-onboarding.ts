"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import type { EmailDeliveryStatus } from "@/services/buy-small/types";
import {
  hashInvitationToken,
  deriveLegacySectionsFromPermissions,
} from "@/services/staff/invitations";
import { isValidGranularPermission } from "@/lib/rbac";

export type OnboardingActionResult = {
  success?: boolean;
  error?: string;
  message?: string;
  emailStatus?: EmailDeliveryStatus;
};

/**
 * Staff Member Self-Activation via single-use, unexpired token from invitation email.
 */
export async function activateStaffInvitationAction(input: {
  token: string;
  password: string;
  confirmPassword: string;
}): Promise<OnboardingActionResult> {
  const token = input.token?.trim() || "";
  if (!token || token.length < 16) {
    return { error: "Invalid or missing activation token." };
  }
  if (!input.password || input.password.length < 10) {
    return { error: "Password must be at least 10 characters long." };
  }
  if (input.password !== input.confirmPassword) {
    return { error: "Passwords do not match." };
  }

  const tokenHash = hashInvitationToken(token);
  const adminClient = createAdminClient();
  const nowIso = new Date().toISOString();

  // Inspect invitation first so non-actionable customer/auth states fail BEFORE claiming token
  const { data: candidateInv, error: lookupErr } = await adminClient
    .from("staff_invitations")
    .select("*")
    .eq("token_hash", tokenHash)
    .maybeSingle();

  if (lookupErr) {
    return { error: lookupErr.message };
  }
  if (!candidateInv || candidateInv.status !== "pending") {
    return {
      error:
        "This invitation link is invalid, revoked, or has already been used. Ask a Super Admin for a new invitation.",
    };
  }
  if (new Date(candidateInv.expires_at).getTime() <= Date.now()) {
    await adminClient
      .from("staff_invitations")
      .update({ status: "expired" })
      .eq("id", candidateInv.id)
      .eq("status", "pending");
    return {
      error: "This invitation link has expired. Ask a Super Admin for a new invitation.",
    };
  }

  const emailLower = String(candidateInv.email).toLowerCase();

  // Pre-check existing profile BEFORE consuming token; block customer account takeover strictly
  const { data: existingProfile, error: profLookupErr } = await adminClient
    .from("profiles")
    .select("id, is_staff, account_status")
    .ilike("email", emailLower)
    .maybeSingle();

  if (profLookupErr) {
    return { error: profLookupErr.message };
  }
  if (existingProfile && existingProfile.is_staff === false) {
    return {
      error:
        "This email already belongs to a customer account and cannot be converted to a staff account. Contact Pet-Feb Administration for an invitation with a dedicated work email.",
    };
  }

  // Atomically claim pending token right before provisioning Auth + DB
  const { data: inv, error: claimErr } = await adminClient
    .from("staff_invitations")
    .update({ status: "accepted", accepted_at: nowIso })
    .eq("id", candidateInv.id)
    .eq("status", "pending")
    .gt("expires_at", nowIso)
    .select("*")
    .maybeSingle();

  if (claimErr) {
    return { error: claimErr.message };
  }
  if (!inv) {
    return {
      error:
        "This invitation link is invalid, expired, revoked, or has already been used. Ask a Super Admin for a new invitation.",
    };
  }

  const rollbackClaimedInvitation = async () => {
    await adminClient
      .from("staff_invitations")
      .update({ status: "pending", accepted_at: null })
      .eq("id", inv.id)
      .eq("status", "accepted")
      .eq("accepted_at", nowIso);
  };

  // Provision or bind Supabase Auth user via server-only admin API
  let authUserId: string | null = null;
  let createdNewAuthUser = false;

  if (existingProfile?.id) {
    const { error: updAuthErr } = await adminClient.auth.admin.updateUserById(
      existingProfile.id,
      {
        password: input.password,
        email_confirm: true,
        ban_duration: "none",
        user_metadata: { full_name: inv.full_name, phone: inv.phone },
      }
    );
    if (updAuthErr) {
      await rollbackClaimedInvitation();
      return { error: updAuthErr.message };
    }
    authUserId = existingProfile.id;
  } else {
    // Provision Auth user unconfirmed first so `on_auth_user_verified` does not pre-insert a customer (is_staff = false) profile
    const { data: createdAuth, error: createAuthErr } =
      await adminClient.auth.admin.createUser({
        email: emailLower,
        password: input.password,
        email_confirm: false,
        user_metadata: { full_name: inv.full_name, phone: inv.phone },
      });

    if (createAuthErr) {
      await rollbackClaimedInvitation();
      if (/already|registered|exists/i.test(createAuthErr.message)) {
        return {
          error:
            "An authentication account with this email already exists and cannot be converted via invitation activation. Ask a Super Admin to use a dedicated work email.",
        };
      }
      return { error: createAuthErr.message };
    }
    authUserId = createdAuth.user?.id ?? null;
    createdNewAuthUser = Boolean(authUserId);
  }

  if (!authUserId) {
    await rollbackClaimedInvitation();
    return { error: "Could not complete account provisioning." };
  }

  // Resolve compatible legacy sections strictly from assigned roles + direct perms
  const roleIds = (inv.assigned_role_ids as string[]) ?? [];
  const directPerms = ((inv.assigned_permissions as string[]) ?? []).filter((p) =>
    isValidGranularPermission(p)
  );

  let rolePermStrings: string[] = [];
  let isSuperAdmin = false;
  if (roleIds.length > 0) {
    const [{ data: rpRows }, { data: rMeta }] = await Promise.all([
      adminClient.from("staff_role_permissions").select("permission").in("role_id", roleIds),
      adminClient.from("staff_roles").select("is_super_admin, is_active").in("id", roleIds),
    ]);
    rolePermStrings = (rpRows ?? []).map((r) => String(r.permission));
    isSuperAdmin = (rMeta ?? []).some((r) => r.is_active !== false && Boolean(r.is_super_admin));
  }

  const compatibleSections = deriveLegacySectionsFromPermissions(
    [...rolePermStrings, ...directPerms],
    isSuperAdmin
  );

  // Atomically activate staff profile, roles, direct permissions, sections & link invitation in Postgres
  const { error: activateRpcErr } = await adminClient.rpc("admin_activate_staff_account", {
    p_user_id: authUserId,
    p_email: emailLower,
    p_full_name: inv.full_name,
    p_phone: inv.phone ?? null,
    p_department: inv.department ?? null,
    p_invited_at: inv.created_at,
    p_activated_at: nowIso,
    p_invited_by: inv.invited_by ?? null,
    p_invitation_id: inv.id,
    p_role_ids: roleIds,
    p_direct_permissions: directPerms,
    p_legacy_sections: compatibleSections,
  });

  if (activateRpcErr) {
    if (createdNewAuthUser) {
      await adminClient.auth.admin.deleteUser(authUserId).catch(() => {});
    }
    await rollbackClaimedInvitation();
    return { error: activateRpcErr.message };
  }

  // Confirm email now that profiles.is_staff = true is committed
  if (createdNewAuthUser) {
    const { error: confirmErr } = await adminClient.auth.admin.updateUserById(
      authUserId,
      { email_confirm: true }
    );
    if (confirmErr) {
      await adminClient.auth.admin.deleteUser(authUserId).catch(() => {});
      await rollbackClaimedInvitation();
      return { error: confirmErr.message || "Unable to finalize staff email confirmation." };
    }
  }

  try {
    await adminClient.from("activity_logs").insert({
      user_id: authUserId,
      section: "cms",
      action: "activated staff account via invitation",
      entity_type: "staff_profile",
      entity_id: authUserId,
      entity_name: `${inv.full_name} (${emailLower})`,
      actor_name_snapshot: inv.full_name,
      actor_email_snapshot: emailLower,
      department: inv.department ?? null,
      outcome: "success",
      metadata: { invitationId: inv.id, roleCount: roleIds.length },
    });
  } catch {
    // Graceful fallback if extended activity columns missing
  }

  revalidatePath("/admin/team");
  revalidatePath("/admin/team/staff");
  revalidatePath("/admin/activity");

  return {
    success: true,
    message: "Your staff account is activated. You can now sign in with your new password.",
  };
}
