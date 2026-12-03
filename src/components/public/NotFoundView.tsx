import Link from "next/link";
import { ArrowRight, Home, ShoppingBag } from "lucide-react";

/**
 * Custom Pet-Feb 404 illustration: a friendly solar-powered bot scanning
 * for a disconnected route/product, paired with a giant watermarked "404".
 */
function PetFebSolarBot() {
  return (
    <div className="relative mx-auto w-[210px] h-[175px] sm:w-[240px] sm:h-[195px] flex items-center justify-center">
      <svg
        viewBox="0 0 260 210"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full drop-shadow-[0_14px_24px_rgba(31,58,11,0.14)]"
        role="img"
        aria-label="Pet-Feb Solar Bot looking for a missing page"
      >
        {/* Ground shadow */}
        <ellipse cx="130" cy="192" rx="64" ry="10" fill="#1F3A0B" fillOpacity="0.10" />

        {/* Subtle golden signal rings behind antenna */}
        <circle cx="130" cy="24" r="14" stroke="#F5B82E" strokeWidth="2" strokeDasharray="3 4" strokeOpacity="0.65" />
        <circle cx="130" cy="24" r="22" stroke="#7BB042" strokeWidth="1.5" strokeDasharray="4 6" strokeOpacity="0.4" />

        {/* Sun Antenna */}
        <line x1="130" y1="30" x2="130" y2="54" stroke="#1F3A0B" strokeWidth="4" strokeLinecap="round" />
        <circle cx="130" cy="24" r="8" fill="#F5B82E" stroke="#1F3A0B" strokeWidth="2.5" />

        {/* Mini Solar Panel Hat */}
        <g transform="rotate(-6 130 58)">
          <rect x="92" y="46" width="76" height="20" rx="6" fill="#1B2A14" stroke="#47701E" strokeWidth="2.5" />
          <line x1="112" y1="47" x2="112" y2="65" stroke="#7BB042" strokeWidth="1.2" strokeOpacity="0.7" />
          <line x1="130" y1="47" x2="130" y2="65" stroke="#7BB042" strokeWidth="1.2" strokeOpacity="0.7" />
          <line x1="148" y1="47" x2="148" y2="65" stroke="#7BB042" strokeWidth="1.2" strokeOpacity="0.7" />
          <line x1="94" y1="56" x2="166" y2="56" stroke="#7BB042" strokeWidth="1.2" strokeOpacity="0.7" />
        </g>

        {/* Left & Right Ear Bolts */}
        <rect x="66" y="88" width="12" height="24" rx="5" fill="#7BB042" stroke="#1F3A0B" strokeWidth="2.5" />
        <rect x="182" y="88" width="12" height="24" rx="5" fill="#7BB042" stroke="#1F3A0B" strokeWidth="2.5" />

        {/* Bot Head */}
        <rect x="76" y="64" width="108" height="72" rx="22" fill="#FFFFFF" stroke="#1F3A0B" strokeWidth="3" />

        {/* Visor Screen */}
        <rect x="88" y="76" width="84" height="44" rx="14" fill="#131E0E" />

        {/* Expressive Eyes (curious "not found" look) */}
        <circle cx="112" cy="96" r="7.5" fill="#7BB042" />
        <circle cx="114" cy="94" r="2.5" fill="#FFFFFF" />

        <circle cx="148" cy="96" r="7.5" fill="#F5B82E" />
        <circle cx="150" cy="94" r="2.5" fill="#FFFFFF" />

        {/* Small curved puzzled mouth */}
        <path d="M122 110 C126 107, 134 107, 138 110" stroke="#C3E49E" strokeWidth="2.5" strokeLinecap="round" />

        {/* Bot Body */}
        <rect x="92" y="140" width="76" height="40" rx="16" fill="#47701E" stroke="#1F3A0B" strokeWidth="3" />

        {/* Chest Battery Indicator */}
        <rect x="114" y="151" width="32" height="16" rx="5" fill="#131E0E" />
        <rect x="118" y="155" width="7" height="8" rx="1.5" fill="#7BB042" />
        <rect x="127" y="155" width="7" height="8" rx="1.5" fill="#F5B82E" />
        <rect x="136" y="155" width="6" height="8" rx="1.5" fill="#FFFFFF" fillOpacity="0.25" />

        {/* Left Arm holding disconnected cord */}
        <path d="M92 156 C70 156, 58 148, 48 136" stroke="#1F3A0B" strokeWidth="4" strokeLinecap="round" />
        <rect x="34" y="122" width="16" height="14" rx="4" transform="rotate(-24 34 122)" fill="#F5B82E" stroke="#1F3A0B" strokeWidth="2.5" />
        <line x1="33" y1="117" x2="29" y2="110" stroke="#1F3A0B" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="41" y1="113" x2="38" y2="106" stroke="#1F3A0B" strokeWidth="2.5" strokeLinecap="round" />

        {/* Tiny floating "?" spark above plug */}
        <circle cx="24" cy="96" r="3" fill="#F5B82E" />
        <circle cx="52" cy="92" r="2.2" fill="#7BB042" />

        {/* Right Arm waving */}
        <path d="M168 156 C188 156, 200 144, 210 130" stroke="#1F3A0B" strokeWidth="4" strokeLinecap="round" />
        <circle cx="212" cy="126" r="7" fill="#FFFFFF" stroke="#1F3A0B" strokeWidth="2.5" />
      </svg>
    </div>
  );
}

export function NotFoundView() {
  return (
    <section className="relative overflow-hidden bg-[#FBFDF9] min-h-[calc(100dvh-160px)] flex items-center justify-center py-14 sm:py-20 px-4 sm:px-6 font-sans">
      {/* Soft Ambient Brand Gradient Blobs */}
      <div
        className="pointer-events-none absolute -top-24 -left-24 w-[380px] h-[380px] rounded-full bg-[#E8F3DA]/80 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-24 -right-24 w-[380px] h-[380px] rounded-full bg-[#FDF0CC]/70 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-3xl mx-auto text-center">
        {/* Giant Watermarked 404 + Solar Bot Composition */}
        <div className="relative flex flex-col items-center justify-center py-4 sm:py-6">
          <div
            className="pointer-events-none select-none font-heading font-extrabold text-[135px] sm:text-[210px] lg:text-[260px] leading-none tracking-tight text-[#E8F3DA] absolute inset-x-0 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          >
            404
          </div>

          <div className="relative z-10">
            <PetFebSolarBot />
          </div>
        </div>

        {/* Status Pill + Headline + Description */}
        <div className="relative z-10 space-y-4 mt-2">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#E8F3DA] border border-[#C3E49E]/80 text-[12px] font-heading font-bold uppercase tracking-wider text-[#1F3A0B]">
            <span className="w-2 h-2 rounded-full bg-[#F5B82E]" aria-hidden="true" />
            <span>Error 404 · Signal Not Found</span>
          </div>

          <h1 className="font-heading font-bold text-3xl sm:text-4xl lg:text-[44px] text-[#111111] tracking-tight leading-[1.15]">
            Oops! Page not found.
          </h1>

          <p className="text-sm sm:text-base text-[#5C5C5C] max-w-lg mx-auto leading-relaxed">
            The page or solar product you&apos;re looking for couldn&apos;t be found. It may have been moved, renamed, or is currently unavailable.
          </p>

          {/* Primary & Secondary Actions */}
          <div className="pt-3 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href="/shop"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-[48px] px-7 rounded-full bg-[#47701E] text-white font-heading font-bold text-[15px] shadow-sm transition"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Browse Solar Shop</span>
              <ArrowRight className="w-4 h-4" />
            </Link>

            <Link
              href="/"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-[48px] px-7 rounded-full bg-white text-[#1B1C1C] border border-[#D4D4D4] hover:border-[#47701E] hover:bg-[#F4F9EC] font-heading font-bold text-[15px] transition"
            >
              <Home className="w-4 h-4 text-[#47701E]" />
              <span>Go Back Home</span>
            </Link>
          </div>

          {/* Helpful Quick Links */}
          <div className="pt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs sm:text-sm font-heading font-semibold text-[#5C5C5C]">
            <Link href="/buy-small" className="hover:text-[#47701E] transition">
              Buy Small Financing
            </Link>
            <Link href="/projects" className="hover:text-[#47701E] transition">
              Solar Projects
            </Link>
            <Link href="/contact#faqs" className="hover:text-[#47701E] transition">
              Help &amp; FAQs
            </Link>
            <Link href="/contact" className="hover:text-[#47701E] transition">
              Contact &amp; Support
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
