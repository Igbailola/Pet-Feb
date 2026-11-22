"use client";

import { Package, FileText, MessageSquareQuote, ShieldCheck } from "lucide-react";
import { MetricStrip, type MetricStripItem } from "./ui";

interface SummaryCardsProps {
  productsStats?: {
    published: number;
    draft: number;
    outOfStock: number;
    total: number;
  };
  productsFailed?: boolean;
  accessoriesCount?: number;
  blogStats?: {
    published: number;
    draft: number;
    total: number;
  };
  blogFailed?: boolean;
  testimonialsStats?: {
    published: number;
    hidden: number;
    total: number;
  };
  testimonialsFailed?: boolean;
  verificationsStats?: {
    pending: number;
    approved?: number;
    total: number;
  };
  verificationsFailed?: boolean;
  oldestWaitTime?: string | null;
  hasProducts: boolean;
  hasBlog: boolean;
  hasTestimonials: boolean;
  hasVerifications: boolean;
}

export function OverviewSummaryCards({
  productsStats,
  productsFailed = false,
  accessoriesCount,
  blogStats,
  blogFailed = false,
  testimonialsStats,
  testimonialsFailed = false,
  verificationsStats,
  verificationsFailed = false,
  oldestWaitTime,
  hasProducts,
  hasBlog,
  hasTestimonials,
  hasVerifications,
}: SummaryCardsProps) {
  const items: MetricStripItem[] = [];

  if (hasProducts) {
    if (productsFailed || !productsStats) {
      items.push({
        key: "products",
        label: "Products",
        value: "—",
        subtext: "Unable to load products",
        icon: <Package size={16} />,
        statusDot: "red",
        statusText: "Unavailable",
        href: "/admin/products",
      });
    } else {
      const { published, draft, outOfStock, total } = productsStats;
      const accSuffix =
        typeof accessoriesCount === "number"
          ? ` · ${accessoriesCount} ${accessoriesCount === 1 ? "accessory" : "accessories"}`
          : "";
      items.push({
        key: "products",
        label: "Products",
        value: `${published} / ${total}`,
        unit: "published",
        subtext: `${draft} draft${accSuffix}`,
        icon: <Package size={16} />,
        statusDot: total === 0 ? "neutral" : outOfStock > 0 ? "red" : "green",
        statusText:
          total === 0 ? "Empty" : outOfStock > 0 ? `${outOfStock} out of stock` : "All in stock",
        href: "/admin/products",
      });
    }
  }

  if (hasBlog) {
    if (blogFailed || !blogStats) {
      items.push({
        key: "blog",
        label: "Published Journal Posts",
        value: "—",
        subtext: "Unable to load journal",
        icon: <FileText size={16} />,
        statusDot: "red",
        statusText: "Unavailable",
        href: "/admin/blog",
      });
    } else {
      const { published, draft, total } = blogStats;
      items.push({
        key: "blog",
        label: "Published Journal Posts",
        value: published,
        subtext: total === 0 ? "No articles yet" : `${draft} draft · ${total} total`,
        icon: <FileText size={16} />,
        href: "/admin/blog",
      });
    }
  }

  if (hasTestimonials) {
    if (testimonialsFailed || !testimonialsStats) {
      items.push({
        key: "testimonials",
        label: "Published Testimonials",
        value: "—",
        subtext: "Unable to load testimonials",
        icon: <MessageSquareQuote size={16} />,
        statusDot: "red",
        statusText: "Unavailable",
        href: "/admin/testimonials",
      });
    } else {
      const { published, hidden, total } = testimonialsStats;
      items.push({
        key: "testimonials",
        label: "Published Testimonials",
        value: published,
        subtext: total === 0 ? "No reviews yet" : `${hidden} hidden · ${total} total`,
        icon: <MessageSquareQuote size={16} />,
        href: "/admin/testimonials",
      });
    }
  }

  if (hasVerifications) {
    if (verificationsFailed || !verificationsStats) {
      items.push({
        key: "verifications",
        label: "Pending Verifications",
        value: "—",
        subtext: "Unable to load queue",
        icon: <ShieldCheck size={16} />,
        statusDot: "red",
        statusText: "Unavailable",
        href: "/admin/verifications",
      });
    } else {
      const { pending, approved = 0, total } = verificationsStats;
      items.push({
        key: "verifications",
        label: "Pending Verifications",
        value: pending,
        subtext:
          total === 0
            ? "No submissions yet"
            : pending > 0 && oldestWaitTime
              ? `Oldest ${oldestWaitTime}`
              : `${approved} approved of ${total}`,
        icon: <ShieldCheck size={16} />,
        statusDot: pending > 0 ? "amber" : "green",
        statusText: pending > 0 ? "Needs review" : "Queue clear",
        href: "/admin/verifications",
      });
    }
  }

  return <MetricStrip items={items} />;
}
