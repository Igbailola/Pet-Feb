"use client";

import { useState } from "react";
import { Package, FileText, MessageSquareQuote, CheckCircle2 } from "lucide-react";

interface ContentOverviewChartProps {
  productsStats?: { published: number; draft: number; total: number };
  blogStats?: { published: number; draft: number; total: number };
  testimonialsStats?: { published: number; hidden: number; total: number };
  hasProducts: boolean;
  hasBlog: boolean;
  hasTestimonials: boolean;
}

export function ContentOverviewChart({
  productsStats,
  blogStats,
  testimonialsStats,
  hasProducts,
  hasBlog,
  hasTestimonials,
}: ContentOverviewChartProps) {
  const [filter, setFilter] = useState<"all" | "products" | "blog" | "testimonials">("all");

  const pPub = productsStats?.published ?? 0;
  const pDraft = productsStats?.draft ?? 0;

  const bPub = blogStats?.published ?? 0;
  const bDraft = blogStats?.draft ?? 0;

  const tPub = testimonialsStats?.published ?? 0;
  const tHidden = testimonialsStats?.hidden ?? 0;

  const totalPublished = pPub + bPub + tPub;
  const totalDraft = pDraft + bDraft + tHidden;
  const grandTotal = totalPublished + totalDraft;
  const publishRateLabel =
    grandTotal > 0 ? `${Math.round((totalPublished / grandTotal) * 100)}%` : "—";

  const maxVal = Math.max(pPub, pDraft, bPub, bDraft, tPub, tHidden, 5);

  const series = [
    {
      id: "products",
      label: "Products",
      visible: hasProducts && (filter === "all" || filter === "products"),
      published: pPub,
      draft: pDraft,
      icon: <Package size={15} />,
    },
    {
      id: "blog",
      label: "Journal / Blog",
      visible: hasBlog && (filter === "all" || filter === "blog"),
      published: bPub,
      draft: bDraft,
      icon: <FileText size={15} />,
    },
    {
      id: "testimonials",
      label: "Testimonials",
      visible: hasTestimonials && (filter === "all" || filter === "testimonials"),
      published: tPub,
      draft: tHidden,
      icon: <MessageSquareQuote size={15} />,
    },
  ].filter((s) => s.visible);

  const gridColsClass =
    series.length === 1
      ? "grid-cols-1"
      : series.length === 2
        ? "grid-cols-1 sm:grid-cols-2"
        : "grid-cols-1 sm:grid-cols-3";

  const summaryItems = [
    ...(hasProducts
      ? [
          {
            key: "products",
            icon: <Package size={15} className="text-[#1F3A0B]" />,
            label: "Live Catalogue",
            value: `${pPub} units`,
          },
        ]
      : []),
    ...(hasBlog
      ? [
          {
            key: "blog",
            icon: <FileText size={15} className="text-[#333333]" />,
            label: "Live Articles",
            value: `${bPub} posts`,
          },
        ]
      : []),
    ...(hasTestimonials
      ? [
          {
            key: "testimonials",
            icon: <MessageSquareQuote size={15} className="text-[#92400E]" />,
            label: "Client Reviews",
            value: `${tPub} published`,
          },
        ]
      : []),
    {
      key: "pipeline",
      icon: <CheckCircle2 size={15} className="text-[#1F3A0B]" />,
      label: "Draft / Hidden",
      value: `${totalDraft} pending`,
    },
  ];

  const summaryGridCols =
    summaryItems.length <= 2
      ? "grid-cols-2"
      : summaryItems.length === 3
        ? "grid-cols-1 sm:grid-cols-3"
        : "grid-cols-2 sm:grid-cols-4";

  return (
    <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 sm:p-6 shadow-xs flex flex-col justify-between h-full">
      <div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#7BB042]" />
              <h2
                className="text-base sm:text-lg font-bold text-black tracking-tight"
                style={{ fontFamily: "'Space Grotesk', sans-serif" }}
              >
                Catalogue &amp; Content Overview
              </h2>
            </div>
            <p className="text-xs text-[#6B7280] mt-0.5">
              Published catalogue and editorial assets compared against drafts and hidden items
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 bg-[#F4F4F5] p-1 rounded-xl self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setFilter("all")}
              className={`no-btn-slide px-3 py-1 rounded-lg text-xs transition cursor-pointer ${
                filter === "all"
                  ? "bg-[#47701E] text-white font-semibold shadow-xs"
                  : "text-[#4B5563] font-semibold hover:text-black"
              }`}
            >
              All
            </button>
            {hasProducts && (
              <button
                type="button"
                onClick={() => setFilter("products")}
                className={`no-btn-slide px-3 py-1 rounded-lg text-xs transition cursor-pointer ${
                  filter === "products"
                    ? "bg-[#47701E] text-white font-semibold shadow-xs"
                    : "text-[#4B5563] font-semibold hover:text-black"
                }`}
              >
                Products
              </button>
            )}
            {hasBlog && (
              <button
                type="button"
                onClick={() => setFilter("blog")}
                className={`no-btn-slide px-3 py-1 rounded-lg text-xs transition cursor-pointer ${
                  filter === "blog"
                    ? "bg-[#47701E] text-white font-semibold shadow-xs"
                    : "text-[#4B5563] font-semibold hover:text-black"
                }`}
              >
                Blog
              </button>
            )}
            {hasTestimonials && (
              <button
                type="button"
                onClick={() => setFilter("testimonials")}
                className={`no-btn-slide px-3 py-1 rounded-lg text-xs transition cursor-pointer ${
                  filter === "testimonials"
                    ? "bg-[#47701E] text-white font-semibold shadow-xs"
                    : "text-[#4B5563] font-semibold hover:text-black"
                }`}
              >
                Testimonials
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs mb-6">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-sm bg-[#7BB042]" />
            <span className="font-semibold text-black">Published Assets</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-sm bg-[#333333]" />
            <span className="font-medium text-[#6B7280]">Draft / Hidden Assets</span>
          </div>
          <div className="sm:ml-auto text-xs text-[#6B7280]">
            Publish rate: <span className="font-bold text-black">{publishRateLabel}</span>
          </div>
        </div>

        {series.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#6B7280]">
            No content sections assigned to your account.
          </div>
        ) : (
          <div className="space-y-6 my-4">
            <div className={`grid ${gridColsClass} gap-5 pt-2 pb-2`}>
              {series.map((item) => {
                const pubHeight =
                  item.published === 0 ? 4 : Math.max(12, Math.round((item.published / maxVal) * 140));
                const draftHeight =
                  item.draft === 0 ? 4 : Math.max(12, Math.round((item.draft / maxVal) * 140));

                return (
                  <div
                    key={item.id}
                    className="flex flex-col items-center bg-[#F8F9FA] rounded-xl p-4 border border-[#E5E7EB]/80"
                  >
                    <div className="h-40 flex items-end justify-center gap-3 w-full px-2 sm:px-3 border-b border-[#E5E7EB] pb-2">
                      <div className="flex flex-col items-center gap-1.5 flex-1 max-w-[48px]">
                        <span
                          className="text-xs font-bold text-black"
                          style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                        >
                          {item.published}
                        </span>
                        <div
                          style={{ height: `${pubHeight}px` }}
                          className={`w-full rounded-t-md transition-all duration-300 ${
                            item.published === 0 ? "bg-[#E5E7EB]" : "bg-[#7BB042]"
                          }`}
                          title={`${item.label} Published: ${item.published}`}
                        />
                      </div>

                      <div className="flex flex-col items-center gap-1.5 flex-1 max-w-[48px]">
                        <span
                          className="text-xs font-semibold text-[#6B7280]"
                          style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                        >
                          {item.draft}
                        </span>
                        <div
                          style={{ height: `${draftHeight}px` }}
                          className={`w-full rounded-t-md transition-all duration-300 ${
                            item.draft === 0 ? "bg-[#E5E7EB]" : "bg-[#333333]"
                          }`}
                          title={`${item.label} Draft/Hidden: ${item.draft}`}
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 mt-3 text-xs font-bold text-black">
                      <span className="text-[#6B7280]">{item.icon}</span>
                      <span>{item.label}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className={`mt-4 pt-4 border-t border-[#F3F4F6] grid ${summaryGridCols} gap-3 text-xs`}>
        {summaryItems.map((item) => (
          <div key={item.key} className="flex items-center gap-2">
            {item.icon}
            <div>
              <p className="text-[10px] text-[#6B7280] uppercase tracking-wider font-semibold">
                {item.label}
              </p>
              <p className="font-bold text-black">{item.value}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
