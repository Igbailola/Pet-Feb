# Pet-Feb Homepage (`/`) — Phase 1C Post-Implementation Visual QA & Design System Consistency

**Date:** 29 November 2026  
**Phase:** Phase 1C — Verification-Only QA Review (zero code, style, asset, backend, or Git modifications)  
**Target Viewports:** Desktop `1440 × 900`, Tablet `1024 × 768`, Mobile `390 × 844`  
**Verified Scope:** P1–P10 changes across 10 frontend files (`page.tsx`, `AnimatedPartners.tsx`, `AnimatedMetrics.tsx`, `HomeProductSection.tsx`, `HomeProjectAccordion.tsx`, `HomeContactForm.tsx`, `HomeBuySmallBanner.tsx`, `Header.tsx`, `Footer.tsx`, `WhatsAppAiWidget.tsx`) plus shared-component impact on `/shop` and other `(public)` routes.

---

## Important Verification Transparency Notice

- **Automated Browser Inspection Unavailable:** Neither Chrome DevTools MCP (`chrome_devtools`) nor Playwright is attached/installed in this environment. Consequently, **no rendered screenshots, live DOM overflow measurements, computed font metrics, or live click-through recordings could be captured automatically**.
- **What WAS Verified:** Complete static source-code & `git diff` inspection of all 10 modified files, Tailwind breakpoint geometry analysis across `1440×900`, `1024×768`, and `390×844`, WCAG contrast calculations on every modified colour pairing, TypeScript (`npx tsc --noEmit` — 0 errors), ESLint (`npx eslint` on all 10 files — 0 errors / 0 warnings), and the 30-case public stock & cart test suite (`30 passed, 0 failed`).
- **Source vs. Browser Distinction:** Every finding below is explicitly tagged **`[Source-Verified]`** or **`[Requires Live Browser QA]`**. Visual sign-off must be completed in a real browser at `1440×900`, `1024×768`, and `390×844` before advancing to the next page.

---

## 1. Area-by-Area QA Review (12 Homepage Areas)

| # | Area | Source-Verified Status (`[Source-Verified]`) | Items Requiring Live Browser Check (`[Requires Live Browser QA]`) |
|---|---|---|---|
| 1 | **Hero (`page.tsx:42-112`)** | P1, P3, P8 applied: `pt-4 sm:pt-8 lg:pt-12`, `mb-5 sm:mb-8 lg:mb-10`, `h-[280px] sm:h-[440px] lg:h-[520px] xl:h-[580px]`, CTAs `bottom-5 sm:bottom-8 lg:bottom-10`, `ScrollScale` removed, `"Creating reality."` & `"View Projects"` updated to `#3F6B1A`. Existing `<video>` `<source>` tags untouched. | Confirm both CTAs sit cleanly above the `900px` and `768px` folds; verify hero video playback & aspect cropping across all 3 viewports. |
| 2 | **Header (`Header.tsx`)** | P2 (`sm:px-5`) and P9 (`Escape` listener on `mobileMenuOpen`) applied. All 9 nav links, Cart link, `CustomerAvatar`, and `"Get Started"` (`/account?mode=register`) untouched. | Confirm 9-link compact bar (`lg:flex xl:hidden`) does not crowd or wrap at exact `1024×768`; test mobile drawer open/close & `Escape` key at `390×844`. |
| 3 | **Solar Partners (`AnimatedPartners.tsx`)** | P2 (`max-w-[1440px] px-3 sm:px-5 lg:px-6`) and P8 (normalized `<h2>`, uniform `h-12 sm:h-14` wrappers) applied. | Verify optical alignment of the 5 partner logos (especially `partner-mopower.png`) at `1440px`, `1024px`, and `390px`. |
| 4 | **Impact Metrics (`AnimatedMetrics.tsx`)** | P2, P3 (`bg-[#47701E]` icon wells, brand-toned trainee circles), P7 (`"Some Interesting Facts About Us"`), P8 (normalized `<h2>`, 5th card `col-span-2 lg:col-span-1`) applied. | Confirm 5-col single row at `1024px`/`1440px`, 2+2+1 centered stack at `390px`, and `CountUp` animation smoothness. |
| 5 | **Buy Small Estimator (`HomeBuySmallBanner.tsx`)** | P3 (`bg-[#7BB042] text-black` active pills), P6 (`min-h-[44px]` mobile controls), P7 (`"See How Buy Small Works"`), P8 (normalized `<h2>`), P9 (`aria-pressed`) applied. 52-week formula & `/buy-small` link untouched. | Verify text truncation in `<select>` and `"Selected System"` row at `1024×768` and `390×844`; verify `.btn-slide` hover does not conflict with active `#7BB042` black-text buttons. |
| 6 | **Product Showcase (`HomeProductSection.tsx`)** | P3 (`bg-[#7BB042] text-black` active tab), P7 (`"All Products"`, `"Min. Order: 1 unit"`), P8 (normalized `<h2>`), P9 (`aria-pressed`) applied. Filter logic & `ProductCardButton` untouched. | Verify active tab hover state under global `globals.css` `.btn-slide` rule (see **Regression / Watch Item #1** below!). |
| 7 | **Training CTA (`page.tsx:144-194`)** | P2, P7 (`"Whether"`, trailing period), P8 (normalized `<h2>`), P10 (`bg-black/85 border border-white/15`, no `backdrop-blur-sm`) applied. | Verify badge contrast over the training banner photo and parallax framing on desktop & mobile. |
| 8 | **Project Accordion (`HomeProjectAccordion.tsx`, `page.tsx:197-231`)** | P2, P3 (`bg-[#47701E] text-white` `"More Details"`), P7 (`"Our Projects"`), P8, P9 (`aria-controls` + `id`) applied. | Test expand/collapse transitions and verify `"More Details"` hover wipe. |
| 9 | **Testimonials (`page.tsx:234-332`)** | P2, P3 (`text-gray-400`/`text-gray-300` card footers), P7 (`"What Our Clients Say"`), P8 applied. Hardcoded 3 cards untouched. | Verify equal card heights across 3-col (`1024+`) and 1-col (`390px`). |
| 10 | **Contact Form (`HomeContactForm.tsx`, `page.tsx:335-357`)** | P2, P3 (`border-[#8A8A8A]`, `bg-[#47701E]` reset button), P5 (`htmlFor`/`id` on all 8 fields, `(required)` indicators, `"Postal Code"`, clean placeholders), P7 (`"Stay in Touch With Us"` + subtitle) applied. Exact `formData`, `required`, and `handleSubmit` preserved. | Test label click-to-focus, native HTML5 validation messages, and border contrast on desktop & mobile. |
| 11 | **Footer (`Footer.tsx`)** | P2 (`max-w-[1440px] px-3 sm:px-5 lg:px-6`), P4 (`xl:grid-cols-12`, `md:col-span-2 xl:col-span-4`, `xl:whitespace-nowrap`, `w-11 h-11` social buttons) applied. All links untouched. | Verify 2-col layout at `1024×768` (no heading collision), 5-col layout at `1440×900`, and `WhatsAppAiWidget` FAB clearance at `390×844`. |
| 12 | **WhatsApp AI Widget (`WhatsAppAiWidget.tsx`)** | P3 (`bg-[#075E54] text-white hover:bg-[#064E46]` direct CTA) applied. Dialog positioning, Escape close, and `wa.me` link untouched. | Verify dialog fit & button contrast at `1440×900`, `1024×768`, and `390×844`. |

---

## 2. Viewport-by-Viewport Assessment

### Desktop (`1440 × 900`)
- **`[Source-Verified]`** All sections from Header through Footer now share `max-w-[1440px] px-6` (`1392px` inner width). Hero height `580px` + `pt-12` + `mb-10` brings Hero CTAs up by ~`345px` compared to the previous `867px` hero. Footer renders in 5 columns (`xl:grid-cols-12`).
- **`[Requires Live Browser QA]`** Confirm exact fold line relative to `900px` viewport, hover animations on active `#7BB042` buttons, and zero horizontal overflow (`scrollWidth === 1440`).

### Tablet (`1024 × 768`)
- **`[Source-Verified]`** Footer no longer squeezes 5 columns at `1024px` — it now renders cleanly in 2 columns (`md:grid-cols-2`, with Column 1 spanning `md:col-span-2`). Hero height `lg:h-[520px]` no longer exceeds the `768px` viewport height. `AnimatedMetrics` renders all 5 metrics in one row (`lg:grid-cols-5`).
- **`[Requires Live Browser QA]`** Confirm Header compact 9-link bar (`lg:flex xl:hidden`) fits without crowding at `1024px`, and verify 3-column Product cards (`HomeProductSection`) image-well aspect ratio at `1024px`.

### Mobile (`390 × 844`)
- **`[Source-Verified]`** Consistent `px-3` (`12px`) horizontal padding across Header, Hero, Scenes 2–9, and Footer. `HomeBuySmallBanner` controls (`min-h-[44px]`) and Footer social icons (`w-11 h-11`) meet 44px touch targets. `AnimatedMetrics` 5th metric spans 2 columns cleanly.
- **`[Requires Live Browser QA]`** Confirm mobile drawer open/close + Escape key, estimator `<select>` readability at `390px`, zero horizontal overflow (`scrollWidth === 390`), and bottom FAB clearance over Footer.

---

## 3. Interaction Verification & Shared-Component Impact

### Existing Behaviour Preservation (`[Source-Verified]` via `git diff`)
- **Navigation links & destinations:** 0 `href` changes in `Header.tsx`, `Footer.tsx`, `page.tsx`, `HomeBuySmallBanner.tsx`, `HomeProductSection.tsx`, `HomeProjectAccordion.tsx`, `WhatsAppAiWidget.tsx`.
- **Product category filtering:** `"All Products"` updated identically in `CATEGORIES[0]`, `useState("All Products")`, and `if (selectedCategory === "All Products") return true;` — filtering logic unchanged.
- **Buy Small estimator:** State, dropdowns, and 52-week calculation formula untouched.
- **Project accordion:** Single-open `toggle(id)` and default `"china"` state untouched.
- **Contact form:** Exact 8 fields, `required` attributes, `handleSubmit` (`setSubmitted(true)`), and reset state untouched.
- **Automated Checks:** `npx tsc --noEmit` (0 errors), `npx eslint` on all 10 modified files (0 errors, 0 warnings), `scripts/test-public-stock-and-cart.ts` (30/30 passed).

### Shared-Component Checks Across Other Public Pages (`[Source-Verified]`)
- **`/shop` (`src/app/(public)/shop/page.tsx:94-106`):** Wraps `HomeBuySmallBanner` in `max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6`. Refined button contrast, touch targets, normalized `<h2>`, and `"See How Buy Small Works"` integrate cleanly. *(Minor note: `/shop` uses `sm:px-4` vs Homepage/Header/Footer `sm:px-5` — a 4px difference on `640–1023px` to harmonize during the `/shop` phase.)*
- **All 20 `(public)` pages (`(public)/layout.tsx`):** Inherit updated `Header` (`sm:px-5`, Escape drawer close), `Footer` (`xl:grid-cols-12` tablet fix, `44px` social targets, unified `1440px` alignment), and `WhatsAppAiWidget` (`#075E54` direct CTA). No layout regressions identified in code.

---

## 4. Potential Regression / Watch Items Found During QA (Not Modified)

1. **Watch Item — Global CSS `.btn-slide` Interaction on Active `#7BB042` Black-Text Buttons (`[Source-Verified]` in `src/app/globals.css:247-265`):**
   - `globals.css:254` targets any rounded `<button>` containing `bg-[#7BB042]` and sets `--btn-slide-base-bg: #47701e; --btn-slide-hover-bg: #ffffff; --btn-slide-hover-text: #1f3a0b;`.
   - Because P3 changed active buttons in `HomeProductSection.tsx:87` and `HomeBuySmallBanner.tsx:122,172,223` to `bg-[#7BB042] text-black`, hovering them triggers a white wipe with `#1f3a0b` text (readable), **but** verify in a live browser whether `--btn-slide-base-bg: #47701e` bleeds behind `text-black` at rest! If `#47701e` overrides `#7BB042` at rest, `text-black` on `#47701e` would have low contrast — adding `.no-btn-slide` (or aligning active pills to `bg-[#47701E] text-white`) would immediately resolve it once confirmed in-browser.
2. **Outstanding Deferred Items (From Phase 1A/1B):**
   - Hero `<video>` dead `<source src="/videos/HERO%20VIDEO.MOV">` and `.mov`-first ordering (`page.tsx:88-90`) — deferred pending footage check.
   - `HomeContactForm` client-only mock submit, `Header` live auth refresh on `/account`, hardcoded Testimonials, and `partner-mopower.png` (580 KB) / Framer CDN images — deferred per project constraints.

---

## 5. Design System Consistency Recommendations

This section establishes a unified, reusable visual specification for all upcoming Pet-Feb page refinements, grounded in `docs/design-system.md` and reconciled with the existing production implementation. **No code or shared design-system components have been created or modified during this QA phase.**

> **Existing vs. Proposed Convention:** Items marked **`[Existing]`** are already defined in `docs/design-system.md` or used consistently across the codebase. Items marked **`[Proposed Standard]`** reconcile current inconsistencies into one coherent site-wide rule for your approval.

### 5.1 Colour & Contrast Rules
- **`[Existing]` Brand Palette:** Primary `#7BB042`, Primary CTA Dark Green `#47701E` (hover `#3B5E18`, pressed `#2F5212`), Text-on-White Green `#3F6B1A` (6.31:1), Deep Forest `#1F3A0B`, Secondary Amber `#F5B82E` (hover `#E6A71A`, pressed `#C98F0E`, text-on-white `#8A5A00`), White `#FFFFFF`, Light Surface `#F8F9FA` / `#F4F9EC`, Body Grey `#333333`, Secondary `#5C5C5C`, Muted `#767676`, Control Border `#8A8A8A`, Divider `#D9D9D9`, Black `#000000`, Error `#B3261E` / `#FCE8E6`, Info `#1F5FA8`.
- **`[Proposed Standard]` Green Button Rule (Resolves `docs/design-system.md` vs. Live Codebase Conflict):**
  - Standardize **Primary filled CTA** across the site to **`#47701E` fill + `#FFFFFF` text** (5.8:1 WCAG AA; already used in 372 places including Header, Hero, `ProductCardButton`, Checkout, Account, and Footer).
  - Reserve **`#7BB042` fill exclusively with `#000000` text** (8.5:1 WCAG AAA) for active dark-surface pills/tabs, highlights, and accent badges — **never `#7BB042` with white text**.
  - Retire off-token `#70A03C` everywhere.

### 5.2 Button System (`[Proposed Standard]`)

#### Variants
| Variant | Background | Text | Border | Hover | Use Case |
|---|---|---|---|---|---|
| **Primary** | `#47701E` | `#FFFFFF` | `1.5px solid #47701E` | `#3B5E18` (or `.product-card-btn-slide` white wipe + `#1F3A0B` text on product cards) | Main page CTAs, Add to Cart, View Details, Submit, Get Started |
| **Secondary (Amber)** | `#F5B82E` | `#000000` | none | `#E6A71A` (or `#000000` + `#FFFFFF` on Cart FAB) | Highlighted utility action (Cart FAB, secondary Buy Small emphasis — max 1 per viewport region) |
| **Dark** | `#000000` | `#FFFFFF` | `1.5px solid #000000` | `#1B1C1C` / `#47701E` | High-contrast CTA on `#F5B82E` amber bands (Training CTA, Buy Small CTA) |
| **Outline** | `#FFFFFF` / `transparent` | `#1F3A0B` (on light) / `#FFFFFF` (on dark) | `1.5px solid #3F6B1A` (or `#D6E7C4` on tinted) | `#F4F9EC` fill (light) / `bg-white/10` (dark) | Secondary hero actions (`View Projects`), Back, Cancel, Filter reset |
| **Tertiary / Text** | `transparent` | `#3F6B1A` (light) / `#FFFFFF` (dark) | none | Underline + `#2F5212` / `#7BB042` | Inline section links (`See More Projects`, `Go to Shop`) |
| **Destructive** | `#B3261E` | `#FFFFFF` | `1.5px solid #B3261E` | `#961F18` | Remove item, Delete (admin), Revoke invitation |
| **Icon-Only** | Surface-matched (`#F5B82E`, `#F2F7EC`, `bg-white/10`, or `transparent`) | Inherit | Optional `1px` | Contrast shift + visible focus ring | Cart FAB, mobile menu toggle, password eye toggle, social links, carousel arrows |

#### Sizes (Context-Proportional — Never Make Every Button Large)
| Size | Height | Horizontal Padding | Vertical Padding | Font Size & Weight (`Space Grotesk`) | Border Radius | Icon Size | Icon-to-Text Gap | Where Used |
|---|---|---|---|---|---|---|---|---|
| **Large (`lg`)** | `52px` (`min-h-[52px]`) | `24px–28px` (`px-6`–`px-7`) | `14px–16px` (`py-3.5`–`py-4`) | `16px–18px`, `700` (`font-bold`) | `12px` (`rounded-[12px]`) | `18px–20px` | `8px–10px` (`gap-2`–`gap-2.5`) | Hero primary/secondary CTAs, Checkout submit, full-width mobile primary actions |
| **Medium (`md`)** | `44px–48px` (`min-h-[44px]`) | `18px–20px` (`px-4.5`–`px-5`) | `10px–12px` (`py-2.5`–`py-3`) | `14px–15px`, `700` (`font-bold`) | `12px` (`rounded-[12px]`) | `16px–18px` | `8px` (`gap-2`) | Header `"Get Started"`, standard form submits, Footer CTA, `"More Details"`, modal primary actions |
| **Small (`sm`)** | `38px–40px` desktop / `44px` mobile | `14px–16px` (`px-3.5`–`px-4`) | `8px–10px` (`py-2`–`py-2.5`) | `13px–14px`, `600–700` | `10px` (`rounded-[10px]`) | `16px` | `6px` (`gap-1.5`) | Product card `"View Details"`, `"Add to Cart"` compact, filter tabs, estimator toggles |
| **Extra Small (`xs`)** | `32px–34px` desktop only *(admin tables / dense inline controls)* | `10px–12px` (`px-2.5`–`px-3`) | `6px` (`py-1.5`) | `12px`, `600` (`font-semibold`) | `8px` (`rounded-[8px]`) | `14px` | `4px–6px` (`gap-1`–`gap-1.5`) | Admin table row actions, dismiss chips, copy-ref buttons *(avoid on public mobile)* |
| **Icon-Only** | `44×44px` (`w-11 h-11`) minimum on public; `36×36px` allowed in dense desktop admin tables | `0` | `0` | N/A | `rounded-full` (FAB/social) or `rounded-[10px]` (toolbar) | `18px–20px` | N/A | Cart, Menu, Close, Social, Password Eye |

### 5.3 Product Card Controls & Status Indicators (`[Existing]` + `[Proposed Standard]`)

#### Stock Status Badges (`[Existing]` in `PublicStockBadge.tsx` — Keep Authoritative)
Status indicators are **compact pills, never buttons** (`rounded-full`, `border`, `font-heading font-bold`, icon + label, `role="status"`):
- **In Stock:** `bg-[#E8F3DA] text-[#1F3A0B] border-[#C3E49E]` + `CheckCircle2` (`#3F6B1A`)
- **Few Left:** `bg-[#FDF0CC] text-[#8A5A00] border-[#F5B82E]` + `AlertTriangle` (`#8A5A00`)
- **Out of Stock:** `bg-[#FCE8E6] text-[#B3261E] border-[#F8B4B4]` + `XCircle` (`#B3261E`)
- **Dimensions (`[Proposed Standard]`):**
  - Card overlay (`sm`): `h-[22px] px-2.5 py-0.5 text-[11px] gap-1`, icon `12px` (`w-3 h-3`), positioned `top-3 right-3` inside the image well.
  - Product Detail / Cart (`md`): `h-[26px] px-3 py-1 text-xs gap-1.5`, icon `14px` (`w-3.5 h-3.5`).

#### Product Card Anatomy & Actions (`[Proposed Standard]`)
Unify cards across `/` (`HomeProductSection`), `/shop` (`ShopCatalog`), and `/shop/[slug]` (Recommended):
- **Card surface:** `rounded-[20px]` (`sm:rounded-[24px]`), `p-4 sm:p-5`, consistent white or `#F4F9EC` (avoid `idx % 3 === 2` asymmetry on 2-col tablet).
- **Image well:** `aspect-[4/3]` or `h-[240px] sm:h-[260px]` `rounded-[14px] bg-[#F4F6F3] p-3` (`object-contain`), so cards stay balanced without towering on tablet/mobile.
- **Title → Price → Meta:** `H4` (`18px–20px` `font-heading font-bold`, max 2 lines) → Price (`20px–22px` `font-heading font-bold tabular-nums`) → `"Min. Order: 1 unit"` (`12px text-[#5C5C5C]`).
- **Card Action (`View Details`):** Always use `ProductCardButton` (`sm`/`md` height `42px–44px`, `rounded-[12px]`, `text-sm font-bold`, full width) — replaces the inconsistent black `<Link>` on `/shop/[slug]` recommended cards.
- **PDP Primary (`Add to Cart` / `Buy Now`):** `lg` (`min-h-[48px]–[52px]`), Primary `#47701E` for Add to Cart, Outline/Dark for Buy Now; Out of Stock preserves existing WhatsApp enquiry replacement.

### 5.4 Spacing Scale (`[Proposed Standard]` — 4px Base, Reconciling `docs/design-system.md` & Live Site)

| Context | Mobile (`<768px`) | Tablet (`768–1279px`) | Desktop (`>=1280px`) |
|---|---|---|---|
| **Page Container & Gutter** | `max-w-[1440px] px-3` (`12px`) | `max-w-[1440px] px-5` (`20px`) | `max-w-[1440px] px-6` (`24px`) |
| **Section-to-Section Gap** | `32px` (`pt-8`) | `48px` (`sm:pt-12`) | `48px–64px` (`lg:pt-12`–`xl:pt-16`) |
| **Section Outer Card Padding** | `16px–20px` (`p-4`–`p-5`) | `32px–40px` (`sm:p-8`–`sm:p-10`) | `48px` (`lg:p-12`) |
| **Section Heading → Subtitle** | `8px` (`space-y-2`) | `12px` (`sm:space-y-3`) | `12px` (`space-y-3`) |
| **Heading / Copy → CTA** | `16px` (`pt-4`) | `20px` (`sm:pt-5`) | `24px` (`lg:pt-6`) |
| **Icon → Text (inline/buttons)** | `6px–8px` (`gap-1.5`–`gap-2`) | `8px` (`gap-2`) | `8px` (`gap-2`) |
| **Button → Button Gap** | `12px` (`gap-3`) | `12px–16px` (`gap-3`–`gap-4`) | `16px` (`gap-4`) |
| **Form Label → Input** | `6px–8px` (`space-y-1.5`–`space-y-2`) | `8px` (`space-y-2`) | `8px` (`space-y-2`) |
| **Form Input → Input** | `16px` (`gap-4`) | `20px` (`gap-5`) | `20px` (`gap-5`) |
| **Card Padding (inner cards)** | `16px` (`p-4`) | `20px` (`sm:p-5`) | `24px` (`lg:p-6`) |
| **Card Content Stack Gap** | `12px` (`space-y-3`) | `16px` (`space-y-4`) | `16px` (`space-y-4`) |
| **Image → Text Gap** | `16px` (`gap-4`) | `20px–24px` (`gap-5`–`gap-6`) | `24px–32px` (`gap-6`–`gap-8`) |
| **Grid & List Gaps** | `16px` (`gap-4`) | `20px–24px` (`gap-5`–`gap-6`) | `24px` (`gap-6`) |

### 5.5 Typography & Responsive Standards (`[Proposed Standard]`)
- **Display (Hero `<h1>`):** `24px` mobile → `38px` tablet → `48px` desktop (`Space Grotesk 700`, `leading-[1.15]`).
- **Page `<h1>` (interior pages):** `28px` mobile → `36px` tablet → `44px` desktop (`Space Grotesk 700`, `leading-[1.15]`).
- **Section `<h2>`:** `24px` (`text-2xl`) mobile → `30px` (`sm:text-3xl`) tablet → `36px` (`lg:text-4xl`) desktop (`Space Grotesk 700`, `tracking-tight leading-tight`).
- **Card `<h3>`:** `18px` mobile → `20px` desktop (`Space Grotesk 700`).
- **Body:** `14px–16px` (`Roboto 400`, `leading-relaxed`), never below `12px` for captions/metadata.
- **Responsive Adaptation Rules:**
  - **Mobile (`<768px`):** Single-column forms/cards (2-col only for compact stat tiles or 3×2 filter grids), `min-h-[44px]` touch targets on all buttons/inputs/social links, full-width primary form submits, no horizontal page overflow.
  - **Tablet (`768–1279px`):** 2-column card & footer grids below `1280px` where 3–5 columns would squeeze text (`xl:grid-cols-12` for dense multi-column structures), comfortable `40px–44px` controls.
  - **Desktop (`>=1280px`):** Full multi-column grids (`12-col` / `3-col` / `5-col` footer), single `1440px` outer alignment rail.

### 5.6 Component Consistency Audit (Where Inconsistencies Currently Exist)

| Component Family | Current Inconsistencies Across Repo | Proposed Unification Target |
|---|---|---|
| **Buttons** | Mix of `#47701E`, `#7BB042`+white, `bg-black`, arbitrary heights (`38px`/`46px`/`50px`/`52px`) and radii (`8px`–`16px`); `.btn-slide` global CSS overrides some button backgrounds. | Adopt the 7 variants + 4 sizes (`xs`/`sm`/`md`/`lg`) table in §5.2; opt non-wipe pills/toggles out via `.no-btn-slide`. |
| **Product Cards** | `/` (`HomeProductSection`), `/shop` (`ShopCatalog`), and `/shop/[slug]` (Recommended) use different image heights, card tints, and CTA buttons. | Standardize on §5.3 anatomy with `ProductCardButton` and `PublicStockBadge` across all 3 locations. |
| **Status Badges** | Public stock uses `PublicStockBadge` (good), while KYC/Order/Buy Small statuses in `/account` and `/track-order` use ad-hoc inline pill classes. | Keep `PublicStockBadge` for stock; align all other status pills to `24px–28px` `rounded-full` with icon + text per `docs/design-system.md` §5.10. |
| **Form Controls** | `/account` & refined `HomeContactForm` use `border-[#8A8A8A]`, while `ContactForm`, `InstallationForm`, and `checkout/page.tsx` vary in border colour, height (`44px`–`48px`), and label association. | Standardize public inputs to `min-h-[48px] rounded-[10px] border-[#8A8A8A] bg-white`, associated `<label htmlFor>` + `(required)` text. |
| **Section Headings** | Homepage now normalized (`text-2xl sm:text-3xl lg:text-4xl font-bold`); interior pages still mix sizes/weights (`font-extrabold`, `text-[32px]`, `text-[36px]`). | Roll out the §5.5 `<h2>` scale page by page during upcoming phases. |
| **Modals & Dropdowns** | Admin uses shared `Dialog`/`Sheet`/`Select` (`src/components/ui/*`), while public modals (`AnniversaryCarousel`, `ProductMediaGallery`, `BuySmallCalculatorClient`) are custom divs missing `Escape`/backdrop close. | Standardize public modals on `rounded-[20px]`, `Escape` + backdrop dismiss, focus return, and `44×44px` close button. |
