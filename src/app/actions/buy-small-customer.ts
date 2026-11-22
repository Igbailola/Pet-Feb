"use server";

import crypto from "node:crypto";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  requireKycApprovedCustomer,
  requireVerifiedCustomer,
  type CustomerProfile,
} from "@/lib/customer-session";
import { allowDemoFallback, isSupabaseConfigured } from "@/lib/public-data";
import { DEFAULT_PRODUCTS } from "@/lib/products-store";
import { formatNaira } from "@/lib/public-types";
import {
  calculateBuySmallPlan,
  roundNaira,
} from "@/services/buy-small/calculations";
import { getBuySmallPolicyConfig } from "@/services/buy-small/policy";
import { dispatchBuySmallNotification } from "@/services/buy-small/notifications";
import {
  isPaystackConfigured,
  initializePaystackTransaction,
} from "@/services/paystack";
import {
  isBuySmallSchemaPendingError,
  type BuySmallAgreementRecord,
  type BuySmallApplicationRecord,
  type BuySmallInstallmentRecord,
  type BuySmallNotificationRecord,
  type BuySmallPaymentRecord,
  type CustomerBuySmallDashboardData,
} from "@/services/buy-small/types";

const STANDARD_INSTALLATION_FEE_NGN = 120000;

const submitApplicationSchema = z.object({
  productIdOrSlug: z.string().trim().min(1, "Please select a solar product."),
  depositPercent: z.coerce.number().int().min(1).max(99),
  frequency: z.enum(["weekly", "biweekly", "monthly"]),
  installationIncluded: z.boolean(),
  installationAddress: z
    .string()
    .trim()
    .min(5, "Please enter a valid installation site address."),
  installationState: z
    .string()
    .trim()
    .min(2, "Please select an installation state."),
  customerNotes: z.string().trim().max(1000).optional(),
  termsAccepted: z.literal(true, {
    message: "You must accept the Buy Small application terms to proceed.",
  }),
});

export interface SubmitBuySmallApplicationResult {
  success?: boolean;
  error?: string;
  applicationRef?: string;
  applicationId?: string;
}

export async function submitBuySmallApplicationAction(
  input: z.input<typeof submitApplicationSchema>
): Promise<SubmitBuySmallApplicationResult> {
  let customer: CustomerProfile;
  try {
    customer = await requireKycApprovedCustomer();
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Identity verification (KYC) approval is required before submitting a Buy Small application.";
    return { error: message };
  }

  const parsed = submitApplicationSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Invalid application input." };
  }

  if (!isSupabaseConfigured()) {
    return {
      error: "Supabase is not configured. Buy Small applications require database connectivity.",
    };
  }

  const data = parsed.data;
  const policy = await getBuySmallPolicyConfig();

  if (!policy.deposit_options.includes(data.depositPercent)) {
    return {
      error: `Selected deposit option (${data.depositPercent}%) is not enabled. Allowed options: ${policy.deposit_options.join("%, ")}%.`,
    };
  }

  if (!policy.repayment_frequencies.includes(data.frequency)) {
    return { error: "Selected repayment frequency is not currently enabled." };
  }

  const supabase = await createClient();
  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      data.productIdOrSlug
    );

  let resolvedProductId: string | null = null;
  let resolvedProductName = "";
  let resolvedProductPrice = 0;

  const query = supabase
    .from("products")
    .select("id, slug, name, price, status, in_stock")
    .eq("status", "published");

  const { data: dbProduct } = await (isUuid
    ? query.eq("id", data.productIdOrSlug).maybeSingle()
    : query.eq("slug", data.productIdOrSlug).maybeSingle());

  if (dbProduct) {
    if (dbProduct.in_stock === false) {
      return { error: "Selected solar product is currently out of stock." };
    }
    resolvedProductId = String(dbProduct.id);
    resolvedProductName = String(dbProduct.name);
    resolvedProductPrice = Number(dbProduct.price);
  } else if (allowDemoFallback()) {
    const fallbackProd = DEFAULT_PRODUCTS.find(
      (p) => p.id === data.productIdOrSlug || p.slug === data.productIdOrSlug
    );
    if (fallbackProd) {
      resolvedProductName = fallbackProd.name;
      resolvedProductPrice = Number(fallbackProd.price);
    }
  }

  if (!resolvedProductName || resolvedProductPrice <= 0) {
    return { error: "Selected published product was not found." };
  }

  const installmentCount =
    policy.prototype_installment_counts[data.frequency] ||
    (data.frequency === "weekly" ? 26 : data.frequency === "biweekly" ? 13 : 6);

  const installationFee = data.installationIncluded
    ? STANDARD_INSTALLATION_FEE_NGN
    : 0;

  const planMath = calculateBuySmallPlan({
    productPrice: resolvedProductPrice,
    installationIncluded: data.installationIncluded,
    installationFee,
    depositPercent: data.depositPercent,
    frequency: data.frequency,
    installmentCount,
  });

  const applicationRef = `PET-BSA-2026-${crypto
    .randomBytes(3)
    .toString("hex")
    .toUpperCase()}`;

  const { data: inserted, error: insertErr } = await supabase
    .from("buy_small_applications")
    .insert({
      application_ref: applicationRef,
      user_id: customer.id,
      product_id: resolvedProductId,
      product_name: resolvedProductName,
      product_price: resolvedProductPrice,
      installation_included: data.installationIncluded,
      installation_fee: installationFee,
      total_plan_amount: planMath.totalPlanAmount,
      deposit_percent: data.depositPercent,
      deposit_amount: planMath.depositAmount,
      financed_balance: planMath.financedBalance,
      repayment_frequency: data.frequency,
      installment_count: installmentCount,
      installment_amount: planMath.installmentAmount,
      installation_address: data.installationAddress,
      installation_state: data.installationState,
      customer_notes: data.customerNotes || null,
      status: "submitted",
    })
    .select("id, application_ref")
    .single();

  if (insertErr) {
    if (isBuySmallSchemaPendingError(insertErr)) {
      return {
        error:
          "Buy Small database tables are pending migration approval. Contact an administrator to apply the Buy Small migration.",
      };
    }
    return { error: insertErr.message };
  }

  try {
    const adminClient = createAdminClient();
    await adminClient.from("buy_small_events").insert({
      application_id: inserted.id,
      user_id: customer.id,
      actor_id: customer.id,
      event_type: "application_submitted",
      summary: `Customer submitted Buy Small application ${applicationRef} for ${resolvedProductName} (${formatNaira(planMath.totalPlanAmount)}).`,
      metadata: {
        depositPercent: data.depositPercent,
        frequency: data.frequency,
        installmentCount,
      },
    });

    await dispatchBuySmallNotification(
      {
        userId: customer.id,
        applicationId: inserted.id,
        eventType: "application_submitted",
        title: "Buy Small Application Received",
        message: `Your Buy Small application (${applicationRef}) for ${resolvedProductName} has been submitted and is awaiting administrator review.`,
      },
      adminClient
    );
  } catch (err) {
    console.error("Post-submit Buy Small event/notification error:", err);
  }

  revalidatePath("/account");
  revalidatePath("/buy-small");
  revalidatePath("/admin/buy-small");
  revalidatePath("/admin/buy-small/applications");

  return {
    success: true,
    applicationId: inserted.id,
    applicationRef: inserted.application_ref,
  };
}

export async function getCustomerBuySmallDashboardAction(): Promise<CustomerBuySmallDashboardData> {
  const customer = await requireVerifiedCustomer();
  const policy = await getBuySmallPolicyConfig();

  const empty: CustomerBuySmallDashboardData = {
    schemaPending: false,
    policy,
    applications: [],
    agreements: [],
    installments: [],
    payments: [],
    notifications: [],
  };

  if (!isSupabaseConfigured()) {
    return empty;
  }

  try {
    const supabase = await createClient();
    const [appsRes, agrRes, instRes, payRes, notifRes] = await Promise.all([
      supabase
        .from("buy_small_applications")
        .select("*")
        .eq("user_id", customer.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("buy_small_agreements")
        .select("*")
        .eq("user_id", customer.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("buy_small_installments")
        .select("*")
        .eq("user_id", customer.id)
        .order("installment_number", { ascending: true }),
      supabase
        .from("buy_small_payments")
        .select("*")
        .eq("user_id", customer.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("buy_small_notifications")
        .select("*")
        .eq("user_id", customer.id)
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

    const firstError =
      appsRes.error || agrRes.error || instRes.error || payRes.error || notifRes.error;
    if (firstError) {
      if (isBuySmallSchemaPendingError(firstError)) {
        return { ...empty, schemaPending: true };
      }
      throw new Error(firstError.message);
    }

    return {
      schemaPending: false,
      policy,
      applications: ((appsRes.data as BuySmallApplicationRecord[]) ?? []).map((a) => ({
        ...a,
        product_price: Number(a.product_price),
        installation_fee: Number(a.installation_fee),
        total_plan_amount: Number(a.total_plan_amount),
        deposit_amount: Number(a.deposit_amount),
        financed_balance: Number(a.financed_balance),
        installment_amount: Number(a.installment_amount),
      })),
      agreements: ((agrRes.data as BuySmallAgreementRecord[]) ?? []).map((ag) => ({
        ...ag,
        total_plan_amount: Number(ag.total_plan_amount),
        deposit_amount: Number(ag.deposit_amount),
        financed_amount: Number(ag.financed_amount),
        amount_paid: Number(ag.amount_paid),
        outstanding_balance: Number(ag.outstanding_balance),
        installment_amount: Number(ag.installment_amount),
      })),
      installments: ((instRes.data as BuySmallInstallmentRecord[]) ?? []).map((i) => ({
        ...i,
        expected_amount: Number(i.expected_amount),
        paid_amount: Number(i.paid_amount),
      })),
      payments: ((payRes.data as BuySmallPaymentRecord[]) ?? []).map((p) => ({
        ...p,
        amount: Number(p.amount),
        remaining_balance_after:
          p.remaining_balance_after != null ? Number(p.remaining_balance_after) : null,
      })),
      notifications: (notifRes.data as BuySmallNotificationRecord[]) ?? [],
    };
  } catch (err) {
    if (isBuySmallSchemaPendingError(err)) {
      return { ...empty, schemaPending: true };
    }
    return empty;
  }
}

export interface InitiateBuySmallPaymentResult {
  success?: boolean;
  authorizationUrl?: string;
  paymentReference?: string;
  notConfigured?: boolean;
  error?: string;
}

export async function initiateBuySmallDepositPaymentAction(
  agreementId: string
): Promise<InitiateBuySmallPaymentResult> {
  const customer = await requireVerifiedCustomer();
  if (!isSupabaseConfigured()) {
    return { error: "Database service unavailable." };
  }

  const supabase = await createClient();
  const { data: agreement, error: agrErr } = await supabase
    .from("buy_small_agreements")
    .select("*")
    .eq("id", agreementId)
    .eq("user_id", customer.id)
    .maybeSingle();

  if (agrErr || !agreement) {
    return { error: "Approved Buy Small agreement was not found for your account." };
  }

  if (agreement.status !== "awaiting_initial_payment") {
    return {
      error: "Initial deposit can only be initiated while the agreement awaits initial payment.",
    };
  }

  if (!isPaystackConfigured()) {
    return {
      notConfigured: true,
      error:
        "Paystack test/production keys are not configured in the server environment yet. Configure PAYSTACK_SECRET_KEY before accepting online deposit payments.",
    };
  }

  const amountNgn = roundNaira(Number(agreement.deposit_amount));
  const reference = `PET-DEP-${Date.now()}-${crypto
    .randomBytes(3)
    .toString("hex")
    .toUpperCase()}`;

  const adminClient = createAdminClient();
  const { data: pendingPayment, error: payInsertErr } = await adminClient
    .from("buy_small_payments")
    .insert({
      payment_reference: reference,
      agreement_id: agreement.id,
      installment_id: null,
      user_id: customer.id,
      payment_type: "initial_deposit",
      amount: amountNgn,
      currency: "NGN",
      provider: "paystack",
      status: "pending",
    })
    .select("id")
    .single();

  if (payInsertErr || !pendingPayment) {
    return { error: payInsertErr?.message || "Unable to create payment record." };
  }

  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(
    /\/$/,
    ""
  );
  const initRes = await initializePaystackTransaction({
    email: customer.email,
    amountKobo: Math.round(amountNgn * 100),
    reference,
    callbackUrl: `${siteUrl}/api/payments/paystack/callback`,
    metadata: {
      agreementId: agreement.id,
      agreementRef: agreement.agreement_ref,
      paymentType: "initial_deposit",
      userId: customer.id,
    },
  });

  if (!initRes.success || !initRes.authorizationUrl) {
    await adminClient
      .from("buy_small_payments")
      .update({
        status: "failed",
        failure_reason: initRes.error || "Paystack initialization failed.",
      })
      .eq("id", pendingPayment.id);
    return {
      notConfigured: initRes.notConfigured,
      error: initRes.error || "Failed initializing Paystack payment.",
    };
  }

  revalidatePath("/account");
  return {
    success: true,
    authorizationUrl: initRes.authorizationUrl,
    paymentReference: reference,
  };
}

export async function initiateBuySmallInstallmentPaymentAction(
  installmentId: string
): Promise<InitiateBuySmallPaymentResult> {
  const customer = await requireVerifiedCustomer();
  if (!isSupabaseConfigured()) {
    return { error: "Database service unavailable." };
  }

  const supabase = await createClient();
  const { data: inst, error: instErr } = await supabase
    .from("buy_small_installments")
    .select("*, buy_small_agreements!inner(*)")
    .eq("id", installmentId)
    .eq("user_id", customer.id)
    .maybeSingle();

  if (instErr || !inst) {
    return { error: "Installment record not found for your account." };
  }

  const agreement = Array.isArray(inst.buy_small_agreements)
    ? inst.buy_small_agreements[0]
    : inst.buy_small_agreements;

  if (!agreement || agreement.status !== "active") {
    return { error: "Installments can only be paid on an active Buy Small plan." };
  }

  if (inst.status === "paid") {
    return { error: "This installment has already been paid and verified." };
  }

  if (!isPaystackConfigured()) {
    return {
      notConfigured: true,
      error:
        "Paystack test/production keys are not configured in the server environment yet. Configure PAYSTACK_SECRET_KEY before accepting online installment payments.",
    };
  }

  const amountNgn = roundNaira(Number(inst.expected_amount));
  const reference = `PET-INS-${Date.now()}-${crypto
    .randomBytes(3)
    .toString("hex")
    .toUpperCase()}`;

  const adminClient = createAdminClient();
  const { data: pendingPayment, error: payInsertErr } = await adminClient
    .from("buy_small_payments")
    .insert({
      payment_reference: reference,
      agreement_id: agreement.id,
      installment_id: inst.id,
      user_id: customer.id,
      payment_type: "installment",
      amount: amountNgn,
      currency: "NGN",
      provider: "paystack",
      status: "pending",
    })
    .select("id")
    .single();

  if (payInsertErr || !pendingPayment) {
    return { error: payInsertErr?.message || "Unable to create payment record." };
  }

  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(
    /\/$/,
    ""
  );
  const initRes = await initializePaystackTransaction({
    email: customer.email,
    amountKobo: Math.round(amountNgn * 100),
    reference,
    callbackUrl: `${siteUrl}/api/payments/paystack/callback`,
    metadata: {
      agreementId: agreement.id,
      agreementRef: agreement.agreement_ref,
      installmentId: inst.id,
      installmentNumber: inst.installment_number,
      paymentType: "installment",
      userId: customer.id,
    },
  });

  if (!initRes.success || !initRes.authorizationUrl) {
    await adminClient
      .from("buy_small_payments")
      .update({
        status: "failed",
        failure_reason: initRes.error || "Paystack initialization failed.",
      })
      .eq("id", pendingPayment.id);
    return {
      notConfigured: initRes.notConfigured,
      error: initRes.error || "Failed initializing Paystack payment.",
    };
  }

  revalidatePath("/account");
  return {
    success: true,
    authorizationUrl: initRes.authorizationUrl,
    paymentReference: reference,
  };
}

export async function markBuySmallNotificationReadAction(
  notificationId: string
): Promise<{ success: boolean }> {
  const customer = await requireVerifiedCustomer();
  if (!isSupabaseConfigured()) return { success: false };

  try {
    const supabase = await createClient();
    await supabase
      .from("buy_small_notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", notificationId)
      .eq("user_id", customer.id);
    revalidatePath("/account");
    return { success: true };
  } catch {
    return { success: false };
  }
}
