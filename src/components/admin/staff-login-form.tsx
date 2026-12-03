"use client";

import { useState, useActionState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CircleAlert,
  CircleCheck,
  Eye,
  EyeOff,
  LoaderCircle,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { loginAction, type LoginState } from "@/app/actions/auth";

export function StaffLoginForm() {
  const searchParams = useSearchParams();
  const next = searchParams.get("next") ?? "/admin";
  const isLoggedOut = searchParams.get("logged_out") === "true";
  const activated = searchParams.get("activated") === "1";
  const reason = searchParams.get("reason");

  const reasonBanner =
    reason === "suspended"
      ? "Your staff account has been suspended. Contact a Super Admin."
      : reason === "inactive"
        ? "Your staff account is inactive or awaiting activation."
        : reason === "access_revoked"
          ? "Staff dashboard access is not enabled for this account."
          : reason === "session_expired"
            ? "Your session expired following a role, permission, or security update. Please sign in again."
            : reason === "staff_portal_required"
              ? "Staff credentials must be used on the Staff Portal sign-in screen."
              : reason === "session_config_error"
                ? "Staff session verification could not be completed due to server session configuration. Contact your system administrator."
                : null;

  const [emailInput, setEmailInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [state, loginFormAction, pending] = useActionState<LoginState, FormData>(
    loginAction,
    {}
  );

  return (
    <div className="min-h-screen bg-[#F6F7F5] py-6 sm:py-10 lg:py-12 px-3 sm:px-6 lg:px-8 flex items-center justify-center text-[#333333] font-sans">
      <div className="w-full max-w-[1320px] mx-auto">
        {/* ── Unified Split-Screen Admin Auth Showcase (matching Customer Portal direction) ── */}
        <div className="relative rounded-[26px] sm:rounded-[34px] overflow-hidden shadow-[0_24px_70px_-15px_rgba(12,24,8,0.28)] border border-black/10 bg-[#0B1207]">
          {/* Full-bleed Editorial Solar Operations Background */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/bannerimages/training-page-banner.jpg"
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover object-center scale-[1.02]"
          />
          <div
            className="absolute inset-0 bg-gradient-to-br from-[#0A1406]/90 via-[#0E1B09]/76 to-[#060B04]/92"
            aria-hidden="true"
          />

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 items-stretch min-h-[640px] lg:min-h-[700px] p-3 sm:p-5 lg:p-6 gap-5 lg:gap-6">
            {/* ── Left Column: Editorial Brand & Governance Panel (6 cols) ── */}
            <div className="lg:col-span-6 flex flex-col justify-between p-4 sm:p-6 lg:p-8 text-white">
              {/* Top Row: Brand Mark + Return to Website */}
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
                  className="no-btn-slide inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-heading font-semibold text-white/90 hover:text-white bg-white/10 hover:bg-white/15 border border-white/15 backdrop-blur-md transition focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Back to Website</span>
                </Link>
              </div>

              {/* Bottom Editorial Headline + Frosted Governance Card */}
              <div className="space-y-6 pt-10 lg:pt-14">
                <div className="space-y-3">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-heading font-bold uppercase tracking-[0.14em] text-[#C3E49E]">
                    <span className="w-2 h-2 rounded-full bg-[#F5B82E]" aria-hidden="true" />
                    <span>Pet-Feb Admin &amp; Operations Portal</span>
                  </div>

                  <h2 className="font-heading font-bold text-3xl sm:text-4xl lg:text-[42px] leading-[1.12] tracking-tight text-white">
                    Operations.
                    <br />
                    Inventory.
                    <br />
                    Complete Control.
                  </h2>

                  <p className="text-sm sm:text-[15px] text-white/80 max-w-md leading-relaxed">
                    Manage Pet-Feb solar catalogues, stock ledgers, Buy Small KYC approvals, banners, and team permissions from one secure command centre.
                  </p>
                </div>

                {/* Frosted Governance Highlights */}
                <div className="hidden sm:block rounded-[20px] bg-white/10 backdrop-blur-md border border-white/15 p-5 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-heading font-bold text-[#F5B82E] uppercase tracking-wider">
                    <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Authorised Staff Access Only</span>
                  </div>
                  <div className="grid grid-cols-3 gap-3 pt-1">
                    <div className="space-y-1">
                      <span className="text-[11px] font-heading font-bold text-[#C3E49E]">
                        01 · Invite-Only
                      </span>
                      <p className="text-[11px] text-white/75 leading-relaxed">
                        Provisioned and managed by Pet-Feb Super Admins.
                      </p>
                    </div>
                    <div className="space-y-1">
                      <span className="text-[11px] font-heading font-bold text-[#C3E49E]">
                        02 · Role-Scoped
                      </span>
                      <p className="text-[11px] text-white/75 leading-relaxed">
                        Section permissions enforced on every action.
                      </p>
                    </div>
                    <div className="space-y-1">
                      <span className="text-[11px] font-heading font-bold text-[#C3E49E]">
                        03 · Audited
                      </span>
                      <p className="text-[11px] text-white/75 leading-relaxed">
                        Protected sessions with full operational audit trails.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* ── Right Column: Elevated Crisp White Staff Sign-In Card (6 cols) ── */}
            <main className="lg:col-span-6 bg-white rounded-[22px] sm:rounded-[26px] p-6 sm:p-9 lg:p-11 shadow-2xl flex flex-col justify-center">
              <div className="w-full max-w-[440px] mx-auto space-y-6">
                {/* Heading */}
                <div className="space-y-2">
                  <h1 className="font-heading font-bold text-2xl sm:text-[30px] text-[#111111] tracking-tight leading-tight">
                    Pet-Feb Admin Portal
                  </h1>
                  <p className="text-sm text-[#5C5C5C] leading-relaxed">
                    Sign in with your authorised staff credentials to access your assigned workspace.
                  </p>
                </div>

                {/* Status & Error Notices */}
                {isLoggedOut && (
                  <div
                    role="status"
                    className="bg-[#E8F3DA] border border-[#C3E49E] text-[#1F3A0B] rounded-[12px] px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm"
                  >
                    <CircleCheck size={16} className="text-[#2F5212] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">Signed out</p>
                      <p className="text-xs text-[#2F5212] mt-0.5">
                        Your staff session has been closed safely.
                      </p>
                    </div>
                  </div>
                )}

                {activated && (
                  <div
                    role="status"
                    className="bg-[#E8F3DA] border border-[#C3E49E] text-[#1F3A0B] rounded-[12px] px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm"
                  >
                    <CircleCheck size={16} className="text-[#2F5212] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">Account activated</p>
                      <p className="text-xs text-[#2F5212] mt-0.5">
                        Sign in below using the password you just created.
                      </p>
                    </div>
                  </div>
                )}

                {reasonBanner && (
                  <div
                    role="alert"
                    className="bg-[#FCE8E6] border border-[#F8B4B4] text-[#B3261E] rounded-[12px] px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm"
                  >
                    <CircleAlert size={16} className="shrink-0 mt-0.5" />
                    <span>{reasonBanner}</span>
                  </div>
                )}

                {state.error && (
                  <div
                    role="alert"
                    className="bg-[#FCE8E6] border border-[#F8B4B4] text-[#B3261E] rounded-[12px] px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm"
                  >
                    <CircleAlert size={16} className="shrink-0 mt-0.5" />
                    <span>{state.error}</span>
                  </div>
                )}

                {/* Sign-In Form */}
                <form action={loginFormAction} className="space-y-4" noValidate>
                  <input type="hidden" name="next" value={next} />

                  <div className="space-y-1.5">
                    <label
                      htmlFor="email"
                      className="font-heading font-semibold text-[13px] text-[#222222] block"
                    >
                      Staff Email
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[#8C8C8C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        required
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        aria-invalid={Boolean(state.fieldErrors?.email)}
                        aria-describedby={state.fieldErrors?.email ? "email-error" : undefined}
                        className={`w-full h-[48px] pl-10 pr-4 rounded-[12px] border bg-[#FAFAFA] focus:bg-white text-[15px] text-[#1B1C1C] placeholder:text-[#8C8C8C] focus:outline-none focus:border-[#47701E] focus:ring-2 focus:ring-[#47701E]/20 transition ${
                          state.fieldErrors?.email ? "border-[#B3261E]" : "border-[#D4D4D4]"
                        }`}
                        placeholder="name@petfeb.com"
                      />
                    </div>
                    {state.fieldErrors?.email && (
                      <p id="email-error" className="text-[#B3261E] text-xs mt-1.5">
                        {state.fieldErrors.email[0]}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="password"
                      className="font-heading font-semibold text-[13px] text-[#222222] block"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#8C8C8C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="password"
                        name="password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="current-password"
                        required
                        value={passwordInput}
                        onChange={(e) => setPasswordInput(e.target.value)}
                        aria-invalid={Boolean(state.fieldErrors?.password)}
                        aria-describedby={state.fieldErrors?.password ? "password-error" : undefined}
                        className={`w-full h-[48px] pl-10 pr-11 rounded-[12px] border bg-[#FAFAFA] focus:bg-white text-[15px] text-[#1B1C1C] placeholder:text-[#8C8C8C] focus:outline-none focus:border-[#47701E] focus:ring-2 focus:ring-[#47701E]/20 transition ${
                          state.fieldErrors?.password ? "border-[#B3261E]" : "border-[#D4D4D4]"
                        }`}
                        placeholder="Enter your password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="no-btn-slide absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#6B7280] hover:text-[#111111] hover:bg-black/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#47701E] transition cursor-pointer"
                      >
                        {showPassword ? <Eye size={16} /> : <EyeOff size={16} />}
                      </button>
                    </div>
                    {state.fieldErrors?.password && (
                      <p id="password-error" className="text-[#B3261E] text-xs mt-1.5">
                        {state.fieldErrors.password[0]}
                      </p>
                    )}
                  </div>

                  <div className="pt-1">
                    <button
                      type="submit"
                      disabled={pending}
                      className="w-full min-h-[50px] rounded-full bg-[#47701E] hover:bg-[#3B5E18] active:bg-[#2F4B13] text-white font-heading font-bold text-[15px] inline-flex items-center justify-center gap-2 shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#47701E] focus-visible:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed transition cursor-pointer"
                    >
                      {pending && <LoaderCircle size={16} className="animate-spin" />}
                      <span>{pending ? "Signing in…" : "Sign In"}</span>
                      {!pending && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
                    </button>
                  </div>
                </form>

                <div className="pt-4 border-t border-[#F0F0F0] flex flex-col items-center gap-1.5 text-center text-xs text-[#5C5C5C]">
                  <p>Invite-only access · Managed by Pet-Feb Super Admins</p>
                  <p className="text-[11px] text-[#767676]">
                    Customer account?{" "}
                    <Link href="/account" className="font-heading font-bold text-[#47701E] hover:underline">
                      Sign in on the Customer Portal
                    </Link>
                  </p>
                </div>
              </div>
            </main>
          </div>
        </div>
      </div>
    </div>
  );
}
