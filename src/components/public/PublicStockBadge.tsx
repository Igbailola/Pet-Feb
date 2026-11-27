"use client";

import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import {
  PUBLIC_STOCK_STATUS_META,
  resolvePublicStockStatus,
  type PublicStockStatus,
} from "@/services/inventory";

interface PublicStockBadgeProps {
  inStock?: boolean | null;
  stockStatus?: PublicStockStatus | string | null;
  size?: "sm" | "md";
  className?: string;
}

const BADGE_STYLES: Record<
  PublicStockStatus,
  { container: string; iconClass: string }
> = {
  in_stock: {
    container: "bg-[#E8F3DA] text-[#1F3A0B] border-[#C3E49E]",
    iconClass: "text-[#3F6B1A]",
  },
  few_left: {
    container: "bg-[#FDF0CC] text-[#8A5A00] border-[#F5B82E]",
    iconClass: "text-[#8A5A00]",
  },
  out_of_stock: {
    container: "bg-[#FCE8E6] text-[#B3261E] border-[#F8B4B4]",
    iconClass: "text-[#B3261E]",
  },
};

/**
 * Single authoritative public stock availability badge.
 * Displays ONLY the 3 approved statuses (In Stock, Few Left, Out of Stock)
 * with icon + text label and never exposes numeric warehouse quantities.
 */
export function PublicStockBadge({
  inStock,
  stockStatus,
  size = "sm",
  className = "",
}: PublicStockBadgeProps) {
  const status = resolvePublicStockStatus({
    in_stock: inStock,
    stock_status: stockStatus,
  });

  const meta = PUBLIC_STOCK_STATUS_META[status];
  const style = BADGE_STYLES[status];
  const Icon =
    status === "in_stock"
      ? CheckCircle2
      : status === "few_left"
      ? AlertTriangle
      : XCircle;

  const sizeClasses =
    size === "md"
      ? "px-3 py-1 text-xs gap-1.5"
      : "px-2.5 py-0.5 text-[11px] gap-1";

  return (
    <span
      role="status"
      aria-label={`Availability: ${meta.label}`}
      className={`inline-flex items-center rounded-full border font-heading font-bold whitespace-nowrap leading-none ${sizeClasses} ${style.container} ${className}`}
    >
      <Icon
        className={`${size === "md" ? "w-3.5 h-3.5" : "w-3 h-3"} shrink-0 ${style.iconClass}`}
        aria-hidden="true"
      />
      <span>{meta.label}</span>
    </span>
  );
}
