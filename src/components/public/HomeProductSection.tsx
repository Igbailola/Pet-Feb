"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { Product } from "@/lib/public-types";
import { formatNaira, resolveMediaUrl } from "@/lib/public-types";
import { ProductCardButton } from "@/components/public/ProductCardButton";
import { ResponsiveMediaImage } from "@/components/shared/ResponsiveMediaImage";
import { PublicStockBadge } from "@/components/public/PublicStockBadge";
import { ScrollReveal } from "@/components/motion/ScrollReveal";
import { StaggerChildren } from "@/components/motion/StaggerChildren";

interface HomeProductSectionProps {
  products: Product[];
}

const CATEGORIES = [
  "All Products",
  "Solar Panels",
  "Inverters",
  "Charge Controllers",
  "Batteries",
  "Flood Lights",
];

export function HomeProductSection({ products }: HomeProductSectionProps) {
  const [selectedCategory, setSelectedCategory] = useState("All Products");

  // Filter products by selected category if applicable
  const filteredProducts = products.filter((p) => {
    if (selectedCategory === "All Products") return true;
    const cat = (p.category || "").toLowerCase();
    const target = selectedCategory.toLowerCase();
    if (target.includes("panel")) return cat.includes("panel");
    if (target.includes("inverter")) return cat.includes("inverter");
    if (target.includes("charge") || target.includes("controller")) return cat.includes("controller") || cat.includes("charge");
    if (target.includes("batter")) return cat.includes("batter");
    if (target.includes("light") || target.includes("flood")) return cat.includes("light") || cat.includes("flood");
    return cat.includes(target);
  });

  // Display top 3 products as depicted in Figma frame 6139:2983
  const displayProducts = filteredProducts.slice(0, 3);

  return (
    <div className="bg-black text-white rounded-[24px] sm:rounded-[32px] p-4 sm:p-10 lg:p-12 space-y-6 sm:space-y-8">
      {/* Header and Filter Row matching Figma frame 6139:2959 */}
      <ScrollReveal className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          <div className="max-w-2xl space-y-4">
            <div className="flex items-center gap-3">
              <span className="w-3.5 h-3.5 rounded-full bg-[#F5B82E] shrink-0" aria-hidden="true" />
              <h2 className="font-heading font-bold text-2xl sm:text-3xl lg:text-4xl text-white tracking-tight leading-tight">
                Products
              </h2>
            </div>
            <p className="text-sm sm:text-base text-gray-300 leading-relaxed font-normal">
              Discover a wide range of high-quality solar panels, inverters, and batteries designed to power homes, businesses, and communities across Nigeria. Every product is tested for performance, durability, and efficiency giving you reliable clean energy you can trust.
            </p>
          </div>

          {/* Link to Shop right side */}
          <div className="shrink-0 lg:pt-2">
            <Link
              href="/shop"
              className="inline-flex items-center gap-1.5 text-sm sm:text-base font-medium text-white hover:text-[#7BB042] transition"
            >
              <span>Go to Pet-Feb Product - Shop</span>
              <ChevronRight className="w-4 h-4 text-[#F5B82E]" />
            </Link>
          </div>
        </div>

        {/* Category Filter Tabs as uniform pill buttons */}
        <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 sm:gap-2.5 lg:overflow-x-auto pb-1 w-full">
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedCategory(cat)}
                className={`no-btn-slide px-4 py-2 min-h-[40px] rounded-full text-[14px] font-heading font-bold transition-colors cursor-pointer flex items-center justify-center whitespace-nowrap shrink-0 focus:outline-none focus:ring-2 focus:ring-[#7BB042] focus:ring-offset-2 focus:ring-offset-black ${active
                  ? "bg-[#7BB042] text-black shadow-xs"
                  : "bg-white text-[#1B1C1C] border border-[#D9D9D9] hover:bg-[#F2F2F2]"
                  }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </ScrollReveal>

      {/* 3 Product Cards Grid matching Figma frame 6139:2983 */}
      {displayProducts.length > 0 ? (
        <StaggerChildren
          key={selectedCategory}
          staggerDelay={0.09}
          distance={56}
          scale={0.95}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6"
        >
          {displayProducts.map((product) => {
            const mainImg =
              product.product_images?.find((img) => img.is_main) ||
              product.product_images?.[0];
            const imgUrl =
              (mainImg ? resolveMediaUrl(mainImg.url) : null) ||
              "https://framerusercontent.com/images/cZDf2guX31QP3GfZxLvShnzGxwk.jpg?width=3580&height=2014";

            return (
              <div
                key={product.id}
                className="bg-white text-gray-900 rounded-[20px] sm:rounded-[24px] p-5 sm:p-6 flex flex-col justify-between shadow-sm hover:shadow-md hover-lift group h-full"
              >
                {/* Image Container (tall showcase proportion for full product visibility) */}
                <Link
                  href={`/shop/${product.slug}`}
                  className="h-[320px] sm:h-[380px] lg:h-[420px] w-full rounded-[14px] sm:rounded-[16px] bg-[#F4F6F3] overflow-hidden relative block"
                  aria-label={`View ${product.name}`}
                >
                  <ResponsiveMediaImage
                    src={imgUrl}
                    alt={product.name}
                    variantRole="card"
                    thumbnailUrl={mainImg?.thumbnail_url}
                    mobileUrl={mainImg?.mobile_url}
                    width={mainImg?.width}
                    height={mainImg?.height}
                    className="w-full h-full object-cover object-center group-hover:scale-[1.02] transition-transform duration-300"
                  />
                  <PublicStockBadge
                    inStock={product.in_stock}
                    stockStatus={product.stock_status}
                    className="absolute top-3 right-3 z-10 shadow-sm"
                  />
                </Link>

                {/* Content */}
                <div className="flex-1 flex flex-col justify-between mt-4 sm:mt-5">
                  <div>
                    <h3 className="font-heading font-semibold text-[18px] leading-[1.3] text-[#111827] group-hover:text-[#3F6B1A] transition-colors line-clamp-2 min-h-[46px]">
                      <Link href={`/shop/${product.slug}`}>
                        {product.name}
                      </Link>
                    </h3>

                    {/* Price & Minimum Order */}
                    <div className="mt-2 space-y-1">
                      <div className="font-heading font-bold text-[22px] leading-[1.15] tabular-nums text-[#111827]">
                        {formatNaira(product.price)}
                      </div>
                      <div className="text-[12px] text-[#5C5C5C] font-normal">
                        Min. Order: 1 unit
                      </div>
                    </div>
                  </div>

                  {/* View Details CTA */}
                  <div className="mt-5">
                    <ProductCardButton
                      href={`/shop/${product.slug}`}
                      className="w-full min-h-[48px] px-6 rounded-[12px] text-[16px] font-bold shadow-xs"
                      ariaLabel={`View details for ${product.name}`}
                    >
                      View Details
                    </ProductCardButton>
                  </div>
                </div>
              </div>
            );
          })}
        </StaggerChildren>
      ) : (
        <div className="bg-white/5 rounded-[24px] border border-white/10 p-12 text-center space-y-3">
          <p className="text-sm font-medium text-gray-300">
            No published products found in this category.
          </p>
          <Link
            href="/shop"
            className="inline-flex items-center gap-1 text-xs font-bold text-[#7BB042] hover:underline"
          >
            <span>Browse Full Solar Shop</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}
    </div>
  );
}
