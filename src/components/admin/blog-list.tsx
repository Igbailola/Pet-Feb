"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  PageHeader,
  MetricStrip,
  StatusBadge,
  EmptyState,
  Pagination,
  SortSelect,
} from "./ui";
import { ResponsiveMediaImage } from "@/components/shared/ResponsiveMediaImage";
import { deleteBlogPost } from "@/app/actions/blog";
import { Sheet } from "@/components/ui/sheet";
import { ConfirmActionDialog } from "./confirm-action-dialog";
import { useToast } from "./toast";
import {
  Plus,
  Search,
  FileText,
  CheckCircle2,
  FilePen,
  Edit2,
  Trash2,
  MoreHorizontal,
  Eye,
} from "lucide-react";

type Post = {
  id: string;
  title: string;
  slug: string;
  category: string | null;
  body?: string | null;
  cover_image?: string | null;
  status: string;
  published_at: string | null;
  created_at: string;
  updated_at?: string;
};

type SortOption = "updated_desc" | "updated_asc" | "title_asc" | "title_desc";

export function BlogList({
  posts,
  canCreate = true,
  canEdit = true,
  canDelete = true,
}: {
  posts: Post[];
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<SortOption>("updated_desc");
  const [page, setPage] = useState(1);
  const [drawerPost, setDrawerPost] = useState<Post | null>(null);
  const [confirmDeletePost, setConfirmDeletePost] = useState<Post | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const pageSize = 10;

  useEffect(() => {
    if (!openMenuId) return;
    const handleOutside = () => setOpenMenuId(null);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenuId(null);
    };
    document.addEventListener("click", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("click", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [openMenuId]);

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
          canCreate ? (
            <Link
              href="/admin/blog/new"
              className="no-btn-slide inline-flex items-center justify-center gap-2 bg-[#47701E] text-white font-semibold rounded-lg px-4 py-2 min-h-[38px] text-xs sm:text-sm hover:bg-[#3B5E18] transition"
            >
              <Plus size={16} />
              <span>New Journal Post</span>
            </Link>
          ) : undefined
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

      <div className="bg-white rounded-xl border border-[#E5E7EB]">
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
              canCreate && !search && statusFilter === "all" ? (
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
            <div className="hidden lg:block overflow-visible">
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
                  {paginated.map((p, idx) => {
                    const isMenuOpen = openMenuId === p.id;
                    const openUpward = paginated.length > 1 && idx >= paginated.length - 1;
                    return (
                      <tr
                        key={p.id}
                        onClick={() => setDrawerPost(p)}
                        className="hover:bg-[#F9FAFB] transition cursor-pointer"
                      >
                        <td className="px-5 py-3.5">
                          {canEdit ? (
                            <Link
                              href={`/admin/blog/${p.id}`}
                              onClick={(e) => e.stopPropagation()}
                              className="font-semibold text-black hover:text-[#47701E] transition block truncate max-w-md"
                            >
                              {p.title}
                            </Link>
                          ) : (
                            <span className="font-semibold text-black block truncate max-w-md">
                              {p.title}
                            </span>
                          )}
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
                        <td
                          className="px-5 py-3.5 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="relative inline-flex justify-end">
                            <button
                              type="button"
                              aria-label={`Actions for ${p.title}`}
                              aria-expanded={isMenuOpen}
                              aria-haspopup="menu"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenMenuId((prev) => (prev === p.id ? null : p.id));
                              }}
                              className="no-btn-slide w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#6B7280] hover:text-black hover:bg-[#F3F4F6] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#47701E]/30 transition cursor-pointer"
                            >
                              <MoreHorizontal size={16} />
                            </button>

                            {isMenuOpen && (
                              <div
                                role="menu"
                                onClick={(e) => e.stopPropagation()}
                                className={`absolute right-0 z-30 w-40 rounded-xl border border-[#E5E7EB] bg-white shadow-lg py-1.5 text-left ${
                                  openUpward ? "bottom-full mb-1.5" : "top-full mt-1.5"
                                }`}
                              >
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    setDrawerPost(p);
                                  }}
                                  className="no-btn-slide w-full flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#374151] hover:bg-[#F9FAFB] hover:text-black transition cursor-pointer"
                                >
                                  <Eye size={13} className="text-[#6B7280]" />
                                  <span>Quick View</span>
                                </button>
                                {canEdit && (
                                  <Link
                                    href={`/admin/blog/${p.id}`}
                                    role="menuitem"
                                    onClick={() => setOpenMenuId(null)}
                                    className="w-full flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#374151] hover:bg-[#F4F9EC] hover:text-[#1F3A0B] transition"
                                  >
                                    <Edit2 size={13} className="text-[#47701E]" />
                                    <span>Edit</span>
                                  </Link>
                                )}
                                {canDelete && (
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      setConfirmDeletePost(p);
                                    }}
                                    className="no-btn-slide w-full flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#B3261E] hover:bg-[#FEF2F2] transition cursor-pointer"
                                  >
                                    <Trash2 size={13} />
                                    <span>Delete</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="lg:hidden divide-y divide-[#F3F4F6]">
              {paginated.map((p) => {
                const isMenuOpen = openMenuId === `mobile-${p.id}`;
                return (
                  <div key={p.id} className="p-4 space-y-2 hover:bg-[#FAFAFA] transition">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        {canEdit ? (
                          <Link
                            href={`/admin/blog/${p.id}`}
                            className="text-sm font-semibold text-black hover:text-[#47701E] transition block truncate"
                          >
                            {p.title}
                          </Link>
                        ) : (
                          <span className="text-sm font-semibold text-black block truncate">
                            {p.title}
                          </span>
                        )}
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
                      <div className="relative">
                        <button
                          type="button"
                          aria-label={`Actions for ${p.title}`}
                          aria-expanded={isMenuOpen}
                          aria-haspopup="menu"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMenuId((prev) =>
                              prev === `mobile-${p.id}` ? null : `mobile-${p.id}`
                            );
                          }}
                          className="no-btn-slide w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#6B7280] hover:text-black hover:bg-[#F3F4F6] transition cursor-pointer"
                        >
                          <MoreHorizontal size={16} />
                        </button>
                        {isMenuOpen && (
                          <div
                            role="menu"
                            onClick={(e) => e.stopPropagation()}
                            className="absolute right-0 bottom-full mb-1.5 z-30 w-40 rounded-xl border border-[#E5E7EB] bg-white shadow-lg py-1.5 text-left"
                          >
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMenuId(null);
                                setDrawerPost(p);
                              }}
                              className="no-btn-slide w-full flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#374151] hover:bg-[#F9FAFB] hover:text-black transition cursor-pointer"
                            >
                              <Eye size={13} className="text-[#6B7280]" />
                              <span>Quick View</span>
                            </button>
                            {canEdit && (
                              <Link
                                href={`/admin/blog/${p.id}`}
                                role="menuitem"
                                onClick={() => setOpenMenuId(null)}
                                className="w-full flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#374151] hover:bg-[#F4F9EC] hover:text-[#1F3A0B] transition"
                              >
                                <Edit2 size={13} className="text-[#47701E]" />
                                <span>Edit</span>
                              </Link>
                            )}
                            {canDelete && (
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setConfirmDeletePost(p);
                                }}
                                className="no-btn-slide w-full flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#B3261E] hover:bg-[#FEF2F2] transition cursor-pointer"
                              >
                                <Trash2 size={13} />
                                <span>Delete</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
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

      {/* Article Quick-View Side Drawer */}
      <Sheet
        open={Boolean(drawerPost)}
        onClose={() => setDrawerPost(null)}
        title="Article Overview"
        fullViewHref={canEdit && drawerPost ? `/admin/blog/${drawerPost.id}` : undefined}
        fullViewLabel="Open in full view"
        size="lg"
        footer={
          drawerPost ? (
            <div className="flex flex-wrap items-center justify-between w-full gap-2">
              <div>
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeletePost(drawerPost)}
                    className="no-btn-slide inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#FEF2F2] text-[#B3261E] border border-[#FECACA] hover:bg-[#FCE8E6] cursor-pointer"
                  >
                    <Trash2 size={13} /> Delete Article
                  </button>
                )}
              </div>
              {canEdit && (
                <Link
                  href={`/admin/blog/${drawerPost.id}`}
                  className="no-btn-slide inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#47701E] text-white hover:bg-[#3B5E18]"
                >
                  <Edit2 size={13} /> Edit Article
                </Link>
              )}
            </div>
          ) : undefined
        }
      >
        {drawerPost && (
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3
                  className="text-base font-bold text-black"
                  style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                >
                  {drawerPost.title}
                </h3>
                <p className="text-xs text-[#6B7280] font-mono mt-0.5">/blog/{drawerPost.slug}</p>
              </div>
              <StatusBadge status={drawerPost.status} />
            </div>

            {drawerPost.cover_image && (
              <div className="aspect-video rounded-xl border border-[#E5E7EB] overflow-hidden bg-[#F9FAFB]">
                <ResponsiveMediaImage
                  src={drawerPost.cover_image}
                  alt={drawerPost.title}
                  variantRole="card"
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 border border-[#E5E7EB] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E5E7EB] bg-[#F9FAFB]">
              <div className="p-3">
                <p className="text-[11px] text-[#6B7280]">Category</p>
                <p className="text-xs font-semibold text-black mt-0.5">
                  {drawerPost.category ?? "General"}
                </p>
              </div>
              <div className="p-3">
                <p className="text-[11px] text-[#6B7280]">Status</p>
                <p className="text-xs font-semibold text-black mt-0.5 capitalize">
                  {drawerPost.status}
                </p>
              </div>
              <div className="p-3">
                <p className="text-[11px] text-[#6B7280]">Published</p>
                <p className="text-xs font-semibold text-black mt-0.5">
                  {drawerPost.published_at
                    ? new Date(drawerPost.published_at).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })
                    : "Not published"}
                </p>
              </div>
            </div>

            {drawerPost.body && (
              <div>
                <h4 className="text-xs font-semibold text-black mb-1">Content Preview</h4>
                <p className="text-xs text-[#4B5563] leading-relaxed line-clamp-6">
                  {drawerPost.body}
                </p>
              </div>
            )}
          </div>
        )}
      </Sheet>

      <ConfirmActionDialog
        open={Boolean(confirmDeletePost)}
        onClose={() => setConfirmDeletePost(null)}
        title={`Delete "${confirmDeletePost?.title ?? ""}"?`}
        description="This permanently removes the journal post and cannot be undone."
        confirmLabel="Delete Article"
        variant="danger"
        onConfirm={async () => {
          if (!confirmDeletePost) return;
          const res = await deleteBlogPost(confirmDeletePost.id);
          if (res.error) {
            showToast(res.error, "error");
            return;
          }
          showToast("Journal post deleted.", "success");
          setConfirmDeletePost(null);
          setDrawerPost(null);
          router.refresh();
        }}
      />

      {!canCreate && <span className="hidden" aria-hidden="true" />}
    </div>
  );
}
