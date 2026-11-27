"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  Check,
  ChevronDown,
  ArrowRight,
  ShieldCheck,
  Lock,
  Building2,
  X,
  CreditCard,
  FileCheck2,
  Home,
  CheckCircle2,
  Sparkles,
  MapPin,
  AlertCircle,
} from "lucide-react";
import { formatNaira, type Product } from "@/lib/public-types";
import { filterSelectableBuySmallProducts } from "@/lib/products-store";
import { submitBuySmallApplicationAction } from "@/app/actions/buy-small-customer";
import {
  getCustomerProfileAction,
  type CustomerProfile,
} from "@/app/actions/customer-auth";
import { ScrollReveal, ScrollScale } from "@/components/motion";
import { BannerPicture } from "@/components/public/BannerPicture";
import type { ResolvedPublicBanner } from "@/services/banners/types";
import { trackEvent } from "@/lib/analytics";
import {
  calculateBuySmallPlan,
  addSchedulePeriod,
} from "@/services/buy-small/calculations";
import {
  formatBuySmallFrequencyLabel,
  type BuySmallFrequency,
  type BuySmallPolicyConfig,
} from "@/services/buy-small/types";

const STANDARD_INSTALLATION_FEE = 120000;

const FAQS = [
  {
    q: "How does the Buy Small application and approval process work?",
    a: "Sign in to your verified Customer Account, complete Identity Verification (KYC), configure your preferred product, deposit tier, and repayment frequency, and submit an application. Once an authorized administrator reviews and approves your application, you pay the initial deposit via Paystack to activate your plan.",
  },
  {
    q: "When are commercial rules like early repayment, grace periods, or ownership transfer finalized?",
    a: "Under the Pet-Feb Master PRD, deposit options and supported repayment frequencies are configurable, while final commercial terms (repayment duration, late/grace rules, early liquidation, cancellation, refund, and ownership transfer policies) are governed strictly by the approved Buy Small agreement.",
  },
  {
    q: "Who can track my Buy Small plan and payments?",
    a: "Only you (authenticated on your own Customer Account) and authorized Pet-Feb Buy Small administrators can view your agreement, verified payment history, and installment schedule.",
  },
];

interface BuySmallCalculatorClientProps {
  products: Product[];
  policy: BuySmallPolicyConfig;
  heroBanner: ResolvedPublicBanner;
  initialProductSlug?: string;
  initialDeposit?: number;
}

export function BuySmallCalculatorClient({
  products,
  policy,
  heroBanner,
  initialProductSlug,
  initialDeposit: rawInitialDeposit,
}: BuySmallCalculatorClientProps) {
  const selectableProducts = useMemo(
    () => filterSelectableBuySmallProducts(products),
    [products]
  );

  const initialProduct =
    selectableProducts.find(
      (p) => p.slug === initialProductSlug || p.id === initialProductSlug
    ) || selectableProducts[0];

  const depositOptions =
    policy.deposit_options.length > 0 ? policy.deposit_options : [30, 40, 50];
  const defaultDeposit =
    rawInitialDeposit && depositOptions.includes(rawInitialDeposit)
      ? rawInitialDeposit
      : depositOptions[0];

  const frequencies: BuySmallFrequency[] =
    policy.repayment_frequencies.length > 0
      ? policy.repayment_frequencies
      : ["weekly", "biweekly", "monthly"];

  const [selectedPkgId, setSelectedPkgId] = useState(initialProduct?.id || "");
  const [depositPct, setDepositPct] = useState<number>(defaultDeposit);
  const [frequency, setFrequency] = useState<BuySmallFrequency>(frequencies[0]);
  const [includeInstallation, setIncludeInstallation] = useState(true);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // Application modal state
  const [showApplyModal, setShowApplyModal] = useState(false);
  const [customerProfile, setCustomerProfile] = useState<CustomerProfile | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [address, setAddress] = useState("");
  const [installState, setInstallState] = useState("Rivers");
  const [customerNotes, setCustomerNotes] = useState("");
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const profile = await getCustomerProfileAction();
        if (!active) return;
        if (profile) {
          setCustomerProfile(profile);
        }
      } catch {
        // Keep customerProfile null so Buy Small stays fail-closed until verified
      } finally {
        if (active) setCheckingAuth(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const selectedPkg =
    selectableProducts.find((p) => p.id === selectedPkgId) || selectableProducts[0];

  const installmentCount =
    policy.prototype_installment_counts[frequency] ||
    (frequency === "weekly" ? 26 : frequency === "biweekly" ? 13 : 6);

  const planMath = calculateBuySmallPlan({
    productPrice: Number(selectedPkg?.price || 0),
    installationIncluded: Boolean(selectedPkg) && includeInstallation,
    installationFee: STANDARD_INSTALLATION_FEE,
    depositPercent: depositPct,
    frequency,
    installmentCount,
  });

  const frequencySuffix =
    frequency === "weekly"
      ? "week"
      : frequency === "biweekly"
      ? "2 weeks"
      : "month";

  const previewDateBase = new Date("2026-01-01T00:00:00Z");
  const schedulePreviewRows = [1, 2, 3, 4]
    .filter((num) => num <= installmentCount)
    .map((num) => ({
      num,
      label:
        frequency === "weekly"
          ? `${num * 7} days post-activation`
          : frequency === "biweekly"
          ? `${num * 14} days post-activation`
          : `Month ${num} post-activation`,
      isoPreview: addSchedulePeriod(previewDateBase, frequency, num),
    }));

  const handleApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!selectedPkg) {
      setSubmitError("No eligible solar product is currently available.");
      return;
    }

    if (!agreeTerms) {
      setSubmitError("Please confirm the Buy Small application terms.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await submitBuySmallApplicationAction({
        productIdOrSlug: selectedPkg.id,
        depositPercent: depositPct,
        frequency,
        installationIncluded: includeInstallation,
        installationAddress: address,
        installationState: installState,
        customerNotes: customerNotes || undefined,
        termsAccepted: true,
      });

      if (res.error) {
        setSubmitError(res.error);
        setIsSubmitting(false);
        return;
      }

      setSubmittedRef(res.applicationRef || "PET-BSA-SUBMITTED");
      trackEvent({
        event: "buy_small_application_submit",
        system_type: selectedPkg.name,
        estimated_cost: planMath.totalPlanAmount,
      });
    } catch {
      setSubmitError("Unable to submit application right now. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-white pb-20 font-sans overflow-x-clip">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 space-y-6 sm:space-y-[24px]">
        {/* ── 1. Hero Header Section ──────────────── */}
        <section className="pt-6 sm:pt-[80px]">
          <ScrollReveal direction="up" duration={0.7}>
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 sm:gap-6 pb-5 sm:pb-[58px]">
              <div className="flex items-start gap-2.5 sm:gap-[16px] max-w-[803px]">
                <span
                  className="w-5 h-5 sm:w-[30px] sm:h-[30px] rounded-full bg-[#F5B82E] shrink-0 mt-1"
                  aria-hidden="true"
                />
                <h1 className="font-heading font-bold text-[28px] sm:text-[44px] lg:text-[48px] uppercase tracking-[1px] sm:tracking-[3px] leading-[1.1]">
                  <span className="text-black block">Power your home now.</span>
                  <span className="text-[#47701E] block">Pay in small amounts.</span>
                </h1>
              </div>

              <div className="max-w-[532px] pl-8 sm:pl-[46px] lg:pl-0">
                <p className="font-sans font-normal text-[13px] sm:text-[18px] text-[#333] leading-[1.5] sm:leading-[1.6] uppercase text-left">
                  Spread the cost of Tier-1 solar hardware with an approved initial deposit and structured installments verified through your Pet-Feb Customer Account.
                </p>
              </div>
            </div>
          </ScrollReveal>

          <ScrollScale from={0.95} rise={28}>
            <div className="relative h-[220px] sm:h-[580px] lg:h-[700px] w-full rounded-[20px] sm:rounded-[32px] overflow-hidden shadow-lg bg-black">
              <BannerPicture
                banner={heroBanner}
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />

              <div className="absolute bottom-0 left-0 right-0 p-4 sm:p-10 lg:p-14 flex flex-col gap-4 sm:gap-[36px] max-w-[1280px]">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-[16px]">
                  <a
                    href="#calculator"
                    className="bg-[#47701E] text-white font-heading font-bold text-[14px] sm:text-[18px] px-5 sm:px-[24px] py-3 sm:py-[16px] rounded-[12px] sm:rounded-[16px] hover:bg-[#3B5E18] transition shadow-md inline-flex items-center justify-center gap-2"
                  >
                    <span>Calculate my plan</span>
                    <ArrowRight className="w-4 h-4" />
                  </a>

                  <a
                    href="#how-it-works"
                    className="hidden sm:inline-flex border border-white/60 text-white font-heading font-semibold text-[16px] sm:text-[18px] px-[25px] py-[16px] rounded-[16px] hover:bg-white/10 transition backdrop-blur-sm items-center gap-[8px]"
                  >
                    <span>How it works</span>
                    <ChevronDown className="w-4 h-4" />
                  </a>
                </div>

                <div className="hidden sm:grid border-t border-white/10 pt-[32px] grid-cols-2 lg:grid-cols-4 gap-6">
                  <div>
                    <div className="font-heading font-bold text-[32px] sm:text-[40px] text-[#BAF47C] leading-tight tracking-[-1.2px]">
                      {Math.min(...depositOptions)}%
                    </div>
                    <div className="font-heading font-semibold text-[14px] text-white tracking-[0.28px]">
                      Configured Deposits
                    </div>
                    <div className="font-sans text-[12px] text-white/60">
                      {depositOptions.join("% / ")}% initial options
                    </div>
                  </div>
                  <div>
                    <div className="font-heading font-bold text-[32px] sm:text-[40px] text-white leading-tight tracking-[-1.2px]">
                      KYC
                    </div>
                    <div className="font-heading font-semibold text-[14px] text-white tracking-[0.28px]">
                      Identity Verified
                    </div>
                    <div className="font-sans text-[12px] text-white/60">
                      Required before Buy Small application
                    </div>
                  </div>
                  <div>
                    <div className="font-heading font-bold text-[32px] sm:text-[40px] text-[#BAF47C] leading-tight tracking-[-1.2px]">
                      3 Ways
                    </div>
                    <div className="font-heading font-semibold text-[14px] text-white tracking-[0.28px]">
                      Repayment Cadence
                    </div>
                    <div className="font-sans text-[12px] text-white/60">
                      Weekly, bi-weekly, or monthly
                    </div>
                  </div>
                  <div>
                    <div className="font-heading font-bold text-[32px] sm:text-[40px] text-white leading-tight tracking-[-1.2px]">
                      Paystack
                    </div>
                    <div className="font-heading font-semibold text-[14px] text-white tracking-[0.28px]">
                      Server-Verified Ledger
                    </div>
                    <div className="font-sans text-[12px] text-white/60">
                      Live payment tracking in /account
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </ScrollScale>
        </section>

        {/* ── 2. How It Works ──────────────── */}
        <section
          id="how-it-works"
          className="bg-[#F5B82E] rounded-[32px] border-b border-[#D9D9D9] py-[80px] px-6 sm:px-10 lg:px-8 xl:px-10 scroll-mt-24 shadow-sm"
        >
          <div className="max-w-[1440px] mx-auto space-y-[32px]">
            <div className="text-center space-y-[8px]">
              <h2 className="font-heading font-bold text-[28px] sm:text-[32px] text-[#1B1C1C] tracking-[-0.64px]">
                How Buy Small Works
              </h2>
              <p className="font-sans font-normal text-[18px] sm:text-[20px] text-[#42493A] leading-[1.6] max-w-3xl mx-auto">
                Application review, administrator approval, verified initial deposit, and transparent installment tracking.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-[24px] pt-[16px]">
              {[
                {
                  step: "01",
                  title: "Verify Account & KYC",
                  body: "Register in your Customer Account, confirm your email, and complete identity verification (KYC).",
                  tag: "Verified Eligibility",
                },
                {
                  step: "02",
                  title: "Submit Application",
                  body: "Select a published solar system, deposit percentage (30%–50%), and preferred repayment schedule.",
                  tag: "Admin Review Queue",
                },
                {
                  step: "03",
                  title: "Receive Approval & Pay Deposit",
                  body: "Once approved by an administrator, complete your required deposit via Paystack to activate your plan.",
                  tag: "Server-Verified Payment",
                },
                {
                  step: "04",
                  title: "Track & Complete Plan",
                  body: "Monitor upcoming installments, receipts, and remaining balance from your Customer Account until completion.",
                  tag: "Live Balance Ledger",
                },
              ].map((card) => (
                <div
                  key={card.step}
                  className="bg-black border border-[#EBEBEB] rounded-[16px] p-[25px] flex flex-col justify-between min-h-[290px]"
                >
                  <div className="space-y-[12px]">
                    <div className="w-[48px] h-[48px] rounded-[12px] bg-[#FEF8EA] border border-[#EBEBEB] flex items-center justify-center font-heading font-bold text-[16px] text-[#8A5A00]">
                      {card.step}
                    </div>
                    <h3 className="font-heading font-semibold text-[20px] text-white">
                      {card.title}
                    </h3>
                    <p className="font-sans text-[14px] text-[#E8E8E8] leading-[20px]">
                      {card.body}
                    </p>
                  </div>
                  <div className="border-t border-[#333] pt-[17px] flex items-center gap-[8px] text-[12px] font-heading text-[#D6E7C4]">
                    <Check className="w-3.5 h-3.5 text-[#7BB042]" />
                    <span>{card.tag}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── 3. Interactive Calculator (7/5 Desktop Grid) ──────── */}
        <section
          id="calculator"
          className="bg-black rounded-[32px] py-[80px] px-2 sm:px-4 lg:px-6 scroll-mt-24 shadow-md text-white"
        >
          <div className="max-w-[1440px] mx-auto space-y-[32px]">
            <div className="space-y-[8px]">
              <div className="inline-flex items-center gap-[8px] text-[#A7CA80] font-heading font-semibold text-[14px] tracking-[0.28px]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Interactive Plan Configurator</span>
              </div>
              <div className="flex items-center gap-[12px]">
                <div className="w-[20px] h-[20px] rounded-full bg-[#47701E] flex items-center justify-center shrink-0">
                  <Check className="w-3 h-3 text-white" strokeWidth={3} />
                </div>
                <h2 className="font-heading font-bold text-[28px] sm:text-[32px] text-white tracking-[-0.64px]">
                  Buy Small Financing Calculator
                </h2>
              </div>
              <p className="font-sans font-normal text-[18px] sm:text-[20px] text-white max-w-3xl leading-[1.6]">
                Select a solar product from our catalog, choose your initial deposit percentage, and preview your installment breakdown.
              </p>
            </div>

            {!policy.is_production_approved && (
              <div className="bg-[#FEF8E7] border border-[#FBE29A] text-[#5C3D00] rounded-[12px] px-4 py-3 text-xs sm:text-sm">
                <strong>Prototype Plan Schedule Notice:</strong> Deposit options and sample repayment intervals shown here use Pet-Feb&apos;s configurable prototype settings. Final commercial policies (duration, grace periods, late fees, cancellation, and ownership transfer) require formal Pet-Feb approval.
              </div>
            )}

            <div className="bg-[#FBF9F8] rounded-[16px] border border-[#D9D9D9] grid grid-cols-1 lg:grid-cols-12 overflow-hidden shadow-lg text-[#1B1C1C]">
              {/* Left Column */}
              <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 space-y-[28px] border-b lg:border-b-0 lg:border-r border-[#D9D9D9]">
                {/* 1. Product Selector */}
                <div className="space-y-[8px]">
                  <label className="font-heading font-semibold text-[14px] text-[#1B1C1C] tracking-[0.28px] block">
                    Select Solar Product
                  </label>
                  {selectableProducts.length > 0 ? (
                    <div className="relative">
                      <select
                        value={selectedPkg?.id || ""}
                        onChange={(e) => setSelectedPkgId(e.target.value)}
                        className="w-full bg-[#FBF9F8] border border-[#8A8A8A] rounded-[10px] h-[48px] px-[15px] pr-10 text-[15px] font-sans text-[#1B1C1C] focus:outline-none focus:ring-2 focus:ring-[#47701E] appearance-none cursor-pointer"
                      >
                        {selectableProducts.map((pkg) => (
                          <option key={pkg.id} value={pkg.id}>
                            {pkg.name} ({formatNaira(pkg.price)})
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-5 h-5 text-[#8A8A8A] absolute right-3 top-3.5 pointer-events-none" />
                    </div>
                  ) : (
                    <div
                      role="status"
                      className="rounded-[12px] border border-[#F8B4B4] bg-[#FCE8E6] p-4 text-sm text-[#B3261E] space-y-1.5"
                    >
                      <p className="font-heading font-bold flex items-center gap-1.5">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>All Eligible Solar Packages Are Currently Out of Stock</span>
                      </p>
                      <p className="text-xs text-[#333333] leading-relaxed">
                        Buy Small installment applications are temporarily unavailable while stock is being replenished. Please contact our engineering sales team for restock dates.
                      </p>
                    </div>
                  )}
                  <div className="flex items-center justify-between text-[12px] pt-1">
                    <span className="font-sans text-[#5C5C5C]">
                      {selectedPkg?.description || "Configured from published Pet-Feb product catalog"}
                    </span>
                    <Link href="/contact" className="font-heading text-[#3F6B1A] hover:underline shrink-0 ml-2">
                      Custom system spec?
                    </Link>
                  </div>
                </div>

                {/* 2. Initial Deposit */}
                <div className="space-y-[8px]">
                  <label className="font-heading font-semibold text-[14px] text-[#1B1C1C] tracking-[0.28px] block">
                    Initial Downpayment Deposit
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-[12px]">
                    {depositOptions.map((pct) => {
                      const active = depositPct === pct;
                      const previewDep = Math.round((planMath.totalPlanAmount * pct) / 100);
                      return (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => setDepositPct(pct)}
                          className={`h-[120px] rounded-[10px] p-[14px] text-left transition flex flex-col justify-between cursor-pointer ${
                            active
                              ? "bg-black border-2 border-[#47701E] shadow-sm text-white"
                              : "bg-[#FBF9F8] border border-[#D9D9D9] hover:border-gray-400 text-[#1B1C1C]"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-heading text-[16px] font-semibold">{pct}%</span>
                            {active && (
                              <div className="w-[18px] h-[18px] rounded-full bg-[#47701E] flex items-center justify-center">
                                <Check className="w-3 h-3 text-white" strokeWidth={3} />
                              </div>
                            )}
                          </div>
                          <div className={`font-heading text-[15px] font-semibold ${active ? "text-[#BAF47C]" : "text-black"}`}>
                            {formatNaira(previewDep)}
                          </div>
                          <span className="bg-[#47701E] text-white text-[11px] font-medium px-[8px] py-[3px] rounded-[4px] self-start">
                            {pct === depositOptions[0]
                              ? "Lowest upfront"
                              : pct === depositOptions[depositOptions.length - 1]
                              ? "Lowest installment"
                              : "Balanced plan"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Repayment Cadence */}
                <div className="space-y-[8px]">
                  <label className="font-heading font-semibold text-[14px] text-[#1B1C1C] tracking-[0.28px] block">
                    Repayment Frequency
                  </label>
                  <div className="bg-[#F2F7EC] border-4 border-[#D6E7C4] rounded-[10px] p-[4px] grid grid-cols-3 gap-2">
                    {frequencies.map((freq) => {
                      const cnt =
                        policy.prototype_installment_counts[freq] ||
                        (freq === "weekly" ? 26 : freq === "biweekly" ? 13 : 6);
                      const isActive = frequency === freq;
                      return (
                        <button
                          key={freq}
                          type="button"
                          onClick={() => setFrequency(freq)}
                          className={`py-[8px] px-2 rounded-[8px] text-[13px] sm:text-[14px] font-heading font-semibold transition cursor-pointer text-center ${
                            isActive
                              ? "bg-[#47701E] text-white shadow-xs"
                              : "text-[#1B1C1C] hover:bg-white/60"
                          }`}
                        >
                          {formatBuySmallFrequencyLabel(freq)} ({cnt})
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 4. Optional Installation */}
                <div className="bg-white border border-[#D9D9D9] rounded-[12px] p-[16px] flex items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <ShieldCheck className="w-5 h-5 text-[#47701E] shrink-0 mt-0.5" />
                    <div>
                      <div className="font-heading font-semibold text-[14px] text-[#1B1C1C]">
                        Include Installation Add-On (+{formatNaira(STANDARD_INSTALLATION_FEE)})
                      </div>
                      <div className="font-sans text-[12px] text-[#5C5C5C]">
                        Optional installation &amp; commissioning bundled into the Buy Small plan total.
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={includeInstallation}
                    onClick={() => setIncludeInstallation(!includeInstallation)}
                    aria-label="Toggle installation add-on"
                    className={`no-btn-slide w-[44px] h-[24px] rounded-full p-0.5 transition cursor-pointer shrink-0 ${
                      includeInstallation ? "bg-[#47701E]" : "bg-gray-300"
                    }`}
                  >
                    <div
                      className={`w-[20px] h-[20px] rounded-full bg-white transition-transform ${
                        includeInstallation ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Right Column: Plan Summary */}
              <div className="lg:col-span-5 p-6 sm:p-8 lg:p-10 flex flex-col justify-between space-y-[24px] bg-[#FAF8F5]">
                <div className="space-y-[20px]">
                  <div className="flex items-center justify-between border-b border-[#D9D9D9] pb-[12px]">
                    <span className="font-heading font-bold text-[13px] uppercase tracking-wider text-black">
                      PLAN BREAKDOWN
                    </span>
                    <span className="bg-[#E8F3DA] border border-[#C3E49E] text-[#1F3A0B] font-heading font-medium text-[11px] px-[10px] py-[3px] rounded-full">
                      {installmentCount} Installments
                    </span>
                  </div>

                  <div className="space-y-[6px]">
                    <span className="font-heading font-bold text-[12px] uppercase text-[#5C5C5C] tracking-wider block">
                      ESTIMATED INSTALLMENT
                    </span>
                    <div className="flex items-baseline gap-2">
                      <span className="font-heading font-bold text-[36px] sm:text-[42px] text-black tracking-tight leading-none">
                        {formatNaira(planMath.installmentAmount)}
                      </span>
                      <span className="font-heading font-semibold text-[18px] text-[#5C5C5C]">
                        / {frequencySuffix}
                      </span>
                    </div>
                    <span className="text-[11px] text-gray-600 block">
                      * Simple equal division of remaining balance. Final plan is subject to administrator review.
                    </span>
                  </div>

                  <div className="space-y-[10px] text-[13px] pt-2 border-t border-gray-200">
                    <div className="flex items-center justify-between">
                      <span className="text-[#5C5C5C]">Selected Product Price</span>
                      <span className="font-medium text-black">
                        {formatNaira(selectedPkg?.price || 0)}
                      </span>
                    </div>
                    {includeInstallation && (
                      <div className="flex items-center justify-between">
                        <span className="text-[#5C5C5C]">Installation Add-On</span>
                        <span className="font-medium text-black">
                          {formatNaira(STANDARD_INSTALLATION_FEE)}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between font-semibold text-[#3F6B1A]">
                      <span>Required Initial Deposit ({depositPct}%)</span>
                      <span>{formatNaira(planMath.depositAmount)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#5C5C5C]">Financed Balance</span>
                      <span className="font-medium text-black">
                        {formatNaira(planMath.financedBalance)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-gray-300 font-heading font-bold text-[15px] text-black">
                      <span>Total Plan Amount</span>
                      <span>{formatNaira(planMath.totalPlanAmount)}</span>
                    </div>
                  </div>

                  <div className="space-y-[8px] pt-2">
                    <span className="font-heading font-bold text-[11px] uppercase tracking-wider text-[#5C5C5C] block">
                      INSTALLMENT SCHEDULE PREVIEW
                    </span>
                    <div className="border border-[#D9D9D9] rounded-[8px] overflow-hidden text-[12px] bg-white">
                      <div className="grid grid-cols-3 bg-[#F2F7EC] p-2 font-heading font-bold text-[#1F3A0B] border-b border-[#D9D9D9]">
                        <span>Installment</span>
                        <span>Schedule</span>
                        <span className="text-right">Amount</span>
                      </div>
                      <div className="divide-y divide-gray-100">
                        {schedulePreviewRows.map((row) => (
                          <div key={row.num} className="grid grid-cols-3 p-2 text-gray-700">
                            <span className="font-medium">Inst. #{row.num}</span>
                            <span>{row.label}</span>
                            <span className="text-right font-semibold text-black">
                              {formatNaira(planMath.installmentAmount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-[12px] pt-2">
                  <button
                    type="button"
                    disabled={!selectedPkg}
                    onClick={() => {
                      setSubmitError(null);
                      setSubmittedRef(null);
                      setShowApplyModal(true);
                    }}
                    className="w-full bg-[#47701E] hover:bg-[#3B5E18] active:bg-[#2F4B13] text-white font-heading font-bold text-[16px] py-[16px] px-6 rounded-[12px] transition shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <span>Apply with this Plan</span>
                    <ArrowRight className="w-5 h-5" />
                  </button>

                  <div className="flex items-center justify-center gap-4 text-[11px] text-[#5C5C5C]">
                    <span className="flex items-center gap-1">
                      <Lock className="w-3 h-3 text-[#47701E]" />
                      KYC Protected
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3 text-[#47701E]" />
                      Admin Reviewed
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <CreditCard className="w-3 h-3 text-[#47701E]" />
                      Paystack Verified
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── 4. Eligibility & KYC Checklist ────────── */}
        <section className="bg-black rounded-[32px] py-[72px] px-6 sm:px-10 lg:px-8 xl:px-10 text-white shadow-md">
          <div className="max-w-[1440px] mx-auto space-y-[28px]">
            <div className="space-y-[8px]">
              <h2 className="font-heading font-bold text-[28px] sm:text-[32px] text-white tracking-[-0.64px]">
                Identity Verification &amp; Approval Steps
              </h2>
              <p className="font-sans text-[16px] sm:text-[18px] text-[#E8E8E8] max-w-4xl leading-[1.6]">
                Every Buy Small application is reviewed by authorized administrators after customer identity verification (KYC) is approved.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-[24px]">
              <div className="bg-[#47701E] border border-[#D9D9D9] rounded-[16px] p-[25px] flex flex-col justify-between min-h-[220px] shadow-sm text-white">
                <div className="space-y-[10px]">
                  <FileCheck2 className="w-6 h-6 text-white" />
                  <h3 className="font-heading font-semibold text-[20px] text-white">
                    1. Verified Customer KYC
                  </h3>
                  <p className="font-sans text-[14px] text-white/95 leading-[20px]">
                    Complete email confirmation and identity verification inside your Customer Account (/account) before submitting a Buy Small plan application.
                  </p>
                </div>
                <Link
                  href="/account"
                  className="text-xs font-heading font-bold text-white underline underline-offset-4 pt-3 inline-flex items-center gap-1"
                >
                  Open Customer Account <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="bg-white border border-[#D9D9D9] rounded-[16px] p-[25px] flex flex-col justify-between min-h-[220px] shadow-sm text-[#1B1C1C]">
                <div className="space-y-[10px]">
                  <Home className="w-6 h-6 text-[#3F6B1A]" />
                  <h3 className="font-heading font-semibold text-[20px] text-[#1B1C1C]">
                    2. Installation Site Details
                  </h3>
                  <p className="font-sans text-[14px] text-[#42493A] leading-[20px]">
                    Provide your installation state and site address with your application so our operations and review team can approve your agreement.
                  </p>
                </div>
                <span className="text-xs font-heading text-[#3F6B1A] pt-3">
                  Reviewed prior to approval
                </span>
              </div>

              <div className="bg-white border border-[#D9D9D9] rounded-[16px] p-[25px] flex flex-col justify-between min-h-[220px] shadow-sm text-[#1B1C1C]">
                <div className="space-y-[10px]">
                  <CreditCard className="w-6 h-6 text-[#3F6B1A]" />
                  <h3 className="font-heading font-semibold text-[20px] text-[#1B1C1C]">
                    3. Deposit &amp; Installment Tracking
                  </h3>
                  <p className="font-sans text-[14px] text-[#42493A] leading-[20px]">
                    Pay your approved deposit via Paystack after approval. Once verified server-side, your plan activates with live installment and balance tracking.
                  </p>
                </div>
                <span className="text-xs font-heading text-[#3F6B1A] pt-3">
                  Server-side payment ledger
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* ── 5. FAQs ────────────── */}
        <section className="bg-[#F5B82E] rounded-[32px] py-[72px] px-6 sm:px-12 lg:px-[192px] shadow-sm">
          <div className="space-y-[28px]">
            <div className="text-center space-y-[10px]">
              <h2 className="font-heading font-bold text-[28px] sm:text-[32px] text-black tracking-[-0.16px]">
                Frequently Asked Questions
              </h2>
            </div>

            <div className="space-y-[16px]">
              {FAQS.map((faq, index) => {
                const isOpen = openFaq === index;
                return (
                  <div
                    key={index}
                    onClick={() => setOpenFaq(isOpen ? null : index)}
                    className={`rounded-[12px] transition-all cursor-pointer overflow-hidden p-[22px] ${
                      isOpen
                        ? "bg-black border-2 border-[#47701E] text-white shadow-md"
                        : "bg-[#FBF9F8] border border-[#D9D9D9] text-[#1B1C1C] hover:border-gray-400"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4">
                      <h3 className="font-heading font-semibold text-[16px] sm:text-[18px] leading-snug">
                        {faq.q}
                      </h3>
                      <ChevronDown
                        className={`w-5 h-5 shrink-0 transition-transform ${
                          isOpen ? "rotate-180 text-[#BAF47C]" : "text-gray-500"
                        }`}
                      />
                    </div>
                    {isOpen && (
                      <div className="mt-4 pt-3 border-t border-white/20 font-sans text-[14px] sm:text-[15px] text-[#E8E8E8] leading-relaxed">
                        {faq.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ── 6. Final CTA ───────── */}
        <section className="bg-black rounded-[32px] py-[72px] px-6 sm:px-12 lg:px-[192px] text-center text-white shadow-md">
          <div className="max-w-[896px] mx-auto space-y-[28px]">
            <div className="space-y-[12px]">
              <h2 className="font-heading font-bold text-[28px] sm:text-[32px] text-white tracking-[-0.64px]">
                Ready to apply for Pet-Feb Buy Small?
              </h2>
              <p className="font-sans text-[16px] sm:text-[18px] text-[#E8E8E8] max-w-xl mx-auto leading-relaxed">
                Submit your configured solar plan for administrator review and track approval and repayments directly in your Customer Account.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-[16px]">
              <button
                type="button"
                disabled={!selectedPkg}
                onClick={() => {
                  setSubmitError(null);
                  setSubmittedRef(null);
                  setShowApplyModal(true);
                }}
                className="bg-[#47701E] hover:bg-[#3B5E18] active:bg-[#2F4B13] text-white font-heading font-bold text-[14px] sm:text-[15px] px-[32px] py-[16px] rounded-[10px] transition shadow-md inline-flex items-center gap-[8px] cursor-pointer disabled:opacity-50"
              >
                <span>Start Buy Small Application</span>
                <ArrowRight className="w-4 h-4 text-white" />
              </button>

              <Link
                href="/contact"
                className="bg-[#FBF9F8] border border-[#8A8A8A] text-[#1B1C1C] font-heading font-semibold text-[14px] sm:text-[15px] px-[25px] py-[16px] rounded-[10px] hover:bg-gray-100 transition inline-flex items-center gap-[8px]"
              >
                <Building2 className="w-4 h-4 text-[#1B1C1C]" />
                <span>Speak with an Engineer</span>
              </Link>
            </div>
          </div>
        </section>
      </div>

      {/* ── Application Modal ────────────────────────────────────────── */}
      {showApplyModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 md:p-6 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="buy-small-modal-title"
        >
          <div className="bg-white rounded-[24px] overflow-hidden max-w-2xl w-full shadow-2xl relative border border-[#D9D9D9] my-auto max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 sm:px-7 sm:py-5 border-b border-gray-100 flex items-center justify-between gap-4 bg-white shrink-0">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-[#E8F3DA] text-[#3F6B1A] flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5 text-[#47701E]" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="buy-small-modal-title"
                    className="font-heading font-bold text-lg sm:text-xl text-gray-950 leading-snug truncate"
                  >
                    Apply for Pet-Feb Buy Small
                  </h3>
                  <p className="text-xs sm:text-sm text-gray-500 font-sans truncate">
                    Submit your selected plan for administrator review &amp; approval
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowApplyModal(false);
                  setSubmittedRef(null);
                  setSubmitError(null);
                }}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 hover:text-gray-900 transition flex items-center justify-center shrink-0 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {checkingAuth ? (
              <div className="p-8 sm:p-12 text-center space-y-3 overflow-y-auto min-h-0 flex-1">
                <p className="text-sm font-medium text-gray-600">
                  Checking your account and identity verification (KYC) status...
                </p>
              </div>
            ) : customerProfile?.verificationStatus !== "verified" ? (
              <div className="p-6 sm:p-8 md:p-10 text-center space-y-6 overflow-y-auto min-h-0 flex-1">
                <div className="w-16 h-16 rounded-full bg-[#FEF8E7] border border-[#FBE29A] text-[#8A5A00] mx-auto flex items-center justify-center shadow-xs">
                  <Lock className="w-8 h-8" />
                </div>

                <div className="space-y-2">
                  <span className="inline-block px-3 py-1 rounded-full bg-[#FDF0CC] text-[#8A5A00] text-xs font-heading font-bold uppercase tracking-wider">
                    Buy Small Locked — Identity Verification Required
                  </span>
                  <h4 className="font-heading font-bold text-2xl sm:text-3xl text-gray-950">
                    {!customerProfile
                      ? "Sign In & Complete Identity Verification"
                      : customerProfile.verificationStatus === "pending"
                      ? "Your Identity Verification Is Under Review"
                      : customerProfile.verificationStatus === "rejected"
                      ? "Identity Verification Requires Resubmission"
                      : "Complete Identity Verification (KYC) to Unlock Buy Small"}
                  </h4>
                  <p className="text-sm text-gray-600 max-w-md mx-auto leading-relaxed">
                    {!customerProfile
                      ? "To apply for Buy Small installment financing, first create a customer account, verify your email address, and complete identity verification (KYC)."
                      : customerProfile.verificationStatus === "pending"
                      ? "Your KYC submission is currently being reviewed by authorized Pet-Feb staff. Buy Small purchasing will unlock automatically once your verification is approved."
                      : customerProfile.verificationStatus === "rejected"
                      ? "Your previous KYC submission was not approved. Please visit your Customer Account dashboard to review the feedback and resubmit."
                      : "Your email is verified, but Buy Small financing remains locked until you submit your identity verification (KYC) in your Customer Account and receive approval."}
                  </p>
                </div>

                <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
                  <Link
                    href="/account?next=%2Fbuy-small"
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 min-h-[48px] rounded-xl bg-[#47701E] hover:bg-[#3B5E18] text-white text-sm font-bold font-heading transition"
                  >
                    <span>
                      {!customerProfile ? "Go to Customer Account" : "Open KYC Dashboard"}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setShowApplyModal(false)}
                    className="w-full sm:w-auto px-6 py-3.5 min-h-[48px] rounded-xl border border-gray-300 text-gray-700 hover:bg-gray-50 text-sm font-semibold font-heading transition cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : submittedRef ? (
              <div className="p-6 sm:p-8 md:p-10 text-center space-y-6 overflow-y-auto min-h-0 flex-1">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#E8F3DA] text-[#47701E] mx-auto flex items-center justify-center shadow-xs">
                  <CheckCircle2 className="w-9 h-9 sm:w-11 sm:h-11" />
                </div>

                <div className="space-y-2">
                  <h4 className="font-heading font-bold text-2xl sm:text-3xl text-gray-950">
                    Buy Small Application Submitted
                  </h4>
                  <p className="text-sm sm:text-base text-gray-600 max-w-md mx-auto leading-relaxed">
                    Your application is awaiting administrator review. You will see your approval confirmation and initial deposit payment link in your Customer Account once approved.
                  </p>
                </div>

                <div className="bg-[#F8FAF4] border border-[#D6E7C4] rounded-2xl p-4 sm:p-5 max-w-md mx-auto space-y-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#3F6B1A] block">
                    Application Reference
                  </span>
                  <strong className="text-gray-950 block text-lg sm:text-xl font-mono tracking-wide">
                    {submittedRef}
                  </strong>
                </div>

                <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
                  <Link
                    href="/account"
                    className="w-full sm:w-auto px-7 py-3.5 rounded-xl bg-[#47701E] hover:bg-[#3B5E18] text-white text-sm font-bold font-heading transition inline-flex items-center justify-center gap-2"
                  >
                    <span>View Application in Account</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setShowApplyModal(false);
                      setSubmittedRef(null);
                    }}
                    className="w-full sm:w-auto px-6 py-3.5 rounded-xl border border-gray-300 text-gray-700 hover:bg-gray-50 text-sm font-bold font-heading transition cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleApplySubmit} className="flex flex-col flex-1 min-h-0">
                <div className="p-5 sm:p-7 space-y-6 overflow-y-auto min-h-0 flex-1">
                  {submitError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-[#FECACA] bg-[#FCE8E6] p-3.5 text-xs sm:text-sm text-[#B3261E] flex items-start gap-2.5"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{submitError}</span>
                    </div>
                  )}

                  {/* Selected Plan Summary */}
                  <div className="bg-[#F8FAF4] border border-[#D6E7C4] rounded-2xl p-4 sm:p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#3F6B1A]">
                          <ShieldCheck className="w-3.5 h-3.5 text-[#47701E]" />
                          Selected Solar Package
                        </span>
                        <h4 className="font-heading font-bold text-sm sm:text-base text-gray-950 leading-snug">
                          {selectedPkg?.name}
                        </h4>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-white border border-[#D6E7C4] text-[11px] font-semibold text-[#3F6B1A] shrink-0">
                        KYC Verified Account
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-[#D6E7C4]/70">
                      <div className="bg-white/90 rounded-xl p-3 border border-[#E4F0D6]">
                        <span className="text-[11px] text-gray-500 block">
                          Initial Deposit ({depositPct}%)
                        </span>
                        <span className="font-heading font-bold text-sm sm:text-base text-gray-950 mt-0.5 block">
                          {formatNaira(planMath.depositAmount)}
                        </span>
                      </div>
                      <div className="bg-white/90 rounded-xl p-3 border border-[#E4F0D6]">
                        <span className="text-[11px] text-gray-500 block">
                          {formatBuySmallFrequencyLabel(frequency)} ({installmentCount}×)
                        </span>
                        <span className="font-heading font-bold text-sm sm:text-base text-[#3F6B1A] mt-0.5 block">
                          {formatNaira(planMath.installmentAmount)}
                        </span>
                      </div>
                      <div className="bg-white/90 rounded-xl p-3 border border-[#E4F0D6]">
                        <span className="text-[11px] text-gray-500 block">
                          Total Plan Amount
                        </span>
                        <span className="font-heading font-bold text-sm sm:text-base text-gray-950 mt-0.5 block">
                          {formatNaira(planMath.totalPlanAmount)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Verified Customer Read-Only Summary */}
                  <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <span className="text-gray-500 block">Applicant</span>
                      <span className="font-semibold text-gray-900">
                        {customerProfile.fullName}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-500 block">Verified Email</span>
                      <span className="font-semibold text-gray-900">
                        {customerProfile.email}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-500 block">Phone</span>
                      <span className="font-semibold text-gray-900">
                        {customerProfile.phone || "On profile"}
                      </span>
                    </div>
                  </div>

                  {/* Installation State */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="bs-app-state"
                      className="block text-xs sm:text-sm font-semibold text-gray-800"
                    >
                      Installation State
                    </label>
                    <div className="relative flex items-center">
                      <MapPin className="w-4 h-4 text-gray-400 absolute left-3.5 pointer-events-none" />
                      <select
                        id="bs-app-state"
                        value={installState}
                        onChange={(e) => setInstallState(e.target.value)}
                        className="w-full pl-10 pr-9 py-3 min-h-[46px] text-base sm:text-sm text-gray-900 bg-gray-50/70 border border-gray-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#47701E] appearance-none cursor-pointer"
                      >
                        <option value="Rivers">Rivers State (Port Harcourt)</option>
                        <option value="Lagos">Lagos State</option>
                        <option value="Abuja">Abuja (FCT)</option>
                        <option value="Ogun">Ogun State</option>
                        <option value="Oyo">Oyo State</option>
                        <option value="Delta">Delta State</option>
                        <option value="Other">Other Nigerian State</option>
                      </select>
                      <ChevronDown className="w-4 h-4 text-gray-400 absolute right-3.5 pointer-events-none" />
                    </div>
                  </div>

                  {/* Installation Address */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="bs-app-address"
                      className="block text-xs sm:text-sm font-semibold text-gray-800"
                    >
                      Installation Site Address (required)
                    </label>
                    <div className="relative flex items-center">
                      <Home className="w-4 h-4 text-gray-400 absolute left-3.5 pointer-events-none" />
                      <input
                        id="bs-app-address"
                        type="text"
                        required
                        placeholder="Street address, building number, area"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        className="w-full pl-10 pr-4 py-3 min-h-[46px] text-base sm:text-sm text-gray-900 bg-gray-50/70 border border-gray-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#47701E]"
                      />
                    </div>
                  </div>

                  {/* Optional Notes */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="bs-app-notes"
                      className="block text-xs sm:text-sm font-semibold text-gray-800"
                    >
                      Additional Notes (optional)
                    </label>
                    <textarea
                      id="bs-app-notes"
                      rows={2}
                      placeholder="Preferred installation window or site notes"
                      value={customerNotes}
                      onChange={(e) => setCustomerNotes(e.target.value)}
                      className="w-full px-4 py-2.5 text-sm text-gray-900 bg-gray-50/70 border border-gray-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#47701E]"
                    />
                  </div>

                  {/* Consent */}
                  <div className="pt-1">
                    <label className="flex items-start gap-3 p-3.5 sm:p-4 rounded-xl bg-gray-50 border border-gray-200/80 cursor-pointer hover:border-gray-300 transition">
                      <input
                        type="checkbox"
                        checked={agreeTerms}
                        onChange={(e) => setAgreeTerms(e.target.checked)}
                        className="mt-0.5 w-4 h-4 sm:w-5 sm:h-5 rounded text-[#47701E] focus:ring-[#47701E] shrink-0 cursor-pointer"
                      />
                      <span className="text-xs sm:text-sm text-gray-600 leading-relaxed">
                        I confirm these Buy Small plan details and understand that agreement activation requires administrator approval followed by verified initial deposit payment.
                      </span>
                    </label>
                  </div>
                </div>

                {/* Modal Footer */}
                <div className="px-5 py-4 sm:px-7 sm:py-5 border-t border-gray-100 bg-gray-50/80 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center justify-center sm:justify-start gap-2 text-xs text-gray-500">
                    <Lock className="w-3.5 h-3.5 text-[#47701E] shrink-0" />
                    <span>Protected Buy Small application</span>
                  </div>

                  <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => setShowApplyModal(false)}
                      className="w-full sm:w-auto px-5 py-3 min-h-[46px] rounded-xl border border-gray-300 bg-white text-xs sm:text-sm font-semibold text-gray-700 hover:bg-gray-100 hover:text-black transition cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full sm:w-auto px-6 py-3 min-h-[46px] rounded-xl bg-[#47701E] hover:bg-[#3B5E18] active:bg-[#2F4B13] text-white text-xs sm:text-sm font-bold font-heading transition disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                    >
                      <span>
                        {isSubmitting ? "Submitting..." : "Submit Buy Small Application"}
                      </span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
