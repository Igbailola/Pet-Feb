import type {
  BuySmallFrequency,
  BuySmallInstallmentRecord,
  BuySmallPaymentRecord,
} from "./types";

export interface PlanCalculationInput {
  productPrice: number;
  installationIncluded: boolean;
  installationFee: number;
  depositPercent: number;
  frequency: BuySmallFrequency;
  installmentCount: number;
}

export interface PlanCalculationResult {
  totalPlanAmount: number;
  depositAmount: number;
  financedBalance: number;
  installmentAmount: number;
}

export interface ScheduledInstallmentDraft {
  agreement_id: string;
  user_id: string;
  installment_number: number;
  due_date: string;
  expected_amount: number;
  paid_amount: number;
  status: "scheduled";
}

export type UpcomingDueBucket =
  | "due_today"
  | "due_this_week"
  | "upcoming"
  | "past_due_unapproved"
  | "overdue";

/** Round to 2 decimal places in NGN kobo precision. */
export function roundNaira(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Pure Buy Small calculation using explicit configured parameters.
 * Never invents fees, interest, or unauthorized commercial rules.
 */
export function calculateBuySmallPlan(
  input: PlanCalculationInput
): PlanCalculationResult {
  const safePrice = Math.max(0, roundNaira(input.productPrice));
  const safeInstallFee = input.installationIncluded
    ? Math.max(0, roundNaira(input.installationFee))
    : 0;
  const totalPlanAmount = roundNaira(safePrice + safeInstallFee);
  const depositAmount = roundNaira((totalPlanAmount * input.depositPercent) / 100);
  const financedBalance = roundNaira(totalPlanAmount - depositAmount);
  const count = Math.max(1, Math.floor(input.installmentCount));
  const installmentAmount = roundNaira(financedBalance / count);

  return {
    totalPlanAmount,
    depositAmount,
    financedBalance,
    installmentAmount,
  };
}

/** Format YYYY-MM-DD in UTC date arithmetic without timezone drift. */
export function toIsoDateString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Add calendar period for weekly (+7d), biweekly (+14d), or monthly (+1 month). */
export function addSchedulePeriod(
  startDate: Date,
  frequency: BuySmallFrequency,
  periodIndex: number
): string {
  const d = new Date(
    Date.UTC(
      startDate.getUTCFullYear(),
      startDate.getUTCMonth(),
      startDate.getUTCDate()
    )
  );
  if (frequency === "weekly") {
    d.setUTCDate(d.getUTCDate() + 7 * periodIndex);
  } else if (frequency === "biweekly") {
    d.setUTCDate(d.getUTCDate() + 14 * periodIndex);
  } else {
    const targetMonth = d.getUTCMonth() + periodIndex;
    const origDay = d.getUTCDate();
    d.setUTCMonth(targetMonth, 1);
    const lastDayInMonth = new Date(
      Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)
    ).getUTCDate();
    d.setUTCDate(Math.min(origDay, lastDayInMonth));
  }
  return toIsoDateString(d);
}

/**
 * Generates installments 1..N whose sum equals financedBalance exactly
 * (the final installment absorbs any rounding remainder).
 */
export function generateInstallmentSchedule({
  agreementId,
  userId,
  financedBalance,
  installmentCount,
  frequency,
  activationDate,
}: {
  agreementId: string;
  userId: string;
  financedBalance: number;
  installmentCount: number;
  frequency: BuySmallFrequency;
  activationDate: Date;
}): ScheduledInstallmentDraft[] {
  const count = Math.max(1, Math.floor(installmentCount));
  const totalCents = Math.round(roundNaira(financedBalance) * 100);
  const baseCents = Math.floor(totalCents / count);
  const remainderCents = totalCents - baseCents * count;

  const schedule: ScheduledInstallmentDraft[] = [];
  for (let i = 1; i <= count; i++) {
    const cents = i === count ? baseCents + remainderCents : baseCents;
    schedule.push({
      agreement_id: agreementId,
      user_id: userId,
      installment_number: i,
      due_date: addSchedulePeriod(activationDate, frequency, i),
      expected_amount: roundNaira(cents / 100),
      paid_amount: 0,
      status: "scheduled",
    });
  }
  return schedule;
}

/**
 * Recalculates an agreement's paid amount, remaining balance, next due date,
 * and completion state strictly from server-verified successful payments.
 */
export function recalculateAgreementLedger({
  totalPlanAmount,
  payments,
  installments,
}: {
  totalPlanAmount: number;
  payments: Pick<BuySmallPaymentRecord, "amount" | "status">[];
  installments: Pick<
    BuySmallInstallmentRecord,
    "installment_number" | "due_date" | "status"
  >[];
}): {
  amountPaid: number;
  outstandingBalance: number;
  progressPercent: number;
  remainingInstallments: number;
  nextPaymentDate: string | null;
  expectedCompletionDate: string | null;
  isCompleted: boolean;
} {
  const verifiedSum = payments
    .filter((p) => p.status === "successful")
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);

  const amountPaid = roundNaira(Math.min(verifiedSum, totalPlanAmount));
  const outstandingBalance = roundNaira(Math.max(0, totalPlanAmount - amountPaid));
  const progressPercent =
    totalPlanAmount > 0
      ? Math.min(100, Math.round((amountPaid / totalPlanAmount) * 100))
      : 0;

  const sorted = [...installments].sort(
    (a, b) => a.installment_number - b.installment_number
  );
  const unpaid = sorted.filter((inst) => inst.status !== "paid");
  const nextPaymentDate = unpaid[0]?.due_date ?? null;
  const expectedCompletionDate = sorted[sorted.length - 1]?.due_date ?? null;
  const isCompleted =
    outstandingBalance === 0 &&
    sorted.length > 0 &&
    unpaid.length === 0;

  return {
    amountPaid,
    outstandingBalance,
    progressPercent,
    remainingInstallments: unpaid.length,
    nextPaymentDate,
    expectedCompletionDate,
    isCompleted,
  };
}

/**
 * Classifies an installment due date without inventing overdue/grace rules
 * when `overduePolicyApproved` is false.
 */
export function classifyUpcomingDueDate(
  dueDateStr: string,
  nowDate: Date = new Date(),
  overduePolicyApproved = false
): UpcomingDueBucket {
  const todayStr = toIsoDateString(nowDate);
  const weekAhead = new Date(
    Date.UTC(
      nowDate.getUTCFullYear(),
      nowDate.getUTCMonth(),
      nowDate.getUTCDate() + 7
    )
  );
  const weekAheadStr = toIsoDateString(weekAhead);

  if (dueDateStr < todayStr) {
    return overduePolicyApproved ? "overdue" : "past_due_unapproved";
  }
  if (dueDateStr === todayStr) {
    return "due_today";
  }
  if (dueDateStr <= weekAheadStr) {
    return "due_this_week";
  }
  return "upcoming";
}
