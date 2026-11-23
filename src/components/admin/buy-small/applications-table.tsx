"use client";

import { useState, useTransition } from "react";
import {
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  Loader2,
  X,
} from "lucide-react";
import {
  approveBuySmallApplicationAction,
  markBuySmallApplicationUnderReviewAction,
  rejectBuySmallApplicationAction,
} from "@/app/actions/buy-small-admin";
import type { AdminApplicationWithCustomer } from "@/lib/buy-small-admin-queries";
import { formatNaira } from "@/lib/public-types";
import { formatBuySmallFrequencyLabel } from "@/services/buy-small/types";
import { DataTable, Pagination, type DataTableColumn } from "@/components/admin/ui";
import { Sheet } from "@/components/ui/sheet";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/admin/toast";
import { BuySmallStatusPill } from "./status-pill";

const PAGE_SIZE = 10;

export function ApplicationsTable({
  initialApplications,
  canReview,
  canApprove,
}: {
  initialApplications: AdminApplicationWithCustomer[];
  canReview: boolean;
  canApprove: boolean;
}) {
  const { showToast } = useToast();
  const [applications, setApplications] = useState(initialApplications);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [drawerApp, setDrawerApp] = useState<AdminApplicationWithCustomer | null>(null);
  const [rejectingApp, setRejectingApp] =
    useState<AdminApplicationWithCustomer | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [isPending, startTransition] = useTransition();

  const handleMarkUnderReview = (app: AdminApplicationWithCustomer) => {
    startTransition(async () => {
      const res = await markBuySmallApplicationUnderReviewAction(app.id);
      if (res.error) {
        showToast(res.error, "error");
        return;
      }
      setApplications((prev) =>
        prev.map((a) =>
          a.id === app.id ? { ...a, status: "under_review" } : a
        )
      );
      showToast(`${app.application_ref} moved to Under Review.`, "success");
    });
  };

  const handleApprove = (app: AdminApplicationWithCustomer) => {
    startTransition(async () => {
      const res = await approveBuySmallApplicationAction({
        applicationId: app.id,
      });
      if (res.error) {
        showToast(res.error, "error");
        return;
      }
      setApplications((prev) =>
        prev.map((a) =>
          a.id === app.id
            ? { ...a, status: "approved", approved_at: new Date().toISOString() }
            : a
        )
      );
      showToast(
        `Approved ${app.application_ref}. Agreement ${res.agreementRef || ""} created & customer notified.`,
        "success"
      );
    });
  };

  const handleReject = () => {
    if (!rejectingApp) return;
    if (!rejectionReason.trim()) {
      showToast("Please provide a rejection reason.", "error");
      return;
    }
    startTransition(async () => {
      const res = await rejectBuySmallApplicationAction({
        applicationId: rejectingApp.id,
        rejectionReason: rejectionReason.trim(),
      });
      if (res.error) {
        showToast(res.error, "error");
        return;
      }
      setApplications((prev) =>
        prev.map((a) =>
          a.id === rejectingApp.id
            ? {
                ...a,
                status: "rejected",
                rejection_reason: rejectionReason.trim(),
              }
            : a
        )
      );
      showToast(`Application ${rejectingApp.application_ref} rejected.`, "info");
      setRejectingApp(null);
      setRejectionReason("");
    });
  };

  const filtered = applications.filter((app) => {
    if (statusFilter !== "all" && app.status !== statusFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      app.application_ref.toLowerCase().includes(q) ||
      app.customerName.toLowerCase().includes(q) ||
      app.customerEmail.toLowerCase().includes(q) ||
      app.product_name.toLowerCase().includes(q)
    );
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const columns: DataTableColumn<AdminApplicationWithCustomer>[] = [
    {
      key: "ref",
      header: "Application",
      cell: (row) => (
        <div>
          <span className="font-mono font-semibold text-black block">
            {row.application_ref}
          </span>
          <span className="text-[11px] text-[#6B7280]">
            {new Date(row.created_at).toLocaleDateString("en-NG", {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </span>
        </div>
      ),
    },
    {
      key: "customer",
      header: "Customer",
      cell: (row) => (
        <div>
          <span className="font-semibold text-black block">{row.customerName}</span>
          <span className="text-[11px] text-[#6B7280] block">{row.customerEmail}</span>
          <span className="text-[11px] text-[#4B5563]">
            KYC: {row.customerKycStatus}
          </span>
        </div>
      ),
    },
    {
      key: "plan",
      header: "Product & Terms",
      cell: (row) => (
        <div>
          <span className="font-medium text-black block">{row.product_name}</span>
          <span className="text-[11px] text-[#6B7280]">
            Total {formatNaira(row.total_plan_amount)} · {row.deposit_percent}% deposit (
            {formatNaira(row.deposit_amount)}) · {row.installment_count}×{" "}
            {formatBuySmallFrequencyLabel(row.repayment_frequency)}
          </span>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (row) => <BuySmallStatusPill status={row.status} />,
    },
    {
      key: "actions",
      header: "Actions",
      className: "text-right",
      cell: (row) => {
        const actionable = row.status === "submitted" || row.status === "under_review";
        if (!actionable) {
          return (
            <span className="text-[11px] text-[#6B7280]">
              {row.status === "rejected" && row.rejection_reason
                ? `Reason: ${row.rejection_reason}`
                : "Processed"}
            </span>
          );
        }
        return (
          <div className="inline-flex items-center justify-end gap-1.5">
            {canReview && row.status === "submitted" && (
              <button
                type="button"
                disabled={isPending}
                onClick={() => handleMarkUnderReview(row)}
                className="no-btn-slide px-2.5 py-1.5 rounded-lg border border-[#D1D5DB] text-xs font-medium text-[#374151] hover:bg-[#F3F4F6] transition cursor-pointer disabled:opacity-50"
              >
                <Clock size={12} className="inline mr-1" />
                Review
              </button>
            )}
            {canApprove && (
              <>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleApprove(row)}
                  className="no-btn-slide px-3 py-1.5 rounded-lg bg-[#47701E] hover:bg-[#3B5E18] text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 size={12} className="inline mr-1" />
                  Approve
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => setRejectingApp(row)}
                  className="no-btn-slide px-3 py-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#B3261E] hover:bg-[#FEE2E2] text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                >
                  <XCircle size={12} className="inline mr-1" />
                  Reject
                </button>
              </>
            )}
          </div>
        );
      },
    },
  ];

  return (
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
            placeholder="Search customer, ref, or product..."
            className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#D1D5DB] text-xs text-black placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#47701E]/20 focus:border-[#47701E]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {["all", "submitted", "under_review", "approved", "rejected"].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                setStatusFilter(s);
                setPage(1);
              }}
              className={`no-btn-slide px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                statusFilter === s
                  ? "bg-[#47701E] text-white"
                  : "bg-[#F3F4F6] text-[#4B5563] hover:bg-[#E5E7EB]"
              }`}
            >
              {s === "all" ? "All" : s.replace(/_/g, " ")}
            </button>
          ))}
        </div>
      </div>

      <DataTable
        columns={columns}
        data={paginated}
        rowKey={(r) => r.id}
        onRowClick={(r) => setDrawerApp(r)}
        emptyTitle="No Buy Small applications found"
        emptyMessage="Buy Small applications submitted by KYC-verified customers will appear here for review."
        renderMobileCard={(row) => (
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono font-semibold text-black">
                {row.application_ref}
              </span>
              <BuySmallStatusPill status={row.status} />
            </div>
            <p className="font-semibold text-black">{row.customerName}</p>
            <p className="text-[#6B7280]">{row.product_name}</p>
            <p className="text-[#374151]">
              Total {formatNaira(row.total_plan_amount)} · Deposit{" "}
              {formatNaira(row.deposit_amount)}
            </p>
            {canApprove &&
              (row.status === "submitted" || row.status === "under_review") && (
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleApprove(row)}
                    className="no-btn-slide flex-1 py-2 rounded-lg bg-[#47701E] text-white font-semibold text-xs"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => setRejectingApp(row)}
                    className="no-btn-slide flex-1 py-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#B3261E] font-semibold text-xs"
                  >
                    Reject
                  </button>
                </div>
              )}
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

      {/* Reject Reason Dialog */}
      <Dialog
        open={Boolean(rejectingApp)}
        onClose={() => {
          setRejectingApp(null);
          setRejectionReason("");
        }}
        title={rejectingApp ? `Reject Application ${rejectingApp.application_ref}` : "Reject Application"}
        subtitle={rejectingApp ? rejectingApp.customerName : undefined}
        size="sm"
        closeDisabled={isPending}
      >
        {rejectingApp && (
          <div className="space-y-4">
            <p className="text-xs text-[#6B7280]">
              Enter a clear rejection reason for {rejectingApp.customerName}. This reason is saved to the audit log and shown to the customer.
            </p>
            <textarea
              rows={3}
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="Explain why this application was not approved..."
              className="w-full rounded-lg border border-[#D1D5DB] p-3 text-xs text-black focus:outline-none focus:ring-2 focus:ring-[#47701E]/20 focus:border-[#47701E]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setRejectingApp(null);
                  setRejectionReason("");
                }}
                className="px-4 py-2 rounded-lg border border-[#D1D5DB] text-xs font-medium text-[#374151] hover:bg-[#F3F4F6] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={handleReject}
                className="px-4 py-2 rounded-lg bg-[#B3261E] hover:bg-red-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {isPending && <Loader2 size={13} className="animate-spin" />}
                Confirm Reject
              </button>
            </div>
          </div>
        )}
      </Dialog>

      {/* Buy Small Application Quick-View Drawer */}
      <Sheet
        open={Boolean(drawerApp)}
        onClose={() => setDrawerApp(null)}
        title="Buy Small Application"
        subtitle={drawerApp?.application_ref}
        size="lg"
        footer={
          drawerApp && (drawerApp.status === "submitted" || drawerApp.status === "under_review") ? (
            <div className="flex flex-wrap items-center justify-between w-full gap-2">
              <div>
                {canApprove && (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => {
                      const target = drawerApp;
                      setDrawerApp(null);
                      setRejectingApp(target);
                    }}
                    className="no-btn-slide px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#FEF2F2] text-[#B3261E] border border-[#FECACA] hover:bg-[#FCE8E6] cursor-pointer"
                  >
                    Reject Application
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                {canReview && drawerApp.status === "submitted" && (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => {
                      handleMarkUnderReview(drawerApp);
                      setDrawerApp(null);
                    }}
                    className="no-btn-slide px-3.5 py-2 rounded-lg text-xs font-medium border border-[#D1D5DB] bg-white text-[#374151] cursor-pointer"
                  >
                    Mark Under Review
                  </button>
                )}
                {canApprove && (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => {
                      handleApprove(drawerApp);
                      setDrawerApp(null);
                    }}
                    className="no-btn-slide px-4 py-2 rounded-lg text-xs font-semibold bg-[#47701E] text-white hover:bg-[#3B5E18] cursor-pointer"
                  >
                    Approve Plan
                  </button>
                )}
              </div>
            </div>
          ) : undefined
        }
      >
        {drawerApp && (
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  className="text-base font-bold text-black"
                  style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                >
                  {drawerApp.customerName}
                </h3>
                <p className="text-xs text-[#6B7280]">{drawerApp.customerEmail}</p>
              </div>
              <BuySmallStatusPill status={drawerApp.status} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 border border-[#E5E7EB] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E5E7EB] bg-[#F9FAFB]">
              <div className="p-3">
                <p className="text-[11px] text-[#6B7280]">Plan Total</p>
                <p className="text-xs font-bold text-black mt-0.5">
                  {formatNaira(drawerApp.total_plan_amount)}
                </p>
              </div>
              <div className="p-3">
                <p className="text-[11px] text-[#6B7280]">Deposit ({drawerApp.deposit_percent}%)</p>
                <p className="text-xs font-semibold text-black mt-0.5">
                  {formatNaira(drawerApp.deposit_amount)}
                </p>
              </div>
              <div className="p-3">
                <p className="text-[11px] text-[#6B7280]">Schedule</p>
                <p className="text-xs font-semibold text-black mt-0.5">
                  {drawerApp.installment_count}× {formatBuySmallFrequencyLabel(drawerApp.repayment_frequency)}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-[#E5E7EB] p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Selected Product</span>
                <span className="font-semibold text-black">{drawerApp.product_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Customer KYC Standing</span>
                <span className="font-semibold text-black capitalize">
                  {drawerApp.customerKycStatus}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Installment Amount</span>
                <span className="font-semibold text-black">
                  {formatNaira(drawerApp.installment_amount)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Installation Location</span>
                <span className="font-medium text-black text-right">
                  {drawerApp.installation_address}, {drawerApp.installation_state}
                </span>
              </div>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}
