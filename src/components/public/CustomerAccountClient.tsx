"use client";

import { useState, useEffect, useActionState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  User,
  Lock,
  Mail,
  Phone,
  ArrowLeft,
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
  FlaskConical,
  Eye,
  EyeOff,
} from "lucide-react";
import {
  customerLoginAction,
  customerRegisterAction,
  verifyCustomerEmailOtpAction,
  devBypassCustomerEmailVerificationAction,
  resendCustomerVerificationAction,
  requestCustomerPasswordResetAction,
  updateCustomerPasswordAction,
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
import { formatNaira } from "@/lib/public-types";
import { CustomerBuySmallDashboard } from "@/components/public/CustomerBuySmallDashboard";
import {
  AUTHENTICITY_STATUS_LABELS,
  DOCUMENT_TYPE_STATUS_LABELS,
  formatDocumentTypeLabel,
  type AuthenticityStatus,
  type DocumentTypeStatus,
} from "@/services/kyc/types";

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

interface CustomerAccountClientProps {
  devBypassAvailable: boolean;
  initialDevBypassEmail: string | null;
}

const initialAuthState: CustomerAuthState = {};
const initialKycState: VerificationActionResult = {};

export function CustomerAccountClient({
  devBypassAvailable,
  initialDevBypassEmail,
}: CustomerAccountClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "";
  const verifiedFromLink = searchParams.get("verified") === "1";
  const urlErrorParam = searchParams.get("error");
  const expiredLinkError = urlErrorParam === "expired_link";
  const linkError =
    urlErrorParam === "invalid_or_expired_link" || expiredLinkError;
  const alreadyVerifiedNotice =
    searchParams.get("notice") === "already_verified";
  const paymentCallbackStatus = searchParams.get("buy_small_payment");
  const paymentCallbackRef = searchParams.get("ref");

  const { items, subtotal, isHydrated } = useCart();

  const initialModeParam = searchParams.get("mode");
  const [viewMode, setViewMode] = useState<
    "signin" | "register" | "verify" | "forgot" | "reset_password"
  >(
    initialModeParam === "verify"
      ? "verify"
      : initialModeParam === "register"
      ? "register"
      : initialModeParam === "forgot"
      ? "forgot"
      : initialModeParam === "reset_password"
      ? "reset_password"
      : "signin"
  );
  const [customer, setCustomer] = useState<CustomerProfile | null>(null);
  const [signedOutManual, setSignedOutManual] = useState(false);
  const [loadingSession, setLoadingSession] = useState(true);
  const [signingOut, setSigningOut] = useState(false);
  const [showKycForm, setShowKycForm] = useState(false);
  // Password visibility toggles — independent per form field, never reset on submit
  const [loginPwVisible, setLoginPwVisible] = useState(false);
  const [regPwVisible, setRegPwVisible] = useState(false);
  const [regConfirmPwVisible, setRegConfirmPwVisible] = useState(false);
  const [resetPwVisible, setResetPwVisible] = useState(false);
  const [resetConfirmPwVisible, setResetConfirmPwVisible] = useState(false);
  const [verifyEmailInput, setVerifyEmailInput] = useState(initialDevBypassEmail || "");
  const [loginEmail, setLoginEmail] = useState("");
  const [resendCooldownSeconds, setResendCooldownSeconds] = useState(0);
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

  const [selectedKycIdType, setSelectedKycIdType] = useState(
    "National Identity Number (NIN)"
  );
  const [localKycResult, setLocalKycResult] = useState<{
    userId: string;
    result: VerificationActionResult;
  } | null>(null);

  const [loginState, loginFormAction, loginPending] = useActionState<CustomerAuthState, FormData>(
    async (prev, fd) => {
      setSignedOutManual(false);
      setLocalKycResult(null);
      setShowKycForm(false);
      const res = await customerLoginAction(prev, fd);
      if (res.success && res.customer) {
        setCustomer(res.customer);
      }
      if (res.requiresEmailVerification) {
        if (res.pendingEmail) setVerifyEmailInput(res.pendingEmail);
        setViewMode("verify");
      }
      return res;
    },
    initialAuthState
  );

  const [registerState, registerFormAction, registerPending] = useActionState<CustomerAuthState, FormData>(
    async (prev, fd) => {
      setSignedOutManual(false);
      setLocalKycResult(null);
      const res = await customerRegisterAction(prev, fd);
      if (res.requiresEmailVerification) {
        if (res.pendingEmail) setVerifyEmailInput(res.pendingEmail);
        if (typeof res.cooldownSeconds === "number" && res.cooldownSeconds > 0) {
          setResendCooldownSeconds(res.cooldownSeconds);
        }
        setViewMode("verify");
      }
      return res;
    },
    initialAuthState
  );

  const [forgotState, forgotFormAction, forgotPending] = useActionState<
    CustomerAuthState,
    FormData
  >(async (prev, fd) => {
    return requestCustomerPasswordResetAction(prev, fd);
  }, initialAuthState);

  const [updatePwState, updatePwFormAction, updatePwPending] = useActionState<
    CustomerAuthState,
    FormData
  >(async (prev, fd) => {
    const res = await updateCustomerPasswordAction(prev, fd);
    if (res.success && res.customer) {
      setCustomer(res.customer);
      setViewMode("signin");
      router.replace("/account");
    }
    return res;
  }, initialAuthState);

  const [otpState, otpFormAction, otpPending] = useActionState<CustomerAuthState, FormData>(
    async (prev, fd) => {
      setSignedOutManual(false);
      setLocalKycResult(null);
      setShowKycForm(false);
      const res = await verifyCustomerEmailOtpAction(prev, fd);
      if (res.success && res.customer) {
        setCustomer(res.customer);
      }
      if (res.requiresEmailVerification) {
        if (res.pendingEmail) setVerifyEmailInput(res.pendingEmail);
        setViewMode("verify");
      }
      return res;
    },
    initialAuthState
  );

  const [devBypassState, devBypassFormAction, devBypassPending] = useActionState<
    CustomerAuthState,
    FormData
  >(async (prev, fd) => {
    const res = await devBypassCustomerEmailVerificationAction(prev, fd);
    if (res.bypassVerified && res.success) {
      if (res.pendingEmail) setLoginEmail(res.pendingEmail);
      setViewMode("signin");
    }
    return res;
  }, initialAuthState);

  const [, kycFormAction, kycPending] = useActionState(
    async (prev: VerificationActionResult, fd: FormData) => {
      const submitterId = (customer || otpState.customer || loginState.customer)?.id || "";
      const res = await submitCustomerKycAction(prev, fd);
      if (submitterId) {
        setLocalKycResult({ userId: submitterId, result: res });
      }
      if (res.success) {
        setShowKycForm(false);
        try {
          const profile = await getCustomerProfileAction();
          if (profile && profile.emailVerified) {
            setCustomer(profile);
          }
        } catch {
          // Will also refresh on useEffect
        }
      }
      return res;
    },
    initialKycState
  );

  // Load existing verified customer session
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const profile = await getCustomerProfileAction();
        if (!active) return;
        if (profile && profile.emailVerified) {
          setCustomer(profile);
        } else {
          try {
            localStorage.removeItem("petfeb_customer_profile");
          } catch {}
        }
      } catch {
        try {
          localStorage.removeItem("petfeb_customer_profile");
        } catch {}
      } finally {
        if (active) {
          setLoadingSession(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [localKycResult?.result?.success]);

  const pendingVerificationEmail =
    verifyEmailInput ||
    otpState.pendingEmail ||
    registerState.pendingEmail ||
    loginState.pendingEmail ||
    initialDevBypassEmail ||
    "";

  const activeDevOtpHint =
    resendStatus.devOtp ||
    otpState.devOtpHint ||
    registerState.devOtpHint ||
    loginState.devOtpHint;

  const isVerifyMode = viewMode === "verify";

  const normalizedInitialBypassEmail = initialDevBypassEmail
    ? initialDevBypassEmail.trim().toLowerCase()
    : "";

  const canShowDevBypassControl =
    devBypassAvailable &&
    !devBypassState.bypassVerified &&
    (Boolean(registerState.devBypassEligible) ||
      (Boolean(normalizedInitialBypassEmail) &&
        pendingVerificationEmail.trim().toLowerCase() ===
          normalizedInitialBypassEmail));

  const activeCustomer: CustomerProfile | null = signedOutManual
    ? null
    : customer || otpState.customer || loginState.customer || null;

  // Handle post-login or post-verification redirect
  useEffect(() => {
    const completedState = otpState.success
      ? otpState
      : loginState.success
      ? loginState
      : null;

    if (completedState?.success && completedState.customer?.emailVerified) {
      if (
        nextPath &&
        nextPath.startsWith("/") &&
        !nextPath.startsWith("//") &&
        !nextPath.includes("\\") &&
        !nextPath.startsWith("/admin") &&
        !nextPath.startsWith("/staff") &&
        !nextPath.startsWith("/api")
      ) {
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
    setLocalKycResult(null);
    setShowKycForm(false);
    setCustomer(null);
    setSignedOutManual(true);
    setSigningOut(false);
    router.refresh();
  };

  // Countdown timer for verification resend cooldown
  useEffect(() => {
    if (resendCooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setResendCooldownSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldownSeconds]);

  const handleResendCode = async () => {
    const targetEmail = pendingVerificationEmail.trim();
    if (!targetEmail) {
      setResendStatus({ error: "Please enter your email address first." });
      return;
    }
    setResendStatus({ loading: true });
    const res = await resendCustomerVerificationAction(
      targetEmail,
      nextPath || "/account"
    );
    if (typeof res.cooldownSeconds === "number" && res.cooldownSeconds > 0) {
      setResendCooldownSeconds(res.cooldownSeconds);
    }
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
  if (
    activeCustomer &&
    activeCustomer.emailVerified &&
    viewMode !== "reset_password"
  ) {
    const kycState =
      localKycResult && localKycResult.userId === activeCustomer.id
        ? localKycResult.result
        : initialKycState;
    const kycStatus = kycState.success
      ? "pending"
      : activeCustomer.verificationStatus || "not_started";
    const latestSub = activeCustomer.latestSubmission;
    const activeRefCode = kycState.refCode || latestSub?.refCode;
    const activeDocStatus = (
      (kycState.success ? kycState.documentTypeStatus : latestSub?.documentTypeStatus) ||
      "not_checked"
    ) as DocumentTypeStatus;
    const activeDetectedType =
      (kycState.success
        ? kycState.detectedDocumentType
        : latestSub?.detectedDocumentType) || null;
    const activeSelectedType =
      (kycState.success
        ? kycState.selectedDocumentType
        : latestSub?.selectedDocumentType) || null;
    const activeDetectionReason =
      (kycState.success
        ? kycState.documentDetectionReason
        : latestSub?.documentDetectionReason) || null;
    const activeQualityStatus =
      (kycState.success
        ? kycState.documentQualityStatus
        : latestSub?.documentQualityStatus) || "not_checked";
    const activeAuthenticityStatus = (
      (kycState.success ? kycState.authenticityStatus : latestSub?.authenticityStatus) ||
      "pending_authenticity_check"
    ) as AuthenticityStatus;
    const activeReplacementRequested =
      !kycState.success && Boolean(latestSub?.replacementRequested);
    const activeReplacementReason = !kycState.success
      ? latestSub?.replacementRequestReason
      : null;
    const canUploadReplacement =
      kycStatus === "pending" &&
      (activeDocStatus === "mismatch" ||
        activeDocStatus === "unreadable" ||
        activeReplacementRequested);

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
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-[12px] bg-[#47701E] text-white font-heading font-bold text-xs sm:text-sm hover:bg-[#3B5E18] transition shadow-xs"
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
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] rounded-[10px] bg-[#47701E] hover:bg-[#3B5E18] text-white font-heading font-bold text-xs sm:text-sm transition shrink-0"
                >
                  <span>Proceed to Buy Small</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            )}

            {/* State 2: KYC Pending Review (with separated Stage 1/2/3 visibility & replacement flow) */}
            {kycStatus === "pending" && (
              <div className="space-y-4">
                {activeDocStatus === "mismatch" ? (
                  <div className="bg-[#FCE8E6] border border-[#F8B4B4] rounded-[16px] p-5 sm:p-6 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-heading font-bold text-base sm:text-lg text-[#B3261E] flex items-center gap-2">
                        <AlertCircle className="w-5 h-5 shrink-0" />
                        <span>Document Type Mismatch</span>
                      </h3>
                      {activeRefCode && (
                        <span className="text-xs font-heading font-bold px-3 py-1 rounded-md bg-white border border-[#F8B4B4] text-[#333333]">
                          Ref: {activeRefCode}
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-[#333333] leading-relaxed">
                      You selected{" "}
                      <strong>{formatDocumentTypeLabel(activeSelectedType)}</strong>,
                      but the uploaded file appears to be{" "}
                      <strong>
                        {activeDetectedType === "unrelated_or_photo"
                          ? "an unrelated image or non-ID photo"
                          : /^[aeiou]/i.test(formatDocumentTypeLabel(activeDetectedType))
                          ? `an ${formatDocumentTypeLabel(activeDetectedType)}`
                          : `a ${formatDocumentTypeLabel(activeDetectedType)}`}
                      </strong>
                      . Please upload a matching{" "}
                      <strong>{formatDocumentTypeLabel(activeSelectedType)}</strong>{" "}
                      document or change your selected verification method below.
                    </p>
                    {activeDetectionReason && (
                      <p className="text-xs text-[#7D221D] bg-white/70 rounded-lg px-3 py-2 border border-[#F8B4B4]">
                        {activeDetectionReason}
                      </p>
                    )}
                    {!showKycForm && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => setShowKycForm(true)}
                          className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-[10px] bg-[#47701E] hover:bg-[#3B5E18] text-white font-heading font-bold text-xs sm:text-sm transition cursor-pointer"
                        >
                          <Upload className="w-4 h-4" />
                          <span>Upload Replacement Document</span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : activeDocStatus === "unreadable" || activeReplacementRequested ? (
                  <div className="bg-[#FEF8E7] border border-[#FBE29A] rounded-[16px] p-5 sm:p-6 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-heading font-bold text-base sm:text-lg text-[#8A5A00] flex items-center gap-2">
                        <AlertCircle className="w-5 h-5 shrink-0" />
                        <span>
                          {activeReplacementRequested
                            ? "Replacement Document Requested"
                            : "Document Requires Further Review / Clearer Upload"}
                        </span>
                      </h3>
                      {activeRefCode && (
                        <span className="text-xs font-heading font-bold px-3 py-1 rounded-md bg-white border border-[#FBE29A] text-[#333333]">
                          Ref: {activeRefCode}
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-[#333333] leading-relaxed">
                      {activeReplacementReason ||
                        activeDetectionReason ||
                        "Your uploaded identity document could not be read reliably. Please upload a sharper, well-lit, uncropped image or PDF."}
                    </p>
                    {!showKycForm && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => setShowKycForm(true)}
                          className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-[10px] bg-[#47701E] hover:bg-[#3B5E18] text-white font-heading font-bold text-xs sm:text-sm transition cursor-pointer"
                        >
                          <Upload className="w-4 h-4" />
                          <span>Upload Replacement Document</span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : activeDocStatus === "matched" ? (
                  <div className="bg-[#E8F3DA] border border-[#C5E0A0] rounded-[16px] p-5 sm:p-6 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-heading font-bold text-base sm:text-lg text-[#2F5212] flex items-center gap-2">
                        <CheckCircle2 className="w-5 h-5 text-[#3F6B1A] shrink-0" />
                        <span>Document Type Recognized — Verification Pending</span>
                      </h3>
                      {activeRefCode && (
                        <span className="text-xs font-heading font-bold px-3 py-1 rounded-md bg-white border border-[#C5E0A0] text-[#333333]">
                          Ref: {activeRefCode}
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-[#333333] leading-relaxed">
                      Your uploaded document appears to match{" "}
                      <strong>{formatDocumentTypeLabel(activeDetectedType)}</strong>.
                      However, your identity verification and document authenticity
                      check remain pending until reviewed and approved by authorized
                      Pet-Feb verification staff.
                    </p>
                  </div>
                ) : (
                  <div className="bg-[#FEF8E7] border border-[#FBE29A] rounded-[16px] p-5 sm:p-6 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-heading font-bold text-base sm:text-lg text-[#8A5A00]">
                        {activeDocStatus === "manual_review"
                          ? "Document Requires Further Review"
                          : "Identity Verification Under Review"}
                      </h3>
                      {activeRefCode && (
                        <span className="text-xs font-heading font-bold px-3 py-1 rounded-md bg-white border border-[#FBE29A] text-[#333333]">
                          Ref: {activeRefCode}
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-[#333333] leading-relaxed">
                      {activeDetectionReason ||
                        "Your identity verification submission is currently being reviewed by authorized Pet-Feb verification staff. Buy Small purchasing will unlock automatically once approved."}
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 text-[11px] font-heading font-semibold text-[#5C5C5C]">
                  <span className="px-2.5 py-1 rounded-md bg-[#F8F8F8] border border-[#E5E5E5]">
                    Document Check:{" "}
                    <strong className="text-black">
                      {DOCUMENT_TYPE_STATUS_LABELS[activeDocStatus] || activeDocStatus}
                    </strong>
                  </span>
                  {activeQualityStatus !== "not_checked" && (
                    <span className="px-2.5 py-1 rounded-md bg-[#F8F8F8] border border-[#E5E5E5]">
                      Quality:{" "}
                      <strong className="text-black">{activeQualityStatus}</strong>
                    </span>
                  )}
                  <span className="px-2.5 py-1 rounded-md bg-[#F8F8F8] border border-[#E5E5E5]">
                    Authenticity:{" "}
                    <strong className="text-black">
                      {AUTHENTICITY_STATUS_LABELS[activeAuthenticityStatus] ||
                        activeAuthenticityStatus}
                    </strong>
                  </span>
                </div>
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
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-[10px] bg-[#47701E] hover:bg-[#3B5E18] text-white font-heading font-bold text-xs sm:text-sm transition shrink-0 cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  <span>Start Identity Verification</span>
                </button>
              </div>
            )}

            {/* KYC Submission Form (shown for not_started, rejected, or mismatch/replacement upload) */}
            {(kycStatus === "not_started" ||
              kycStatus === "rejected" ||
              canUploadReplacement) &&
              showKycForm && (
              <form
                action={kycFormAction}
                className="bg-[#F8F8F8] border border-[#D9D9D9] rounded-[18px] p-5 sm:p-6 space-y-5"
              >
                <div className="flex items-center justify-between border-b border-[#D9D9D9] pb-3">
                  <div>
                    <h3 className="font-heading font-bold text-base sm:text-lg text-black">
                      {canUploadReplacement
                        ? "Upload Replacement Identity Document"
                        : "Submit Identity Verification (KYC)"}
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
                      value={selectedKycIdType}
                      onChange={(e) => setSelectedKycIdType(e.target.value)}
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
                    <p className="text-[11px] text-[#5C5C5C] leading-snug">
                      {selectedKycIdType === "National Identity Number (NIN)"
                        ? "Upload your clear NIMC NIN Slip, Digital NIN printout, or National Identity Card."
                        : selectedKycIdType === "International Passport"
                        ? "Upload the passport bio-data identity page showing your photo and bottom MRZ lines."
                        : selectedKycIdType === "Drivers License"
                        ? "Upload a clear front copy of your FRSC Driver's Licence (manual admin review)."
                        : "Upload a clear copy of your INEC Permanent Voter's Card (manual admin review)."}
                    </p>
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
                    Upload Identity Document Image or PDF (required, max 5 MB)
                  </label>
                  <div className="bg-white border border-[#8A8A8A] rounded-[10px] p-3 flex items-center gap-3">
                    <Upload className="w-4 h-4 text-[#3F6B1A] shrink-0" />
                    <input
                      id="kyc-document-file"
                      name="document_file"
                      type="file"
                      required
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
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[48px] rounded-[10px] bg-[#47701E] hover:bg-[#3B5E18] text-white font-heading font-bold text-xs sm:text-sm transition cursor-pointer disabled:opacity-50"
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

          {/* Buy Small Application Approval, Purchase Confirmation & Repayment Tracker */}
          <CustomerBuySmallDashboard
            kycStatus={kycStatus}
            paymentCallbackStatus={paymentCallbackStatus}
            paymentCallbackRef={paymentCallbackRef}
          />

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
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[10px] bg-[#47701E] text-white text-xs font-heading font-bold hover:bg-[#3B5E18] transition"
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

  // ── Unauthenticated / Unverified / Recovery Customer View ────────────────
  const isForgotMode = viewMode === "forgot";
  const isResetPasswordMode = viewMode === "reset_password";

  const activeError = isVerifyMode
    ? devBypassState.error ||
      otpState.error ||
      (loginState.requiresEmailVerification ? loginState.error : undefined) ||
      (expiredLinkError
        ? "This email verification link has expired. Confirm your email address below and click Resend verification link & code to get a fresh one."
        : linkError
        ? "Your verification link is invalid or has already been used. Enter a 6-digit code or request a new verification email below."
        : undefined)
    : isForgotMode
    ? forgotState.error
    : isResetPasswordMode
    ? updatePwState.error
    : viewMode === "signin"
    ? !loginState.requiresEmailVerification
      ? loginState.error
      : undefined
    : registerState.error;

  const redirectTarget = nextPath || devBypassState.redirectTo || "/account";

  return (
    <div className="bg-[#F6F7F5] py-6 sm:py-10 lg:py-12 min-h-[calc(100dvh-92px)] flex items-center font-sans">
      <div className="w-full max-w-[1320px] mx-auto px-3 sm:px-6 lg:px-8">
        {/* ── Unified Split-Screen Auth Showcase ── */}
        <div className="relative rounded-[26px] sm:rounded-[34px] overflow-hidden shadow-[0_24px_70px_-15px_rgba(12,24,8,0.28)] border border-black/10 bg-[#0B1207]">
          {/* Full-bleed Editorial Solar Architecture Backgrounds (crossfade by mode) */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/bannerimages/contact-page-banner.jpg"
            alt=""
            aria-hidden="true"
            className={`absolute inset-0 w-full h-full object-cover object-center scale-[1.02] transition-opacity duration-500 ${
              viewMode === "signin" ? "opacity-100" : "opacity-0"
            }`}
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/bannerimages/projects-page-banner.jpg"
            alt=""
            aria-hidden="true"
            className={`absolute inset-0 w-full h-full object-cover object-center scale-[1.02] transition-opacity duration-500 ${
              viewMode === "register" ? "opacity-100" : "opacity-0"
            }`}
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/bannerimages/support-page-banner.jpg"
            alt=""
            aria-hidden="true"
            className={`absolute inset-0 w-full h-full object-cover object-center scale-[1.02] transition-opacity duration-500 ${
              isVerifyMode || isForgotMode || isResetPasswordMode ? "opacity-100" : "opacity-0"
            }`}
          />
          <div
            className="absolute inset-0 bg-gradient-to-br from-[#0A1406]/88 via-[#0E1B09]/72 to-[#060B04]/90"
            aria-hidden="true"
          />

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 items-stretch min-h-[660px] lg:min-h-[720px] p-3 sm:p-5 lg:p-6 gap-5 lg:gap-6">
            {/* ── Left Column: Editorial Brand Panel (6 cols) ── */}
            <div className="lg:col-span-6 flex flex-col justify-between p-4 sm:p-6 lg:p-8 text-white">
              {/* Top Row: Brand Mark + Back to Website */}
              <div className="flex items-center justify-between gap-3">
                <div className="inline-flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-[11px] bg-white p-1.5 flex items-center justify-center shadow-sm shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/api/logo"
                      alt="Pet-Feb Solar"
                      className="max-h-full max-w-full object-contain"
                    />
                  </span>
                  <span className="font-heading font-bold text-base tracking-tight text-white">
                    Pet-Feb Solar
                  </span>
                </div>

                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-heading font-semibold text-white/90 hover:text-white bg-white/10 hover:bg-white/15 border border-white/15 backdrop-blur-md transition"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Website</span>
                </Link>
              </div>

              {/* Bottom Editorial Headline + Frosted Verification / Guest Cart Panel */}
              <div className="space-y-6 pt-10 lg:pt-14">
                <div className="space-y-3">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-heading font-bold uppercase tracking-[0.14em] text-[#C3E49E]">
                    <span className="w-2 h-2 rounded-full bg-[#F5B82E]" aria-hidden="true" />
                    <span>
                      {viewMode === "register"
                        ? "Start Your Solar Journey"
                        : isVerifyMode || isForgotMode || isResetPasswordMode
                        ? "Account Security & Verification"
                        : "Pet-Feb Customer Portal"}
                    </span>
                  </div>

                  <h2 className="font-heading font-bold text-3xl sm:text-4xl lg:text-[42px] leading-[1.12] tracking-tight text-white">
                    {viewMode === "register" ? (
                      <>
                        Power Smarter.
                        <br />
                        Pay Easier.
                        <br />
                        Own Clean Energy.
                      </>
                    ) : isVerifyMode || isForgotMode || isResetPasswordMode ? (
                      <>
                        Secure Access.
                        <br />
                        Verified Clean
                        <br />
                        Energy Ownership.
                      </>
                    ) : (
                      <>
                        Clean Energy.
                        <br />
                        Tracked Clearly.
                        <br />
                        Built for Nigeria.
                      </>
                    )}
                  </h2>

                  <p className="text-sm sm:text-[15px] text-white/80 max-w-md leading-relaxed">
                    {viewMode === "register"
                      ? "Create your Pet-Feb account in minutes, verify your email ownership, and unlock Buy Small installment plans for reliable home and business solar."
                      : isVerifyMode || isForgotMode || isResetPasswordMode
                      ? "We protect your Pet-Feb customer account and Buy Small financing profile with verified email ownership and encrypted access."
                      : "Access your verified Pet-Feb dashboard to track solar hardware orders, review Buy Small repayment progress, and manage your account profile."}
                  </p>
                </div>

                {/* Guest Checkout Shortcut (when cart has items) */}
                {isHydrated && items.length > 0 ? (
                  <div className="rounded-[20px] bg-black/55 backdrop-blur-md border border-white/15 p-5 space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-heading font-bold text-xs sm:text-sm text-white">
                        Buying Outright? No Account Needed
                      </span>
                      <span className="text-[11px] font-heading font-bold px-2.5 py-0.5 rounded-full bg-[#7BB042] text-white shrink-0">
                        {items.length} {items.length === 1 ? "item" : "items"} · {formatNaira(subtotal)}
                      </span>
                    </div>
                    <p className="text-xs text-white/75 leading-relaxed">
                      Ordinary outright purchases never require an account. Continue directly with Guest Checkout.
                    </p>
                    <Link
                      href="/checkout"
                      className="inline-flex items-center justify-center gap-2 px-4 h-[40px] rounded-full bg-white text-[#111111] hover:bg-[#E8F3DA] font-heading font-bold text-xs transition"
                    >
                      <span>Continue to Guest Checkout</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                ) : (
                  /* Frosted 3-Step Verification Overview */
                  <div className="hidden sm:block rounded-[20px] bg-white/10 backdrop-blur-md border border-white/15 p-5 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-heading font-bold text-[#F5B82E] uppercase tracking-wider">
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                      <span>How Account &amp; Buy Small Verification Works</span>
                    </div>
                    <div className="grid grid-cols-3 gap-3 pt-1">
                      <div className="space-y-1">
                        <span className="text-[11px] font-heading font-bold text-[#C3E49E]">
                          01 · Verify Email
                        </span>
                        <p className="text-[11px] text-white/75 leading-relaxed">
                          Confirm ownership via 6-digit code or inbox link.
                        </p>
                      </div>
                      <div className="space-y-1">
                        <span className="text-[11px] font-heading font-bold text-[#C3E49E]">
                          02 · Access Portal
                        </span>
                        <p className="text-[11px] text-white/75 leading-relaxed">
                          Track orders, profile &amp; verification status.
                        </p>
                      </div>
                      <div className="space-y-1">
                        <span className="text-[11px] font-heading font-bold text-[#C3E49E]">
                          03 · Unlock KYC
                        </span>
                        <p className="text-[11px] text-white/75 leading-relaxed">
                          Upload a valid ID to enable Buy Small plans.
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* ── Right Column: Elevated Crisp White Auth Card (6 cols) ── */}
            <div className="lg:col-span-6 bg-white rounded-[22px] sm:rounded-[26px] p-6 sm:p-9 lg:p-11 shadow-2xl flex flex-col justify-center">
              <div className="w-full max-w-[460px] mx-auto space-y-6">
                {/* Form Header */}
                <div className="space-y-2">
                  <h1 className="font-heading font-bold text-2xl sm:text-[30px] text-[#111111] tracking-tight leading-tight">
                    {isVerifyMode
                      ? "Verify your email"
                      : isForgotMode
                      ? "Reset your password"
                      : isResetPasswordMode
                      ? "Create a new password"
                      : viewMode === "signin"
                      ? "Welcome Back!"
                      : "Create your account"}
                  </h1>
                  <p className="text-sm text-[#5C5C5C] leading-relaxed">
                    {isVerifyMode
                      ? "Confirm your email ownership to activate your Pet-Feb customer portal and Buy Small features."
                      : isForgotMode
                      ? "Enter your registered email address and we will send password reset instructions."
                      : isResetPasswordMode
                      ? "Choose a strong new password for your verified Pet-Feb customer account."
                      : viewMode === "signin"
                      ? "Sign in to manage your solar orders, KYC verification, and Buy Small plans."
                      : "Create a Pet-Feb account to verify your identity and access Buy Small financing."}
                  </p>
                </div>

                {/* Segmented Mode Switcher */}
                {!isVerifyMode && !isForgotMode && !isResetPasswordMode && (
                  <div className="bg-[#F3F5F1] border border-[#E2E8DC] rounded-full p-1 grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => setViewMode("signin")}
                      className={`no-btn-slide h-[40px] px-4 rounded-full text-[13px] sm:text-[14px] font-heading font-bold transition cursor-pointer ${
                        viewMode === "signin"
                          ? "bg-[#47701E] text-white shadow-xs"
                          : "text-[#4A4A4A] hover:text-[#111111]"
                      }`}
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode("register")}
                      className={`no-btn-slide h-[40px] px-4 rounded-full text-[13px] sm:text-[14px] font-heading font-bold transition cursor-pointer ${
                        viewMode === "register"
                          ? "bg-[#47701E] text-white shadow-xs"
                          : "text-[#4A4A4A] hover:text-[#111111]"
                      }`}
                    >
                      Create Account
                    </button>
                  </div>
                )}

                {/* Already Verified Notice */}
                {viewMode === "signin" && alreadyVerifiedNotice && (
                  <div
                    role="status"
                    className="bg-[#E8F3DA] border border-[#C3E49E] text-[#1F3A0B] rounded-[12px] px-4 py-3 text-xs sm:text-sm font-medium flex items-start gap-2.5"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#3F6B1A] shrink-0 mt-0.5" />
                    <span>
                      Your email address has already been verified. Sign in below with your password.
                    </span>
                  </div>
                )}

                {/* Development Bypass Verified Confirmation Banner */}
                {viewMode === "signin" && devBypassState.bypassVerified && (
                  <div
                    role="status"
                    className="bg-[#E8F3DA] border border-[#C3E49E] text-[#1F3A0B] rounded-[12px] px-4 py-3 text-xs sm:text-sm font-medium flex items-start gap-2.5"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#3F6B1A] shrink-0 mt-0.5" />
                    <span>
                      {devBypassState.verificationMessage ||
                        "Test account email verified for local development. Sign in with your password to continue."}
                    </span>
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

                    <form key="verify-otp-form" action={otpFormAction} className="space-y-4">
                      <input type="hidden" name="redirectTo" value={redirectTarget} />

                      <div className="space-y-1.5">
                        <label
                          htmlFor="verify-email-input"
                          className="font-heading font-semibold text-[13px] text-[#222222] block"
                        >
                          Email Address
                        </label>
                        <div className="relative">
                          <Mail className="w-4 h-4 text-[#8C8C8C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="verify-email-input"
                            name="email"
                            type="email"
                            required
                            value={pendingVerificationEmail}
                            onChange={(e) => setVerifyEmailInput(e.target.value)}
                            placeholder="you@example.com"
                            className="w-full h-[48px] pl-10 pr-4 rounded-[12px] border border-[#D4D4D4] bg-[#FAFAFA] focus:bg-white text-[15px] text-[#1B1C1C] placeholder:text-[#8C8C8C] focus:outline-none focus:border-[#47701E] focus:ring-2 focus:ring-[#47701E]/20 transition"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="verify-otp-input"
                          className="font-heading font-semibold text-[13px] text-[#222222] block"
                        >
                          6-Digit Verification Code
                        </label>
                        <div className="relative">
                          <KeyRound className="w-4 h-4 text-[#8C8C8C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="verify-otp-input"
                            name="otp"
                            type="text"
                            inputMode="numeric"
                            required
                            maxLength={10}
                            placeholder="Enter 6-digit code"
                            className="w-full h-[48px] pl-10 pr-4 rounded-[12px] border border-[#D4D4D4] bg-[#FAFAFA] focus:bg-white text-[15px] font-heading font-bold tracking-widest text-[#1B1C1C] placeholder:text-[#8C8C8C] focus:outline-none focus:border-[#47701E] focus:ring-2 focus:ring-[#47701E]/20 transition"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={otpPending}
                        className="w-full min-h-[50px] rounded-full bg-[#47701E] hover:bg-[#3B5E18] text-white font-heading font-bold text-[15px] transition flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
                      >
                        <span>
                          {otpPending
                            ? "Verifying Ownership..."
                            : "Verify Email & Activate Account"}
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </form>

                    {/* Local development-only verification bypass */}
                    {canShowDevBypassControl && (
                      <div className="rounded-[14px] border border-[#FBE29A] bg-[#FEF8E7] p-4 space-y-3">
                        <div className="flex items-start gap-2.5">
                          <FlaskConical className="w-4 h-4 text-[#8A5A00] shrink-0 mt-0.5" />
                          <div className="space-y-1">
                            <p className="font-heading font-bold text-xs sm:text-sm text-[#8A5A00]">
                              Local Development Testing
                            </p>
                            <p className="text-xs text-[#333333] leading-relaxed">
                              Confirm email ownership immediately without waiting for inbox delivery. This testing control only works in local development when explicitly enabled. Buy Small identity verification (KYC) is still required separately.
                            </p>
                          </div>
                        </div>

                        <form action={devBypassFormAction}>
                          <input
                            type="hidden"
                            name="email"
                            value={pendingVerificationEmail}
                          />
                          <input
                            type="hidden"
                            name="redirectTo"
                            value={redirectTarget}
                          />
                          <button
                            type="submit"
                            disabled={devBypassPending}
                            data-testid="dev-verify-bypass-button"
                            className="w-full min-h-[44px] rounded-full bg-[#47701E] hover:bg-[#3B5E18] active:bg-[#2F4B13] text-white font-heading font-bold text-xs sm:text-sm transition flex items-center justify-center gap-2 shadow-xs cursor-pointer disabled:opacity-60"
                          >
                            <FlaskConical className="w-4 h-4" />
                            <span>
                              {devBypassPending
                                ? "Verifying for Testing..."
                                : "Verify for Testing"}
                            </span>
                          </button>
                        </form>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#EBEBEB] text-xs">
                      <button
                        type="button"
                        onClick={handleResendCode}
                        disabled={resendStatus.loading || resendCooldownSeconds > 0}
                        className="font-heading font-bold text-[#47701E] hover:underline cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {resendStatus.loading
                          ? "Sending verification email..."
                          : resendCooldownSeconds > 0
                          ? `Resend available in ${resendCooldownSeconds}s`
                          : "Resend verification link & code"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode("signin")}
                        className="text-[#5C5C5C] hover:text-black cursor-pointer"
                      >
                        Back to Sign In
                      </button>
                    </div>
                  </div>
                ) : isForgotMode ? (
                  <div className="space-y-4">
                    {forgotState.noticeMessage && (
                      <div className="bg-[#E8F3DA] border border-[#C3E49E] text-[#1F3A0B] rounded-[12px] px-4 py-3 text-xs sm:text-sm font-medium flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-[#3F6B1A] shrink-0 mt-0.5" />
                        <span>{forgotState.noticeMessage}</span>
                      </div>
                    )}

                    <form key="forgot-form" action={forgotFormAction} className="space-y-4">
                      <input type="hidden" name="redirectTo" value={redirectTarget} />
                      <div className="space-y-1.5">
                        <label
                          htmlFor="customer-forgot-email"
                          className="font-heading font-semibold text-[13px] text-[#222222] block"
                        >
                          Registered Email Address
                        </label>
                        <div className="relative">
                          <Mail className="w-4 h-4 text-[#8C8C8C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="customer-forgot-email"
                            name="email"
                            type="email"
                            required
                            autoComplete="email"
                            value={loginEmail}
                            onChange={(e) => setLoginEmail(e.target.value)}
                            placeholder="you@example.com"
                            className="w-full h-[48px] pl-10 pr-4 rounded-[12px] border border-[#D4D4D4] bg-[#FAFAFA] focus:bg-white text-[15px] text-[#1B1C1C] placeholder:text-[#8C8C8C] focus:outline-none focus:border-[#47701E] focus:ring-2 focus:ring-[#47701E]/20 transition"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={forgotPending}
                        className="w-full min-h-[50px] rounded-full bg-[#47701E] hover:bg-[#3B5E18] text-white font-heading font-bold text-[15px] transition flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
                      >
                        <span>
                          {forgotPending ? "Sending Reset Link..." : "Send Password Reset Email"}
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </button>

                      <div className="pt-2 text-center text-xs">
                        <button
                          type="button"
                          onClick={() => setViewMode("signin")}
                          className="font-heading font-semibold text-[#5C5C5C] hover:text-black cursor-pointer"
                        >
                          Back to Sign In
                        </button>
                      </div>
                    </form>
                  </div>
                ) : isResetPasswordMode ? (
                  <form key="reset-password-form" action={updatePwFormAction} className="space-y-4">
                    <input type="hidden" name="redirectTo" value={redirectTarget} />
                    <div className="space-y-1.5">
                      <label
                        htmlFor="customer-reset-password"
                        className="font-heading font-semibold text-[13px] text-[#222222] block"
                      >
                        New Password (min. 8 characters)
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-[#8C8C8C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="customer-reset-password"
                          name="password"
                          type={resetPwVisible ? "text" : "password"}
                          required
                          minLength={8}
                          autoComplete="new-password"
                          placeholder="Create a strong password"
                          className="w-full h-[48px] pl-10 pr-11 rounded-[12px] border border-[#D4D4D4] bg-[#FAFAFA] focus:bg-white text-[15px] text-[#1B1C1C] placeholder:text-[#8C8C8C] focus:outline-none focus:border-[#47701E] focus:ring-2 focus:ring-[#47701E]/20 transition"
                        />
                        <button
                          type="button"
                          aria-label={resetPwVisible ? "Hide password" : "Show password"}
                          onClick={() => setResetPwVisible((v) => !v)}
                          className="no-btn-slide absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-[#6B7280] hover:text-[#111111] hover:bg-black/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#47701E] transition cursor-pointer"
                          tabIndex={0}
                        >
                          {resetPwVisible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="customer-reset-confirm"
                        className="font-heading font-semibold text-[13px] text-[#222222] block"
                      >
                        Confirm New Password
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-[#8C8C8C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="customer-reset-confirm"
                          name="confirm_password"
                          type={resetConfirmPwVisible ? "text" : "password"}
                          required
                          minLength={8}
                          autoComplete="new-password"
                          placeholder="Re-enter your password"
                          className="w-full h-[48px] pl-10 pr-11 rounded-[12px] border border-[#D4D4D4] bg-[#FAFAFA] focus:bg-white text-[15px] text-[#1B1C1C] placeholder:text-[#8C8C8C] focus:outline-none focus:border-[#47701E] focus:ring-2 focus:ring-[#47701E]/20 transition"
                        />
                        <button
                          type="button"
                          aria-label={resetConfirmPwVisible ? "Hide password" : "Show password"}
                          onClick={() => setResetConfirmPwVisible((v) => !v)}
                          className="no-btn-slide absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-[#6B7280] hover:text-[#111111] hover:bg-black/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#47701E] transition cursor-pointer"
                          tabIndex={0}
                        >
                          {resetConfirmPwVisible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={updatePwPending}
                      className="w-full min-h-[50px] rounded-full bg-[#47701E] hover:bg-[#3B5E18] text-white font-heading font-bold text-[15px] transition flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
                    >
                      <span>{updatePwPending ? "Updating Password..." : "Save New Password"}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </form>
                ) : viewMode === "signin" ? (
                  /* Sign In Form */
                  <form key="signin-form" action={loginFormAction} className="space-y-4">
                    <input type="hidden" name="redirectTo" value={redirectTarget} />

                    <div className="space-y-1.5">
                      <label
                        htmlFor="customer-login-email"
                        className="font-heading font-semibold text-[13px] text-[#222222] block"
                      >
                        Email Address
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-[#8C8C8C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="customer-login-email"
                          name="email"
                          type="email"
                          required
                          autoComplete="email"
                          value={loginEmail}
                          onChange={(e) => setLoginEmail(e.target.value)}
                          placeholder="Enter your email"
                          className="w-full h-[48px] pl-10 pr-4 rounded-[12px] border border-[#D4D4D4] bg-[#FAFAFA] focus:bg-white text-[15px] text-[#1B1C1C] placeholder:text-[#8C8C8C] focus:outline-none focus:border-[#47701E] focus:ring-2 focus:ring-[#47701E]/20 transition"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="customer-login-password"
                          className="font-heading font-semibold text-[13px] text-[#222222] block"
                        >
                          Password
                        </label>
                        <button
                          type="button"
                          onClick={() => setViewMode("forgot")}
                          className="text-xs font-heading font-semibold text-[#5C5C5C] hover:text-[#47701E] transition cursor-pointer"
                        >
                          Forgot Password?
                        </button>
                      </div>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-[#8C8C8C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="customer-login-password"
                          name="password"
                          type={loginPwVisible ? "text" : "password"}
                          required
                          autoComplete="current-password"
                          placeholder="Enter your password"
                          className="w-full h-[48px] pl-10 pr-11 rounded-[12px] border border-[#D4D4D4] bg-[#FAFAFA] focus:bg-white text-[15px] text-[#1B1C1C] placeholder:text-[#8C8C8C] focus:outline-none focus:border-[#47701E] focus:ring-2 focus:ring-[#47701E]/20 transition"
                        />
                        <button
                          type="button"
                          aria-label={loginPwVisible ? "Hide password" : "Show password"}
                          onClick={() => setLoginPwVisible((v) => !v)}
                          className="no-btn-slide absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-[#6B7280] hover:text-[#111111] hover:bg-black/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#47701E] transition cursor-pointer"
                          tabIndex={0}
                        >
                          {loginPwVisible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="pt-1">
                      <button
                        type="submit"
                        disabled={loginPending}
                        className="w-full min-h-[50px] rounded-full bg-[#47701E] hover:bg-[#3B5E18] text-white font-heading font-bold text-[15px] transition flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
                      >
                        <span>{loginPending ? "Signing in..." : "Sign In"}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="pt-3 border-t border-[#F0F0F0] flex flex-col items-center gap-2 text-xs text-[#5C5C5C]">
                      <p>
                        Don&apos;t have an account?{" "}
                        <button
                          type="button"
                          onClick={() => setViewMode("register")}
                          className="font-heading font-bold text-[#47701E] hover:underline cursor-pointer"
                        >
                          Sign up here
                        </button>
                      </p>
                      <button
                        type="button"
                        onClick={() => setViewMode("verify")}
                        className="font-heading font-semibold text-[#5C5C5C] hover:text-[#47701E] hover:underline cursor-pointer"
                      >
                        Need to verify or resend your email code?
                      </button>
                    </div>
                  </form>
                ) : (
                  /* Create Account Form */
                  <form key="register-form" action={registerFormAction} className="space-y-4">
                    <input type="hidden" name="redirectTo" value={redirectTarget} />

                    <div className="space-y-1.5">
                      <label
                        htmlFor="customer-reg-name"
                        className="font-heading font-semibold text-[13px] text-[#222222] block"
                      >
                        Full Name
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-[#8C8C8C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="customer-reg-name"
                          name="full_name"
                          type="text"
                          required
                          autoComplete="name"
                          placeholder="Enter your full name"
                          className="w-full h-[48px] pl-10 pr-4 rounded-[12px] border border-[#D4D4D4] bg-[#FAFAFA] focus:bg-white text-[15px] text-[#1B1C1C] placeholder:text-[#8C8C8C] focus:outline-none focus:border-[#47701E] focus:ring-2 focus:ring-[#47701E]/20 transition"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="customer-reg-email"
                          className="font-heading font-semibold text-[13px] text-[#222222] block"
                        >
                          Email Address
                        </label>
                        <div className="relative">
                          <Mail className="w-4 h-4 text-[#8C8C8C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="customer-reg-email"
                            name="email"
                            type="email"
                            required
                            autoComplete="email"
                            placeholder="you@example.com"
                            className="w-full h-[48px] pl-10 pr-4 rounded-[12px] border border-[#D4D4D4] bg-[#FAFAFA] focus:bg-white text-[15px] text-[#1B1C1C] placeholder:text-[#8C8C8C] focus:outline-none focus:border-[#47701E] focus:ring-2 focus:ring-[#47701E]/20 transition"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="customer-reg-phone"
                          className="font-heading font-semibold text-[13px] text-[#222222] block"
                        >
                          Phone Number
                        </label>
                        <div className="relative">
                          <Phone className="w-4 h-4 text-[#8C8C8C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="customer-reg-phone"
                            name="phone"
                            type="tel"
                            required
                            autoComplete="tel"
                            placeholder="+234 803 000 0000"
                            className="w-full h-[48px] pl-10 pr-4 rounded-[12px] border border-[#D4D4D4] bg-[#FAFAFA] focus:bg-white text-[15px] text-[#1B1C1C] placeholder:text-[#8C8C8C] focus:outline-none focus:border-[#47701E] focus:ring-2 focus:ring-[#47701E]/20 transition"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="customer-reg-password"
                          className="font-heading font-semibold text-[13px] text-[#222222] block"
                        >
                          Password (8+ chars)
                        </label>
                        <div className="relative">
                          <Lock className="w-4 h-4 text-[#8C8C8C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="customer-reg-password"
                            name="password"
                            type={regPwVisible ? "text" : "password"}
                            required
                            minLength={8}
                            autoComplete="new-password"
                            placeholder="Min. 8 characters"
                            className="w-full h-[48px] pl-10 pr-11 rounded-[12px] border border-[#D4D4D4] bg-[#FAFAFA] focus:bg-white text-[15px] text-[#1B1C1C] placeholder:text-[#8C8C8C] focus:outline-none focus:border-[#47701E] focus:ring-2 focus:ring-[#47701E]/20 transition"
                          />
                          <button
                            type="button"
                            aria-label={regPwVisible ? "Hide password" : "Show password"}
                            onClick={() => setRegPwVisible((v) => !v)}
                            className="no-btn-slide absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-[#6B7280] hover:text-[#111111] hover:bg-black/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#47701E] transition cursor-pointer"
                            tabIndex={0}
                          >
                            {regPwVisible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="customer-reg-confirm"
                          className="font-heading font-semibold text-[13px] text-[#222222] block"
                        >
                          Confirm Password
                        </label>
                        <div className="relative">
                          <Lock className="w-4 h-4 text-[#8C8C8C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="customer-reg-confirm"
                            name="confirm_password"
                            type={regConfirmPwVisible ? "text" : "password"}
                            required
                            minLength={8}
                            autoComplete="new-password"
                            placeholder="Confirm password"
                            className="w-full h-[48px] pl-10 pr-11 rounded-[12px] border border-[#D4D4D4] bg-[#FAFAFA] focus:bg-white text-[15px] text-[#1B1C1C] placeholder:text-[#8C8C8C] focus:outline-none focus:border-[#47701E] focus:ring-2 focus:ring-[#47701E]/20 transition"
                          />
                          <button
                            type="button"
                            aria-label={regConfirmPwVisible ? "Hide password" : "Show password"}
                            onClick={() => setRegConfirmPwVisible((v) => !v)}
                            className="no-btn-slide absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-[#6B7280] hover:text-[#111111] hover:bg-black/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#47701E] transition cursor-pointer"
                            tabIndex={0}
                          >
                            {regConfirmPwVisible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="pt-1">
                      <button
                        type="submit"
                        disabled={registerPending}
                        className="w-full min-h-[50px] rounded-full bg-[#47701E] hover:bg-[#3B5E18] text-white font-heading font-bold text-[15px] transition flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
                      >
                        <span>
                          {registerPending
                            ? "Sending verification code..."
                            : "Create Account & Verify Email"}
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>

                    <p className="pt-3 border-t border-[#F0F0F0] text-xs text-center text-[#5C5C5C]">
                      Already have an account?{" "}
                      <button
                        type="button"
                        onClick={() => setViewMode("signin")}
                        className="font-heading font-bold text-[#47701E] hover:underline cursor-pointer"
                      >
                        Sign in here
                      </button>
                    </p>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
