import { createAdminClient } from "@/lib/supabase/admin";
import { sendTransactionalEmail, type SendTransactionalEmailInput } from "@/services/resend";
import type { EmailDeliveryStatus } from "./types";

export interface BuySmallDispatchInput {
  userId: string;
  recipientEmail?: string | null;
  applicationId?: string | null;
  agreementId?: string | null;
  paymentId?: string | null;
  eventType: string;
  title: string;
  message: string;
  emailTemplate?: Omit<SendTransactionalEmailInput, "to">;
}

export type BuySmallNotifierFn = (
  input: BuySmallDispatchInput
) => Promise<{ emailStatus: EmailDeliveryStatus }>;

export async function dispatchBuySmallNotification(
  input: BuySmallDispatchInput,
  clientOverride?: ReturnType<typeof createAdminClient>
): Promise<{ emailStatus: EmailDeliveryStatus }> {
  const adminClient = clientOverride ?? createAdminClient();

  let emailStatus: EmailDeliveryStatus = "not_configured";
  let emailProviderId: string | null = null;
  let emailError: string | null = null;

  if (input.emailTemplate && input.recipientEmail) {
    const emailRes = await sendTransactionalEmail({
      to: input.recipientEmail,
      ...input.emailTemplate,
    });
    emailStatus = emailRes.status;
    emailProviderId = emailRes.providerId ?? null;
    emailError = emailRes.error ?? null;
  } else if (!input.emailTemplate) {
    emailStatus = "skipped";
  }

  await adminClient.from("buy_small_notifications").insert({
    user_id: input.userId,
    application_id: input.applicationId ?? null,
    agreement_id: input.agreementId ?? null,
    payment_id: input.paymentId ?? null,
    event_type: input.eventType,
    title: input.title,
    message: input.message,
    email_status: emailStatus,
    email_provider_id: emailProviderId,
    email_error: emailError,
  });

  return { emailStatus };
}
