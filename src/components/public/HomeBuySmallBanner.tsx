"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { ChevronDown, ArrowRight, CheckCircle2 } from "lucide-react";
import { formatNaira, type Product } from "@/lib/public-types";
import {
  DEFAULT_PRODUCTS,
  getEligibleShsProducts,
  type ShsSystemClassification,
} from "@/lib/products-store";

interface HomeBuySmallBannerProps {
  products?: Product[];
}

export function HomeBuySmallBanner({ products }: HomeBuySmallBannerProps) {
  const catalogProducts = products && products.length > 0 ? products : DEFAULT_PRODUCTS;

  const { commercial: commercialProducts, residence: residenceProducts } = useMemo(
    () => getEligibleShsProducts(catalogProducts),
    [catalogProducts]
  );

  const [selectedSystemType, setSelectedSystemType] =
    useState<ShsSystemClassification>("Residence");
  const [selectedCommercialSlug, setSelectedCommercialSlug] = useState<string>(
    () => commercialProducts[0]?.slug ?? ""
  );
  const [selectedResidenceSlug, setSelectedResidenceSlug] = useState<string>(
    () => residenceProducts[0]?.slug ?? ""
  );
  const [depositPct, setDepositPct] = useState<number>(30);

  // Validate selected product against current eligible SHS products in the active category
  const activeEligibleList =
    selectedSystemType === "Commercial" ? commercialProducts : residenceProducts;
  const activeSelectedSlug =
    selectedSystemType === "Commercial" ? selectedCommercialSlug : selectedResidenceSlug;

  const validatedProduct = useMemo(() => {
    if (!activeSelectedSlug) return null;
    return activeEligibleList.find((p) => p.slug === activeSelectedSlug) ?? null;
  }, [activeEligibleList, activeSelectedSlug]);

  const totalPrice = validatedProduct ? validatedProduct.price : 0;
  const depositAmount = validatedProduct ? Math.round((totalPrice * depositPct) / 100) : 0;
  const remaining = validatedProduct ? totalPrice - depositAmount : 0;
  // 12 months = ~52 weeks (existing approved estimation formula)
  const weeklyPayment = validatedProduct ? Math.round(remaining / 52) : 0;

  const handleSelectCommercialProduct = (slug: string) => {
    setSelectedSystemType("Commercial");
    setSelectedCommercialSlug(slug);
  };

  const handleSelectResidenceProduct = (slug: string) => {
    setSelectedSystemType("Residence");
    setSelectedResidenceSlug(slug);
  };

  return (
    <div className="bg-[#F5B82E] border border-[#D9D9D9] rounded-[24px] sm:rounded-[32px] p-5 sm:p-8 lg:p-11 relative overflow-hidden shadow-sm">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-10 items-center relative">
        {/* Left Column: Scheme Intro (6 cols) */}
        <div className="lg:col-span-6 space-y-4 sm:space-y-5">
          <div className="inline-flex items-center gap-2 bg-black/10 px-3 py-1 rounded-full">
            <span className="w-2 h-2 rounded-full bg-[#3F6B1A]" />
            <span className="text-[11px] sm:text-xs font-bold text-[#1B1C1C] font-heading uppercase tracking-wider">
              Pet-Feb Buy Small Scheme
            </span>
          </div>

          <h2 className="font-heading font-bold text-2xl sm:text-3xl lg:text-4xl text-black tracking-tight leading-tight max-w-[520px]">
            Start with 30 percent. Pay the rest weekly, biweekly or monthly.
          </h2>

          <p className="text-xs sm:text-base text-[#242424] leading-relaxed font-normal max-w-[540px]">
            Clean energy shouldn&apos;t demand exhausting your working capital. Our Buy Small facility enables immediate deployment of Tier-1 Solar Home Systems (SHS) with transparent amortization terms.
          </p>

          <div className="pt-1 sm:pt-2">
            <Link
              href="/buy-small"
              className="px-5 py-3.5 sm:px-6 sm:py-4 rounded-[12px] text-sm sm:text-base font-bold font-heading bg-black border-2 border-[#7BB042] text-[#7BB042] hover:bg-black/90 transition inline-flex items-center gap-2.5 shadow-sm"
            >
              <span>See How Buy Small Works</span>
              <ArrowRight className="w-4 h-4 text-[#7BB042]" />
            </Link>
          </div>
        </div>

        {/* Right Column: Financing Estimator — Black Card (6 cols) */}
        <div className="lg:col-span-6 bg-black border border-white/15 rounded-[20px] p-4 sm:p-6 shadow-xl space-y-4">
          {/* Top Header */}
          <div className="flex items-center justify-between pb-3 border-b border-white/15">
            <span className="text-sm sm:text-base font-bold text-[#F2F7EC] font-heading">
              Financing Estimator
            </span>
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#1E2B14] border border-[#7BB042]/40 text-[#7BB042] font-heading">
              Solar Home System (SHS)
            </span>
          </div>

          {/* System Type & Product Dropdown Rows (Commercial & Residence) */}
          <div className="space-y-2.5">
            {/* Commercial Row */}
            <div
              className={`rounded-[12px] p-2.5 sm:p-3 border transition ${
                selectedSystemType === "Commercial"
                  ? "bg-[#16200D] border-[#7BB042]"
                  : "bg-[#141414] border-white/10"
              }`}
            >
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-3 items-center">
                <button
                  type="button"
                  aria-pressed={selectedSystemType === "Commercial"}
                  onClick={() => setSelectedSystemType("Commercial")}
                  className={`no-btn-slide sm:col-span-4 min-h-[40px] px-4 rounded-full text-[13px] font-bold transition-colors flex items-center justify-center gap-1.5 font-heading cursor-pointer ${
                    selectedSystemType === "Commercial"
                      ? "bg-[#7BB042] text-white shadow-xs"
                      : "bg-[#D6E7C4] text-[#1B1C1C] hover:bg-white"
                  }`}
                >
                  {selectedSystemType === "Commercial" && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-white shrink-0" />
                  )}
                  <span>Commercial</span>
                </button>

                <div className="sm:col-span-8 relative min-w-0">
                  <select
                    aria-label="Select a Commercial SHS product"
                    value={selectedCommercialSlug}
                    onFocus={() => setSelectedSystemType("Commercial")}
                    onChange={(e) => handleSelectCommercialProduct(e.target.value)}
                    disabled={commercialProducts.length === 0}
                    className="w-full min-h-[44px] sm:min-h-0 sm:h-[40px] pl-3 pr-8 rounded-[8px] bg-white text-[#1B1C1C] text-xs font-medium font-sans border border-[#D9D9D9] focus:outline-none focus:ring-2 focus:ring-[#7BB042] appearance-none truncate cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <option value="">
                      {commercialProducts.length > 0
                        ? "Select a Commercial SHS product"
                        : "No Commercial SHS product available"}
                    </option>
                    {commercialProducts.map((product) => (
                      <option key={product.id} value={product.slug}>
                        {product.name} — {formatNaira(product.price)}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-[#5C5C5C] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            </div>

            {/* Residence Row */}
            <div
              className={`rounded-[12px] p-2.5 sm:p-3 border transition ${
                selectedSystemType === "Residence"
                  ? "bg-[#16200D] border-[#7BB042]"
                  : "bg-[#141414] border-white/10"
              }`}
            >
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-3 items-center">
                <button
                  type="button"
                  aria-pressed={selectedSystemType === "Residence"}
                  onClick={() => setSelectedSystemType("Residence")}
                  className={`no-btn-slide sm:col-span-4 min-h-[40px] px-4 rounded-full text-[13px] font-bold transition-colors flex items-center justify-center gap-1.5 font-heading cursor-pointer ${
                    selectedSystemType === "Residence"
                      ? "bg-[#7BB042] text-white shadow-xs"
                      : "bg-[#D6E7C4] text-[#1B1C1C] hover:bg-white"
                  }`}
                >
                  {selectedSystemType === "Residence" && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-white shrink-0" />
                  )}
                  <span>Residence</span>
                </button>

                <div className="sm:col-span-8 relative min-w-0">
                  <select
                    aria-label="Select a Residential SHS product"
                    value={selectedResidenceSlug}
                    onFocus={() => setSelectedSystemType("Residence")}
                    onChange={(e) => handleSelectResidenceProduct(e.target.value)}
                    disabled={residenceProducts.length === 0}
                    className="w-full min-h-[44px] sm:min-h-0 sm:h-[40px] pl-3 pr-8 rounded-[8px] bg-white text-[#1B1C1C] text-xs font-medium font-sans border border-[#D9D9D9] focus:outline-none focus:ring-2 focus:ring-[#7BB042] appearance-none truncate cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <option value="">
                      {residenceProducts.length > 0
                        ? "Select a Residential SHS product"
                        : "No Residential SHS product available"}
                    </option>
                    {residenceProducts.map((product) => (
                      <option key={product.id} value={product.slug}>
                        {product.name} — {formatNaira(product.price)}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-[#5C5C5C] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            </div>
          </div>

          {/* Down Payment Ratio */}
          <div className="space-y-2 pt-1">
            <span className="text-[11px] uppercase tracking-wider font-semibold text-gray-400 font-heading block">
              Down Payment Ratio
            </span>
            <div className="grid grid-cols-3 gap-2">
              {[30, 40, 50].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  aria-pressed={depositPct === pct}
                  onClick={() => setDepositPct(pct)}
                  className={`no-btn-slide min-h-[40px] py-2 px-4 rounded-full text-[13px] transition-colors font-heading cursor-pointer text-center ${
                    depositPct === pct
                      ? "bg-[#7BB042] text-white font-bold shadow-xs"
                      : "bg-[#1A1A1A] border border-white/10 text-gray-300 font-medium hover:bg-white/10"
                  }`}
                >
                  {pct}% {depositPct === pct ? "Deposit" : ""}
                </button>
              ))}
            </div>
          </div>

          {/* Calculation Breakdown Table */}
          {validatedProduct ? (
            <div className="bg-[#141414] border border-white/10 rounded-[12px] p-3.5 space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
                <span className="text-gray-400 text-xs">Selected System:</span>
                <span className="font-semibold text-white text-xs font-heading text-right truncate max-w-[230px]">
                  {validatedProduct.name} ({formatNaira(validatedProduct.price)})
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#F2F7EC] text-xs sm:text-sm">
                  Initial Deposit ({depositPct}%):
                </span>
                <span className="font-bold text-[#F5B82E] text-sm sm:text-base font-heading">
                  {formatNaira(depositAmount)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#F2F7EC] text-xs sm:text-sm">
                  Repayment Schedule:
                </span>
                <span className="bg-[#E8F3DA] text-[#3F6B1A] text-xs font-bold font-heading px-2.5 py-0.5 rounded-full">
                  {formatNaira(weeklyPayment)} / week
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-400 text-xs">Structured Tenure:</span>
                <span className="font-semibold text-[#D6E7C4] text-xs font-heading">
                  12 Months Amortized (52 weeks)
                </span>
              </div>
            </div>
          ) : (
            <div className="bg-[#141414] border border-white/10 rounded-[12px] p-4 text-center">
              <p className="text-xs text-[#D6E7C4] font-sans">
                Please select an available {selectedSystemType} SHS product above to calculate your
                payment estimate.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
