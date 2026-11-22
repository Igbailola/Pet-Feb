"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Clock,
  Search,
  FileText,
  UserCheck,
  ExternalLink,
  Loader2,
  X,
} from "lucide-react";
import { reviewVerificationAction, deleteVerificationAction } from "@/app/actions/verifications";
import { useToast } from "./toast";
import { MetricStrip, StatusBadge } from "./ui";
import {
  AUTHENTICITY_STATUS_LABELS,
  DOCUMENT_TYPE_STATUS_LABELS,
  formatDocumentTypeLabel,
  isAuthenticityFailed,
  requiresManualOverrideForApproval,
  requiresManualReviewForPendingAuthenticity,
  type AuthenticityStatus,
  type DocumentTypeStatus,
} from "@/services/kyc/types";

export type VerificationSubmissionItem = {
  id: string;
  user_id: string;
  id_document_path: string;
  submitted_at: string;
  decision: "pending" | "approved" | "rejected";
  reviewer_id?: string | null;
  decided_at?: string | null;
  rejection_reason?: string | null;
  selected_document_type?: string | null;
  detected_document_type?: string | null;
  document_type_status?: string | null;
  document_detection_confidence?: number | null;
  document_detection_reason?: string | null;
  document_quality_status?: string | null;
  authenticity_status?: string | null;
  replacement_requested?: boolean | null;
  manual_override_used?: boolean | null;
  is_superseded?: boolean | null;
  profiles?: {
    id: string;
    full_name: string | null;
    email: string;
    phone: string | null;
    verification_status: string;
    created_at?: string;
  } | null;
};

interface VerificationsListProps {
  initialSubmissions: VerificationSubmissionItem[];
}

export function VerificationsList({ initialSubmissions }: VerificationsListProps) {
  const { showToast } = useToast();
  const [submissions, setSubmissions] = useState<VerificationSubmissionItem[]>(initialSubmissions);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved" | "rejected">(
    "all"
  );
  const [docCheckFilter, setDocCheckFilter] = useState<
    "all" | "matched" | "mismatch" | "manual_review"
  >("all");
  const [overridingItem, setOverridingItem] = useState<VerificationSubmissionItem | null>(
    null
  );
  const [overrideConfirmed, setOverrideConfirmed] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");
  const [pendingAuthItem, setPendingAuthItem] =
    useState<VerificationSubmissionItem | null>(null);
  const [pendingAuthConfirmed, setPendingAuthConfirmed] = useState(false);
  const [pendingAuthNote, setPendingAuthNote] = useState("");
  const [rejectingItem, setRejectingItem] = useState<VerificationSubmissionItem | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [deletingItem, setDeletingItem] = useState<VerificationSubmissionItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isPending, startTransition] = useTransition();

  const handleApprove = (item: VerificationSubmissionItem) => {
    if (isAuthenticityFailed(item)) {
      showToast(
        "Approval is blocked because identity authenticity verification failed.",
        "error"
      );
      return;
    }

    if (requiresManualOverrideForApproval(item)) {
      setOverridingItem(item);
      setOverrideConfirmed(false);
      setOverrideReason("");
      return;
    }

    if (requiresManualReviewForPendingAuthenticity(item)) {
      setPendingAuthItem(item);
      setPendingAuthConfirmed(false);
      setPendingAuthNote("");
      return;
    }

    startTransition(async () => {
      const res = await reviewVerificationAction({
        submissionId: item.id,
        decision: "approved",
      });

      if (res.error) {
        showToast(res.error, "error");
        return;
      }

      setSubmissions((prev) =>
        prev.map((s) =>
          s.id === item.id
            ? {
                ...s,
                decision: "approved",
                decided_at: new Date().toISOString(),
                profiles: s.profiles
                  ? { ...s.profiles, verification_status: "verified" }
                  : null,
              }
            : s
        )
      );
      showToast(
        `Verified applicant ${item.profiles?.full_name || item.profiles?.email || "successfully"}!`,
        "success"
      );
    });
  };

  const handleConfirmPendingAuthApprove = () => {
    if (!pendingAuthItem) return;
    if (!pendingAuthConfirmed || pendingAuthNote.trim().length < 10) {
      showToast(
        "Confirm manual inspection and enter a review note (min 10 characters).",
        "error"
      );
      return;
    }

    startTransition(async () => {
      const res = await reviewVerificationAction({
        submissionId: pendingAuthItem.id,
        decision: "approved",
        confirmManualReviewWhileAuthenticityPending: true,
        reviewNotes: pendingAuthNote.trim(),
      });

      if (res.error) {
        showToast(res.error, "error");
        return;
      }

      setSubmissions((prev) =>
        prev.map((s) =>
          s.id === pendingAuthItem.id
            ? {
                ...s,
                decision: "approved",
                decided_at: new Date().toISOString(),
                profiles: s.profiles
                  ? { ...s.profiles, verification_status: "verified" }
                  : null,
              }
            : s
        )
      );
      showToast(
        `Approved after manual review (authenticity remains pending) for ${
          pendingAuthItem.profiles?.full_name || pendingAuthItem.profiles?.email || "applicant"
        }.`,
        "success"
      );
      setPendingAuthItem(null);
      setPendingAuthConfirmed(false);
      setPendingAuthNote("");
    });
  };

  const handleConfirmOverrideApprove = () => {
    if (!overridingItem) return;
    if (!overrideConfirmed || overrideReason.trim().length < 10) {
      showToast(
        "Check override confirmation and provide an audit reason (min 10 characters).",
        "error"
      );
      return;
    }

    startTransition(async () => {
      const res = await reviewVerificationAction({
        submissionId: overridingItem.id,
        decision: "approved",
        allowManualOverride: true,
        manualOverrideReason: overrideReason.trim(),
      });

      if (res.error) {
        showToast(res.error, "error");
        return;
      }

      setSubmissions((prev) =>
        prev.map((s) =>
          s.id === overridingItem.id
            ? {
                ...s,
                decision: "approved",
                decided_at: new Date().toISOString(),
                manual_override_used: true,
                profiles: s.profiles
                  ? { ...s.profiles, verification_status: "verified" }
                  : null,
              }
            : s
        )
      );
      showToast(
        `Approved with logged manual override for ${
          overridingItem.profiles?.full_name || overridingItem.profiles?.email || "applicant"
        }.`,
        "success"
      );
      setOverridingItem(null);
      setOverrideReason("");
      setOverrideConfirmed(false);
    });
  };

  const handleReject = () => {
    if (!rejectingItem) return;
    if (!rejectionReason.trim()) {
      showToast("Please provide a rejection reason.", "error");
      return;
    }

    startTransition(async () => {
      const res = await reviewVerificationAction({
        submissionId: rejectingItem.id,
        decision: "rejected",
        rejectionReason: rejectionReason.trim(),
      });

      if (res.error) {
        showToast(res.error, "error");
        return;
      }

      setSubmissions((prev) =>
        prev.map((s) =>
          s.id === rejectingItem.id
            ? {
                ...s,
                decision: "rejected",
                decided_at: new Date().toISOString(),
                rejection_reason: rejectionReason.trim(),
                profiles: s.profiles
                  ? { ...s.profiles, verification_status: "rejected" }
                  : null,
              }
            : s
        )
      );

      showToast("Verification submission rejected.", "info");
      setRejectingItem(null);
      setRejectionReason("");
    });
  };

  const handleDelete = () => {
    if (!deletingItem) return;
    setIsDeleting(true);
    startTransition(async () => {
      try {
        const res = await deleteVerificationAction(deletingItem.id);
        if (res.error) {
          showToast(res.error, "error");
        } else {
          setSubmissions((prev) => prev.filter((s) => s.id !== deletingItem.id));
          const applicantName =
            deletingItem.profiles?.full_name || deletingItem.profiles?.email || "applicant";
          showToast(`Deleted verification record for ${applicantName}`, "success");
          setDeletingItem(null);
        }
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : "Failed to delete verification", "error");
      } finally {
        setIsDeleting(false);
      }
    });
  };

  const filtered = submissions.filter((item) => {
    if (statusFilter !== "all" && item.decision !== statusFilter) {
      return false;
    }
    if (docCheckFilter !== "all") {
      const ds = item.document_type_status || "not_checked";
      if (docCheckFilter === "matched" && ds !== "matched") return false;
      if (docCheckFilter === "mismatch" && ds !== "mismatch") return false;
      if (
        docCheckFilter === "manual_review" &&
        ds !== "manual_review" &&
        ds !== "unreadable"
      ) {
        return false;
      }
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      const name = item.profiles?.full_name?.toLowerCase() || "";
      const email = item.profiles?.email?.toLowerCase() || "";
      const phone = item.profiles?.phone?.toLowerCase() || "";
      const doc = item.id_document_path.toLowerCase();
      if (!name.includes(q) && !email.includes(q) && !phone.includes(q) && !doc.includes(q)) {
        return false;
      }
    }
    return true;
  });

  const renderDocCheckBadge = (item: VerificationSubmissionItem) => {
    const ds = (item.document_type_status || "not_checked") as DocumentTypeStatus;
    const label = DOCUMENT_TYPE_STATUS_LABELS[ds] || ds;
    const style =
      ds === "matched"
        ? "bg-[#E8F3DA] text-[#23410C] border-[#C5E0A0]"
        : ds === "mismatch"
          ? "bg-rose-50 text-rose-700 border-rose-200"
          : ds === "manual_review" || ds === "unreadable"
            ? "bg-amber-50 text-amber-800 border-amber-200"
            : "bg-[#F9FAFB] text-[#6B7280] border-[#E5E7EB]";
    return (
      <span
        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${style}`}
      >
        {label}
      </span>
    );
  };

  const renderAuthBadge = (item: VerificationSubmissionItem) => {
    const auth = (item.authenticity_status ||
      "pending_authenticity_check") as AuthenticityStatus;
    const label = AUTHENTICITY_STATUS_LABELS[auth] || auth;
    const style =
      auth === "authenticity_verified"
        ? "bg-[#E8F3DA] text-[#23410C] border-[#C5E0A0]"
        : auth === "authenticity_failed"
          ? "bg-rose-50 text-rose-700 border-rose-200"
          : "bg-[#F9FAFB] text-[#6B7280] border-[#E5E7EB]";
    return (
      <span
        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border whitespace-nowrap ${style}`}
      >
        {label}
      </span>
    );
  };

  const totalCount = submissions.length;
  const pendingCount = submissions.filter((s) => s.decision === "pending").length;
  const approvedCount = submissions.filter((s) => s.decision === "approved").length;
  const rejectedCount = submissions.filter((s) => s.decision === "rejected").length;

  const tabs: {
    key: "all" | "pending" | "approved" | "rejected";
    label: string;
    count: number;
  }[] = [
    { key: "all", label: "All", count: totalCount },
    { key: "pending", label: "Pending", count: pendingCount },
    { key: "approved", label: "Approved", count: approvedCount },
    { key: "rejected", label: "Rejected", count: rejectedCount },
  ];

  return (
    <div className="space-y-6 pb-8">
      <MetricStrip
        items={[
          {
            key: "total",
            label: "Total Submissions",
            value: totalCount,
            subtext: "Buy Small applicants",
            icon: <FileText size={16} />,
          },
          {
            key: "pending",
            label: "Pending Review",
            value: pendingCount,
            subtext: "Requires officer decision",
            icon: <Clock size={16} />,
            statusDot: pendingCount > 0 ? "amber" : "green",
            statusText: pendingCount > 0 ? "Action needed" : "Queue clear",
          },
          {
            key: "approved",
            label: "Verified Customers",
            value: approvedCount,
            subtext: "Eligible for financing",
            icon: <ShieldCheck size={16} />,
            statusDot: approvedCount > 0 ? "green" : "neutral",
            statusText: approvedCount > 0 ? "Approved" : "None yet",
          },
          {
            key: "rejected",
            label: "Rejected",
            value: rejectedCount,
            subtext: "Declined or invalid docs",
            icon: <XCircle size={16} />,
          },
        ]}
      />

      {/* Unified Toolbar & Table Container */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0">
            {tabs.map((tab) => {
              const active = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={`no-btn-slide px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition cursor-pointer ${
                    active
                      ? "bg-[#F1F7EA] text-[#23410C] font-semibold"
                      : "text-[#6B7280] hover:text-black hover:bg-[#F9FAFB]"
                  }`}
                >
                  {tab.label}{" "}
                  <span className={active ? "text-[#47701E]" : "text-[#9CA3AF]"}>
                    ({tab.count})
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <select
              aria-label="Filter by document check status"
              value={docCheckFilter}
              onChange={(e) =>
                setDocCheckFilter(
                  e.target.value as "all" | "matched" | "mismatch" | "manual_review"
                )
              }
              className="h-9 px-2.5 rounded-lg border border-[#D1D5DB] bg-white text-xs text-[#374151] focus:outline-none focus:ring-2 focus:ring-[#47701E]/20 focus:border-[#47701E]"
            >
              <option value="all">All Doc Checks</option>
              <option value="matched">Matched Only</option>
              <option value="mismatch">Mismatches</option>
              <option value="manual_review">Manual Review / Unreadable</option>
            </select>

            <div className="relative sm:w-64">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] pointer-events-none"
              />
              <input
                type="text"
                placeholder="Search applicant, email, phone…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 h-9 rounded-lg border border-[#D1D5DB] bg-white text-xs sm:text-sm text-[#333333] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#47701E]/20 focus:border-[#47701E] transition"
              />
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="py-12 px-5 text-center">
            <UserCheck size={32} className="mx-auto text-[#9CA3AF] mb-3" />
            <h4 className="text-sm font-semibold text-black">No verification records found</h4>
            <p className="text-xs text-[#6B7280] mt-1 max-w-sm mx-auto">
              {search
                ? "No applicant matched your search query. Try clearing the search or changing filters."
                : "No customer verification submissions logged in this view yet."}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-[13px]">
                <thead>
                  <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[#6B7280] font-medium text-xs">
                    <th className="px-5 py-3">Applicant</th>
                    <th className="px-5 py-3">Contact</th>
                    <th className="px-5 py-3">Document Check (Selected vs Detected)</th>
                    <th className="px-5 py-3">Authenticity</th>
                    <th className="px-5 py-3">KYC Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F4F6]">
                  {filtered.map((item) => {
                    const profile = item.profiles;
                    const docInfo = item.id_document_path.split("/").pop() || item.id_document_path;
                    const submittedDate = new Date(item.submitted_at).toLocaleDateString("en-NG", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    });

                    return (
                      <tr key={item.id} className="hover:bg-[#F9FAFB] transition">
                        <td className="px-5 py-3.5">
                          <Link
                            href={`/admin/verifications/${item.id}`}
                            className="font-semibold text-black hover:text-[#47701E] transition block truncate max-w-[200px]"
                          >
                            {profile?.full_name || "Applicant"}
                          </Link>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="text-[11px] text-[#6B7280]">
                              PET-BSV-2026-{item.id.slice(0, 6).toUpperCase()} · {submittedDate}
                            </span>
                            {item.is_superseded && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#F3F4F6] text-[#6B7280] font-medium">
                                Replaced
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-xs text-[#4B5563]">
                          <p className="truncate max-w-[180px]">
                            {profile?.email || "No email on record"}
                          </p>
                          {profile?.phone && (
                            <p className="text-[11px] text-[#6B7280] mt-0.5">{profile.phone}</p>
                          )}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {renderDocCheckBadge(item)}
                              {item.replacement_requested && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                                  Replacement Requested
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[#4B5563]">
                              {item.selected_document_type
                                ? `${formatDocumentTypeLabel(
                                    item.selected_document_type
                                  )} → ${
                                    item.detected_document_type
                                      ? formatDocumentTypeLabel(
                                          item.detected_document_type
                                        )
                                      : "Pending"
                                  }`
                                : docInfo}
                            </p>
                          </div>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          {renderAuthBadge(item)}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <StatusBadge
                            status={item.decision}
                            label={
                              item.decision === "approved"
                                ? "Verified"
                                : item.decision === "rejected"
                                  ? "Rejected"
                                  : "Pending"
                            }
                          />
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-2">
                            <Link
                              href={`/admin/verifications/${item.id}`}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#374151] border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] transition"
                            >
                              View
                            </Link>

                            {item.decision !== "approved" && !isAuthenticityFailed(item) && (
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => handleApprove(item)}
                                className="no-btn-slide inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#47701E] text-white hover:bg-[#3B5E18] transition cursor-pointer disabled:opacity-50"
                              >
                                <CheckCircle2 size={13} />
                                <span>Approve</span>
                              </button>
                            )}

                            {item.decision !== "rejected" && (
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => {
                                  setRejectingItem(item);
                                  setRejectionReason("");
                                }}
                                className="no-btn-slide inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white border border-rose-200 text-rose-700 hover:bg-rose-50 transition cursor-pointer disabled:opacity-50"
                              >
                                Reject
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => setDeletingItem(item)}
                              className="no-btn-slide text-xs font-medium text-[#6B7280] hover:text-rose-600 px-1.5 py-1 transition cursor-pointer disabled:opacity-50"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile & Tablet Stacked Rows */}
            <div className="lg:hidden divide-y divide-[#F3F4F6]">
              {filtered.map((item) => {
                const profile = item.profiles;
                const submittedDate = new Date(item.submitted_at).toLocaleDateString("en-NG", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                });

                return (
                  <div key={item.id} className="p-4 space-y-3 hover:bg-[#FAFAFA] transition">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          href={`/admin/verifications/${item.id}`}
                          className="text-sm font-semibold text-black hover:text-[#47701E] truncate block"
                        >
                          {profile?.full_name || "Applicant"}
                        </Link>
                        <p className="text-xs text-[#6B7280] truncate">
                          {profile?.email || "No email on record"}
                        </p>
                      </div>
                      <StatusBadge
                        status={item.decision}
                        label={
                          item.decision === "approved"
                            ? "Verified"
                            : item.decision === "rejected"
                              ? "Rejected"
                              : "Pending"
                        }
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6B7280]">
                      <span>Submitted {submittedDate}</span>
                      {profile?.phone && <span>· {profile.phone}</span>}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {renderDocCheckBadge(item)}
                      {renderAuthBadge(item)}
                    </div>

                    {item.rejection_reason && (
                      <p className="text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                        <strong className="font-semibold">Reason:</strong> {item.rejection_reason}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#F3F4F6]">
                      <Link
                        href={`/admin/verifications/${item.id}`}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium text-[#374151] border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB]"
                      >
                        View details
                      </Link>
                      {item.decision !== "approved" && !isAuthenticityFailed(item) && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleApprove(item)}
                          className="no-btn-slide inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#47701E] text-white hover:bg-[#3B5E18] cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 size={13} /> Approve
                        </button>
                      )}
                      {item.decision !== "rejected" && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => {
                            setRejectingItem(item);
                            setRejectionReason("");
                          }}
                          className="no-btn-slide px-3 py-1.5 rounded-lg text-xs font-medium bg-white border border-rose-200 text-rose-700 hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                        >
                          Reject
                        </button>
                      )}
                      {profile?.phone && (
                        <a
                          href={`https://wa.me/${profile.phone.replace(/[^0-9]/g, "")}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#F3F4F6] text-[#374151] hover:bg-[#E5E7EB]"
                        >
                          <ExternalLink size={12} /> Contact
                        </a>
                      )}
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => setDeletingItem(item)}
                        className="no-btn-slide ml-auto text-xs font-medium text-rose-600 hover:underline cursor-pointer disabled:opacity-50"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Reject Modal (Thelivry-inspired crisp dialog) */}
      {rejectingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="bg-white rounded-xl border border-[#E5E7EB] max-w-md w-full shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#F3F4F6] flex items-start justify-between gap-3">
              <div>
                <h3
                  className="font-bold text-base text-black"
                  style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                >
                  Reject Verification Submission
                </h3>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Applicant:{" "}
                  <strong className="text-[#333333]">
                    {rejectingItem.profiles?.full_name || rejectingItem.profiles?.email}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRejectingItem(null)}
                className="no-btn-slide p-1.5 text-[#9CA3AF] hover:text-black hover:bg-[#F3F4F6] rounded-lg transition cursor-pointer"
                aria-label="Close modal"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#333333] mb-1.5">
                  Rejection Reason (Required)
                </label>
                <textarea
                  rows={3}
                  required
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="State clearly why verification failed (e.g. blurred ID document or mismatched name)…"
                  className="w-full text-xs sm:text-sm p-3 rounded-lg border border-[#D1D5DB] text-[#333333] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#47701E]/20 focus:border-[#47701E]"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  "Identity document photo was unreadable or blurry.",
                  "Name on document does not match account applicant name.",
                  "Invalid or expired government identity number.",
                  "Additional supporting utility verification required.",
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setRejectionReason(preset)}
                    className="no-btn-slide text-[11px] px-2.5 py-1 rounded-md bg-[#F9FAFB] border border-[#E5E7EB] hover:bg-[#F3F4F6] text-[#4B5563] transition cursor-pointer"
                  >
                    + {preset.slice(0, 32)}…
                  </button>
                ))}
              </div>
            </div>

            <div className="px-5 py-3.5 bg-[#F9FAFB] border-t border-[#F3F4F6] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectingItem(null)}
                className="no-btn-slide px-4 py-2 rounded-lg text-xs font-medium text-[#4B5563] bg-white border border-[#E5E7EB] hover:bg-[#F3F4F6] transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isPending || !rejectionReason.trim()}
                onClick={handleReject}
                className="no-btn-slide px-4 py-2 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 transition disabled:opacity-50 cursor-pointer"
              >
                {isPending ? "Rejecting…" : "Confirm Rejection"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="bg-white rounded-xl border border-[#E5E7EB] max-w-md w-full shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#F3F4F6] flex items-start justify-between gap-3">
              <div>
                <h3
                  className="font-bold text-base text-black"
                  style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                >
                  Delete Verification Record
                </h3>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Applicant:{" "}
                  <strong className="text-[#333333]">
                    {deletingItem.profiles?.full_name || deletingItem.profiles?.email}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeletingItem(null)}
                className="no-btn-slide p-1.5 text-[#9CA3AF] hover:text-black hover:bg-[#F3F4F6] rounded-lg transition cursor-pointer"
                aria-label="Close modal"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5">
              <p className="text-xs sm:text-sm text-[#4B5563] leading-relaxed">
                This permanently removes this verification submission and its document reference from
                Customer Verifications. This action cannot be undone.
              </p>
            </div>

            <div className="px-5 py-3.5 bg-[#F9FAFB] border-t border-[#F3F4F6] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingItem(null)}
                className="no-btn-slide px-4 py-2 rounded-lg text-xs font-medium text-[#4B5563] bg-white border border-[#E5E7EB] hover:bg-[#F3F4F6] transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting || isPending}
                onClick={handleDelete}
                className="no-btn-slide inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 transition disabled:opacity-50 cursor-pointer"
              >
                {isDeleting && <Loader2 size={13} className="animate-spin" />}
                {isDeleting ? "Deleting…" : "Delete Record"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Override Approval Modal for Flagged Submissions */}
      {overridingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="bg-white rounded-xl border border-[#E5E7EB] max-w-md w-full shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#F3F4F6] flex items-start justify-between gap-3">
              <div>
                <h3
                  className="font-bold text-base text-black"
                  style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                >
                  Explicit Manual Override Required
                </h3>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Applicant:{" "}
                  <strong className="text-[#333333]">
                    {overridingItem.profiles?.full_name || overridingItem.profiles?.email}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOverridingItem(null)}
                className="no-btn-slide p-1.5 text-[#9CA3AF] hover:text-black hover:bg-[#F3F4F6] rounded-lg transition cursor-pointer"
                aria-label="Close modal"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs">
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-950">
                <p className="font-semibold">
                  Automated flags: Doc check = {overridingItem.document_type_status || "flagged"},
                  Quality = {overridingItem.document_quality_status || "not_checked"}
                </p>
                {overridingItem.document_detection_reason && (
                  <p className="mt-1">{overridingItem.document_detection_reason}</p>
                )}
              </div>

              <label className="flex items-start gap-2 cursor-pointer text-[#374151]">
                <input
                  type="checkbox"
                  checked={overrideConfirmed}
                  onChange={(e) => setOverrideConfirmed(e.target.checked)}
                  className="mt-0.5 accent-[#47701E]"
                />
                <span>
                  I confirm I opened the signed KYC file, manually verified the
                  customer&apos;s identity, and accept audit responsibility.
                </span>
              </label>

              <div>
                <label className="block font-semibold text-[#333333] mb-1">
                  Override Audit Reason (min 10 characters)
                </label>
                <textarea
                  rows={3}
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="Document why approval is valid despite automated flags…"
                  className="w-full p-2.5 rounded-lg border border-[#D1D5DB] text-xs text-black"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-[#F9FAFB] border-t border-[#F3F4F6] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setOverridingItem(null)}
                className="no-btn-slide px-4 py-2 rounded-lg text-xs font-medium text-[#4B5563] bg-white border border-[#E5E7EB] hover:bg-[#F3F4F6] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isPending || !overrideConfirmed || overrideReason.trim().length < 10}
                onClick={handleConfirmOverrideApprove}
                className="no-btn-slide px-4 py-2 rounded-lg text-xs font-semibold bg-[#47701E] text-white hover:bg-[#3B5E18] transition disabled:opacity-50 cursor-pointer"
              >
                {isPending ? "Approving…" : "Confirm Override & Approve"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Inspection Modal While Authenticity Remains Pending */}
      {pendingAuthItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="bg-white rounded-xl border border-[#E5E7EB] max-w-md w-full shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#F3F4F6] flex items-start justify-between gap-3">
              <div>
                <h3
                  className="font-bold text-base text-black"
                  style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                >
                  Confirm Manual Review (Authenticity Pending)
                </h3>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Applicant:{" "}
                  <strong className="text-[#333333]">
                    {pendingAuthItem.profiles?.full_name || pendingAuthItem.profiles?.email}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingAuthItem(null)}
                className="no-btn-slide p-1.5 text-[#9CA3AF] hover:text-black hover:bg-[#F3F4F6] rounded-lg transition cursor-pointer"
                aria-label="Close modal"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs">
              <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-3 text-[#374151]">
                <p className="font-semibold text-black">
                  Authenticity Status: Pending Authenticity Check
                </p>
                <p className="mt-1">
                  Document-type matching confirms structure only, not registry
                  authenticity. Inspect the signed document before approving.
                </p>
              </div>

              <label className="flex items-start gap-2 cursor-pointer text-[#374151]">
                <input
                  type="checkbox"
                  checked={pendingAuthConfirmed}
                  onChange={(e) => setPendingAuthConfirmed(e.target.checked)}
                  className="mt-0.5 accent-[#47701E]"
                />
                <span>
                  I manually inspected the customer&apos;s identity document via signed
                  preview and confirm final KYC approval while registry authenticity
                  remains pending.
                </span>
              </label>

              <div>
                <label className="block font-semibold text-[#333333] mb-1">
                  Inspection Review Note (min 10 characters)
                </label>
                <textarea
                  rows={3}
                  value={pendingAuthNote}
                  onChange={(e) => setPendingAuthNote(e.target.value)}
                  placeholder="Record visual verification notes (e.g., name & ID number match applicant profile)…"
                  className="w-full p-2.5 rounded-lg border border-[#D1D5DB] text-xs text-black"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-[#F9FAFB] border-t border-[#F3F4F6] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingAuthItem(null)}
                className="no-btn-slide px-4 py-2 rounded-lg text-xs font-medium text-[#4B5563] bg-white border border-[#E5E7EB] hover:bg-[#F3F4F6] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  isPending || !pendingAuthConfirmed || pendingAuthNote.trim().length < 10
                }
                onClick={handleConfirmPendingAuthApprove}
                className="no-btn-slide px-4 py-2 rounded-lg text-xs font-semibold bg-[#47701E] text-white hover:bg-[#3B5E18] transition disabled:opacity-50 cursor-pointer"
              >
                {isPending ? "Approving…" : "Confirm Review & Approve"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
