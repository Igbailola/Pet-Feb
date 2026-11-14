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
} from "lucide-react";
import {
  customerLoginAction,
  customerRegisterAction,
  customerLogoutAction,
  getCustomerProfileAction,
  type CustomerProfile,
  type CustomerAuthState,
} from "@/app/actions/customer-auth";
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

function CustomerAccountContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "";
  const isBuyNowFlow = searchParams.get("buyNow") === "1" || nextPath === "/checkout";

  const { items, subtotal, isHydrated } = useCart();

  const [activeTab, setActiveTab] = useState<"signin" | "register">(
    searchParams.get("mode") === "register" ? "register" : "signin"
  );
  const [customer, setCustomer] = useState<CustomerProfile | null>(null);
  const [signedOutManual, setSignedOutManual] = useState(false);
  const [loadingSession, setLoadingSession] = useState(true);
  const [signingOut, setSigningOut] = useState(false);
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

  // Load existing session
  useEffect(() => {
    let active = true;
    (async () => {
      const profile = await getCustomerProfileAction();
      if (!active) return;
      if (profile) {
        setCustomer(profile);
        try {
          localStorage.setItem("petfeb_customer_profile", JSON.stringify(profile));
        } catch {}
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
  }, []);

  const activeCustomer: CustomerProfile | null = signedOutManual
    ? null
    : loginState.customer || registerState.customer || customer;

  // Handle post-login or post-registration redirect & storage sync
  useEffect(() => {
    const completedState = loginState.success
      ? loginState
      : registerState.success
      ? registerState
      : null;

    if (completedState?.success && completedState.customer) {
      try {
        localStorage.setItem(
          "petfeb_customer_profile",
          JSON.stringify(completedState.customer)
        );
      } catch {}

      if (nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")) {
        router.push(nextPath);
      }
    }
  }, [loginState, registerState, nextPath, router]);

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

  const customerOrders = activeCustomer
    ? orders.filter(
        (o) =>
          !o.email || o.email.toLowerCase() === activeCustomer.email.toLowerCase()
      )
    : orders;

  if (loadingSession) {
    return (
      <div className="bg-[#FBF9F8] py-24 min-h-[65vh] font-sans">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 text-center text-sm text-[#5C5C5C]">
          Checking your Pet-Feb account session...
        </div>
      </div>
    );
  }

  // ── Authenticated Customer Dashboard View ────────────────────────
  if (activeCustomer) {
    return (
      <div className="bg-[#FBF9F8] py-10 sm:py-16 min-h-[75vh] font-sans">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          {/* Header Bar */}
          <div className="bg-black text-white rounded-[24px] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-md">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-heading font-bold uppercase tracking-wider text-[#7BB042]">
                <CheckCircle2 className="w-4 h-4 text-[#7BB042]" />
                <span>Verified Customer Account</span>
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
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-[12px] bg-[#7BB042] text-white font-heading font-bold text-xs sm:text-sm hover:bg-[#6aa035] transition shadow-xs"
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

          {/* Preserved Cart / Buy Now Continuation Banner */}
          {isHydrated && items.length > 0 && (
            <div className="bg-[#F2F7EC] border border-[#7BB042]/40 rounded-[20px] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="text-xs font-heading font-bold uppercase tracking-wider text-[#3F6B1A]">
                  Selected Products Preserved
                </span>
                <h2 className="font-heading font-bold text-lg text-[#1B1C1C]">
                  Your purchase selection ({items.length}{" "}
                  {items.length === 1 ? "item" : "items"} · {formatNaira(subtotal)}) is ready
                </h2>
                <p className="text-xs sm:text-sm text-[#42493A]">
                  Proceed directly to checkout to confirm delivery and complete your order.
                </p>
              </div>
              <Link
                href="/checkout"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-[12px] bg-[#7BB042] text-white font-heading font-bold text-sm hover:bg-[#6aa035] transition shrink-0 shadow-xs"
              >
                <span>Proceed to Checkout</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          )}

          {/* Account Details & Order History Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Profile Details Card (4 cols) */}
            <div className="lg:col-span-4 bg-white border border-[#D9D9D9] rounded-[20px] p-5 sm:p-6 space-y-4 shadow-2xs">
              <div className="flex items-center gap-2.5 pb-3 border-b border-[#EBEBEB]">
                <User className="w-5 h-5 text-[#7BB042]" />
                <h2 className="font-heading font-bold text-lg text-[#1B1C1C]">
                  Account Details
                </h2>
              </div>
              <div className="space-y-3 text-xs sm:text-sm">
                <div>
                  <span className="text-[#5C5C5C] block text-xs">Full Name</span>
                  <span className="font-semibold text-[#1B1C1C]">{activeCustomer.fullName}</span>
                </div>
                <div>
                  <span className="text-[#5C5C5C] block text-xs">Email Address</span>
                  <span className="font-semibold text-[#1B1C1C]">{activeCustomer.email}</span>
                </div>
                {activeCustomer.phone && (
                  <div>
                    <span className="text-[#5C5C5C] block text-xs">Phone Number</span>
                    <span className="font-semibold text-[#1B1C1C]">{activeCustomer.phone}</span>
                  </div>
                )}
              </div>
              <div className="pt-3 border-t border-[#EBEBEB] flex flex-col gap-2">
                <Link
                  href="/track-order"
                  className="inline-flex items-center justify-between px-3.5 py-2.5 rounded-[10px] bg-[#FBF9F8] border border-[#D9D9D9] text-xs font-heading font-semibold text-[#1B1C1C] hover:border-[#7BB042] transition"
                >
                  <span className="flex items-center gap-2">
                    <Truck className="w-4 h-4 text-[#7BB042]" />
                    Track Order by Reference
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#5C5C5C]" />
                </Link>
                <Link
                  href="/shop"
                  className="inline-flex items-center justify-between px-3.5 py-2.5 rounded-[10px] bg-[#FBF9F8] border border-[#D9D9D9] text-xs font-heading font-semibold text-[#1B1C1C] hover:border-[#7BB042] transition"
                >
                  <span className="flex items-center gap-2">
                    <ShoppingBag className="w-4 h-4 text-[#7BB042]" />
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
                  <Package className="w-5 h-5 text-[#7BB042]" />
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
                    No recent orders recorded on this account yet.
                  </p>
                  <p className="text-xs text-[#5C5C5C] max-w-md mx-auto">
                    When you complete a purchase, your order reference and dispatch status will appear here. You can also look up any existing order reference on our tracking page.
                  </p>
                  <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                    <Link
                      href="/shop"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[10px] bg-[#7BB042] text-white text-xs font-heading font-bold hover:bg-[#6aa035] transition"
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
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#E8F3DA] text-[#3F6B1A] font-semibold">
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

  // ── Unauthenticated Customer Sign-In / Registration View ─────────
  const activeError =
    activeTab === "signin" ? loginState.error : registerState.error;
  const redirectTarget = nextPath || (isBuyNowFlow ? "/checkout" : "/account");

  return (
    <div className="bg-[#FBF9F8] py-10 sm:py-16 min-h-[75vh] font-sans">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Sign In / Create Account Card (7 cols) */}
          <div className="lg:col-span-7 bg-white border border-[#D9D9D9] rounded-[24px] p-6 sm:p-8 lg:p-10 shadow-sm space-y-6">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-heading font-bold uppercase tracking-wider text-[#3F6B1A]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#F5B82E]" />
                <span>
                  {isBuyNowFlow
                    ? "Buy Now — Customer Account Step"
                    : "Pet-Feb Customer Portal"}
                </span>
              </div>
              <h1 className="font-heading font-bold text-2xl sm:text-3xl text-[#1B1C1C]">
                {activeTab === "signin"
                  ? "Sign in to continue your purchase"
                  : "Create your Pet-Feb customer account"}
              </h1>
              <p className="text-xs sm:text-sm text-[#5C5C5C] leading-relaxed">
                {isBuyNowFlow
                  ? "Sign in or create an account in seconds. Your selected solar equipment is saved and will carry straight into checkout."
                  : "Access your solar equipment orders, dispatch tracking, and faster checkout."}
              </p>
            </div>

            {/* Segmented Mode Switcher: Sign In vs Create Account */}
            <div className="bg-[#F2F7EC] border border-[#D6E7C4] rounded-[12px] p-1 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setActiveTab("signin")}
                className={`py-2.5 px-4 rounded-[9px] text-xs sm:text-sm font-heading font-bold transition cursor-pointer ${
                  activeTab === "signin"
                    ? "bg-[#7BB042] text-white shadow-xs"
                    : "text-[#333] hover:text-black"
                }`}
              >
                Sign In (Existing Customer)
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("register")}
                className={`py-2.5 px-4 rounded-[9px] text-xs sm:text-sm font-heading font-bold transition cursor-pointer ${
                  activeTab === "register"
                    ? "bg-[#7BB042] text-white shadow-xs"
                    : "text-[#333] hover:text-black"
                }`}
              >
                Create Account (New)
              </button>
            </div>

            {/* Error Alert */}
            {activeError && (
              <div
                role="alert"
                className="bg-red-50 border border-red-200 text-red-800 rounded-[12px] px-4 py-3 text-xs sm:text-sm font-medium flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{activeError}</span>
              </div>
            )}

            {/* Sign In Form */}
            {activeTab === "signin" ? (
              <form action={loginFormAction} className="space-y-4">
                <input type="hidden" name="redirectTo" value={redirectTarget} />

                <div className="space-y-1.5">
                  <label
                    htmlFor="customer-login-email"
                    className="font-heading font-semibold text-xs text-[#1B1C1C] block"
                  >
                    Email Address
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
                      className="w-full h-[46px] pl-10 pr-4 rounded-[10px] border border-[#8A8A8A] bg-white text-sm text-[#1B1C1C] focus:outline-none focus:ring-2 focus:ring-[#7BB042]"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="customer-login-password"
                    className="font-heading font-semibold text-xs text-[#1B1C1C] block"
                  >
                    Password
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
                      className="w-full h-[46px] pl-10 pr-4 rounded-[10px] border border-[#8A8A8A] bg-white text-sm text-[#1B1C1C] focus:outline-none focus:ring-2 focus:ring-[#7BB042]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loginPending}
                  className="w-full min-h-[50px] rounded-[12px] bg-[#7BB042] hover:bg-[#6aa035] text-white font-heading font-bold text-sm sm:text-base transition flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
                >
                  <span>
                    {loginPending
                      ? "Signing in..."
                      : isBuyNowFlow
                      ? "Sign In & Continue to Checkout"
                      : "Sign In to Account"}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <p className="text-xs text-center text-[#5C5C5C] pt-1">
                  New to Pet-Feb Solar?{" "}
                  <button
                    type="button"
                    onClick={() => setActiveTab("register")}
                    className="font-heading font-bold text-[#3F6B1A] hover:underline cursor-pointer"
                  >
                    Create a customer account
                  </button>
                </p>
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
                    Full Name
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
                      className="w-full h-[46px] pl-10 pr-4 rounded-[10px] border border-[#8A8A8A] bg-white text-sm text-[#1B1C1C] focus:outline-none focus:ring-2 focus:ring-[#7BB042]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="customer-reg-email"
                      className="font-heading font-semibold text-xs text-[#1B1C1C] block"
                    >
                      Email Address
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
                        className="w-full h-[46px] pl-10 pr-4 rounded-[10px] border border-[#8A8A8A] bg-white text-sm text-[#1B1C1C] focus:outline-none focus:ring-2 focus:ring-[#7BB042]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="customer-reg-phone"
                      className="font-heading font-semibold text-xs text-[#1B1C1C] block"
                    >
                      Phone Number
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-[#767676] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="customer-reg-phone"
                        name="phone"
                        type="tel"
                        required
                        autoComplete="tel"
                        placeholder="0803 000 0000"
                        className="w-full h-[46px] pl-10 pr-4 rounded-[10px] border border-[#8A8A8A] bg-white text-sm text-[#1B1C1C] focus:outline-none focus:ring-2 focus:ring-[#7BB042]"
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
                      Password (min. 6 characters)
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#767676] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="customer-reg-password"
                        name="password"
                        type="password"
                        required
                        minLength={6}
                        autoComplete="new-password"
                        placeholder="Create password"
                        className="w-full h-[46px] pl-10 pr-4 rounded-[10px] border border-[#8A8A8A] bg-white text-sm text-[#1B1C1C] focus:outline-none focus:ring-2 focus:ring-[#7BB042]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="customer-reg-confirm"
                      className="font-heading font-semibold text-xs text-[#1B1C1C] block"
                    >
                      Confirm Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#767676] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="customer-reg-confirm"
                        name="confirm_password"
                        type="password"
                        required
                        minLength={6}
                        autoComplete="new-password"
                        placeholder="Confirm password"
                        className="w-full h-[46px] pl-10 pr-4 rounded-[10px] border border-[#8A8A8A] bg-white text-sm text-[#1B1C1C] focus:outline-none focus:ring-2 focus:ring-[#7BB042]"
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={registerPending}
                  className="w-full min-h-[50px] rounded-[12px] bg-[#7BB042] hover:bg-[#6aa035] text-white font-heading font-bold text-sm sm:text-base transition flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
                >
                  <span>
                    {registerPending
                      ? "Creating account..."
                      : isBuyNowFlow
                      ? "Create Account & Continue to Checkout"
                      : "Create Customer Account"}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <p className="text-xs text-center text-[#5C5C5C] pt-1">
                  Already have an account?{" "}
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

          {/* Right Column: Preserved Purchase Summary & Benefits (5 cols) */}
          <div className="lg:col-span-5 space-y-5">
            {isHydrated && items.length > 0 && (
              <div className="bg-black text-white rounded-[24px] p-6 space-y-4 shadow-md">
                <div className="flex items-center justify-between border-b border-white/15 pb-3">
                  <span className="font-heading font-bold text-sm text-[#F2F7EC]">
                    Preserved Purchase Selection
                  </span>
                  <span className="text-xs font-heading font-semibold px-2.5 py-0.5 rounded-full bg-[#7BB042] text-white">
                    {items.length} {items.length === 1 ? "item" : "items"}
                  </span>
                </div>

                <div className="space-y-3 max-h-[260px] overflow-y-auto pr-1">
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
                            className="w-12 h-12 rounded-[8px] object-cover bg-white shrink-0"
                          />
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="font-heading font-bold text-xs sm:text-sm text-white truncate">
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

                <div className="pt-3 border-t border-white/15 flex items-center justify-between">
                  <span className="text-xs text-gray-300">Equipment Subtotal</span>
                  <span className="font-heading font-bold text-lg text-[#F5B82E]">
                    {formatNaira(subtotal)}
                  </span>
                </div>
              </div>
            )}

            <div className="bg-[#F2F7EC] border border-[#D6E7C4] rounded-[24px] p-6 space-y-4">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-[#3F6B1A]" />
                <h2 className="font-heading font-bold text-base text-[#1B1C1C]">
                  Why Create a Pet-Feb Account?
                </h2>
              </div>
              <ul className="space-y-2.5 text-xs sm:text-sm text-[#333]">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#7BB042] shrink-0 mt-0.5" />
                  <span>
                    <strong>Seamless Buy Now Checkout:</strong> Your selected product and installation preferences are preserved automatically.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#7BB042] shrink-0 mt-0.5" />
                  <span>
                    <strong>Live Order &amp; Dispatch Tracking:</strong> Track your solar hardware delivery and NEMSA engineer assignment.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#7BB042] shrink-0 mt-0.5" />
                  <span>
                    <strong>Warranty Registration:</strong> Keep your equipment serials and warranty certificates linked to your profile.
                  </span>
                </li>
              </ul>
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
