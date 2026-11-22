import { AlertTriangle } from "lucide-react";
import { requirePermission } from "@/lib/require-section";
import { getAdminBuySmallAgreements } from "@/lib/buy-small-admin-queries";
import { PageHeader } from "@/components/admin/ui";
import { BuySmallSubnav } from "@/components/admin/buy-small/buy-small-subnav";
import { ActiveCustomersTable } from "@/components/admin/buy-small/active-customers-table";

export const dynamic = "force-dynamic";

export default async function AdminBuySmallCompletedPage() {
  const user = await requirePermission("buy_small.view");
  const { schemaPending, agreements } = await getAdminBuySmallAgreements("completed");

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Completed Buy Small Plans"
        description="Customers whose full agreement amounts have been verified paid with zero remaining balance."
      />

      <BuySmallSubnav permissions={user.permissions} />

      {schemaPending ? (
        <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-4 flex items-start gap-3 text-xs sm:text-sm text-[#92400E]">
          <AlertTriangle size={18} className="shrink-0 mt-0.5" />
          <span>Buy Small tables are pending remote migration approval.</span>
        </div>
      ) : (
        <ActiveCustomersTable agreements={agreements} mode="completed" />
      )}
    </div>
  );
}
