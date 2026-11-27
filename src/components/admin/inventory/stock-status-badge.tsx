"use client";

import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  XCircle,
} from "lucide-react";
import type {
  InventoryMovementType,
  PublicStockStatus,
} from "@/services/inventory";

export function StockStatusBadge({
  status,
  compact = false,
}: {
  status: PublicStockStatus;
  compact?: boolean;
}) {
  const styles: Record<
    PublicStockStatus,
    { bg: string; text: string; border: string; label: string }
  > = {
    in_stock: {
      bg: "bg-[#E8F3DA]",
      text: "text-[#1F3A0B]",
      border: "border-[#C3E49E]",
      label: "In Stock",
    },
    few_left: {
      bg: "bg-[#FDF0CC]",
      text: "text-[#8A5A00]",
      border: "border-[#F5B82E]",
      label: "Few Left",
    },
    out_of_stock: {
      bg: "bg-[#FCE8E6]",
      text: "text-[#B3261E]",
      border: "border-[#F8B4B4]",
      label: "Out of Stock",
    },
  };

  const s = styles[status] ?? styles.in_stock;
  const Icon =
    status === "in_stock"
      ? CheckCircle2
      : status === "few_left"
      ? AlertTriangle
      : XCircle;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap ${
        compact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-0.5 text-xs"
      } ${s.bg} ${s.text} ${s.border}`}
    >
      <Icon size={compact ? 11 : 12} className="shrink-0" />
      <span>{s.label}</span>
    </span>
  );
}

export function UnverifiedStockBadge({ compact = false }: { compact?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border border-[#D1D5DB] bg-[#F3F4F6] text-[#333333] font-medium whitespace-nowrap ${
        compact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-0.5 text-xs"
      }`}
    >
      <HelpCircle size={compact ? 11 : 12} className="shrink-0 text-[#6B7280]" />
      <span>Unverified Stock</span>
    </span>
  );
}

const MOVEMENT_TYPE_META: Record<
  InventoryMovementType,
  { label: string; className: string }
> = {
  initial_stock_count: {
    label: "Initial Count",
    className: "bg-[#E8F3DA] text-[#1F3A0B] border-[#C3E49E]",
  },
  restock: {
    label: "Restock",
    className: "bg-[#E8F3DA] text-[#1F3A0B] border-[#C3E49E]",
  },
  manual_adjustment: {
    label: "Manual Adjustment",
    className: "bg-[#FDF0CC] text-[#8A5A00] border-[#F5B82E]",
  },
  authorized_reversal: {
    label: "Authorised Reversal",
    className: "bg-[#F3F4F6] text-[#333333] border-[#D1D5DB]",
  },
  order_payment_deduction: {
    label: "Order Deduction",
    className: "bg-[#FCE8E6] text-[#B3261E] border-[#F8B4B4]",
  },
  buy_small_dispatch_deduction: {
    label: "Buy Small Dispatch",
    className: "bg-[#FCE8E6] text-[#B3261E] border-[#F8B4B4]",
  },
};

export function MovementTypeBadge({ type }: { type: InventoryMovementType }) {
  const meta = MOVEMENT_TYPE_META[type] ?? {
    label: type.replace(/_/g, " "),
    className: "bg-[#F3F4F6] text-[#333333] border-[#D1D5DB]",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border whitespace-nowrap ${meta.className}`}
    >
      {meta.label}
    </span>
  );
}

export function formatLagosDate(iso?: string | null): string {
  if (!iso) return "Not yet counted";
  try {
    return new Intl.DateTimeFormat("en-NG", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "Africa/Lagos",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatLagosDateTime(iso?: string | null): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("en-NG", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Africa/Lagos",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}
