import { requireAnyPermission } from "@/lib/require-section";
import { hasAnyPermission } from "@/lib/rbac";
import { getTeamManagementBundle } from "@/lib/staff-queries";
import { StaffDirectoryClient } from "@/components/admin/team/staff-directory-client";

export const metadata = {
  title: "All Staff - Team & Permissions - Pet-Feb Solar Admin",
};

export default async function AdminTeamStaffPage() {
  const viewer = await requireAnyPermission(["team.view", "team.invite", "team.manage"]);
  const bundle = await getTeamManagementBundle(viewer);

  return (
    <StaffDirectoryClient
      staffMembers={bundle.staffMembers}
      invitations={bundle.invitations}
      roles={bundle.roles}
      recentActivity={bundle.recentActivity}
      viewerId={viewer.id}
      viewerIsSuperAdmin={viewer.isSuperAdmin}
      canInvite={viewer.isSuperAdmin}
      canManage={hasAnyPermission(viewer.permissions, ["team.manage"], viewer.isSuperAdmin)}
    />
  );
}
