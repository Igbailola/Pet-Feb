"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requirePermissionAction } from "@/lib/require-section";
import { logActivity } from "@/lib/activity-log";
import { formatNaira } from "@/lib/public-types";
import { buildBuySmallApprovedEmail } from "@/emails/buy-small";
import { dispatchBuySmallNotification } from "@/services/buy-small/notifications";
import {
  formatBuySmallFrequencyLabel,
  type BuySmallFrequency,
} from "@/services/buy-small/types";

export interface AdminBuySmallActionResult {
  success?: boolean;
  error?: string;
  agreementId?: string;
  agreementRef?: string;
}

export async function markBuySmallApplicationUnderReviewAction(
  applicationId: string
): Promise<AdminBuySmallActionResult> {
  const staff = await requirePermissionAction("buy_small.review");
  const adminClient = createAdminClient();

  const { data: app, error: fetchErr } = await adminClient
    .from("buy_small_applications")
    .select("id, application_ref, user_id, product_name, status")
    .eq("id", applicationId)
    .maybeSingle();

  if (fetchErr || !app) {
    return { error: fetchErr?.message || "Application not found." };
  }

  if (app.status !== "submitted") {
    return {
      error: `Only submitted applications can be moved to Under Review (current: ${app.status}).`,
    };
  }

  const nowIso = new Date().toISOString();
  const { error: updErr } = await adminClient
    .from("buy_small_applications")
    .update({
      status: "under_review",
      reviewed_by: staff.id,
      reviewed_at: nowIso,
    })
    .eq("id", applicationId)
    .eq("status", "submitted");

  if (updErr) {
    return { error: updErr.message };
  }

  await adminClient.from("buy_small_events").insert({
    application_id: app.id,
    user_id: app.user_id,
    actor_id: staff.id,
    event_type: "application_under_review",
    summary: `Application ${app.application_ref} marked under review by ${staff.fullName || staff.email}.`,
  });

  await logActivity({
    userId: staff.id,
    section: "other_updates",
    action: "marked Buy Small application under review",
    entityType: "buy_small_application",
    entityId: app.id,
    entityName: `${app.application_ref} (${app.product_name})`,
  });

  revalidatePath("/admin/buy-small");
  revalidatePath("/admin/buy-small/applications");
  revalidatePath("/account");

  return { success: true };
}

export async function approveBuySmallApplicationAction({
  applicationId,
}: {
  applicationId: string;
}): Promise<AdminBuySmallActionResult> {
  const staff = await requirePermissionAction("buy_small.approve");
  const adminClient = createAdminClient();

  const { data: app, error: appErr } = await adminClient
    .from("buy_small_applications")
    .select("*")
    .eq("id", applicationId)
    .maybeSingle();

  if (appErr || !app) {
    return { error: appErr?.message || "Buy Small application not found." };
  }

  if (app.status !== "submitted" && app.status !== "under_review") {
    return {
      error: `Application cannot be approved from status "${app.status}".`,
    };
  }

  const { data: customerProfile } = await adminClient
    .from("profiles")
    .select("id, email, full_name, is_staff, verification_status")
    .eq("id", app.user_id)
    .maybeSingle();

  if (!customerProfile || customerProfile.is_staff) {
    return { error: "Invalid customer account on this Buy Small application." };
  }

  if (customerProfile.verification_status !== "verified") {
    return {
      error:
        "Cannot approve Buy Small application while the customer's identity verification (KYC) is not verified.",
    };
  }

  const { data: latestKyc } = await adminClient
    .from("verification_submissions")
    .select("id")
    .eq("user_id", app.user_id)
    .eq("decision", "approved")
    .order("decided_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const nowIso = new Date().toISOString();
  const { data: updatedApp, error: updErr } = await adminClient
    .from("buy_small_applications")
    .update({
      status: "approved",
      reviewed_by: app.reviewed_by ?? staff.id,
      reviewed_at: app.reviewed_at ?? nowIso,
      approved_by: staff.id,
      approved_at: nowIso,
      rejection_reason: null,
    })
    .eq("id", applicationId)
    .in("status", ["submitted", "under_review"])
    .select("id")
    .maybeSingle();

  if (updErr || !updatedApp) {
    return {
      error:
        updErr?.message ||
        "Application was already processed or could not be approved.",
    };
  }

  const agreementRef = `PET-AGR-2026-${crypto
    .randomBytes(3)
    .toString("hex")
    .toUpperCase()}`;

  const totalPlanAmount = Number(app.total_plan_amount);
  const depositAmount = Number(app.deposit_amount);
  const financedAmount = Number(app.financed_balance);
  const installmentAmount = Number(app.installment_amount);
  const frequency = app.repayment_frequency as BuySmallFrequency;

  const { data: agreement, error: agrErr } = await adminClient
    .from("buy_small_agreements")
    .insert({
      agreement_ref: agreementRef,
      application_id: app.id,
      user_id: app.user_id,
      product_id: app.product_id,
      product_name: app.product_name,
      total_plan_amount: totalPlanAmount,
      deposit_percent: Number(app.deposit_percent),
      deposit_amount: depositAmount,
      financed_amount: financedAmount,
      amount_paid: 0,
      outstanding_balance: totalPlanAmount,
      repayment_frequency: frequency,
      installment_count: Number(app.installment_count),
      installment_amount: installmentAmount,
      kyc_submission_id: latestKyc?.id ?? null,
      terms_accepted_at: app.terms_accepted_at,
      approved_by: staff.id,
      approved_at: nowIso,
      status: "awaiting_initial_payment",
    })
    .select("id, agreement_ref")
    .single();

  if (agrErr || !agreement) {
    return { error: agrErr?.message || "Unable to create Buy Small agreement." };
  }

  await adminClient.from("buy_small_events").insert({
    application_id: app.id,
    agreement_id: agreement.id,
    user_id: app.user_id,
    actor_id: staff.id,
    event_type: "application_approved",
    summary: `Approved ${app.application_ref} -> Agreement ${agreementRef} created (Deposit ${formatNaira(depositAmount)} awaiting payment).`,
    metadata: {
      approvedBy: staff.id,
      approvedAt: nowIso,
      totalPlanAmount,
      depositAmount,
    },
  });

  const installmentSummary = `${app.installment_count} ${formatBuySmallFrequencyLabel(
    frequency
  )} installments of ${formatNaira(installmentAmount)}`;

  await dispatchBuySmallNotification(
    {
      userId: app.user_id,
      recipientEmail: customerProfile.email,
      applicationId: app.id,
      agreementId: agreement.id,
      eventType: "application_approved",
      title: "Your Buy Small Application Has Been Approved!",
      message: `Congratulations! Your Buy Small application (${app.application_ref}) for ${app.product_name} has been approved. Pay your required initial deposit (${formatNaira(depositAmount)}) to activate agreement ${agreementRef}.`,
      emailTemplate: buildBuySmallApprovedEmail({
        customerName: customerProfile.full_name || "Customer",
        productName: app.product_name,
        agreementRef,
        depositAmountFormatted: formatNaira(depositAmount),
        totalPlanFormatted: formatNaira(totalPlanAmount),
        installmentSummary,
      }),
    },
    adminClient
  );

  await logActivity({
    userId: staff.id,
    section: "other_updates",
    action: "approved Buy Small application",
    entityType: "buy_small_application",
    entityId: app.id,
    entityName: `${app.application_ref} -> ${agreementRef} (${customerProfile.full_name || customerProfile.email})`,
  });

  revalidatePath("/admin/buy-small");
  revalidatePath("/admin/buy-small/applications");
  revalidatePath("/admin/buy-small/customers");
  revalidatePath("/account");

  return {
    success: true,
    agreementId: agreement.id,
    agreementRef: agreement.agreement_ref,
  };
}

export async function rejectBuySmallApplicationAction({
  applicationId,
  rejectionReason,
}: {
  applicationId: string;
  rejectionReason: string;
}): Promise<AdminBuySmallActionResult> {
  const staff = await requirePermissionAction("buy_small.approve");
  const cleanReason = rejectionReason?.trim();
  if (!cleanReason) {
    return { error: "A rejection reason is required when rejecting an application." };
  }

  const adminClient = createAdminClient();
  const { data: app, error: appErr } = await adminClient
    .from("buy_small_applications")
    .select("id, application_ref, user_id, product_name, status")
    .eq("id", applicationId)
    .maybeSingle();

  if (appErr || !app) {
    return { error: appErr?.message || "Application not found." };
  }

  if (app.status !== "submitted" && app.status !== "under_review") {
    return { error: `Application cannot be rejected from status "${app.status}".` };
  }

  const nowIso = new Date().toISOString();
  const { error: updErr } = await adminClient
    .from("buy_small_applications")
    .update({
      status: "rejected",
      reviewed_by: staff.id,
      reviewed_at: nowIso,
      rejection_reason: cleanReason,
    })
    .eq("id", applicationId)
    .in("status", ["submitted", "under_review"]);

  if (updErr) {
    return { error: updErr.message };
  }

  await adminClient.from("buy_small_events").insert({
    application_id: app.id,
    user_id: app.user_id,
    actor_id: staff.id,
    event_type: "application_rejected",
    summary: `Application ${app.application_ref} rejected: ${cleanReason}`,
    metadata: { rejectedBy: staff.id },
  });

  const { data: customerProfile } = await adminClient
    .from("profiles")
    .select("email, full_name")
    .eq("id", app.user_id)
    .maybeSingle();

  await dispatchBuySmallNotification(
    {
      userId: app.user_id,
      recipientEmail: customerProfile?.email,
      applicationId: app.id,
      eventType: "application_rejected",
      title: "Buy Small Application Update",
      message: `Your Buy Small application (${app.application_ref}) for ${app.product_name} was not approved: ${cleanReason}`,
    },
    adminClient
  );

  await logActivity({
    userId: staff.id,
    section: "other_updates",
    action: "rejected Buy Small application",
    entityType: "buy_small_application",
    entityId: app.id,
    entityName: `${app.application_ref} (${app.product_name})`,
  });

  revalidatePath("/admin/buy-small");
  revalidatePath("/admin/buy-small/applications");
  revalidatePath("/account");

  return { success: true };
}
