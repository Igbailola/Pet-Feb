import { forbidden } from "next/navigation";
import { requireStaff } from "@/lib/session";
import {
  canAccessAnyBannerPlacement,
  resolveBannerUiPermissions,
} from "@/services/banners/placements";
import { getAdminBannersOverview } from "@/lib/banner-queries";
import { BannersManager } from "@/components/admin/banners/banners-manager";

export const dynamic = "force-dynamic";

export default async function AdminBannersPage() {
  const user = await requireStaff();

  if (!canAccessAnyBannerPlacement(user)) {
    forbidden();
  }

  const overview = await getAdminBannersOverview(user);
  const { canCreate, canEdit, canPublish, canRestore } = resolveBannerUiPermissions(user);
  const permissions = { canCreate, canEdit, canPublish, canRestore };

  return (
    <BannersManager
      initialItems={overview.items}
      schemaPending={overview.schemaPending}
      schemaMessage={overview.schemaMessage}
      limits={overview.limits}
      permissions={permissions}
    />
  );
}
