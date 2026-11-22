"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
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
import { deleteTestimonial } from "@/app/actions/testimonials";
import { Plus, Search, MessageSquareQuote, CheckCircle2, EyeOff } from "lucide-react";

type Testimonial = {
  id: string;
  author_name: string;
  author_role: string | null;
  message: string;
  photo_url: string | null;
  status: string;
  created_at?: string;
  updated_at?: string;
};

type SortOption = "updated_desc" | "updated_asc" | "name_asc" | "name_desc";

export function TestimonialsList({ testimonials }: { testimonials: Testimonial[] }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "published" | "hidden">("all");
  const [sortBy, setSortBy] = useState<SortOption>("updated_desc");
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const publishedCount = testimonials.filter((t) => t.status === "published").length;
  const hiddenCount = testimonials.filter((t) => t.status === "hidden").length;

  const filtered = testimonials.filter((t) => {
    if (filter !== "all" && t.status !== filter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const matchName = t.author_name.toLowerCase().includes(q);
      const matchRole = (t.author_role ?? "").toLowerCase().includes(q);
      const matchMsg = t.message.toLowerCase().includes(q);
      if (!matchName && !matchRole && !matchMsg) return false;
    }
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (sortBy === "name_asc") return a.author_name.localeCompare(b.author_name);
    if (sortBy === "name_desc") return b.author_name.localeCompare(a.author_name);
    const dateA = new Date(a.updated_at || a.created_at || 0).getTime();
    const dateB = new Date(b.updated_at || b.created_at || 0).getTime();
    if (sortBy === "updated_asc") return dateA - dateB;
    return dateB - dateA;
  });

  const totalPages = Math.ceil(sorted.length / pageSize) || 1;
  const currentPage = Math.min(page, totalPages);
  const paginated = sorted.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const tabs: { key: "all" | "published" | "hidden"; label: string; count: number }[] = [
    { key: "all", label: "All", count: testimonials.length },
    { key: "published", label: "Published", count: publishedCount },
    { key: "hidden", label: "Hidden", count: hiddenCount },
  ];

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Testimonials"
        description="Manage customer reviews and control visibility on the public storefront."
        action={
          <Link
            href="/admin/testimonials/new"
            className="no-btn-slide inline-flex items-center justify-center gap-2 bg-[#47701E] text-white font-semibold rounded-lg px-4 py-2 min-h-[38px] text-xs sm:text-sm hover:bg-[#3B5E18] transition"
          >
            <Plus size={16} />
            <span>New Testimonial</span>
          </Link>
        }
      />

      <MetricStrip
        items={[
          {
            key: "total",
            label: "Total Reviews",
            value: testimonials.length,
            subtext: "Client testimonials on record",
            icon: <MessageSquareQuote size={16} />,
          },
          {
            key: "published",
            label: "Published",
            value: publishedCount,
            subtext: "Visible on website",
            icon: <CheckCircle2 size={16} />,
            statusDot: publishedCount > 0 ? "green" : "neutral",
            statusText: publishedCount > 0 ? "Live" : "None live",
          },
          {
            key: "hidden",
            label: "Hidden",
            value: hiddenCount,
            subtext: "Draft or unpublished",
            icon: <EyeOff size={16} />,
          },
        ]}
      />

      <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0">
            {tabs.map((tab) => {
              const active = filter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setFilter(tab.key);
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
                placeholder="Search client or quote…"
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
              search || filter !== "all"
                ? "No testimonials match the current filter."
                : "No testimonials recorded yet."
            }
            action={
              !search && filter === "all" ? (
                <Link
                  href="/admin/testimonials/new"
                  className="no-btn-slide inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#47701E] text-white hover:bg-[#3B5E18] transition"
                >
                  <Plus size={14} /> Add first testimonial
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
                    <th className="px-5 py-3">Author</th>
                    <th className="px-5 py-3">Review</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F4F6]">
                  {paginated.map((t) => (
                    <tr key={t.id} className="hover:bg-[#F9FAFB] transition">
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <AdminThumbnail
                            key={t.photo_url ?? t.id}
                            src={t.photo_url}
                            alt={t.author_name}
                            imgClassName="w-8 h-8 rounded-full object-cover bg-[#F9FAFB] shrink-0 border border-[#E5E7EB]"
                            fallback={
                              <div className="w-8 h-8 rounded-full bg-[#F1F7EA] flex items-center justify-center text-[#23410C] font-semibold text-xs shrink-0">
                                {t.author_name.charAt(0).toUpperCase()}
                              </div>
                            }
                          />
                          <div className="min-w-0">
                            <Link
                              href={`/admin/testimonials/${t.id}`}
                              className="font-semibold text-black hover:text-[#47701E] transition block truncate max-w-[180px]"
                            >
                              {t.author_name}
                            </Link>
                            {t.author_role && (
                              <span className="text-[11px] text-[#6B7280] block truncate max-w-[180px]">
                                {t.author_role}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-[#4B5563] max-w-md">
                        <p className="line-clamp-2 text-xs leading-relaxed">
                          &ldquo;{t.message}&rdquo;
                        </p>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <StatusBadge status={t.status} />
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-3">
                          <Link
                            href={`/admin/testimonials/${t.id}`}
                            className="text-xs font-semibold text-[#47701E] hover:underline"
                          >
                            Edit
                          </Link>
                          <DeleteButton
                            itemName={`Testimonial from ${t.author_name}`}
                            onDelete={async () => {
                              await deleteTestimonial(t.id);
                              router.refresh();
                            }}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="lg:hidden divide-y divide-[#F3F4F6]">
              {paginated.map((t) => (
                <div key={t.id} className="p-4 space-y-2.5 hover:bg-[#FAFAFA] transition">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <AdminThumbnail
                        key={t.photo_url ?? t.id}
                        src={t.photo_url}
                        alt={t.author_name}
                        imgClassName="w-8 h-8 rounded-full object-cover bg-[#F9FAFB] shrink-0 border border-[#E5E7EB]"
                        fallback={
                          <div className="w-8 h-8 rounded-full bg-[#F1F7EA] flex items-center justify-center text-[#23410C] font-semibold text-xs shrink-0">
                            {t.author_name.charAt(0).toUpperCase()}
                          </div>
                        }
                      />
                      <div className="min-w-0">
                        <Link
                          href={`/admin/testimonials/${t.id}`}
                          className="text-sm font-semibold text-black hover:text-[#47701E] truncate block"
                        >
                          {t.author_name}
                        </Link>
                        {t.author_role && (
                          <p className="text-xs text-[#6B7280] truncate">{t.author_role}</p>
                        )}
                      </div>
                    </div>
                    <StatusBadge status={t.status} />
                  </div>
                  <p className="text-xs text-[#4B5563] line-clamp-2">&ldquo;{t.message}&rdquo;</p>
                  <div className="flex items-center justify-end gap-4 pt-1">
                    <Link
                      href={`/admin/testimonials/${t.id}`}
                      className="text-xs font-semibold text-[#47701E] hover:underline"
                    >
                      Edit
                    </Link>
                    <DeleteButton
                      itemName={`Testimonial from ${t.author_name}`}
                      onDelete={async () => {
                        await deleteTestimonial(t.id);
                        router.refresh();
                      }}
                    />
                  </div>
                </div>
              ))}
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
