"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowLeft, Laptop, LogOut, Tablet } from "lucide-react";
import { logoutAction } from "@/app/actions/auth";
import {
  ADMIN_MOBILE_MIN_WIDTH_PX,
  ADMIN_MOBILE_RESTRICTED_MESSAGE,
} from "@/lib/admin-device";

const MOBILE_MEDIA_QUERY = `(max-width: ${ADMIN_MOBILE_MIN_WIDTH_PX - 1}px)`;

function subscribeViewport(callback: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mql = window.matchMedia(MOBILE_MEDIA_QUERY);
  mql.addEventListener("change", callback);
  window.addEventListener("resize", callback);
  return () => {
    mql.removeEventListener("change", callback);
    window.removeEventListener("resize", callback);
  };
}

function getClientIsMobileViewport(): boolean {
  if (typeof window === "undefined") return false;
  if (typeof window.matchMedia === "function") {
    return window.matchMedia(MOBILE_MEDIA_QUERY).matches;
  }
  return window.innerWidth < ADMIN_MOBILE_MIN_WIDTH_PX;
}

export function AdminMobileRestricted({
  showSignOut = false,
}: {
  showSignOut?: boolean;
}) {
  return (
    <div className="min-h-screen bg-[#F8F8F8] text-[#333333] flex flex-col justify-between px-5 py-8">
      <div className="w-full max-w-md mx-auto pt-2 flex items-center justify-between">
        <Link
          href="/"
          className="no-btn-slide inline-flex items-center gap-2 focus:outline-none focus:ring-2 focus:ring-black rounded-lg p-1"
          aria-label="Pet-Feb Solar Home"
        >
          <div className="w-9 h-9 rounded-lg bg-white border border-[#D9D9D9] p-1 flex items-center justify-center shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/api/logo"
              alt="Pet-Feb Solar"
              className="max-h-full max-w-full object-contain"
            />
          </div>
          <span
            className="text-base font-bold text-black tracking-tight"
            style={{ fontFamily: "'Space Grotesk', sans-serif" }}
          >
            Pet-Feb Solar
          </span>
        </Link>

        {showSignOut && (
          <form action={logoutAction}>
            <button
              type="submit"
              className="no-btn-slide inline-flex items-center gap-1.5 text-xs font-semibold text-[#5C5C5C] hover:text-black bg-white border border-[#D9D9D9] rounded-lg px-3 py-2 min-h-[40px] transition cursor-pointer"
            >
              <LogOut size={14} />
              <span>Sign out</span>
            </button>
          </form>
        )}
      </div>

      <main className="w-full max-w-md mx-auto my-auto py-8">
        <div className="bg-white border border-[#D9D9D9] rounded-xl overflow-hidden">
          <div className="h-1.5 bg-[#7BB042]" aria-hidden="true" />
          <div className="p-6 space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#F4F9EC] border border-[#D2E8B5] text-[#2F5212] text-xs font-medium">
              <Laptop size={14} aria-hidden="true" />
              <Tablet size={14} aria-hidden="true" />
              <span>Desktop &amp; Tablet Workspace</span>
            </div>

            <div className="space-y-2.5">
              <h1
                className="text-xl font-bold text-black tracking-tight leading-snug"
                style={{ fontFamily: "'Space Grotesk', sans-serif" }}
              >
                Admin Portal Unavailable on Mobile
              </h1>
              <p className="text-sm text-[#333333] leading-relaxed">
                {ADMIN_MOBILE_RESTRICTED_MESSAGE}
              </p>
            </div>

            <div className="pt-2 border-t border-[#F2F2F2]">
              <Link
                href="/"
                className="no-btn-slide w-full min-h-[44px] inline-flex items-center justify-center gap-2 bg-[#47701E] hover:bg-[#3B5E18] active:bg-[#2F4B13] text-white text-sm font-semibold rounded-lg px-4 py-2.5 transition focus:outline-none focus:ring-2 focus:ring-black focus:ring-offset-2"
                style={{ fontFamily: "'Space Grotesk', sans-serif" }}
              >
                <ArrowLeft size={16} aria-hidden="true" />
                <span>Return to Public Website</span>
              </Link>
            </div>
          </div>
        </div>
      </main>

      <footer className="w-full max-w-md mx-auto text-center">
        <p className="text-xs text-[#5C5C5C]">
          Supported admin display width: 768px and above (tablet or computer).
        </p>
      </footer>
    </div>
  );
}

export function AdminDeviceGuard({
  serverIsMobile = false,
  showSignOut = false,
  children,
}: {
  serverIsMobile?: boolean;
  showSignOut?: boolean;
  children: React.ReactNode;
}) {
  const isMobileViewport = useSyncExternalStore(
    subscribeViewport,
    getClientIsMobileViewport,
    () => serverIsMobile
  );

  if (serverIsMobile || isMobileViewport) {
    return <AdminMobileRestricted showSignOut={showSignOut} />;
  }

  return <>{children}</>;
}
