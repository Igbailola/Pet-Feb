/**
 * Pet-Feb Global Frontend Design System Tokens
 * ────────────────────────────────────────────────────────────────────────────
 * Canonical Tailwind utility presets aligned with `docs/design-system.md`
 * and `:root` custom properties in `src/app/globals.css`.
 *
 * Rules:
 * - Purely visual presentation presets; never alter behaviour or handlers.
 * - Preserves existing larger dimensions where already established (e.g. product
 *   card heights, image wells, and prominent CTAs are never shrunk).
 * - Interactive pills are strictly separated from informational status badges.
 */

export const PF_BTN = {
  /** Primary CTA: 48px height, 24px horizontal padding, 16px Space Grotesk bold */
  primary:
    "inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-[12px] bg-[#47701E] text-white font-heading font-bold text-[16px] hover:bg-[#E8F3DA] hover:text-[#1F3A0B] active:bg-[#D6E7C4] transition-colors shadow-xs cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#47701E] focus-visible:ring-offset-2",
  /** Secondary Amber CTA: 48px height, 24px horizontal padding, 16px Space Grotesk bold */
  secondary:
    "inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-[12px] bg-[#F5B82E] text-black font-heading font-bold text-[16px] hover:bg-[#E6A71A] active:bg-[#C98F0E] transition-colors shadow-xs cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2",
  /** Large CTA: 56px height, 28px horizontal padding, 16px Space Grotesk bold */
  large:
    "inline-flex items-center justify-center gap-2 min-h-[56px] px-7 rounded-[12px] bg-[#47701E] text-white font-heading font-bold text-[16px] hover:bg-[#E8F3DA] hover:text-[#1F3A0B] active:bg-[#D6E7C4] transition-colors shadow-sm cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#47701E] focus-visible:ring-offset-2",
  /** Small Action: 44px height, 16px horizontal padding, 14px Space Grotesk semibold */
  small:
    "inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-[10px] bg-[#47701E] text-white font-heading font-semibold text-[14px] hover:bg-[#E8F3DA] hover:text-[#1F3A0B] active:bg-[#D6E7C4] transition-colors shadow-xs cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#47701E] focus-visible:ring-offset-2",
  /** Outline button: 48px height, 24px horizontal padding, 16px */
  outline:
    "inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-[12px] bg-white text-[#1F3A0B] border-[1.5px] border-[#3F6B1A] font-heading font-bold text-[16px] hover:bg-[#F4F9EC] transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6B1A] focus-visible:ring-offset-2",
  /** Tertiary / inline text button */
  tertiary:
    "inline-flex items-center justify-center gap-2 text-[14px] font-heading font-semibold text-[#3F6B1A] hover:text-[#2F5212] hover:underline cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3F6B1A] rounded-md",
  /** Destructive button: 44px height, 16px horizontal padding, 14px */
  destructive:
    "no-btn-slide inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-[10px] bg-[#B3261E] text-white font-heading font-semibold text-[14px] hover:bg-[#961F18] transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B3261E] focus-visible:ring-offset-2",
  /** Icon-only button: 44x44px minimum touch target */
  icon:
    "inline-flex items-center justify-center w-11 h-11 rounded-full transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2",
} as const;

export const PF_PILL = {
  /** Interactive filter/toggle pill: 40px height (44px mobile), 16px horizontal padding, 14px font */
  base:
    "no-btn-slide inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-[40px] px-4 rounded-full text-[14px] font-heading transition-colors cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7BB042] focus-visible:ring-offset-2",
  activeDarkSurface: "bg-[#7BB042] text-white font-bold shadow-xs",
  inactiveDarkSurface: "bg-white text-[#1B1C1C] font-medium hover:bg-[#F2F2F2]",
  activeLightSurface: "bg-[#333333] text-white font-bold shadow-xs",
  inactiveLightSurface:
    "bg-white text-[#333333] border border-[#D9D9D9] font-medium hover:bg-[#F4F9EC] hover:border-[#8A8A8A]",
} as const;

export const PF_BADGE = {
  /** Small status badge: 26px height, 12px horizontal padding, 12px font */
  sm: "inline-flex items-center gap-1.5 h-[26px] px-3 rounded-full border font-heading font-semibold text-[12px] whitespace-nowrap leading-none",
  /** Medium status badge: 30px height, 14px horizontal padding, 13px font */
  md: "inline-flex items-center gap-2 h-[30px] px-3.5 rounded-full border font-heading font-bold text-[13px] whitespace-nowrap leading-none",
} as const;

export const PF_FORM = {
  /** Input / Select: 48px height, 16px horizontal padding, 12px vertical padding, 16px font, 8px radius */
  input:
    "w-full min-h-[48px] px-4 py-3 rounded-[8px] border border-[#8A8A8A] bg-white text-[16px] text-[#1B1C1C] placeholder:text-[#767676] focus:outline-none focus:ring-2 focus:ring-[#47701E] focus:border-[#47701E] transition",
  /** Textarea: 16px horizontal padding, 12px vertical padding, 16px font, 8px radius */
  textarea:
    "w-full px-4 py-3 rounded-[8px] border border-[#8A8A8A] bg-white text-[16px] text-[#1B1C1C] placeholder:text-[#767676] focus:outline-none focus:ring-2 focus:ring-[#47701E] focus:border-[#47701E] transition resize-none",
  /** Label: 14px font, 8px gap to input via parent space-y-2 */
  label: "block font-heading font-semibold text-[14px] text-[#333333]",
} as const;

export const PF_ICON = {
  inline: "w-4 h-4 shrink-0",
  button: "w-[18px] h-[18px] shrink-0",
  standard: "w-5 h-5 shrink-0",
  nav: "w-5 h-5 shrink-0",
  large: "w-6 h-6 shrink-0",
  feature: "w-8 h-8 shrink-0",
} as const;

export const PF_TYPE = {
  h1: "font-heading font-bold text-[32px] lg:text-[40px] leading-[1.15] tracking-tight",
  h2: "font-heading font-bold text-[26px] lg:text-[32px] leading-[1.2] tracking-tight",
  h3: "font-heading font-bold text-[22px] lg:text-[24px] leading-[1.25] tracking-tight",
  h4: "font-heading font-semibold text-[20px] leading-[1.3]",
  body: "font-sans font-normal text-[16px] leading-[1.6]",
  supporting: "font-sans font-normal text-[14px] leading-[1.5]",
  meta: "font-sans font-normal text-[12px] leading-[1.4]",
} as const;
