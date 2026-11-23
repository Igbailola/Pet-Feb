import { getPublishedBanner } from "@/lib/banner-queries";
import { TrackOrderClient } from "@/components/public/TrackOrderClient";

export const dynamic = "force-dynamic";

export default async function TrackOrderPage() {
  const heroBanner = await getPublishedBanner("track_order.hero");
  return <TrackOrderClient heroBanner={heroBanner} />;
}
