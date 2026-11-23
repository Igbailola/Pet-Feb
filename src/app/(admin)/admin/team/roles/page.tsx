import { requireAnyPermission } from "@/lib/require-section";
import { hasAnyPermission } from "@/lib/rbac";
import { getTeamManagementBundle } from "@/lib/staff-queries";
import { RolesPermissionsClient } from "@/components/admin/team/roles-permissions-client";

export const metadata = {
  title: "Roles & Permissions - Team & Permissions - Pet-Feb Solar Admin",
};

export default async function AdminTeamRolesPage() {
  const viewer = await requireAnyPermission([
    "team.roles.view",
    "team.roles.manage",
    "team.view",
    "team.manage",
  ]);
  const bundle = await getTeamManagementBundle(viewer);

  return (
    <RolesPermissionsClient
      roles={bundle.roles}
      canManageRoles={hasAnyPermission(
        viewer.permissions,
        ["team.roles.manage", "team.manage"],
        viewer.isSuperAdmin
      )}
      viewerIsSuperAdmin={viewer.isSuperAdmin}
    />
  );
}
