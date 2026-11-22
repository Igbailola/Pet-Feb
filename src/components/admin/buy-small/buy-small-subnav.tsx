"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { hasPermission, type StaffPermission } from "@/lib/rbac";

const TABS: Array<{
  href: string;
  label: string;
  permission: StaffPermission;
  exact?: boolean;
}> = [
  {
    href: "/admin/buy-small",
    label: "Overview",
    permission: "buy_small.view",
    exact: true,
  },
  {
    href: "/admin/buy-small/applications",
    label: "Applications",
    permission: "buy_small.view",
  },
  {
    href: "/admin/buy-small/customers",
    label: "Active Customers",
    permission: "buy_small.view",
  },
  {
    href: "/admin/buy-small/repaying",
    label: "Still Repaying",
    permission: "buy_small.view",
  },
  {
    href: "/admin/buy-small/upcoming",
    label: "Upcoming Payments",
    permission: "buy_small.payments.view",
  },
  {
    href: "/admin/buy-small/completed",
    label: "Completed Plans",
    permission: "buy_small.view",
  },
];

export function BuySmallSubnav({
  permissions,
}: {
  permissions: readonly StaffPermission[];
}) {
  const pathname = usePathname();
  const visibleTabs = TABS.filter((tab) => {
    if (tab.href === "/admin/buy-small") {
      return (
        hasPermission(permissions, "buy_small.view") ||
        hasPermission(permissions, "buy_small.reports.view")
      );
    }
    return hasPermission(permissions, tab.permission);
  });

  return (
    <div className="mb-6 border-b border-[#E5E7EB] overflow-x-auto">
      <nav aria-label="Buy Small sections" className="flex items-center gap-1 min-w-max pb-2">
        {visibleTabs.map((tab) => {
          const active = tab.exact
            ? pathname === tab.href
            : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={`no-btn-slide px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition whitespace-nowrap ${
                active
                  ? "bg-[#47701E] text-white font-semibold"
                  : "text-[#4B5563] hover:bg-[#F3F4F6] hover:text-black"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
