"use client";

import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { DataTable, StatusBadge, type DataTableColumn } from "./ui";

export interface RecentVerificationRow {
  id: string;
  refCode: string;
  applicantName: string;
  decision: "pending" | "approved" | "rejected";
  submittedAt: string;
}

interface RecentVerificationsCardProps {
  submissions: RecentVerificationRow[];
  pendingCount: number;
}

function formatSubmittedDate(ts: string): string {
  try {
    return new Date(ts).toLocaleDateString("en-NG", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "Africa/Lagos",
    });
  } catch {
    return ts;
  }
}

export function RecentVerificationsCard({
  submissions,
  pendingCount,
}: RecentVerificationsCardProps) {
  const columns: DataTableColumn<RecentVerificationRow>[] = [
    {
      key: "refCode",
      header: "Applicant",
      cell: (sub) => (
        <div className="min-w-0">
          <p className="font-semibold text-black truncate max-w-[240px] xl:max-w-[180px]">
            {sub.applicantName}
          </p>
          <p className="font-mono text-[11px] text-[#6B7280]">{sub.refCode}</p>
        </div>
      ),
    },
    {
      key: "decision",
      header: "Status",
      cell: (sub) => <StatusBadge status={sub.decision} />,
    },
    {
      key: "submitted",
      header: "Submitted",
      className: "whitespace-nowrap text-[#6B7280]",
      cell: (sub) => formatSubmittedDate(sub.submittedAt),
    },
    {
      key: "action",
      header: "",
      className: "text-right whitespace-nowrap",
      cell: (sub) => (
        <Link
          href={`/admin/verifications/${sub.id}`}
          className={`no-btn-slide inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-lg border transition ${
            sub.decision === "pending"
              ? "bg-[#47701E] hover:bg-[#3B5E18] text-white border-[#3B5E18]"
              : "bg-white hover:bg-[#F4F9EC] text-[#333333] border-[#E5E7EB]"
          }`}
        >
          {sub.decision === "pending" ? "Review" : "View"}
          <ArrowRight size={12} />
        </Link>
      ),
    },
  ];

  return (
    <section className="bg-white rounded-xl border border-[#E5E7EB] shadow-xs overflow-hidden flex flex-col justify-between">
      <div>
        <div className="p-5 sm:p-6 border-b border-[#F3F4F6] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#FFF8E6] text-[#92400E] flex items-center justify-center shrink-0">
              <ShieldCheck size={16} />
            </div>
            <div>
              <h2
                className="text-base font-bold text-black tracking-tight"
                style={{ fontFamily: "'Space Grotesk', sans-serif" }}
              >
                Recent Verifications
              </h2>
              <p className="text-xs text-[#6B7280]">
                Latest Buy Small KYC submissions requiring or completed review
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                pendingCount > 0
                  ? "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                  : "bg-[#E8F3DA] text-[#1F3A0B] border-[#C3E49E]"
              }`}
            >
              {pendingCount} pending
            </span>
            <Link
              href="/admin/verifications"
              className="no-btn-slide text-xs font-semibold text-[#1F3A0B] hover:underline"
            >
              View all
            </Link>
          </div>
        </div>

        <DataTable
          columns={columns}
          data={submissions.slice(0, 5)}
          rowKey={(sub) => sub.id}
          emptyTitle="No KYC submissions yet"
          emptyMessage="Customer Buy Small verification requests will appear here once submitted."
          emptyIcon={<ShieldCheck size={20} className="text-[#1F3A0B]" />}
          renderMobileCard={(sub) => (
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <p className="text-xs font-bold text-black truncate">{sub.applicantName}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={sub.decision} />
                  <span className="font-mono text-[10px] text-[#6B7280]">{sub.refCode}</span>
                </div>
              </div>
              <Link
                href={`/admin/verifications/${sub.id}`}
                className={`no-btn-slide inline-flex items-center gap-1 text-xs font-bold px-3 py-1.5 min-h-[36px] rounded-lg border shrink-0 transition ${
                  sub.decision === "pending"
                    ? "bg-[#47701E] hover:bg-[#3B5E18] text-white border-[#3B5E18]"
                    : "bg-white hover:bg-[#F4F9EC] text-[#333333] border-[#E5E7EB]"
                }`}
              >
                {sub.decision === "pending" ? "Review" : "View"}
                <ArrowRight size={12} />
              </Link>
            </div>
          )}
        />
      </div>

      <div className="px-5 py-3 bg-[#F8F9FA] border-t border-[#F3F4F6] text-[11px] text-[#6B7280]">
        Applicant emails, phone numbers, and ID documents are shown only inside the authorised
        submission detail view.
      </div>
    </section>
  );
}
