import { getPublishedProducts } from "@/lib/public-data";
import { getBuySmallPolicyConfig } from "@/services/buy-small/policy";
import { BuySmallCalculatorClient } from "@/components/public/BuySmallCalculatorClient";

export const dynamic = "force-dynamic";

interface BuySmallPageProps {
  searchParams: Promise<{ product?: string; deposit?: string }>;
}

export default async function BuySmallPage({ searchParams }: BuySmallPageProps) {
  const resolved = await searchParams;
  const [products, policy] = await Promise.all([
    getPublishedProducts(),
    getBuySmallPolicyConfig(),
  ]);

  return (
    <BuySmallCalculatorClient
      products={products}
      policy={policy}
      initialProductSlug={resolved?.product}
      initialDeposit={resolved?.deposit ? Number(resolved.deposit) : undefined}
    />
  );
}
