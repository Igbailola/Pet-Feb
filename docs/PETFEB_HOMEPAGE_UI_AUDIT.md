# Pet-Feb Homepage (`/`) — Phase 1 UI Audit Report

**Date:** 29 November 2026  
**Route Audited:** `/` (`src/app/(public)/page.tsx` within `src/app/(public)/layout.tsx`)  
**Audit Mode:** Strictly Read-Only (no code, styles, assets, or configuration modified)  
**Target Viewports:** Desktop `1440 × 900`, Tablet `1024 × 768`, Mobile `390 × 844`  
**Verification Basis:** Exhaustive static code, CSS/Tailwind, asset filesystem, and design-system audit of every homepage component. *(Note: Chrome DevTools MCP and Playwright were unavailable in this environment, so live browser rendering, screenshots, console logs, and live `https://www.petfeb.com` parity checks could not be executed — every item requiring browser confirmation is explicitly flagged.)*

---

## 1. Executive Summary

The Pet-Feb homepage (`/`) has a strong, recognizable brand structure alternating between clean white canvases, bold black rounded showcase cards (`rounded-[24px]`/`[32px]`), and high-energy secondary amber (`#F5B82E`) feature bands. However, this audit identified **30 concrete UI, copy, accessibility, asset, and layout issues** across the 11 rendered sections — including **4 Critical** and **9 High** priority findings that should be resolved before moving to `/shop` and subsequent pages.

### Headline Findings
- **Hero Video Asset Verified:** `public/videos/hero-video.mov` (3.8 MB) and `public/videos/hero-bg.mp4` (4.97 MB) **both exist**, as does `public/hero-poster.jpg` (47.7 KB). However, `src/app/(public)/page.tsx:89` includes a dead second `<source src="/videos/HERO%20VIDEO.MOV">` that **does not exist**, and lists `.mov` (`video/quicktime`) ahead of universal `video/mp4` (`hero-bg.mp4`).
- **Mock Contact Form Without Disclaimer:** `HomeContactForm` (`src/components/public/HomeContactForm.tsx:19-22`) fakes submission (`setSubmitted(true)`) without persisting data or notifying Pet-Feb, while telling visitors their request was received — and has **zero `htmlFor`/`id` label bindings** across all 8 fields.
- **WCAG Contrast Failures on Primary Green Buttons & Text:** Multiple homepage buttons (`HomeBuySmallBanner`, `HomeProductSection`, `HomeProjectAccordion`, `HomeContactForm`) pair white text (`#FFFFFF`) with `#7BB042` (**2.68:1 contrast — fails WCAG AA**), and the Hero `"View Projects"` button pairs `#7BB042` text on `#F2F7EC` (**2.55:1 — fails WCAG AA**).
- **Misaligned Outer Container Widths:** `Header`, `Hero`, and `Footer` use `max-w-[1440px]` with varying horizontal paddings (`px-6` vs `px-[32px]`), while all 8 middle sections use `max-w-[1400px]` (`px-2 sm:px-4 lg:px-6`), causing visible left/right edge jitter at `1440 × 900`.
- **Multiple Customer-Facing Copy & Grammar Errors:** `"Weather you're starting out"`, `"See Our Buy Small Works"`, `"All Product"`, `"Min, Order : 1unit"`, `"Some interesting Fact About Us"`, `"Project"`, `"Client Says"`, and `"Stay in touch with Us Contact Information"`.

---

## 2. Homepage Section Inventory (Actual Page Order)

| # | Section | Source File(s) | Data Source | Outer Container |
|---|---|---|---|---|
| 0 | **Sticky Header & Navigation** | `src/components/public/Header.tsx` (via `(public)/layout.tsx`) | `CartContext`, `CustomerSessionContext` | `max-w-[1440px] px-3 sm:px-4 lg:px-6` |
| 1 | **Hero Section (Scene 1)** | `src/app/(public)/page.tsx:42-114` | `getPublishedBanners(["home.hero"])` or local `<video>` | `max-w-[1440px] px-3 sm:px-5 lg:px-6` |
| 2 | **Solar Partners (Scene 2)** | `src/components/public/AnimatedPartners.tsx` | Hardcoded 5 logos (`/figma-assets/partner-*.png`) | `max-w-[1400px] px-2 sm:px-4 lg:px-6` |
| 3 | **Impact Metrics (Scene 3)** | `src/components/public/AnimatedMetrics.tsx` | Hardcoded 5 metrics | `max-w-[1400px] px-3 sm:px-4 lg:px-6` |
| 4 | **Buy Small Scheme & Estimator (Scene 4)** | `src/components/public/HomeBuySmallBanner.tsx` | `getPublishedProducts()` (fallback `DEFAULT_PRODUCTS`) | `max-w-[1400px] px-2 sm:px-4 lg:px-6` |
| 5 | **Product Showcase (Scene 5)** | `src/components/public/HomeProductSection.tsx` | `getPublishedProducts()` (top 3 per category) | `max-w-[1400px] px-2 sm:px-4 lg:px-6` |
| 6 | **Training CTA (Scene 6)** | `src/app/(public)/page.tsx:145-196` | `getPublishedBanners(["home.training_cta"])` | `max-w-[1400px] px-2 sm:px-4 lg:px-6` |
| 7 | **Project Gallery Accordion (Scene 7)** | `src/app/(public)/page.tsx:199-233`, `HomeProjectAccordion.tsx` | Hardcoded 3 projects (2 external `framerusercontent.com` images) | `max-w-[1400px] px-2 sm:px-4 lg:px-6` |
| 8 | **Client Testimonials (Scene 8)** | `src/app/(public)/page.tsx:236-334` | Hardcoded 3 cards *(does not query Supabase `testimonials`)* | `max-w-[1400px] px-2 sm:px-4 lg:px-6` |
| 9 | **Contact Information & Form (Scene 9)** | `src/app/(public)/page.tsx:337-359`, `HomeContactForm.tsx` | Client-only mock state *(no backend write)* | `max-w-[1400px] px-2 sm:px-4 lg:px-6` |
| 10 | **Footer** | `src/components/public/Footer.tsx` (via `(public)/layout.tsx`) | `getSiteContent` (`footer.contact_email`, `footer.contact_phone`) | `max-w-[1440px] px-4 sm:px-8 lg:px-[32px]` |
| 11 | **Floating WhatsApp AI Widget** | `src/components/public/WhatsAppAiWidget.tsx` (via `(public)/layout.tsx`) | Static preview dialog + `wa.me` link | `fixed bottom-[18px] right-[18px] sm:bottom-6 sm:right-6 z-40` |

*(Also mounted invisibly in `(public)/layout.tsx`: `HashScroller`, `RevealOnScroll`, JSON-LD `Organization` + `LocalBusiness`.)*

---

## 3. Desktop Audit (`1440 × 900`)

- **Container Alignment (Confirmed Issue):** At `1440px`, four different content widths appear down the page:
  - Header & Hero: `1440 - 48 = 1392px` (`max-w-[1440px] lg:px-6`)
  - Sections 2–9: `1400 - 48 = 1352px` (`max-w-[1400px] lg:px-6`)
  - Footer: `1440 - 64 = 1376px` (`max-w-[1440px] lg:px-[32px]`)
  This creates a 20px–24px step-in/step-out misalignment between the Hero, mid-page cards, and Footer.
- **Above-the-Fold Hero Framing (`page.tsx:43,71-72`):** Top padding `lg:pt-[80px]` + ~115px headline row + `mb-[58px]` + `88px` sticky Header places the top of the `lg:h-[867px]` hero video at ~`341px` (`38%` of a `900px` viewport). Because the Hero CTAs are anchored at `bottom-20` inside the `867px` frame (`~1128px` from top of page), **both Hero CTA buttons (`View Shop`, `View Projects`) sit completely below the `900px` fold on `1440 × 900` desktop!** *(Confirmed geometrically from CSS; verify visually in browser.)*
- **Hero Motion Wrapper (`page.tsx:71`):** Wrapping the above-the-fold hero video in `<ScrollScale from={0.94} rise={32}>` (`offset: ["start 95%", "start 35%"]`) can cause the hero frame to render slightly scaled down and shifted downward on initial load before scrolling.
- **Navigation (`Header.tsx:68-89, 125-163`):** Full 9-link desktop nav (`xl:flex`) + Cart + `"Get Started"` button (or `CustomerAvatar` when signed in). Clean fit at `1440px`.
- **Grids & Composition:** Metrics 5-col (`lg:grid-cols-5`), Buy Small 6/6 split, Products 3-col, Training 5/7 split, Projects accordion 5/7 split, Testimonials 3-col, Contact inputs 3-col (`md:grid-cols-3`), Footer 4/2/2/2/2 (12-col). Balanced column ratios overall.
- **Horizontal Overflow:** Root wrapper has `overflow-x-clip` (`page.tsx:40`), preventing horizontal scrollbar on desktop.

---

## 4. Tablet Audit (`1024 × 768`)

- **Header Crowding Risk (`Header.tsx:92-163`) — *Needs Visual Verification*:** At `1024px`, Tailwind `lg` activates the compact desktop nav (`hidden lg:flex xl:hidden`, 9 links at `text-xs px-2`) alongside the `58px` Logo, `44px` Cart, and `min-w-[136px]` `"Get Started"` CTA inside `976px` usable width (~`706px` left for 9 links). Verify there is no crowding or clipping at exact `1024px`.
- **Hero Height vs. Viewport (`page.tsx:72`):** At `1024 × 768`, `lg:h-[867px]` makes the hero media **99px taller than the entire `768px` viewport**, pushing the Hero CTAs well below the fold (`~1200px` down).
- **Product Showcase Cards (`HomeProductSection.tsx:104,122`):** `lg:grid-cols-3` activates at `1024px` inside `p-12` (`~880px` inner width → `~272px` per card) while the image well stays `sm:h-[320px]`, creating tall narrow cards. Category tabs switch to `lg:flex lg:flex-nowrap lg:overflow-x-auto`.
- **Buy Small & Training Split (`HomeBuySmallBanner.tsx:64`, `page.tsx:148`):** Both switch to 2-column `lg:grid-cols-12` at `1024px`. In `HomeBuySmallBanner`, the selected system name `max-w-[230px] truncate` (`line 234`) is tight inside a ~`430px` estimator card.
- **Footer (`Footer.tsx:17`):** Switches to 5 columns (`lg:grid-cols-12`: 4/2/2/2/2) at `1024px`, giving columns 2–5 only `~130px` each while headings have `whitespace-nowrap` (`lines 62, 104, 141, 183`) — `"Customer Support"` at `17px` bold + check icon is ~`170px` wide and **risks colliding with Column 5 (`Contact`) at `1024px`**! *(Confirmed mathematically from grid track width; verify visually.)*

---

## 5. Mobile Audit (`390 × 844`)

- **Header & Mobile Drawer (`Header.tsx:166-260`):** Unauthenticated visitors see Logo (`48px`), Cart (`40px`), and Hamburger (`40px`) — no User icon. `"Get Started"` is placed inside the slide-down drawer (`min-h-[50px]`, full width). **Observation:** Because `"Get Started"` is hidden inside the hamburger menu on mobile (`<1024px`), first-time mobile visitors have no immediately visible registration CTA in the top bar.
- **Hero Section (`page.tsx:45-111`):**
  - Headline scales to `24px`, description `13px` with `pl-7` indent (note comment on line 62 says *"hidden on smallest screens, shown from sm"*, but it is actually visible on mobile).
  - Hero video shrinks to `h-[260px]` with single `"View Shop"` CTA (`bottom-6`), while `"View Projects"` is hidden (`hidden sm:inline-flex`).
- **Impact Metrics (`AnimatedMetrics.tsx:57,85`):** `grid-cols-2` with 5th item (`+6k Trainees`) using `col-span-2` centers nicely at `390px`. *(Note: at `640px–1023px`, `sm:col-span-1` creates an asymmetric orphan cell.)*
- **Buy Small Estimator (`HomeBuySmallBanner.tsx:119,168,217`):** Stacks to 1 column cleanly; however, `Commercial`/`Residence` toggle buttons (`h-[38px]`) and `30%`/`40%`/`50%` deposit buttons (`py-2` → ~`32px` tall) are **below the 44px minimum touch target height**.
- **Product Showcase (`HomeProductSection.tsx:76-94`):** Category tabs render in a 3×2 grid (`grid-cols-3`, `min-h-[46px]` — good touch target size); product cards stack 1-col (`h-[280px]` image well).
- **Footer (`Footer.tsx:248-317`):** Stacks to 1-col cleanly, but social icon buttons (`w-9 h-9` = `36×36px`) are below 44px touch targets, and the bottom-right fixed `WhatsAppAiWidget` FAB (`bottom-[18px] right-[18px]`) may overlap Footer copyright/social controls when scrolled to the bottom.

---

## 6. Interaction Audit

| Interactive Element | Location | Expected Behaviour / Destination | Status & Confirmed Issues |
|---|---|---|---|
| **Primary Nav Links (9)** | `Header.tsx:14-24` | `/`, `/shop`, `/buy-small`, `/projects`, `/training`, `/blog`, `/about`, `/support`, `/contact` | All 9 map to valid routes. Active state highlighted (`bg-[#E8F3DA]/60 text-[#3F6B1A]`). |
| **Cart Button** | `Header.tsx:137-154, 178-195` | Navigates to `/cart`; live item count badge | Works via `useCart()`. Accessible `aria-label` updates with count. |
| **Get Started CTA / Avatar** | `Header.tsx:128-136, 157-163` | Guest → `/account?mode=register`; Signed-in → Avatar → `/account` | Works on load; **however**, signing in/out on `/account` does not call `refreshCustomer()`, so Header stays stale until full reload. |
| **Mobile Menu Drawer** | `Header.tsx:198-260` | Toggles drawer, closes on route change | Has `aria-expanded` & `aria-label`. No `Escape` key handler or focus trap when open. |
| **Hero CTAs** | `page.tsx:97-109` | `"View Shop"` → `/shop` (or custom banner `ctaUrl`); `"View Projects"` → `/projects` | Valid destinations; `"View Projects"` hidden on `<640px` and fails contrast on `#F2F7EC`. |
| **Buy Small Estimator** | `HomeBuySmallBanner.tsx:108-227` | Toggles Commercial/Residence, selects SHS product, switches 30/40/50% deposit, recalculates 52-week payment | Formula updates live; however, `"See Our Buy Small Works"` link (`/buy-small`) **does not pass `?product=&deposit=`**, discarding the user's configured estimate. |
| **Product Category Tabs** | `HomeProductSection.tsx:76-94` | Filters top 3 products across 6 categories | Works; shows empty state with `/shop` link if 0 matches. Lacks `aria-pressed` / `role="tablist"`. |
| **Product Cards & CTAs** | `HomeProductSection.tsx:120-171` | Image, title, and `"View Details"` (`ProductCardButton`) → `/shop/[slug]` | Valid destinations; `"Go to Pet-Feb Product - Shop"` → `/shop`. |
| **Training CTA** | `page.tsx:185-190` | `"Join Training"` → `/training` (or custom banner `ctaUrl`) | Valid destination. |
| **Project Accordion** | `HomeProjectAccordion.tsx:55-155` | Single-open accordion (default `"china"` expanded); `"More Details"` → `/projects/[slug]` | All 3 slugs (`solar-street-lighting`, `building-global-capacity`, `clean-energy-landscape`) exist in `PROJECTS_DATA`. Has `aria-expanded`; missing `aria-controls`. |
| **Contact Form** | `HomeContactForm.tsx:19-189` | Native HTML5 `required` on Full Name, Email, Phone, Message; submits form | **CRITICAL:** Submit only sets `submitted = true` in React state — **no backend API/DB/email call** and no disclaimer. |
| **Footer Links** | `Footer.tsx:48-317` | 15 internal links + `tel:` + `mailto:` + 5 social links | All internal routes exist, **but** `tel:` href is hardcoded (`Footer.tsx:214`), 3 links share generic `/support#faqs`, and `/privacy` & `/terms` are placeholder pages. |
| **WhatsApp AI FAB** | `WhatsAppAiWidget.tsx:72-274` | Opens non-modal preview dialog; Escape & outside-click close; direct `wa.me` CTA | Well-engineered keyboard/reduced-motion support. Direct CTA contrast is poor (`#25D366` + white text). |

---

## 7. Visual Design Consistency Audit

| Design Token / Standard | Established Rule | Confirmed Deviations on Homepage |
|---|---|---|
| **Primary Green (`#7BB042` / `#47701E`)** | `#7BB042` for accents/black-text controls; `#47701E` for white-text CTAs; `#3F6B1A` for green text on white | Off-token `#70A03C` used in Hero headline (`page.tsx:58`) and Metrics icons (`AnimatedMetrics.tsx:67`). `#7BB042` misused with white text on 4 components (`HomeBuySmallBanner`, `HomeProductSection`, `HomeProjectAccordion`, `HomeContactForm`). |
| **Secondary Amber (`#F5B82E`)** | Brand highlight panels & cart icon | Consistent across Hero dot, Buy Small band, Training band, Testimonials band, Cart button. |
| **Off-Palette Colours** | Stick to brand green, amber, black, white, greys | `AnimatedMetrics.tsx:87-97` uses `bg-emerald-700`, `bg-amber-600`, `bg-sky-600`, `bg-emerald-600` for trainee avatar circles. |
| **Typography (`Space Grotesk` / `Roboto`)** | Headings in `font-heading`, body in `font-sans` | Consistent font families; however, section `<h2>` sizes vary inconsistently: Partners (`font-extrabold text-2xl sm:text-3xl lg:text-4xl`), Metrics (`font-medium text-xl sm:text-[32px]`), Buy Small (`font-bold text-2xl sm:text-[34px]`), Products (`text-3xl sm:text-4xl`), Training (`text-[24px] sm:text-[36px]`), Projects/Testimonials/Contact (`text-2xl sm:text-3xl lg:text-4xl`). |
| **Glassmorphism / Blur** | Avoid unnecessary glassmorphism | `page.tsx:162` uses `bg-black/60 backdrop-blur-sm` on the Training photo badge. |
| **Card & Button Consistency** | Consistent CTA colours & radii | Mix of `bg-[#47701E]`, `bg-[#7BB042]`, `bg-black`, and `bg-[#F2F7EC]` across primary/secondary actions; `HomeContactForm` inputs use `border-gray-200` instead of `#8A8A8A`. |
| **Copy Quality** | Clear, professional Nigerian solar copy | 8 confirmed typos / awkward headings across Scenes 3–9. |

---

## 8. Accessibility Findings

1. **WCAG AA Contrast Failures (Confirmed):**
   - `bg-[#7BB042]` with `#FFFFFF` text (~**2.68:1**) on `HomeBuySmallBanner.tsx:121,170,219`, `HomeProductSection.tsx:86`, `HomeProjectAccordion.tsx:140`, `HomeContactForm.tsx:52`.
   - `text-[#7BB042]` on `bg-[#F2F7EC]` (~**2.55:1**) on Hero `"View Projects"` (`page.tsx:106`).
   - `text-[#70A03C]` on `#FFFFFF` (~**3.1:1**) on Hero `"Creating reality."` (`page.tsx:58` — passes large text 3:1 barely, off-token).
   - `bg-[#25D366]` with `#FFFFFF` text (~**1.96:1**) on `WhatsAppAiWidget.tsx:61`.
   - `text-gray-500` (`#6B7280`) on `bg-black` (~**4.1:1**) for `12px` card footers in Testimonials (`page.tsx:277,301,325`).
2. **Unassociated Form Labels (Confirmed):** All 8 `<label>` elements in `HomeContactForm.tsx:62-177` lack `htmlFor` and matching input `id` attributes, breaking screen-reader announcements and click-to-focus.
3. **Low-Contrast Input Borders (Confirmed):** `HomeContactForm.tsx:71,84,97,113,125,137,151,175` uses `border-gray-200` on `bg-gray-50/50` (fails WCAG 1.4.11 3:1 non-text contrast; design system specifies `#8A8A8A`).
4. **Missing ARIA Semantics (Confirmed):**
   - `HomeProductSection.tsx:76-94`: Category filter buttons lack `aria-pressed` (or `role="tablist"` / `role="tab"` / `aria-selected`).
   - `HomeBuySmallBanner.tsx:116-129, 165-178, 212-225`: Commercial/Residence and 30/40/50% toggle buttons lack `aria-pressed`.
   - `HomeProjectAccordion.tsx:74-95`: Accordion buttons have `aria-expanded` but lack `aria-controls` pointing to panel `id`s.
   - `Header.tsx:212-260`: Mobile drawer has no `Escape` key dismissal.
5. **Touch Targets `< 44px` on Mobile (Confirmed):** `HomeBuySmallBanner` toggles (`h-[38px]`) & deposit buttons (`py-2` ~32px), and `Footer` social icons (`w-9 h-9` = 36px).

---

## 9. Technical UI Findings

1. **Hero `<video>` Dead Source & Source Ordering (Confirmed — `src/app/(public)/page.tsx:88-90`):**
   - Filesystem check of `public/videos/` confirms:
     - `hero-video.mov` (3,800,749 bytes) — **EXISTS**
     - `HERO%20VIDEO.MOV` — **DOES NOT EXIST** (dead `<source>` on line 89; triggers 404 when browser falls through)
     - `hero-bg.mp4` (4,971,074 bytes) — **EXISTS**
     - `public/hero-poster.jpg` (47,685 bytes) — **EXISTS**
   - Listing `video/quicktime` (`.mov`) before `video/mp4` forces non-Safari browsers (Chrome/Firefox/Edge) to skip/fail the `.mov` sources before loading `hero-bg.mp4`. Putting `hero-bg.mp4` first and removing the missing `HERO%20VIDEO.MOV` eliminates the 404 and speeds up playback.
2. **Oversized Local Partner Logo (Confirmed):** `public/figma-assets/partner-mopower.png` is **580 KB** (`580,319` bytes), vs. 3.8–10.2 KB for the other 4 partner logos (`AnimatedPartners.tsx:18`).
3. **External `framerusercontent.com` Dependencies (Confirmed):** `HomeProjectAccordion.tsx:27,48` loads two `3906×1656` external PNGs from Framer CDN, and `HomeProductSection.tsx:112` uses a Framer URL as fallback image.
4. **Hardcoded Testimonials Ignore CMS (Confirmed):** `page.tsx:253-330` hardcodes 3 testimonials instead of fetching published records from Supabase (`testimonials` table managed at `/admin/testimonials`).
5. **Hardcoded `tel:` Link in Footer (Confirmed):** `Footer.tsx:214` hardcodes `href="tel:+2348135854054"` even though the visible text uses CMS `contactPhone`.
6. **Above-the-Fold `ScrollScale` Motion (Confirmed):** `page.tsx:71` wraps the hero video in `ScrollScale`, risking initial scale/opacity delay on LCP media.

---

## 10. Visual Evidence & Unverified Runtime Items

- **Screenshots:** None captured in this turn because Chrome DevTools MCP (`chrome_devtools`) and Playwright were not available in the environment.
- **Items Requiring Live Browser Verification (at `1440×900`, `1024×768`, `390×844` on `localhost:3000` and `https://www.petfeb.com`):**
  1. Exact above-the-fold Hero CTA visibility at `1440×900` and `1024×768`, and whether `home.hero` is currently using `<video>` or a custom published `BannerPicture` on live `petfeb.com`.
  2. Live console errors and network 404s (specifically whether `/videos/HERO%20VIDEO.MOV` fires a 404 in Chrome/Edge).
  3. Header 9-link compact bar fit at exact `1024×768` (`Header.tsx:92-122`) and Footer Column 4 `"Customer Support"` heading fit at `1024×768` (`Footer.tsx:141`).
  4. Actual `scrollWidth` vs `innerWidth` overflow check at all 3 viewports.
  5. Live `https://www.petfeb.com` parity vs local branch (e.g., whether live still renders the pre-Phase-2F `"Get a Quote"` header vs local `"Get Started"`).
  6. Mobile `WhatsAppAiWidget` FAB overlap over Footer copyright/social links at `390×844`.

---

## 11. Prioritized Recommendations

### Critical
| # | Section / Component | Viewport | What Is Wrong | Why It Matters | Recommended Improvement |
|---|---|---|---|---|---|
| C1 | Hero `<video>` (`page.tsx:88-90`) | All | Dead `<source src="/videos/HERO%20VIDEO.MOV">` (file missing) and `.mov` listed before `.mp4`. | Causes failed network request (404) and slower/broken video start in Chromium/Firefox. | Remove line 89 (`HERO%20VIDEO.MOV`) and place `/videos/hero-bg.mp4` (`video/mp4`) as the first `<source>`. |
| C2 | Contact Form (`HomeContactForm.tsx:19-22, 62-177`) | All | Client-only mock submit claims request was received; all 8 `<label>`s lack `htmlFor`/`id`. | Misleads real customers into thinking Pet-Feb received their enquiry; fails form accessibility. | Bind `htmlFor`/`id` on all 8 fields, mark required fields, and either wire to an approved enquiry handler or clearly state preview/redirect to `/contact`/WhatsApp (per product decision). |
| C3 | Primary Green Buttons & Hero Secondary CTA (`HomeBuySmallBanner`, `HomeProductSection`, `HomeProjectAccordion`, `HomeContactForm`, `page.tsx:106`) | All | White text on `#7BB042` (2.68:1) and `#7BB042` text on `#F2F7EC` (2.55:1) fail WCAG AA. | Legibility failure for low-vision users and glare-prone mobile screens. | Use `#47701E` with white text (or `#7BB042` with `#000000` text) and `#3F6B1A` text on `#F2F7EC` per `docs/design-system.md`. |
| C4 | Header Auth Sync (`Header.tsx` / `CustomerAccountClient.tsx`) | All | Header does not update after customer login/logout without manual refresh. | Breaks Phase 2F navigation requirement across homepage and public site. | Call `refreshCustomer()` from `CustomerSessionContext` on auth state changes *(coordinate during `/account` refinement)*. |

### High
| # | Section / Component | Viewport | What Is Wrong | Why It Matters | Recommended Improvement |
|---|---|---|---|---|---|
| H1 | Hero Framing (`page.tsx:43,71-72`) | Desktop `1440×900`, Tablet `1024×768` | `lg:h-[867px]` + `lg:pt-[80px]` pushes Hero CTAs below the fold; `ScrollScale` wraps above-the-fold LCP video. | Primary `"View Shop"` CTA is invisible on first paint on standard laptop/tablet screens. | Reduce desktop/tablet hero height (e.g., `md:h-[460px] lg:h-[540px] xl:h-[600px]`) and top padding so CTAs sit above the fold; remove `ScrollScale` from the hero frame. |
| H2 | Page Container Alignment (`page.tsx`, `Header.tsx`, `Footer.tsx`) | Desktop `1440×900` | Mixed `max-w-[1440px]` (`px-6` / `px-[32px]`) and `max-w-[1400px]` (`px-2 sm:px-4 lg:px-6`). | Visible jagged vertical edge alignment down the page. | Standardize outer container width and horizontal padding across Header, Hero, Scenes 2–9, and Footer. |
| H3 | Footer 5-Column Tablet Grid & Hardcoded `tel:` (`Footer.tsx:17,141,214`) | Tablet `1024×768`, All | `lg:grid-cols-12` squeezes 4 narrow columns (`whitespace-nowrap` headings) at `1024px`; `tel:` href ignores CMS `contactPhone`. | Risk of heading overlap at `1024px`; mismatched phone link if CMS phone updates. | Switch 5-col layout to `xl:grid-cols-12` (using 2–3 cols at `lg`) and derive `tel:` href from `contactPhone`. |
| H4 | Copy & Grammar Errors (`page.tsx`, `HomeBuySmallBanner`, `HomeProductSection`, `AnimatedMetrics`) | All | 8 confirmed typos/awkward headings (`Weather`, `See Our Buy Small Works`, `All Product`, `Min, Order : 1unit`, `Some interesting Fact About Us`, `Project`, `Client Says`, `Stay in touch with Us Contact Information`). | Undermines brand credibility ("Power you can trust"). | Correct all 8 copy strings cleanly in one pass. |
| H5 | Buy Small Estimator Handoff (`HomeBuySmallBanner.tsx:83-89`) | All | CTA links to `/buy-small` without passing the user's selected `?product=` and `&deposit=`. | Forces users to re-configure their estimate on `/buy-small`. | Append `?product=${validatedProduct.slug}&deposit=${depositPct}` when a product is selected. |
| H6 | Contact Input Contrast (`HomeContactForm.tsx:71-175`) | All | `border-gray-200` on `bg-gray-50/50` fails 3:1 UI border contrast. | Form fields blend into the white card. | Use `border-[#8A8A8A]` (matching `docs/design-system.md` and `/account`). |
| H7 | Mobile Touch Targets (`HomeBuySmallBanner`, `Footer`) | Mobile `390×844` | Estimator buttons (`32–38px`) and Footer social icons (`36px`) are below `44×44px`. | Increases mis-taps on touchscreens. | Bump interactive controls to `min-h-[44px]` / `w-11 h-11`. |
| H8 | WhatsApp Direct CTA Contrast (`WhatsAppAiWidget.tsx:61`) | All | White text on `#25D366` (1.96:1 contrast). | Poor readability inside the chat preview. | Darken button fill to `#075E54` or `#128C7E` (or use dark text). |
| H9 | Mobile `"Get Started"` Visibility (`Header.tsx:166-207`) | Mobile `390×844` | Unauthenticated registration CTA is hidden inside the mobile hamburger drawer. | Reduces mobile conversion visibility vs desktop. | Consider adding a compact `"Get Started"` button or keeping drawer-only (confirm UX preference). |

### Medium
| # | Section / Component | Viewport | What Is Wrong | Why It Matters | Recommended Improvement |
|---|---|---|---|---|---|
| M1 | Testimonials Data Source (`page.tsx:253-330`) | All | Hardcoded 3 cards instead of querying Supabase `testimonials`; `text-gray-500` on `bg-black` (4.1:1). | Admin updates at `/admin/testimonials` never appear on the homepage; borderline footer contrast. | Fetch published testimonials with fallback to the 3 defaults; lighten card footer text to `text-gray-400`. |
| M2 | Section Heading Scale & Off-Token Colours (`page.tsx`, `AnimatedMetrics.tsx`) | All | Inconsistent `<h2>` sizes/weights across sections; off-token `#70A03C` and Tailwind emerald/sky/amber avatar circles. | Visual rhythm feels slightly uneven. | Normalize section `<h2>` scale (`text-2xl sm:text-3xl lg:text-4xl font-bold`), replace `#70A03C` with `#3F6B1A`/`#7BB042`, and align trainee circles to brand palette. |
| M3 | ARIA & Keyboard Polish (`HomeProductSection`, `HomeBuySmallBanner`, `HomeProjectAccordion`, `Header`) | All | Missing `aria-pressed` on filter/toggle buttons, `aria-controls` on accordion, `Escape` close on mobile drawer. | Degraded keyboard & screen-reader experience. | Add standard ARIA attributes and `Escape` handler to mobile menu. |
| M4 | Asset Weight & External CDN (`AnimatedPartners`, `HomeProjectAccordion`, `HomeProductSection`) | All | `partner-mopower.png` is 580 KB; 3 external `framerusercontent.com` images (two `3906×1656` PNGs). | Hurts mobile LCP/bandwidth; external CDN dependency risk. | Compress `partner-mopower.png` to WebP/PNG (<25 KB) and host project images locally/in Supabase media. |
| M5 | Metrics Grid Orphan Cell (`AnimatedMetrics.tsx:85`) | Tablet `640–1023px` | `col-span-2 sm:col-span-1` inside 2-col grid leaves 5th metric orphaned on the left. | Asymmetric balance on portrait tablets. | Change to `col-span-2 lg:col-span-1` so it spans cleanly across both columns until the 5-col desktop row. |

### Low
| # | Section / Component | Viewport | What Is Wrong | Why It Matters | Recommended Improvement |
|---|---|---|---|---|---|
| L1 | Training Badge Blur (`page.tsx:162`) | All | Uses `backdrop-blur-sm` glassmorphism effect. | Minor deviation from flat/clean design-system guideline. | Use solid `bg-black/80` without blur. |
| L2 | Contact Form Placeholders & US `"Zip"` Field (`HomeContactForm.tsx:70-137`) | All | Trailing colons in placeholders (`"Enter Full Name:"`) and US-centric `"Zip"` label. | Minor localisation & copy polish. | Remove trailing colons; rename `"Zip"` to `"State / Postal Code"` (optional). |
| L3 | Partner Logo Height Variance (`AnimatedPartners.tsx:10-30`) | All | 3 different height classes (`h-8`, `h-10`, `h-12`) across 5 logos. | Slightly uneven optical weight. | Standardize inside uniform-height logo containers. |
| L4 | Footer Legal Placeholders & Duplicate `#faqs` Links (`Footer.tsx:152,172,233-244`) | All | `/privacy` & `/terms` are placeholders; 3 links share `/support#faqs`. | Tracked for their respective page-refinement phases. | Address during Support & Legal page phases. |
