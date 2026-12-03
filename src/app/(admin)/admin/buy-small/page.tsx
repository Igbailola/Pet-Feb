import {
  FileText,
  Clock,
  CheckCircle2,
  Users,
  Wallet,
  Calendar,
  AlertTriangle,
  Award,
} from "lucide-react";
import { requireAnyBuySmallPermission } from "@/lib/require-section";
import { hasPermission } from "@/lib/rbac";
import { getBuySmallOverviewData } from "@/lib/buy-small-admin-queries";
import { formatNaira } from "@/lib/public-types";
import {
  MetricStrip,
  PageHeader,
  QuickActionButton,
  type MetricStripItem,
} from "@/components/admin/ui";
import { BuySmallSubnav } from "@/components/admin/buy-small/buy-small-subnav";

export const dynamic = "force-dynamic";

export default async function AdminBuySmallOverviewPage() {
  const user = await requireAnyBuySmallPermission();
  const stats = await getBuySmallOverviewData(user.permissions);
  const canViewPayments = hasPermission(user.permissions, "buy_small.payments.view");

  const applicationMetrics: MetricStripItem[] = [
    {
      key: "total-apps",
      label: "Total Applications",
      value: stats.totalApplications,
      subtext: "Submitted across all statuses",
      icon: <FileText size={16} />,
      href: "/admin/buy-small/applications",
    },
    {
      key: "awaiting-review",
      label: "Awaiting Review",
      value: stats.awaitingReview,
      subtext: "Submitted or under review",
      statusDot: stats.awaitingReview > 0 ? "amber" : "neutral",
      statusText: stats.awaitingReview > 0 ? "Needs review" : "Clear",
      icon: <Clock size={16} />,
      href: "/admin/buy-small/applications",
    },
    {
      key: "awaiting-deposit",
      label: "Approved — Awaiting Deposit",
      value: stats.approvedAwaitingInitialPayment,
      subtext: "Approved agreements not yet paid",
      statusDot: stats.approvedAwaitingInitialPayment > 0 ? "amber" : "neutral",
      statusText: "Initial payment",
      icon: <CheckCircle2 size={16} />,
    },
    {
      key: "completed-plans",
      label: "Completed Plans",
      value: stats.completedPlans,
      subtext: "Zero remaining balance verified",
      statusDot: "green",
      statusText: "Completed",
      icon: <Award size={16} />,
      href: "/admin/buy-small/completed",
    },
  ];

  const portfolioMetrics: MetricStripItem[] = [
    {
      key: "active-customers",
      label: "Active Buy Small Customers",
      value: stats.activeCustomers,
      subtext: `${stats.stillRepayingCustomers} currently making repayments`,
      statusDot: "green",
      statusText: "Active",
      icon: <Users size={16} />,
      href: "/admin/buy-small/customers",
    },
    {
      key: "still-repaying",
      label: "Currently Repaying",
      value: stats.stillRepayingCustomers,
      subtext: "Active plans with balance > ₦0",
      icon: <Wallet size={16} />,
      href: "/admin/buy-small/repaying",
    },
    {
      key: "confirmed-received",
      label: "Confirmed Payments Received",
      value: canViewPayments
        ? formatNaira(stats.totalConfirmedPaymentsReceived)
        : "Restricted",
      subtext: canViewPayments
        ? "Verified server-side payments only"
        : "Requires buy_small.payments.view",
      statusDot: canViewPayments ? "green" : "neutral",
      statusText: canViewPayments ? "Verified" : "No financial access",
      icon: <CheckCircle2 size={16} />,
    },
    {
      key: "outstanding-active",
      label: "Outstanding Active Balances",
      value: formatNaira(stats.totalOutstandingBalanceActive),
      subtext: `${stats.upcomingPaymentsCount} unpaid scheduled installments`,
      statusDot: stats.upcomingPaymentsCount > 0 ? "amber" : "neutral",
      statusText: `${stats.upcomingPaymentsCount} upcoming`,
      icon: <Calendar size={16} />,
      href: canViewPayments ? "/admin/buy-small/upcoming" : undefined,
    },
  ];

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Buy Small Management"
        description="Manage Buy Small applications, customer approvals, active plans, upcoming installments, and verified repayment ledgers."
        action={
          <QuickActionButton
            href="/admin/buy-small/applications"
            label="Review Applications"
            variant="primary"
          />
        }
      />

      <BuySmallSubnav permissions={user.permissions} />

      {stats.schemaPending && (
        <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-4 flex items-start gap-3 text-xs sm:text-sm text-[#92400E]">
          <AlertTriangle size={18} className="shrink-0 mt-0.5" />
          <div>
            <strong>Buy Small Database Migration Pending Remote Approval:</strong> The additive Buy Small schema migration has been prepared locally and verified, and is awaiting remote execution. Live statistics will populate automatically once applied.
          </div>
        </div>
      )}

      <div className="space-y-4">
        <MetricStrip items={applicationMetrics} />
        <MetricStrip items={portfolioMetrics} />
      </div>
    </div>
  );
}
