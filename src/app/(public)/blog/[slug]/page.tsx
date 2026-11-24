import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublishedBanner } from "@/lib/banner-queries";
import { BannerActionLink, BannerPicture } from "@/components/public/BannerPicture";
import { Check } from "lucide-react";
import {
  getBlogPostBySlug,
  getPublishedBlogPosts,
  resolveMediaUrl,
} from "@/lib/public-data";
import { BlogPostInteraction } from "@/components/public/BlogPostInteraction";
import { RecentBlogPostsSection } from "@/components/public/RecentBlogPostsSection";
import { ProjectHeroSlider } from "@/components/public/ProjectHeroSlider";
import { ResponsiveMediaImage } from "@/components/shared/ResponsiveMediaImage";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = await getBlogPostBySlug(slug);

  if (!post) {
    return {
      title: "Article Not Found | Pet-Feb Solar",
    };
  }

  const ogImage = resolveMediaUrl(post.cover_image);

  return {
    title: `${post.title} | Pet-Feb Blog`,
    description: post.body.slice(0, 160).trim(),
    openGraph: ogImage
      ? {
          title: post.title,
          description: post.body.slice(0, 160).trim(),
          images: [{ url: ogImage }],
        }
      : undefined,
  };
}

export default async function BlogPostPage({ params }: PageProps) {
  const { slug } = await params;
  const [post, trainingBanner] = await Promise.all([
    getBlogPostBySlug(slug),
    getPublishedBanner("blog.training_cta"),
  ]);

  if (!post) {
    notFound();
  }

  const coverUrl =
    resolveMediaUrl(post.cover_image) ||
    "https://framerusercontent.com/images/3nbXbY6KeeNsRkGhg0TmSY1jlU.png?width=3906&height=1656";
  const formattedDate = post.published_at
    ? new Date(post.published_at).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      })
    : "Recently Published";

  // Related articles
  const allPosts = await getPublishedBlogPosts();
  const topStories = allPosts.filter((p) => p.id !== post.id).slice(0, 2);

  // Split body into readable paragraphs
  const paragraphs = post.body.split("\n\n").filter(Boolean);

  const articleSchema = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    image: coverUrl.startsWith("http") ? coverUrl : `https://petfeb.com${coverUrl}`,
    datePublished: post.published_at,
    dateModified: post.updated_at || post.published_at,
    author: {
      "@type": "Organization",
      name: "Pet-Feb Solar",
      url: "https://petfeb.com",
    },
    publisher: {
      "@type": "Organization",
      name: "Pet-Feb Solar",
      logo: {
        "@type": "ImageObject",
        url: "https://petfeb.com/api/logo",
      },
    },
    description: post.body.slice(0, 160).trim(),
  };

  return (
    <div className="pb-0">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleSchema) }}
      />
      {/* ── 1. Top Header: "Welcome to petfeb Blog post." ──────────────── */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-[45px] pt-8 sm:pt-[80px] pb-6 sm:pb-[58px]">
        <div className="flex items-center gap-0">
          {/* Yellow dot */}
          <span className="w-5 h-5 sm:w-[30px] sm:h-[30px] rounded-full bg-[#F5B82E] shrink-0 mt-2 sm:mt-[46px] mr-3 sm:mr-[16px]" />
          <h1 className="font-heading font-medium text-[28px] sm:text-[48px] lg:text-[64px] text-black leading-tight sm:leading-[1.0] tracking-tight">
            Welcome to Pet-Feb Blog post
            <span className="text-[#7BB042]">.</span>
          </h1>
        </div>
      </div>

      {/* ── 2. Main 2-Column Layout ────────────────────────────────── */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-[45px]">
        <div className="flex flex-col lg:flex-row gap-8 lg:gap-[47px]">
          {/* ─── Left Column: Article (832px) ─────────────────────── */}
          <div className="w-full lg:w-[832px] shrink-0 space-y-6">
            {/* Posted Date Row */}
            <div className="flex items-center gap-[6px]">
              <span className="font-heading font-medium text-base sm:text-[20px] text-black">
                Posted:
              </span>
              <span className="font-heading font-normal text-base sm:text-[20px] text-[#767676]">
                {formattedDate}
              </span>
            </div>

            {/* Hero Cover Image Carousel */}
            <ProjectHeroSlider
              images={
                post.hero_images && post.hero_images.length > 0
                  ? post.hero_images
                  : [coverUrl]
              }
              title={post.title}
              className="relative w-full h-[220px] sm:h-[500px] lg:h-[620px] rounded-[16px] sm:rounded-[24px] overflow-hidden bg-gray-900 border border-gray-200 shadow-md group select-none"
            />

            {/* Article Heading */}
            <h2 className="font-heading font-bold text-2xl sm:text-3xl lg:text-4xl text-gray-950 pt-2 leading-snug">
              {post.title}
            </h2>

            {/* Article Body Text */}
            <div className="space-y-5 pt-2">
              {paragraphs.map((p, idx) => (
                <p
                  key={idx}
                  className="font-sans font-normal text-[15px] sm:text-[18px] text-[#333] leading-[1.8]"
                >
                  {p}
                </p>
              ))}
            </div>
          </div>

          {/* ─── Right Column: Sidebar (471px) ─────────────────────── */}
          <aside className="w-full lg:w-[471px] shrink-0 lg:sticky lg:top-[120px] self-start">
            {/* "Top Stories" heading */}
            <h3 className="font-heading font-bold text-xl sm:text-[28px] text-black mb-6 sm:mb-[32px] mt-6 lg:mt-[50px]">
              Top Stories
            </h3>

            {/* Top Story Cards */}
            <div className="flex flex-col">
              {topStories.map((story, idx) => {
                const storyCover =
                  resolveMediaUrl(story.cover_image) ||
                  "https://framerusercontent.com/images/CWkdJA2gAFDbAqRSfKsMSs3EJU.png?width=3906&height=1656";

                return (
                  <div
                    key={story.id}
                    className={`flex gap-4 sm:gap-[24px] py-4 sm:py-[26px] ${
                      idx < topStories.length - 1
                        ? "border-b border-[#D6E7C4]"
                        : ""
                    }`}
                  >
                    {/* Story Text */}
                    <div className="flex-1 flex flex-col gap-2 sm:gap-[16px]">
                      <div className="flex flex-col gap-0">
                        <span className="text-[#3F6B1A] font-sans font-medium text-xs sm:text-[14px] py-1 sm:py-[10px]">
                          {story.category || "Renewable Energy"}
                        </span>
                        <h4 className="font-heading font-medium text-base sm:text-[20px] text-black leading-snug sm:leading-[1.3] tracking-[-0.1px]">
                          <Link
                            href={`/blog/${story.slug}`}
                            className="hover:text-[#3F6B1A] transition"
                          >
                            {story.title}
                          </Link>
                        </h4>
                      </div>
                      <p className="font-sans font-normal text-xs sm:text-[14px] text-[#767676] leading-relaxed sm:leading-[1.6] line-clamp-2 sm:line-clamp-3">
                        {story.body.slice(0, 160)}...
                      </p>
                    </div>

                    {/* Story Thumbnail */}
                    <div className="w-[100px] h-[100px] sm:w-[161px] sm:h-[160px] rounded-[10px] sm:rounded-[12px] overflow-hidden bg-[#333] shrink-0">
                      <ResponsiveMediaImage
                        src={storyCover}
                        alt={story.title}
                        variantRole="thumbnail"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* ── Interaction Section (Author, Like/Dislike, Comments, Newsletter) ── */}
            <div className="mt-6 sm:mt-[32px]">
              <BlogPostInteraction
                postTitle={post.title}
                postSlug={post.slug}
              />
            </div>
          </aside>
        </div>
      </div>

      {/* ── 3. "Our Recent Blog Post" Section (black container) ──────── */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-[32px] mt-6 sm:mt-[24px]">
        <RecentBlogPostsSection posts={allPosts} currentSlug={post.slug} />
      </div>

      {/* ── 4. Training CTA Section (yellow container) ──────────────── */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-[32px] mt-6 sm:mt-[24px] mb-8 sm:mb-[24px]">
        <div className="bg-[#F5B82E] rounded-[24px] sm:rounded-[32px] overflow-hidden flex flex-col lg:flex-row items-stretch">
          {/* Left Column: Technician Photo */}
          <div className="lg:w-[586px] relative min-h-[220px] sm:min-h-[280px] lg:min-h-[426px] shrink-0">
            <BannerPicture
              banner={trainingBanner}
              className="absolute inset-0 w-full h-full object-cover rounded-t-[22px] lg:rounded-t-none lg:rounded-l-[22px]"
            />
            {/* Location tag */}
            <div className="absolute bottom-[15px] left-[15px] bg-white/95 backdrop-blur-sm border border-[#D9D9D9] rounded-full px-[12px] py-[6px] flex items-center gap-[7px] shadow-sm">
              <span className="w-[7px] h-[7px] rounded-full bg-[#7BB042]" />
              <span className="font-heading font-bold text-[11px] text-[#333]">
                Pet-Feb Solar Academy Training
              </span>
            </div>
          </div>

          {/* Right Column: Training Content */}
          <div className="flex-1 flex flex-col gap-5 sm:gap-[28px] justify-center p-5 sm:p-[56px] lg:p-[65px]">
            <div className="flex flex-col gap-3 sm:gap-[26px]">
              <div className="flex items-center gap-[8px]">
                <div className="w-[16px] h-[16px] rounded-full bg-black flex items-center justify-center">
                  <Check className="w-2.5 h-2.5 text-[#7BB042]" strokeWidth={3} />
                </div>
                <h2 className="font-heading font-medium text-xl sm:text-[28px] text-black tracking-[-0.14px] leading-snug sm:leading-[1.3]">
                  Join Our Next Training Today
                </h2>
              </div>
              <p className="font-sans font-normal text-sm sm:text-[16px] text-black leading-relaxed sm:leading-[1.6] max-w-[720px]">
                Pet-Feb Solar Training is designed to equip individuals with
                hands-on knowledge in solar installation, maintenance, and
                system design. Weather you&apos;re starting out or upgrading
                your skills, our training prepares you to work confidently in
                the fast-growing solar industry
              </p>
            </div>

            <BannerActionLink
              href={trainingBanner.ctaUrl || "/training"}
              className="inline-flex items-center justify-center w-full sm:w-[165px] px-[16px] py-3.5 sm:py-[16px] rounded-[12px] bg-black border-2 border-[#7BB042] text-[#7BB042] font-heading font-bold text-base sm:text-[18px] hover:bg-gray-900 transition"
            >
              {trainingBanner.ctaLabel || "Join Training"}
            </BannerActionLink>
          </div>
        </div>
      </div>
    </div>
  );
}
