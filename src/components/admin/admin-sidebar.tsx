"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { SessionUser } from "@/lib/session";
import { hasAnyBuySmallPermission, hasAnyPermission, type AdminSection } from "@/lib/rbac";
import { canAccessAnyBannerPlacement } from "@/services/banners/placements";
import { logoutAction } from "@/app/actions/auth";
import {
  LayoutDashboard,
  Bell,
  Activity,
  Package,
  FileText,
  MessageSquareQuote,
  ShieldCheck,
  CreditCard,
  Layers,
  FolderKanban,
  LogOut,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Image as ImageIcon,
  Users,
  UserCog,
  Inbox,
  Shield,
} from "lucide-react";

type NavItem = {
  href: string;
  label: string;
  icon: React.ReactNode;
  badge?: React.ReactNode;
};

type NavGroup = {
  title: string;
  items: NavItem[];
};

interface AdminSidebarProps {
  user: SessionUser;
  effectiveAttentionCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  desktopCollapsed: boolean;
  onToggleDesktopCollapse: () => void;
}

function getRoleSubtitle(user: SessionUser): string {
  if (user.isSuperAdmin) return "Super Admin";
  if (user.roleNames && user.roleNames.length > 0) {
    return user.roleNames.slice(0, 2).join(" · ");
  }
  const sections = user.sections;
  if (sections.length === 6) return "All Sections Staff";
  if (sections.length === 0) {
    if (user.permissions.length > 0) return user.department || "Authorised Staff";
    return "Unassigned Staff";
  }
  if (sections.length === 1) {
    switch (sections[0]) {
      case "products":
        return "Products & Inventory";
      case "verifications":
        return "Verification Officer";
      case "blog":
        return "Journal Editor";
      case "testimonials":
        return "Marketing Staff";
      case "cms":
        return "Content Manager";
      case "other_updates":
        return "Projects & Training";
    }
  }
  const hasProducts = sections.includes("products");
  const hasVerifs = sections.includes("verifications");
  const hasContent = sections.some((s) => s === "cms" || s === "blog" || s === "testimonials");
  if (hasContent && !hasProducts && !hasVerifs) return "Content Manager";
  if (hasProducts && hasVerifs) return "Operations Manager";
  return `${sections.length} Assigned Sections`;
}

export function AdminSidebar({
  user,
  effectiveAttentionCount,
  mobileOpen,
  onCloseMobile,
  desktopCollapsed,
  onToggleDesktopCollapse,
}: AdminSidebarProps) {
  const pathname = usePathname();

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseMobile();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const hasSection = (s: AdminSection) => {
    if (user.isSuperAdmin || user.sections.includes(s)) return true;
    const map: Record<AdminSection, string[]> = {
      products: ["products.view", "products.create", "products.edit", "products.publish", "inventory.view", "inventory.update"],
      blog: ["blog.view", "blog.create", "blog.edit", "blog.publish"],
      testimonials: ["testimonials.view", "testimonials.create", "testimonials.edit", "testimonials.publish"],
      cms: ["cms.view", "cms.edit", "cms.publish"],
      verifications: ["verifications.view", "verifications.review", "verifications.approve", "verifications.reject"],
      other_updates: ["projects.view", "projects.create", "projects.edit", "projects.publish", "training.view", "training.manage"],
    };
    return hasAnyPermission(user.permissions, map[s], user.isSuperAdmin);
  };
  const hasAnySection = user.sections.length > 0 || user.permissions.length > 0 || user.isSuperAdmin;

  const displayName = user.fullName ?? user.email.split("@")[0];
  const roleSubtitle = getRoleSubtitle(user);
  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const isRouteActive = (path: string) => {
    if (path === "/admin" || path === "/admin/team") return pathname === path;
    return pathname === path || pathname.startsWith(`${path}/`);
  };

  const buildGroups = (): NavGroup[] => {
    const overviewItems: NavItem[] = [
      {
        href: "/admin",
        label: "Dashboard",
        icon: <LayoutDashboard size={17} strokeWidth={1.85} />,
      },
      ...(hasAnySection
        ? [
            {
              href: "/admin/notifications",
              label: "Notifications",
              icon: <Bell size={17} strokeWidth={1.85} />,
              badge:
                effectiveAttentionCount > 0 ? (
                  <span
                    className={`text-[11px] font-medium px-1.5 py-0.5 rounded-md min-w-[20px] text-center leading-none ${
                      isRouteActive("/admin/notifications")
                        ? "bg-[#47701E] text-white"
                        : "bg-[#F3F4F6] text-[#4B5563]"
                    }`}
                  >
                    {effectiveAttentionCount > 99 ? "99+" : effectiveAttentionCount}
                  </span>
                ) : null,
            },
          ]
        : []),
    ];

    const commerceItems: NavItem[] = hasSection("products")
      ? [
          {
            href: "/admin/products",
            label: "Products & Accessories",
            icon: <Package size={17} strokeWidth={1.85} />,
          },
        ]
      : [];

    const canAccessBuySmall = hasAnyBuySmallPermission(user.permissions, user.isSuperAdmin);
    const canManageBanners = canAccessAnyBannerPlacement(user);

    const customersItems: NavItem[] = [
      ...(hasSection("verifications")
        ? [
            {
              href: "/admin/verifications",
              label: "Verifications",
              icon: <ShieldCheck size={17} strokeWidth={1.85} />,
            },
          ]
        : []),
      ...(canAccessBuySmall
        ? [
            {
              href: "/admin/buy-small",
              label: "Buy Small",
              icon: <CreditCard size={17} strokeWidth={1.85} />,
            },
          ]
        : []),
    ];

    const contentItems: NavItem[] = [
      ...(hasSection("blog")
        ? [{ href: "/admin/blog", label: "Journal", icon: <FileText size={17} strokeWidth={1.85} /> }]
        : []),
      ...(hasSection("testimonials")
        ? [
            {
              href: "/admin/testimonials",
              label: "Testimonials",
              icon: <MessageSquareQuote size={17} strokeWidth={1.85} />,
            },
          ]
        : []),
      ...(hasSection("cms")
        ? [{ href: "/admin/cms", label: "Website Content", icon: <Layers size={17} strokeWidth={1.85} /> }]
        : []),
      ...(canManageBanners
        ? [
            {
              href: "/admin/banners",
              label: "Banners & Promotions",
              icon: <ImageIcon size={17} strokeWidth={1.85} />,
            },
          ]
        : []),
      ...(hasSection("other_updates")
        ? [
            {
              href: "/admin/other-updates",
              label: "Projects & Training",
              icon: <FolderKanban size={17} strokeWidth={1.85} />,
            },
          ]
        : []),
    ];

    const canTeamOverview = hasAnyPermission(
      user.permissions,
      ["team.view", "team.invite", "team.manage", "team.requests.review", "team.roles.view", "team.roles.manage"],
      user.isSuperAdmin
    );
    const canViewStaff = hasAnyPermission(
      user.permissions,
      ["team.view", "team.invite", "team.manage"],
      user.isSuperAdmin
    );
    const canViewRequests = user.isSuperAdmin;
    const canViewRoles = hasAnyPermission(
      user.permissions,
      ["team.roles.view", "team.roles.manage", "team.view", "team.manage"],
      user.isSuperAdmin
    );
    const canViewActivity =
      hasAnySection ||
      hasAnyPermission(user.permissions, ["activity_logs.view", "activity_logs.view_all"], user.isSuperAdmin);

    const teamAndPermissionsItems: NavItem[] = [
      ...(canTeamOverview
        ? [
            {
              href: "/admin/team",
              label: "Team Overview",
              icon: <Users size={17} strokeWidth={1.85} />,
            },
          ]
        : []),
      ...(canViewStaff
        ? [
            {
              href: "/admin/team/staff",
              label: "All Staff",
              icon: <UserCog size={17} strokeWidth={1.85} />,
            },
          ]
        : []),
      ...(canViewRequests
        ? [
            {
              href: "/admin/team/requests",
              label: "Access Requests",
              icon: <Inbox size={17} strokeWidth={1.85} />,
            },
          ]
        : []),
      ...(canViewRoles
        ? [
            {
              href: "/admin/team/roles",
              label: "Roles & Permissions",
              icon: <Shield size={17} strokeWidth={1.85} />,
            },
          ]
        : []),
      ...(canViewActivity
        ? [
            {
              href: "/admin/activity",
              label: "Staff Activity",
              icon: <Activity size={17} strokeWidth={1.85} />,
            },
          ]
        : []),
    ];

    return [
      { title: "Overview", items: overviewItems },
      { title: "Commerce", items: commerceItems },
      { title: "Customers & Operations", items: customersItems },
      { title: "Content", items: contentItems },
      {
        title:
          canTeamOverview || canViewStaff || canViewRequests || canViewRoles
            ? "Team & Permissions"
            : "Management",
        items: teamAndPermissionsItems,
      },
    ].filter((g) => g.items.length > 0);
  };

  const groups = buildGroups();

  const renderSidebarBody = (collapsed: boolean, isMobileDrawer: boolean) => (
    <div className="flex flex-col h-full bg-white text-[#333333] select-none">
      {/* Brand Header (h-14 aligns flush with top header bar) */}
      <div
        className={`h-14 border-b border-[#E5E7EB] shrink-0 flex items-center ${
          collapsed ? "justify-center px-2" : "justify-between px-4"
        }`}
      >
        <Link
          href="/admin"
          onClick={isMobileDrawer ? onCloseMobile : undefined}
          className="flex items-center gap-2.5 min-w-0 focus:outline-none focus:ring-2 focus:ring-[#47701E] rounded-lg"
          title="Pet-Feb Solar Admin"
        >
          <div className="w-8 h-8 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] p-1 flex items-center justify-center shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/api/logo"
              alt="Pet-Feb Solar"
              className="max-h-full max-w-full object-contain"
            />
          </div>
          {!collapsed && (
            <span
              className="text-[15px] font-bold text-black tracking-tight leading-none truncate"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              Pet-Feb
            </span>
          )}
        </Link>

        {!isMobileDrawer && !collapsed && (
          <button
            type="button"
            onClick={onToggleDesktopCollapse}
            className="no-btn-slide p-1.5 rounded-md text-[#6B7280] hover:bg-[#F3F4F6] hover:text-black transition cursor-pointer shrink-0"
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
          >
            <PanelLeftClose size={16} />
          </button>
        )}

        {isMobileDrawer && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="no-btn-slide p-1.5 rounded-md text-[#6B7280] hover:bg-[#F3F4F6] hover:text-black transition cursor-pointer shrink-0"
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </button>
        )}
      </div>

      {/* Expand control when collapsed */}
      {!isMobileDrawer && collapsed && (
        <div className="px-2 pt-2.5 flex justify-center">
          <button
            type="button"
            onClick={onToggleDesktopCollapse}
            className="no-btn-slide w-9 h-8 flex items-center justify-center rounded-md text-[#6B7280] hover:bg-[#F3F4F6] hover:text-black transition cursor-pointer"
            aria-label="Expand sidebar"
            title="Expand sidebar"
          >
            <PanelLeftOpen size={16} />
          </button>
        </div>
      )}

      {/* Grouped Navigation */}
      <nav
        aria-label="Admin sections"
        className={`flex-1 py-4 space-y-5 overflow-y-auto ${collapsed ? "px-2" : "px-3"}`}
      >
        {groups.map((group, idx) => (
          <div key={group.title}>
            {!collapsed ? (
              <p className="text-[11px] font-medium uppercase tracking-wider text-[#9CA3AF] px-2.5 mb-1.5">
                {group.title}
              </p>
            ) : (
              idx > 0 && <div className="border-t border-[#F3F4F6] my-2 mx-2" />
            )}

            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active = isRouteActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={isMobileDrawer ? onCloseMobile : undefined}
                    title={collapsed ? item.label : undefined}
                    aria-label={collapsed ? item.label : undefined}
                    aria-current={active ? "page" : undefined}
                    className={`group relative flex items-center rounded-lg text-[13px] transition ${
                      collapsed ? "justify-center px-2 py-2.5" : "justify-between px-2.5 py-2"
                    } ${
                      active
                        ? "bg-[#F1F7EA] text-[#23410C] font-semibold before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-[3px] before:rounded-r-full before:bg-[#47701E]"
                        : "text-[#4B5563] font-medium hover:bg-[#F9FAFB] hover:text-black"
                    }`}
                  >
                    <div className={`flex items-center min-w-0 ${collapsed ? "" : "gap-2.5"}`}>
                      <span
                        className={
                          active
                            ? "text-[#47701E] shrink-0"
                            : "text-[#6B7280] group-hover:text-black shrink-0"
                        }
                      >
                        {item.icon}
                      </span>
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </div>

                    {collapsed ? (
                      item.href === "/admin/notifications" && effectiveAttentionCount > 0 ? (
                        <span
                          className="absolute top-1.5 right-2 w-2 h-2 rounded-full bg-[#F5B82E]"
                          aria-label={`${effectiveAttentionCount} notifications`}
                        />
                      ) : null
                    ) : item.badge ? (
                      item.badge
                    ) : null}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom Profile & Sign-Out Bar */}
      <div className="border-t border-[#E5E7EB] p-3 shrink-0">
        {collapsed ? (
          <div className="flex flex-col items-center gap-2">
            <div
              className="w-8 h-8 rounded-full bg-[#47701E] text-white font-semibold text-xs flex items-center justify-center"
              title={`${displayName} · ${roleSubtitle}`}
            >
              {initials || "ST"}
            </div>
            <form action={logoutAction}>
              <button
                type="submit"
                title="Sign out"
                aria-label="Sign out"
                className="no-btn-slide p-2 rounded-lg text-[#6B7280] hover:bg-[#FCE8E6] hover:text-[#B3261E] transition cursor-pointer"
              >
                <LogOut size={15} />
              </button>
            </form>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#47701E] text-white font-semibold text-xs flex items-center justify-center shrink-0">
                {initials || "ST"}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-black truncate leading-tight">
                  {displayName}
                </p>
                <p className="text-[11px] text-[#6B7280] truncate leading-tight mt-0.5">
                  {roleSubtitle}
                </p>
              </div>
            </div>

            <form action={logoutAction}>
              <button
                type="submit"
                title="Sign out"
                aria-label="Sign out"
                className="no-btn-slide p-1.5 rounded-lg text-[#6B7280] hover:bg-[#FCE8E6] hover:text-[#B3261E] transition cursor-pointer shrink-0"
              >
                <LogOut size={15} />
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        className={`hidden lg:flex flex-col bg-white border-r border-[#E5E7EB] shrink-0 transition-all duration-200 ${
          desktopCollapsed ? "lg:w-[68px]" : "lg:w-[248px]"
        }`}
      >
        {renderSidebarBody(desktopCollapsed, false)}
      </aside>

      {/* Mobile & tablet slide-over drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Admin navigation"
        >
          <div
            className="absolute inset-0 bg-black/40 transition-opacity"
            onClick={onCloseMobile}
          />
          <aside className="absolute left-0 top-0 bottom-0 w-72 max-w-[85vw] bg-white shadow-xl z-50">
            {renderSidebarBody(false, true)}
          </aside>
        </div>
      )}
    </>
  );
}
