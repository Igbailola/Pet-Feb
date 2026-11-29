"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X, ShoppingCart, ArrowRight, User } from "lucide-react";
import { useCart } from "@/lib/cart-context";
import { useCustomerSession } from "@/context/CustomerSessionContext";
import { CustomerAvatar } from "@/components/public/CustomerAvatar";

interface NavItem {
  href: string;
  label: string;
}

const PRIMARY_NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Home" },
  { href: "/shop", label: "Shop" },
  { href: "/buy-small", label: "Buy Small" },
  { href: "/projects", label: "Projects" },
  { href: "/training", label: "Training" },
  { href: "/blog", label: "Blog" },
  { href: "/about", label: "About" },
  { href: "/support", label: "Support" },
  { href: "/contact", label: "Contact" },
];

export function Header() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pathname = usePathname();
  const { itemCount, isHydrated } = useCart();
  const navRef = useRef<HTMLDivElement>(null);
  const { customer } = useCustomerSession();

  // Close mobile menu on route change
  const [prevPathname, setPrevPathname] = useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    if (mobileMenuOpen) setMobileMenuOpen(false);
  }

  // Close mobile menu on Escape key
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

  // Route active helper
  const isLinkActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname.startsWith(href);
  };

  const cartAccessibleLabel = isHydrated && itemCount > 0
    ? `Shopping cart, ${itemCount} ${itemCount === 1 ? "item" : "items"}`
    : "Shopping cart, empty";

  return (
    <header className="sticky top-0 z-40 bg-white rounded-bl-[24px] rounded-br-[24px] shadow-[0px_2px_22px_0px_rgba(45,45,45,0.08)] border-b border-gray-100">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-5 lg:px-6">
        <div className="flex items-center justify-between min-h-[78px] sm:min-h-[88px] py-2.5 sm:py-3 gap-2 lg:gap-3">
          {/* ── Brand Logo ── */}
          <Link
            href="/"
            className="w-[48px] h-[48px] sm:w-[58px] sm:h-[58px] rounded-[13px] border border-[#D6E7C4] p-1.5 sm:p-2 flex items-center justify-center bg-white shrink-0 hover:border-[#7BB042] transition-colors shadow-2xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7BB042] focus-visible:ring-offset-2"
            aria-label="Pet-Feb Home"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/api/logo"
              alt="Pet-Feb Logo"
              className="max-h-full max-w-full object-contain"
            />
          </Link>

          {/* ── Desktop Primary Navigation (9 Clean Links) ── */}
          <nav
            ref={navRef}
            className="hidden xl:flex items-center gap-4 2xl:gap-6 px-2"
            aria-label="Main Navigation"
          >
            {PRIMARY_NAV_ITEMS.map((item) => {
              const active = isLinkActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`py-2 px-1 text-[14px] transition-colors whitespace-nowrap rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#47701E] focus-visible:ring-offset-2 ${
                    active
                      ? "text-[#47701E] font-bold"
                      : "text-[#333333] font-medium hover:text-[#47701E]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* ── Desktop Nav for Large Screens (1024px – 1279px) Compact view ── */}
          <nav
            className="hidden lg:flex xl:hidden items-center gap-3 px-1 text-[13px]"
            aria-label="Main Navigation Tablet"
          >
            {PRIMARY_NAV_ITEMS.map((item) => {
              const active = isLinkActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`py-1.5 px-1 whitespace-nowrap transition-colors rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#47701E] focus-visible:ring-offset-2 ${
                    active
                      ? "text-[#47701E] font-bold"
                      : "text-[#333333] font-medium hover:text-[#47701E]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* ── Right Action Area (Desktop ≥ 1024px) ── */}
          <div className="hidden lg:flex items-center gap-4 shrink-0">
            {/* When signed in: show avatar linked to account. When signed out: nothing here. */}
            {customer ? (
              <Link
                href="/account"
                aria-label={`${customer.fullName || "Customer"} — account & profile`}
                title="Your account"
                className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7BB042] rounded-full"
              >
                <CustomerAvatar customer={customer} size="md" />
              </Link>
            ) : null}

            {/* Standalone Accessible Circular Cart Control */}
            <Link
              href="/cart"
              className="w-11 h-11 xl:w-12 xl:h-12 rounded-full bg-[#F5B82E] hover:bg-black hover:text-white hover:shadow-md hover:scale-105 active:scale-95 transition-all duration-200 flex items-center justify-center text-black shadow-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2 shrink-0 group cursor-pointer"
              aria-label={cartAccessibleLabel}
              title="Shopping Cart"
            >
              <span className="relative inline-flex items-center justify-center text-current">
                <ShoppingCart className="w-5 h-5 text-current group-hover:text-white transition-colors duration-200 group-hover:scale-110" />
                {isHydrated && itemCount > 0 && (
                  <span
                    className="absolute -top-1.5 -right-2 bg-[#7BB042] text-white text-[10px] font-bold min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center shadow-xs border border-white pointer-events-none z-10 leading-none"
                    aria-hidden="true"
                  >
                    {itemCount > 99 ? "99+" : itemCount}
                  </span>
                )}
              </span>
            </Link>

            {/* Primary CTA: "Get Started" for unauthenticated visitors only */}
            {!customer ? (
              <Link
                href="/account?mode=register"
                className="min-w-[136px] xl:min-w-[148px] h-[46px] xl:h-[48px] px-5 inline-flex items-center justify-center rounded-[12px] bg-[#47701E] text-white font-heading font-bold text-xs xl:text-sm hover:bg-[#3B5E18] active:bg-[#2F4B13] transition-colors shadow-xs shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#47701E] focus-visible:ring-offset-2"
              >
                Get Started
              </Link>
            ) : null}
          </div>

          {/* ── Mobile and Tablet Controls (<1024px) ── */}
          <div className="flex lg:hidden items-center gap-3">
            {/* Mobile: avatar for signed-in customers; nothing for guests */}
            {customer ? (
              <Link
                href="/account"
                aria-label={`${customer.fullName || "Customer"} — account & profile`}
                className="focus:outline-none shrink-0"
              >
                <CustomerAvatar customer={customer} size="sm" />
              </Link>
            ) : null}

            {/* Mobile Standalone Circular Cart Shortcut */}
            <Link
              href="/cart"
              className="w-10 h-10 rounded-full bg-[#F5B82E] hover:bg-black hover:text-white hover:shadow-md hover:scale-105 active:scale-95 transition-all duration-200 flex items-center justify-center text-black shadow-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2 shrink-0 cursor-pointer group"
              aria-label={cartAccessibleLabel}
              title="Shopping Cart"
            >
              <span className="relative inline-flex items-center justify-center text-current">
                <ShoppingCart className="w-4 h-4 text-current group-hover:text-white transition-colors duration-200" />
                {isHydrated && itemCount > 0 && (
                  <span
                    className="absolute -top-1.5 -right-2 bg-[#7BB042] text-white text-[9px] font-bold min-w-3.5 h-3.5 px-0.5 rounded-full flex items-center justify-center shadow-xs border border-white pointer-events-none z-10 leading-none"
                    aria-hidden="true"
                  >
                    {itemCount > 99 ? "99+" : itemCount}
                  </span>
                )}
              </span>
            </Link>

            {/* Mobile Menu Toggle */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 rounded-xl text-gray-700 hover:bg-gray-100 focus:outline-none transition cursor-pointer"
              aria-expanded={mobileMenuOpen}
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-6 h-6 text-gray-900" /> : <Menu className="w-6 h-6 text-gray-900" />}
            </button>
          </div>
        </div>
      </div>

      {/* ── Mobile & Tablet Drawer ── */}
      {mobileMenuOpen && (
        <div className="menu-panel-in lg:hidden border-t border-gray-100 bg-white rounded-b-[24px] shadow-xl max-h-[calc(100dvh-84px)] overflow-y-auto overscroll-contain">
          <div className="px-4 sm:px-6 pt-3 pb-6 space-y-4">
            {/* Primary navigation list */}
            <nav className="flex flex-col gap-1.5" aria-label="Mobile Navigation">
              {PRIMARY_NAV_ITEMS.map((item) => {
                const active = isLinkActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center justify-between min-h-[46px] px-4 rounded-[12px] text-sm sm:text-base font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#47701E] ${
                      active
                        ? "text-[#1F3A0B] font-bold bg-[#E8F3DA] border border-[#C3E49E]/70"
                        : "text-gray-800 hover:bg-gray-50 border border-transparent"
                    }`}
                  >
                    <span>{item.label}</span>
                    {active && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[#7BB042]" aria-hidden="true" />
                    )}
                  </Link>
                );
              })}
            </nav>

            {/* Mobile CTA area */}
            <div className="pt-2 border-t border-gray-100 space-y-2">
              {customer ? (
                /* Signed-in: link to account profile */
                <Link
                  href="/account"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] rounded-[12px] bg-[#F2F7EC] border border-[#D6E7C4] text-[#3F6B1A] font-heading font-bold text-sm sm:text-base hover:bg-[#E8F3DA] transition text-center"
                >
                  <User className="w-4 h-4" aria-hidden="true" />
                  <span>My Account</span>
                </Link>
              ) : (
                /* Unauthenticated: Get Started */
                <Link
                  href="/account?mode=register"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full inline-flex items-center justify-center gap-2 min-h-[50px] rounded-[12px] bg-[#47701E] text-white font-heading font-bold text-sm sm:text-base hover:bg-[#3B5E18] active:bg-[#2F4B13] transition shadow-xs text-center"
                >
                  <span>Get Started</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
