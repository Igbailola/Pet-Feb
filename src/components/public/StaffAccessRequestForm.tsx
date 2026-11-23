"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, ShieldAlert, Send, Loader2 } from "lucide-react";
import { submitStaffAccessRequestAction } from "@/app/actions/staff-onboarding";

const DEPARTMENTS = [
  "Executive",
  "Operations",
  "Compliance & KYC",
  "Content & Editorial",
  "Commerce & Inventory",
  "Marketing & Growth",
  "Solar Academy",
  "Customer Support",
  "Installations & Field Engineering",
];

export function StaffAccessRequestForm() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [department, setDepartment] = useState(DEPARTMENTS[1]);
  const [requestedResponsibilities, setRequestedResponsibilities] = useState("");
  const [message, setMessage] = useState("");
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    startTransition(async () => {
      const res = await submitStaffAccessRequestAction({
        fullName,
        email,
        phone,
        department,
        requestedResponsibilities,
        message,
      });
      if (res.error) {
        setErrorMsg(res.error);
        return;
      }
      setSubmittedMessage(
        res.message || "Access request submitted for Super Admin approval."
      );
    });
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8F8F8] px-4 py-10">
      <div className="w-full max-w-lg space-y-4">
        <div className="flex items-center justify-between">
          <Link
            href="/staff/login"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#4B5563] hover:text-black transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Staff Sign In</span>
          </Link>
          <Link
            href="/"
            className="text-xs font-medium text-[#6B7280] hover:text-black transition"
          >
            Public Website
          </Link>
        </div>

        <div className="bg-white rounded-2xl border border-[#E5E7EB] shadow-sm p-6 sm:p-8 space-y-6">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#47701E]">
              Pet-Feb Staff Onboarding
            </p>
            <h1
              className="text-2xl font-bold text-black"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              Request Staff Portal Access
            </h1>
            <p className="text-xs sm:text-sm text-[#4B5563] leading-relaxed">
              Submit your details and intended role. Requests are reviewed individually by a Pet-Feb Super Admin.
            </p>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 flex items-start gap-2.5 text-xs text-amber-950">
            <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              Submitting this form does <strong>not</strong> create an administrator account or grant any permissions automatically. If approved, a single-use invitation link will be sent to your work email.
            </span>
          </div>

          {submittedMessage ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 space-y-3 text-emerald-950">
              <div className="flex items-center gap-2 font-semibold text-sm">
                <CheckCircle2 className="w-5 h-5 text-[#47701E]" />
                <span>Access Request Recorded (Pending Super Admin Approval)</span>
              </div>
              <p className="text-xs sm:text-sm leading-relaxed">{submittedMessage}</p>
              <Link
                href="/staff/login"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#47701E] hover:underline"
              >
                Return to Staff Portal Sign In
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {errorMsg && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                  {errorMsg}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#333333] mb-1.5">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Chinedu Okafor"
                    className="w-full min-h-[42px] rounded-xl border border-[#D1D5DB] px-3.5 py-2 text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#47701E]/25 focus:border-[#47701E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#333333] mb-1.5">
                    Work Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@petfeb.com"
                    className="w-full min-h-[42px] rounded-xl border border-[#D1D5DB] px-3.5 py-2 text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#47701E]/25 focus:border-[#47701E]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#333333] mb-1.5">
                    Phone Number (Optional)
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+234 800 000 0000"
                    className="w-full min-h-[42px] rounded-xl border border-[#D1D5DB] px-3.5 py-2 text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#47701E]/25 focus:border-[#47701E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#333333] mb-1.5">
                    Intended Department *
                  </label>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#47701E]/25 focus:border-[#47701E]"
                  >
                    {DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#333333] mb-1.5">
                  Expected Role &amp; Responsibilities *
                </label>
                <input
                  type="text"
                  required
                  value={requestedResponsibilities}
                  onChange={(e) => setRequestedResponsibilities(e.target.value)}
                  placeholder="e.g. Verification Officer reviewing Buy Small KYC submissions"
                  className="w-full min-h-[42px] rounded-xl border border-[#D1D5DB] px-3.5 py-2 text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#47701E]/25 focus:border-[#47701E]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#333333] mb-1.5">
                  Justification / Manager Note (Optional)
                </label>
                <textarea
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Provide any context for the Super Admin reviewing your request…"
                  className="w-full rounded-xl border border-[#D1D5DB] px-3.5 py-2.5 text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#47701E]/25 focus:border-[#47701E]"
                />
              </div>

              <button
                type="submit"
                disabled={isPending}
                className="no-btn-slide w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#47701E] hover:bg-[#3B5E18] text-white font-semibold text-sm px-4 py-2.5 disabled:opacity-50 cursor-pointer transition"
              >
                {isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span>{isPending ? "Submitting Request…" : "Submit Access Request"}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
