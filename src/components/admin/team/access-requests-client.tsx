"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PageHeader, EmptyState } from "@/components/admin/ui";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/admin/toast";
import { reviewStaffAccessRequestAction } from "@/app/actions/staff-onboarding";
import type { StaffAccessRequestItem, StaffRoleItem } from "@/lib/staff-queries";
import { InvitationStatusBadge, formatStaffDateTime } from "./staff-badge";
import {
  Check,
  CheckCircle2,
  Copy,
  Link2,
  Loader2,
  Search,
  ShieldAlert,
  UserCheck,
  XCircle,
} from "lucide-react";

interface AccessRequestsClientProps {
  requests: StaffAccessRequestItem[];
  roles: StaffRoleItem[];
  canReview: boolean;
  viewerIsSuperAdmin: boolean;
  schemaPending?: boolean;
  schemaMessage?: string;
}

export function AccessRequestsClient({
  requests,
  roles,
  canReview,
  viewerIsSuperAdmin,
  schemaPending,
  schemaMessage,
}: AccessRequestsClientProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const [isPending, startTransition] = useTransition();

  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved" | "rejected">(
    "all"
  );
  const [search, setSearch] = useState("");
  const [activeRequest, setActiveRequest] = useState<StaffAccessRequestItem | null>(null);
  const [decisionMode, setDecisionMode] = useState<"approved" | "rejected">("approved");
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>([]);
  const [departmentOverride, setDepartmentOverride] = useState("");
  const [note, setNote] = useState("");
  const [modalError, setModalError] = useState<string | null>(null);
  const [previewInviteUrl, setPreviewInviteUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const openReviewModal = (req: StaffAccessRequestItem) => {
    setActiveRequest(req);
    setDecisionMode("approved");
    setDepartmentOverride(req.department);
    setSelectedRoleIds([]);
    setNote("");
    setModalError(null);
    setPreviewInviteUrl(null);
  };

  const closeModal = () => {
    setActiveRequest(null);
    setPreviewInviteUrl(null);
    setModalError(null);
  };

  const filtered = requests.filter((req) => {
    if (statusFilter !== "all" && req.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        req.full_name.toLowerCase().includes(q) ||
        req.email.toLowerCase().includes(q) ||
        req.department.toLowerCase().includes(q) ||
        req.requested_responsibilities.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const pendingCount = requests.filter((r) => r.status === "pending").length;
  const assignableRoles = roles.filter(
    (r) => r.is_active && (!r.is_super_admin || viewerIsSuperAdmin)
  );

  const handleSubmitDecision = () => {
    if (!activeRequest) return;
    setModalError(null);

    if (decisionMode === "approved" && selectedRoleIds.length === 0) {
      setModalError("Assign at least one role before approving this staff request.");
      return;
    }
    if (decisionMode === "rejected" && note.trim().length < 4) {
      setModalError("Provide a rejection note (minimum 4 characters) for applicant and audit log.");
      return;
    }

    startTransition(async () => {
      const res = await reviewStaffAccessRequestAction({
        requestId: activeRequest.id,
        decision: decisionMode,
        assignedRoleIds: decisionMode === "approved" ? selectedRoleIds : [],
        reviewerNote: note.trim() || undefined,
      });

      if (res.error) {
        setModalError(res.error);
        return;
      }

      showToast(
        res.message || "Request reviewed successfully.",
        res.emailStatus === "failed" ? "error" : "success"
      );
      router.refresh();
      if (res.emailPreviewUrl) {
        setPreviewInviteUrl(res.emailPreviewUrl);
      } else {
        closeModal();
      }
    });
  };

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Staff Access Requests"
        description="Review prospective administrator applications, assign least-privilege roles, or reject with recorded feedback."
      />

      {schemaPending && (
        <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-xs text-[#92400E] flex items-center gap-2.5">
          <ShieldAlert size={16} className="shrink-0 text-[#D97706]" />
          <span>{schemaMessage}</span>
        </div>
      )}

      {/* Filter Bar & Table */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(["all", "pending", "approved", "rejected"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`no-btn-slide px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition cursor-pointer ${
                  statusFilter === st
                    ? "bg-[#47701E] text-white font-semibold"
                    : "bg-[#F9FAFB] text-[#4B5563] border border-[#E5E7EB] hover:text-black"
                }`}
              >
                {st}
                {st === "pending" && pendingCount > 0 && (
                  <span className="ml-1.5 px-1.5 py-0.2 rounded bg-white/20 text-[10px]">
                    {pendingCount}
                  </span>
                )}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] pointer-events-none"
            />
            <input
              type="text"
              placeholder="Search name, email, department…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 h-9 rounded-lg border border-[#D1D5DB] bg-white text-xs sm:text-sm text-[#333333] focus:outline-none focus:ring-2 focus:ring-[#47701E]/20 focus:border-[#47701E]"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            embedded
            message={
              requests.length === 0
                ? "No staff access requests have been submitted yet."
                : "No access requests match your filters."
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-[13px]">
              <thead>
                <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[#6B7280] font-medium text-xs">
                  <th className="px-5 py-3">Applicant</th>
                  <th className="px-5 py-3">Department</th>
                  <th className="px-5 py-3">Requested Responsibilities</th>
                  <th className="px-5 py-3">Submitted</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {filtered.map((req) => (
                  <tr
                    key={req.id}
                    onClick={() => openReviewModal(req)}
                    className="hover:bg-[#F9FAFB] transition cursor-pointer"
                  >
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-black">{req.full_name}</p>
                      <p className="text-[11px] text-[#6B7280]">{req.email}</p>
                    </td>
                    <td className="px-5 py-3.5 text-[#374151] whitespace-nowrap">
                      {req.department}
                    </td>
                    <td className="px-5 py-3.5 text-[#4B5563] max-w-xs truncate">
                      {req.requested_responsibilities}
                    </td>
                    <td className="px-5 py-3.5 text-[#6B7280] whitespace-nowrap text-xs">
                      {formatStaffDateTime(req.created_at)}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <InvitationStatusBadge status={req.status} />
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openReviewModal(req);
                        }}
                        className="no-btn-slide px-3 py-1.5 rounded-lg text-xs font-medium border border-[#E5E7EB] bg-white text-black hover:bg-[#F3F4F6] cursor-pointer"
                      >
                        {req.status === "pending" && canReview ? "Review" : "View"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Quick Review & Role Assignment Modal */}
      <Dialog
        open={Boolean(activeRequest)}
        onClose={closeModal}
        title={activeRequest ? `Staff Request · ${activeRequest.full_name}` : "Review Request"}
        subtitle={
          activeRequest ? `${activeRequest.email} · ${activeRequest.department}` : undefined
        }
        size="lg"
        closeDisabled={isPending}
      >
        {activeRequest && (
          <div className="space-y-5">
            {previewInviteUrl ? (
              <div className="rounded-xl border border-[#D4E8BE] bg-[#F1F7EA] p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#23410C]">
                  <CheckCircle2 size={16} className="text-[#47701E]" />
                  <span>Request approved &amp; single-use invitation link generated</span>
                </div>
                <p className="text-xs text-[#374151]">
                  Email delivery is disabled in this environment. Copy and deliver this single-use
                  activation link securely:
                </p>
                <div className="flex items-center gap-2 bg-white border border-[#D4E8BE] rounded-lg px-3 py-2">
                  <Link2 size={14} className="text-[#47701E] shrink-0" />
                  <code className="text-[11px] font-mono text-black break-all flex-1">
                    {previewInviteUrl}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(previewInviteUrl);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    }}
                    className="no-btn-slide inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#47701E] text-white text-[11px] font-semibold cursor-pointer"
                  >
                    {copied ? <Check size={12} /> : <Copy size={12} />}
                    {copied ? "Copied" : "Copy"}
                  </button>
                </div>
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="no-btn-slide px-4 py-2 rounded-lg bg-[#47701E] text-white text-xs font-semibold cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 border border-[#E5E7EB] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E5E7EB] bg-[#F9FAFB]">
                  <div className="p-3">
                    <p className="text-[11px] font-medium text-[#6B7280]">Department</p>
                    <p className="text-xs font-semibold text-black mt-0.5">
                      {activeRequest.department}
                    </p>
                  </div>
                  <div className="p-3">
                    <p className="text-[11px] font-medium text-[#6B7280]">Phone</p>
                    <p className="text-xs font-semibold text-black mt-0.5">
                      {activeRequest.phone || "Not provided"}
                    </p>
                  </div>
                  <div className="p-3">
                    <p className="text-[11px] font-medium text-[#6B7280]">Submitted</p>
                    <p className="text-xs font-semibold text-black mt-0.5">
                      {formatStaffDateTime(activeRequest.created_at)}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-black">Requested Responsibilities</h3>
                  <p className="text-xs sm:text-sm text-[#333333] bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg p-3">
                    {activeRequest.requested_responsibilities}
                  </p>
                  {activeRequest.message && (
                    <div className="pt-1">
                      <h4 className="text-[11px] font-semibold text-[#6B7280] mb-1">
                        Applicant Notes
                      </h4>
                      <p className="text-xs text-[#4B5563] bg-white border border-[#E5E7EB] rounded-lg p-3">
                        {activeRequest.message}
                      </p>
                    </div>
                  )}
                </div>

                {activeRequest.status === "pending" && canReview ? (
                  <div className="space-y-4 border-t border-[#E5E7EB] pt-4">
                    {modalError && (
                      <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B3261E]">
                        {modalError}
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setDecisionMode("approved")}
                        className={`no-btn-slide flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                          decisionMode === "approved"
                            ? "border-[#47701E] bg-[#F1F7EA] text-[#23410C]"
                            : "border-[#E5E7EB] bg-white text-[#6B7280]"
                        }`}
                      >
                        <UserCheck size={14} /> Approve &amp; Assign Roles
                      </button>
                      <button
                        type="button"
                        onClick={() => setDecisionMode("rejected")}
                        className={`no-btn-slide flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                          decisionMode === "rejected"
                            ? "border-[#B3261E] bg-[#FEF2F2] text-[#B3261E]"
                            : "border-[#E5E7EB] bg-white text-[#6B7280]"
                        }`}
                      >
                        <XCircle size={14} /> Reject Request
                      </button>
                    </div>

                    {decisionMode === "approved" && (
                      <div className="space-y-2.5">
                        <div>
                          <label className="block text-xs font-semibold text-black mb-1">
                            Confirmed Department
                          </label>
                          <input
                            type="text"
                            value={departmentOverride}
                            onChange={(e) => setDepartmentOverride(e.target.value)}
                            className="w-full rounded-lg border border-[#D1D5DB] px-3 py-1.5 text-xs text-black"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-black mb-1.5">
                            Assign Initial Role(s) <span className="text-[#B3261E]">*</span>
                          </label>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
                            {assignableRoles.map((role) => {
                              const checked = selectedRoleIds.includes(role.id);
                              return (
                                <label
                                  key={role.id}
                                  className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer text-xs ${
                                    checked
                                      ? "border-[#47701E] bg-[#F1F7EA]"
                                      : "border-[#E5E7EB] bg-white"
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() =>
                                      setSelectedRoleIds((prev) =>
                                        prev.includes(role.id)
                                          ? prev.filter((id) => id !== role.id)
                                          : [...prev, role.id]
                                      )
                                    }
                                    className="mt-0.5 rounded border-[#D1D5DB] text-[#47701E]"
                                  />
                                  <div className="min-w-0">
                                    <p className="font-semibold text-black">{role.name}</p>
                                    <p className="text-[11px] text-[#6B7280]">
                                      {role.permissions.length} permissions
                                    </p>
                                  </div>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-black mb-1">
                        {decisionMode === "rejected"
                          ? "Rejection Reason (required)"
                          : "Decision / Onboarding Note (optional)"}
                      </label>
                      <textarea
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        rows={2}
                        placeholder={
                          decisionMode === "rejected"
                            ? "Explain why access was declined..."
                            : "Optional onboarding note for the new staff member..."
                        }
                        className="w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs text-black focus:outline-none focus:ring-2 focus:ring-[#47701E]/20 focus:border-[#47701E]"
                      />
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={closeModal}
                        disabled={isPending}
                        className="no-btn-slide px-3.5 py-2 rounded-lg text-xs font-medium border border-[#D1D5DB] bg-white text-[#374151] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleSubmitDecision}
                        disabled={isPending}
                        className={`no-btn-slide inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-50 ${
                          decisionMode === "rejected"
                            ? "bg-[#B3261E] hover:bg-[#991B1B]"
                            : "bg-[#47701E] hover:bg-[#3B5E18]"
                        }`}
                      >
                        {isPending && <Loader2 size={14} className="animate-spin" />}
                        {decisionMode === "approved"
                          ? "Approve & Issue Invite"
                          : "Confirm Rejection"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-black">Review Record</span>
                      <InvitationStatusBadge status={activeRequest.status} />
                    </div>
                    <p className="text-[#4B5563]">
                      Reviewed by:{" "}
                      <span className="font-semibold text-black">
                        {activeRequest.reviewer_name_snapshot || "Administrator"}
                      </span>{" "}
                      · {formatStaffDateTime(activeRequest.decided_at)}
                    </p>
                    {activeRequest.reviewer_note && (
                      <p className="text-[#374151] pt-1">Note: {activeRequest.reviewer_note}</p>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </Dialog>
    </div>
  );
}
