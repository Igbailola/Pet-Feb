"use client";

import { useState } from "react";
import Link from "next/link";
import { Search, ArrowRight } from "lucide-react";
import type { AdminAgreementWithCustomer } from "@/lib/buy-small-admin-queries";
import { formatNaira } from "@/lib/public-types";
import { formatBuySmallFrequencyLabel } from "@/services/buy-small/types";
import {
  DataTable,
  Pagination,
  SortSelect,
  type DataTableColumn,
} from "@/components/admin/ui";
import { Sheet } from "@/components/ui/sheet";
import { BuySmallStatusPill } from "./status-pill";

const PAGE_SIZE = 10;

type SortField =
  | "activated_desc"
  | "balance_desc"
  | "next_due_asc"
  | "progress_desc";

export function ActiveCustomersTable({
  agreements,
  mode,
}: {
  agreements: AdminAgreementWithCustomer[];
  mode: "active" | "repaying" | "completed";
}) {
  const [search, setSearch] = useState("");
  const [frequencyFilter, setFrequencyFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<SortField>(
    mode === "repaying" ? "balance_desc" : "activated_desc"
  );
  const [page, setPage] = useState(1);
  const [drawerCustomer, setDrawerCustomer] = useState<AdminAgreementWithCustomer | null>(null);

  const filtered = agreements
    .filter((row) => {
      if (frequencyFilter !== "all" && row.repayment_frequency !== frequencyFilter) {
        return false;
      }
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        row.customerName.toLowerCase().includes(q) ||
        row.customerEmail.toLowerCase().includes(q) ||
        (row.customerPhone || "").toLowerCase().includes(q) ||
        row.agreement_ref.toLowerCase().includes(q) ||
        row.product_name.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      switch (sortBy) {
        case "balance_desc":
          return b.outstanding_balance - a.outstanding_balance;
        case "progress_desc":
          return b.progressPercent - a.progressPercent;
        case "next_due_asc": {
          const da = a.next_payment_date || "9999-12-31";
          const db = b.next_payment_date || "9999-12-31";
          return da.localeCompare(db);
        }
        case "activated_desc":
        default: {
          const da = a.activated_at || a.approved_at;
          const db = b.activated_at || b.approved_at;
          return db.localeCompare(da);
        }
      }
    });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const columns: DataTableColumn<AdminAgreementWithCustomer>[] = [
    {
      key: "customer",
      header: "Customer",
      cell: (row) => (
        <div>
          <Link
            href={`/admin/buy-small/customers/${row.id}`}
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
      key: "agreement",
      header: "Product & Ref",
      cell: (row) => (
        <div>
          <span className="font-medium text-black block">{row.product_name}</span>
          <span className="font-mono text-[11px] text-[#6B7280]">
            {row.agreement_ref} · Activated{" "}
            {row.activated_at
              ? new Date(row.activated_at).toLocaleDateString("en-NG")
              : "—"}
          </span>
        </div>
      ),
    },
    {
      key: "amounts",
      header: "Plan / Paid / Balance",
      cell: (row) => (
        <div className="space-y-0.5">
          <div className="text-black font-semibold">
            {formatNaira(row.total_plan_amount)}
          </div>
          <div className="text-[11px] text-[#3F6B1A]">
            Paid: {formatNaira(row.amount_paid)}
          </div>
          <div className="text-[11px] text-[#6B7280]">
            Balance: {formatNaira(row.outstanding_balance)}
          </div>
        </div>
      ),
    },
    {
      key: "schedule",
      header:
        mode === "completed" ? "Completed" : "Frequency & Next Due",
      cell: (row) =>
        mode === "completed" ? (
          <div>
            <span className="font-medium text-black block">
              {row.completed_at
                ? new Date(row.completed_at).toLocaleDateString("en-NG")
                : "—"}
            </span>
            <span className="text-[11px] text-[#6B7280]">
              {formatBuySmallFrequencyLabel(row.repayment_frequency)}
            </span>
          </div>
        ) : (
          <div>
            <span className="font-medium text-black block">
              {formatBuySmallFrequencyLabel(row.repayment_frequency)}
            </span>
            <span className="text-[11px] text-[#6B7280] block">
              Next:{" "}
              {row.next_payment_date
                ? new Date(row.next_payment_date).toLocaleDateString("en-NG")
                : "—"}
            </span>
            <span className="text-[11px] text-[#6B7280]">
              {row.remainingInstallments} inst. left
            </span>
          </div>
        ),
    },
    {
      key: "progress",
      header: "Progress",
      cell: (row) => (
        <div className="w-28 space-y-1">
          <div className="flex justify-between text-[11px] font-medium text-[#374151]">
            <span>{row.progressPercent}%</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[#E5E7EB] overflow-hidden">
            <div
              className="h-full bg-[#47701E]"
              style={{ width: `${row.progressPercent}%` }}
            />
          </div>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (row) => <BuySmallStatusPill status={row.status} />,
    },
    {
      key: "open",
      header: "",
      className: "text-right",
      cell: (row) => (
        <Link
          href={`/admin/buy-small/customers/${row.id}`}
          className="no-btn-slide inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E5E7EB] text-xs font-semibold text-black hover:bg-[#F3F4F6] transition"
        >
          <span>Profile</span>
          <ArrowRight size={12} />
        </Link>
      ),
    },
  ];

  return (
    <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
      <div className="p-4 border-b border-[#E5E7EB] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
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
            placeholder="Search customer name, email, ref, or product..."
            className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#D1D5DB] text-xs text-black placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#47701E]/20 focus:border-[#47701E]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {["all", "weekly", "biweekly", "monthly"].map((freq) => (
            <button
              key={freq}
              type="button"
              onClick={() => {
                setFrequencyFilter(freq);
                setPage(1);
              }}
              className={`no-btn-slide px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                frequencyFilter === freq
                  ? "bg-[#47701E] text-white"
                  : "bg-[#F3F4F6] text-[#4B5563] hover:bg-[#E5E7EB]"
              }`}
            >
              {freq === "all" ? "All Frequencies" : freq}
            </button>
          ))}

          <SortSelect
            value={sortBy}
            onChange={(val) => setSortBy(val)}
            options={[
              { label: "Newest Activated", value: "activated_desc" },
              { label: "Highest Balance", value: "balance_desc" },
              { label: "Soonest Payment Due", value: "next_due_asc" },
              { label: "Highest Progress", value: "progress_desc" },
            ]}
          />
        </div>
      </div>

      <DataTable
        columns={columns}
        data={paginated}
        rowKey={(r) => r.id}
        onRowClick={(r) => setDrawerCustomer(r)}
        emptyTitle={
          mode === "completed"
            ? "No completed Buy Small plans yet"
            : "No active Buy Small customers yet"
        }
        emptyMessage={
          mode === "completed"
            ? "Plans transition to completed automatically once all payments are verified and the balance reaches zero."
            : "Customers appear here once an approved Buy Small application receives a verified initial deposit."
        }
        renderMobileCard={(row) => (
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <Link
                href={`/admin/buy-small/customers/${row.id}`}
                className="font-semibold text-black hover:underline"
              >
                {row.customerName}
              </Link>
              <BuySmallStatusPill status={row.status} />
            </div>
            <p className="text-[#6B7280]">
              {row.product_name} · {row.agreement_ref}
            </p>
            <p className="text-black">
              Paid {formatNaira(row.amount_paid)} / {formatNaira(row.total_plan_amount)} ·
              Balance {formatNaira(row.outstanding_balance)}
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

      <Sheet
        open={Boolean(drawerCustomer)}
        onClose={() => setDrawerCustomer(null)}
        title="Financing Plan Summary"
        subtitle={drawerCustomer?.agreement_ref}
        fullViewHref={drawerCustomer ? `/admin/buy-small/customers/${drawerCustomer.id}` : undefined}
        fullViewLabel="Open Customer Profile"
        size="lg"
      >
        {drawerCustomer && (
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  className="text-base font-bold text-black"
                  style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                >
                  {drawerCustomer.customerName}
                </h3>
                <p className="text-xs text-[#6B7280]">
                  {drawerCustomer.customerEmail}
                  {drawerCustomer.customerPhone ? ` · ${drawerCustomer.customerPhone}` : ""}
                </p>
              </div>
              <BuySmallStatusPill status={drawerCustomer.status} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 border border-[#E5E7EB] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E5E7EB] bg-[#F9FAFB]">
              <div className="p-3">
                <p className="text-[11px] text-[#6B7280]">Plan Total</p>
                <p className="text-xs font-bold text-black mt-0.5">
                  {formatNaira(drawerCustomer.total_plan_amount)}
                </p>
              </div>
              <div className="p-3">
                <p className="text-[11px] text-[#6B7280]">Paid So Far</p>
                <p className="text-xs font-bold text-[#3F6B1A] mt-0.5">
                  {formatNaira(drawerCustomer.amount_paid)}
                </p>
              </div>
              <div className="p-3">
                <p className="text-[11px] text-[#6B7280]">Outstanding</p>
                <p className="text-xs font-bold text-black mt-0.5">
                  {formatNaira(drawerCustomer.outstanding_balance)}
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-medium">
                <span className="text-[#6B7280]">Repayment Progress</span>
                <span className="text-black">{drawerCustomer.progressPercent}%</span>
              </div>
              <div className="h-2 rounded-full bg-[#E5E7EB] overflow-hidden">
                <div
                  className="h-full bg-[#47701E]"
                  style={{ width: `${drawerCustomer.progressPercent}%` }}
                />
              </div>
            </div>

            <div className="rounded-xl border border-[#E5E7EB] p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Product</span>
                <span className="font-semibold text-black">{drawerCustomer.product_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Frequency</span>
                <span className="font-semibold text-black">
                  {formatBuySmallFrequencyLabel(drawerCustomer.repayment_frequency)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Remaining Installments</span>
                <span className="font-semibold text-black">
                  {drawerCustomer.remainingInstallments}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Next Payment Due</span>
                <span className="font-semibold text-black">
                  {drawerCustomer.next_payment_date
                    ? new Date(drawerCustomer.next_payment_date).toLocaleDateString("en-NG")
                    : "Completed / Settled"}
                </span>
              </div>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}
