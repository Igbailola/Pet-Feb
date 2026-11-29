"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import {
  Search,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  SlidersHorizontal,
  ArrowUpDown,
  LayoutGrid,
  X,
} from "lucide-react";
import type { Product } from "@/lib/public-types";
import { formatNaira, resolveMediaUrl } from "@/lib/public-types";
import { ProductCardButton } from "@/components/public/ProductCardButton";
import { ResponsiveMediaImage } from "@/components/shared/ResponsiveMediaImage";
import { PublicStockBadge } from "@/components/public/PublicStockBadge";
import { MobileSwipeHint } from "@/components/public/MobileSwipeHint";
import { SHOP_CATEGORIES, matchesShopCategory } from "@/lib/products-store";

interface ShopCatalogProps {
  products: Product[];
  initialCategory?: string;
}

const CATEGORIES = SHOP_CATEGORIES;

type SortOption = "featured" | "price-asc" | "price-desc" | "name-asc";

function resolveInitialCategory(raw?: string): string {
  if (!raw) return "All Product";
  const lower = raw.trim().toLowerCase();
  const exact = CATEGORIES.find((c) => c.toLowerCase() === lower);
  if (exact) return exact;
  if (lower.includes("shs") || lower.includes("solar home") || lower.includes("kit")) {
    return "Solar Home System (SHS)";
  }
  if (lower.includes("inverter")) return "Inverters";
  if (lower.includes("batter")) return "Batteries";
  if (lower.includes("panel")) return "Solar Panels";
  if (lower.includes("charge") || lower.includes("controller")) return "Charge controllers";
  if (lower.includes("flood") || lower.includes("light")) return "Flood lights";
  if (lower.includes("fridge")) return "Solar Fridge";
  if (lower.includes("pump")) return "Solar Pump";
  if (lower.includes("heater") || lower.includes("water")) return "Solar Water Heater";
  if (lower.includes("power bank") || lower.includes("powerbank")) return "Solar Power Banks";
  if (lower.includes("accessor")) return "Accessories";
  return "All Product";
}

export function ShopCatalog({ products, initialCategory }: ShopCatalogProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>(
    resolveInitialCategory(initialCategory)
  );
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const categoryDropdownRef = useRef<HTMLDivElement>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("featured");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 6;

  const catalogList = products && products.length > 0 ? products : [];

  // Close category dropdown on outside click or Escape key
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        categoryDropdownRef.current &&
        !categoryDropdownRef.current.contains(e.target as Node)
      ) {
        setCategoryDropdownOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setCategoryDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const getCategoryCount = (cat: string): number => {
    if (cat === "All Product") return catalogList.length;
    return catalogList.filter((p) => matchesShopCategory(p, cat)).length;
  };

  // Filter products based on selected category and search query
  const filteredProducts = catalogList.filter((p) => {
    const matchesCategory = matchesShopCategory(p, selectedCategory);

    const matchesSearch = searchQuery.trim()
      ? p.name.toLowerCase().includes(searchQuery.toLowerCase().trim()) ||
        (p.category || "").toLowerCase().includes(searchQuery.toLowerCase().trim()) ||
        (p.description?.toLowerCase().includes(searchQuery.toLowerCase().trim()) ?? false)
      : true;

    return matchesCategory && matchesSearch;
  });

  // Sort products
  const sortedProducts = [...filteredProducts].sort((a, b) => {
    if (sortBy === "price-asc") return a.price - b.price;
    if (sortBy === "price-desc") return b.price - a.price;
    if (sortBy === "name-asc") return a.name.localeCompare(b.name);
    return 0;
  });

  const totalPages = Math.ceil(sortedProducts.length / pageSize) || 1;
  const paginatedProducts = sortedProducts.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const handleSelectCategory = (cat: string) => {
    setSelectedCategory(cat);
    setCategoryDropdownOpen(false);
    setCurrentPage(1);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (cat !== "All Product") {
        url.searchParams.set("category", cat);
      } else {
        url.searchParams.delete("category");
      }
      window.history.replaceState({}, "", url.toString());
    }
  };

  const handleResetFilters = () => {
    setSelectedCategory("All Product");
    setSearchQuery("");
    setSortBy("featured");
    setCurrentPage(1);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.delete("category");
      window.history.replaceState({}, "", url.toString());
    }
  };

  const isFiltering =
    selectedCategory !== "All Product" ||
    searchQuery.trim().length > 0 ||
    sortBy !== "featured";

  return (
    <div className="bg-black text-white rounded-[24px] sm:rounded-[32px] p-4 sm:p-8 lg:p-10 space-y-6 sm:space-y-8 shadow-2xl">
      {/* ── Section Header Row ──────────────────────────────────────────── */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/10 pb-5 sm:pb-6">
        <div className="space-y-2.5 max-w-[740px]">
          <div className="flex items-center gap-3">
            <div className="w-5 h-5 rounded-full bg-[#7BB042] flex items-center justify-center shrink-0">
              <Check className="w-3.5 h-3.5 text-white stroke-[3]" />
            </div>
            <h2 className="font-heading font-bold text-2xl sm:text-[32px] text-white tracking-tight">
              Solar Products &amp; Systems
            </h2>
          </div>
          <p className="text-xs sm:text-sm lg:text-base text-[#D1D5DB] leading-relaxed font-normal">
            Browse verified Solar Home Systems (SHS), hybrid inverters, lithium storage, and solar appliances with transparent Naira pricing and manufacturer warranty support.
          </p>
        </div>

        {/* Live Catalog Counter Badge */}
        <div className="flex items-center gap-2 self-start lg:self-auto bg-[#161616] border border-white/10 rounded-[12px] px-3.5 py-2 text-xs text-gray-300 shrink-0">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#7BB042]" />
          <span>
            Showing <strong className="text-white">{sortedProducts.length}</strong>{" "}
            {sortedProducts.length === 1 ? "product" : "products"}
          </span>
        </div>
      </div>

      {/* ── Unified Filter, Search & Sort Control Bar ───────────────────── */}
      <div className="space-y-3" ref={categoryDropdownRef}>
        <div className="bg-[#D6E7C4] p-2.5 sm:p-3 rounded-[16px] w-full shadow-xs relative">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-center">
            {/* 1. Category Dropdown Selector (4 cols on desktop) */}
            <div className="lg:col-span-4">
              <button
                type="button"
                onClick={() => setCategoryDropdownOpen((prev) => !prev)}
                aria-haspopup="listbox"
                aria-expanded={categoryDropdownOpen}
                aria-label="Select product category"
                className="w-full bg-white hover:bg-[#F9FCF6] text-[#1B1C1C] border border-[#B9D49B] rounded-[12px] px-3.5 h-[48px] flex items-center justify-between gap-2.5 transition shadow-2xs cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#7BB042]"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-[8px] bg-[#E8F3DA] text-[#3F6B1A] flex items-center justify-center shrink-0">
                    <LayoutGrid className="w-4 h-4 text-[#7BB042]" />
                  </span>
                  <div className="text-left min-w-0">
                    <span className="block text-[9px] uppercase tracking-wider font-heading font-bold text-[#5C5C5C] leading-none">
                      Category
                    </span>
                    <span className="block font-heading font-bold text-xs sm:text-sm text-[#1B1C1C] truncate mt-0.5">
                      {selectedCategory}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[11px] font-heading font-bold px-2 py-0.5 rounded-full bg-[#7BB042] text-white">
                    {getCategoryCount(selectedCategory)}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#3F6B1A] transition-transform duration-200 ${
                      categoryDropdownOpen ? "rotate-180" : ""
                    }`}
                  />
                </div>
              </button>
            </div>

            {/* 2. Search Input (5 cols on desktop) */}
            <div className="lg:col-span-5">
              <div className="bg-white border border-[#B9D49B] h-[48px] rounded-[12px] px-3.5 flex items-center justify-between w-full shadow-2xs focus-within:ring-2 focus-within:ring-[#7BB042]">
                <Search className="w-4 h-4 text-[#5C5C5C] shrink-0 mr-2.5 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Search by system name, capacity, or model..."
                  className="w-full bg-transparent text-xs sm:text-sm text-[#1B1C1C] placeholder:text-[#767676] focus:outline-none pr-2 font-sans"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setCurrentPage(1);
                    }}
                    className="p-1 hover:bg-gray-100 rounded-md text-gray-500 hover:text-black cursor-pointer shrink-0"
                    aria-label="Clear search query"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* 3. Sort Selector (3 cols on desktop) */}
            <div className="lg:col-span-3">
              <div className="bg-white border border-[#B9D49B] h-[48px] rounded-[12px] px-3.5 flex items-center justify-between gap-2 w-full shadow-2xs relative">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <ArrowUpDown className="w-4 h-4 text-[#3F6B1A] shrink-0 pointer-events-none" />
                  <select
                    value={sortBy}
                    onChange={(e) => {
                      setSortBy(e.target.value as SortOption);
                      setCurrentPage(1);
                    }}
                    aria-label="Sort products by"
                    className="w-full bg-transparent text-xs sm:text-sm font-heading font-semibold text-[#1B1C1C] focus:outline-none cursor-pointer appearance-none pr-5 truncate"
                  >
                    <option value="featured">Sort: Featured</option>
                    <option value="price-asc">Price: Low to High</option>
                    <option value="price-desc">Price: High to Low</option>
                    <option value="name-asc">Name: A to Z</option>
                  </select>
                </div>
                <ChevronDown className="w-4 h-4 text-[#3F6B1A] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>
          </div>

          {/* Dropdown Menu Panel (Multi-column grid — zero scrollbars) */}
          {categoryDropdownOpen && (
            <div
              role="listbox"
              aria-label="Product categories"
              className="absolute left-0 right-0 top-full mt-2 z-30 bg-white border border-[#D6E7C4] rounded-[16px] p-3 sm:p-4 shadow-2xl text-[#1B1C1C]"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {CATEGORIES.map((cat) => {
                  const isSelected = selectedCategory === cat;
                  const count = getCategoryCount(cat);

                  return (
                    <button
                      key={cat}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => handleSelectCategory(cat)}
                      className={`px-3.5 py-2.5 min-h-[44px] rounded-[10px] text-xs sm:text-sm font-heading transition flex items-center justify-between gap-2 text-left cursor-pointer border ${
                        isSelected
                          ? "bg-[#47701E] text-white font-bold border-[#47701E] shadow-xs"
                          : "bg-[#FBF9F8] hover:bg-[#F4F9EC] text-[#333333] hover:text-black font-medium border-[#EBEBEB]"
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {isSelected && (
                          <Check className="w-4 h-4 text-white shrink-0 stroke-[2.5]" />
                        )}
                        <span className="truncate">{cat}</span>
                      </span>
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                          isSelected
                            ? "bg-white/20 text-white"
                            : "bg-[#E8F3DA] text-[#3F6B1A]"
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Active filter summary tags */}
        {isFiltering && (
          <div className="flex items-center justify-between gap-2 text-xs text-gray-300 flex-wrap px-1 pt-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-gray-400">Active filters:</span>
              {selectedCategory !== "All Product" && (
                <button
                  type="button"
                  onClick={() => handleSelectCategory("All Product")}
                  className="bg-[#1E2B14] border border-[#7BB042]/40 px-2.5 py-1 rounded-full text-[#D6E7C4] hover:text-white flex items-center gap-1.5 cursor-pointer transition"
                >
                  <span>{selectedCategory}</span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="bg-white/10 px-2.5 py-1 rounded-full text-white flex items-center gap-1.5 cursor-pointer hover:bg-white/15 transition"
                >
                  <span>&ldquo;{searchQuery}&rdquo;</span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {sortBy !== "featured" && (
                <span className="bg-white/10 px-2.5 py-1 rounded-full text-white">
                  Sorted by:{" "}
                  {sortBy === "price-asc"
                    ? "Lowest Price"
                    : sortBy === "price-desc"
                    ? "Highest Price"
                    : "Name (A–Z)"}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleResetFilters}
              className="text-[#7BB042] hover:underline cursor-pointer font-heading font-semibold"
            >
              Reset all
            </button>
          </div>
        )}
      </div>

      {/* ── Products Grid ───────────────────────────────────────────────── */}
      {paginatedProducts.length === 0 ? (
        <div className="bg-white/5 p-10 sm:p-16 rounded-[24px] border border-white/10 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-white/10 flex items-center justify-center mx-auto text-gray-400">
            <Search className="w-6 h-6" />
          </div>
          <h3 className="font-heading font-bold text-xl text-white">
            No Solar Products Found
          </h3>
          <p className="text-sm text-gray-300 max-w-md mx-auto">
            {searchQuery
              ? `No solar products matched "${searchQuery}" in category "${selectedCategory}".`
              : `There are currently no products available in category "${selectedCategory}".`}
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[10px] bg-[#47701E] text-white text-sm font-heading font-bold hover:bg-[#3B5E18] transition cursor-pointer"
            >
              Show All Products
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4 sm:space-y-10">
          {paginatedProducts.length > 3 && (
            <MobileSwipeHint count={paginatedProducts.length} label="products" tone="dark" />
          )}
          <div
            className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-7 items-stretch ${
              paginatedProducts.length > 3 ? "mobile-card-rail" : ""
            }`}
          >
            {paginatedProducts.map((product, idx) => {
              const mainImg =
                product.product_images?.find((img) => img.is_main) ||
                product.product_images?.[0];
              const imgUrl =
                (mainImg ? resolveMediaUrl(mainImg.url) : null) ||
                "https://framerusercontent.com/images/cZDf2guX31QP3GfZxLvShnzGxwk.jpg?width=3580&height=2014";

              const isWhiteCard = idx % 3 === 2;

              return (
                <div
                  key={product.id}
                  className={`${
                    isWhiteCard ? "bg-white" : "bg-[#F4F9EC]"
                  } text-gray-900 rounded-[20px] sm:rounded-[24px] p-4 sm:p-5 flex flex-col justify-between shadow-[0px_2px_22px_0px_rgba(45,45,45,0.1)] hover:shadow-xl hover-lift group h-full transition-all`}
                >
                  <div className="flex flex-col space-y-3.5 sm:space-y-4">
                    {/* Image Container with Floating Stock Pill */}
                    <Link
                      href={`/shop/${product.slug}`}
                      className="h-[300px] sm:h-[340px] lg:h-[360px] rounded-[16px] sm:rounded-[18px] bg-[#F4F6F3] overflow-hidden relative flex items-center justify-center p-2"
                      aria-label={`View ${product.name}`}
                    >
                      <ResponsiveMediaImage
                        src={imgUrl}
                        alt={product.name}
                        variantRole="card"
                        thumbnailUrl={mainImg?.thumbnail_url}
                        mobileUrl={mainImg?.mobile_url}
                        width={mainImg?.width}
                        height={mainImg?.height}
                        className="w-full h-full object-contain group-hover:scale-[1.02] transition-transform duration-300"
                      />
                      <PublicStockBadge
                        inStock={product.in_stock}
                        stockStatus={product.stock_status}
                        className="absolute top-3 right-3 z-10 shadow-xs"
                      />
                    </Link>

                    {/* Product Title & Description */}
                    <div className="space-y-1.5 pt-0.5">
                      <h3 className="font-heading font-bold text-[17px] sm:text-[20px] text-black group-hover:text-[#3F6B1A] transition-colors line-clamp-1">
                        <Link href={`/shop/${product.slug}`}>
                          {product.name}
                        </Link>
                      </h3>
                      {product.description && (
                        <p className="font-sans text-xs sm:text-[13px] text-gray-600 line-clamp-2 leading-relaxed">
                          {product.description}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Bottom: Verified Price & View Details Action */}
                  <div className="space-y-3 pt-3.5 border-t border-black/10 mt-4">
                    <div className="flex items-end justify-between gap-2">
                      <div>
                        <span className="text-[10px] sm:text-[11px] uppercase tracking-wider text-gray-500 font-semibold block">
                          Verified Price
                        </span>
                        <div className="font-heading font-bold text-[19px] sm:text-[22px] text-[#111827] leading-tight mt-0.5">
                          {formatNaira(product.price)}
                        </div>
                      </div>
                      <span className="text-[11px] sm:text-xs text-gray-500 font-medium">
                        Min. Order: 1 unit
                      </span>
                    </div>

                    <ProductCardButton
                      href={`/shop/${product.slug}`}
                      className="w-full min-h-[48px] px-6 rounded-[12px] text-[15px] sm:text-[16px] font-heading font-bold shadow-xs"
                      ariaLabel={`View details for ${product.name}`}
                    >
                      View Details
                    </ProductCardButton>
                  </div>
                </div>
              );
            })}
          </div>

          {/* ── Pagination Bar ──────────────────────────────────────────── */}
          {totalPages > 1 && (
            <div className="bg-[#161616] border border-white/10 rounded-[16px] p-3 sm:px-5 sm:py-3.5 flex flex-col sm:flex-row items-center justify-between gap-3">
              <span className="text-xs text-gray-400 font-sans">
                Page <strong className="text-white">{currentPage}</strong> of{" "}
                <strong className="text-white">{totalPages}</strong> · Showing{" "}
                {(currentPage - 1) * pageSize + 1}–
                {Math.min(currentPage * pageSize, sortedProducts.length)} of{" "}
                {sortedProducts.length} products
              </span>

              <div className="flex items-center gap-1.5">
                {/* Previous Button */}
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="h-9 px-3 rounded-[8px] text-xs sm:text-sm font-heading font-semibold text-white bg-white/10 hover:bg-white/15 disabled:opacity-40 disabled:cursor-not-allowed transition flex items-center gap-1 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4 stroke-[2]" />
                  <span>Previous</span>
                </button>

                {/* Page Number Pills */}
                <div className="flex items-center gap-1">
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((pg) => {
                    const isActive = currentPage === pg;
                    return (
                      <button
                        key={pg}
                        type="button"
                        onClick={() => setCurrentPage(pg)}
                        className={`w-9 h-9 rounded-[8px] flex items-center justify-center text-xs sm:text-sm font-heading transition cursor-pointer ${
                          isActive
                            ? "bg-[#7BB042] text-white font-bold shadow-xs"
                            : "bg-white/5 text-gray-300 hover:bg-white/15 font-medium"
                        }`}
                      >
                        {pg}
                      </button>
                    );
                  })}
                </div>

                {/* Next Button */}
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="h-9 px-3 rounded-[8px] text-xs sm:text-sm font-heading font-semibold text-white bg-white/10 hover:bg-white/15 disabled:opacity-40 disabled:cursor-not-allowed transition flex items-center gap-1 cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-4 h-4 stroke-[2]" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
