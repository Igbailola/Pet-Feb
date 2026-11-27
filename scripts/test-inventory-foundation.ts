import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import {
  DEFAULT_LOW_STOCK_THRESHOLD,
  PUBLIC_STOCK_STATUS_META,
  resolvePublicStockStatus,
} from "@/services/inventory";

const root = process.cwd();
let passed = 0;
let failed = 0;

async function test(name: string, fn: () => Promise<void> | void) {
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

async function asRole<T = Record<string, unknown>>(
  db: PGlite,
  role: "anon" | "authenticated" | "service_role",
  uid: string | null,
  sql: string,
  jwtRole?: string
): Promise<T[]> {
  await db.exec(`select set_config('request.jwt.claim.sub', '${uid ?? ""}', false)`);
  await db.exec(`select set_config('request.jwt.claim.role', '${jwtRole ?? role}', false)`);
  await db.exec(`set role ${role}`);
  try {
    return (await db.query<T>(sql)).rows;
  } finally {
    await db.exec("reset role");
    await db.exec("select set_config('request.jwt.claim.sub', '', false)");
    await db.exec("select set_config('request.jwt.claim.role', '', false)");
  }
}

async function mustFail(
  db: PGlite,
  role: "anon" | "authenticated" | "service_role",
  uid: string | null,
  sql: string,
  jwtRole?: string
): Promise<boolean> {
  try {
    await asRole(db, role, uid, sql, jwtRole);
    return false;
  } catch {
    return true;
  }
}

async function buildDb(): Promise<PGlite> {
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
      bucket_id text not null references storage.buckets(id),
      name text not null,
      owner uuid default auth.uid()
    );
    alter table storage.objects enable row level security;
    create function storage.foldername(name text) returns text[] language sql immutable as
      $$ select string_to_array(name, '/') $$;
    grant usage on schema storage to anon, authenticated, service_role;
    grant select, insert, update, delete on storage.objects to anon, authenticated, service_role;
    grant select on storage.buckets to anon, authenticated, service_role;
  `);

  const migrations = [
    "20261006000001_data_model_and_admin_sections.sql",
    "20261006000002_media_storage.sql",
    "20261006000003_activity_log_and_product_availability.sql",
    "20261008000001_verification_submission_details.sql",
    "20261113000001_product_compatibility_bundle.sql",
    "20261118000001_customer_verification_and_kyc_storage.sql",
    "20261121000001_least_privilege_grants_and_hardening.sql",
    "20261122000001_buy_small_agreements_payments_and_rbac.sql",
    "20261122000002_kyc_document_detection_and_authenticity.sql",
    "20261123000001_banner_placements_and_versions.sql",
    "20261124000001_staff_rbac_invitations_and_accountability.sql",
    "20261124000002_security_hardening_guards_and_least_privilege.sql",
    "20261124000003_media_format_support_and_variants.sql",
    "20261125000001_retire_public_staff_access_requests.sql",
  ];

  for (const file of migrations) {
    await db.exec(readFileSync(join(root, "supabase/migrations", file), "utf8"));
  }

  return db;
}

const UID = {
  superAdmin: "00000000-0000-0000-0000-000000000101",
  opsUpdate: "00000000-0000-0000-0000-000000000102", // Dr Dennis: products.view, inventory.view, inventory.update
  invManager: "00000000-0000-0000-0000-000000000103", // inventory.manage, inventory.view, products.view
  bdmView: "00000000-0000-0000-0000-000000000104", // Steve: products.view, inventory.view
  catalogEditor: "00000000-0000-0000-0000-000000000105", // products.view, products.edit (NO inventory.*)
  catalogViewer: "00000000-0000-0000-0000-000000000109", // products.view ONLY (NO inventory.*)
  suspendedOps: "00000000-0000-0000-0000-000000000106",
  deactivatedOps: "00000000-0000-0000-0000-000000000108",
  customer: "00000000-0000-0000-0000-000000000107",
};

const PROD_IN_STOCK = "10000000-0000-0000-0000-000000000001";
const PROD_OOS = "10000000-0000-0000-0000-000000000002";
const ACC_ONE = "20000000-0000-0000-0000-000000000001";

async function main() {
  console.log("=== PET-FEB PHASE 2B.2: HARDENED INVENTORY FOUNDATION TEST SUITE ===\n");
  const db = await buildDb();

  await db.exec(`
    insert into auth.users(id, email, email_confirmed_at) values
      ('${UID.superAdmin}', 'super@petfeb.test', now()),
      ('${UID.opsUpdate}', 'dennis.ops@petfeb.test', now()),
      ('${UID.invManager}', 'inv.manager@petfeb.test', now()),
      ('${UID.bdmView}', 'steve.bdm@petfeb.test', now()),
      ('${UID.catalogEditor}', 'catalog.edit@petfeb.test', now()),
      ('${UID.catalogViewer}', 'catalog.view@petfeb.test', now()),
      ('${UID.suspendedOps}', 'suspended.ops@petfeb.test', now()),
      ('${UID.deactivatedOps}', 'deactivated.ops@petfeb.test', now()),
      ('${UID.customer}', 'customer@petfeb.test', now());

    insert into public.profiles(id, email, full_name, is_staff, account_status, department) values
      ('${UID.superAdmin}', 'super@petfeb.test', 'Super Admin', true, 'active', 'Executive'),
      ('${UID.opsUpdate}', 'dennis.ops@petfeb.test', 'Dr Dennis', true, 'active', 'Operations'),
      ('${UID.invManager}', 'inv.manager@petfeb.test', 'Inventory Manager', true, 'active', 'Operations'),
      ('${UID.bdmView}', 'steve.bdm@petfeb.test', 'Steve BDM', true, 'active', 'Business Development'),
      ('${UID.catalogEditor}', 'catalog.edit@petfeb.test', 'Catalog Editor', true, 'active', 'Catalog'),
      ('${UID.catalogViewer}', 'catalog.view@petfeb.test', 'Catalog Viewer', true, 'active', 'Catalog'),
      ('${UID.suspendedOps}', 'suspended.ops@petfeb.test', 'Suspended Ops', true, 'suspended', 'Operations'),
      ('${UID.deactivatedOps}', 'deactivated.ops@petfeb.test', 'Deactivated Ops', true, 'deactivated', 'Operations'),
      ('${UID.customer}', 'customer@petfeb.test', 'Ada Customer', false, 'active', null)
    on conflict (id) do update set
      full_name = excluded.full_name,
      is_staff = excluded.is_staff,
      account_status = excluded.account_status,
      department = excluded.department;

    insert into public.staff_user_roles(user_id, role_id)
    select '${UID.superAdmin}', id from public.staff_roles where slug = 'super_admin';

    insert into public.staff_permissions(user_id, permission) values
      ('${UID.opsUpdate}', 'products.view'),
      ('${UID.opsUpdate}', 'inventory.view'),
      ('${UID.opsUpdate}', 'inventory.update'),
      ('${UID.invManager}', 'products.view'),
      ('${UID.invManager}', 'inventory.view'),
      ('${UID.invManager}', 'inventory.manage'),
      ('${UID.bdmView}', 'products.view'),
      ('${UID.bdmView}', 'inventory.view'),
      ('${UID.catalogEditor}', 'products.view'),
      ('${UID.catalogEditor}', 'products.edit'),
      ('${UID.catalogViewer}', 'products.view'),
      ('${UID.suspendedOps}', 'products.view'),
      ('${UID.suspendedOps}', 'inventory.view'),
      ('${UID.suspendedOps}', 'inventory.update'),
      ('${UID.deactivatedOps}', 'products.view'),
      ('${UID.deactivatedOps}', 'inventory.view'),
      ('${UID.deactivatedOps}', 'inventory.manage');

    insert into public.accessories(id, name, description, price, status) values
      ('${ACC_ONE}', 'MC4 Solar Connector Kit', 'Weatherproof connector pair', 15000, 'published');

    insert into public.products(id, slug, name, description, price, category, status, in_stock, specs, compatibility_bundle_accessory_id) values
      ('${PROD_IN_STOCK}', 'petfeb-5kva-hybrid', 'Pet-Feb 5kVA Hybrid Inverter', 'Hybrid inverter', 1250000, 'Solar Home System', 'published', true, '{"wattage":"5000W"}'::jsonb, '${ACC_ONE}'),
      ('${PROD_OOS}', 'petfeb-10kwh-lithium', 'Pet-Feb 10kWh Lithium Battery', 'LiFePO4 rack battery', 2400000, 'Batteries', 'published', false, '{"capacity":"10kWh"}'::jsonb, null);
  `);

  const m15Sql = readFileSync(
    join(root, "supabase/migrations/20261125000002_inventory_quantities_ledger_and_guards.sql"),
    "utf8"
  );

  await test("1. M15 replays cleanly twice (idempotent), separates private inventory_items, and preserves legacy unverified records", async () => {
    await db.exec(m15Sql);
    await db.exec(m15Sql);

    // Public products & accessories must NOT contain private inventory columns
    const privateCols = await db.query<{ table_name: string; column_name: string }>(`
      select table_name, column_name
      from information_schema.columns
      where table_schema = 'public'
        and table_name in ('products', 'accessories')
        and column_name in ('stock_quantity', 'low_stock_threshold', 'stock_is_verified', 'stock_verified_at', 'stock_verified_by')
    `);
    assert.equal(privateCols.rows.length, 0);

    // Existing legacy products keep in_stock & stock_status without invented quantities
    const prods = await db.query<{
      id: string;
      price: string;
      in_stock: boolean;
      stock_status: string;
      compatibility_bundle_accessory_id: string | null;
    }>(`select id, price, in_stock, stock_status, compatibility_bundle_accessory_id from public.products order by id`);
    assert.equal(prods.rows.length, 2);
    assert.deepEqual(prods.rows[0], {
      id: PROD_IN_STOCK,
      price: "1250000.00",
      in_stock: true,
      stock_status: "in_stock",
      compatibility_bundle_accessory_id: ACC_ONE,
    });
    assert.equal(prods.rows[1].in_stock, false);
    assert.equal(prods.rows[1].stock_status, "out_of_stock");

    // Seeded inventory_items are unverified with NULL quantity, threshold 3, and 0 fake movements
    const items = await db.query<{
      item_type: string;
      item_id: string;
      stock_quantity: number | null;
      low_stock_threshold: number;
      stock_is_verified: boolean;
    }>(`select item_type, item_id, stock_quantity, low_stock_threshold, stock_is_verified from public.inventory_items order by item_type, item_id`);
    assert.equal(items.rows.length, 3);
    for (const row of items.rows) {
      assert.equal(row.stock_quantity, null);
      assert.equal(row.low_stock_threshold, 3);
      assert.equal(row.stock_is_verified, false);
    }
    const mvCount = (await db.query<{ c: number }>(`select count(*)::int as c from public.inventory_movements`)).rows[0].c;
    assert.equal(mvCount, 0);
  });

  await test("2. V1: Anonymous AND signed-in ordinary customers CANNOT read private inventory_items or inventory_settings", async () => {
    // Public catalog read works for both anon and signed-in customer with ONLY public availability
    const anonProds = await asRole<{ id: string; in_stock: boolean; stock_status: string }>(
      db,
      "anon",
      null,
      `select id, in_stock, stock_status from public.products where id = '${PROD_IN_STOCK}'`
    );
    assert.equal(anonProds.length, 1);
    assert.equal(anonProds[0].stock_status, "in_stock");

    const custProds = await asRole<{ id: string; in_stock: boolean; stock_status: string }>(
      db,
      "authenticated",
      UID.customer,
      `select id, in_stock, stock_status from public.products where id = '${PROD_IN_STOCK}'`
    );
    assert.equal(custProds.length, 1);
    assert.equal(custProds[0].stock_status, "in_stock");

    // anon blocked at privilege layer from inventory_items, inventory_movements, inventory_settings
    assert.equal(await mustFail(db, "anon", null, `select * from public.inventory_items`), true);
    assert.equal(await mustFail(db, "anon", null, `select * from public.inventory_movements`), true);
    assert.equal(await mustFail(db, "anon", null, `select * from public.inventory_settings`), true);

    // Signed-in customer sees 0 rows in inventory_items, inventory_movements, inventory_settings
    assert.equal((await asRole(db, "authenticated", UID.customer, `select * from public.inventory_items`)).length, 0);
    assert.equal((await asRole(db, "authenticated", UID.customer, `select * from public.inventory_movements`)).length, 0);
    assert.equal((await asRole(db, "authenticated", UID.customer, `select * from public.inventory_settings`)).length, 0);
  });

  await test("3. Active authorised inventory staff CAN read inventory_items; suspended and deactivated staff CANNOT read or modify", async () => {
    assert.equal((await asRole(db, "authenticated", UID.bdmView, `select * from public.inventory_items`)).length, 3);
    assert.equal((await asRole(db, "authenticated", UID.opsUpdate, `select * from public.inventory_items`)).length, 3);
    assert.equal((await asRole(db, "authenticated", UID.invManager, `select * from public.inventory_items`)).length, 3);
    assert.equal((await asRole(db, "authenticated", UID.superAdmin, `select * from public.inventory_items`)).length, 3);

    // H1: Catalogue-only staff (products.view alone and products.view + products.edit) see 0 private inventory rows
    for (const catOnlyUid of [UID.catalogViewer, UID.catalogEditor]) {
      assert.equal((await asRole(db, "authenticated", catOnlyUid, `select * from public.inventory_items`)).length, 0);
      assert.equal((await asRole(db, "authenticated", catOnlyUid, `select * from public.inventory_movements`)).length, 0);
      assert.equal((await asRole(db, "authenticated", catOnlyUid, `select * from public.inventory_settings`)).length, 0);
    }

    // Suspended & deactivated staff see 0 rows and fail all mutations
    for (const inactiveUid of [UID.suspendedOps, UID.deactivatedOps]) {
      assert.equal((await asRole(db, "authenticated", inactiveUid, `select * from public.inventory_items`)).length, 0);
      assert.equal((await asRole(db, "authenticated", inactiveUid, `select * from public.inventory_movements`)).length, 0);
      assert.equal((await asRole(db, "authenticated", inactiveUid, `select * from public.inventory_settings`)).length, 0);
      assert.equal(
        await mustFail(
          db,
          "authenticated",
          inactiveUid,
          `select * from public.apply_inventory_movement('product', '${PROD_IN_STOCK}', 'initial_stock_count', 5, 'Inactive attempt')`
        ),
        true
      );
      assert.equal(
        await mustFail(
          db,
          "authenticated",
          inactiveUid,
          `select * from public.update_inventory_low_stock_threshold('product', '${PROD_IN_STOCK}', 2)`
        ),
        true
      );
    }
  });

  await test("4. V2: Direct stock_quantity UPDATE/INSERT/DELETE on inventory_items is rejected for ALL authenticated roles", async () => {
    for (const uid of [UID.customer, UID.bdmView, UID.opsUpdate, UID.invManager, UID.superAdmin]) {
      assert.equal(
        await mustFail(
          db,
          "authenticated",
          uid,
          `update public.inventory_items set stock_quantity = 99, stock_is_verified = true where item_id = '${PROD_IN_STOCK}'`
        ),
        true
      );
      assert.equal(
        await mustFail(
          db,
          "authenticated",
          uid,
          `delete from public.inventory_items where item_id = '${PROD_IN_STOCK}'`
        ),
        true
      );
    }
  });

  await test("5. RPC creates exactly one movement per change, syncs public stock_status, and rolls back atomically on failure", async () => {
    // Unverified payment/dispatch deduction is blocked and leaves 0 movements & unverified state
    assert.equal(
      await mustFail(
        db,
        "service_role",
        null,
        `select * from public.apply_inventory_movement('product', '${PROD_IN_STOCK}', 'order_payment_deduction', 1, 'Unverified order', 'order', 'ORD-UNV')`
      ),
      true
    );
    assert.equal((await db.query<{ c: number }>(`select count(*)::int as c from public.inventory_movements`)).rows[0].c, 0);

    // Dr Dennis performs initial physical stock count of 5 -> exactly 1 movement created
    const [m1] = await asRole<{
      movement_type: string;
      previous_quantity: number | null;
      quantity_delta: number;
      new_quantity: number;
      actor_name_snapshot: string;
    }>(
      db,
      "authenticated",
      UID.opsUpdate,
      `select * from public.apply_inventory_movement('product', '${PROD_IN_STOCK}', 'initial_stock_count', 5, 'Physical stock count', 'stock_count', 'CNT-01')`
    );
    assert.equal(m1.movement_type, "initial_stock_count");
    assert.equal(m1.previous_quantity, null);
    assert.equal(m1.quantity_delta, 5);
    assert.equal(m1.new_quantity, 5);
    assert.equal(m1.actor_name_snapshot, "Dr Dennis");
    assert.equal((await db.query<{ c: number }>(`select count(*)::int as c from public.inventory_movements`)).rows[0].c, 1);

    // Service-role payment deduction: 5 -> 3 (<= threshold 3 => few_left)
    await asRole(
      db,
      "service_role",
      null,
      `select * from public.apply_inventory_movement('product', '${PROD_IN_STOCK}', 'order_payment_deduction', 2, 'Verified payment', 'order', 'ORD-1001')`
    );
    let pub = (await db.query<{ in_stock: boolean; stock_status: string }>(`select in_stock, stock_status from public.products where id = '${PROD_IN_STOCK}'`)).rows[0];
    assert.deepEqual(pub, { in_stock: true, stock_status: "few_left" });

    // Duplicate reference fails atomically — stock stays 3 and movement count stays 2!
    assert.equal(
      await mustFail(
        db,
        "service_role",
        null,
        `select * from public.apply_inventory_movement('product', '${PROD_IN_STOCK}', 'order_payment_deduction', 2, 'Duplicate webhook', 'order', 'ORD-1001')`
      ),
      true
    );
    // Oversell attempt fails atomically — stock stays 3 and movement count stays 2!
    assert.equal(
      await mustFail(
        db,
        "service_role",
        null,
        `select * from public.apply_inventory_movement('product', '${PROD_IN_STOCK}', 'order_payment_deduction', 4, 'Insufficient stock', 'order', 'ORD-1002')`
      ),
      true
    );
    const afterFails = (await db.query<{ stock_quantity: number }>(`select stock_quantity from public.inventory_items where item_id = '${PROD_IN_STOCK}'`)).rows[0];
    assert.equal(afterFails.stock_quantity, 3);
    assert.equal((await db.query<{ c: number }>(`select count(*)::int as c from public.inventory_movements`)).rows[0].c, 2);

    // Buy Small dispatch deduction: 3 -> 0 (out_of_stock, in_stock=false)
    await asRole(
      db,
      "service_role",
      null,
      `select * from public.apply_inventory_movement('product', '${PROD_IN_STOCK}', 'buy_small_dispatch_deduction', 3, 'Physical dispatch', 'buy_small_agreement', 'BSA-01')`
    );
    pub = (await db.query<{ in_stock: boolean; stock_status: string }>(`select in_stock, stock_status from public.products where id = '${PROD_IN_STOCK}'`)).rows[0];
    assert.deepEqual(pub, { in_stock: false, stock_status: "out_of_stock" });

    // Verified product in_stock cannot be manually flipped directly on public.products by opsUpdate
    assert.equal(
      await mustFail(db, "authenticated", UID.opsUpdate, `update public.products set in_stock = true where id = '${PROD_IN_STOCK}'`),
      true
    );

    // Independent accessory initial count (2 <= 3 => few_left)
    await asRole(
      db,
      "authenticated",
      UID.opsUpdate,
      `select * from public.apply_inventory_movement('accessory', '${ACC_ONE}', 'initial_stock_count', 2, 'Accessory count', 'stock_count', 'CNT-ACC-01')`
    );
    const accPub = (await db.query<{ in_stock: boolean; stock_status: string }>(`select in_stock, stock_status from public.accessories where id = '${ACC_ONE}'`)).rows[0];
    assert.deepEqual(accPub, { in_stock: true, stock_status: "few_left" });
  });

  await test("6. V3: Zero GUC bypass — products.edit-only staff CANNOT spoof petfeb.inventory_rpc to bypass inventory permissions", async () => {
    // Catalog editor CAN edit product description
    const edited = await asRole<{ description: string }>(
      db,
      "authenticated",
      UID.catalogEditor,
      `update public.products set description = 'Updated spec text' where id = '${PROD_OOS}' returning description`
    );
    assert.equal(edited[0].description, "Updated spec text");

    // Attempt GUC spoof before updating in_stock on legacy unverified PROD_OOS -> MUST FAIL
    const gucSpoofFailed = await mustFail(
      db,
      "authenticated",
      UID.catalogEditor,
      `do $$ begin
         perform set_config('petfeb.inventory_rpc', 'on', true);
         update public.products set in_stock = true where id = '${PROD_OOS}';
       end $$;`
    );
    assert.equal(gucSpoofFailed, true);

    // Verify M15 SQL contains zero petfeb.inventory_rpc references
    assert.equal(m15Sql.includes("petfeb.inventory_rpc"), false);
  });

  await test("7. V4: Anon, unauthenticated authenticated-role without sub, and ordinary staff CANNOT impersonate service_role or run deductions", async () => {
    // Anon cannot call apply_inventory_movement
    assert.equal(
      await mustFail(
        db,
        "anon",
        null,
        `select * from public.apply_inventory_movement('product', '${PROD_IN_STOCK}', 'order_payment_deduction', 1, 'Anon spoof', 'order', 'ORD-ANON')`
      ),
      true
    );

    // Authenticated role with empty sub (missing identity) AND spoofed jwt role='service_role' MUST FAIL
    assert.equal(
      await mustFail(
        db,
        "authenticated",
        null,
        `select * from public.apply_inventory_movement('product', '${PROD_IN_STOCK}', 'order_payment_deduction', 1, 'Null sub spoof', 'order', 'ORD-NULLSUB')`,
        "service_role"
      ),
      true
    );

    // Ordinary staff (opsUpdate, invManager, even Super Admin via authenticated role) cannot invoke payment/dispatch deductions
    for (const staffUid of [UID.opsUpdate, UID.invManager, UID.superAdmin]) {
      assert.equal(
        await mustFail(
          db,
          "authenticated",
          staffUid,
          `select * from public.apply_inventory_movement('product', '${PROD_IN_STOCK}', 'order_payment_deduction', 1, 'Staff deduction attempt', 'order', 'ORD-STAFF')`
        ),
        true
      );
      assert.equal(
        await mustFail(
          db,
          "authenticated",
          staffUid,
          `select * from public.apply_inventory_movement('product', '${PROD_IN_STOCK}', 'buy_small_dispatch_deduction', 1, 'Staff dispatch attempt', 'buy_small_agreement', 'BSA-STAFF')`
        ),
        true
      );
    }
  });

  await test("8. V5 & Thresholds: inventory_settings.updated_by cannot be spoofed; threshold boundaries & catalog protection hold", async () => {
    // opsUpdate CANNOT change per-item threshold or global settings, and CANNOT edit price/status/delete
    assert.equal(
      await mustFail(db, "authenticated", UID.opsUpdate, `select * from public.update_inventory_low_stock_threshold('product', '${PROD_IN_STOCK}', 6)`),
      true
    );
    assert.equal(
      (await asRole(db, "authenticated", UID.opsUpdate, `update public.inventory_settings set default_low_stock_threshold = 9 where id = 'default' returning id`)).length,
      0
    );
    assert.equal(await mustFail(db, "authenticated", UID.opsUpdate, `update public.products set price = 1 where id = '${PROD_IN_STOCK}'`), true);
    assert.equal(await mustFail(db, "authenticated", UID.opsUpdate, `update public.products set status = 'draft' where id = '${PROD_IN_STOCK}'`), true);
    assert.equal(await mustFail(db, "authenticated", UID.opsUpdate, `update public.accessories set price = 1 where id = '${ACC_ONE}'`), true);
    assert.equal((await asRole(db, "authenticated", UID.opsUpdate, `delete from public.products where id = '${PROD_IN_STOCK}' returning id`)).length, 0);

    // invManager CANNOT spoof updated_by column on inventory_settings (column privilege revoked)
    assert.equal(
      await mustFail(
        db,
        "authenticated",
        UID.invManager,
        `update public.inventory_settings set default_low_stock_threshold = 4, updated_by = '${UID.superAdmin}' where id = 'default'`
      ),
      true
    );
    // invManager CAN update default_low_stock_threshold cleanly, and trigger stamps updated_by = UID.invManager
    const [updatedSettings] = await asRole<{ default_low_stock_threshold: number; updated_by: string }>(
      db,
      "authenticated",
      UID.invManager,
      `update public.inventory_settings set default_low_stock_threshold = 4 where id = 'default' returning default_low_stock_threshold, updated_by`
    );
    assert.equal(updatedSettings.default_low_stock_threshold, 4);
    assert.equal(updatedSettings.updated_by, UID.invManager);

    // invManager CAN update per-item threshold via RPC, which immediately re-syncs public stock_status
    await asRole(
      db,
      "authenticated",
      UID.opsUpdate,
      `select * from public.apply_inventory_movement('product', '${PROD_IN_STOCK}', 'restock', 4, 'Restocked 4 units', 'manual', 'PO-99')`
    );
    await asRole(
      db,
      "authenticated",
      UID.invManager,
      `select * from public.update_inventory_low_stock_threshold('product', '${PROD_IN_STOCK}', 5)`
    );
    const resynced = (await db.query<{ stock_status: string }>(`select stock_status from public.products where id = '${PROD_IN_STOCK}'`)).rows[0];
    assert.equal(resynced.stock_status, "few_left"); // 4 <= 5

    // invManager still CANNOT edit prices, publish, or delete
    assert.equal(await mustFail(db, "authenticated", UID.invManager, `update public.products set price = 1 where id = '${PROD_IN_STOCK}'`), true);
    assert.equal(await mustFail(db, "authenticated", UID.invManager, `update public.products set status = 'draft' where id = '${PROD_IN_STOCK}'`), true);
  });

  await test("9. Movement ledger immutability, auto-provisioning on new product insert, Super Admin & app helper alignment", async () => {
    // Ledger immutability across all roles
    assert.equal(await mustFail(db, "authenticated", UID.superAdmin, `update public.inventory_movements set reason = 'tamper'`), true);
    assert.equal(await mustFail(db, "authenticated", UID.superAdmin, `delete from public.inventory_movements`), true);
    assert.equal(await mustFail(db, "service_role", null, `update public.inventory_movements set reason = 'tamper'`), true);
    assert.equal(await mustFail(db, "service_role", null, `delete from public.inventory_movements`), true);

    // New product insert automatically provisions an unverified inventory_items row using current default_low_stock_threshold (4)
    const [newProd] = await asRole<{ id: string }>(
      db,
      "authenticated",
      UID.superAdmin,
      `insert into public.products(slug, name, price, category, status) values('petfeb-new-panel', '550W Monocrystalline Panel', 180000, 'Solar Panels', 'published') returning id`
    );
    const newInv = (
      await db.query<{ stock_quantity: number | null; stock_is_verified: boolean; low_stock_threshold: number }>(
        `select stock_quantity, stock_is_verified, low_stock_threshold from public.inventory_items where item_type = 'product' and item_id = '${newProd.id}'`
      )
    ).rows[0];
    assert.deepEqual(newInv, { stock_quantity: null, stock_is_verified: false, low_stock_threshold: 4 });

    // App helper checks
    assert.equal(DEFAULT_LOW_STOCK_THRESHOLD, 3);
    assert.equal(PUBLIC_STOCK_STATUS_META.in_stock.label, "In Stock");
    assert.equal(PUBLIC_STOCK_STATUS_META.few_left.label, "Few Left");
    assert.equal(PUBLIC_STOCK_STATUS_META.out_of_stock.label, "Out of Stock");
    assert.equal(resolvePublicStockStatus({ stock_status: "few_left" }), "few_left");
  });

  console.log(`\nPhase 2B.2 Hardened Inventory Foundation Summary: ${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
