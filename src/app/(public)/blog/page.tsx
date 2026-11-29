import type { Metadata } from "next";
import { getPublishedBlogPosts } from "@/lib/public-data";
import { getPublishedBanner } from "@/lib/banner-queries";
import { BannerActionLink, BannerPicture } from "@/components/public/BannerPicture";
import { BlogCatalog } from "@/components/public/BlogCatalog";
import { BookOpen, Sparkles } from "lucide-react";
import { ScrollReveal, ScrollScale, ParallaxLayer } from "@/components/motion";

export const metadata: Metadata = {
  title: "Blog & Field Notes | Pet-Feb Solar",
  description:
    "Discover how Pet-Feb is powering communities, expanding across Nigeria, and equipping the next generation of renewable energy engineers.",
};

interface BlogPageProps {
  searchParams: Promise<{ category?: string }>;
}

export default async function BlogPage({ searchParams }: BlogPageProps) {
  const [{ category }, posts, trainingBanner] = await Promise.all([
    searchParams,
    getPublishedBlogPosts(),
    getPublishedBanner("blog.training_cta"),
  ]);

  return (
    <div className="bg-white pb-16 overflow-x-clip">
      {/* ── Top Header Band & Editorial Hero ──────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-3 sm:px-5 lg:px-6 pt-6 sm:pt-16 lg:pt-[80px] pb-6 sm:pb-10">
        <ScrollReveal
          direction="up"
          duration={0.7}
          className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 sm:gap-6 pb-5 sm:pb-10"
        >
          <div className="flex items-start gap-2.5 sm:gap-4">
            <span
              className="w-5 h-5 sm:w-[30px] sm:h-[30px] rounded-full bg-[#F5B82E] shrink-0 mt-1.5 sm:mt-3"
              aria-hidden="true"
            />
            <h1 className="font-heading font-bold text-[28px] sm:text-[44px] lg:text-[48px] uppercase tracking-[1px] sm:tracking-[3px] leading-[1.1]">
              <span className="text-black block">WELCOME TO PET-FEB</span>
              <span className="text-[#3F6B1A] block">BLOG POST.</span>
            </h1>
          </div>

          <div className="max-w-[532px] pl-8 sm:pl-[46px] lg:pl-0">
            <p className="font-sans font-normal text-[13px] sm:text-[18px] text-[#333] leading-[1.5] sm:leading-[1.6] uppercase text-left">
              Practical solar guides, field engineering dispatches, and maintenance insights tailored for Nigerian homes and businesses.
            </p>
          </div>
        </ScrollReveal>

        {/* Hero Banner Card */}
        <ScrollScale from={0.95} rise={28}>
          <div className="relative rounded-[20px] sm:rounded-[31px] overflow-hidden h-[220px] sm:h-[420px] lg:h-[500px] w-full shadow-lg bg-black">
            <ParallaxLayer travel={16} scaleFrom={1.04} className="absolute inset-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/bannerimages/blog-page-banner.jpg"
                alt="Monocrystalline rooftop solar panels catching warm golden-hour sunlight"
                className="w-full h-full object-cover object-center"
                loading="eager"
                decoding="async"
              />
            </ParallaxLayer>

            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent pointer-events-none" />

            <div className="absolute top-6 left-6 right-6 hidden sm:flex flex-wrap items-center justify-between gap-3 z-10">
              <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-heading font-bold bg-[#7BB042] text-white shadow-sm">
                <BookOpen className="w-4 h-4 text-white" />
                <span>Pet-Feb Solar Journal &amp; Field Notes</span>
              </span>

              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium bg-black/75 text-white border border-white/20">
                <Sparkles className="w-3.5 h-3.5 text-[#F5B82E]" />
                <span>Engineering Insights · Clean Energy Guides</span>
              </span>
            </div>

            <div className="absolute bottom-0 left-0 right-0 p-5 sm:p-8 lg:p-10 z-10">
              <div className="hidden sm:flex border-t border-white/15 pt-4 flex-wrap items-center gap-6 text-xs text-white/90">
                <span>Audited Technical Guides</span>
                <span>•</span>
                <span>Solar Sizing &amp; Maintenance Playbooks</span>
                <span>•</span>
                <span>Nigerian Clean Energy Field Dispatches</span>
              </div>
            </div>
          </div>
        </ScrollScale>
      </section>

      {/* ── Live CMS Blog Catalogue ───────────────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-3 sm:px-5 lg:px-6 pb-10 sm:pb-16">
        <BlogCatalog posts={posts} initialCategory={category} />
      </section>

      {/* ── Section: Join Our Next Training Today ─────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-3 sm:px-5 lg:px-6">
        <div className="rounded-[24px] sm:rounded-[32px] overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[380px] sm:min-h-[426px]">
          <div className="lg:col-span-5 relative min-h-[220px] sm:min-h-[280px] lg:min-h-[426px]">
            <BannerPicture
              banner={trainingBanner}
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute bottom-4 left-4 bg-black/85 border border-white/15 text-white text-xs font-medium px-3.5 py-2 rounded-full flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#7BB042]" />
              Pet-Feb Solar Academy Training
            </div>
          </div>

          <div className="lg:col-span-7 bg-[#F5B82E] p-5 sm:p-12 lg:p-14 flex flex-col justify-center space-y-4 sm:space-y-5">
            <div className="space-y-2 sm:space-y-3">
              <div className="flex items-center gap-2.5 sm:gap-3">
                <span className="w-3 sm:w-3.5 h-3 sm:h-3.5 rounded-full bg-black shrink-0" />
                <h2 className="font-heading font-bold text-2xl sm:text-[36px] text-black tracking-tight">
                  Join Our Next Training Today
                </h2>
              </div>
              <p className="text-xs sm:text-base text-black/90 leading-relaxed font-normal max-w-xl">
                Pet-Feb Solar Training is designed to equip individuals with hands-on knowledge in solar installation,
                maintenance, and system design. Whether you&apos;re starting out or upgrading your skills, our training
                prepares you to work confidently in the fast-growing solar industry.
              </p>
            </div>

            <div className="pt-1 sm:pt-2">
              <BannerActionLink
                href={trainingBanner.ctaUrl || "/training"}
                className="w-full sm:w-auto inline-flex items-center justify-center px-6 sm:px-8 py-3.5 sm:py-4 rounded-[12px] text-sm sm:text-lg font-bold font-heading bg-black text-white hover:bg-gray-900 transition shadow-sm min-h-[44px]"
              >
                {trainingBanner.ctaLabel || "Join Training"}
              </BannerActionLink>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
