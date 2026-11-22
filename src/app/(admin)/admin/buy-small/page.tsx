import Link from "next/link";
import {
  FileText,
  Clock,
  CheckCircle2,
  Users,
  Wallet,
  Calendar,
  AlertTriangle,
  ArrowRight,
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

      {!stats.policy.is_production_approved && (
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex items-start gap-3 text-xs text-[#4B5563]">
          <AlertTriangle size={16} className="text-[#D97706] shrink-0 mt-0.5" />
          <div>
            <strong className="text-black">Commercial Policy Status (Master PRD §21):</strong> Overdue rules, grace periods, late fees, cancellation/refund rules, early repayment, and automated reminder rules remain disabled until formally approved by Pet-Feb.
          </div>
        </div>
      )}

      <div className="space-y-4">
        <MetricStrip items={applicationMetrics} />
        <MetricStrip items={portfolioMetrics} />
      </div>

      {/* Section Directory Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {[
          {
            title: "Applications Review",
            desc: "Inspect submitted Buy Small plans, approve eligible KYC-verified applicants, or reject with reason.",
            href: "/admin/buy-small/applications",
            stat: `${stats.awaitingReview} awaiting review`,
          },
          {
            title: "Active Customers",
            desc: "Browse activated Buy Small plans with total plan amounts, paid totals, balances, and progress.",
            href: "/admin/buy-small/customers",
            stat: `${stats.activeCustomers} active plans`,
          },
          {
            title: "Customers Still Repaying",
            desc: "Focus on active plans with remaining balances and scheduled remaining installments.",
            href: "/admin/buy-small/repaying",
            stat: `${stats.stillRepayingCustomers} repaying`,
          },
          ...(canViewPayments
            ? [
                {
                  title: "Upcoming Payments",
                  desc: "Filter scheduled installments due today, due this week, and upcoming across active plans.",
                  href: "/admin/buy-small/upcoming",
                  stat: `${stats.upcomingPaymentsCount} unpaid installments`,
                },
              ]
            : []),
          {
            title: "Completed Plans",
            desc: "Review verified completed Buy Small agreements with zero outstanding balance.",
            href: "/admin/buy-small/completed",
            stat: `${stats.completedPlans} completed`,
          },
        ].map((card) => (
          <Link
            key={card.href}
            href={card.href}
            className="no-btn-slide bg-white rounded-xl border border-[#E5E7EB] p-5 hover:border-[#47701E] transition flex flex-col justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <h2
                  className="text-sm font-bold text-black"
                  style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                >
                  {card.title}
                </h2>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#F3F4F6] text-[#374151]">
                  {card.stat}
                </span>
              </div>
              <p className="text-xs text-[#6B7280] leading-relaxed">{card.desc}</p>
            </div>
            <div className="text-xs font-semibold text-[#47701E] inline-flex items-center gap-1">
              <span>Open view</span>
              <ArrowRight size={13} />
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
