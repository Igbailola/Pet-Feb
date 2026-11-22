import { createAdminClient } from "@/lib/supabase/admin";
import { hasPermission, type StaffPermission } from "@/lib/rbac";
import {
  classifyUpcomingDueDate,
  type UpcomingDueBucket,
} from "@/services/buy-small/calculations";
import {
  DEFAULT_BUY_SMALL_POLICY_CONFIG,
  getBuySmallPolicyConfig,
} from "@/services/buy-small/policy";
import {
  isBuySmallSchemaPendingError,
  type BuySmallAgreementRecord,
  type BuySmallApplicationRecord,
  type BuySmallEventRecord,
  type BuySmallInstallmentRecord,
  type BuySmallPaymentRecord,
  type BuySmallPolicyConfig,
} from "@/services/buy-small/types";

export interface AdminApplicationWithCustomer extends BuySmallApplicationRecord {
  customerName: string;
  customerEmail: string;
  customerPhone: string | null;
  customerKycStatus: string;
}

export interface AdminAgreementWithCustomer extends BuySmallAgreementRecord {
  customerName: string;
  customerEmail: string;
  customerPhone: string | null;
  customerKycStatus: string;
  progressPercent: number;
  remainingInstallments: number;
  totalInstallmentsCount: number;
}

export interface AdminUpcomingInstallmentItem extends BuySmallInstallmentRecord {
  agreementRef: string;
  productName: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string | null;
  outstandingBalance: number;
  dueBucket: UpcomingDueBucket;
}

export interface AdminBuySmallOverviewStats {
  schemaPending: boolean;
  policy: BuySmallPolicyConfig;
  totalApplications: number;
  awaitingReview: number;
  approvedAwaitingInitialPayment: number;
  activeCustomers: number;
  stillRepayingCustomers: number;
  completedPlans: number;
  totalConfirmedPaymentsReceived: number;
  totalOutstandingBalanceActive: number;
  upcomingPaymentsCount: number;
}

export interface AdminBuySmallCustomerDetail {
  schemaPending: boolean;
  policy: BuySmallPolicyConfig;
  agreement: AdminAgreementWithCustomer | null;
  application: BuySmallApplicationRecord | null;
  installments: BuySmallInstallmentRecord[];
  payments: Array<BuySmallPaymentRecord & { installmentNumber: number | null }>;
  events: BuySmallEventRecord[];
}

export async function getBuySmallOverviewData(
  userPermissions: readonly StaffPermission[]
): Promise<AdminBuySmallOverviewStats> {
  const policy = await getBuySmallPolicyConfig();
  const baseEmpty: AdminBuySmallOverviewStats = {
    schemaPending: false,
    policy,
    totalApplications: 0,
    awaitingReview: 0,
    approvedAwaitingInitialPayment: 0,
    activeCustomers: 0,
    stillRepayingCustomers: 0,
    completedPlans: 0,
    totalConfirmedPaymentsReceived: 0,
    totalOutstandingBalanceActive: 0,
    upcomingPaymentsCount: 0,
  };

  if (
    !hasPermission(userPermissions, "buy_small.view") &&
    !hasPermission(userPermissions, "buy_small.reports.view")
  ) {
    return baseEmpty;
  }

  try {
    const adminClient = createAdminClient();
    const canViewPayments = hasPermission(userPermissions, "buy_small.payments.view");

    const [appsRes, agrRes, instRes, payRes] = await Promise.all([
      adminClient.from("buy_small_applications").select("id, status"),
      adminClient
        .from("buy_small_agreements")
        .select("id, status, outstanding_balance, amount_paid"),
      adminClient
        .from("buy_small_installments")
        .select("id, status, due_date, buy_small_agreements!inner(status)"),
      canViewPayments
        ? adminClient
            .from("buy_small_payments")
            .select("id, amount, status")
            .eq("status", "successful")
        : Promise.resolve({ data: [], error: null }),
    ]);

    const firstErr = appsRes.error || agrRes.error || instRes.error || payRes.error;
    if (firstErr) {
      if (isBuySmallSchemaPendingError(firstErr)) {
        return { ...baseEmpty, schemaPending: true };
      }
      throw new Error(firstErr.message);
    }

    const apps = appsRes.data ?? [];
    const agrs = agrRes.data ?? [];
    const insts = instRes.data ?? [];
    const pays = payRes.data ?? [];

    const awaitingReview = apps.filter(
      (a) => a.status === "submitted" || a.status === "under_review"
    ).length;
    const approvedAwaitingInitialPayment = agrs.filter(
      (a) => a.status === "awaiting_initial_payment"
    ).length;
    const activeAgreements = agrs.filter((a) => a.status === "active");
    const stillRepaying = activeAgreements.filter(
      (a) => Number(a.outstanding_balance || 0) > 0
    );
    const completedPlans = agrs.filter((a) => a.status === "completed").length;

    const totalConfirmedPaymentsReceived = pays.reduce(
      (sum, p) => sum + Number(p.amount || 0),
      0
    );
    const totalOutstandingBalanceActive = activeAgreements.reduce(
      (sum, a) => sum + Number(a.outstanding_balance || 0),
      0
    );

    const upcomingPaymentsCount = insts.filter((i) => {
      const agrRel = Array.isArray(i.buy_small_agreements)
        ? i.buy_small_agreements[0]
        : i.buy_small_agreements;
      return agrRel?.status === "active" && i.status !== "paid";
    }).length;

    return {
      schemaPending: false,
      policy,
      totalApplications: apps.length,
      awaitingReview,
      approvedAwaitingInitialPayment,
      activeCustomers: activeAgreements.length,
      stillRepayingCustomers: stillRepaying.length,
      completedPlans,
      totalConfirmedPaymentsReceived,
      totalOutstandingBalanceActive,
      upcomingPaymentsCount,
    };
  } catch (err) {
    if (isBuySmallSchemaPendingError(err)) {
      return {
        ...baseEmpty,
        policy: DEFAULT_BUY_SMALL_POLICY_CONFIG,
        schemaPending: true,
      };
    }
    throw err;
  }
}

export async function getAdminBuySmallApplications(): Promise<{
  schemaPending: boolean;
  applications: AdminApplicationWithCustomer[];
}> {
  try {
    const adminClient = createAdminClient();
    const { data, error } = await adminClient
      .from("buy_small_applications")
      .select(
        "*, profiles:user_id (id, full_name, email, phone, verification_status)"
      )
      .order("created_at", { ascending: false });

    if (error) {
      if (isBuySmallSchemaPendingError(error)) {
        return { schemaPending: true, applications: [] };
      }
      throw new Error(error.message);
    }

    const applications: AdminApplicationWithCustomer[] = (data ?? []).map((row) => {
      const prof = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
      return {
        ...(row as BuySmallApplicationRecord),
        product_price: Number(row.product_price),
        installation_fee: Number(row.installation_fee),
        total_plan_amount: Number(row.total_plan_amount),
        deposit_amount: Number(row.deposit_amount),
        financed_balance: Number(row.financed_balance),
        installment_amount: Number(row.installment_amount),
        customerName: String(prof?.full_name || prof?.email || "Customer"),
        customerEmail: String(prof?.email || ""),
        customerPhone: prof?.phone ? String(prof.phone) : null,
        customerKycStatus: String(prof?.verification_status || "not_started"),
      };
    });

    return { schemaPending: false, applications };
  } catch (err) {
    if (isBuySmallSchemaPendingError(err)) {
      return { schemaPending: true, applications: [] };
    }
    throw err;
  }
}

export async function getAdminBuySmallAgreements(
  filter: "active" | "repaying" | "completed" | "all"
): Promise<{
  schemaPending: boolean;
  agreements: AdminAgreementWithCustomer[];
}> {
  try {
    const adminClient = createAdminClient();
    let query = adminClient
      .from("buy_small_agreements")
      .select(
        "*, profiles:user_id (id, full_name, email, phone, verification_status), buy_small_installments (id, status)"
      )
      .order("activated_at", { ascending: false, nullsFirst: false });

    if (filter === "active" || filter === "repaying") {
      query = query.eq("status", "active");
    } else if (filter === "completed") {
      query = query.eq("status", "completed");
    }

    const { data, error } = await query;
    if (error) {
      if (isBuySmallSchemaPendingError(error)) {
        return { schemaPending: true, agreements: [] };
      }
      throw new Error(error.message);
    }

    let mapped: AdminAgreementWithCustomer[] = (data ?? []).map((row) => {
      const prof = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
      const insts = Array.isArray(row.buy_small_installments)
        ? (row.buy_small_installments as Array<{ id: string; status: string }>)
        : [];
      const total = Number(row.total_plan_amount);
      const paid = Number(row.amount_paid);
      const progressPercent =
        total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 0;

      return {
        ...(row as BuySmallAgreementRecord),
        total_plan_amount: total,
        deposit_amount: Number(row.deposit_amount),
        financed_amount: Number(row.financed_amount),
        amount_paid: paid,
        outstanding_balance: Number(row.outstanding_balance),
        installment_amount: Number(row.installment_amount),
        customerName: String(prof?.full_name || prof?.email || "Customer"),
        customerEmail: String(prof?.email || ""),
        customerPhone: prof?.phone ? String(prof.phone) : null,
        customerKycStatus: String(prof?.verification_status || "not_started"),
        progressPercent,
        remainingInstallments: insts.filter((i) => i.status !== "paid").length,
        totalInstallmentsCount: insts.length,
      };
    });

    if (filter === "repaying") {
      mapped = mapped.filter((a) => a.outstanding_balance > 0);
    }

    return { schemaPending: false, agreements: mapped };
  } catch (err) {
    if (isBuySmallSchemaPendingError(err)) {
      return { schemaPending: true, agreements: [] };
    }
    throw err;
  }
}

export async function getAdminBuySmallUpcomingPayments(): Promise<{
  schemaPending: boolean;
  policy: BuySmallPolicyConfig;
  items: AdminUpcomingInstallmentItem[];
}> {
  const policy = await getBuySmallPolicyConfig();
  try {
    const adminClient = createAdminClient();
    const { data, error } = await adminClient
      .from("buy_small_installments")
      .select(
        "*, buy_small_agreements!inner (id, agreement_ref, product_name, outstanding_balance, status), profiles:user_id (id, full_name, email, phone)"
      )
      .neq("status", "paid")
      .eq("buy_small_agreements.status", "active")
      .order("due_date", { ascending: true });

    if (error) {
      if (isBuySmallSchemaPendingError(error)) {
        return { schemaPending: true, policy, items: [] };
      }
      throw new Error(error.message);
    }

    const now = new Date();
    const items: AdminUpcomingInstallmentItem[] = (data ?? []).map((row) => {
      const agr = Array.isArray(row.buy_small_agreements)
        ? row.buy_small_agreements[0]
        : row.buy_small_agreements;
      const prof = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
      return {
        ...(row as BuySmallInstallmentRecord),
        expected_amount: Number(row.expected_amount),
        paid_amount: Number(row.paid_amount),
        agreementRef: String(agr?.agreement_ref || ""),
        productName: String(agr?.product_name || ""),
        outstandingBalance: Number(agr?.outstanding_balance || 0),
        customerName: String(prof?.full_name || prof?.email || "Customer"),
        customerEmail: String(prof?.email || ""),
        customerPhone: prof?.phone ? String(prof.phone) : null,
        dueBucket: classifyUpcomingDueDate(
          String(row.due_date),
          now,
          policy.overdue_policy_approved
        ),
      };
    });

    return { schemaPending: false, policy, items };
  } catch (err) {
    if (isBuySmallSchemaPendingError(err)) {
      return { schemaPending: true, policy, items: [] };
    }
    throw err;
  }
}

export async function getAdminBuySmallCustomerDetail(
  agreementId: string,
  userPermissions: readonly StaffPermission[]
): Promise<AdminBuySmallCustomerDetail> {
  const policy = await getBuySmallPolicyConfig();
  const empty: AdminBuySmallCustomerDetail = {
    schemaPending: false,
    policy,
    agreement: null,
    application: null,
    installments: [],
    payments: [],
    events: [],
  };

  try {
    const adminClient = createAdminClient();
    const { data: agrRow, error: agrErr } = await adminClient
      .from("buy_small_agreements")
      .select("*, profiles:user_id (id, full_name, email, phone, verification_status)")
      .eq("id", agreementId)
      .maybeSingle();

    if (agrErr) {
      if (isBuySmallSchemaPendingError(agrErr)) {
        return { ...empty, schemaPending: true };
      }
      throw new Error(agrErr.message);
    }

    if (!agrRow) return empty;

    const canViewPayments = hasPermission(userPermissions, "buy_small.payments.view");

    const [appRes, instRes, payRes, evtRes] = await Promise.all([
      adminClient
        .from("buy_small_applications")
        .select("*")
        .eq("id", agrRow.application_id)
        .maybeSingle(),
      adminClient
        .from("buy_small_installments")
        .select("*")
        .eq("agreement_id", agrRow.id)
        .order("installment_number", { ascending: true }),
      canViewPayments
        ? adminClient
            .from("buy_small_payments")
            .select("*")
            .eq("agreement_id", agrRow.id)
            .order("created_at", { ascending: false })
        : Promise.resolve({ data: [], error: null }),
      adminClient
        .from("buy_small_events")
        .select("*")
        .eq("agreement_id", agrRow.id)
        .order("created_at", { ascending: false }),
    ]);

    const prof = Array.isArray(agrRow.profiles) ? agrRow.profiles[0] : agrRow.profiles;
    const installments = ((instRes.data as BuySmallInstallmentRecord[]) ?? []).map((i) => ({
      ...i,
      expected_amount: Number(i.expected_amount),
      paid_amount: Number(i.paid_amount),
    }));
    const instNumById = new Map(installments.map((i) => [i.id, i.installment_number]));

    const total = Number(agrRow.total_plan_amount);
    const paid = Number(agrRow.amount_paid);
    const progressPercent =
      total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 0;

    return {
      schemaPending: false,
      policy,
      agreement: {
        ...(agrRow as BuySmallAgreementRecord),
        total_plan_amount: total,
        deposit_amount: Number(agrRow.deposit_amount),
        financed_amount: Number(agrRow.financed_amount),
        amount_paid: paid,
        outstanding_balance: Number(agrRow.outstanding_balance),
        installment_amount: Number(agrRow.installment_amount),
        customerName: String(prof?.full_name || prof?.email || "Customer"),
        customerEmail: String(prof?.email || ""),
        customerPhone: prof?.phone ? String(prof.phone) : null,
        customerKycStatus: String(prof?.verification_status || "not_started"),
        progressPercent,
        remainingInstallments: installments.filter((i) => i.status !== "paid").length,
        totalInstallmentsCount: installments.length,
      },
      application: (appRes.data as BuySmallApplicationRecord | null) ?? null,
      installments,
      payments: ((payRes.data as BuySmallPaymentRecord[]) ?? []).map((p) => ({
        ...p,
        amount: Number(p.amount),
        remaining_balance_after:
          p.remaining_balance_after != null ? Number(p.remaining_balance_after) : null,
        installmentNumber: p.installment_id ? instNumById.get(p.installment_id) ?? null : null,
      })),
      events: (evtRes.data as BuySmallEventRecord[]) ?? [],
    };
  } catch (err) {
    if (isBuySmallSchemaPendingError(err)) {
      return { ...empty, schemaPending: true };
    }
    throw err;
  }
}
