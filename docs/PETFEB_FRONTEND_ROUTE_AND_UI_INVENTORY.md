# Pet-Feb — Complete Frontend Route & UI Inventory

**Audit Phase:** Phase 1 — UI Refinement Preparation (Read-Only Audit)  
**Date:** 29 November 2026  
**Scope:** Full Next.js App Router frontend (`src/app/`, `src/components/`, `src/context/`, `src/middleware.ts`, `next.config.ts`, `src/app/globals.css`)  
**Methodology:** Static source-code inspection of every route file, layout, special boundary file, middleware rule, and UI component. No application code, database schema, authentication logic, or configuration was modified.

---

## A. Executive Summary

| Metric | Count | Details |
|---|---:|---|
| **Total discovered page routes (`page.tsx`)** | **53** | 20 public (`(public)`), 31 admin (`(admin)/admin`), 2 staff auth (`/staff/*`) |
| **Total public website routes (excl. `/account`)** | **19** | Marketing, shop, cart, checkout, Buy Small, training, blog, projects, contact, legal, order tracking |
| **Total customer authentication & account routes** | **1** (+1 handler) | `/account` (multi-view portal: Sign In, Register, Verify OTP, Forgot, Reset Password, Signed-in Dashboard) + `/auth/confirm` (`GET` redirect handler) |
| **Total admin & staff page routes** | **33** | 31 `/admin/*` portal routes + 2 standalone staff auth routes (`/staff/login`, `/staff/activate`) |
| **Total dynamic page routes** | **9** | 3 public (`[slug]`): `/shop/[slug]`, `/blog/[slug]`, `/projects/[slug]`; 6 admin (`[id]`): `/admin/blog/[id]`, `/admin/products/[id]`, `/admin/testimonials/[id]`, `/admin/verifications/[id]`, `/admin/buy-small/customers/[id]`, `/admin/team/staff/[id]` |
| **Total shared layouts (`layout.tsx`)** | **7** | Root (`src/app/layout.tsx`), Public shell (`(public)/layout.tsx`), Admin shell (`(admin)/admin/layout.tsx`), plus 4 metadata-only public sub-layouts (`/buy-small`, `/cart`, `/checkout`, `/track-order`) |
| **Special Next.js UI files** | **5** | `admin/loading.tsx`, `admin/error.tsx`, `admin/forbidden.tsx`, `admin/staff/loading.tsx`, `admin/transactions/loading.tsx` *(Note: no root `not-found.tsx`, `error.tsx`, `global-error.tsx`, or public `loading.tsx`)* |
| **Route handlers, metadata & redirects** | **15** | 1 auth handler (`/auth/confirm`), 6 API `route.ts` endpoints, `robots.ts`, `sitemap.ts`, and 6 permanent redirects in `next.config.ts` |
| **Total `.tsx` components (`src/components/`)** | **104** | 44 `public/`, 50 `admin/`, 3 `ui/`, 1 `shared/`, 6 `motion/` *(~38 core reusable components + 11 currently unused/orphan components)* |

### Key Structural Notes
- **No catch-all, parallel (`@slot`), or intercepted (`(.)`) routes** exist in `src/app/`.
- **Route groups** `(public)` and `(admin)` are omitted from URLs; `(admin)` nests an explicit `admin/` folder so all portal URLs begin with `/admin`.
- **Legacy redirects** in `next.config.ts`: `/contact-us` → `/contact`, `/about-us` → `/about`, `/help` → `/support`, `/faqs` → `/support`, `/products` → `/shop`, `/admin/login` → `/staff/login` (all `permanent: true`).
- **Intentional Admin Mobile Restriction:** Both `/admin/*` (via `admin/layout.tsx`) and `/staff/login` intentionally block smartphone user-agents and viewports `<768px` via `isMobileAdminDeviceFromHeaders()` + `AdminDeviceGuard` (`AdminMobileRestricted`). Tablets (`>=768px`) and desktops are supported.

---

## B. Complete Route Register

All 53 `page.tsx` routes, plus special boundary/handler routes for completeness.

| ID | Category | Page Name | URL | Source File | Access Level | Layout |
|---|---|---|---|---|---|---|
| R01 | Public / Marketing | Homepage | `/` | `src/app/(public)/page.tsx` | Public | Root → `(public)` |
| R02 | Public / Marketing | About Us | `/about` | `src/app/(public)/about/page.tsx` | Public | Root → `(public)` |
| R03 | Public / Marketing | Support & Help Center | `/support` | `src/app/(public)/support/page.tsx` | Public | Root → `(public)` |
| R04 | Public / Marketing | Privacy Policy *(Placeholder)* | `/privacy` | `src/app/(public)/privacy/page.tsx` | Public | Root → `(public)` |
| R05 | Public / Marketing | Terms & Conditions *(Placeholder)* | `/terms` | `src/app/(public)/terms/page.tsx` | Public | Root → `(public)` |
| R06 | Product & Shop | Shop Solar Products | `/shop` | `src/app/(public)/shop/page.tsx` | Public | Root → `(public)` |
| R07 | Product & Shop | Product Detail | `/shop/[slug]` | `src/app/(public)/shop/[slug]/page.tsx` | Public | Root → `(public)` |
| R08 | Cart & Checkout | Shopping Cart | `/cart` | `src/app/(public)/cart/page.tsx` | Public (Guest allowed) | Root → `(public)` → `cart` |
| R09 | Cart & Checkout | Secure Checkout & Delivery | `/checkout` | `src/app/(public)/checkout/page.tsx` | Public (Guest allowed; prefills if customer signed in) | Root → `(public)` → `checkout` |
| R10 | Cart & Checkout | Track Order & Financing | `/track-order` | `src/app/(public)/track-order/page.tsx` | Public (Guest lookup via ref + email/phone) | Root → `(public)` → `track-order` |
| R11 | Customer Auth & Account | Customer Account & Buy Small Portal | `/account` | `src/app/(public)/account/page.tsx` | Public (Auth views) / Verified Customer (Dashboard) | Root → `(public)` |
| R12 | Buy Small / Financing | Buy Small Financing Calculator & Apply | `/buy-small` | `src/app/(public)/buy-small/page.tsx` | Public (Calculator) / KYC-Verified Customer (Apply modal) | Root → `(public)` → `buy-small` |
| R13 | Training & Learning | Solar Training Academy | `/training` | `src/app/(public)/training/page.tsx` | Public | Root → `(public)` |
| R14 | Blog & Resources | Blog & Field Notes Directory | `/blog` | `src/app/(public)/blog/page.tsx` | Public | Root → `(public)` |
| R15 | Blog & Resources | Blog Article Detail | `/blog/[slug]` | `src/app/(public)/blog/[slug]/page.tsx` | Public | Root → `(public)` |
| R16 | Blog & Resources | Projects & Engineering Journal Hub | `/project-blog` | `src/app/(public)/project-blog/page.tsx` | Public | Root → `(public)` |
| R17 | Projects & Portfolio | Projects Directory | `/projects` | `src/app/(public)/projects/page.tsx` | Public | Root → `(public)` |
| R18 | Projects & Portfolio | Project Detail | `/projects/[slug]` | `src/app/(public)/projects/[slug]/page.tsx` | Public | Root → `(public)` |
| R19 | Contact & Enquiries | Contact Us | `/contact` | `src/app/(public)/contact/page.tsx` | Public | Root → `(public)` |
| R20 | Contact & Enquiries | Request an Installer | `/installation` | `src/app/(public)/installation/page.tsx` | Public | Root → `(public)` |
| R21 | Staff Authentication | Staff Sign In | `/staff/login` | `src/app/staff/login/page.tsx` | Public (Staff entry; mobile `<768px` blocked) | Root only |
| R22 | Staff Authentication | Activate Staff Account | `/staff/activate` | `src/app/staff/activate/page.tsx` | Public (Single-use invitation `?token=`) | Root only |
| R23 | Admin Dashboard | Admin Overview Dashboard | `/admin` | `src/app/(admin)/admin/page.tsx` | Staff (`requireStaff`) | Root → `admin` |
| R24 | Admin Dashboard | Notifications & Attention Queue | `/admin/notifications` | `src/app/(admin)/admin/notifications/page.tsx` | Staff (`hasAnySection`) | Root → `admin` |
| R25 | Admin Transactions | Transaction Overview | `/admin/transactions` | `src/app/(admin)/admin/transactions/page.tsx` | Super Admin (`requireSuperAdmin`) | Root → `admin` |
| R26 | Admin Staff Management | Staff Management (Unified Hub) | `/admin/staff` | `src/app/(admin)/admin/staff/page.tsx` | Super Admin (`requireSuperAdmin`) | Root → `admin` |
| R27 | Admin Staff Management | Team Overview | `/admin/team` | `src/app/(admin)/admin/team/page.tsx` | Staff (`team.view\|invite\|manage\|roles.*`) | Root → `admin` |
| R28 | Admin Staff Management | All Staff Directory | `/admin/team/staff` | `src/app/(admin)/admin/team/staff/page.tsx` | Staff (`team.view\|invite\|manage`) | Root → `admin` |
| R29 | Admin Staff Management | Staff Member Detail & Permissions | `/admin/team/staff/[id]` | `src/app/(admin)/admin/team/staff/[id]/page.tsx` | Staff (`team.view\|manage`) | Root → `admin` |
| R30 | Admin Staff Management | Roles & Permissions Matrix | `/admin/team/roles` | `src/app/(admin)/admin/team/roles/page.tsx` | Staff (`team.roles.*\|team.view\|manage`) | Root → `admin` |
| R31 | Admin Staff Management | Staff Activity & Audit Logs | `/admin/activity` | `src/app/(admin)/admin/activity/page.tsx` | Staff (any section / `activity_logs.*`) | Root → `admin` |
| R32 | Admin Inventory | Inventory & Stock Ledger | `/admin/inventory` | `src/app/(admin)/admin/inventory/page.tsx` | Staff (`inventory.view\|update\|manage`) | Root → `admin` |
| R33 | Admin Product Mgmt | Products & Accessories List | `/admin/products` | `src/app/(admin)/admin/products/page.tsx` | Staff (`requireSection("products")`) | Root → `admin` |
| R34 | Admin Product Mgmt | New Product | `/admin/products/new` | `src/app/(admin)/admin/products/new/page.tsx` | Staff (`products.create`) | Root → `admin` |
| R35 | Admin Product Mgmt | Edit Product | `/admin/products/[id]` | `src/app/(admin)/admin/products/[id]/page.tsx` | Staff (`products.edit`) | Root → `admin` |
| R36 | Admin CMS / Content | Website Content (CMS Key-Value) | `/admin/cms` | `src/app/(admin)/admin/cms/page.tsx` | Staff (`requireSection("cms")`) — *Unlinked* | Root → `admin` |
| R37 | Admin CMS / Content | Banners & Promotions | `/admin/banners` | `src/app/(admin)/admin/banners/page.tsx` | Staff (`canAccessAnyEditableBannerPlacement`) | Root → `admin` |
| R38 | Admin CMS / Content | Journal (Blog Posts List) | `/admin/blog` | `src/app/(admin)/admin/blog/page.tsx` | Staff (`requireSection("blog")`) | Root → `admin` |
| R39 | Admin CMS / Content | New Journal Post | `/admin/blog/new` | `src/app/(admin)/admin/blog/new/page.tsx` | Staff (`blog.create`) | Root → `admin` |
| R40 | Admin CMS / Content | Edit Journal Post | `/admin/blog/[id]` | `src/app/(admin)/admin/blog/[id]/page.tsx` | Staff (`blog.edit`) | Root → `admin` |
| R41 | Admin CMS / Content | Testimonials List | `/admin/testimonials` | `src/app/(admin)/admin/testimonials/page.tsx` | Staff (`requireSection("testimonials")`) | Root → `admin` |
| R42 | Admin CMS / Content | New Testimonial | `/admin/testimonials/new` | `src/app/(admin)/admin/testimonials/new/page.tsx` | Staff (`testimonials.create`) | Root → `admin` |
| R43 | Admin CMS / Content | Edit Testimonial | `/admin/testimonials/[id]` | `src/app/(admin)/admin/testimonials/[id]/page.tsx` | Staff (`testimonials.edit`) | Root → `admin` |
| R44 | Admin Training & Projects | Projects & Training Publisher | `/admin/other-updates` | `src/app/(admin)/admin/other-updates/page.tsx` | Staff (`requireSection("other_updates")`) | Root → `admin` |
| R45 | Admin Buy Small / Customers | Buy Small Overview | `/admin/buy-small` | `src/app/(admin)/admin/buy-small/page.tsx` | Staff (`requireAnyBuySmallPermission`) | Root → `admin` |
| R46 | Admin Buy Small / Customers | Buy Small Applications | `/admin/buy-small/applications` | `src/app/(admin)/admin/buy-small/applications/page.tsx` | Staff (`buy_small.view`) | Root → `admin` |
| R47 | Admin Buy Small / Customers | Buy Small Active Customers | `/admin/buy-small/customers` | `src/app/(admin)/admin/buy-small/customers/page.tsx` | Staff (`buy_small.view`) | Root → `admin` |
| R48 | Admin Buy Small / Customers | Buy Small Customer Detail | `/admin/buy-small/customers/[id]` | `src/app/(admin)/admin/buy-small/customers/[id]/page.tsx` | Staff (`buy_small.view`) | Root → `admin` |
| R49 | Admin Buy Small / Customers | Buy Small Still Repaying | `/admin/buy-small/repaying` | `src/app/(admin)/admin/buy-small/repaying/page.tsx` | Staff (`buy_small.view`) | Root → `admin` |
| R50 | Admin Buy Small / Customers | Buy Small Upcoming Payments | `/admin/buy-small/upcoming` | `src/app/(admin)/admin/buy-small/upcoming/page.tsx` | Staff (`buy_small.payments.view`) | Root → `admin` |
| R51 | Admin Buy Small / Customers | Buy Small Completed Plans | `/admin/buy-small/completed` | `src/app/(admin)/admin/buy-small/completed/page.tsx` | Staff (`buy_small.view`) | Root → `admin` |
| R52 | Admin Verification / KYC | Customer Verifications List | `/admin/verifications` | `src/app/(admin)/admin/verifications/page.tsx` | Staff (`verifications.view\|review\|approve\|reject`) | Root → `admin` |
| R53 | Admin Verification / KYC | Verification Submission Detail | `/admin/verifications/[id]` | `src/app/(admin)/admin/verifications/[id]/page.tsx` | Staff (`verifications.view\|review\|approve\|reject`) | Root → `admin` |

### Non-Page Utility, Auth & API Routes

| Type | URL / Pattern | Source File | Purpose |
|---|---|---|---|
| Auth Handler (`GET`) | `/auth/confirm` | `src/app/auth/confirm/route.ts` | Email verification / recovery redirect handler (`signup`, `email`, `recovery`, `email_change`, PKCE). Blocks staff (`reason=staff_portal_required`). |
| Admin Error UI | `/admin/*` | `src/app/(admin)/admin/error.tsx` | Client error boundary with `ErrorState` & retry button. |
| Admin 403 UI | `/admin/*` | `src/app/(admin)/admin/forbidden.tsx` | 403 Access Denied view with link back to `/admin`. |
| Admin Loading UI | `/admin/*`, `/admin/staff`, `/admin/transactions` | `admin/loading.tsx`, `admin/staff/loading.tsx`, `admin/transactions/loading.tsx` | Route-level pulsing skeletons. |
| Metadata | `/robots.txt`, `/sitemap.xml` | `src/app/robots.ts`, `src/app/sitemap.ts` | Blocks `/admin/`, `/staff/`, `/api/`; dynamically lists published products, blog posts, and projects. |
| API Routes | `/api/logo`, `/api/websitepic/[name]`, `/api/admin/banners/upload`, `/api/admin/media/upload`, `/api/payments/paystack/callback`, `/api/payments/paystack/webhook` | `src/app/api/**/route.ts` | Asset serving, admin media uploads, and Paystack callbacks/webhooks. |

---

## C. Page-by-Page Screen Breakdown

All `(public)` routes inherit `export const dynamic = "force-dynamic"; export const revalidate = 0;` from `src/app/(public)/layout.tsx` and render inside `CartProvider` → `CustomerSessionProvider` → `<Header />` → `<main>` → `<Footer />` → `<WhatsAppAiWidget />`.

### Public Website & Marketing

- **R01 — Homepage (`/`, `src/app/(public)/page.tsx`)**
  - *Sections:* (1) Hero (headline, description, `<video>` or `BannerPicture` `home.hero`, CTAs), (2) Solar Partners (`AnimatedPartners`), (3) Impact Metrics (`AnimatedMetrics`), (4) Buy Small Scheme + Financing Estimator (`HomeBuySmallBanner`), (5) Product Showcase (`HomeProductSection`), (6) Training CTA (`home.training_cta`), (7) Project Gallery (`HomeProjectAccordion`), (8) Client Testimonials (3 hardcoded cards), (9) Contact Information (`#contact`, `HomeContactForm`).
  - *Interactive / Forms:* Residence/Commercial toggle + 2 SHS `<select>`s + 30%/40%/50% deposit estimator; 6 product category tabs; 3-item project accordion; 8-field `HomeContactForm` (required: fullName, email, phone, message; optional: address, city, zip, serviceOption — **client-only mock submit**).
  - *States:* Empty category state in `HomeProductSection`; empty/disabled product selector in `HomeBuySmallBanner`; success + reset state in `HomeContactForm` (no loading/error state).

- **R02 — About Us (`/about`, `src/app/(public)/about/page.tsx`)**
  - *Sections:* (1) Hero (`about.hero`), (2) Our Story (sticky CEO card + `MilestoneCardDeck`), (3) Our Mission (black sticky card), (4) Our Vision (yellow sticky card), (5) Rest Of The Team (`TeamShowcase`), (6) Team's Event (China delegation image + narrative).
  - *Interactive:* `MilestoneCardDeck` (scroll-driven 7-card stack `>=768px` with timeline pills; vertical list `<768px`); `TeamShowcase` (auto-playing 4-member carousel/tablist with prev/next + keyboard arrows).
  - *States:* `TeamShowcase` returns `null` if empty. No forms/loading/error states.

- **R03 — Support & Help Center (`/support`, `src/app/(public)/support/page.tsx`)**
  - *Sections:* (1) Hero (`support.hero` + CTAs + hours bar), (2) 8 Support Category cards, (3) FAQs (`#faqs`, `SupportFaqAccordion`, 12 items with 3 open by default), (4) 3 Direct Channel cards, (5) Bottom Consultation CTA (`/contact`).
  - *States:* No forms, search, or empty/loading/error states.

- **R04 — Privacy Policy (`/privacy`) & R05 — Terms & Conditions (`/terms`)**
  - *Sections:* Both render `<PlaceholderPage />` with a badge, H1, 1-paragraph placeholder summary, and 2 links (`/` and `/shop`). No real legal copy yet.

### Product & Shop

- **R06 — Shop (`/shop`, `src/app/(public)/shop/page.tsx`)**
  - *Sections:* (1) Hero (`shop.hero` + trust highlights), (2) `ShopCatalog` (counter, unified toolbar: custom multi-column category listbox, search input, sort `<select>`, active filter chips, 3-col product grid, pagination 6/page), (3) `AnniversaryCarousel` (3-card flyer stage + fullscreen `lightboxFlyer` modal), (4) `HomeBuySmallBanner`.
  - *States:* Empty filtered state with `"Show All Products"` reset; empty selector fallback in estimator. No client loading/error states.

- **R07 — Product Detail (`/shop/[slug]`, `src/app/(public)/shop/[slug]/page.tsx`)**
  - *Sections:* (1) Breadcrumb & Page Header, (2) Main 6/6 Showcase (`ProductMediaGallery` + `AddToCartSection`), (3) `TechnicalSpecsAccordion` (`<table>`, collapsed by default), (4) Operating Scope (*SHS only*), (5) What's Included & Delivery (2-col), (6) `ProductFaqSection` (single-open accordion) + Reviews Policy strip, (7) Recommended Solar Solutions (3-col), (8) Related Blog Articles (3-col).
  - *Internal Views:* `ProductMediaGallery` lightbox modal; `AddToCartSection` quantity stepper (1..10 + bulk WhatsApp banner at 10), `justAdded` 4s toast, `isBuyingNow` state, Out-of-Stock WhatsApp replacement state, SHS Compatibility Bundle block, SHS-only Buy Small mini-calculator.
  - *States:* Calls `notFound()` if slug missing; out-of-stock & success states handled.

### Cart, Checkout & Order Tracking

- **R08 — Shopping Cart (`/cart`, `src/app/(public)/cart/page.tsx` → `CartClient.tsx`)**
  - *Sections:* Breadcrumb & Header, Hero (`cart.hero`), Live Revalidation & Price-Change Banners, Black 2-Col Workspace (Left: line items with 1..10 stepper & remove + Buy Small 30% meter; Right: Order Summary with Delivery Location `<select>`, Turnkey Installation checkbox `+₦120,000`, Grand Total, Checkout & Buy Small CTAs).
  - *States:* `!isHydrated` spinner, Empty Cart screen, `isInitialValidating`, `validationError` + Retry, `hasUnconfirmedPriceChanges` gate, `unavailableItems` banner, `isProceedingToCheckout`.

- **R09 — Checkout (`/checkout`, `src/app/(public)/checkout/page.tsx`)**
  - *Sections:* Static 3-Step Visual Stepper, Live Revalidation Banners, 2-Col Form (Left: Step 1 Your Details, Step 2 Delivery & Site Location + yellow Installer toggle revealing Property Type pills & Install Window `<select>`, Step 3 Review & Pay + Terms checkbox + Submit; Right: Sticky Order Summary).
  - *Internal Views:* `!isHydrated` loading, `items.length === 0` empty cart, active checkout form, `orderConfirmed` receipt screen (Order Ref, Zenith Bank Corporate Wire Escrow details, Print Receipt, Track Order, Return to Shop).
  - *Auth:* Guest checkout preserved; calls `getCustomerProfileAction()` to prefill name/email/phone if signed in.

- **R10 — Track Order (`/track-order`, `src/app/(public)/track-order/page.tsx` → `TrackOrderClient.tsx`)**
  - *Sections:* Breadcrumb, Header, Hero (`track_order.hero`), Black Guest Lookup Card (`Order tracking` | `Buy Small plan` tabs + Ref & Email/Phone form), Privacy Prompt OR Tracked Order Result (5-stage progress stepper, Hardware Manifest, Live Logistics Dispatch, NEMSA Installation card, Quick Tips), Support Rail.
  - *States:* Reads `?ref=`; idle privacy prompt, `lookupError`, `notFoundRef`, `activeOrder` + `copiedShare` feedback. *(Note: lookup reads `localStorage("petfeb_orders")` only.)*

### Customer Authentication & Account

- **R11 — Customer Account (`/account`, `src/app/(public)/account/page.tsx` → `CustomerAccountClient.tsx`)**
  - *Query Params:* `mode` (`signin|register|verify|forgot|reset_password`), `next`, `verified=1`, `error` (`expired_link|invalid_or_expired_link`), `notice=already_verified`, `buy_small_payment`, `ref`.
  - *Signed-Out Internal Views (5 `viewMode`s) + Sidebar (Guest Cart Summary + How Verification Works):*
    1. `signin`: Email, Password (with Eye/EyeOff toggle), links to Register / Forgot / Verify.
    2. `register`: Full Name, Email, Phone, Password + Confirm Password (both with Eye/EyeOff toggles).
    3. `verify`: Email, 6-digit OTP input, optional dev OTP hint, local-dev-only bypass card, Resend with cooldown countdown.
    4. `forgot`: Email input → reset email notice.
    5. `reset_password`: New Password + Confirm Password (both with Eye/EyeOff toggles).
  - *Signed-In Dashboard Sections:* (1) Black Welcome Header + Sign Out, (2) `?verified=1` banner, (3) Buy Small KYC Card (`not_started` / `pending` with sub-states / `verified` / `rejected` + collapsible KYC submission form with ID type, ID number, document upload, optional address/state/employment/income), (4) `CustomerBuySmallDashboard` (callback payment banner, agreements awaiting deposit, active/completed agreements with 8-stat grid + progress bar + Installment Schedule & Payment History tables, Application Status History, Notifications with Mark Read), (5) Account Details card (read-only Name/Email/Phone — **no avatar upload UI yet**) + Order History (`localStorage("petfeb_orders")` filtered by email).

### Buy Small, Training, Blog, Projects, Contact

- **R12 — Buy Small (`/buy-small`, `src/app/(public)/buy-small/page.tsx` → `BuySmallCalculatorClient.tsx`)**
  - *Sections:* Hero (`buy_small.hero` + 4 metrics), How It Works (4 cards), Interactive Calculator (`#calculator`: product `<select>`, 30/40/50% deposit cards, weekly/biweekly/monthly segmented bar, installation `role="switch"`, Plan Breakdown + 3-col Installment Schedule Preview), Identity Verification steps (3 cards), 3 FAQs, Final CTA.
  - *Modal (`showApplyModal`, 4 internal views):* (1) `checkingAuth` loader, (2) Auth/KYC Gate (tailored for guest / `not_started` / `pending` / `rejected` → `/account?next=%2Fbuy-small`), (3) Application Form (`installState`, `address`, `customerNotes`, `agreeTerms`), (4) `submittedRef` confirmation screen.

- **R13 — Training Academy (`/training`, `src/app/(public)/training/page.tsx`)**
  - *Sections:* Hero (`training.hero`), 4 Training Programme cards, 6 Lab Competency cards, 6 Certification Pathway steps, 4 Workshop Photo cards, 4 `<details>` FAQs, Bottom Admissions CTA.

- **R14 — Blog Directory (`/blog`)** → Header, `BlogCatalog` (category pills syncing `?category=`, featured post 2-col card, 3-col remaining grid, empty state), Training CTA.
- **R15 — Blog Detail (`/blog/[slug]`)** → Header, 2-col Article (`ProjectHeroSlider` + body) + Sticky Sidebar (Top Stories + `BlogPostInteraction` copy-link share & CTAs), `RecentBlogPostsSection` (live search + 3 cards), Training CTA. Calls `notFound()`.
- **R16 — Project-Blog Hub (`/project-blog`)** → Header with URL `?view=all|projects|blog` segmented tabs, `ProjectsCatalog`, `BlogCatalog`, Bottom Installation CTA.
- **R17 — Projects Directory (`/projects`)** → Header, Featured Project (`ProjectHeroSlider`) + Top Projects Sidebar, `ProjectsCatalog` (category pills + region `<select>` + empty state), Training CTA. *(Static `PROJECTS_DATA`.)*
- **R18 — Project Detail (`/projects/[slug]`)** → Breadcrumb, H1, `ProjectHeroSlider`, Content Sections + optional inline galleries, Project Gallery, 2 Related Projects, Bottom CTA. Calls `notFound()`.
- **R19 — Contact (`/contact`)** → Hero (`contact.hero`), 3 Regional Office cards, 5-field `ContactForm` (fullName, Nigerian phone regex, 37-state select, 7-service select, message — **simulated 700ms submit**), 3 Direct Contact Channel cards.
- **R20 — Installation (`/installation`)** → Breadcrumb + Hero (`installation.hero` + 4 stats), 4 Engineering Pillars, 5 Deployment Steps, Scope Included vs Not Included, 5-field `InstallationForm` (simulated preview with explicit disclaimer + 10s auto-reset) + NEMSA Guarantee sidebar, 5 `<details>` FAQs.

### Staff Authentication (Standalone)

- **R21 — Staff Sign In (`/staff/login`)** → Wrapped in `AdminDeviceGuard` (blocks `<768px` & smartphone UAs). Return to Website bar, centered card (`max-w-[420px]`), `/api/logo`, `?logged_out=true` / `?activated=1` / `?reason=` banners (6 reasons), Email + Password (with Eye/EyeOff toggle) form, footer note.
- **R22 — Staff Activate (`/staff/activate`)** → Not wrapped in `AdminDeviceGuard`. Centered card (`max-w-md`) with 3 states: invalid/expired/used `?token=` error screen, valid token summary + activation form (ownership checkbox, Password min 10 + Confirm — *no visibility toggle*), or activated success screen linking to `/staff/login?activated=1`.

### Admin Portal (`/admin/*` — 31 Routes)

All 31 routes render inside `AdminLayout` (`AdminDeviceGuard` → `ToastProvider` → `AdminShell` with `AdminSidebar` + sticky `AdminHeader` featuring breadcrumbs, scoped `HeaderSearch`, Attention Queue bell dropdown, and `AccountMenu` with Change Password modal & Sign Out).

- **R23 — Overview (`/admin`):** Welcome header + up to 3 `QuickActionButton`s; 4-col Financial Summary strip (Super Admin / payment viewers; 4th cell placeholder); 4-col `OverviewSummaryCards`; Permitted Workspaces grid; 7/5 `AttentionQueueCard` (dismiss/restore) + `RecentActivityCard`. Shows "No access assigned" screen if staff has no roles/sections.
- **R24 — Notifications (`/admin/notifications`):** `PageHeader`, section filter tabs, Clear/Restore buttons, actionable notification rows with severity pills & dismiss `X`, empty state.
- **R25 — Transaction Overview (`/admin/transactions`):** Super Admin only. Custom header + `Today|This week|This month|Custom` date range bar + dev sample toggle; 4-col KPI row + 3-col KPI row; 4 CSS bar/progress charts (`Daily Sales`, `Weekly Purchases & Payments`, `Monthly Inflows vs Outflows`, `Best-Selling Products`); searchable/filterable Recent Transactions table (6 cols, no pagination). Dedicated `loading.tsx`.
- **R26 — Staff Management (`/admin/staff`):** Super Admin only. Custom header + 4-col summary strip + 2-tab switcher embedding `StaffDirectoryClient` and `RolesPermissionsClient` + `InviteStaffDialog`. Dedicated `loading.tsx`.
- **R27 — Team Overview (`/admin/team`):** `PageHeader` + Invite button, 3 KPI link cards, 8-domain Area Ownership Matrix, Recent Admin Activity list, `InviteStaffDialog`.
- **R28 — All Staff (`/admin/team/staff`):** `PageHeader` + Invite, 2 tabs (`Staff Members` 5-col table / `Invitations` 6-col table), Dept & Status filters, `Sheet` drawer, Quick Role/Dept `Dialog`, Resend Link `Dialog`, `ConfirmActionDialog`, `InviteStaffDialog`.
- **R29 — Staff Detail (`/admin/team/staff/[id]`):** Back link, `PageHeader` + Suspend/Deactivate/Reactivate buttons, 4-col Lifecycle strip, Department + Roles + Direct Permission Overrides form, Accountability History (20 logs), `ConfirmActionDialog`. Calls `notFound()`.
- **R30 — Roles & Permissions (`/admin/team/roles`):** `PageHeader` + Create Role, search, 6-col Roles table, Role Overview `Sheet` drawer, `2xl` Permission Matrix Editor `Dialog`, `ConfirmActionDialog`.
- **R31 — Staff Activity (`/admin/activity`):** `PageHeader` + Clear/Restore History (localStorage), search + 6 `Select` filters, 5-col table (`>=1024px`) / cards (`<1024px`), `Pagination` (15/page), Event Snapshot `Sheet` drawer, `ConfirmActionDialog`.
- **R32 — Inventory (`/admin/inventory`):** `PageHeader` + Settings, 6-item `MetricStrip`, 2 tabs: `Stock Levels` (search, sort, 6 filter pills, 7-col table/cards, `Pagination` 12/page) & `Movement History` (search, 2 selects, 7-col table/cards, `Pagination` 15/page); 4 dialogs (`PhysicalCount`, `StockAdjustment`, `ItemThreshold`, `GlobalSettings`) + `ItemMovementHistorySheet`.
- **R33 — Products List (`/admin/products`):** `PageHeader` + Add Product, 4-item `MetricStrip`, status tabs + search + `SortSelect`, 6-col table/cards, `Pagination` (10/page), Product Overview `Sheet` drawer, `ConfirmActionDialog`.
- **R34/R35 — New & Edit Product (`/admin/products/new`, `/admin/products/[id]`):** `PageHeader`, full product form (with SHS Compatibility Bundle selector, Technical Specs JSON, stock lock when inventory-verified), multi-image gallery uploader (and existing gallery grid + Compatible Accessories modal on edit). Calls `notFound()` on `[id]`.
- **R36 — CMS (`/admin/cms`):** *Unlinked from sidebar.* `PageHeader` + New Entry `Dialog`, search, inline JSON `EditRow` forms with `DeleteButton` and `useUnsavedChanges`.
- **R37 — Banners (`/admin/banners`):** Custom header with 3 count pills, filter bar, 4/8 split workspace (placement list + editor with `BannerPreviewFrame` [Draft/Live + Desktop/Tablet/Mobile preview], Desktop/Mobile dropzones with upload progress, Alt/CTA fields, Save/Publish/Unpublish/Restore Default), Revision History `Sheet`, `ConfirmActionDialog`.
- **R38–R40 — Journal (`/admin/blog`, `/new`, `/[id]`):** List (`PageHeader`, 3-item `MetricStrip`, tabs/search/sort, 5-col table/cards, `Pagination` 10/page, `Sheet` drawer) + Form (Title, Slug, Category, Status, Publish Date, Body, `AdminImageDropzone`). Calls `notFound()` on `[id]`.
- **R41–R43 — Testimonials (`/admin/testimonials`, `/new`, `/[id]`):** List (`PageHeader`, 3-item `MetricStrip`, tabs/search/sort, 4-col table/cards, `Pagination` 10/page, Quick-View `Dialog`) + Form (Author, Role/Location, Message, Status, `AdminImageDropzone` circular avatar). Calls `notFound()` on `[id]`.
- **R44 — Projects & Training (`/admin/other-updates`):** `PageHeader`, 2 tabs (`Projects` / `Training`), each 7/5 publisher form + items list + Quick-View `Dialog`.
- **R45–R51 — Buy Small Suite (`/admin/buy-small` + `/applications`, `/customers`, `/customers/[id]`, `/repaying`, `/upcoming`, `/completed`):** Shared `BuySmallSubnav` tab bar. Overview has two 4-item `MetricStrip`s + directory cards; `/applications` has 5-col `DataTable`, Reject `Dialog`, Quick-View `Sheet`; `/customers`, `/repaying`, `/completed` share 7-col `ActiveCustomersTable` + `Sheet`; `/upcoming` has bucket pills + 5-col `DataTable` + `Sheet`; `/customers/[id]` has 5/7 summary + financial ledger, 7-col Payment History table, 6-col Installment Schedule table, and Audit Timeline (calls `notFound()`).
- **R52–R53 — Verifications (`/admin/verifications`, `/admin/verifications/[id]`):** List has `PageHeader`, 4-item `MetricStrip`, tabs + lifecycle select + search, 6-col table/cards (no pagination), `Sheet` drawer, and 4 action modals. Detail `[id]` has 8/4 split: Stage 1/2/3 KYC diagnostics, 60s Signed Document Preview (image/PDF), Officer Controls (notes, approve, manual override, request replacement, reject), Events timeline, Applicant & Application details, and masked ID panel (calls `notFound()`).

---

## D. Responsive Behaviour Matrix

Breakpoints follow Tailwind CSS defaults (`sm`: 640px, `md`: 768px, `lg`: 1024px, `xl`: 1280px, `2xl`: 1536px).

| Page / Group | Desktop (`>=1280px`) | Tablet (`768–1279px`) | Mobile (`<768px`) | Known Responsive Issues |
|---|---|---|---|---|
| **Public Header (`Header.tsx`)** | Full 9-link nav (`xl:flex`), Cart + Avatar (signed-in) or Get Started (guest) | `1024–1279px`: compact 9-link nav (`lg:flex xl:hidden`); `768–1023px`: mobile bar + slide-down drawer | Logo + Avatar (if signed-in) + Cart + Hamburger opening full-width drawer | Drawer opens full-height; no visual bugs confirmed in code |
| **Homepage (`/`)** | `lg:grid-cols-5` metrics, 6/6 Buy Small, 3-col products & testimonials, 5/7 training | `sm:grid-cols-2` metrics (`1024+`: 5 cols), `md:grid-cols-2` products/testimonials | Stacked 1-col; hero secondary CTA hidden; metrics 2-col with 5th `col-span-2` | `AnimatedMetrics.tsx:85` orphan 5th cell at `640–1023px` |
| **About (`/about`)** | 5/7 Story (`440vh` sticky deck), sticky Mission/Vision, 7/5 TeamShowcase | `768–1023px`: 1-col Story, yet `440vh` scroll deck activates at `>=768px` | 1-col everywhere; `MilestoneCardDeck` falls back to vertical list; 2-col avatar dock | Hydration flash `<768px` (`MilestoneCardDeck.tsx:22`); potential text clip in `h-[300px]` deck cards at `768–1023px` |
| **Contact / Installation / Support / Training** | 3–6 col grids (`lg:grid-cols-4/5/6`), full hero banners (`460–540px`) + trust/stat bars | 2–3 col grids until `1024px` (`lg`) | 1-col (2-col for pathway/workshop photos), compact `h-[220px]` hero, secondary CTAs & stat bars hidden (`hidden sm:...`) | Verify `h-[220px]` mobile hero button crowding; `installation` 5-col steps narrow at `1024px` |
| **Shop (`/shop`)** | 12-col toolbar, 3-col products, 3-slot carousel, 6/6 Buy Small | 2-col products (`sm:grid-cols-2`) & 2-slot carousel (`md:grid-cols-2`) until `1024px` | 1-col toolbar, products & carousel; hero `h-[220px]` | `idx % 3 === 2` white card tint looks asymmetrical in 2-col tablet grid (`ShopCatalog.tsx:408`) |
| **Product Detail (`/shop/[slug]`)** | 6/6 sticky gallery (`h-[540px]`), 4-col highlights, 3-col appliances/related | Stacks to 1-col `<1024px`; 2-col appliances/recommended | Breadcrumb hidden; gallery `h-[380px]`, 2-col highlights, stacked action buttons | Verify 3-col trust strip (`AddToCartSection.tsx:635`) wrapping at 320–375px |
| **Cart (`/cart`) & Checkout (`/checkout`)** | 7/5 split (`lg:grid-cols-12`); sticky summary on checkout; Cart hero `lg:h-[680px]` | Stacks 1-col `<1024px`; form rows `sm:grid-cols-2` | 1-col; Cart hero `h-[180px]`, NEMSA badge hidden | Very tall desktop Cart hero (`680px`) pushes items below the fold |
| **Track Order (`/track-order`) & Buy Small (`/buy-small`)** | 5-col horizontal stepper / 7/5 calculator; tall heroes (`680–700px`) | 5-col stepper (`md:grid-cols-5`); Buy Small calculator stacks `<1024px` | 1–2 col stepper; Buy Small hero `h-[220px]`, secondary CTA & stats hidden | Verify 3-col frequency pills on 320px (`BuySmallCalculatorClient.tsx:514`) |
| **Account (`/account`)** | 7/5 auth layout; `max-w-5xl` dashboard with 4-col stats & 4/8 bottom split | Auth & bottom split stack `<1024px`; 2-col form & stat grids | 1-col; Buy Small tables scroll horizontally (`overflow-x-auto`) | 7-col Payment History table scroll affordance on mobile needs visual check |
| **Blog (`/blog`, `/project-blog`, `/projects`, `/projects/[slug]`)** | 2-col featured + 3-col grids; 8/4 featured project split | `md:grid-cols-2` grids until `1024px` | 1-col stacked; hero slider `h-56` | Full-width paragraphs on `/projects/[slug]` lack `max-w-prose` cap on 1440px |
| **Blog Detail (`/blog/[slug]`)** | `>=1440px`: 832px article + 47px gap + 471px sticky sidebar | **`1024–1439px`: OVERFLOWS** (`832+47+471+90 = 1440px` fixed `shrink-0` widths) | 1-col stacked, hero slider `h-[220px]` | **Confirmed Critical Overflow** at `1024–1439px` (`blog/[slug]/page.tsx:117-161`) |
| **Privacy (`/privacy`) & Terms (`/terms`)** | Centered `max-w-4xl`, row CTAs | Same | Stacked full-width CTAs | Placeholder pages only |
| **Staff Login (`/staff/login`)** | Centered `max-w-[420px]` card | Same (`>=768px`) | **Intentionally blocked** (`AdminDeviceGuard` → `AdminMobileRestricted`) | Intentional policy, not a defect |
| **Staff Activate (`/staff/activate`)** | Centered `max-w-md` card | Same | Accessible on mobile (no `AdminDeviceGuard`) | Works on mobile |
| **Admin Portal (`/admin/*`, 31 routes)** | `256px` collapsible sidebar, full breadcrumbs, `w-72` search, multi-col grids (`max-w-[1360px]`) | `1024–1279px`: `256px` sidebar (collapsible), intermediate crumbs hidden; `768–1023px`: `72px` icon rail + `w-72` slide-over drawer; list pages use cards (`lg:hidden`) or `overflow-x-auto` tables | **Intentionally blocked** (`<768px` & smartphone UAs → `AdminMobileRestricted` with Sign Out + Public Website link) | 6-item `MetricStrip` divider bug (`inventory`); 2x2 grid divider bug (`team/staff/[id]`); hover-only product gallery buttons on touch tablets |

---

## E. Shared Component Register & Design System

### 1. Existing Design System Snapshot (Do Not Modify)
- **Brand Colours (verified across `src/` & `docs/design-system.md`):**
  - Primary Green: `#7BB042` (368 occurrences — accents, badges, borders) | CTA Dark Green: `#47701E` (372 occurrences — primary buttons, hover `#3B5E18` / `#2F5212`, text-on-white `#3F6B1A` [225])
  - Secondary Amber: `#F5B82E` (128 occurrences — cart button, highlight panels, warnings `#8A5A00`)
  - Neutrals: White `#FFFFFF`, Public BG `#F8F9FA` / `#FBF9F8`, Admin BG `#F8F8F8`, Body Grey `#333333`, Secondary `#5C5C5C`, Muted `#767676`, Input Border `#8A8A8A`, Divider `#D9D9D9`, Black `#000000`
  - Functional: Error `#B3261E` / `#FCE8E6`, Info `#1F5FA8`
- **Typography (`src/app/layout.tsx`, `src/app/globals.css`):** Local fonts `Space Grotesk` (`--font-heading` / `font-heading`, weights 500/600/700) for headings, `Roboto` (`--font-body` / `font-sans`, weights 400/500/700) for body.
- **Radii (public frequency):** `rounded-[10px]` (106), `rounded-[24px]` (102), `rounded-[12px]` (88), `rounded-[16px]` (85), `rounded-[32px]` (56), `rounded-[20px]` (56).
- **Global Button Interaction (`src/app/globals.css:185-350+`):** Site-wide CSS left-to-right colour wipe (`.product-card-btn-slide` and automatic `:is(.btn-slide, button[class*="rounded"], a[class*="rounded"][class*="bg-"])` rules; opt-out via `.no-btn-slide`).
- **Icons:** `lucide-react` across both public and admin apps.

### 2. Core Reusable Components

| Component | Source File | Reused Across |
|---|---|---|
| `Header` | `src/components/public/Header.tsx` | All 20 `(public)` pages via `(public)/layout.tsx` |
| `Footer` | `src/components/public/Footer.tsx` | All 20 `(public)` pages via `(public)/layout.tsx` |
| `WhatsAppAiWidget` | `src/components/public/WhatsAppAiWidget.tsx` | All 20 `(public)` pages via `(public)/layout.tsx` |
| `HashScroller` / `RevealOnScroll` | `src/components/public/HashScroller.tsx`, `RevealOnScroll.tsx` | All 20 `(public)` pages via `(public)/layout.tsx` |
| `CustomerAvatar` | `src/components/public/CustomerAvatar.tsx` | `Header.tsx` *(missing from `CustomerAccountClient.tsx`)* |
| `BannerPicture` | `src/components/public/BannerPicture.tsx` | 13 pages/components (`/`, `/about`, `/contact`, `/installation`, `/support`, `/training`, `/shop`, `/projects`, `/blog`, `/blog/[slug]`, `CartClient`, `BuySmallCalculatorClient`, `TrackOrderClient`) |
| `ResponsiveMediaImage` | `src/components/shared/ResponsiveMediaImage.tsx` | 19 public & admin components/pages |
| `PublicStockBadge` | `src/components/public/PublicStockBadge.tsx` | `/shop/[slug]`, `/checkout`, `CartClient`, `HomeProductSection`, `ShopCatalog`, `AddToCartSection` |
| `ProductCardButton` | `src/components/public/ProductCardButton.tsx` | `HomeProductSection`, `ShopCatalog` *(not used on `/shop/[slug]` recommended cards)* |
| `ProjectHeroSlider` | `src/components/public/ProjectHeroSlider.tsx` | `/projects`, `/projects/[slug]`, `/blog/[slug]` |
| `ProjectsCatalog` / `BlogCatalog` | `src/components/public/ProjectsCatalog.tsx`, `BlogCatalog.tsx` | `/projects`, `/blog`, `/project-blog` |
| `HomeBuySmallBanner` | `src/components/public/HomeBuySmallBanner.tsx` | `/`, `/shop` |
| `PlaceholderPage` | `src/components/public/PlaceholderPage.tsx` | `/privacy`, `/terms` |
| Motion primitives (`ScrollReveal`, `StaggerChildren`, `CountUp`, `FloatingBounce`, `ScrollScale`, `useIsMobile`) | `src/components/motion/*.tsx` | `AnimatedMetrics`, `AnimatedPartners`, `HomeProductSection`, `motion/index.ts` |
| `AdminShell`, `AdminSidebar`, `AdminHeader` | `src/components/admin/admin-shell.tsx`, `admin-sidebar.tsx`, `admin-header.tsx` | All 31 `/admin/*` pages via `admin/layout.tsx` |
| `AdminDeviceGuard`, `AdminMobileRestricted` | `src/components/admin/admin-mobile-restricted.tsx` | `admin/layout.tsx`, `/staff/login` |
| Admin UI Kit (`PageHeader`, `MetricStrip`, `KpiCard`, `DataTable`, `Pagination`, `SortSelect`, `StatusBadge`, `StatusBanner`, `FormField`, `SubmitButton`, `DeleteButton`, `QuickActionButton`, `EmptyState`, `ErrorState`, `LoadingState`, `KpiGridSkeleton`, `TableSkeleton`, `AdminThumbnail`, `useUnsavedChanges`) | `src/components/admin/ui.tsx` | Used across nearly all 31 `/admin/*` routes |
| `ToastProvider` / `useToast` | `src/components/admin/toast.tsx` | `admin/layout.tsx` + 18 admin client components |
| `Dialog`, `Sheet`, `Select` | `src/components/ui/dialog.tsx`, `sheet.tsx`, `select.tsx` | Admin dialogs (12+ consumers), slide-over drawers (11 consumers), and styled selects (5 consumers) |
| `ConfirmActionDialog` | `src/components/admin/confirm-action-dialog.tsx` | 8 admin list/detail/manager components |
| `AdminImageDropzone` | `src/components/admin/admin-image-dropzone.tsx` | `product-form`, `blog-form`, `testimonial-form`, `other-updates-editor` |
| `BuySmallSubnav`, `BuySmallStatusPill`, `ActiveCustomersTable` | `src/components/admin/buy-small/*` | All 7 `/admin/buy-small/*` routes |
| `StockStatusBadge` | `src/components/admin/inventory/stock-status-badge.tsx` | `products-list`, `inventory-manager`, `movement-history-table`, stock dialogs |
| `InviteStaffDialog`, `StaffBadge` | `src/components/admin/team/*` | `/admin/staff`, `/admin/team`, `/admin/team/staff`, `/admin/team/staff/[id]` |
| Context Providers | `src/lib/cart-context.tsx`, `src/context/CustomerSessionContext.tsx` | `(public)/layout.tsx` |

### 3. Unused / Unreferenced Components (Confirmed 0 Imports)
- **Public (6):** `AboutClosingCta.tsx`, `AboutFeaturedStory.tsx`, `AboutHowWeWork.tsx`, `AboutImpactSection.tsx`, `HeroModal.tsx`, `TestimonialCarousel.tsx`
- **Motion (1):** `SceneHandoff.tsx`
- **Admin (4):** `bottom-cards.tsx`, `content-overview-chart.tsx`, `inventory-alerts-card.tsx`, `recent-verifications-card.tsx`

---

## F. Navigation and Access Matrix

### 1. Enforcement Layers
- **Middleware (`src/middleware.ts` → `src/lib/supabase/middleware.ts`):** Refreshes Supabase session cookies globally; intercepts `/admin/*` only. Unauthenticated, non-staff, suspended/inactive, or stale `session_version` users are signed out and redirected to `/staff/login?next=...` or `/staff/login?reason=...`.
- **Server-Side Guards:**
  - Customer: `getVerifiedCustomer()` / `requireVerifiedCustomer()` / `requireKycApprovedCustomer()` (`src/lib/customer-session.ts`). Never gates public browsing, cart, or guest checkout.
  - Staff: `requireStaff()`, `requireSuperAdmin()`, `requireSection()`, `requirePermission()`, `requireAnyPermission()`, `requireAnyBuySmallPermission()` (`src/lib/session.ts`) — calls Next.js `forbidden()` (except `/admin/activity` which calls `redirect("/admin")`).

### 2. Navigation Entry Points & Unlinked Routes

| Navigation Area | Linked Routes | Routes Exist But Not Directly Linked |
|---|---|---|
| **Public Header (`Header.tsx`)** | `/`, `/shop`, `/buy-small`, `/projects`, `/training`, `/blog`, `/about`, `/support`, `/contact`, `/cart`, `/account?mode=register` (guest CTA) or `/account` (signed-in avatar) | `/installation` *(previously linked from Header CTA; now reachable via Footer & homepage/support/projects CTAs)*, `/project-blog` *(direct URL only — not linked in Header or Footer)*, `/track-order` *(Footer & Cart/Account)*, `/checkout` *(from Cart)*, `/privacy` & `/terms` *(Footer only)* |
| **Public Footer (`Footer.tsx`)** | `/`, `/about`, `/projects`, `/training`, `/blog`, `/contact`, `/shop` (+ category queries), `/buy-small`, `/installation`, `/support` (+ `#faqs`), `/account`, `/track-order`, `/privacy`, `/terms` | `/project-blog` *(not linked in Header or Footer)* |
| **Staff Auth** | `/staff/login` (direct URL + middleware redirect + `/admin/login` 308 redirect), `/staff/activate` (invitation email link only) | Intentionally excluded from public Header/Footer and `robots.txt` |
| **Admin Sidebar (`admin-sidebar.tsx`)** | **Overview:** `/admin`, `/admin/transactions` *(Super Admin)*, `/admin/staff` *(Super Admin)*, `/admin/notifications`<br>**Commerce:** `/admin/products`, `/admin/inventory`<br>**Customers:** `/admin/verifications`, `/admin/buy-small`<br>**Publishing:** `/admin/blog`, `/admin/testimonials`, `/admin/banners`, `/admin/other-updates`<br>**Team & Governance:** `/admin/team`, `/admin/team/staff`, `/admin/team/roles`, `/admin/activity` | **`/admin/cms`** *(intentionally removed from sidebar — direct URL only)*. Detail/create sub-routes (`/new`, `/[id]`) and Buy Small sub-tabs are reached via parent list/subnav.<br>**Duplication:** Super Admins see both `/admin/staff` (Overview) and `/admin/team*` (Team & Governance) exposing the same staff/roles clients. |

---

## G. UI Refinement Backlog

All items in **Critical**, **High**, and **Medium** are **confirmed in source code** with file:line citations. Items requiring live browser inspection are separated into **Section H**.

### 1. Critical UI Defects (Confirmed)
1. **Header does not update on customer login/logout/verification without manual refresh** — `src/components/public/CustomerAccountClient.tsx` never imports `useCustomerSession()` or calls `refreshCustomer()` (0 callers across `src/`), leaving `<Header />` stale after auth transitions.
2. **Customer profile-photo upload/replace/remove UI is missing on `/account`** — Server actions exist (`src/app/actions/customer-avatar.ts`) and `CustomerAvatar.tsx:12` references account-page upload, but `CustomerAccountClient.tsx` renders no avatar or upload/remove controls.
3. **Horizontal overflow on `/blog/[slug]` at 1024px–1439px** — `src/app/(public)/blog/[slug]/page.tsx:117-161` uses fixed `lg:w-[832px] shrink-0` + `lg:gap-[47px]` + `lg:w-[471px] shrink-0` + `lg:px-[45px]` (`1440px` min width) without `overflow-x-clip`.
4. **VAT / Grand Total discrepancy between `/cart` and `/checkout`** — `CartClient.tsx:151` adds `+ vat` (7.5%) to `finalPayable`, while `checkout/page.tsx:230-231` excludes `+ vat` (commenting it is already included), causing a ~7.5% total drop between Cart and Checkout.
5. **Checkout button label contradicts mock wire-transfer execution** — `checkout/page.tsx:1501` reads `"Pay {grandTotal} with Paystack"`, while `handlePlaceOrder` (`checkout/page.tsx:722-779`) creates a localStorage mock order and displays Zenith Bank wire transfer details.
6. **Public homepage hero `<video>` references a non-existent file** — `src/app/(public)/page.tsx:89` points to `/videos/HERO%20VIDEO.MOV` (folder contains `hero-video.mov` and `hero-bg.mp4`).

### 2. High-Priority Improvements (Confirmed)
7. **Admin-facing warning leaked to public shoppers** — `AddToCartSection.tsx:343-348` displays `"Flagged for Admin Attention — Please assign an accessory in the Admin Dashboard"` on `/shop/[slug]` if an SHS product has no bundle.
8. **Invalid nested `<main>` landmark on `/about`** — `src/app/(public)/about/page.tsx:125` renders `<main>` inside `(public)/layout.tsx`'s `<main>`.
9. **Keyboard-inaccessible FAQ accordions on `/buy-small`** — `BuySmallCalculatorClient.tsx:769-777` uses clickable `<div>`s without `role="button"`, `tabIndex`, keyboard handler, or `aria-expanded`.
10. **Global `ArrowLeft`/`ArrowRight` hijack on `/about`** — `TeamShowcase.tsx:71-93` attaches a `window` keydown listener calling `e.preventDefault()` even when off-screen.
11. **Missing password visibility toggles & label associations on `/staff/activate`** — `StaffActivateForm.tsx:164-191` lacks show/hide eye toggles, `htmlFor`/`id` links, `autoComplete="new-password"`, and `role="alert"` on errors.
12. **Admin table row-click collisions (`stopPropagation` missing)** — Clicking action buttons/links inside clickable rows opens drawers simultaneously in `applications-table.tsx:205-239`, `active-customers-table.tsx:89-94,194-200`, `upcoming-payments-table.tsx:52-57`, and `verifications-list.tsx:583-588`.
13. **Duplicated Staff Management navigation (`/admin/staff` vs `/admin/team/*`)** — Super Admins see two separate sidebar entries exposing the exact same directory & roles components.
14. **Broken `/admin/activity` breadcrumb for non-team staff** — `admin-header.tsx:289` links "Team & Permissions" to `/admin/team`, which 403s for staff with only `activity_logs.view`.
15. **Contact & HomeContact forms are client-only mocks without backend persistence** — `HomeContactForm.tsx:19-22` (also missing `htmlFor`/`id`) and `ContactForm.tsx:109-118` simulate submission with no disclaimer; `/contact` also ignores `?service=training&program=...` passed by `/training`.
16. **Missing custom `not-found.tsx` and public `error.tsx`** — No branded 404 or public error recovery page exists in `src/app/`.
17. **Cart Warehouse Pickup (`₦0`) dropped on `/checkout`** — `checkout/page.tsx:108-126` ignores `id: "pickup"` from `petfeb_cart_preferences` and defaults to Lagos (`₦25,000`).
18. **22 MB fallback blog image** — `src/lib/public-data.ts:344` references `public/figma-assets/blog-ph-expansion.png` (22.0 MB).
19. **Placeholder legal pages** — `/privacy` and `/terms` render `PlaceholderPage` with no real legal copy.
20. **`/track-order` "Buy Small plan" tab & hardcoded mock telemetry** — `TrackOrderClient.tsx:193-205,242,257-293` reads `localStorage("petfeb_orders")` for both tabs and displays hardcoded dates/driver/engineer/installation status.

### 3. Medium-Priority Improvements (Confirmed)
21. **Admin Inventory visual & layout bugs** — 6-item `MetricStrip` lacks row divider (`inventory-manager.tsx:184-239` + `ui.tsx:387,392`); double-bordered `EmptyState` (`inventory-manager.tsx:344-350`, `movement-history-table.tsx:120-126`); double-bordered/padded `Pagination` (`inventory-manager.tsx:578-585`, `movement-history-table.tsx:246-253`); lighter `#7BB042` primary buttons with white text (`inventory-manager.tsx:452`, dialogs) vs standard `#47701E`.
22. **Admin Staff Detail 2x2 grid divider bug on tablet** — `staff-detail-client.tsx:159` (`grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x`).
23. **Admin `/admin/staff/loading.tsx` skeleton mismatch** — Renders 3 KPI skeletons (`staff/loading.tsx:12`) while the page renders 4 summary cards (`staff-management-client.tsx:92`).
24. **Missing pagination on admin lists** — `/admin/verifications`, `/admin/transactions` (Recent Transactions), `/admin/team/staff`, `/admin/team/roles`, `/admin/cms`, `/admin/notifications`.
25. **Inconsistent admin headers & toast feedback** — `banners-manager.tsx`, `staff-management-client.tsx`, and `transaction-overview-client.tsx` use custom headers instead of `PageHeader`; `banners-manager.tsx` uses inline feedback instead of `useToast()`.
26. **`?category=` URL collision on `/project-blog`** — `ProjectsCatalog` and `BlogCatalog` both read/write `?category=` on the same page (`project-blog/page.tsx:20,119,146`).
27. **Accessibility gaps across public forms & modals** — Missing `Escape` key close on `AnniversaryCarousel` (`373-414`), `ProductMediaGallery` (`182-251`), and `BuySmallCalculatorClient` (`841-847`) modals; missing `htmlFor`/`id` on `CartClient.tsx:1003` and `BuySmallCalculatorClient.tsx:423,467,511`; missing `role="radiogroup"` on `InstallationForm.tsx:231` and `checkout/page.tsx:1234`; missing `role="tablist"` on `TrackOrderClient.tsx:364`; `ProjectHeroSlider.tsx:42` ignores `prefers-reduced-motion`; `CartClient.tsx:1040` `sr-only` checkbox lacks focus ring.
28. **Missing `/account` page metadata** — `src/app/(public)/account/page.tsx` exports no `metadata`, inheriting the homepage title.
29. **Footer `tel:` href hardcoded** — `Footer.tsx:214` hardcodes `tel:+2348135854054` instead of using dynamic `contactPhone`.
30. **Inconsistent button & naming conventions** — `/shop/[slug]` recommended cards use plain black `<Link>` instead of `ProductCardButton`; sidebar says "Journal" while `blog-form.tsx` says "blog post"; `staff-login-form.tsx`, `admin-mobile-restricted.tsx`, `StaffActivateForm.tsx`, and `admin/forbidden.tsx` use inline `style={{ fontFamily: "'Space Grotesk', sans-serif" }}` instead of `font-heading`.
31. **Non-clickable blog card images & broken `resolveMediaUrl`** — `BlogCatalog.tsx:244-273` only links the `<h3>` title (not cover image); `RecentBlogPostsSection.tsx:97` uses raw `post.cover_image` instead of `resolveMediaUrl()`.
32. **Checkout summary & logistics hub display bugs** — `checkout/page.tsx:1205,1613` labels Rivers/other states as `"Lagos Central"`, and `1619-1627` displays a green `"Certified Turnkey Installation"` row even when `wantsInstaller === false`.
33. **`/admin/products` Buy Small link drops `?deposit=`** — `AddToCartSection.tsx:625` links to `/buy-small?product=${slug}` without passing `&deposit=${depositPct}`.
34. **11 unused components in `src/components/`** — Dead code candidates (`AboutClosingCta`, `AboutFeaturedStory`, `AboutHowWeWork`, `AboutImpactSection`, `HeroModal`, `TestimonialCarousel`, `SceneHandoff`, `bottom-cards`, `content-overview-chart`, `inventory-alerts-card`, `recent-verifications-card`).

### 4. Minor Visual Polish & Copy Fixes (Confirmed)
35. **Copy typos & copy-paste mismatches:**
    - `"Weather you're starting out"` (`(public)/page.tsx:179`, `blog/[slug]/page.tsx:265`)
    - `"See Our Buy Small Works"` (`HomeBuySmallBanner.tsx:87`)
    - `"Min, Order : 1unit"` (`HomeProductSection.tsx:158`)
    - `"Some interesting Fact About Us"` (`AnimatedMetrics.tsx:48`)
    - `"Stay in touch with Us Contact Information"` (`(public)/page.tsx:345`)
    - `"Petfeb's"` vs `"Pet-Feb"` (`InstallationForm.tsx:171`)
    - `RecentBlogPostsSection.tsx:63-69` intro copy describes solar hardware instead of blog posts; decorative `<ChevronRight />` on line 88 is not interactive.
36. **Static 3-dot indicator on non-carousel image** (`about/page.tsx:358-362`).
37. **Invalid Tailwind class `[&_summary::-webkit-details-marker]:none`** on `training/page.tsx:503` (should be `:hidden` + `list-none`).
38. **Asymmetrical 2-col card tint on `/shop` tablet** (`ShopCatalog.tsx:408`, `idx % 3 === 2`).
39. **`AnimatedMetrics` 5th metric orphan cell at `640–1023px`** (`AnimatedMetrics.tsx:85`).
40. **Unused code cleanup:** `ProductFaqSection.tsx:16` (`productName`), `applications-table.tsx:10` (`X`), `ui.tsx:550-551` (`progressSegments`/`progressTone`), dead `<span className="hidden" />` in `products-list.tsx:757`, `blog-list.tsx:508`, `testimonials-list.tsx:507`.

---

## H. Missing Information (Requires Browser / Live Verification)

The following cannot be confirmed from static source code alone and should be verified in a real browser across Desktop (`1440px` / `1280px`), Tablet (`1024px` / `768px`), and Mobile (`390px` / `320px`):

1. **Controlled `<Select name="status">` + submit `onClick` race** in `product-form.tsx:666-682`, `blog-form.tsx:132-148`, and `testimonial-form.tsx:116-132`: confirm whether clicking "Publish" while status is "Draft" reliably submits `status="published"` in `FormData` under React 19 batching.
2. **Mobile hero (`h-[220px]`) button & text fit** on `/contact`, `/installation`, `/support`, `/training`, `/shop`, and `/buy-small` at `320px–390px` widths.
3. **Tablet portrait (`768–1023px`) horizontal table scrolling & column clipping** on admin pages without stacked card fallbacks (`team/staff`, `team/roles`, `transactions`, `buy-small/*` `DataTable`, `buy-small/customers/[id]`).
4. **Touch-tablet usability** of hover-only product gallery controls (`opacity-0 group-hover:opacity-100` in `product-form.tsx:727`) and carousel arrows (`ProjectHeroSlider`).
5. **Contrast verification** of white text on `#7BB042` buttons in Inventory dialogs/tables and `.product-card-btn-slide` hover states against WCAG AA (4.5:1).
6. **Narrow mobile (`320–375px`) text wrapping** in `AddToCartSection` 3-col trust strip, `BuySmallCalculatorClient` 3-col frequency pills, and `HomeBuySmallBanner` `<select>` options.
7. **`MilestoneCardDeck` card height (`h-[300px] overflow-hidden`)** at `768–1023px` and sticky Mission/Vision header overlap against the sticky `Header` height.
8. **Live Supabase data & external assets:** External `framerusercontent.com` image availability (`/training`, fallback product images), live social handle links in `Footer.tsx`, `other-updates-editor.tsx` immediate list refresh after publish, and `CustomerAvatar` signed-URL rendering once the remote `customer-avatars` bucket & `profiles.avatar_path` column are provisioned.
9. **Admin `hasPermission` calls omitting `user.isSuperAdmin`** in `buy-small/page.tsx:30`, `applications/page.tsx:15-16`, `customers/[id]/page.tsx:33`, and `buy-small-subnav.tsx:55-59` — verify Super Admin `user.permissions` hydration at runtime.
10. **Admin 60-second signed document URL expiry** on `/admin/verifications/[id]` when reviewing documents for longer than 60 seconds.
