import type { Metadata } from "next";
import { ShieldCheck, Truck, Sparkles } from "lucide-react";
import { getPublishedProducts } from "@/lib/public-data";
import { getPublishedBanners } from "@/lib/banner-queries";
import { BannerPicture } from "@/components/public/BannerPicture";
import { ShopCatalog } from "@/components/public/ShopCatalog";
import { AnniversaryCarousel } from "@/components/public/AnniversaryCarousel";
import { HomeBuySmallBanner } from "@/components/public/HomeBuySmallBanner";
import { ScrollReveal, ScrollScale } from "@/components/motion";

export const metadata: Metadata = {
  title: "Shop Solar Products | Pet-Feb Solar",
  description:
    "Explore certified solar kits, inverters, lithium batteries, and backup systems engineered for Nigerian conditions. Real pricing in Naira with genuine warranties.",
};

interface ShopPageProps {
  searchParams: Promise<{ category?: string }>;
}

export default async function ShopPage({ searchParams }: ShopPageProps) {
  const [{ category }, products, banners] = await Promise.all([
    searchParams,
    getPublishedProducts(),
    getPublishedBanners(["shop.hero", "shop.promo_carousel"]),
  ]);
  const shopHeroBanner = banners["shop.hero"]!;
  const promoCarouselBanner = banners["shop.promo_carousel"]!;

  return (
    <div className="bg-white pb-20 overflow-x-clip font-sans">
      {/* ── Page Header & Hero Band ──────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 pt-6 sm:pt-12 lg:pt-16">
        {/* Header Text Row: Title left, concise value summary right */}
        <ScrollReveal
          direction="up"
          duration={0.7}
          className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 sm:gap-6 pb-6 sm:pb-10"
        >
          {/* Left: Yellow dot + Two-part Heading */}
          <div className="flex items-start gap-2.5 sm:gap-4">
            <span
              className="w-5 h-5 sm:w-[28px] sm:h-[28px] rounded-full bg-[#F5B82E] shrink-0 mt-1.5 sm:mt-2.5"
              aria-hidden="true"
            />
            <h1
              className="font-heading font-bold text-[28px] sm:text-[42px] lg:text-[48px] uppercase tracking-[1px] sm:tracking-[2.5px] leading-[1.08]"
              style={{ textShadow: "0px 4px 20px rgba(0,0,0,0.05)" }}
            >
              <span className="text-black block">Welcome to</span>
              <span className="text-[#70A03C] block">Pet-Feb solar shop.</span>
            </h1>
          </div>

          {/* Right: Supporting Shop Subtitle */}
          <div className="max-w-[480px] pl-7 sm:pl-11 lg:pl-0">
            <p className="font-sans text-xs sm:text-sm lg:text-[15px] text-[#42493A] leading-relaxed">
              Certified Tier-1 solar home systems, hybrid inverters, and lithium battery storage engineered for Nigerian homes, clinics, and commercial facilities.
            </p>
          </div>
        </ScrollReveal>

        {/* Hero Banner Image with Trust Highlights Bar */}
        <ScrollScale from={0.96} rise={24}>
          <div className="relative rounded-[20px] sm:rounded-[28px] overflow-hidden h-[220px] sm:h-[380px] lg:h-[460px] w-full shadow-lg mb-8 sm:mb-12 bg-[#EBEBEB]">
            <BannerPicture
              banner={shopHeroBanner}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent pointer-events-none" />

            {/* Bottom Highlights Strip inside Hero */}
            <div className="hidden sm:flex items-center justify-between gap-4 absolute bottom-5 left-6 right-6 z-10 bg-black/65 backdrop-blur-md border border-white/15 rounded-[16px] px-5 py-3.5 text-white">
              <div className="flex items-center gap-2.5 text-xs lg:text-sm font-medium">
                <ShieldCheck className="w-4 h-4 text-[#7BB042] shrink-0" />
                <span>Genuine Tier-1 Equipment &amp; Verified Warranties</span>
              </div>
              <span className="text-white/25">|</span>
              <div className="flex items-center gap-2.5 text-xs lg:text-sm font-medium">
                <Truck className="w-4 h-4 text-[#F5B82E] shrink-0" />
                <span>Nationwide Delivery &amp; NEMSA-Certified Installation</span>
              </div>
              <span className="text-white/25 hidden xl:inline">|</span>
              <div className="hidden xl:flex items-center gap-2.5 text-xs lg:text-sm font-medium">
                <Sparkles className="w-4 h-4 text-[#7BB042] shrink-0" />
                <span>Flexible 30% Downpayment via Buy Small</span>
              </div>
            </div>
          </div>
        </ScrollScale>
      </section>

      {/* ── Main Catalog Content, Anniversary Carousel & Estimator Section ─────────── */}
      <section className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 space-y-10 sm:space-y-14">
        {/* Interactive Catalog with Unified Toolbar, Category Dropdown, Grid & Pagination */}
        <ShopCatalog products={products} initialCategory={category} />

        {/* ── Promotional Anniversary Image Carousel (11 Campaign Flyers) ─────────── */}
        <div>
          <AnniversaryCarousel promoBanner={promoCarouselBanner} />
        </div>

        {/* ── Buy Small Scheme Promo & Estimator Band ────────────────── */}
        <div>
          <HomeBuySmallBanner products={products} />
        </div>
      </section>
    </div>
  );
}
