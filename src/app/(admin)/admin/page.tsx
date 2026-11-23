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
import { canAccessAnyBannerPlacement } from "@/services/banners/placements";
import { getAttentionQueue } from "@/lib/attention-queue";
import { OverviewSummaryCards } from "@/components/admin/overview-summary-cards";
import { AttentionQueueCard } from "@/components/admin/attention-queue-card";
import { RecentActivityCard } from "@/components/admin/recent-activity-card";
import { ErrorState, QuickActionButton } from "@/components/admin/ui";
import type { ActivityLogEntry } from "@/lib/activity-log";
import { Plus, ShieldCheck, ShieldAlert, ArrowRight, Users, Image as ImageIcon, CreditCard } from "lucide-react";

export default async function AdminDashboardPage() {
  const user = await requireStaff();

  const hasProducts =
    user.sections.includes("products") ||
    hasAnyPermission(user.permissions, ["products.view", "products.create", "products.edit", "inventory.view"], user.isSuperAdmin);
  const hasBlog =
    user.sections.includes("blog") ||
    hasAnyPermission(user.permissions, ["blog.view", "blog.create", "blog.edit"], user.isSuperAdmin);
  const hasTestimonials =
    user.sections.includes("testimonials") ||
    hasAnyPermission(user.permissions, ["testimonials.view", "testimonials.create", "testimonials.edit"], user.isSuperAdmin);
  const hasVerifications =
    user.sections.includes("verifications") ||
    hasAnyPermission(user.permissions, ["verifications.view", "verifications.review", "verifications.approve"], user.isSuperAdmin);
  const hasCms =
    user.sections.includes("cms") ||
    hasAnyPermission(user.permissions, ["cms.view", "cms.edit", "cms.publish"], user.isSuperAdmin);
  const hasOtherUpdates =
    user.sections.includes("other_updates") ||
    hasAnyPermission(user.permissions, ["projects.view", "projects.edit", "training.view", "training.manage"], user.isSuperAdmin);
  const hasBuySmall = hasAnyBuySmallPermission(user.permissions, user.isSuperAdmin);
  const hasBanners = canAccessAnyBannerPlacement(user);
  const hasTeamAccess = hasAnyPermission(
    user.permissions,
    ["team.view", "team.invite", "team.manage", "team.requests.review", "team.roles.view"],
    user.isSuperAdmin
  );

  const hasAnyAccess =
    user.isSuperAdmin ||
    user.sections.length > 0 ||
    user.permissions.length > 0;

  if (!hasAnyAccess) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[65vh] text-center p-6">
        <div className="w-14 h-14 rounded-2xl bg-[#FEF3C7] flex items-center justify-center mb-4 text-[#92400E]">
          <ShieldAlert size={28} />
        </div>
        <h1
          className="text-2xl font-bold text-black mb-2 tracking-tight"
          style={{ fontFamily: "'Space Grotesk', sans-serif" }}
        >
          No access assigned
        </h1>
        <p className="text-[#6B7280] text-sm max-w-md mb-5 leading-relaxed">
          Your account is registered as staff, but no roles or permissions have been assigned to you yet.
          Contact a Super Admin to configure your access.
        </p>
        <div className="text-xs text-[#333333] bg-white border border-[#E5E7EB] px-4 py-2.5 rounded-lg">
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
  ]);

  const productsFailed = Boolean(hasProducts && (productsRes.error || accessoriesRes.error));
  const blogFailed = Boolean(hasBlog && blogRes.error);
  const testimonialsFailed = Boolean(hasTestimonials && testimonialsRes.error);
  const verificationsFailed = Boolean(hasVerifications && verificationsRes.error);
  const logsFailed = Boolean(logsRes.error);

  const failedSources: string[] = [];
  if (productsFailed) {
    failedSources.push("Products");
    console.error("Dashboard products query error:", productsRes.error ?? accessoriesRes.error);
  }
  if (blogFailed) {
    failedSources.push("Journal");
    console.error("Dashboard blog query error:", blogRes.error);
  }
  if (testimonialsFailed) {
    failedSources.push("Testimonials");
    console.error("Dashboard testimonials query error:", testimonialsRes.error);
  }
  if (verificationsFailed) {
    failedSources.push("Verifications");
    console.error("Dashboard verifications query error:", verificationsRes.error);
  }
  if (logsFailed) {
    failedSources.push("Audit Logs");
    console.error("Dashboard activity logs query error:", logsRes.error);
  }

  const prods = (productsRes.data as Array<{ id: string; status: string; in_stock?: boolean }>) ?? [];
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
  const todayFormatted = new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Lagos",
  }).format(new Date());

  const hasKpiSections = hasProducts || hasVerifications || hasBlog || hasTestimonials;

  const prioritizedActions: Array<{
    href: string;
    label: string;
    icon: ReactNode;
  }> = [];

  if (hasProducts && hasPermission(user.permissions, "products.create", user.isSuperAdmin)) {
    prioritizedActions.push({
      href: "/admin/products/new",
      label: "Add Product",
      icon: <Plus size={15} />,
    });
  }
  if (hasVerifications) {
    prioritizedActions.push({
      href: "/admin/verifications",
      label: "Review Verifications",
      icon: <ShieldCheck size={15} />,
    });
  }
  if (hasBuySmall) {
    prioritizedActions.push({
      href: "/admin/buy-small",
      label: "Buy Small",
      icon: <CreditCard size={15} />,
    });
  }
  if (hasBlog && hasPermission(user.permissions, "blog.create", user.isSuperAdmin)) {
    prioritizedActions.push({
      href: "/admin/blog/new",
      label: "New Journal Post",
      icon: <Plus size={15} />,
    });
  }
  if (hasTeamAccess) {
    prioritizedActions.push({
      href: "/admin/team",
      label: "Team & Permissions",
      icon: <Users size={15} />,
    });
  }
  if (hasBanners) {
    prioritizedActions.push({
      href: "/admin/banners",
      label: "Manage Banners",
      icon: <ImageIcon size={15} />,
    });
  }

  const quickActions = prioritizedActions.slice(0, 2);

  return (
    <div className="space-y-6 pb-8">
      {/* 1. Welcome Header & Prioritized Quick Actions (capped at top 2 for clean overview) */}
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1
            className="text-xl sm:text-[22px] font-bold text-black tracking-tight"
            style={{ fontFamily: "'Space Grotesk', sans-serif" }}
          >
            Welcome back, {displayName}
          </h1>
          <p className="text-xs sm:text-sm text-[#6B7280] mt-1">
            {todayFormatted} · Overview of catalogue, content, and verification operations.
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

      {/* 2. Key Metrics (4 concise KPIs) */}
      {hasKpiSections ? (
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
      ) : (
        <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2
              className="text-base font-bold text-black"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              Assigned Workspaces
            </h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              Jump directly to your assigned publishing sections.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {hasCms && (
              <Link
                href="/admin/cms"
                className="no-btn-slide inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#47701E] hover:bg-[#3B5E18] px-3.5 py-2 rounded-lg transition"
              >
                Website Content <ArrowRight size={13} />
              </Link>
            )}
            {hasOtherUpdates && (
              <Link
                href="/admin/other-updates"
                className="no-btn-slide inline-flex items-center gap-1.5 text-xs font-medium text-[#333333] bg-[#F8F9FA] hover:bg-[#F3F4F6] border border-[#E5E7EB] px-3.5 py-2 rounded-lg transition"
              >
                Projects &amp; Training <ArrowRight size={13} />
              </Link>
            )}
          </div>
        </div>
      )}

      {/* 3 & 4. Needs Attention + Five Most Recent Activities */}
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
