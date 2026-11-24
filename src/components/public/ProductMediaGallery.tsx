"use client";

import { useState } from "react";
import { Maximize2, X, ChevronLeft, ChevronRight } from "lucide-react";
import { resolveMediaUrl, type ProductImage } from "@/lib/public-types";
import { ResponsiveMediaImage } from "@/components/shared/ResponsiveMediaImage";

interface ProductMediaGalleryProps {
  productName: string;
  defaultMainUrl: string;
  images?: ProductImage[];
}

export function ProductMediaGallery({
  productName,
  defaultMainUrl,
  images = [],
}: ProductMediaGalleryProps) {
  const rawImages = images.map((img, idx) => ({
    id: img.id || String(idx),
    resolvedUrl: resolveMediaUrl(img.url) || img.url,
    thumbnailUrl: resolveMediaUrl(img.thumbnail_url ?? null) ?? img.thumbnail_url ?? null,
    mobileUrl: resolveMediaUrl(img.mobile_url ?? null) ?? img.mobile_url ?? null,
    width: img.width ?? null,
    height: img.height ?? null,
    altText: img.alt_text || `${productName} photo ${idx + 1}`,
  }));

  // Filter unique valid images; ensure defaultMainUrl is always present
  const uniqueImages = (() => {
    const filtered = rawImages.filter(
      (img, index, self) =>
        index === self.findIndex((t) => t.resolvedUrl === img.resolvedUrl)
    );
    if (filtered.length === 0 && defaultMainUrl) {
      return [
        {
          id: "main-0",
          resolvedUrl: defaultMainUrl,
          thumbnailUrl: null,
          mobileUrl: null,
          width: null,
          height: null,
          altText: productName,
        },
      ];
    }
    return filtered;
  })();

  const [activeIndex, setActiveIndex] = useState(() => {
    const found = uniqueImages.findIndex((img) => img.resolvedUrl === defaultMainUrl);
    return found >= 0 ? found : 0;
  });
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);

  const activeImage = uniqueImages[activeIndex] || {
    id: "main",
    resolvedUrl: defaultMainUrl,
    thumbnailUrl: null,
    mobileUrl: null,
    width: null,
    height: null,
    altText: productName,
  };
  const hasMultipleImages = uniqueImages.length > 1;

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + uniqueImages.length) % uniqueImages.length);
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % uniqueImages.length);
  };

  return (
    <div className="flex flex-col gap-3.5 sm:gap-4 w-full">
      {/* ── Main Product Image Stage ──────────────────────────────────────── */}
      <div className="bg-white rounded-[20px] sm:rounded-[24px] p-2.5 sm:p-3.5 border border-gray-200/90 shadow-xs w-full relative group">
        <div className="relative w-full h-[380px] sm:h-[480px] lg:h-[540px] rounded-[16px] sm:rounded-[20px] bg-[#F4F6F3] overflow-hidden flex items-center justify-center p-2 sm:p-4">
          <ResponsiveMediaImage
            src={activeImage.resolvedUrl}
            alt={activeImage.altText}
            variantRole="hero"
            sizes="(max-width: 1024px) 95vw, 680px"
            thumbnailUrl={activeImage.thumbnailUrl}
            mobileUrl={activeImage.mobileUrl}
            width={activeImage.width}
            height={activeImage.height}
            loading="eager"
            onClick={() => setIsLightboxOpen(true)}
            className="w-full h-full object-contain cursor-zoom-in transition-transform duration-300 group-hover:scale-[1.02]"
          />

          {/* Top-left Image Counter Pill (when multiple images exist) */}
          {hasMultipleImages && (
            <span className="absolute top-3 left-3 z-10 bg-black/70 backdrop-blur-xs text-white text-[11px] font-heading font-semibold px-2.5 py-1 rounded-full">
              {activeIndex + 1} / {uniqueImages.length}
            </span>
          )}

          {/* Top-right Fullscreen Zoom Button */}
          <button
            type="button"
            onClick={() => setIsLightboxOpen(true)}
            aria-label={`View ${productName} in full screen`}
            title="View full size image"
            className="no-btn-slide absolute top-3 right-3 z-10 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/90 hover:bg-black text-gray-900 hover:text-white border border-gray-200/80 text-xs font-heading font-semibold shadow-xs transition cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Full Size</span>
          </button>

          {/* Prev/Next Overlay Arrows when multiple images exist */}
          {hasMultipleImages && (
            <>
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Previous product image"
                className="no-btn-slide absolute left-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-white/90 hover:bg-black text-gray-900 hover:text-white border border-gray-200 shadow-xs flex items-center justify-center transition cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleNext}
                aria-label="Next product image"
                className="no-btn-slide absolute right-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-white/90 hover:bg-black text-gray-900 hover:text-white border border-gray-200 shadow-xs flex items-center justify-center transition cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* ── Supporting Thumbnails Strip ───────────────────────────────────── */}
      {hasMultipleImages && (
        <div
          role="tablist"
          aria-label={`${productName} image gallery navigation`}
          className="grid grid-cols-4 sm:grid-cols-5 gap-2.5 sm:gap-3 w-full"
        >
          {uniqueImages.map((thumb, idx) => {
            const isSelected = idx === activeIndex;
            return (
              <button
                key={`${thumb.id}-${idx}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                tabIndex={0}
                onClick={() => setActiveIndex(idx)}
                className={`no-btn-slide bg-white h-[76px] sm:h-[92px] p-1.5 rounded-[14px] transition-all cursor-pointer border-2 focus:outline-none focus:ring-2 focus:ring-[#7BB042] ${
                  isSelected
                    ? "border-[#7BB042] ring-2 ring-[#7BB042]/25 shadow-xs"
                    : "border-gray-200/80 hover:border-gray-300 opacity-80 hover:opacity-100"
                }`}
                title={`View ${thumb.altText}`}
                aria-label={`Select product image ${idx + 1}`}
              >
                <div className="h-full w-full overflow-hidden rounded-[10px] bg-[#F4F6F3] flex items-center justify-center p-1">
                  <ResponsiveMediaImage
                    src={thumb.resolvedUrl}
                    alt={thumb.altText}
                    variantRole="thumbnail"
                    thumbnailUrl={thumb.thumbnailUrl}
                    mobileUrl={thumb.mobileUrl}
                    width={thumb.width}
                    height={thumb.height}
                    className="w-full h-full object-contain pointer-events-none"
                  />
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* ── Full-Size Image Lightbox Modal ────────────────────────────────── */}
      {isLightboxOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
          onClick={() => setIsLightboxOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={`${productName} full size image`}
        >
          <div
            className="bg-white text-gray-900 rounded-[24px] max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-gray-200">
              <div className="min-w-0">
                <h3 className="font-heading font-bold text-sm sm:text-base text-gray-950 truncate">
                  {productName}
                </h3>
                {hasMultipleImages && (
                  <p className="text-xs text-gray-500 font-sans">
                    Image {activeIndex + 1} of {uniqueImages.length}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setIsLightboxOpen(false)}
                aria-label="Close full size preview"
                className="no-btn-slide w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-700 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative flex-1 overflow-auto bg-[#F4F6F3] p-3 sm:p-6 flex items-center justify-center">
              <ResponsiveMediaImage
                src={activeImage.resolvedUrl}
                alt={activeImage.altText}
                variantRole="hero"
                sizes="90vw"
                thumbnailUrl={activeImage.thumbnailUrl}
                mobileUrl={activeImage.mobileUrl}
                width={activeImage.width}
                height={activeImage.height}
                loading="eager"
                className="max-h-[76vh] w-auto object-contain rounded-xl"
              />
              {hasMultipleImages && (
                <>
                  <button
                    type="button"
                    onClick={handlePrev}
                    aria-label="Previous image"
                    className="no-btn-slide absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/95 hover:bg-black text-gray-900 hover:text-white border border-gray-200 shadow-md flex items-center justify-center transition cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNext}
                    aria-label="Next image"
                    className="no-btn-slide absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/95 hover:bg-black text-gray-900 hover:text-white border border-gray-200 shadow-md flex items-center justify-center transition cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
