# Pet-Feb — Global Design System Compliance & Verification Report

**Date:** 29 November 2026  
**Mode:** Strictly Read-Only Audit (zero code, style, asset, backend, or Git changes made)  
**Baseline:** `docs/design-system.md` (§9 Global Production Token Standard), `src/app/globals.css` (`--pf-*` tokens), and `src/lib/design-tokens.ts`.

---

## 1. Executive Summary: What Is Consistent vs. What Still Needs Attention

### Visually Consistent Now (`[Source-Verified]`)
- **Global Token Layer:** `--pf-*` CSS custom properties live in `src/app/globals.css:8-90`, canonical Tailwind presets live in `src/lib/design-tokens.ts`, and `docs/design-system.md` §9 documents all approved standards.
- **`.btn-slide` CSS Override Fixed:** `src/app/globals.css:330-364` now separates `#47701E` dark CTA green from `#7BB042` brand green so active `#7BB042` + `text-black` pills no longer get overwritten with `#47701e` behind black text.
- **Stock Status Badges (`PublicStockBadge.tsx` & Admin `StatusBadge`):** Standardized globally to `26px` (`h-[26px] px-3 text-[12px]`) small and `30px` (`h-[30px] px-3.5 text-[13px]`) medium pills with `16px` Lucide icons — applied across `/`, `/shop`, `/shop/[slug]`, `/cart`, `/checkout`, and all admin tables.
- **Product Cards & CTAs:** Original image heights and card heights are **100% preserved**, and `"View Details"` (`ProductCardButton`) is standardized to `min-h-[48px] px-6 text-[16px] font-bold` across `/`, `/shop`, and `/shop/[slug]` recommended cards.
- **Homepage, Contact, Installation, Blog Pills, Staff Activation & Admin Inventory:** Form inputs (`48px`, `16px` font, `8px` radius, `#8A8A8A` border), labels (`14px`), interactive pills (`40px`/`44px`), and Inventory primary actions (`#47701E` + white) now follow the global tokens.

### Still Needs Attention (`[Source-Verified]`)
1. **Remaining `bg-[#7BB042] text-white` & `hover:bg-[#70A03C]` Contrast Drift** on interior public pages not yet updated (`checkout/page.tsx`, `CartClient.tsx`, `TrackOrderClient.tsx`, `PlaceholderPage.tsx`, `project-blog/page.tsx`, `contact/page.tsx`, `training/page.tsx`, `installation/page.tsx`, `support/page.tsx`, `TeamShowcase.tsx`).
2. **Hardcoded `h-[44px]` Inputs & Mixed Radii (`rounded-[10px]`)** on `checkout/page.tsx` (`h-[44px]` phone prefix & inputs) and `CustomerAccountClient.tsx` (`rounded-[10px] text-sm` inputs instead of `rounded-[8px] text-[16px]`).
3. **Remaining Tiny Inline Badges (`py-0.5 text-[11px]`)** in `CartClient.tsx:764,781`, `contact/page.tsx:194`, and `shop/[slug]/page.tsx:615` (not yet upgraded to `26px` `h-[26px] px-3 text-[12px]`).
4. **Inline `style={{ fontFamily: "'Space Grotesk', sans-serif" }}`** across admin pages (`admin/page.tsx`, `admin/forbidden.tsx`, `admin/buy-small/page.tsx`, `admin/buy-small/customers/[id]/page.tsx`, `admin/verifications/[id]/page.tsx`, `staff-login-form.tsx`, `admin-mobile-restricted.tsx`) instead of `font-heading`.
5. **Pre-existing Responsive Overflow on `/blog/[slug]` (`1024–1439px`):** `src/app/(public)/blog/[slug]/page.tsx:117-161` still has fixed `shrink-0` widths totaling `1440px` (not caused by our changes; pending Blog phase).

---

## 2. Token-by-Token Compliance Matrix

| Token Group | Approved Standard (`docs/design-system.md` §9) | Current Compliance | Remaining Gaps |
|---|---|---|---|
| **Primary / Secondary Buttons** | `48px` H, `24px` px, `16px` font (`#47701E` + white / `#F5B82E` + black) | Consistent on `/`, `/shop`, `/shop/[slug]`, `/contact`, `/installation`, `/staff/activate`, Header, Footer | `CartClient.tsx:462,1128`, `checkout/page.tsx:517,545,1487`, `TrackOrderClient.tsx:977`, `PlaceholderPage.tsx:37`, `project-blog/page.tsx:167` still use `bg-[#7BB042] text-white` + `hover:bg-[#70A03C]` |
| **Interactive Pills** | `40px` H (`44px` mobile), `16px` px, `14px` font (`no-btn-slide` on `#7BB042` + black) | Consistent on `HomeProductSection`, `HomeBuySmallBanner`, `BlogCatalog`, `InstallationForm` | `project-blog/page.tsx:59,71,83` still uses `bg-[#7BB042] text-white`; `ProjectsCatalog.tsx` pill helper still needs `14px` check |
| **Status Badges** | `sm`: `26px` H, `12px` px, `12px` font; `md`: `30px` H, `14px` px, `13px` font | Consistent in `PublicStockBadge.tsx` and Admin `StatusBadge` (`ui.tsx:288`) | Ad-hoc status/category pills in `CartClient.tsx:764,781`, `shop/[slug]/page.tsx:615`, `contact/page.tsx:194` still use `py-0.5 text-[10px]`/`text-[11px]` |
| **Form Controls** | `48px` H, `16px` px, `12px` py, `8px` radius, `14px` label, `16px` input, `#8A8A8A` border | Consistent in `HomeContactForm`, `ContactForm`, `InstallationForm`, `StaffActivateForm` | `checkout/page.tsx:1084` uses `h-[44px]` phone prefix & `rounded-[10px]`; `CustomerAccountClient.tsx` uses `h-[48px] rounded-[10px] text-sm` (`14px` input font) |
| **Typography** | `Space Grotesk` headings (`font-heading`), `Roboto` body | Consistent across Homepage & refined public forms | ~20 inline `style={{ fontFamily: "'Space Grotesk', sans-serif" }}` declarations remain in admin/staff pages |
| **Icons & Spacing** | Lucide `16/18/20/24/32px`, `8px` gap, 4px spacing scale | Applied in refined public components & `design-tokens.ts` | Legacy interior pages still contain scattered `gap-1.5` / `py-3.5` / `px-[13px]` values |
| **Admin UI Kit** | Dense operational context respected (`SubmitButton` `44px`, `StatusBadge` `26px`, `#47701E` primary) | Consistent in `ui.tsx` and all 4 `inventory/*` files | `TeamShowcase.tsx:187,195` mobile arrows (`w-9 h-9` = `36px`) remain `<44px` |

---

## 3. Product Card Proportions Confirmation (`[Source-Verified]`)

Every product card location has **retained its original image height and full-size CTA prominence**:

| Location | Source File & Line | Image Container Height (Preserved) | CTA Button Size (Standardised) |
|---|---|---|---|
| **Homepage Product Showcase** | `src/components/public/HomeProductSection.tsx:123,167` | `h-[280px] sm:h-[320px]` *(original height preserved)* | `ProductCardButton` `min-h-[48px] px-6 text-[16px] font-bold` |
| **Shop Directory Cards** | `src/components/public/ShopCatalog.tsx:421,474` | `h-[300px] sm:h-[340px] lg:h-[360px]` *(original height & `object-contain` preserved)* | `ProductCardButton` `min-h-[48px] px-6 text-[15px] sm:text-[16px] font-bold` |
| **PDP Recommended Cards** | `src/app/(public)/shop/[slug]/page.tsx:595,642` | `h-[300px] sm:h-[340px]` *(original height preserved)* | `ProductCardButton` `min-h-[48px] px-6 text-[15px] sm:text-[16px] font-bold` |

---

## 4. CSS Conflict & Responsive Regression Audit

1. **`.btn-slide` vs. `#7BB042` Conflict — RESOLVED (`globals.css:330-364`):**
   - Split Rule #2 into `#47701E` (`--btn-slide-base-bg: #47701e`) and Rule #2b `#7BB042` (`--btn-slide-base-bg: #7bb042`, `--btn-slide-hover-text: #000000`), plus `.no-btn-slide` on interactive pills. Zero dark-green bleed behind black text.
2. **Mobile Typography Override (`globals.css:594-655`, `@media (max-width: 767px)`):**
   - Verified: `.public-site` snaps `text-[12px]` → `12px`, `text-[14px]` → `14px`, `text-[16px]` → `16px`, `h2` → `26px`, `h1` → `30px` (`36px` display). Compatible with our new global tokens without causing text shrink or overflow.
3. **No New Responsive Regressions Introduced:**
   - Homepage, Header, Footer, Shop, Contact, Installation, Blog, and Admin Inventory all passed `tsc --noEmit` (0 errors), `eslint` (0 errors), and `scripts/test-public-stock-and-cart.ts` (30/30 passed).
   - Pre-existing `/blog/[slug]` `1024–1439px` fixed-width overflow (`blog/[slug]/page.tsx:117-161`) remains documented for the Blog phase.

---

## 5. Browser Screenshots & Visual Verification Status

- **Automated Browser Capture Unavailable:** Chrome DevTools MCP (`chrome_devtools`) and Playwright are not available in this session, so **live browser screenshots at Desktop (`1440×900`), Tablet (`1024×768`), and Mobile (`390×844`) could not be captured automatically**.
- All items above are verified from static source inspection, CSS cascade analysis, TypeScript, ESLint, and automated cart/stock tests. Visual confirmation should be performed in Chrome on `http://localhost:3000/` across `1440×900`, `1024×768`, and `390×844`.

---

## 6. Recommended Next Standardisation Batch (Awaiting Approval)

1. **Public Contrast & Token Sweep (`#7BB042` + white → `#47701E` + white, retire `#70A03C`):** `CartClient.tsx`, `checkout/page.tsx`, `TrackOrderClient.tsx`, `PlaceholderPage.tsx`, `project-blog/page.tsx`, `contact/page.tsx`, `training/page.tsx`, `installation/page.tsx`, `support/page.tsx`.
2. **Remaining Public Form & Badge Alignment:** Upgrade `checkout/page.tsx` `h-[44px]` phone prefix to `h-[48px]`, `CustomerAccountClient.tsx` inputs to `text-[16px] rounded-[8px]`, and tiny `py-0.5 text-[11px]` badges in `CartClient.tsx` / `shop/[slug]/page.tsx` to `26px` `PF_BADGE.sm`.
3. **Inline Font Cleanup:** Replace remaining inline `style={{ fontFamily: "'Space Grotesk', sans-serif" }}` in admin/staff pages with `font-heading`.
