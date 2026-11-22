import { createClient } from "@/lib/supabase/server";
import type { BuySmallFrequency, BuySmallPolicyConfig } from "./types";

export const DEFAULT_BUY_SMALL_POLICY_CONFIG: BuySmallPolicyConfig = {
  id: "default",
  deposit_options: [30, 40, 50],
  repayment_frequencies: ["weekly", "biweekly", "monthly"],
  prototype_installment_counts: {
    weekly: 26,
    biweekly: 13,
    monthly: 6,
  },
  overdue_policy_approved: false,
  grace_period_days: null,
  late_fee_percent: null,
  early_repayment_approved: false,
  cancellation_policy_approved: false,
  refund_policy_approved: false,
  ownership_transfer_policy_approved: false,
  reminder_policy_approved: false,
  is_production_approved: false,
  updated_at: "2026-11-22T00:00:00.000Z",
};

function normalizeFrequencyList(raw: unknown): BuySmallFrequency[] {
  const valid: BuySmallFrequency[] = ["weekly", "biweekly", "monthly"];
  if (!Array.isArray(raw)) return valid;
  const filtered = raw.filter((v): v is BuySmallFrequency =>
    valid.includes(String(v) as BuySmallFrequency)
  );
  return filtered.length > 0 ? filtered : valid;
}

export async function getBuySmallPolicyConfig(): Promise<BuySmallPolicyConfig> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("buy_small_policy_config")
      .select("*")
      .eq("id", "default")
      .maybeSingle();

    if (error || !data) {
      return DEFAULT_BUY_SMALL_POLICY_CONFIG;
    }

    const counts =
      data.prototype_installment_counts &&
      typeof data.prototype_installment_counts === "object"
        ? (data.prototype_installment_counts as Record<string, unknown>)
        : {};

    return {
      id: String(data.id || "default"),
      deposit_options: Array.isArray(data.deposit_options)
        ? data.deposit_options
            .map((n: unknown) => Number(n))
            .filter((n: number) => Number.isFinite(n) && n > 0 && n < 100)
        : DEFAULT_BUY_SMALL_POLICY_CONFIG.deposit_options,
      repayment_frequencies: normalizeFrequencyList(data.repayment_frequencies),
      prototype_installment_counts: {
        weekly:
          Number(counts.weekly) > 0
            ? Number(counts.weekly)
            : DEFAULT_BUY_SMALL_POLICY_CONFIG.prototype_installment_counts.weekly,
        biweekly:
          Number(counts.biweekly) > 0
            ? Number(counts.biweekly)
            : DEFAULT_BUY_SMALL_POLICY_CONFIG.prototype_installment_counts.biweekly,
        monthly:
          Number(counts.monthly) > 0
            ? Number(counts.monthly)
            : DEFAULT_BUY_SMALL_POLICY_CONFIG.prototype_installment_counts.monthly,
      },
      overdue_policy_approved: Boolean(data.overdue_policy_approved),
      grace_period_days:
        data.grace_period_days != null ? Number(data.grace_period_days) : null,
      late_fee_percent:
        data.late_fee_percent != null ? Number(data.late_fee_percent) : null,
      early_repayment_approved: Boolean(data.early_repayment_approved),
      cancellation_policy_approved: Boolean(data.cancellation_policy_approved),
      refund_policy_approved: Boolean(data.refund_policy_approved),
      ownership_transfer_policy_approved: Boolean(
        data.ownership_transfer_policy_approved
      ),
      reminder_policy_approved: Boolean(data.reminder_policy_approved),
      is_production_approved: Boolean(data.is_production_approved),
      updated_at: String(
        data.updated_at || DEFAULT_BUY_SMALL_POLICY_CONFIG.updated_at
      ),
    };
  } catch {
    return DEFAULT_BUY_SMALL_POLICY_CONFIG;
  }
}
