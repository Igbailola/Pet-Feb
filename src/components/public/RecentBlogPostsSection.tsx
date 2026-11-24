"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { Check, Search, ChevronRight } from "lucide-react";
import { ResponsiveMediaImage } from "@/components/shared/ResponsiveMediaImage";

interface BlogPostItem {
  id: string | number;
  title: string;
  slug: string;
  cover_image: string | null;
  category: string | null;
  published_at: string | null;
  body: string;
}

interface RecentBlogPostsSectionProps {
  posts: BlogPostItem[];
  currentSlug?: string;
}

export function RecentBlogPostsSection({
  posts,
  currentSlug,
}: RecentBlogPostsSectionProps) {
  const [searchQuery, setSearchQuery] = useState("");

  // Filter out the current post and apply search
  const filteredPosts = useMemo(() => {
    const pool = currentSlug
      ? posts.filter((p) => p.slug !== currentSlug)
      : posts;

    if (!searchQuery.trim()) return pool.slice(0, 3);

    const q = searchQuery.toLowerCase();
    return pool
      .filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.body.toLowerCase().includes(q) ||
          (p.category && p.category.toLowerCase().includes(q))
      )
      .slice(0, 3);
  }, [posts, currentSlug, searchQuery]);

  return (
    <section className="bg-black rounded-[24px] sm:rounded-[32px] p-4 sm:p-8 lg:p-[45px] w-full">
      {/* Header + Search Area */}
      <div className="flex items-start justify-between gap-8 mb-6 sm:mb-[28px]">
        <div className="flex flex-col gap-4 sm:gap-[24px] max-w-[742px] w-full">
          {/* Title row */}
          <div className="flex flex-col gap-2 sm:gap-[12px]">
            <div className="flex items-center gap-2 sm:gap-[12px]">
              <div className="w-[20px] h-[20px] rounded-full bg-[#7BB042] flex items-center justify-center shrink-0">
                <Check className="w-3 h-3 text-white" strokeWidth={3} />
              </div>
              <h2 className="font-heading font-medium text-2xl sm:text-[32px] text-white leading-tight">
                Our Recent Blog Post
              </h2>
            </div>
            <p className="text-[#EBEBEB] text-sm sm:text-base lg:text-[20px] leading-relaxed font-sans font-normal">
              Discover a wide range of high-quality solar panels, inverters, and
              batteries designed to power homes, businesses, and communities
              across Nigeria. Every product is tested for performance,
              durability, and efficiency giving you reliable clean energy you can
              trust.
            </p>
          </div>

          {/* Search Bar */}
          <div className="bg-[#EBEBEB] rounded-[12px] p-2 sm:p-[12px]">
            <div className="bg-white border border-[#C0C0C0]/20 rounded-[8px] h-11 sm:h-[48px] flex items-center px-3 sm:px-[16px] gap-2 sm:gap-[10px]">
              <input
                type="text"
                placeholder="Search Blog Post"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="flex-1 bg-transparent text-xs sm:text-[14px] text-black placeholder-[#C0C0C0] focus:outline-none font-sans"
              />
              <Search className="w-4 h-4 sm:w-[24px] sm:h-[24px] text-[#C0C0C0] shrink-0" />
            </div>
          </div>
        </div>

        {/* Right chevron */}
        <div className="hidden lg:flex items-center justify-end flex-1 pt-[126px]">
          <ChevronRight className="w-[24px] h-[24px] text-white" />
        </div>
      </div>

      {/* Blog Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-[8px]">
        {filteredPosts.map((post) => {
          const coverUrl =
            post.cover_image ||
            "https://framerusercontent.com/images/3nbXbY6KeeNsRkGhg0TmSY1jlU.png?width=3906&height=1656";
          const formattedDate = post.published_at
            ? new Date(post.published_at).toLocaleDateString("en-US", {
                month: "long",
                day: "numeric",
                year: "numeric",
              })
            : "Recently Published";

          return (
            <div
              key={post.id}
              className="bg-white rounded-[20px] sm:rounded-[24px] p-4 sm:p-[16px] flex flex-col gap-4 sm:gap-[26px] shadow-[0px_2px_11px_rgba(45,45,45,0.1)]"
            >
              {/* Card Image */}
              <div className="w-full h-[180px] sm:h-[260px] rounded-[14px] sm:rounded-[20px] overflow-hidden bg-[#333] relative">
                <ResponsiveMediaImage
                  src={coverUrl}
                  alt={post.title}
                  variantRole="card"
                  className="w-full h-full object-cover"
                />
              </div>

              {/* Card Content */}
              <div className="flex flex-col gap-3 sm:gap-[16px]">
                {/* Category + Title */}
                <div className="flex flex-col gap-2 sm:gap-[26px]">
                  <span className="bg-[#F2F7EC] text-[#577D2F] font-sans font-medium text-xs sm:text-[16px] px-3 sm:px-[24px] py-1 sm:py-[10px] rounded-[24px] self-start">
                    {post.category || "News"}
                  </span>
                  <h3 className="font-heading font-medium text-lg sm:text-[28px] text-black leading-snug sm:leading-[1.3] tracking-[-0.14px]">
                    {post.title}
                  </h3>
                </div>

                {/* Excerpt + Read More */}
                <div className="flex flex-col gap-3 sm:gap-[16px]">
                  <p className="font-sans font-normal text-xs sm:text-[16px] text-[#767676] leading-relaxed sm:leading-[1.6] line-clamp-2 sm:line-clamp-3">
                    {post.body.slice(0, 160)}
                    {post.body.length > 160 ? "..." : ""}
                  </p>
                  <Link
                    href={`/blog/${post.slug}`}
                    className="bg-[#47701E] text-white font-heading font-bold text-sm sm:text-[18px] rounded-[12px] py-2.5 sm:p-[16px] px-4 text-center w-full sm:w-auto self-start hover:bg-[#3B5E18] transition"
                  >
                    Read More
                  </Link>
                </div>
              </div>

              {/* Author + Date Footer */}
              <div className="border-t border-dashed border-[#C0C0C0] pt-3 sm:pt-[20px] pb-1 sm:pb-[10px] flex items-center justify-between">
                <div className="flex items-center gap-2 sm:gap-[16px]">
                  <div className="w-6 h-6 sm:w-[32px] sm:h-[32px] rounded-full bg-[#7BB042] overflow-hidden shrink-0 flex items-center justify-center text-white font-heading font-bold text-[10px] sm:text-[11px]">
                    PF
                  </div>
                  <span className="font-heading font-medium text-sm sm:text-[18px] text-black tracking-[-0.09px]">
                    Pet-Feb
                  </span>
                </div>
                <span className="font-sans font-normal text-xs sm:text-[14px] text-[#767676] tracking-[-0.07px]">
                  {formattedDate}
                </span>
              </div>
            </div>
          );
        })}

        {filteredPosts.length === 0 && (
          <div className="col-span-full text-center py-12">
            <p className="text-[#EBEBEB] text-[18px] font-sans">
              No blog posts found matching &ldquo;{searchQuery}&rdquo;
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
