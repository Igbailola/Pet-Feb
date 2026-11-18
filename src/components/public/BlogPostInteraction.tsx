"use client";

import { useState } from "react";
import Link from "next/link";
import { Share2, Check, ArrowRight } from "lucide-react";

interface BlogPostInteractionProps {
  postTitle: string;
  postSlug: string;
}

export function BlogPostInteraction({
  postTitle,
  postSlug,
}: BlogPostInteractionProps) {
  const [copiedLink, setCopiedLink] = useState(false);

  const handleShare = async () => {
    const url =
      typeof window !== "undefined"
        ? window.location.href
        : `https://petfeb.com/blog/${postSlug}`;

    if (typeof navigator !== "undefined" && navigator.clipboard) {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  return (
    <div className="flex flex-col gap-[24px] w-full">
      {/* ── Author & Share Row ─────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-3 flex-wrap pt-4 border-t border-gray-200">
        <div className="flex items-center gap-[12px]">
          <div className="w-[32px] h-[32px] rounded-full bg-[#7BB042] flex items-center justify-center text-black font-heading font-bold text-xs shrink-0 overflow-hidden shadow-xs">
            PF
          </div>
          <span className="font-heading font-medium text-[16px] text-black">
            Pet-Feb Editorial
          </span>
        </div>

        <button
          type="button"
          onClick={handleShare}
          aria-label={`Copy link to ${postTitle}`}
          className="inline-flex items-center gap-2 bg-[#F4F9EC] hover:bg-[#E8F3DA] border border-[#D2E8B5] px-4 py-2 min-h-[40px] rounded-full text-xs sm:text-sm text-[#3F6B1A] font-heading font-semibold transition cursor-pointer"
        >
          {copiedLink ? (
            <>
              <Check className="w-4 h-4 text-[#3F6B1A]" />
              <span>Link Copied</span>
            </>
          ) : (
            <>
              <Share2 className="w-4 h-4 text-[#3F6B1A]" />
              <span>Share Article</span>
            </>
          )}
        </button>
      </div>

      {/* ── Consultation CTA (replaces unpersisted comment/newsletter placeholders) ── */}
      <div className="bg-[#F5B82E] rounded-[16px] p-[24px] w-full shadow-xs">
        <div className="flex flex-col gap-[14px]">
          <h4 className="font-heading font-bold text-[20px] text-black tracking-[-0.1px] leading-[1.3]">
            Have questions about solar sizing or installations?
          </h4>
          <p className="font-sans text-[14px] text-black/85 leading-[1.5]">
            Speak directly with our engineering team or browse verified solar kits in our shop.
          </p>
          <div className="flex flex-wrap gap-2.5 pt-1">
            <Link
              href="/contact"
              className="inline-flex items-center justify-center gap-2 bg-black hover:bg-gray-900 text-white font-heading font-bold text-xs sm:text-sm rounded-[10px] min-h-[44px] px-5 py-2.5 transition"
            >
              <span>Contact Our Team</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/shop"
              className="inline-flex items-center justify-center gap-2 bg-white hover:bg-[#F4F9EC] text-black border border-black/15 font-heading font-semibold text-xs sm:text-sm rounded-[10px] min-h-[44px] px-4 py-2.5 transition"
            >
              <span>Browse Shop</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
