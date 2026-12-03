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
  ChevronDown,
  Eye,
  Trash2,
} from "lucide-react";
import { RowActionsMenu, type RowActionItem } from "./row-actions-menu";
import { reviewVerificationAction, deleteVerificationAction } from "@/app/actions/verifications";
import { useToast } from "./toast";
import { MetricStrip, StatusBadge } from "./ui";
import { Sheet } from "@/components/ui/sheet";
import {
  isAuthenticityFailed,
  requiresManualOverrideForApproval,
  requiresManualReviewForPendingAuthenticity,
  resolveKycLifecyclePresentation,
  resolveSelectedDocumentLabel,
  type KycUiTone,
} from "@/services/kyc/types";

export type VerificationSubmissionItem = {
  id: string;
  user_id: string;
  id_type?: string | null;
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
  reviewer_name_snapshot?: string | null;
  reviewer_email_snapshot?: string | null;
  reviewer_role_snapshot?: string | null;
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
  hasExtendedSchema?: boolean;
  canApprove?: boolean;
  canReject?: boolean;
  canDelete?: boolean;
}

function pillToneClasses(tone: KycUiTone): string {
  switch (tone) {
    case "success":
      return "bg-[#E8F3DA] text-[#23410C] border-[#C5E0A0]";
    case "legacy":
      return "bg-[#EEF2F6] text-[#334155] border-[#CBD5E1]";
    case "danger":
      return "bg-rose-50 text-rose-700 border-rose-200";
    case "warning":
      return "bg-amber-50 text-amber-800 border-amber-200";
    default:
      return "bg-[#F9FAFB] text-[#4B5563] border-[#E5E7EB]";
  }
}

export function VerificationsList({
  initialSubmissions,
  hasExtendedSchema = true,
  canApprove = true,
  canReject = true,
  canDelete = true,
}: VerificationsListProps) {
  const { showToast } = useToast();
  const [submissions, setSubmissions] = useState<VerificationSubmissionItem[]>(initialSubmissions);
  const [drawerItem, setDrawerItem] = useState<VerificationSubmissionItem | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved" | "rejected">(
    "all"
  );
  const [docCheckFilter, setDocCheckFilter] = useState<
    | "all"
    | "legacy_approved"
    | "awaiting_detection"
    | "pending_authenticity"
    | "manual_review_required"
    | "document_quality_concerns"
    | "document_mismatch"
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
    if (item.decision === "approved") {
      showToast(
        "This submission is already approved and locked to preserve attribution.",
        "info"
      );
      return;
    }

    if (isAuthenticityFailed(item)) {
      showToast(
        "Approval is blocked because identity authenticity verification failed.",
        "error"
      );
      return;
    }

    if (
      requiresManualOverrideForApproval({
        ...item,
        hasExtendedSchema,
      })
    ) {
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

  const getPresentation = (item: VerificationSubmissionItem) =>
    resolveKycLifecyclePresentation({
      decision: item.decision,
      hasExtendedSchema,
      id_type: item.id_type ?? null,
      selected_document_type: item.selected_document_type ?? null,
      detected_document_type: item.detected_document_type ?? null,
      document_type_status: item.document_type_status ?? null,
      document_detection_reason: item.document_detection_reason ?? null,
      document_quality_status: item.document_quality_status ?? null,
      authenticity_status: item.authenticity_status ?? null,
      manual_override_used: item.manual_override_used ?? null,
    });

  const filtered = submissions.filter((item) => {
    if (statusFilter !== "all" && item.decision !== statusFilter) {
      return false;
    }
    if (docCheckFilter !== "all") {
      const pres = getPresentation(item);
      if (pres.state !== docCheckFilter) return false;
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
    const pres = getPresentation(item);
    return (
      <span
        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${pillToneClasses(
          pres.docStageTone
        )}`}
      >
        {pres.docStageLabel}
      </span>
    );
  };

  const renderAuthBadge = (item: VerificationSubmissionItem) => {
    const pres = getPresentation(item);
    return (
      <span
        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border whitespace-nowrap ${pillToneClasses(
          pres.authStageTone
        )}`}
      >
        {pres.authStageLabel}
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
            <div className="relative">
              <select
                aria-label="Filter by lifecycle state"
                value={docCheckFilter}
                onChange={(e) =>
                  setDocCheckFilter(
                    e.target.value as
                      | "all"
                      | "legacy_approved"
                      | "awaiting_detection"
                      | "pending_authenticity"
                      | "manual_review_required"
                      | "document_quality_concerns"
                      | "document_mismatch"
                  )
                }
                className="w-full appearance-none h-9 pl-3 pr-9 rounded-lg border border-[#D1D5DB] bg-white text-xs font-medium text-[#374151] focus:outline-none focus:ring-2 focus:ring-[#47701E]/20 focus:border-[#47701E] cursor-pointer transition"
              >
                <option value="all">All Lifecycle States</option>
                <option value="awaiting_detection">Awaiting Document Detection</option>
                <option value="pending_authenticity">Pending Authenticity</option>
                <option value="manual_review_required">Manual Review Required</option>
                <option value="document_quality_concerns">Document Quality Concerns</option>
                <option value="document_mismatch">Document Mismatches</option>
                <option value="legacy_approved">Legacy Approved</option>
              </select>
              <ChevronDown
                size={14}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B7280] pointer-events-none"
                aria-hidden="true"
              />
            </div>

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
            <div className="hidden lg:block overflow-visible">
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
                  {filtered.map((item, idx) => {
                    const profile = item.profiles;
                    const pres = getPresentation(item);
                    const selectedLabel = resolveSelectedDocumentLabel(item);
                    const submittedDate = new Date(item.submitted_at).toLocaleDateString("en-NG", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    });
                    const rowActions: RowActionItem[] = [
                      {
                        type: "link",
                        label: "View",
                        href: `/admin/verifications/${item.id}`,
                        icon: <Eye size={13} className="text-[#6B7280]" />,
                      },
                      ...(canApprove && item.decision !== "approved" && !isAuthenticityFailed(item)
                        ? [
                            {
                              type: "button" as const,
                              label: "Approve",
                              icon: <CheckCircle2 size={13} className="text-[#47701E]" />,
                              tone: "primary" as const,
                              disabled: isPending,
                              onClick: () => handleApprove(item),
                            },
                          ]
                        : []),
                      ...(canReject && item.decision === "pending"
                        ? [
                            {
                              type: "button" as const,
                              label: "Reject",
                              icon: <XCircle size={13} />,
                              tone: "danger" as const,
                              disabled: isPending,
                              onClick: () => {
                                setRejectingItem(item);
                                setRejectionReason("");
                              },
                            },
                          ]
                        : []),
                      ...(canDelete && item.decision !== "approved"
                        ? [
                            {
                              type: "button" as const,
                              label: "Delete",
                              icon: <Trash2 size={13} />,
                              tone: "danger" as const,
                              disabled: isPending,
                              onClick: () => setDeletingItem(item),
                            },
                          ]
                        : []),
                    ];

                    return (
                      <tr
                        key={item.id}
                        onClick={() => setDrawerItem(item)}
                        className="hover:bg-[#F9FAFB] transition cursor-pointer"
                      >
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
                              {pres.isLegacy
                                ? `${selectedLabel} · Previous workflow`
                                : `${selectedLabel} → ${pres.detectedTypeLabel}`}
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
                              pres.state === "legacy_approved"
                                ? "Legacy Approved"
                                : item.decision === "approved"
                                  ? "Verified"
                                  : item.decision === "rejected"
                                    ? "Rejected"
                                    : pres.overallLabel
                            }
                          />
                        </td>
                        <td
                          className="px-5 py-3.5 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <RowActionsMenu
                            label={`Actions for ${profile?.full_name || "Applicant"}`}
                            items={rowActions}
                            openUpward={filtered.length > 1 && idx >= filtered.length - 1}
                          />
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
                const pres = getPresentation(item);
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
                          pres.state === "legacy_approved"
                            ? "Legacy Approved"
                            : item.decision === "approved"
                              ? "Verified"
                              : item.decision === "rejected"
                                ? "Rejected"
                                : pres.overallLabel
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
                      {canApprove && item.decision !== "approved" && !isAuthenticityFailed(item) && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleApprove(item)}
                          className="no-btn-slide inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#47701E] text-white hover:bg-[#3B5E18] cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 size={13} /> Approve
                        </button>
                      )}
                      {canReject && item.decision === "pending" && (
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
                      {canDelete && item.decision !== "approved" && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => setDeletingItem(item)}
                          className="no-btn-slide ml-auto text-xs font-medium text-rose-600 hover:underline cursor-pointer disabled:opacity-50"
                        >
                          Delete
                        </button>
                      )}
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

      {/* KYC Verification Quick-Summary Drawer (sensitive document preview stays inside full review) */}
      <Sheet
        open={Boolean(drawerItem)}
        onClose={() => setDrawerItem(null)}
        title="Verification Summary"
        subtitle={
          drawerItem
            ? `PET-BSV-2026-${drawerItem.id.slice(0, 6).toUpperCase()}`
            : undefined
        }
        fullViewHref={drawerItem ? `/admin/verifications/${drawerItem.id}` : undefined}
        fullViewLabel="Open Full Review"
        size="lg"
        footer={
          drawerItem ? (
            <div className="flex flex-wrap items-center justify-between w-full gap-2">
              <div className="flex items-center gap-2">
                {canReject && drawerItem.decision === "pending" && (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => {
                      const target = drawerItem;
                      setDrawerItem(null);
                      setRejectingItem(target);
                      setRejectionReason("");
                    }}
                    className="no-btn-slide px-3 py-2 rounded-lg text-xs font-semibold bg-[#FEF2F2] text-[#B3261E] border border-[#FECACA] hover:bg-[#FCE8E6] cursor-pointer"
                  >
                    Reject
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                {canApprove && drawerItem.decision !== "approved" && !isAuthenticityFailed(drawerItem) && (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => {
                      const target = drawerItem;
                      setDrawerItem(null);
                      handleApprove(target);
                    }}
                    className="no-btn-slide inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#47701E] text-white hover:bg-[#3B5E18] cursor-pointer"
                  >
                    <CheckCircle2 size={13} /> Approve
                  </button>
                )}
                <Link
                  href={`/admin/verifications/${drawerItem.id}`}
                  className="no-btn-slide inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-[#E5E7EB] bg-white text-black hover:bg-[#F9FAFB]"
                >
                  Open Full Review
                </Link>
              </div>
            </div>
          ) : undefined
        }
      >
        {drawerItem && (() => {
          const pres = getPresentation(drawerItem);
          const submittedStr = new Date(drawerItem.submitted_at).toLocaleDateString("en-NG", {
            day: "numeric",
            month: "short",
            year: "numeric",
          });
          return (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3
                    className="text-base font-bold text-black"
                    style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                  >
                    {drawerItem.profiles?.full_name || "Applicant"}
                  </h3>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    {drawerItem.profiles?.email || "No email on record"}
                  </p>
                </div>
                <StatusBadge
                  status={drawerItem.decision}
                  label={
                    pres.state === "legacy_approved"
                      ? "Legacy Approved"
                      : drawerItem.decision === "approved"
                        ? "Verified"
                        : drawerItem.decision === "rejected"
                          ? "Rejected"
                          : pres.overallLabel
                  }
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 border border-[#E5E7EB] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E5E7EB] bg-[#F9FAFB]">
                <div className="p-3">
                  <p className="text-[11px] text-[#6B7280]">Submitted</p>
                  <p className="text-xs font-semibold text-black mt-0.5">{submittedStr}</p>
                </div>
                <div className="p-3">
                  <p className="text-[11px] text-[#6B7280]">Selected Document</p>
                  <p className="text-xs font-semibold text-black mt-0.5">
                    {resolveSelectedDocumentLabel(drawerItem)}
                  </p>
                </div>
                <div className="p-3">
                  <p className="text-[11px] text-[#6B7280]">Authenticity</p>
                  <p className="text-xs font-semibold text-black mt-0.5">
                    {pres.authStageLabel}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {renderDocCheckBadge(drawerItem)}
                {renderAuthBadge(drawerItem)}
              </div>

              {drawerItem.decision !== "pending" && (
                <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 text-xs space-y-1">
                  <p className="font-semibold text-black">Reviewer Attribution</p>
                  <p className="text-[#374151]">
                    {drawerItem.reviewer_name_snapshot ||
                      "Reviewed by an administrator (legacy record)"}
                  </p>
                  {drawerItem.reviewer_role_snapshot && (
                    <p className="text-[#6B7280]">Role: {drawerItem.reviewer_role_snapshot}</p>
                  )}
                </div>
              )}

              <div className="rounded-xl border border-[#E5E7EB] p-3.5 text-xs text-[#4B5563]">
                Signed private identity files and override controls open exclusively inside the
                dedicated KYC inspection workspace via &ldquo;Open Full Review&rdquo;.
              </div>
            </div>
          );
        })()}
      </Sheet>
    </div>
  );
}
