# Pet-Feb Homepage (`/`) — Phase 1B UI Refinement Implementation Plan

**Date:** 29 November 2026  
**Source Audits:** `docs/PETFEB_FRONTEND_ROUTE_AND_UI_INVENTORY.md`, `docs/PETFEB_HOMEPAGE_UI_AUDIT.md`  
**Status:** Proposal only — awaiting explicit user approval before any code is modified  
**Constraint:** Strictly Frontend UI Refinement Only. Preserve all click behaviour, routes, links, form fields/validation/submission logic, state management, authentication, APIs, server actions, database queries, calculations, and `.env` configuration.

---

## Scope & Shared-Component Impact Notice

All proposed changes in **Part 1** are purely visual, typographic, spacing, contrast, copy, or ARIA-annotation refinements. Zero backend files, API routes, server actions, database queries, or calculations are touched.

**Shared-component awareness (important for approval):**
- **Homepage-only files (5):** `src/app/(public)/page.tsx`, `src/components/public/AnimatedPartners.tsx`, `src/components/public/AnimatedMetrics.tsx`, `src/components/public/HomeProductSection.tsx`, `src/components/public/HomeProjectAccordion.tsx`, `src/components/public/HomeContactForm.tsx` *(6 files total — used exclusively by `/`)*.
- **Shared public components appearing on `/` (4):**
  - `src/components/public/HomeBuySmallBanner.tsx` (also rendered on `/shop`)
  - `src/components/public/Header.tsx` (rendered on all 20 `(public)` pages via `(public)/layout.tsx`)
  - `src/components/public/Footer.tsx` (rendered on all 20 `(public)` pages via `(public)/layout.tsx`)
  - `src/components/public/WhatsAppAiWidget.tsx` (rendered on all 20 `(public)` pages via `(public)/layout.tsx`)

If you prefer **strictly homepage-only files first** and want `Footer.tsx`, `Header.tsx`, `WhatsAppAiWidget.tsx`, or `HomeBuySmallBanner.tsx` scoped separately, each change below is isolated so you can approve or defer individual items cleanly.

---

## Part 1: Proposed Visual-Only Refinements (Safe Within Frontend-Only Restriction)

### Change P1 — Hero Layout, Height, Above-the-Fold CTA Positioning & Motion Polish
- **Audit Reference:** `H1`, `C3` (Hero secondary CTA), `M2` (off-token `#70A03C`)
- **Component / File:** `src/app/(public)/page.tsx` (lines 42–114) *(Homepage-only)*
- **Proposed Visual Change:**
  1. Tighten hero top spacing (`pt-4 sm:pt-8 lg:pt-12` instead of `lg:pt-[80px]`) and headline bottom margin (`mb-5 sm:mb-8 lg:mb-10` instead of `sm:mb-[58px]`).
  2. Adjust hero media container height from `h-[260px] sm:h-[600px] lg:h-[867px]` to `h-[280px] sm:h-[440px] lg:h-[520px] xl:h-[580px]` and adjust CTA bottom offset to `bottom-5 sm:bottom-8 lg:bottom-10` so both Hero CTAs sit above the fold on `1440×900` and `1024×768`.
  3. Remove the `<ScrollScale from={0.94} rise={32}>` wrapper around the above-the-fold hero media frame (keep the container styling intact) so the hero renders at full scale/opacity immediately on first paint.
  4. Replace off-token `text-[#70A03C]` on `"Creating reality."` (`line 58`) with design-system token `text-[#3F6B1A]` (6.31:1 contrast on white).
  5. Update `"View Projects"` button text colour (`line 106`) from `text-[#7BB042]` (2.55:1 fail on `#F2F7EC`) to `text-[#3F6B1A]` (5.7:1 pass on `#F2F7EC`).
- **Expected Desktop (`1440×900`) Result:** Headline, supporting copy, full-width hero media, and both `"View Shop"` and `"View Projects"` CTAs are cleanly visible above the fold with zero initial scale-down flicker.
- **Expected Tablet (`1024×768`) Result:** Hero media (`520px`) fits comfortably within the viewport without overflowing past `768px`; both CTAs remain accessible with minimal or no scroll.
- **Expected Mobile (`390×844`) Result:** Compact `280px` hero with crisp `"View Shop"` CTA and unchanged responsive hiding of `"View Projects"` (`hidden sm:inline-flex`).
- **Existing Interactions That Must Remain Unchanged:** `<BannerPicture>` vs `<video>` conditional rendering (`heroBanner.isCustomPublished`), all existing `<video>` `<source>` tags (untouched in Part 1 pending video investigation), `"View Shop"` `BannerActionLink` (`heroBanner.ctaUrl || "/shop"`), and `"View Projects"` `<Link href="/projects">`.
- **Files Expected to Change:** `src/app/(public)/page.tsx`
- **Risk Level:** Low

---

### Change P2 — Unified Outer Container Widths & Horizontal Spacing
- **Audit Reference:** `H2`
- **Components / Files:**
  - `src/app/(public)/page.tsx` (lines 43, 128, 137, 146, 200, 237, 338)
  - `src/components/public/AnimatedPartners.tsx` (line 36)
  - `src/components/public/AnimatedMetrics.tsx` (line 43)
  - `src/components/public/Footer.tsx` (line 13) *(Shared via `(public)/layout.tsx`)*
- **Proposed Visual Change:**
  - Align all homepage section wrappers (Hero, Partners, Metrics, Buy Small, Products, Training, Projects, Testimonials, Contact) and Footer to a single consistent outer container: `max-w-[1440px] mx-auto px-3 sm:px-5 lg:px-6` (matching `Header.tsx:51`).
- **Expected Desktop (`1440×900`) Result:** Header, Hero, every alternating black/yellow showcase card, and Footer share an exact `1392px` vertical left/right alignment rail.
- **Expected Tablet (`1024×768`) Result:** Uniform `24px` (`px-6`) side gutters from top to bottom.
- **Expected Mobile (`390×844`) Result:** Uniform `12px` (`px-3`) side gutters instead of alternating `px-2`, `px-3`, and `px-4`.
- **Existing Interactions That Must Remain Unchanged:** All section IDs (`#contact`), scroll margins (`scroll-mt-28 sm:scroll-mt-32`), and inner layouts remain unchanged.
- **Files Expected to Change:** `src/app/(public)/page.tsx`, `src/components/public/AnimatedPartners.tsx`, `src/components/public/AnimatedMetrics.tsx`, `src/components/public/Footer.tsx`
- **Risk Level:** Low

---

### Change P3 — Brand-Colour Contrast Fixes Across Buttons, Badges & Cards
- **Audit Reference:** `C3`, `H6`, `H8`, `M1` (contrast portion only), `M2` (palette portion only)
- **Components / Files:**
  - `src/components/public/HomeBuySmallBanner.tsx` (lines 121, 170, 219) *(Shared with `/shop`)*
  - `src/components/public/HomeProductSection.tsx` (line 86) *(Homepage-only)*
  - `src/components/public/HomeProjectAccordion.tsx` (line 140) *(Homepage-only)*
  - `src/components/public/HomeContactForm.tsx` (lines 52, 71–175) *(Homepage-only)*
  - `src/app/(public)/page.tsx` (lines 277, 301, 325) *(Homepage-only)*
  - `src/components/public/AnimatedMetrics.tsx` (lines 67, 87–97) *(Homepage-only)*
  - `src/components/public/WhatsAppAiWidget.tsx` (line 61) *(Shared via `(public)/layout.tsx`)*
- **Proposed Visual Change:**
  1. Replace failing `bg-[#7BB042] text-white` (2.68:1) with WCAG AA-compliant design-system pairings:
     - Active estimator pills & category tabs (`HomeBuySmallBanner.tsx`, `HomeProductSection.tsx`): `bg-[#47701E] text-white` (~5.8:1) or `bg-[#7BB042] text-black` (~8.5:1) — recommend **`bg-[#47701E] text-white`** for white-text buttons (`HomeProjectAccordion` `"More Details"`, `HomeContactForm` `"Send Another Message"`) and **`bg-[#7BB042] text-black font-bold`** for active dark-surface toggles/tabs (matches `docs/design-system.md` primary button rule).
  2. Replace low-contrast `border-gray-200` on `HomeContactForm` inputs (`lines 71–175`) with `border-[#8A8A8A]` (3.45:1 on white, matching `docs/design-system.md`).
  3. Lighten Testimonial card footer labels (`page.tsx:277,301,325`) from `text-gray-500` (4.1:1 on black) to `text-gray-400` (7.5:1 on black).
  4. Replace off-token `#70A03C` icon wells (`AnimatedMetrics.tsx:67`) with `bg-[#47701E]` (white icon) and replace off-palette `emerald`/`sky`/`amber` trainee circles (`lines 87–97`) with brand shades (`#47701E`, `#3F6B1A`, `#2F5212`, `#7BB042` with dark text on `#7BB042`/`#F5B82E`).
  5. Update `WhatsAppAiWidget.tsx:61` `"Chat With Human Support Now"` button from `bg-[#25D366] text-white` (1.96:1) to `bg-[#075E54] text-white hover:bg-[#064E46]` (7.7:1).
- **Expected Desktop / Tablet / Mobile Result:** All text, buttons, icons, and input borders meet WCAG AA contrast across all 3 viewports while strictly preserving the `#7BB042`, `#47701E`, `#F5B82E`, `#FFFFFF`, `#333333`, `#000000` brand palette.
- **Existing Interactions That Must Remain Unchanged:** All `onClick` handlers, `useState` toggles, link `href`s, `trackEvent` calls, and `.btn-slide` hover animations remain untouched.
- **Files Expected to Change:** `HomeBuySmallBanner.tsx`, `HomeProductSection.tsx`, `HomeProjectAccordion.tsx`, `HomeContactForm.tsx`, `page.tsx`, `AnimatedMetrics.tsx`, `WhatsAppAiWidget.tsx`
- **Risk Level:** Low

---

### Change P4 — Footer Tablet Layout Refinement (`1024px`) & Touch Targets
- **Audit Reference:** `H3` (layout portion only — `tel:` href excluded per behaviour-preservation rule), `H7` (social icons)
- **Component / File:** `src/components/public/Footer.tsx` (lines 17, 62, 104, 141, 183, 259–311) *(Shared via `(public)/layout.tsx`)*
- **Proposed Visual Change:**
  1. Change the Footer grid (`line 17`) from `grid-cols-1 md:grid-cols-2 lg:grid-cols-12` to `grid-cols-1 md:grid-cols-2 xl:grid-cols-12` (with column spans `xl:col-span-4` and `xl:col-span-2`), so at `1024px` (`lg`) the Footer renders as a clean, breathable 2-column grid instead of squeezing 5 columns into `976px`.
  2. Remove `whitespace-nowrap` on column `<h3>` headings (or keep only at `xl:whitespace-nowrap`) so `"Customer Support"` never collides with adjacent columns.
  3. Increase social icon circular links (`lines 259, 272, 285, 298, 311`) from `w-9 h-9` (`36px`) to `w-11 h-11` (`44px`) for WCAG mobile touch targets.
- **Expected Desktop (`1440×900`) Result:** Identical 5-column horizontal layout (`xl:grid-cols-12`), slightly more comfortable `44px` social buttons.
- **Expected Tablet (`1024×768`) Result:** Clean 2-column stacked layout with zero heading collisions or cramped 130px columns.
- **Expected Mobile (`390×844`) Result:** Single-column stack with `44×44px` touch-friendly social buttons.
- **Existing Interactions That Must Remain Unchanged:** All 15 internal `<Link>` hrefs, `tel:` and `mailto:` links, and all 5 external social `<a>` tags remain 100% identical.
- **Files Expected to Change:** `src/components/public/Footer.tsx`
- **Risk Level:** Low

---

### Change P5 — Contact Form Label Accessibility & Visual Polish (Without Changing Submission)
- **Audit Reference:** `C2` (accessibility portion only), `L2`
- **Component / File:** `src/components/public/HomeContactForm.tsx` (lines 60–187) *(Homepage-only)*
- **Proposed Visual Change:**
  1. Add unique `id` attributes (`home-contact-name`, `home-contact-email`, `home-contact-phone`, `home-contact-address`, `home-contact-city`, `home-contact-zip`, `home-contact-service`, `home-contact-message`) and matching `htmlFor` on all 8 `<label>` elements.
  2. Add subtle visual `(required)` indicators on the 4 required labels (`Full Name`, `Email`, `Phone Number`, `Message`) matching the existing form pattern in `CustomerAccountClient.tsx`.
  3. Clean up trailing colons in placeholders (`"Enter your full name"` instead of `"Enter Full Name:"`).
- **Expected Desktop / Tablet / Mobile Result:** Clicking any label focuses its field; screen readers announce every field and required status accurately; cleaner placeholder typography.
- **Existing Interactions That Must Remain Unchanged:** Exact same 8 state fields (`formData`), exact same HTML5 `required` attributes, exact same `onChange` and `handleSubmit` (`setSubmitted(true)`) behaviour, and exact same reset button.
- **Files Expected to Change:** `src/components/public/HomeContactForm.tsx`
- **Risk Level:** Low

---

### Change P6 — Mobile Touch Target Dimensions on Buy Small Estimator
- **Audit Reference:** `H7`
- **Component / File:** `src/components/public/HomeBuySmallBanner.tsx` (lines 119, 138, 168, 187, 217) *(Shared with `/shop`)*
- **Proposed Visual Change:**
  - Increase `Commercial` / `Residence` buttons and `<select>` dropdowns from `h-[38px]` to `min-h-[44px] sm:h-[40px]`, and increase `30%` / `40%` / `50%` deposit buttons from `py-2` (~`32px`) to `min-h-[44px] sm:min-h-[38px] py-2.5`.
- **Expected Desktop (`1440×900`) & Tablet (`1024×768`) Result:** Compact estimator proportions preserved (`40px` / `38px`).
- **Expected Mobile (`390×844`) Result:** Every estimator control meets the `44px` minimum touch target height.
- **Existing Interactions That Must Remain Unchanged:** System type switching, `<select>` options, deposit ratio selection, and 52-week calculation formula remain completely untouched.
- **Files Expected to Change:** `src/components/public/HomeBuySmallBanner.tsx`
- **Risk Level:** Low

---

### Change P7 — Approved Spelling, Grammar & Copy Corrections
- **Audit Reference:** `H4`, `L2`
- **Components / Files:**
  - `src/app/(public)/page.tsx` (lines 179–180, 208, 244, 345, 349) *(Homepage-only)*
  - `src/components/public/AnimatedMetrics.tsx` (line 48) *(Homepage-only)*
  - `src/components/public/HomeBuySmallBanner.tsx` (line 87) *(Shared with `/shop`)*
  - `src/components/public/HomeProductSection.tsx` (lines 19, 28, 32, 158) *(Homepage-only)*
- **Proposed Copy Corrections (for your sign-off):**
  1. `AnimatedMetrics.tsx:48`: `"Some interesting Fact About Us"` → `"Some Interesting Facts About Us"`
  2. `HomeBuySmallBanner.tsx:87`: `"See Our Buy Small Works"` → `"See How Buy Small Works"`
  3. `HomeProductSection.tsx:19,28,32`: `"All Product"` → `"All Products"` *(internal state value updated in lockstep so filter behaviour is 100% preserved)*
  4. `HomeProductSection.tsx:158`: `"Min, Order : 1unit"` → `"Min. Order: 1 unit"`
  5. `page.tsx:179–180`: `"Weather you're starting out ... solar industry"` → `"Whether you're starting out ... solar industry."`
  6. `page.tsx:208`: `"Project"` → `"Our Projects"`
  7. `page.tsx:244`: `"Client Says"` → `"What Our Clients Say"`
  8. `page.tsx:345,349`: `"Stay in touch with Us Contact Information"` → `"Stay in Touch With Us"` and `"make enquiries stay up to date with our latest project and products"` → `"make enquiries, and stay up to date with our latest projects and products."`
- **Expected Desktop / Tablet / Mobile Result:** Polished, grammatical copy matching Pet-Feb's *"Power you can trust"* tone.
- **Existing Interactions That Must Remain Unchanged:** All links, filters, and form handlers behave identically.
- **Files Expected to Change:** `page.tsx`, `AnimatedMetrics.tsx`, `HomeBuySmallBanner.tsx`, `HomeProductSection.tsx`
- **Risk Level:** Low

---

### Change P8 — Typography Hierarchy, Metrics Grid Balance & Partner Logo Consistency
- **Audit Reference:** `M2`, `M5`, `L3`
- **Components / Files:**
  - `src/app/(public)/page.tsx` (lines 173, 207, 243, 344) *(Homepage-only)*
  - `src/components/public/AnimatedPartners.tsx` (lines 10–31, 39) *(Homepage-only)*
  - `src/components/public/AnimatedMetrics.tsx` (lines 47, 85) *(Homepage-only)*
  - `src/components/public/HomeBuySmallBanner.tsx` (line 74) *(Shared with `/shop`)*
  - `src/components/public/HomeProductSection.tsx` (line 54) *(Homepage-only)*
- **Proposed Visual Change:**
  1. Standardize all section `<h2>` headings to a consistent scale and weight: `font-heading font-bold text-2xl sm:text-3xl lg:text-4xl tracking-tight leading-tight` (eliminating the inconsistent `font-extrabold`, `font-medium`, `text-xl`, `text-[32px]`, `text-[34px]`, `text-[36px]` mix).
  2. In `AnimatedMetrics.tsx:85`, change the 5th metric cell from `col-span-2 sm:col-span-1` to `col-span-2 lg:col-span-1` so it spans cleanly across both columns at `640px–1023px` instead of leaving an empty orphan slot.
  3. In `AnimatedPartners.tsx:52-62`, give all 5 partner logo wrappers a uniform `h-12 sm:h-14` container with consistent optical padding so logos align along a clean horizontal baseline.
- **Expected Desktop (`1440×900`) / Tablet (`1024×768`) / Mobile (`390×844`) Result:** Even typographic rhythm down the entire homepage, balanced 5-metric grid at every width, and aligned partner logo strip.
- **Existing Interactions That Must Remain Unchanged:** Non-interactive display sections + `CountUp` animations unchanged.
- **Files Expected to Change:** `page.tsx`, `AnimatedPartners.tsx`, `AnimatedMetrics.tsx`, `HomeBuySmallBanner.tsx`, `HomeProductSection.tsx`
- **Risk Level:** Low

---

### Change P9 — Non-Breaking ARIA & Keyboard Accessibility Refinements
- **Audit Reference:** `M3`
- **Components / Files:**
  - `src/components/public/HomeProductSection.tsx` (lines 76–94) *(Homepage-only)*
  - `src/components/public/HomeBuySmallBanner.tsx` (lines 116–129, 165–178, 212–225) *(Shared with `/shop`)*
  - `src/components/public/HomeProjectAccordion.tsx` (lines 74–100) *(Homepage-only)*
  - `src/components/public/Header.tsx` (lines 212–260) *(Shared via `(public)/layout.tsx`)*
- **Proposed Visual / Accessibility Change:**
  1. Add `aria-pressed={active}` to category filter buttons in `HomeProductSection` and to Commercial/Residence & 30/40/50% deposit toggle buttons in `HomeBuySmallBanner`.
  2. Add `aria-controls={`project-panel-${proj.id}`}` on each accordion button in `HomeProjectAccordion` and matching `id={`project-panel-${proj.id}`}` on its expanded panel.
  3. Add a `keydown` `Escape` listener when `mobileMenuOpen` is true in `Header.tsx` so keyboard users can dismiss the mobile drawer with Escape (matches `WhatsAppAiWidget` pattern).
- **Expected Desktop / Tablet / Mobile Result:** Visually identical; significantly better screen-reader state announcements and keyboard ergonomics.
- **Existing Interactions That Must Remain Unchanged:** Exact same click handlers, open/close toggles, and route navigation.
- **Files Expected to Change:** `HomeProductSection.tsx`, `HomeBuySmallBanner.tsx`, `HomeProjectAccordion.tsx`, `Header.tsx`
- **Risk Level:** Low

---

### Change P10 — Training Badge Styling (Remove Unnecessary Glassmorphism)
- **Audit Reference:** `L1`
- **Component / File:** `src/app/(public)/page.tsx` (line 162) *(Homepage-only)*
- **Proposed Visual Change:**
  - Replace `bg-black/60 backdrop-blur-sm` on the `"Pet-Feb Solar Academy Training"` overlay badge with solid `bg-black/85 border border-white/15` (higher contrast over light photo areas, no glassmorphism blur).
- **Expected Desktop / Tablet / Mobile Result:** Cleaner, sharper badge aligned with Pet-Feb's flat, high-contrast visual language.
- **Existing Interactions That Must Remain Unchanged:** Purely decorative badge; no interaction.
- **Files Expected to Change:** `src/app/(public)/page.tsx`
- **Risk Level:** Low

---

## Part 2: Items Requiring Separate Investigation or Approval (NOT Included in Phase 1B)

These items touch asset selection, link destinations, data sources, or behaviour — they are **excluded** from Phase 1B unless you explicitly approve them separately:

| Audit Ref | Item | Why Separate Approval / Investigation Is Required |
|---|---|---|
| `C1` | **Hero `<video>` asset selection & source ordering (`page.tsx:88-90`)** | Filesystem check confirmed `public/videos/hero-video.mov` (QuickTime, 3.8 MB) and `public/videos/hero-bg.mp4` (MP4 v2, 4.97 MB) both exist, while `HERO%20VIDEO.MOV` does not exist. Because the two existing files have different byte sizes, we cannot confirm from static inspection whether they are the same video re-encoded or different cuts. **Action needed:** Confirm which existing file is the intended hero video before removing line 89 or reordering `<source>` tags. |
| `H3` (link) | **Footer dynamic `tel:` href (`Footer.tsx:214`)** | Currently hardcoded `href="tel:+2348135854054"` while displaying CMS `contactPhone`. Changing `href` alters link behaviour, so deferred pending explicit approval. |
| `H5` | **Buy Small estimator query-param handoff (`HomeBuySmallBanner.tsx:84`)** | Passing `?product=&deposit=` to `/buy-small` changes the link destination; deferred per strict interaction-preservation rule. |
| `H9` | **Mobile top-bar `"Get Started"` CTA (`Header.tsx:166-207`)** | Adding a button to the mobile header bar alters mobile navigation structure; kept drawer-only unless requested. |
| `M4` | **Image optimisation & external Framer CDN assets** | Compressing `partner-mopower.png` (580 KB) or replacing external `framerusercontent.com` images in `HomeProjectAccordion` / `HomeProductSection` modifies assets/media loading; deferred. |

---

## Part 3: Items That Cannot Be Completed Within the Frontend-Only Restriction

These items require backend, session, or data-layer changes and are **out of scope** for this frontend-only refinement exercise:

| Audit Ref | Item | Reason Out of Scope |
|---|---|---|
| `C2` (submit) | **Persisting `HomeContactForm` submissions to backend/email** | Requires a server action, API route, database table, or Resend integration — prohibited under frontend-only constraint. |
| `C4` | **Refreshing `Header` customer session state on `/account` login/logout** | Touches authentication/session synchronization in `CustomerAccountClient.tsx` (another page + session logic) — prohibited here. |
| `M1` (data) | **Wiring Homepage Testimonials to live Supabase `testimonials` table** | Changes data fetching/query layer (`page.tsx` currently renders 3 hardcoded cards) — prohibited under frontend-only constraint. |

---

## Summary of Expected File Changes (If All Part 1 Items P1–P10 Are Approved)

| File | Scope | Changes |
|---|---|---|
| `src/app/(public)/page.tsx` | Homepage only | P1, P2, P3, P7, P8, P10 |
| `src/components/public/AnimatedPartners.tsx` | Homepage only | P2, P8 |
| `src/components/public/AnimatedMetrics.tsx` | Homepage only | P2, P3, P7, P8 |
| `src/components/public/HomeProductSection.tsx` | Homepage only | P3, P7, P8, P9 |
| `src/components/public/HomeProjectAccordion.tsx` | Homepage only | P3, P9 |
| `src/components/public/HomeContactForm.tsx` | Homepage only | P3, P5 |
| `src/components/public/HomeBuySmallBanner.tsx` | Shared with `/shop` | P3, P6, P7, P8, P9 |
| `src/components/public/Header.tsx` | Shared `(public)` layout | P9 (Escape key on mobile drawer) |
| `src/components/public/Footer.tsx` | Shared `(public)` layout | P2, P4 |
| `src/components/public/WhatsAppAiWidget.tsx` | Shared `(public)` layout | P3 (direct CTA contrast) |

**Zero** backend files, API routes, server actions, database schemas, auth files, or `.env` files will be modified.

---

## Mandatory Post-Implementation Verification Plan

Once approved and implemented:
1. Run `npx tsc --noEmit` and `npm run lint` to confirm zero TypeScript or ESLint regressions.
2. Run existing public cart/stock test suite (`npx tsx scripts/test-public-stock-and-cart.ts`) to confirm zero unintended side effects.
3. Verify `git diff --stat` confirms only approved frontend presentation files changed and zero backend/config files were touched.
4. Confirm all existing homepage interactions, links, tabs, toggles, accordion, and form validation retain their exact original behaviour.
5. Verify Desktop (`1440×900`), Tablet (`1024×768`), and Mobile (`390×844`) layouts (via live browser if Chrome DevTools MCP is connected; otherwise clearly report what could not be visually verified in-browser).
