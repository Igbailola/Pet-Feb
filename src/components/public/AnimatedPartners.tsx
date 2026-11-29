"use client";

import { ScrollReveal } from "@/components/motion/ScrollReveal";
import { StaggerChildren } from "@/components/motion/StaggerChildren";

const PARTNERS = [
  {
    src: "/figma-assets/partner-felicity.png",
    alt: "Felicity Solar",
    height: "h-8 sm:h-9",
  },
  {
    src: "/figma-assets/partner-growatt.png",
    alt: "Growatt Portable",
    height: "h-12 sm:h-14",
  },
  {
    src: "/figma-assets/partner-mopower.png",
    alt: "MoPower",
    height: "h-10 sm:h-12",
  },
  {
    src: "/figma-assets/partner-beebeejump.png",
    alt: "Beebeejump Solar",
    height: "h-12 sm:h-14",
  },
  {
    src: "/figma-assets/partner-amaron.png",
    alt: "Amaron Quanta",
    height: "h-12 sm:h-14",
  },
];

export function AnimatedPartners() {
  return (
    <section className="max-w-[1440px] mx-auto px-3 sm:px-5 lg:px-6 py-4">
      <div className="space-y-6">
        <ScrollReveal>
          <h2 className="font-heading font-bold text-2xl sm:text-3xl lg:text-4xl text-gray-950 text-center tracking-tight leading-tight">
            Our Current Solar Partners
          </h2>
        </ScrollReveal>

        <StaggerChildren
          staggerDelay={0.06}
          direction="none"
          scale={0.85}
          duration={0.45}
          className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-center sm:justify-around sm:gap-12 py-2 sm:py-4 [&>*]:w-full sm:[&>*]:w-auto [&>*:last-child]:col-span-2 [&>*:last-child]:max-w-[190px] [&>*:last-child]:justify-self-center sm:[&>*:last-child]:col-span-1 sm:[&>*:last-child]:max-w-none"
        >
          {PARTNERS.map((partner) => (
            <div
              key={partner.alt}
              className="h-[64px] px-4 rounded-[14px] bg-[#F8FAF6] border border-[#E6ECE0] sm:h-14 sm:px-2 sm:rounded-none sm:bg-transparent sm:border-0 flex items-center justify-center transition-all duration-500"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={partner.src}
                alt={partner.alt}
                className={`${partner.height} max-h-[34px] max-w-[116px] sm:max-h-full sm:max-w-none w-auto object-contain`}
              />
            </div>
          ))}
        </StaggerChildren>
      </div>
    </section>
  );
}
