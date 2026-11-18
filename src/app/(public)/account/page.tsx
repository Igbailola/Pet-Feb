"use client";

import { useState, useEffect, useActionState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  User,
  Lock,
  Mail,
  Phone,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  LogOut,
  Package,
  ShoppingBag,
  Truck,
  ShieldCheck,
  FileText,
  Upload,
  Clock,
  RefreshCw,
  KeyRound,
} from "lucide-react";
import {
  customerLoginAction,
  customerRegisterAction,
  verifyCustomerEmailOtpAction,
  resendCustomerVerificationAction,
  customerLogoutAction,
  getCustomerProfileAction,
  type CustomerProfile,
  type CustomerAuthState,
} from "@/app/actions/customer-auth";
import {
  submitCustomerKycAction,
  type VerificationActionResult,
} from "@/app/actions/verifications";
import { useCart } from "@/lib/cart-context";
import { formatNaira, resolveMediaUrl } from "@/lib/public-types";

interface StoredOrder {
  orderId: string;
  date: string;
  total: number;
  status?: string;
  email?: string;
  items?: Array<{
    id: string;
    name: string;
    quantity: number;
    price: number;
  }>;
}

const initialAuthState: CustomerAuthState = {};
const initialKycState: VerificationActionResult = {};

function CustomerAccountContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "";
  const verifiedFromLink = searchParams.get("verified") === "1";
  const linkError = searchParams.get("error") === "invalid_or_expired_link";

  const { items, subtotal, isHydrated } = useCart();

  const [activeTab, setActiveTab] = useState<"signin" | "register" | "verify">(
    searchParams.get("mode") === "verify"
      ? "verify"
      : searchParams.get("mode") === "register"
      ? "register"
      : "signin"
  );
  const [customer, setCustomer] = useState<CustomerProfile | null>(null);
  const [signedOutManual, setSignedOutManual] = useState(false);
  const [loadingSession, setLoadingSession] = useState(true);
  const [signingOut, setSigningOut] = useState(false);
  const [showKycForm, setShowKycForm] = useState(false);
  const [verifyEmailInput, setVerifyEmailInput] = useState("");
  const [resendStatus, setResendStatus] = useState<{
    loading?: boolean;
    message?: string;
    error?: string;
    devOtp?: string;
  }>({});

  const [orders] = useState<StoredOrder[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const rawOrders = localStorage.getItem("petfeb_orders");
        if (rawOrders) {
          const parsed = JSON.parse(rawOrders);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {}
    }
    return [];
  });

  const [loginState, loginFormAction, loginPending] = useActionState(
    customerLoginAction,
    initialAuthState
  );
  const [registerState, registerFormAction, registerPending] = useActionState(
    customerRegisterAction,
    initialAuthState
  );
  const [otpState, otpFormAction, otpPending] = useActionState(
    verifyCustomerEmailOtpAction,
    initialAuthState
  );
  const [kycState, kycFormAction, kycPending] = useActionState(
    submitCustomerKycAction,
    initialKycState
  );

  // Load existing verified customer session
  useEffect(() => {
    let active = true;
    (async () => {
      const profile = await getCustomerProfileAction();
      if (!active) return;
      if (profile && profile.emailVerified) {
        setCustomer(profile);
      } else {
        try {
          localStorage.removeItem("petfeb_customer_profile");
        } catch {}
      }
      setLoadingSession(false);
    })();

    return () => {
      active = false;
    };
  }, [kycState.success]);

  // Switch to verify screen when registration or login requires email verification
  const pendingVerificationEmail =
    otpState.pendingEmail ||
    registerState.pendingEmail ||
    loginState.pendingEmail ||
    verifyEmailInput;

  const activeDevOtpHint =
    resendStatus.devOtp ||
    otpState.devOtpHint ||
    registerState.devOtpHint ||
    loginState.devOtpHint;

  const isVerifyMode =
    activeTab === "verify" ||
    Boolean(
      registerState.requiresEmailVerification ||
        loginState.requiresEmailVerification ||
        otpState.requiresEmailVerification
    );

  const activeCustomer: CustomerProfile | null = signedOutManual
    ? null
    : otpState.customer || loginState.customer || customer;

  // Handle post-login or post-verification redirect
  useEffect(() => {
    const completedState = otpState.success
      ? otpState
      : loginState.success
      ? loginState
      : null;

    if (completedState?.success && completedState.customer?.emailVerified) {
      if (nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//") && !nextPath.startsWith("/admin")) {
        router.push(nextPath);
      }
    }
  }, [loginState, otpState, nextPath, router]);

  const handleLogout = async () => {
    setSigningOut(true);
    await customerLogoutAction();
    try {
      localStorage.removeItem("petfeb_customer_profile");
    } catch {}
    setCustomer(null);
    setSignedOutManual(true);
    setSigningOut(false);
    router.refresh();
  };

  const handleResendCode = async () => {
    const targetEmail = pendingVerificationEmail.trim();
    if (!targetEmail) {
      setResendStatus({ error: "Please enter your email address first." });
      return;
    }
    setResendStatus({ loading: true });
    const res = await resendCustomerVerificationAction(targetEmail);
    setResendStatus({
      loading: false,
      message: res.message,
      error: res.error,
      devOtp: res.devOtpHint,
    });
  };

  // Strict order isolation: only show orders whose email matches the verified customer's email
  const customerOrders = activeCustomer
    ? orders.filter(
        (o) =>
          typeof o.email === "string" &&
          o.email.trim().toLowerCase() === activeCustomer.email.toLowerCase()
      )
    : [];

  if (loadingSession) {
    return (
      <div className="bg-[#FBF9F8] py-24 min-h-[65vh] font-sans">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 text-center text-sm text-[#5C5C5C]">
          Checking your Pet-Feb customer session...
        </div>
      </div>
    );
  }

  // ── Authenticated & Email-Verified Customer Dashboard View ─────────
  if (activeCustomer && activeCustomer.emailVerified) {
    const kycStatus = kycState.success
      ? "pending"
      : activeCustomer.verificationStatus || "not_started";
    const latestSub = activeCustomer.latestSubmission;
    const activeRefCode = kycState.refCode || latestSub?.refCode;

    return (
      <div className="bg-[#FBF9F8] py-10 sm:py-16 min-h-[75vh] font-sans">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          {/* Header Bar */}
          <div className="bg-black text-white rounded-[24px] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-md">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-heading font-bold uppercase tracking-wider text-[#7BB042]">
                <CheckCircle2 className="w-4 h-4 text-[#7BB042]" />
                <span>Email Verified Customer Account</span>
              </div>
              <h1 className="font-heading font-bold text-2xl sm:text-3xl text-white">
                Welcome, {activeCustomer.fullName}
              </h1>
              <p className="text-xs sm:text-sm text-gray-300">{activeCustomer.email}</p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {items.length > 0 && (
                <Link
                  href="/checkout"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-[12px] bg-[#7BB042] text-black font-heading font-bold text-xs sm:text-sm hover:bg-[#6A9E36] transition shadow-xs"
                >
                  <span>Continue to Checkout</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              )}
              <button
                type="button"
                onClick={handleLogout}
                disabled={signingOut}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-[12px] bg-white/10 hover:bg-white/20 text-white font-heading font-semibold text-xs sm:text-sm transition cursor-pointer disabled:opacity-50"
              >
                <LogOut className="w-4 h-4" />
                <span>{signingOut ? "Signing out..." : "Sign Out"}</span>
              </button>
            </div>
          </div>

          {verifiedFromLink && (
            <div className="bg-[#E8F3DA] border border-[#D2E8B5] rounded-[16px] p-4 flex items-center gap-3 text-xs sm:text-sm text-[#2F5212] font-medium">
              <CheckCircle2 className="w-5 h-5 text-[#3F6B1A] shrink-0" />
              <span>
                Your email ownership has been verified and your customer account is now active.
              </span>
            </div>
          )}

          {/* ── Buy Small Identity Verification (KYC) Section ────────── */}
          <div className="bg-white border border-[#D9D9D9] rounded-[24px] p-6 sm:p-8 shadow-2xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#EBEBEB]">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#3F6B1A]" />
                  <h2 className="font-heading font-bold text-xl text-black">
                    Buy Small Identity Verification (KYC)
                  </h2>
                </div>
                <p className="text-xs sm:text-sm text-[#5C5C5C]">
                  Outright purchases never require KYC. Identity verification is required only to unlock Buy Small installment financing.
                </p>
              </div>

              {/* Status Chip per design-system.md §5.10 */}
              {kycStatus === "verified" && (
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#E8F3DA] text-[#2F5212] text-xs font-heading font-bold shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>KYC Verified — Buy Small Unlocked</span>
                </span>
              )}
              {kycStatus === "pending" && (
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#FDF0CC] text-[#8A5A00] text-xs font-heading font-bold shrink-0">
                  <Clock className="w-4 h-4" />
                  <span>Pending Staff Review</span>
                </span>
              )}
              {kycStatus === "rejected" && (
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#FCE8E6] text-[#B3261E] text-xs font-heading font-bold shrink-0">
                  <AlertCircle className="w-4 h-4" />
                  <span>Verification Rejected</span>
                </span>
              )}
              {kycStatus === "not_started" && (
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#F2F2F2] text-[#333333] text-xs font-heading font-bold shrink-0">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Not Started — Buy Small Locked</span>
                </span>
              )}
            </div>

            {/* State 1: KYC Approved */}
            {kycStatus === "verified" && (
              <div className="bg-[#F4F9EC] border border-[#D2E8B5] rounded-[16px] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="font-heading font-bold text-base sm:text-lg text-[#1F3A0B]">
                    Buy Small Financing Access Granted
                  </h3>
                  <p className="text-xs sm:text-sm text-[#333333] max-w-xl">
                    Your identity verification has been approved by our verification desk. You can now apply for and complete Buy Small installment plans on eligible Solar Home System (SHS) packages.
                  </p>
                </div>
                <Link
                  href="/buy-small"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] rounded-[10px] bg-[#7BB042] hover:bg-[#6A9E36] text-black font-heading font-bold text-xs sm:text-sm transition shrink-0"
                >
                  <span>Proceed to Buy Small</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            )}

            {/* State 2: KYC Pending Review */}
            {kycStatus === "pending" && (
              <div className="bg-[#FEF8E7] border border-[#FBE29A] rounded-[16px] p-5 sm:p-6 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-heading font-bold text-base sm:text-lg text-[#8A5A00]">
                    Identity Verification Under Review
                  </h3>
                  {activeRefCode && (
                    <span className="text-xs font-heading font-bold px-3 py-1 rounded-md bg-white border border-[#FBE29A] text-[#333333]">
                      Ref: {activeRefCode}
                    </span>
                  )}
                </div>
                <p className="text-xs sm:text-sm text-[#333333] leading-relaxed">
                  Your identity verification submission is currently being reviewed by authorized Pet-Feb verification staff. Duplicate submissions are locked while your review is pending. Buy Small purchasing will unlock automatically once approved.
                </p>
              </div>
            )}

            {/* State 3: KYC Rejected */}
            {kycStatus === "rejected" && (
              <div className="bg-[#FCE8E6] border border-[#F8B4B4] rounded-[16px] p-5 sm:p-6 space-y-4">
                <div className="space-y-1">
                  <h3 className="font-heading font-bold text-base sm:text-lg text-[#B3261E]">
                    Identity Verification Requires Resubmission
                  </h3>
                  <p className="text-xs sm:text-sm text-[#333333]">
                    <strong>Reviewer Note:</strong>{" "}
                    {latestSub?.rejectionReason ||
                      "The submitted identity details or document could not be verified. Please upload a clear, valid government ID document."}
                  </p>
                </div>
                {!showKycForm && (
                  <button
                    type="button"
                    onClick={() => setShowKycForm(true)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-[10px] bg-black text-white font-heading font-bold text-xs sm:text-sm hover:bg-gray-900 transition cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Update &amp; Resubmit Identity Verification</span>
                  </button>
                )}
              </div>
            )}

            {/* State 4: KYC Not Started Intro */}
            {kycStatus === "not_started" && !showKycForm && (
              <div className="bg-[#F8F8F8] border border-[#D9D9D9] rounded-[16px] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5 max-w-xl">
                  <h3 className="font-heading font-bold text-base text-black">
                    Want to pay in installments with Buy Small?
                  </h3>
                  <p className="text-xs sm:text-sm text-[#5C5C5C] leading-relaxed">
                    Buy Small remains locked until you complete identity verification and receive approval. Submit your valid government ID (NIN, International Passport, Driver&apos;s Licence, or Voter&apos;s Card) to begin verification.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowKycForm(true)}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-[10px] bg-[#7BB042] hover:bg-[#6A9E36] text-black font-heading font-bold text-xs sm:text-sm transition shrink-0 cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  <span>Start Identity Verification</span>
                </button>
              </div>
            )}

            {/* KYC Submission Form (shown only for not_started or rejected when opened) */}
            {(kycStatus === "not_started" || kycStatus === "rejected") && showKycForm && (
              <form
                action={kycFormAction}
                className="bg-[#F8F8F8] border border-[#D9D9D9] rounded-[18px] p-5 sm:p-6 space-y-5"
              >
                <div className="flex items-center justify-between border-b border-[#D9D9D9] pb-3">
                  <div>
                    <h3 className="font-heading font-bold text-base sm:text-lg text-black">
                      Submit Identity Verification (KYC)
                    </h3>
                    <p className="text-xs text-[#5C5C5C]">
                      Documents are encrypted and stored in a private verification bucket accessible only to authorized verification staff.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowKycForm(false)}
                    className="text-xs font-heading font-semibold text-[#5C5C5C] hover:text-black cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>

                {kycState.error && (
                  <div
                    role="alert"
                    className="bg-[#FCE8E6] border border-[#F8B4B4] text-[#B3261E] rounded-[10px] px-4 py-3 text-xs sm:text-sm font-medium flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{kycState.error}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="kyc-id-type"
                      className="font-heading font-semibold text-xs text-black block"
                    >
                      Identity Document Type (required)
                    </label>
                    <select
                      id="kyc-id-type"
                      name="idType"
                      required
                      defaultValue="National Identity Number (NIN)"
                      className="w-full h-[48px] px-3.5 rounded-[10px] border border-[#8A8A8A] bg-white text-sm text-[#333333] focus:outline-none focus:ring-2 focus:ring-black"
                    >
                      <option value="National Identity Number (NIN)">
                        National Identity Number (NIN)
                      </option>
                      <option value="International Passport">
                        International Passport
                      </option>
                      <option value="Drivers License">Driver&apos;s Licence</option>
                      <option value="Voters Card">Voter&apos;s Card (PVC)</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="kyc-id-number"
                      className="font-heading font-semibold text-xs text-black block"
                    >
                      ID / NIN Number (required)
                    </label>
                    <input
                      id="kyc-id-number"
                      name="idNumber"
                      type="text"
                      required
                      placeholder="Enter your 11-digit NIN or ID number"
                      className="w-full h-[48px] px-3.5 rounded-[10px] border border-[#8A8A8A] bg-white text-sm text-[#333333] focus:outline-none focus:ring-2 focus:ring-black"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="kyc-document-file"
                    className="font-heading font-semibold text-xs text-black block"
                  >
                    Upload Identity Document Image or PDF (max 5 MB)
                  </label>
                  <div className="bg-white border border-[#8A8A8A] rounded-[10px] p-3 flex items-center gap-3">
                    <Upload className="w-4 h-4 text-[#3F6B1A] shrink-0" />
                    <input
                      id="kyc-document-file"
                      name="document_file"
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      className="w-full text-xs text-[#333333] file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-[#E8F3DA] file:text-[#2F5212] hover:file:bg-[#D2E8B5]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="kyc-address"
                      className="font-heading font-semibold text-xs text-black block"
                    >
                      Residential / Installation Address (optional)
                    </label>
                    <input
                      id="kyc-address"
                      name="address"
                      type="text"
                      placeholder="Street address, area"
                      className="w-full h-[48px] px-3.5 rounded-[10px] border border-[#8A8A8A] bg-white text-sm text-[#333333] focus:outline-none focus:ring-2 focus:ring-black"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="kyc-state"
                      className="font-heading font-semibold text-xs text-black block"
                    >
                      State (optional)
                    </label>
                    <input
                      id="kyc-state"
                      name="state"
                      type="text"
                      placeholder="e.g. Lagos, Rivers, Abuja"
                      className="w-full h-[48px] px-3.5 rounded-[10px] border border-[#8A8A8A] bg-white text-sm text-[#333333] focus:outline-none focus:ring-2 focus:ring-black"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="kyc-employment"
                      className="font-heading font-semibold text-xs text-black block"
                    >
                      Employment / Business Type (optional)
                    </label>
                    <input
                      id="kyc-employment"
                      name="employmentStatus"
                      type="text"
                      placeholder="Optional"
                      className="w-full h-[48px] px-3.5 rounded-[10px] border border-[#8A8A8A] bg-white text-sm text-[#333333] focus:outline-none focus:ring-2 focus:ring-black"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="kyc-income"
                      className="font-heading font-semibold text-xs text-black block"
                    >
                      Estimated Monthly Income Band (optional)
                    </label>
                    <input
                      id="kyc-income"
                      name="monthlyIncome"
                      type="text"
                      placeholder="Optional"
                      className="w-full h-[48px] px-3.5 rounded-[10px] border border-[#8A8A8A] bg-white text-sm text-[#333333] focus:outline-none focus:ring-2 focus:ring-black"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={kycPending}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[48px] rounded-[10px] bg-[#7BB042] hover:bg-[#6A9E36] text-black font-heading font-bold text-xs sm:text-sm transition cursor-pointer disabled:opacity-50"
                  >
                    <span>
                      {kycPending
                        ? "Submitting Verification..."
                        : "Submit Identity Verification"}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Account Details & Order History Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Profile Details Card (4 cols) */}
            <div className="lg:col-span-4 bg-white border border-[#D9D9D9] rounded-[20px] p-5 sm:p-6 space-y-4 shadow-2xs">
              <div className="flex items-center gap-2.5 pb-3 border-b border-[#EBEBEB]">
                <User className="w-5 h-5 text-[#3F6B1A]" />
                <h2 className="font-heading font-bold text-lg text-[#1B1C1C]">
                  Account Details
                </h2>
              </div>
              <div className="space-y-3 text-xs sm:text-sm">
                <div>
                  <span className="text-[#5C5C5C] block text-xs">Full Name</span>
                  <span className="font-semibold text-[#1B1C1C]">
                    {activeCustomer.fullName}
                  </span>
                </div>
                <div>
                  <span className="text-[#5C5C5C] block text-xs">Email Address</span>
                  <span className="font-semibold text-[#1B1C1C]">
                    {activeCustomer.email}
                  </span>
                </div>
                {activeCustomer.phone && (
                  <div>
                    <span className="text-[#5C5C5C] block text-xs">Phone Number</span>
                    <span className="font-semibold text-[#1B1C1C]">
                      {activeCustomer.phone}
                    </span>
                  </div>
                )}
              </div>
              <div className="pt-3 border-t border-[#EBEBEB] flex flex-col gap-2">
                <Link
                  href="/track-order"
                  className="inline-flex items-center justify-between px-3.5 py-2.5 rounded-[10px] bg-[#FBF9F8] border border-[#D9D9D9] text-xs font-heading font-semibold text-[#1B1C1C] hover:border-[#7BB042] transition"
                >
                  <span className="flex items-center gap-2">
                    <Truck className="w-4 h-4 text-[#3F6B1A]" />
                    Track Order by Reference
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#5C5C5C]" />
                </Link>
                <Link
                  href="/shop"
                  className="inline-flex items-center justify-between px-3.5 py-2.5 rounded-[10px] bg-[#FBF9F8] border border-[#D9D9D9] text-xs font-heading font-semibold text-[#1B1C1C] hover:border-[#7BB042] transition"
                >
                  <span className="flex items-center gap-2">
                    <ShoppingBag className="w-4 h-4 text-[#3F6B1A]" />
                    Browse Solar Shop
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#5C5C5C]" />
                </Link>
              </div>
            </div>

            {/* Order History Card (8 cols) */}
            <div className="lg:col-span-8 bg-white border border-[#D9D9D9] rounded-[20px] p-5 sm:p-6 space-y-4 shadow-2xs">
              <div className="flex items-center justify-between pb-3 border-b border-[#EBEBEB]">
                <div className="flex items-center gap-2.5">
                  <Package className="w-5 h-5 text-[#3F6B1A]" />
                  <h2 className="font-heading font-bold text-lg text-[#1B1C1C]">
                    Order History &amp; Dispatch Tracking
                  </h2>
                </div>
                <span className="text-xs font-semibold text-[#5C5C5C]">
                  {customerOrders.length}{" "}
                  {customerOrders.length === 1 ? "order" : "orders"}
                </span>
              </div>

              {customerOrders.length === 0 ? (
                <div className="py-10 text-center space-y-3">
                  <Package className="w-10 h-10 text-gray-300 mx-auto" />
                  <p className="text-sm font-medium text-[#1B1C1C]">
                    No recent orders recorded for {activeCustomer.email} yet.
                  </p>
                  <p className="text-xs text-[#5C5C5C] max-w-md mx-auto">
                    Outright orders can be placed anytime with or without an account. You can also track any order using your Order Reference and matching email or phone number.
                  </p>
                  <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                    <Link
                      href="/shop"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[10px] bg-[#7BB042] text-black text-xs font-heading font-bold hover:bg-[#6A9E36] transition"
                    >
                      Explore Solar Shop
                    </Link>
                    <Link
                      href="/track-order"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[10px] border border-[#D9D9D9] text-[#1B1C1C] text-xs font-heading font-semibold hover:bg-gray-50 transition"
                    >
                      Track Existing Order
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {customerOrders.map((ord) => (
                    <div
                      key={ord.orderId}
                      className="p-4 rounded-[14px] border border-[#E5E5E5] bg-[#FBF9F8] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-heading font-bold text-sm text-[#3F6B1A]">
                            {ord.orderId}
                          </span>
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#E8F3DA] text-[#2F5212] font-semibold">
                            {ord.status || "Registered"}
                          </span>
                        </div>
                        <p className="text-xs text-[#5C5C5C]">
                          Placed {ord.date} · Total:{" "}
                          <strong className="text-[#1B1C1C]">
                            {formatNaira(ord.total)}
                          </strong>
                        </p>
                      </div>
                      <Link
                        href={`/track-order?ref=${encodeURIComponent(ord.orderId)}`}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[10px] bg-black text-white text-xs font-heading font-bold hover:bg-gray-900 transition shrink-0"
                      >
                        <Truck className="w-3.5 h-3.5 text-[#7BB042]" />
                        <span>Track Dispatch</span>
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── Unauthenticated / Unverified Customer View ─────────────────────
  const activeError = isVerifyMode
    ? otpState.error || loginState.error || (linkError ? "Your verification link is invalid or has expired. Please enter a 6-digit code or request a new one below." : undefined)
    : activeTab === "signin"
    ? loginState.error
    : registerState.error;

  const redirectTarget = nextPath || "/account";

  return (
    <div className="bg-[#FBF9F8] py-10 sm:py-16 min-h-[75vh] font-sans">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Sign In / Create Account / Verify Email Card (7 cols) */}
          <div className="lg:col-span-7 bg-white border border-[#D9D9D9] rounded-[24px] p-6 sm:p-8 lg:p-10 shadow-sm space-y-6">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-heading font-bold uppercase tracking-wider text-[#3F6B1A]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#F5B82E]" />
                <span>Pet-Feb Customer &amp; Buy Small Portal</span>
              </div>
              <h1 className="font-heading font-bold text-2xl sm:text-3xl text-[#1B1C1C]">
                {isVerifyMode
                  ? "Verify your email address"
                  : activeTab === "signin"
                  ? "Sign in to your Pet-Feb account"
                  : "Create your Pet-Feb customer account"}
              </h1>
              <p className="text-xs sm:text-sm text-[#5C5C5C] leading-relaxed">
                {isVerifyMode
                  ? "Account ownership verification is required before signing in and accessing protected account or Buy Small features."
                  : "Create an account and verify your email to manage Buy Small identity verification (KYC) and track your financing applications. Ordinary outright purchases do not require an account."}
              </p>
            </div>

            {/* Segmented Mode Switcher */}
            {!isVerifyMode && (
              <div className="bg-[#F4F9EC] border border-[#D2E8B5] rounded-[12px] p-1 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveTab("signin")}
                  className={`py-2.5 px-4 rounded-[9px] text-xs sm:text-sm font-heading font-bold transition cursor-pointer ${
                    activeTab === "signin"
                      ? "bg-[#7BB042] text-black shadow-xs"
                      : "text-[#333] hover:text-black"
                  }`}
                >
                  Sign In (Verified Account)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("register")}
                  className={`py-2.5 px-4 rounded-[9px] text-xs sm:text-sm font-heading font-bold transition cursor-pointer ${
                    activeTab === "register"
                      ? "bg-[#7BB042] text-black shadow-xs"
                      : "text-[#333] hover:text-black"
                  }`}
                >
                  Create Account (New)
                </button>
              </div>
            )}

            {/* Error Alert */}
            {activeError && (
              <div
                role="alert"
                className="bg-[#FCE8E6] border border-[#F8B4B4] text-[#B3261E] rounded-[12px] px-4 py-3 text-xs sm:text-sm font-medium flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 text-[#B3261E] shrink-0 mt-0.5" />
                <span>{activeError}</span>
              </div>
            )}

            {/* Screen 2/3: Verify Email Ownership (OTP / Confirmation Link) */}
            {isVerifyMode ? (
              <div className="space-y-5">
                <div className="bg-[#F4F9EC] border border-[#D2E8B5] rounded-[14px] p-4 space-y-2 text-xs sm:text-sm text-[#1F3A0B]">
                  <p className="font-semibold">
                    {registerState.verificationMessage ||
                      `Enter the 6-digit verification code sent to ${
                        pendingVerificationEmail || "your email"
                      }, or click the confirmation link in your inbox.`}
                  </p>
                  {activeDevOtpHint && (
                    <p className="bg-white border border-[#D2E8B5] rounded-lg px-3 py-2 font-heading text-xs text-black">
                      <strong>Local Development Verification Code:</strong>{" "}
                      <span className="font-bold tracking-widest text-[#3F6B1A]">
                        {activeDevOtpHint}
                      </span>
                    </p>
                  )}
                </div>

                {resendStatus.message && (
                  <div className="bg-[#E8F3DA] border border-[#D2E8B5] text-[#2F5212] rounded-[10px] px-4 py-2.5 text-xs font-medium">
                    {resendStatus.message}
                  </div>
                )}
                {resendStatus.error && (
                  <div className="bg-[#FCE8E6] border border-[#F8B4B4] text-[#B3261E] rounded-[10px] px-4 py-2.5 text-xs font-medium">
                    {resendStatus.error}
                  </div>
                )}

                <form action={otpFormAction} className="space-y-4">
                  <input type="hidden" name="redirectTo" value={redirectTarget} />

                  <div className="space-y-1.5">
                    <label
                      htmlFor="verify-email-input"
                      className="font-heading font-semibold text-xs text-[#1B1C1C] block"
                    >
                      Email Address (required)
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[#767676] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="verify-email-input"
                        name="email"
                        type="email"
                        required
                        defaultValue={pendingVerificationEmail}
                        onChange={(e) => setVerifyEmailInput(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full h-[48px] pl-10 pr-4 rounded-[10px] border border-[#8A8A8A] bg-white text-sm text-[#1B1C1C] focus:outline-none focus:ring-2 focus:ring-black"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="verify-otp-input"
                      className="font-heading font-semibold text-xs text-[#1B1C1C] block"
                    >
                      6-Digit Verification Code (required)
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-[#767676] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="verify-otp-input"
                        name="otp"
                        type="text"
                        inputMode="numeric"
                        required
                        maxLength={10}
                        placeholder="Enter 6-digit code"
                        className="w-full h-[48px] pl-10 pr-4 rounded-[10px] border border-[#8A8A8A] bg-white text-sm font-heading font-bold tracking-widest text-[#1B1C1C] focus:outline-none focus:ring-2 focus:ring-black"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={otpPending}
                    className="w-full min-h-[50px] rounded-[12px] bg-[#7BB042] hover:bg-[#6A9E36] text-black font-heading font-bold text-sm sm:text-base transition flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
                  >
                    <span>
                      {otpPending
                        ? "Verifying Ownership..."
                        : "Verify Email & Activate Account"}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EBEBEB] text-xs">
                  <button
                    type="button"
                    onClick={handleResendCode}
                    disabled={resendStatus.loading}
                    className="font-heading font-bold text-[#3F6B1A] hover:underline cursor-pointer disabled:opacity-50"
                  >
                    {resendStatus.loading
                      ? "Sending new code..."
                      : "Resend verification code"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("signin")}
                    className="text-[#5C5C5C] hover:text-black cursor-pointer"
                  >
                    Back to Sign In
                  </button>
                </div>
              </div>
            ) : activeTab === "signin" ? (
              /* Sign In Form */
              <form action={loginFormAction} className="space-y-4">
                <input type="hidden" name="redirectTo" value={redirectTarget} />

                <div className="space-y-1.5">
                  <label
                    htmlFor="customer-login-email"
                    className="font-heading font-semibold text-xs text-[#1B1C1C] block"
                  >
                    Email Address (required)
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#767676] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="customer-login-email"
                      name="email"
                      type="email"
                      required
                      autoComplete="email"
                      placeholder="you@example.com"
                      className="w-full h-[48px] pl-10 pr-4 rounded-[10px] border border-[#8A8A8A] bg-white text-sm text-[#1B1C1C] focus:outline-none focus:ring-2 focus:ring-black"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="customer-login-password"
                    className="font-heading font-semibold text-xs text-[#1B1C1C] block"
                  >
                    Password (required)
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#767676] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="customer-login-password"
                      name="password"
                      type="password"
                      required
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      className="w-full h-[48px] pl-10 pr-4 rounded-[10px] border border-[#8A8A8A] bg-white text-sm text-[#1B1C1C] focus:outline-none focus:ring-2 focus:ring-black"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loginPending}
                  className="w-full min-h-[50px] rounded-[12px] bg-[#7BB042] hover:bg-[#6A9E36] text-black font-heading font-bold text-sm sm:text-base transition flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
                >
                  <span>
                    {loginPending ? "Signing in..." : "Sign In to Customer Portal"}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5C5C5C] pt-1">
                  <span>
                    New to Pet-Feb?{" "}
                    <button
                      type="button"
                      onClick={() => setActiveTab("register")}
                      className="font-heading font-bold text-[#3F6B1A] hover:underline cursor-pointer"
                    >
                      Create an account
                    </button>
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTab("verify")}
                    className="font-heading font-semibold text-[#3F6B1A] hover:underline cursor-pointer"
                  >
                    Have a verification code?
                  </button>
                </div>
              </form>
            ) : (
              /* Create Account Form */
              <form action={registerFormAction} className="space-y-4">
                <input type="hidden" name="redirectTo" value={redirectTarget} />

                <div className="space-y-1.5">
                  <label
                    htmlFor="customer-reg-name"
                    className="font-heading font-semibold text-xs text-[#1B1C1C] block"
                  >
                    Full Name (required)
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#767676] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="customer-reg-name"
                      name="full_name"
                      type="text"
                      required
                      autoComplete="name"
                      placeholder="Enter your full name"
                      className="w-full h-[48px] pl-10 pr-4 rounded-[10px] border border-[#8A8A8A] bg-white text-sm text-[#1B1C1C] focus:outline-none focus:ring-2 focus:ring-black"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="customer-reg-email"
                      className="font-heading font-semibold text-xs text-[#1B1C1C] block"
                    >
                      Email Address (required)
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[#767676] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="customer-reg-email"
                        name="email"
                        type="email"
                        required
                        autoComplete="email"
                        placeholder="you@example.com"
                        className="w-full h-[48px] pl-10 pr-4 rounded-[10px] border border-[#8A8A8A] bg-white text-sm text-[#1B1C1C] focus:outline-none focus:ring-2 focus:ring-black"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="customer-reg-phone"
                      className="font-heading font-semibold text-xs text-[#1B1C1C] block"
                    >
                      Phone Number (required)
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-[#767676] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="customer-reg-phone"
                        name="phone"
                        type="tel"
                        required
                        autoComplete="tel"
                        placeholder="+234 803 000 0000"
                        className="w-full h-[48px] pl-10 pr-4 rounded-[10px] border border-[#8A8A8A] bg-white text-sm text-[#1B1C1C] focus:outline-none focus:ring-2 focus:ring-black"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="customer-reg-password"
                      className="font-heading font-semibold text-xs text-[#1B1C1C] block"
                    >
                      Password (min. 8 characters, required)
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#767676] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="customer-reg-password"
                        name="password"
                        type="password"
                        required
                        minLength={8}
                        autoComplete="new-password"
                        placeholder="Create password (8+ chars)"
                        className="w-full h-[48px] pl-10 pr-4 rounded-[10px] border border-[#8A8A8A] bg-white text-sm text-[#1B1C1C] focus:outline-none focus:ring-2 focus:ring-black"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="customer-reg-confirm"
                      className="font-heading font-semibold text-xs text-[#1B1C1C] block"
                    >
                      Confirm Password (required)
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#767676] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="customer-reg-confirm"
                        name="confirm_password"
                        type="password"
                        required
                        minLength={8}
                        autoComplete="new-password"
                        placeholder="Confirm password"
                        className="w-full h-[48px] pl-10 pr-4 rounded-[10px] border border-[#8A8A8A] bg-white text-sm text-[#1B1C1C] focus:outline-none focus:ring-2 focus:ring-black"
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={registerPending}
                  className="w-full min-h-[50px] rounded-[12px] bg-[#7BB042] hover:bg-[#6A9E36] text-black font-heading font-bold text-sm sm:text-base transition flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
                >
                  <span>
                    {registerPending
                      ? "Sending verification code..."
                      : "Create Account & Verify Email"}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <p className="text-xs text-center text-[#5C5C5C] pt-1">
                  Already verified your account?{" "}
                  <button
                    type="button"
                    onClick={() => setActiveTab("signin")}
                    className="font-heading font-bold text-[#3F6B1A] hover:underline cursor-pointer"
                  >
                    Sign in here
                  </button>
                </p>
              </form>
            )}
          </div>

          {/* Right Column: Guest Checkout Notice & Account Verification Steps (5 cols) */}
          <div className="lg:col-span-5 space-y-5">
            {isHydrated && items.length > 0 && (
              <div className="bg-black text-white rounded-[24px] p-6 space-y-4 shadow-md">
                <div className="flex items-center justify-between border-b border-white/15 pb-3">
                  <span className="font-heading font-bold text-sm text-white">
                    Buying Outright? No Account Needed
                  </span>
                  <span className="text-xs font-heading font-bold px-2.5 py-0.5 rounded-full bg-[#7BB042] text-black">
                    {items.length} {items.length === 1 ? "item" : "items"}
                  </span>
                </div>

                <p className="text-xs text-gray-300 leading-relaxed">
                  You have {items.length} {items.length === 1 ? "item" : "items"} ({formatNaira(subtotal)}) in your cart. You can complete an outright purchase immediately using Guest Checkout.
                </p>

                <div className="space-y-2.5 max-h-[200px] overflow-y-auto pr-1">
                  {items.map((item) => {
                    const img = resolveMediaUrl(item.imageUrl);
                    return (
                      <div
                        key={item.id}
                        className="flex items-center gap-3 bg-white/5 rounded-[12px] p-2.5 border border-white/10"
                      >
                        {img && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={img}
                            alt={item.name}
                            className="w-10 h-10 rounded-[8px] object-contain bg-white shrink-0"
                          />
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="font-heading font-bold text-xs text-white truncate">
                            {item.name}
                          </p>
                          <p className="text-[11px] text-gray-300">
                            Qty: {item.quantity} · {formatNaira(item.price * item.quantity)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <Link
                  href="/checkout"
                  className="w-full min-h-[46px] rounded-[12px] bg-[#7BB042] hover:bg-[#6A9E36] text-black font-heading font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition"
                >
                  <span>Continue to Guest Checkout</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            )}

            <div className="bg-[#F4F9EC] border border-[#D2E8B5] rounded-[24px] p-6 space-y-4">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-[#3F6B1A]" />
                <h2 className="font-heading font-bold text-base text-[#1B1C1C]">
                  How Account &amp; Buy Small Verification Works
                </h2>
              </div>
              <ol className="space-y-3 text-xs sm:text-sm text-[#333333] list-decimal list-inside">
                <li>
                  <strong>Create Account &amp; Verify Email:</strong> Confirm ownership of your email via a 6-digit code or verification link to activate your dashboard.
                </li>
                <li>
                  <strong>Access Customer Dashboard:</strong> Sign in to view your account profile and Buy Small verification status.
                </li>
                <li>
                  <strong>Complete Buy Small KYC:</strong> Upload a valid government ID document for staff review to unlock Buy Small installment financing.
                </li>
              </ol>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function CustomerAccountPage() {
  return (
    <Suspense
      fallback={
        <div className="bg-[#FBF9F8] py-24 min-h-[65vh] font-sans text-center text-sm text-[#5C5C5C]">
          Loading customer account...
        </div>
      }
    >
      <CustomerAccountContent />
    </Suspense>
  );
}
