"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  PageHeader,
  MetricStrip,
  StatusBadge,
  DeleteButton,
  EmptyState,
  Pagination,
  SortSelect,
  AdminThumbnail,
} from "./ui";
import { deleteProduct, toggleProductStock } from "@/app/actions/products";
import { useToast } from "./toast";
import { Plus, Search, Loader2, Package, CheckCircle2, AlertTriangle, Wrench } from "lucide-react";

type Product = {
  id: string;
  name: string;
  slug: string;
  price: number;
  category: string;
  status: string;
  in_stock?: boolean;
  created_at?: string;
  updated_at?: string;
  product_images?: { id: string; url: string; is_main: boolean }[];
};

type SortOption = "updated_desc" | "updated_asc" | "name_asc" | "name_desc";

export function ProductsList({
  products,
  accessories,
}: {
  products: Product[];
  accessories: { id: string; name: string }[];
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<SortOption>("updated_desc");
  const [page, setPage] = useState(1);
  const [togglingId, setTogglingId] = useState<string | null>(null);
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
          <Link
            href="/admin/products/new"
            className="no-btn-slide inline-flex items-center justify-center gap-2 bg-[#47701E] text-white font-semibold rounded-lg px-4 py-2 min-h-[38px] text-xs sm:text-sm hover:bg-[#3B5E18] transition"
          >
            <Plus size={16} />
            <span>Add Product</span>
          </Link>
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
              !search && statusFilter === "all" ? (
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
            <div className="hidden lg:block overflow-x-auto">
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
                  {paginated.map((p) => {
                    const mainImg = p.product_images?.find((i) => i.is_main);
                    const isOut = p.in_stock === false;
                    const isToggling = togglingId === p.id;

                    return (
                      <tr key={p.id} className="hover:bg-[#F9FAFB] transition">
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
                              <Link
                                href={`/admin/products/${p.id}`}
                                className="font-semibold text-black hover:text-[#47701E] transition block truncate max-w-xs"
                              >
                                {p.name}
                              </Link>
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
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleStockToggle(p)}
                            disabled={isToggling}
                            title={isOut ? "Click to mark In stock" : "Click to mark Out of stock"}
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
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-3">
                            <Link
                              href={`/admin/products/${p.id}`}
                              className="text-xs font-semibold text-[#47701E] hover:underline"
                            >
                              Edit
                            </Link>
                            <DeleteButton
                              itemName={p.name}
                              onDelete={async () => {
                                await deleteProduct(p.id);
                                router.refresh();
                              }}
                            />
                          </div>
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
                        <Link
                          href={`/admin/products/${p.id}`}
                          className="text-sm font-semibold text-black hover:text-[#47701E] transition block truncate"
                        >
                          {p.name}
                        </Link>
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
                        <button
                          type="button"
                          onClick={() => handleStockToggle(p)}
                          disabled={isToggling}
                          className={`no-btn-slide inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${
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
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-4 pt-2 border-t border-[#F3F4F6]">
                      <Link
                        href={`/admin/products/${p.id}`}
                        className="text-xs font-semibold text-[#47701E] hover:underline"
                      >
                        Edit
                      </Link>
                      <DeleteButton
                        itemName={p.name}
                        onDelete={async () => {
                          await deleteProduct(p.id);
                          router.refresh();
                        }}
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
    </div>
  );
}
