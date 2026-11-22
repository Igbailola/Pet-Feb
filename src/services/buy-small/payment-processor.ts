import { createAdminClient } from "@/lib/supabase/admin";
import {
  buildBuySmallActivatedEmail,
  buildBuySmallInstallmentEmail,
  buildBuySmallPaymentFailedEmail,
} from "@/emails/buy-small";
import { formatNaira } from "@/lib/public-types";
import {
  generateInstallmentSchedule,
  recalculateAgreementLedger,
  roundNaira,
  type ScheduledInstallmentDraft,
} from "./calculations";
import {
  dispatchBuySmallNotification,
  type BuySmallNotifierFn,
} from "./notifications";
import type {
  BuySmallAgreementRecord,
  BuySmallInstallmentRecord,
  BuySmallPaymentRecord,
} from "./types";

export interface ProviderVerificationPayload {
  status: "success" | "failed" | "pending";
  amountKobo: number;
  currency: string;
  transactionId: string | null;
  channel: string | null;
  gatewayResponse: string | null;
  sanitizedPayload: Record<string, unknown>;
}

export interface BuySmallLedgerStore {
  findPaymentByReference(reference: string): Promise<BuySmallPaymentRecord | null>;
  markPaymentSuccessfulIfPending(
    paymentId: string,
    patch: {
      verified_at: string;
      provider_transaction_id: string | null;
      payment_method: string | null;
      verification_source: string;
      provider_payload: Record<string, unknown>;
    }
  ): Promise<BuySmallPaymentRecord | null>;
  markPaymentFailedIfNotSuccessful(
    paymentId: string,
    patch: {
      failure_reason: string;
      provider_transaction_id: string | null;
      payment_method: string | null;
      verification_source: string;
      provider_payload: Record<string, unknown>;
    }
  ): Promise<BuySmallPaymentRecord | null>;
  setPaymentRemainingBalance(paymentId: string, balanceAfter: number): Promise<void>;
  getAgreementById(agreementId: string): Promise<BuySmallAgreementRecord | null>;
  updateAgreementLedger(
    agreementId: string,
    patch: Partial<BuySmallAgreementRecord>
  ): Promise<BuySmallAgreementRecord>;
  listPaymentsByAgreement(agreementId: string): Promise<BuySmallPaymentRecord[]>;
  listInstallmentsByAgreement(agreementId: string): Promise<BuySmallInstallmentRecord[]>;
  ensureInstallmentsCreated(drafts: ScheduledInstallmentDraft[]): Promise<void>;
  markInstallmentPaid(
    installmentId: string,
    paidAmount: number,
    paidAt: string
  ): Promise<void>;
  markInstallmentFailedIfUnpaid(installmentId: string): Promise<void>;
  getCustomerContact(
    userId: string
  ): Promise<{ email: string; fullName: string } | null>;
  insertEvent(event: {
    applicationId?: string | null;
    agreementId: string;
    paymentId: string;
    userId: string;
    eventType: string;
    summary: string;
    metadata?: Record<string, unknown>;
  }): Promise<void>;
}

export function createSupabaseBuySmallLedgerStore(
  adminClient = createAdminClient()
): BuySmallLedgerStore {
  return {
    async findPaymentByReference(reference) {
      const { data, error } = await adminClient
        .from("buy_small_payments")
        .select("*")
        .eq("payment_reference", reference)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return (data as BuySmallPaymentRecord | null) ?? null;
    },

    async markPaymentSuccessfulIfPending(paymentId, patch) {
      const { data, error } = await adminClient
        .from("buy_small_payments")
        .update({
          status: "successful",
          failure_reason: null,
          ...patch,
        })
        .eq("id", paymentId)
        .neq("status", "successful")
        .select("*")
        .maybeSingle();
      if (error) throw new Error(error.message);
      return (data as BuySmallPaymentRecord | null) ?? null;
    },

    async markPaymentFailedIfNotSuccessful(paymentId, patch) {
      const { data, error } = await adminClient
        .from("buy_small_payments")
        .update({
          status: "failed",
          ...patch,
        })
        .eq("id", paymentId)
        .neq("status", "successful")
        .select("*")
        .maybeSingle();
      if (error) throw new Error(error.message);
      return (data as BuySmallPaymentRecord | null) ?? null;
    },

    async setPaymentRemainingBalance(paymentId, balanceAfter) {
      const { error } = await adminClient
        .from("buy_small_payments")
        .update({ remaining_balance_after: balanceAfter })
        .eq("id", paymentId);
      if (error) throw new Error(error.message);
    },

    async getAgreementById(agreementId) {
      const { data, error } = await adminClient
        .from("buy_small_agreements")
        .select("*")
        .eq("id", agreementId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return (data as BuySmallAgreementRecord | null) ?? null;
    },

    async updateAgreementLedger(agreementId, patch) {
      const { data, error } = await adminClient
        .from("buy_small_agreements")
        .update(patch)
        .eq("id", agreementId)
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      return data as BuySmallAgreementRecord;
    },

    async listPaymentsByAgreement(agreementId) {
      const { data, error } = await adminClient
        .from("buy_small_payments")
        .select("*")
        .eq("agreement_id", agreementId)
        .order("created_at", { ascending: true });
      if (error) throw new Error(error.message);
      return (data as BuySmallPaymentRecord[]) ?? [];
    },

    async listInstallmentsByAgreement(agreementId) {
      const { data, error } = await adminClient
        .from("buy_small_installments")
        .select("*")
        .eq("agreement_id", agreementId)
        .order("installment_number", { ascending: true });
      if (error) throw new Error(error.message);
      return (data as BuySmallInstallmentRecord[]) ?? [];
    },

    async ensureInstallmentsCreated(drafts) {
      if (drafts.length === 0) return;
      const { error } = await adminClient
        .from("buy_small_installments")
        .upsert(drafts, {
          onConflict: "agreement_id,installment_number",
          ignoreDuplicates: true,
        });
      if (error) throw new Error(error.message);
    },

    async markInstallmentPaid(installmentId, paidAmount, paidAt) {
      const { error } = await adminClient
        .from("buy_small_installments")
        .update({
          status: "paid",
          paid_amount: paidAmount,
          paid_at: paidAt,
        })
        .eq("id", installmentId)
        .neq("status", "paid");
      if (error) throw new Error(error.message);
    },

    async markInstallmentFailedIfUnpaid(installmentId) {
      const { error } = await adminClient
        .from("buy_small_installments")
        .update({ status: "payment_failed" })
        .eq("id", installmentId)
        .neq("status", "paid");
      if (error) throw new Error(error.message);
    },

    async getCustomerContact(userId) {
      const { data } = await adminClient
        .from("profiles")
        .select("email, full_name")
        .eq("id", userId)
        .maybeSingle();
      if (!data?.email) return null;
      return {
        email: String(data.email),
        fullName: String(data.full_name || "Customer"),
      };
    },

    async insertEvent(event) {
      const { error } = await adminClient.from("buy_small_events").insert({
        application_id: event.applicationId ?? null,
        agreement_id: event.agreementId,
        payment_id: event.paymentId,
        user_id: event.userId,
        actor_id: null,
        event_type: event.eventType,
        summary: event.summary,
        metadata: event.metadata ?? {},
      });
      if (error) throw new Error(error.message);
    },
  };
}

export interface ProcessPaymentResult {
  outcome:
    | "not_found"
    | "already_verified"
    | "still_pending"
    | "failed"
    | "activated"
    | "installment_recorded"
    | "completed";
  payment?: BuySmallPaymentRecord;
  agreement?: BuySmallAgreementRecord;
  reason?: string;
}

/**
 * Server-side idempotent Buy Small payment processor.
 * Verifies amount/currency, updates installment schedule & balance solely from
 * verified payment records, and never allows duplicate deduction or unverified activation.
 */
export async function processVerifiedBuySmallPayment({
  store,
  paymentReference,
  verification,
  source,
  notifier = (input) => dispatchBuySmallNotification(input),
  now = new Date(),
}: {
  store: BuySmallLedgerStore;
  paymentReference: string;
  verification: ProviderVerificationPayload;
  source: string;
  notifier?: BuySmallNotifierFn;
  now?: Date;
}): Promise<ProcessPaymentResult> {
  const existing = await store.findPaymentByReference(paymentReference);
  if (!existing) {
    return { outcome: "not_found" };
  }

  if (existing.status === "successful") {
    const agreement = await store.getAgreementById(existing.agreement_id);
    return {
      outcome: "already_verified",
      payment: existing,
      agreement: agreement ?? undefined,
    };
  }

  if (verification.status === "pending") {
    return {
      outcome: "still_pending",
      payment: existing,
    };
  }

  const expectedKobo = Math.round(roundNaira(Number(existing.amount)) * 100);
  const amountMatches =
    verification.amountKobo >= expectedKobo &&
    verification.currency.toUpperCase() === existing.currency.toUpperCase();

  if (verification.status === "failed" || !amountMatches) {
    const reason =
      verification.status === "failed"
        ? verification.gatewayResponse || "Payment was not completed at provider."
        : `Verified amount mismatch (${verification.amountKobo} kobo vs expected ${expectedKobo} kobo ${existing.currency}).`;

    const failedPayment = await store.markPaymentFailedIfNotSuccessful(
      existing.id,
      {
        failure_reason: reason,
        provider_transaction_id: verification.transactionId,
        payment_method: verification.channel,
        verification_source: source,
        provider_payload: verification.sanitizedPayload,
      }
    );

    if (!failedPayment) {
      const ag = await store.getAgreementById(existing.agreement_id);
      return { outcome: "already_verified", payment: existing, agreement: ag ?? undefined };
    }

    if (existing.installment_id) {
      await store.markInstallmentFailedIfUnpaid(existing.installment_id);
    }

    const agreement = await store.getAgreementById(existing.agreement_id);
    const contact = await store.getCustomerContact(existing.user_id);

    if (agreement) {
      await store.insertEvent({
        applicationId: agreement.application_id,
        agreementId: agreement.id,
        paymentId: failedPayment.id,
        userId: existing.user_id,
        eventType: "payment_failed",
        summary: `Payment ${existing.payment_reference} failed verification: ${reason}`,
        metadata: {
          paymentType: existing.payment_type,
          amount: existing.amount,
          source,
        },
      });

      await notifier({
        userId: existing.user_id,
        recipientEmail: contact?.email,
        applicationId: agreement.application_id,
        agreementId: agreement.id,
        paymentId: failedPayment.id,
        eventType: "payment_failed",
        title: "Payment Verification Failed",
        message: `Payment ${existing.payment_reference} could not be verified (${reason}). Your plan balance remains unchanged.`,
        emailTemplate: contact
          ? buildBuySmallPaymentFailedEmail({
              customerName: contact.fullName,
              agreementRef: agreement.agreement_ref,
              paymentRef: existing.payment_reference,
              reason,
            })
          : undefined,
      });
    }

    return {
      outcome: "failed",
      payment: failedPayment,
      agreement: agreement ?? undefined,
      reason,
    };
  }

  // Verified success path — atomic compare-and-set prevents concurrent duplicate credit
  const verifiedAtIso = now.toISOString();
  const claimedPayment = await store.markPaymentSuccessfulIfPending(
    existing.id,
    {
      verified_at: verifiedAtIso,
      provider_transaction_id: verification.transactionId,
      payment_method: verification.channel,
      verification_source: source,
      provider_payload: verification.sanitizedPayload,
    }
  );

  if (!claimedPayment) {
    const freshPayment = await store.findPaymentByReference(paymentReference);
    const ag = await store.getAgreementById(existing.agreement_id);
    return {
      outcome: "already_verified",
      payment: freshPayment ?? existing,
      agreement: ag ?? undefined,
    };
  }

  const agreement = await store.getAgreementById(existing.agreement_id);
  if (!agreement) {
    throw new Error(`Missing Buy Small agreement ${existing.agreement_id}`);
  }

  if (existing.payment_type === "initial_deposit") {
    const drafts = generateInstallmentSchedule({
      agreementId: agreement.id,
      userId: agreement.user_id,
      financedBalance: Number(agreement.financed_amount),
      installmentCount: Number(agreement.installment_count),
      frequency: agreement.repayment_frequency,
      activationDate: now,
    });
    await store.ensureInstallmentsCreated(drafts);
  } else if (existing.installment_id) {
    await store.markInstallmentPaid(
      existing.installment_id,
      Number(existing.amount),
      verifiedAtIso
    );
  }

  const [allPayments, allInstallments, contact] = await Promise.all([
    store.listPaymentsByAgreement(agreement.id),
    store.listInstallmentsByAgreement(agreement.id),
    store.getCustomerContact(agreement.user_id),
  ]);

  const ledger = recalculateAgreementLedger({
    totalPlanAmount: Number(agreement.total_plan_amount),
    payments: allPayments,
    installments: allInstallments,
  });

  await store.setPaymentRemainingBalance(
    claimedPayment.id,
    ledger.outstandingBalance
  );

  const nextStatus = ledger.isCompleted ? "completed" : "active";
  const updatedAgreement = await store.updateAgreementLedger(agreement.id, {
    amount_paid: ledger.amountPaid,
    outstanding_balance: ledger.outstandingBalance,
    status: nextStatus,
    activated_at: agreement.activated_at ?? verifiedAtIso,
    initial_payment_verified_at:
      existing.payment_type === "initial_deposit"
        ? agreement.initial_payment_verified_at ?? verifiedAtIso
        : agreement.initial_payment_verified_at,
    next_payment_date: ledger.nextPaymentDate,
    expected_completion_date: ledger.expectedCompletionDate,
    completed_at: ledger.isCompleted ? verifiedAtIso : null,
  });

  if (existing.payment_type === "initial_deposit") {
    await store.insertEvent({
      applicationId: agreement.application_id,
      agreementId: agreement.id,
      paymentId: claimedPayment.id,
      userId: agreement.user_id,
      eventType: "initial_payment_verified",
      summary: `Initial deposit of ${formatNaira(existing.amount)} verified (${existing.payment_reference}).`,
      metadata: { source, paymentMethod: verification.channel },
    });

    await store.insertEvent({
      applicationId: agreement.application_id,
      agreementId: agreement.id,
      paymentId: claimedPayment.id,
      userId: agreement.user_id,
      eventType: "plan_activated",
      summary: `Buy Small plan ${agreement.agreement_ref} activated with ${allInstallments.length} scheduled installments.`,
      metadata: {
        nextPaymentDate: ledger.nextPaymentDate,
        outstandingBalance: ledger.outstandingBalance,
      },
    });

    await notifier({
      userId: agreement.user_id,
      recipientEmail: contact?.email,
      applicationId: agreement.application_id,
      agreementId: agreement.id,
      paymentId: claimedPayment.id,
      eventType: "plan_activated",
      title: "Your Buy Small Purchase Was Successful!",
      message: `Initial payment (${formatNaira(existing.amount)}) verified for ${agreement.product_name}. Your plan ${agreement.agreement_ref} is now active.`,
      emailTemplate: contact
        ? buildBuySmallActivatedEmail({
            customerName: contact.fullName,
            productName: agreement.product_name,
            agreementRef: agreement.agreement_ref,
            amountPaidFormatted: formatNaira(ledger.amountPaid),
            outstandingBalanceFormatted: formatNaira(ledger.outstandingBalance),
            nextPaymentDate: ledger.nextPaymentDate || "Completed",
          })
        : undefined,
    });

    return {
      outcome: "activated",
      payment: { ...claimedPayment, remaining_balance_after: ledger.outstandingBalance },
      agreement: updatedAgreement,
    };
  }

  await store.insertEvent({
    applicationId: agreement.application_id,
    agreementId: agreement.id,
    paymentId: claimedPayment.id,
    userId: agreement.user_id,
    eventType: "installment_paid",
    summary: `Installment payment of ${formatNaira(existing.amount)} verified (${existing.payment_reference}). Remaining balance: ${formatNaira(ledger.outstandingBalance)}.`,
    metadata: {
      installmentId: existing.installment_id,
      source,
      outstandingBalance: ledger.outstandingBalance,
    },
  });

  if (ledger.isCompleted) {
    await store.insertEvent({
      applicationId: agreement.application_id,
      agreementId: agreement.id,
      paymentId: claimedPayment.id,
      userId: agreement.user_id,
      eventType: "plan_completed",
      summary: `Buy Small plan ${agreement.agreement_ref} reached zero balance and was marked completed.`,
      metadata: { completedAt: verifiedAtIso },
    });
  }

  await notifier({
    userId: agreement.user_id,
    recipientEmail: contact?.email,
    applicationId: agreement.application_id,
    agreementId: agreement.id,
    paymentId: claimedPayment.id,
    eventType: ledger.isCompleted ? "plan_completed" : "installment_paid",
    title: ledger.isCompleted
      ? "Buy Small Plan Completed!"
      : "Installment Payment Verified",
    message: ledger.isCompleted
      ? `Congratulations! All payments for ${agreement.product_name} (${agreement.agreement_ref}) have been verified.`
      : `Payment of ${formatNaira(existing.amount)} confirmed. Remaining balance: ${formatNaira(ledger.outstandingBalance)}.`,
    emailTemplate: contact
      ? buildBuySmallInstallmentEmail({
          customerName: contact.fullName,
          productName: agreement.product_name,
          agreementRef: agreement.agreement_ref,
          paymentRef: existing.payment_reference,
          amountPaidFormatted: formatNaira(existing.amount),
          outstandingBalanceFormatted: formatNaira(ledger.outstandingBalance),
          completed: ledger.isCompleted,
        })
      : undefined,
  });

  return {
    outcome: ledger.isCompleted ? "completed" : "installment_recorded",
    payment: { ...claimedPayment, remaining_balance_after: ledger.outstandingBalance },
    agreement: updatedAgreement,
  };
}
