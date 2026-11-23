import { getPublishedBanner } from "@/lib/banner-queries";
import { CartClient } from "@/components/public/CartClient";

export const dynamic = "force-dynamic";

export default async function CartPage() {
  const heroBanner = await getPublishedBanner("cart.hero");
  return <CartClient heroBanner={heroBanner} />;
}
