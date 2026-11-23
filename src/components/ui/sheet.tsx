"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { AlertTriangle, Maximize2, X } from "lucide-react";
import { getFocusableElements } from "./dialog";

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  fullViewHref?: string;
  fullViewLabel?: string;
  headerActions?: ReactNode;
  size?: "md" | "lg" | "xl";
  hasUnsavedChanges?: boolean;
  closeDisabled?: boolean;
  children: ReactNode;
  footer?: ReactNode;
}

const SHEET_WIDTHS: Record<NonNullable<SheetProps["size"]>, string> = {
  md: "sm:max-w-[460px]",
  lg: "sm:max-w-[540px]",
  xl: "sm:max-w-[660px]",
};

export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  fullViewHref,
  fullViewLabel = "Open in full view",
  headerActions,
  size = "lg",
  hasUnsavedChanges = false,
  closeDisabled = false,
  children,
  footer,
}: SheetProps) {
  const titleId = useId();
  const descId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  const requestClose = () => {
    if (closeDisabled) return;
    if (hasUnsavedChanges && !confirmDiscardOpen) {
      setConfirmDiscardOpen(true);
      return;
    }
    setConfirmDiscardOpen(false);
    onClose();
  };

  const showDiscardPrompt = open && hasUnsavedChanges && confirmDiscardOpen;

  useEffect(() => {
    if (!open) {
      return;
    }

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const timer = window.setTimeout(() => {
      const focusables = getFocusableElements(panelRef.current);
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        panelRef.current?.focus();
      }
    }, 10);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        if (closeDisabled) return;
        if (hasUnsavedChanges && !confirmDiscardOpen) {
          setConfirmDiscardOpen(true);
          return;
        }
        setConfirmDiscardOpen(false);
        onClose();
        return;
      }

      if (e.key === "Tab" && panelRef.current) {
        const focusables = getFocusableElements(panelRef.current);
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;

        if (e.shiftKey) {
          if (active === first || !panelRef.current.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else if (active === last || !panelRef.current.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      const prev = previousFocusRef.current;
      if (prev && typeof prev.focus === "function" && prev.isConnected) {
        window.requestAnimationFrame(() => prev.focus());
      }
    };
  }, [open, closeDisabled, hasUnsavedChanges, confirmDiscardOpen, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end items-end sm:items-stretch" role="presentation">
      {/* Backdrop dimming the underlying table/grid */}
      <div
        className="fixed inset-0 bg-black/40 transition-opacity"
        aria-hidden="true"
        onClick={requestClose}
      />

      {/* Right Slide-over Drawer (morphs cleanly into bottom-sheet drawer on mobile) */}
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={subtitle ? descId : undefined}
        tabIndex={-1}
        className={`relative z-10 w-full ${SHEET_WIDTHS[size]} h-[90dvh] sm:h-dvh bg-white border-t sm:border-t-0 sm:border-l border-[#E5E7EB] rounded-t-2xl sm:rounded-none flex flex-col overflow-hidden focus:outline-none`}
      >
        {/* Drawer Header matching quick-view pattern */}
        <div className="px-5 py-4 border-b border-[#E5E7EB] bg-white flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="text-base font-bold text-black tracking-tight truncate"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              {title}
            </h2>
            {subtitle && (
              <p id={descId} className="text-xs text-[#6B7280] truncate mt-0.5">
                {subtitle}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {headerActions}
            {fullViewHref && (
              <Link
                href={fullViewHref}
                onClick={onClose}
                className="no-btn-slide inline-flex items-center gap-1.5 text-xs font-medium text-[#374151] bg-white border border-[#E5E7EB] hover:bg-[#F9FAFB] hover:text-black rounded-lg px-2.5 py-1.5 transition"
              >
                <Maximize2 size={12} />
                <span className="hidden xs:inline">{fullViewLabel}</span>
                <span className="xs:hidden">Full view</span>
              </Link>
            )}
            <button
              type="button"
              onClick={requestClose}
              disabled={closeDisabled}
              aria-label="Close drawer"
              className="no-btn-slide w-8 h-8 rounded-lg flex items-center justify-center text-[#6B7280] hover:text-black hover:bg-[#F3F4F6] disabled:opacity-40 transition cursor-pointer"
            >
              <X size={17} />
            </button>
          </div>
        </div>

        {/* Unsaved Changes Banner */}
        {showDiscardPrompt && (
          <div className="px-5 py-3 bg-[#FFFBEB] border-b border-[#FDE68A] flex flex-wrap items-center justify-between gap-2 text-xs text-[#92400E] shrink-0">
            <div className="flex items-center gap-2 font-medium">
              <AlertTriangle size={14} className="text-[#D97706] shrink-0" />
              <span>Unsaved changes will be lost.</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDiscardOpen(false)}
                className="no-btn-slide px-2.5 py-1 rounded-md border border-[#FCD34D] bg-white text-[#92400E] font-medium cursor-pointer"
              >
                Continue editing
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDiscardOpen(false);
                  onClose();
                }}
                className="no-btn-slide px-2.5 py-1 rounded-md bg-[#B3261E] text-white font-semibold cursor-pointer"
              >
                Discard
              </button>
            </div>
          </div>
        )}

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 bg-white space-y-5">{children}</div>

        {/* Sticky Bottom Action Bar */}
        {footer && (
          <div className="px-5 py-3.5 border-t border-[#E5E7EB] bg-white flex flex-wrap items-center justify-between gap-2.5 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
