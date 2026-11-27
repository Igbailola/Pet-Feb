import { requireSuperAdmin } from "@/lib/require-section";
import {
  buildDevPreviewTransactionSnapshot,
  getTransactionOverviewData,
  type TransactionTimeRange,
} from "@/lib/transaction-overview-queries";
import { TransactionOverviewClient } from "@/components/admin/transactions/transaction-overview-client";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Transaction Overview | Pet-Feb Admin Portal",
  robots: { index: false, follow: false },
};

const VALID_RANGES = new Set<TransactionTimeRange>(["today", "week", "month", "custom"]);

export default async function AdminTransactionOverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; from?: string; to?: string }>;
}) {
  // Server-side RBAC gate (Master PRD §70): Restricted strictly to active Super Admins.
  await requireSuperAdmin();

  const params = await searchParams;
  const rawRange = (params.range ?? "month").toLowerCase();
  const range: TransactionTimeRange = VALID_RANGES.has(rawRange as TransactionTimeRange)
    ? (rawRange as TransactionTimeRange)
    : "month";

  const liveData = await getTransactionOverviewData({
    range,
    from: params.from,
    to: params.to,
  });

  const allowDevPreview = process.env.NODE_ENV !== "production";
  const devPreviewData = allowDevPreview
    ? buildDevPreviewTransactionSnapshot(liveData)
    : null;

  return (
    <TransactionOverviewClient
      liveData={liveData}
      devPreviewData={devPreviewData}
      allowDevPreview={allowDevPreview}
    />
  );
}
