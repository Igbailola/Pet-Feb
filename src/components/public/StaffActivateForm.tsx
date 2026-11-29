"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ShieldCheck, CheckCircle2, XCircle, Loader2, KeyRound } from "lucide-react";
import { activateStaffInvitationAction } from "@/app/actions/staff-onboarding";

interface StaffActivateFormProps {
  tokenValid: boolean;
  tokenError?: string;
  token?: string;
  fullName?: string;
  email?: string;
  department?: string | null;
  roleNames?: string[];
  expiresAt?: string;
}

export function StaffActivateForm({
  tokenValid,
  tokenError,
  token,
  fullName,
  email,
  department,
  roleNames = [],
  expiresAt,
}: StaffActivateFormProps) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [emailVerifiedCheck, setEmailVerifiedCheck] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activated, setActivated] = useState(false);
  const [isPending, startTransition] = useTransition();

  const handleActivate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    if (!emailVerifiedCheck) {
      setErrorMsg("Please confirm ownership of the invited work email address.");
      return;
    }
    setErrorMsg(null);
    startTransition(async () => {
      const res = await activateStaffInvitationAction({
        token,
        password,
        confirmPassword,
      });
      if (res.error) {
        setErrorMsg(res.error);
        return;
      }
      setActivated(true);
    });
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8F8F8] px-4 py-10">
      <div className="w-full max-w-md bg-white rounded-2xl border border-[#E5E7EB] shadow-sm p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-[#47701E] text-white">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1
            className="text-xl sm:text-2xl font-bold text-black"
            style={{ fontFamily: "'Space Grotesk', sans-serif" }}
          >
            Staff Account Activation
          </h1>
          <p className="text-xs sm:text-sm text-[#4B5563]">
            Verify your invited identity and create your personal password.
          </p>
        </div>

        {!tokenValid ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 space-y-3 text-rose-900">
            <div className="flex items-start gap-2 font-semibold text-sm">
              <XCircle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
              <span>Invitation Unavailable</span>
            </div>
            <p className="text-xs leading-relaxed">
              {tokenError ||
                "This invitation link is invalid, expired, revoked, or has already been used."}
            </p>
            <div className="pt-1 flex items-center justify-between gap-2 text-xs font-semibold">
              <Link href="/staff/login" className="text-[#47701E] hover:underline">
                Staff Sign In
              </Link>
              <span className="text-[#6B7280] font-normal">
                Contact a Super Admin for a new invite
              </span>
            </div>
          </div>
        ) : activated ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 space-y-4 text-emerald-950">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <CheckCircle2 className="w-5 h-5 text-[#47701E]" />
              <span>Account Activated Successfully</span>
            </div>
            <p className="text-xs sm:text-sm leading-relaxed">
              Your Pet-Feb staff account (<strong>{email}</strong>) is now active with your assigned roles and permissions.
            </p>
            <Link
              href="/staff/login?activated=1"
              className="w-full min-h-[42px] inline-flex items-center justify-center rounded-xl bg-[#47701E] hover:bg-[#3B5E18] text-white text-sm font-semibold px-4 py-2 transition"
            >
              Proceed to Staff Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={handleActivate} className="space-y-4">
            <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 text-xs space-y-1.5 text-[#333333]">
              <div>
                <span className="text-[#6B7280]">Staff Member:</span>{" "}
                <strong className="text-black">{fullName}</strong>
              </div>
              <div>
                <span className="text-[#6B7280]">Email:</span>{" "}
                <strong className="text-black">{email}</strong>
              </div>
              {department && (
                <div>
                  <span className="text-[#6B7280]">Department:</span>{" "}
                  <strong className="text-black">{department}</strong>
                </div>
              )}
              {roleNames.length > 0 && (
                <div>
                  <span className="text-[#6B7280]">Assigned Roles:</span>{" "}
                  <strong className="text-black">{roleNames.join(", ")}</strong>
                </div>
              )}
              {expiresAt && (
                <div className="text-[11px] text-[#6B7280]">
                  Single-use link expires:{" "}
                  {new Date(expiresAt).toLocaleString("en-NG", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </div>
              )}
            </div>

            {errorMsg && (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                {errorMsg}
              </div>
            )}

            <label className="flex items-start gap-2.5 text-xs text-[#333333] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={emailVerifiedCheck}
                onChange={(e) => setEmailVerifiedCheck(e.target.checked)}
                className="mt-0.5 accent-[#47701E]"
              />
              <span>
                I confirm that <strong>{email}</strong> is my email address and I am setting my private staff password.
              </span>
            </label>

            <div className="space-y-2">
              <label htmlFor="staff-activate-password" className="block text-[14px] font-semibold text-[#333333]">
                New Staff Password (min 10 characters)
              </label>
              <input
                id="staff-activate-password"
                type="password"
                required
                minLength={10}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 10 characters"
                className="w-full min-h-[48px] rounded-[8px] border border-[#8A8A8A] px-4 py-3 text-[16px] text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#47701E]/25 focus:border-[#47701E]"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="staff-activate-confirm" className="block text-[14px] font-semibold text-[#333333]">
                Confirm Password
              </label>
              <input
                id="staff-activate-confirm"
                type="password"
                required
                minLength={10}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="w-full min-h-[48px] rounded-[8px] border border-[#8A8A8A] px-4 py-3 text-[16px] text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#47701E]/25 focus:border-[#47701E]"
              />
            </div>

            <button
              type="submit"
              disabled={isPending}
              className="no-btn-slide w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-[12px] bg-[#47701E] hover:bg-[#3B5E18] text-white text-[16px] font-heading font-bold px-6 py-3 disabled:opacity-50 cursor-pointer transition"
            >
              {isPending ? <Loader2 className="w-[18px] h-[18px] animate-spin" /> : <KeyRound className="w-[18px] h-[18px]" />}
              <span>{isPending ? "Activating Account…" : "Activate Account"}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
