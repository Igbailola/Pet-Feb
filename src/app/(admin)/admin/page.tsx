import type { ReactNode } from "react";
import Link from "next/link";
import { requireStaff } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import {
  hasAnyBuySmallPermission,
  hasAnyPermission,
  hasPermission,
  type AdminSection,
} from "@/lib/rbac";
import { canAccessAnyEditableBannerPlacement } from "@/services/banners/placements";
import { getAttentionQueue } from "@/lib/attention-queue";
import { getBuySmallOverviewData } from "@/lib/buy-small-admin-queries";
import { getTransactionOverviewData } from "@/lib/transaction-overview-queries";
import { formatNaira } from "@/lib/public-types";
import { OverviewSummaryCards } from "@/components/admin/overview-summary-cards";
import { AttentionQueueCard } from "@/components/admin/attention-queue-card";
import { RecentActivityCard } from "@/components/admin/recent-activity-card";
import { ErrorState, QuickActionButton } from "@/components/admin/ui";
import type { ActivityLogEntry } from "@/lib/activity-log";
import {
  ArrowRight,
  Boxes,
  CircleCheck,
  CreditCard,
  FileChartColumnIncreasing,
  FileText,
  FolderKanban,
  Image as ImageIcon,
  MessageSquareQuote,
  Package,
  Plus,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
  Wallet,
} from "lucide-react";

export default async function AdminDashboardPage() {
  const user = await requireStaff();

  const hasProducts =
    user.sections.includes("products") ||
    hasAnyPermission(
      user.permissions,
      [
        "products.view",
        "products.create",
        "products.edit",
        "inventory.view",
        "inventory.update",
        "inventory.manage",
      ],
      user.isSuperAdmin
    );
  const canViewInventory = hasAnyPermission(
    user.permissions,
    ["inventory.view", "inventory.update", "inventory.manage"],
    user.isSuperAdmin
  );
  const hasBlog =
    user.sections.includes("blog") ||
    hasAnyPermission(user.permissions, ["blog.view", "blog.create", "blog.edit"], user.isSuperAdmin);
  const hasTestimonials =
    user.sections.includes("testimonials") ||
    hasAnyPermission(
      user.permissions,
      ["testimonials.view", "testimonials.create", "testimonials.edit"],
      user.isSuperAdmin
    );
  const hasVerifications =
    user.sections.includes("verifications") ||
    hasAnyPermission(
      user.permissions,
      ["verifications.view", "verifications.review", "verifications.approve"],
      user.isSuperAdmin
    );
  const hasOtherUpdates =
    user.sections.includes("other_updates") ||
    hasAnyPermission(
      user.permissions,
      ["projects.view", "projects.edit", "training.view", "training.manage"],
      user.isSuperAdmin
    );
  const hasBuySmall = hasAnyBuySmallPermission(user.permissions, user.isSuperAdmin);
  const canViewBuySmallFinance =
    user.isSuperAdmin ||
    hasAnyPermission(
      user.permissions,
      ["buy_small.payments.view", "buy_small.reports.view"],
      user.isSuperAdmin
    );
  const hasBanners = canAccessAnyEditableBannerPlacement(user);
  const hasTeamAccess = hasAnyPermission(
    user.permissions,
    ["team.view", "team.invite", "team.manage", "team.roles.view"],
    user.isSuperAdmin
  );

  const hasAnyAccess =
    user.isSuperAdmin || user.sections.length > 0 || user.permissions.length > 0;

  if (!hasAnyAccess) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[65vh] text-center p-6">
        <div className="w-14 h-14 rounded-xl bg-[#FDF0CC] border border-[#FBE29A] flex items-center justify-center mb-4 text-[#8A5A00]">
          <ShieldAlert size={26} />
        </div>
        <h1
          className="text-2xl font-bold text-black mb-2 tracking-tight"
          style={{ fontFamily: "'Space Grotesk', sans-serif" }}
        >
          No access assigned
        </h1>
        <p className="text-[#5C5C5C] text-sm max-w-md mb-5 leading-relaxed">
          Your account is registered as staff, but no roles or permissions have been assigned to
          you yet. Contact a Super Admin to configure your workspace permissions.
        </p>
        <div className="text-xs text-[#333333] bg-white border border-[#D9D9D9] px-4 py-2.5 rounded-lg">
          Signed in as: <span className="font-semibold text-black">{user.email}</span>
        </div>
      </div>
    );
  }

  const supabase = await createClient();

  const [
    productsRes,
    accessoriesRes,
    blogRes,
    testimonialsRes,
    verificationsRes,
    logsRes,
    attentionTasks,
    txSummarySnapshot,
    buySmallStats,
  ] = await Promise.all([
    hasProducts
      ? supabase.from("products").select("id, status, in_stock")
      : Promise.resolve({ data: null, error: null }),
    hasProducts
      ? supabase.from("accessories").select("id", { count: "exact", head: true })
      : Promise.resolve({ count: null, error: null }),
    hasBlog
      ? supabase.from("blog_posts").select("id, status")
      : Promise.resolve({ data: null, error: null }),
    hasTestimonials
      ? supabase.from("testimonials").select("id, status")
      : Promise.resolve({ data: null, error: null }),
    hasVerifications
      ? supabase.from("verification_submissions").select("id, decision, submitted_at")
      : Promise.resolve({ data: null, error: null }),
    supabase
      .from("activity_logs")
      .select(
        "id, user_id, section, action, entity_type, entity_id, entity_name, created_at, profiles(full_name, email)"
      )
      .order("created_at", { ascending: false })
      .limit(5),
    getAttentionQueue(user),
    user.isSuperAdmin
      ? getTransactionOverviewData({ range: "month" })
      : Promise.resolve(null),
    canViewBuySmallFinance
      ? getBuySmallOverviewData(user.permissions).catch(() => null)
      : Promise.resolve(null),
  ]);

  const productsFailed = Boolean(hasProducts && (productsRes.error || accessoriesRes.error));
  const blogFailed = Boolean(hasBlog && blogRes.error);
  const testimonialsFailed = Boolean(hasTestimonials && testimonialsRes.error);
  const verificationsFailed = Boolean(hasVerifications && verificationsRes.error);
  const logsFailed = Boolean(logsRes.error);

  const failedSources: string[] = [];
  if (productsFailed) failedSources.push("Products");
  if (blogFailed) failedSources.push("Journal");
  if (testimonialsFailed) failedSources.push("Testimonials");
  if (verificationsFailed) failedSources.push("Verifications");
  if (logsFailed) failedSources.push("Audit Logs");

  const prods =
    (productsRes.data as Array<{ id: string; status: string; in_stock?: boolean }>) ?? [];
  const publishedProducts = prods.filter((p) => p.status === "published");
  const draftProducts = prods.filter((p) => p.status === "draft");
  const outOfStockProducts = publishedProducts.filter((p) => p.in_stock === false);

  const productsStats =
    hasProducts && !productsFailed
      ? {
          published: publishedProducts.length,
          draft: draftProducts.length,
          outOfStock: outOfStockProducts.length,
          total: prods.length,
        }
      : undefined;

  const accessoriesCount =
    hasProducts && !productsFailed && typeof accessoriesRes.count === "number"
      ? accessoriesRes.count
      : undefined;

  const posts = (blogRes.data as Array<{ id: string; status: string }>) ?? [];
  const blogStats =
    hasBlog && !blogFailed
      ? {
          published: posts.filter((p) => p.status === "published").length,
          draft: posts.filter((p) => p.status === "draft").length,
          total: posts.length,
        }
      : undefined;

  const tests = (testimonialsRes.data as Array<{ id: string; status: string }>) ?? [];
  const testimonialsStats =
    hasTestimonials && !testimonialsFailed
      ? {
          published: tests.filter((t) => t.status === "published").length,
          hidden: tests.filter((t) => t.status === "hidden").length,
          total: tests.length,
        }
      : undefined;

  const verifs =
    (verificationsRes.data as Array<{ id: string; decision: string; submitted_at: string }>) ?? [];
  const pendingVerifs = verifs.filter((v) => v.decision === "pending");
  const verificationsStats =
    hasVerifications && !verificationsFailed
      ? {
          pending: pendingVerifs.length,
          approved: verifs.filter((v) => v.decision === "approved").length,
          total: verifs.length,
        }
      : undefined;

  const computeOldestWaitTime = () => {
    if (pendingVerifs.length === 0) return null;
    const sortedPending = [...pendingVerifs].sort(
      (a, b) => new Date(a.submitted_at).getTime() - new Date(b.submitted_at).getTime()
    );
    const diffMs = Math.max(
      0,
      new Date().getTime() - new Date(sortedPending[0].submitted_at).getTime()
    );
    const diffHours = Math.floor(diffMs / 3600000);
    if (diffHours < 1) return `${Math.floor(diffMs / 60000)}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    return `${Math.floor(diffHours / 24)}d ago`;
  };
  const oldestWaitTime = !verificationsFailed ? computeOldestWaitTime() : null;

  const logs = (logsRes.data ?? []) as Record<string, unknown>[];
  const mappedLogs: ActivityLogEntry[] = logs.map((l) => {
    const prof = l.profiles;
    const profileObj = Array.isArray(prof)
      ? prof[0] ?? null
      : (prof as { full_name: string | null; email: string } | null);
    return {
      id: l.id as string,
      user_id: l.user_id as string,
      section: l.section as AdminSection,
      action: l.action as string,
      entity_type: l.entity_type as string,
      entity_id: (l.entity_id as string | null) ?? null,
      entity_name: l.entity_name as string,
      created_at: l.created_at as string,
      profiles: profileObj ?? null,
    };
  });

  const displayName = user.fullName ?? user.email.split("@")[0];
  const roleLabel = user.isSuperAdmin
    ? "Super Admin"
    : user.roleNames[0] || user.department || "Authorised Staff";

  const todayFormatted = new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Lagos",
  }).format(new Date());

  const hasKpiSections = hasProducts || hasVerifications || hasBlog || hasTestimonials;

  // Prioritized header actions
  const prioritizedActions: Array<{
    href: string;
    label: string;
    icon: ReactNode;
  }> = [];

  if (user.isSuperAdmin) {
    prioritizedActions.push({
      href: "/admin/transactions",
      label: "Transaction Overview",
      icon: <FileChartColumnIncreasing size={15} />,
    });
  }
  if (hasProducts && hasPermission(user.permissions, "products.create", user.isSuperAdmin)) {
    prioritizedActions.push({
      href: "/admin/products/new",
      label: "Add Product",
      icon: <Plus size={15} />,
    });
  }
  if (canViewInventory) {
    prioritizedActions.push({
      href: "/admin/inventory",
      label: "Inventory",
      icon: <Boxes size={15} />,
    });
  }
  if (hasVerifications) {
    prioritizedActions.push({
      href: "/admin/verifications",
      label: "Review Verifications",
      icon: <ShieldCheck size={15} />,
    });
  }
  if (hasBlog && hasPermission(user.permissions, "blog.create", user.isSuperAdmin)) {
    prioritizedActions.push({
      href: "/admin/blog/new",
      label: "New Journal Post",
      icon: <Plus size={15} />,
    });
  }

  const quickActions = prioritizedActions.slice(0, 3);

  // Permitted operational workspace shortcuts
  const workspaceShortcuts: Array<{
    href: string;
    title: string;
    subtitle: string;
    icon: ReactNode;
    category: "Financial" | "Operations";
  }> = [
    ...(user.isSuperAdmin
      ? [
          {
            href: "/admin/transactions",
            title: "Transaction Overview",
            subtitle: "Verified sales, payments, inflows, and product rankings",
            icon: <FileChartColumnIncreasing size={17} />,
            category: "Financial" as const,
          },
          {
            href: "/admin/staff",
            title: "Staff Management",
            subtitle: "Invite staff, assign approved roles, and manage access status",
            icon: <UserCheck size={17} />,
            category: "Operations" as const,
          },
        ]
      : []),
    ...(hasProducts
      ? [
          {
            href: "/admin/products",
            title: "Products & Accessories",
            subtitle: "Manage solar systems, specs, pricing, and images",
            icon: <Package size={17} />,
            category: "Operations" as const,
          },
        ]
      : []),
    ...(canViewInventory
      ? [
          {
            href: "/admin/inventory",
            title: "Inventory Management",
            subtitle: "Physical stock counts, thresholds, and movement ledger",
            icon: <Boxes size={17} />,
            category: "Operations" as const,
          },
        ]
      : []),
    ...(hasVerifications
      ? [
          {
            href: "/admin/verifications",
            title: "Client Verifications",
            subtitle: "Review customer KYC identity submissions",
            icon: <ShieldCheck size={17} />,
            category: "Operations" as const,
          },
        ]
      : []),
    ...(hasBuySmall
      ? [
          {
            href: "/admin/buy-small",
            title: "Buy Small Financing",
            subtitle: "Applications, active installment plans, and repayments",
            icon: <CreditCard size={17} />,
            category: "Operations" as const,
          },
        ]
      : []),
    ...(hasBlog
      ? [
          {
            href: "/admin/blog",
            title: "Journal",
            subtitle: "Draft, edit, and publish solar articles",
            icon: <FileText size={17} />,
            category: "Operations" as const,
          },
        ]
      : []),
    ...(hasTestimonials
      ? [
          {
            href: "/admin/testimonials",
            title: "Testimonials",
            subtitle: "Curate verified customer reviews",
            icon: <MessageSquareQuote size={17} />,
            category: "Operations" as const,
          },
        ]
      : []),
    ...(hasBanners
      ? [
          {
            href: "/admin/banners",
            title: "Banners & Promotions",
            subtitle: "Shop and Training promotional hero placements",
            icon: <ImageIcon size={17} />,
            category: "Operations" as const,
          },
        ]
      : []),
    ...(hasOtherUpdates
      ? [
          {
            href: "/admin/other-updates",
            title: "Projects & Training",
            subtitle: "Solar project portfolio and academy programmes",
            icon: <FolderKanban size={17} />,
            category: "Operations" as const,
          },
        ]
      : []),
    ...(hasTeamAccess
      ? [
          {
            href: "/admin/team",
            title: "Team & Governance",
            subtitle: "Staff invitations, roles, and granular permissions",
            icon: <Users size={17} />,
            category: "Operations" as const,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-7 pb-10">
      {/* 1. Welcome Header & Prioritized Shortcuts */}
      <section className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 bg-white border border-[#D9D9D9] rounded-xl p-5 sm:p-6">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1
              className="text-xl sm:text-2xl font-bold text-black tracking-tight"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              Welcome back, {displayName}
            </h1>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#E8F3DA] text-[#2F5212] border border-[#D2E8B5]">
              {roleLabel}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#5C5C5C]">
            {todayFormatted} · Pet-Feb Solar administration workspace
          </p>
        </div>

        {quickActions.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {quickActions.map((act, idx) => (
              <QuickActionButton
                key={act.href}
                href={act.href}
                label={act.label}
                icon={act.icon}
                variant={idx === 0 ? "primary" : "secondary"}
              />
            ))}
          </div>
        )}
      </section>

      {failedSources.length > 0 && (
        <ErrorState
          compact
          title="Some records could not be loaded"
          message={`Failed to fetch data for: ${failedSources.join(", ")}. Refresh to retry.`}
          retryHref="/admin"
          retryLabel="Refresh"
        />
      )}

      {/* 2. Financial Summary (Strictly Gated — Visually Separated from Operations) */}
      {(user.isSuperAdmin || canViewBuySmallFinance) && (
        <section aria-label="Financial summary" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wallet size={15} className="text-[#3F6B1A]" aria-hidden="true" />
              <h2
                className="text-xs font-semibold uppercase tracking-wider text-[#3F6B1A]"
                style={{ fontFamily: "'Space Grotesk', sans-serif" }}
              >
                Financial Summary · Verified Records
              </h2>
            </div>
            {user.isSuperAdmin && (
              <Link
                href="/admin/transactions"
                className="no-btn-slide inline-flex items-center gap-1 text-xs font-semibold text-[#3F6B1A] hover:underline"
              >
                <span>Open Transaction Overview</span>
                <ArrowRight size={13} aria-hidden="true" />
              </Link>
            )}
          </div>

          <div className="bg-white border border-[#D9D9D9] rounded-xl overflow-hidden">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E5E7EB]">
              {user.isSuperAdmin && txSummarySnapshot ? (
                <>
                  <div className="p-5 space-y-1.5">
                    <span className="text-xs font-medium text-[#5C5C5C]">Sales Today</span>
                    <p
                      className="text-xl font-bold text-black tabular-nums"
                      style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                    >
                      {formatNaira(txSummarySnapshot.summary.salesTodayAmount)}
                    </p>
                    <p className="text-xs text-[#5C5C5C]">
                      {txSummarySnapshot.summary.salesTodayCount} verified today
                    </p>
                  </div>
                  <div className="p-5 space-y-1.5">
                    <span className="text-xs font-medium text-[#5C5C5C]">
                      Verified Inflows (Month)
                    </span>
                    <p
                      className="text-xl font-bold text-black tabular-nums"
                      style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                    >
                      {formatNaira(txSummarySnapshot.summary.totalInflowsAmount)}
                    </p>
                    <p className="text-xs text-[#2F5212] inline-flex items-center gap-1 font-medium">
                      <CircleCheck size={12} aria-hidden="true" />
                      <span>
                        {txSummarySnapshot.summary.successfulPaymentsCount} confirmed payments
                      </span>
                    </p>
                  </div>
                </>
              ) : (
                <div className="p-5 space-y-1.5 sm:col-span-2">
                  <span className="text-xs font-medium text-[#5C5C5C]">
                    Confirmed Buy Small Collections
                  </span>
                  <p
                    className="text-xl font-bold text-black tabular-nums"
                    style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                  >
                    {buySmallStats
                      ? formatNaira(buySmallStats.totalConfirmedPaymentsReceived)
                      : "—"}
                  </p>
                  <p className="text-xs text-[#5C5C5C]">Server-verified Paystack receipts</p>
                </div>
              )}

              <div className="p-5 space-y-1.5">
                <span className="text-xs font-medium text-[#5C5C5C]">
                  Active Financed Balances
                </span>
                <p
                  className="text-xl font-bold text-black tabular-nums"
                  style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                >
                  {buySmallStats
                    ? formatNaira(buySmallStats.totalOutstandingBalanceActive)
                    : "₦0"}
                </p>
                <p className="text-xs text-[#5C5C5C]">
                  {buySmallStats
                    ? `${buySmallStats.stillRepayingCustomers} active repayment plans`
                    : "Buy Small receivables"}
                </p>
              </div>

              <div className="p-5 space-y-1.5">
                <span className="text-xs font-medium text-[#5C5C5C]">
                  Outflows &amp; Monthly Profit
                </span>
                <p
                  className="text-sm font-bold text-[#333333] pt-0.5"
                  style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                >
                  Awaiting configuration
                </p>
                <p className="text-xs text-[#5C5C5C]">
                  Expense ledger &amp; COGS rules pending
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 3. Operational Summary Metrics */}
      {hasKpiSections && (
        <section aria-label="Operational summary" className="space-y-2.5">
          <h2
            className="text-xs font-semibold uppercase tracking-wider text-[#5C5C5C]"
            style={{ fontFamily: "'Space Grotesk', sans-serif" }}
          >
            Operational Summary
          </h2>
          <OverviewSummaryCards
            productsStats={productsStats}
            productsFailed={productsFailed}
            accessoriesCount={accessoriesCount}
            blogStats={blogStats}
            blogFailed={blogFailed}
            testimonialsStats={testimonialsStats}
            testimonialsFailed={testimonialsFailed}
            verificationsStats={verificationsStats}
            verificationsFailed={verificationsFailed}
            oldestWaitTime={oldestWaitTime}
            hasProducts={hasProducts}
            hasBlog={hasBlog}
            hasTestimonials={hasTestimonials}
            hasVerifications={hasVerifications}
          />
        </section>
      )}

      {/* 4. Permitted Operational Shortcuts */}
      {workspaceShortcuts.length > 0 && (
        <section aria-label="Operational shortcuts" className="space-y-2.5">
          <h2
            className="text-xs font-semibold uppercase tracking-wider text-[#5C5C5C]"
            style={{ fontFamily: "'Space Grotesk', sans-serif" }}
          >
            Permitted Workspaces
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {workspaceShortcuts.map((ws) => (
              <Link
                key={ws.href}
                href={ws.href}
                className="no-btn-slide group bg-white border border-[#D9D9D9] hover:border-[#47701E] rounded-xl p-4 flex items-start justify-between gap-3 transition focus:outline-none focus:ring-2 focus:ring-black"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      ws.category === "Financial"
                        ? "bg-[#E8F3DA] text-[#2F5212]"
                        : "bg-[#F2F2F2] text-[#333333] group-hover:bg-[#E8F3DA] group-hover:text-[#2F5212]"
                    } transition`}
                  >
                    {ws.icon}
                  </div>
                  <div className="min-w-0">
                    <p
                      className="text-sm font-bold text-black group-hover:text-[#2F5212] truncate transition"
                      style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                    >
                      {ws.title}
                    </p>
                    <p className="text-xs text-[#5C5C5C] mt-0.5 line-clamp-1">{ws.subtitle}</p>
                  </div>
                </div>
                <ArrowRight
                  size={15}
                  className="text-[#767676] group-hover:text-[#3F6B1A] shrink-0 mt-1 transition"
                  aria-hidden="true"
                />
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 5. Needs Attention + Five Most Recent Activities */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-7">
          <AttentionQueueCard tasks={attentionTasks} />
        </div>
        <div className="xl:col-span-5">
          <RecentActivityCard logs={mappedLogs} failed={logsFailed} />
        </div>
      </div>
    </div>
  );
}
