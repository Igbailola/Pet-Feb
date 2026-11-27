"use client";

import { useState, useRef, useEffect, useTransition, useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import type { SessionUser } from "@/lib/session";
import { hasAnyPermission, SECTION_LABELS } from "@/lib/rbac";
import { searchAdmin, type SearchResultItem } from "@/app/actions/search";
import { logoutAction, changePasswordAction } from "@/app/actions/auth";
import { useToast } from "./toast";
import type { AttentionTask } from "@/lib/attention-queue";
import {
  Search,
  KeyRound,
  LogOut,
  X,
  Package,
  FileText,
  MessageSquareQuote,
  Loader2,
  ChevronDown,
  Bell,
  ArrowRight,
  ChevronRight,
  RotateCcw,
  Menu,
  Home,
} from "lucide-react";
import {
  dismissNotification,
  dismissAllNotifications,
  restoreAllNotifications,
  subscribeToNotificationChanges,
} from "@/lib/notifications-client";

const getDismissedSnapshot = () => {
  try {
    return localStorage.getItem("petfeb_dismissed_notifications") ?? "[]";
  } catch {
    return "[]";
  }
};

interface AdminHeaderProps {
  user: SessionUser;
  attentionTasks?: AttentionTask[];
  onOpenMobileSidebar: () => void;
}

type RouteMeta = {
  title: string;
  breadcrumbs: { label: string; href?: string }[];
};

function getRouteMeta(pathname: string): RouteMeta {
  if (pathname === "/admin") {
    return {
      title: "Dashboard",
      breadcrumbs: [{ label: "Dashboard" }],
    };
  }
  if (pathname.startsWith("/admin/transactions")) {
    return {
      title: "Transaction Overview",
      breadcrumbs: [{ label: "Overview", href: "/admin" }, { label: "Transaction Overview" }],
    };
  }
  if (pathname.startsWith("/admin/staff")) {
    return {
      title: "Staff Management",
      breadcrumbs: [{ label: "Overview", href: "/admin" }, { label: "Staff Management" }],
    };
  }
  if (pathname.startsWith("/admin/notifications")) {
    return {
      title: "Notifications",
      breadcrumbs: [{ label: "Overview", href: "/admin" }, { label: "Notifications" }],
    };
  }
  if (pathname.startsWith("/admin/inventory")) {
    return {
      title: "Inventory",
      breadcrumbs: [{ label: "Commerce & Catalogue" }, { label: "Inventory" }],
    };
  }
  if (pathname.startsWith("/admin/products")) {
    if (pathname === "/admin/products/new") {
      return {
        title: "New Product",
        breadcrumbs: [
          { label: "Products & Accessories", href: "/admin/products" },
          { label: "New Product" },
        ],
      };
    }
    if (pathname !== "/admin/products") {
      return {
        title: "Edit Product",
        breadcrumbs: [
          { label: "Products & Accessories", href: "/admin/products" },
          { label: "Edit Product" },
        ],
      };
    }
    return {
      title: "Products & Accessories",
      breadcrumbs: [{ label: "Commerce" }, { label: "Products & Accessories" }],
    };
  }
  if (pathname.startsWith("/admin/verifications")) {
    if (pathname !== "/admin/verifications") {
      return {
        title: "Submission Detail",
        breadcrumbs: [
          { label: "Verifications", href: "/admin/verifications" },
          { label: "Submission Detail" },
        ],
      };
    }
    return {
      title: "Verifications",
      breadcrumbs: [{ label: "Customers & Operations" }, { label: "Verifications" }],
    };
  }
  if (pathname.startsWith("/admin/buy-small")) {
    if (pathname === "/admin/buy-small/applications") {
      return {
        title: "Buy Small Applications",
        breadcrumbs: [
          { label: "Buy Small", href: "/admin/buy-small" },
          { label: "Applications" },
        ],
      };
    }
    if (pathname.startsWith("/admin/buy-small/customers/")) {
      return {
        title: "Buy Small Customer Profile",
        breadcrumbs: [
          { label: "Buy Small", href: "/admin/buy-small" },
          { label: "Active Customers", href: "/admin/buy-small/customers" },
          { label: "Customer Profile" },
        ],
      };
    }
    if (pathname === "/admin/buy-small/customers") {
      return {
        title: "Active Buy Small Customers",
        breadcrumbs: [
          { label: "Buy Small", href: "/admin/buy-small" },
          { label: "Active Customers" },
        ],
      };
    }
    if (pathname === "/admin/buy-small/repaying") {
      return {
        title: "Customers Still Repaying",
        breadcrumbs: [
          { label: "Buy Small", href: "/admin/buy-small" },
          { label: "Still Repaying" },
        ],
      };
    }
    if (pathname === "/admin/buy-small/upcoming") {
      return {
        title: "Upcoming Payments",
        breadcrumbs: [
          { label: "Buy Small", href: "/admin/buy-small" },
          { label: "Upcoming Payments" },
        ],
      };
    }
    if (pathname === "/admin/buy-small/completed") {
      return {
        title: "Completed Plans",
        breadcrumbs: [
          { label: "Buy Small", href: "/admin/buy-small" },
          { label: "Completed Plans" },
        ],
      };
    }
    return {
      title: "Buy Small Overview",
      breadcrumbs: [{ label: "Customers & Operations" }, { label: "Buy Small" }],
    };
  }
  if (pathname.startsWith("/admin/blog")) {
    if (pathname === "/admin/blog/new") {
      return {
        title: "New Journal Post",
        breadcrumbs: [
          { label: "Journal", href: "/admin/blog" },
          { label: "New Post" },
        ],
      };
    }
    if (pathname !== "/admin/blog") {
      return {
        title: "Edit Journal Post",
        breadcrumbs: [
          { label: "Journal", href: "/admin/blog" },
          { label: "Edit Post" },
        ],
      };
    }
    return {
      title: "Journal",
      breadcrumbs: [{ label: "Content" }, { label: "Journal" }],
    };
  }
  if (pathname.startsWith("/admin/testimonials")) {
    if (pathname === "/admin/testimonials/new") {
      return {
        title: "New Testimonial",
        breadcrumbs: [
          { label: "Testimonials", href: "/admin/testimonials" },
          { label: "New Testimonial" },
        ],
      };
    }
    if (pathname !== "/admin/testimonials") {
      return {
        title: "Edit Testimonial",
        breadcrumbs: [
          { label: "Testimonials", href: "/admin/testimonials" },
          { label: "Edit Testimonial" },
        ],
      };
    }
    return {
      title: "Testimonials",
      breadcrumbs: [{ label: "Content" }, { label: "Testimonials" }],
    };
  }
  if (pathname.startsWith("/admin/banners")) {
    return {
      title: "Banners & Promotions",
      breadcrumbs: [{ label: "Content" }, { label: "Banners & Promotions" }],
    };
  }
  if (pathname.startsWith("/admin/cms")) {
    return {
      title: "Website Content",
      breadcrumbs: [{ label: "Content" }, { label: "Website Content" }],
    };
  }
  if (pathname.startsWith("/admin/other-updates")) {
    return {
      title: "Projects & Training",
      breadcrumbs: [{ label: "Content" }, { label: "Projects & Training" }],
    };
  }
  if (pathname.startsWith("/admin/team")) {
    if (pathname === "/admin/team/roles") {
      return {
        title: "Roles & Permissions",
        breadcrumbs: [
          { label: "Team & Permissions", href: "/admin/team" },
          { label: "Roles & Permissions" },
        ],
      };
    }
    if (pathname === "/admin/team/staff") {
      return {
        title: "All Staff",
        breadcrumbs: [
          { label: "Team & Permissions", href: "/admin/team" },
          { label: "All Staff" },
        ],
      };
    }
    if (pathname.startsWith("/admin/team/staff/")) {
      return {
        title: "Staff Profile",
        breadcrumbs: [
          { label: "Team & Permissions", href: "/admin/team" },
          { label: "All Staff", href: "/admin/team/staff" },
          { label: "Staff Profile" },
        ],
      };
    }
    return {
      title: "Team Overview",
      breadcrumbs: [{ label: "Team & Permissions" }, { label: "Team Overview" }],
    };
  }
  if (pathname.startsWith("/admin/activity")) {
    return {
      title: "Staff Activity & Audit Logs",
      breadcrumbs: [{ label: "Team & Permissions", href: "/admin/team" }, { label: "Staff Activity" }],
    };
  }
  return {
    title: "Dashboard",
    breadcrumbs: [{ label: "Dashboard", href: "/admin" }],
  };
}

export function AdminHeader({
  user,
  attentionTasks = [],
  onOpenMobileSidebar,
}: AdminHeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { showToast } = useToast();
  const [attentionDropdownOpen, setAttentionDropdownOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const bellRef = useRef<HTMLDivElement>(null);

  const dismissedRaw = useSyncExternalStore(
    subscribeToNotificationChanges,
    getDismissedSnapshot,
    () => "[]"
  );

  const dismissedIds = useMemo<string[]>(() => {
    try {
      const parsed = JSON.parse(dismissedRaw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [dismissedRaw]);

  const visibleTasks = attentionTasks.filter((t) => !dismissedIds.includes(t.id));
  const effectiveCount = visibleTasks.length;

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) {
        setAttentionDropdownOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setAttentionDropdownOpen(false);
        setMobileSearchOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const routeMeta = getRouteMeta(pathname);
  const hasNotificationsSource =
    user.isSuperAdmin || user.sections.length > 0 || user.permissions.length > 0;
  const hasSearchAccess =
    user.isSuperAdmin ||
    user.sections.some((s) => ["products", "blog", "testimonials"].includes(s)) ||
    hasAnyPermission(
      user.permissions,
      ["products.view", "blog.view", "testimonials.view"],
      user.isSuperAdmin
    );

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-[#E5E7EB]">
      <div className="h-16 flex items-center justify-between gap-3 px-6 lg:px-8">
        {/* Left: Tablet drawer toggle + single-line breadcrumb trail */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            className="no-btn-slide lg:hidden w-10 h-10 inline-flex items-center justify-center rounded-lg hover:bg-[#F2F2F2] text-[#333333] focus:outline-none focus:ring-2 focus:ring-black transition cursor-pointer shrink-0"
            aria-label="Open full navigation menu"
            title="Open navigation drawer"
          >
            <Menu size={19} />
          </button>

          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 text-xs text-[#6B7280] min-w-0"
          >
            <Link
              href="/admin"
              className="p-1 rounded-md text-[#6B7280] hover:text-black hover:bg-[#F3F4F6] transition shrink-0"
              aria-label="Dashboard home"
            >
              <Home size={14} />
            </Link>
            {routeMeta.breadcrumbs.map((b, i) => {
              const isLast = i === routeMeta.breadcrumbs.length - 1;
              return (
                <span
                  key={`${b.label}-${i}`}
                  className={`items-center gap-1.5 min-w-0 ${
                    isLast ? "flex" : "hidden xl:flex"
                  }`}
                >
                  <ChevronRight size={13} className="text-[#D1D5DB] shrink-0" />
                  {b.href && !isLast ? (
                    <Link
                      href={b.href}
                      className="hover:text-black transition truncate"
                    >
                      {b.label}
                    </Link>
                  ) : isLast ? (
                    <span
                      aria-current="page"
                      className="font-medium text-[#1F3A0B] bg-[#E8F3DA] px-2.5 py-0.5 rounded-md truncate max-w-[180px] sm:max-w-[240px]"
                    >
                      {b.label}
                    </span>
                  ) : (
                    <span className="truncate">{b.label}</span>
                  )}
                </span>
              );
            })}
          </nav>
        </div>

        {/* Right: Scoped Search, Mobile Search Toggle, Real Attention Bell, Staff Account Menu */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <div className="hidden md:block w-44 lg:w-56 xl:w-72">
            <HeaderSearch user={user} />
          </div>

          {hasSearchAccess && (
            <button
              type="button"
              onClick={() => {
                setAttentionDropdownOpen(false);
                setMobileSearchOpen((prev) => !prev);
              }}
              aria-expanded={mobileSearchOpen}
              aria-label={mobileSearchOpen ? "Close search" : "Open search"}
              className="no-btn-slide md:hidden p-2 rounded-xl hover:bg-[#F3F4F6] text-[#333333] hover:text-black transition cursor-pointer shrink-0"
            >
              {mobileSearchOpen ? <X size={18} /> : <Search size={18} />}
            </button>
          )}

          {/* Attention Notification Bell (only rendered when staff holds sections with real DB sources) */}
          {hasNotificationsSource && (
            <div ref={bellRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setMobileSearchOpen(false);
                  setAttentionDropdownOpen((prev) => !prev);
                }}
                aria-expanded={attentionDropdownOpen}
                className="no-btn-slide relative p-2 rounded-xl hover:bg-[#F3F4F6] text-[#333333] hover:text-black transition cursor-pointer"
                aria-label={`Attention queue (${effectiveCount} tasks)`}
                title={`${effectiveCount} items needing attention`}
              >
                <Bell size={18} />
                {effectiveCount > 0 && (
                  <span className="absolute top-0.5 right-0.5 flex items-center justify-center min-w-[17px] h-[17px] px-1 rounded-full bg-[#F5B82E] text-black text-[10px] font-bold">
                    {effectiveCount > 99 ? "99+" : effectiveCount}
                  </span>
                )}
              </button>

              {attentionDropdownOpen && (
                <div className="fixed inset-x-3 top-[4.25rem] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96 bg-white rounded-xl border border-[#E5E7EB] shadow-xl p-4 z-50">
                <div className="flex items-center justify-between pb-3 border-b border-[#F3F4F6] mb-3">
                  <div className="flex items-center gap-2">
                    <Bell size={16} className="text-[#92400E]" />
                    <h3
                      className="text-sm font-bold text-black"
                      style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                    >
                      Attention Queue
                    </h3>
                  </div>
                  <div className="flex items-center gap-2">
                    {visibleTasks.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          dismissAllNotifications(visibleTasks.map((t) => t.id));
                          showToast("All visible notifications cleared");
                        }}
                        className="no-btn-slide text-[11px] font-semibold text-[#B3261E] hover:bg-[#FCE8E6] px-2 py-0.5 rounded-md transition cursor-pointer"
                        title="Clear all visible notifications"
                      >
                        Clear all
                      </button>
                    )}
                    <span className="text-[11px] font-bold bg-[#FEF3C7] text-[#92400E] px-2 py-0.5 rounded-full">
                      {effectiveCount} {effectiveCount === 1 ? "task" : "tasks"}
                    </span>
                  </div>
                </div>

                {visibleTasks.length === 0 ? (
                  <div className="py-6 text-center text-xs text-[#6B7280] space-y-2">
                    <p>
                      {dismissedIds.length > 0
                        ? "All notifications have been cleared."
                        : "No items require immediate attention."}
                    </p>
                    {dismissedIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          restoreAllNotifications();
                          showToast("Cleared notifications restored");
                        }}
                        className="no-btn-slide inline-flex items-center gap-1 text-[11px] font-bold text-[#1F3A0B] hover:underline cursor-pointer"
                      >
                        <RotateCcw size={12} />
                        Restore cleared ({dismissedIds.length})
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="max-h-80 overflow-y-auto space-y-2.5 pr-1">
                    {visibleTasks.map((task) => (
                      <div
                        key={task.id}
                        className="p-3 rounded-xl border border-[#F3F4F6] bg-[#FAFAFA] hover:bg-[#F4F9EC] hover:border-[#7BB042] transition relative"
                      >
                        <div className="flex items-start justify-between gap-2 mb-1">
                          <p className="text-xs font-bold text-black truncate pr-2">
                            {task.title}
                          </p>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[10px] font-semibold bg-white border border-[#E5E7EB] text-[#333333] px-1.5 py-0.5 rounded">
                              {task.tag}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                dismissNotification(task.id);
                                showToast("Notification cleared");
                              }}
                              className="no-btn-slide p-1 text-[#6B7280] hover:text-[#B3261E] hover:bg-[#FCE8E6] rounded-md transition cursor-pointer"
                              title="Clear notification"
                              aria-label={`Clear notification: ${task.title}`}
                            >
                              <X size={13} />
                            </button>
                          </div>
                        </div>
                        <p className="text-[11px] text-[#6B7280] mb-2 line-clamp-2">
                          {task.description}
                        </p>
                        <div className="flex items-center justify-between pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setAttentionDropdownOpen(false);
                              router.push(task.href);
                            }}
                            className="no-btn-slide inline-flex items-center gap-1 text-[11px] font-bold text-[#1F3A0B] bg-[#E8F3DA] hover:bg-[#D5EAC0] px-2.5 py-1 rounded-lg transition cursor-pointer"
                          >
                            {task.actionLabel} <ArrowRight size={12} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-3 pt-2.5 border-t border-[#F3F4F6] flex justify-between items-center text-[11px]">
                  <Link
                    href="/admin/notifications"
                    onClick={() => setAttentionDropdownOpen(false)}
                    className="font-semibold text-[#1F3A0B] hover:underline flex items-center gap-1"
                  >
                    View all notifications ({effectiveCount}) <ArrowRight size={11} />
                  </Link>
                  <div className="flex items-center gap-2">
                    {dismissedIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          restoreAllNotifications();
                          showToast("Cleared notifications restored");
                        }}
                        className="no-btn-slide text-[#6B7280] hover:text-[#1F3A0B] font-medium flex items-center gap-1 cursor-pointer"
                        title="Restore cleared notifications"
                      >
                        <RotateCcw size={11} />
                        Restore
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setAttentionDropdownOpen(false)}
                      className="no-btn-slide text-[#6B7280] hover:text-black font-medium cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Staff Account Chip & Dropdown */}
        <AccountMenu user={user} />
        </div>
      </div>

      {/* Expandable mobile search bar */}
      {hasSearchAccess && mobileSearchOpen && (
        <div className="md:hidden border-t border-[#F3F4F6] px-4 py-2.5 bg-white">
          <HeaderSearch
            user={user}
            autoFocus
            onNavigate={() => setMobileSearchOpen(false)}
          />
        </div>
      )}
    </header>
  );
}

function HeaderSearch({
  user,
  autoFocus = false,
  onNavigate,
}: {
  user: SessionUser;
  autoFocus?: boolean;
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await searchAdmin(trimmed);
        if (!cancelled) setResults(res);
      } catch (e) {
        console.error("Search failed:", e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") setIsOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const typeIcons = {
    product: <Package size={14} className="text-[#1F3A0B]" />,
    blog: <FileText size={14} className="text-[#333333]" />,
    testimonial: <MessageSquareQuote size={14} className="text-[#92400E]" />,
  };

  const hasAccessToAny =
    user.isSuperAdmin ||
    user.sections.some((s) => ["products", "blog", "testimonials"].includes(s)) ||
    hasAnyPermission(
      user.permissions,
      ["products.view", "blog.view", "testimonials.view"],
      user.isSuperAdmin
    );

  if (!hasAccessToAny) {
    return null;
  }

  return (
    <div ref={searchRef} className="relative w-full">
      <div className="relative">
        <Search
          size={15}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6B7280] pointer-events-none"
        />
        <input
          type="text"
          autoFocus={autoFocus}
          placeholder="Search catalogue & content…"
          aria-label="Search accessible catalogue and content"
          value={query}
          onChange={(e) => {
            const nextQuery = e.target.value;
            setQuery(nextQuery);
            setIsOpen(true);
            if (nextQuery.trim().length < 2) {
              setResults([]);
              setLoading(false);
            } else {
              setLoading(true);
            }
          }}
          onFocus={() => setIsOpen(true)}
          className="w-full pl-9 pr-8 py-1.5 h-9 text-xs sm:text-sm rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] text-[#333333] placeholder-[#9CA3AF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#47701E]/20 focus:border-[#47701E] transition"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setResults([]);
              setLoading(false);
            }}
            aria-label="Clear search"
            className="no-btn-slide absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-[#6B7280] hover:text-black rounded cursor-pointer"
          >
            <X size={13} />
          </button>
        )}
      </div>

      {isOpen && query.trim().length >= 2 && (
        <div className="absolute top-full left-0 right-0 mt-1.5 bg-white rounded-xl border border-[#E5E7EB] shadow-xl overflow-hidden z-50 max-h-96 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center p-6 text-[#6B7280] text-xs">
              <Loader2 size={15} className="animate-spin mr-2" /> Searching…
            </div>
          ) : results.length === 0 ? (
            <div className="p-4 text-center text-xs text-[#6B7280]">
              No items match &ldquo;{query}&rdquo; in your accessible sections.
            </div>
          ) : (
            <div className="p-2 space-y-1">
              {results.map((item) => (
                <button
                  key={`${item.type}-${item.id}`}
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    setQuery("");
                    onNavigate?.();
                    router.push(item.href);
                  }}
                  className="no-btn-slide w-full text-left flex items-center justify-between p-2 rounded-xl hover:bg-[#F4F9EC] transition group cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="p-1.5 rounded-lg bg-[#F3F4F6] group-hover:bg-white transition shrink-0">
                      {typeIcons[item.type]}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-black group-hover:text-[#1F3A0B] truncate">
                        {item.title}
                      </p>
                      {item.subtitle && (
                        <p className="text-[11px] text-[#6B7280] truncate">{item.subtitle}</p>
                      )}
                    </div>
                  </div>
                  <span className="text-[10px] uppercase font-bold text-[#333333] bg-[#F3F4F6] px-1.5 py-0.5 rounded-md ml-2 shrink-0">
                    {item.status}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function AccountMenu({ user }: { user: SessionUser }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const displayName = user.fullName ?? user.email.split("@")[0];
  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <>
      <div ref={menuRef} className="relative">
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          className="no-btn-slide flex items-center gap-2 p-1.5 pl-2 pr-2.5 rounded-xl hover:bg-[#F3F4F6] transition border border-[#E5E7EB] cursor-pointer"
          aria-expanded={menuOpen}
          aria-label="Account menu"
        >
          <div className="w-7 h-7 rounded-full bg-[#47701E] text-white font-semibold text-xs flex items-center justify-center shrink-0">
            {initials || "ST"}
          </div>
          <span
            className="hidden sm:inline-block text-xs font-bold text-black max-w-[130px] truncate"
            style={{ fontFamily: "'Space Grotesk', sans-serif" }}
          >
            {displayName}
          </span>
          <ChevronDown size={14} className="text-[#6B7280]" />
        </button>

        {menuOpen && (
          <div className="absolute right-0 top-full mt-2 w-72 max-w-[calc(100vw-2rem)] bg-white rounded-xl border border-[#E5E7EB] shadow-xl p-4 z-50">
            <div className="pb-3 mb-2 border-b border-[#F3F4F6]">
              <p
                className="text-sm font-bold text-black truncate"
                style={{ fontFamily: "'Space Grotesk', sans-serif" }}
              >
                {user.fullName || "Staff Member"}
              </p>
              <p className="text-xs text-[#6B7280] truncate">{user.email}</p>
            </div>

            <div className="pb-3 mb-2 border-b border-[#F3F4F6]">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#6B7280] mb-1.5">
                {user.isSuperAdmin
                  ? "Super Admin · Full Governance"
                  : user.roleNames && user.roleNames.length > 0
                  ? `Assigned Roles (${user.roleNames.length})`
                  : `Sections held (${user.sections.length})`}
              </p>
              {user.roleNames && user.roleNames.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {user.roleNames.map((r) => (
                    <span
                      key={r}
                      className="inline-flex items-center text-[10px] font-semibold bg-[#E8F3DA] text-[#1F3A0B] px-2 py-0.5 rounded-md"
                    >
                      {r}
                    </span>
                  ))}
                </div>
              ) : user.sections.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {user.sections.map((s) => (
                    <span
                      key={s}
                      className="inline-flex items-center text-[10px] font-semibold bg-[#E8F3DA] text-[#1F3A0B] px-2 py-0.5 rounded-md"
                    >
                      {SECTION_LABELS[s]}
                    </span>
                  ))}
                </div>
              ) : user.permissions.length > 0 ? (
                <span className="text-xs font-semibold text-[#1F3A0B] bg-[#E8F3DA] px-2 py-0.5 rounded-md inline-block">
                  {user.permissions.length} granular permissions
                </span>
              ) : (
                <span className="text-xs font-semibold text-[#B3261E] bg-[#FCE8E6] px-2 py-0.5 rounded-md inline-block">
                  No access assigned
                </span>
              )}
            </div>

            <div className="space-y-1">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setModalOpen(true);
                }}
                className="no-btn-slide w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-semibold text-[#333333] hover:bg-[#F3F4F6] transition text-left cursor-pointer"
              >
                <KeyRound size={15} className="text-[#6B7280]" />
                Change password
              </button>

              <form action={logoutAction}>
                <button
                  type="submit"
                  className="no-btn-slide w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-semibold text-[#B3261E] hover:bg-[#FCE8E6] transition text-left cursor-pointer"
                >
                  <LogOut size={15} />
                  Sign out
                </button>
              </form>
            </div>
          </div>
        )}
      </div>

      {modalOpen && <ChangePasswordModal onClose={() => setModalOpen(false)} />}
    </>
  );
}

function ChangePasswordModal({ onClose }: { onClose: () => void }) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const { showToast } = useToast();

  useEffect(() => {
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      setError("Password must be at least 8 characters");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    setError(null);
    const fd = new FormData();
    fd.append("password", password);
    fd.append("confirm_password", confirmPassword);

    startTransition(async () => {
      const res = await changePasswordAction({}, fd);
      if (res.error) {
        setError(res.error);
      } else {
        showToast("Password updated successfully", "success");
        onClose();
      }
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="change-password-heading"
    >
      <div className="bg-white rounded-2xl border border-[#E5E7EB] shadow-2xl max-w-sm w-full p-6 relative">
        <button
          type="button"
          onClick={onClose}
          className="no-btn-slide absolute top-4 right-4 w-10 h-10 flex items-center justify-center rounded-xl text-[#6B7280] hover:bg-[#F3F4F6] hover:text-black transition cursor-pointer"
          aria-label="Close dialog"
        >
          <X size={18} />
        </button>

        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-[#E8F3DA] flex items-center justify-center text-[#1F3A0B]">
            <KeyRound size={20} />
          </div>
          <div>
            <h3
              id="change-password-heading"
              className="text-base font-bold text-black"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              Change password
            </h3>
            <p className="text-xs text-[#6B7280]">Minimum 8 characters required</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-[#FCE8E6] text-[#B3261E] text-xs font-semibold">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="admin-new-password"
              className="block text-xs font-semibold text-[#333333] mb-1.5"
            >
              New Password
            </label>
            <input
              id="admin-new-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              placeholder="Minimum 8 characters"
              className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#D1D5DB] text-sm text-[#333333] focus:outline-none focus:ring-2 focus:ring-[#7BB042] focus:border-transparent transition"
            />
          </div>

          <div>
            <label
              htmlFor="admin-confirm-password"
              className="block text-xs font-semibold text-[#333333] mb-1.5"
            >
              Confirm New Password
            </label>
            <input
              id="admin-confirm-password"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              minLength={8}
              placeholder="Repeat new password"
              className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-[#D1D5DB] text-sm text-[#333333] focus:outline-none focus:ring-2 focus:ring-[#7BB042] focus:border-transparent transition"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="no-btn-slide px-4 py-2.5 min-h-[44px] text-xs font-semibold text-[#6B7280] hover:bg-[#F3F4F6] rounded-xl transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="no-btn-slide inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] bg-[#47701E] hover:bg-[#3B5E18] text-white text-xs font-semibold rounded-lg disabled:opacity-50 transition cursor-pointer"
            >
              {isPending && <Loader2 size={14} className="animate-spin" />}
              {isPending ? "Updating…" : "Update password"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
