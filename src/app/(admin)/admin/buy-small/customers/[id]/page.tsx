import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Calendar, CreditCard, History, Lock } from "lucide-react";
import { requirePermission } from "@/lib/require-section";
import { hasPermission } from "@/lib/rbac";
import { getAdminBuySmallCustomerDetail } from "@/lib/buy-small-admin-queries";
import { formatNaira } from "@/lib/public-types";
import { formatBuySmallFrequencyLabel } from "@/services/buy-small/types";
import { BuySmallSubnav } from "@/components/admin/buy-small/buy-small-subnav";
import { BuySmallStatusPill } from "@/components/admin/buy-small/status-pill";

export const dynamic = "force-dynamic";

function formatDate(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default async function AdminBuySmallCustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePermission("buy_small.view");
  const { id } = await params;
  const detail = await getAdminBuySmallCustomerDetail(id, user.permissions);
  const canViewPayments = hasPermission(user.permissions, "buy_small.payments.view");

  if (!detail.agreement) {
    notFound();
  }

  const agr = detail.agreement;

  return (
    <div className="space-y-6 pb-8">
      <div>
        <Link
          href="/admin/buy-small/customers"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B7280] hover:text-black mb-2 transition"
        >
          <ArrowLeft size={14} />
          <span>Back to Buy Small Customers</span>
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1
            className="text-xl sm:text-[22px] font-bold text-black tracking-tight"
            style={{ fontFamily: "'Space Grotesk', sans-serif" }}
          >
            {agr.customerName} — {agr.agreement_ref}
          </h1>
          <BuySmallStatusPill status={agr.status} />
        </div>
        <p className="text-xs text-[#6B7280] mt-1">
          {agr.product_name} · Approved {formatDate(agr.approved_at)} ·{" "}
          {agr.activated_at
            ? `Activated ${formatDate(agr.activated_at)}`
            : "Awaiting Initial Deposit"}
        </p>
      </div>

      <BuySmallSubnav permissions={user.permissions} />

      {/* Top Summary Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-3">
          <h2
            className="text-sm font-bold text-black pb-2 border-b border-[#F3F4F6]"
            style={{ fontFamily: "'Space Grotesk', sans-serif" }}
          >
            Customer &amp; Agreement Summary
          </h2>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between gap-4 py-1 border-b border-[#F3F4F6]">
              <span className="text-[#6B7280]">Customer Name</span>
              <span className="font-semibold text-black">{agr.customerName}</span>
            </div>
            <div className="flex justify-between gap-4 py-1 border-b border-[#F3F4F6]">
              <span className="text-[#6B7280]">Email</span>
              <span className="font-medium text-black">{agr.customerEmail}</span>
            </div>
            <div className="flex justify-between gap-4 py-1 border-b border-[#F3F4F6]">
              <span className="text-[#6B7280]">Phone</span>
              <span className="font-medium text-black">{agr.customerPhone || "—"}</span>
            </div>
            <div className="flex justify-between gap-4 py-1 border-b border-[#F3F4F6]">
              <span className="text-[#6B7280]">KYC Status</span>
              <BuySmallStatusPill status={agr.customerKycStatus} />
            </div>
            <div className="flex justify-between gap-4 py-1 border-b border-[#F3F4F6]">
              <span className="text-[#6B7280]">Product Purchased</span>
              <span className="font-semibold text-black text-right">{agr.product_name}</span>
            </div>
            <div className="flex justify-between gap-4 py-1 border-b border-[#F3F4F6]">
              <span className="text-[#6B7280]">Payment Frequency</span>
              <span className="font-medium text-black">
                {formatBuySmallFrequencyLabel(agr.repayment_frequency)} ({agr.installment_count}×{" "}
                {formatNaira(agr.installment_amount)})
              </span>
            </div>
            <div className="flex justify-between gap-4 py-1">
              <span className="text-[#6B7280]">Next Payment Date</span>
              <span className="font-medium text-black">
                {agr.status === "completed"
                  ? "Completed"
                  : formatDate(agr.next_payment_date)}
              </span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-4">
          <h2
            className="text-sm font-bold text-black pb-2 border-b border-[#F3F4F6]"
            style={{ fontFamily: "'Space Grotesk', sans-serif" }}
          >
            Financial Ledger &amp; Repayment Progress
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-3">
              <span className="text-[11px] text-[#6B7280] block">Total Plan Amount</span>
              <span className="text-base font-bold text-black">
                {formatNaira(agr.total_plan_amount)}
              </span>
            </div>
            <div className="rounded-lg border border-[#D4E8BE] bg-[#F1F7EA] p-3">
              <span className="text-[11px] text-[#23410C] block">Verified Paid</span>
              <span className="text-base font-bold text-[#23410C]">
                {formatNaira(agr.amount_paid)}
              </span>
            </div>
            <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-3">
              <span className="text-[11px] text-[#6B7280] block">Outstanding Balance</span>
              <span className="text-base font-bold text-black">
                {formatNaira(agr.outstanding_balance)}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-black">Payment Progress ({agr.progressPercent}%)</span>
              <span className="text-[#6B7280]">
                {agr.remainingInstallments} of {agr.totalInstallmentsCount} installments left
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-[#E5E7EB] overflow-hidden">
              <div
                className="h-full bg-[#47701E]"
                style={{ width: `${agr.progressPercent}%` }}
              />
            </div>
          </div>

          <p className="text-[11px] text-[#6B7280] border-t border-[#F3F4F6] pt-3">
            <Lock size={12} className="inline mr-1 text-[#47701E]" />
            Balances and completion statuses are calculated strictly from server-verified payment transactions. Manual mark-as-paid overrides are disabled for audit integrity.
          </p>
        </div>
      </div>

      {/* Payment History Table */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center gap-2">
          <CreditCard size={16} className="text-[#47701E]" />
          <h2
            className="text-sm font-bold text-black"
            style={{ fontFamily: "'Space Grotesk', sans-serif" }}
          >
            Customer Payment History
          </h2>
        </div>

        {!canViewPayments ? (
          <div className="p-6 text-xs text-[#6B7280]">
            Payment transaction records require the <code>buy_small.payments.view</code> permission.
          </div>
        ) : detail.payments.length === 0 ? (
          <div className="p-6 text-xs text-[#6B7280]">
            No payment attempts have been recorded for this agreement yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[#6B7280]">
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3">Payment Reference</th>
                  <th className="px-5 py-3">Installment</th>
                  <th className="px-5 py-3">Amount</th>
                  <th className="px-5 py-3">Method</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Remaining Balance After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {detail.payments.map((pay) => (
                  <tr key={pay.id}>
                    <td className="px-5 py-3 whitespace-nowrap text-[#374151]">
                      {formatDate(pay.verified_at || pay.created_at)}
                    </td>
                    <td className="px-5 py-3 font-mono text-[11px] text-black">
                      {pay.payment_reference}
                    </td>
                    <td className="px-5 py-3 text-[#374151]">
                      {pay.payment_type === "initial_deposit"
                        ? "Initial Deposit"
                        : pay.installmentNumber != null
                        ? `Installment #${pay.installmentNumber}`
                        : "Installment"}
                    </td>
                    <td className="px-5 py-3 font-semibold text-black">
                      {formatNaira(pay.amount)}
                    </td>
                    <td className="px-5 py-3 text-[#6B7280] capitalize">
                      {pay.payment_method || pay.provider}
                    </td>
                    <td className="px-5 py-3">
                      <BuySmallStatusPill status={pay.status} />
                    </td>
                    <td className="px-5 py-3 text-right font-semibold text-black">
                      {pay.remaining_balance_after != null
                        ? formatNaira(pay.remaining_balance_after)
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Installment Schedule */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center gap-2">
          <Calendar size={16} className="text-[#47701E]" />
          <h2
            className="text-sm font-bold text-black"
            style={{ fontFamily: "'Space Grotesk', sans-serif" }}
          >
            Repayment Installment Schedule ({detail.installments.length})
          </h2>
        </div>

        {detail.installments.length === 0 ? (
          <div className="p-6 text-xs text-[#6B7280]">
            Installment schedule generates automatically once the verified initial deposit activates this plan.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[#6B7280]">
                  <th className="px-5 py-3">#</th>
                  <th className="px-5 py-3">Due Date</th>
                  <th className="px-5 py-3">Expected Amount</th>
                  <th className="px-5 py-3">Verified Paid</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Paid At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {detail.installments.map((inst) => (
                  <tr key={inst.id}>
                    <td className="px-5 py-3 font-semibold text-black">
                      Installment #{inst.installment_number}
                    </td>
                    <td className="px-5 py-3 text-[#374151]">
                      {formatDate(inst.due_date)}
                    </td>
                    <td className="px-5 py-3 font-semibold text-black">
                      {formatNaira(inst.expected_amount)}
                    </td>
                    <td className="px-5 py-3 text-[#374151]">
                      {formatNaira(inst.paid_amount)}
                    </td>
                    <td className="px-5 py-3">
                      <BuySmallStatusPill status={inst.status} />
                    </td>
                    <td className="px-5 py-3 text-right text-[#6B7280]">
                      {formatDate(inst.paid_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Audit Event Timeline */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center gap-2">
          <History size={16} className="text-[#47701E]" />
          <h2
            className="text-sm font-bold text-black"
            style={{ fontFamily: "'Space Grotesk', sans-serif" }}
          >
            Audit Timeline ({detail.events.length})
          </h2>
        </div>

        {detail.events.length === 0 ? (
          <div className="p-6 text-xs text-[#6B7280]">No audit events recorded yet.</div>
        ) : (
          <ul className="divide-y divide-[#F3F4F6]">
            {detail.events.map((evt) => (
              <li key={evt.id} className="px-5 py-3 text-xs flex justify-between gap-4">
                <div>
                  <span className="font-semibold text-black block">{evt.summary}</span>
                  <span className="text-[11px] font-mono text-[#6B7280]">
                    {evt.event_type}
                  </span>
                </div>
                <span className="text-[11px] text-[#6B7280] shrink-0">
                  {formatDate(evt.created_at)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
