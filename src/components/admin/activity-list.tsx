"use client";

import { useState } from "react";
import { PageHeader, EmptyState, Pagination } from "./ui";
import type { ActivityLogEntry } from "@/lib/activity-log";
import type { AdminSection } from "@/lib/rbac";
import { SECTION_LABELS } from "@/lib/rbac";
import { Filter, Search, Clock, User } from "lucide-react";
import { Select } from "@/components/ui/select";

export function ActivityList({
  logs,
  userSections,
}: {
  logs: ActivityLogEntry[];
  userSections: AdminSection[];
}) {
  const [sectionFilter, setSectionFilter] = useState<string>("all");
  const [actionFilter, setActionFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const filtered = logs.filter((log) => {
    if (sectionFilter !== "all" && log.section !== sectionFilter) return false;
    if (
      actionFilter !== "all" &&
      !log.action.toLowerCase().includes(actionFilter.toLowerCase())
    ) {
      return false;
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      const matchName = log.entity_name.toLowerCase().includes(q);
      const matchAuthor = (log.profiles?.full_name ?? log.profiles?.email ?? "")
        .toLowerCase()
        .includes(q);
      const matchAction = log.action.toLowerCase().includes(q);
      if (!matchName && !matchAuthor && !matchAction) return false;
    }
    return true;
  });

  const totalPages = Math.ceil(filtered.length / pageSize) || 1;
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const formatTimestamp = (ts: string) => {
    try {
      const date = new Date(ts);
      return date.toLocaleString("en-NG", {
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
  };

  const actionStyle = (action: string) => {
    const act = action.toLowerCase();
    if (act.includes("delete") || act.includes("reject")) {
      return { pill: "bg-[#FEF2F2] text-[#B3261E] border-[#FECACA]", dot: "bg-[#DC2626]" };
    }
    if (act.includes("publish") || act.includes("create") || act.includes("approve")) {
      return { pill: "bg-[#F1F7EA] text-[#23410C] border-[#D4E8BE]", dot: "bg-[#47701E]" };
    }
    if (act.includes("stock")) {
      return { pill: "bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]", dot: "bg-[#D97706]" };
    }
    return { pill: "bg-[#F9FAFB] text-[#4B5563] border-[#E5E7EB]", dot: "bg-[#9CA3AF]" };
  };

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Audit Logs"
        description="Append-only chronological record of staff actions across authorised sections."
      />

      {/* Unified Toolbar & Table Container */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] pointer-events-none"
            />
            <input
              type="text"
              placeholder="Search by item name, action, or staff member…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full pl-9 pr-3 py-1.5 h-9 rounded-lg border border-[#D1D5DB] bg-white text-xs sm:text-sm text-[#333333] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#47701E]/20 focus:border-[#47701E] transition"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Select
              icon={<Filter size={13} />}
              value={sectionFilter}
              onChange={(e) => {
                setSectionFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by section"
              className="bg-white border border-[#D1D5DB] rounded-lg px-2.5 h-9 text-xs font-medium text-[#374151] focus:outline-none focus:ring-2 focus:ring-[#47701E]/20 focus:border-[#47701E] cursor-pointer"
            >
              <option value="all">All sections</option>
              {userSections.map((s) => (
                <option key={s} value={s}>
                  {SECTION_LABELS[s]}
                </option>
              ))}
            </Select>

            <Select
              value={actionFilter}
              onChange={(e) => {
                setActionFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by action"
              className="bg-white border border-[#D1D5DB] rounded-lg px-2.5 h-9 text-xs font-medium text-[#374151] focus:outline-none focus:ring-2 focus:ring-[#47701E]/20 focus:border-[#47701E] cursor-pointer"
            >
              <option value="all">All actions</option>
              <option value="create">Created</option>
              <option value="update">Updated</option>
              <option value="delete">Deleted</option>
              <option value="publish">Published</option>
              <option value="unpublish">Unpublished</option>
              <option value="approve">Approved</option>
              <option value="reject">Rejected</option>
              <option value="stock">Stock status</option>
            </Select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            embedded
            message={
              search || sectionFilter !== "all" || actionFilter !== "all"
                ? "No audit logs match the selected filters."
                : "No audit records found yet."
            }
          />
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-[13px]">
                <thead>
                  <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[#6B7280] font-medium text-xs">
                    <th className="px-5 py-3">Timestamp</th>
                    <th className="px-5 py-3">Staff Member</th>
                    <th className="px-5 py-3">Section</th>
                    <th className="px-5 py-3">Action</th>
                    <th className="px-5 py-3">Target Item</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F4F6]">
                  {paginated.map((log) => {
                    const author = log.profiles?.full_name ?? log.profiles?.email ?? "Staff member";
                    const initial = author.charAt(0).toUpperCase();
                    const badge = actionStyle(log.action);

                    return (
                      <tr key={log.id} className="hover:bg-[#F9FAFB] transition">
                        <td className="px-5 py-3.5 text-[#6B7280] whitespace-nowrap text-xs">
                          <div className="flex items-center gap-1.5">
                            <Clock size={13} className="text-[#9CA3AF]" />
                            <span>{formatTimestamp(log.created_at)}</span>
                          </div>
                        </td>
                        <td className="px-5 py-3.5 font-medium text-black whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-full bg-[#F1F7EA] text-[#23410C] font-semibold text-[10px] flex items-center justify-center shrink-0">
                              {initial}
                            </div>
                            <span className="truncate max-w-[170px]">{author}</span>
                          </div>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <span className="text-[11px] font-medium bg-[#F3F4F6] text-[#374151] px-2 py-0.5 rounded-md capitalize">
                            {log.section.replace(/_/g, " ")}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-0.5 rounded-full border ${badge.pill}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                            {log.action}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-black font-medium max-w-sm truncate">
                          &ldquo;{log.entity_name}&rdquo;
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Rows */}
            <div className="lg:hidden divide-y divide-[#F3F4F6]">
              {paginated.map((log) => {
                const author = log.profiles?.full_name ?? log.profiles?.email ?? "Staff member";
                const badge = actionStyle(log.action);
                return (
                  <div key={log.id} className="p-4 space-y-2 hover:bg-[#FAFAFA] transition">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold text-black truncate flex-1">
                        &ldquo;{log.entity_name}&rdquo;
                      </p>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full border shrink-0 ${badge.pill}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                        {log.action}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[#6B7280]">
                      <div className="flex items-center gap-1.5">
                        <User size={12} />
                        <span className="font-medium text-black">{author}</span>
                        <span>·</span>
                        <span className="capitalize">{log.section.replace(/_/g, " ")}</span>
                      </div>
                      <span>{formatTimestamp(log.created_at)}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              totalItems={filtered.length}
              pageSize={pageSize}
              onPageChange={(p) => setPage(p)}
            />
          </>
        )}
      </div>
    </div>
  );
}
