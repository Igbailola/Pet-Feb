import { requireSuperAdmin } from "@/lib/require-section";
import { getTeamManagementBundle } from "@/lib/staff-queries";
import { StaffManagementClient } from "@/components/admin/staff/staff-management-client";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Staff Management | Pet-Feb Admin Portal",
  robots: { index: false, follow: false },
};

export default async function AdminStaffManagementPage() {
  // Server-side RBAC gate: Restricted strictly to active Super Admins.
  const viewer = await requireSuperAdmin();

  const bundle = await getTeamManagementBundle(viewer);

  return (
    <StaffManagementClient
      bundle={bundle}
      viewerId={viewer.id}
      viewerIsSuperAdmin={viewer.isSuperAdmin}
    />
  );
}
