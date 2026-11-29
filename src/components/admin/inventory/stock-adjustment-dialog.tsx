"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, Package, SlidersHorizontal } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { AdminThumbnail } from "@/components/admin/ui";
import { useToast } from "@/components/admin/toast";
import { adjustInventoryStockAction } from "@/app/actions/inventory";
import type {
  InventoryItemRecord,
  ManualInventoryMovementType,
} from "@/lib/inventory-queries";
import { resolvePublicStockStatus } from "@/services/inventory";
import { StockStatusBadge } from "./stock-status-badge";

type AdjustmentOperation =
  | "restock"
  | "manual_add"
  | "manual_reduce"
  | "authorized_reversal";

const OPERATION_OPTIONS: Array<{
  key: AdjustmentOperation;
  label: string;
  description: string;
  movementType: ManualInventoryMovementType;
  sign: 1 | -1;
}> = [
  {
    key: "restock",
    label: "Restock (+)",
    description: "Add newly received supplier or warehouse stock.",
    movementType: "restock",
    sign: 1,
  },
  {
    key: "manual_add",
    label: "Manual Addition (+)",
    description: "Positive stock correction after audit or recount.",
    movementType: "manual_adjustment",
    sign: 1,
  },
  {
    key: "manual_reduce",
    label: "Manual Reduction (−)",
    description: "Write off damaged, defective, or lost units.",
    movementType: "manual_adjustment",
    sign: -1,
  },
  {
    key: "authorized_reversal",
    label: "Authorised Reversal (+)",
    description: "Inspected return or approved stock restoration.",
    movementType: "authorized_reversal",
    sign: 1,
  },
];

interface StockAdjustmentDialogProps {
  item: InventoryItemRecord | null;
  onClose: () => void;
}

export function StockAdjustmentDialog({
  item,
  onClose,
}: StockAdjustmentDialogProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const [operation, setOperation] = useState<AdjustmentOperation>("restock");
  const [amountInput, setAmountInput] = useState("");
  const [reason, setReason] = useState("");
  const [referenceType, setReferenceType] = useState("");
  const [referenceId, setReferenceId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (!item || !item.stockIsVerified || item.stockQuantity === null) return null;

  const currentQty = item.stockQuantity;
  const selectedOp =
    OPERATION_OPTIONS.find((o) => o.key === operation) ?? OPERATION_OPTIONS[0];
  const parsedAmount =
    amountInput.trim() === "" ? null : Number.parseInt(amountInput, 10);
  const isPositiveInt =
    parsedAmount !== null &&
    Number.isInteger(parsedAmount) &&
    parsedAmount > 0 &&
    String(parsedAmount) === amountInput.trim();

  const signedDelta = isPositiveInt ? parsedAmount * selectedOp.sign : null;
  const resultingQty = signedDelta !== null ? currentQty + signedDelta : null;
  const wouldGoNegative = resultingQty !== null && resultingQty < 0;

  const previewStatus =
    resultingQty !== null && resultingQty >= 0
      ? resolvePublicStockStatus({
          stock_is_verified: true,
          stock_quantity: resultingQty,
          low_stock_threshold: item.lowStockThreshold,
        })
      : null;

  const handleClose = () => {
    if (isPending) return;
    setOperation("restock");
    setAmountInput("");
    setReason("");
    setReferenceType("");
    setReferenceId("");
    setError(null);
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isPositiveInt || signedDelta === null) {
      setError("Enter a positive whole number of units.");
      return;
    }
    if (wouldGoNegative) {
      setError(
        `Reduction exceeds available stock (${currentQty} units). Inventory cannot become negative.`
      );
      return;
    }
    if (reason.trim().length < 3) {
      setError("Provide a clear reason of at least 3 characters.");
      return;
    }

    startTransition(async () => {
      const res = await adjustInventoryStockAction({
        itemType: item.itemType,
        itemId: item.itemId,
        movementType: selectedOp.movementType,
        quantity:
          selectedOp.movementType === "manual_adjustment"
            ? signedDelta
            : parsedAmount,
        reason: reason.trim(),
        referenceType: referenceType.trim() || null,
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
          `Updated stock for "${item.name}" to ${res.data?.newQuantity ?? resultingQty} units.`,
          "success"
        );
      }

      setOperation("restock");
      setAmountInput("");
      setReason("");
      setReferenceType("");
      setReferenceId("");
      setError(null);
      onClose();
      router.refresh();
    });
  };

  return (
    <Dialog
      open={Boolean(item)}
      onClose={handleClose}
      title="Adjust Verified Stock"
      subtitle="All adjustments are recorded atomically in the append-only inventory ledger."
      size="md"
      closeDisabled={isPending}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3">
          <div className="flex items-center gap-3 min-w-0">
            <AdminThumbnail
              src={item.imageUrl}
              alt={item.name}
              imgClassName="w-11 h-11 rounded-lg object-cover border border-[#E5E7EB] bg-white shrink-0"
              fallback={
                <div className="w-11 h-11 rounded-lg border border-[#E5E7EB] bg-white flex items-center justify-center text-[#6B7280] shrink-0">
                  <Package size={16} />
                </div>
              }
            />
            <div className="min-w-0">
              <p
                className="text-sm font-bold text-black truncate"
                style={{ fontFamily: "'Space Grotesk', sans-serif" }}
              >
                {item.name}
              </p>
              <p className="text-xs text-[#6B7280] capitalize">
                {item.itemType} · Threshold ≤ {item.lowStockThreshold}
              </p>
            </div>
          </div>
          <div className="text-right shrink-0">
            <p className="text-[11px] text-[#6B7280]">Current Qty</p>
            <p
              className="text-lg font-bold text-black"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              {currentQty}
            </p>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-[#F8B4B4] bg-[#FCE8E6] px-3.5 py-2.5 text-xs text-[#B3261E]">
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-black mb-1.5">
            Movement Type <span className="text-[#B3261E]">*</span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {OPERATION_OPTIONS.map((opt) => {
              const active = opt.key === operation;
              return (
                <button
                  key={opt.key}
                  type="button"
                  disabled={isPending}
                  onClick={() => setOperation(opt.key)}
                  className={`no-btn-slide text-left rounded-lg border p-2.5 transition cursor-pointer ${
                    active
                      ? "border-[#7BB042] bg-[#E8F3DA]"
                      : "border-[#E5E7EB] bg-white hover:bg-[#F9FAFB]"
                  }`}
                >
                  <p className="text-xs font-bold text-black">{opt.label}</p>
                  <p className="text-[11px] text-[#333333] mt-0.5 leading-snug">
                    {opt.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label
              htmlFor="adjust-qty"
              className="block text-xs font-semibold text-black mb-1"
            >
              Units <span className="text-[#B3261E]">*</span>
            </label>
            <input
              id="adjust-qty"
              type="number"
              min={1}
              step={1}
              required
              disabled={isPending}
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder="e.g., 5"
              className="w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm text-black focus:outline-none focus:ring-2 focus:ring-[#7BB042]"
            />
          </div>

          <div>
            <label
              htmlFor="adjust-ref-type"
              className="block text-xs font-semibold text-black mb-1"
            >
              Reference Type
            </label>
            <input
              id="adjust-ref-type"
              type="text"
              maxLength={120}
              disabled={isPending}
              value={referenceType}
              onChange={(e) => setReferenceType(e.target.value)}
              placeholder="e.g., purchase_order"
              className="w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm text-black focus:outline-none focus:ring-2 focus:ring-[#7BB042]"
            />
          </div>

          <div>
            <label
              htmlFor="adjust-ref-id"
              className="block text-xs font-semibold text-black mb-1"
            >
              Reference ID
            </label>
            <input
              id="adjust-ref-id"
              type="text"
              maxLength={120}
              disabled={isPending}
              value={referenceId}
              onChange={(e) => setReferenceId(e.target.value)}
              placeholder="e.g., PO-2026-88"
              className="w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm text-black focus:outline-none focus:ring-2 focus:ring-[#7BB042]"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="adjust-reason"
            className="block text-xs font-semibold text-black mb-1"
          >
            Reason <span className="text-[#B3261E]">*</span>
          </label>
          <textarea
            id="adjust-reason"
            rows={2}
            required
            minLength={3}
            maxLength={500}
            disabled={isPending}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Explain why stock is being adjusted..."
            className="w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm text-black focus:outline-none focus:ring-2 focus:ring-[#7BB042]"
          />
        </div>

        {signedDelta !== null && resultingQty !== null && (
          <div
            className={`rounded-lg border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
              wouldGoNegative
                ? "border-[#F8B4B4] bg-[#FCE8E6] text-[#B3261E]"
                : "border-[#E5E7EB] bg-[#F9FAFB] text-[#333333]"
            }`}
          >
            <div className="inline-flex items-center gap-2 font-semibold">
              <span>{currentQty}</span>
              <span className="text-[#6B7280]">
                ({signedDelta > 0 ? `+${signedDelta}` : signedDelta})
              </span>
              <ArrowRight size={13} />
              <span className={wouldGoNegative ? "text-[#B3261E]" : "text-black"}>
                {resultingQty} units
              </span>
            </div>
            {wouldGoNegative ? (
              <span className="font-semibold">Negative stock is blocked</span>
            ) : (
              previewStatus && <StockStatusBadge status={previewStatus} compact />
            )}
          </div>
        )}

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
            disabled={isPending || !isPositiveInt || wouldGoNegative}
            className="no-btn-slide inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-[8px] bg-[#47701E] text-white text-xs sm:text-sm font-semibold hover:bg-[#3B5E18] disabled:opacity-50 cursor-pointer"
          >
            {isPending ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <SlidersHorizontal size={14} />
            )}
            <span>{isPending ? "Applying…" : "Apply Stock Adjustment"}</span>
          </button>
        </div>
      </form>
    </Dialog>
  );
}
