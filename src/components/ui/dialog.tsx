"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, X } from "lucide-react";

const FOCUSABLE_SELECTOR = [
  'a[href]:not([tabindex="-1"])',
  'button:not([disabled]):not([tabindex="-1"])',
  'textarea:not([disabled]):not([tabindex="-1"])',
  'input:not([disabled]):not([type="hidden"]):not([tabindex="-1"])',
  'select:not([disabled]):not([tabindex="-1"])',
  '[tabindex]:not([tabindex="-1"])',
].join(",");

export function getFocusableElements(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.hasAttribute("aria-hidden") && el.offsetParent !== null
  );
}

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  headerActions?: ReactNode;
  size?: "sm" | "md" | "lg" | "xl" | "2xl";
  hasUnsavedChanges?: boolean;
  closeDisabled?: boolean;
  children: ReactNode;
  footer?: ReactNode;
}

const SIZE_CLASSES: Record<NonNullable<DialogProps["size"]>, string> = {
  sm: "sm:max-w-md",
  md: "sm:max-w-lg",
  lg: "sm:max-w-2xl",
  xl: "sm:max-w-3xl",
  "2xl": "sm:max-w-4xl",
};

export function Dialog({
  open,
  onClose,
  title,
  subtitle,
  headerActions,
  size = "lg",
  hasUnsavedChanges = false,
  closeDisabled = false,
  children,
  footer,
}: DialogProps) {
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
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="presentation"
    >
      {/* Dimmed Backdrop */}
      <div
        className="fixed inset-0 bg-black/45 transition-opacity"
        aria-hidden="true"
        onClick={requestClose}
      />

      {/* Centered Dialog Surface */}
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={subtitle ? descId : undefined}
        tabIndex={-1}
        className={`relative z-10 w-full ${SIZE_CLASSES[size]} bg-white border border-[#E5E7EB] rounded-t-2xl sm:rounded-2xl max-h-[92dvh] sm:max-h-[88dvh] flex flex-col overflow-hidden focus:outline-none`}
      >
        {/* Top Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#E5E7EB] bg-white flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="text-base sm:text-lg font-bold text-black tracking-tight leading-snug"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              {title}
            </h2>
            {subtitle && (
              <p id={descId} className="text-xs text-[#6B7280] mt-0.5 leading-relaxed">
                {subtitle}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {headerActions}
            <button
              type="button"
              onClick={requestClose}
              disabled={closeDisabled}
              aria-label="Close modal"
              className="no-btn-slide w-8 h-8 rounded-lg flex items-center justify-center text-[#6B7280] hover:text-black hover:bg-[#F3F4F6] disabled:opacity-40 transition cursor-pointer"
            >
              <X size={17} />
            </button>
          </div>
        </div>

        {/* Unsaved Changes Prompt */}
        {showDiscardPrompt && (
          <div className="px-5 sm:px-6 py-3 bg-[#FFFBEB] border-b border-[#FDE68A] flex flex-wrap items-center justify-between gap-2 text-xs text-[#92400E] shrink-0">
            <div className="flex items-center gap-2 font-medium">
              <AlertTriangle size={14} className="text-[#D97706] shrink-0" />
              <span>You have unsaved changes in this dialog.</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDiscardOpen(false)}
                className="no-btn-slide px-2.5 py-1 rounded-md border border-[#FCD34D] bg-white text-[#92400E] font-medium hover:bg-[#FEF3C7] cursor-pointer"
              >
                Keep editing
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDiscardOpen(false);
                  onClose();
                }}
                className="no-btn-slide px-2.5 py-1 rounded-md bg-[#B3261E] text-white font-semibold hover:bg-[#991B1B] cursor-pointer"
              >
                Discard changes
              </button>
            </div>
          </div>
        )}

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 bg-white">{children}</div>

        {/* Sticky Footer */}
        {footer && (
          <div className="px-5 sm:px-6 py-3.5 border-t border-[#E5E7EB] bg-[#F9FAFB] flex flex-wrap items-center justify-end gap-2.5 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
