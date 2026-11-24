/**
 * Automated Verification Suite for M12 Security Hardening:
 * - Simulates real Supabase `pg_default_acl` (table/function/sequence ALL grants to anon/authenticated)
 * - Tests SECURITY INVOKER guard triggers against real caller roles & role-spoofing attempts
 * - Tests M8/M9 table-wide UPDATE and TRUNCATE revocation + column-level preservation
 * - Tests M11 *.view write separation across product_images, accessories, product_accessories,
 *   media bucket non-banner folders, and reviewer profile updates
 * - Tests function EXECUTE revocation (PUBLIC/anon) & search_path pinning
 * - Tests both direct PostgreSQL (PGlite) enforcement and TypeScript RBAC helpers
 * - Verifies pre-flight fail-safe behavior and M12 DDL idempotency
 *
 * Run: npx tsx scripts/test-m12-security-hardening.ts
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { DEMO_USERS } from "./demo-users";
import { hasAnyBuySmallPermission, hasAnyPermission, hasPermission } from "@/lib/rbac";
import {
  canManageBannerPlacement,
  canPerformBannerAction,
  resolveBannerUiPermissions,
} from "@/services/banners/placements";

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

const M1_TO_M7 = [
  "supabase/migrations/20261006000001_data_model_and_admin_sections.sql",
  "supabase/migrations/20261006000002_media_storage.sql",
  "supabase/migrations/20261006000003_activity_log_and_product_availability.sql",
  "supabase/migrations/20261008000001_verification_submission_details.sql",
  "supabase/migrations/20261113000001_product_compatibility_bundle.sql",
  "supabase/migrations/20261118000001_customer_verification_and_kyc_storage.sql",
  "supabase/migrations/20261121000001_least_privilege_grants_and_hardening.sql",
];

const M8_TO_M12 = [
  "supabase/migrations/20261122000001_buy_small_agreements_payments_and_rbac.sql",
  "supabase/migrations/20261122000002_kyc_document_detection_and_authenticity.sql",
  "supabase/migrations/20261123000001_banner_placements_and_versions.sql",
  "supabase/migrations/20261124000001_staff_rbac_invitations_and_accountability.sql",
  "supabase/migrations/20261124000002_security_hardening_guards_and_least_privilege.sql",
];

function createStubbedDb() {
  const db = new PGlite();
  return db;
}

async function setupSupabaseLikeDb(): Promise<PGlite> {
  const db = createStubbedDb();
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
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    grant usage on schema auth to anon, authenticated, service_role;
    grant execute on function auth.uid() to anon, authenticated, service_role;

    create schema storage;
    create table storage.buckets (
      id text primary key,
      name text,
      public boolean,
      file_size_limit bigint,
      allowed_mime_types text[]
    );
    create table storage.objects (
      id uuid primary key default gen_random_uuid(),
      bucket_id text,
      name text,
      owner uuid
    );
    create function storage.foldername(name text) returns text[] language sql immutable as
      $$ select string_to_array(name, '/') $$;
    alter table storage.objects enable row level security;
    grant usage on schema storage to anon, authenticated, service_role;
    grant select, insert, update, delete on storage.objects to anon, authenticated;
    grant all on storage.objects, storage.buckets to service_role;
    grant execute on function storage.foldername(text) to anon, authenticated, service_role;
  `);

  for (const rel of M1_TO_M7) {
    await db.exec(readFileSync(join(root, rel), "utf8"));
  }

  // Simulate real Supabase `pg_default_acl` BEFORE running M8–M12
  await db.exec(`
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
    alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  `);

  for (const rel of M8_TO_M12) {
    await db.exec(readFileSync(join(root, rel), "utf8"));
  }

  for (const u of DEMO_USERS) {
    await db.query("insert into auth.users (id, email) values ($1, $2)", [u.id, u.email]);
  }
  await db.exec(readFileSync(join(root, "supabase/seed.sql"), "utf8"));

  return db;
}

async function asRole<T = Record<string, unknown>>(
  db: PGlite,
  role: "anon" | "authenticated" | "service_role",
  uid: string | null,
  sql: string
): Promise<T[]> {
  await db.exec(`select set_config('request.jwt.claim.sub', '${uid ?? ""}', false)`);
  await db.exec(`set role ${role}`);
  try {
    return (await db.query<T>(sql)).rows;
  } finally {
    await db.exec("reset role");
    await db.exec("select set_config('request.jwt.claim.sub', '', false)");
  }
}

async function mustReject(
  db: PGlite,
  role: "anon" | "authenticated",
  uid: string | null,
  sql: string
): Promise<boolean> {
  try {
    const rows = await asRole(db, role, uid, sql);
    if (/returning/i.test(sql) && rows.length === 0) return true;
    console.error("  [UNREJECTED SQL]:", role, uid, sql.trim().slice(0, 140), "ROWS:", JSON.stringify(rows));
    return false;
  } catch {
    return true;
  }
}

const UID = {
  legacyAll6: "00000000-0000-0000-0000-0000000000a1", // superstaff@demo.petfeb.test (non-Super-Admin)
  legacyProducts: "00000000-0000-0000-0000-0000000000a2",
  legacyContent: "00000000-0000-0000-0000-0000000000a3",
  adaPending: "00000000-0000-0000-0000-0000000000b1",
  tundeVerified: "00000000-0000-0000-0000-0000000000b2",
  superAdmin: "00000000-0000-0000-0000-0000000000f1",
  bannerEditor: "00000000-0000-0000-0000-0000000000f2",
  bannerPublisher: "00000000-0000-0000-0000-0000000000f3",
  viewAuditor: "00000000-0000-0000-0000-0000000000f4",
  teamViewer: "00000000-0000-0000-0000-0000000000f5",
  buySmallReviewer: "00000000-0000-0000-0000-0000000000f6",
  productEditor: "00000000-0000-0000-0000-0000000000f7",
  kycVerifier: "00000000-0000-0000-0000-0000000000f8",
};

async function createStaffAccount(
  db: PGlite,
  id: string,
  email: string,
  fullName: string,
  directPerms: string[],
  assignSuperAdmin = false,
  syncedSections: string[] = []
) {
  await db.query("insert into auth.users(id, email) values($1, $2)", [id, email]);
  await db.query(
    "insert into public.profiles(id, email, full_name, is_staff, account_status, department) values($1, $2, $3, true, 'active', 'Testing')",
    [id, email, fullName]
  );
  if (assignSuperAdmin) {
    await db.query(
      `insert into public.staff_user_roles(user_id, role_id)
       select $1, id from public.staff_roles where slug = 'super_admin'`,
      [id]
    );
  }
  for (const p of directPerms) {
    await db.query(
      "insert into public.staff_permissions(user_id, permission) values($1, $2) on conflict do nothing",
      [id, p]
    );
  }
  for (const s of syncedSections) {
    await db.query(
      "insert into public.staff_sections(user_id, section) values($1, $2::public.admin_section) on conflict do nothing",
      [id, s]
    );
  }
}

async function main() {
  console.log("=== PET-FEB M12 SECURITY HARDENING TEST SUITE ===\n");
  const db = await setupSupabaseLikeDb();

  await createStaffAccount(db, UID.superAdmin, "founder@company.test", "Founder Super Admin", [], true);
  await createStaffAccount(db, UID.bannerEditor, "banner.ed@company.test", "Banner Editor", [
    "banners.view",
    "banners.create",
    "banners.edit",
  ]);
  await createStaffAccount(db, UID.bannerPublisher, "banner.pub@company.test", "Banner Publisher", [
    "banners.view",
    "banners.publish",
  ]);
  await createStaffAccount(
    db,
    UID.viewAuditor,
    "auditor@company.test",
    "Read Only Auditor",
    [
      "products.view",
      "inventory.view",
      "blog.view",
      "testimonials.view",
      "cms.view",
      "verifications.view",
      "banners.view",
    ],
    false,
    ["products", "blog", "testimonials", "cms", "verifications"]
  );
  await createStaffAccount(db, UID.teamViewer, "team.view@company.test", "Team Invite Viewer", [
    "team.view",
    "team.invite",
  ]);
  await createStaffAccount(db, UID.buySmallReviewer, "bs.review@company.test", "BS Reviewer", [
    "buy_small.view",
    "buy_small.review",
  ]);
  await createStaffAccount(db, UID.productEditor, "prod.ed@company.test", "Product Editor", [
    "products.view",
    "products.create",
    "products.edit",
  ]);
  await createStaffAccount(db, UID.kycVerifier, "kyc.appr@company.test", "KYC Officer", [
    "verifications.view",
    "verifications.review",
    "verifications.approve",
    "verifications.reject",
  ]);

  await test("1. Staff with banners.edit CANNOT publish banners (DB trigger + app logic)", async () => {
    // Allowed: editing draft fields works
    const draftUpdated = await asRole(
      db,
      "authenticated",
      UID.bannerEditor,
      `update public.site_banners set draft_alt_text = 'Draft Alt Updated', has_unpublished_changes = true where placement_key = 'home.hero' returning placement_key`
    );
    assert.equal(draftUpdated.length, 1);

    // Blocked: flipping is_published or mutating any published_* column or deleting site_banners
    assert.equal(
      await mustReject(
        db,
        "authenticated",
        UID.bannerEditor,
        `update public.site_banners set is_published = true, published_desktop_url = 'https://cdn.example.com/bypass.png' where placement_key = 'home.hero' returning placement_key`
      ),
      true
    );
    assert.equal(
      await mustReject(
        db,
        "authenticated",
        UID.bannerEditor,
        `update public.site_banners set published_alt_text = 'Tamper Live Alt' where placement_key = 'home.hero' returning placement_key`
      ),
      true
    );
    assert.equal(
      await mustReject(
        db,
        "authenticated",
        UID.bannerEditor,
        `delete from public.site_banners where placement_key = 'home.hero' returning placement_key`
      ),
      true
    );

    // App-level RBAC contract check
    const editorUser = {
      sections: [],
      permissions: ["banners.view", "banners.create", "banners.edit"],
      hasExplicitRbac: true,
      isSuperAdmin: false,
    };
    assert.equal(canPerformBannerAction(editorUser, "home.hero", "edit"), true);
    assert.equal(canPerformBannerAction(editorUser, "home.hero", "publish"), false);
    assert.equal(resolveBannerUiPermissions(editorUser).canPublish, false);
  });

  await test("2. Staff with banners.publish CAN publish approved draft & sync published_banners (without injecting URLs)", async () => {
    // First bannerEditor prepares an approved draft asset (separate from publish-only role)
    await asRole(
      db,
      "authenticated",
      UID.bannerEditor,
      `update public.site_banners
       set draft_desktop_url = 'https://cdn.example.com/live-hero.jpg',
           draft_desktop_storage_path = 'banners/home.hero/desktop-opt.webp',
           draft_alt_text = 'Live Hero Banner',
           has_unpublished_changes = true
       where placement_key = 'home.hero'`
    );

    // Publish-only CANNOT inject an arbitrary URL or modify draft copy
    assert.equal(
      await mustReject(
        db,
        "authenticated",
        UID.bannerPublisher,
        `update public.site_banners
         set is_published = true,
             published_desktop_url = 'https://evil.example.com/hijack.jpg',
             published_alt_text = 'Live Hero Banner',
             has_unpublished_changes = false
         where placement_key = 'home.hero'
         returning placement_key`
      ),
      true
    );
    assert.equal(
      await mustReject(
        db,
        "authenticated",
        UID.bannerPublisher,
        `update public.site_banners
         set draft_alt_text = 'Injected Draft Copy',
             is_published = true,
             published_desktop_url = 'https://cdn.example.com/live-hero.jpg',
             published_desktop_storage_path = 'banners/home.hero/desktop-opt.webp',
             published_alt_text = 'Injected Draft Copy',
             has_unpublished_changes = false
         where placement_key = 'home.hero'
         returning placement_key`
      ),
      true
    );

    // Publish-only CAN promote the approved draft snapshot cleanly into live published_*
    const pubUpdated = await asRole<{ placement_key: string; is_published: boolean }>(
      db,
      "authenticated",
      UID.bannerPublisher,
      `update public.site_banners
       set is_published = true,
           published_desktop_url = 'https://cdn.example.com/live-hero.jpg',
           published_desktop_storage_path = 'banners/home.hero/desktop-opt.webp',
           published_alt_text = 'Live Hero Banner',
           has_unpublished_changes = false
       where placement_key = 'home.hero'
       returning placement_key, is_published`
    );
    assert.equal(pubUpdated.length, 1);
    assert.equal(pubUpdated[0].is_published, true);

    const anonVisible = await asRole<{ desktop_url: string }>(
      db,
      "anon",
      null,
      `select desktop_url from public.published_banners where placement_key = 'home.hero'`
    );
    assert.equal(anonVisible.length, 1);
    assert.equal(anonVisible[0].desktop_url, "https://cdn.example.com/live-hero.jpg");

    const publisherUser = {
      sections: [],
      permissions: ["banners.view", "banners.publish"],
      hasExplicitRbac: true,
      isSuperAdmin: false,
    };
    assert.equal(canManageBannerPlacement(publisherUser, "home.hero"), true);
    assert.equal(canPerformBannerAction(publisherUser, "home.hero", "publish"), true);
    assert.equal(resolveBannerUiPermissions(publisherUser).canPublish, true);
  });

  await test("3. Customer CANNOT set is_staff = true (blocked by privilege, guard trigger, and role-spoof rejection)", async () => {
    assert.equal(
      await mustReject(
        db,
        "authenticated",
        UID.adaPending,
        `update public.profiles set is_staff = true where id = '${UID.adaPending}' returning id`
      ),
      true
    );
    // Non-superuser session (isolated connection simulating PostgREST authenticator role) cannot assume service_role or postgres
    const isolatedClientDb = new PGlite();
    await isolatedClientDb.exec(`
      create role authenticated;
      create role anon;
      create role service_role;
      create role client_gateway_test noinherit;
      grant authenticated, anon to client_gateway_test;
    `);
    await isolatedClientDb.exec("set session authorization client_gateway_test");
    await isolatedClientDb.exec("set role authenticated");
    let spoofSvcBlocked = false;
    try {
      await isolatedClientDb.query("select set_config('role', 'service_role', true)");
    } catch {
      spoofSvcBlocked = true;
    }
    assert.equal(spoofSvcBlocked, true);

    let spoofPgBlocked = false;
    try {
      await isolatedClientDb.query("select set_config('role', 'postgres', true)");
    } catch {
      spoofPgBlocked = true;
    }
    assert.equal(spoofPgBlocked, true);
    assert.equal(hasAnyBuySmallPermission(["buy_small.view"], false), true);
  });

  await test("4. Customer CANNOT change account_status, session_version, department, or timestamps", async () => {
    for (const stmt of [
      `update public.profiles set account_status = 'suspended' where id = '${UID.adaPending}'`,
      `update public.profiles set session_version = 99 where id = '${UID.adaPending}'`,
      `update public.profiles set department = 'Executive' where id = '${UID.adaPending}'`,
      `update public.profiles set activated_at = now() where id = '${UID.adaPending}'`,
      `update public.profiles set last_activity_at = now() where id = '${UID.adaPending}'`,
    ]) {
      assert.equal(await mustReject(db, "authenticated", UID.adaPending, stmt), true);
    }
    // Ordinary permitted update (full_name, phone) still succeeds cleanly
    const ok = await asRole<{ phone: string }>(
      db,
      "authenticated",
      UID.adaPending,
      `update public.profiles set phone = '+2348012345678' where id = '${UID.adaPending}' returning phone`
    );
    assert.equal(ok[0].phone, "+2348012345678");
  });

  await test("5. Customer CANNOT change verification_status directly (and direct trigger rejects unauthorized callers)", async () => {
    assert.equal(
      await mustReject(
        db,
        "authenticated",
        UID.adaPending,
        `update public.profiles set verification_status = 'verified' where id = '${UID.adaPending}'`
      ),
      true
    );
    // Even if transaction GUC were poked without authority on a hypothetical write, verify customer profile stays pending
    const [{ verification_status }] = (
      await db.query<{ verification_status: string }>(
        `select verification_status from public.profiles where id = $1`,
        [UID.adaPending]
      )
    ).rows;
    assert.equal(verification_status, "pending");
  });

  await test("6. Non-Super-Admin staff (even with team.view / team.invite) CANNOT modify protected staff_invitations", async () => {
    const [{ id: supportRoleId }] = (
      await db.query<{ id: string }>("select id from public.staff_roles where slug = 'customer_support_officer'")
    ).rows;

    // Super Admin CAN issue an invitation via service_role
    const [{ id: invId }] = (
      await asRole<{ id: string }>(
        db,
        "service_role",
        null,
        `insert into public.staff_invitations(
          email, full_name, department, token_hash, assigned_role_ids, status, invited_by, expires_at
        ) values(
          'newhire@company.test', 'New Hire', 'Customer Support', 'sha256-hash-1', array['${supportRoleId}']::uuid[], 'pending', '${UID.superAdmin}', now() + interval '48 hours'
        ) returning id`
      )
    );

    // team.view + team.invite non-Super-Admin staff CANNOT insert or update protected fields
    for (const stmt of [
      `insert into public.staff_invitations(email, full_name, department, token_hash, assigned_role_ids, status, invited_by, expires_at)
       values('rogue@company.test', 'Rogue', 'IT', 'hash-rogue', array['${supportRoleId}']::uuid[], 'pending', '${UID.teamViewer}', now() + interval '1 day')`,
      `update public.staff_invitations set assigned_role_ids = array['${supportRoleId}']::uuid[] where id = '${invId}' returning id`,
      `update public.staff_invitations set status = 'accepted' where id = '${invId}' returning id`,
      `update public.staff_invitations set token_hash = 'hijacked-hash' where id = '${invId}' returning id`,
      `update public.staff_invitations set email = 'attacker@evil.test' where id = '${invId}' returning id`,
      `truncate table public.staff_invitations`,
    ]) {
      assert.equal(await mustReject(db, "authenticated", UID.teamViewer, stmt), true);
    }
    assert.equal(hasPermission(["team.view", "team.invite"], "team.manage", false), false);
  });

  await test("7. Buy Small customers & review staff CANNOT alter financial balances or unpermitted approval fields", async () => {
    // Verified customer inserts own Buy Small application
    const [{ id: appId }] = await asRole<{ id: string }>(
      db,
      "authenticated",
      UID.tundeVerified,
      `insert into public.buy_small_applications(
        application_ref, user_id, product_name, product_price, total_plan_amount,
        deposit_percent, deposit_amount, financed_balance, repayment_frequency,
        installment_count, installment_amount, installation_address, installation_state
      ) values(
        'PET-BSA-M12-1', '${UID.tundeVerified}', '3kVA Kit', 1850000, 1850000,
        40, 740000, 1110000, 'monthly', 6, 185000, 'Plot 12', 'Lagos'
      ) returning id`
    );

    // Customer CANNOT modify financial balance, status, or truncate even under simulated pg_default_acl
    for (const stmt of [
      `update public.buy_small_applications set total_plan_amount = 1, financed_balance = 1 where id = '${appId}' returning id`,
      `update public.buy_small_applications set status = 'approved', approved_by = '${UID.tundeVerified}', approved_at = now() where id = '${appId}' returning id`,
      `delete from public.buy_small_applications where id = '${appId}'`,
      `truncate table public.buy_small_applications`,
    ]) {
      assert.equal(await mustReject(db, "authenticated", UID.tundeVerified, stmt), true);
    }

    // Buy Small Reviewer (buy_small.review) CAN update review status cleanly
    const reviewed = await asRole<{ id: string; status: string }>(
      db,
      "authenticated",
      UID.buySmallReviewer,
      `update public.buy_small_applications set status = 'under_review', reviewed_by = '${UID.buySmallReviewer}', reviewed_at = now() where id = '${appId}' returning id, status`
    );
    assert.equal(reviewed[0]?.status, "under_review");

    // Buy Small Reviewer CANNOT tamper with financial amounts (blocked by M12 explicit REVOKE + column grant!)
    assert.equal(
      await mustReject(
        db,
        "authenticated",
        UID.buySmallReviewer,
        `update public.buy_small_applications set total_plan_amount = 100, deposit_amount = 10, financed_balance = 90 where id = '${appId}' returning id`
      ),
      true
    );
    // Also blocked from approving (`buy_small_applications_staff_update` RLS)
    assert.equal(
      await mustReject(
        db,
        "authenticated",
        UID.buySmallReviewer,
        `update public.buy_small_applications set status = 'approved', approved_by = '${UID.buySmallReviewer}', approved_at = now() where id = '${appId}' returning id`
      ),
      true
    );

    // Agreements, installments, payments, events strictly reject client writes/truncates
    for (const tbl of [
      "buy_small_agreements",
      "buy_small_installments",
      "buy_small_payments",
      "buy_small_events",
    ]) {
      assert.equal(await mustReject(db, "authenticated", UID.tundeVerified, `truncate table public.${tbl}`), true);
      assert.equal(await mustReject(db, "anon", null, `truncate table public.${tbl}`), true);
    }
  });

  await test("8. Customer CAN update ONLY read_at on own buy_small_notifications (column tamper & TRUNCATE blocked)", async () => {
    const [{ id: notifId }] = await asRole<{ id: string }>(
      db,
      "service_role",
      null,
      `insert into public.buy_small_notifications(user_id, event_type, title, message, email_status)
       values('${UID.tundeVerified}', 'application_approved', 'Original Title', 'Original message', 'sent') returning id`
    );

    // Legitimate mark-as-read succeeds
    const marked = await asRole<{ read_at: string | null }>(
      db,
      "authenticated",
      UID.tundeVerified,
      `update public.buy_small_notifications set read_at = now() where id = '${notifId}' returning read_at`
    );
    assert.ok(marked[0]?.read_at);

    // Tampering with title / email_status / message / user_id or TRUNCATE fails even under pg_default_acl!
    for (const stmt of [
      `update public.buy_small_notifications set title = 'Spoofed' where id = '${notifId}' returning id`,
      `update public.buy_small_notifications set email_status = 'failed' where id = '${notifId}' returning id`,
      `delete from public.buy_small_notifications where id = '${notifId}'`,
      `truncate table public.buy_small_notifications`,
    ]) {
      assert.equal(await mustReject(db, "authenticated", UID.tundeVerified, stmt), true);
    }
  });

  await test("9. payment_webhook_events CANNOT be read, written, or truncated by anon or authenticated", async () => {
    await asRole(
      db,
      "service_role",
      null,
      `insert into public.payment_webhook_events(provider_event_id, event_type, payment_reference, signature_valid)
       values('evt_m12_1', 'charge.success', 'PET-PAY-1', true)`
    );

    for (const role of ["anon", "authenticated"] as const) {
      const uid = role === "anon" ? null : UID.tundeVerified;
      for (const stmt of [
        `select * from public.payment_webhook_events`,
        `insert into public.payment_webhook_events(provider_event_id, event_type) values('evt_bad', 'fake')`,
        `update public.payment_webhook_events set processed = true`,
        `delete from public.payment_webhook_events`,
        `truncate table public.payment_webhook_events`,
      ]) {
        assert.equal(await mustReject(db, role, uid, stmt), true);
      }
    }
    // Even Super Admin authenticated client session has zero direct access to webhook log
    assert.equal(
      await mustReject(db, "authenticated", UID.superAdmin, `select * from public.payment_webhook_events`),
      true
    );
  });

  await test("10. verification_events remains immutable & protected against client INSERT/UPDATE/DELETE/TRUNCATE", async () => {
    const [{ id: subId }] = await asRole<{ id: string }>(
      db,
      "service_role",
      null,
      `insert into public.verification_submissions(user_id, id_document_path, decision)
       values('${UID.adaPending}', '${UID.adaPending}/id.png', 'pending') returning id`
    );
    const [{ id: evId }] = await asRole<{ id: string }>(
      db,
      "service_role",
      null,
      `insert into public.verification_events(submission_id, user_id, actor_id, event_type, summary)
       values('${subId}', '${UID.adaPending}', '${UID.kycVerifier}', 'reviewed', 'Note logged') returning id`
    );

    // KYC viewer can SELECT verification_events
    const seen = await asRole(
      db,
      "authenticated",
      UID.viewAuditor,
      `select id from public.verification_events where id = '${evId}'`
    );
    assert.equal(seen.length, 1);

    // Authenticated staff/customers CANNOT insert, update, delete, or truncate verification_events
    for (const uid of [UID.adaPending, UID.viewAuditor, UID.kycVerifier, UID.superAdmin]) {
      for (const stmt of [
        `insert into public.verification_events(submission_id, user_id, event_type, summary) values('${subId}', '${UID.adaPending}', 'fake', 'fake')`,
        `update public.verification_events set summary = 'tampered' where id = '${evId}'`,
        `delete from public.verification_events where id = '${evId}'`,
        `truncate table public.verification_events`,
      ]) {
        assert.equal(await mustReject(db, "authenticated", uid, stmt), true);
      }
    }
    // Even service_role UPDATE is rejected by BEFORE UPDATE trigger
    let serviceUpdFailed = false;
    try {
      await asRole(db, "service_role", null, `update public.verification_events set summary = 'tampered' where id = '${evId}'`);
    } catch {
      serviceUpdFailed = true;
    }
    assert.equal(serviceUpdFailed, true);

    // Parent unapproved submission deletion via service_role CASCADE still cleans up cleanly
    await asRole(db, "service_role", null, `delete from public.verification_submissions where id = '${subId}'`);
    const remaining = await asRole(db, "service_role", null, `select id from public.verification_events where id = '${evId}'`);
    assert.equal(remaining.length, 0);
  });

  await test("11. *.view staff CANNOT create, edit, or delete product_images, accessories, product_accessories, media folders, or reviewer profiles", async () => {
    // View auditor CAN SELECT catalog assets
    assert.ok(
      (await asRole(db, "authenticated", UID.viewAuditor, `select id from public.product_images`)).length >= 1
    );
    assert.ok(
      (await asRole(db, "authenticated", UID.viewAuditor, `select id from public.accessories`)).length >= 1
    );

    // View auditor CANNOT write to product_images, accessories, or product_accessories
    for (const stmt of [
      `insert into public.product_images(product_id, url, is_main) values('10000000-0000-0000-0000-000000000001', '/bad.jpg', false)`,
      `update public.product_images set alt_text = 'bad' returning id`,
      `delete from public.product_images returning id`,
      `insert into public.accessories(name, price) values('Bad Acc', 100)`,
      `update public.accessories set name = 'Bad Acc' returning id`,
      `delete from public.accessories returning id`,
      `insert into public.product_accessories(product_id, accessory_id) values('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000003')`,
      `delete from public.product_accessories returning product_id`,
    ]) {
      assert.equal(await mustReject(db, "authenticated", UID.viewAuditor, stmt), true);
    }

    // View auditor CANNOT upload, update, or delete files in non-banner media folders
    for (const folder of ["products", "accessories", "blog", "testimonials", "cms"]) {
      assert.equal(
        await mustReject(
          db,
          "authenticated",
          UID.viewAuditor,
          `insert into storage.objects(bucket_id, name, owner) values('media', '${folder}/view-only-hack.jpg', '${UID.viewAuditor}')`
        ),
        true
      );
    }
    // Pre-seed a media file and verify viewAuditor cannot update/delete it
    const [{ id: mediaObjId }] = await asRole<{ id: string }>(
      db,
      "service_role",
      null,
      `insert into storage.objects(bucket_id, name, owner) values('media', 'products/legit.jpg', '${UID.productEditor}') returning id`
    );
    assert.equal(
      await mustReject(
        db,
        "authenticated",
        UID.viewAuditor,
        `delete from storage.objects where id = '${mediaObjId}' returning id`
      ),
      true
    );

    // View auditor with verifications.view CANNOT update another profile's contact details via profiles_update_reviewer
    assert.equal(
      await mustReject(
        db,
        "authenticated",
        UID.viewAuditor,
        `update public.profiles set full_name = 'Tampered By Viewer' where id = '${UID.adaPending}' returning id`
      ),
      true
    );

    // Product Editor (products.create + products.edit) CAN upload/manage product images, accessories & media/products/*
    const [{ id: legitImgId }] = await asRole<{ id: string }>(
      db,
      "authenticated",
      UID.productEditor,
      `insert into public.product_images(product_id, url, is_main) values('10000000-0000-0000-0000-000000000001', '/legit.jpg', false) returning id`
    );
    assert.ok(legitImgId);
    const [{ id: uploadedObjId }] = await asRole<{ id: string }>(
      db,
      "authenticated",
      UID.productEditor,
      `insert into storage.objects(bucket_id, name, owner) values('media', 'products/editor-upload.jpg', '${UID.productEditor}') returning id`
    );
    assert.ok(uploadedObjId);
    // Product Editor STILL cannot delete accessories (`products.delete` required)
    assert.equal(
      await mustReject(
        db,
        "authenticated",
        UID.productEditor,
        `delete from public.accessories where id = '20000000-0000-0000-0000-000000000001' returning id`
      ),
      true
    );

    // App-level permission checks match DB strictness
    assert.equal(hasPermission(["products.view"], "products.edit"), false);
    assert.equal(hasAnyPermission(["products.view"], ["products.create", "products.edit"]), false);
    assert.equal(hasPermission(["verifications.view"], "verifications.review"), false);
    assert.equal(
      hasAnyPermission(["verifications.view"], ["verifications.approve", "verifications.reject"]),
      false
    );
  });

  await test("12. Existing service-role, legacy section, Super Admin non-escalation & function ACL checks pass", async () => {
    // 1. ALL trigger/guard/admin/legacy-bridge functions have PUBLIC/anon/authenticated execute revoked & search_path pinned
    const serviceOnlyFns = [
      "set_updated_at",
      "guard_profile_update",
      "sync_verification_status",
      "handle_verified_auth_user",
      "guard_verification_review_override",
      "prevent_verification_event_mutation",
      "set_site_banners_updated_at",
      "sync_published_banner",
      "assign_banner_version_number",
      "prevent_banner_version_mutation",
      "populate_activity_log_snapshot",
      "prevent_activity_log_mutation",
      "guard_staff_role_delete",
      "guard_staff_invitation_write",
      "guard_site_banners_write_permissions",
      "legacy_section_implies_permission",
      "admin_activate_staff_account",
      "admin_replace_staff_access",
      "admin_replace_role_permissions",
    ];
    const fnAudit = await db.query<{
      proname: string;
      prosecdef: boolean;
      pub_exec: boolean;
      anon_exec: boolean;
      auth_exec: boolean;
      svc_exec: boolean;
      has_pg_temp_search_path: boolean;
    }>(`
      SELECT
        p.proname,
        p.prosecdef,
        has_function_privilege('public', p.oid, 'EXECUTE') AS pub_exec,
        has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec,
        has_function_privilege('service_role', p.oid, 'EXECUTE') AS svc_exec,
        exists (
          SELECT 1 FROM unnest(coalesce(p.proconfig, '{}')) cfg
          WHERE cfg IN ('search_path=public, pg_temp', 'search_path=public, storage, pg_temp')
        ) AS has_pg_temp_search_path
      FROM pg_proc p
      WHERE p.pronamespace = 'public'::regnamespace
        AND p.proname = ANY($1::text[])
    `, [serviceOnlyFns]);
    assert.equal(fnAudit.rows.length, serviceOnlyFns.length);
    for (const row of fnAudit.rows) {
      assert.equal(row.pub_exec, false, `${row.proname} still allows PUBLIC execute`);
      assert.equal(row.anon_exec, false, `${row.proname} still allows anon execute`);
      assert.equal(row.auth_exec, false, `${row.proname} still allows authenticated execute`);
      assert.equal(row.svc_exec, true, `${row.proname} missing service_role execute`);
      assert.equal(row.has_pg_temp_search_path, true, `${row.proname} missing 'search_path=public, pg_temp'`);
      if (
        row.proname === "guard_profile_update" ||
        row.proname === "guard_site_banners_write_permissions" ||
        row.proname === "guard_staff_invitation_write"
      ) {
        assert.equal(row.prosecdef, false, `${row.proname} must be SECURITY INVOKER`);
      }
    }

    // All authorization/media/KYC/banner helpers close PUBLIC & anon, pin search_path=public, pg_temp, keep authenticated & service_role
    const rlsHelperFns = [
      "has_section",
      "my_sections",
      "has_all_sections",
      "has_permission",
      "my_permissions",
      "has_any_buy_small_permission",
      "is_active_staff",
      "is_super_admin",
      "has_explicit_non_buy_small_rbac",
      "can_manage_banner_placement",
      "can_perform_banner_action",
      "is_published_banner_storage_object",
      "can_manage_media_folder",
      "can_manage_media_folder_action",
      "can_manage_media_object",
      "can_customer_submit_kyc",
      "is_own_verification_submission",
      "can_manage_product_catalog_resource",
    ];
    const helperAudit = await db.query<{
      proname: string;
      pub_exec: boolean;
      anon_exec: boolean;
      auth_exec: boolean;
      svc_exec: boolean;
      has_pg_temp_search_path: boolean;
    }>(`
      SELECT
        p.proname,
        has_function_privilege('public', p.oid, 'EXECUTE') AS pub_exec,
        has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec,
        has_function_privilege('service_role', p.oid, 'EXECUTE') AS svc_exec,
        exists (
          SELECT 1 FROM unnest(coalesce(p.proconfig, '{}')) cfg
          WHERE cfg IN ('search_path=public, pg_temp', 'search_path=public, storage, pg_temp')
        ) AS has_pg_temp_search_path
      FROM pg_proc p
      WHERE p.pronamespace = 'public'::regnamespace
        AND p.proname = ANY($1::text[])
    `, [rlsHelperFns]);
    assert.equal(helperAudit.rows.length, rlsHelperFns.length);
    for (const row of helperAudit.rows) {
      assert.equal(row.pub_exec, false, `${row.proname} still allows PUBLIC execute`);
      assert.equal(row.anon_exec, false, `${row.proname} still allows anon execute`);
      assert.equal(row.auth_exec, true, `${row.proname} missing authenticated execute`);
      assert.equal(row.svc_exec, true, `${row.proname} missing service_role execute`);
      assert.equal(row.has_pg_temp_search_path, true, `${row.proname} missing 'search_path=public, pg_temp'`);
    }

    // Storefront anon SELECT across all public tables succeeds with ZERO helper permission errors
    for (const sql of [
      `select count(*) from public.products`,
      `select count(*) from public.product_images`,
      `select count(*) from public.accessories`,
      `select count(*) from public.product_accessories`,
      `select count(*) from public.testimonials`,
      `select count(*) from public.blog_posts`,
      `select count(*) from public.site_content`,
      `select count(*) from public.published_banners`,
      `select count(*) from public.buy_small_policy_config`,
    ]) {
      const res = await asRole(db, "anon", null, sql);
      assert.equal(res.length, 1);
    }

    // 2. Service-role legitimate operations work cleanly (profile lifecycle updates, banner updates, KYC sync, admin RPCs)
    await asRole(
      db,
      "service_role",
      null,
      `update public.profiles set account_status = 'suspended', session_version = 2 where id = '${UID.productEditor}'`
    );
    await asRole(
      db,
      "service_role",
      null,
      `update public.profiles set account_status = 'active', session_version = 3 where id = '${UID.productEditor}'`
    );

    const newStaffUid = "00000000-0000-0000-0000-0000000000f9";
    await db.query("insert into auth.users(id, email) values($1, 'activated.staff@company.test')", [newStaffUid]);
    const [{ id: opsRoleId }] = (
      await db.query<{ id: string }>("select id from public.staff_roles where slug = 'operations_manager'")
    ).rows;
    await asRole(
      db,
      "service_role",
      null,
      `select public.admin_activate_staff_account(
        '${newStaffUid}'::uuid, 'activated.staff@company.test', 'Activated Ops', null, 'Operations',
        now(), now(), '${UID.superAdmin}'::uuid, null::uuid,
        array['${opsRoleId}']::uuid[], '{}'::text[], array['other_updates']::public.admin_section[]
      )`
    );
    const bumpedSv = (
      await asRole<{ admin_replace_staff_access: number }>(
        db,
        "service_role",
        null,
        `select public.admin_replace_staff_access(
          '${newStaffUid}'::uuid, '${UID.superAdmin}'::uuid, 'Operations',
          array['${opsRoleId}']::uuid[], '{}'::text[], array['other_updates']::public.admin_section[], true
        )`
      )
    )[0].admin_replace_staff_access;
    assert.equal(bumpedSv, 2);

    // KYC approval via authenticated verification officer triggers sync_verification_status -> guard_profile_update -> succeeds!
    const [{ id: kycSubId }] = await asRole<{ id: string }>(
      db,
      "service_role",
      null,
      `insert into public.verification_submissions(
         user_id, id_document_path, decision, selected_document_type,
         detected_document_type, document_type_status, document_quality_status, authenticity_status
       ) values(
         '${UID.adaPending}', '${UID.adaPending}/nin-clean.png', 'pending', 'nin',
         'nin', 'matched', 'passed', 'authenticity_verified'
       ) returning id`
    );
    await asRole(
      db,
      "authenticated",
      UID.kycVerifier,
      `update public.verification_submissions set decision = 'approved', reviewer_id = '${UID.kycVerifier}', decided_at = now() where id = '${kycSubId}'`
    );
    const [{ verification_status }] = (
      await db.query<{ verification_status: string }>(
        `select verification_status from public.profiles where id = $1`,
        [UID.adaPending]
      )
    ).rows;
    assert.equal(verification_status, "verified");

    // 3. superstaff@demo.petfeb.test remains non-Super-Admin
    const legacySuper = (
      await asRole<{ ok: boolean }>(db, "authenticated", UID.legacyAll6, `select public.is_super_admin() as ok`)
    )[0].ok;
    assert.equal(legacySuper, false);

    // Legacy pure section account (products) still uploads to products/ media folder cleanly
    const [{ id: legacyMediaId }] = await asRole<{ id: string }>(
      db,
      "authenticated",
      UID.legacyProducts,
      `insert into storage.objects(bucket_id, name, owner) values('media', 'products/legacy-ok.jpg', '${UID.legacyProducts}') returning id`
    );
    assert.ok(legacyMediaId);

    // 4. Re-running M12 twice is idempotent, and running M12 on empty DB fails safely at pre-flight guard
    await db.exec(readFileSync(join(root, M8_TO_M12[4]), "utf8"));
    const bareDb = new PGlite();
    let preflightBlocked = false;
    try {
      await bareDb.exec(`create schema storage; create table storage.objects(id uuid); create table storage.buckets(id text);`);
      await bareDb.exec(readFileSync(join(root, M8_TO_M12[4]), "utf8"));
    } catch (e) {
      preflightBlocked = /prerequisite/i.test((e as Error).message);
    }
    assert.equal(preflightBlocked, true);
  });

  await test("13. Adversarial Banner Matrix: restore, publish, create, edit & Super Admin separation (H-1, L-1, M-1)", async () => {
    const uidCreate = "00000000-0000-0000-0000-0000000000fa";
    const uidRestore = "00000000-0000-0000-0000-0000000000fb";
    const uidPubRestore = "00000000-0000-0000-0000-0000000000fc";
    await createStaffAccount(db, uidCreate, "banner.cr@company.test", "Banner Creator", [
      "banners.view",
      "banners.create",
    ]);
    await createStaffAccount(db, uidRestore, "banner.rst@company.test", "Banner Restorer", [
      "banners.view",
      "banners.restore",
    ]);
    await createStaffAccount(db, uidPubRestore, "banner.pr@company.test", "Banner PubRest", [
      "banners.view",
      "banners.publish",
      "banners.restore",
    ]);

    // Seed an immutable banner_versions snapshot for 'shop.hero' and publish live initially
    const [{ id: savedVerId }] = await asRole<{ id: string }>(
      db,
      "service_role",
      null,
      `insert into public.banner_versions(
         placement_key, version_number, action_type, status,
         desktop_url, desktop_storage_path, desktop_mime_type, desktop_size_bytes, desktop_width, desktop_height, desktop_is_animated,
         mobile_url, mobile_storage_path, mobile_mime_type, mobile_size_bytes, mobile_width, mobile_height, mobile_is_animated,
         alt_text, cta_label, cta_url, notes
       ) values(
         'shop.hero', 1, 'uploaded', 'draft',
         'https://cdn.example.com/shop-v1.webp', 'banners/shop.hero/desktop-v1-opt.webp', 'image/webp', 12000, 1600, 500, false,
         'https://cdn.example.com/shop-v1-mob.webp', 'banners/shop.hero/mobile-v1-opt.webp', 'image/webp', 8000, 800, 500, false,
         'Shop V1 Alt', 'Shop Now', '/shop', 'Saved v1 snapshot'
       ) returning id`
    );
    assert.ok(savedVerId);
    await asRole(
      db,
      "service_role",
      null,
      `update public.site_banners
       set draft_desktop_url = 'https://cdn.example.com/shop-v2.webp',
           draft_desktop_storage_path = 'banners/shop.hero/desktop-v2-opt.webp',
           draft_alt_text = 'Shop V2 Alt',
           published_desktop_url = null,
           published_desktop_storage_path = null,
           published_alt_text = null,
           published_cta_label = null,
           published_cta_url = null,
           is_published = false,
           has_unpublished_changes = true
       where placement_key = 'shop.hero'`
    );

    // 1a. When placement is unpublished, banners.restore ONLY CANNOT publish (is_published=true) or set ANY published_* field
    for (const stmt of [
      `update public.site_banners set is_published = true where placement_key = 'shop.hero' returning placement_key`,
      `update public.site_banners set published_desktop_url = 'https://evil.example.com/pwn.webp' where placement_key = 'shop.hero' returning placement_key`,
      `update public.site_banners set published_alt_text = 'Tampered Live Alt' where placement_key = 'shop.hero' returning placement_key`,
      `update public.site_banners set published_cta_url = 'https://phish.example.com' where placement_key = 'shop.hero' returning placement_key`,
      `update public.site_banners set published_desktop_width = 999 where placement_key = 'shop.hero' returning placement_key`,
      `update public.site_banners set published_mobile_url = 'https://evil.example.com/m.webp' where placement_key = 'shop.hero' returning placement_key`,
      `update public.site_banners set published_at = now() where placement_key = 'shop.hero' returning placement_key`,
    ]) {
      assert.equal(await mustReject(db, "authenticated", uidRestore, stmt), true);
    }

    // Now publish live initially via service_role for remaining live-banner tampering & restore-to-draft tests
    await asRole(
      db,
      "service_role",
      null,
      `update public.site_banners
       set published_desktop_url = 'https://cdn.example.com/shop-v2.webp',
           published_desktop_storage_path = 'banners/shop.hero/desktop-v2-opt.webp',
           published_alt_text = 'Shop V2 Alt',
           published_cta_label = 'Explore',
           published_cta_url = '/shop?v=2',
           is_published = true,
           has_unpublished_changes = false
       where placement_key = 'shop.hero'`
    );

    // 1b. While live, banners.restore ONLY CANNOT partially unpublish, delete site_banners, or inject arbitrary draft URLs/CTAs
    for (const stmt of [
      `update public.site_banners set is_published = false, published_alt_text = 'Leftover Alt' where placement_key = 'shop.hero' returning placement_key`,
      `delete from public.site_banners where placement_key = 'shop.hero' returning placement_key`,
      `update public.site_banners set draft_desktop_url = 'https://evil.example.com/unapproved.webp', draft_alt_text = 'Evil Draft' where placement_key = 'shop.hero' returning placement_key`,
      `update public.site_banners
       set draft_desktop_url = 'https://cdn.example.com/shop-v1.webp',
           draft_desktop_storage_path = 'banners/shop.hero/desktop-v1-opt.webp',
           draft_desktop_mime_type = 'image/webp',
           draft_desktop_size_bytes = 12000,
           draft_desktop_width = 1600,
           draft_desktop_height = 500,
           draft_desktop_is_animated = false,
           draft_mobile_url = 'https://cdn.example.com/shop-v1-mob.webp',
           draft_mobile_storage_path = 'banners/shop.hero/mobile-v1-opt.webp',
           draft_mobile_mime_type = 'image/webp',
           draft_mobile_size_bytes = 8000,
           draft_mobile_width = 800,
           draft_mobile_height = 500,
           draft_mobile_is_animated = false,
           draft_alt_text = 'Shop V1 Alt',
           draft_cta_label = 'Shop Now',
           draft_cta_url = 'https://phish.example.com/inject'
       where placement_key = 'shop.hero' returning placement_key`,
    ]) {
      assert.equal(await mustReject(db, "authenticated", uidRestore, stmt), true);
    }

    // 2. banners.restore ONLY CAN restore saved immutable banner_versions snapshot into draft_* (live published_* untouched)
    const restoredToDraft = await asRole<{
      draft_desktop_url: string;
      published_desktop_url: string;
      is_published: boolean;
    }>(
      db,
      "authenticated",
      uidRestore,
      `update public.site_banners
       set draft_desktop_url = 'https://cdn.example.com/shop-v1.webp',
           draft_desktop_storage_path = 'banners/shop.hero/desktop-v1-opt.webp',
           draft_desktop_mime_type = 'image/webp',
           draft_desktop_size_bytes = 12000,
           draft_desktop_width = 1600,
           draft_desktop_height = 500,
           draft_desktop_is_animated = false,
           draft_mobile_url = 'https://cdn.example.com/shop-v1-mob.webp',
           draft_mobile_storage_path = 'banners/shop.hero/mobile-v1-opt.webp',
           draft_mobile_mime_type = 'image/webp',
           draft_mobile_size_bytes = 8000,
           draft_mobile_width = 800,
           draft_mobile_height = 500,
           draft_mobile_is_animated = false,
           draft_alt_text = 'Shop V1 Alt',
           draft_cta_label = 'Shop Now',
           draft_cta_url = '/shop',
           has_unpublished_changes = true
       where placement_key = 'shop.hero'
       returning draft_desktop_url, published_desktop_url, is_published`
    );
    assert.equal(restoredToDraft[0]?.draft_desktop_url, "https://cdn.example.com/shop-v1.webp");
    assert.equal(restoredToDraft[0]?.published_desktop_url, "https://cdn.example.com/shop-v2.webp");
    assert.equal(restoredToDraft[0]?.is_published, true);

    // 3. banners.restore ONLY CAN perform full built-in default reset (is_published=false + all assets cleared)
    const resetRes = await asRole<{ is_published: boolean; published_desktop_url: string | null }>(
      db,
      "authenticated",
      uidRestore,
      `update public.site_banners
       set draft_desktop_url = null, draft_desktop_storage_path = null, draft_desktop_mime_type = null,
           draft_desktop_size_bytes = null, draft_desktop_width = null, draft_desktop_height = null, draft_desktop_is_animated = false,
           draft_mobile_url = null, draft_mobile_storage_path = null, draft_mobile_mime_type = null,
           draft_mobile_size_bytes = null, draft_mobile_width = null, draft_mobile_height = null, draft_mobile_is_animated = false,
           draft_alt_text = null, draft_cta_label = null, draft_cta_url = null,
           published_desktop_url = null, published_desktop_storage_path = null, published_desktop_mime_type = null,
           published_desktop_size_bytes = null, published_desktop_width = null, published_desktop_height = null, published_desktop_is_animated = false,
           published_mobile_url = null, published_mobile_storage_path = null, published_mobile_mime_type = null,
           published_mobile_size_bytes = null, published_mobile_width = null, published_mobile_height = null, published_mobile_is_animated = false,
           published_alt_text = null, published_cta_label = null, published_cta_url = null,
           is_published = false, has_unpublished_changes = false
       where placement_key = 'shop.hero'
       returning is_published, published_desktop_url`
    );
    assert.equal(resetRes[0]?.is_published, false);
    assert.equal(resetRes[0]?.published_desktop_url, null);

    // 4. banners.create ONLY CANNOT INSERT or UPDATE live published metadata, CANNOT DELETE site_banners
    await asRole(db, "service_role", null, `delete from public.site_banners where placement_key = 'contact.hero'`);
    for (const stmt of [
      `insert into public.site_banners(placement_key, draft_desktop_url, published_desktop_url, is_published)
       values('contact.hero', 'https://cdn.example.com/a.webp', 'https://cdn.example.com/a.webp', true)`,
      `insert into public.site_banners(placement_key, draft_desktop_url, published_alt_text)
       values('contact.hero', 'https://cdn.example.com/a.webp', 'Sneaky Live Alt')`,
    ]) {
      assert.equal(await mustReject(db, "authenticated", uidCreate, stmt), true);
    }
    const createdDraft = await asRole<{ placement_key: string; is_published: boolean }>(
      db,
      "authenticated",
      uidCreate,
      `insert into public.site_banners(placement_key, draft_desktop_url, draft_alt_text, has_unpublished_changes)
       values('contact.hero', 'https://cdn.example.com/contact-created.webp', 'Created Draft', true)
       returning placement_key, is_published`
    );
    assert.equal(createdDraft[0]?.is_published, false);
    assert.equal(
      await mustReject(db, "authenticated", uidCreate, `delete from public.site_banners where placement_key = 'contact.hero'`),
      true
    );
    // Notice shop.hero STILL holds its banner_versions history; restore/publish test uses shop.hero!

    // 5. banners.publish + banners.restore CANNOT smuggle evil published_desktop_url alongside a valid version restore,
    //    and CAN validly restore full immutable snapshot & publish live!
    assert.equal(
      await mustReject(
        db,
        "authenticated",
        uidPubRestore,
        `update public.site_banners
         set draft_desktop_url = 'https://cdn.example.com/shop-v1.webp',
             draft_desktop_storage_path = 'banners/shop.hero/desktop-v1-opt.webp',
             draft_desktop_mime_type = 'image/webp',
             draft_desktop_size_bytes = 12000,
             draft_desktop_width = 1600,
             draft_desktop_height = 500,
             draft_desktop_is_animated = false,
             draft_mobile_url = 'https://cdn.example.com/shop-v1-mob.webp',
             draft_mobile_storage_path = 'banners/shop.hero/mobile-v1-opt.webp',
             draft_mobile_mime_type = 'image/webp',
             draft_mobile_size_bytes = 8000,
             draft_mobile_width = 800,
             draft_mobile_height = 500,
             draft_mobile_is_animated = false,
             draft_alt_text = 'Shop V1 Alt',
             draft_cta_label = 'Shop Now',
             draft_cta_url = '/shop',
             published_desktop_url = 'https://evil.example.com/smuggled.webp',
             published_desktop_storage_path = 'banners/shop.hero/desktop-v1-opt.webp',
             published_alt_text = 'Shop V1 Alt',
             is_published = true,
             has_unpublished_changes = false
         where placement_key = 'shop.hero' returning placement_key`
      ),
      true
    );

    const pubRest = await asRole<{ is_published: boolean; published_desktop_url: string }>(
      db,
      "authenticated",
      uidPubRestore,
      `update public.site_banners
       set draft_desktop_url = 'https://cdn.example.com/shop-v1.webp',
           draft_desktop_storage_path = 'banners/shop.hero/desktop-v1-opt.webp',
           draft_desktop_mime_type = 'image/webp',
           draft_desktop_size_bytes = 12000,
           draft_desktop_width = 1600,
           draft_desktop_height = 500,
           draft_desktop_is_animated = false,
           draft_mobile_url = 'https://cdn.example.com/shop-v1-mob.webp',
           draft_mobile_storage_path = 'banners/shop.hero/mobile-v1-opt.webp',
           draft_mobile_mime_type = 'image/webp',
           draft_mobile_size_bytes = 8000,
           draft_mobile_width = 800,
           draft_mobile_height = 500,
           draft_mobile_is_animated = false,
           draft_alt_text = 'Shop V1 Alt',
           draft_cta_label = 'Shop Now',
           draft_cta_url = '/shop',
           published_desktop_url = 'https://cdn.example.com/shop-v1.webp',
           published_desktop_storage_path = 'banners/shop.hero/desktop-v1-opt.webp',
           published_desktop_mime_type = 'image/webp',
           published_desktop_size_bytes = 12000,
           published_desktop_width = 1600,
           published_desktop_height = 500,
           published_desktop_is_animated = false,
           published_mobile_url = 'https://cdn.example.com/shop-v1-mob.webp',
           published_mobile_storage_path = 'banners/shop.hero/mobile-v1-opt.webp',
           published_mobile_mime_type = 'image/webp',
           published_mobile_size_bytes = 8000,
           published_mobile_width = 800,
           published_mobile_height = 500,
           published_mobile_is_animated = false,
           published_alt_text = 'Shop V1 Alt',
           published_cta_label = 'Shop Now',
           published_cta_url = '/shop',
           is_published = true,
           has_unpublished_changes = false
       where placement_key = 'shop.hero'
       returning is_published, published_desktop_url`
    );
    assert.equal(pubRest[0]?.is_published, true);
    assert.equal(pubRest[0]?.published_desktop_url, "https://cdn.example.com/shop-v1.webp");

    // 6. Super Admin CAN manage everything freely on site_banners
    const superUpd = await asRole<{ is_published: boolean }>(
      db,
      "authenticated",
      UID.superAdmin,
      `update public.site_banners set published_alt_text = 'Super Admin Alt', is_published = true where placement_key = 'shop.hero' returning is_published`
    );
    assert.equal(superUpd[0]?.is_published, true);

    // App-level permission helper ensures strict separation
    const restoreOnlyUser = { sections: [], permissions: ["banners.view", "banners.restore"], hasExplicitRbac: true, isSuperAdmin: false };
    assert.equal(canPerformBannerAction(restoreOnlyUser, "shop.hero", "restore"), true);
    assert.equal(canPerformBannerAction(restoreOnlyUser, "shop.hero", "publish"), false);
    assert.equal(canPerformBannerAction(restoreOnlyUser, "shop.hero", "edit"), false);
    assert.equal(canPerformBannerAction(restoreOnlyUser, "shop.hero", "create"), false);
  });

  await test("14. Adversarial Storage Matrix: live banner protection & derived variants + restore/publish blocks (M-2)", async () => {
    const uidRestore = "00000000-0000-0000-0000-0000000000fb";
    // Ensure 'home.hero' is published with desktop & mobile storage paths
    await asRole(
      db,
      "service_role",
      null,
      `update public.site_banners
       set is_published = true,
           published_desktop_url = 'https://cdn.example.com/hero-opt.webp',
           published_desktop_storage_path = 'banners/home.hero/desktop-live-opt.webp',
           published_mobile_url = 'https://cdn.example.com/hero-mob-opt.webp',
           published_mobile_storage_path = 'banners/home.hero/mobile-live-opt.webp',
           published_alt_text = 'Live Protected Hero'
       where placement_key = 'home.hero'`
    );

    const livePaths = [
      "banners/home.hero/desktop-live-opt.webp",
      "banners/home.hero/desktop-live-sm.webp",
      "banners/home.hero/desktop-live-thumb.webp",
      "banners/home.hero/mobile-live-opt.webp",
      "banners/home.hero/mobile-live-sm.webp",
      "banners/home.hero/mobile-live-thumb.webp",
    ];
    for (const p of [...livePaths, "banners/home.hero/unused-draft-opt.webp", "banners/home.hero/unused-draft-sm.webp"]) {
      await asRole(
        db,
        "service_role",
        null,
        `insert into storage.objects(bucket_id, name, owner) values('media', '${p}', '${UID.bannerEditor}')`
      );
    }

    // 1. banners.restore CANNOT upload or delete ANY banner storage file
    assert.equal(
      await mustReject(
        db,
        "authenticated",
        uidRestore,
        `insert into storage.objects(bucket_id, name, owner) values('media', 'banners/home.hero/rst-hack.webp', '${uidRestore}')`
      ),
      true
    );
    assert.equal(
      await mustReject(
        db,
        "authenticated",
        uidRestore,
        `delete from storage.objects where bucket_id = 'media' and name = 'banners/home.hero/unused-draft-opt.webp' returning id`
      ),
      true
    );

    // 2. banners.publish ONLY CANNOT upload or delete ANY banner storage file
    assert.equal(
      await mustReject(
        db,
        "authenticated",
        UID.bannerPublisher,
        `insert into storage.objects(bucket_id, name, owner) values('media', 'banners/home.hero/pub-hack.webp', '${UID.bannerPublisher}')`
      ),
      true
    );
    assert.equal(
      await mustReject(
        db,
        "authenticated",
        UID.bannerPublisher,
        `delete from storage.objects where bucket_id = 'media' and name = 'banners/home.hero/unused-draft-opt.webp' returning id`
      ),
      true
    );

    // 3. banners.edit AND even authenticated Super Admin CANNOT delete or overwrite/rename live published desktop/mobile or -sm/-thumb variants!
    for (const p of livePaths) {
      assert.equal(
        await mustReject(
          db,
          "authenticated",
          UID.bannerEditor,
          `delete from storage.objects where bucket_id = 'media' and name = '${p}' returning id`
        ),
        true
      );
      assert.equal(
        await mustReject(
          db,
          "authenticated",
          UID.bannerEditor,
          `update storage.objects set metadata = '{"hacked":true}'::jsonb where bucket_id = 'media' and name = '${p}' returning id`
        ),
        true
      );
      assert.equal(
        await mustReject(
          db,
          "authenticated",
          UID.superAdmin,
          `delete from storage.objects where bucket_id = 'media' and name = '${p}' returning id`
        ),
        true
      );
    }

    // 4. banners.create/edit CAN delete unused draft uploads and roll back failed draft upload
    const deletedUnused = await asRole<{ name: string }>(
      db,
      "authenticated",
      UID.bannerEditor,
      `delete from storage.objects
       where bucket_id = 'media' and name in ('banners/home.hero/unused-draft-opt.webp', 'banners/home.hero/unused-draft-sm.webp')
       returning name`
    );
    assert.equal(deletedUnused.length, 2);

    // 5. After unpublishing, banners.edit CAN clean up the previously live path
    await asRole(
      db,
      "service_role",
      null,
      `update public.site_banners set is_published = false, published_desktop_storage_path = null, published_mobile_storage_path = null where placement_key = 'home.hero'`
    );
    const cleanedAfterUnpublish = await asRole<{ name: string }>(
      db,
      "authenticated",
      UID.bannerEditor,
      `delete from storage.objects where bucket_id = 'media' and name = 'banners/home.hero/desktop-live-opt.webp' returning name`
    );
    assert.equal(cleanedAfterUnpublish.length, 1);
  });

  await test("15. Adversarial RBAC & Activity Log Matrix: deactivated role, synced sections, suspended staff, Buy Small scope (L-2)", async () => {
    const uidDeactivatedRole = "00000000-0000-0000-0000-0000000000fd";
    const uidSuspended = "00000000-0000-0000-0000-0000000000fe";
    const uidMixedLegacy = "00000000-0000-0000-0000-0000000000ff";

    // Role created & deactivated (`is_active = false`), assigned to uidDeactivatedRole + stale synced staff_sections!
    const [{ id: disabledRoleId }] = await asRole<{ id: string }>(
      db,
      "service_role",
      null,
      `insert into public.staff_roles(slug, name, is_active, is_system) values('disabled_test_role', 'Disabled Test Role', false, false) returning id`
    );
    await asRole(
      db,
      "service_role",
      null,
      `insert into public.staff_role_permissions(role_id, permission) values('${disabledRoleId}', 'products.edit'), ('${disabledRoleId}', 'verifications.approve')`
    );
    await createStaffAccount(db, uidDeactivatedRole, "disabled.role@company.test", "Disabled Role Staff", [], false, [
      "products",
      "verifications",
    ]);
    await db.query(`insert into public.staff_user_roles(user_id, role_id) values($1, $2)`, [uidDeactivatedRole, disabledRoleId]);

    // Suspended staff with active section & permission rows
    await createStaffAccount(db, uidSuspended, "suspended@company.test", "Suspended Staff", ["products.view"], true, ["products"]);
    await db.query(`update public.profiles set account_status = 'suspended' where id = $1`, [uidSuspended]);

    // Mixed legacy + Buy Small ONLY (staff_sections=['products'] + direct 'buy_small.view')
    await createStaffAccount(db, uidMixedLegacy, "mixed.legacy@company.test", "Mixed Legacy BS", ["buy_small.view"], false, ["products"]);

    // 1. Deactivated-role explicit-RBAC account CANNOT fall back to synced staff_sections or insert activity_logs
    const disSecs = await asRole<{ has_p: boolean; my_count: string }>(
      db,
      "authenticated",
      uidDeactivatedRole,
      `select public.has_section('products') as has_p, (select count(*) from public.my_sections()) as my_count`
    );
    assert.equal(disSecs[0].has_p, false);
    assert.equal(Number(disSecs[0].my_count), 0);
    for (const sec of ["products", "verifications", "cms", "other_updates"]) {
      assert.equal(
        await mustReject(
          db,
          "authenticated",
          uidDeactivatedRole,
          `insert into public.activity_logs(user_id, section, action, entity_type, entity_name) values('${uidDeactivatedRole}', '${sec}', 'spoof log', 'product', 'Blocked Product') returning id`
        ),
        true
      );
    }

    // 2. Suspended staff CANNOT pass has_section(), my_sections(), or activity_logs_insert
    const suspSecs = await asRole<{ has_p: boolean; my_count: string }>(
      db,
      "authenticated",
      uidSuspended,
      `select public.has_section('products') as has_p, (select count(*) from public.my_sections()) as my_count`
    );
    assert.equal(suspSecs[0].has_p, false);
    assert.equal(Number(suspSecs[0].my_count), 0);
    assert.equal(
      await mustReject(
        db,
        "authenticated",
        uidSuspended,
        `insert into public.activity_logs(user_id, section, action, entity_type, entity_name) values('${uidSuspended}', 'products', 'suspended log', 'product', 'Suspended Log Item') returning id`
      ),
      true
    );

    // 3. Buy Small reviewer CANNOT log to unrelated sections like 'products'/'verifications', ONLY 'other_updates'
    assert.equal(
      await mustReject(
        db,
        "authenticated",
        UID.buySmallReviewer,
        `insert into public.activity_logs(user_id, section, action, entity_type, entity_name) values('${UID.buySmallReviewer}', 'verifications', 'cross-section spoof', 'kyc', 'Customer KYC') returning id`
      ),
      true
    );
    const bsLog = await asRole<{ id: string }>(
      db,
      "authenticated",
      UID.buySmallReviewer,
      `insert into public.activity_logs(user_id, section, action, entity_type, entity_name) values('${UID.buySmallReviewer}', 'other_updates', 'reviewed plan', 'buy_small_application', 'PET-BSA-M12-1') returning id`
    );
    assert.equal(bsLog.length, 1);

    // 4. Mixed legacy ('products') + buy_small.view preserves legacy 'products' section + logs while blocking 'verifications'
    const mixedCheck = await asRole<{ has_prod: boolean; has_ver: boolean; my_secs: string[] }>(
      db,
      "authenticated",
      uidMixedLegacy,
      `select public.has_section('products') as has_prod, public.has_section('verifications') as has_ver, array(select public.my_sections()::text) as my_secs`
    );
    assert.equal(mixedCheck[0].has_prod, true);
    assert.equal(mixedCheck[0].has_ver, false);
    assert.deepEqual(mixedCheck[0].my_secs, ["products"]);

    // 5. Super Admin returns all sections via my_sections()
    const superSecs = await asRole<{ cnt: string }>(
      db,
      "authenticated",
      UID.superAdmin,
      `select count(*) as cnt from public.my_sections()`
    );
    assert.equal(Number(superSecs[0].cnt), 6);
  });

  await test("16. L-4: Removing petfeb.verification_sync GUC blocks client spoof while KYC trigger syncs normally", async () => {
    const uidCustomer = "00000000-0000-0000-0000-0000000000b9";
    await db.query("insert into auth.users(id, email) values($1, 'fresh.cust@example.com')", [uidCustomer]);
    await db.query(
      "insert into public.profiles(id, email, full_name, is_staff, account_status, verification_status) values($1, 'fresh.cust@example.com', 'Fresh Customer', false, 'active', 'not_started')",
      [uidCustomer]
    );

    // Client attempts GUC spoof in session + direct profile update -> MUST REJECT!
    assert.equal(
      await mustReject(
        db,
        "authenticated",
        uidCustomer,
        `select set_config('petfeb.verification_sync', 'on', true);
         update public.profiles set verification_status = 'verified' where id = '${uidCustomer}' returning id`
      ),
      true
    );

    // Legitimate customer KYC submission -> pending -> officer approval -> verified -> second customer rejection -> rejected
    const [{ id: sub1 }] = await asRole<{ id: string }>(
      db,
      "authenticated",
      uidCustomer,
      `insert into public.verification_submissions(user_id, id_document_path, decision)
       values('${uidCustomer}', '${uidCustomer}/doc.png', 'pending') returning id`
    );
    assert.equal(
      (await db.query<{ verification_status: string }>(`select verification_status from public.profiles where id = $1`, [uidCustomer])).rows[0].verification_status,
      "pending"
    );
    await asRole(
      db,
      "authenticated",
      UID.kycVerifier,
      `update public.verification_submissions
       set decision = 'approved',
           reviewer_id = '${UID.kycVerifier}',
           reviewed_by = '${UID.kycVerifier}',
           reviewed_at = now(),
           decided_at = now(),
           manual_override_used = true,
           manual_override_reason = 'Manual physical document verification passed clearly',
           review_notes = 'Inspected uploaded ID and confirmed authenticity'
       where id = '${sub1}'`
    );
    assert.equal(
      (await db.query<{ verification_status: string }>(`select verification_status from public.profiles where id = $1`, [uidCustomer])).rows[0].verification_status,
      "verified"
    );

    const uidCust2 = "00000000-0000-0000-0000-0000000000ba";
    await db.query("insert into auth.users(id, email) values($1, 'cust2@example.com')", [uidCust2]);
    await db.query(
      "insert into public.profiles(id, email, full_name, is_staff, account_status, verification_status) values($1, 'cust2@example.com', 'Customer Two', false, 'active', 'not_started')",
      [uidCust2]
    );
    const [{ id: sub2 }] = await asRole<{ id: string }>(
      db,
      "authenticated",
      uidCust2,
      `insert into public.verification_submissions(user_id, id_document_path, decision)
       values('${uidCust2}', '${uidCust2}/doc.png', 'pending') returning id`
    );
    await asRole(
      db,
      "authenticated",
      UID.kycVerifier,
      `update public.verification_submissions set decision = 'rejected', rejection_reason = 'Blurry ID', reviewer_id = '${UID.kycVerifier}', decided_at = now() where id = '${sub2}'`
    );
    assert.equal(
      (await db.query<{ verification_status: string }>(`select verification_status from public.profiles where id = $1`, [uidCust2])).rows[0].verification_status,
      "rejected"
    );
  });

  console.log(`\nM12 Security Hardening Suite Summary: ${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
