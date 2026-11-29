"use client";

import {
  Check,
  AlertCircle,
  Loader2,
  ChevronRight,
  ChevronLeft,
  ArrowUpDown,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { deriveProcessedImageVariants } from "@/services/media/formats";
import { useToast } from "./toast";

// ─── Status banner (retained for backward compatibility, but toasts used primarily) ────
function StatusBannerInner({ success, error }: { success?: boolean; error?: string }) {
  const [visible, setVisible] = useState(Boolean(success || error));

  useEffect(() => {
    if (!success) return;
    const t = setTimeout(() => setVisible(false), 3000);
    return () => clearTimeout(t);
  }, [success]);

  if (!visible) return null;

  if (success) {
    return (
      <div className="flex items-center gap-2 bg-[#E8F3DA] text-[#1F3A0B] text-sm rounded-lg px-4 py-3 mb-4">
        <Check size={16} /> Saved successfully
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center gap-2 bg-[#FCE8E6] text-[#B3261E] text-sm rounded-lg px-4 py-3 mb-4">
        <AlertCircle size={16} /> {error}
      </div>
    );
  }

  return null;
}

export function StatusBanner({ success, error }: { success?: boolean; error?: string }) {
  return (
    <StatusBannerInner
      key={`${Boolean(success)}-${error ?? ""}`}
      success={success}
      error={error}
    />
  );
}

// ─── Submit button with loader ────────────────────────────────
export function SubmitButton({ pending, label = "Save" }: { pending: boolean; label?: string }) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="no-btn-slide inline-flex items-center justify-center gap-2 bg-[#47701E] text-white font-semibold rounded-[8px] px-4 py-2.5 min-h-[44px] text-[14px] hover:bg-[#3B5E18] active:bg-[#2F4B13] focus:outline-none focus:ring-2 focus:ring-[#47701E] focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer"
    >
      {pending && <Loader2 size={15} className="animate-spin" />}
      {pending ? "Saving…" : label}
    </button>
  );
}

// ─── Delete button with confirm and toast ─────────────────────
export function DeleteButton({
  onDelete,
  label = "Delete",
  itemName = "Item",
}: {
  onDelete: () => Promise<void>;
  label?: string;
  itemName?: string;
}) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const { showToast } = useToast();

  if (confirming) {
    return (
      <div className="inline-flex items-center gap-2">
        <span className="text-xs text-[#B3261E] font-medium">Confirm?</span>
        <button
          type="button"
          onClick={async () => {
            try {
              setDeleting(true);
              await onDelete();
              showToast(`${itemName} deleted successfully`, "success");
            } catch (err: unknown) {
              const msg = err instanceof Error ? err.message : "Failed to delete";
              showToast(msg, "error");
            } finally {
              setDeleting(false);
              setConfirming(false);
            }
          }}
          disabled={deleting}
          className="no-btn-slide text-xs font-semibold text-white bg-[#B3261E] rounded-lg px-3 py-1.5 min-h-[36px] hover:bg-red-700 disabled:opacity-50 transition cursor-pointer"
        >
          {deleting ? "Deleting…" : "Yes, delete"}
        </button>
        <button
          type="button"
          onClick={() => setConfirming(false)}
          className="no-btn-slide text-xs font-semibold text-[#333333] bg-[#F2F2F2] rounded-lg px-3 py-1.5 min-h-[36px] hover:bg-[#D9D9D9] transition cursor-pointer"
        >
          Cancel
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setConfirming(true)}
      className="no-btn-slide text-sm font-semibold text-[#B3261E] hover:underline transition cursor-pointer py-1"
    >
      {label}
    </button>
  );
}

// ─── Form field ───────────────────────────────────────────────
export function FormField({
  label,
  name,
  type = "text",
  defaultValue,
  required,
  placeholder,
  children,
  onChange,
}: {
  label: string;
  name: string;
  type?: string;
  defaultValue?: string | number;
  required?: boolean;
  placeholder?: string;
  children?: React.ReactNode;
  onChange?: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
}) {
  if (children) {
    return (
      <div>
        <label htmlFor={name} className="block text-xs font-semibold text-[#333333] mb-1.5">
          {label}
        </label>
        {children}
      </div>
    );
  }

  if (type === "textarea") {
    return (
      <div>
        <label htmlFor={name} className="block text-xs font-semibold text-[#333333] mb-1.5">
          {label}
        </label>
        <textarea
          id={name}
          name={name}
          defaultValue={defaultValue}
          required={required}
          placeholder={placeholder}
          rows={4}
          onChange={onChange}
          className="w-full rounded-lg border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-sm text-[#333333] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#47701E]/20 focus:border-[#47701E] transition"
        />
      </div>
    );
  }

  return (
    <div>
      <label htmlFor={name} className="block text-xs font-semibold text-[#333333] mb-1.5">
        {label}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        defaultValue={defaultValue}
        required={required}
        placeholder={placeholder}
        step={type === "number" ? "0.01" : undefined}
        onChange={onChange}
        className="w-full min-h-[42px] rounded-lg border border-[#D1D5DB] bg-white px-3.5 py-2 text-sm text-[#333333] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#47701E]/20 focus:border-[#47701E] transition"
      />
    </div>
  );
}

// ─── Status badge (Untitled UI dot-pill style) ────────────────
const STATUS_CONFIG: Record<
  string,
  { style: string; dot: string; label?: string }
> = {
  published: {
    style: "bg-[#F1F7EA] text-[#23410C] border-[#D4E8BE]",
    dot: "bg-[#47701E]",
    label: "Published",
  },
  verified: {
    style: "bg-[#F1F7EA] text-[#23410C] border-[#D4E8BE]",
    dot: "bg-[#47701E]",
    label: "Verified",
  },
  approved: {
    style: "bg-[#F1F7EA] text-[#23410C] border-[#D4E8BE]",
    dot: "bg-[#47701E]",
    label: "Approved",
  },
  active: {
    style: "bg-[#F1F7EA] text-[#23410C] border-[#D4E8BE]",
    dot: "bg-[#47701E]",
    label: "Active",
  },
  completed: {
    style: "bg-[#F1F7EA] text-[#23410C] border-[#D4E8BE]",
    dot: "bg-[#47701E]",
    label: "Completed",
  },
  in_stock: {
    style: "bg-[#F1F7EA] text-[#23410C] border-[#D4E8BE]",
    dot: "bg-[#47701E]",
    label: "In stock",
  },
  pending: {
    style: "bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]",
    dot: "bg-[#D97706]",
    label: "Pending",
  },
  hidden: {
    style: "bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]",
    dot: "bg-[#D97706]",
    label: "Hidden",
  },
  draft: {
    style: "bg-[#F9FAFB] text-[#4B5563] border-[#E5E7EB]",
    dot: "bg-[#9CA3AF]",
    label: "Draft",
  },
  not_started: {
    style: "bg-[#F9FAFB] text-[#4B5563] border-[#E5E7EB]",
    dot: "bg-[#9CA3AF]",
    label: "Not started",
  },
  inactive: {
    style: "bg-[#F9FAFB] text-[#4B5563] border-[#E5E7EB]",
    dot: "bg-[#9CA3AF]",
    label: "Inactive",
  },
  rejected: {
    style: "bg-[#FEF2F2] text-[#B3261E] border-[#FECACA]",
    dot: "bg-[#DC2626]",
    label: "Rejected",
  },
  out_of_stock: {
    style: "bg-[#FEF2F2] text-[#B3261E] border-[#FECACA]",
    dot: "bg-[#DC2626]",
    label: "Out of stock",
  },
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const normalized = status.toLowerCase();
  const config = STATUS_CONFIG[normalized];
  const style = config?.style ?? "bg-[#F9FAFB] text-[#4B5563] border-[#E5E7EB]";
  const dot = config?.dot ?? "bg-[#9CA3AF]";
  const display =
    label ??
    config?.label ??
    (status.charAt(0).toUpperCase() + status.slice(1).replace(/_/g, " "));

  return (
    <span
      className={`inline-flex items-center gap-1.5 h-[26px] px-3 rounded-full text-[12px] font-medium border whitespace-nowrap leading-none ${style}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dot}`} aria-hidden="true" />
      <span>{display}</span>
    </span>
  );
}

// ─── Breadcrumbs ──────────────────────────────────────────────
export function Breadcrumbs({
  items,
}: {
  items: { label: string; href?: string }[];
}) {
  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[#6B7280] mb-3">
      <Link href="/admin" className="hover:text-black transition">
        Dashboard
      </Link>
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <span key={idx} className="flex items-center gap-1.5">
            <ChevronRight size={12} className="text-[#9CA3AF]" />
            {item.href && !isLast ? (
              <Link href={item.href} className="hover:text-black transition">
                {item.label}
              </Link>
            ) : (
              <span className="font-bold text-black truncate max-w-[200px] sm:max-w-none">
                {item.label}
              </span>
            )}
          </span>
        );
      })}
    </nav>
  );
}

// ─── Page header (top bar owns breadcrumbs; PageHeader stays clean & focused) ──
export function PageHeader({
  title,
  description,
  action,
  breadcrumbs: _breadcrumbs,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  breadcrumbs?: { label: string; href?: string }[];
}) {
  void _breadcrumbs;
  return (
    <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <div className="min-w-0">
        <h1
          className="text-xl sm:text-[22px] font-bold text-black tracking-tight leading-tight"
          style={{ fontFamily: "'Space Grotesk', sans-serif" }}
        >
          {title}
        </h1>
        {description && <p className="text-[#6B7280] text-xs sm:text-sm mt-1">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

// ─── Unified horizontal MetricStrip (Uxerflow / CRM Pro inspired) ─────────
export interface MetricStripItem {
  key: string;
  label: string;
  value: string | number;
  unit?: string;
  subtext?: string;
  icon?: React.ReactNode;
  statusDot?: "green" | "amber" | "red" | "neutral";
  statusText?: string;
  href?: string;
}

const DOT_TONES: Record<"green" | "amber" | "red" | "neutral", string> = {
  green: "bg-[#47701E]",
  amber: "bg-[#D97706]",
  red: "bg-[#DC2626]",
  neutral: "bg-[#9CA3AF]",
};

export function MetricStrip({ items }: { items: MetricStripItem[] }) {
  if (items.length === 0) return null;

  const colsClass =
    items.length === 1
      ? "grid-cols-1"
      : items.length === 2
        ? "grid-cols-1 sm:grid-cols-2"
        : items.length === 3
          ? "grid-cols-1 sm:grid-cols-3"
          : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4";

  return (
    <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
      <div
        className={`grid ${colsClass} divide-y sm:divide-y-0 sm:divide-x divide-[#F3F4F6]`}
      >
        {items.map((item) => {
          const inner = (
            <div className="p-5 flex flex-col justify-between h-full">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="text-xs font-medium text-[#6B7280] truncate">{item.label}</span>
                {item.icon && <span className="text-[#9CA3AF] shrink-0">{item.icon}</span>}
              </div>

              <div className="flex items-baseline gap-1.5">
                <span
                  className="text-2xl font-bold text-black tracking-tight"
                  style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                >
                  {item.value}
                </span>
                {item.unit && <span className="text-xs text-[#6B7280]">{item.unit}</span>}
              </div>

              {(item.subtext || item.statusText) && (
                <div className="mt-2 flex items-center justify-between gap-2 text-xs text-[#6B7280]">
                  {item.subtext ? <span className="truncate">{item.subtext}</span> : <span />}
                  {item.statusText && (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#374151] shrink-0">
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${DOT_TONES[item.statusDot ?? "neutral"]}`}
                        aria-hidden="true"
                      />
                      {item.statusText}
                    </span>
                  )}
                </div>
              )}
            </div>
          );

          if (item.href) {
            return (
              <Link
                key={item.key}
                href={item.href}
                className="no-btn-slide block hover:bg-[#FAFAFA] transition focus:outline-none focus:bg-[#F9FAFB]"
              >
                {inner}
              </Link>
            );
          }

          return <div key={item.key}>{inner}</div>;
        })}
      </div>
    </div>
  );
}

// ─── Quick action button ──────────────────────────────────────
export function QuickActionButton({
  href,
  label,
  icon,
  variant = "secondary",
}: {
  href: string;
  label: string;
  icon?: React.ReactNode;
  variant?: "primary" | "secondary";
}) {
  const variantClass =
    variant === "primary"
      ? "bg-[#47701E] hover:bg-[#3B5E18] active:bg-[#2F4B13] text-white font-semibold border border-[#3B5E18]"
      : "bg-white hover:bg-[#F8F9FA] hover:border-[#D1D5DB] text-[#111827] font-medium border border-[#E5E7EB]";

  return (
    <Link
      href={href}
      className={`no-btn-slide inline-flex items-center justify-center gap-2 text-xs sm:text-sm px-3.5 py-2 min-h-[38px] rounded-lg transition whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-[#47701E] focus:ring-offset-1 ${variantClass}`}
    >
      {icon}
      <span>{label}</span>
    </Link>
  );
}

// ─── KPI / statistic card ─────────────────────────────────────
const KPI_BADGE_TONES: Record<"green" | "amber" | "red" | "neutral", string> = {
  green: "bg-[#E8F3DA] text-[#1F3A0B] border-[#C3E49E]",
  amber: "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]",
  red: "bg-[#FCE8E6] text-[#B3261E] border-[#F8B4B4]",
  neutral: "bg-[#F3F4F6] text-[#333333] border-[#E5E7EB]",
};

export function KpiCard({
  title,
  value,
  unit,
  icon,
  iconTone = "green",
  badge,
  badgeTone = "neutral",
  subtext,
  progressSegments,
  progressTone = "green",
  href,
}: {
  title: string;
  value: string | number;
  unit?: string;
  icon: React.ReactNode;
  iconTone?: "green" | "amber" | "neutral";
  badge?: string;
  badgeTone?: "green" | "amber" | "red" | "neutral";
  subtext?: string;
  progressSegments?: number;
  progressTone?: "green" | "amber" | "red";
  href?: string;
}) {
  const iconBgClass =
    iconTone === "amber"
      ? "bg-[#FFF8E6] text-[#92400E]"
      : iconTone === "neutral"
        ? "bg-[#F3F4F6] text-[#4B5563]"
        : "bg-[#F1F7EA] text-[#47701E]";

  const content = (
    <div className="flex flex-col justify-between h-full">
      <div className="flex items-center justify-between gap-2 mb-3">
        <span className="text-xs font-medium text-[#6B7280] truncate">{title}</span>
        <div
          className={`w-8 h-8 rounded-lg ${iconBgClass} flex items-center justify-center shrink-0`}
        >
          {icon}
        </div>
      </div>

      <div className="flex items-baseline gap-1.5 mb-2">
        <span
          className="text-2xl font-bold text-black tracking-tight"
          style={{ fontFamily: "'Space Grotesk', sans-serif" }}
        >
          {value}
        </span>
        {unit && <span className="text-xs font-medium text-[#6B7280]">{unit}</span>}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 min-h-[22px]">
        {subtext ? <p className="text-xs text-[#6B7280] truncate">{subtext}</p> : <span />}
        {badge && (
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${KPI_BADGE_TONES[badgeTone]}`}
          >
            {badge}
          </span>
        )}
      </div>
    </div>
  );

  void progressSegments;
  void progressTone;

  if (href) {
    return (
      <Link
        href={href}
        className="no-btn-slide group bg-white rounded-xl border border-[#E5E7EB] p-5 hover:border-[#C3E49E] transition flex flex-col justify-between focus:outline-none focus:ring-2 focus:ring-[#47701E]"
      >
        {content}
      </Link>
    );
  }

  return (
    <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 flex flex-col justify-between">
      {content}
    </div>
  );
}

// ─── Empty state ──────────────────────────────────────────────
export function EmptyState({
  title,
  message,
  icon,
  action,
  compact = false,
  embedded = false,
}: {
  title?: string;
  message: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  compact?: boolean;
  embedded?: boolean;
}) {
  return (
    <div
      className={`text-center px-4 ${
        embedded
          ? "py-8 bg-transparent"
          : `bg-white rounded-xl border border-[#E5E7EB] ${compact ? "py-8" : "py-12"}`
      }`}
    >
      {icon && (
        <div className="w-10 h-10 rounded-xl bg-[#F3F4F6] text-[#333333] flex items-center justify-center mx-auto mb-3">
          {icon}
        </div>
      )}
      {title && (
        <p
          className="text-sm font-bold text-black mb-1"
          style={{ fontFamily: "'Space Grotesk', sans-serif" }}
        >
          {title}
        </p>
      )}
      <p className={`text-[#6B7280] text-sm max-w-md mx-auto ${action ? "mb-4" : ""}`}>
        {message}
      </p>
      {action}
    </div>
  );
}

// ─── Error state ──────────────────────────────────────────────
export function ErrorState({
  title = "Unable to load dashboard data",
  message,
  onRetry,
  retryHref,
  retryLabel = "Try again",
  compact = false,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryHref?: string;
  retryLabel?: string;
  compact?: boolean;
}) {
  if (compact) {
    return (
      <div
        role="alert"
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#F8B4B4] bg-[#FCE8E6] px-4 py-3 text-[#B3261E]"
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <AlertTriangle size={18} className="shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-bold text-black">{title}</p>
            <p className="text-xs text-[#7F1D1D] mt-0.5">{message}</p>
          </div>
        </div>
        {(onRetry || retryHref) && (
          <div className="shrink-0">
            {onRetry ? (
              <button
                type="button"
                onClick={onRetry}
                className="no-btn-slide inline-flex items-center gap-1.5 rounded-lg bg-[#47701E] hover:bg-[#3B5E18] text-white text-xs font-semibold px-3 py-1.5 transition cursor-pointer"
              >
                <RefreshCw size={13} />
                {retryLabel}
              </button>
            ) : retryHref ? (
              <Link
                href={retryHref}
                className="no-btn-slide inline-flex items-center gap-1.5 rounded-lg bg-[#47701E] hover:bg-[#3B5E18] text-white text-xs font-semibold px-3 py-1.5 transition"
              >
                <RefreshCw size={13} />
                {retryLabel}
              </Link>
            ) : null}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center text-center py-12 px-6 bg-white rounded-xl border border-[#F8B4B4]"
    >
      <div className="w-12 h-12 rounded-xl bg-[#FCE8E6] text-[#B3261E] flex items-center justify-center mb-4">
        <AlertTriangle size={24} />
      </div>
      <h2
        className="text-lg font-bold text-black mb-1.5"
        style={{ fontFamily: "'Space Grotesk', sans-serif" }}
      >
        {title}
      </h2>
      <p className="text-sm text-[#6B7280] max-w-md mb-5 leading-relaxed">{message}</p>
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="no-btn-slide inline-flex items-center gap-2 rounded-lg bg-[#47701E] hover:bg-[#3B5E18] text-white text-xs sm:text-sm font-semibold px-4 py-2 min-h-[40px] transition cursor-pointer"
          >
            <RefreshCw size={15} />
            {retryLabel}
          </button>
        )}
        {retryHref && !onRetry && (
          <Link
            href={retryHref}
            className="no-btn-slide inline-flex items-center gap-2 rounded-lg bg-[#47701E] hover:bg-[#3B5E18] text-white text-xs sm:text-sm font-semibold px-4 py-2 min-h-[40px] transition"
          >
            <RefreshCw size={15} />
            {retryLabel}
          </Link>
        )}
        <Link
          href="/admin"
          className="no-btn-slide inline-flex items-center gap-2 rounded-xl bg-white hover:bg-[#F3F4F6] text-[#333333] text-xs sm:text-sm font-semibold px-4 py-2.5 min-h-[40px] border border-[#E5E7EB] transition"
        >
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}

// ─── Loading state & KPI skeleton ─────────────────────────────
export function LoadingState({ label = "Loading operations data…" }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 bg-white rounded-xl border border-[#E5E7EB]">
      <Loader2 size={24} className="animate-spin text-[#1F3A0B] mb-2.5" />
      <p className="text-xs sm:text-sm font-medium text-[#6B7280]">{label}</p>
    </div>
  );
}

export function KpiGridSkeleton({ count = 4 }: { count?: number }) {
  const cols =
    count === 1
      ? "grid-cols-1"
      : count === 2
        ? "grid-cols-1 sm:grid-cols-2"
        : count === 3
          ? "grid-cols-1 sm:grid-cols-3"
          : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4";

  return (
    <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden animate-pulse">
      <div className={`grid ${cols} divide-y sm:divide-y-0 sm:divide-x divide-[#F3F4F6]`}>
        {Array.from({ length: count }).map((_, i) => (
          <div key={i} className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="h-3 w-24 bg-[#F3F4F6] rounded" />
              <div className="w-5 h-5 rounded bg-[#F3F4F6]" />
            </div>
            <div className="h-7 w-20 bg-[#F3F4F6] rounded" />
            <div className="h-3 w-32 bg-[#F3F4F6] rounded" />
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Table skeleton loader ───────────────────────────────────
export function TableSkeleton({
  rows = 5,
  cols = 4,
  embedded = false,
}: {
  rows?: number;
  cols?: number;
  embedded?: boolean;
}) {
  return (
    <div
      className={
        embedded
          ? "p-5 animate-pulse"
          : "bg-white rounded-xl border border-[#E5E7EB] p-5 animate-pulse"
      }
    >
      <div className="h-6 bg-[#F3F4F6] rounded-lg mb-4 w-1/3" />
      <div className="space-y-3">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="flex gap-4">
            {Array.from({ length: cols }).map((_, c) => (
              <div key={c} className="h-4 bg-[#F3F4F6] rounded-md flex-1" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Generic responsive DataTable ─────────────────────────────
export interface DataTableColumn<T> {
  key: string;
  header: string;
  className?: string;
  cell: (row: T) => React.ReactNode;
}

export function DataTable<T>({
  columns,
  data,
  rowKey,
  onRowClick,
  renderMobileCard,
  emptyTitle,
  emptyMessage = "No records found.",
  emptyIcon,
  emptyAction,
  loading = false,
  skeletonRows = 4,
}: {
  columns: DataTableColumn<T>[];
  data: T[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  renderMobileCard: (row: T) => React.ReactNode;
  emptyTitle?: string;
  emptyMessage?: string;
  emptyIcon?: React.ReactNode;
  emptyAction?: React.ReactNode;
  loading?: boolean;
  skeletonRows?: number;
}) {
  if (loading) {
    return <TableSkeleton embedded rows={skeletonRows} cols={Math.max(2, columns.length)} />;
  }

  if (data.length === 0) {
    return (
      <EmptyState
        embedded
        compact
        title={emptyTitle}
        message={emptyMessage}
        icon={emptyIcon}
        action={emptyAction}
      />
    );
  }

  return (
    <>
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[#6B7280] font-medium text-xs">
              {columns.map((col) => (
                <th key={col.key} className={`px-5 py-3 whitespace-nowrap ${col.className ?? ""}`}>
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F3F4F6]">
            {data.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={`hover:bg-[#F9FAFB] transition ${onRowClick ? "cursor-pointer" : ""}`}
              >
                {columns.map((col) => (
                  <td key={col.key} className={`px-5 py-3.5 ${col.className ?? ""}`}>
                    {col.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="md:hidden divide-y divide-[#F3F4F6]">
        {data.map((row) => (
          <div
            key={rowKey(row)}
            onClick={onRowClick ? () => onRowClick(row) : undefined}
            className={`p-4 ${onRowClick ? "cursor-pointer hover:bg-[#FAFAFA] transition" : ""}`}
          >
            {renderMobileCard(row)}
          </div>
        ))}
      </div>
    </>
  );
}

// ─── Pagination controls ─────────────────────────────────────
export function Pagination({
  currentPage,
  totalPages,
  onPageChange,
  totalItems,
  pageSize,
}: {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  totalItems?: number;
  pageSize?: number;
}) {
  if (totalPages <= 1) return null;

  const startItem = totalItems && pageSize ? (currentPage - 1) * pageSize + 1 : undefined;
  const endItem = totalItems && pageSize ? Math.min(currentPage * pageSize, totalItems) : undefined;

  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-5 py-3 bg-white border-t border-[#E5E7EB]">
      <div className="text-xs text-[#767676]">
        {startItem && endItem && totalItems ? (
          <span>
            Showing <span className="font-semibold text-black">{startItem}</span> to{" "}
            <span className="font-semibold text-black">{endItem}</span> of{" "}
            <span className="font-semibold text-black">{totalItems}</span> results
          </span>
        ) : (
          <span>
            Page <span className="font-semibold text-black">{currentPage}</span> of{" "}
            <span className="font-semibold text-black">{totalPages}</span>
          </span>
        )}
      </div>
      <div className="flex items-center gap-1 self-center sm:self-auto">
        <button
          type="button"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage <= 1}
          className="no-btn-slide inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-[#D9D9D9] text-xs font-semibold text-[#333333] hover:bg-[#F2F2F2] disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
        >
          <ChevronLeft size={14} /> Previous
        </button>
        {Array.from({ length: totalPages }).map((_, idx) => {
          const p = idx + 1;
          // Show first, last, and pages close to currentPage
          if (totalPages > 7 && Math.abs(p - currentPage) > 2 && p !== 1 && p !== totalPages) {
            if (p === 2 || p === totalPages - 1) {
              return (
                <span key={p} className="px-1 text-xs text-[#767676]">
                  …
                </span>
              );
            }
            return null;
          }
          return (
            <button
              key={p}
              type="button"
              onClick={() => onPageChange(p)}
              className={`no-btn-slide w-9 h-9 rounded-lg text-xs transition cursor-pointer ${
                currentPage === p
                  ? "bg-[#47701E] text-white font-semibold border border-[#3B5E18]"
                  : "text-[#5C5C5C] font-semibold hover:bg-[#F2F2F2]"
              }`}
            >
              {p}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage >= totalPages}
          className="no-btn-slide inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-[#D9D9D9] text-xs font-semibold text-[#333333] hover:bg-[#F2F2F2] disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
        >
          Next <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
}

// ─── Sort select control ─────────────────────────────────────
export function SortSelect<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (val: T) => void;
  options: { label: string; value: T }[];
}) {
  return (
    <div className="relative inline-flex items-center">
      <ArrowUpDown
        size={14}
        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#767676] pointer-events-none"
      />
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="pl-9 pr-8 py-1.5 h-9 bg-white rounded-lg border border-[#D1D5DB] text-xs font-medium text-[#374151] focus:outline-none focus:ring-2 focus:ring-[#47701E]/20 focus:border-[#47701E] transition appearance-none cursor-pointer"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      <ChevronRight
        size={12}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#767676] rotate-90 pointer-events-none"
      />
    </div>
  );
}

// ─── Unsaved changes hook ────────────────────────────────────
export function useUnsavedChanges(isDirty: boolean) {
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);

  // Intercept click on links if dirty
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (!isDirty) return;
      const target = (e.target as HTMLElement).closest("a");
      if (!target || !target.href || target.target === "_blank") return;

      const url = new URL(target.href);
      if (url.origin === window.location.origin && url.pathname !== window.location.pathname) {
        const confirmed = window.confirm("You have unsaved changes. Are you sure you want to leave?");
        if (!confirmed) {
          e.preventDefault();
          e.stopPropagation();
        }
      }
    };

    document.addEventListener("click", handleClick, true);
    return () => document.removeEventListener("click", handleClick, true);
  }, [isDirty]);
}

// ─── Thumbnail with broken-image graceful fallback ────────────
export function AdminThumbnail({
  src,
  alt,
  imgClassName,
  fallback,
}: {
  src?: string | null;
  alt: string;
  imgClassName: string;
  fallback: React.ReactNode;
}) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [imgIssue, setImgIssue] = useState<{ src: string; status: "fallback" | "failed" } | null>(
    null
  );

  const thumbUrl = src ? deriveProcessedImageVariants(src).thumbnailUrl ?? src : null;
  const activeIssue = src && imgIssue?.src === src ? imgIssue.status : null;
  const activeSrc = activeIssue === "fallback" ? src : thumbUrl;

  useEffect(() => {
    const el = imgRef.current;
    if (!el || !src) return;
    if (el.complete && el.naturalWidth === 0) {
      const t = setTimeout(() => {
        setImgIssue((prev) =>
          prev?.src === src && prev.status === "fallback"
            ? { src, status: "failed" }
            : activeSrc !== src
              ? { src, status: "fallback" }
              : { src, status: "failed" }
        );
      }, 0);
      return () => clearTimeout(t);
    }
  }, [activeSrc, src]);

  if (!activeSrc || activeIssue === "failed") return <>{fallback}</>;

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={imgRef}
      src={activeSrc}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => {
        if (!src) return;
        setImgIssue(
          activeIssue !== "fallback" && activeSrc !== src
            ? { src, status: "fallback" }
            : { src, status: "failed" }
        );
      }}
      className={imgClassName}
    />
  );
}
