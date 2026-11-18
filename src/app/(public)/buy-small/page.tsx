"use client";

import { useState, useEffect, use } from "react";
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
  Calendar,
  FileCheck2,
  Home,
  CheckCircle2,
  Sparkles,
  User,
  Mail,
  Phone,
  MapPin,
  FileText,
} from "lucide-react";
import { formatNaira } from "@/lib/public-types";
import { submitBuySmallVerificationAction } from "@/app/actions/verifications";
import {
  getCustomerProfileAction,
  type CustomerProfile,
} from "@/app/actions/customer-auth";
import { ScrollReveal, ScrollScale } from "@/components/motion";
import { trackEvent } from "@/lib/analytics";

const PACKAGES = [
  {
    id: "5kw-hybrid",
    name: "Pet-Feb 5kW Hybrid Inverter + 5.12kWh LiFePO4 System",
    price: 3950000,
    specs: "Tier-1 A-Grade Cells & Pure Sine Wave Inverter",
    description: "Ideal for 3-4 bedroom homes and medical diagnostic clinics.",
  },
  {
    id: "3kva-residential",
    name: "Pet-Feb 3kVA Whole-Home Solar Kit",
    price: 1850000,
    specs: "3kVA Inverter • 2 x 200Ah Batteries • 6 x 400W Arrays",
    description: "Powers essential lighting, TVs, refrigeration, and computers.",
  },
  {
    id: "10kw-commercial",
    name: "Pet-Feb 10kW Three-Phase Commercial Solar Hub",
    price: 7850000,
    specs: "10kW Inverter • 15kWh High-Voltage Battery • 24 x 550W Arrays",
    description: "Designed for commercial facilities, schools, and cold chain storage.",
  },
  {
    id: "1kva-starter",
    name: "Pet-Feb 1kVA Starter Solar Kit",
    price: 450000,
    specs: "1kVA Inverter • 1 x 100Ah Battery • 2 x 200W Panels",
    description: "Perfect for apartments, students, and home offices.",
  },
];

const FAQS = [
  {
    q: "What happens if the national grid drops or solar radiation is low during my repayment term?",
    a: "Your hybrid system is engineered with an intelligent multi-source automatic transfer switch. It draws from solar arrays during daylight hours, stores power in high-efficiency LiFePO4 batteries, and seamlessly coordinates with grid or backup generator supplies when needed. The physical system continues generating clean power regardless of national grid stability.",
  },
  {
    q: "Can I pay off my remaining balance early without penalty?",
    a: "Yes. Buy Small allows complete early liquidation at any point during your tenure with 0% penalty fees. You only pay the outstanding principal balance without future unaccrued fees.",
  },
  {
    q: "Who holds ownership of the hardware during the repayment period?",
    a: "Hardware is placed in custody at your verified premises upon initial 30% deposit and installation signoff. Full legal ownership and warranty certificate title transfer to you immediately upon completion of the final scheduled installment.",
  },
  {
    q: "What if I relocate my business or residence to a new site?",
    a: "Simply inform our technical support desk at least 7 business days prior to your move. Certified Pet-Feb engineers will safely decommission, transport, and re-mount your system at your new location for a standardized re-installation fee without affecting your financing contract.",
  },
];

interface BuySmallPageProps {
  searchParams: Promise<{ product?: string; deposit?: string }>;
}

export default function BuySmallPage({ searchParams }: BuySmallPageProps) {
  const resolvedParams = use(searchParams);
  const preselectedDeposit = Number(resolvedParams?.deposit) || 30;

  // Selected package & configuration
  const [selectedPkgId, setSelectedPkgId] = useState(PACKAGES[0].id);
  const [depositPct, setDepositPct] = useState<30 | 40 | 50>(
    preselectedDeposit === 40 || preselectedDeposit === 50 ? preselectedDeposit : 30
  );
  const [cadence, setCadence] = useState<"Weekly" | "Bi-Weekly" | "Monthly">("Weekly");
  const [tenureMonths, setTenureMonths] = useState<12 | 6>(12);
  const [includeInstallation, setIncludeInstallation] = useState(true);

  // FAQ Accordion State (first open by default)
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // Application modal state
  const [showApplyModal, setShowApplyModal] = useState(false);
  const [customerProfile, setCustomerProfile] = useState<CustomerProfile | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [state, setState] = useState("Lagos");
  const [idType, setIdType] = useState("National Identity Number (NIN)");
  const [idNumber, setIdNumber] = useState("");
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const profile = await getCustomerProfileAction();
      if (!active) return;
      if (profile) {
        setCustomerProfile(profile);
        setFullName(profile.fullName || "");
        setEmail(profile.email || "");
        setPhone(profile.phone || "");
      }
      setCheckingAuth(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  const selectedPkg = PACKAGES.find((p) => p.id === selectedPkgId) || PACKAGES[0];
  const installationFee = includeInstallation ? 120000 : 0;
  const totalPrice = selectedPkg.price + installationFee;
  const initialDeposit = Math.round((totalPrice * depositPct) / 100);
  const financedPrincipal = totalPrice - initialDeposit;

  // Calculations based on tenure
  const totalWeeks = tenureMonths === 12 ? 52 : 26;
  const totalBiweeks = tenureMonths === 12 ? 26 : 13;
  const totalMonths = tenureMonths;

  const weeklyInstallment = Math.round(financedPrincipal / totalWeeks);
  const biweeklyInstallment = Math.round(financedPrincipal / totalBiweeks);
  const monthlyInstallment = Math.round(financedPrincipal / totalMonths);

  const currentCommitment =
    cadence === "Weekly"
      ? weeklyInstallment
      : cadence === "Bi-Weekly"
      ? biweeklyInstallment
      : monthlyInstallment;

  const cadenceLabel =
    cadence === "Weekly" ? "week" : cadence === "Bi-Weekly" ? "2 weeks" : "month";

  const handleApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agreeTerms) {
      alert("Please agree to the financing terms.");
      return;
    }
    if (!idNumber) {
      alert("Please enter your NIN or ID number.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await submitBuySmallVerificationAction({
        fullName,
        email,
        phone,
        address,
        state,
        idType,
        idNumber,
        employmentStatus: "Verified Individual / SME",
        monthlyIncome: "₦250,000+",
        systemName: selectedPkg.name,
        downPayment: initialDeposit,
        monthlyRepayment: monthlyInstallment,
      });

      if (res.error) {
        alert(res.error);
        setIsSubmitting(false);
        return;
      }

      setSubmittedRef(res.refCode || "PET-BSV-2026-CONFIRMED");
      trackEvent({
        event: "buy_small_application_submit",
        system_type: selectedPkg.name,
        estimated_cost: selectedPkg.price,
      });
    } catch {
      alert("Submission error. Please try again or chat with our desk.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-white pb-20 font-sans overflow-x-clip">
      {/* ── Outer Page Frame matching Figma max-w-[1440px] ────────────────── */}
      <div className="max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 space-y-6 sm:space-y-[24px]">

        {/* ── 1. Hero Header Section matching Frame 1984079591 ──────────────── */}
        <section className="pt-6 sm:pt-[80px]">
          {/* Header Row: Dot + Big Space Grotesk Heading + Subtitle */}
          <ScrollReveal direction="up" duration={0.7}>
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 sm:gap-6 pb-5 sm:pb-[58px]">
              <div className="flex items-start gap-2.5 sm:gap-[16px] max-w-[803px]">
                <span className="w-5 h-5 sm:w-[30px] sm:h-[30px] rounded-full bg-[#F5B82E] shrink-0 mt-1 sm:mt-1" aria-hidden="true" />
                <h1 className="font-heading font-bold text-[28px] sm:text-[44px] lg:text-[48px] uppercase tracking-[1px] sm:tracking-[3px] leading-[1.1]">
                  <span className="text-black block">Power your home now.</span>
                  <span className="text-[#70A03C] block">Pay in small amounts.</span>
                </h1>
              </div>

              <div className="max-w-[532px] pl-8 sm:pl-[46px] lg:pl-0">
                <p className="font-sans font-normal text-[13px] sm:text-[18px] text-[#333] leading-[1.5] sm:leading-[1.6] uppercase text-left">
                  Clean energy shouldn&apos;t drain your working capital. Spread the cost of Tier-1 solar inverters, lithium storage, and panels over predictable weekly or monthly installments. Zero collateral required.
                </p>
              </div>
            </div>
          </ScrollReveal>

          {/* Hero Image Card (w=1376, h=700 in Figma) */}
          <ScrollScale from={0.95} rise={28}>
            <div className="relative h-[220px] sm:h-[580px] lg:h-[700px] w-full rounded-[20px] sm:rounded-[32px] overflow-hidden shadow-lg bg-black">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/bannerimages/buysmall-page-banner.jpg"
              alt="Pet-Feb Buy Small family enjoying clean solar energy"
              className="absolute inset-0 w-full h-full object-cover"
            />
            {/* Subtle Gradient Overlay */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />

            {/* Bottom Floating Content Container */}
            <div className="absolute bottom-0 left-0 right-0 p-4 sm:p-10 lg:p-14 flex flex-col gap-4 sm:gap-[36px] max-w-[1280px]">
              {/* CTA Buttons */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-[16px]">
                <a
                  href="#calculator"
                  className="bg-[#7BB042] text-white font-heading font-bold text-[14px] sm:text-[18px] px-5 sm:px-[24px] py-3 sm:py-[16px] rounded-[12px] sm:rounded-[16px] hover:bg-[#6aa035] transition shadow-md inline-flex items-center justify-center gap-2"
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

              {/* 4 Stat Items Row with Divider — hidden on mobile */}
              <div className="hidden sm:grid border-t border-white/10 pt-[32px] grid-cols-2 lg:grid-cols-4 gap-6">
                <div>
                  <div className="font-heading font-bold text-[32px] sm:text-[40px] text-[#BAF47C] leading-tight tracking-[-1.2px]">
                    30%
                  </div>
                  <div className="font-heading font-semibold text-[14px] text-white tracking-[0.28px]">
                    Min Deposit
                  </div>
                  <div className="font-sans text-[12px] text-white/50">
                    Flexible repayment plans
                  </div>
                </div>

                <div>
                  <div className="font-heading font-bold text-[32px] sm:text-[40px] text-white leading-tight tracking-[-1.2px]">
                    Zero
                  </div>
                  <div className="font-heading font-semibold text-[14px] text-white tracking-[0.28px]">
                    Collateral Required
                  </div>
                  <div className="font-sans text-[12px] text-white/50">
                    BVN-backed verification
                  </div>
                </div>

                <div>
                  <div className="font-heading font-bold text-[32px] sm:text-[40px] text-[#BAF47C] leading-tight tracking-[-1.2px]">
                    24h
                  </div>
                  <div className="font-heading font-semibold text-[14px] text-white tracking-[0.28px]">
                    BVN Direct Approval
                  </div>
                  <div className="font-sans text-[12px] text-white/50">
                    instant credit assessment
                  </div>
                </div>

                <div>
                  <div className="font-heading font-bold text-[32px] sm:text-[40px] text-white leading-tight tracking-[-1.2px]">
                    NEMSA
                  </div>
                  <div className="font-heading font-semibold text-[14px] text-white tracking-[0.28px]">
                    Certified Deployment
                  </div>
                  <div className="font-sans text-[12px] text-white/50">
                    tier-1 hardware warranty
                  </div>
                </div>
              </div>
            </div>
          </div>
          </ScrollScale>
        </section>

        {/* ── 2. Section 3: HOW IT WORKS (4 STEPS) matching node 6146:4635 ──── */}
        <section
          id="how-it-works"
          className="bg-[#F5B82E] rounded-[32px] border-b border-[#D9D9D9] py-[80px] px-6 sm:px-10 lg:px-8 xl:px-10 scroll-mt-24 shadow-sm"
        >
          <div className="max-w-[1440px] mx-auto space-y-[32px]">
            {/* Header */}
            <div className="text-center space-y-[8px]">
              <h2 className="font-heading font-bold text-[28px] sm:text-[32px] text-[#1B1C1C] tracking-[-0.64px]">
                How Buy Small Works
              </h2>
              <p className="font-sans font-normal text-[18px] sm:text-[20px] text-[#42493A] leading-[1.6] max-w-3xl mx-auto">
                Transparent financing backed by certified hardware. No hidden fees, no opaque contracts.
              </p>
            </div>

            {/* 4 Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-[24px] pt-[16px]">
              {/* Step 1 */}
              <div className="bg-black border border-[#EBEBEB] rounded-[16px] p-[25px] flex flex-col justify-between min-h-[315px]">
                <div className="space-y-[12px]">
                  <div className="w-[48px] h-[48px] rounded-[12px] bg-[#FEF8EA] border border-[#EBEBEB] flex items-center justify-center font-heading font-bold text-[16px] text-[#F5B82E]">
                    01
                  </div>
                  <h3 className="font-heading font-semibold text-[20px] text-white">
                    Choose Hardware
                  </h3>
                  <p className="font-sans text-[14px] text-[#E8E8E8] leading-[20px]">
                    Pick eligible hybrid inverters, LiFePO4 batteries, or turnkey solar systems directly from the Pet-Feb catalog.
                  </p>
                </div>
                <div className="border-t border-[#333] pt-[17px] flex items-center gap-[8px] text-[12px] font-heading text-[#D6E7C4]">
                  <Check className="w-3.5 h-3.5 text-[#7BB042]" />
                  <span>Tier-1 Certified Only</span>
                </div>
              </div>

              {/* Step 2 */}
              <div className="bg-black border border-[#EBEBEB] rounded-[16px] p-[25px] flex flex-col justify-between min-h-[315px]">
                <div className="space-y-[12px]">
                  <div className="w-[48px] h-[48px] rounded-[12px] bg-[#FEF8EA] border border-[#EBEBEB] flex items-center justify-center font-heading font-bold text-[16px] text-[#F5B82E]">
                    02
                  </div>
                  <h3 className="font-heading font-semibold text-[20px] text-white leading-snug">
                    Select Deposit (30%–50%)
                  </h3>
                  <p className="font-sans text-[14px] text-[#E8E8E8] leading-[20px]">
                    Unlock your energy equipment with flexible upfront tiers. Higher deposits lower your ongoing weekly commitments.
                  </p>
                </div>
                <div className="border-t border-[#333] pt-[17px] flex items-center gap-[8px] text-[12px] font-heading text-[#D6E7C4]">
                  <Sparkles className="w-3.5 h-3.5 text-[#F5B82E]" />
                  <span>Customizable Cashflow</span>
                </div>
              </div>

              {/* Step 3 */}
              <div className="bg-black border border-[#EBEBEB] rounded-[16px] p-[25px] flex flex-col justify-between min-h-[315px]">
                <div className="space-y-[12px]">
                  <div className="w-[48px] h-[48px] rounded-[12px] bg-[#FEF8EA] border border-[#EBEBEB] flex items-center justify-center font-heading font-bold text-[16px] text-[#F5B82E]">
                    03
                  </div>
                  <h3 className="font-heading font-semibold text-[20px] text-white">
                    Choose Cadence
                  </h3>
                  <p className="font-sans text-[14px] text-[#E8E8E8] leading-[20px]">
                    Select weekly, bi-weekly, or monthly intervals synchronised with your revenue cycles or salary schedule.
                  </p>
                </div>
                <div className="border-t border-[#333] pt-[17px] flex items-center gap-[8px] text-[12px] font-heading text-[#D6E7C4]">
                  <Calendar className="w-3.5 h-3.5 text-[#7BB042]" />
                  <span>Synchronised Schedules</span>
                </div>
              </div>

              {/* Step 4 */}
              <div className="bg-black border border-[#EBEBEB] rounded-[16px] p-[25px] flex flex-col justify-between min-h-[315px]">
                <div className="space-y-[12px]">
                  <div className="w-[48px] h-[48px] rounded-[12px] bg-[#FEF8EA] border border-[#EBEBEB] flex items-center justify-center font-heading font-bold text-[16px] text-[#F5B82E]">
                    04
                  </div>
                  <h3 className="font-heading font-semibold text-[20px] text-white">
                    Deploy &amp; Power On
                  </h3>
                  <p className="font-sans text-[14px] text-[#E8E8E8] leading-[20px]">
                    Certified engineers inspect, mount, and commission your micro-grid with full replacement insurance throughout tenor.
                  </p>
                </div>
                <div className="border-t border-[#333] pt-[17px] flex items-center gap-[8px] text-[12px] font-heading text-[#D6E7C4]">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#7BB042]" />
                  <span>Insured &amp; Guaranteed</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── 3. Section 4: INTERACTIVE CALCULATOR (7/5 Desktop Grid) ──────── */}
        <section
          id="calculator"
          className="bg-black rounded-[32px] py-[80px] px-2 sm:px-4 lg:px-6 scroll-mt-24 shadow-md text-white"
        >
          <div className="max-w-[1440px] mx-auto space-y-[32px]">
            {/* Heading area */}
            <div className="space-y-[8px]">
              <div className="inline-flex items-center gap-[8px] text-[#A7CA80] font-heading font-semibold text-[14px] tracking-[0.28px]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Interactive Assessment Tool</span>
              </div>
              <div className="flex items-center gap-[12px]">
                <div className="w-[20px] h-[20px] rounded-full bg-[#7BB042] flex items-center justify-center shrink-0">
                  <Check className="w-3 h-3 text-white" strokeWidth={3} />
                </div>
                <h2 className="font-heading font-bold text-[28px] sm:text-[32px] text-white tracking-[-0.64px]">
                  Buy Small Financing Calculator
                </h2>
              </div>
              <p className="font-sans font-normal text-[18px] sm:text-[20px] text-white max-w-3xl leading-[1.6]">
                Model your hardware investment, calculate exact weekly commitment, and preview full amortisation.
              </p>
            </div>

            {/* Master Calculator Card with 7 / 5 Grid */}
            <div className="bg-[#FBF9F8] rounded-[16px] border border-[#D9D9D9] grid grid-cols-1 lg:grid-cols-12 overflow-hidden shadow-lg text-[#1B1C1C]">
              {/* Left Column: Inputs (7 Columns) */}
              <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 space-y-[28px] border-b lg:border-b-0 lg:border-r border-[#D9D9D9]">
                {/* 1. Hardware Package Selector */}
                <div className="space-y-[8px]">
                  <label className="font-heading font-semibold text-[14px] text-[#1B1C1C] tracking-[0.28px] block">
                    Select Hardware Package
                  </label>
                  <div className="relative">
                    <select
                      value={selectedPkgId}
                      onChange={(e) => setSelectedPkgId(e.target.value)}
                      className="w-full bg-[#FBF9F8] border border-[#8A8A8A] rounded-[10px] h-[48px] px-[15px] pr-10 text-[15px] font-sans text-[#1B1C1C] focus:outline-none focus:ring-2 focus:ring-[#7BB042] appearance-none cursor-pointer"
                    >
                      {PACKAGES.map((pkg) => (
                        <option key={pkg.id} value={pkg.id}>
                          {pkg.name} ({formatNaira(pkg.price)})
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-5 h-5 text-[#8A8A8A] absolute right-3 top-3.5 pointer-events-none" />
                  </div>
                  <div className="flex items-center justify-between text-[12px] pt-1">
                    <span className="font-sans text-[#737968]">{selectedPkg.specs}</span>
                    <Link href="/contact" className="font-heading text-[#3F6B1A] hover:underline">
                      Custom system spec?
                    </Link>
                  </div>
                </div>

                {/* 2. Initial Downpayment Deposit (30%, 40%, 50%) */}
                <div className="space-y-[8px]">
                  <label className="font-heading font-semibold text-[14px] text-[#1B1C1C] tracking-[0.28px] block">
                    Initial Downpayment Deposit
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-[12px]">
                    {/* 30% Option */}
                    <button
                      type="button"
                      onClick={() => setDepositPct(30)}
                      className={`h-[120px] rounded-[10px] p-[14px] text-left transition flex flex-col justify-between cursor-pointer ${
                        depositPct === 30
                          ? "bg-black border-2 border-[#70A03C] shadow-sm text-white"
                          : "bg-[#FBF9F8] border border-[#D9D9D9] hover:border-gray-400 text-[#1B1C1C]"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-heading text-[16px] font-normal">30%</span>
                        {depositPct === 30 && (
                          <div className="w-[18px] h-[18px] rounded-full bg-[#70A03C] flex items-center justify-center">
                            <Check className="w-3 h-3 text-white" strokeWidth={3} />
                          </div>
                        )}
                      </div>
                      <div className={`font-heading text-[15px] font-normal ${depositPct === 30 ? "text-[#70A03C]" : "text-black"}`}>
                        {formatNaira(Math.round((totalPrice * 30) / 100))}
                      </div>
                      <span className="bg-[#7BB042] text-white text-[11px] font-medium px-[8px] py-[3px] rounded-[4px] self-start">
                        Most popular
                      </span>
                    </button>

                    {/* 40% Option */}
                    <button
                      type="button"
                      onClick={() => setDepositPct(40)}
                      className={`h-[120px] rounded-[10px] p-[14px] text-left transition flex flex-col justify-between cursor-pointer ${
                        depositPct === 40
                          ? "bg-black border-2 border-[#70A03C] shadow-sm text-white"
                          : "bg-[#FBF9F8] border border-[#D9D9D9] hover:border-gray-400 text-[#1B1C1C]"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-heading text-[16px] font-normal">40%</span>
                        {depositPct === 40 && (
                          <div className="w-[18px] h-[18px] rounded-full bg-[#70A03C] flex items-center justify-center">
                            <Check className="w-3 h-3 text-white" strokeWidth={3} />
                          </div>
                        )}
                      </div>
                      <div className={`font-heading text-[15px] font-normal ${depositPct === 40 ? "text-[#70A03C]" : "text-black"}`}>
                        {formatNaira(Math.round((totalPrice * 40) / 100))}
                      </div>
                      <span className="bg-[#F0EDED] text-[#737968] text-[10px] font-medium px-[8px] py-[3px] rounded-[4px] self-start">
                        Balanced amortisation
                      </span>
                    </button>

                    {/* 50% Option */}
                    <button
                      type="button"
                      onClick={() => setDepositPct(50)}
                      className={`h-[120px] rounded-[10px] p-[14px] text-left transition flex flex-col justify-between cursor-pointer ${
                        depositPct === 50
                          ? "bg-black border-2 border-[#70A03C] shadow-sm text-white"
                          : "bg-[#FBF9F8] border border-[#D9D9D9] hover:border-gray-400 text-[#1B1C1C]"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-heading text-[16px] font-normal">50%</span>
                        {depositPct === 50 && (
                          <div className="w-[18px] h-[18px] rounded-full bg-[#70A03C] flex items-center justify-center">
                            <Check className="w-3 h-3 text-white" strokeWidth={3} />
                          </div>
                        )}
                      </div>
                      <div className={`font-heading text-[15px] font-normal ${depositPct === 50 ? "text-[#70A03C]" : "text-black"}`}>
                        {formatNaira(Math.round((totalPrice * 50) / 100))}
                      </div>
                      <span className="bg-[#F4F9EC] text-[#3F6B1A] text-[10px] font-medium px-[8px] py-[3px] rounded-[4px] self-start">
                        Lowest installment
                      </span>
                    </button>
                  </div>
                </div>

                {/* 3. Repayment Cadence Segmented Tabs */}
                <div className="space-y-[8px]">
                  <label className="font-heading font-semibold text-[14px] text-[#1B1C1C] tracking-[0.28px] block">
                    Repayment Cadence
                  </label>
                  <div className="bg-[#F2F7EC] border-4 border-[#D6E7C4] rounded-[10px] p-[4px] grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setCadence("Weekly")}
                      className={`py-[8px] px-2 rounded-[8px] text-[13px] sm:text-[14px] font-heading font-semibold transition cursor-pointer text-center ${
                        cadence === "Weekly"
                          ? "bg-[#7BB042] text-white shadow-xs"
                          : "text-[#1B1C1C] hover:bg-white/60"
                      }`}
                    >
                      Weekly ({totalWeeks} wks)
                    </button>

                    <button
                      type="button"
                      onClick={() => setCadence("Bi-Weekly")}
                      className={`py-[8px] px-2 rounded-[8px] text-[13px] sm:text-[14px] font-heading font-semibold transition cursor-pointer text-center ${
                        cadence === "Bi-Weekly"
                          ? "bg-[#7BB042] text-white shadow-xs"
                          : "text-[#1B1C1C] hover:bg-white/60"
                      }`}
                    >
                      Bi-Weekly ({totalBiweeks} pmts)
                    </button>

                    <button
                      type="button"
                      onClick={() => setCadence("Monthly")}
                      className={`py-[8px] px-2 rounded-[8px] text-[13px] sm:text-[14px] font-heading font-semibold transition cursor-pointer text-center ${
                        cadence === "Monthly"
                          ? "bg-[#7BB042] text-white shadow-xs"
                          : "text-[#1B1C1C] hover:bg-white/60"
                      }`}
                    >
                      Monthly ({totalMonths} mos)
                    </button>
                  </div>
                </div>

                {/* 4. Tenure Duration */}
                <div className="space-y-[8px]">
                  <label className="font-heading font-semibold text-[14px] text-[#1B1C1C] tracking-[0.28px] block">
                    Tenure Duration
                  </label>
                  <div className="relative">
                    <select
                      value={tenureMonths}
                      onChange={(e) => setTenureMonths(Number(e.target.value) as 12 | 6)}
                      className="w-full bg-[#FBF9F8] border border-[#8A8A8A] rounded-[10px] h-[48px] px-[15px] pr-10 text-[14px] font-sans text-[#1B1C1C] focus:outline-none focus:ring-2 focus:ring-[#7BB042] appearance-none cursor-pointer"
                    >
                      <option value={12}>12 Months (52 weeks standard Pet-Feb plan)</option>
                      <option value={6}>6 Months (Accelerated 26 weeks payoff plan)</option>
                    </select>
                    <ChevronDown className="w-5 h-5 text-[#8A8A8A] absolute right-3 top-3.5 pointer-events-none" />
                  </div>
                </div>

                {/* 5. Optional Installation Add-On Toggle */}
                <div className="bg-white border border-[#D9D9D9] rounded-[12px] p-[16px] flex items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <ShieldCheck className="w-5 h-5 text-[#7BB042] shrink-0 mt-0.5" />
                    <div>
                      <div className="font-heading font-semibold text-[14px] text-[#1B1C1C]">
                        NEMSA-Certified Installation &amp; Commissioning (+₦120,000)
                      </div>
                      <div className="font-sans text-[12px] text-[#737968]">
                        Includes DC surge arrestors, certified mounting brackets, and 12-month workmanship warranty.
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIncludeInstallation(!includeInstallation)}
                    aria-label="Toggle installation add-on"
                    className={`w-[44px] h-[24px] rounded-full p-0.5 transition cursor-pointer shrink-0 ${
                      includeInstallation ? "bg-[#7BB042]" : "bg-gray-300"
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

              {/* Right Column: Calculated Financing Breakdown Card (5 Columns) */}
              <div className="lg:col-span-5 p-6 sm:p-8 lg:p-10 flex flex-col justify-between space-y-[24px] bg-[#FAF8F5]">
                <div className="space-y-[20px]">
                  {/* Top Bar */}
                  <div className="flex items-center justify-between border-b border-[#D9D9D9] pb-[12px]">
                    <span className="font-heading font-bold text-[13px] uppercase tracking-wider text-black">
                      ESTIMATED BREAKDOWN
                    </span>
                    <span className="bg-[#E8F3DA] border border-[#7BB042]/30 text-[#3F6B1A] font-heading font-medium text-[11px] px-[10px] py-[3px] rounded-full">
                      Indicative Calculation
                    </span>
                  </div>

                  {/* Big Metric Display */}
                  <div className="space-y-[6px]">
                    <span className="font-heading font-bold text-[12px] uppercase text-[#737968] tracking-wider block">
                      ESTIMATED ONGOING COMMITMENT
                    </span>
                    <div className="flex items-baseline gap-2">
                      <span className="font-heading font-bold text-[36px] sm:text-[44px] text-black tracking-tight leading-none">
                        {formatNaira(currentCommitment)}
                      </span>
                      <span className="font-heading font-semibold text-[18px] text-[#737968]">
                        / {cadenceLabel}
                      </span>
                    </div>
                    <span className="text-[11px] text-gray-500 block">
                      * Indicative estimate based on simple amortisation. Final terms subject to credit assessment.
                    </span>
                  </div>

                  {/* Segmented 10-Step Power Meter */}
                  <div className="bg-white border border-[#EBEBEB] rounded-[10px] p-[14px] space-y-[8px]">
                    <div className="flex items-center justify-between text-[11px] font-heading font-medium text-[#737968]">
                      <span>Solar Hardware Tier</span>
                      <span className="text-[#3F6B1A] font-bold">Grade A Tier-1 Certified</span>
                    </div>
                    {/* 10 Block Segments */}
                    <div className="grid grid-cols-10 gap-1 h-[8px]">
                      {Array.from({ length: 10 }).map((_, i) => (
                        <div
                          key={i}
                          className={`rounded-[2px] transition-colors ${
                            i < Math.round((depositPct / 100) * 10) ? "bg-[#7BB042]" : "bg-gray-200"
                          }`}
                        />
                      ))}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[#737968]">
                      <span>Zero Asset Collateral</span>
                      <span>Verified Hardware</span>
                    </div>
                  </div>

                  {/* Financial Line Items */}
                  <div className="space-y-[10px] text-[13px] pt-1 border-t border-gray-200">
                    <div className="flex items-center justify-between">
                      <span className="text-[#737968]">Equipment Retail Value</span>
                      <span className="font-medium text-black">{formatNaira(selectedPkg.price)}</span>
                    </div>
                    {includeInstallation && (
                      <div className="flex items-center justify-between">
                        <span className="text-[#737968]">NEMSA Installation &amp; Wiring</span>
                        <span className="font-medium text-black">{formatNaira(installationFee)}</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between font-semibold text-[#70A03C]">
                      <span>Initial Downpayment ({depositPct}%)</span>
                      <span>{formatNaira(initialDeposit)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#737968]">Financed Principal Balance</span>
                      <span className="font-medium text-black">{formatNaira(financedPrincipal)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#737968]">Administrative &amp; Verification Fee</span>
                      <span className="font-medium text-gray-700">Subject to Credit Approval</span>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-gray-300 font-heading font-bold text-[15px] text-black">
                      <span>Total Estimated Payable</span>
                      <span>{formatNaira(totalPrice)}</span>
                    </div>
                  </div>

                  {/* Early Schedule Preview Table */}
                  <div className="space-y-[8px] pt-2">
                    <span className="font-heading font-bold text-[11px] uppercase tracking-wider text-[#737968] block">
                      EARLY SCHEDULE PREVIEW
                    </span>
                    <div className="border border-[#D9D9D9] rounded-[8px] overflow-hidden text-[12px] bg-white">
                      <div className="grid grid-cols-3 bg-[#F2F7EC] p-2 font-heading font-bold text-[#344A1C] border-b border-[#D9D9D9]">
                        <span>Installment</span>
                        <span>Expected Due</span>
                        <span className="text-right">Amount</span>
                      </div>
                      <div className="divide-y divide-gray-100">
                        <div className="grid grid-cols-3 p-2 text-gray-700">
                          <span className="font-medium">Inst. #1</span>
                          <span>7 days post-commission</span>
                          <span className="text-right font-semibold text-black">{formatNaira(currentCommitment)}</span>
                        </div>
                        <div className="grid grid-cols-3 p-2 text-gray-700">
                          <span className="font-medium">Inst. #2</span>
                          <span>14 days post-commission</span>
                          <span className="text-right font-semibold text-black">{formatNaira(currentCommitment)}</span>
                        </div>
                        <div className="grid grid-cols-3 p-2 text-gray-700">
                          <span className="font-medium">Inst. #3</span>
                          <span>21 days post-commission</span>
                          <span className="text-right font-semibold text-black">{formatNaira(currentCommitment)}</span>
                        </div>
                        <div className="grid grid-cols-3 p-2 text-gray-700">
                          <span className="font-medium">Inst. #4</span>
                          <span>28 days post-commission</span>
                          <span className="text-right font-semibold text-black">{formatNaira(currentCommitment)}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Primary CTA + Security Badges */}
                <div className="space-y-[12px] pt-2">
                  <button
                    type="button"
                    onClick={() => setShowApplyModal(true)}
                    className="w-full bg-[#7BB042] text-white font-heading font-bold text-[16px] py-[16px] px-6 rounded-[12px] hover:bg-[#6aa035] transition shadow-md flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>Apply with this Plan</span>
                    <ArrowRight className="w-5 h-5" />
                  </button>

                  <div className="flex items-center justify-center gap-4 text-[11px] text-[#737968]">
                    <span className="flex items-center gap-1">
                      <Lock className="w-3 h-3 text-[#7BB042]" />
                      BVN Instant Escrow
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3 text-[#7BB042]" />
                      Encrypted
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <Check className="w-3 h-3 text-[#7BB042]" />
                      NEMSA Verified
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── 4. Section 5: WORKED EXAMPLE STRIP matching node 6146:4319 ─────── */}
        <section className="bg-[#F5B82E] rounded-[24px] border border-white/10 p-6 sm:p-10 lg:p-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8 shadow-sm">
          <div className="space-y-[12px] max-w-4xl">
            {/* Tag */}
            <div className="flex items-center gap-2 text-xs font-heading font-medium tracking-[0.6px] uppercase text-[#344A1C]">
              <span>VERIFIED CASE SCENARIO</span>
              <span>·</span>
              <span>IKEJA, LAGOS STATE</span>
            </div>

            {/* Title with check icon */}
            <div className="flex items-center gap-[12px]">
              <div className="w-[20px] h-[20px] rounded-full bg-black flex items-center justify-center shrink-0">
                <Check className="w-3 h-3 text-[#7BB042]" strokeWidth={3} />
              </div>
              <h3 className="font-heading font-bold text-[20px] sm:text-[24px] text-black">
                Engr. Babatunde&apos;s Healthcare Diagnostic Clinic
              </h3>
            </div>

            {/* Narrative */}
            <p className="font-sans text-[16px] sm:text-[18px] text-[#333] leading-[1.6]">
              De-escalated volatile generator operating expenses with a ₦3.95M commercial hybrid setup deployed for ₦1.18M upfront. The clinic reported saving over ₦140,000 monthly against previous diesel bills, paying the remaining balance comfortably from operational surplus.
            </p>

            <p className="text-[12px] text-black/80 italic font-sans pt-1">
              * Case study based on client deployment; individual site savings depend on grid availability and generation irradiance.
            </p>
          </div>

          {/* Metric Badge */}
          <div className="shrink-0 text-left lg:text-right bg-black/10 lg:bg-transparent p-4 lg:p-0 rounded-2xl w-full lg:w-auto">
            <span className="font-sans text-[14px] text-black lg:text-white block">
              Net Monthly Diesel Savings
            </span>
            <span className="font-heading font-bold text-[36px] sm:text-[44px] lg:text-[48px] text-[#577D2F] tracking-[-0.64px] block leading-tight">
              ~₦140,000
            </span>
          </div>
        </section>

        {/* ── 5. Section 6: ELIGIBILITY & KYC REQUIREMENTS CHECKLIST ────────── */}
        <section className="bg-black rounded-[32px] py-[80px] px-6 sm:px-10 lg:px-8 xl:px-10 text-white shadow-md">
          <div className="max-w-[1440px] mx-auto space-y-[32px]">
            {/* Header */}
            <div className="space-y-[8px]">
              <div className="flex items-center gap-[12px]">
                <div className="w-[20px] h-[20px] rounded-full bg-[#7BB042] flex items-center justify-center shrink-0">
                  <Check className="w-3 h-3 text-white" strokeWidth={3} />
                </div>
                <h2 className="font-heading font-bold text-[28px] sm:text-[32px] text-white tracking-[-0.64px]">
                  Three-Point Verification. Zero Asset Collateral.
                </h2>
              </div>
              <p className="font-sans text-[18px] sm:text-[20px] text-[#E8E8E8] max-w-4xl leading-[1.6]">
                Traditional banks demand landed property and months of physical statements. Pet-Feb Buy Small uses modern automated telemetry and biometric verification.
              </p>
            </div>

            {/* 3 Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-[24px] pt-[16px]">
              {/* Requirement 1: Green Card (Highlighted) */}
              <div className="bg-[#7BB042] border border-[#D9D9D9] rounded-[16px] p-[25px] flex flex-col justify-between min-h-[259px] shadow-sm text-white">
                <div className="space-y-[12px]">
                  <div className="w-[40px] h-[40px] rounded-[8px] bg-black border border-[#FEF8EA] flex items-center justify-center text-[#FEF8EA]">
                    <FileCheck2 className="w-5 h-5 text-[#FEF8EA]" />
                  </div>
                  <h3 className="font-heading font-semibold text-[20px] text-white">
                    1. Valid Nigerian Identification
                  </h3>
                  <p className="font-sans text-[14px] text-white/95 leading-[20px]">
                    National Identity Number (NIN slip or card), Valid Nigerian International Passport, Driver&apos;s License, or Permanent Voter&apos;s Card (PVC).
                  </p>
                </div>
                <div className="border-t border-[#F0EDED] pt-[17px] flex items-center gap-[8px] text-[12px] font-heading text-[#F2F7EC]">
                  <Check className="w-3.5 h-3.5" />
                  <span>Instant NIMC cross-check</span>
                </div>
              </div>

              {/* Requirement 2: White Card */}
              <div className="bg-white border border-[#D9D9D9] rounded-[16px] p-[25px] flex flex-col justify-between min-h-[259px] shadow-sm text-[#1B1C1C]">
                <div className="space-y-[12px]">
                  <div className="w-[40px] h-[40px] rounded-[8px] bg-[#F2F7EC] flex items-center justify-center text-[#3F6B1A]">
                    <Home className="w-5 h-5 text-[#3F6B1A]" />
                  </div>
                  <h3 className="font-heading font-semibold text-[20px] text-[#1B1C1C]">
                    2. Proof of Address &amp; Utility Bill
                  </h3>
                  <p className="font-sans text-[14px] text-[#42493A] leading-[20px]">
                    Recent electricity utility distribution bill (EKEDC, IKEDC, AEDC) or verified tenancy agreement dated within the last 3 months.
                  </p>
                </div>
                <div className="border-t border-[#F2F7EC] pt-[17px] flex items-center gap-[8px] text-[12px] font-heading text-[#3F6B1A]">
                  <Check className="w-3.5 h-3.5" />
                  <span>Site feasibility assessment</span>
                </div>
              </div>

              {/* Requirement 3: White Card */}
              <div className="bg-white border border-[#D9D9D9] rounded-[16px] p-[25px] flex flex-col justify-between min-h-[259px] shadow-sm text-[#1B1C1C]">
                <div className="space-y-[12px]">
                  <div className="w-[40px] h-[40px] rounded-[8px] bg-[#F2F7EC] flex items-center justify-center text-[#3F6B1A]">
                    <CreditCard className="w-5 h-5 text-[#3F6B1A]" />
                  </div>
                  <h3 className="font-heading font-semibold text-[20px] text-[#1B1C1C]">
                    3. BVN &amp; Automated Direct-Debit
                  </h3>
                  <p className="font-sans text-[14px] text-[#42493A] leading-[20px]">
                    Bank Verification Number (BVN) for identity validation and tokenised debit mandate via Paystack Escrow.
                  </p>
                </div>
                <div className="border-t border-[#F2F7EC] pt-[17px] flex items-center gap-[8px] text-[12px] font-heading text-[#3F6B1A]">
                  <Check className="w-3.5 h-3.5" />
                  <span>Escrow-secured tokenisation</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── 6. Section 8: TECHNICAL FREQUENTLY ASKED QUESTIONS ────────────── */}
        <section className="bg-[#F5B82E] rounded-[32px] py-[80px] px-6 sm:px-12 lg:px-[192px] shadow-sm">
          <div className="space-y-[32px]">
            {/* Header */}
            <div className="text-center space-y-[12px]">
              <div className="inline-flex items-center gap-[12px]">
                <div className="w-[18px] h-[18px] rounded-full bg-black flex items-center justify-center shrink-0">
                  <Check className="w-2.5 h-2.5 text-[#7BB042]" strokeWidth={3} />
                </div>
                <h2 className="font-heading font-bold text-[28px] sm:text-[32px] text-black tracking-[-0.16px]">
                  Frequently Asked Questions
                </h2>
              </div>
              <p className="font-sans text-[18px] sm:text-[20px] text-[#1C1C1C] max-w-2xl mx-auto leading-[1.6]">
                Clear answers regarding operational custody, grid fluctuations, and buyout rules.
              </p>
            </div>

            {/* Accordion FAQ Items */}
            <div className="space-y-[16px] pt-[16px]">
              {FAQS.map((faq, index) => {
                const isOpen = openFaq === index;
                return (
                  <div
                    key={index}
                    onClick={() => setOpenFaq(isOpen ? null : index)}
                    className={`rounded-[12px] transition-all cursor-pointer overflow-hidden p-[22px] ${
                      isOpen
                        ? "bg-black border-2 border-[#7BB042] text-white shadow-md"
                        : "bg-[#FBF9F8] border border-[#D9D9D9] text-[#1B1C1C] hover:border-gray-400"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4">
                      <h3 className="font-heading font-semibold text-[16px] sm:text-[18px] leading-snug">
                        {faq.q}
                      </h3>
                      <ChevronDown
                        className={`w-5 h-5 shrink-0 transition-transform ${
                          isOpen ? "rotate-180 text-[#7BB042]" : "text-gray-500"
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

        {/* ── 7. Section 9: FINAL CTA SECTION matching node 6146:4437 ───────── */}
        <section className="bg-black rounded-[32px] py-[80px] px-6 sm:px-12 lg:px-[192px] text-center text-white shadow-md">
          <div className="max-w-[896px] mx-auto space-y-[32px]">
            <div className="space-y-[12px]">
              <h2 className="font-heading font-bold text-[28px] sm:text-[32px] text-white tracking-[-0.64px]">
                Ready to power your facility on your own terms?
              </h2>
              <p className="font-sans text-[16px] sm:text-[18px] text-[#E8E8E8] max-w-xl mx-auto leading-relaxed">
                Start your Buy Small application now with zero collateral and lock in predictable weekly or monthly repayments.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-[16px] pt-[8px]">
              <button
                type="button"
                onClick={() => setShowApplyModal(true)}
                className="bg-[#7BB042] text-white font-heading font-bold text-[14px] sm:text-[15px] px-[32px] py-[16px] rounded-[10px] hover:bg-[#6aa035] transition shadow-md inline-flex items-center gap-[8px] cursor-pointer"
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

      {/* ── Application Modal Form ────────────────────────────────────────── */}
      {showApplyModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 md:p-6 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="buy-small-modal-title"
        >
          <div className="bg-white rounded-[24px] overflow-hidden max-w-2xl w-full shadow-2xl relative border border-[#D9D9D9] my-auto max-h-[92vh] flex flex-col">
            {/* Modal Header */}
            <div className="px-5 py-4 sm:px-7 sm:py-5 border-b border-gray-100 flex items-center justify-between gap-4 bg-white shrink-0">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-[#E8F3DA] text-[#3F6B1A] flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5 text-[#7BB042]" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="buy-small-modal-title"
                    className="font-heading font-bold text-lg sm:text-xl text-gray-950 leading-snug truncate"
                  >
                    Apply for Pet-Feb Buy Small
                  </h3>
                  <p className="text-xs sm:text-sm text-gray-500 font-sans truncate">
                    Zero-collateral flexible solar asset financing
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowApplyModal(false);
                  setSubmittedRef(null);
                }}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 hover:text-gray-900 transition flex items-center justify-center shrink-0 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!checkingAuth && customerProfile?.verificationStatus !== "verified" ? (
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
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 min-h-[48px] rounded-xl bg-[#7BB042] hover:bg-[#6A9E36] text-black text-sm font-bold font-heading transition"
                  >
                    <span>
                      {!customerProfile
                        ? "Go to Customer Account"
                        : "Open KYC Dashboard"}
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
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#E8F3DA] text-[#7BB042] mx-auto flex items-center justify-center shadow-xs">
                  <CheckCircle2 className="w-9 h-9 sm:w-11 sm:h-11" />
                </div>

                <div className="space-y-2">
                  <h4 className="font-heading font-bold text-2xl sm:text-3xl text-gray-950">
                    Application Initiated!
                  </h4>
                  <p className="text-sm sm:text-base text-gray-600 max-w-md mx-auto leading-relaxed">
                    Your Buy Small application has been logged. Please keep your verification reference safe:
                  </p>
                </div>

                <div className="bg-[#F8FAF4] border border-[#D6E7C4] rounded-2xl p-4 sm:p-5 max-w-md mx-auto space-y-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#3F6B1A] block">
                    Verification Reference
                  </span>
                  <strong className="text-gray-950 block text-lg sm:text-xl font-mono tracking-wide">
                    {submittedRef}
                  </strong>
                </div>

                <p className="text-xs sm:text-sm text-gray-600 max-w-md mx-auto leading-relaxed">
                  Our credit assessment desk and certified engineering team will review your submission and contact you within 24 business hours to verify details and confirm formal repayment schedules. No charges or commitments are finalized until official documentation is approved by you.
                </p>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowApplyModal(false);
                      setSubmittedRef(null);
                    }}
                    className="w-full sm:w-auto min-w-[160px] px-8 py-3.5 rounded-xl bg-black text-white text-sm font-bold font-heading hover:bg-gray-800 transition cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleApplySubmit}
                className="flex flex-col flex-1 min-h-0"
              >
                {/* Scrollable Modal Body */}
                <div className="p-5 sm:p-7 space-y-6 overflow-y-auto min-h-0 flex-1">
                  {/* Selected Package & Payment Summary Card */}
                  <div className="bg-[#F8FAF4] border border-[#D6E7C4] rounded-2xl p-4 sm:p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#3F6B1A]">
                          <ShieldCheck className="w-3.5 h-3.5 text-[#7BB042]" />
                          Selected Solar Package
                        </span>
                        <h4 className="font-heading font-bold text-sm sm:text-base text-gray-950 leading-snug">
                          {selectedPkg.name}
                        </h4>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-white border border-[#D6E7C4] text-[11px] font-semibold text-[#3F6B1A] shrink-0">
                        {tenureMonths} Months Tenure
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-[#D6E7C4]/70">
                      <div className="bg-white/90 rounded-xl p-3 border border-[#E4F0D6]">
                        <span className="text-[11px] text-gray-500 block">
                          Initial Deposit ({depositPct}%)
                        </span>
                        <span className="font-heading font-bold text-sm sm:text-base text-gray-950 mt-0.5 block">
                          {formatNaira(initialDeposit)}
                        </span>
                      </div>

                      <div className="bg-white/90 rounded-xl p-3 border border-[#E4F0D6]">
                        <span className="text-[11px] text-gray-500 block">
                          {cadence} Repayment
                        </span>
                        <span className="font-heading font-bold text-sm sm:text-base text-[#3F6B1A] mt-0.5 block">
                          {formatNaira(currentCommitment)}
                          <span className="text-xs font-normal text-gray-500">
                            /{cadenceLabel}
                          </span>
                        </span>
                      </div>

                      <div className="bg-white/90 rounded-xl p-3 border border-[#E4F0D6]">
                        <span className="text-[11px] text-gray-500 block">
                          Financed Principal
                        </span>
                        <span className="font-heading font-bold text-sm sm:text-base text-gray-950 mt-0.5 block">
                          {formatNaira(financedPrincipal)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Form Fields Section */}
                  <div className="space-y-4 sm:space-y-5">
                    {/* Full Legal Name */}
                    <div className="space-y-1.5">
                      <label className="block text-xs sm:text-sm font-semibold text-gray-800">
                        Full Legal Name <span className="text-gray-400 font-normal">(as on NIN/Passport)</span>
                      </label>
                      <div className="relative flex items-center">
                        <User className="w-4 h-4 text-gray-400 absolute left-3.5 pointer-events-none" />
                        <input
                          type="text"
                          required
                          placeholder="Full name"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          className="w-full pl-10 pr-4 py-3 min-h-[46px] text-base sm:text-sm text-gray-900 bg-gray-50/70 border border-gray-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#7BB042] focus:border-[#7BB042] transition"
                        />
                      </div>
                    </div>

                    {/* Email & Phone */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
                      <div className="space-y-1.5">
                        <label className="block text-xs sm:text-sm font-semibold text-gray-800">
                          Email Address
                        </label>
                        <div className="relative flex items-center">
                          <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 pointer-events-none" />
                          <input
                            type="email"
                            required
                            placeholder="name@example.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full pl-10 pr-4 py-3 min-h-[46px] text-base sm:text-sm text-gray-900 bg-gray-50/70 border border-gray-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#7BB042] focus:border-[#7BB042] transition"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs sm:text-sm font-semibold text-gray-800">
                          Phone Number <span className="text-gray-400 font-normal">(WhatsApp)</span>
                        </label>
                        <div className="relative flex items-center">
                          <Phone className="w-4 h-4 text-gray-400 absolute left-3.5 pointer-events-none" />
                          <input
                            type="tel"
                            required
                            placeholder="+234 800 000 0000"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            className="w-full pl-10 pr-4 py-3 min-h-[46px] text-base sm:text-sm text-gray-900 bg-gray-50/70 border border-gray-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#7BB042] focus:border-[#7BB042] transition"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Installation State & ID Type */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
                      <div className="space-y-1.5">
                        <label className="block text-xs sm:text-sm font-semibold text-gray-800">
                          Installation State
                        </label>
                        <div className="relative flex items-center">
                          <MapPin className="w-4 h-4 text-gray-400 absolute left-3.5 pointer-events-none" />
                          <select
                            value={state}
                            onChange={(e) => setState(e.target.value)}
                            className="w-full pl-10 pr-9 py-3 min-h-[46px] text-base sm:text-sm text-gray-900 bg-gray-50/70 border border-gray-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#7BB042] focus:border-[#7BB042] transition appearance-none cursor-pointer"
                          >
                            <option value="Lagos">Lagos State</option>
                            <option value="Abuja">Abuja (FCT)</option>
                            <option value="Rivers">Rivers State (Port Harcourt)</option>
                            <option value="Ogun">Ogun State</option>
                            <option value="Oyo">Oyo State</option>
                            <option value="Delta">Delta State</option>
                            <option value="Other">Other State</option>
                          </select>
                          <ChevronDown className="w-4 h-4 text-gray-400 absolute right-3.5 pointer-events-none" />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs sm:text-sm font-semibold text-gray-800">
                          Identity Document Type
                        </label>
                        <div className="relative flex items-center">
                          <FileText className="w-4 h-4 text-gray-400 absolute left-3.5 pointer-events-none" />
                          <select
                            value={idType}
                            onChange={(e) => setIdType(e.target.value)}
                            className="w-full pl-10 pr-9 py-3 min-h-[46px] text-base sm:text-sm text-gray-900 bg-gray-50/70 border border-gray-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#7BB042] focus:border-[#7BB042] transition appearance-none cursor-pointer"
                          >
                            <option value="National Identity Number (NIN)">National ID (NIN)</option>
                            <option value="International Passport">International Passport</option>
                            <option value="Drivers License">Driver&apos;s License</option>
                            <option value="Voters Card">Voter&apos;s Card (PVC)</option>
                          </select>
                          <ChevronDown className="w-4 h-4 text-gray-400 absolute right-3.5 pointer-events-none" />
                        </div>
                      </div>
                    </div>

                    {/* Identity Number */}
                    <div className="space-y-1.5">
                      <label className="block text-xs sm:text-sm font-semibold text-gray-800">
                        Identity Number <span className="text-gray-400 font-normal">(11-digit NIN or Document No)</span>
                      </label>
                      <div className="relative flex items-center">
                        <CreditCard className="w-4 h-4 text-gray-400 absolute left-3.5 pointer-events-none" />
                        <input
                          type="text"
                          required
                          placeholder="11-digit NIN or Document Number"
                          value={idNumber}
                          onChange={(e) => setIdNumber(e.target.value)}
                          className="w-full pl-10 pr-4 py-3 min-h-[46px] text-base sm:text-sm text-gray-900 bg-gray-50/70 border border-gray-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#7BB042] focus:border-[#7BB042] transition"
                        />
                      </div>
                    </div>

                    {/* Installation Site Address */}
                    <div className="space-y-1.5">
                      <label className="block text-xs sm:text-sm font-semibold text-gray-800">
                        Installation Site Address
                      </label>
                      <div className="relative flex items-center">
                        <Home className="w-4 h-4 text-gray-400 absolute left-3.5 pointer-events-none" />
                        <input
                          type="text"
                          required
                          placeholder="Street address, building number, area"
                          value={address}
                          onChange={(e) => setAddress(e.target.value)}
                          className="w-full pl-10 pr-4 py-3 min-h-[46px] text-base sm:text-sm text-gray-900 bg-gray-50/70 border border-gray-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#7BB042] focus:border-[#7BB042] transition"
                        />
                      </div>
                    </div>

                    {/* Terms & Conditions Consent Box */}
                    <div className="pt-1">
                      <label className="flex items-start gap-3 p-3.5 sm:p-4 rounded-xl bg-gray-50 border border-gray-200/80 cursor-pointer hover:border-gray-300 transition">
                        <input
                          type="checkbox"
                          checked={agreeTerms}
                          onChange={(e) => setAgreeTerms(e.target.checked)}
                          className="mt-0.5 w-4 h-4 sm:w-5 sm:h-5 rounded text-[#7BB042] focus:ring-[#7BB042] shrink-0 cursor-pointer"
                        />
                        <span className="text-xs sm:text-sm text-gray-600 leading-relaxed">
                          I agree to the Pet-Feb Buy Small asset financing terms, BVN credit cross-check, and automated Paystack tokenisation mandate upon system signoff.
                        </span>
                      </label>
                    </div>
                  </div>
                </div>

                {/* Modal Footer */}
                <div className="px-5 py-4 sm:px-7 sm:py-5 border-t border-gray-100 bg-gray-50/80 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center justify-center sm:justify-start gap-2 text-xs text-gray-500">
                    <Lock className="w-3.5 h-3.5 text-[#7BB042] shrink-0" />
                    <span>Encrypted identity verification</span>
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
                      className="w-full sm:w-auto px-6 py-3 min-h-[46px] rounded-xl bg-[#7BB042] text-white text-xs sm:text-sm font-bold font-heading hover:bg-[#6aa035] transition disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                    >
                      <span>
                        {isSubmitting ? "Submitting..." : "Submit Verification Application"}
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
