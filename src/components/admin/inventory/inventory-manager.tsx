"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  ClipboardCheck,
  HelpCircle,
  History,
  Package,
  Search,
  Settings,
  Sliders,
  SlidersHorizontal,
  Wrench,
  XCircle,
} from "lucide-react";
import {
  AdminThumbnail,
  EmptyState,
  MetricStrip,
  PageHeader,
  Pagination,
  SortSelect,
} from "@/components/admin/ui";
import type {
  AdminInventoryOverviewResult,
  InventoryItemRecord,
} from "@/lib/inventory-queries";
import {
  StockStatusBadge,
  UnverifiedStockBadge,
  formatLagosDate,
} from "./stock-status-badge";
import { PhysicalCountDialog } from "./physical-count-dialog";
import { StockAdjustmentDialog } from "./stock-adjustment-dialog";
import {
  GlobalInventorySettingsDialog,
  ItemThresholdDialog,
} from "./threshold-dialogs";
import {
  ItemMovementHistorySheet,
  MovementHistoryTable,
} from "./movement-history-table";

interface InventoryManagerProps {
  overview: AdminInventoryOverviewResult;
  canAdjustStock: boolean;
  canManageThresholds: boolean;
  itemQueryLimit: number;
  movementQueryLimit: number;
}

type ActiveTab = "levels" | "history";
type LevelFilter =
  | "all"
  | "product"
  | "accessory"
  | "unverified"
  | "few_left"
  | "out_of_stock";
type SortOption = "name_asc" | "name_desc" | "qty_asc" | "qty_desc" | "updated_desc";

const PAGE_SIZE = 12;

export function InventoryManager({
  overview,
  canAdjustStock,
  canManageThresholds,
  itemQueryLimit,
  movementQueryLimit,
}: InventoryManagerProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>("levels");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<LevelFilter>("all");
  const [sortBy, setSortBy] = useState<SortOption>("name_asc");
  const [page, setPage] = useState(1);

  const [countItem, setCountItem] = useState<InventoryItemRecord | null>(null);
  const [adjustItem, setAdjustItem] = useState<InventoryItemRecord | null>(null);
  const [thresholdItem, setThresholdItem] = useState<InventoryItemRecord | null>(
    null
  );
  const [historyItem, setHistoryItem] = useState<InventoryItemRecord | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const { summary, items, movements, settings, schemaPending, schemaMessage } =
    overview;

  const filtered = items.filter((item) => {
    if (filter === "product" && item.itemType !== "product") return false;
    if (filter === "accessory" && item.itemType !== "accessory") return false;
    if (filter === "unverified" && item.stockIsVerified) return false;
    if (filter === "few_left" && item.stockStatus !== "few_left") return false;
    if (filter === "out_of_stock" && item.stockStatus !== "out_of_stock")
      return false;

    if (search.trim()) {
      const q = search.toLowerCase();
      const hay = `${item.name} ${item.category ?? ""} ${item.slug ?? ""} ${item.itemType}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (sortBy === "name_desc") return b.name.localeCompare(a.name);
    if (sortBy === "qty_asc") {
      const qa = a.stockIsVerified && a.stockQuantity !== null ? a.stockQuantity : Number.POSITIVE_INFINITY;
      const qb = b.stockIsVerified && b.stockQuantity !== null ? b.stockQuantity : Number.POSITIVE_INFINITY;
      return qa - qb;
    }
    if (sortBy === "qty_desc") {
      const qa = a.stockIsVerified && a.stockQuantity !== null ? a.stockQuantity : -1;
      const qb = b.stockIsVerified && b.stockQuantity !== null ? b.stockQuantity : -1;
      return qb - qa;
    }
    if (sortBy === "updated_desc") {
      return (
        new Date(b.updatedAt ?? 0).getTime() - new Date(a.updatedAt ?? 0).getTime()
      );
    }
    return a.name.localeCompare(b.name);
  });

  const totalPages = Math.ceil(sorted.length / PAGE_SIZE) || 1;
  const currentPage = Math.min(page, totalPages);
  const paginated = sorted.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  const filterPills: Array<{ key: LevelFilter; label: string; count: number }> = [
    { key: "all", label: "All", count: items.length },
    { key: "product", label: "Products", count: summary.totalProducts },
    { key: "accessory", label: "Accessories", count: summary.totalAccessories },
    { key: "unverified", label: "Unverified", count: summary.unverifiedCount },
    { key: "few_left", label: "Few Left", count: summary.fewLeftCount },
    { key: "out_of_stock", label: "Out of Stock", count: summary.outOfStockCount },
  ];

  const datasetPotentiallyBounded =
    summary.totalProducts >= itemQueryLimit ||
    summary.totalAccessories >= itemQueryLimit;

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Inventory Management"
        description="Track verified physical stock quantities, low-stock thresholds, and immutable movement history for products and accessories."
        action={
          canManageThresholds && !schemaPending ? (
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="no-btn-slide inline-flex items-center justify-center gap-2 rounded-lg border border-[#D1D5DB] bg-white px-3.5 py-2 min-h-[38px] text-xs sm:text-sm font-semibold text-black hover:bg-[#F3F4F6] transition cursor-pointer"
            >
              <Settings size={15} />
              <span>Inventory Settings</span>
            </button>
          ) : undefined
        }
      />

      {schemaPending ? (
        <div className="rounded-xl border border-[#F5B82E] bg-[#FDF0CC] p-5 flex items-start gap-3 text-[#8A5A00]">
          <AlertTriangle size={20} className="shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs sm:text-sm">
            <p
              className="font-bold text-black"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              Inventory Migration Pending (M15)
            </p>
            <p>
              {schemaMessage ??
                "The M15 inventory database foundation has not been applied to this Supabase environment yet. No placeholder or mock inventory figures are displayed."}
            </p>
          </div>
        </div>
      ) : (
        <>
          <MetricStrip
            items={[
              {
                key: "total-products",
                label: "Total Products",
                value: summary.totalProducts,
                subtext: "Catalogue items",
                icon: <Package size={16} />,
              },
              {
                key: "total-accessories",
                label: "Total Accessories",
                value: summary.totalAccessories,
                subtext: "Independent tracking",
                icon: <Wrench size={16} />,
              },
              {
                key: "in-stock",
                label: "In Stock",
                value: summary.inStockCount,
                subtext: `${summary.verifiedCount} verified items total`,
                icon: <CheckCircle2 size={16} />,
                statusDot: "green",
                statusText: "Available",
              },
              {
                key: "few-left",
                label: "Few Left",
                value: summary.fewLeftCount,
                subtext: `At or below threshold`,
                icon: <AlertTriangle size={16} />,
                statusDot: summary.fewLeftCount > 0 ? "amber" : "neutral",
                statusText: summary.fewLeftCount > 0 ? "Low stock" : "Clear",
              },
              {
                key: "out-of-stock",
                label: "Out of Stock",
                value: summary.outOfStockCount,
                subtext: "Unavailable items",
                icon: <XCircle size={16} />,
                statusDot: summary.outOfStockCount > 0 ? "red" : "green",
                statusText:
                  summary.outOfStockCount > 0 ? "Restock needed" : "None",
              },
              {
                key: "unverified",
                label: "Unverified Stock",
                value: summary.unverifiedCount,
                subtext: "Awaiting physical count",
                icon: <HelpCircle size={16} />,
                statusDot: "neutral",
                statusText:
                  summary.unverifiedCount > 0 ? "Count required" : "All verified",
              },
            ]}
          />

          {/* Main Tabs */}
          <div className="flex items-center gap-2 border-b border-[#E5E7EB]">
            <button
              type="button"
              onClick={() => setActiveTab("levels")}
              className={`no-btn-slide inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition cursor-pointer ${
                activeTab === "levels"
                  ? "border-[#7BB042] text-black"
                  : "border-transparent text-[#6B7280] hover:text-black"
              }`}
            >
              <Boxes size={15} />
              <span>Stock Levels ({items.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("history")}
              className={`no-btn-slide inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition cursor-pointer ${
                activeTab === "history"
                  ? "border-[#7BB042] text-black"
                  : "border-transparent text-[#6B7280] hover:text-black"
              }`}
            >
              <History size={15} />
              <span>Movement History ({movements.length})</span>
            </button>
          </div>

          {activeTab === "levels" ? (
            <div className="space-y-4">
              {/* Filter & Search Bar */}
              <div className="bg-white rounded-xl border border-[#E5E7EB] p-4 space-y-3">
                <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3 justify-between">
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
                      placeholder="Search products or accessories..."
                      className="w-full rounded-lg border border-[#D1D5DB] pl-9 pr-3 py-2 text-xs sm:text-sm text-black focus:outline-none focus:ring-2 focus:ring-[#7BB042]"
                    />
                  </div>

                  <SortSelect
                    value={sortBy}
                    onChange={(v) => setSortBy(v as SortOption)}
                    options={[
                      { value: "name_asc", label: "Name (A–Z)" },
                      { value: "name_desc", label: "Name (Z–A)" },
                      { value: "qty_asc", label: "Quantity (Low–High)" },
                      { value: "qty_desc", label: "Quantity (High–Low)" },
                      { value: "updated_desc", label: "Recently Updated" },
                    ]}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {filterPills.map((pill) => {
                    const active = filter === pill.key;
                    return (
                      <button
                        key={pill.key}
                        type="button"
                        onClick={() => {
                          setFilter(pill.key);
                          setPage(1);
                        }}
                        className={`no-btn-slide inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition cursor-pointer ${
                          active
                            ? "bg-[#47701E] text-white border-[#47701E]"
                            : "bg-white text-[#333333] border-[#D1D5DB] hover:bg-[#F3F4F6]"
                        }`}
                      >
                        <span>{pill.label}</span>
                        <span
                          className={`px-1.5 py-0.2 rounded-full text-[11px] ${
                            active
                              ? "bg-white/20 text-white"
                              : "bg-[#F3F4F6] text-[#333333]"
                          }`}
                        >
                          {pill.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {datasetPotentiallyBounded && (
                <div className="rounded-lg border border-[#F5B82E] bg-[#FDF0CC] px-4 py-2 text-xs text-[#8A5A00]">
                  Displaying up to {itemQueryLimit} products and {itemQueryLimit} accessories from the current query window.
                </div>
              )}

              {paginated.length === 0 ? (
                <div className="bg-white rounded-xl border border-[#E5E7EB] p-8">
                  <EmptyState
                    icon={<Boxes size={22} className="text-[#6B7280]" />}
                    title="No matching inventory items"
                    message="Try clearing your search or switching stock status filters."
                  />
                </div>
              ) : (
                <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
                  {/* Desktop Table */}
                  <div className="hidden lg:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                          <th className="px-5 py-3">Item</th>
                          <th className="px-4 py-3">Type</th>
                          <th className="px-4 py-3">Verified Quantity</th>
                          <th className="px-4 py-3">Public Status</th>
                          <th className="px-4 py-3">Threshold</th>
                          <th className="px-4 py-3">Last Verified</th>
                          <th className="px-5 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F3F4F6] text-xs text-[#333333]">
                        {paginated.map((item) => (
                          <tr
                            key={`${item.itemType}:${item.itemId}`}
                            className="hover:bg-[#FAFAFA]"
                          >
                            <td className="px-5 py-3.5">
                              <div className="flex items-center gap-3 min-w-0">
                                <AdminThumbnail
                                  src={item.imageUrl}
                                  alt={item.name}
                                  imgClassName="w-10 h-10 rounded-lg object-cover border border-[#E5E7EB] bg-[#F9FAFB] shrink-0"
                                  fallback={
                                    <div className="w-10 h-10 rounded-lg border border-[#E5E7EB] bg-[#F3F4F6] flex items-center justify-center text-[#6B7280] shrink-0">
                                      {item.itemType === "accessory" ? (
                                        <Wrench size={15} />
                                      ) : (
                                        <Package size={15} />
                                      )}
                                    </div>
                                  }
                                />
                                <div className="min-w-0">
                                  <p className="font-semibold text-black truncate max-w-[240px]">
                                    {item.name}
                                  </p>
                                  <p className="text-[11px] text-[#6B7280] truncate">
                                    {item.category ?? "Catalogue"} ·{" "}
                                    <span className="capitalize">
                                      {item.publishStatus}
                                    </span>
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap capitalize font-medium">
                              {item.itemType}
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              {item.stockIsVerified && item.stockQuantity !== null ? (
                                <span
                                  className="text-sm font-bold text-black"
                                  style={{
                                    fontFamily: "'Space Grotesk', sans-serif",
                                  }}
                                >
                                  {item.stockQuantity}{" "}
                                  <span className="text-xs font-normal text-[#6B7280]">
                                    {item.stockQuantity === 1 ? "unit" : "units"}
                                  </span>
                                </span>
                              ) : (
                                <UnverifiedStockBadge compact />
                              )}
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <StockStatusBadge status={item.stockStatus} />
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <span className="font-medium text-black">
                                  ≤ {item.lowStockThreshold}
                                </span>
                                {canManageThresholds && (
                                  <button
                                    type="button"
                                    onClick={() => setThresholdItem(item)}
                                    title="Edit low-stock threshold"
                                    className="no-btn-slide p-1 rounded hover:bg-[#E8F3DA] text-[#333333] hover:text-[#1F3A0B] cursor-pointer"
                                  >
                                    <Sliders size={13} />
                                  </button>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap text-[#6B7280]">
                              {formatLagosDate(item.stockVerifiedAt)}
                            </td>
                            <td className="px-5 py-3.5 whitespace-nowrap text-right">
                              <div className="inline-flex items-center justify-end gap-2">
                                {canAdjustStock &&
                                  (!item.stockIsVerified ? (
                                    <button
                                      type="button"
                                      onClick={() => setCountItem(item)}
                                      className="no-btn-slide inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[#47701E] text-white text-xs font-semibold hover:bg-[#3B5E18] cursor-pointer"
                                    >
                                      <ClipboardCheck size={13} />
                                      <span>Record Count</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setAdjustItem(item)}
                                      className="no-btn-slide inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E8F3DA] text-[#1F3A0B] border border-[#C3E49E] text-xs font-semibold hover:bg-[#D5EAC0] cursor-pointer"
                                    >
                                      <SlidersHorizontal size={13} />
                                      <span>Adjust Stock</span>
                                    </button>
                                  ))}
                                <button
                                  type="button"
                                  onClick={() => setHistoryItem(item)}
                                  className="no-btn-slide inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D1D5DB] bg-white text-xs font-medium text-[#333333] hover:bg-[#F3F4F6] cursor-pointer"
                                >
                                  <History size={13} />
                                  <span>History</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile & Tablet Cards */}
                  <div className="lg:hidden divide-y divide-[#F3F4F6]">
                    {paginated.map((item) => (
                      <div
                        key={`${item.itemType}:${item.itemId}`}
                        className="p-4 space-y-3"
                      >
                        <div className="flex items-start gap-3">
                          <AdminThumbnail
                            src={item.imageUrl}
                            alt={item.name}
                            imgClassName="w-11 h-11 rounded-lg object-cover border border-[#E5E7EB] bg-[#F9FAFB] shrink-0"
                            fallback={
                              <div className="w-11 h-11 rounded-lg border border-[#E5E7EB] bg-[#F3F4F6] flex items-center justify-center text-[#6B7280] shrink-0">
                                <Package size={16} />
                              </div>
                            }
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-bold text-black truncate">
                              {item.name}
                            </p>
                            <p className="text-xs text-[#6B7280] capitalize">
                              {item.itemType} · {item.category ?? "Catalogue"}
                            </p>
                          </div>
                          <StockStatusBadge status={item.stockStatus} compact />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-[#F9FAFB] rounded-lg px-3 py-2 border border-[#E5E7EB]">
                          <div>
                            <span className="text-[#6B7280]">Quantity: </span>
                            {item.stockIsVerified && item.stockQuantity !== null ? (
                              <strong className="text-black">
                                {item.stockQuantity} units
                              </strong>
                            ) : (
                              <UnverifiedStockBadge compact />
                            )}
                          </div>
                          <div className="text-[#6B7280]">
                            Threshold: <strong className="text-black">≤ {item.lowStockThreshold}</strong>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <span className="text-[11px] text-[#6B7280]">
                            Verified: {formatLagosDate(item.stockVerifiedAt)}
                          </span>
                          <div className="flex flex-wrap items-center gap-2">
                            {canAdjustStock &&
                              (!item.stockIsVerified ? (
                                <button
                                  type="button"
                                  onClick={() => setCountItem(item)}
                                  className="no-btn-slide inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] bg-[#47701E] text-white text-xs font-semibold hover:bg-[#3B5E18] cursor-pointer"
                                >
                                  <ClipboardCheck size={13} />
                                  <span>Record Count</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setAdjustItem(item)}
                                  className="no-btn-slide inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#E8F3DA] text-[#1F3A0B] border border-[#C3E49E] text-xs font-semibold cursor-pointer"
                                >
                                  <SlidersHorizontal size={13} />
                                  <span>Adjust</span>
                                </button>
                              ))}
                            {canManageThresholds && (
                              <button
                                type="button"
                                onClick={() => setThresholdItem(item)}
                                className="no-btn-slide inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D1D5DB] bg-white text-xs font-medium text-[#333333] cursor-pointer"
                              >
                                <Sliders size={13} />
                                <span>Threshold</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setHistoryItem(item)}
                              className="no-btn-slide inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D1D5DB] bg-white text-xs font-medium text-[#333333] cursor-pointer"
                            >
                              <History size={13} />
                              <span>History</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {totalPages > 1 && (
                    <div className="border-t border-[#E5E7EB] px-5 py-3">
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
          ) : (
            <MovementHistoryTable
              movements={movements}
              boundedLimit={movementQueryLimit}
            />
          )}
        </>
      )}

      {/* Action Dialogs & History Drawer */}
      <PhysicalCountDialog item={countItem} onClose={() => setCountItem(null)} />
      <StockAdjustmentDialog
        item={adjustItem}
        onClose={() => setAdjustItem(null)}
      />
      {canManageThresholds && (
        <>
          <ItemThresholdDialog
            key={thresholdItem ? `${thresholdItem.itemType}:${thresholdItem.itemId}` : "closed"}
            item={thresholdItem}
            onClose={() => setThresholdItem(null)}
          />
          <GlobalInventorySettingsDialog
            key={settingsOpen ? "open" : "closed"}
            open={settingsOpen}
            settings={settings}
            onClose={() => setSettingsOpen(false)}
          />
        </>
      )}
      <ItemMovementHistorySheet
        item={historyItem}
        onClose={() => setHistoryItem(null)}
      />
    </div>
  );
}
