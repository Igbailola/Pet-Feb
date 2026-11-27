"use client";

import { useEffect, useState } from "react";
import { History, Loader2, Search } from "lucide-react";
import { EmptyState, Pagination } from "@/components/admin/ui";
import { Sheet } from "@/components/ui/sheet";
import { fetchItemInventoryMovementsAction } from "@/app/actions/inventory";
import type {
  InventoryItemRecord,
  InventoryMovementRecord,
} from "@/lib/inventory-queries";
import {
  MovementTypeBadge,
  formatLagosDateTime,
} from "./stock-status-badge";

const PAGE_SIZE = 15;

export function MovementHistoryTable({
  movements,
  boundedLimit,
}: {
  movements: InventoryMovementRecord[];
  boundedLimit: number;
}) {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [itemTypeFilter, setItemTypeFilter] = useState<string>("all");
  const [page, setPage] = useState(1);

  const filtered = movements.filter((m) => {
    if (typeFilter !== "all" && m.movementType !== typeFilter) return false;
    if (itemTypeFilter !== "all" && m.itemType !== itemTypeFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const hay = [
        m.itemName ?? "",
        m.reason,
        m.actorNameSnapshot ?? "",
        m.actorEmailSnapshot ?? "",
        m.referenceType ?? "",
        m.referenceId ?? "",
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE) || 1;
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-[#E5E7EB] p-4 flex flex-col lg:flex-row items-stretch lg:items-center gap-3 justify-between">
        <div className="relative flex-1 max-w-md">
          <Search
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6B7280]"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search item, reason, actor, or reference..."
            className="w-full rounded-lg border border-[#D1D5DB] pl-9 pr-3 py-2 text-xs sm:text-sm text-black focus:outline-none focus:ring-2 focus:ring-[#7BB042]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by item type"
            value={itemTypeFilter}
            onChange={(e) => {
              setItemTypeFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-xs text-black focus:outline-none focus:ring-2 focus:ring-[#7BB042]"
          >
            <option value="all">All Item Types</option>
            <option value="product">Products</option>
            <option value="accessory">Accessories</option>
          </select>

          <select
            aria-label="Filter by movement type"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-xs text-black focus:outline-none focus:ring-2 focus:ring-[#7BB042]"
          >
            <option value="all">All Movement Types</option>
            <option value="initial_stock_count">Initial Count</option>
            <option value="restock">Restock</option>
            <option value="manual_adjustment">Manual Adjustment</option>
            <option value="authorized_reversal">Authorised Reversal</option>
            <option value="order_payment_deduction">Order Deduction</option>
            <option value="buy_small_dispatch_deduction">Buy Small Dispatch</option>
          </select>
        </div>
      </div>

      {movements.length >= boundedLimit && (
        <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-4 py-2 text-xs text-[#333333]">
          Showing the latest <strong>{boundedLimit}</strong> movement ledger entries. Use an item&apos;s History drawer to inspect older entries for a specific item.
        </div>
      )}

      {paginated.length === 0 ? (
        <div className="bg-white rounded-xl border border-[#E5E7EB] p-8">
          <EmptyState
            icon={<History size={22} className="text-[#6B7280]" />}
            title="No movement records found"
            message="Recorded physical counts, restocks, adjustments, and verified deductions will appear here in chronological order."
          />
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3">Movement</th>
                  <th className="px-4 py-3">Change</th>
                  <th className="px-4 py-3">Prev → New</th>
                  <th className="px-4 py-3">Reason &amp; Ref</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Date (Lagos)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6] text-xs text-[#333333]">
                {paginated.map((m) => (
                  <tr key={m.id} className="hover:bg-[#FAFAFA]">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-black">
                        {m.itemName ?? m.itemId.slice(0, 8)}
                      </p>
                      <p className="text-[11px] text-[#6B7280] capitalize">
                        {m.itemType}
                      </p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <MovementTypeBadge type={m.movementType} />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-bold">
                      <span
                        className={
                          m.quantityDelta > 0
                            ? "text-[#1F3A0B]"
                            : m.quantityDelta < 0
                            ? "text-[#B3261E]"
                            : "text-[#333333]"
                        }
                      >
                        {m.quantityDelta > 0
                          ? `+${m.quantityDelta}`
                          : m.quantityDelta}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-medium text-black">
                      {m.previousQuantity === null
                        ? "Unverified"
                        : m.previousQuantity}{" "}
                      → {m.newQuantity}
                    </td>
                    <td className="px-4 py-3 max-w-xs">
                      <p className="text-black line-clamp-2">{m.reason}</p>
                      {(m.referenceType || m.referenceId) && (
                        <p className="text-[11px] text-[#6B7280] mt-0.5">
                          {[m.referenceType, m.referenceId]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-black">
                        {m.actorNameSnapshot ?? "System"}
                      </p>
                      {m.actorEmailSnapshot && (
                        <p className="text-[11px] text-[#6B7280]">
                          {m.actorEmailSnapshot}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-[#6B7280]">
                      {formatLagosDateTime(m.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="lg:hidden divide-y divide-[#F3F4F6]">
            {paginated.map((m) => (
              <div key={m.id} className="p-4 space-y-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-black">
                      {m.itemName ?? m.itemId.slice(0, 8)}
                    </p>
                    <p className="text-[11px] text-[#6B7280] capitalize">
                      {m.itemType}
                    </p>
                  </div>
                  <MovementTypeBadge type={m.movementType} />
                </div>
                <div className="flex items-center justify-between text-xs bg-[#F9FAFB] rounded-lg px-3 py-1.5 border border-[#E5E7EB]">
                  <span className="font-bold text-black">
                    {m.quantityDelta > 0
                      ? `+${m.quantityDelta}`
                      : m.quantityDelta}{" "}
                    units
                  </span>
                  <span className="text-[#333333]">
                    {m.previousQuantity === null
                      ? "Unverified"
                      : m.previousQuantity}{" "}
                    → <strong>{m.newQuantity}</strong>
                  </span>
                </div>
                <p className="text-[#333333]">{m.reason}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6B7280]">
                  <span>
                    {m.actorNameSnapshot ?? m.actorEmailSnapshot ?? "System"}
                  </span>
                  <span>{formatLagosDateTime(m.createdAt)}</span>
                </div>
              </div>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="border-t border-[#E5E7EB] px-4 py-3">
              <Pagination
                currentPage={currentPage}
                totalPages={totalPages}
                onPageChange={setPage}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function ItemMovementHistorySheet({
  item,
  onClose,
}: {
  item: InventoryItemRecord | null;
  onClose: () => void;
}) {
  const [state, setState] = useState<{
    loadedKey: string | null;
    error: string | null;
    records: InventoryMovementRecord[];
  }>({ loadedKey: null, error: null, records: [] });

  const currentKey = item ? `${item.itemType}:${item.itemId}` : null;
  const loading = Boolean(currentKey) && state.loadedKey !== currentKey;
  const error = state.loadedKey === currentKey ? state.error : null;
  const records = state.loadedKey === currentKey ? state.records : [];

  useEffect(() => {
    if (!item || !currentKey) return;
    let active = true;
    fetchItemInventoryMovementsAction({
      itemType: item.itemType,
      itemId: item.itemId,
      limit: 50,
    }).then((res) => {
      if (!active) return;
      if (res.error) {
        setState({ loadedKey: currentKey, error: res.error, records: [] });
      } else {
        setState({
          loadedKey: currentKey,
          error: null,
          records: res.data?.movements ?? [],
        });
      }
    });
    return () => {
      active = false;
    };
  }, [item, currentKey]);

  return (
    <Sheet
      open={Boolean(item)}
      onClose={onClose}
      title={item ? `Movement History · ${item.name}` : "Movement History"}
      subtitle="Append-only, read-only stock ledger for this item (latest 50 records)."
      size="lg"
    >
      {loading ? (
        <div className="flex items-center justify-center py-12 text-xs text-[#6B7280] gap-2">
          <Loader2 size={16} className="animate-spin text-[#7BB042]" />
          <span>Loading movement history…</span>
        </div>
      ) : error ? (
        <div className="rounded-lg border border-[#F8B4B4] bg-[#FCE8E6] p-3.5 text-xs text-[#B3261E]">
          {error}
        </div>
      ) : records.length === 0 ? (
        <EmptyState
          icon={<History size={20} className="text-[#6B7280]" />}
          title="No movements recorded yet"
          message="This item has no ledger history yet. Record an initial physical count to start verified tracking."
        />
      ) : (
        <div className="space-y-2.5">
          {records.map((m) => (
            <div
              key={m.id}
              className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 space-y-1.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <MovementTypeBadge type={m.movementType} />
                <span className="text-[11px] text-[#6B7280]">
                  {formatLagosDateTime(m.createdAt)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs pt-0.5">
                <span
                  className={`font-bold ${
                    m.quantityDelta > 0
                      ? "text-[#1F3A0B]"
                      : m.quantityDelta < 0
                      ? "text-[#B3261E]"
                      : "text-black"
                  }`}
                >
                  {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}{" "}
                  units
                </span>
                <span className="text-[#333333]">
                  {m.previousQuantity === null
                    ? "Unverified"
                    : m.previousQuantity}{" "}
                  → <strong className="text-black">{m.newQuantity}</strong>
                </span>
              </div>
              <p className="text-black">{m.reason}</p>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6B7280] pt-1 border-t border-[#E5E7EB]">
                <span>
                  {m.actorNameSnapshot ?? m.actorEmailSnapshot ?? "System"}
                </span>
                {(m.referenceType || m.referenceId) && (
                  <span>
                    {[m.referenceType, m.referenceId].filter(Boolean).join(" · ")}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </Sheet>
  );
}
