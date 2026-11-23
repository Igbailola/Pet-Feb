import { notFound } from "next/navigation";
import { requireAnyPermission } from "@/lib/require-section";
import { hasPermission } from "@/lib/rbac";
import { getTeamManagementBundle } from "@/lib/staff-queries";
import { StaffDetailClient } from "@/components/admin/team/staff-detail-client";

export const metadata = {
  title: "Staff Profile - Team & Permissions - Pet-Feb Solar Admin",
};

export default async function AdminTeamStaffDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const viewer = await requireAnyPermission(["team.view", "team.manage"]);
  const bundle = await getTeamManagementBundle(viewer);

  const member = bundle.staffMembers.find((m) => m.id === id);
  if (!member) {
    notFound();
  }

  const memberActivity = bundle.recentActivity.filter((l) => l.user_id === member.id);

  return (
    <StaffDetailClient
      member={member}
      roles={bundle.roles}
      memberActivity={memberActivity}
      viewerId={viewer.id}
      viewerIsSuperAdmin={viewer.isSuperAdmin}
      canManage={hasPermission(viewer.permissions, "team.manage", viewer.isSuperAdmin)}
    />
  );
}
