"use client";

import { useState, useEffect, useCallback } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Pause,
  Play,
  Maximize2,
  X,
  MessageCircle,
} from "lucide-react";
import type { ResolvedPublicBanner } from "@/services/banners/types";

export interface AnniversaryFlyer {
  id: string;
  src: string;
  mobileSrc?: string | null;
  title: string;
  capacity: string;
  promoPrice: string;
  alt: string;
  ctaUrl?: string | null;
  ctaLabel?: string | null;
}

export const ANNIVERSARY_FLYERS: AnniversaryFlyer[] = [
  {
    id: "anniv-01",
    src: "/anniversary/anniv-01-starter-solution-2-2.5kva.jpg",
    title: "Starter Solution 2",
    capacity: "2.5kVA Solar Home System",
    promoPrice: "₦1,738,000",
    alt: "Pet-Feb Anniversary Sale — Starter Solution 2 (2.5kVA Solar Home System, ₦1,738,000)",
  },
  {
    id: "anniv-02",
    src: "/anniversary/anniv-02-starter-solution-1-2.5kva.jpg",
    title: "Starter Solution 1",
    capacity: "2.5kVA Solar Home System",
    promoPrice: "₦1,798,000",
    alt: "Pet-Feb Anniversary Sale — Starter Solution 1 (2.5kVA Solar Home System, ₦1,798,000)",
  },
  {
    id: "anniv-03",
    src: "/anniversary/anniv-03-starter-solution-3-3.5kva.jpg",
    title: "Starter Solution 3",
    capacity: "3.5kVA Solar Home System",
    promoPrice: "₦2,500,000",
    alt: "Pet-Feb Anniversary Sale — Starter Solution 3 (3.5kVA Solar Home System, ₦2,500,000)",
  },
  {
    id: "anniv-04",
    src: "/anniversary/anniv-04-prime-solution-3.5kva.jpg",
    title: "Prime Solution",
    capacity: "3.5kVA Solar Home System",
    promoPrice: "₦3,185,000",
    alt: "Pet-Feb Anniversary Sale — Prime Solution (3.5kVA Solar Home System, ₦3,185,000)",
  },
  {
    id: "anniv-05",
    src: "/anniversary/anniv-05-pro-solution-1-5kva.jpg",
    title: "Pro Solution 1",
    capacity: "5kVA Solar Home System",
    promoPrice: "₦3,801,000",
    alt: "Pet-Feb Anniversary Sale — Pro Solution 1 (5kVA Solar Home System, ₦3,801,000)",
  },
  {
    id: "anniv-06",
    src: "/anniversary/anniv-06-pro-solution-2-5kva.jpg",
    title: "Pro Solution 2",
    capacity: "5kVA Solar Home System",
    promoPrice: "₦4,035,000",
    alt: "Pet-Feb Anniversary Sale — Pro Solution 2 (5kVA Solar Home System, ₦4,035,000)",
  },
  {
    id: "anniv-07",
    src: "/anniversary/anniv-07-advanced-solution-1-7.5kva.jpg",
    title: "Advanced Solution 1",
    capacity: "7.5kVA Solar Home System",
    promoPrice: "₦4,086,000",
    alt: "Pet-Feb Anniversary Sale — Advanced Solution 1 (7.5kVA Solar Home System, ₦4,086,000)",
  },
  {
    id: "anniv-08",
    src: "/anniversary/anniv-08-advanced-solution-2-7.5kva.jpg",
    title: "Advanced Solution 2",
    capacity: "7.5kVA Solar Home System",
    promoPrice: "₦5,588,000",
    alt: "Pet-Feb Anniversary Sale — Advanced Solution 2 (7.5kVA Solar Home System, ₦5,588,000)",
  },
  {
    id: "anniv-09",
    src: "/anniversary/anniv-09-elite-solution-1-10kva.jpg",
    title: "Elite Solution 1",
    capacity: "10kVA Solar Home System",
    promoPrice: "₦5,510,000",
    alt: "Pet-Feb Anniversary Sale — Elite Solution 1 (10kVA Solar Home System, ₦5,510,000)",
  },
  {
    id: "anniv-10",
    src: "/anniversary/anniv-10-elite2-solution-2-10kva.jpg",
    title: "Elite2 Solution 2",
    capacity: "10kVA Solar Home System",
    promoPrice: "₦7,290,000",
    alt: "Pet-Feb Anniversary Sale — Elite2 Solution 2 (10kVA Solar Home System, ₦7,290,000)",
  },
  {
    id: "anniv-11",
    src: "/anniversary/anniv-11-optima-solution-15kva.jpg",
    title: "Optima Solution",
    capacity: "15kVA Solar Home System",
    promoPrice: "₦9,870,000",
    alt: "Pet-Feb Anniversary Sale — Optima Solution (15kVA Solar Home System, ₦9,870,000)",
  },
];

export function AnniversaryCarousel({
  promoBanner,
}: {
  promoBanner?: ResolvedPublicBanner;
}) {
  const slides: AnniversaryFlyer[] = promoBanner?.isCustomPublished
    ? [
        {
          id: "custom-promo-spotlight",
          src: promoBanner.desktopUrl,
          mobileSrc: promoBanner.mobileUrl,
          title: promoBanner.ctaLabel || "Featured Solar Promo",
          capacity: "Campaign Spotlight",
          promoPrice: "Active Offer",
          alt: promoBanner.altText,
          ctaUrl: promoBanner.ctaUrl,
          ctaLabel: promoBanner.ctaLabel,
        },
        ...ANNIVERSARY_FLYERS,
      ]
    : ANNIVERSARY_FLYERS;

  const [activeIndex, setActiveIndex] = useState(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState(true);
  const [isHovered, setIsHovered] = useState(false);
  const [lightboxFlyer, setLightboxFlyer] = useState<AnniversaryFlyer | null>(null);

  const total = slides.length;

  const goToNext = useCallback(() => {
    setActiveIndex((prev) => (prev + 1) % total);
  }, [total]);

  const goToPrev = useCallback(() => {
    setActiveIndex((prev) => (prev - 1 + total) % total);
  }, [total]);

  useEffect(() => {
    if (!isAutoPlaying || isHovered || lightboxFlyer) return;
    const timer = setInterval(() => {
      goToNext();
    }, 4800);
    return () => clearInterval(timer);
  }, [isAutoPlaying, isHovered, lightboxFlyer, goToNext]);

  // Visible 3-card window on desktop (current, next, +2) while preserving 100% full flyer view on mobile
  const visibleIndices = [
    activeIndex,
    (activeIndex + 1) % total,
    (activeIndex + 2) % total,
  ];

  const activeFlyer = slides[activeIndex] ?? slides[0];

  return (
    <div
      className="bg-[#111510] text-white rounded-[24px] sm:rounded-[32px] p-4 sm:p-7 lg:p-9 border border-[#2A3324] shadow-xl relative overflow-hidden"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      role="region"
      aria-roledescription="carousel"
      aria-label="Pet-Feb Anniversary Promotional Solar Packages"
    >
      {/* Subtle decorative glow */}
      <div
        className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#7BB042]/15 blur-3xl"
        aria-hidden="true"
      />

      {/* ── Top Header & Controls Bar (Never overlaps flyer artwork) ── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 mb-6 border-b border-white/10 relative z-10">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#7BB042]/20 border border-[#7BB042]/40 text-[#A8DF6E] text-xs font-heading font-bold uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5 text-[#F5B82E]" />
            <span>Anniversary Sale Promo Packages</span>
          </div>
          <h2 className="font-heading font-bold text-[20px] sm:text-[26px] lg:text-[30px] text-white leading-tight">
            All-Inclusive Anniversary Solar Home Solutions
          </h2>
          <p className="text-xs sm:text-sm text-gray-300 font-sans max-w-2xl">
            Inclusive of certified installation, accessories, and logistics across our 2.5kVA to 15kVA Anniversary packages. Click any flyer to inspect full package specifications.
          </p>
        </div>

        {/* Manual Navigation Controls */}
        <div className="flex items-center gap-2.5 self-start md:self-center shrink-0">
          <span className="text-xs font-heading font-semibold text-gray-300 bg-white/10 px-3 py-2 rounded-xl border border-white/10">
            Package {activeIndex + 1} of {total}
          </span>

          <button
            type="button"
            onClick={() => setIsAutoPlaying((p) => !p)}
            aria-label={isAutoPlaying ? "Pause automatic slideshow" : "Play automatic slideshow"}
            title={isAutoPlaying ? "Pause slideshow" : "Play slideshow"}
            className="no-btn-slide w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white transition cursor-pointer"
          >
            {isAutoPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={goToPrev}
            aria-label="Previous anniversary package"
            className="no-btn-slide w-10 h-10 rounded-xl bg-white/10 hover:bg-[#7BB042] border border-white/15 flex items-center justify-center text-white transition cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={goToNext}
            aria-label="Next anniversary package"
            className="no-btn-slide w-10 h-10 rounded-xl bg-[#F5B82E] hover:bg-[#7BB042] text-black hover:text-white flex items-center justify-center transition cursor-pointer shadow-sm"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* ── Flyer Stage (Preserves 100% of flyer image with object-contain, zero cropping) ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6 items-stretch relative z-10">
        {visibleIndices.map((flyerIdx, slotIdx) => {
          const flyer = slides[flyerIdx] ?? slides[0];
          const isPrimarySlot = slotIdx === 0;
          const visibilityClass =
            slotIdx === 0
              ? "flex"
              : slotIdx === 1
              ? "hidden md:flex"
              : "hidden lg:flex";

          const whatsappText = encodeURIComponent(
            `Hello Pet-Feb Solar, I am interested in the Anniversary Promo Package: ${flyer.title} (${flyer.capacity} — ${flyer.promoPrice}). Please share availability and installation details.`
          );

          return (
            <div
              key={`${flyer.id}-${slotIdx}`}
              className={`${visibilityClass} flex-col justify-between rounded-[20px] bg-white text-[#111827] p-3 sm:p-4 shadow-lg border-2 transition-all duration-300 ${
                isPrimarySlot ? "border-[#F5B82E]" : "border-white/90"
              }`}
            >
              {/* Full Uncropped Flyer Container */}
              <button
                type="button"
                onClick={() => setLightboxFlyer(flyer)}
                aria-label={`View full size flyer for ${flyer.title} (${flyer.capacity})`}
                className="no-btn-slide relative w-full aspect-[1212/1280] rounded-[14px] bg-[#F4F7F0] overflow-hidden flex items-center justify-center cursor-zoom-in group border border-gray-200"
              >
                {flyer.mobileSrc && flyer.mobileSrc !== flyer.src ? (
                  <picture className="w-full h-full flex items-center justify-center">
                    <source media="(max-width: 767px)" srcSet={flyer.mobileSrc} />
                    <img
                      src={flyer.src}
                      alt={flyer.alt}
                      className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-[1.015]"
                    />
                  </picture>
                ) : (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={flyer.src}
                    alt={flyer.alt}
                    className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-[1.015]"
                  />
                )}
              </button>

              {/* Caption & Action Bar Outside Flyer Image */}
              <div className="pt-3.5 mt-3 border-t border-gray-200 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-heading font-bold text-sm sm:text-[15px] text-gray-950 truncate">
                      {flyer.title}
                    </span>
                    <span className="text-[11px] font-heading font-semibold px-2 py-0.5 rounded-full bg-[#E8F3DA] text-[#3F6B1A] shrink-0">
                      {flyer.capacity.replace(" Solar Home System", "")}
                    </span>
                  </div>
                  <p className="font-heading font-bold text-sm sm:text-base text-[#3F6B1A] mt-0.5">
                    {flyer.promoPrice}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setLightboxFlyer(flyer)}
                    className="no-btn-slide inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-heading font-semibold transition cursor-pointer"
                    title="Expand flyer"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Zoom</span>
                  </button>
                  {flyer.ctaUrl ? (
                    <a
                      href={flyer.ctaUrl}
                      target={flyer.ctaUrl.startsWith("/") ? undefined : "_blank"}
                      rel={flyer.ctaUrl.startsWith("/") ? undefined : "noopener noreferrer"}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#47701E] hover:bg-[#3B5E18] text-white text-xs font-heading font-bold transition"
                    >
                      <span>{flyer.ctaLabel || "View Offer"}</span>
                    </a>
                  ) : (
                    <a
                      href={`https://wa.me/2348135854054?text=${whatsappText}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#111827] hover:bg-[#3F6B1A] text-white text-xs font-heading font-bold transition"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-[#F5B82E]" />
                      <span>Enquire</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* ── Bottom Pagination Dots & Active Flyer Indicator ── */}
      <div className="mt-6 pt-4 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 relative z-10">
        <div className="text-xs sm:text-sm text-gray-300 font-sans text-center sm:text-left">
          Showing:{" "}
          <strong className="text-white font-heading">{activeFlyer.title}</strong> —{" "}
          <span>{activeFlyer.capacity}</span>{" "}
          <span className="text-[#F5B82E] font-heading font-bold">({activeFlyer.promoPrice})</span>
        </div>

        <div className="flex items-center flex-wrap justify-center gap-1.5" role="tablist" aria-label="Choose anniversary package slide">
          {slides.map((flyer, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={flyer.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={`Slide ${idx + 1}: ${flyer.title} (${flyer.capacity})`}
                onClick={() => setActiveIndex(idx)}
                className={`no-btn-slide h-2.5 rounded-full transition-all duration-300 cursor-pointer ${
                  isActive
                    ? "w-8 bg-[#F5B82E]"
                    : "w-2.5 bg-white/30 hover:bg-white/60"
                }`}
              />
            );
          })}
        </div>
      </div>

      {/* ── Full-Size Flyer Lightbox Modal ── */}
      {lightboxFlyer && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
          onClick={() => setLightboxFlyer(null)}
          role="dialog"
          aria-modal="true"
          aria-label={lightboxFlyer.alt}
        >
          <div
            className="bg-white text-gray-900 rounded-[24px] max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-gray-200">
              <div>
                <h3 className="font-heading font-bold text-base sm:text-lg text-gray-950">
                  {lightboxFlyer.title} — {lightboxFlyer.capacity}
                </h3>
                <p className="text-xs font-heading font-bold text-[#3F6B1A]">
                  Anniversary Promo Price: {lightboxFlyer.promoPrice}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxFlyer(null)}
                aria-label="Close flyer preview"
                className="no-btn-slide w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-auto bg-[#F4F7F0] p-2 sm:p-4 flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightboxFlyer.src}
                alt={lightboxFlyer.alt}
                className="max-h-[75vh] w-auto object-contain rounded-xl"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

