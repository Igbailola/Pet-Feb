"use client";

import { useState, useSyncExternalStore } from "react";
import { PageHeader, EmptyState, Pagination } from "./ui";
import { ConfirmActionDialog } from "./confirm-action-dialog";
import { useToast } from "./toast";
import { Sheet } from "@/components/ui/sheet";
import type { ActivityLogEntry } from "@/lib/activity-log";
import { ADMIN_SECTIONS, SECTION_LABELS, type AdminSection } from "@/lib/rbac";
import { Filter, Search, Clock, User, Trash2, RotateCcw } from "lucide-react";
import { Select } from "@/components/ui/select";

const ACTIVITY_CLEARED_KEY = "petfeb_activity_cleared_before";
const ACTIVITY_CLEARED_EVENT = "petfeb-activity-cleared-change";

function subscribeToActivityCleared(callback: () => void) {
  window.addEventListener(ACTIVITY_CLEARED_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(ACTIVITY_CLEARED_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function getActivityClearedSnapshot(): string {
  try {
    return localStorage.getItem(ACTIVITY_CLEARED_KEY) ?? "";
  } catch {
    return "";
  }
}

export function ActivityList({
  logs,
  userSections,
  canViewTeamScope = false,
}: {
  logs: ActivityLogEntry[];
  userSections: AdminSection[];
  canViewTeamScope?: boolean;
}) {
  const [sectionFilter, setSectionFilter] = useState<string>("all");
  const [actionFilter, setActionFilter] = useState<string>("all");
  const [staffFilter, setStaffFilter] = useState<string>("all");
  const [departmentFilter, setDepartmentFilter] = useState<string>("all");
  const [outcomeFilter, setOutcomeFilter] = useState<string>("all");
  const [dateFilter, setDateFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selectedLog, setSelectedLog] = useState<ActivityLogEntry | null>(null);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const { showToast } = useToast();
  const pageSize = 15;

  const clearedBeforeRaw = useSyncExternalStore(
    subscribeToActivityCleared,
    getActivityClearedSnapshot,
    () => ""
  );
  const clearedBeforeMs = clearedBeforeRaw ? Number(clearedBeforeRaw) : 0;

  const visibleLogs =
    clearedBeforeMs > 0
      ? logs.filter((l) => new Date(l.created_at).getTime() > clearedBeforeMs)
      : logs;
  const clearedCount = logs.length - visibleLogs.length;

  const handleClearHistory = () => {
    try {
      localStorage.setItem(ACTIVITY_CLEARED_KEY, String(Date.now()));
      window.dispatchEvent(new Event(ACTIVITY_CLEARED_EVENT));
    } catch {
      // Ignore storage errors in restricted environments
    }
    setSelectedLog(null);
    setPage(1);
    setClearConfirmOpen(false);
    showToast("Staff activity history cleared from view.", "success");
  };

  const handleRestoreHistory = () => {
    try {
      localStorage.removeItem(ACTIVITY_CLEARED_KEY);
      window.dispatchEvent(new Event(ACTIVITY_CLEARED_EVENT));
    } catch {
      // Ignore storage errors in restricted environments
    }
    setPage(1);
    showToast("Cleared activity history restored.", "success");
  };

  const getAuthorName = (log: ActivityLogEntry) =>
    log.actor_name_snapshot ||
    log.profiles?.full_name ||
    log.actor_email_snapshot ||
    log.profiles?.email ||
    "Staff member";

  const getAuthorEmail = (log: ActivityLogEntry) =>
    log.actor_email_snapshot || log.profiles?.email || null;

  const staffOptions = Array.from(
    new Map(visibleLogs.map((l) => [l.user_id, getAuthorName(l)])).entries()
  ).sort((a, b) => a[1].localeCompare(b[1]));

  const departmentOptions = Array.from(
    new Set(visibleLogs.map((l) => l.department).filter((d): d is string => Boolean(d)))
  ).sort();

  const sectionOptions = canViewTeamScope
    ? [...ADMIN_SECTIONS]
    : userSections.length > 0
    ? userSections
    : [...ADMIN_SECTIONS];

  const nowMs = new Date().getTime();

  const filtered = visibleLogs.filter((log) => {
    if (sectionFilter !== "all" && log.section !== sectionFilter) return false;
    if (staffFilter !== "all" && log.user_id !== staffFilter) return false;
    if (departmentFilter !== "all" && (log.department || "") !== departmentFilter) return false;
    if (outcomeFilter !== "all" && (log.outcome || "success") !== outcomeFilter) return false;
    if (
      actionFilter !== "all" &&
      !log.action.toLowerCase().includes(actionFilter.toLowerCase())
    ) {
      return false;
    }

    if (dateFilter !== "all") {
      const logTime = new Date(log.created_at).getTime();
      const diffHours = (nowMs - logTime) / 3600000;
      if (dateFilter === "24h" && diffHours > 24) return false;
      if (dateFilter === "7d" && diffHours > 24 * 7) return false;
      if (dateFilter === "30d" && diffHours > 24 * 30) return false;
    }

    if (search.trim()) {
      const q = search.toLowerCase();
      const matchName = log.entity_name.toLowerCase().includes(q);
      const matchAuthor = getAuthorName(log).toLowerCase().includes(q);
      const matchAction = log.action.toLowerCase().includes(q);
      const matchDept = (log.department || "").toLowerCase().includes(q);
      if (!matchName && !matchAuthor && !matchAction && !matchDept) return false;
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

  const actionStyle = (action: string, outcome?: string) => {
    if (outcome === "denied" || outcome === "failed") {
      return { pill: "bg-[#FEF2F2] text-[#B3261E] border-[#FECACA]", dot: "bg-[#DC2626]" };
    }
    const act = action.toLowerCase();
    if (act.includes("delete") || act.includes("reject") || act.includes("suspend") || act.includes("deactivate") || act.includes("revoke")) {
      return { pill: "bg-[#FEF2F2] text-[#B3261E] border-[#FECACA]", dot: "bg-[#DC2626]" };
    }
    if (act.includes("publish") || act.includes("create") || act.includes("approve") || act.includes("activate")) {
      return { pill: "bg-[#F1F7EA] text-[#23410C] border-[#D4E8BE]", dot: "bg-[#47701E]" };
    }
    if (act.includes("stock") || act.includes("invite")) {
      return { pill: "bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]", dot: "bg-[#D97706]" };
    }
    return { pill: "bg-[#F9FAFB] text-[#4B5563] border-[#E5E7EB]", dot: "bg-[#9CA3AF]" };
  };

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Staff Activity & Audit Logs"
        description="Append-only accountability trail with immutable actor snapshots across all authorised actions."
        action={
          <div className="flex flex-wrap items-center gap-2">
            {clearedCount > 0 && (
              <button
                type="button"
                onClick={handleRestoreHistory}
                className="no-btn-slide inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg text-xs font-semibold border border-[#D1D5DB] bg-white text-[#374151] hover:bg-[#F9FAFB] transition cursor-pointer"
              >
                <RotateCcw size={13} />
                <span>Restore History ({clearedCount})</span>
              </button>
            )}
            {visibleLogs.length > 0 && (
              <button
                type="button"
                onClick={() => setClearConfirmOpen(true)}
                className="no-btn-slide inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg text-xs font-semibold bg-[#FEF2F2] text-[#B3261E] border border-[#FECACA] hover:bg-[#FCE8E6] transition cursor-pointer"
              >
                <Trash2 size={13} />
                <span>Clear History</span>
              </button>
            )}
          </div>
        }
      />

      {/* Unified Toolbar & Table Container */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E7EB] space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] pointer-events-none"
              />
              <input
                type="text"
                placeholder="Search item, action, staff member, department…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="w-full pl-9 pr-3 py-1.5 h-9 rounded-lg border border-[#D1D5DB] bg-white text-xs sm:text-sm text-[#333333] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#47701E]/20 focus:border-[#47701E] transition"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {staffOptions.length > 1 && (
                <Select
                  value={staffFilter}
                  onChange={(e) => {
                    setStaffFilter(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Filter by staff member"
                  className="bg-white border border-[#D1D5DB] rounded-lg px-2.5 h-9 text-xs font-medium text-[#374151] cursor-pointer"
                >
                  <option value="all">All staff</option>
                  {staffOptions.map(([uid, label]) => (
                    <option key={uid} value={uid}>
                      {label}
                    </option>
                  ))}
                </Select>
              )}

              {departmentOptions.length > 0 && (
                <Select
                  value={departmentFilter}
                  onChange={(e) => {
                    setDepartmentFilter(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Filter by department"
                  className="bg-white border border-[#D1D5DB] rounded-lg px-2.5 h-9 text-xs font-medium text-[#374151] cursor-pointer"
                >
                  <option value="all">All departments</option>
                  {departmentOptions.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </Select>
              )}

              <Select
                icon={<Filter size={13} />}
                value={sectionFilter}
                onChange={(e) => {
                  setSectionFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by section"
                className="bg-white border border-[#D1D5DB] rounded-lg px-2.5 h-9 text-xs font-medium text-[#374151] cursor-pointer"
              >
                <option value="all">All sections</option>
                {sectionOptions.map((s) => (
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
                className="bg-white border border-[#D1D5DB] rounded-lg px-2.5 h-9 text-xs font-medium text-[#374151] cursor-pointer"
              >
                <option value="all">All actions</option>
                <option value="create">Created</option>
                <option value="update">Updated</option>
                <option value="delete">Deleted</option>
                <option value="publish">Published</option>
                <option value="approve">Approved</option>
                <option value="reject">Rejected</option>
                <option value="invite">Invited / Team</option>
                <option value="suspend">Suspended / Deactivated</option>
                <option value="sign">Auth / Sign-in</option>
              </Select>

              <Select
                value={outcomeFilter}
                onChange={(e) => {
                  setOutcomeFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by outcome"
                className="bg-white border border-[#D1D5DB] rounded-lg px-2.5 h-9 text-xs font-medium text-[#374151] cursor-pointer"
              >
                <option value="all">All outcomes</option>
                <option value="success">Success</option>
                <option value="denied">Denied / Blocked</option>
                <option value="failed">Failed</option>
              </Select>

              <Select
                value={dateFilter}
                onChange={(e) => {
                  setDateFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by date range"
                className="bg-white border border-[#D1D5DB] rounded-lg px-2.5 h-9 text-xs font-medium text-[#374151] cursor-pointer"
              >
                <option value="all">Any time</option>
                <option value="24h">Last 24 hours</option>
                <option value="7d">Last 7 days</option>
                <option value="30d">Last 30 days</option>
              </Select>
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            embedded
            message={
              search ||
              sectionFilter !== "all" ||
              actionFilter !== "all" ||
              staffFilter !== "all" ||
              departmentFilter !== "all" ||
              outcomeFilter !== "all" ||
              dateFilter !== "all"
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
                    <th className="px-5 py-3">Department / Area</th>
                    <th className="px-5 py-3">Action</th>
                    <th className="px-5 py-3">Target Item</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F4F6]">
                  {paginated.map((log) => {
                    const author = getAuthorName(log);
                    const initial = author.charAt(0).toUpperCase();
                    const badge = actionStyle(log.action, log.outcome);

                    return (
                      <tr
                        key={log.id}
                        onClick={() => setSelectedLog(log)}
                        className="hover:bg-[#F9FAFB] transition cursor-pointer"
                      >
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
                            {log.department || log.section.replace(/_/g, " ")}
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
                const author = getAuthorName(log);
                const badge = actionStyle(log.action, log.outcome);
                return (
                  <div
                    key={log.id}
                    onClick={() => setSelectedLog(log)}
                    className="p-4 space-y-2 hover:bg-[#FAFAFA] transition cursor-pointer"
                  >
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
                        <span className="capitalize">
                          {log.department || log.section.replace(/_/g, " ")}
                        </span>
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

      {/* Immutable Audit Detail Drawer */}
      <Sheet
        open={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title="Audit Event Snapshot"
        subtitle={selectedLog ? formatTimestamp(selectedLog.created_at) : undefined}
        size="lg"
      >
        {selectedLog && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 border border-[#E5E7EB] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E5E7EB] bg-[#F9FAFB]">
              <div className="p-3">
                <p className="text-[11px] text-[#6B7280]">Recorded Actor</p>
                <p className="text-xs font-semibold text-black mt-0.5">
                  {getAuthorName(selectedLog)}
                </p>
                {getAuthorEmail(selectedLog) && (
                  <p className="text-[11px] text-[#6B7280] truncate">
                    {getAuthorEmail(selectedLog)}
                  </p>
                )}
              </div>
              <div className="p-3">
                <p className="text-[11px] text-[#6B7280]">Department</p>
                <p className="text-xs font-semibold text-black mt-0.5 capitalize">
                  {selectedLog.department || selectedLog.section.replace(/_/g, " ")}
                </p>
              </div>
              <div className="p-3">
                <p className="text-[11px] text-[#6B7280]">Outcome</p>
                <p className="text-xs font-semibold text-black mt-0.5 capitalize">
                  {selectedLog.outcome || "success"}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-[#E5E7EB] p-4 space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-[#6B7280]">Action</span>
                <span className="font-semibold text-black">{selectedLog.action}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#6B7280]">Target Type</span>
                <span className="font-medium text-black capitalize">
                  {selectedLog.entity_type.replace(/_/g, " ")}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#6B7280]">Target Name</span>
                <span className="font-medium text-black text-right">{selectedLog.entity_name}</span>
              </div>
              {selectedLog.entity_id && (
                <div className="flex justify-between gap-2">
                  <span className="text-[#6B7280]">Target ID</span>
                  <code className="text-[11px] font-mono text-[#374151]">
                    {selectedLog.entity_id}
                  </code>
                </div>
              )}
            </div>

            {selectedLog.metadata && Object.keys(selectedLog.metadata).length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-black mb-1.5">Audit Context Metadata</h4>
                <pre className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3 text-[11px] font-mono text-[#374151] overflow-x-auto">
                  {JSON.stringify(selectedLog.metadata, null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}
      </Sheet>

      <ConfirmActionDialog
        open={clearConfirmOpen}
        onClose={() => setClearConfirmOpen(false)}
        title="Clear Staff Activity History"
        description="This clears the displayed activity feed up to now so older entries do not pile up. New staff actions will continue to appear, and underlying audit records remain safely preserved in the immutable database log."
        confirmLabel="Clear History"
        variant="danger"
        onConfirm={handleClearHistory}
      />
    </div>
  );
}
