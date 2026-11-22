"use client";

import Link from "next/link";
import {
  ShieldCheck,
  Clock,
  Sparkles,
  ArrowRight,
  Package,
  FileText,
  MessageSquareQuote,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

interface BottomCardsProps {
  contentHealth: {
    scorePct: number;
    missingProductImages: number;
    missingBlogCovers: number;
    outOfStockProducts: number;
    totalPublished: number;
  };
  verificationsQueue: {
    pendingCount: number;
    oldestWaitTime: string | null;
    decisionsCount: number;
    verifiedCount: number;
    rejectedCount: number;
  } | null;
  recentlyPublished: {
    id: string;
    title: string;
    section: "products" | "blog" | "testimonials";
    publishedAt: string;
    href: string;
  }[];
  hasProducts: boolean;
  hasBlog: boolean;
  hasTestimonials: boolean;
  hasVerifications: boolean;
}

export function OverviewBottomCards({
  contentHealth,
  verificationsQueue,
  recentlyPublished,
  hasProducts,
  hasBlog,
  hasTestimonials,
  hasVerifications,
}: BottomCardsProps) {
  const showContentHealth = hasProducts || hasBlog;
  const showVerificationQueue = hasVerifications;
  const showRecentlyPublished = hasProducts || hasBlog || hasTestimonials;

  const cards: React.ReactNode[] = [];

  if (showContentHealth) {
    const hasLiveContent = contentHealth.totalPublished > 0;
    const activeHealthSegments = hasLiveContent
      ? Math.max(1, Math.round((contentHealth.scorePct / 100) * 10))
      : 0;
    const totalMissingImages =
      (hasProducts ? contentHealth.missingProductImages : 0) +
      (hasBlog ? contentHealth.missingBlogCovers : 0);

    const healthHref = hasProducts ? "/admin/products" : "/admin/blog";
    const healthCtaLabel = hasProducts ? "Review catalogue health" : "Review editorial media";

    cards.push(
      <div
        key="content-health"
        className="bg-white rounded-xl border border-[#E5E7EB] p-5 sm:p-6 shadow-xs flex flex-col justify-between"
      >
        <div>
          <div className="flex items-center justify-between pb-3 border-b border-[#F3F4F6] mb-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-[#E8F3DA] flex items-center justify-center text-[#1F3A0B]">
                <Sparkles size={16} />
              </div>
              <h3
                className="text-base font-bold text-black"
                style={{ fontFamily: "'Space Grotesk', sans-serif" }}
              >
                Content Health
              </h3>
            </div>
            <span
              className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                !hasLiveContent
                  ? "bg-[#F3F4F6] text-[#333333] border-[#E5E7EB]"
                  : contentHealth.scorePct >= 80
                    ? "bg-[#E8F3DA] text-[#1F3A0B] border-[#C3E49E]"
                    : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
              }`}
            >
              {hasLiveContent ? `${contentHealth.scorePct}% Ready` : "No live items"}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 mb-4">
            <div className="bg-[#F8F9FA] p-3 rounded-xl border border-[#F3F4F6]">
              <p className="text-[10px] uppercase font-bold text-[#6B7280]">Missing Media</p>
              <p
                className="text-lg font-bold text-black mt-0.5"
                style={{ fontFamily: "'Space Grotesk', sans-serif" }}
              >
                {totalMissingImages}
              </p>
              <p className="text-[10px] text-[#6B7280]">
                {hasProducts && hasBlog
                  ? `${contentHealth.missingProductImages} prods · ${contentHealth.missingBlogCovers} posts`
                  : hasProducts
                    ? `${contentHealth.missingProductImages} published products`
                    : `${contentHealth.missingBlogCovers} published posts`}
              </p>
            </div>

            {hasProducts ? (
              <div className="bg-[#F8F9FA] p-3 rounded-xl border border-[#F3F4F6]">
                <p className="text-[10px] uppercase font-bold text-[#6B7280]">Stock Attention</p>
                <p
                  className="text-lg font-bold text-black mt-0.5"
                  style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                >
                  {contentHealth.outOfStockProducts}
                </p>
                <p className="text-[10px] text-[#6B7280]">Out of stock items</p>
              </div>
            ) : (
              <div className="bg-[#F8F9FA] p-3 rounded-xl border border-[#F3F4F6]">
                <p className="text-[10px] uppercase font-bold text-[#6B7280]">Published Items</p>
                <p
                  className="text-lg font-bold text-black mt-0.5"
                  style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                >
                  {contentHealth.totalPublished}
                </p>
                <p className="text-[10px] text-[#6B7280]">Active live articles</p>
              </div>
            )}
          </div>

          <div className="mb-4">
            <div className="flex items-center justify-between text-xs font-medium text-[#6B7280] mb-1.5">
              <span>Overall completeness</span>
              <span className="font-bold text-black">{activeHealthSegments}/10 Segments</span>
            </div>
            <div className="flex items-center gap-1 w-full" aria-hidden="true">
              {Array.from({ length: 10 }).map((_, idx) => (
                <div
                  key={idx}
                  className={`h-2 flex-1 rounded-full transition ${
                    idx < activeHealthSegments
                      ? contentHealth.scorePct >= 80
                        ? "bg-[#7BB042]"
                        : "bg-[#F5B82E]"
                      : "bg-[#F3F4F6]"
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="space-y-2 text-xs">
            {hasProducts && (
              <>
                <div className="flex items-center justify-between text-[#333333]">
                  <span className="flex items-center gap-1.5">
                    {contentHealth.missingProductImages === 0 ? (
                      <CheckCircle2 size={13} className="text-[#1F3A0B]" />
                    ) : (
                      <AlertCircle size={13} className="text-[#92400E]" />
                    )}
                    All products have primary media
                  </span>
                  <span className="font-semibold text-black">
                    {contentHealth.missingProductImages === 0 ? "100%" : "Needs attention"}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[#333333]">
                  <span className="flex items-center gap-1.5">
                    {contentHealth.outOfStockProducts === 0 ? (
                      <CheckCircle2 size={13} className="text-[#1F3A0B]" />
                    ) : (
                      <AlertCircle size={13} className="text-[#B3261E]" />
                    )}
                    Active catalogue in stock
                  </span>
                  <span className="font-semibold text-black">
                    {contentHealth.outOfStockProducts === 0
                      ? "Optimal"
                      : `${contentHealth.outOfStockProducts} out of stock`}
                  </span>
                </div>
              </>
            )}

            {hasBlog && (
              <div className="flex items-center justify-between text-[#333333]">
                <span className="flex items-center gap-1.5">
                  {contentHealth.missingBlogCovers === 0 ? (
                    <CheckCircle2 size={13} className="text-[#1F3A0B]" />
                  ) : (
                    <AlertCircle size={13} className="text-[#92400E]" />
                  )}
                  All articles have cover images
                </span>
                <span className="font-semibold text-black">
                  {contentHealth.missingBlogCovers === 0 ? "100%" : "Needs attention"}
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-[#F3F4F6]">
          <Link
            href={healthHref}
            className="no-btn-slide inline-flex items-center justify-between w-full text-sm font-bold text-[#1F3A0B] bg-[#E8F3DA] hover:bg-[#D5EAC0] border border-[#C3E49E] px-4 py-3 rounded-xl transition shadow-2xs"
          >
            <span>{healthCtaLabel}</span>
            <ArrowRight size={16} />
          </Link>
        </div>
      </div>
    );
  }

  if (showVerificationQueue) {
    cards.push(
      <div
        key="verification-queue"
        className="bg-white rounded-xl border border-[#E5E7EB] p-5 sm:p-6 shadow-xs flex flex-col justify-between"
      >
        <div>
          <div className="flex items-center justify-between pb-3 border-b border-[#F3F4F6] mb-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-[#FFF8E6] flex items-center justify-center text-[#92400E]">
                <ShieldCheck size={16} />
              </div>
              <h3
                className="text-base font-bold text-black"
                style={{ fontFamily: "'Space Grotesk', sans-serif" }}
              >
                Verification Summary
              </h3>
            </div>
            {verificationsQueue && (
              <span
                className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                  verificationsQueue.pendingCount > 0
                    ? "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                    : "bg-[#E8F3DA] text-[#1F3A0B] border-[#C3E49E]"
                }`}
              >
                {verificationsQueue.pendingCount} Pending
              </span>
            )}
          </div>

          {!verificationsQueue ? (
            <div className="py-8 text-center text-xs text-[#6B7280]">
              No verification records available.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="bg-[#F8F9FA] rounded-xl p-4 border border-[#F3F4F6]">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-[#6B7280]">
                    Oldest pending submission
                  </span>
                  <span className="text-xs font-bold text-black">
                    {verificationsQueue.oldestWaitTime || "Queue clear"}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs text-[#333333]">
                  <Clock size={13} className="text-[#6B7280] shrink-0" />
                  <span>
                    {verificationsQueue.pendingCount > 0
                      ? `${verificationsQueue.pendingCount} client identity submissions awaiting review`
                      : "All submitted client verifications have been processed"}
                  </span>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between text-[#333333]">
                  <span>Total submissions recorded</span>
                  <span className="font-bold text-black">
                    {verificationsQueue.decisionsCount} total
                  </span>
                </div>
                <div className="flex items-center justify-between text-[#333333]">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#7BB042]" />
                    Approved clients
                  </span>
                  <span className="font-semibold text-black">
                    {verificationsQueue.verifiedCount}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[#333333]">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#B3261E]" />
                    Rejected submissions
                  </span>
                  <span className="font-semibold text-black">
                    {verificationsQueue.rejectedCount}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="mt-5 pt-4 border-t border-[#F3F4F6]">
          <Link
            href="/admin/verifications"
            className="no-btn-slide inline-flex items-center justify-between w-full text-sm font-semibold text-white bg-[#47701E] hover:bg-[#3B5E18] border border-[#3B5E18] px-5 py-3 rounded-lg transition"
          >
            <span>Review client submissions</span>
            <ArrowRight size={16} />
          </Link>
        </div>
      </div>
    );
  }

  if (showRecentlyPublished) {
    const manageHref = hasProducts
      ? "/admin/products"
      : hasBlog
        ? "/admin/blog"
        : "/admin/testimonials";
    const manageLabel = hasProducts
      ? "Manage active catalogue"
      : hasBlog
        ? "Manage journal posts"
        : "Manage testimonials";

    cards.push(
      <div
        key="recently-published"
        className="bg-white rounded-xl border border-[#E5E7EB] p-5 sm:p-6 shadow-xs flex flex-col justify-between"
      >
        <div>
          <div className="flex items-center justify-between pb-3 border-b border-[#F3F4F6] mb-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-[#E8F3DA] flex items-center justify-center text-[#1F3A0B]">
                <Package size={16} />
              </div>
              <h3
                className="text-base font-bold text-black"
                style={{ fontFamily: "'Space Grotesk', sans-serif" }}
              >
                Recently Published
              </h3>
            </div>
            <span className="text-xs font-bold bg-[#F3F4F6] text-[#333333] px-2.5 py-0.5 rounded-full">
              Live Assets
            </span>
          </div>

          {recentlyPublished.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#6B7280]">
              No published items in your sections yet.
            </div>
          ) : (
            <div className="space-y-3">
              {recentlyPublished.slice(0, 4).map((item) => {
                const icon =
                  item.section === "products" ? (
                    <Package size={13} className="text-[#1F3A0B]" />
                  ) : item.section === "blog" ? (
                    <FileText size={13} className="text-[#333333]" />
                  ) : (
                    <MessageSquareQuote size={13} className="text-[#92400E]" />
                  );

                return (
                  <Link
                    key={`${item.section}-${item.id}`}
                    href={item.href}
                    className="no-btn-slide p-2.5 rounded-xl border border-[#F3F4F6] bg-[#F8F9FA] hover:bg-[#F4F9EC] hover:border-[#7BB042] transition block group"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {icon}
                        <p className="text-xs font-bold text-black group-hover:text-[#1F3A0B] truncate">
                          {item.title}
                        </p>
                      </div>
                      <span className="text-[10px] font-bold uppercase tracking-wider bg-white border border-[#E5E7EB] text-[#333333] px-2 py-0.5 rounded-full shrink-0">
                        {item.section}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#6B7280] pl-5">Published {item.publishedAt}</p>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        <div className="mt-5 pt-4 border-t border-[#F3F4F6]">
          <Link
            href={manageHref}
            className="no-btn-slide inline-flex items-center justify-between w-full text-sm font-bold text-[#1F3A0B] bg-[#E8F3DA] hover:bg-[#D5EAC0] border border-[#C3E49E] px-4 py-3 rounded-xl transition shadow-2xs"
          >
            <span>{manageLabel}</span>
            <ArrowRight size={16} />
          </Link>
        </div>
      </div>
    );
  }

  if (cards.length === 0) return null;

  const gridColsClass =
    cards.length === 1
      ? "grid-cols-1"
      : cards.length === 2
        ? "grid-cols-1 md:grid-cols-2"
        : "grid-cols-1 md:grid-cols-2 xl:grid-cols-3";

  return <div className={`grid ${gridColsClass} gap-6`}>{cards}</div>;
}
