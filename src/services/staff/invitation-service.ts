import { buildStaffInvitationEmail } from "@/emails/staff-onboarding";
import {
  DEFAULT_INVITATION_TTL_HOURS,
  generateInvitationToken,
  getStaffPortalBaseUrl,
} from "@/services/staff/invitations";
import type { EmailDeliveryStatus } from "@/services/buy-small/types";
import type {
  SendTransactionalEmailInput,
  SendTransactionalEmailResult,
} from "@/services/resend";
import {
  checkCooldownLimit,
  checkSlidingWindowRateLimit,
  resetCooldownLimit,
} from "@/lib/rate-limit";

export const STAFF_INVITE_RESEND_COOLDOWN_SECONDS = 60;
const STAFF_INVITE_RESEND_WINDOW_MS = 60 * 60 * 1000;
const STAFF_INVITE_RESEND_MAX_PER_INVITE = 6;
const STAFF_INVITE_RESEND_MAX_PER_ACTOR = 20;

export interface StaffInvitationRecordRow {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  department: string | null;
  token_hash: string;
  assigned_role_ids: string[];
  assigned_permissions: string[];
  status: "pending" | "accepted" | "revoked" | "expired";
  invited_by: string | null;
  invited_by_name: string | null;
  expires_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
}

export interface StaffInvitationResendStore {
  getInvitationById: (id: string) => Promise<StaffInvitationRecordRow | null>;
  getProfileByEmail: (
    email: string
  ) => Promise<{ id: string; is_staff: boolean | null; account_status: string | null } | null>;
  getActiveRolesByIds: (
    roleIds: string[]
  ) => Promise<Array<{ id: string; name: string; is_active: boolean | null }>>;
  updateInvitationPendingToken: (input: {
    invitationId: string;
    tokenHash: string;
    expiresAtIso: string;
    invitedById: string;
    invitedByName: string;
  }) => Promise<{ updated: boolean; error?: string }>;
  restoreInvitationSnapshot: (
    invitationId: string,
    snapshot: {
      status: "pending" | "expired";
      token_hash: string;
      expires_at: string;
      invited_by: string | null;
      invited_by_name: string | null;
    }
  ) => Promise<void>;
  logActivity: (input: {
    userId: string;
    action: string;
    entityId: string;
    entityName: string;
    actorName: string | null;
    actorEmail: string;
    department: string | null;
    outcome: "success" | "failed" | "denied";
    metadata: Record<string, unknown>;
  }) => Promise<void>;
}

export interface ResendStaffInvitationCoreResult {
  success?: boolean;
  error?: string;
  message?: string;
  emailStatus?: EmailDeliveryStatus;
  emailPreviewUrl?: string;
  cooldownSeconds?: number;
  expiresAt?: string;
}

export async function resendOrReissueStaffInvitationCore(input: {
  actor: {
    id: string;
    email: string;
    fullName: string | null;
    department: string | null;
    isSuperAdmin: boolean;
  };
  invitationId: string;
  expiresInHours?: number;
  store: StaffInvitationResendStore;
  sendEmail: (payload: SendTransactionalEmailInput) => Promise<SendTransactionalEmailResult>;
  isEmailProviderConfigured: () => boolean;
  now?: number;
}): Promise<ResendStaffInvitationCoreResult> {
  if (!input.actor.isSuperAdmin) {
    return { error: "Only an active Super Admin may resend staff invitations." };
  }

  const now = input.now ?? Date.now();
  const inv = await input.store.getInvitationById(input.invitationId);
  if (!inv) {
    return { error: "Staff invitation record not found." };
  }

  if (inv.status === "accepted") {
    return { error: "This staff invitation has already been accepted and cannot be resent." };
  }
  if (inv.status === "revoked") {
    return {
      error: "Revoked staff invitations cannot be resent. Create a new invitation instead.",
    };
  }

  const isExpiredByTime = new Date(inv.expires_at).getTime() <= now;
  const isReissue = inv.status === "expired" || isExpiredByTime;

  const cooldown = checkCooldownLimit({
    namespace: "staff-invite-resend-cooldown",
    key: inv.id,
    cooldownMs: STAFF_INVITE_RESEND_COOLDOWN_SECONDS * 1000,
    now,
    recordIfAllowed: false,
  });
  if (!cooldown.allowed) {
    return {
      error: `Please wait ${cooldown.retryAfterSeconds}s before resending this invitation again.`,
      cooldownSeconds: cooldown.retryAfterSeconds,
    };
  }

  const perInviteLimit = checkSlidingWindowRateLimit({
    namespace: "staff-invite-resend-count",
    key: inv.id,
    maxHits: STAFF_INVITE_RESEND_MAX_PER_INVITE,
    windowMs: STAFF_INVITE_RESEND_WINDOW_MS,
    now,
  });
  const perActorLimit = checkSlidingWindowRateLimit({
    namespace: "staff-invite-resend-actor",
    key: input.actor.id,
    maxHits: STAFF_INVITE_RESEND_MAX_PER_ACTOR,
    windowMs: STAFF_INVITE_RESEND_WINDOW_MS,
    now,
  });
  if (!perInviteLimit.allowed || !perActorLimit.allowed) {
    return {
      error: "Hourly resend limit reached for staff invitations. Please wait before trying again.",
    };
  }

  const emailLower = inv.email.trim().toLowerCase();
  const existingProfile = await input.store.getProfileByEmail(emailLower);

  if (existingProfile && existingProfile.is_staff === false) {
    return {
      error:
        "This email belongs to a customer account and cannot be invited or converted to staff.",
    };
  }
  if (
    existingProfile &&
    existingProfile.is_staff &&
    (existingProfile.account_status ?? "active") === "active"
  ) {
    return {
      error:
        "An active staff account already exists for this email address. Edit their profile instead.",
    };
  }

  const roleIds = Array.isArray(inv.assigned_role_ids) ? inv.assigned_role_ids : [];
  const directPermissions = Array.isArray(inv.assigned_permissions)
    ? inv.assigned_permissions
    : [];

  let roleNames: string[] = [];
  if (roleIds.length > 0) {
    const fetchedRoles = await input.store.getActiveRolesByIds(roleIds);
    const activeRoles = fetchedRoles.filter((r) => r.is_active !== false);
    if (activeRoles.length === 0 && directPermissions.length === 0) {
      return {
        error:
          "All roles previously assigned to this invitation are inactive or missing. Create a new invitation with active roles.",
      };
    }
    roleNames = activeRoles.map((r) => String(r.name));
  } else if (directPermissions.length === 0) {
    return {
      error: "This invitation has no roles or permissions assigned and cannot be resent.",
    };
  }

  const ttlHours = Math.max(
    1,
    Math.min(336, Number(input.expiresInHours) || DEFAULT_INVITATION_TTL_HOURS)
  );
  const newExpiresAtIso = new Date(now + ttlHours * 3600 * 1000).toISOString();
  const { rawToken, tokenHash } = generateInvitationToken();
  const actorDisplayName = input.actor.fullName || input.actor.email;

  const previousSnapshot = {
    status: (inv.status === "expired" ? "expired" : "pending") as "pending" | "expired",
    token_hash: inv.token_hash,
    expires_at: inv.expires_at,
    invited_by: inv.invited_by,
    invited_by_name: inv.invited_by_name,
  };

  const updateRes = await input.store.updateInvitationPendingToken({
    invitationId: inv.id,
    tokenHash,
    expiresAtIso: newExpiresAtIso,
    invitedById: input.actor.id,
    invitedByName: actorDisplayName,
  });

  if (!updateRes.updated) {
    return {
      error: updateRes.error || "Unable to update staff invitation token cleanly.",
    };
  }

  const activationUrl = `${getStaffPortalBaseUrl()}/staff/activate?token=${encodeURIComponent(
    rawToken
  )}`;
  const emailPayload = buildStaffInvitationEmail({
    recipientName: inv.full_name,
    recipientEmail: emailLower,
    department: inv.department || "General",
    roleNames: roleNames.length > 0 ? roleNames : ["Custom Permission Set"],
    activationUrl,
    expiresHours: ttlHours,
    expiresAtIso: newExpiresAtIso,
    invitedByName: actorDisplayName,
    isResend: true,
  });

  const emailRes = await input.sendEmail({
    to: emailLower,
    subject: emailPayload.subject,
    html: emailPayload.html,
    text: emailPayload.text,
  });

  if (emailRes.status === "failed") {
    await input.store.restoreInvitationSnapshot(inv.id, previousSnapshot);
    resetCooldownLimit("staff-invite-resend-cooldown", inv.id);

    await input.store.logActivity({
      userId: input.actor.id,
      action: isReissue
        ? "failed to reissue expired staff invitation"
        : "failed to resend staff invitation",
      entityId: inv.id,
      entityName: `${inv.full_name} (${emailLower})`,
      actorName: input.actor.fullName,
      actorEmail: input.actor.email,
      department: input.actor.department,
      outcome: "failed",
      metadata: {
        invitationId: inv.id,
        previousStatus: previousSnapshot.status,
        emailStatus: "failed",
        errorSummary: emailRes.error || "Resend provider error",
      },
    });

    return {
      error:
        "Email delivery via Resend failed. The previous invitation state has been preserved — check Resend configuration and retry.",
      emailStatus: "failed",
    };
  }

  checkCooldownLimit({
    namespace: "staff-invite-resend-cooldown",
    key: inv.id,
    cooldownMs: STAFF_INVITE_RESEND_COOLDOWN_SECONDS * 1000,
    now,
    recordIfAllowed: true,
  });

  await input.store.logActivity({
    userId: input.actor.id,
    action: isReissue
      ? "reissued expired staff invitation"
      : "resent staff invitation",
    entityId: inv.id,
    entityName: `${inv.full_name} (${emailLower})`,
    actorName: input.actor.fullName,
    actorEmail: input.actor.email,
    department: input.actor.department,
    outcome: "success",
    metadata: {
      invitationId: inv.id,
      previousStatus: previousSnapshot.status,
      expiresAt: newExpiresAtIso,
      roleNames,
      emailStatus: emailRes.status,
      providerId: emailRes.providerId ?? null,
    },
  });

  return {
    success: true,
    emailStatus: emailRes.status,
    emailPreviewUrl:
      emailRes.status === "not_configured" && !input.isEmailProviderConfigured()
        ? activationUrl
        : undefined,
    cooldownSeconds: STAFF_INVITE_RESEND_COOLDOWN_SECONDS,
    expiresAt: newExpiresAtIso,
    message:
      emailRes.status === "sent"
        ? isReissue
          ? `Fresh activation link generated and sent to ${emailLower}.`
          : `New activation link emailed to ${emailLower}. Any previous link is now invalid.`
        : `Fresh single-use activation link generated for ${emailLower} (previous link invalidated). Email provider is not configured here — share the preview link securely.`,
  };
}
