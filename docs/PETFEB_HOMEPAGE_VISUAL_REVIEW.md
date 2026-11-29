# Pet-Feb Homepage (`/`) — Visual Evidence & Design System Review

**Date:** 29 November 2026  
**Mode:** Strictly Read-Only Visual Review (no code, styles, assets, backend, or Git changes made)  
**References:** `docs/PETFEB_HOMEPAGE_UI_QA.md`, `docs/PETFEB_HOMEPAGE_UI_AUDIT.md`, `docs/design-system.md`, and user-supplied desktop screenshot (`localhost:3000` — Header, Product Showcase, WhatsApp FAB).  
**Permanent Rule:** Improve appearance, preserve behaviour. Do not change backend logic, routes, destinations, event handlers, form submission, or customer journeys.

---

## 1. Visual Evidence Status

| Viewport / Section | Status | Evidence Basis |
|---|---|---|
| **Desktop (`localhost:3000`) — Header, Product Showcase, Floating WhatsApp FAB** | **Visually Verified** | User-supplied screenshot (`media_1795944059386_cb78068a.png`) |
| **Desktop (`1440 × 900`) — Hero, Partners, Metrics, Buy Small, Training, Projects, Testimonials, Contact, Footer** | **Not Visually Captured** | Automated browser tools (`chrome_devtools` MCP & Playwright) are unavailable in this session |
| **Tablet (`1024 × 768`) — All Sections** | **Not Visually Captured** | Automated browser tools unavailable |
| **Mobile (`390 × 844`) — All Sections** | **Not Visually Captured** | Automated browser tools unavailable |

> **Transparency Note:** No screenshots were fabricated. All findings below explicitly distinguish **`[Verified in Screenshot + Code]`** from **`[Unverified — Needs Live Screenshot]`**.

---

## 2. Screenshot Baseline Review (`localhost:3000` — Header, Products & WhatsApp FAB)

### What Looks Good (`[Verified in Screenshot]`)
- **Header (`Header.tsx`):** Clean alignment, balanced 9-link navigation (`Home` highlighted in `#E8F3DA` with `#3F6B1A` text), crisp yellow Cart FAB (`#F5B82E`), dark green `"Get Started"` button (`#47701E`), and **no user/profile icon** for unauthenticated visitors.
- **Section Container:** Strong contrast between the white page canvas, rounded black Products container, and 3-column white product cards.
- **Copy:** `"All Products"` and `"Min. Order: 1 unit"` updates are live and clean.

### Visual Defects Confirmed in Screenshot (`[Verified in Screenshot + Code]`)

1. **CRITICAL — Active `"All Products"` Category Button Renders Dark Green Fill with Black Text (Unreadable):**
   - *Visual Evidence:* `"All Products"` displays **dark forest green (`#47701E`) background with black text** — very low contrast (~3.1:1) and visually muddy.
   - *Root Cause (`src/app/globals.css:247-265`):* The global `.btn-slide` CSS rule targets `button[class*="rounded"][class*="bg-[#7BB042]"]` and sets `--btn-slide-base-bg: #47701e` on `::before`, overriding the `#7BB042` fill while leaving `text-black` in place.
   - *Shared Impact:* Affects **both** `HomeProductSection.tsx:87` (Homepage) and `HomeBuySmallBanner.tsx:122,172,223` (Homepage + `/shop`).

2. **HIGH — Product Images Are Pillar-Boxed Inside Grey Wells & Stock Badge Straddles the Image Edge:**
   - *Visual Evidence:* All 3 product photos (`Battery`, `Solar Battery`, `3kVA Home Solar Kit`) are portrait/square full-bleed showroom photos inside a wide `h-[320px]` `#F4F6F3` box with `object-contain`, producing wide grey sidebars on the left and right. Because `PublicStockBadge` (`In Stock`) is anchored to `top-3 right-3` of the outer grey box, it floats awkwardly across the vertical seam between the photo and the grey margin.
   - *Cause (`HomeProductSection.tsx:120-139` & `ShopCatalog.tsx:419-439`):* Tall `320px`/`360px` container with `p-2` and `object-contain` around non-transparent full-background studio photos.

3. **HIGH — Product Card `"View Details"` CTA Overpowers Card Content & Sits Tight Against Bottom Edge:**
   - *Visual Evidence:* The full-width `"View Details"` button (~`48px` tall, `py-3.5`) visually dominates the modest `20px` title and `20px` price above it, and sits very close to the bottom of the card.

4. **MEDIUM — Flat Typography Hierarchy Between Product Title and Price & Unanchored CTA Alignment:**
   - *Visual Evidence:* `"Battery"` (`text-xl font-bold` = `20px`) and `"₦40,000"` (`text-xl font-bold` = `20px`) share the exact same size and weight, weakening scan hierarchy. Additionally, `HomeProductSection.tsx:145` has no `line-clamp-2` or fixed title height, so a 2-line product name will push its card's price and `"View Details"` button out of horizontal alignment with 1-line neighbours.

5. **MEDIUM — `"In Stock"` Badge Is Visually Tiny Relative to the Card Frame:**
   - *Visual Evidence:* At `px-2.5 py-0.5 text-[11px]` (~`20px` tall), the pill looks slightly cramped and loses prominence against the large photo frame.

6. **MEDIUM — Floating WhatsApp FAB Overlaps Bottom-Right of the 3rd Product Card (and Dev Badge):**
   - *Visual Evidence:* The floating `WhatsAppAiWidget` sits at `bottom-6 right-6`, overlapping the bottom-right corner of the 3rd card's `"View Details"` area while scrolling (and colliding with the Next.js dev indicator in local dev).

7. **MEDIUM — Products Section Description Typography & Spacing:**
   - *Visual Evidence:* The `"Products"` intro paragraph appears thin/lightly serif-like at `16px` `text-gray-300` on black (`[Requires DevTools Computed-Font Check]` to confirm `Roboto` vs fallback rendering) and spans 3 lines with slightly generous gap above the filter row (`space-y-6`).

---

## 3. Final Proposed Design System Specification (Exact Values)

All measurements below are **exact values** (no ranges) designed for site-wide consistency across Pet-Feb. They remain **proposals awaiting your approval** — zero code has been changed.

### 3.1 Brand Colour Usage (Exact Tokens)
| Role | Hex | Text / Icon Colour | Contrast | Approved Usage |
|---|---|---|---|---|
| **Primary CTA** | `#47701E` | `#FFFFFF` | 5.80:1 (AA) | Primary buttons, form submits, card CTAs (`Hover: #3B5E18`, `Active: #2F5212`) |
| **Brand Accent / Active Pill** | `#7BB042` | `#000000` | 8.53:1 (AAA) | Active dark-surface filter tabs/toggles (with `.no-btn-slide`), decorative dots, accents |
| **Text-on-White Green** | `#3F6B1A` | on `#FFFFFF` / `#F2F7EC` | 6.31:1 / 5.70:1 | Green text, links, outlines, icons on light backgrounds |
| **Secondary Amber** | `#F5B82E` | `#000000` | 11.4:1 (AAA) | Cart FAB, highlight feature bands (`Hover: #E6A71A`, `Text-on-white: #8A5A00`) |
| **Dark Surface / Dark CTA** | `#000000` | `#FFFFFF` | 21.0:1 (AAA) | Dark showcase containers, primary CTAs placed on `#F5B82E` amber bands |
| **Neutral Text** | `#111827` / `#333333` / `#5C5C5C` | on `#FFFFFF` | 17.7 / 12.6 / 6.7:1 | Headings / Body / Secondary meta & captions |
| **Borders** | `#8A8A8A` (inputs) / `#D9D9D9` (cards) | on `#FFFFFF` | 3.45:1 (AA UI) | Form controls / Card & divider edges |
| **Destructive** | `#B3261E` | `#FFFFFF` | 5.88:1 (AA) | Destructive actions (`Hover: #961F18`) |

### 3.2 Button System (Exact Measurements)

#### Button Sizes (Exact)
| Size Token | Height | Horizontal Padding | Vertical Padding | Font Size | Font Weight | Radius | Icon Size | Icon-to-Text Gap | Where Used |
|---|---|---|---|---|---|---|---|---|---|
| **`lg` (Large)** | `52px` (`h-[52px]`) | `24px` (`px-6`) | `0` (flex-centered) | `16px` (`text-base`) | `700` (`font-bold`) | `12px` (`rounded-[12px]`) | `20px` (`w-5 h-5`) | `8px` (`gap-2`) | Hero CTAs, Checkout/Contact main submit, major dark-on-amber CTAs |
| **`md` (Medium)** | `44px` (`h-[44px]`) | `20px` (`px-5`) | `0` | `14px` (`text-sm`) | `700` (`font-bold`) | `12px` (`rounded-[12px]`) | `16px` (`w-4 h-4`) | `8px` (`gap-2`) | Header `"Get Started"`, Footer `"Contact Our Team"`, `"More Details"`, modal actions |
| **`sm` (Small)** | `40px` desktop / `44px` mobile (`h-[44px] sm:h-[40px]`) | `16px` (`px-4`) | `0` | `14px` (`text-sm`) | `600` (`font-semibold`) | `10px` (`rounded-[10px]`) | `16px` (`w-4 h-4`) | `6px` (`gap-1.5`) | Product card `"View Details"`, category filter pills, Buy Small estimator toggles |
| **`xs` (Extra Small)** | `32px` (`h-[32px]`) *(desktop admin only)* | `12px` (`px-3`) | `0` | `12px` (`text-xs`) | `600` (`font-semibold`) | `8px` (`rounded-[8px]`) | `14px` (`w-3.5 h-3.5`) | `6px` (`gap-1.5`) | Dense desktop admin table row actions only (never on public mobile) |
| **`icon` (Icon-Only)** | `44px × 44px` (`w-11 h-11`) | `0` | `0` | N/A | N/A | `9999px` (`rounded-full`) or `10px` | `20px` (`w-5 h-5`) | N/A | Cart FAB, mobile menu toggle, social icons, password eye, modal close |

#### Button Variants (Exact)
- **Primary:** `bg-[#47701E] text-white border-[1.5px] border-[#47701E] hover:bg-[#3B5E18]`
- **Secondary (Amber):** `bg-[#F5B82E] text-black border-0 hover:bg-[#E6A71A]`
- **Dark (on Amber/Light):** `bg-black text-white border-[1.5px] border-black hover:bg-[#1B1C1C]`
- **Outline:** `bg-white text-[#1F3A0B] border-[1.5px] border-[#3F6B1A] hover:bg-[#F4F9EC]` (on dark surface: `bg-transparent text-white border-[1.5px] border-white/40 hover:bg-white/10`)
- **Tertiary / Text:** `bg-transparent text-[#3F6B1A] hover:underline` (on dark surface: `text-white hover:text-[#7BB042]`)
- **Destructive:** `bg-[#B3261E] text-white border-[1.5px] border-[#B3261E] hover:bg-[#961F18]`
- **Filter / Toggle Active Pill (Dark Surface):** `bg-[#7BB042] text-black font-bold no-btn-slide` (Inactive: `bg-white text-[#1B1C1C] font-medium hover:bg-[#F2F2F2] no-btn-slide`)

### 3.3 Product Action Buttons & Stock Status Badges (Strictly Separated)

#### Stock Status Badges (`PublicStockBadge.tsx` — Status Indicator, NOT a Button)
| Context | Height | Padding | Font | Icon Size | Icon Gap | Radius | Placement |
|---|---|---|---|---|---|---|---|
| **Product Card (`sm`)** | `24px` (`h-6`) | `px-2.5` (`10px`) | `12px Space Grotesk 600` (`text-xs font-semibold`) | `14px` (`w-3.5 h-3.5`) | `6px` (`gap-1.5`) | `9999px` (`rounded-full`) | `top-3 right-3` (`12px` inset) inside image frame |
| **Product Detail / Cart (`md`)** | `28px` (`h-7`) | `px-3` (`12px`) | `12px Space Grotesk 700` (`text-xs font-bold`) | `14px` (`w-3.5 h-3.5`) | `6px` (`gap-1.5`) | `9999px` (`rounded-full`) | Inline beside product title / stock row |

- **In Stock:** `bg-[#E8F3DA] text-[#1F3A0B] border border-[#C3E49E]` + `CheckCircle2` (`#3F6B1A`)
- **Few Left:** `bg-[#FDF0CC] text-[#8A5A00] border border-[#F5B82E]` + `AlertTriangle` (`#8A5A00`)
- **Out of Stock:** `bg-[#FCE8E6] text-[#B3261E] border border-[#F8B4B4]` + `XCircle` (`#B3261E`)

#### Product Card Frame & Internal Spacing (Exact)
| Element | Desktop (`1440px`) | Tablet (`1024px`) | Mobile (`390px`) |
|---|---|---|---|
| **Card Padding** | `20px` (`p-5`) | `20px` (`p-5`) | `16px` (`p-4`) |
| **Card Radius** | `20px` (`rounded-[20px]`) | `20px` (`rounded-[20px]`) | `20px` (`rounded-[20px]`) |
| **Image Frame** | `aspect-[4/3]` (`h-[250px]` max), `rounded-[14px]`, `p-0`, `object-cover object-center` *(or `p-3 object-contain` ONLY if transparent cutouts exist — confirm first)* | `aspect-[4/3]` (`h-[210px]`), `rounded-[14px]` | `aspect-[4/3]` (`h-[220px]`), `rounded-[14px]` |
| **Image → Content Gap** | `16px` (`mt-4`) | `16px` (`mt-4`) | `12px` (`mt-3`) |
| **Product Title (`<h3>`)** | `18px Space Grotesk 600`, `leading-[1.3]`, `line-clamp-2`, `min-h-[46px]` | `17px Space Grotesk 600`, `leading-[1.3]`, `line-clamp-2`, `min-h-[44px]` | `17px Space Grotesk 600`, `leading-[1.3]`, `line-clamp-2` |
| **Title → Price Gap** | `8px` (`mt-2`) | `8px` (`mt-2`) | `6px` (`mt-1.5`) |
| **Price** | `22px Space Grotesk 700 tabular-nums`, `leading-[1.15]`, `#111827` | `20px Space Grotesk 700 tabular-nums` | `20px Space Grotesk 700 tabular-nums` |
| **Price → Min. Order Gap** | `4px` (`mt-1`), `12px Roboto 400`, `#5C5C5C` | `4px` (`mt-1`), `12px` | `4px` (`mt-1`), `12px` |
| **Meta → CTA Gap** | `16px` (`mt-4`) | `16px` (`mt-4`) | `14px` (`mt-3.5`) |
| **Card Action (`View Details`)** | `ProductCardButton` **`sm`** (`h-[40px] px-4 text-sm font-semibold rounded-[10px] w-full`) | `h-[40px] px-4 text-sm font-semibold rounded-[10px] w-full` | `h-[44px] px-4 text-sm font-semibold rounded-[10px] w-full` |

### 3.4 Spacing, Typography, Forms & Icons (Exact Values)
| Category | Desktop (`1440px`) | Tablet (`1024px`) | Mobile (`390px`) |
|---|---|---|---|
| **Page Container & Gutter** | `max-w-[1440px]`, `24px` (`px-6`) | `max-w-[1440px]`, `24px` (`px-6`) | `100%`, `16px` (`px-4`) |
| **Section-to-Section Gap** | `48px` (`pt-12`) | `40px` (`pt-10`) | `32px` (`pt-8`) |
| **Showcase Container Padding** | `48px` (`p-12`), `rounded-[32px]` | `32px` (`p-8`), `rounded-[28px]` | `16px` (`p-4`), `rounded-[24px]` |
| **Heading → Subtitle Gap** | `12px` (`space-y-3`) | `12px` (`space-y-3`) | `8px` (`space-y-2`) |
| **Subtitle → Content / Filter Gap** | `24px` (`space-y-6`) | `20px` (`space-y-5`) | `16px` (`space-y-4`) |
| **Button-to-Button Gap** | `12px` (`gap-3`) for pills / `16px` (`gap-4`) for CTAs | `10px` (`gap-2.5`) pills / `12px` CTAs | `8px` (`gap-2`) pills / `12px` CTAs |
| **Card Grid Gap** | `24px` (`gap-6`) | `20px` (`gap-5`) | `16px` (`gap-4`) |
| **Hero `<h1>`** | `48px Space Grotesk 700`, `leading-[1.15]` | `38px Space Grotesk 700`, `leading-[1.15]` | `28px Space Grotesk 700`, `leading-[1.2]` |
| **Section `<h2>`** | `36px Space Grotesk 700`, `leading-[1.2]` | `30px Space Grotesk 700`, `leading-[1.2]` | `24px Space Grotesk 700`, `leading-[1.25]` |
| **Body Copy** | `16px Roboto 400`, `leading-[1.6]` | `15px Roboto 400`, `leading-[1.6]` | `14px Roboto 400`, `leading-[1.55]` |
| **Form Input / Select Height** | `48px` (`h-[48px]`), `px-4`, `rounded-[10px]`, `border-[#8A8A8A]` | `48px` (`h-[48px]`) | `48px` (`h-[48px]`), `16px` font (prevents iOS zoom) |
| **Form Label → Input / Input → Input** | `8px` (`space-y-2`) / `20px` (`gap-5`) | `8px` / `16px` (`gap-4`) | `6px` (`space-y-1.5`) / `16px` (`gap-4`) |
| **Icon Sizes & Gaps** | Inline `16px` (`gap-2`), Button `16px–20px` (`gap-2`), Nav/Card `20px` | Same | Same |

---

## 4. Prioritized Visual Findings Register

| ID | Element & Component | Current Appearance | Identified Problem | Proposed Visual Change | Exact Measurement | Affected Routes / Shared | Priority | Change Type |
|---|---|---|---|---|---|---|---|---|
| **VR-1** | Active category & estimator pills (`HomeProductSection.tsx:87`, `HomeBuySmallBanner.tsx:122,172,223`, `globals.css:254`) | Dark green `#47701E` background with black text **`[Verified in Screenshot]`** | `globals.css` `.btn-slide` overrides `bg-[#7BB042]` with `#47701E` via `::before`, causing unreadable dark-green + black text (~3.1:1). | Add `.no-btn-slide` to active `#7BB042` + `text-black` filter/estimator pills so `#7BB042` renders cleanly (8.53:1 contrast) without slide override. | `h-[40px]` desktop / `h-[44px]` mobile, `px-4`, `rounded-[10px]`, `bg-[#7BB042] text-black` | `/`, `/shop` (`HomeBuySmallBanner`) | **Critical** | Purely Visual |
| **VR-2** | Product card image frames & stock badge placement (`HomeProductSection.tsx:120-139`, `ShopCatalog.tsx:419-439`) | Portrait/square full-bleed photos pillar-boxed inside wide `h-[320px]` grey `#F4F6F3` well; `In Stock` badge straddles the photo edge **`[Verified in Screenshot]`** | Grey sidebars look unfinished and badge crosses the photo/grey seam. | Switch image container to `aspect-[4/3]` (`max-h-[250px]`), `p-0`, `rounded-[14px]`, `object-cover object-center` *(confirm all product images are full-bleed photos, not transparent PNG cutouts)*. | `aspect-[4/3]`, `p-0`, `rounded-[14px]`, badge at `top-3 right-3` (`12px` inset) | `/`, `/shop` | **High** | Purely Visual |
| **VR-3** | Product card CTA button (`HomeProductSection.tsx:163-171`, `ShopCatalog.tsx:472-478`) | Full-width `~48px` (`py-3.5`) dark green `"View Details"` button **`[Verified in Screenshot]`** | Visually overpowers the product title and price; inconsistent height vs `sm` card action role. | Standardize `"View Details"` to `sm` card action dimensions (`h-[40px]` desktop / `h-[44px]` mobile, `rounded-[10px]`, `text-sm font-semibold`). | `h-[40px]` desktop / `h-[44px]` mobile, `px-4`, `rounded-[10px]`, `text-[14px]` | `/`, `/shop` | **High** | Purely Visual |
| **VR-4** | Product card title, price & CTA alignment (`HomeProductSection.tsx:143-172`) | Title (`20px bold`) and Price (`20px bold`) have equal visual weight; no `min-h` on title **`[Verified in Screenshot]`** | Weak title-vs-price hierarchy; 2-line titles misalign CTA buttons across cards. | Set title to `18px font-semibold leading-[1.3] line-clamp-2 min-h-[46px]`, price to `22px font-bold tabular-nums`, meta to `12px text-[#5C5C5C]`, uniform `p-5` card padding. | Card `p-5` (`p-4` mobile), title `18px`/`min-h-[46px]`, price `22px`, meta `12px`, gaps `16px`/`8px`/`4px`/`16px` | `/` (extend to `/shop` in Phase 2) | **Medium** | Purely Visual |
| **VR-5** | Stock status badge sizing (`PublicStockBadge.tsx:60-74`) | `px-2.5 py-0.5 text-[11px]` (`~20px` tall) **`[Verified in Screenshot]`** | Slightly cramped/small on product cards. | Standardize `sm` badge to `h-6` (`24px`), `px-2.5`, `text-xs` (`12px`), `14px` icon, `gap-1.5`, with `shadow-sm`. | `h-6` (`24px`) `sm`, `h-7` (`28px`) `md`, `rounded-full` | All public pages using `PublicStockBadge` (`/`, `/shop`, `/shop/[slug]`, `/cart`, `/checkout`) | **Medium** | Purely Visual |
| **VR-6** | Floating WhatsApp FAB corner overlap (`WhatsAppAiWidget.tsx:145`) | Fixed `bottom-6 right-6` overlaps bottom-right of 3rd product card during scroll **`[Verified in Screenshot]`** | Partially obscures right edge of card content/CTA when scrolling past right-aligned elements. | Keep FAB anchored bottom-right (`bottom-5 right-5`), slightly refine FAB diameter (`w-14 h-14` = `56px`) and ensure consistent page bottom padding (`pb-24`) so it never covers Footer controls at scroll end. | `56px × 56px`, `bottom-5 right-5`, footer clearance `pb-24` on mobile | All 20 `(public)` pages | **Low** | Purely Visual |
| **VR-7** | Products description font rendering (`HomeProductSection.tsx:58`) | Paragraph visually appears thin/serif-like in screenshot **`[Unverified — Needs DevTools Computed-Font Check]`** | Possible computed font-family fallback on `<p>` without explicit `font-sans`. | Inspect computed `font-family` in Chrome DevTools; if falling back, add explicit `font-sans` or fix `@theme inline` `--font-body` resolution. | `16px Roboto 400`, `leading-[1.6]` | All `(public)` pages (if root CSS) | **Medium** | Purely Visual *(Verify First)* |
| **VR-8** | Uncaptured homepage sections (Hero, Partners, Metrics, Buy Small, Training, Projects, Testimonials, Contact, Footer) across `1440×900`, `1024×768`, `390×844` | Not yet visually photographed **`[Unverified — Needs Live Screenshots]`** | Cannot confirm live hero fold line, `1024px` Header/Footer fit, or `390px` mobile spacing without browser screenshots. | Capture remaining screenshots (Hero, Buy Small, Projects/Testimonials, Contact/Footer) at `1440×900`, `1024×768`, `390×844` once Chrome DevTools is connected or supplied by user. | N/A | `/` | **High** | Verification Only |

---

## 5. Before / After Visual Comparison Plan

No screenshots are fabricated here. Once you approve the exact tokens in **Section 3** and the visual fixes **VR-1 through VR-7**, we will:
1. Capture/reference the **Before** baseline (starting with `media_1795944059386_cb78068a.png` + any additional screenshots you supply or capture via Chrome DevTools).
2. Implement **only** the approved purely visual changes (zero backend/behaviour changes).
3. Present a side-by-side **Before vs. After** verification table & screenshot comparison across `1440×900`, `1024×768`, and `390×844`.
