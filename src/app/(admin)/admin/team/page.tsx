import { requireAnyPermission } from "@/lib/require-section";
import { getTeamManagementBundle } from "@/lib/staff-queries";
import { TeamOverviewClient } from "@/components/admin/team/team-overview-client";

export const metadata = {
  title: "Team & Permissions - Pet-Feb Solar Admin",
};

export default async function AdminTeamOverviewPage() {
  const viewer = await requireAnyPermission([
    "team.view",
    "team.invite",
    "team.manage",
    "team.requests.review",
    "team.roles.view",
    "team.roles.manage",
  ]);

  const bundle = await getTeamManagementBundle(viewer);
  const canInvite = viewer.isSuperAdmin;

  return (
    <TeamOverviewClient
      bundle={bundle}
      viewerIsSuperAdmin={viewer.isSuperAdmin}
      canInvite={canInvite}
    />
  );
}
