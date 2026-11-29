"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Settings, Sliders } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/admin/toast";
import {
  updateGlobalInventorySettingsAction,
  updateItemLowStockThresholdAction,
} from "@/app/actions/inventory";
import type {
  InventoryItemRecord,
  InventorySettingsRecord,
} from "@/lib/inventory-queries";
import { DEFAULT_LOW_STOCK_THRESHOLD } from "@/services/inventory";

export function ItemThresholdDialog({
  item,
  onClose,
}: {
  item: InventoryItemRecord | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [thresholdInput, setThresholdInput] = useState(
    String(item?.lowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD)
  );
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (!item) return null;

  const parsed = Number.parseInt(thresholdInput, 10);
  const isValid =
    Number.isInteger(parsed) &&
    parsed >= 0 &&
    String(parsed) === thresholdInput.trim();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isValid) {
      setError("Enter a valid non-negative whole number.");
      return;
    }

    startTransition(async () => {
      const res = await updateItemLowStockThresholdAction({
        itemType: item.itemType,
        itemId: item.itemId,
        lowStockThreshold: parsed,
      });

      if (res.error) {
        setError(res.error);
        return;
      }

      if (res.activityLogWarning) {
        showToast(res.activityLogWarning, "error");
      } else {
        showToast(
          `Updated low-stock threshold for "${item.name}" to ${parsed} units.`,
          "success"
        );
      }

      onClose();
      router.refresh();
    });
  };

  return (
    <Dialog
      open={Boolean(item)}
      onClose={() => !isPending && onClose()}
      title="Update Item Low-Stock Threshold"
      subtitle={`Configure the Few Left alert threshold for "${item.name}".`}
      size="sm"
      closeDisabled={isPending}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-[#F8B4B4] bg-[#FCE8E6] px-3.5 py-2.5 text-xs text-[#B3261E]">
            {error}
          </div>
        )}

        <div>
          <label
            htmlFor="item-threshold-input"
            className="block text-xs font-semibold text-black mb-1"
          >
            Low-Stock Threshold (Units) <span className="text-[#B3261E]">*</span>
          </label>
          <input
            id="item-threshold-input"
            type="number"
            min={0}
            step={1}
            required
            disabled={isPending}
            value={thresholdInput}
            onChange={(e) => setThresholdInput(e.target.value)}
            className="w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm text-black focus:outline-none focus:ring-2 focus:ring-[#7BB042]"
          />
          <p className="text-[11px] text-[#6B7280] mt-1">
            Verified stock at or below this quantity (and above 0) displays as{" "}
            <strong>Few Left</strong>.
          </p>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#E5E7EB]">
          <button
            type="button"
            disabled={isPending}
            onClick={onClose}
            className="no-btn-slide px-4 py-2 rounded-lg border border-[#D1D5DB] bg-white text-xs sm:text-sm font-medium text-[#333333] hover:bg-[#F3F4F6] disabled:opacity-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isPending || !isValid}
            className="no-btn-slide inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-[8px] bg-[#47701E] text-white text-xs sm:text-sm font-semibold hover:bg-[#3B5E18] disabled:opacity-50 cursor-pointer"
          >
            {isPending ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Sliders size={14} />
            )}
            <span>{isPending ? "Saving…" : "Save Threshold"}</span>
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export function GlobalInventorySettingsDialog({
  open,
  settings,
  onClose,
}: {
  open: boolean;
  settings: InventorySettingsRecord | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [defaultThreshold, setDefaultThreshold] = useState(
    String(settings?.defaultLowStockThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD)
  );
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const parsed = Number.parseInt(defaultThreshold, 10);
  const isValid =
    Number.isInteger(parsed) &&
    parsed >= 0 &&
    String(parsed) === defaultThreshold.trim();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isValid) {
      setError("Enter a valid non-negative whole number.");
      return;
    }

    startTransition(async () => {
      const res = await updateGlobalInventorySettingsAction({
        defaultLowStockThreshold: parsed,
      });

      if (res.error) {
        setError(res.error);
        return;
      }

      if (res.activityLogWarning) {
        showToast(res.activityLogWarning, "error");
      } else {
        showToast(
          `Updated global default low-stock threshold to ${parsed} units.`,
          "success"
        );
      }

      onClose();
      router.refresh();
    });
  };

  return (
    <Dialog
      open={open}
      onClose={() => !isPending && onClose()}
      title="Global Inventory Settings"
      subtitle="Default low-stock threshold applied to newly created products and accessories."
      size="sm"
      closeDisabled={isPending}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-[#F8B4B4] bg-[#FCE8E6] px-3.5 py-2.5 text-xs text-[#B3261E]">
            {error}
          </div>
        )}

        <div>
          <label
            htmlFor="global-threshold-input"
            className="block text-xs font-semibold text-black mb-1"
          >
            Default Low-Stock Threshold (Units){" "}
            <span className="text-[#B3261E]">*</span>
          </label>
          <input
            id="global-threshold-input"
            type="number"
            min={0}
            step={1}
            required
            disabled={isPending}
            value={defaultThreshold}
            onChange={(e) => setDefaultThreshold(e.target.value)}
            className="w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm text-black focus:outline-none focus:ring-2 focus:ring-[#7BB042]"
          />
          <p className="text-[11px] text-[#6B7280] mt-1">
            Approved Pet-Feb default is 3 units. Existing items keep their
            individual configured thresholds.
          </p>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#E5E7EB]">
          <button
            type="button"
            disabled={isPending}
            onClick={onClose}
            className="no-btn-slide px-4 py-2 rounded-lg border border-[#D1D5DB] bg-white text-xs sm:text-sm font-medium text-[#333333] hover:bg-[#F3F4F6] disabled:opacity-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isPending || !isValid}
            className="no-btn-slide inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-[8px] bg-[#47701E] text-white text-xs sm:text-sm font-semibold hover:bg-[#3B5E18] disabled:opacity-50 cursor-pointer"
          >
            {isPending ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Settings size={14} />
            )}
            <span>{isPending ? "Saving…" : "Save Default"}</span>
          </button>
        </div>
      </form>
    </Dialog>
  );
}
