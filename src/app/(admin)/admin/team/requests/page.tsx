import { requireSuperAdmin } from "@/lib/require-section";
import { getTeamManagementBundle } from "@/lib/staff-queries";
import { AccessRequestsClient } from "@/components/admin/team/access-requests-client";

export const metadata = {
  title: "Access Requests - Team & Permissions - Pet-Feb Solar Admin",
};

export default async function AdminTeamRequestsPage() {
  const viewer = await requireSuperAdmin();
  const bundle = await getTeamManagementBundle(viewer);

  return (
    <AccessRequestsClient
      requests={bundle.accessRequests}
      roles={bundle.roles}
      canReview={viewer.isSuperAdmin}
      viewerIsSuperAdmin={viewer.isSuperAdmin}
      schemaPending={bundle.schemaPending}
      schemaMessage={bundle.schemaMessage}
    />
  );
}
