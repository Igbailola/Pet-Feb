"use client";

import { useState, type ReactNode } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";

export interface ConfirmActionDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string | ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "warning" | "primary";
  requireReason?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  minReasonLength?: number;
  loading?: boolean;
  onConfirm: (reason?: string) => void | Promise<void>;
}

export function ConfirmActionDialog({
  open,
  onClose,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "danger",
  requireReason = false,
  reasonLabel = "Reason / Note",
  reasonPlaceholder = "Enter a brief explanation for the audit log...",
  minReasonLength = 4,
  loading = false,
  onConfirm,
}: ConfirmActionDialogProps) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleClose = () => {
    if (loading) return;
    setReason("");
    setError(null);
    onClose();
  };

  const handleConfirm = async () => {
    if (requireReason && reason.trim().length < minReasonLength) {
      setError(`Please provide at least ${minReasonLength} characters.`);
      return;
    }
    setError(null);
    await onConfirm(requireReason ? reason.trim() : undefined);
    setReason("");
  };

  const btnStyle =
    variant === "danger"
      ? "bg-[#B3261E] hover:bg-[#991B1B] text-white border border-[#B3261E]"
      : variant === "warning"
      ? "bg-[#F5B82E] hover:bg-[#E5A71E] text-black border border-[#F5B82E]"
      : "bg-[#47701E] hover:bg-[#3B5E18] text-white border border-[#47701E]";

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title={title}
      size="sm"
      closeDisabled={loading}
      footer={
        <>
          <button
            type="button"
            onClick={handleClose}
            disabled={loading}
            className="no-btn-slide px-3.5 py-2 rounded-lg text-xs font-medium border border-[#D1D5DB] bg-white text-[#374151] hover:bg-[#F9FAFB] disabled:opacity-50 transition cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={loading}
            className={`no-btn-slide inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold disabled:opacity-50 transition cursor-pointer ${btnStyle}`}
          >
            {loading && <Loader2 size={13} className="animate-spin" />}
            {confirmLabel}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div
          className={`flex items-start gap-3 p-3.5 rounded-xl border ${
            variant === "danger"
              ? "bg-[#FEF2F2] border-[#FECACA] text-[#7F1D1D]"
              : variant === "warning"
              ? "bg-[#FFFBEB] border-[#FDE68A] text-[#78350F]"
              : "bg-[#F1F7EA] border-[#D4E8BE] text-[#1F3A0B]"
          }`}
        >
          <AlertTriangle size={18} className="shrink-0 mt-0.5" />
          <div className="text-xs sm:text-[13px] leading-relaxed">{description}</div>
        </div>

        {requireReason && (
          <div>
            <label className="block text-xs font-semibold text-black mb-1.5">
              {reasonLabel} <span className="text-[#B3261E]">*</span>
            </label>
            <textarea
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError(null);
              }}
              rows={3}
              placeholder={reasonPlaceholder}
              className="w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-xs sm:text-sm text-[#333333] focus:outline-none focus:ring-2 focus:ring-[#47701E]/20 focus:border-[#47701E]"
            />
            {error && <p className="text-xs text-[#B3261E] mt-1">{error}</p>}
          </div>
        )}
      </div>
    </Dialog>
  );
}
