/**
 * Automated Verification Suite for Staff Management, Granular RBAC, Onboarding,
 * Immediate Lockout, KYC Reviewer Attribution Snapshots, Banner Permission Bridge,
 * and Accessible Dialog/Sheet Contracts.
 *
 * Run: npx tsx scripts/test-staff-rbac.ts
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { DEMO_USERS } from "./demo-users";
import { hasAnyPermission, hasPermission } from "@/lib/rbac";
import {
  ALL_GRANULAR_PERMISSIONS,
  INITIAL_ROLE_TEMPLATES,
  PERMISSION_CATALOG,
} from "@/services/staff/permissions";
import {
  deriveLegacySectionsFromPermissions,
  generateInvitationToken,
  hashInvitationToken,
} from "@/services/staff/invitations";
import {
  canAccessAnyBannerPlacement,
  canManageBannerPlacement,
  canPerformBannerAction,
  resolveBannerUiPermissions,
} from "@/services/banners/placements";
import {
  isStaffSessionSecretConfigured,
  signStaffSessionVersion,
  verifyStaffSessionVersion,
} from "@/lib/staff-session-token";
import {
  checkSlidingWindowRateLimit,
  clearRateLimitStateForTests,
  releaseSlidingWindowRateLimitHit,
} from "@/lib/rate-limit";

const root = process.cwd();
let passed = 0;
let failed = 0;

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    console.log(`  PASS  ${name}`);
    passed++;
  } catch (err) {
    console.error(`  FAIL  ${name}`);
    console.error("       ", err instanceof Error ? err.message : err);
    failed++;
  }
}

const MIGRATIONS = [
  "supabase/migrations/20261006000001_data_model_and_admin_sections.sql",
  "supabase/migrations/20261006000002_media_storage.sql",
  "supabase/migrations/20261006000003_activity_log_and_product_availability.sql",
  "supabase/migrations/20261008000001_verification_submission_details.sql",
  "supabase/migrations/20261113000001_product_compatibility_bundle.sql",
  "supabase/migrations/20261118000001_customer_verification_and_kyc_storage.sql",
  "supabase/migrations/20261121000001_least_privilege_grants_and_hardening.sql",
  "supabase/migrations/20261122000001_buy_small_agreements_payments_and_rbac.sql",
  "supabase/migrations/20261122000002_kyc_document_detection_and_authenticity.sql",
  "supabase/migrations/20261123000001_banner_placements_and_versions.sql",
  "supabase/migrations/20261124000001_staff_rbac_invitations_and_accountability.sql",
];

async function setupDb() {
  const db = new PGlite();
  await db.exec(`
    create schema auth;
    create table auth.users (
      id uuid primary key,
      email text,
      email_confirmed_at timestamptz,
      raw_user_meta_data jsonb default '{}'::jsonb
    );
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create role anon; create role authenticated; create role service_role bypassrls;
    grant usage on schema auth to anon, authenticated, service_role;
    grant execute on function auth.uid() to anon, authenticated, service_role;

    create schema storage;
    create table storage.buckets (
      id text primary key, name text, public boolean,
      file_size_limit bigint, allowed_mime_types text[]
    );
    create table storage.objects (
      id uuid primary key default gen_random_uuid(),
      bucket_id text, name text, owner uuid
    );
    create function storage.foldername(name text) returns text[] language sql immutable as
      $$ select string_to_array(name, '/') $$;
    alter table storage.objects enable row level security;
    grant usage on schema storage to anon, authenticated;
    grant select, insert, update, delete on storage.objects to anon, authenticated;
    grant execute on function storage.foldername(text) to anon, authenticated;
  `);

  for (const rel of MIGRATIONS) {
    await db.exec(readFileSync(join(root, rel), "utf8"));
  }
  for (const u of DEMO_USERS) {
    await db.query("insert into auth.users (id, email) values ($1, $2)", [u.id, u.email]);
  }
  await db.exec(readFileSync(join(root, "supabase/seed.sql"), "utf8"));
  // Explicitly confirm seed UID_SUPER as Super Admin (never inferred from 6 legacy sections)
  await db.query(`
    insert into public.staff_user_roles(user_id, role_id)
    select '${UID_SUPER}', id from public.staff_roles where slug = 'super_admin'
    on conflict do nothing
  `);
  return db;
}

async function asUser<T = Record<string, unknown>>(
  db: PGlite,
  uid: string | null,
  sql: string
): Promise<T[]> {
  await db.exec(`select set_config('request.jwt.claim.sub', '${uid ?? ""}', false)`);
  await db.exec(`set role ${uid ? "authenticated" : "anon"}`);
  try {
    return (await db.query<T>(sql)).rows;
  } finally {
    await db.exec("reset role");
    await db.exec("select set_config('request.jwt.claim.sub', '', false)");
  }
}

async function mustFail(db: PGlite, uid: string | null, sql: string) {
  let rejected = false;
  try {
    const rows = await asUser(db, uid, sql);
    // An RLS UPDATE/DELETE filtering out rows returns 0 affected rows cleanly without error
    if (/returning/i.test(sql) && rows.length === 0) rejected = true;
  } catch {
    rejected = true;
  }
  return rejected;
}

const UID_SUPER = "00000000-0000-0000-0000-0000000000a1";
const UID_PRODUCTS = "00000000-0000-0000-0000-0000000000a2";
const UID_CONTENT = "00000000-0000-0000-0000-0000000000a3";
const UID_NONE = "00000000-0000-0000-0000-0000000000a4";
const UID_CUST = "00000000-0000-0000-0000-0000000000b1";

async function main() {
  console.log("=== PET-FEB STAFF RBAC, ACCOUNTABILITY & MODAL SUITE ===\n");
  const db = await setupDb();

  await test("1. Permission catalog covers all 17 domains & 8 initial role templates", () => {
    assert.ok(ALL_GRANULAR_PERMISSIONS.length >= 60);
    assert.equal(INITIAL_ROLE_TEMPLATES.length, 8);
    assert.ok(INITIAL_ROLE_TEMPLATES.some((r) => r.isSuperAdmin));
  });

  await test("2. Invitation CSPRNG generator & SHA-256 hash never leak raw tokens", () => {
    const t1 = generateInvitationToken();
    const t2 = generateInvitationToken();
    assert.notEqual(t1.rawToken, t2.rawToken);
    assert.ok(t1.rawToken.length >= 32);
    assert.equal(t1.tokenHash.length, 64);
    assert.notEqual(t1.tokenHash, t1.rawToken);
    assert.equal(hashInvitationToken(t1.rawToken), t1.tokenHash);
  });

  await test("3. Multi-role evaluation, buy_small.manage wildcard & Super Admin override in TS", () => {
    assert.equal(hasPermission(["buy_small.manage"], "buy_small.approve"), true);
    assert.equal(hasPermission(["products.view"], "products.delete"), false);
    assert.equal(hasPermission([], "team.manage", true), true);
    assert.equal(
      hasAnyPermission(["verifications.view"], ["verifications.approve", "verifications.view"]),
      true
    );
    const sections = deriveLegacySectionsFromPermissions(
      ["products.view", "banners.edit", "verifications.review"],
      false
    );
    assert.ok(sections.includes("products"));
    assert.ok(sections.includes("cms"));
    assert.ok(sections.includes("verifications"));
  });

  await test("4. Banner permission unification: section scoping vs granular banner roles", () => {
    const legacyProducts = { sections: ["products" as const], permissions: [], isSuperAdmin: false };
    assert.equal(canManageBannerPlacement(legacyProducts, "shop.hero"), true);
    assert.equal(canManageBannerPlacement(legacyProducts, "home.hero"), false);
    assert.equal(canPerformBannerAction(legacyProducts, "shop.hero", "publish"), true);

    const viewOnlyBanner = { sections: [], permissions: ["banners.view"], isSuperAdmin: false };
    assert.equal(canManageBannerPlacement(viewOnlyBanner, "home.hero"), true);
    assert.equal(canPerformBannerAction(viewOnlyBanner, "home.hero", "view"), true);
    assert.equal(canPerformBannerAction(viewOnlyBanner, "home.hero", "create"), false);
    assert.equal(canPerformBannerAction(viewOnlyBanner, "home.hero", "publish"), false);
    assert.equal(canPerformBannerAction(viewOnlyBanner, "home.hero", "restore"), false);

    const promoEditor = {
      sections: [],
      permissions: ["banners.view", "banners.create", "banners.edit"],
      isSuperAdmin: false,
    };
    assert.equal(canPerformBannerAction(promoEditor, "home.hero", "create"), true);
    assert.equal(canPerformBannerAction(promoEditor, "home.hero", "edit"), true);
    assert.equal(canPerformBannerAction(promoEditor, "home.hero", "publish"), false);

    // H-4: Explicit RBAC accounts (e.g. products.view / cms.view / blog.view) synced into staff_sections
    // MUST NEVER inherit banner permissions or write access without explicit banners.* grants!
    const syncedProductsViewUser = {
      sections: ["products" as const],
      roles: [{ id: "role-auditor", slug: "read_only_auditor", name: "Auditor", department: "Compliance", isSuperAdmin: false }],
      permissions: ["products.view"],
      hasExplicitRbac: true,
      isSuperAdmin: false,
    };
    assert.equal(canAccessAnyBannerPlacement(syncedProductsViewUser), false);
    assert.equal(canManageBannerPlacement(syncedProductsViewUser, "shop.hero"), false);
    assert.equal(canPerformBannerAction(syncedProductsViewUser, "shop.hero", "view"), false);
    assert.equal(canPerformBannerAction(syncedProductsViewUser, "shop.hero", "edit"), false);
    assert.equal(canPerformBannerAction(syncedProductsViewUser, "shop.hero", "publish"), false);
    const uiPermsSynced = resolveBannerUiPermissions(syncedProductsViewUser);
    assert.deepEqual(uiPermsSynced, {
      canView: false,
      canCreate: false,
      canEdit: false,
      canPublish: false,
      canRestore: false,
    });

    const cmsViewOnly = { sections: ["cms" as const], permissions: ["cms.view"], isSuperAdmin: false };
    assert.equal(canManageBannerPlacement(cmsViewOnly, "home.hero"), false);
    assert.equal(canPerformBannerAction(cmsViewOnly, "home.hero", "publish"), false);

    const blogViewOnly = { sections: ["blog" as const], permissions: ["blog.view"], isSuperAdmin: false };
    assert.equal(canManageBannerPlacement(blogViewOnly, "blog.training_cta"), false);
    assert.equal(canPerformBannerAction(blogViewOnly, "blog.training_cta", "create"), false);

    const viewOnlyUi = resolveBannerUiPermissions(viewOnlyBanner);
    assert.deepEqual(viewOnlyUi, {
      canView: true,
      canCreate: false,
      canEdit: false,
      canPublish: false,
      canRestore: false,
    });
  });

  await test("5. Public access requests allow unauthenticated pending submission but block spoofed approvals", async () => {
    await asUser(
      db,
      null,
      `insert into public.staff_access_requests(full_name, email, department, requested_responsibilities, status)
       values('Prospective Lead', 'prospect@petfeb.test', 'Operations', 'Manage customer KYC and orders', 'pending')`
    );
    const rows = await asUser(db, UID_SUPER, `select * from public.staff_access_requests where email='prospect@petfeb.test'`);
    assert.equal(rows.length, 1);

    const spoofed = await mustFail(
      db,
      null,
      `insert into public.staff_access_requests(full_name, email, department, requested_responsibilities, status)
       values('Attacker', 'attacker@petfeb.test', 'IT', 'Admin', 'approved')`
    );
    assert.equal(spoofed, true);
    assert.equal(
      (await asUser(db, UID_PRODUCTS, `select * from public.staff_access_requests`)).length,
      0
    );
  });

  await test("6. Protected Super Admin role deletion & non-admin self-escalation are blocked in Postgres", async () => {
    assert.equal(
      await mustFail(db, UID_SUPER, `delete from public.staff_roles where slug='super_admin'`),
      true
    );
    assert.equal(
      await mustFail(
        db,
        UID_PRODUCTS,
        `insert into public.staff_permissions(user_id, permission) values('${UID_PRODUCTS}', 'team.manage')`
      ),
      true
    );
    assert.equal(
      await mustFail(
        db,
        UID_PRODUCTS,
        `update public.profiles set is_staff=true, account_status='active' where id='${UID_CUST}'`
      ),
      true
    );
    // Grant team.manage to UID_CONTENT and verify they STILL cannot escalate themselves
    const [{ id: secRoleId }] = (
      await db.query<{ id: string }>(`select id from public.staff_roles where slug='customer_support_officer'`)
    ).rows;
    await db.query(`insert into public.staff_permissions(user_id, permission) values('${UID_CONTENT}', 'team.manage')`);
    assert.equal(
      await mustFail(
        db,
        UID_CONTENT,
        `insert into public.staff_user_roles(user_id, role_id) values('${UID_CONTENT}', '${secRoleId}')`
      ),
      true
    );
  });

  await test("7. View-only role allows reading catalog & KYC metadata while blocking writes at RLS", async () => {
    const viewOnlyId = "00000000-0000-0000-0000-0000000000c1";
    await db.query(`insert into auth.users(id, email) values('${viewOnlyId}', 'viewer@petfeb.test')`);
    await db.query(`
      insert into public.profiles(id, email, full_name, is_staff, account_status, department)
      values('${viewOnlyId}', 'viewer@petfeb.test', 'Auditor View Only', true, 'active', 'Compliance')
    `);
    const [{ id: auditorRoleId }] = (
      await db.query<{ id: string }>(`
        insert into public.staff_roles(slug, name, department, is_system, is_super_admin, is_active)
        values('read_only_auditor', 'Read Only Auditor', 'Compliance', false, false, true)
        returning id
      `)
    ).rows;
    await db.query(`
      insert into public.staff_role_permissions(role_id, permission)
      values('${auditorRoleId}', 'products.view'), ('${auditorRoleId}', 'verifications.view')
    `);
    await db.query(`insert into public.staff_user_roles(user_id, role_id) values('${viewOnlyId}', '${auditorRoleId}')`);

    const readableProds = await asUser(db, viewOnlyId, `select id from public.products`);
    assert.ok(readableProds.length >= 2);
    const writeBlocked = await mustFail(
      db,
      viewOnlyId,
      `insert into public.products(slug, name, price, category) values('hack-prod', 'Hack', 1000, 'Solar Panels')`
    );
    assert.equal(writeBlocked, true);
  });

  await test("8. Suspended & deactivated staff lose access immediately while KYC attribution & audit snapshots survive", async () => {
    const officerId = "00000000-0000-0000-0000-0000000000c2";
    await db.query(`insert into auth.users(id, email) values('${officerId}', 'kyc.officer@petfeb.test')`);
    await db.query(`
      insert into public.profiles(id, email, full_name, is_staff, account_status, department)
      values('${officerId}', 'kyc.officer@petfeb.test', 'Kemi Adeyemi', true, 'active', 'Compliance & KYC')
    `);
    const [{ id: kycRoleId }] = (
      await db.query<{ id: string }>(`select id from public.staff_roles where slug='verification_officer'`)
    ).rows;
    await db.query(`insert into public.staff_user_roles(user_id, role_id) values('${officerId}', '${kycRoleId}')`);

    // Create a matched pending submission and approve it as officerId with snapshots
    const [{ id: subId }] = (
      await db.query<{ id: string }>(`
        insert into public.verification_submissions(
          user_id, id_document_path, decision, selected_document_type,
          detected_document_type, document_type_status, document_detection_confidence,
          document_quality_status, authenticity_status
        ) values(
          '${UID_CUST}', '${UID_CUST}/snapshot-id.png', 'pending', 'nin',
          'nin', 'matched', 0.94, 'passed', 'pending_authenticity_check'
        ) returning id
      `)
    ).rows;

    const approvedRows = await asUser(
      db,
      officerId,
      `update public.verification_submissions
       set decision='approved',
           reviewer_id='${officerId}',
           reviewed_by='${officerId}',
           decided_at=now(),
           reviewed_at=now(),
           review_notes='Verified physical NIN slip against selfie and BVN records.',
           reviewer_name_snapshot='Kemi Adeyemi',
           reviewer_email_snapshot='kyc.officer@petfeb.test',
           reviewer_role_snapshot='Verification Officer'
       where id='${subId}' returning id`
    );
    assert.equal(approvedRows.length, 1);

    await asUser(
      db,
      officerId,
      `insert into public.activity_logs(user_id, section, action, entity_type, entity_id, entity_name)
       values('${officerId}', 'verifications', 'approved kyc submission', 'verification', '${subId}', 'Ada Applicant')`
    );

    // Suspend officerId immediately
    await db.query(`update public.profiles set account_status='suspended', suspended_at=now(), status_reason='Extended leave' where id='${officerId}'`);
    assert.equal(
      (await asUser<{ ok: boolean }>(db, officerId, `select public.is_active_staff() as ok`))[0].ok,
      false
    );
    assert.equal(
      (await asUser(db, officerId, `select id from public.verification_submissions`)).length,
      0
    );

    // Super Admin still sees intact immutable KYC reviewer attribution & activity_logs actor snapshot!
    const [persistedSub] = await asUser<{
      reviewer_name_snapshot: string;
      reviewer_email_snapshot: string;
      reviewer_role_snapshot: string;
    }>(
      db,
      UID_SUPER,
      `select reviewer_name_snapshot, reviewer_email_snapshot, reviewer_role_snapshot
       from public.verification_submissions where id='${subId}'`
    );
    assert.equal(persistedSub.reviewer_name_snapshot, "Kemi Adeyemi");
    assert.equal(persistedSub.reviewer_email_snapshot, "kyc.officer@petfeb.test");
    assert.equal(persistedSub.reviewer_role_snapshot, "Verification Officer");

    const [persistedAct] = await asUser<{
      actor_name_snapshot: string;
      actor_email_snapshot: string;
      department: string;
    }>(
      db,
      UID_SUPER,
      `select actor_name_snapshot, actor_email_snapshot, department
       from public.activity_logs where user_id='${officerId}' limit 1`
    );
    assert.equal(persistedAct.actor_name_snapshot, "Kemi Adeyemi");
    assert.equal(persistedAct.actor_email_snapshot, "kyc.officer@petfeb.test");
    assert.equal(persistedAct.department, "Compliance & KYC");
  });

  await test("9. Unassigned active staff (UID_NONE) cannot read team tables, KYC, or activity logs", async () => {
    assert.equal((await asUser(db, UID_NONE, `select * from public.staff_roles`)).length, 0);
    assert.equal((await asUser(db, UID_NONE, `select * from public.activity_logs`)).length, 0);
    assert.equal((await asUser(db, UID_NONE, `select * from public.verification_submissions`)).length, 0);
  });

  await test("10. Accessible Dialog, Sheet & ConfirmActionDialog WAI-ARIA + keyboard trap contracts", () => {
    const dialogSrc = readFileSync(join(root, "src/components/ui/dialog.tsx"), "utf8");
    const sheetSrc = readFileSync(join(root, "src/components/ui/sheet.tsx"), "utf8");
    const confirmSrc = readFileSync(join(root, "src/components/admin/confirm-action-dialog.tsx"), "utf8");
    for (const src of [dialogSrc, sheetSrc]) {
      assert.ok(src.includes('role="dialog"'));
      assert.ok(src.includes('aria-modal="true"'));
      assert.ok(src.includes('e.key === "Escape"'));
      assert.ok(src.includes('e.key === "Tab"'));
      assert.ok(src.includes("hasUnsavedChanges"));
      assert.ok(src.includes("previousFocusRef"));
      assert.ok(src.includes('document.body.style.overflow = "hidden"'));
    }
    assert.ok(confirmSrc.includes("requireReason"));
  });

  await test("11. Staff session_version HMAC cookie fails closed on missing/weak secret or missing cookie", async () => {
    const prevSecret = process.env.STAFF_SESSION_SECRET;
    try {
      delete process.env.STAFF_SESSION_SECRET;
      assert.equal(isStaffSessionSecretConfigured(), false);
      await assert.rejects(() => signStaffSessionVersion(UID_SUPER, 1));
      const noSecretCheck = await verifyStaffSessionVersion("1.deadbeef", UID_SUPER, 1);
      assert.equal(noSecretCheck.valid, false);
      assert.equal(noSecretCheck.reason, "missing_secret");

      process.env.STAFF_SESSION_SECRET = "too-short";
      assert.equal(isStaffSessionSecretConfigured(), false);
      await assert.rejects(() => signStaffSessionVersion(UID_SUPER, 1));

      process.env.STAFF_SESSION_SECRET = "test-only-high-entropy-session-signing-secret-value-0123456789";
      assert.equal(isStaffSessionSecretConfigured(), true);
      const tokenV1 = await signStaffSessionVersion(UID_SUPER, 1);
      assert.equal((await verifyStaffSessionVersion(tokenV1, UID_SUPER, 1)).valid, true);

      // Missing cookie at session_version = 1 MUST NOT bypass signature checks
      const missingCookieV1 = await verifyStaffSessionVersion(undefined, UID_SUPER, 1);
      assert.equal(missingCookieV1.valid, false);
      assert.equal(missingCookieV1.reason, "missing");

      const rotated = await verifyStaffSessionVersion(tokenV1, UID_SUPER, 2);
      assert.equal(rotated.valid, false);
      assert.equal(rotated.reason, "mismatch");
      const forged = await verifyStaffSessionVersion("2.deadbeef", UID_SUPER, 2);
      assert.equal(forged.valid, false);
      assert.equal(forged.reason, "forged");
    } finally {
      if (prevSecret === undefined) delete process.env.STAFF_SESSION_SECRET;
      else process.env.STAFF_SESSION_SECRET = prevSecret;
    }
  });

  await test("12. Holding all 6 legacy sections does NOT auto-promote to Super Admin or Team Governance", async () => {
    const legacyAll6Id = "00000000-0000-0000-0000-0000000000c3";
    await db.query(`insert into auth.users(id, email) values('${legacyAll6Id}', 'sixsections@petfeb.test')`);
    await db.query(`
      insert into public.profiles(id, email, full_name, is_staff, account_status, department)
      values('${legacyAll6Id}', 'sixsections@petfeb.test', 'Legacy Six Sections Staff', true, 'active', 'Operations')
    `);
    for (const sec of ["cms", "blog", "products", "verifications", "testimonials", "other_updates"]) {
      await db.query(`insert into public.staff_sections(user_id, section) values('${legacyAll6Id}', '${sec}')`);
    }

    const isSuper = (await asUser<{ ok: boolean }>(db, legacyAll6Id, `select public.is_super_admin() as ok`))[0].ok;
    const hasTeamManage = (await asUser<{ ok: boolean }>(db, legacyAll6Id, `select public.has_permission('team.manage') as ok`))[0].ok;
    const hasBuySmallView = (await asUser<{ ok: boolean }>(db, legacyAll6Id, `select public.has_permission('buy_small.view') as ok`))[0].ok;
    const readableRoles = await asUser(db, legacyAll6Id, `select * from public.staff_roles`);
    const preservedLegacy = await asUser(db, legacyAll6Id, `select * from public.products`);

    assert.equal(isSuper, false);
    assert.equal(hasTeamManage, false);
    assert.equal(hasBuySmallView, true);
    assert.equal(readableRoles.length, 0);
    assert.ok(preservedLegacy.length >= 2);
  });

  await test("13. Non-Super-Admin cannot write invitations, read/review access requests, or duplicate pending requests", async () => {
    // Give UID_CONTENT team.invite AND team.requests.review direct permissions
    await db.query(`
      insert into public.staff_permissions(user_id, permission)
      values('${UID_CONTENT}', 'team.invite'), ('${UID_CONTENT}', 'team.requests.review')
      on conflict do nothing
    `);

    // H-2: Non-Super-Admin with team.invite MUST NOT insert/update staff_invitations
    assert.equal(
      await mustFail(
        db,
        UID_CONTENT,
        `insert into public.staff_invitations(email, full_name, department, token_hash, assigned_permissions, status, invited_by, expires_at)
         values('Rogue@petfeb.test', 'Rogue Admin', 'IT', 'hash-rogue-1', '{"team.manage"}', 'pending', '${UID_CONTENT}', now() + interval '1 day')`
      ),
      true
    );

    // H-2: Trigger blocks even service inserts of team.* / sensitive grants from non-Super-Admin inviter
    let serviceTriggerBlocked = false;
    try {
      await db.query(`
        insert into public.staff_invitations(email, full_name, department, token_hash, assigned_permissions, status, invited_by, expires_at)
        values('rogue2@petfeb.test', 'Rogue Two', 'IT', 'hash-rogue-2', '{"team.manage"}', 'pending', '${UID_CONTENT}', now() + interval '1 day')
      `);
    } catch {
      serviceTriggerBlocked = true;
    }
    assert.equal(serviceTriggerBlocked, true);

    // H-3: Non-Super-Admin with team.requests.review CANNOT select or update staff_access_requests
    assert.equal(
      (await asUser(db, UID_CONTENT, `select id from public.staff_access_requests`)).length,
      0
    );
    assert.equal(
      await mustFail(
        db,
        UID_CONTENT,
        `update public.staff_access_requests set status='approved' where email='prospect@petfeb.test' returning id`
      ),
      true
    );

    // H-3: Partial unique pending index prevents duplicate pending submissions (case-insensitive)
    const dupPending = await mustFail(
      db,
      null,
      `insert into public.staff_access_requests(full_name, email, department, requested_responsibilities, status)
       values('Duplicate Prospect', 'PROSPECT@petfeb.test', 'Operations', 'Another try', 'pending')`
    );
    assert.equal(dupPending, true);
  });

  await test("14. Explicit RBAC role synced to staff_sections does NOT escalate banner writes & banners.view stays read-only in SQL", async () => {
    const rbacProdViewId = "00000000-0000-0000-0000-0000000000c4";
    await db.query(`insert into auth.users(id, email) values('${rbacProdViewId}', 'rbac.prodview@petfeb.test')`);
    await db.query(`
      insert into public.profiles(id, email, full_name, is_staff, account_status, department)
      values('${rbacProdViewId}', 'rbac.prodview@petfeb.test', 'RBAC Prod Viewer', true, 'active', 'Compliance')
    `);
    const [{ id: pvRoleId }] = (
      await db.query<{ id: string }>(`select id from public.staff_roles where slug='read_only_auditor'`)
    ).rows;
    // Swap via atomic RPC (also tests M-4 atomic swap!) with synced staff_sections=['products']
    const nextSv = (
      await db.query<{ admin_replace_staff_access: number }>(`
        select public.admin_replace_staff_access(
          '${rbacProdViewId}',
          '${UID_SUPER}',
          'Compliance',
          array['${pvRoleId}']::uuid[],
          '{}'::text[],
          array['products']::public.admin_section[],
          true
        )
      `)
    ).rows[0].admin_replace_staff_access;
    assert.ok(nextSv >= 2);

    // Synced staff_sections MUST NOT grant shop.hero banner access to an explicit RBAC user!
    const canManageShopBanner = (
      await asUser<{ ok: boolean }>(db, rbacProdViewId, `select public.can_manage_banner_placement('shop.hero') as ok`)
    )[0].ok;
    assert.equal(canManageShopBanner, false);
    assert.equal(
      await mustFail(
        db,
        rbacProdViewId,
        `update public.site_banners set draft_alt_text='escalated' where placement_key='shop.hero' returning placement_key`
      ),
      true
    );
    assert.equal(
      await mustFail(
        db,
        rbacProdViewId,
        `insert into storage.objects(bucket_id, name, owner) values('media', 'banners/shop.hero/escalate.png', '${rbacProdViewId}')`
      ),
      true
    );

    // View-only banner user (banners.view ONLY) can SELECT site_banners but CANNOT write/upload
    const bannerViewerId = "00000000-0000-0000-0000-0000000000c5";
    await db.query(`insert into auth.users(id, email) values('${bannerViewerId}', 'banner.viewer@petfeb.test')`);
    await db.query(`
      insert into public.profiles(id, email, full_name, is_staff, account_status, department)
      values('${bannerViewerId}', 'banner.viewer@petfeb.test', 'Banner Viewer', true, 'active', 'Marketing')
    `);
    const [{ id: bvRoleId }] = (
      await db.query<{ id: string }>(`
        insert into public.staff_roles(slug, name, department, is_system, is_super_admin, is_active)
        values('banner_viewer_test', 'Banner Viewer', 'Marketing', false, false, true)
        returning id
      `)
    ).rows;
    await db.query(`insert into public.staff_role_permissions(role_id, permission) values('${bvRoleId}', 'banners.view')`);
    await db.query(`insert into public.staff_user_roles(user_id, role_id) values('${bannerViewerId}', '${bvRoleId}')`);

    const viewedBanners = await asUser(db, bannerViewerId, `select placement_key from public.site_banners`);
    assert.equal(viewedBanners.length, 14);
    assert.equal(
      await mustFail(
        db,
        bannerViewerId,
        `update public.site_banners set draft_alt_text='view-only-tamper' where placement_key='home.hero' returning placement_key`
      ),
      true
    );
    assert.equal(
      await mustFail(
        db,
        bannerViewerId,
        `insert into public.banner_versions(placement_key, action_type, status, created_by) values('home.hero', 'uploaded', 'draft', '${bannerViewerId}')`
      ),
      true
    );
    assert.equal(
      await mustFail(
        db,
        bannerViewerId,
        `insert into storage.objects(bucket_id, name, owner) values('media', 'banners/home.hero/viewonly.png', '${bannerViewerId}')`
      ),
      true
    );
  });

  await test("15. Customer email takeover via admin_activate_staff_account fails & migration 20261124000001 is idempotent (L-3/M-4)", async () => {
    let customerTakeoverBlocked = false;
    try {
      await db.query(`
        select public.admin_activate_staff_account(
          '${UID_CUST}',
          'ada@customer.test',
          'Ada Hijacked',
          null,
          'IT',
          now(),
          now(),
          '${UID_SUPER}',
          null,
          '{}'::uuid[],
          '{"team.manage"}'::text[],
          '{}'::public.admin_section[]
        )
      `);
    } catch {
      customerTakeoverBlocked = true;
    }
    assert.equal(customerTakeoverBlocked, true);

    // Re-run migration 20261124000001 a second time to verify full DDL idempotency (L-3)
    const migrationSql = readFileSync(
      join(root, "supabase/migrations/20261124000001_staff_rbac_invitations_and_accountability.sql"),
      "utf8"
    );
    await db.exec(migrationSql);

    // Verify M-6 middleware fail-closed, §4.1 route guards, and §4.2 planned module indicators
    const middlewareSrc = readFileSync(join(root, "src/lib/supabase/middleware.ts"), "utf8");
    assert.ok(middlewareSrc.includes("!profRes.error && !profRes.data"));
    assert.ok(middlewareSrc.includes("fallbackProf.data.is_staff !== true"));

    const prodNewSrc = readFileSync(join(root, "src/app/(admin)/admin/products/new/page.tsx"), "utf8");
    const blogNewSrc = readFileSync(join(root, "src/app/(admin)/admin/blog/new/page.tsx"), "utf8");
    const testNewSrc = readFileSync(join(root, "src/app/(admin)/admin/testimonials/new/page.tsx"), "utf8");
    assert.ok(prodNewSrc.includes('requirePermission("products.create")'));
    assert.ok(blogNewSrc.includes('requirePermission("blog.create")'));
    assert.ok(testNewSrc.includes('requirePermission("testimonials.create")'));

    const plannedKeys = PERMISSION_CATALOG.filter((p) => p.planned).map((p) => p.key);
    assert.ok(plannedKeys.includes("orders.manage"));
    assert.ok(plannedKeys.includes("installations.manage"));
    assert.ok(plannedKeys.includes("support.manage"));
    assert.ok(plannedKeys.includes("reports.view"));
    assert.ok(plannedKeys.includes("settings.manage"));
  });

  await test("16. Access-request rate limiter releases transient/migration failure hits while still blocking floods", async () => {
    clearRateLimitStateForTests();
    const ns = "test-access-req";
    const key = "applicant-key";
    const t0 = 1_700_000_000_000;

    // Simulate 3 failed backend attempts that roll back their rate-limit slot cleanly
    for (let i = 0; i < 3; i++) {
      const hit = checkSlidingWindowRateLimit({
        namespace: ns,
        key,
        maxHits: 5,
        windowMs: 15 * 60 * 1000,
        now: t0 + i * 100,
      });
      assert.equal(hit.allowed, true);
      releaseSlidingWindowRateLimitHit({ namespace: ns, key, hitTimestamp: hit.hitTimestamp });
    }

    // All 5 real attempts still remain available, and the 6th is blocked
    for (let i = 0; i < 5; i++) {
      const hit = checkSlidingWindowRateLimit({
        namespace: ns,
        key,
        maxHits: 5,
        windowMs: 15 * 60 * 1000,
        now: t0 + 1000 + i * 100,
      });
      assert.equal(hit.allowed, true);
    }
    const blocked = checkSlidingWindowRateLimit({
      namespace: ns,
      key,
      maxHits: 5,
      windowMs: 15 * 60 * 1000,
      now: t0 + 2000,
    });
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSeconds > 0);
    clearRateLimitStateForTests();
  });

  await test("17. Phase 1C.1 invite-only enforcement: public access requests & portal links removed + M14 revokes client access", async () => {
    // Obsolete routes and components must be removed
    assert.equal(existsSync(join(root, "src/app/staff/access-request/page.tsx")), false);
    assert.equal(existsSync(join(root, "src/components/public/StaffAccessRequestForm.tsx")), false);
    assert.equal(existsSync(join(root, "src/app/(admin)/admin/team/requests/page.tsx")), false);
    assert.equal(existsSync(join(root, "src/components/admin/team/access-requests-client.tsx")), false);

    // Onboarding action keeps activation but removes public/admin access-request handlers
    const onboardingSrc = readFileSync(join(root, "src/app/actions/staff-onboarding.ts"), "utf8");
    assert.ok(onboardingSrc.includes("export async function activateStaffInvitationAction"));
    assert.equal(onboardingSrc.includes("submitStaffAccessRequestAction"), false);
    assert.equal(onboardingSrc.includes("reviewStaffAccessRequestAction"), false);

    // Public header and footer expose NO admin/staff portal links while preserving customer /account
    const headerSrc = readFileSync(join(root, "src/components/public/Header.tsx"), "utf8");
    const footerSrc = readFileSync(join(root, "src/components/public/Footer.tsx"), "utf8");
    assert.ok(headerSrc.includes('href="/account"'));
    assert.equal(headerSrc.includes('href="/admin"'), false);
    assert.equal(headerSrc.includes("/staff/login"), false);
    assert.equal(headerSrc.includes("/staff/access-request"), false);
    assert.equal(footerSrc.includes('href="/admin"'), false);
    assert.equal(footerSrc.includes("/staff/login"), false);
    assert.equal(footerSrc.includes("/staff/access-request"), false);

    // Staff login & activation screens no longer link to /staff/access-request
    const staffLoginSrc = readFileSync(join(root, "src/app/staff/login/page.tsx"), "utf8");
    const staffActivateSrc = readFileSync(join(root, "src/components/public/StaffActivateForm.tsx"), "utf8");
    assert.equal(staffLoginSrc.includes("/staff/access-request"), false);
    assert.equal(staffActivateSrc.includes("/staff/access-request"), false);

    // Apply additive M14 migration twice (idempotent) and verify client INSERT/SELECT/UPDATE/DELETE/TRUNCATE all fail
    const m14Sql = readFileSync(
      join(root, "supabase/migrations/20261125000001_retire_public_staff_access_requests.sql"),
      "utf8"
    );
    await db.exec(m14Sql);
    await db.exec(m14Sql);

    // Anon and authenticated (including Super Admin via client role) cannot insert/select/update/delete/truncate
    for (const actor of [null, UID_CONTENT, UID_SUPER] as Array<string | null>) {
      assert.equal(
        await mustFail(
          db,
          actor,
          `insert into public.staff_access_requests(full_name, email, department, requested_responsibilities, status)
           values('Blocked User', 'blocked@petfeb.test', 'Operations', 'Should fail', 'pending')`
        ),
        true
      );
      assert.equal(await mustFail(db, actor, `select id from public.staff_access_requests`), true);
      assert.equal(
        await mustFail(db, actor, `update public.staff_access_requests set status='approved'`),
        true
      );
      assert.equal(await mustFail(db, actor, `delete from public.staff_access_requests`), true);
    }

    // Historical rows remain preserved and readable via service_role; staff_invitations remains operational
    const historicalRows = await db.query<{ c: number }>(`select count(*)::int as c from public.staff_access_requests`);
    assert.ok(historicalRows.rows[0].c >= 1);
    const invRolesCheck = await asUser<{ slug: string }>(db, UID_SUPER, `select slug from public.staff_roles where slug='super_admin'`);
    assert.equal(invRolesCheck.length, 1);
  });

  await test("18. Phase 1C.3: /admin/notifications enforces forbidden() and team.requests.review is retired from active UI & new assignments", async () => {
    const root = process.cwd();
    const {
      ACTIVE_PERMISSION_CATALOG,
      ALL_GRANULAR_PERMISSIONS,
      RETIRED_PERMISSIONS,
      isRetiredPermission,
    } = await import("@/services/staff/permissions");

    // 1. Notifications page enforces server-side forbidden() aligned with sidebar hasAnySection
    const notifSrc = readFileSync(
      join(root, "src/app/(admin)/admin/notifications/page.tsx"),
      "utf8"
    );
    assert.ok(notifSrc.includes('import { forbidden } from "next/navigation"'));
    assert.ok(notifSrc.includes("user.isSuperAdmin"));
    assert.ok(notifSrc.includes("user.sections.length > 0"));
    assert.ok(notifSrc.includes("user.permissions.length > 0"));
    assert.ok(notifSrc.includes("forbidden()"));

    // 2. team.requests.review is retired from ACTIVE_PERMISSION_CATALOG but kept in ALL_GRANULAR_PERMISSIONS for M11 compatibility
    assert.equal(isRetiredPermission("team.requests.review"), true);
    assert.equal(RETIRED_PERMISSIONS.has("team.requests.review"), true);
    assert.equal(
      ACTIVE_PERMISSION_CATALOG.some((p) => p.key === "team.requests.review"),
      false
    );
    assert.equal(
      (ALL_GRANULAR_PERMISSIONS as readonly string[]).includes("team.requests.review"),
      true
    );

    // 3. Role editor, staff direct permission editor, and team server actions exclude retired permissions
    const rolesUiSrc = readFileSync(
      join(root, "src/components/admin/team/roles-permissions-client.tsx"),
      "utf8"
    );
    const staffDetailUiSrc = readFileSync(
      join(root, "src/components/admin/team/staff-detail-client.tsx"),
      "utf8"
    );
    const teamActionsSrc = readFileSync(
      join(root, "src/app/actions/team.ts"),
      "utf8"
    );
    assert.ok(rolesUiSrc.includes("ACTIVE_PERMISSION_CATALOG"));
    assert.equal(/\bPERMISSION_CATALOG\.filter/.test(rolesUiSrc), false);
    assert.ok(staffDetailUiSrc.includes("ACTIVE_PERMISSION_CATALOG"));
    assert.equal(/\bPERMISSION_CATALOG\.filter/.test(staffDetailUiSrc), false);
    assert.ok(teamActionsSrc.includes("!isRetiredPermission(p)"));
  });

  console.log(`\nStaff RBAC & Modal Summary: ${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
