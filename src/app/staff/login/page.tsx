"use client";

import { useState, useActionState, Suspense } from "react";
import { loginAction, type LoginState } from "@/app/actions/auth";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, ShieldCheck } from "lucide-react";

function LoginFormInner() {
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
      ? "Your session was invalidated following a role, permission, or security update. Sign in again."
      : reason === "staff_portal_required"
      ? "Staff credentials must be used on the Staff Portal sign-in screen."
      : reason === "session_config_error"
      ? "Staff session verification could not be completed due to server session configuration. Contact your system administrator."
      : null;

  const [emailInput, setEmailInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");

  const [state, loginFormAction, pending] = useActionState<LoginState, FormData>(
    loginAction,
    {},
  );

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8F8F8] px-4 py-8">
      <div className="w-full max-w-md">
        {/* Top return link */}
        <div className="mb-4">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-gray-600 hover:text-black transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Website Homepage</span>
          </Link>
        </div>

        <div className="bg-white rounded-2xl shadow-lg p-6 sm:p-8 space-y-6">
          {/* Logo area */}
          <div className="text-center">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-xl bg-[#47701E] mb-4 shadow-xs">
              <ShieldCheck className="w-8 h-8 text-white" />
            </div>
            <h1
              className="text-2xl font-bold text-black"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              Petfeb Admin Portal
            </h1>
            <p className="text-[#5C5C5C] mt-1 text-xs sm:text-sm">
              Sign in with your authorized staff credentials
            </p>
          </div>

          {/* Logged Out Notice */}
          {isLoggedOut && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl p-4 text-left space-y-2">
              <div className="flex items-center gap-2 font-semibold text-sm">
                <CheckCircle2 className="w-4 h-4 text-[#3F6B1A] shrink-0" />
                <span>Logged Out Successfully</span>
              </div>
              <p className="text-xs text-gray-600">
                You have been securely signed out of the Petfeb staff management portal.
              </p>
            </div>
          )}

          {activated && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl p-4 text-left space-y-1">
              <div className="flex items-center gap-2 font-semibold text-sm">
                <CheckCircle2 className="w-4 h-4 text-[#3F6B1A] shrink-0" />
                <span>Account Activated</span>
              </div>
              <p className="text-xs text-gray-700">
                Sign in below using the staff password you just created.
              </p>
            </div>
          )}

          {reasonBanner && (
            <div className="bg-[#FCE8E6] border border-rose-200 text-[#B3261E] rounded-xl px-4 py-3 text-xs sm:text-sm">
              {reasonBanner}
            </div>
          )}

          {/* Form */}
          <form action={loginFormAction} className="space-y-4">
            <input type="hidden" name="next" value={next} />

            {state.error && (
              <div className="bg-[#FCE8E6] text-[#B3261E] text-xs sm:text-sm rounded-xl px-4 py-3 flex items-start gap-2 border border-rose-200">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  className="shrink-0 mt-0.5"
                >
                  <circle cx="12" cy="12" r="10" />
                  <path d="m15 9-6 6" />
                  <path d="m9 9 6 6" />
                </svg>
                <span>{state.error}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="email"
                className="block text-xs font-semibold text-[#333] mb-1.5"
              >
                Staff Email Address
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#D9D9D9] px-3.5 py-2.5 text-xs sm:text-sm text-[#333] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#7BB042] transition"
                placeholder="staff@petfeb.com"
              />
              {state.fieldErrors?.email && (
                <p className="text-[#B3261E] text-xs mt-1">
                  {state.fieldErrors.email[0]}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-xs font-semibold text-[#333] mb-1.5"
              >
                Password
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#D9D9D9] px-3.5 py-2.5 text-xs sm:text-sm text-[#333] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#7BB042] transition"
                placeholder="••••••••"
              />
              {state.fieldErrors?.password && (
                <p className="text-[#B3261E] text-xs mt-1">
                  {state.fieldErrors.password[0]}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={pending}
              className="no-btn-slide w-full min-h-[44px] inline-flex items-center justify-center bg-[#47701E] text-white font-semibold rounded-xl px-4 py-2.5 text-xs sm:text-sm hover:bg-[#3B5E18] active:bg-[#2F4B13] focus:outline-none focus:ring-2 focus:ring-[#47701E] focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition shadow-xs cursor-pointer"
            >
              {pending ? "Signing in…" : "Sign In to Admin Dashboard"}
            </button>
          </form>

          <div className="pt-2 border-t border-[#F3F4F6] text-center space-y-2">
            <p className="text-[11px] text-[#767676]">
              Staff accounts and permissions require Super Admin approval.
            </p>
            <Link
              href="/staff/access-request"
              className="inline-flex items-center justify-center text-xs font-semibold text-[#47701E] hover:underline"
            >
              Need portal access? Request Staff Access
            </Link>
          </div>
        </div>

        <div className="text-center mt-6 space-y-2">
          <p className="text-xs text-[#767676]">
            Petfeb Solar Internal Operations &amp; Management Portal
          </p>
        </div>
      </div>
    </div>
  );
}

export default function StaffLoginPage() {
  return (
    <Suspense>
      <LoginFormInner />
    </Suspense>
  );
}
