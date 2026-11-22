"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  CreditCard,
  Calendar,
  FileText,
  ArrowRight,
  Bell,
  Sparkles,
  Loader2,
  XCircle,
} from "lucide-react";
import {
  getCustomerBuySmallDashboardAction,
  initiateBuySmallDepositPaymentAction,
  initiateBuySmallInstallmentPaymentAction,
  markBuySmallNotificationReadAction,
} from "@/app/actions/buy-small-customer";
import { formatNaira } from "@/lib/public-types";
import {
  formatBuySmallFrequencyLabel,
  type BuySmallAgreementRecord,
  type BuySmallApplicationRecord,
  type BuySmallInstallmentRecord,
  type BuySmallNotificationRecord,
  type BuySmallPaymentRecord,
  type CustomerBuySmallDashboardData,
} from "@/services/buy-small/types";

interface CustomerBuySmallDashboardProps {
  kycStatus: string;
  paymentCallbackStatus?: string | null;
  paymentCallbackRef?: string | null;
}

function formatShortDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function StatusPill({
  label,
  tone,
}: {
  label: string;
  tone: "green" | "amber" | "red" | "neutral";
}) {
  const styles = {
    green: "bg-[#E8F3DA] text-[#1F3A0B] border-[#C3E49E]",
    amber: "bg-[#FEF3C7] text-[#8A5A00] border-[#FDE68A]",
    red: "bg-[#FCE8E6] text-[#B3261E] border-[#FECACA]",
    neutral: "bg-[#F3F4F6] text-[#374151] border-[#E5E7EB]",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap ${styles[tone]}`}
    >
      {label}
    </span>
  );
}

export function CustomerBuySmallDashboard({
  kycStatus,
  paymentCallbackStatus,
  paymentCallbackRef,
}: CustomerBuySmallDashboardProps) {
  const [data, setData] = useState<CustomerBuySmallDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [payingTargetId, setPayingTargetId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<{
    type: "error" | "info" | "success";
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await getCustomerBuySmallDashboardAction();
        if (active) setData(res);
      } catch {
        // Leave null on error
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handlePayDeposit = async (agreement: BuySmallAgreementRecord) => {
    setActionMessage(null);
    setPayingTargetId(agreement.id);
    try {
      const res = await initiateBuySmallDepositPaymentAction(agreement.id);
      if (res.success && res.authorizationUrl) {
        window.location.assign(res.authorizationUrl);
        return;
      }
      setActionMessage({
        type: "error",
        text:
          res.error ||
          "Unable to start deposit payment right now. Please try again later.",
      });
    } catch {
      setActionMessage({
        type: "error",
        text: "Network error starting payment checkout.",
      });
    } finally {
      setPayingTargetId(null);
    }
  };

  const handlePayInstallment = async (inst: BuySmallInstallmentRecord) => {
    setActionMessage(null);
    setPayingTargetId(inst.id);
    try {
      const res = await initiateBuySmallInstallmentPaymentAction(inst.id);
      if (res.success && res.authorizationUrl) {
        window.location.assign(res.authorizationUrl);
        return;
      }
      setActionMessage({
        type: "error",
        text:
          res.error ||
          "Unable to start installment payment right now. Please try again later.",
      });
    } catch {
      setActionMessage({
        type: "error",
        text: "Network error starting payment checkout.",
      });
    } finally {
      setPayingTargetId(null);
    }
  };

  const handleMarkNotificationRead = async (notifId: string) => {
    await markBuySmallNotificationReadAction(notifId);
    setData((prev) =>
      prev
        ? {
            ...prev,
            notifications: prev.notifications.map((n) =>
              n.id === notifId ? { ...n, read_at: new Date().toISOString() } : n
            ),
          }
        : prev
    );
  };

  if (loading) {
    return (
      <div className="bg-white border border-[#D9D9D9] rounded-[24px] p-6 sm:p-8 shadow-2xs">
        <div className="flex items-center gap-3 text-sm text-[#5C5C5C]">
          <Loader2 className="w-4 h-4 animate-spin text-[#47701E]" />
          <span>Loading your Buy Small applications &amp; repayment plans...</span>
        </div>
      </div>
    );
  }

  if (!data) return null;

  if (data.schemaPending) {
    return (
      <div className="bg-white border border-[#D9D9D9] rounded-[24px] p-6 sm:p-8 shadow-2xs space-y-2">
        <h2 className="font-heading font-bold text-xl text-black">
          Buy Small Plans &amp; Repayment Tracking
        </h2>
        <p className="text-xs sm:text-sm text-[#5C5C5C]">
          Buy Small agreement and payment tracking tables are prepared and awaiting database migration deployment before applications can be persisted.
        </p>
      </div>
    );
  }

  const agreements = data.agreements;
  const applications = data.applications;
  const installmentsByAgreement = new Map<string, BuySmallInstallmentRecord[]>();
  for (const inst of data.installments) {
    const arr = installmentsByAgreement.get(inst.agreement_id) ?? [];
    arr.push(inst);
    installmentsByAgreement.set(inst.agreement_id, arr);
  }

  const paymentsByAgreement = new Map<string, BuySmallPaymentRecord[]>();
  const instNumMap = new Map<string, number>();
  for (const inst of data.installments) {
    instNumMap.set(inst.id, inst.installment_number);
  }
  for (const pay of data.payments) {
    const arr = paymentsByAgreement.get(pay.agreement_id) ?? [];
    arr.push(pay);
    paymentsByAgreement.set(pay.agreement_id, arr);
  }

  const nonApprovedApplications: BuySmallApplicationRecord[] = applications.filter(
    (app) => app.status !== "approved"
  );

  const unreadNotifications: BuySmallNotificationRecord[] = data.notifications.filter(
    (n) => !n.read_at
  );

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white border border-[#D9D9D9] rounded-[24px] p-6 sm:p-8 shadow-2xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#EBEBEB]">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-[#3F6B1A]" />
              <h2 className="font-heading font-bold text-xl text-black">
                My Buy Small Plans &amp; Repayments
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-[#5C5C5C]">
              Track application approval, activate approved plans with verified initial payment, and monitor installment schedules.
            </p>
          </div>
          {kycStatus === "verified" && (
            <Link
              href="/buy-small#calculator"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[42px] rounded-[10px] bg-[#47701E] hover:bg-[#3B5E18] text-white font-heading font-bold text-xs sm:text-sm transition shrink-0"
            >
              <span>New Buy Small Application</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          )}
        </div>

        {/* Callback Payment Outcome Alert */}
        {paymentCallbackStatus && (
          <div
            role="status"
            className={`rounded-[14px] p-4 flex items-start gap-3 text-xs sm:text-sm border ${
              paymentCallbackStatus === "failed" ||
              paymentCallbackStatus === "missing_reference"
                ? "bg-[#FCE8E6] border-[#FECACA] text-[#B3261E]"
                : paymentCallbackStatus === "pending"
                ? "bg-[#FEF8E7] border-[#FBE29A] text-[#8A5A00]"
                : "bg-[#E8F3DA] border-[#C3E49E] text-[#1F3A0B]"
            }`}
          >
            {paymentCallbackStatus === "failed" ? (
              <XCircle className="w-5 h-5 shrink-0 mt-0.5" />
            ) : paymentCallbackStatus === "pending" ? (
              <Clock className="w-5 h-5 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
            )}
            <div>
              {paymentCallbackStatus === "activated" &&
                `Payment ${paymentCallbackRef || ""} verified server-side! Your Buy Small plan is now active.`}
              {paymentCallbackStatus === "installment_recorded" &&
                `Installment payment ${paymentCallbackRef || ""} verified and balance updated.`}
              {paymentCallbackStatus === "completed" &&
                `Final installment ${paymentCallbackRef || ""} verified! Your Buy Small plan is now completed.`}
              {paymentCallbackStatus === "already_verified" &&
                `Payment ${paymentCallbackRef || ""} has already been verified.`}
              {paymentCallbackStatus === "failed" &&
                `Payment ${paymentCallbackRef || ""} could not be confirmed. Your outstanding balance was not changed.`}
              {paymentCallbackStatus === "pending" &&
                `Payment ${paymentCallbackRef || ""} is awaiting server confirmation from Paystack.`}
              {paymentCallbackStatus === "missing_reference" &&
                "No payment reference was provided in the callback URL."}
            </div>
          </div>
        )}

        {actionMessage && (
          <div
            role="alert"
            className={`rounded-[14px] p-4 flex items-start gap-2.5 text-xs sm:text-sm border ${
              actionMessage.type === "error"
                ? "bg-[#FCE8E6] border-[#FECACA] text-[#B3261E]"
                : "bg-[#E8F3DA] border-[#C3E49E] text-[#1F3A0B]"
            }`}
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{actionMessage.text}</span>
          </div>
        )}

        {/* Empty State */}
        {applications.length === 0 && agreements.length === 0 && (
          <div className="rounded-[16px] border border-[#E5E7EB] bg-[#FBF9F8] p-6 text-center space-y-3">
            <FileText className="w-9 h-9 text-[#9CA3AF] mx-auto" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#1B1C1C]">
                No Buy Small applications submitted yet
              </p>
              <p className="text-xs text-[#5C5C5C] max-w-md mx-auto">
                {kycStatus === "verified"
                  ? "Your KYC identity verification is approved. Configure a solar plan on the Buy Small calculator to submit an application."
                  : "Once your identity verification (KYC) is approved by staff, you can apply for a Buy Small solar financing plan."}
              </p>
            </div>
            {kycStatus === "verified" && (
              <div className="pt-1">
                <Link
                  href="/buy-small#calculator"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[10px] bg-[#47701E] hover:bg-[#3B5E18] text-white text-xs font-heading font-bold transition"
                >
                  <span>Configure Buy Small Plan</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            )}
          </div>
        )}

        {/* Approved Agreements Awaiting Initial Deposit & Active/Completed Agreements */}
        {agreements.map((agr) => {
          const agrInstallments = installmentsByAgreement.get(agr.id) ?? [];
          const agrPayments = paymentsByAgreement.get(agr.id) ?? [];
          const verifiedInitialPayment = agrPayments.find(
            (p) =>
              p.payment_type === "initial_deposit" && p.status === "successful"
          );
          const progressPercent =
            agr.total_plan_amount > 0
              ? Math.min(
                  100,
                  Math.round((agr.amount_paid / agr.total_plan_amount) * 100)
                )
              : 0;
          const remainingCount = agrInstallments.filter(
            (i) => i.status !== "paid"
          ).length;

          return (
            <div
              key={agr.id}
              className="rounded-[20px] border border-[#D9D9D9] bg-[#FBF9F8] p-5 sm:p-6 space-y-5"
            >
              {/* STATE A: Admin Approved -> Awaiting Initial Deposit */}
              {agr.status === "awaiting_initial_payment" && (
                <div className="rounded-[16px] border border-[#C3E49E] bg-[#F4F9EC] p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <CheckCircle2 className="w-6 h-6 text-[#3F6B1A] shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <h3 className="font-heading font-bold text-base sm:text-lg text-[#1F3A0B]">
                          Your Buy Small Application Has Been Approved!
                        </h3>
                        <p className="text-xs sm:text-sm text-[#2F5212] leading-relaxed">
                          Congratulations! Your application has been approved. You can now proceed with the required payment to activate your Buy Small plan.
                        </p>
                      </div>
                    </div>
                    <StatusPill label="Approved — Deposit Required" tone="amber" />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
                    <div className="bg-white rounded-xl p-3 border border-[#D2E8B5]">
                      <span className="text-[11px] text-[#5C5C5C] block">
                        Selected Product
                      </span>
                      <span className="text-xs sm:text-sm font-bold text-black">
                        {agr.product_name}
                      </span>
                    </div>
                    <div className="bg-white rounded-xl p-3 border border-[#D2E8B5]">
                      <span className="text-[11px] text-[#5C5C5C] block">
                        Agreement Reference
                      </span>
                      <span className="text-xs sm:text-sm font-mono font-bold text-black">
                        {agr.agreement_ref}
                      </span>
                    </div>
                    <div className="bg-white rounded-xl p-3 border border-[#D2E8B5]">
                      <span className="text-[11px] text-[#5C5C5C] block">
                        Initial Deposit ({agr.deposit_percent}%)
                      </span>
                      <span className="text-xs sm:text-sm font-bold text-[#3F6B1A]">
                        {formatNaira(agr.deposit_amount)}
                      </span>
                    </div>
                    <div className="bg-white rounded-xl p-3 border border-[#D2E8B5]">
                      <span className="text-[11px] text-[#5C5C5C] block">
                        Installment Arrangement
                      </span>
                      <span className="text-xs sm:text-sm font-bold text-black">
                        {agr.installment_count} ×{" "}
                        {formatBuySmallFrequencyLabel(agr.repayment_frequency)} (
                        {formatNaira(agr.installment_amount)})
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#D2E8B5]">
                    <div className="text-xs text-[#2F5212]">
                      Total Plan Amount:{" "}
                      <strong>{formatNaira(agr.total_plan_amount)}</strong> ·
                      Current Outstanding Balance:{" "}
                      <strong>{formatNaira(agr.outstanding_balance)}</strong>
                    </div>
                    <button
                      type="button"
                      disabled={payingTargetId === agr.id}
                      onClick={() => handlePayDeposit(agr)}
                      className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] rounded-[10px] bg-[#47701E] hover:bg-[#3B5E18] active:bg-[#2F4B13] text-white font-heading font-bold text-xs sm:text-sm transition cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      {payingTargetId === agr.id ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Connecting to Paystack...</span>
                        </>
                      ) : (
                        <>
                          <CreditCard className="w-4 h-4" />
                          <span>
                            Pay Initial Deposit ({formatNaira(agr.deposit_amount)})
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* STATE B & C: Plan Activated or Completed (ONLY after verified payment) */}
              {(agr.status === "active" || agr.status === "completed") &&
                Boolean(agr.initial_payment_verified_at || verifiedInitialPayment) && (
                  <>
                    <div className="rounded-[16px] border border-[#C3E49E] bg-[#F4F9EC] p-5 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <Sparkles className="w-6 h-6 text-[#3F6B1A] shrink-0 mt-0.5" />
                          <div className="space-y-1">
                            <h3 className="font-heading font-bold text-base sm:text-lg text-[#1F3A0B]">
                              {agr.status === "completed"
                                ? "Your Buy Small Plan Is Completed!"
                                : "Your Buy Small Purchase Was Successful!"}
                            </h3>
                            <p className="text-xs sm:text-sm text-[#2F5212] leading-relaxed">
                              {agr.status === "completed"
                                ? "Congratulations! All required Buy Small payments have been verified and your plan balance is ₦0."
                                : "Congratulations! Your Buy Small plan is now active. Your purchase has been confirmed, and you can track your payments, outstanding balance, and next payment date from your dashboard."}
                            </p>
                          </div>
                        </div>
                        <StatusPill
                          label={
                            agr.status === "completed"
                              ? "Plan Completed"
                              : "Active Plan"
                          }
                          tone="green"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div className="bg-white rounded-xl p-3 border border-[#D2E8B5]">
                          <span className="text-[11px] text-[#5C5C5C] block">
                            Product Purchased
                          </span>
                          <span className="text-xs sm:text-sm font-bold text-black">
                            {agr.product_name}
                          </span>
                        </div>
                        <div className="bg-white rounded-xl p-3 border border-[#D2E8B5]">
                          <span className="text-[11px] text-[#5C5C5C] block">
                            Agreement Reference
                          </span>
                          <span className="text-xs sm:text-sm font-mono font-bold text-black">
                            {agr.agreement_ref}
                          </span>
                        </div>
                        <div className="bg-white rounded-xl p-3 border border-[#D2E8B5]">
                          <span className="text-[11px] text-[#5C5C5C] block">
                            Amount Paid
                          </span>
                          <span className="text-xs sm:text-sm font-bold text-[#3F6B1A]">
                            {formatNaira(agr.amount_paid)}
                          </span>
                        </div>
                        <div className="bg-white rounded-xl p-3 border border-[#D2E8B5]">
                          <span className="text-[11px] text-[#5C5C5C] block">
                            Total Plan Amount
                          </span>
                          <span className="text-xs sm:text-sm font-bold text-black">
                            {formatNaira(agr.total_plan_amount)}
                          </span>
                        </div>
                        <div className="bg-white rounded-xl p-3 border border-[#D2E8B5]">
                          <span className="text-[11px] text-[#5C5C5C] block">
                            Outstanding Balance
                          </span>
                          <span className="text-xs sm:text-sm font-bold text-black">
                            {formatNaira(agr.outstanding_balance)}
                          </span>
                        </div>
                        <div className="bg-white rounded-xl p-3 border border-[#D2E8B5]">
                          <span className="text-[11px] text-[#5C5C5C] block">
                            Payment Frequency
                          </span>
                          <span className="text-xs sm:text-sm font-bold text-black">
                            {formatBuySmallFrequencyLabel(agr.repayment_frequency)}
                          </span>
                        </div>
                        <div className="bg-white rounded-xl p-3 border border-[#D2E8B5]">
                          <span className="text-[11px] text-[#5C5C5C] block">
                            Next Payment Date
                          </span>
                          <span className="text-xs sm:text-sm font-bold text-black">
                            {agr.status === "completed"
                              ? "None (Completed)"
                              : formatShortDate(agr.next_payment_date)}
                          </span>
                        </div>
                        <div className="bg-white rounded-xl p-3 border border-[#D2E8B5]">
                          <span className="text-[11px] text-[#5C5C5C] block">
                            Plan Status
                          </span>
                          <span className="text-xs sm:text-sm font-bold text-[#3F6B1A] capitalize">
                            {agr.status.replace(/_/g, " ")}
                          </span>
                        </div>
                      </div>

                      {/* Repayment Progress Bar */}
                      <div className="bg-white rounded-xl p-4 border border-[#D2E8B5] space-y-2">
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span className="text-[#1B1C1C]">
                            Repayment Progress ({progressPercent}%)
                          </span>
                          <span className="text-[#5C5C5C]">
                            {agr.status === "completed"
                              ? "All installments verified"
                              : `${remainingCount} remaining installment${
                                  remainingCount === 1 ? "" : "s"
                                }`}
                          </span>
                        </div>
                        <div className="w-full h-2.5 bg-[#E5E7EB] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#47701E] transition-all"
                            style={{ width: `${progressPercent}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Installment Schedule */}
                    <div className="bg-white rounded-[16px] border border-[#E5E7EB] overflow-hidden">
                      <div className="px-4 py-3 border-b border-[#E5E7EB] flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Calendar className="w-4 h-4 text-[#47701E]" />
                          <h4 className="font-heading font-bold text-sm text-black">
                            Installment Schedule ({agrInstallments.length})
                          </h4>
                        </div>
                        <span className="text-xs text-[#6B7280]">
                          Activated {formatShortDate(agr.activated_at)}
                        </span>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[#6B7280]">
                              <th className="px-4 py-2.5">#</th>
                              <th className="px-4 py-2.5">Due Date</th>
                              <th className="px-4 py-2.5">Amount</th>
                              <th className="px-4 py-2.5">Status</th>
                              <th className="px-4 py-2.5 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#F3F4F6]">
                            {agrInstallments.map((inst) => (
                              <tr key={inst.id}>
                                <td className="px-4 py-2.5 font-semibold text-black">
                                  Inst. #{inst.installment_number}
                                </td>
                                <td className="px-4 py-2.5 text-[#333333]">
                                  {formatShortDate(inst.due_date)}
                                </td>
                                <td className="px-4 py-2.5 font-semibold text-black">
                                  {formatNaira(inst.expected_amount)}
                                </td>
                                <td className="px-4 py-2.5">
                                  {inst.status === "paid" ? (
                                    <StatusPill label="Paid" tone="green" />
                                  ) : inst.status === "payment_failed" ? (
                                    <StatusPill label="Payment Failed" tone="red" />
                                  ) : inst.status === "pending_payment" ? (
                                    <StatusPill label="Pending" tone="amber" />
                                  ) : (
                                    <StatusPill label="Scheduled" tone="neutral" />
                                  )}
                                </td>
                                <td className="px-4 py-2.5 text-right">
                                  {inst.status === "paid" ? (
                                    <span className="text-[11px] text-[#5C5C5C]">
                                      Paid {formatShortDate(inst.paid_at)}
                                    </span>
                                  ) : agr.status === "active" ? (
                                    <button
                                      type="button"
                                      disabled={payingTargetId === inst.id}
                                      onClick={() => handlePayInstallment(inst)}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg bg-[#47701E] hover:bg-[#3B5E18] text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                                    >
                                      {payingTargetId === inst.id ? (
                                        <>
                                          <Loader2 className="w-3 h-3 animate-spin" />
                                          <span>Starting...</span>
                                        </>
                                      ) : (
                                        <span>Pay Installment</span>
                                      )}
                                    </button>
                                  ) : (
                                    <span className="text-[#9CA3AF]">—</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Payment History */}
                    <div className="bg-white rounded-[16px] border border-[#E5E7EB] overflow-hidden">
                      <div className="px-4 py-3 border-b border-[#E5E7EB] flex items-center justify-between">
                        <h4 className="font-heading font-bold text-sm text-black">
                          Payment History &amp; Receipts ({agrPayments.length})
                        </h4>
                      </div>
                      {agrPayments.length === 0 ? (
                        <p className="p-4 text-xs text-[#6B7280]">
                          No payment transactions recorded yet.
                        </p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[#6B7280]">
                                <th className="px-4 py-2.5">Date</th>
                                <th className="px-4 py-2.5">Reference</th>
                                <th className="px-4 py-2.5">Type</th>
                                <th className="px-4 py-2.5">Amount</th>
                                <th className="px-4 py-2.5">Method</th>
                                <th className="px-4 py-2.5">Status</th>
                                <th className="px-4 py-2.5 text-right">
                                  Balance After
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F3F4F6]">
                              {agrPayments.map((pay) => (
                                <tr key={pay.id}>
                                  <td className="px-4 py-2.5 text-[#333333] whitespace-nowrap">
                                    {formatShortDate(
                                      pay.verified_at || pay.created_at
                                    )}
                                  </td>
                                  <td className="px-4 py-2.5 font-mono text-[11px] text-black">
                                    {pay.payment_reference}
                                  </td>
                                  <td className="px-4 py-2.5 text-[#333333]">
                                    {pay.payment_type === "initial_deposit"
                                      ? "Initial Deposit"
                                      : `Installment #${
                                          (pay.installment_id &&
                                            instNumMap.get(pay.installment_id)) ||
                                          "—"
                                        }`}
                                  </td>
                                  <td className="px-4 py-2.5 font-semibold text-black">
                                    {formatNaira(pay.amount)}
                                  </td>
                                  <td className="px-4 py-2.5 text-[#5C5C5C] capitalize">
                                    {pay.payment_method || pay.provider}
                                  </td>
                                  <td className="px-4 py-2.5">
                                    {pay.status === "successful" ? (
                                      <StatusPill label="Successful" tone="green" />
                                    ) : pay.status === "failed" ? (
                                      <StatusPill label="Failed" tone="red" />
                                    ) : (
                                      <StatusPill label="Pending" tone="amber" />
                                    )}
                                  </td>
                                  <td className="px-4 py-2.5 text-right font-semibold text-black">
                                    {pay.remaining_balance_after != null
                                      ? formatNaira(pay.remaining_balance_after)
                                      : "—"}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </>
                )}
            </div>
          );
        })}

        {/* Submitted / Under Review / Rejected Applications */}
        {nonApprovedApplications.length > 0 && (
          <div className="space-y-3">
            <h3 className="font-heading font-bold text-sm text-black">
              Application Status History
            </h3>
            <div className="space-y-3">
              {nonApprovedApplications.map((app) => (
                <div
                  key={app.id}
                  className="rounded-[16px] border border-[#E5E7EB] bg-[#FBF9F8] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-black">
                        {app.application_ref}
                      </span>
                      {app.status === "submitted" && (
                        <StatusPill label="Submitted — Awaiting Review" tone="amber" />
                      )}
                      {app.status === "under_review" && (
                        <StatusPill label="Under Admin Review" tone="amber" />
                      )}
                      {app.status === "rejected" && (
                        <StatusPill label="Not Approved" tone="red" />
                      )}
                      {app.status === "cancelled" && (
                        <StatusPill label="Cancelled" tone="neutral" />
                      )}
                    </div>
                    <p className="text-xs sm:text-sm font-semibold text-[#1B1C1C]">
                      {app.product_name} · Total {formatNaira(app.total_plan_amount)} (
                      {app.deposit_percent}% deposit ·{" "}
                      {formatBuySmallFrequencyLabel(app.repayment_frequency)})
                    </p>
                    {app.status === "rejected" && app.rejection_reason && (
                      <p className="text-xs text-[#B3261E]">
                        Reviewer feedback: {app.rejection_reason}
                      </p>
                    )}
                    <p className="text-[11px] text-[#6B7280]">
                      Submitted {formatShortDate(app.created_at)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Recent Buy Small Notifications */}
        {data.notifications.length > 0 && (
          <div className="space-y-3 pt-2 border-t border-[#EBEBEB]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#47701E]" />
                <h3 className="font-heading font-bold text-sm text-black">
                  Buy Small Updates ({unreadNotifications.length} unread)
                </h3>
              </div>
            </div>
            <div className="space-y-2">
              {data.notifications.slice(0, 6).map((n) => (
                <div
                  key={n.id}
                  className={`rounded-[12px] border p-3.5 flex items-start justify-between gap-3 text-xs ${
                    n.read_at
                      ? "bg-white border-[#E5E7EB]"
                      : "bg-[#F4F9EC] border-[#C3E49E]"
                  }`}
                >
                  <div className="space-y-0.5">
                    <p className="font-heading font-bold text-black">{n.title}</p>
                    <p className="text-[#333333]">{n.message}</p>
                    <p className="text-[11px] text-[#6B7280]">
                      {formatShortDate(n.created_at)}
                    </p>
                  </div>
                  {!n.read_at && (
                    <button
                      type="button"
                      onClick={() => handleMarkNotificationRead(n.id)}
                      className="text-[11px] font-semibold text-[#3F6B1A] hover:underline shrink-0 cursor-pointer"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
