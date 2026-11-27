import { createAdminClient } from "@/lib/supabase/admin";
import { isBuySmallSchemaPendingError } from "@/services/buy-small/types";

export type TransactionTimeRange = "today" | "week" | "month" | "custom";

export interface TransactionFilterInput {
  range: TransactionTimeRange;
  from?: string;
  to?: string;
}

export interface DailySalesPoint {
  dateKey: string;
  label: string;
  inflowAmount: number;
  paymentCount: number;
}

export interface WeeklyComparisonPoint {
  weekKey: string;
  label: string;
  purchasesCount: number;
  purchasesValue: number;
  paymentsCount: number;
  paymentsAmount: number;
}

export interface MonthlyPerformancePoint {
  monthKey: string;
  label: string;
  inflowsAmount: number;
  outflowsAmount: number | null; // null when expense/outflow ledger is not configured
  transactionsCount: number;
}

export interface BestSellingProductItem {
  productId: string;
  productName: string;
  category: string;
  unitsCount: number;
  verifiedInflowAmount: number;
  contractValueAmount: number;
}

export interface MonthRankItem {
  monthKey: string;
  label: string;
  amount: number;
  transactionsCount: number;
}

export interface TransactionRecordItem {
  id: string;
  paymentReference: string;
  orderOrAgreementRef: string;
  channelLabel: string;
  productName: string;
  customerName: string;
  amount: number;
  status: "successful" | "pending" | "failed" | "cancelled";
  paymentMethod: string | null;
  occurredAt: string;
}

export interface TransactionOverviewSnapshot {
  isPreview: boolean;
  schemaPending: boolean;
  loadError: string | null;
  filter: {
    range: TransactionTimeRange;
    rangeLabel: string;
    startIso: string;
    endIso: string;
    fromInput: string;
    toInput: string;
  };
  availability: {
    buySmallLedgerReady: boolean;
    ordinaryOrdersLedgerReady: false;
    outflowsLedgerReady: false;
    monthlyProfitFormulaApproved: false;
  };
  summary: {
    salesTodayAmount: number;
    salesTodayCount: number;
    periodPurchasesCount: number;
    periodPurchasesContractValue: number;
    successfulPaymentsCount: number;
    successfulPaymentsAmount: number;
    pendingPaymentsCount: number;
    pendingPaymentsAmount: number;
    scheduledInstallmentsPendingCount: number;
    totalInflowsAmount: number;
    totalOutflowsAmount: number | null;
    monthlyProfitAmount: number | null;
  };
  dailySales: DailySalesPoint[];
  weeklyPerformance: WeeklyComparisonPoint[];
  monthlyPerformance: MonthlyPerformancePoint[];
  bestSellingProducts: BestSellingProductItem[];
  highestInflowMonths: MonthRankItem[];
  highestOutflowMonths: MonthRankItem[] | null;
  recentTransactions: TransactionRecordItem[];
}

const LAGOS_TZ = "Africa/Lagos"; // UTC+01:00 year-round (no DST)
const LAGOS_OFFSET_MS = 60 * 60 * 1000;

function toLagosParts(date: Date): { year: number; month: number; day: number } {
  const shifted = new Date(date.getTime() + LAGOS_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

function lagosStartOfDayUtc(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0) - LAGOS_OFFSET_MS);
}

function lagosEndOfDayUtc(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999) - LAGOS_OFFSET_MS);
}

function formatYmd(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseYmd(raw?: string): { year: number; month: number; day: number } | null {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) return null;
  const [y, m, d] = raw.trim().split("-").map(Number);
  if (!y || m < 1 || m > 12 || d < 1 || d > 31) return null;
  return { year: y, month: m, day: d };
}

export function resolveTransactionFilterWindow(
  input: TransactionFilterInput,
  now = new Date()
): TransactionOverviewSnapshot["filter"] {
  const today = toLagosParts(now);
  const todayYmd = formatYmd(today.year, today.month, today.day);
  const todayStart = lagosStartOfDayUtc(today.year, today.month, today.day);
  const todayEnd = lagosEndOfDayUtc(today.year, today.month, today.day);

  if (input.range === "today") {
    return {
      range: "today",
      rangeLabel: "Today",
      startIso: todayStart.toISOString(),
      endIso: todayEnd.toISOString(),
      fromInput: todayYmd,
      toInput: todayYmd,
    };
  }

  if (input.range === "week") {
    // Monday-anchored week in Africa/Lagos
    const shifted = new Date(now.getTime() + LAGOS_OFFSET_MS);
    const dow = shifted.getUTCDay(); // 0 Sun .. 6 Sat
    const diffToMonday = dow === 0 ? 6 : dow - 1;
    const mondayShifted = new Date(shifted.getTime() - diffToMonday * 86_400_000);
    const monY = mondayShifted.getUTCFullYear();
    const monM = mondayShifted.getUTCMonth() + 1;
    const monD = mondayShifted.getUTCDate();
    const weekStart = lagosStartOfDayUtc(monY, monM, monD);
    return {
      range: "week",
      rangeLabel: "This Week",
      startIso: weekStart.toISOString(),
      endIso: todayEnd.toISOString(),
      fromInput: formatYmd(monY, monM, monD),
      toInput: todayYmd,
    };
  }

  if (input.range === "custom") {
    const parsedFrom = parseYmd(input.from);
    const parsedTo = parseYmd(input.to);
    if (parsedFrom && parsedTo) {
      let start = lagosStartOfDayUtc(parsedFrom.year, parsedFrom.month, parsedFrom.day);
      let end = lagosEndOfDayUtc(parsedTo.year, parsedTo.month, parsedTo.day);
      let fromStr = formatYmd(parsedFrom.year, parsedFrom.month, parsedFrom.day);
      let toStr = formatYmd(parsedTo.year, parsedTo.month, parsedTo.day);
      if (start.getTime() > end.getTime()) {
        start = lagosStartOfDayUtc(parsedTo.year, parsedTo.month, parsedTo.day);
        end = lagosEndOfDayUtc(parsedFrom.year, parsedFrom.month, parsedFrom.day);
        fromStr = formatYmd(parsedTo.year, parsedTo.month, parsedTo.day);
        toStr = formatYmd(parsedFrom.year, parsedFrom.month, parsedFrom.day);
      }
      return {
        range: "custom",
        rangeLabel: `${fromStr} to ${toStr}`,
        startIso: start.toISOString(),
        endIso: end.toISOString(),
        fromInput: fromStr,
        toInput: toStr,
      };
    }
  }

  // Default: This month
  const monthStart = lagosStartOfDayUtc(today.year, today.month, 1);
  return {
    range: "month",
    rangeLabel: "This Month",
    startIso: monthStart.toISOString(),
    endIso: todayEnd.toISOString(),
    fromInput: formatYmd(today.year, today.month, 1),
    toInput: todayYmd,
  };
}

function formatShortDay(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: LAGOS_TZ,
  }).format(date);
}

function formatMonthLabel(year: number, month: number): string {
  const ref = new Date(Date.UTC(year, month - 1, 15, 12, 0, 0));
  return new Intl.DateTimeFormat("en-GB", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(ref);
}

/**
 * Queries strictly verified business records from existing database tables
 * (`buy_small_payments`, `buy_small_agreements`, `buy_small_installments`, `products`).
 *
 * Never invents revenue, expenses, outflows, or profit figures.
 */
export async function getTransactionOverviewData(
  filterInput: TransactionFilterInput
): Promise<TransactionOverviewSnapshot> {
  const now = new Date();
  const filter = resolveTransactionFilterWindow(filterInput, now);
  const todayParts = toLagosParts(now);
  const todayStartMs = lagosStartOfDayUtc(
    todayParts.year,
    todayParts.month,
    todayParts.day
  ).getTime();
  const todayEndMs = lagosEndOfDayUtc(
    todayParts.year,
    todayParts.month,
    todayParts.day
  ).getTime();
  const windowStartMs = new Date(filter.startIso).getTime();
  const windowEndMs = new Date(filter.endIso).getTime();

  // Build baseline empty time-series scaffolds so charts always have proper axes
  const buildDailyScaffold = (): DailySalesPoint[] => {
    const daysCount =
      filter.range === "custom"
        ? Math.min(
            10,
            Math.max(7, Math.ceil((windowEndMs - windowStartMs) / 86_400_000))
          )
        : 7;
    const points: DailySalesPoint[] = [];
    const anchorEnd = lagosStartOfDayUtc(
      todayParts.year,
      todayParts.month,
      todayParts.day
    );
    const baseEnd =
      filter.range === "custom"
        ? new Date(Math.min(windowEndMs, todayEndMs))
        : anchorEnd;
    const endParts = toLagosParts(baseEnd);
    const endStartUtc = lagosStartOfDayUtc(
      endParts.year,
      endParts.month,
      endParts.day
    );

    for (let i = daysCount - 1; i >= 0; i--) {
      const dUtc = new Date(endStartUtc.getTime() - i * 86_400_000);
      const p = toLagosParts(new Date(dUtc.getTime() + 12 * 3_600_000));
      points.push({
        dateKey: formatYmd(p.year, p.month, p.day),
        label: formatShortDay(new Date(dUtc.getTime() + 12 * 3_600_000)),
        inflowAmount: 0,
        paymentCount: 0,
      });
    }
    return points;
  };

  const buildWeeklyScaffold = (): WeeklyComparisonPoint[] => {
    const endDayStart = lagosStartOfDayUtc(
      todayParts.year,
      todayParts.month,
      todayParts.day
    );
    const weeks: WeeklyComparisonPoint[] = [];
    for (let w = 3; w >= 0; w--) {
      const wEnd = new Date(endDayStart.getTime() - w * 7 * 86_400_000 + 12 * 3_600_000);
      const wStart = new Date(wEnd.getTime() - 6 * 86_400_000);
      weeks.push({
        weekKey: `w-${w}`,
        label: `${formatShortDay(wStart)} – ${formatShortDay(wEnd)}`,
        purchasesCount: 0,
        purchasesValue: 0,
        paymentsCount: 0,
        paymentsAmount: 0,
      });
    }
    return weeks;
  };

  const buildMonthlyScaffold = (): MonthlyPerformancePoint[] => {
    const months: MonthlyPerformancePoint[] = [];
    for (let m = 5; m >= 0; m--) {
      const d = new Date(Date.UTC(todayParts.year, todayParts.month - 1 - m, 1));
      const y = d.getUTCFullYear();
      const mo = d.getUTCMonth() + 1;
      months.push({
        monthKey: `${y}-${String(mo).padStart(2, "0")}`,
        label: formatMonthLabel(y, mo),
        inflowsAmount: 0,
        outflowsAmount: null,
        transactionsCount: 0,
      });
    }
    return months;
  };

  const baseSnapshot: TransactionOverviewSnapshot = {
    isPreview: false,
    schemaPending: false,
    loadError: null,
    filter,
    availability: {
      buySmallLedgerReady: true,
      ordinaryOrdersLedgerReady: false,
      outflowsLedgerReady: false,
      monthlyProfitFormulaApproved: false,
    },
    summary: {
      salesTodayAmount: 0,
      salesTodayCount: 0,
      periodPurchasesCount: 0,
      periodPurchasesContractValue: 0,
      successfulPaymentsCount: 0,
      successfulPaymentsAmount: 0,
      pendingPaymentsCount: 0,
      pendingPaymentsAmount: 0,
      scheduledInstallmentsPendingCount: 0,
      totalInflowsAmount: 0,
      totalOutflowsAmount: null,
      monthlyProfitAmount: null,
    },
    dailySales: buildDailyScaffold(),
    weeklyPerformance: buildWeeklyScaffold(),
    monthlyPerformance: buildMonthlyScaffold(),
    bestSellingProducts: [],
    highestInflowMonths: [],
    highestOutflowMonths: null,
    recentTransactions: [],
  };

  try {
    const adminClient = createAdminClient();

    const [paymentsRes, agreementsRes, installmentsRes, productsRes] = await Promise.all([
      adminClient
        .from("buy_small_payments")
        .select(
          "id, payment_reference, agreement_id, user_id, payment_type, amount, status, payment_method, verified_at, created_at, buy_small_agreements(agreement_ref, product_id, product_name), profiles:user_id(full_name, email)"
        )
        .order("created_at", { ascending: false }),
      adminClient
        .from("buy_small_agreements")
        .select(
          "id, agreement_ref, product_id, product_name, total_plan_amount, amount_paid, status, activated_at, created_at"
        )
        .order("created_at", { ascending: false }),
      adminClient
        .from("buy_small_installments")
        .select("id, status, buy_small_agreements!inner(status)"),
      adminClient.from("products").select("id, name, category"),
    ]);

    const firstError =
      paymentsRes.error || agreementsRes.error || installmentsRes.error;
    if (firstError) {
      if (isBuySmallSchemaPendingError(firstError)) {
        return {
          ...baseSnapshot,
          schemaPending: true,
          availability: {
            ...baseSnapshot.availability,
            buySmallLedgerReady: false,
          },
        };
      }
      return {
        ...baseSnapshot,
        loadError: "Unable to query transaction ledger right now.",
      };
    }

    const productCategoryById = new Map<string, string>();
    for (const prod of productsRes.data ?? []) {
      productCategoryById.set(String(prod.id), String(prod.category || "Solar Hardware"));
    }

    const rawPayments = paymentsRes.data ?? [];
    const rawAgreements = agreementsRes.data ?? [];
    const rawInstallments = installmentsRes.data ?? [];

    let salesTodayAmount = 0;
    let salesTodayCount = 0;
    let successfulPaymentsCount = 0;
    let successfulPaymentsAmount = 0;
    let pendingPaymentsCount = 0;
    let pendingPaymentsAmount = 0;

    const dailyMap = new Map<string, DailySalesPoint>();
    for (const pt of baseSnapshot.dailySales) {
      dailyMap.set(pt.dateKey, { ...pt });
    }

    const monthlyMap = new Map<string, MonthlyPerformancePoint>();
    for (const mp of baseSnapshot.monthlyPerformance) {
      monthlyMap.set(mp.monthKey, { ...mp });
    }
    const allHistoricalMonthsMap = new Map<string, MonthRankItem>();

    const endDayStartMs = lagosStartOfDayUtc(
      todayParts.year,
      todayParts.month,
      todayParts.day
    ).getTime();
    const weeklyBuckets = baseSnapshot.weeklyPerformance.map((b, idx) => {
      const w = 3 - idx;
      const bucketEndMs = endDayStartMs - w * 7 * 86_400_000 + 86_400_000 - 1;
      const bucketStartMs = endDayStartMs - (w * 7 + 6) * 86_400_000;
      return { ...b, bucketStartMs, bucketEndMs };
    });

    const inflowByProductId = new Map<string, { name: string; inflow: number }>();
    const recentTransactions: TransactionRecordItem[] = [];

    for (const row of rawPayments) {
      const status = String(row.status) as TransactionRecordItem["status"];
      const amount = Number(row.amount || 0);
      const effectiveIso = String(row.verified_at || row.created_at);
      const tsMs = new Date(effectiveIso).getTime();
      if (!Number.isFinite(tsMs)) continue;

      const agrRel = Array.isArray(row.buy_small_agreements)
        ? row.buy_small_agreements[0]
        : row.buy_small_agreements;
      const profRel = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;

      const agreementRef = String(agrRel?.agreement_ref || "—");
      const productId = agrRel?.product_id ? String(agrRel.product_id) : "";
      const productName = String(agrRel?.product_name || "Solar Product");
      const customerName = String(profRel?.full_name || profRel?.email || "Verified Customer");
      const paymentType = String(row.payment_type);

      if (status === "successful") {
        if (tsMs >= todayStartMs && tsMs <= todayEndMs) {
          salesTodayAmount += amount;
          salesTodayCount += 1;
        }

        const pParts = toLagosParts(new Date(tsMs));
        const dKey = formatYmd(pParts.year, pParts.month, pParts.day);
        const dSlot = dailyMap.get(dKey);
        if (dSlot) {
          dSlot.inflowAmount += amount;
          dSlot.paymentCount += 1;
        }

        const mKey = `${pParts.year}-${String(pParts.month).padStart(2, "0")}`;
        const mSlot = monthlyMap.get(mKey);
        if (mSlot) {
          mSlot.inflowsAmount += amount;
          mSlot.transactionsCount += 1;
        }

        const histMonth = allHistoricalMonthsMap.get(mKey) ?? {
          monthKey: mKey,
          label: formatMonthLabel(pParts.year, pParts.month),
          amount: 0,
          transactionsCount: 0,
        };
        histMonth.amount += amount;
        histMonth.transactionsCount += 1;
        allHistoricalMonthsMap.set(mKey, histMonth);

        for (const wb of weeklyBuckets) {
          if (tsMs >= wb.bucketStartMs && tsMs <= wb.bucketEndMs) {
            wb.paymentsCount += 1;
            wb.paymentsAmount += amount;
            break;
          }
        }
      }

      if (tsMs >= windowStartMs && tsMs <= windowEndMs) {
        if (status === "successful") {
          successfulPaymentsCount += 1;
          successfulPaymentsAmount += amount;
          if (productId) {
            const cur = inflowByProductId.get(productId) ?? { name: productName, inflow: 0 };
            cur.inflow += amount;
            inflowByProductId.set(productId, cur);
          }
        } else if (status === "pending") {
          pendingPaymentsCount += 1;
          pendingPaymentsAmount += amount;
        }

        recentTransactions.push({
          id: String(row.id),
          paymentReference: String(row.payment_reference),
          orderOrAgreementRef: agreementRef,
          channelLabel:
            paymentType === "initial_deposit"
              ? "Buy Small · Initial Deposit"
              : "Buy Small · Installment",
          productName,
          customerName,
          amount,
          status,
          paymentMethod: row.payment_method ? String(row.payment_method) : null,
          occurredAt: effectiveIso,
        });
      }
    }

    let periodPurchasesCount = 0;
    let periodPurchasesContractValue = 0;
    const productSalesAgg = new Map<string, BestSellingProductItem>();

    for (const agr of rawAgreements) {
      const agrStatus = String(agr.status);
      const isActivatedPurchase = agrStatus === "active" || agrStatus === "completed";
      if (!isActivatedPurchase) continue;

      const activatedIso = String(agr.activated_at || agr.created_at);
      const actMs = new Date(activatedIso).getTime();
      if (!Number.isFinite(actMs)) continue;

      const contractVal = Number(agr.total_plan_amount || 0);
      const paidVal = Number(agr.amount_paid || 0);

      for (const wb of weeklyBuckets) {
        if (actMs >= wb.bucketStartMs && actMs <= wb.bucketEndMs) {
          wb.purchasesCount += 1;
          wb.purchasesValue += contractVal;
          break;
        }
      }

      if (actMs >= windowStartMs && actMs <= windowEndMs) {
        periodPurchasesCount += 1;
        periodPurchasesContractValue += contractVal;

        const pid = String(agr.product_id || agr.product_name || agr.id);
        const pName = String(agr.product_name || "Solar Product");
        const existing = productSalesAgg.get(pid) ?? {
          productId: pid,
          productName: pName,
          category: productCategoryById.get(pid) ?? "Solar Hardware",
          unitsCount: 0,
          verifiedInflowAmount: inflowByProductId.get(pid)?.inflow ?? 0,
          contractValueAmount: 0,
        };
        existing.unitsCount += 1;
        existing.contractValueAmount += contractVal;
        if (!inflowByProductId.has(pid)) {
          existing.verifiedInflowAmount += paidVal;
        }
        productSalesAgg.set(pid, existing);
      }
    }

    const scheduledInstallmentsPendingCount = rawInstallments.filter((i) => {
      const agrRel = Array.isArray(i.buy_small_agreements)
        ? i.buy_small_agreements[0]
        : i.buy_small_agreements;
      return agrRel?.status === "active" && i.status !== "paid";
    }).length;

    const bestSellingProducts = [...productSalesAgg.values()]
      .sort(
        (a, b) =>
          b.unitsCount - a.unitsCount ||
          b.verifiedInflowAmount - a.verifiedInflowAmount
      )
      .slice(0, 5);

    const highestInflowMonths = [...allHistoricalMonthsMap.values()]
      .filter((m) => m.amount > 0)
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 4);

    return {
      ...baseSnapshot,
      summary: {
        salesTodayAmount,
        salesTodayCount,
        periodPurchasesCount,
        periodPurchasesContractValue,
        successfulPaymentsCount,
        successfulPaymentsAmount,
        pendingPaymentsCount,
        pendingPaymentsAmount,
        scheduledInstallmentsPendingCount,
        totalInflowsAmount: successfulPaymentsAmount,
        totalOutflowsAmount: null,
        monthlyProfitAmount: null,
      },
      dailySales: [...dailyMap.values()],
      weeklyPerformance: weeklyBuckets.map(
        ({ weekKey, label, purchasesCount, purchasesValue, paymentsCount, paymentsAmount }) => ({
          weekKey,
          label,
          purchasesCount,
          purchasesValue,
          paymentsCount,
          paymentsAmount,
        })
      ),
      monthlyPerformance: [...monthlyMap.values()],
      bestSellingProducts,
      highestInflowMonths,
      highestOutflowMonths: null,
      recentTransactions: recentTransactions.slice(0, 25),
    };
  } catch (err) {
    if (isBuySmallSchemaPendingError(err)) {
      return {
        ...baseSnapshot,
        schemaPending: true,
        availability: {
          ...baseSnapshot.availability,
          buySmallLedgerReady: false,
        },
      };
    }
    return {
      ...baseSnapshot,
      loadError: "Unable to load verified transaction records.",
    };
  }
}

/**
 * Development-only visual preview fixture so chart and table states can be
 * inspected locally before live commerce & expense tables exist.
 *
 * Strictly gated off in production (`NODE_ENV === "production"`).
 * Note: `monthlyProfitAmount` intentionally stays `null` even in preview mode
 * so unapproved profit/VAT/COGS formulas are never invented.
 */
export function buildDevPreviewTransactionSnapshot(
  liveSnapshot: TransactionOverviewSnapshot
): TransactionOverviewSnapshot {
  if (process.env.NODE_ENV === "production") {
    return liveSnapshot;
  }

  return {
    ...liveSnapshot,
    isPreview: true,
    schemaPending: false,
    loadError: null,
    summary: {
      salesTodayAmount: 640_000,
      salesTodayCount: 2,
      periodPurchasesCount: 7,
      periodPurchasesContractValue: 4_850_000,
      successfulPaymentsCount: 11,
      successfulPaymentsAmount: 2_920_000,
      pendingPaymentsCount: 2,
      pendingPaymentsAmount: 310_000,
      scheduledInstallmentsPendingCount: 14,
      totalInflowsAmount: 2_920_000,
      totalOutflowsAmount: 980_000,
      monthlyProfitAmount: null, // Unapproved profit formula — never fabricated
    },
    dailySales: liveSnapshot.dailySales.map((pt, idx) => {
      const sampleAmounts = [0, 320_000, 180_000, 540_000, 220_000, 410_000, 640_000];
      const val = sampleAmounts[idx % sampleAmounts.length];
      return {
        ...pt,
        inflowAmount: val,
        paymentCount: val === 0 ? 0 : idx % 2 === 0 ? 2 : 1,
      };
    }),
    weeklyPerformance: liveSnapshot.weeklyPerformance.map((wk, idx) => {
      const pCounts = [1, 2, 2, 2];
      const pValues = [650_000, 1_320_000, 1_480_000, 1_400_000];
      const payCounts = [2, 3, 3, 3];
      const payAmounts = [480_000, 740_000, 820_000, 880_000];
      return {
        ...wk,
        purchasesCount: pCounts[idx] ?? 1,
        purchasesValue: pValues[idx] ?? 650_000,
        paymentsCount: payCounts[idx] ?? 2,
        paymentsAmount: payAmounts[idx] ?? 480_000,
      };
    }),
    monthlyPerformance: liveSnapshot.monthlyPerformance.map((mp, idx) => {
      const inflows = [1_250_000, 1_680_000, 2_140_000, 1_890_000, 2_460_000, 2_920_000];
      const outflows = [520_000, 610_000, 890_000, 740_000, 830_000, 980_000];
      return {
        ...mp,
        inflowsAmount: inflows[idx] ?? 1_500_000,
        outflowsAmount: outflows[idx] ?? 600_000,
        transactionsCount: 5 + idx * 2,
      };
    }),
    bestSellingProducts: [
      {
        productId: "preview-1",
        productName: "5kVA Hybrid Solar Home System",
        category: "Solar Home System (SHS)",
        unitsCount: 3,
        verifiedInflowAmount: 1_380_000,
        contractValueAmount: 2_550_000,
      },
      {
        productId: "preview-2",
        productName: "5.12kWh LiFePO4 Wall-Mount Battery",
        category: "Lithium Batteries",
        unitsCount: 2,
        verifiedInflowAmount: 960_000,
        contractValueAmount: 1_420_000,
      },
      {
        productId: "preview-3",
        productName: "3.5kVA Pure Sine Wave Inverter",
        category: "Inverters",
        unitsCount: 2,
        verifiedInflowAmount: 580_000,
        contractValueAmount: 880_000,
      },
    ],
    highestInflowMonths: liveSnapshot.monthlyPerformance
      .map((mp, idx) => ({
        monthKey: mp.monthKey,
        label: mp.label,
        amount: [1_250_000, 1_680_000, 2_140_000, 1_890_000, 2_460_000, 2_920_000][idx] ?? 0,
        transactionsCount: 5 + idx * 2,
      }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 3),
    highestOutflowMonths: liveSnapshot.monthlyPerformance
      .map((mp, idx) => ({
        monthKey: mp.monthKey,
        label: mp.label,
        amount: [520_000, 610_000, 890_000, 740_000, 830_000, 980_000][idx] ?? 0,
        transactionsCount: 3 + idx,
      }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 3),
    recentTransactions: [
      {
        id: "preview-tx-1",
        paymentReference: "PREVIEW-DEP-8041",
        orderOrAgreementRef: "PREVIEW-AGR-101",
        channelLabel: "Sample · Initial Deposit",
        productName: "5kVA Hybrid Solar Home System",
        customerName: "Sample Preview Record",
        amount: 460_000,
        status: "successful",
        paymentMethod: "card",
        occurredAt: new Date().toISOString(),
      },
      {
        id: "preview-tx-2",
        paymentReference: "PREVIEW-ORD-8042",
        orderOrAgreementRef: "PREVIEW-ORD-204",
        channelLabel: "Sample · Outright Purchase",
        productName: "3.5kVA Pure Sine Wave Inverter",
        customerName: "Sample Preview Record",
        amount: 440_000,
        status: "successful",
        paymentMethod: "bank_transfer",
        occurredAt: new Date(Date.now() - 3 * 3_600_000).toISOString(),
      },
      {
        id: "preview-tx-3",
        paymentReference: "PREVIEW-INS-8043",
        orderOrAgreementRef: "PREVIEW-AGR-098",
        channelLabel: "Sample · Installment #3",
        productName: "5.12kWh LiFePO4 Wall-Mount Battery",
        customerName: "Sample Preview Record",
        amount: 180_000,
        status: "pending",
        paymentMethod: "paystack",
        occurredAt: new Date(Date.now() - 8 * 3_600_000).toISOString(),
      },
    ],
  };
}
