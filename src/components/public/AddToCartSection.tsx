"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ShoppingCart,
  Check,
  Plus,
  Minus,
  ShieldCheck,
  Lock,
  PackagePlus,
  AlertCircle,
  MessageCircle,
  Zap,
} from "lucide-react";
import { useCart } from "@/lib/cart-context";
import { formatNaira } from "@/lib/public-types";
import { isShsCategory } from "@/lib/products-store";
import { trackEvent } from "@/lib/analytics";
import { PublicStockBadge } from "@/components/public/PublicStockBadge";
import {
  BULK_ORDER_WHATSAPP_URL,
  MAX_CART_QUANTITY,
  MIN_CART_QUANTITY,
} from "@/lib/cart-validation";
import {
  resolvePublicStockStatus,
  type PublicStockStatus,
} from "@/services/inventory";

interface CompatibleAccessoryItem {
  id: string;
  name: string;
  description?: string | null;
  price: number;
  image_url?: string | null;
}

interface AddToCartSectionProps {
  product: {
    id: string;
    name: string;
    slug: string;
    description?: string | null;
    price: number;
    in_stock: boolean;
    stock_status?: PublicStockStatus | null;
    category: string;
    imageUrl?: string | null;
    specs?: Record<string, string>;
  };
  compatibilityBundle?: CompatibleAccessoryItem | null;
  accessories?: CompatibleAccessoryItem[];
}

export function AddToCartSection({
  product,
  compatibilityBundle = null,
  accessories = [],
}: AddToCartSectionProps) {
  const router = useRouter();
  const { addItem } = useCart();
  const [quantity, setQuantity] = useState(1);
  const [justAdded, setJustAdded] = useState(false);
  const [isBuyingNow, setIsBuyingNow] = useState(false);

  // Single source of truth: actual product category determines SHS eligibility
  const isShs = isShsCategory(product.category);
  const stockStatus = resolvePublicStockStatus({
    in_stock: product.in_stock,
    stock_status: product.stock_status,
  });
  const isOutOfStock = stockStatus === "out_of_stock";

  // Resolve assigned Compatibility Bundle Accessory for SHS products
  const shsBundleItems: CompatibleAccessoryItem[] = (() => {
    if (!isShs) return [];
    const map = new Map<string, CompatibleAccessoryItem>();
    if (compatibilityBundle) {
      map.set(compatibilityBundle.id, compatibilityBundle);
    }
    for (const acc of accessories) {
      if (!map.has(acc.id)) {
        map.set(acc.id, acc);
      }
    }
    return Array.from(map.values());
  })();

  // Buy Small interactive states
  const [depositPct, setDepositPct] = useState<30 | 40 | 50>(30);
  const [frequency, setFrequency] = useState<"Weekly" | "Bi-weekly" | "Monthly">("Weekly");

  const executeAddToCart = () => {
    if (isOutOfStock) return;
    const safeQuantity = Math.max(
      MIN_CART_QUANTITY,
      Math.min(MAX_CART_QUANTITY, Math.trunc(quantity))
    );

    trackEvent({
      event: "add_to_cart",
      item_id: product.id,
      item_name: product.name,
      price: product.price,
      quantity: safeQuantity,
    });

    // Add main solar product (compatibility bundle is automatically included with SHS products, never added as a separate cart item)
    addItem(
      {
        id: product.id,
        name: product.name,
        slug: product.slug,
        price: product.price,
        imageUrl: product.imageUrl,
        category: product.category,
        specsSummary:
          isShs && shsBundleItems.length > 0
            ? `Includes Compatibility Bundle (${shsBundleItems.map((a) => a.name).join(", ")})`
            : undefined,
      },
      safeQuantity
    );

    setJustAdded(true);
    setTimeout(() => {
      setJustAdded(false);
    }, 4000);
  };

  const handleBuyNow = () => {
    if (isOutOfStock || isBuyingNow) return;
    setIsBuyingNow(true);
    executeAddToCart();
    router.push("/checkout");
  };

  // Buy Small dynamic calculations
  const depositAmount = Math.round((product.price * depositPct) / 100);
  const remaining = product.price - depositAmount;
  const weeklyRate = Math.round(remaining / 52);
  const biweeklyRate = weeklyRate * 2;
  const monthlyRate = Math.round(remaining / 12);

  const displayInstallmentRate =
    frequency === "Weekly"
      ? `${formatNaira(weeklyRate)} / week`
      : frequency === "Bi-weekly"
      ? `${formatNaira(biweeklyRate)} / bi-week`
      : `${formatNaira(monthlyRate)} / month`;

  // Capacity-aware specification helpers
  const determineRatedOutput = (): string => {
    if (product.specs?.["Rated Output"]) return product.specs["Rated Output"];
    if (product.specs?.["ratedPower"]) return product.specs["ratedPower"];
    if (product.specs?.["Output"]) return product.specs["Output"];
    if (product.specs?.["nominalCapacity"]) return product.specs["nominalCapacity"];
    if (product.specs?.["energyCapacity"]) return product.specs["energyCapacity"];
    if (product.specs?.["capacity"]) return product.specs["capacity"];
    if (product.specs?.["maxChargeCurrent"]) return product.specs["maxChargeCurrent"];
    if (product.specs?.["lightOutput"]) return product.specs["lightOutput"].split(" ")[0] + " lm";
    if (product.specs?.["inverter"]) {
      const match = product.specs["inverter"].match(/(\d+(?:\.\d+)?\s*(?:kVA|kW))/i);
      if (match) return match[1];
    }
    const nameMatch = product.name.match(/(\d+(?:\.\d+)?\s*(?:kVA|kW|kWh|W|Ah|A))/i);
    if (nameMatch) return nameMatch[1];
    return "Certified Spec";
  };

  const determineNominalBus = (): string => {
    if (product.specs?.["Nominal Bus"]) return product.specs["Nominal Bus"];
    if (product.specs?.["batteryVoltage"]) return product.specs["batteryVoltage"];
    if (product.specs?.["nominalVoltage"]) return product.specs["nominalVoltage"].split("/")[0].trim();
    if (product.specs?.["Battery Voltage"]) return product.specs["Battery Voltage"];
    if (product.specs?.["Voltage"]) return product.specs["Voltage"];
    if (product.name.toLowerCase().includes("1kva")) return "12V DC";
    if (product.name.toLowerCase().includes("3kva")) return "24V DC";
    if (product.name.toLowerCase().includes("5kva") || product.name.toLowerCase().includes("5kw")) return "48V DC";
    if (product.name.toLowerCase().includes("10kva") || product.name.toLowerCase().includes("10kw")) return "48V DC";
    return "Standard Bus";
  };

  const determineEfficiency = (): string => {
    if (product.specs?.["Efficiency"]) return product.specs["Efficiency"];
    if (product.specs?.["peakEfficiency"]) return product.specs["peakEfficiency"];
    if (product.specs?.["mpptEfficiency"]) return product.specs["mpptEfficiency"];
    if (product.specs?.["moduleEfficiency"]) return product.specs["moduleEfficiency"];
    if (product.specs?.["Max Efficiency"]) return product.specs["Max Efficiency"];
    return "≥ 95%";
  };

  const determineWarranty = (): string => {
    if (product.specs?.["warranty"]) {
      return product.specs["warranty"].replace(/Warranty/i, "").trim() || product.specs["warranty"];
    }
    if (product.specs?.["Warranty"]) return product.specs["Warranty"];
    if (product.name.toLowerCase().includes("1kva")) return "2 Years";
    if (product.name.toLowerCase().includes("3kva")) return "3 Years";
    if (product.name.toLowerCase().includes("5kva") || product.name.toLowerCase().includes("5kw")) return "5 Years";
    return "Verified";
  };

  const ratedOutput = determineRatedOutput();
  const nominalBus = determineNominalBus();
  const efficiency = determineEfficiency();
  const warranty = determineWarranty();

  const whatsappMessage = encodeURIComponent(
    `Hello Pet-Feb Solar, I am interested in the ${product.name} (₦${product.price.toLocaleString("en-NG")}) and would like to make an enquiry regarding installation and delivery.`
  );
  const whatsappUrl = `https://wa.me/2348135854054?text=${whatsappMessage}`;

  return (
    <div className="flex flex-col gap-5 items-start w-full">
      {/* ── 1. Top Meta Row (Category Pill + Stock Badge) & Title ────────── */}
      <div className="w-full space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <span className="inline-flex items-center gap-2 font-heading font-bold text-[11px] sm:text-xs uppercase tracking-wider text-white bg-[#1B1C1C] px-3.5 py-1.5 rounded-full">
            <span className="w-2 h-2 rounded-full bg-[#F5B82E] shrink-0" aria-hidden="true" />
            <span>{product.category}</span>
          </span>

          <PublicStockBadge
            inStock={product.in_stock}
            stockStatus={product.stock_status}
            size="md"
            className="shrink-0"
          />
        </div>

        <h1 className="font-heading font-bold text-[24px] sm:text-[28px] lg:text-[32px] text-[#111827] leading-[1.2] tracking-tight">
          {product.name}
        </h1>

        {product.description && (
          <p className="font-sans text-xs sm:text-sm text-gray-600 leading-relaxed">
            {product.description}
          </p>
        )}
      </div>

      {/* ── 2. Quick Highlights Strip (4 Key Metrics at a Glance) ────────── */}
      <div className="w-full bg-[#F8F9FA] border border-gray-200/90 rounded-[16px] p-2.5 sm:p-3 grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-0 sm:divide-x divide-gray-200">
        <div className="flex flex-col items-center justify-center p-2 text-center bg-white sm:bg-transparent rounded-[10px] sm:rounded-none border border-gray-100 sm:border-0">
          <span className="font-heading font-semibold text-[10px] text-gray-500 uppercase tracking-wider">
            RATED CAPACITY
          </span>
          <span className="font-heading font-bold text-sm sm:text-[15px] text-[#1B1C1C] mt-0.5 leading-tight truncate max-w-full">
            {ratedOutput}
          </span>
        </div>

        <div className="flex flex-col items-center justify-center p-2 text-center bg-white sm:bg-transparent rounded-[10px] sm:rounded-none border border-gray-100 sm:border-0">
          <span className="font-heading font-semibold text-[10px] text-gray-500 uppercase tracking-wider">
            SYSTEM BUS
          </span>
          <span className="font-heading font-bold text-sm sm:text-[15px] text-[#1B1C1C] mt-0.5 leading-tight truncate max-w-full">
            {nominalBus}
          </span>
        </div>

        <div className="flex flex-col items-center justify-center p-2 text-center bg-white sm:bg-transparent rounded-[10px] sm:rounded-none border border-gray-100 sm:border-0">
          <span className="font-heading font-semibold text-[10px] text-gray-500 uppercase tracking-wider">
            EFFICIENCY
          </span>
          <span className="font-heading font-bold text-sm sm:text-[15px] text-[#3F6B1A] mt-0.5 leading-tight truncate max-w-full">
            {efficiency}
          </span>
        </div>

        <div className="flex flex-col items-center justify-center p-2 text-center bg-white sm:bg-transparent rounded-[10px] sm:rounded-none border border-gray-100 sm:border-0">
          <span className="font-heading font-semibold text-[10px] text-gray-500 uppercase tracking-wider">
            WARRANTY
          </span>
          <span className="font-heading font-bold text-sm sm:text-[15px] text-[#1B1C1C] mt-0.5 leading-tight truncate max-w-full">
            {warranty}
          </span>
        </div>
      </div>

      {/* ── 3. Pricing, Compatibility Bundle & Primary Purchase Box ──────── */}
      <div className="w-full rounded-[20px] border border-gray-200 bg-[#FCFDFB] p-4 sm:p-5 space-y-4 shadow-2xs">
        {/* Price Row */}
        <div className="flex flex-wrap items-end justify-between gap-2 pb-3.5 border-b border-gray-200/80">
          <div>
            <span className="font-sans text-[11px] text-gray-500 uppercase tracking-wider font-semibold block">
              Unit Equipment Price (VAT Inclusive)
            </span>
            <span className="font-heading font-bold text-[28px] sm:text-[34px] text-[#1B1C1C] tracking-[-0.8px] leading-none mt-1 block">
              {formatNaira(product.price)}
            </span>
          </div>
          <span className="text-xs font-sans text-gray-500 font-medium">
            Min. Order: 1 unit
          </span>
        </div>

        {/* Compatibility Bundle Accessory Section (Category-Based Rules) */}
        {isShs ? (
          shsBundleItems.length > 0 ? (
            <div className="p-3.5 rounded-xl bg-[#F2F7EC] border border-[#D6E7C4] space-y-2 w-full">
              <div className="flex items-center justify-between text-xs sm:text-sm">
                <span className="font-bold text-gray-900 flex items-center gap-1.5 font-heading">
                  <PackagePlus className="w-4 h-4 text-[#3F6B1A]" />
                  Compatibility Bundle Accessory
                </span>
                <span className="text-[11px] font-heading font-semibold px-2.5 py-0.5 rounded-full bg-[#E8F3DA] text-[#3F6B1A]">
                  Included automatically
                </span>
              </div>

              <div className="space-y-1.5">
                {shsBundleItems.map((acc) => (
                  <div
                    key={acc.id}
                    className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border border-[#D6E7C4] bg-white text-xs sm:text-[13px] text-gray-900"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-4 h-4 rounded-full bg-[#E8F3DA] flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3 text-[#3F6B1A] stroke-[2.5]" />
                      </span>
                      <span className="font-semibold truncate">{acc.name}</span>
                    </div>
                    <span className="text-[11px] font-semibold text-[#3F6B1A] shrink-0 font-heading">
                      Included
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-amber-50/90 border border-amber-200 space-y-1 w-full">
              <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                <span className="font-bold text-amber-950 flex items-center gap-1.5 font-heading">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                  Compatibility Bundle Accessory
                </span>
                <span className="text-[11px] font-heading font-semibold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900">
                  Flagged for Admin Attention
                </span>
              </div>
              <p className="text-xs text-amber-900/90 font-sans">
                No Compatibility Bundle Accessory has been assigned to this Solar Home System (SHS) product yet. Please assign an accessory in the Admin Dashboard.
              </p>
            </div>
          )
        ) : (
          <div className="px-3.5 py-2.5 rounded-xl bg-[#F4F6F3] border border-gray-200/90 flex items-center justify-between gap-3 w-full">
            <span className="font-heading font-semibold text-xs sm:text-[13px] text-[#4B5563] flex items-center gap-1.5">
              <PackagePlus className="w-4 h-4 text-gray-400 shrink-0" />
              Compatibility Bundle Accessory
            </span>
            <span className="font-heading font-bold text-xs text-[#111827] bg-white border border-gray-300 px-2.5 py-0.5 rounded-md">
              N/A
            </span>
          </div>
        )}

        {/* Quantity Stepper & Primary Action Buttons */}
        {!isOutOfStock ? (
          <div className="space-y-2.5 w-full">
            <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3 items-stretch sm:items-center w-full">
              {/* Stepper (1..10 max per online order) */}
              <div className="flex items-center justify-between w-full sm:w-[122px] h-[50px] min-h-[50px] shrink-0 bg-white border border-[#D9D9D9] rounded-[12px] px-1.5">
                <button
                  type="button"
                  disabled={quantity <= MIN_CART_QUANTITY}
                  onClick={() =>
                    setQuantity((q) => Math.max(MIN_CART_QUANTITY, q - 1))
                  }
                  className="no-btn-slide bg-[#F4F6F3] flex items-center justify-center rounded-[8px] w-[36px] h-[36px] cursor-pointer hover:bg-gray-200 active:scale-95 transition text-[#111827] shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                  aria-label="Decrease quantity"
                >
                  <Minus className="w-4 h-4 stroke-[2.2]" />
                </button>

                <span className="font-heading font-bold text-[15px] text-[#111827] px-2 text-center min-w-[26px] select-none">
                  {quantity}
                </span>

                <button
                  type="button"
                  disabled={quantity >= MAX_CART_QUANTITY}
                  onClick={() =>
                    setQuantity((q) => Math.min(MAX_CART_QUANTITY, q + 1))
                  }
                  className="no-btn-slide bg-[#F4F6F3] flex items-center justify-center rounded-[8px] w-[36px] h-[36px] cursor-pointer hover:bg-gray-200 active:scale-95 transition text-[#111827] shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                  aria-label="Increase quantity"
                >
                  <Plus className="w-4 h-4 stroke-[2.2]" />
                </button>
              </div>

              {/* Add to Cart CTA */}
              <button
                type="button"
                onClick={executeAddToCart}
                className={`w-full sm:flex-1 h-[50px] min-h-[50px] shrink-0 px-4 rounded-[12px] flex items-center justify-center gap-2 shadow-xs transition-all duration-200 font-heading font-bold text-sm sm:text-[15px] cursor-pointer active:scale-98 group ${
                  justAdded
                    ? "bg-[#3F6B1A] text-white"
                    : "bg-[#F5B82E] hover:bg-black hover:text-white text-[#111827]"
                }`}
              >
                {justAdded ? (
                  <>
                    <Check className="w-4 h-4 text-white shrink-0" />
                    <span>Added ({quantity})</span>
                  </>
                ) : (
                  <>
                    <ShoppingCart className="w-4 h-4 text-current group-hover:text-white transition-colors duration-200 shrink-0" />
                    <span className="text-current group-hover:text-white transition-colors duration-200">
                      Add to Cart
                    </span>
                  </>
                )}
              </button>

              {/* Buy Now Direct CTA */}
              <button
                type="button"
                onClick={handleBuyNow}
                disabled={isBuyingNow}
                className="w-full sm:flex-1 h-[50px] min-h-[50px] shrink-0 px-4 rounded-[12px] bg-black text-white hover:bg-gray-900 transition font-heading font-bold text-sm sm:text-[15px] flex items-center justify-center gap-2 cursor-pointer shadow-xs active:scale-98 disabled:opacity-60"
              >
                <Zap className="w-4 h-4 text-[#F5B82E]" />
                <span>{isBuyingNow ? "Redirecting..." : "Buy Now"}</span>
              </button>
            </div>

            {/* Bulk Order Notice when reaching 10-unit online cap */}
            {quantity >= MAX_CART_QUANTITY && (
              <div className="rounded-lg border border-[#F5B82E] bg-[#FDF0CC] px-3.5 py-2 text-xs text-[#8A5A00] flex flex-wrap items-center justify-between gap-2">
                <span>
                  Online orders are capped at {MAX_CART_QUANTITY} units per product. Need a bulk order?
                </span>
                <a
                  href={BULK_ORDER_WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-heading font-bold text-black underline"
                >
                  Contact Sales Team
                </a>
              </div>
            )}

            {/* Direct WhatsApp Product Enquiry Button */}
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[44px] py-2 px-4 rounded-[12px] border border-gray-300 hover:border-gray-400 bg-white hover:bg-gray-50 text-[#1B1C1C] flex items-center justify-center gap-2 font-heading font-semibold text-xs sm:text-[13px] transition cursor-pointer"
            >
              <MessageCircle className="w-4 h-4 text-[#25D366]" />
              <span>Ask About This Product on WhatsApp</span>
            </a>
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-[#FCE8E6] border border-[#F8B4B4] text-xs sm:text-sm text-[#B3261E] space-y-2 w-full">
            <p className="font-semibold flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 text-[#B3261E] shrink-0" />
              This product is currently Out of Stock.
            </p>
            <p className="text-[#333333]">
              Contact our sales engineering team via WhatsApp or phone to check upcoming restock availability and lead times.
            </p>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#25D366] text-white rounded-lg text-xs font-heading font-bold hover:bg-[#20ba59] transition"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Enquire on WhatsApp</span>
            </a>
          </div>
        )}

        {/* Post-add Banner Toast */}
        {justAdded && (
          <div className="p-3 rounded-xl bg-[#E8F3DA] border border-[#7BB042] text-xs sm:text-sm text-[#3F6B1A] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 animate-in fade-in-50 w-full">
            <span className="font-semibold flex items-center gap-1.5">
              <Check className="w-4 h-4 text-[#7BB042] shrink-0" />
              Item added to your shopping cart!
            </span>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <Link
                href="/cart"
                className="flex-1 sm:flex-initial px-3.5 py-1.5 rounded-lg bg-white border border-[#D9D9D9] font-heading font-semibold text-xs text-gray-900 hover:bg-gray-50 transition inline-flex items-center justify-center"
              >
                View Cart
              </Link>
              <Link
                href="/checkout"
                className="flex-1 sm:flex-initial px-3.5 py-1.5 rounded-lg bg-[#7BB042] font-heading font-bold text-xs text-white hover:bg-[#6aa035] transition inline-flex items-center justify-center"
              >
                Checkout
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* ── 4. Buy Small Financing Panel — SHS Products Only ─────────────── */}
      {isShs && (
        <div className="bg-[#F5B82E] border border-[rgba(123,176,66,0.3)] rounded-[18px] p-4 sm:p-5 flex flex-col gap-3.5 w-full shadow-xs">
          {/* Top title and Zero Collateral Badge */}
          <div className="flex flex-wrap items-center justify-between gap-2 w-full">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="bg-black rounded-[8px] size-[32px] flex items-center justify-center shrink-0">
                <span className="font-bold text-white text-[12px]">BS</span>
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-heading font-bold text-sm sm:text-[15px] text-[#1B1C1C] leading-snug">
                  Pay from {displayInstallmentRate}
                </span>
                <span className="font-medium text-xs text-[#242424] leading-snug">
                  Buy Small Flexible Scheme (Estimated)
                </span>
              </div>
            </div>

            <div className="bg-black border border-[#D9D9D9] rounded-full px-2.5 py-1 shrink-0">
              <span className="font-heading font-bold text-[10px] text-white tracking-[0.5px] uppercase">
                ZERO ASSET COLLATERAL
              </span>
            </div>
          </div>

          {/* Deposit Selector Chips */}
          <div className="flex flex-col gap-1.5 w-full">
            <span className="font-heading font-semibold text-xs text-[#242424]">
              Select Downpayment Deposit:
            </span>
            <div className="grid grid-cols-3 gap-2 w-full">
              {([30, 40, 50] as const).map((pct) => {
                const chipDeposit = Math.round((product.price * pct) / 100);
                const compactDeposit =
                  chipDeposit >= 1_000_000
                    ? `₦${(chipDeposit / 1_000_000).toFixed(1)}M`
                    : `₦${Math.round(chipDeposit / 1000).toLocaleString("en-NG")}k`;
                const isSelected = depositPct === pct;
                return (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setDepositPct(pct)}
                    className={`min-h-[38px] py-1.5 px-2 rounded-[10px] text-xs transition text-center cursor-pointer font-heading flex items-center justify-center ${
                      isSelected
                        ? "bg-black text-[#F2F7EC] font-bold shadow-xs"
                        : "bg-white border border-[#D9D9D9] text-[#1B1C1C] font-semibold hover:bg-gray-50"
                    }`}
                  >
                    {pct}% ({compactDeposit})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Payment Frequency Chips */}
          <div className="flex flex-wrap items-center justify-between gap-2 w-full">
            <span className="font-heading font-semibold text-xs text-[#242424] shrink-0">
              Frequency:
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {(["Weekly", "Bi-weekly", "Monthly"] as const).map((freq) => {
                const isSelected = frequency === freq;
                return (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setFrequency(freq)}
                    className={`min-h-[32px] text-xs transition rounded-full cursor-pointer font-heading inline-flex items-center justify-center ${
                      isSelected
                        ? "bg-black text-white font-semibold px-3 py-1"
                        : "bg-white border border-[#D9D9D9] text-[#333333] font-medium px-3 py-1 hover:bg-gray-50"
                    }`}
                  >
                    {freq}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Segmented 10-Step Power Meter Visual */}
          <div className="flex flex-col gap-1 w-full">
            <div className="flex items-center justify-between text-[11px] w-full">
              <span className="font-heading font-semibold text-[#242424]">
                Deposit Ratio Meter
              </span>
              <span className="font-heading font-bold text-[#1F3A0B]">
                {depositPct}% Locked ({depositPct / 10}/10 blocks)
              </span>
            </div>

            <div className="flex gap-1 items-center w-full">
              {Array.from({ length: 10 }).map((_, i) => {
                const isFilled = i < depositPct / 10;
                return (
                  <div
                    key={i}
                    className={`flex-1 h-[7px] rounded-xs transition-colors duration-200 ${
                      isFilled ? "bg-[#1B1C1C]" : "bg-white/75"
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {/* CTA Button — Hidden/Replaced when product is Out of Stock */}
          {isOutOfStock ? (
            <div className="rounded-[12px] bg-white border border-[#F8B4B4] px-4 py-3 text-xs text-[#B3261E] font-medium text-center">
              Buy Small applications are unavailable while this product is Out of Stock. Contact our sales team for restock dates.
            </div>
          ) : (
            <Link
              href={`/buy-small?product=${encodeURIComponent(product.slug)}`}
              className="bg-black border-2 border-[#7BB042] text-[#F2F7EC] font-heading font-bold text-sm rounded-[12px] min-h-[46px] px-5 py-2.5 flex items-center justify-center hover:bg-gray-900 transition text-center w-full shadow-sm"
            >
              See how Buy Small works
            </Link>
          )}
        </div>
      )}

      {/* ── 5. Compact Trust Strip ───────────────────────────────────────── */}
      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-gray-200 w-full text-center">
        <div className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg bg-[#F8F9FA]">
          <ShieldCheck className="w-4 h-4 text-[#3F6B1A] shrink-0" />
          <span className="font-heading font-semibold text-[11px] sm:text-xs text-[#1B1C1C]">
            Verified Warranty
          </span>
        </div>
        <div className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg bg-[#F8F9FA]">
          <Lock className="w-4 h-4 text-[#3F6B1A] shrink-0" />
          <span className="font-heading font-semibold text-[11px] sm:text-xs text-[#1B1C1C]">
            Paystack Secured
          </span>
        </div>
        <div className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg bg-[#F8F9FA]">
          <Check className="w-4 h-4 text-[#3F6B1A] shrink-0" />
          <span className="font-heading font-semibold text-[11px] sm:text-xs text-[#1B1C1C]">
            Genuine Equipment
          </span>
        </div>
      </div>
    </div>
  );
}
