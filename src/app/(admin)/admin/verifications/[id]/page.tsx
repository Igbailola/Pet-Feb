import Link from "next/link";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { requireAnyPermission } from "@/lib/require-section";
import { hasPermission } from "@/lib/rbac";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatNaira } from "@/lib/public-types";
import { StatusBadge } from "@/components/admin/ui";
import {
  VerificationDetailReview,
  type VerificationEventRow,
} from "@/components/admin/verification-detail-review";
import {
  isKycDetectionSchemaPendingError,
  resolveKycLifecyclePresentation,
} from "@/services/kyc/types";

export const dynamic = "force-dynamic";

type DetailRow = {
  id: string;
  user_id: string;
  id_document_path: string;
  submitted_at: string;
  decision: string;
  reviewer_id?: string | null;
  decided_at?: string | null;
  rejection_reason?: string | null;
  id_type?: string | null;
  id_number?: string | null;
  employment_status?: string | null;
  monthly_income?: string | null;
  address?: string | null;
  state?: string | null;
  system_name?: string | null;
  down_payment?: number | null;
  monthly_repayment?: number | null;
  selected_document_type?: string | null;
  detected_document_type?: string | null;
  document_type_status?: string | null;
  document_detection_confidence?: number | null;
  document_detection_reason?: string | null;
  document_detection_signals?: string[] | null;
  document_quality_status?: string | null;
  document_quality_issues?: string[] | null;
  authenticity_status?: string | null;
  authenticity_provider?: string | null;
  authenticity_reference?: string | null;
  authenticity_checked_at?: string | null;
  authenticity_notes?: string | null;
  replacement_requested?: boolean | null;
  replacement_request_reason?: string | null;
  review_notes?: string | null;
  manual_override_used?: boolean | null;
  manual_override_reason?: string | null;
  previous_submission_id?: string | null;
  reviewer_name_snapshot?: string | null;
  reviewer_email_snapshot?: string | null;
  reviewer_role_snapshot?: string | null;
  profiles?: {
    id: string;
    full_name: string | null;
    email: string;
    phone: string | null;
    verification_status: string;
    created_at?: string | null;
  } | {
    id: string;
    full_name: string | null;
    email: string;
    phone: string | null;
    verification_status: string;
    created_at?: string | null;
  }[];
  reviewer?: { full_name: string | null; email?: string | null } | { full_name: string | null; email?: string | null }[];
};

const DETECTION_WITH_ATTRIBUTION_SELECT = `
  id,
  user_id,
  id_document_path,
  submitted_at,
  decision,
  reviewer_id,
  decided_at,
  rejection_reason,
  id_type,
  id_number,
  employment_status,
  monthly_income,
  address,
  state,
  system_name,
  down_payment,
  monthly_repayment,
  selected_document_type,
  detected_document_type,
  document_type_status,
  document_detection_confidence,
  document_detection_reason,
  document_detection_signals,
  document_quality_status,
  document_quality_issues,
  authenticity_status,
  authenticity_provider,
  authenticity_reference,
  authenticity_checked_at,
  authenticity_notes,
  replacement_requested,
  replacement_request_reason,
  review_notes,
  manual_override_used,
  manual_override_reason,
  previous_submission_id,
  reviewer_name_snapshot,
  reviewer_email_snapshot,
  reviewer_role_snapshot,
  profiles:user_id (
    id,
    full_name,
    email,
    phone,
    verification_status,
    created_at
  ),
  reviewer:reviewer_id (
    full_name,
    email
  )
`;

const DETECTION_EXTENDED_SELECT = `
  id,
  user_id,
  id_document_path,
  submitted_at,
  decision,
  reviewer_id,
  decided_at,
  rejection_reason,
  id_type,
  id_number,
  employment_status,
  monthly_income,
  address,
  state,
  system_name,
  down_payment,
  monthly_repayment,
  selected_document_type,
  detected_document_type,
  document_type_status,
  document_detection_confidence,
  document_detection_reason,
  document_detection_signals,
  document_quality_status,
  document_quality_issues,
  authenticity_status,
  authenticity_provider,
  authenticity_reference,
  authenticity_checked_at,
  authenticity_notes,
  replacement_requested,
  replacement_request_reason,
  review_notes,
  manual_override_used,
  manual_override_reason,
  previous_submission_id,
  profiles:user_id (
    id,
    full_name,
    email,
    phone,
    verification_status,
    created_at
  ),
  reviewer:reviewer_id (
    full_name
  )
`;

const FULL_SELECT = `
  id,
  user_id,
  id_document_path,
  submitted_at,
  decision,
  reviewer_id,
  decided_at,
  rejection_reason,
  id_type,
  id_number,
  employment_status,
  monthly_income,
  address,
  state,
  system_name,
  down_payment,
  monthly_repayment,
  profiles:user_id (
    id,
    full_name,
    email,
    phone,
    verification_status,
    created_at
  ),
  reviewer:reviewer_id (
    full_name
  )
`;

const SAFE_SELECT = `
  id,
  user_id,
  id_document_path,
  submitted_at,
  decision,
  reviewer_id,
  decided_at,
  rejection_reason,
  profiles:user_id (
    id,
    full_name,
    email,
    phone,
    verification_status,
    created_at
  ),
  reviewer:reviewer_id (
    full_name
  )
`;

async function VerificationDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireAnyPermission([
    "verifications.view",
    "verifications.review",
    "verifications.approve",
    "verifications.reject",
  ]);
  const { id } = await params;
  // Service-role client: this is an admin-only page (gated by granular permissions),
  // and it guarantees the profiles/reviewer joins are never filtered by RLS.
  const supabase = createAdminClient();

  let hasExtendedSchema = true;
  let data: unknown = null;

  const withAttribution = await supabase
    .from("verification_submissions")
    .select(DETECTION_WITH_ATTRIBUTION_SELECT)
    .eq("id", id)
    .maybeSingle();

  if (!withAttribution.error) {
    data = withAttribution.data;
  } else {
    const extended = await supabase
      .from("verification_submissions")
      .select(DETECTION_EXTENDED_SELECT)
      .eq("id", id)
      .maybeSingle();

    if (!extended.error) {
      data = extended.data;
    } else {
      hasExtendedSchema = !isKycDetectionSchemaPendingError(extended.error);
      const full = await supabase
        .from("verification_submissions")
        .select(FULL_SELECT)
        .eq("id", id)
        .maybeSingle();
      data =
        full.data ??
        (
          await supabase
            .from("verification_submissions")
            .select(SAFE_SELECT)
            .eq("id", id)
            .maybeSingle()
        ).data;
    }
  }

  if (!data) notFound();

  const row = data as DetailRow;
  const profile = Array.isArray(row.profiles) ? row.profiles[0] ?? null : (row.profiles ?? null);
  const reviewer = Array.isArray(row.reviewer) ? row.reviewer[0] ?? null : (row.reviewer ?? null);
  const resolvedReviewerName =
    row.reviewer_name_snapshot ||
    reviewer?.full_name ||
    (row.decision !== "pending" ? "Reviewed by an administrator (legacy record)" : null);
  const resolvedReviewerEmail = row.reviewer_email_snapshot || reviewer?.email || null;
  const resolvedReviewerRole =
    row.reviewer_role_snapshot ||
    (row.decision !== "pending" ? "Not recorded in legacy workflow" : null);

  const canReviewKyc = hasPermission(viewer.permissions, "verifications.review", viewer.isSuperAdmin);
  const canApproveKyc = hasPermission(viewer.permissions, "verifications.approve", viewer.isSuperAdmin);
  const canRejectKyc = hasPermission(viewer.permissions, "verifications.reject", viewer.isSuperAdmin);

  const refCode = `PET-BSV-2026-${row.id.slice(0, 6).toUpperCase()}`;
  const docInfo = row.id_document_path.split("/").pop() || row.id_document_path;

  let events: VerificationEventRow[] = [];
  let supersededById: string | null = null;
  if (hasExtendedSchema) {
    try {
      const evRes = await supabase
        .from("verification_events")
        .select("id, event_type, summary, created_at")
        .eq("submission_id", id)
        .order("created_at", { ascending: false })
        .limit(20);
      if (!evRes.error && Array.isArray(evRes.data)) {
        events = evRes.data as VerificationEventRow[];
      }

      const childRes = await supabase
        .from("verification_submissions")
        .select("id")
        .eq("previous_submission_id", id)
        .limit(1)
        .maybeSingle();
      if (!childRes.error && childRes.data?.id) {
        supersededById = String(childRes.data.id);
      }
    } catch {
      // Ignore if pending schema migration
    }
  }

  const canInspectSensitiveKyc = canReviewKyc || canApproveKyc || canRejectKyc;
  let signedDocumentUrl: string | null = null;
  if (
    canInspectSensitiveKyc &&
    row.id_document_path &&
    !row.id_document_path.startsWith("verification/")
  ) {
    try {
      const { data: signed } = await supabase.storage
        .from("kyc-documents")
        .createSignedUrl(row.id_document_path, 60);
      signedDocumentUrl = signed?.signedUrl ?? null;
    } catch {
      signedDocumentUrl = null;
    }
  }

  const submittedDate = new Date(row.submitted_at).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  const decidedDate = row.decided_at
    ? new Date(row.decided_at).toLocaleDateString("en-NG", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  const detailField = (label: string, value: ReactNode) => (
    <div className="flex items-start justify-between gap-4 py-2.5 border-b border-[#F3F4F6] last:border-0">
      <span className="text-xs font-medium text-[#6B7280] shrink-0">{label}</span>
      <span className="text-xs sm:text-sm font-medium text-black text-right">
        {value || <span className="text-[#9CA3AF]">—</span>}
      </span>
    </div>
  );

  const lifecycle = resolveKycLifecyclePresentation({
    decision: row.decision,
    hasExtendedSchema,
    id_type: row.id_type ?? null,
    selected_document_type: row.selected_document_type ?? null,
    detected_document_type: row.detected_document_type ?? null,
    document_type_status: row.document_type_status ?? null,
    document_detection_reason: row.document_detection_reason ?? null,
    document_quality_status: row.document_quality_status ?? null,
    authenticity_status: row.authenticity_status ?? null,
    authenticity_notes: row.authenticity_notes ?? null,
    manual_override_used: row.manual_override_used ?? null,
  });

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/admin/verifications"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B7280] hover:text-black mb-2 transition"
          >
            <ArrowLeft size={14} />
            <span>Back to verifications</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1
              className="text-xl sm:text-[22px] font-bold text-black tracking-tight"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              {profile?.full_name || "Applicant"}
            </h1>
            <StatusBadge
              status={row.decision}
              label={
                lifecycle.state === "legacy_approved"
                  ? "Legacy Approved"
                  : row.decision === "approved"
                    ? "Verified"
                    : row.decision === "rejected"
                      ? "Rejected"
                      : lifecycle.overallLabel
              }
            />
          </div>
          <p className="text-xs text-[#6B7280] mt-1">
            Ref {refCode} · Submitted {submittedDate}
          </p>
        </div>

        {signedDocumentUrl && (
          <a
            href={signedDocumentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="no-btn-slide inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-[#47701E] text-white hover:bg-[#3B5E18] transition"
          >
            <span>Open Signed Document</span>
            <ExternalLink size={14} />
          </a>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 8 columns: Detection Panels, Preview, Officer Controls, Applicant & Financing */}
        <div className="lg:col-span-8 space-y-6">
          <VerificationDetailReview
            submission={{
              id: row.id,
              id_type: row.id_type ?? null,
              id_document_path: row.id_document_path,
              decision: row.decision,
              rejection_reason: row.rejection_reason ?? null,
              selected_document_type: row.selected_document_type ?? null,
              detected_document_type: row.detected_document_type ?? null,
              document_type_status: row.document_type_status ?? null,
              document_detection_confidence:
                row.document_detection_confidence ?? null,
              document_detection_reason: row.document_detection_reason ?? null,
              document_detection_signals: Array.isArray(row.document_detection_signals)
                ? row.document_detection_signals
                : null,
              document_quality_status: row.document_quality_status ?? null,
              document_quality_issues: Array.isArray(row.document_quality_issues)
                ? row.document_quality_issues
                : null,
              authenticity_status: row.authenticity_status ?? null,
              authenticity_provider: row.authenticity_provider ?? null,
              authenticity_reference: row.authenticity_reference ?? null,
              authenticity_checked_at: row.authenticity_checked_at ?? null,
              authenticity_notes: row.authenticity_notes ?? null,
              replacement_requested: row.replacement_requested ?? null,
              replacement_request_reason: row.replacement_request_reason ?? null,
              review_notes: row.review_notes ?? null,
              manual_override_used: row.manual_override_used ?? null,
              manual_override_reason: row.manual_override_reason ?? null,
            }}
            signedDocumentUrl={signedDocumentUrl}
            events={events}
            hasExtendedSchema={hasExtendedSchema}
            supersededById={supersededById}
            reviewerName={resolvedReviewerName}
            reviewerEmail={resolvedReviewerEmail}
            reviewerRole={resolvedReviewerRole}
            decidedDate={decidedDate}
            canReview={canReviewKyc}
            canApprove={canApproveKyc}
            canReject={canRejectKyc}
          />

          <div className="bg-white rounded-xl border border-[#E5E7EB] p-5">
            <h2
              className="text-sm font-bold text-black pb-3 mb-2 border-b border-[#F3F4F6]"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              Applicant Details
            </h2>
            {detailField("Full Name", profile?.full_name)}
            {detailField("Email Address", profile?.email)}
            {detailField("Phone Number", profile?.phone)}
            {detailField("Profile Verification Status", profile?.verification_status)}
            {detailField(
              "Account Created",
              profile?.created_at ? new Date(profile.created_at).toLocaleDateString("en-NG") : null
            )}
          </div>

          <div className="bg-white rounded-xl border border-[#E5E7EB] p-5">
            <h2
              className="text-sm font-bold text-black pb-3 mb-2 border-b border-[#F3F4F6]"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              Buy Small Financing Application
            </h2>
            {detailField("Selected System", row.system_name)}
            {detailField(
              "Initial Down Payment",
              row.down_payment != null ? formatNaira(row.down_payment) : null
            )}
            {detailField(
              "Monthly Repayment",
              row.monthly_repayment != null ? `${formatNaira(row.monthly_repayment)} / mo` : null
            )}
            {detailField("Installation Address", row.address)}
            {detailField("State", row.state)}
            {detailField("Employment / Income Source", row.employment_status)}
            {detailField("Estimated Monthly Income", row.monthly_income)}
          </div>
        </div>

        {/* Right 4 columns: KYC Document & Decision Summary */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-white rounded-xl border border-[#E5E7EB] p-5">
            <h2
              className="text-sm font-bold text-black pb-3 mb-2 border-b border-[#F3F4F6]"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              KYC Identity Document
            </h2>
            {detailField("ID Document Type", row.id_type)}
            {detailField(
              "ID / NIN Number",
              canReviewKyc || canApproveKyc || canRejectKyc
                ? row.id_number
                : row.id_number
                ? `${"•".repeat(Math.max(4, String(row.id_number).trim().length - 4))}${String(row.id_number).trim().slice(-4)} (Restricted)`
                : "Restricted"
            )}
            {detailField(
              "Document Reference",
              <code className="text-[11px] px-2 py-0.5 rounded bg-[#F9FAFB] border border-[#E5E7EB] break-all">
                {docInfo}
              </code>
            )}
            {signedDocumentUrl && (
              <div className="pt-3 mt-2 border-t border-[#F3F4F6]">
                <a
                  href={signedDocumentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-[#47701E] hover:underline inline-flex items-center gap-1"
                >
                  Open signed document (60s expiry) <ExternalLink size={12} />
                </a>
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-[#E5E7EB] p-5">
            <h2
              className="text-sm font-bold text-black pb-3 mb-2 border-b border-[#F3F4F6]"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              Verification Decision
            </h2>
            {detailField("Reference", <span className="font-mono text-xs">{refCode}</span>)}
            {detailField(
              "Reviewed By",
              row.decision === "pending" ? "Awaiting review" : resolvedReviewerName
            )}
            {row.decision !== "pending" &&
              detailField("Reviewer Email", resolvedReviewerEmail || "Not recorded")}
            {row.decision !== "pending" &&
              detailField("Assigned Role", resolvedReviewerRole || "Not recorded")}
            {detailField("Decided At", decidedDate || "Pending")}
            {row.review_notes && detailField("Review Notes", row.review_notes)}

            {row.decision === "rejected" && row.rejection_reason && (
              <div className="mt-3 p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B3261E]">
                <strong className="font-semibold">Rejection Reason: </strong>
                <span>{row.rejection_reason}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default VerificationDetailPage;