import { createAdminClient } from "@/lib/supabase/admin";
import { hashInvitationToken } from "@/services/staff/invitations";
import { StaffActivateForm } from "@/components/public/StaffActivateForm";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Activate Staff Account | Pet-Feb Solar",
  robots: { index: false, follow: false },
};

type InvitationState =
  | {
      valid: true;
      token: string;
      fullName: string;
      email: string;
      department: string | null;
      roleNames: string[];
      expiresAt: string;
    }
  | {
      valid: false;
      error: string;
    };

async function loadInvitationPreview(rawToken: string): Promise<InvitationState> {
  if (!rawToken || rawToken.length < 16) {
    return { valid: false, error: "Missing or malformed invitation token." };
  }

  try {
    const adminClient = createAdminClient();
    const tokenHash = hashInvitationToken(rawToken);
    const { data: inv, error } = await adminClient
      .from("staff_invitations")
      .select("id, email, full_name, department, assigned_role_ids, status, expires_at")
      .eq("token_hash", tokenHash)
      .maybeSingle();

    if (error) {
      return { valid: false, error: "Unable to validate invitation right now." };
    }
    if (!inv) {
      return { valid: false, error: "This invitation link is invalid or does not exist." };
    }
    if (inv.status !== "pending") {
      return {
        valid: false,
        error:
          inv.status === "accepted"
            ? "This single-use invitation has already been activated. Sign in via the Staff Portal."
            : inv.status === "revoked"
            ? "This invitation was revoked by a Super Admin."
            : "This invitation has expired.",
      };
    }

    const nowMs = Date.now();
    if (new Date(inv.expires_at).getTime() <= nowMs) {
      return {
        valid: false,
        error: "This invitation link has expired. Ask a Super Admin to send a fresh invitation.",
      };
    }

    const roleIds = (inv.assigned_role_ids as string[]) ?? [];
    let roleNames: string[] = [];
    if (roleIds.length > 0) {
      const { data: roleRows } = await adminClient
        .from("staff_roles")
        .select("name")
        .in("id", roleIds);
      roleNames = (roleRows ?? []).map((r) => String(r.name));
    }

    return {
      valid: true,
      token: rawToken,
      fullName: inv.full_name,
      email: inv.email,
      department: inv.department,
      roleNames,
      expiresAt: inv.expires_at,
    };
  } catch {
    return {
      valid: false,
      error: "Invitation service is unavailable until database configuration is complete.",
    };
  }
}

export default async function StaffActivatePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const preview = await loadInvitationPreview(token?.trim() || "");

  if (!preview.valid) {
    return <StaffActivateForm tokenValid={false} tokenError={preview.error} />;
  }

  return (
    <StaffActivateForm
      tokenValid={true}
      token={preview.token}
      fullName={preview.fullName}
      email={preview.email}
      department={preview.department}
      roleNames={preview.roleNames}
      expiresAt={preview.expiresAt}
    />
  );
}
