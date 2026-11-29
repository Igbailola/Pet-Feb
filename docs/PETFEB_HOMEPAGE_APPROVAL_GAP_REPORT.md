# Pet-Feb Homepage (`/`) — Approval Gap Report (VR-1 to VR-7)

**Date:** 29 November 2026  
**Mode:** Strictly Read-Only Investigation (no code, styles, assets, backend, or Git changes made)  
**References:** `docs/PETFEB_HOMEPAGE_VISUAL_REVIEW.md`, `docs/PETFEB_HOMEPAGE_UI_QA.md`, `docs/PETFEB_HOMEPAGE_UI_REFINEMENT_PLAN.md`, `src/app/globals.css`, `src/components/public/HomeProductSection.tsx`, `src/components/public/HomeBuySmallBanner.tsx`, `src/components/public/PublicStockBadge.tsx`, `src/components/public/WhatsAppAiWidget.tsx`, `src/components/public/ShopCatalog.tsx`.

---

## 1. Direct Answer: Why You Cannot See VR-1 Through VR-7

1. **None of VR-1 through VR-7 have been implemented in code yet.**
   - Only **Phase 1B (P1–P10)** was authorized and implemented.
   - The subsequent prompt that produced `docs/PETFEB_HOMEPAGE_VISUAL_REVIEW.md` explicitly prohibited edits (*"Do not implement further changes yet... This is a read-only visual review. No implementation changes are authorised by this prompt"*).
2. **The development server at `http://localhost:3000` IS serving the latest local source — no restart is needed.**
   - Evidence from your supplied screenshot (`media_1795944059386_cb78068a.png`): the P7 copy fixes (`"All Products"` and `"Min. Order: 1 unit"`) and the P3 text-colour change (`text-black` on `"All Products"`) are **already rendered live** in your browser.
3. **One earlier P3 change (`bg-[#7BB042] text-black`) IS in code but is visually overridden by global CSS (`globals.css`).**
   - That is why `"All Products"` looks dark forest green (`#47701E`) with black text instead of bright `#7BB042` with black text (detailed in Section 3 below).

---

## 2. Change-by-Change Implementation Gap Table (VR-1 to VR-7)

| ID | Proposed Change | Expected Appearance | Actual Current Implementation (Verified in Source) | Evidence (`file:line`) | Status |
|---|---|---|---|---|---|
| **VR-1** | Fix `.btn-slide` dark-green override on active `#7BB042` + `text-black` pills (add `.no-btn-slide` + standardize pill sizing `h-[40px]` desktop / `h-[44px]` mobile, `rounded-[10px]`) | Active `"All Products"` tab and Buy Small estimator toggles render crisp `#7BB042` fill with `#000000` text (8.53:1 contrast) | `bg-[#7BB042] text-black` is present from P3, **without** `.no-btn-slide`. Global `globals.css:247-265,360-382` overrides the fill with `#47701e` via `::before`, causing dark green + black text. Height is still `min-h-[46px] lg:min-h-0 py-2 rounded-lg`. | `HomeProductSection.tsx:85-88`, `HomeBuySmallBanner.tsx:119-123,168-172,217-223`, `globals.css:247-265,360-382` | **Not Implemented** *(P3 `bg-[#7BB042] text-black` is in code but overridden in rendered UI)* |
| **VR-2** | Fix product image pillar-boxing & badge seam straddling (`aspect-[4/3]` / `max-h-[250px]`, `p-0`, `rounded-[14px]`, `object-cover object-center`) | Product photos fill rounded `4:3` frames cleanly with zero grey sidebars; `"In Stock"` badge sits cleanly inside the photo corner (`top-3 right-3`) | Still uses `h-[280px] sm:h-[320px] rounded-[14px] sm:rounded-[16px] bg-[#F4F6F3] p-2` with `object-contain` on Homepage, and `h-[300px] sm:h-[340px] lg:h-[360px] p-2` with `object-contain` on `/shop`. | `HomeProductSection.tsx:121-141`, `ShopCatalog.tsx:419-439` | **Not Implemented** |
| **VR-3** | Refine product card `"View Details"` CTA to `sm` size (`h-[40px]` desktop / `h-[44px]` mobile, `px-4`, `text-sm font-semibold`, `rounded-[10px]`) | Balanced `40px` desktop / `44px` mobile `"View Details"` button that does not overpower card title/price | Still uses `w-full py-3.5 px-4 rounded-[12px] text-sm font-bold` (~`48px` tall) on Homepage and `py-3 sm:py-3.5 px-4 rounded-[12px] text-sm sm:text-[15px] font-bold` on `/shop`. | `HomeProductSection.tsx:164-171`, `ShopCatalog.tsx:472-478` | **Not Implemented** |
| **VR-4** | Improve product card typography hierarchy, padding (`p-5` / `p-4` mobile) & CTA horizontal alignment (title `18px font-semibold line-clamp-2 min-h-[46px]`, price `22px font-bold tabular-nums`, meta `12px text-[#5C5C5C]`) | Clear title-vs-price hierarchy and horizontally aligned CTAs across all 3 cards | Still uses `p-4 sm:p-6`, title `text-lg sm:text-xl font-bold` (no `line-clamp-2` or `min-h`), price `text-xl font-bold` (same size as title), meta `text-xs text-gray-500`. | `HomeProductSection.tsx:118,144-161` | **Not Implemented** |
| **VR-5** | Standardize `PublicStockBadge` dimensions (`h-6 px-2.5 text-xs font-semibold gap-1.5` with `14px` icon for `sm`; `h-7 px-3 text-xs font-bold` for `md`) | Crisp, readable `24px` pill on product cards and `28px` pill on PDP/Cart | Still uses `px-2.5 py-0.5 text-[11px] gap-1` with `w-3 h-3` (`12px`) icon (~`20px` tall) for `sm`, and `px-3 py-1 text-xs gap-1.5` for `md`. | `PublicStockBadge.tsx:60-74` | **Not Implemented** |
| **VR-6** | Refine Floating WhatsApp FAB size (`56px × 56px`, `bottom-5 right-5`) and mobile bottom footer clearance (`pb-24`) | Slightly cleaner FAB footprint with guaranteed Footer clearance at scroll end | Still uses `w-[60px] h-[60px] sm:w-[68px] sm:h-[68px]` at `bottom-[18px] right-[18px] sm:bottom-6 sm:right-6`, and Footer uses `pb-10 sm:pb-14`. | `WhatsAppAiWidget.tsx:145,266`, `Footer.tsx:12` | **Not Implemented** |
| **VR-7** | Check Products description computed `font-family` (`Roboto` vs serif fallback) and add explicit `font-sans` if needed | Crisp `16px Roboto 400` sans-serif paragraph | `<p className="text-sm sm:text-base text-gray-300 leading-relaxed font-normal">` has no explicit `font-sans`; `Roboto-Regular.ttf` verified valid on disk, but live computed font in Chrome DevTools could not be checked automatically. | `HomeProductSection.tsx:58`, `globals.css:7,11,18` | **Not Implemented** *(Pending DevTools computed-font check)* |

*(Note: Previous Phase 1B items **P1, P2, P4, P5, P6, P7, P8, P9, P10** are all **Fully Implemented** in code; **P3** is **Partially Reflected Visually** because `globals.css` overrides `bg-[#7BB042]` on active pills.)*

---

## 3. Deep Dive: Exact Root Causes Found in Code

### A. Why `.btn-slide` Overrides Active `#7BB042` Buttons (`VR-1`)
In `src/app/globals.css`:
1. **Lines 247–265:** Any `<button class="... rounded ... bg-[#7BB042] ...">` that does **not** carry `.no-btn-slide` matches Rule #2 and is assigned:
   ```css
   --btn-slide-base-bg: #47701e;
   --btn-slide-hover-bg: #ffffff;
   --btn-slide-hover-text: #1f3a0b;
   --btn-slide-hover-border: #47701e;
   ```
2. **Lines 360–382:** Its `::before` pseudo-element (`width: 200%`, `z-index: -1` inside `isolation: isolate`) is positioned at `translateX(-50%)` at rest, painting the right 50% of its `linear-gradient` — `var(--btn-slide-base-bg)` (`#47701e`) — **directly over the button's `#7BB042` background**.
3. **Result:** When P3 changed `text-white` to `text-black` on `bg-[#7BB042]` pills (`HomeProductSection.tsx:87`, `HomeBuySmallBanner.tsx:122,172,223`), the browser rendered **`#47701e` background + `#000000` text** instead of `#7BB042` + `#000000`.
4. **Clean Fix (Requires Approval):** Add `no-btn-slide` to active/inactive filter & estimator pills in `HomeProductSection.tsx` and `HomeBuySmallBanner.tsx` (zero global CSS risk to other buttons).

### B. Why Product Images & Cards Still Look Identical (`VR-2` to `VR-5`)
- `HomeProductSection.tsx:118-172`, `ShopCatalog.tsx:419-478`, and `PublicStockBadge.tsx:60-74` were **not edited** after the visual review was written, because that turn was strictly read-only.
- Specifically, `HomeProductSection.tsx:123,134` still has `h-[280px] sm:h-[320px] bg-[#F4F6F3] p-2` + `object-contain`, which causes the vertical grey bars and the `"In Stock"` badge straddling the photo edge.

---

## 4. Browser Access & Fresh Screenshot Status

- Automated browser tools (`chrome_devtools` MCP and Playwright) remain unavailable in this session, so fresh automated screenshots at `1440×900`, `1024×768`, and `390×844` could not be captured.
- No server restart is required on `http://localhost:3000` — your existing Next.js dev server already reflects local edits live via HMR.

---

## 5. What Needs to Happen Next to Make VR-1 Through VR-7 Visible

1. **Authorize implementation of VR-1 through VR-7** (and confirm whether **VR-2** should use `object-cover` on `aspect-[4/3]` frames for full-bleed photos, and whether **VR-2/VR-3** should also be applied to `ShopCatalog.tsx` now or kept strictly on Homepage + shared `HomeBuySmallBanner`/`PublicStockBadge`/`WhatsAppAiWidget`/`Footer`).
2. Once approved, I will implement only those approved visual changes (purely frontend, preserving all existing behaviour), run `tsc`, `eslint`, and the 30 cart tests, and report the exact diff so you can refresh `http://localhost:3000` and see the updated UI immediately.
