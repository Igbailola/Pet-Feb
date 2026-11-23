import { requireAnyPermission } from "@/lib/require-section";
import { hasPermission } from "@/lib/rbac";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/admin/ui";
import { VerificationsList, VerificationSubmissionItem } from "@/components/admin/verifications-list";
import { isKycDetectionSchemaPendingError } from "@/services/kyc/types";

export const dynamic = "force-dynamic";

export default async function VerificationsPage() {
  const viewer = await requireAnyPermission([
    "verifications.view",
    "verifications.review",
    "verifications.approve",
    "verifications.reject",
  ]);
  const supabase = await createClient();

  let data: Array<Record<string, unknown>> | null = null;
  let hasExtendedSchema = true;

  const attrRes = await supabase
    .from("verification_submissions")
    .select(`
      id,
      user_id,
      id_type,
      id_document_path,
      submitted_at,
      decision,
      reviewer_id,
      decided_at,
      rejection_reason,
      selected_document_type,
      detected_document_type,
      document_type_status,
      document_detection_confidence,
      document_detection_reason,
      document_quality_status,
      authenticity_status,
      replacement_requested,
      manual_override_used,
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
      )
    `)
    .order("submitted_at", { ascending: false });

  if (!attrRes.error) {
    data = (attrRes.data ?? []) as Array<Record<string, unknown>>;
  } else {
    const fullRes = await supabase
      .from("verification_submissions")
      .select(`
        id,
        user_id,
        id_type,
        id_document_path,
        submitted_at,
        decision,
        reviewer_id,
        decided_at,
        rejection_reason,
        selected_document_type,
        detected_document_type,
        document_type_status,
        document_detection_confidence,
        document_detection_reason,
        document_quality_status,
        authenticity_status,
        replacement_requested,
        manual_override_used,
        previous_submission_id,
        profiles:user_id (
          id,
          full_name,
          email,
          phone,
          verification_status,
          created_at
        )
      `)
      .order("submitted_at", { ascending: false });

    if (!fullRes.error) {
      data = (fullRes.data ?? []) as Array<Record<string, unknown>>;
    } else if (isKycDetectionSchemaPendingError(fullRes.error)) {
      hasExtendedSchema = false;
      const fallbackRes = await supabase
        .from("verification_submissions")
        .select(`
          id,
          user_id,
          id_type,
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
          )
        `)
        .order("submitted_at", { ascending: false });
      data = (fallbackRes.data ?? []) as Array<Record<string, unknown>>;
    }
  }

  const rows = data ?? [];
  const supersededIds = new Set(
    rows
      .map((r) => (r.previous_submission_id ? String(r.previous_submission_id) : null))
      .filter((id): id is string => Boolean(id))
  );

  // Format profiles relationship cleanly if returned as array or single object
  const formattedSubmissions: VerificationSubmissionItem[] = rows.map((sub) => {
    const rawProfile = sub.profiles;
    const profile = Array.isArray(rawProfile) ? rawProfile[0] : rawProfile;

    return {
      id: String(sub.id),
      user_id: String(sub.user_id),
      id_type: sub.id_type ? String(sub.id_type) : null,
      id_document_path: String(sub.id_document_path || ""),
      submitted_at: String(sub.submitted_at || new Date().toISOString()),
      decision: (sub.decision as "pending" | "approved" | "rejected") || "pending",
      reviewer_id: sub.reviewer_id ? String(sub.reviewer_id) : null,
      decided_at: sub.decided_at ? String(sub.decided_at) : null,
      rejection_reason: sub.rejection_reason ? String(sub.rejection_reason) : null,
      selected_document_type: sub.selected_document_type
        ? String(sub.selected_document_type)
        : null,
      detected_document_type: sub.detected_document_type
        ? String(sub.detected_document_type)
        : null,
      document_type_status: sub.document_type_status
        ? String(sub.document_type_status)
        : null,
      document_detection_confidence:
        typeof sub.document_detection_confidence === "number"
          ? sub.document_detection_confidence
          : null,
      document_detection_reason: sub.document_detection_reason
        ? String(sub.document_detection_reason)
        : null,
      document_quality_status: sub.document_quality_status
        ? String(sub.document_quality_status)
        : null,
      authenticity_status: sub.authenticity_status
        ? String(sub.authenticity_status)
        : null,
      replacement_requested: Boolean(sub.replacement_requested),
      manual_override_used: Boolean(sub.manual_override_used),
      is_superseded: supersededIds.has(String(sub.id)),
      reviewer_name_snapshot: sub.reviewer_name_snapshot ? String(sub.reviewer_name_snapshot) : null,
      reviewer_email_snapshot: sub.reviewer_email_snapshot ? String(sub.reviewer_email_snapshot) : null,
      reviewer_role_snapshot: sub.reviewer_role_snapshot ? String(sub.reviewer_role_snapshot) : null,
      profiles: profile
        ? {
            id: String(profile.id),
            full_name: profile.full_name ? String(profile.full_name) : null,
            email: String(profile.email || ""),
            phone: profile.phone ? String(profile.phone) : null,
            verification_status: String(profile.verification_status || "pending"),
            created_at: profile.created_at ? String(profile.created_at) : undefined,
          }
        : null,
    };
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customer Verifications"
        description="Review customer identity documentation, approve Buy Small financing eligibility, and manage applicant status."
        breadcrumbs={[{ label: "Customer verifications" }]}
      />
      <VerificationsList
        initialSubmissions={formattedSubmissions}
        hasExtendedSchema={hasExtendedSchema}
        canApprove={hasPermission(viewer.permissions, "verifications.approve", viewer.isSuperAdmin)}
        canReject={hasPermission(viewer.permissions, "verifications.reject", viewer.isSuperAdmin)}
        canDelete={hasPermission(viewer.permissions, "verifications.delete", viewer.isSuperAdmin)}
      />
    </div>
  );
}
