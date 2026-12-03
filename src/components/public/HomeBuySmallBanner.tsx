"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { ChevronDown, ArrowRight, CheckCircle2, Building2, Home, CalendarClock } from "lucide-react";
import { formatNaira, type Product } from "@/lib/public-types";
import {
  DEFAULT_PRODUCTS,
  getEligibleShsProducts,
  type ShsSystemClassification,
} from "@/lib/products-store";

interface HomeBuySmallBannerProps {
  products?: Product[];
}

type RepaymentCadence = "weekly" | "biweekly" | "monthly";

const CADENCE_CONFIG: Record<
  RepaymentCadence,
  { label: string; periods: number; unitLabel: string; tenureText: string }
> = {
  weekly: {
    label: "Weekly",
    periods: 52,
    unitLabel: "week",
    tenureText: "12 Months (52 weekly payments)",
  },
  biweekly: {
    label: "Bi-weekly",
    periods: 26,
    unitLabel: "2 weeks",
    tenureText: "12 Months (26 bi-weekly payments)",
  },
  monthly: {
    label: "Monthly",
    periods: 12,
    unitLabel: "month",
    tenureText: "12 Months (12 monthly payments)",
  },
};

export function HomeBuySmallBanner({ products }: HomeBuySmallBannerProps) {
  const catalogProducts = products && products.length > 0 ? products : DEFAULT_PRODUCTS;

  const { commercial: commercialProducts, residence: residenceProducts } = useMemo(
    () => getEligibleShsProducts(catalogProducts),
    [catalogProducts]
  );

  const [selectedSystemType, setSelectedSystemType] = useState<ShsSystemClassification>(() =>
    residenceProducts.length > 0 ? "Residence" : commercialProducts.length > 0 ? "Commercial" : "Residence"
  );
  const [selectedCommercialSlug, setSelectedCommercialSlug] = useState<string>(
    () => commercialProducts[0]?.slug ?? ""
  );
  const [selectedResidenceSlug, setSelectedResidenceSlug] = useState<string>(
    () => residenceProducts[0]?.slug ?? ""
  );
  const [depositPct, setDepositPct] = useState<number>(30);
  const [cadence, setCadence] = useState<RepaymentCadence>("weekly");

  // Validate selected product against current eligible SHS products in the active category
  const activeEligibleList =
    selectedSystemType === "Commercial" ? commercialProducts : residenceProducts;
  const activeSelectedSlug =
    selectedSystemType === "Commercial" ? selectedCommercialSlug : selectedResidenceSlug;

  const validatedProduct = useMemo(() => {
    if (activeEligibleList.length === 0) return null;
    if (!activeSelectedSlug) return activeEligibleList[0] ?? null;
    return activeEligibleList.find((p) => p.slug === activeSelectedSlug) ?? activeEligibleList[0] ?? null;
  }, [activeEligibleList, activeSelectedSlug]);

  const totalPrice = validatedProduct ? validatedProduct.price : 0;
  const depositAmount = validatedProduct ? Math.round((totalPrice * depositPct) / 100) : 0;
  const remainingBalance = validatedProduct ? totalPrice - depositAmount : 0;
  const cadenceMeta = CADENCE_CONFIG[cadence];
  const installmentAmount = validatedProduct
    ? Math.round(remainingBalance / cadenceMeta.periods)
    : 0;

  const handleSelectProduct = (slug: string) => {
    if (selectedSystemType === "Commercial") {
      setSelectedCommercialSlug(slug);
    } else {
      setSelectedResidenceSlug(slug);
    }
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

        {/* Right Column: Enhanced Financing Estimator — Black Card (6 cols) */}
        <div className="lg:col-span-6 bg-black border border-white/15 rounded-[20px] p-4 sm:p-6 shadow-xl space-y-4">
          {/* Top Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/15">
            <span className="text-sm sm:text-base font-bold text-[#F2F7EC] font-heading">
              Financing Estimator
            </span>
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#1E2B14] border border-[#7BB042]/40 text-[#7BB042] font-heading">
              Solar Home System (SHS)
            </span>
          </div>

          {/* System Classification Tabs + Active Package Selector */}
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 p-1 rounded-[12px] bg-[#141414] border border-white/10">
              <button
                type="button"
                aria-pressed={selectedSystemType === "Residence"}
                onClick={() => setSelectedSystemType("Residence")}
                className={`no-btn-slide min-h-[40px] px-3 rounded-[9px] text-xs sm:text-[13px] font-bold transition-colors flex items-center justify-center gap-1.5 font-heading cursor-pointer ${
                  selectedSystemType === "Residence"
                    ? "bg-[#7BB042] text-white shadow-xs"
                    : "text-gray-300 hover:bg-white/5 hover:text-white"
                }`}
              >
                <Home className="w-3.5 h-3.5 shrink-0" />
                <span>Residence</span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                    selectedSystemType === "Residence"
                      ? "bg-black/20 text-white"
                      : "bg-white/10 text-gray-400"
                  }`}
                >
                  {residenceProducts.length}
                </span>
              </button>

              <button
                type="button"
                aria-pressed={selectedSystemType === "Commercial"}
                onClick={() => setSelectedSystemType("Commercial")}
                className={`no-btn-slide min-h-[40px] px-3 rounded-[9px] text-xs sm:text-[13px] font-bold transition-colors flex items-center justify-center gap-1.5 font-heading cursor-pointer ${
                  selectedSystemType === "Commercial"
                    ? "bg-[#7BB042] text-white shadow-xs"
                    : "text-gray-300 hover:bg-white/5 hover:text-white"
                }`}
              >
                <Building2 className="w-3.5 h-3.5 shrink-0" />
                <span>Commercial</span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                    selectedSystemType === "Commercial"
                      ? "bg-black/20 text-white"
                      : "bg-white/10 text-gray-400"
                  }`}
                >
                  {commercialProducts.length}
                </span>
              </button>
            </div>

            {activeEligibleList.length > 0 ? (
              <div className="space-y-1.5">
                <label
                  htmlFor="home-estimator-product"
                  className="text-[11px] uppercase tracking-wider font-semibold text-gray-400 font-heading block"
                >
                  Select {selectedSystemType} System
                </label>
                <div className="relative">
                  <select
                    id="home-estimator-product"
                    aria-label={`Select a ${selectedSystemType} SHS product`}
                    value={validatedProduct?.slug ?? ""}
                    onChange={(e) => handleSelectProduct(e.target.value)}
                    className="w-full h-[44px] pl-3.5 pr-9 rounded-[10px] bg-white text-[#1B1C1C] text-xs sm:text-sm font-semibold font-sans border border-[#D9D9D9] focus:outline-none focus:ring-2 focus:ring-[#7BB042] appearance-none cursor-pointer"
                  >
                    {activeEligibleList.map((product) => (
                      <option key={product.id} value={product.slug}>
                        {product.name} — {formatNaira(product.price)}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-[#5C5C5C] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            ) : (
              <div className="rounded-[10px] bg-[#141414] border border-white/10 px-3.5 py-3 text-xs text-gray-300 flex items-center justify-between gap-3">
                <span>
                  No {selectedSystemType} SHS packages currently in stock.
                </span>
                {selectedSystemType === "Commercial" && residenceProducts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedSystemType("Residence")}
                    className="no-btn-slide text-[#7BB042] font-heading font-bold whitespace-nowrap hover:underline cursor-pointer"
                  >
                    View Residence ({residenceProducts.length})
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Down Payment Ratio + Repayment Cadence Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-0.5">
            <div className="space-y-1.5">
              <span className="text-[11px] uppercase tracking-wider font-semibold text-gray-400 font-heading block">
                Down Payment Ratio
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {[30, 40, 50].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    aria-pressed={depositPct === pct}
                    onClick={() => setDepositPct(pct)}
                    className={`no-btn-slide h-[38px] px-2 rounded-[9px] text-xs whitespace-nowrap transition-colors font-heading cursor-pointer flex items-center justify-center gap-1 ${
                      depositPct === pct
                        ? "bg-[#7BB042] text-white font-bold shadow-xs"
                        : "bg-[#1A1A1A] border border-white/10 text-gray-300 font-medium hover:bg-white/10"
                    }`}
                  >
                    {depositPct === pct && <CheckCircle2 className="w-3 h-3 shrink-0" />}
                    <span>{pct}%</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] uppercase tracking-wider font-semibold text-gray-400 font-heading block">
                Repayment Frequency
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(Object.keys(CADENCE_CONFIG) as RepaymentCadence[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={cadence === key}
                    onClick={() => setCadence(key)}
                    className={`no-btn-slide h-[38px] px-2 rounded-[9px] text-xs whitespace-nowrap transition-colors font-heading cursor-pointer flex items-center justify-center ${
                      cadence === key
                        ? "bg-[#F5B82E] text-black font-bold shadow-xs"
                        : "bg-[#1A1A1A] border border-white/10 text-gray-300 font-medium hover:bg-white/10"
                    }`}
                  >
                    {CADENCE_CONFIG[key].label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Calculation Breakdown Card */}
          {validatedProduct ? (
            <div className="bg-[#141414] border border-white/10 rounded-[14px] p-4 space-y-3 text-sm">
              {/* Product Name & Full Price */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 pb-2.5 border-b border-white/10">
                <span className="font-semibold text-white text-xs sm:text-sm font-heading leading-snug">
                  {validatedProduct.name}
                </span>
                <span className="text-xs font-bold text-[#D6E7C4] font-heading whitespace-nowrap">
                  Total: {formatNaira(validatedProduct.price)}
                </span>
              </div>

              {/* Deposit & Financed Balance */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-[10px] bg-black/50 border border-white/10 p-2.5">
                  <span className="text-[11px] text-gray-400 block">
                    Initial Deposit ({depositPct}%)
                  </span>
                  <span className="font-bold text-[#F5B82E] text-sm sm:text-base font-heading mt-0.5 block">
                    {formatNaira(depositAmount)}
                  </span>
                </div>
                <div className="rounded-[10px] bg-black/50 border border-white/10 p-2.5">
                  <span className="text-[11px] text-gray-400 block">
                    Balance ({100 - depositPct}%)
                  </span>
                  <span className="font-bold text-white text-sm sm:text-base font-heading mt-0.5 block">
                    {formatNaira(remainingBalance)}
                  </span>
                </div>
              </div>

              {/* Highlighted Installment + Tenure */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-1.5 text-xs text-[#D6E7C4]">
                  <CalendarClock className="w-3.5 h-3.5 text-[#7BB042] shrink-0" />
                  <span>{cadenceMeta.tenureText}</span>
                </div>
                <span className="bg-[#E8F3DA] text-[#23410C] text-xs sm:text-sm font-bold font-heading px-3 py-1 rounded-full whitespace-nowrap">
                  {formatNaira(installmentAmount)} / {cadenceMeta.unitLabel}
                </span>
              </div>

              {/* Quick Apply CTA */}
              <Link
                href={`/buy-small?product=${encodeURIComponent(validatedProduct.slug)}&deposit=${depositPct}`}
                className="w-full h-[40px] rounded-[10px] bg-[#47701E] hover:bg-[#3B5E18] text-white font-heading font-bold text-xs sm:text-[13px] transition flex items-center justify-center gap-2 mt-1"
              >
                <span>Apply for This Plan</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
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
