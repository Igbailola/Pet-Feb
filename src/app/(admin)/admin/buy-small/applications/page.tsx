import { AlertTriangle } from "lucide-react";
import { requirePermission } from "@/lib/require-section";
import { hasPermission } from "@/lib/rbac";
import { getAdminBuySmallApplications } from "@/lib/buy-small-admin-queries";
import { PageHeader } from "@/components/admin/ui";
import { BuySmallSubnav } from "@/components/admin/buy-small/buy-small-subnav";
import { ApplicationsTable } from "@/components/admin/buy-small/applications-table";

export const dynamic = "force-dynamic";

export default async function AdminBuySmallApplicationsPage() {
  const user = await requirePermission("buy_small.view");
  const { schemaPending, applications } = await getAdminBuySmallApplications();

  const canReview = hasPermission(user.permissions, "buy_small.review");
  const canApprove = hasPermission(user.permissions, "buy_small.approve");

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Buy Small Applications"
        description="Review submitted customer applications, approve eligible plans to trigger deposit payment, or reject with feedback."
      />

      <BuySmallSubnav permissions={user.permissions} />

      {schemaPending ? (
        <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-4 flex items-start gap-3 text-xs sm:text-sm text-[#92400E]">
          <AlertTriangle size={18} className="shrink-0 mt-0.5" />
          <span>
            Buy Small database tables are pending remote migration approval. No applications can be loaded yet.
          </span>
        </div>
      ) : (
        <ApplicationsTable
          initialApplications={applications}
          canReview={canReview}
          canApprove={canApprove}
        />
      )}
    </div>
  );
}
