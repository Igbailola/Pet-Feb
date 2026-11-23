"use server";

import crypto from "node:crypto";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { logActivity } from "@/lib/activity-log";
import { sendTransactionalEmail } from "@/services/resend";
import type { EmailDeliveryStatus } from "@/services/buy-small/types";
import { buildStaffInvitationEmail, buildStaffRequestDecisionEmail } from "@/emails/staff-onboarding";
import {
  generateInvitationToken,
  hashInvitationToken,
  getStaffPortalBaseUrl,
  DEFAULT_INVITATION_TTL_HOURS,
  deriveLegacySectionsFromPermissions,
} from "@/services/staff/invitations";
import { requireSuperAdminAction } from "@/lib/require-section";
import { isValidGranularPermission } from "@/lib/rbac";

const accessRequestSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name (min 2 characters).").max(120),
  email: z.string().trim().email("Enter a valid work email address.").max(180),
  phone: z.string().trim().max(40).optional(),
  department: z.string().trim().min(2, "Select or enter your intended department.").max(80),
  requestedResponsibilities: z
    .string()
    .trim()
    .min(6, "Describe the role or responsibilities requested.")
    .max(500),
  message: z.string().trim().max(1000).optional(),
});

export type OnboardingActionResult = {
  success?: boolean;
  error?: string;
  message?: string;
  emailStatus?: EmailDeliveryStatus;
};

// Best-effort single-instance in-memory sliding-window limiter for public access requests.
// Note: serverless runtimes without shared Redis only enforce per-isolate limits; DB partial
// unique indexes also prevent duplicate pending requests across all instances.
const ACCESS_REQUEST_WINDOW_MS = 15 * 60 * 1000;
const ACCESS_REQUEST_MAX_PER_IP = 5;
const ACCESS_REQUEST_MAX_PER_EMAIL = 2;

const globalLimiterStore = globalThis as unknown as {
  __petfebAccessRequestHits?: Map<string, number[]>;
};

function isAccessRequestRateLimited(key: string, maxHits: number, now = Date.now()): boolean {
  if (!globalLimiterStore.__petfebAccessRequestHits) {
    globalLimiterStore.__petfebAccessRequestHits = new Map<string, number[]>();
  }
  const store = globalLimiterStore.__petfebAccessRequestHits;
  if (store.size > 2000) {
    for (const [k, stamps] of store.entries()) {
      if (stamps.every((ts) => now - ts > ACCESS_REQUEST_WINDOW_MS)) {
        store.delete(k);
      }
    }
  }
  const recent = (store.get(key) ?? []).filter((ts) => now - ts <= ACCESS_REQUEST_WINDOW_MS);
  if (recent.length >= maxHits) {
    store.set(key, recent);
    return true;
  }
  recent.push(now);
  store.set(key, recent);
  return false;
}

async function resolveRequesterKey(): Promise<string> {
  try {
    const h = await headers();
    const fwd = h.get("x-forwarded-for") || h.get("x-real-ip") || "unknown-ip";
    const ip = fwd.split(",")[0]?.trim() || "unknown-ip";
    const ua = h.get("user-agent") || "unknown-ua";
    return crypto.createHash("sha256").update(`${ip}|${ua}`).digest("hex");
  } catch {
    return "local-invocation";
  }
}

const NEUTRAL_ACCESS_REQUEST_SUCCESS_MESSAGE =
  "Your access request has been recorded for Super Admin review. Qualified requests receive an activation link by email; no administrator access is granted automatically.";

/**
 * Public action: prospective staff submits an unprivileged access request.
 * Never grants administrator access, roles, permissions, or auth credentials,
 * and never enumerates existing pending or staff emails.
 */
export async function submitStaffAccessRequestAction(input: {
  fullName: string;
  email: string;
  phone?: string;
  department: string;
  requestedResponsibilities: string;
  message?: string;
}): Promise<OnboardingActionResult> {
  const parsed = accessRequestSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Please check the submitted details." };
  }

  const normalizedEmail = parsed.data.email.toLowerCase();
  const requesterKey = await resolveRequesterKey();
  const emailHash = crypto.createHash("sha256").update(normalizedEmail).digest("hex");

  if (
    isAccessRequestRateLimited(`ip:${requesterKey}`, ACCESS_REQUEST_MAX_PER_IP) ||
    isAccessRequestRateLimited(`email:${emailHash}`, ACCESS_REQUEST_MAX_PER_EMAIL)
  ) {
    return {
      error: "Too many access request attempts detected. Please wait several minutes before trying again.",
    };
  }

  const supabase = await createClient();

  const { error } = await supabase.from("staff_access_requests").insert({
    full_name: parsed.data.fullName,
    email: normalizedEmail,
    phone: parsed.data.phone?.trim() || null,
    department: parsed.data.department,
    requested_responsibilities: parsed.data.requestedResponsibilities,
    message: parsed.data.message?.trim() || null,
    status: "pending",
  });

  if (error) {
    if (/does not exist|schema cache/i.test(error.message)) {
      return {
        error:
          "Staff access requests database table is pending migration approval. Contact Pet-Feb Administration directly.",
      };
    }
    // Unique pending email index (23505): return identical neutral response to prevent email enumeration
    if (error.code === "23505" || /duplicate key/i.test(error.message)) {
      return {
        success: true,
        message: NEUTRAL_ACCESS_REQUEST_SUCCESS_MESSAGE,
      };
    }
    return { error: "Unable to submit access request right now. Please try again." };
  }

  revalidatePath("/admin/team");
  revalidatePath("/admin/team/requests");

  return {
    success: true,
    message: NEUTRAL_ACCESS_REQUEST_SUCCESS_MESSAGE,
  };
}

/**
 * Super Admin action: Review & approve or reject a staff access request,
 * optionally issuing a secure single-use invitation upon approval.
 */
export async function reviewStaffAccessRequestAction(input: {
  requestId: string;
  decision: "approved" | "rejected";
  reviewerNote?: string;
  assignedRoleIds?: string[];
  assignedPermissions?: string[];
  departmentOverride?: string;
  expiresHours?: number;
}): Promise<OnboardingActionResult & { invitationId?: string; emailPreviewUrl?: string }> {
  const superAdmin = await requireSuperAdminAction();
  const adminClient = createAdminClient();

  const { data: reqRow, error: fetchErr } = await adminClient
    .from("staff_access_requests")
    .select("*")
    .eq("id", input.requestId)
    .maybeSingle();

  if (fetchErr || !reqRow) {
    return { error: fetchErr?.message || "Access request not found." };
  }
  if (reqRow.status !== "pending") {
    return { error: `Request has already been ${reqRow.status}.` };
  }
  if (reqRow.email.toLowerCase() === superAdmin.email.toLowerCase()) {
    return { error: "You cannot review or approve your own access request." };
  }

  const nowIso = new Date().toISOString();
  const actorName = superAdmin.fullName || superAdmin.email;

  if (input.decision === "rejected") {
    const cleanNote = input.reviewerNote?.trim() || "";
    if (cleanNote.length < 5) {
      return { error: "Provide a brief reason when rejecting a staff access request." };
    }

    const { error: updErr } = await adminClient
      .from("staff_access_requests")
      .update({
        status: "rejected",
        reviewed_by: superAdmin.id,
        reviewer_name_snapshot: actorName,
        reviewer_note: cleanNote,
        decided_at: nowIso,
      })
      .eq("id", reqRow.id)
      .eq("status", "pending");

    if (updErr) return { error: updErr.message };

    const tpl = buildStaffRequestDecisionEmail({
      recipientName: reqRow.full_name,
      decision: "rejected",
      note: cleanNote,
    });
    const emailRes = await sendTransactionalEmail({
      to: reqRow.email,
      ...tpl,
    });

    await logActivity({
      userId: superAdmin.id,
      section: "cms",
      action: "rejected staff access request",
      entityType: "staff_access_request",
      entityId: reqRow.id,
      entityName: `${reqRow.full_name} (${reqRow.email})`,
      actorName: superAdmin.fullName,
      actorEmail: superAdmin.email,
      department: superAdmin.department,
      outcome: "success",
      metadata: { note: cleanNote, emailStatus: emailRes.status },
    });

    revalidatePath("/admin/team");
    revalidatePath("/admin/team/requests");
    return { success: true, emailStatus: emailRes.status };
  }

  // Approval path requires at least one role or explicit permission
  const roleIds = Array.from(new Set((input.assignedRoleIds ?? []).filter(Boolean)));
  const directPerms = Array.from(
    new Set((input.assignedPermissions ?? []).filter((p) => isValidGranularPermission(p)))
  );
  if (roleIds.length === 0 && directPerms.length === 0) {
    return {
      error: "Assign at least one role or specific permission before approving an access request.",
    };
  }

  const department = input.departmentOverride?.trim() || reqRow.department;
  const expiresHours = Math.max(
    1,
    Math.min(168, Number(input.expiresHours) || DEFAULT_INVITATION_TTL_HOURS)
  );
  const expiresAtIso = new Date(Date.now() + expiresHours * 3600 * 1000).toISOString();

  // Prevent converting an existing customer email or duplicating an active staff profile
  const { data: existingProfile } = await adminClient
    .from("profiles")
    .select("id, is_staff, account_status")
    .ilike("email", reqRow.email)
    .maybeSingle();

  if (existingProfile && existingProfile.is_staff === false) {
    return {
      error:
        "This email already belongs to a customer account and cannot be converted into a staff portal login. Reject this request or ask the applicant for a dedicated work email.",
    };
  }
  if (
    existingProfile &&
    existingProfile.is_staff &&
    (existingProfile.account_status ?? "active") === "active"
  ) {
    return {
      error: "An active staff profile already exists for this email address.",
    };
  }

  // Fetch and validate all requested active roles
  let roleNames: string[] = [];
  if (roleIds.length > 0) {
    const { data: roleRows, error: roleFetchErr } = await adminClient
      .from("staff_roles")
      .select("id, name, is_active")
      .in("id", roleIds);
    if (roleFetchErr) return { error: roleFetchErr.message };

    const activeRoles = (roleRows ?? []).filter((r) => r.is_active !== false);
    if (activeRoles.length !== roleIds.length) {
      return { error: "One or more assigned roles do not exist or are disabled." };
    }
    roleNames = activeRoles.map((r) => String(r.name));
  }

  // Mark request approved atomically
  const { error: reqUpdErr } = await adminClient
    .from("staff_access_requests")
    .update({
      status: "approved",
      reviewed_by: superAdmin.id,
      reviewer_name_snapshot: actorName,
      reviewer_note: input.reviewerNote?.trim() || null,
      decided_at: nowIso,
    })
    .eq("id", reqRow.id)
    .eq("status", "pending");

  if (reqUpdErr) return { error: reqUpdErr.message };

  const { rawToken, tokenHash } = generateInvitationToken();

  // Revoke any older pending invitations for same email before creating new one
  await adminClient
    .from("staff_invitations")
    .update({ status: "revoked", revoked_at: nowIso })
    .ilike("email", reqRow.email)
    .eq("status", "pending");

  const { data: inv, error: invErr } = await adminClient
    .from("staff_invitations")
    .insert({
      email: reqRow.email.toLowerCase(),
      full_name: reqRow.full_name,
      phone: reqRow.phone ?? null,
      department,
      access_request_id: reqRow.id,
      token_hash: tokenHash,
      assigned_role_ids: roleIds,
      assigned_permissions: directPerms,
      status: "pending",
      invited_by: superAdmin.id,
      invited_by_name: actorName,
      expires_at: expiresAtIso,
    })
    .select("id")
    .single();

  if (invErr || !inv) {
    return { error: invErr?.message || "Failed to create invitation record." };
  }

  const activationUrl = `${getStaffPortalBaseUrl()}/staff/activate?token=${encodeURIComponent(rawToken)}`;
  const emailTpl = buildStaffInvitationEmail({
    recipientName: reqRow.full_name,
    recipientEmail: reqRow.email,
    department,
    roleNames: roleNames.length > 0 ? roleNames : ["Custom Permission Set"],
    activationUrl,
    expiresHours,
    invitedByName: actorName,
  });

  const emailRes = await sendTransactionalEmail({
    to: reqRow.email,
    ...emailTpl,
  });

  await logActivity({
    userId: superAdmin.id,
    section: "cms",
    action: "approved access request and issued invitation",
    entityType: "staff_invitation",
    entityId: inv.id,
    entityName: `${reqRow.full_name} (${reqRow.email})`,
    actorName: superAdmin.fullName,
    actorEmail: superAdmin.email,
    department: superAdmin.department,
    outcome: "success",
    metadata: {
      requestId: reqRow.id,
      roleNames,
      directPermissionCount: directPerms.length,
      emailStatus: emailRes.status,
    },
  });

  revalidatePath("/admin/team");
  revalidatePath("/admin/team/requests");
  revalidatePath("/admin/team/staff");

  return {
    success: true,
    invitationId: inv.id,
    emailStatus: emailRes.status,
    // Expose link ONLY to authenticated Super Admin when Resend is not configured for local dev/testing
    emailPreviewUrl: emailRes.status !== "sent" ? activationUrl : undefined,
    message:
      emailRes.status === "sent"
        ? `Approved request and sent single-use invitation email to ${reqRow.email}.`
        : `Approved request and created single-use invitation. Email provider status: ${emailRes.status}. Share the single-use activation link shown below in local/dev mode.`,
  };
}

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
    const { data: createdAuth, error: createAuthErr } =
      await adminClient.auth.admin.createUser({
        email: emailLower,
        password: input.password,
        email_confirm: true,
        user_metadata: { full_name: inv.full_name, phone: inv.phone },
      });

    if (createAuthErr) {
      await rollbackClaimedInvitation();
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
