import { AlertTriangle } from "lucide-react";
import { requirePermission } from "@/lib/require-section";
import { getAdminBuySmallUpcomingPayments } from "@/lib/buy-small-admin-queries";
import { PageHeader } from "@/components/admin/ui";
import { BuySmallSubnav } from "@/components/admin/buy-small/buy-small-subnav";
import { UpcomingPaymentsTable } from "@/components/admin/buy-small/upcoming-payments-table";

export const dynamic = "force-dynamic";

export default async function AdminBuySmallUpcomingPage() {
  const user = await requirePermission("buy_small.payments.view");
  const { schemaPending, policy, items } = await getAdminBuySmallUpcomingPayments();

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Upcoming Installment Payments"
        description="Scheduled unpaid installments due today, due this week, and upcoming across active Buy Small plans."
      />

      <BuySmallSubnav permissions={user.permissions} />

      {schemaPending ? (
        <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-4 flex items-start gap-3 text-xs sm:text-sm text-[#92400E]">
          <AlertTriangle size={18} className="shrink-0 mt-0.5" />
          <span>Buy Small tables are pending remote migration approval.</span>
        </div>
      ) : (
        <UpcomingPaymentsTable items={items} policy={policy} />
      )}
    </div>
  );
}
