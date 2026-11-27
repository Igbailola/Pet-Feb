"use client";

import { useState, useActionState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CircleAlert,
  CircleCheck,
  Eye,
  EyeOff,
  LoaderCircle,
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
    <div className="min-h-screen flex flex-col justify-between bg-[#F8F8F8] text-[#333333] px-6 py-8">
      {/* Top return bar */}
      <header className="w-full max-w-[1200px] mx-auto flex items-center justify-between">
        <Link
          href="/"
          className="no-btn-slide inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[#5C5C5C] hover:text-black transition rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-black"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          <span>Return to Website</span>
        </Link>
      </header>

      {/* Centered minimalist login card */}
      <main className="w-full max-w-[420px] mx-auto my-auto py-8">
        <div className="bg-white border border-[#D9D9D9] rounded-xl p-7 sm:p-8 space-y-6">
          {/* Brand Logo & Heading */}
          <div className="flex flex-col items-center text-center space-y-3">
            <div className="w-14 h-14 rounded-xl bg-white border border-[#E5E7EB] p-2 flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/api/logo"
                alt="Pet-Feb Solar"
                className="max-h-full max-w-full object-contain"
              />
            </div>
            <div className="space-y-1">
              <h1
                className="text-[22px] font-bold text-black tracking-tight"
                style={{ fontFamily: "'Space Grotesk', sans-serif" }}
              >
                Pet-Feb Admin Portal
              </h1>
              <p className="text-sm text-[#5C5C5C]">
                Sign in with your authorised staff credentials
              </p>
            </div>
          </div>

          {/* Status & Error Notices */}
          {isLoggedOut && (
            <div
              role="status"
              className="bg-[#E8F3DA] border border-[#D2E8B5] text-[#1F3A0B] rounded-lg px-3.5 py-3 flex items-start gap-2.5 text-xs sm:text-sm"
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
              className="bg-[#E8F3DA] border border-[#D2E8B5] text-[#1F3A0B] rounded-lg px-3.5 py-3 flex items-start gap-2.5 text-xs sm:text-sm"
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
              className="bg-[#FCE8E6] border border-[#F8B4B4] text-[#B3261E] rounded-lg px-3.5 py-3 flex items-start gap-2.5 text-xs sm:text-sm"
            >
              <CircleAlert size={16} className="shrink-0 mt-0.5" />
              <span>{reasonBanner}</span>
            </div>
          )}

          {state.error && (
            <div
              role="alert"
              className="bg-[#FCE8E6] border border-[#F8B4B4] text-[#B3261E] rounded-lg px-3.5 py-3 flex items-start gap-2.5 text-xs sm:text-sm"
            >
              <CircleAlert size={16} className="shrink-0 mt-0.5" />
              <span>{state.error}</span>
            </div>
          )}

          {/* Sign-In Form */}
          <form action={loginFormAction} className="space-y-4" noValidate>
            <input type="hidden" name="next" value={next} />

            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-[#333333] mb-1.5"
              >
                Staff Email
              </label>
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
                className={`w-full min-h-[44px] rounded-lg border px-3.5 py-2.5 text-sm text-[#333333] bg-white placeholder-[#767676] focus:outline-none focus:ring-2 focus:ring-black focus:border-black transition ${
                  state.fieldErrors?.email ? "border-[#B3261E]" : "border-[#8A8A8A]"
                }`}
                placeholder="name@petfeb.com"
              />
              {state.fieldErrors?.email && (
                <p id="email-error" className="text-[#B3261E] text-xs mt-1.5">
                  {state.fieldErrors.email[0]}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-[#333333] mb-1.5"
              >
                Password
              </label>
              <div className="relative">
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
                  className={`w-full min-h-[44px] rounded-lg border pl-3.5 pr-11 py-2.5 text-sm text-[#333333] bg-white placeholder-[#767676] focus:outline-none focus:ring-2 focus:ring-black focus:border-black transition ${
                    state.fieldErrors?.password ? "border-[#B3261E]" : "border-[#8A8A8A]"
                  }`}
                  placeholder="Enter your password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="no-btn-slide absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 inline-flex items-center justify-center rounded-md text-[#5C5C5C] hover:text-black hover:bg-[#F2F2F2] transition cursor-pointer"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {state.fieldErrors?.password && (
                <p id="password-error" className="text-[#B3261E] text-xs mt-1.5">
                  {state.fieldErrors.password[0]}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={pending}
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
              className="no-btn-slide w-full min-h-[44px] inline-flex items-center justify-center gap-2 bg-[#47701E] hover:bg-[#3B5E18] active:bg-[#2F4B13] text-white font-semibold rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-black focus:ring-offset-2 disabled:bg-[#F2F2F2] disabled:text-[#5C5C5C] disabled:cursor-not-allowed transition cursor-pointer"
            >
              {pending && <LoaderCircle size={16} className="animate-spin" />}
              <span>{pending ? "Signing in…" : "Sign In"}</span>
            </button>
          </form>

          <p className="pt-4 border-t border-[#F2F2F2] text-center text-xs text-[#5C5C5C]">
            Invite-only access · Managed by Pet-Feb Super Admins
          </p>
        </div>
      </main>

      <footer className="w-full max-w-[1200px] mx-auto text-center">
        <p className="text-xs text-[#767676]">Pet-Feb Solar</p>
      </footer>
    </div>
  );
}
