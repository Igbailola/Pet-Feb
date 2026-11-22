export type BuySmallFrequency = "weekly" | "biweekly" | "monthly";

export type BuySmallApplicationStatus =
  | "submitted"
  | "under_review"
  | "approved"
  | "rejected"
  | "cancelled";

export type BuySmallAgreementStatus =
  | "awaiting_initial_payment"
  | "active"
  | "completed"
  | "cancelled";

export type BuySmallInstallmentStatus =
  | "scheduled"
  | "pending_payment"
  | "paid"
  | "payment_failed";

export type BuySmallPaymentStatus = "pending" | "successful" | "failed";

export type BuySmallPaymentType = "initial_deposit" | "installment";

export type EmailDeliveryStatus =
  | "not_configured"
  | "sent"
  | "failed"
  | "skipped";

export interface BuySmallPolicyConfig {
  id: string;
  deposit_options: number[];
  repayment_frequencies: BuySmallFrequency[];
  prototype_installment_counts: Record<BuySmallFrequency, number>;
  overdue_policy_approved: boolean;
  grace_period_days: number | null;
  late_fee_percent: number | null;
  early_repayment_approved: boolean;
  cancellation_policy_approved: boolean;
  refund_policy_approved: boolean;
  ownership_transfer_policy_approved: boolean;
  reminder_policy_approved: boolean;
  is_production_approved: boolean;
  updated_at: string;
}

export interface BuySmallApplicationRecord {
  id: string;
  application_ref: string;
  user_id: string;
  product_id: string | null;
  product_name: string;
  product_price: number;
  installation_included: boolean;
  installation_fee: number;
  total_plan_amount: number;
  deposit_percent: number;
  deposit_amount: number;
  financed_balance: number;
  repayment_frequency: BuySmallFrequency;
  installment_count: number;
  installment_amount: number;
  installation_address: string;
  installation_state: string;
  customer_notes: string | null;
  terms_accepted_at: string;
  status: BuySmallApplicationStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  approved_by: string | null;
  approved_at: string | null;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface BuySmallAgreementRecord {
  id: string;
  agreement_ref: string;
  application_id: string;
  user_id: string;
  product_id: string | null;
  product_name: string;
  total_plan_amount: number;
  deposit_percent: number;
  deposit_amount: number;
  financed_amount: number;
  amount_paid: number;
  outstanding_balance: number;
  repayment_frequency: BuySmallFrequency;
  installment_count: number;
  installment_amount: number;
  kyc_submission_id: string | null;
  terms_accepted_at: string;
  approved_by: string;
  approved_at: string;
  activated_at: string | null;
  initial_payment_verified_at: string | null;
  next_payment_date: string | null;
  expected_completion_date: string | null;
  completed_at: string | null;
  status: BuySmallAgreementStatus;
  created_at: string;
  updated_at: string;
}

export interface BuySmallInstallmentRecord {
  id: string;
  agreement_id: string;
  user_id: string;
  installment_number: number;
  due_date: string;
  expected_amount: number;
  paid_amount: number;
  status: BuySmallInstallmentStatus;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface BuySmallPaymentRecord {
  id: string;
  payment_reference: string;
  agreement_id: string;
  installment_id: string | null;
  user_id: string;
  payment_type: BuySmallPaymentType;
  amount: number;
  currency: string;
  provider: string;
  provider_transaction_id: string | null;
  payment_method: string | null;
  status: BuySmallPaymentStatus;
  failure_reason: string | null;
  remaining_balance_after: number | null;
  verified_at: string | null;
  verification_source: string | null;
  provider_payload: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface BuySmallEventRecord {
  id: string;
  application_id: string | null;
  agreement_id: string | null;
  payment_id: string | null;
  user_id: string;
  actor_id: string | null;
  event_type: string;
  summary: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface BuySmallNotificationRecord {
  id: string;
  user_id: string;
  application_id: string | null;
  agreement_id: string | null;
  payment_id: string | null;
  event_type: string;
  title: string;
  message: string;
  email_status: EmailDeliveryStatus;
  email_provider_id: string | null;
  email_error: string | null;
  read_at: string | null;
  created_at: string;
}

export interface CustomerBuySmallDashboardData {
  schemaPending: boolean;
  policy: BuySmallPolicyConfig;
  applications: BuySmallApplicationRecord[];
  agreements: BuySmallAgreementRecord[];
  installments: BuySmallInstallmentRecord[];
  payments: BuySmallPaymentRecord[];
  notifications: BuySmallNotificationRecord[];
}

export function isBuySmallSchemaPendingError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const anyErr = err as { code?: string; message?: string };
  const code = String(anyErr.code || "");
  const msg = String(anyErr.message || "").toLowerCase();
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    code === "42883" ||
    code === "PGRST202" ||
    msg.includes("does not exist") ||
    msg.includes("could not find the table") ||
    msg.includes("schema cache")
  );
}

export function formatBuySmallFrequencyLabel(freq: BuySmallFrequency): string {
  switch (freq) {
    case "weekly":
      return "Weekly";
    case "biweekly":
      return "Bi-Weekly";
    case "monthly":
      return "Monthly";
  }
}
