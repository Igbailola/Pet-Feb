"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Calendar, Clock } from "lucide-react";
import type { BlogPost } from "@/lib/public-types";
import { resolveMediaUrl } from "@/lib/public-types";
import { deriveProcessedImageVariants } from "@/services/media/formats";
import { MobileSwipeHint } from "@/components/public/MobileSwipeHint";

interface BlogCatalogProps {
  posts: BlogPost[];
  initialCategory?: string;
}

function ArticleFallbackVisual({
  category,
  title,
  large = false,
}: {
  category?: string | null;
  title: string;
  large?: boolean;
}) {
  return (
    <div className="w-full h-full bg-gradient-to-br from-[#132207] via-[#1F3A0B] to-[#0B0F08] flex flex-col justify-between p-6 sm:p-8 text-white relative overflow-hidden">
      <div
        className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-[#7BB042]/15 blur-2xl pointer-events-none"
        aria-hidden="true"
      />
      <div
        className="absolute -left-10 -bottom-10 w-44 h-44 rounded-full bg-[#F5B82E]/10 blur-2xl pointer-events-none"
        aria-hidden="true"
      />

      <div className="relative z-10 flex items-center gap-2.5">
        <span className="w-2.5 h-2.5 rounded-full bg-[#F5B82E] shrink-0" aria-hidden="true" />
        <span className="text-[11px] font-heading font-bold uppercase tracking-[0.16em] text-[#C3E49E]">
          Pet-Feb Solar Journal
        </span>
      </div>

      <div className="relative z-10 space-y-3 my-auto py-4">
        <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center text-[#F5B82E]">
          <BookOpen className="w-6 h-6" aria-hidden="true" />
        </div>
        <p
          className={`font-heading font-bold text-white/95 leading-snug line-clamp-2 ${
            large ? "text-xl sm:text-2xl max-w-md" : "text-base sm:text-lg"
          }`}
        >
          {title}
        </p>
      </div>

      {category ? (
        <div className="relative z-10">
          <span className="inline-flex items-center h-[28px] px-3.5 rounded-full bg-white/10 border border-white/15 text-[12px] font-bold text-white">
            {category}
          </span>
        </div>
      ) : (
        <div className="h-2" />
      )}
    </div>
  );
}

function BlogCoverImage({
  src,
  alt,
  category,
  sizes,
  className,
  large = false,
}: {
  src: string | null;
  alt: string;
  category?: string | null;
  sizes?: string;
  className?: string;
  large?: boolean;
}) {
  const [failed, setFailed] = useState(!src);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth === 0) {
      setFailed(true);
    }
  }, [src]);

  if (!src || failed) {
    return <ArticleFallbackVisual category={category} title={alt} large={large} />;
  }

  const derived = deriveProcessedImageVariants(src);
  const hasVariants =
    (derived.thumbnailUrl && derived.thumbnailUrl !== src) ||
    (derived.mobileUrl && derived.mobileUrl !== src);
  const srcSet = hasVariants
    ? [
        derived.thumbnailUrl && derived.thumbnailUrl !== src ? `${derived.thumbnailUrl} 360w` : null,
        derived.mobileUrl && derived.mobileUrl !== src && derived.mobileUrl !== derived.thumbnailUrl
          ? `${derived.mobileUrl} 760w`
          : null,
        `${src} 1800w`,
      ]
        .filter(Boolean)
        .join(", ")
    : undefined;

  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      ref={imgRef}
      src={src}
      srcSet={srcSet}
      sizes={srcSet ? sizes || "(max-width: 640px) 92vw, (max-width: 1024px) 46vw, 420px" : undefined}
      alt={alt}
      loading="lazy"
      decoding="async"
      className={className}
      onError={() => setFailed(true)}
    />
  );
}

export function BlogCatalog({ posts, initialCategory }: BlogCatalogProps) {
  const [selectedCategory, setSelectedCategory] = useState<string | null>(
    initialCategory || null
  );

  // Extract unique non-null categories
  const categories = Array.from(
    new Set(
      posts
        .map((p) => p.category)
        .filter((c): c is string => Boolean(c))
    )
  );

  // Filter posts based on selected category
  const filteredPosts = selectedCategory
    ? posts.filter(
        (p) =>
          p.category &&
          p.category.toLowerCase() === selectedCategory.toLowerCase()
      )
    : posts;

  const handleSelectCategory = (cat: string | null) => {
    setSelectedCategory(cat);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (cat) {
        url.searchParams.set("category", cat);
      } else {
        url.searchParams.delete("category");
      }
      window.history.replaceState({}, "", url.toString());
    }
  };

  // Featured post = first post
  const featuredPost = filteredPosts[0];
  const remainingPosts = filteredPosts.slice(1);

  return (
    <div className="space-y-8 sm:space-y-12">
      {/* ── Category Pill Buttons ──────────────────────────────── */}
      {categories.length > 0 && (
        <div
          role="toolbar"
          aria-label="Filter articles by category"
          className="flex flex-wrap items-center gap-2.5"
        >
          <button
            type="button"
            onClick={() => handleSelectCategory(null)}
            className={`no-btn-slide px-4 py-2 min-h-[40px] rounded-full text-[14px] font-heading font-bold transition cursor-pointer inline-flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7BB042] focus-visible:ring-offset-2 ${
              selectedCategory === null
                ? "bg-[#7BB042] text-white shadow-xs"
                : "bg-white text-[#1B1C1C] border border-[#D9D9D9] hover:bg-[#F2F2F2]"
            }`}
            aria-pressed={selectedCategory === null}
          >
            All Articles ({posts.length})
          </button>

          {categories.map((cat) => {
            const count = posts.filter(
              (p) =>
                p.category &&
                p.category.toLowerCase() === cat.toLowerCase()
            ).length;
            const isSelected =
              selectedCategory?.toLowerCase() === cat.toLowerCase();

            return (
              <button
                key={cat}
                type="button"
                onClick={() =>
                  handleSelectCategory(isSelected ? null : cat)
                }
                className={`no-btn-slide px-4 py-2 min-h-[40px] rounded-full text-[14px] font-heading font-bold transition cursor-pointer inline-flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7BB042] focus-visible:ring-offset-2 ${
                  isSelected
                    ? "bg-[#7BB042] text-white shadow-xs"
                    : "bg-white text-[#1B1C1C] border border-[#D9D9D9] hover:bg-[#F2F2F2]"
                }`}
                aria-pressed={isSelected}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>
      )}

      {/* ── Empty State ────────────────────────────────────────── */}
      {filteredPosts.length === 0 ? (
        <div className="bg-[#F9FAF8] p-12 sm:p-16 rounded-[24px] border border-[#D9D9D9] text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[#E8F3DA] text-[#3F6B1A] flex items-center justify-center mx-auto">
            <BookOpen className="w-7 h-7" />
          </div>
          <h2 className="font-heading font-bold text-xl text-gray-950">
            No Articles Found
          </h2>
          <p className="text-sm text-[#5C5C5C] max-w-md mx-auto leading-relaxed">
            {selectedCategory
              ? `No articles found under the "${selectedCategory}" category.`
              : "Our editorial desk is preparing new technical insights. Please check back soon."}
          </p>
          {selectedCategory && (
            <button
              type="button"
              onClick={() => handleSelectCategory(null)}
              className="no-btn-slide mt-2 inline-flex items-center justify-center min-h-[40px] px-5 rounded-full text-[14px] font-heading font-bold bg-[#7BB042] text-white hover:bg-[#6A9B37] transition cursor-pointer"
            >
              Reset category filter
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-10 sm:space-y-12">
          {/* ── Featured Post Spotlight ────────────────────────── */}
          {featuredPost && (() => {
            const coverUrl = resolveMediaUrl(featuredPost.cover_image);
            const formattedDate = featuredPost.published_at
              ? new Date(featuredPost.published_at).toLocaleDateString("en-NG", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })
              : null;
            const readTime = Math.max(3, Math.round((featuredPost.body?.length || 500) / 800));

            return (
              <article className="bg-white rounded-[24px] sm:rounded-[32px] border border-[#D9D9D9] overflow-hidden shadow-sm hover:border-[#7BB042]/70 transition-colors">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-0">
                  {/* Featured Image */}
                  <Link
                    href={`/blog/${featuredPost.slug}`}
                    className="lg:col-span-6 min-h-[260px] sm:min-h-[340px] lg:min-h-[400px] bg-[#132207] overflow-hidden relative block group"
                  >
                    <BlogCoverImage
                      key={featuredPost.id}
                      src={coverUrl}
                      alt={featuredPost.title}
                      category={featuredPost.category}
                      sizes="(max-width: 1024px) 100vw, 50vw"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      large
                    />
                  </Link>

                  {/* Featured Content */}
                  <div className="lg:col-span-6 p-6 sm:p-10 lg:p-12 flex flex-col justify-center space-y-5">
                    <div className="flex flex-wrap items-center gap-2">
                      {featuredPost.category && (
                        <button
                          type="button"
                          onClick={() => handleSelectCategory(featuredPost.category)}
                          className="no-btn-slide inline-flex items-center h-[28px] px-3.5 rounded-full text-[12px] font-heading font-bold text-[#1F3A0B] bg-[#E8F3DA] border border-[#C3E49E]/70 hover:bg-[#D7ECBC] transition cursor-pointer"
                        >
                          {featuredPost.category}
                        </button>
                      )}
                      <span className="inline-flex items-center h-[28px] px-3.5 rounded-full text-[12px] font-semibold text-[#5C5C5C] bg-[#F2F2F2]">
                        Field Dispatch
                      </span>
                    </div>

                    <h2 className="font-heading font-bold text-2xl sm:text-[32px] text-gray-950 leading-[1.2] tracking-tight">
                      <Link href={`/blog/${featuredPost.slug}`} className="hover:text-[#3F6B1A] transition">
                        {featuredPost.title}
                      </Link>
                    </h2>

                    <p className="text-sm sm:text-base text-[#5C5C5C] line-clamp-3 leading-relaxed">
                      {featuredPost.body}
                    </p>

                    <div className="flex flex-wrap items-center gap-4 text-[13px] text-[#5C5C5C] pt-1">
                      {formattedDate && (
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="w-4 h-4 text-[#7BB042]" aria-hidden="true" />
                          {formattedDate}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-[#7BB042]" aria-hidden="true" />
                        {readTime} min read
                      </span>
                    </div>

                    <div className="pt-2">
                      <Link
                        href={`/blog/${featuredPost.slug}`}
                        className="inline-flex items-center justify-center gap-2 px-6 min-h-[48px] rounded-[12px] text-[15px] font-heading font-bold bg-[#47701E] text-white transition shadow-xs w-full sm:w-fit"
                      >
                        Read Full Engineering Article
                        <ArrowRight className="w-4 h-4" />
                      </Link>
                    </div>
                  </div>
                </div>
              </article>
            );
          })()}

          {/* ── Remaining Articles Showcase (Black Framed Band) ── */}
          {remainingPosts.length > 0 && (
            <div className="bg-black text-white rounded-[24px] sm:rounded-[32px] p-5 sm:p-10 lg:p-12 space-y-6 sm:space-y-8">
              <div className="space-y-2">
                <div className="flex items-center gap-2.5 sm:gap-3">
                  <span className="w-3 sm:w-3.5 h-3 sm:h-3.5 rounded-full bg-[#F5B82E] shrink-0" aria-hidden="true" />
                  <h2 className="font-heading font-bold text-2xl sm:text-[32px] tracking-tight text-white">
                    Latest Engineering Reports
                  </h2>
                </div>
                <p className="text-sm sm:text-base text-[#D9D9D9] max-w-2xl leading-relaxed">
                  Field telemetry, wiring schematics, and solar maintenance insights audited against Nigerian climatic conditions.
                </p>
              </div>

              {remainingPosts.length > 3 && (
                <MobileSwipeHint count={remainingPosts.length} label="articles" tone="dark" />
              )}

              <div
                className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 ${
                  remainingPosts.length > 3 ? "mobile-card-rail" : ""
                }`}
              >
                {remainingPosts.map((post) => {
                  const coverUrl = resolveMediaUrl(post.cover_image);
                  const formattedDate = post.published_at
                    ? new Date(post.published_at).toLocaleDateString("en-NG", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })
                    : null;
                  const readTime = Math.max(3, Math.round((post.body?.length || 500) / 800));

                  return (
                    <article
                      key={post.id}
                      className="bg-white text-black rounded-[20px] sm:rounded-[24px] p-5 sm:p-6 flex flex-col justify-between shadow-lg group"
                    >
                      <div className="space-y-4">
                        {/* Clickable Cover Image */}
                        <Link
                          href={`/blog/${post.slug}`}
                          className="block rounded-[14px] overflow-hidden h-[220px] sm:h-[240px] bg-[#132207] relative"
                        >
                          <BlogCoverImage
                            key={post.id}
                            src={coverUrl}
                            alt={post.title}
                            category={post.category}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        </Link>

                        {/* Category Pill */}
                        {post.category && (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleSelectCategory(post.category)}
                              className="no-btn-slide inline-flex items-center h-[28px] px-3.5 rounded-full text-[12px] font-heading font-bold text-[#1F3A0B] bg-[#E8F3DA] border border-[#C3E49E]/70 hover:bg-[#D7ECBC] transition cursor-pointer"
                            >
                              {post.category}
                            </button>
                          </div>
                        )}

                        {/* Title */}
                        <h3 className="font-heading font-bold text-[18px] sm:text-[20px] text-gray-950 leading-snug line-clamp-2 group-hover:text-[#3F6B1A] transition-colors">
                          <Link href={`/blog/${post.slug}`}>
                            {post.title}
                          </Link>
                        </h3>

                        {/* Excerpt */}
                        <p className="text-[14px] text-[#5C5C5C] line-clamp-3 leading-relaxed">
                          {post.body}
                        </p>
                      </div>

                      <div className="pt-5 mt-5 border-t border-gray-100 space-y-4">
                        {/* Meta */}
                        <div className="flex items-center justify-between text-[12px] text-[#5C5C5C]">
                          {formattedDate && (
                            <span className="inline-flex items-center gap-1.5">
                              <Calendar className="w-3.5 h-3.5 text-[#7BB042]" aria-hidden="true" />
                              {formattedDate}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-[#7BB042]" aria-hidden="true" />
                            {readTime} min read
                          </span>
                        </div>

                        {/* Action CTA */}
                        <Link
                          href={`/blog/${post.slug}`}
                          className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-[12px] text-[14px] font-heading font-bold bg-[#47701E] text-white transition shadow-xs"
                        >
                          Read Article
                          <ArrowRight className="w-4 h-4" />
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
