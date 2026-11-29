import type { Metadata } from "next";
import Link from "next/link";
import { getPublishedBanner } from "@/lib/banner-queries";
import { BannerActionLink, BannerPicture } from "@/components/public/BannerPicture";
import { ArrowRight, CheckCircle2, MapPin, Sun } from "lucide-react";
import { ProjectsCatalog } from "@/components/public/ProjectsCatalog";
import { getAllProjects } from "@/lib/projects-data";
import { ProjectHeroSlider } from "@/components/public/ProjectHeroSlider";
import { ResponsiveMediaImage } from "@/components/shared/ResponsiveMediaImage";
import { ScrollReveal, ScrollScale, ParallaxLayer } from "@/components/motion";

export const metadata: Metadata = {
  title: "Our Solar Projects | Pet-Feb Engineering & Community Impact",
  description:
    "Explore Pet-Feb solar installation projects across Nigeria, from community electrification like Light Up Umueri to commercial and industrial solar arrays.",
};

interface ProjectsPageProps {
  searchParams: Promise<{ category?: string; region?: string }>;
}

export default async function ProjectsPage({ searchParams }: ProjectsPageProps) {
  const [{ category, region }, trainingBanner] = await Promise.all([
    searchParams,
    getPublishedBanner("projects.training_cta"),
  ]);
  const projects = getAllProjects();

  // Featured flagship project + "Top Projects" sidebar (same pattern as Blog)
  const featuredProject =
    projects.find((p) => p.slug === "light-up-umueri") || projects[0];
  const topProjects = projects.filter((p) => p.id !== featuredProject?.id).slice(0, 2);

  return (
    <div className="bg-white pb-16 overflow-x-clip">
      {/* ── Top Header Band & Editorial Hero ──────────────────────────── */}
      <section className="max-w-[1440px] mx-auto px-3 sm:px-5 lg:px-6 pt-6 sm:pt-16 lg:pt-[80px] pb-8 sm:pb-12">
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
              <span className="text-[#70A03C] block">PROJECTS.</span>
            </h1>
          </div>

          <div className="max-w-[532px] pl-8 sm:pl-[46px] lg:pl-0">
            <p className="font-sans font-normal text-[13px] sm:text-[18px] text-[#333] leading-[1.5] sm:leading-[1.6] uppercase text-left">
              Explore residential rooftops, commercial solar arrays, and community electrification projects engineered across Nigeria.
            </p>
          </div>
        </ScrollReveal>

        {/* Hero Banner Card */}
        <ScrollScale from={0.95} rise={28}>
          <div className="relative rounded-[20px] sm:rounded-[31px] overflow-hidden h-[220px] sm:h-[420px] lg:h-[500px] w-full shadow-lg bg-black">
            <ParallaxLayer travel={16} scaleFrom={1.04} className="absolute inset-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/bannerimages/projects-page-banner.jpg"
                alt="Modern solar-powered residential and commercial estate at dusk"
                className="w-full h-full object-cover object-center"
                loading="eager"
                decoding="async"
              />
            </ParallaxLayer>

            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent pointer-events-none" />

            <div className="absolute top-6 left-6 right-6 hidden sm:flex flex-wrap items-center justify-between gap-3 z-10">
              <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-heading font-bold bg-[#7BB042] text-white shadow-sm">
                <Sun className="w-4 h-4 text-white" />
                <span>Pet-Feb Solar Installations &amp; Impact</span>
              </span>

              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium bg-black/75 text-white border border-white/20">
                <MapPin className="w-3.5 h-3.5 text-[#F5B82E]" />
                <span>Port Harcourt · Lagos · Abuja · Nationwide</span>
              </span>
            </div>

            <div className="absolute bottom-0 left-0 right-0 p-5 sm:p-8 lg:p-10 z-10">
              <div className="hidden sm:flex border-t border-white/15 pt-4 flex-wrap items-center gap-6 text-xs text-white/90">
                <span>Residential Rooftop Systems</span>
                <span>•</span>
                <span>Commercial &amp; Industrial Arrays</span>
                <span>•</span>
                <span>Rural Community Electrification</span>
              </div>
            </div>
          </div>
        </ScrollScale>
      </section>

      {/* ── Featured Project & Top Projects Layout ───────────────────── */}
      {featuredProject && (
        <section
          data-reveal
          className="max-w-[1400px] mx-auto px-3 sm:px-4 lg:px-6 pb-10 sm:pb-16"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            {/* Left Column: Featured Project */}
            <div className="lg:col-span-8 space-y-6">
              <ProjectHeroSlider
                images={featuredProject.heroImages && featuredProject.heroImages.length > 0 ? featuredProject.heroImages : [featuredProject.imageUrl]}
                title={featuredProject.title}
              />

              <div className="space-y-4 text-sm sm:text-base text-gray-700 leading-relaxed font-normal pt-2">
                <h2 className="font-heading font-bold text-2xl sm:text-3xl text-gray-950 leading-snug">
                  {featuredProject.title}
                </h2>
                {(featuredProject.sections?.[0]?.paragraphs ?? [featuredProject.summary]).map(
                  (para, idx) => (
                    <p key={idx}>{para}</p>
                  )
                )}
              </div>

              {featuredProject.highlights?.length > 0 && (
                <div className="space-y-2.5 pt-2">
                  <h3 className="font-heading font-bold text-base sm:text-lg text-gray-950">
                    Key Highlights:
                  </h3>
                  <ul className="space-y-2 text-sm sm:text-base text-gray-700">
                    {featuredProject.highlights.map((h) => (
                      <li key={h} className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-[#7BB042] shrink-0 mt-1" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <Link
                href={`/projects/${featuredProject.slug}`}
                className="inline-flex items-center gap-2 px-6 py-3 min-h-[46px] rounded-xl text-sm font-bold bg-[#47701E] text-white hover:bg-[#3B5E18] active:bg-[#2F4B13] transition shadow-xs w-fit"
              >
                Read Full Project
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            {/* Right Column: Top Projects & Yellow Consultation Box */}
            <div className="lg:col-span-4 space-y-8">
              {topProjects.length > 0 && (
                <div className="space-y-4">
                  <h3 className="font-heading font-bold text-xl text-gray-950">Top Projects</h3>
                  <div className="space-y-4">
                    {topProjects.map((item) => (
                      <Link
                        key={item.id}
                        href={`/projects/${item.slug}`}
                        className="flex gap-4 items-start p-3 rounded-2xl border border-gray-100 bg-[#F8F9FA] hover:border-[#7BB042] transition group"
                      >
                        <div className="space-y-1.5 flex-1">
                          <h4 className="text-xs sm:text-sm font-bold text-gray-900 group-hover:text-[#3F6B1A] transition leading-snug line-clamp-2">
                            {item.title}
                          </h4>
                          <p className="text-[11px] text-gray-500 line-clamp-2">{item.summary}</p>
                        </div>
                        <div className="w-20 h-16 rounded-xl overflow-hidden shrink-0 bg-gray-200">
                          <ResponsiveMediaImage
                            src={
                              item.imageUrl ||
                              "https://framerusercontent.com/images/T17xko4xI33fpTlQYYKXJeZJwk.png?width=3906&height=1656"
                            }
                            alt={item.title}
                            variantRole="thumbnail"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-[24px] bg-[#F5B82E] text-gray-950 p-6 sm:p-7 space-y-4 shadow-md">
                <h3 className="font-heading font-bold text-lg text-black leading-snug">
                  Want to power your community, business, or facility?
                </h3>
                <Link
                  href="/installation"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-black text-white text-xs sm:text-sm font-bold hover:bg-gray-800 transition"
                >
                  Request Consultation
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ── Our Recent Projects (Black Container) + Training CTA ──────── */}
      <section className="max-w-[1400px] mx-auto px-2 sm:px-4 lg:px-6 space-y-12">
        <div data-reveal>
          <ProjectsCatalog projects={projects} initialCategory={category} initialRegion={region} />
        </div>

        <div data-reveal className="pt-4">
          <div className="rounded-[32px] overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[426px]">
            <div className="lg:col-span-5 relative min-h-[280px] lg:min-h-[426px]">
              <BannerPicture
                banner={trainingBanner}
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div className="absolute bottom-4 left-4 bg-black/60 backdrop-blur-sm text-white text-xs font-medium px-3 py-1.5 rounded-lg flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#7BB042]" />
                Pet-Feb Solar Academy Training
              </div>
            </div>

            <div className="lg:col-span-7 bg-[#F5B82E] p-8 sm:p-12 lg:p-14 flex flex-col justify-center space-y-5">
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <span className="w-3.5 h-3.5 rounded-full bg-black shrink-0" />
                  <h2 className="font-heading font-bold text-[28px] sm:text-[36px] text-black tracking-tight">
                    Join Our Next Training Today
                  </h2>
                </div>
                <p className="text-sm sm:text-base text-black/90 leading-relaxed font-normal max-w-xl">
                  Pet-Feb Solar Training is designed to equip individuals with hands-on knowledge in
                  solar installation, maintenance, and system design. Whether you&apos;re starting
                  out or upgrading your skills, our training prepares you to work confidently in the
                  fast-growing solar industry.
                </p>
              </div>

              <div className="pt-2">
                <BannerActionLink
                  href={trainingBanner.ctaUrl || "/training"}
                  className="inline-flex items-center justify-center px-8 py-4 rounded-[12px] text-base sm:text-lg font-bold font-heading bg-black text-white hover:bg-gray-900 transition shadow-sm"
                >
                  {trainingBanner.ctaLabel || "Join Training"}
                </BannerActionLink>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
