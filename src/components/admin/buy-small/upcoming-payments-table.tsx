"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, Search } from "lucide-react";
import type { AdminUpcomingInstallmentItem } from "@/lib/buy-small-admin-queries";
import type { BuySmallPolicyConfig } from "@/services/buy-small/types";
import { formatNaira } from "@/lib/public-types";
import { DataTable, Pagination, type DataTableColumn } from "@/components/admin/ui";
import { Sheet } from "@/components/ui/sheet";
import { BuySmallStatusPill } from "./status-pill";

const PAGE_SIZE = 10;

export function UpcomingPaymentsTable({
  items,
  policy,
}: {
  items: AdminUpcomingInstallmentItem[];
  policy: BuySmallPolicyConfig;
}) {
  const [search, setSearch] = useState("");
  const [bucketFilter, setBucketFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [drawerInst, setDrawerInst] = useState<AdminUpcomingInstallmentItem | null>(null);

  const filtered = items.filter((item) => {
    if (bucketFilter !== "all" && item.dueBucket !== bucketFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      item.customerName.toLowerCase().includes(q) ||
      item.customerEmail.toLowerCase().includes(q) ||
      item.agreementRef.toLowerCase().includes(q) ||
      item.productName.toLowerCase().includes(q)
    );
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const columns: DataTableColumn<AdminUpcomingInstallmentItem>[] = [
    {
      key: "customer",
      header: "Customer",
      cell: (row) => (
        <div>
          <Link
            href={`/admin/buy-small/customers/${row.agreement_id}`}
            className="font-semibold text-black hover:text-[#47701E] hover:underline block"
          >
            {row.customerName}
          </Link>
          <span className="text-[11px] text-[#6B7280] block">
            {row.customerEmail}
            {row.customerPhone ? ` · ${row.customerPhone}` : ""}
          </span>
        </div>
      ),
    },
    {
      key: "product",
      header: "Product & Installment",
      cell: (row) => (
        <div>
          <span className="font-medium text-black block">{row.productName}</span>
          <span className="font-mono text-[11px] text-[#6B7280]">
            {row.agreementRef} · Inst. #{row.installment_number}
          </span>
        </div>
      ),
    },
    {
      key: "amount",
      header: "Expected Amount",
      cell: (row) => (
        <div>
          <span className="font-semibold text-black block">
            {formatNaira(row.expected_amount)}
          </span>
          <span className="text-[11px] text-[#6B7280]">
            Plan Balance: {formatNaira(row.outstandingBalance)}
          </span>
        </div>
      ),
    },
    {
      key: "due",
      header: "Due Date",
      cell: (row) => (
        <div>
          <span className="font-medium text-black block">
            {new Date(row.due_date).toLocaleDateString("en-NG", {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </span>
          <span className="text-[11px] text-[#6B7280]">
            {row.dueBucket === "due_today"
              ? "Due Today"
              : row.dueBucket === "due_this_week"
              ? "Due This Week"
              : row.dueBucket === "overdue"
              ? "Overdue"
              : row.dueBucket === "past_due_unapproved"
              ? "Past Scheduled Date"
              : "Upcoming"}
          </span>
        </div>
      ),
    },
    {
      key: "status",
      header: "Payment Status",
      cell: (row) => (
        <BuySmallStatusPill
          status={row.dueBucket === "overdue" ? "overdue" : row.status}
        />
      ),
    },
  ];

  const filterTabs: Array<{ key: string; label: string }> = [
    { key: "all", label: "All Unpaid" },
    { key: "due_today", label: "Due Today" },
    { key: "due_this_week", label: "Due This Week" },
    { key: "upcoming", label: "Upcoming" },
    ...(policy.overdue_policy_approved
      ? [{ key: "overdue", label: "Overdue" }]
      : []),
  ];

  return (
    <div className="space-y-4">
      {!policy.overdue_policy_approved && (
        <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-[#92400E]">
          <AlertTriangle size={16} className="shrink-0 mt-0.5" />
          <span>
            <strong>Overdue Classification Disabled:</strong> Per Pet-Feb requirements, formal overdue status, grace periods, and late-payment penalties are pending policy approval and are not fabricated here. Past scheduled dates remain labelled neutrally as &ldquo;Past Scheduled Date&rdquo;.
          </span>
        </div>
      )}

      <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
        <div className="p-4 border-b border-[#E5E7EB] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] pointer-events-none"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search customer, agreement, or product..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#D1D5DB] text-xs text-black placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#47701E]/20 focus:border-[#47701E]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {filterTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setBucketFilter(tab.key);
                  setPage(1);
                }}
                className={`no-btn-slide px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                  bucketFilter === tab.key
                    ? "bg-[#47701E] text-white"
                    : "bg-[#F3F4F6] text-[#4B5563] hover:bg-[#E5E7EB]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <DataTable
          columns={columns}
          data={paginated}
          rowKey={(r) => r.id}
          onRowClick={(r) => setDrawerInst(r)}
          emptyTitle="No upcoming installment payments"
          emptyMessage="Scheduled unpaid installments for active Buy Small plans will appear here."
          renderMobileCard={(row) => (
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between gap-2">
                <Link
                  href={`/admin/buy-small/customers/${row.agreement_id}`}
                  className="font-semibold text-black hover:underline"
                >
                  {row.customerName}
                </Link>
                <BuySmallStatusPill status={row.status} />
              </div>
              <p className="text-[#6B7280]">
                {row.productName} · Inst. #{row.installment_number}
              </p>
              <p className="text-black font-semibold">
                {formatNaira(row.expected_amount)} · Due {row.due_date}
              </p>
            </div>
          )}
        />

        <Pagination
          currentPage={safePage}
          totalPages={totalPages}
          onPageChange={setPage}
          totalItems={filtered.length}
          pageSize={PAGE_SIZE}
        />
      </div>

      <Sheet
        open={Boolean(drawerInst)}
        onClose={() => setDrawerInst(null)}
        title="Installment Overview"
        subtitle={
          drawerInst
            ? `${drawerInst.agreementRef} · Installment #${drawerInst.installment_number}`
            : undefined
        }
        fullViewHref={
          drawerInst ? `/admin/buy-small/customers/${drawerInst.agreement_id}` : undefined
        }
        fullViewLabel="Open Customer Plan"
        size="md"
      >
        {drawerInst && (
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  className="text-base font-bold text-black"
                  style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                >
                  {drawerInst.customerName}
                </h3>
                <p className="text-xs text-[#6B7280]">{drawerInst.customerEmail}</p>
              </div>
              <BuySmallStatusPill
                status={drawerInst.dueBucket === "overdue" ? "overdue" : drawerInst.status}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 border border-[#E5E7EB] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E5E7EB] bg-[#F9FAFB]">
              <div className="p-3">
                <p className="text-[11px] text-[#6B7280]">Expected</p>
                <p className="text-xs font-bold text-black mt-0.5">
                  {formatNaira(drawerInst.expected_amount)}
                </p>
              </div>
              <div className="p-3">
                <p className="text-[11px] text-[#6B7280]">Due Date</p>
                <p className="text-xs font-semibold text-black mt-0.5">
                  {new Date(drawerInst.due_date).toLocaleDateString("en-NG", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </p>
              </div>
              <div className="p-3">
                <p className="text-[11px] text-[#6B7280]">Plan Balance</p>
                <p className="text-xs font-semibold text-black mt-0.5">
                  {formatNaira(drawerInst.outstandingBalance)}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-[#E5E7EB] p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Product</span>
                <span className="font-semibold text-black">{drawerInst.productName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Agreement Ref</span>
                <span className="font-mono font-semibold text-black">
                  {drawerInst.agreementRef}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Timing</span>
                <span className="font-medium text-black capitalize">
                  {drawerInst.dueBucket.replace(/_/g, " ")}
                </span>
              </div>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}
