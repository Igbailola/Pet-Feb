/**
 * Automated verification for Phase 2E.1 Admin Dashboard UI Redesign & Device Experience:
 * - Mobile vs Tablet vs Desktop device detection (isMobileAdminDeviceFromHeaders)
 * - Application-level mobile restriction copy, logo, and non-exposure of dashboard markup
 * - Website Content -> Transaction Overview navigation replacement + public.site_content preservation
 * - Super Admin RBAC enforcement on /admin/transactions and financial summary isolation
 * - Financial data integrity (zero fabricated outflows/profit, dev-only preview blocked in production)
 * - Admin login screen redesign (Pet-Feb logo, ShieldCheck removed, loginAction preserved)
 *
 * Run: npx tsx scripts/test-admin-redesign.ts
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  ADMIN_MOBILE_MIN_WIDTH_PX,
  ADMIN_MOBILE_RESTRICTED_MESSAGE,
  isMobileAdminDeviceFromHeaders,
} from "../src/lib/admin-device";
import {
  buildDevPreviewTransactionSnapshot,
  resolveTransactionFilterWindow,
  type TransactionOverviewSnapshot,
} from "../src/lib/transaction-overview-queries";

const root = process.cwd();
let passed = 0;
let failed = 0;

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL  ${name}`);
    console.error(err);
  }
}

async function run() {
  console.log("=== PET-FEB PHASE 2E.1: ADMIN UI REDESIGN & DEVICE EXPERIENCE SUITE ===\n");

  await test("1. Mobile handset UAs and Sec-CH-UA-Mobile=?1 are blocked while iPad, Android tablets, and Desktop pass", () => {
    // iPhone Safari -> blocked
    const iphoneHeaders = new Headers({
      "user-agent":
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
    });
    assert.equal(isMobileAdminDeviceFromHeaders(iphoneHeaders), true);

    // Android Chrome phone -> blocked
    const androidPhoneHeaders = new Headers({
      "user-agent":
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36",
      "sec-ch-ua-mobile": "?1",
    });
    assert.equal(isMobileAdminDeviceFromHeaders(androidPhoneHeaders), true);

    // iPadOS tablet -> allowed
    const ipadHeaders = new Headers({
      "user-agent":
        "Mozilla/5.0 (iPad; CPU OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
    });
    assert.equal(isMobileAdminDeviceFromHeaders(ipadHeaders), false);

    // Android tablet (no 'Mobile' token) -> allowed
    const androidTabletHeaders = new Headers({
      "user-agent":
        "Mozilla/5.0 (Linux; Android 13; SM-X700) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
      "sec-ch-ua-mobile": "?0",
    });
    assert.equal(isMobileAdminDeviceFromHeaders(androidTabletHeaders), false);

    // macOS Desktop Chrome -> allowed
    const desktopHeaders = new Headers({
      "user-agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
      "sec-ch-ua-mobile": "?0",
    });
    assert.equal(isMobileAdminDeviceFromHeaders(desktopHeaders), false);
    assert.equal(ADMIN_MOBILE_MIN_WIDTH_PX, 768);
  });

  await test("2. Mobile restricted screen uses exact stakeholder copy, Pet-Feb logo, and application-level unmounting", () => {
    assert.equal(
      ADMIN_MOBILE_RESTRICTED_MESSAGE,
      "Pet-Feb Admin Portal is designed for desktop and tablet devices. Please access the portal using a computer or tablet for the complete management experience."
    );

    const guardSrc = readFileSync(
      join(root, "src/components/admin/admin-mobile-restricted.tsx"),
      "utf8"
    );
    const adminLayoutSrc = readFileSync(
      join(root, "src/app/(admin)/admin/layout.tsx"),
      "utf8"
    );
    assert.ok(guardSrc.includes('src="/api/logo"'));
    assert.ok(guardSrc.includes('href="/"'));
    assert.ok(guardSrc.includes("if (serverIsMobile || isMobileViewport)"));
    assert.ok(adminLayoutSrc.includes("if (isMobileAdminDeviceFromHeaders(headersList))"));
    assert.ok(adminLayoutSrc.includes("<AdminMobileRestricted showSignOut />"));
  });

  await test("3. Sidebar replaces Website Content with Super-Admin-gated Transaction Overview while preserving public.site_content", () => {
    const sidebarSrc = readFileSync(
      join(root, "src/components/admin/admin-sidebar.tsx"),
      "utf8"
    );
    assert.equal(sidebarSrc.includes('href: "/admin/cms"'), false);
    assert.equal(sidebarSrc.includes('label: "Website Content"'), false);
    assert.ok(sidebarSrc.includes('href: "/admin/transactions"'));
    assert.ok(sidebarSrc.includes('label: "Transaction Overview"'));
    assert.ok(sidebarSrc.includes("...(user.isSuperAdmin"));

    // Underlying public CMS & routes remain intact
    assert.equal(existsSync(join(root, "src/app/(admin)/admin/cms/page.tsx")), true);
    assert.equal(existsSync(join(root, "src/app/actions/cms.ts")), true);
    const publicDataSrc = readFileSync(join(root, "src/lib/public-data.ts"), "utf8");
    assert.ok(publicDataSrc.includes('.from("site_content")'));
  });

  await test("4. Transaction Overview enforces requireSuperAdmin() server-side and Dashboard separates financial vs operational sections", () => {
    const txPageSrc = readFileSync(
      join(root, "src/app/(admin)/admin/transactions/page.tsx"),
      "utf8"
    );
    assert.ok(txPageSrc.includes("await requireSuperAdmin()"));

    const dashPageSrc = readFileSync(
      join(root, "src/app/(admin)/admin/page.tsx"),
      "utf8"
    );
    assert.equal(dashPageSrc.includes('href="/admin/cms"'), false);
    assert.ok(dashPageSrc.includes("(user.isSuperAdmin || canViewBuySmallFinance)"));
    assert.ok(dashPageSrc.includes("Financial Summary"));
    assert.ok(dashPageSrc.includes("Operational Summary"));
  });

  await test("5. Transaction time windows resolve accurately and unapproved financial metrics never fabricate numbers", () => {
    const refNow = new Date("2026-11-26T11:00:00.000Z"); // Thursday 12:00 WAT
    const todayW = resolveTransactionFilterWindow({ range: "today" }, refNow);
    assert.equal(todayW.fromInput, "2026-11-26");
    assert.equal(todayW.toInput, "2026-11-26");

    const weekW = resolveTransactionFilterWindow({ range: "week" }, refNow);
    assert.equal(weekW.fromInput, "2026-11-23"); // Monday
    assert.equal(weekW.toInput, "2026-11-26");

    const monthW = resolveTransactionFilterWindow({ range: "month" }, refNow);
    assert.equal(monthW.fromInput, "2026-11-01");
    assert.equal(monthW.toInput, "2026-11-26");

    // Swapped custom dates normalize cleanly
    const customW = resolveTransactionFilterWindow(
      { range: "custom", from: "2026-11-20", to: "2026-11-05" },
      refNow
    );
    assert.equal(customW.fromInput, "2026-11-05");
    assert.equal(customW.toInput, "2026-11-20");

    const mockLive: TransactionOverviewSnapshot = {
      isPreview: false,
      schemaPending: false,
      loadError: null,
      filter: monthW,
      availability: {
        buySmallLedgerReady: true,
        ordinaryOrdersLedgerReady: false,
        outflowsLedgerReady: false,
        monthlyProfitFormulaApproved: false,
      },
      summary: {
        salesTodayAmount: 0,
        salesTodayCount: 0,
        periodPurchasesCount: 0,
        periodPurchasesContractValue: 0,
        successfulPaymentsCount: 0,
        successfulPaymentsAmount: 0,
        pendingPaymentsCount: 0,
        pendingPaymentsAmount: 0,
        scheduledInstallmentsPendingCount: 0,
        totalInflowsAmount: 0,
        totalOutflowsAmount: null,
        monthlyProfitAmount: null,
      },
      dailySales: [{ dateKey: "2026-11-26", label: "26 Nov", inflowAmount: 0, paymentCount: 0 }],
      weeklyPerformance: [
        {
          weekKey: "w-0",
          label: "20 Nov – 26 Nov",
          purchasesCount: 0,
          purchasesValue: 0,
          paymentsCount: 0,
          paymentsAmount: 0,
        },
      ],
      monthlyPerformance: [
        {
          monthKey: "2026-11",
          label: "Nov 2026",
          inflowsAmount: 0,
          outflowsAmount: null,
          transactionsCount: 0,
        },
      ],
      bestSellingProducts: [],
      highestInflowMonths: [],
      highestOutflowMonths: null,
      recentTransactions: [],
    };

    const devPreview = buildDevPreviewTransactionSnapshot(mockLive);
    assert.equal(devPreview.isPreview, true);
    // Monthly profit must NEVER be fabricated even in dev preview
    assert.equal(devPreview.summary.monthlyProfitAmount, null);

    // Production unconditionally disables preview snapshots
    const prevEnv = process.env.NODE_ENV;
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    try {
      const prodAttempt = buildDevPreviewTransactionSnapshot(mockLive);
      assert.equal(prodAttempt.isPreview, false);
      assert.equal(prodAttempt.summary.totalInflowsAmount, 0);
      assert.equal(prodAttempt.summary.totalOutflowsAmount, null);
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = prevEnv;
    }
  });

  await test("6. Admin login replaces ShieldCheck icon with Pet-Feb logo and preserves loginAction", () => {
    const loginPageSrc = readFileSync(
      join(root, "src/app/staff/login/page.tsx"),
      "utf8"
    );
    const loginFormSrc = readFileSync(
      join(root, "src/components/admin/staff-login-form.tsx"),
      "utf8"
    );
    assert.equal(loginPageSrc.includes("ShieldCheck"), false);
    assert.equal(loginFormSrc.includes("ShieldCheck"), false);
    assert.ok(loginFormSrc.includes('src="/api/logo"'));
    assert.ok(loginFormSrc.includes("loginAction"));
  });

  await test("7. Staff Management (/admin/staff) enforces requireSuperAdmin() and is gated in sidebar & dashboard", () => {
    const staffPageSrc = readFileSync(
      join(root, "src/app/(admin)/admin/staff/page.tsx"),
      "utf8"
    );
    assert.ok(staffPageSrc.includes("await requireSuperAdmin()"));
    assert.ok(staffPageSrc.includes("getTeamManagementBundle"));

    const sidebarSrc = readFileSync(
      join(root, "src/components/admin/admin-sidebar.tsx"),
      "utf8"
    );
    assert.ok(sidebarSrc.includes('href: "/admin/staff"'));
    assert.ok(sidebarSrc.includes('label: "Staff Management"'));

    const headerSrc = readFileSync(
      join(root, "src/components/admin/admin-header.tsx"),
      "utf8"
    );
    assert.ok(headerSrc.includes('pathname.startsWith("/admin/staff")'));

    const dashSrc = readFileSync(
      join(root, "src/app/(admin)/admin/page.tsx"),
      "utf8"
    );
    assert.ok(dashSrc.includes('href: "/admin/staff"'));
  });

  console.log(`\nAdmin Redesign Verification Summary: ${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
