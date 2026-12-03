"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  PageHeader,
  MetricStrip,
  StatusBadge,
  EmptyState,
  Pagination,
  SortSelect,
  AdminThumbnail,
} from "./ui";
import { RowActionsMenu, type RowActionItem } from "./row-actions-menu";
import { ResponsiveMediaImage } from "@/components/shared/ResponsiveMediaImage";
import { deleteProduct, toggleProductStock } from "@/app/actions/products";
import { useToast } from "./toast";
import { Sheet } from "@/components/ui/sheet";
import { ConfirmActionDialog } from "./confirm-action-dialog";
import { StockStatusBadge } from "./inventory/stock-status-badge";
import { resolvePublicStockStatus, type PublicStockStatus } from "@/services/inventory";
import { Plus, Search, Loader2, Package, CheckCircle2, AlertTriangle, Wrench, Edit2, Trash2, Eye } from "lucide-react";

type Product = {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  price: number;
  category: string;
  status: string;
  in_stock?: boolean;
  stock_status?: PublicStockStatus | null;
  created_at?: string;
  updated_at?: string;
  product_images?: { id: string; url: string; alt_text?: string | null; is_main: boolean }[];
};

type SortOption = "updated_desc" | "updated_asc" | "name_asc" | "name_desc";

export function ProductsList({
  products,
  accessories,
  verifiedProductIds = [],
  canCreate = true,
  canEdit = true,
  canDelete = true,
  canViewInventory = false,
  canUpdateStock = true,
}: {
  products: Product[];
  accessories: { id: string; name: string }[];
  verifiedProductIds?: string[];
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  canViewInventory?: boolean;
  canUpdateStock?: boolean;
}) {
  const verifiedSet = new Set(verifiedProductIds);
  const router = useRouter();
  const { showToast } = useToast();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<SortOption>("updated_desc");
  const [page, setPage] = useState(1);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [drawerProduct, setDrawerProduct] = useState<Product | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Product | null>(null);
  const [, startTransition] = useTransition();

  const pageSize = 10;

  const publishedCount = products.filter((p) => p.status === "published").length;
  const draftCount = products.filter((p) => p.status === "draft").length;
  const outOfStockCount = products.filter((p) => p.in_stock === false).length;

  const filtered = products.filter((p) => {
    if (search.trim()) {
      const q = search.toLowerCase();
      const matchName = p.name.toLowerCase().includes(q);
      const matchCat = p.category.toLowerCase().includes(q);
      const matchSlug = p.slug.toLowerCase().includes(q);
      if (!matchName && !matchCat && !matchSlug) return false;
    }

    if (statusFilter === "published" && p.status !== "published") return false;
    if (statusFilter === "draft" && p.status !== "draft") return false;
    if (statusFilter === "out_of_stock" && p.in_stock !== false) return false;

    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (sortBy === "name_asc") return a.name.localeCompare(b.name);
    if (sortBy === "name_desc") return b.name.localeCompare(a.name);
    const dateA = new Date(a.updated_at || a.created_at || 0).getTime();
    const dateB = new Date(b.updated_at || b.created_at || 0).getTime();
    if (sortBy === "updated_asc") return dateA - dateB;
    return dateB - dateA;
  });

  const totalPages = Math.ceil(sorted.length / pageSize) || 1;
  const currentPage = Math.min(page, totalPages);
  const paginated = sorted.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const formatPrice = (n: number) =>
    new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
      minimumFractionDigits: 0,
    }).format(n);

  const handleStockToggle = (product: Product) => {
    const nextStock = product.in_stock === false;
    setTogglingId(product.id);
    startTransition(async () => {
      try {
        const res = await toggleProductStock(product.id, nextStock);
        if (res.error) {
          showToast(res.error, "error");
        } else {
          showToast(
            `Marked "${product.name}" as ${nextStock ? "in stock" : "out of stock"}`,
            "success"
          );
          setDrawerProduct((prev) =>
            prev && prev.id === product.id ? { ...prev, in_stock: nextStock } : prev
          );
          router.refresh();
        }
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : "Failed to toggle stock", "error");
      } finally {
        setTogglingId(null);
      }
    });
  };

  const tabs = [
    { key: "all", label: "All", count: products.length },
    { key: "published", label: "Published", count: publishedCount },
    { key: "draft", label: "Draft", count: draftCount },
    { key: "out_of_stock", label: "Out of stock", count: outOfStockCount },
  ];

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Products & Accessories"
        description="Manage solar hardware listings, pricing, visibility, and stock availability."
        action={
          canCreate ? (
            <Link
              href="/admin/products/new"
              className="no-btn-slide inline-flex items-center justify-center gap-2 bg-[#47701E] text-white font-semibold rounded-lg px-4 py-2 min-h-[38px] text-xs sm:text-sm hover:bg-[#3B5E18] transition"
            >
              <Plus size={16} />
              <span>Add Product</span>
            </Link>
          ) : undefined
        }
      />

      <MetricStrip
        items={[
          {
            key: "total",
            label: "Total Products",
            value: products.length,
            subtext: `${draftCount} in draft`,
            icon: <Package size={16} />,
          },
          {
            key: "published",
            label: "Published",
            value: publishedCount,
            subtext: "Visible on storefront",
            icon: <CheckCircle2 size={16} />,
            statusDot: publishedCount > 0 ? "green" : "neutral",
            statusText: publishedCount > 0 ? "Live" : "None live",
          },
          {
            key: "oos",
            label: "Out of Stock",
            value: outOfStockCount,
            subtext: "Marked unavailable",
            icon: <AlertTriangle size={16} />,
            statusDot: outOfStockCount > 0 ? "red" : "green",
            statusText: outOfStockCount > 0 ? "Needs attention" : "All stocked",
          },
          {
            key: "accessories",
            label: "Accessories",
            value: accessories.length,
            subtext: "Compatible add-ons",
            icon: <Wrench size={16} />,
          },
        ]}
      />

      {/* Unified Table Container: Integrated Toolbar + Table + Pagination */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
        {/* Toolbar */}
        <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0">
            {tabs.map((tab) => {
              const active = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab.key);
                    setPage(1);
                  }}
                  className={`no-btn-slide px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition cursor-pointer ${
                    active
                      ? "bg-[#F1F7EA] text-[#23410C] font-semibold"
                      : "text-[#6B7280] hover:text-black hover:bg-[#F9FAFB]"
                  }`}
                >
                  {tab.label}{" "}
                  <span className={active ? "text-[#47701E]" : "text-[#9CA3AF]"}>
                    ({tab.count})
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1 sm:w-64">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] pointer-events-none"
              />
              <input
                type="text"
                placeholder="Search products…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="w-full pl-9 pr-3 py-1.5 h-9 rounded-lg border border-[#D1D5DB] bg-white text-xs sm:text-sm text-[#333333] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#47701E]/20 focus:border-[#47701E] transition"
              />
            </div>

            <SortSelect<SortOption>
              value={sortBy}
              onChange={(v) => {
                setSortBy(v);
                setPage(1);
              }}
              options={[
                { label: "Newest first", value: "updated_desc" },
                { label: "Oldest first", value: "updated_asc" },
                { label: "Name (A–Z)", value: "name_asc" },
                { label: "Name (Z–A)", value: "name_desc" },
              ]}
            />
          </div>
        </div>

        {sorted.length === 0 ? (
          <EmptyState
            embedded
            message={
              search || statusFilter !== "all"
                ? "No products match your current filters."
                : "No products added yet."
            }
            action={
              canCreate && !search && statusFilter === "all" ? (
                <Link
                  href="/admin/products/new"
                  className="no-btn-slide inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#47701E] text-white hover:bg-[#3B5E18] transition"
                >
                  <Plus size={14} /> Add first product
                </Link>
              ) : undefined
            }
          />
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden lg:block overflow-visible">
              <table className="w-full text-left text-xs sm:text-[13px]">
                <thead>
                  <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[#6B7280] font-medium text-xs">
                    <th className="px-5 py-3">Product</th>
                    <th className="px-5 py-3">Category</th>
                    <th className="px-5 py-3 text-right">Price</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Stock</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F4F6]">
                  {paginated.map((p, idx) => {
                    const mainImg = p.product_images?.find((i) => i.is_main);
                    const isOut = p.in_stock === false;
                    const isToggling = togglingId === p.id;
                    const rowActions: RowActionItem[] = [
                      {
                        type: "button",
                        label: "Quick View",
                        icon: <Eye size={13} className="text-[#6B7280]" />,
                        onClick: () => setDrawerProduct(p),
                      },
                      ...(canEdit
                        ? [
                            {
                              type: "link" as const,
                              label: "Edit",
                              href: `/admin/products/${p.id}`,
                              icon: <Edit2 size={13} className="text-[#47701E]" />,
                              tone: "primary" as const,
                            },
                          ]
                        : []),
                      ...(canDelete
                        ? [
                            {
                              type: "button" as const,
                              label: "Delete",
                              icon: <Trash2 size={13} />,
                              tone: "danger" as const,
                              onClick: () => setConfirmDelete(p),
                            },
                          ]
                        : []),
                    ];

                    return (
                      <tr
                        key={p.id}
                        onClick={() => setDrawerProduct(p)}
                        className="hover:bg-[#F9FAFB] transition cursor-pointer"
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <AdminThumbnail
                              key={mainImg?.url ?? p.id}
                              src={mainImg?.url}
                              alt={p.name}
                              imgClassName="w-9 h-9 rounded-lg object-cover bg-[#F9FAFB] shrink-0 border border-[#E5E7EB]"
                              fallback={
                                <div className="w-9 h-9 rounded-lg bg-[#F3F4F6] border border-[#E5E7EB] flex items-center justify-center text-[#9CA3AF] shrink-0">
                                  <Package size={15} />
                                </div>
                              }
                            />
                            <div className="min-w-0">
                              {canEdit ? (
                                <Link
                                  href={`/admin/products/${p.id}`}
                                  onClick={(e) => e.stopPropagation()}
                                  className="font-semibold text-black hover:text-[#47701E] transition block truncate max-w-xs"
                                >
                                  {p.name}
                                </Link>
                              ) : (
                                <span className="font-semibold text-black block truncate max-w-xs">
                                  {p.name}
                                </span>
                              )}
                              <span className="text-[11px] text-[#6B7280] truncate block">
                                {p.slug}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-[#4B5563] whitespace-nowrap">{p.category}</td>
                        <td
                          className="px-5 py-3.5 text-right font-semibold text-black whitespace-nowrap"
                          style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                        >
                          {formatPrice(p.price)}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <StatusBadge status={p.status} />
                        </td>
                        <td
                          className="px-5 py-3.5 whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {verifiedSet.has(p.id) ? (
                            <div className="inline-flex items-center gap-2">
                              <StockStatusBadge
                                status={resolvePublicStockStatus({
                                  in_stock: p.in_stock,
                                  stock_status: p.stock_status,
                                })}
                                compact
                              />
                              {canViewInventory && (
                                <Link
                                  href="/admin/inventory"
                                  className="text-[11px] font-semibold text-[#47701E] hover:underline"
                                >
                                  Inventory
                                </Link>
                              )}
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleStockToggle(p)}
                              disabled={isToggling || !canUpdateStock}
                              title={
                                !canUpdateStock
                                  ? "Manage stock in Inventory"
                                  : isOut
                                  ? "Click to mark legacy item In stock"
                                  : "Click to mark legacy item Out of stock"
                              }
                              className={`no-btn-slide inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border transition cursor-pointer disabled:opacity-50 ${
                                isOut
                                  ? "bg-[#FEF2F2] text-[#B3261E] border-[#FECACA] hover:bg-[#FEE2E2]"
                                  : "bg-[#F1F7EA] text-[#23410C] border-[#D4E8BE] hover:bg-[#E4F0D7]"
                              }`}
                            >
                              {isToggling ? (
                                <Loader2 size={11} className="animate-spin" />
                              ) : (
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    isOut ? "bg-[#DC261E]" : "bg-[#47701E]"
                                  }`}
                                />
                              )}
                              <span>{isOut ? "Out of stock" : "In stock"}</span>
                            </button>
                          )}
                        </td>
                        <td
                          className="px-5 py-3.5 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <RowActionsMenu
                            label={`Actions for ${p.name}`}
                            items={rowActions}
                            openUpward={paginated.length > 1 && idx >= paginated.length - 1}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile & Tablet Stacked Rows */}
            <div className="lg:hidden divide-y divide-[#F3F4F6]">
              {paginated.map((p) => {
                const mainImg = p.product_images?.find((i) => i.is_main);
                const isOut = p.in_stock === false;
                const isToggling = togglingId === p.id;

                return (
                  <div key={p.id} className="p-4 space-y-3 hover:bg-[#FAFAFA] transition">
                    <div className="flex items-center gap-3">
                      <AdminThumbnail
                        key={mainImg?.url ?? p.id}
                        src={mainImg?.url}
                        alt={p.name}
                        imgClassName="w-11 h-11 rounded-lg object-cover bg-[#F9FAFB] shrink-0 border border-[#E5E7EB]"
                        fallback={
                          <div className="w-11 h-11 rounded-lg bg-[#F3F4F6] border border-[#E5E7EB] flex items-center justify-center text-[#9CA3AF] shrink-0">
                            <Package size={16} />
                          </div>
                        }
                      />
                      <div className="min-w-0 flex-1">
                        {canEdit ? (
                          <Link
                            href={`/admin/products/${p.id}`}
                            className="text-sm font-semibold text-black hover:text-[#47701E] transition block truncate"
                          >
                            {p.name}
                          </Link>
                        ) : (
                          <span className="text-sm font-semibold text-black block truncate">
                            {p.name}
                          </span>
                        )}
                        <p className="text-xs text-[#6B7280]">{p.category}</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span
                        className="font-semibold text-black text-sm"
                        style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                      >
                        {formatPrice(p.price)}
                      </span>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={p.status} />
                        {verifiedSet.has(p.id) ? (
                          <StockStatusBadge
                            status={resolvePublicStockStatus({
                              in_stock: p.in_stock,
                              stock_status: p.stock_status,
                            })}
                            compact
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleStockToggle(p)}
                            disabled={isToggling || !canUpdateStock}
                            className={`no-btn-slide inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border disabled:opacity-50 ${
                              isOut
                                ? "bg-[#FEF2F2] text-[#B3261E] border-[#FECACA]"
                                : "bg-[#F1F7EA] text-[#23410C] border-[#D4E8BE]"
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                isOut ? "bg-[#DC261E]" : "bg-[#47701E]"
                              }`}
                            />
                            <span>{isOut ? "Out of stock" : "In stock"}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-end pt-2 border-t border-[#F3F4F6]">
                      <RowActionsMenu
                        label={`Actions for ${p.name}`}
                        openUpward
                        items={[
                          {
                            type: "button",
                            label: "Quick View",
                            icon: <Eye size={13} className="text-[#6B7280]" />,
                            onClick: () => setDrawerProduct(p),
                          },
                          ...(canEdit
                            ? [
                                {
                                  type: "link" as const,
                                  label: "Edit",
                                  href: `/admin/products/${p.id}`,
                                  icon: <Edit2 size={13} className="text-[#47701E]" />,
                                  tone: "primary" as const,
                                },
                              ]
                            : []),
                          ...(canDelete
                            ? [
                                {
                                  type: "button" as const,
                                  label: "Delete",
                                  icon: <Trash2 size={13} />,
                                  tone: "danger" as const,
                                  onClick: () => setConfirmDelete(p),
                                },
                              ]
                            : []),
                        ]}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              totalItems={sorted.length}
              pageSize={pageSize}
              onPageChange={(p) => setPage(p)}
            />
          </>
        )}
      </div>

      {/* Product Quick-View Side Drawer (inspired by screenshot 1) */}
      <Sheet
        open={Boolean(drawerProduct)}
        onClose={() => setDrawerProduct(null)}
        title="Product Overview"
        fullViewHref={canEdit && drawerProduct ? `/admin/products/${drawerProduct.id}` : undefined}
        fullViewLabel="Open in full view"
        size="lg"
        footer={
          drawerProduct ? (
            <div className="flex flex-wrap items-center justify-between w-full gap-2">
              <div className="flex items-center gap-2">
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(drawerProduct)}
                    className="no-btn-slide inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#FEF2F2] text-[#B3261E] border border-[#FECACA] hover:bg-[#FCE8E6] cursor-pointer"
                  >
                    <Trash2 size={13} /> Delete Product
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                {verifiedSet.has(drawerProduct.id) ? (
                  canViewInventory ? (
                    <Link
                      href="/admin/inventory"
                      className="no-btn-slide px-3 py-2 rounded-lg text-xs font-semibold border border-[#C3E49E] bg-[#E8F3DA] text-[#1F3A0B] hover:bg-[#D5EAC0]"
                    >
                      Manage in Inventory
                    </Link>
                  ) : null
                ) : (
                  canUpdateStock && (
                    <button
                      type="button"
                      disabled={togglingId === drawerProduct.id}
                      onClick={() => handleStockToggle(drawerProduct)}
                      className="no-btn-slide px-3 py-2 rounded-lg text-xs font-medium border border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F9FAFB] disabled:opacity-50 cursor-pointer"
                    >
                      {drawerProduct.in_stock === false ? "Mark In Stock" : "Mark Out of Stock"}
                    </button>
                  )
                )}
                {canEdit && (
                  <Link
                    href={`/admin/products/${drawerProduct.id}`}
                    className="no-btn-slide inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#47701E] text-white hover:bg-[#3B5E18]"
                  >
                    <Edit2 size={13} /> Edit Product
                  </Link>
                )}
              </div>
            </div>
          ) : undefined
        }
      >
        {drawerProduct && (() => {
          const images = drawerProduct.product_images ?? [];
          const mainImg = images.find((i) => i.is_main) || images[0];
          const updatedStr = drawerProduct.updated_at || drawerProduct.created_at
            ? new Date(drawerProduct.updated_at || drawerProduct.created_at || "").toLocaleDateString("en-NG", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })
            : "—";
          return (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <AdminThumbnail
                    src={mainImg?.url}
                    alt={drawerProduct.name}
                    imgClassName="w-12 h-12 rounded-xl object-cover border border-[#E5E7EB] shrink-0"
                    fallback={
                      <div className="w-12 h-12 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] flex items-center justify-center text-[#9CA3AF] shrink-0">
                        <Package size={18} />
                      </div>
                    }
                  />
                  <div className="min-w-0">
                    <h3
                      className="text-base font-bold text-black truncate"
                      style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                    >
                      {drawerProduct.name}
                    </h3>
                    <p className="text-xs text-[#6B7280] font-mono truncate">{drawerProduct.slug}</p>
                  </div>
                </div>
                <StatusBadge status={drawerProduct.status} />
              </div>

              {/* 3-Column Metadata Strip with #E5E7EB hairline dividers */}
              <div className="grid grid-cols-1 sm:grid-cols-3 border border-[#E5E7EB] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E5E7EB] bg-[#F9FAFB]">
                <div className="p-3">
                  <p className="text-[11px] text-[#6B7280]">Last Updated</p>
                  <p className="text-xs font-semibold text-black mt-0.5">{updatedStr}</p>
                </div>
                <div className="p-3">
                  <p className="text-[11px] text-[#6B7280]">Category</p>
                  <p className="text-xs font-semibold text-black mt-0.5">{drawerProduct.category}</p>
                </div>
                <div className="p-3">
                  <p className="text-[11px] text-[#6B7280]">Price</p>
                  <p className="text-xs font-bold text-black mt-0.5">
                    {formatPrice(drawerProduct.price)}
                  </p>
                </div>
              </div>

              {drawerProduct.description && (
                <div>
                  <h4 className="text-xs font-semibold text-black mb-1">Description</h4>
                  <p className="text-xs text-[#4B5563] leading-relaxed">
                    {drawerProduct.description}
                  </p>
                </div>
              )}

              <div>
                <h4 className="text-xs font-semibold text-black mb-2">
                  Product Images ({images.length})
                </h4>
                {images.length === 0 ? (
                  <p className="text-xs text-[#6B7280] bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg p-3">
                    No product photos uploaded yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {images.slice(0, 6).map((img) => (
                      <div
                        key={img.id}
                        className="aspect-square rounded-lg border border-[#E5E7EB] overflow-hidden bg-[#F9FAFB]"
                      >
                        <ResponsiveMediaImage
                          src={img.url}
                          alt={img.alt_text || drawerProduct.name}
                          variantRole="thumbnail"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#6B7280]">Availability</span>
                  <span className="font-semibold text-black">
                    {drawerProduct.in_stock === false ? "Out of stock" : "In stock"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6B7280]">Publication Status</span>
                  <span className="font-semibold text-black capitalize">
                    {drawerProduct.status}
                  </span>
                </div>
              </div>
            </div>
          );
        })()}
      </Sheet>

      <ConfirmActionDialog
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        title={`Delete product "${confirmDelete?.name ?? ""}"?`}
        description="This permanently removes the product from catalogue listings and cannot be undone."
        confirmLabel="Delete Product"
        variant="danger"
        onConfirm={async () => {
          if (!confirmDelete) return;
          const res = await deleteProduct(confirmDelete.id);
          if (res.error) {
            showToast(res.error, "error");
            return;
          }
          showToast(`${confirmDelete.name} deleted.`, "success");
          setConfirmDelete(null);
          setDrawerProduct(null);
          router.refresh();
        }}
      />

      {!canCreate && <span className="hidden" aria-hidden="true" />}
    </div>
  );
}
