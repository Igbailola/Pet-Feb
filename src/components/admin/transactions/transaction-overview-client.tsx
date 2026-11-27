"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDownRight,
  ArrowUpRight,
  Award,
  Calendar,
  CircleAlert,
  CircleCheck,
  CircleX,
  Clock,
  Eye,
  FileChartColumnIncreasing,
  Info,
  LoaderCircle,
  Lock,
  Package,
  Receipt,
  Search,
  ShoppingBag,
  TrendingUp,
  TriangleAlert,
  Wallet,
  X,
} from "lucide-react";
import { formatNaira } from "@/lib/public-types";
import type {
  TransactionOverviewSnapshot,
  TransactionRecordItem,
  TransactionTimeRange,
} from "@/lib/transaction-overview-queries";

interface TransactionOverviewClientProps {
  liveData: TransactionOverviewSnapshot;
  devPreviewData: TransactionOverviewSnapshot | null;
  allowDevPreview: boolean;
}

function formatCompactNaira(amount: number): string {
  if (amount >= 1_000_000) {
    const m = amount / 1_000_000;
    return `₦${m % 1 === 0 ? m.toFixed(0) : m.toFixed(2)}M`;
  }
  if (amount >= 1_000) {
    const k = amount / 1_000;
    return `₦${k % 1 === 0 ? k.toFixed(0) : k.toFixed(0)}k`;
  }
  return formatNaira(amount);
}

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-NG", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Africa/Lagos",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function PaymentStatusPill({ status }: { status: TransactionRecordItem["status"] }) {
  switch (status) {
    case "successful":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-[#E8F3DA] text-[#2F5212] border border-[#D2E8B5] whitespace-nowrap">
          <CircleCheck size={13} aria-hidden="true" />
          <span>Successful</span>
        </span>
      );
    case "pending":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-[#FDF0CC] text-[#8A5A00] border border-[#FBE29A] whitespace-nowrap">
          <Clock size={13} aria-hidden="true" />
          <span>Pending</span>
        </span>
      );
    case "failed":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-[#FCE8E6] text-[#B3261E] border border-[#F8B4B4] whitespace-nowrap">
          <CircleAlert size={13} aria-hidden="true" />
          <span>Failed</span>
        </span>
      );
    case "cancelled":
    default:
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-[#F2F2F2] text-[#333333] border border-[#D9D9D9] whitespace-nowrap">
          <CircleX size={13} aria-hidden="true" />
          <span>Cancelled</span>
        </span>
      );
  }
}

export function TransactionOverviewClient({
  liveData,
  devPreviewData,
  allowDevPreview,
}: TransactionOverviewClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [previewEnabled, setPreviewEnabled] = useState(false);

  const activeData =
    allowDevPreview && previewEnabled && devPreviewData ? devPreviewData : liveData;

  const [selectedRange, setSelectedRange] = useState<TransactionTimeRange>(
    liveData.filter.range
  );
  const [customFrom, setCustomFrom] = useState(liveData.filter.fromInput);
  const [customTo, setCustomTo] = useState(liveData.filter.toInput);

  const [txSearch, setTxSearch] = useState("");
  const [txStatusFilter, setTxStatusFilter] = useState<
    "all" | "successful" | "pending" | "failed"
  >("all");

  const applyRange = (nextRange: TransactionTimeRange, fromVal?: string, toVal?: string) => {
    setSelectedRange(nextRange);
    if (nextRange === "custom") {
      const f = fromVal ?? customFrom;
      const t = toVal ?? customTo;
      if (!f || !t) return;
      startTransition(() => {
        router.push(
          `/admin/transactions?range=custom&from=${encodeURIComponent(f)}&to=${encodeURIComponent(t)}`
        );
      });
      return;
    }
    startTransition(() => {
      router.push(`/admin/transactions?range=${nextRange}`);
    });
  };

  const filteredTransactions = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return activeData.recentTransactions.filter((tx) => {
      if (txStatusFilter !== "all" && tx.status !== txStatusFilter) return false;
      if (!q) return true;
      return (
        tx.paymentReference.toLowerCase().includes(q) ||
        tx.orderOrAgreementRef.toLowerCase().includes(q) ||
        tx.productName.toLowerCase().includes(q) ||
        tx.customerName.toLowerCase().includes(q)
      );
    });
  }, [activeData.recentTransactions, txSearch, txStatusFilter]);

  const maxDailyInflow = Math.max(
    ...activeData.dailySales.map((d) => d.inflowAmount),
    1
  );
  const hasAnyDailySales = activeData.dailySales.some((d) => d.inflowAmount > 0);

  const maxWeeklyVal = Math.max(
    ...activeData.weeklyPerformance.flatMap((w) => [w.purchasesValue, w.paymentsAmount]),
    1
  );
  const hasAnyWeeklyActivity = activeData.weeklyPerformance.some(
    (w) => w.purchasesCount > 0 || w.paymentsCount > 0
  );

  const maxMonthlyVal = Math.max(
    ...activeData.monthlyPerformance.flatMap((m) => [
      m.inflowsAmount,
      m.outflowsAmount ?? 0,
    ]),
    1
  );
  const hasAnyMonthlyInflows = activeData.monthlyPerformance.some(
    (m) => m.inflowsAmount > 0
  );

  const maxProductUnits = Math.max(
    ...activeData.bestSellingProducts.map((p) => p.unitsCount),
    1
  );

  return (
    <div className="space-y-6 pb-10">
      {/* 1. Page Header & Time Filter Toolbar */}
      <section className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div className="space-y-1">
          <p
            className="text-xs font-semibold uppercase tracking-wider text-[#3F6B1A]"
            style={{ fontFamily: "'Space Grotesk', sans-serif" }}
          >
            Executive Reporting · Super Admin
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1
              className="text-2xl font-bold text-black tracking-tight"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              Transaction Overview
            </h1>
            {activeData.isPreview ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FDF0CC] text-[#8A5A00] border border-[#FBE29A]">
                <Eye size={13} aria-hidden="true" />
                <span>Dev Preview Sample</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#E8F3DA] text-[#2F5212] border border-[#D2E8B5]">
                <CircleCheck size={13} aria-hidden="true" />
                <span>Verified Ledger Records</span>
              </span>
            )}
          </div>
          <p className="text-sm text-[#5C5C5C]">
            Showing financial and payment activity for{" "}
            <span className="font-medium text-black">{activeData.filter.rangeLabel}</span>
            {" "}({activeData.filter.fromInput} – {activeData.filter.toInput})
          </p>
        </div>

        {/* Time Range Controls + Dev-Only Preview Toggle */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label="Transaction time filter"
            className="inline-flex flex-wrap items-center bg-[#F2F2F2] p-1 rounded-lg border border-[#D9D9D9]"
          >
            {(
              [
                { key: "today", label: "Today" },
                { key: "week", label: "This week" },
                { key: "month", label: "This month" },
                { key: "custom", label: "Custom" },
              ] as const
            ).map((tab) => {
              const active = selectedRange === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  disabled={isPending}
                  onClick={() => {
                    if (tab.key === "custom") {
                      setSelectedRange("custom");
                    } else {
                      applyRange(tab.key);
                    }
                  }}
                  style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                  className={`no-btn-slide px-3.5 py-1.5 min-h-[36px] rounded-md text-xs font-semibold transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-black ${
                    active
                      ? "bg-white text-black border border-[#D9D9D9]"
                      : "text-[#5C5C5C] hover:text-black"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {allowDevPreview && devPreviewData && (
            <button
              type="button"
              onClick={() => setPreviewEnabled((prev) => !prev)}
              aria-pressed={previewEnabled}
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
              className={`no-btn-slide inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold border transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-black ${
                previewEnabled
                  ? "bg-[#F5B82E] text-black border-[#C98F0E]"
                  : "bg-white text-[#333333] border-[#8A8A8A] hover:bg-[#F4F9EC]"
              }`}
              title="Development-only visual layout sample (disabled in production)"
            >
              <Eye size={14} aria-hidden="true" />
              <span>{previewEnabled ? "Exit Dev Preview" : "Preview Sample (Dev)"}</span>
            </button>
          )}
        </div>
      </section>

      {/* Custom Date Range Picker Row */}
      {selectedRange === "custom" && (
        <section className="bg-white border border-[#D9D9D9] rounded-xl p-4 flex flex-wrap items-end gap-3">
          <div>
            <label
              htmlFor="tx-from"
              className="block text-xs font-medium text-[#333333] mb-1"
            >
              Start Date
            </label>
            <input
              id="tx-from"
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="min-h-[40px] rounded-lg border border-[#8A8A8A] bg-white px-3 py-1.5 text-sm text-[#333333] focus:outline-none focus:ring-2 focus:ring-black"
            />
          </div>
          <div>
            <label
              htmlFor="tx-to"
              className="block text-xs font-medium text-[#333333] mb-1"
            >
              End Date
            </label>
            <input
              id="tx-to"
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="min-h-[40px] rounded-lg border border-[#8A8A8A] bg-white px-3 py-1.5 text-sm text-[#333333] focus:outline-none focus:ring-2 focus:ring-black"
            />
          </div>
          <button
            type="button"
            disabled={isPending || !customFrom || !customTo}
            onClick={() => applyRange("custom", customFrom, customTo)}
            style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            className="no-btn-slide min-h-[40px] inline-flex items-center gap-2 bg-[#47701E] hover:bg-[#3B5E18] active:bg-[#2F4B13] text-white text-xs font-semibold rounded-lg px-4 py-2 disabled:bg-[#F2F2F2] disabled:text-[#5C5C5C] transition cursor-pointer"
          >
            {isPending ? (
              <LoaderCircle size={14} className="animate-spin" />
            ) : (
              <Calendar size={14} aria-hidden="true" />
            )}
            <span>Apply Range</span>
          </button>
        </section>
      )}

      {/* Dev-Only Preview Notice Banner */}
      {activeData.isPreview && (
        <div
          role="status"
          className="bg-[#FEF8E7] border-l-4 border-[#F5B82E] border-y border-r border-y-[#FBE29A] border-r-[#FBE29A] rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <TriangleAlert size={18} className="text-[#8A5A00] shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm text-[#333333]">
              <p className="font-semibold text-black">
                Development UI Preview Active — Sample Layout Data Only
              </p>
              <p className="text-xs text-[#5C5C5C] mt-0.5">
                These preview figures illustrate chart and table visual states during local UI
                development. They are not real Pet-Feb business records and are completely disabled
                in production builds. Monthly Profit remains uncalculated pending approved COGS,
                VAT, and fee policies.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPreviewEnabled(false)}
            className="no-btn-slide shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-white border border-[#8A8A8A] text-xs font-semibold text-black hover:bg-[#F2F2F2] transition cursor-pointer"
          >
            <span>Return to Live Records</span>
          </button>
        </div>
      )}

      {/* Live Data Provenance & Pending Configuration Banner */}
      {!activeData.isPreview && (
        <div className="bg-white border border-[#D9D9D9] rounded-xl p-4 flex items-start gap-3">
          <Info size={17} className="text-[#1F5FA8] shrink-0 mt-0.5" />
          <div className="text-xs text-[#5C5C5C] leading-relaxed">
            <span className="font-semibold text-black">Data Source Coverage:</span>{" "}
            {activeData.schemaPending
              ? "The Buy Small ledger migration (M8) is awaiting remote application; live transaction metrics currently show ₦0."
              : "Connected to verified server-side Buy Small payment & agreement records."}{" "}
            Outright ecommerce order payments, operating outflows/expenses, and monthly profit
            calculation formulas (COGS, VAT, gateway fees, and refunds) are{" "}
            <span className="font-medium text-[#333333]">pending configuration and Pet-Feb policy approval</span>.
          </div>
        </div>
      )}

      {activeData.loadError && (
        <div
          role="alert"
          className="bg-[#FCE8E6] border border-[#F8B4B4] rounded-xl p-4 flex items-center gap-3 text-sm text-[#B3261E]"
        >
          <CircleAlert size={18} className="shrink-0" />
          <span>{activeData.loadError}</span>
        </div>
      )}

      {/* 2. Summary KPI Cards — Row 1: Operational Sales & Payment Activity */}
      <section aria-label="Sales and payment summary" className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {/* Card 1: Sales for Today */}
          <div className="bg-white border border-[#D9D9D9] rounded-xl p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#5C5C5C]">Sales for Today</span>
              <div className="w-8 h-8 rounded-lg bg-[#E8F3DA] text-[#2F5212] flex items-center justify-center shrink-0">
                <TrendingUp size={16} aria-hidden="true" />
              </div>
            </div>
            <div>
              <p
                className="text-2xl font-bold text-black tracking-tight tabular-nums"
                style={{ fontFamily: "'Space Grotesk', sans-serif" }}
              >
                {formatNaira(activeData.summary.salesTodayAmount)}
              </p>
              <p className="text-xs text-[#5C5C5C] mt-1">
                {activeData.summary.salesTodayCount}{" "}
                {activeData.summary.salesTodayCount === 1 ? "verified payment" : "verified payments"}{" "}
                today
              </p>
            </div>
            <div className="pt-2.5 border-t border-[#F2F2F2] flex items-center justify-between text-[11px]">
              <span className="text-[#5C5C5C]">Africa/Lagos (WAT)</span>
              <span className="font-medium text-[#2F5212]">
                {activeData.isPreview ? "Preview sample" : "Verified"}
              </span>
            </div>
          </div>

          {/* Card 2: Purchases for Selected Period */}
          <div className="bg-white border border-[#D9D9D9] rounded-xl p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#5C5C5C]">
                Purchases ({activeData.filter.rangeLabel})
              </span>
              <div className="w-8 h-8 rounded-lg bg-[#E8F3DA] text-[#2F5212] flex items-center justify-center shrink-0">
                <ShoppingBag size={16} aria-hidden="true" />
              </div>
            </div>
            <div>
              <p
                className="text-2xl font-bold text-black tracking-tight tabular-nums"
                style={{ fontFamily: "'Space Grotesk', sans-serif" }}
              >
                {activeData.summary.periodPurchasesCount}{" "}
                <span className="text-sm font-medium text-[#5C5C5C]">
                  {activeData.summary.periodPurchasesCount === 1 ? "purchase" : "purchases"}
                </span>
              </p>
              <p className="text-xs text-[#5C5C5C] mt-1 tabular-nums">
                Plan value: {formatNaira(activeData.summary.periodPurchasesContractValue)}
              </p>
            </div>
            <div className="pt-2.5 border-t border-[#F2F2F2] flex items-center justify-between text-[11px]">
              <span className="text-[#5C5C5C]">Activated plans</span>
              <span className="text-[#5C5C5C]">Outright orders pending</span>
            </div>
          </div>

          {/* Card 3: Successful Payments */}
          <div className="bg-white border border-[#D9D9D9] rounded-xl p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#5C5C5C]">Successful Payments</span>
              <div className="w-8 h-8 rounded-lg bg-[#E8F3DA] text-[#2F5212] flex items-center justify-center shrink-0">
                <CircleCheck size={16} aria-hidden="true" />
              </div>
            </div>
            <div>
              <p
                className="text-2xl font-bold text-black tracking-tight tabular-nums"
                style={{ fontFamily: "'Space Grotesk', sans-serif" }}
              >
                {activeData.summary.successfulPaymentsCount}
              </p>
              <p className="text-xs text-[#5C5C5C] mt-1 tabular-nums">
                Collected: {formatNaira(activeData.summary.successfulPaymentsAmount)}
              </p>
            </div>
            <div className="pt-2.5 border-t border-[#F2F2F2] flex items-center justify-between text-[11px]">
              <span className="text-[#5C5C5C]">Server-verified Paystack</span>
              <span className="inline-flex items-center gap-1 font-medium text-[#2F5212]">
                <CircleCheck size={12} aria-hidden="true" /> Confirmed
              </span>
            </div>
          </div>

          {/* Card 4: Pending Payments */}
          <div className="bg-white border border-[#D9D9D9] rounded-xl p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#5C5C5C]">Pending Payments</span>
              <div className="w-8 h-8 rounded-lg bg-[#FDF0CC] text-[#8A5A00] flex items-center justify-center shrink-0">
                <Clock size={16} aria-hidden="true" />
              </div>
            </div>
            <div>
              <p
                className="text-2xl font-bold text-black tracking-tight tabular-nums"
                style={{ fontFamily: "'Space Grotesk', sans-serif" }}
              >
                {activeData.summary.pendingPaymentsCount}
              </p>
              <p className="text-xs text-[#5C5C5C] mt-1 tabular-nums">
                Awaiting confirmation: {formatNaira(activeData.summary.pendingPaymentsAmount)}
              </p>
            </div>
            <div className="pt-2.5 border-t border-[#F2F2F2] flex items-center justify-between text-[11px]">
              <span className="text-[#5C5C5C]">Scheduled installments</span>
              <span className="font-medium text-[#8A5A00] tabular-nums">
                {activeData.summary.scheduledInstallmentsPendingCount} upcoming
              </span>
            </div>
          </div>
        </div>

        {/* Row 2: Cashflow & Profitability Ledger (3 Cards) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Card 5: Total Inflows */}
          <div className="bg-white border border-[#D9D9D9] rounded-xl p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#5C5C5C]">
                Total Inflows ({activeData.filter.rangeLabel})
              </span>
              <div className="w-8 h-8 rounded-lg bg-[#E8F3DA] text-[#2F5212] flex items-center justify-center shrink-0">
                <ArrowUpRight size={16} aria-hidden="true" />
              </div>
            </div>
            <div>
              <p
                className="text-2xl font-bold text-black tracking-tight tabular-nums"
                style={{ fontFamily: "'Space Grotesk', sans-serif" }}
              >
                {formatNaira(activeData.summary.totalInflowsAmount)}
              </p>
              <p className="text-xs text-[#5C5C5C] mt-1">
                Gross verified inflows received in period
              </p>
            </div>
          </div>

          {/* Card 6: Total Outflows */}
          <div className="bg-white border border-[#D9D9D9] rounded-xl p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#5C5C5C]">
                Total Outflows ({activeData.filter.rangeLabel})
              </span>
              <div className="w-8 h-8 rounded-lg bg-[#F2F2F2] text-[#333333] flex items-center justify-center shrink-0">
                <ArrowDownRight size={16} aria-hidden="true" />
              </div>
            </div>
            {activeData.summary.totalOutflowsAmount !== null ? (
              <div>
                <div className="flex items-center gap-2">
                  <p
                    className="text-2xl font-bold text-black tracking-tight tabular-nums"
                    style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                  >
                    {formatNaira(activeData.summary.totalOutflowsAmount)}
                  </p>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#FDF0CC] text-[#8A5A00]">
                    Preview
                  </span>
                </div>
                <p className="text-xs text-[#5C5C5C] mt-1">
                  Sample outflow preview · Live expense ledger unconfigured
                </p>
              </div>
            ) : (
              <div>
                <p
                  className="text-base font-bold text-[#333333]"
                  style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                >
                  Data unavailable
                </p>
                <p className="text-xs text-[#5C5C5C] mt-1">
                  Expense, supplier payout, and refund ledgers are not yet configured.
                </p>
              </div>
            )}
          </div>

          {/* Card 7: Monthly Profit */}
          <div className="bg-white border border-[#D9D9D9] rounded-xl p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#5C5C5C]">Monthly Profit</span>
              <div className="w-8 h-8 rounded-lg bg-[#F2F2F2] text-[#333333] flex items-center justify-center shrink-0">
                <Wallet size={16} aria-hidden="true" />
              </div>
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p
                  className="text-base font-bold text-[#333333]"
                  style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                >
                  Awaiting financial configuration
                </p>
              </div>
              <p className="text-xs text-[#5C5C5C] mt-1">
                Requires approved COGS, VAT, gateway fee, and refund rules.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Analytics Row A: Daily Sales Performance + Weekly Purchases & Payments */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Daily Sales Performance (7 cols) */}
        <div className="xl:col-span-7 bg-white border border-[#D9D9D9] rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-2 mb-5">
              <div>
                <h2
                  className="text-base font-bold text-black tracking-tight"
                  style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                >
                  Daily Sales Performance
                </h2>
                <p className="text-xs text-[#5C5C5C] mt-0.5">
                  Verified daily payment collections across recent operating days
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs text-[#5C5C5C]">
                <span className="w-3 h-3 rounded-xs bg-[#47701E]" aria-hidden="true" />
                <span>Verified Inflows (₦)</span>
              </div>
            </div>

            {!hasAnyDailySales ? (
              <div className="h-52 rounded-lg border border-dashed border-[#D9D9D9] bg-[#F8F8F8] flex flex-col items-center justify-center text-center px-4">
                <FileChartColumnIncreasing
                  size={24}
                  className="text-[#5C5C5C] mb-2"
                  aria-hidden="true"
                />
                <p
                  className="text-sm font-semibold text-black"
                  style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                >
                  No verified daily sales in this window
                </p>
                <p className="text-xs text-[#5C5C5C] max-w-sm mt-1">
                  Daily bars populate automatically as verified Paystack transactions are recorded.
                </p>
              </div>
            ) : (
              <div className="pt-4">
                <div className="h-48 flex items-end justify-between gap-2 sm:gap-3 border-b border-[#D9D9D9] pb-2 px-1">
                  {activeData.dailySales.map((pt) => {
                    const barHeight =
                      pt.inflowAmount <= 0
                        ? 4
                        : Math.max(12, Math.round((pt.inflowAmount / maxDailyInflow) * 144));
                    return (
                      <div
                        key={pt.dateKey}
                        className="flex-1 min-w-0 flex flex-col items-center justify-end gap-1.5 group"
                      >
                        <span
                          className="text-[11px] font-semibold text-[#333333] tabular-nums whitespace-nowrap"
                          style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                        >
                          {pt.inflowAmount > 0 ? formatCompactNaira(pt.inflowAmount) : "₦0"}
                        </span>
                        <div
                          style={{ height: `${barHeight}px` }}
                          title={`${pt.label}: ${formatNaira(pt.inflowAmount)} (${pt.paymentCount} payments)`}
                          className={`w-full max-w-[40px] rounded-t-md transition-all ${
                            pt.inflowAmount > 0
                              ? "bg-[#47701E] group-hover:bg-[#3B5E18]"
                              : "bg-[#E5E7EB]"
                          }`}
                        />
                      </div>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 px-1">
                  {activeData.dailySales.map((pt) => (
                    <div key={pt.dateKey} className="flex-1 min-w-0 text-center">
                      <span className="text-[11px] text-[#5C5C5C] whitespace-nowrap block">
                        {pt.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Weekly Purchases & Payments (5 cols) */}
        <div className="xl:col-span-5 bg-white border border-[#D9D9D9] rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-2 mb-5">
              <div>
                <h2
                  className="text-base font-bold text-black tracking-tight"
                  style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                >
                  Weekly Purchases &amp; Payments
                </h2>
                <p className="text-xs text-[#5C5C5C] mt-0.5">
                  Activated purchase value compared with collected payments (last 4 weeks)
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs mb-4">
              <span className="inline-flex items-center gap-1.5 text-[#333333]">
                <span className="w-3 h-3 rounded-xs bg-[#333333]" aria-hidden="true" />
                <span>Purchases Value</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#333333]">
                <span className="w-3 h-3 rounded-xs bg-[#7BB042]" aria-hidden="true" />
                <span>Payments Collected</span>
              </span>
            </div>

            {!hasAnyWeeklyActivity ? (
              <div className="h-44 rounded-lg border border-dashed border-[#D9D9D9] bg-[#F8F8F8] flex flex-col items-center justify-center text-center px-4">
                <Calendar size={22} className="text-[#5C5C5C] mb-2" aria-hidden="true" />
                <p
                  className="text-sm font-semibold text-black"
                  style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                >
                  No weekly purchase or payment activity
                </p>
                <p className="text-xs text-[#5C5C5C] mt-1">
                  4-week comparison bars appear once purchases or payments are recorded.
                </p>
              </div>
            ) : (
              <div className="space-y-3.5">
                {activeData.weeklyPerformance.map((wk) => {
                  const purchasePct = Math.round((wk.purchasesValue / maxWeeklyVal) * 100);
                  const paymentPct = Math.round((wk.paymentsAmount / maxWeeklyVal) * 100);
                  return (
                    <div key={wk.weekKey} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-black">{wk.label}</span>
                        <span className="text-[#5C5C5C] tabular-nums">
                          {wk.purchasesCount} purch. · {wk.paymentsCount} pay.
                        </span>
                      </div>
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2.5 bg-[#F2F2F2] rounded-full overflow-hidden">
                            <div
                              style={{ width: `${Math.max(wk.purchasesValue > 0 ? 4 : 0, purchasePct)}%` }}
                              className="h-full bg-[#333333] rounded-full"
                            />
                          </div>
                          <span className="w-16 text-right text-[11px] font-medium text-[#333333] tabular-nums">
                            {formatCompactNaira(wk.purchasesValue)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2.5 bg-[#F2F2F2] rounded-full overflow-hidden">
                            <div
                              style={{ width: `${Math.max(wk.paymentsAmount > 0 ? 4 : 0, paymentPct)}%` }}
                              className="h-full bg-[#7BB042] rounded-full"
                            />
                          </div>
                          <span className="w-16 text-right text-[11px] font-semibold text-[#2F5212] tabular-nums">
                            {formatCompactNaira(wk.paymentsAmount)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 4. Analytics Row B: Monthly Inflows vs Outflows + Best-Selling Products & Peak Months */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Monthly Financial Performance: Inflows vs Outflows (7 cols) */}
        <div className="xl:col-span-7 bg-white border border-[#D9D9D9] rounded-xl p-6 flex flex-col justify-between gap-6">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
              <div>
                <h2
                  className="text-base font-bold text-black tracking-tight"
                  style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                >
                  Monthly Financial Performance (Inflows vs Outflows)
                </h2>
                <p className="text-xs text-[#5C5C5C] mt-0.5">
                  6-month verified inflow trajectory alongside outflow ledger status
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <span className="inline-flex items-center gap-1.5 text-black font-medium">
                  <span className="w-3 h-3 rounded-xs bg-[#7BB042]" aria-hidden="true" />
                  <span>Inflows</span>
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#5C5C5C]">
                  <span className="w-3 h-3 rounded-xs bg-[#333333]" aria-hidden="true" />
                  <span>
                    Outflows {activeData.isPreview ? "(Preview)" : "(Ledger pending)"}
                  </span>
                </span>
              </div>
            </div>

            {!hasAnyMonthlyInflows ? (
              <div className="h-48 rounded-lg border border-dashed border-[#D9D9D9] bg-[#F8F8F8] flex flex-col items-center justify-center text-center px-4">
                <Wallet size={22} className="text-[#5C5C5C] mb-2" aria-hidden="true" />
                <p
                  className="text-sm font-semibold text-black"
                  style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                >
                  No monthly inflows recorded yet
                </p>
                <p className="text-xs text-[#5C5C5C] max-w-md mt-1">
                  Verified monthly inflows will chart here automatically. Outflow comparison awaits
                  expense and refund ledger configuration.
                </p>
              </div>
            ) : (
              <div className="pt-3">
                <div className="h-44 flex items-end justify-between gap-3 border-b border-[#D9D9D9] pb-2 px-2">
                  {activeData.monthlyPerformance.map((mp) => {
                    const inflowH =
                      mp.inflowsAmount <= 0
                        ? 4
                        : Math.max(12, Math.round((mp.inflowsAmount / maxMonthlyVal) * 136));
                    const outflowVal = mp.outflowsAmount ?? 0;
                    const outflowH =
                      mp.outflowsAmount === null
                        ? 0
                        : outflowVal <= 0
                          ? 4
                          : Math.max(10, Math.round((outflowVal / maxMonthlyVal) * 136));

                    return (
                      <div
                        key={mp.monthKey}
                        className="flex-1 min-w-0 flex flex-col items-center justify-end gap-1.5"
                      >
                        <span
                          className="text-[10px] font-semibold text-black tabular-nums"
                          style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                        >
                          {mp.inflowsAmount > 0 ? formatCompactNaira(mp.inflowsAmount) : "₦0"}
                        </span>
                        <div className="w-full flex items-end justify-center gap-1.5">
                          <div
                            style={{ height: `${inflowH}px` }}
                            title={`${mp.label} Inflows: ${formatNaira(mp.inflowsAmount)}`}
                            className={`w-full max-w-[24px] rounded-t-sm ${
                              mp.inflowsAmount > 0 ? "bg-[#7BB042]" : "bg-[#E5E7EB]"
                            }`}
                          />
                          {mp.outflowsAmount !== null && (
                            <div
                              style={{ height: `${outflowH}px` }}
                              title={`${mp.label} Outflows (Preview): ${formatNaira(outflowVal)}`}
                              className="w-full max-w-[24px] rounded-t-sm bg-[#333333]"
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between gap-3 pt-2 px-2">
                  {activeData.monthlyPerformance.map((mp) => (
                    <div key={mp.monthKey} className="flex-1 min-w-0 text-center">
                      <span className="text-[11px] text-[#5C5C5C] truncate block">{mp.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Highest-Inflow Months & Highest-Outflow Months Sub-Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#F2F2F2]">
            <div className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <p
                  className="text-xs font-bold text-black"
                  style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                >
                  Highest-Inflow Months
                </p>
                <ArrowUpRight size={14} className="text-[#3F6B1A]" aria-hidden="true" />
              </div>
              {activeData.highestInflowMonths.length === 0 ? (
                <p className="text-xs text-[#5C5C5C] py-2">
                  No verified monthly inflow records yet.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {activeData.highestInflowMonths.slice(0, 3).map((m, idx) => (
                    <li
                      key={m.monthKey}
                      className="flex items-center justify-between text-xs gap-2"
                    >
                      <span className="text-[#333333] truncate">
                        {idx + 1}. {m.label}
                      </span>
                      <span className="font-semibold text-black tabular-nums">
                        {formatNaira(m.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <p
                  className="text-xs font-bold text-black"
                  style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                >
                  Highest-Outflow Months
                </p>
                <Lock size={13} className="text-[#5C5C5C]" aria-hidden="true" />
              </div>
              {activeData.highestOutflowMonths === null ? (
                <p className="text-xs text-[#5C5C5C] py-2">
                  Data unavailable — Expense &amp; refund outflow ledger not yet configured.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {activeData.highestOutflowMonths.slice(0, 3).map((m, idx) => (
                    <li
                      key={m.monthKey}
                      className="flex items-center justify-between text-xs gap-2"
                    >
                      <span className="text-[#333333] truncate">
                        {idx + 1}. {m.label}
                      </span>
                      <span className="font-semibold text-[#333333] tabular-nums">
                        {formatNaira(m.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>

        {/* Best-Selling Products (5 cols) */}
        <div className="xl:col-span-5 bg-white border border-[#D9D9D9] rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-5">
              <div>
                <h2
                  className="text-base font-bold text-black tracking-tight"
                  style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                >
                  Best-Selling Products
                </h2>
                <p className="text-xs text-[#5C5C5C] mt-0.5">
                  Ranked by verified purchase volume in {activeData.filter.rangeLabel.toLowerCase()}
                </p>
              </div>
              <Award size={18} className="text-[#3F6B1A] shrink-0" aria-hidden="true" />
            </div>

            {activeData.bestSellingProducts.length === 0 ? (
              <div className="h-56 rounded-lg border border-dashed border-[#D9D9D9] bg-[#F8F8F8] flex flex-col items-center justify-center text-center px-4">
                <Package size={22} className="text-[#5C5C5C] mb-2" aria-hidden="true" />
                <p
                  className="text-sm font-semibold text-black"
                  style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                >
                  No verified product sales in period
                </p>
                <p className="text-xs text-[#5C5C5C] max-w-xs mt-1">
                  Products with verified purchases in the selected timeframe will rank here.
                </p>
              </div>
            ) : (
              <ul className="space-y-4">
                {activeData.bestSellingProducts.map((prod, idx) => {
                  const pct = Math.round((prod.unitsCount / maxProductUnits) * 100);
                  return (
                    <li key={prod.productId} className="space-y-1.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-semibold text-black truncate">
                            {idx + 1}. {prod.productName}
                          </p>
                          <p className="text-[11px] text-[#5C5C5C] truncate">{prod.category}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <p
                            className="text-xs sm:text-sm font-bold text-black tabular-nums"
                            style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                          >
                            {prod.unitsCount} {prod.unitsCount === 1 ? "unit" : "units"}
                          </p>
                          <p className="text-[11px] text-[#3F6B1A] font-medium tabular-nums">
                            {formatNaira(prod.verifiedInflowAmount)} collected
                          </p>
                        </div>
                      </div>
                      <div className="h-2 bg-[#F2F2F2] rounded-full overflow-hidden">
                        <div
                          style={{ width: `${Math.max(8, pct)}%` }}
                          className="h-full bg-[#7BB042] rounded-full"
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* 5. Recent Transactions Table */}
      <section className="bg-white border border-[#D9D9D9] rounded-xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-[#E5E7EB] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2
              className="text-base font-bold text-black tracking-tight"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              Recent Transactions
            </h2>
            <p className="text-xs text-[#5C5C5C] mt-0.5">
              Payment references, linked agreement/order identifiers, product details, and
              verification states
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Search input */}
            <div className="relative w-full sm:w-64">
              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#5C5C5C] pointer-events-none"
              />
              <input
                type="text"
                value={txSearch}
                onChange={(e) => setTxSearch(e.target.value)}
                placeholder="Search reference or product…"
                aria-label="Search recent transactions"
                className="w-full min-h-[38px] pl-9 pr-8 py-1.5 rounded-lg border border-[#8A8A8A] bg-white text-xs sm:text-sm text-[#333333] placeholder-[#767676] focus:outline-none focus:ring-2 focus:ring-black"
              />
              {txSearch && (
                <button
                  type="button"
                  onClick={() => setTxSearch("")}
                  aria-label="Clear transaction search"
                  className="no-btn-slide absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#5C5C5C] hover:text-black rounded cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {/* Status filter pills */}
            <div className="inline-flex items-center bg-[#F2F2F2] p-1 rounded-lg border border-[#D9D9D9]">
              {(["all", "successful", "pending", "failed"] as const).map((st) => {
                const active = txStatusFilter === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setTxStatusFilter(st)}
                    className={`no-btn-slide px-2.5 py-1 min-h-[30px] rounded-md text-xs font-medium capitalize transition cursor-pointer ${
                      active
                        ? "bg-white text-black font-semibold border border-[#D9D9D9]"
                        : "text-[#5C5C5C] hover:text-black"
                    }`}
                  >
                    {st}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {filteredTransactions.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <div className="w-11 h-11 rounded-xl bg-[#F2F2F2] text-[#333333] flex items-center justify-center mx-auto mb-3">
              <Receipt size={20} aria-hidden="true" />
            </div>
            <p
              className="text-sm font-bold text-black"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              {activeData.recentTransactions.length === 0
                ? "No transactions recorded in this period"
                : "No transactions match your filter"}
            </p>
            <p className="text-xs text-[#5C5C5C] max-w-md mx-auto mt-1">
              {activeData.recentTransactions.length === 0
                ? "Verified payment records from Paystack deposits, installments, and future outright orders will appear here automatically."
                : "Adjust your search term or status filter to view matching transaction records."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm min-w-[760px]">
              <thead>
                <tr className="bg-[#F8F8F8] border-b border-[#D9D9D9] text-[#333333] font-medium text-xs">
                  <th className="px-5 py-3.5 whitespace-nowrap">Payment / Order Ref</th>
                  <th className="px-5 py-3.5">Product &amp; Channel</th>
                  <th className="px-5 py-3.5">Customer</th>
                  <th className="px-5 py-3.5 text-right whitespace-nowrap">Amount</th>
                  <th className="px-5 py-3.5 whitespace-nowrap">Payment Status</th>
                  <th className="px-5 py-3.5 whitespace-nowrap">Transaction Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {filteredTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-[#F4F9EC]/60 transition">
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <p
                        className="font-semibold text-black text-xs sm:text-sm"
                        style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                      >
                        {tx.paymentReference}
                      </p>
                      <p className="text-[11px] text-[#5C5C5C] mt-0.5">
                        Ref: {tx.orderOrAgreementRef}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 max-w-[260px]">
                      <p className="font-medium text-black truncate">{tx.productName}</p>
                      <p className="text-[11px] text-[#5C5C5C] mt-0.5">{tx.channelLabel}</p>
                    </td>
                    <td className="px-5 py-3.5 max-w-[180px]">
                      <p className="text-[#333333] truncate">{tx.customerName}</p>
                      {tx.paymentMethod && (
                        <p className="text-[11px] text-[#5C5C5C] capitalize mt-0.5">
                          {tx.paymentMethod.replace(/_/g, " ")}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <span
                        className="font-bold text-black tabular-nums"
                        style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                      >
                        {formatNaira(tx.amount)}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <PaymentStatusPill status={tx.status} />
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-xs text-[#5C5C5C]">
                      {formatDateTime(tx.occurredAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
