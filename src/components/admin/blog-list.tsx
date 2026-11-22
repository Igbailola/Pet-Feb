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
} from "./ui";
import { deleteBlogPost } from "@/app/actions/blog";
import { Plus, Search, FileText, CheckCircle2, FilePen } from "lucide-react";

type Post = {
  id: string;
  title: string;
  slug: string;
  category: string | null;
  status: string;
  published_at: string | null;
  created_at: string;
  updated_at?: string;
};

type SortOption = "updated_desc" | "updated_asc" | "title_asc" | "title_desc";

export function BlogList({ posts }: { posts: Post[] }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<SortOption>("updated_desc");
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const publishedCount = posts.filter((p) => p.status === "published").length;
  const draftCount = posts.filter((p) => p.status === "draft").length;

  const filtered = posts.filter((p) => {
    if (search.trim()) {
      const q = search.toLowerCase();
      const matchTitle = p.title.toLowerCase().includes(q);
      const matchCat = (p.category ?? "").toLowerCase().includes(q);
      const matchSlug = p.slug.toLowerCase().includes(q);
      if (!matchTitle && !matchCat && !matchSlug) return false;
    }

    if (statusFilter === "published" && p.status !== "published") return false;
    if (statusFilter === "draft" && p.status !== "draft") return false;

    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (sortBy === "title_asc") return a.title.localeCompare(b.title);
    if (sortBy === "title_desc") return b.title.localeCompare(a.title);
    const dateA = new Date(a.updated_at || a.created_at).getTime();
    const dateB = new Date(b.updated_at || b.created_at).getTime();
    if (sortBy === "updated_asc") return dateA - dateB;
    return dateB - dateA;
  });

  const totalPages = Math.ceil(sorted.length / pageSize) || 1;
  const currentPage = Math.min(page, totalPages);
  const paginated = sorted.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const tabs = [
    { key: "all", label: "All", count: posts.length },
    { key: "published", label: "Published", count: publishedCount },
    { key: "draft", label: "Draft", count: draftCount },
  ];

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Journal"
        description="Write, edit, and publish technical guides and company updates."
        action={
          <Link
            href="/admin/blog/new"
            className="no-btn-slide inline-flex items-center justify-center gap-2 bg-[#47701E] text-white font-semibold rounded-lg px-4 py-2 min-h-[38px] text-xs sm:text-sm hover:bg-[#3B5E18] transition"
          >
            <Plus size={16} />
            <span>New Journal Post</span>
          </Link>
        }
      />

      <MetricStrip
        items={[
          {
            key: "total",
            label: "Total Articles",
            value: posts.length,
            subtext: "All journal entries",
            icon: <FileText size={16} />,
          },
          {
            key: "published",
            label: "Published",
            value: publishedCount,
            subtext: "Live on website",
            icon: <CheckCircle2 size={16} />,
            statusDot: publishedCount > 0 ? "green" : "neutral",
            statusText: publishedCount > 0 ? "Live" : "None live",
          },
          {
            key: "draft",
            label: "Drafts",
            value: draftCount,
            subtext: "Awaiting publication",
            icon: <FilePen size={16} />,
          },
        ]}
      />

      <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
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
                placeholder="Search articles…"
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
                { label: "Title (A–Z)", value: "title_asc" },
                { label: "Title (Z–A)", value: "title_desc" },
              ]}
            />
          </div>
        </div>

        {sorted.length === 0 ? (
          <EmptyState
            embedded
            message={
              search || statusFilter !== "all"
                ? "No journal posts match your current filters."
                : "No journal posts published yet."
            }
            action={
              !search && statusFilter === "all" ? (
                <Link
                  href="/admin/blog/new"
                  className="no-btn-slide inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#47701E] text-white hover:bg-[#3B5E18] transition"
                >
                  <Plus size={14} /> Write first post
                </Link>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-[13px]">
                <thead>
                  <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[#6B7280] font-medium text-xs">
                    <th className="px-5 py-3">Article</th>
                    <th className="px-5 py-3">Category</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Published</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F4F6]">
                  {paginated.map((p) => (
                    <tr key={p.id} className="hover:bg-[#F9FAFB] transition">
                      <td className="px-5 py-3.5">
                        <Link
                          href={`/admin/blog/${p.id}`}
                          className="font-semibold text-black hover:text-[#47701E] transition block truncate max-w-md"
                        >
                          {p.title}
                        </Link>
                        <span className="text-[11px] text-[#6B7280] block truncate">{p.slug}</span>
                      </td>
                      <td className="px-5 py-3.5 text-[#4B5563] whitespace-nowrap">
                        {p.category ?? "General"}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <StatusBadge status={p.status} />
                      </td>
                      <td className="px-5 py-3.5 text-[#6B7280] whitespace-nowrap text-xs">
                        {p.published_at
                          ? new Date(p.published_at).toLocaleDateString("en-GB", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                              timeZone: "UTC",
                            })
                          : "—"}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-3">
                          <Link
                            href={`/admin/blog/${p.id}`}
                            className="text-xs font-semibold text-[#47701E] hover:underline"
                          >
                            Edit
                          </Link>
                          <DeleteButton
                            itemName={p.title}
                            onDelete={async () => {
                              await deleteBlogPost(p.id);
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

            <div className="lg:hidden divide-y divide-[#F3F4F6]">
              {paginated.map((p) => (
                <div key={p.id} className="p-4 space-y-2 hover:bg-[#FAFAFA] transition">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/admin/blog/${p.id}`}
                        className="text-sm font-semibold text-black hover:text-[#47701E] transition block truncate"
                      >
                        {p.title}
                      </Link>
                      <p className="text-xs text-[#6B7280]">{p.category ?? "General"}</p>
                    </div>
                    <StatusBadge status={p.status} />
                  </div>

                  <div className="flex items-center justify-between text-xs text-[#6B7280] pt-1">
                    <span>
                      {p.published_at
                        ? `Published ${new Date(p.published_at).toLocaleDateString("en-GB", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                            timeZone: "UTC",
                          })}`
                        : "Not published"}
                    </span>
                    <div className="flex items-center gap-4">
                      <Link
                        href={`/admin/blog/${p.id}`}
                        className="text-xs font-semibold text-[#47701E] hover:underline"
                      >
                        Edit
                      </Link>
                      <DeleteButton
                        itemName={p.title}
                        onDelete={async () => {
                          await deleteBlogPost(p.id);
                          router.refresh();
                        }}
                      />
                    </div>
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
