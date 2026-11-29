"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckSquare, Loader2, Package } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { AdminThumbnail } from "@/components/admin/ui";
import { useToast } from "@/components/admin/toast";
import { recordInitialStockCountAction } from "@/app/actions/inventory";
import type { InventoryItemRecord } from "@/lib/inventory-queries";
import { resolvePublicStockStatus } from "@/services/inventory";
import { StockStatusBadge } from "./stock-status-badge";

interface PhysicalCountDialogProps {
  item: InventoryItemRecord | null;
  onClose: () => void;
}

export function PhysicalCountDialog({ item, onClose }: PhysicalCountDialogProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const [countedInput, setCountedInput] = useState("");
  const [reason, setReason] = useState("");
  const [referenceId, setReferenceId] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (!item) return null;

  const parsedQty =
    countedInput.trim() === "" ? null : Number.parseInt(countedInput, 10);
  const isValidQty =
    parsedQty !== null &&
    Number.isInteger(parsedQty) &&
    parsedQty >= 0 &&
    String(parsedQty) === countedInput.trim();

  const previewStatus = isValidQty
    ? resolvePublicStockStatus({
        stock_is_verified: true,
        stock_quantity: parsedQty,
        low_stock_threshold: item.lowStockThreshold,
      })
    : null;

  const handleClose = () => {
    if (isPending) return;
    setCountedInput("");
    setReason("");
    setReferenceId("");
    setConfirmed(false);
    setError(null);
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isValidQty || parsedQty === null) {
      setError("Enter a valid non-negative whole number from the physical count.");
      return;
    }
    if (reason.trim().length < 3) {
      setError("Provide a reconciliation note of at least 3 characters.");
      return;
    }
    if (!confirmed) {
      setError("Confirm that this count reflects a verified physical stock check.");
      return;
    }

    startTransition(async () => {
      const res = await recordInitialStockCountAction({
        itemType: item.itemType,
        itemId: item.itemId,
        countedQuantity: parsedQty,
        reason: reason.trim(),
        referenceId: referenceId.trim() || null,
      });

      if (res.error) {
        setError(res.error);
        return;
      }

      if (res.activityLogWarning) {
        showToast(res.activityLogWarning, "error");
      } else {
        showToast(
          `Recorded initial physical count of ${parsedQty} for "${item.name}".`,
          "success"
        );
      }

      setCountedInput("");
      setReason("");
      setReferenceId("");
      setConfirmed(false);
      setError(null);
      onClose();
      router.refresh();
    });
  };

  return (
    <Dialog
      open={Boolean(item)}
      onClose={handleClose}
      title="Record Initial Physical Stock Count"
      subtitle="Reconcile legacy unverified stock with a confirmed physical count."
      size="md"
      closeDisabled={isPending}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center gap-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3">
          <AdminThumbnail
            src={item.imageUrl}
            alt={item.name}
            imgClassName="w-12 h-12 rounded-lg object-cover border border-[#E5E7EB] bg-white shrink-0"
            fallback={
              <div className="w-12 h-12 rounded-lg border border-[#E5E7EB] bg-white flex items-center justify-center text-[#6B7280] shrink-0">
                <Package size={18} />
              </div>
            }
          />
          <div className="min-w-0 flex-1">
            <p
              className="text-sm font-bold text-black truncate"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              {item.name}
            </p>
            <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-[#333333]">
              <span className="capitalize font-medium">{item.itemType}</span>
              <span>·</span>
              <span>
                Legacy availability:{" "}
                <strong className="text-black">
                  {item.inStock ? "In Stock" : "Out of Stock"}
                </strong>
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-[#F5B82E] bg-[#FDF0CC] px-3.5 py-2.5 text-xs text-[#8A5A00] flex items-start gap-2">
          <AlertTriangle size={15} className="shrink-0 mt-0.5" />
          <span>
            This item currently has <strong>Unverified Stock</strong>. Enter the
            exact physical warehouse count — unverified quantities are never
            assumed to be zero.
          </span>
        </div>

        {error && (
          <div className="rounded-lg border border-[#F8B4B4] bg-[#FCE8E6] px-3.5 py-2.5 text-xs text-[#B3261E]">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="physical-count-qty"
              className="block text-xs font-semibold text-black mb-1"
            >
              Counted Physical Quantity <span className="text-[#B3261E]">*</span>
            </label>
            <input
              id="physical-count-qty"
              type="number"
              min={0}
              step={1}
              required
              disabled={isPending}
              value={countedInput}
              onChange={(e) => setCountedInput(e.target.value)}
              placeholder="e.g., 12"
              className="w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm text-black focus:outline-none focus:ring-2 focus:ring-[#7BB042]"
            />
          </div>

          <div>
            <label
              htmlFor="physical-count-ref"
              className="block text-xs font-semibold text-black mb-1"
            >
              Count Reference ID (Optional)
            </label>
            <input
              id="physical-count-ref"
              type="text"
              maxLength={120}
              disabled={isPending}
              value={referenceId}
              onChange={(e) => setReferenceId(e.target.value)}
              placeholder="e.g., CNT-2026-11"
              className="w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm text-black focus:outline-none focus:ring-2 focus:ring-[#7BB042]"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="physical-count-reason"
            className="block text-xs font-semibold text-black mb-1"
          >
            Reconciliation Note / Reason <span className="text-[#B3261E]">*</span>
          </label>
          <textarea
            id="physical-count-reason"
            rows={2}
            required
            minLength={3}
            maxLength={500}
            disabled={isPending}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g., Initial warehouse shelf count verified by Operations"
            className="w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm text-black focus:outline-none focus:ring-2 focus:ring-[#7BB042]"
          />
        </div>

        {previewStatus && (
          <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
            <span className="text-[#333333]">
              Resulting public status (threshold ≤ {item.lowStockThreshold}):
            </span>
            <StockStatusBadge status={previewStatus} />
          </div>
        )}

        <label className="flex items-start gap-2.5 rounded-lg border border-[#E5E7EB] p-3 text-xs text-[#333333] cursor-pointer">
          <input
            type="checkbox"
            checked={confirmed}
            disabled={isPending}
            onChange={(e) => setConfirmed(e.target.checked)}
            className="mt-0.5 rounded border-[#D1D5DB] accent-[#7BB042]"
          />
          <span>
            I confirm this physical count is accurate. Once saved, it will be
            recorded permanently in the immutable inventory movement ledger.
          </span>
        </label>

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#E5E7EB]">
          <button
            type="button"
            disabled={isPending}
            onClick={handleClose}
            className="no-btn-slide px-4 py-2 rounded-lg border border-[#D1D5DB] bg-white text-xs sm:text-sm font-medium text-[#333333] hover:bg-[#F3F4F6] disabled:opacity-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isPending || !isValidQty || !confirmed}
            className="no-btn-slide inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-[8px] bg-[#47701E] text-white text-xs sm:text-sm font-semibold hover:bg-[#3B5E18] disabled:opacity-50 cursor-pointer"
          >
            {isPending ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <CheckSquare size={14} />
            )}
            <span>{isPending ? "Saving Count…" : "Confirm Physical Count"}</span>
          </button>
        </div>
      </form>
    </Dialog>
  );
}
