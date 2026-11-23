"use client";

import type { StaffAccountStatus } from "@/services/staff/permissions";

export function StaffAccountStatusBadge({ status }: { status: StaffAccountStatus | string }) {
  const normalized = (status || "active").toLowerCase();
  if (normalized === "active") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#F1F7EA] text-[#23410C] border border-[#D4E8BE]">
        <span className="w-1.5 h-1.5 rounded-full bg-[#47701E]" />
        Active
      </span>
    );
  }
  if (normalized === "suspended") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]">
        <span className="w-1.5 h-1.5 rounded-full bg-[#D97706]" />
        Suspended
      </span>
    );
  }
  if (normalized === "deactivated") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#FEF2F2] text-[#B3261E] border border-[#FECACA]">
        <span className="w-1.5 h-1.5 rounded-full bg-[#B3261E]" />
        Deactivated
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#F3F4F6] text-[#374151] border border-[#E5E7EB] capitalize">
      <span className="w-1.5 h-1.5 rounded-full bg-[#6B7280]" />
      {normalized.replace(/_/g, " ")}
    </span>
  );
}

export function InvitationStatusBadge({
  status,
}: {
  status: "pending" | "accepted" | "revoked" | "expired" | "approved" | "rejected";
}) {
  switch (status) {
    case "accepted":
    case "approved":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#F1F7EA] text-[#23410C] border border-[#D4E8BE] capitalize">
          <span className="w-1.5 h-1.5 rounded-full bg-[#47701E]" />
          {status}
        </span>
      );
    case "pending":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#D97706]" />
          Pending
        </span>
      );
    case "revoked":
    case "rejected":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#FEF2F2] text-[#B3261E] border border-[#FECACA] capitalize">
          <span className="w-1.5 h-1.5 rounded-full bg-[#B3261E]" />
          {status}
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#F3F4F6] text-[#6B7280] border border-[#E5E7EB] capitalize">
          <span className="w-1.5 h-1.5 rounded-full bg-[#9CA3AF]" />
          {status}
        </span>
      );
  }
}

export function formatStaffDateTime(ts?: string | null): string {
  if (!ts) return "—";
  try {
    return new Date(ts).toLocaleString("en-NG", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Africa/Lagos",
    });
  } catch {
    return ts;
  }
}
