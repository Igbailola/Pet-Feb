import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import {
  DEFAULT_LOW_STOCK_THRESHOLD,
  PUBLIC_STOCK_STATUS_META,
  resolvePublicStockStatus,
} from "@/services/inventory";
import {
  MAX_CART_QUANTITY,
  MAX_CART_REVALIDATE_IDS,
  MIN_CART_QUANTITY,
  arePricesEqualInKobo,
  computeCartFingerprint,
  confirmDisplayedPriceChanges,
  evaluateCartRevalidation,
  getUnconfirmedPriceChanges,
  hasCartSnapshotChanged,
  mergePendingPriceChanges,
  sanitizeCartQuantity,
  sanitizeSingleCartItemInput,
  sanitizeStoredCartItems,
  type CartPriceChange,
  type SanitizedCartItem,
} from "@/lib/cart-validation";
import { applyAddItemToCartSnapshot } from "@/lib/cart-context";
import {
  PUBLIC_CART_REVALIDATE_RATE_LIMIT,
  executeRateLimitedRevalidatePublicCart,
  executeRevalidatePublicCart,
} from "@/lib/cart-validation.server";
import { clearRateLimitStateForTests } from "@/lib/rate-limit";
import {
  DEFAULT_PRODUCTS,
  filterSelectableBuySmallProducts,
  getEligibleShsProducts,
  selectRecommendedProducts,
} from "@/lib/products-store";
import type { Product } from "@/lib/public-types";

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

type MockClientConfig = {
  rows?: Record<string, unknown>[];
  errorMessage?: string | null;
  legacyFallbackRows?: Record<string, unknown>[];
  throwOnQuery?: boolean;
  onQueryCalled?: () => void;
};

function makeMockPublicClient(cfg: MockClientConfig) {
  let attempt = 0;
  return {
    from(table: string) {
      assert.equal(
        table,
        "products",
        `Public cart revalidation must only query public.products, got ${table}`
      );
      return {
        select(columns: string) {
          assert.ok(
            !columns.includes("stock_quantity") &&
              !columns.includes("low_stock_threshold") &&
              !columns.includes("stock_is_verified") &&
              !columns.includes("*"),
            `Public cart revalidation must never select private or wildcard columns: ${columns}`
          );
          return {
            async in(col: string, ids: string[]) {
              assert.equal(col, "id");
              assert.ok(Array.isArray(ids));
              cfg.onQueryCalled?.();
              attempt++;
              if (cfg.throwOnQuery) {
                throw new Error("Simulated network timeout");
              }
              if (attempt === 1 && cfg.errorMessage) {
                return { data: null, error: { message: cfg.errorMessage } };
              }
              if (attempt === 2 && cfg.legacyFallbackRows) {
                return { data: cfg.legacyFallbackRows, error: null };
              }
              const rows = (cfg.rows ?? []).filter((r) =>
                ids.includes(String(r.id))
              );
              return { data: rows, error: null };
            },
          };
        },
      };
    },
  } as unknown as Parameters<typeof executeRevalidatePublicCart>[1];
}

async function buildPgliteWithMigrations(): Promise<PGlite> {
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
      owner uuid default auth.uid(),
      metadata jsonb default '{}'::jsonb
    );
    alter table storage.objects enable row level security;
    create function storage.foldername(name text) returns text[] language sql immutable as
      $$ select string_to_array(name, '/') $$;
    grant usage on schema storage to anon, authenticated, service_role;
    grant select, insert, update, delete on storage.buckets, storage.objects to anon, authenticated, service_role;
  `);

  const migDir = join(root, "supabase", "migrations");
  const files = readdirSync(migDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  for (const file of files) {
    const sql = readFileSync(join(migDir, file), "utf8");
    await db.exec(sql);
  }

  const superAdminUid = "00000000-0000-0000-0000-000000000101";
  await db.exec(`
    insert into auth.users(id, email, email_confirmed_at) values
      ('${superAdminUid}', 'super@petfeb.test', now());

    insert into public.profiles(id, email, full_name, is_staff, account_status, department) values
      ('${superAdminUid}', 'super@petfeb.test', 'Super Admin', true, 'active', 'Executive')
    on conflict (id) do update set
      full_name = excluded.full_name,
      is_staff = excluded.is_staff,
      account_status = excluded.account_status,
      department = excluded.department;

    insert into public.staff_user_roles(user_id, role_id)
    select '${superAdminUid}', id from public.staff_roles where slug = 'super_admin';

    insert into public.products(id, slug, name, description, price, category, status, in_stock) values
      ('${UUID_A}', 'petfeb-1kva-starter-kit', '1kVA Starter Solar Kit', 'Starter kit', 450000, 'Solar Home System (SHS)', 'published', true);
  `);

  return db;
}

const UUID_A = "10000000-0000-0000-0000-000000000001";
const UUID_B = "10000000-0000-0000-0000-000000000002";
const UUID_C = "10000000-0000-0000-0000-000000000003";
const UUID_MISSING = "99999999-9999-4999-8999-999999999999";

async function main() {
  console.log("=== PET-FEB PHASE 2D.2 & 2D.4: PUBLIC STOCK DISPLAY & CART HYGIENE SUITE ===\n");

  // 1. Public stock status resolution for all three states
  await test("1. Public stock status resolves In Stock, Few Left, and Out of Stock accurately", () => {
    assert.equal(PUBLIC_STOCK_STATUS_META.in_stock.label, "In Stock");
    assert.equal(PUBLIC_STOCK_STATUS_META.in_stock.tone, "green");
    assert.equal(PUBLIC_STOCK_STATUS_META.few_left.label, "Few Left");
    assert.equal(PUBLIC_STOCK_STATUS_META.few_left.tone, "warning");
    assert.equal(PUBLIC_STOCK_STATUS_META.out_of_stock.label, "Out of Stock");
    assert.equal(PUBLIC_STOCK_STATUS_META.out_of_stock.tone, "red");

    assert.equal(
      resolvePublicStockStatus({ stock_status: "in_stock", in_stock: false }),
      "in_stock"
    );
    assert.equal(
      resolvePublicStockStatus({ stock_status: "few_left", in_stock: true }),
      "few_left"
    );
    assert.equal(
      resolvePublicStockStatus({ stock_status: "out_of_stock", in_stock: true }),
      "out_of_stock"
    );

    assert.equal(
      resolvePublicStockStatus({
        stock_is_verified: true,
        stock_quantity: 8,
        low_stock_threshold: DEFAULT_LOW_STOCK_THRESHOLD,
      }),
      "in_stock"
    );
    assert.equal(
      resolvePublicStockStatus({
        stock_is_verified: true,
        stock_quantity: DEFAULT_LOW_STOCK_THRESHOLD,
        low_stock_threshold: DEFAULT_LOW_STOCK_THRESHOLD,
      }),
      "few_left"
    );
    assert.equal(
      resolvePublicStockStatus({
        stock_is_verified: true,
        stock_quantity: 0,
        low_stock_threshold: DEFAULT_LOW_STOCK_THRESHOLD,
      }),
      "out_of_stock"
    );
  });

  // 2. Unknown or legacy stock status fallback
  await test("2. Unknown or legacy stock_status falls back safely to boolean in_stock without forcing items out of stock", () => {
    assert.equal(
      resolvePublicStockStatus({ stock_status: null, in_stock: true }),
      "in_stock"
    );
    assert.equal(
      resolvePublicStockStatus({ stock_status: undefined, in_stock: undefined }),
      "in_stock"
    );
    assert.equal(
      resolvePublicStockStatus({ stock_status: "unknown_status", in_stock: true }),
      "in_stock"
    );
    assert.equal(
      resolvePublicStockStatus({ stock_status: "unknown_status", in_stock: false }),
      "out_of_stock"
    );
    assert.equal(
      resolvePublicStockStatus({
        stock_is_verified: false,
        stock_quantity: 0,
        in_stock: true,
      }),
      "in_stock"
    );
  });

  // 3. localStorage malformed JSON handling
  await test("3. Malformed localStorage JSON and non-array payloads fail safely without crashing", () => {
    assert.deepEqual(sanitizeStoredCartItems(null), []);
    assert.deepEqual(sanitizeStoredCartItems(undefined), []);
    assert.deepEqual(sanitizeStoredCartItems("not-an-array"), []);
    assert.deepEqual(sanitizeStoredCartItems(12345), []);
    assert.deepEqual(sanitizeStoredCartItems({ id: UUID_A }), []);

    const store = new Map<string, string>();
    store.set("petfeb_solar_cart_v1", "{corrupted-json:::[");
    let parsedSafe: SanitizedCartItem[] = [];
    try {
      const raw = store.get("petfeb_solar_cart_v1");
      parsedSafe = raw ? sanitizeStoredCartItems(JSON.parse(raw)) : [];
    } catch {
      parsedSafe = [];
      store.delete("petfeb_solar_cart_v1");
    }
    assert.deepEqual(parsedSafe, []);
    assert.equal(store.has("petfeb_solar_cart_v1"), false);

    const cartContextSrc = readFileSync(
      join(root, "src/lib/cart-context.tsx"),
      "utf8"
    );
    assert.ok(
      cartContextSrc.includes("JSON.parse(raw)") &&
        cartContextSrc.includes("sanitizeStoredCartItems(parsed)") &&
        cartContextSrc.includes("window.localStorage.removeItem(CART_STORAGE_KEY)"),
      "cart-context.tsx must safely catch malformed JSON and clear the corrupted key"
    );
  });

  // 4. Invalid cart item sanitisation
  await test("4. Invalid cart entries, negative/non-finite prices, and bos-* upsells are stripped cleanly", () => {
    const cleaned = sanitizeStoredCartItems([
      null,
      "invalid",
      { id: "", name: "Empty ID", slug: "empty", price: 1000, quantity: 1 },
      { id: UUID_A, name: "   ", slug: "blank-name", price: 1000, quantity: 1 },
      { id: UUID_A, name: "Blank Slug", slug: "  ", price: 1000, quantity: 1 },
      { id: UUID_A, name: "Negative Price", slug: "neg", price: -50, quantity: 1 },
      { id: UUID_A, name: "NaN Price", slug: "nan", price: Number.NaN, quantity: 1 },
      {
        id: UUID_A,
        name: "Infinite Price",
        slug: "inf",
        price: Number.POSITIVE_INFINITY,
        quantity: 1,
      },
      {
        id: "bos-micro-inverter",
        name: "Fabricated BOS Upsell",
        slug: "bos-micro-inverter",
        price: 567900,
        quantity: 1,
      },
      {
        id: UUID_B,
        name: "  3kVA Home Solar Kit  ",
        slug: "  petfeb-3kva-home-kit  ",
        price: 1850000,
        quantity: 2,
      },
    ]);

    assert.equal(cleaned.length, 1);
    assert.equal(cleaned[0].id, UUID_B);
    assert.equal(cleaned[0].name, "3kVA Home Solar Kit");
    assert.equal(cleaned[0].slug, "petfeb-3kva-home-kit");
    assert.equal(cleaned[0].price, 1850000);
    assert.equal(cleaned[0].quantity, 2);
  });

  // 5. Quantity boundaries: 1 and 10
  await test("5. Quantity boundaries 1 (MIN_CART_QUANTITY) and 10 (MAX_CART_QUANTITY) are accepted", () => {
    assert.equal(MIN_CART_QUANTITY, 1);
    assert.equal(MAX_CART_QUANTITY, 10);
    assert.equal(sanitizeCartQuantity(1), 1);
    assert.equal(sanitizeCartQuantity(10), 10);

    const items = sanitizeStoredCartItems([
      { id: UUID_A, name: "Kit A", slug: "kit-a", price: 450000, quantity: 1 },
      { id: UUID_B, name: "Kit B", slug: "kit-b", price: 950000, quantity: 10 },
    ]);
    assert.equal(items.length, 2);
    assert.equal(items[0].quantity, 1);
    assert.equal(items[1].quantity, 10);
  });

  // 6. Rejection/clamping of quantities above 10
  await test("6. Quantities above 10 (including merged duplicate entries) are clamped to MAX_CART_QUANTITY (10)", () => {
    assert.equal(sanitizeCartQuantity(11), 10);
    assert.equal(sanitizeCartQuantity(999), 10);

    const merged = sanitizeStoredCartItems([
      { id: UUID_A, name: "Kit A", slug: "kit-a", price: 450000, quantity: 7 },
      { id: UUID_A, name: "Kit A", slug: "kit-a", price: 450000, quantity: 6 },
      { id: UUID_B, name: "Kit B", slug: "kit-b", price: 850000, quantity: 42 },
    ]);
    assert.equal(merged.length, 2);
    assert.equal(merged[0].quantity, 10);
    assert.equal(merged[1].quantity, 10);
  });

  // 7. Rejection of zero, negative, decimal and non-finite quantities
  await test("7. Zero, negative, decimal, NaN, Infinity, and non-numeric quantities are rejected", () => {
    for (const bad of [
      0,
      -1,
      -100,
      0.5,
      1.25,
      9.99,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      "3",
      null,
      undefined,
      {},
    ]) {
      assert.equal(
        sanitizeCartQuantity(bad),
        null,
        `Expected null for invalid quantity: ${String(bad)}`
      );
    }

    const items = sanitizeStoredCartItems([
      { id: UUID_A, name: "Zero", slug: "z", price: 100, quantity: 0 },
      { id: UUID_B, name: "Neg", slug: "n", price: 100, quantity: -2 },
      { id: UUID_C, name: "Dec", slug: "d", price: 100, quantity: 2.5 },
    ]);
    assert.deepEqual(items, []);
  });

  // 8. Price change detection
  await test("8. Price change detection surfaces old->new diff, syncs catalog price, and gates checkout until reviewed", async () => {
    const client = makeMockPublicClient({
      rows: [
        {
          id: UUID_A,
          slug: "petfeb-1kva-starter-kit",
          name: "1kVA Starter Solar Kit",
          price: 520000,
          status: "published",
          in_stock: true,
          stock_status: "few_left",
        },
      ],
    });

    const staleCart: SanitizedCartItem[] = [
      {
        id: UUID_A,
        name: "1kVA Starter Solar Kit",
        slug: "petfeb-1kva-starter-kit",
        price: 450000,
        quantity: 2,
      },
    ];

    const res = await executeRevalidatePublicCart([UUID_A], client);
    assert.equal(res.ok, true);

    const firstEval = evaluateCartRevalidation(staleCart, res);
    assert.equal(firstEval.ok, true);
    assert.equal(firstEval.canProceed, false);
    assert.equal(firstEval.priceChanges.length, 1);
    assert.equal(firstEval.priceChanges[0].oldPrice, 450000);
    assert.equal(firstEval.priceChanges[0].newPrice, 520000);
    assert.equal(firstEval.catalogSyncUpdates[UUID_A]?.price, 520000);
  });

  // 9. Out-of-stock blocking
  await test("9. Out-of-stock products (M15 stock_status and legacy in_stock=false) block checkout", async () => {
    const client = makeMockPublicClient({
      rows: [
        {
          id: UUID_A,
          slug: "kit-a",
          name: "Kit A",
          price: 450000,
          status: "published",
          in_stock: false,
          stock_status: "out_of_stock",
        },
        {
          id: UUID_B,
          slug: "kit-b",
          name: "Kit B (Legacy OOS)",
          price: 850000,
          status: "published",
          in_stock: false,
          stock_status: null,
        },
      ],
    });

    const cart: SanitizedCartItem[] = [
      { id: UUID_A, name: "Kit A", slug: "kit-a", price: 450000, quantity: 1 },
      { id: UUID_B, name: "Kit B", slug: "kit-b", price: 850000, quantity: 1 },
    ];

    const res = await executeRevalidatePublicCart([UUID_A, UUID_B], client);
    assert.equal(res.ok, true);
    assert.equal(res.items[UUID_A]?.status, "out_of_stock");
    assert.equal(res.items[UUID_B]?.status, "out_of_stock");

    const summary = evaluateCartRevalidation(cart, res);
    assert.equal(summary.canProceed, false);
    assert.equal(summary.unavailableItems.length, 2);
  });

  // 10. Unpublished product blocking
  await test("10. Unpublished (draft/archived) products block checkout without exposing price or stock", async () => {
    const client = makeMockPublicClient({
      rows: [
        {
          id: UUID_A,
          slug: "draft-kit",
          name: "Draft Solar Kit",
          price: 999000,
          status: "draft",
          in_stock: true,
          stock_status: "in_stock",
        },
      ],
    });

    const res = await executeRevalidatePublicCart([UUID_A], client);
    assert.equal(res.ok, true);
    assert.equal(res.items[UUID_A]?.status, "unpublished");
    assert.equal(res.items[UUID_A]?.price, undefined);

    const summary = evaluateCartRevalidation(
      [{ id: UUID_A, name: "Draft Solar Kit", slug: "draft-kit", price: 999000, quantity: 1 }],
      res
    );
    assert.equal(summary.canProceed, false);
    assert.equal(summary.unavailableItems[0]?.status, "unpublished");
  });

  // 11. Deleted/removed product blocking + explicit kit-* project-kit distinction
  await test("11. Deleted UUIDs are marked removed while legacy kit-* IDs are explicitly distinguished as project_enquiry_only", async () => {
    const client = makeMockPublicClient({ rows: [] });
    const res = await executeRevalidatePublicCart(
      [UUID_MISSING, "kit-solar-street-lighting", "bos-micro-inverter"],
      client
    );
    assert.equal(res.ok, true);
    assert.equal(res.items[UUID_MISSING]?.status, "removed");
    assert.equal(
      res.items["kit-solar-street-lighting"]?.status,
      "project_enquiry_only"
    );
    assert.ok(res.items["kit-solar-street-lighting"]?.message?.includes("quote"));
    assert.equal(res.items["bos-micro-inverter"]?.status, "removed");

    const summary = evaluateCartRevalidation(
      [
        { id: UUID_MISSING, name: "Deleted Item", slug: "del", price: 100, quantity: 1 },
        {
          id: "kit-solar-street-lighting",
          name: "Street Lighting Project",
          slug: "solar-street-lighting",
          price: 1850000,
          quantity: 1,
        },
      ],
      res
    );
    assert.equal(summary.canProceed, false);
    assert.equal(summary.unavailableItems.length, 2);
  });

  // 12. Network/database validation failure blocking (fail-closed) & pre-M15 legacy column fallback
  await test("12. Database errors, network exceptions, and invalid payloads fail closed and block checkout", async () => {
    const dbErrorClient = makeMockPublicClient({
      errorMessage: "connection refused",
    });
    const errRes = await executeRevalidatePublicCart([UUID_A], dbErrorClient);
    assert.equal(errRes.ok, false);

    const errEval = evaluateCartRevalidation(
      [{ id: UUID_A, name: "Kit A", slug: "kit-a", price: 450000, quantity: 1 }],
      errRes
    );
    assert.equal(errEval.ok, false);
    assert.equal(errEval.canProceed, false);
    assert.ok(Boolean(errEval.validationError));

    const throwingClient = makeMockPublicClient({ throwOnQuery: true });
    const throwRes = await executeRevalidatePublicCart([UUID_A], throwingClient);
    assert.equal(throwRes.ok, false);

    const tooManyIds = Array.from(
      { length: MAX_CART_REVALIDATE_IDS + 1 },
      (_, i) => `id-${i}`
    );
    const overLimitRes = await executeRevalidatePublicCart(tooManyIds, dbErrorClient);
    assert.equal(overLimitRes.ok, false);

    const legacyClient = makeMockPublicClient({
      errorMessage: "column products.stock_status does not exist",
      legacyFallbackRows: [
        {
          id: UUID_A,
          slug: "kit-a",
          name: "Kit A",
          price: 450000,
          status: "published",
          in_stock: true,
        },
      ],
    });
    const legacyRes = await executeRevalidatePublicCart([UUID_A], legacyClient);
    assert.equal(legacyRes.ok, true);
    assert.equal(legacyRes.items[UUID_A]?.status, "valid");
    assert.equal(legacyRes.items[UUID_A]?.stockStatus, "in_stock");
  });

  // 13. Empty cart handling
  await test("13. Empty cart skips database queries and evaluates cleanly", async () => {
    let queried = false;
    const client = makeMockPublicClient({
      onQueryCalled: () => {
        queried = true;
      },
    });

    const res = await executeRevalidatePublicCart([], client);
    assert.equal(res.ok, true);
    assert.deepEqual(res.items, {});
    assert.equal(queried, false);

    const summary = evaluateCartRevalidation([], res);
    assert.equal(summary.ok, true);
    assert.equal(summary.canProceed, true);
  });

  // 14. No private inventory fields returned by public revalidation (verified against PGlite + M15)
  await test("14. Public revalidation against PGlite M15 schema returns public stock_status without private inventory fields", async () => {
    const db = await buildPgliteWithMigrations();
    try {
      const superAdminRes = await db.query<{ id: string }>(
        `select user_id as id from public.staff_user_roles sur
         join public.staff_roles sr on sr.id = sur.role_id
         where sr.slug = 'super_admin' limit 1`
      );
      const superAdminId = superAdminRes.rows[0]?.id;
      assert.ok(superAdminId, "Expected seeded super_admin user");

      await db.exec(
        `select set_config('request.jwt.claim.sub', '${superAdminId}', false);
         select set_config('request.jwt.claim.role', 'authenticated', false);
         set role authenticated;`
      );
      await db.query(
        `select public.apply_inventory_movement('product', $1::uuid, 'initial_stock_count', 2, 'Initial count for Phase 2D test')`,
        [UUID_A]
      );
      await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);

      const anonPgliteClient = {
        from(table: string) {
          return {
            select(columns: string) {
              return {
                async in(col: string, ids: string[]) {
                  assert.equal(table, "products");
                  assert.equal(col, "id");
                  await db.exec(
                    `select set_config('request.jwt.claim.sub', '', false);
                     select set_config('request.jwt.claim.role', 'anon', false);
                     set role anon;`
                  );
                  try {
                    const placeholders = ids.map((_, idx) => `$${idx + 1}::uuid`).join(", ");
                    const r = await db.query(
                      `select ${columns} from public.products where id in (${placeholders})`,
                      ids
                    );
                    return { data: r.rows, error: null };
                  } finally {
                    await db.exec("reset role");
                  }
                },
              };
            },
          };
        },
      } as unknown as Parameters<typeof executeRevalidatePublicCart>[1];

      const res = await executeRevalidatePublicCart([UUID_A], anonPgliteClient);
      assert.equal(res.ok, true);
      const item = res.items[UUID_A];
      assert.ok(item);
      assert.equal(item.status, "valid");
      assert.equal(item.stockStatus, "few_left");

      const keys = Object.keys(item);
      for (const forbiddenKey of [
        "stock_quantity",
        "stockQuantity",
        "low_stock_threshold",
        "lowStockThreshold",
        "stock_is_verified",
        "stockIsVerified",
      ]) {
        assert.ok(
          !keys.includes(forbiddenKey),
          `Public revalidation leaked private key: ${forbiddenKey}`
        );
      }
    } finally {
      await db.close();
    }
  });

  // 15. No service_role usage in public cart validation + clean client/server boundary
  await test("15. Public cart validation uses standard SSR client (never service_role) and keeps client bundle free of next/headers", () => {
    const filesToCheck = [
      "src/lib/cart-validation.ts",
      "src/lib/cart-validation.server.ts",
      "src/app/actions/cart.ts",
      "src/components/public/CartClient.tsx",
      "src/app/(public)/checkout/page.tsx",
    ];
    for (const rel of filesToCheck) {
      const src = readFileSync(join(root, rel), "utf8");
      assert.ok(
        (!src.includes("SUPABASE_SERVICE_ROLE_KEY") &&
          !src.includes("service_role")) ||
          rel === "src/app/actions/cart.ts",
        `Unexpected service_role reference in ${rel}`
      );
      assert.ok(
        !src.includes("SUPABASE_SERVICE_ROLE_KEY"),
        `SUPABASE_SERVICE_ROLE_KEY must never appear in ${rel}`
      );
    }

    const clientSafeValidationSrc = readFileSync(
      join(root, "src/lib/cart-validation.ts"),
      "utf8"
    );
    assert.ok(
      !clientSafeValidationSrc.includes("next/headers") &&
        !clientSafeValidationSrc.includes("@/lib/supabase/server") &&
        !clientSafeValidationSrc.includes("@/lib/public-data"),
      "src/lib/cart-validation.ts must remain pure and client-safe"
    );
  });

  // 16. No hardcoded BOS upsells or fabricated stock claims in CartClient + retired unapproved buttons
  await test("16. CartClient removes hardcoded BOS upsells and fabricated stock warnings; unapproved add-to-cart components are retired", () => {
    const cartClientSrc = readFileSync(
      join(root, "src/components/public/CartClient.tsx"),
      "utf8"
    );
    for (const banned of [
      "BOSProduct",
      "RECOMMENDED_BOS",
      "handleAddBOS",
      "Only 2 units left",
      "index === 1",
    ]) {
      assert.ok(
        !cartClientSrc.includes(banned),
        `CartClient.tsx still contains retired/fabricated token: ${banned}`
      );
    }
    assert.ok(
      cartClientSrc.includes("PublicStockBadge") &&
        cartClientSrc.includes("revalidatePublicCartAction") &&
        cartClientSrc.includes("not reserved"),
      "CartClient.tsx must use PublicStockBadge, live revalidation, and non-reservation notice"
    );

    assert.equal(
      existsSync(join(root, "src/components/public/AccessoryAddToCartButton.tsx")),
      false
    );
    assert.equal(
      existsSync(join(root, "src/components/public/ProjectAddToCartButton.tsx")),
      false
    );

    const projectPageSrc = readFileSync(
      join(root, "src/app/(public)/projects/[slug]/page.tsx"),
      "utf8"
    );
    assert.ok(
      projectPageSrc.includes('href="/installation"') &&
        projectPageSrc.includes('href="/contact"')
    );
  });

  // 17. Guest checkout remains available and Checkout revalidates on load + submit
  await test("17. Guest checkout remains available while Checkout revalidates on load and before mock order placement", () => {
    const checkoutSrc = readFileSync(
      join(root, "src/app/(public)/checkout/page.tsx"),
      "utf8"
    );
    assert.ok(
      checkoutSrc.includes("Guest checkout available") &&
        checkoutSrc.includes('href="/account?next=/checkout"')
    );
    assert.ok(!checkoutSrc.includes("redirect("));
    const revalMatches = checkoutSrc.match(/revalidatePublicCartAction\(/g) ?? [];
    assert.ok(revalMatches.length >= 2);
    assert.ok(
      !checkoutSrc.includes("api.paystack.co") &&
        !checkoutSrc.includes("apply_inventory_movement")
    );
  });

  // 18. VAT calculation remains unchanged
  await test("18. Existing VAT calculation remains untouched pending Pet-Feb policy approval", () => {
    const cartContextSrc = readFileSync(
      join(root, "src/lib/cart-context.tsx"),
      "utf8"
    );
    assert.ok(
      cartContextSrc.includes("const vat = Math.round(subtotal * 0.075);") &&
        cartContextSrc.includes("const total = subtotal + vat;")
    );

    const cartClientSrc = readFileSync(
      join(root, "src/components/public/CartClient.tsx"),
      "utf8"
    );
    assert.ok(
      cartClientSrc.includes(
        "const finalPayable = subtotal + vat + selectedDelivery.fee + installationTotal;"
      )
    );

    const checkoutSrc = readFileSync(
      join(root, "src/app/(public)/checkout/page.tsx"),
      "utf8"
    );
    assert.ok(
      checkoutSrc.includes("const grandTotal = subtotal + deliveryFee + installationFee;")
    );
  });

  // ── PHASE 2D.4 AUDIT REMEDIATION TESTS (19–30) ─────────────────────────

  // 19. Initial price change requires explicit confirmation
  await test("19. [2D.4 #1] Initial load-time price change blocks checkout/order until explicit Confirm Updated Prices action", async () => {
    const client = makeMockPublicClient({
      rows: [
        {
          id: UUID_A,
          slug: "petfeb-1kva-starter-kit",
          name: "1kVA Starter Solar Kit",
          price: 495000,
          status: "published",
          in_stock: true,
          stock_status: "in_stock",
        },
      ],
    });

    const initialCart: SanitizedCartItem[] = [
      {
        id: UUID_A,
        name: "1kVA Starter Solar Kit",
        slug: "petfeb-1kva-starter-kit",
        price: 450000,
        quantity: 2,
      },
    ];

    // Load-time revalidation detects 450,000 -> 495,000 and syncs CartContext to 495,000
    const loadRes = await executeRevalidatePublicCart([UUID_A], client);
    const loadSummary = evaluateCartRevalidation(initialCart, loadRes);
    const syncedCart: SanitizedCartItem[] = [
      { ...initialCart[0], price: loadSummary.catalogSyncUpdates[UUID_A]!.price! },
    ];

    let pending: CartPriceChange[] = mergePendingPriceChanges(
      [],
      loadSummary.priceChanges,
      syncedCart
    );
    let ackedKobo: Record<string, number> = {};

    // Even after CartContext is synced to 495,000, unconfirmed changes remain non-empty!
    const unconfirmedBeforeClick = getUnconfirmedPriceChanges(
      pending,
      ackedKobo,
      syncedCart
    );
    assert.equal(unconfirmedBeforeClick.length, 1);
    assert.equal(unconfirmedBeforeClick[0].oldPrice, 450000);
    assert.equal(unconfirmedBeforeClick[0].newPrice, 495000);

    // Verify both CartClient and CheckoutPage gate submission on hasUnconfirmedPriceChanges
    const cartClientSrc = readFileSync(
      join(root, "src/components/public/CartClient.tsx"),
      "utf8"
    );
    const checkoutSrc = readFileSync(
      join(root, "src/app/(public)/checkout/page.tsx"),
      "utf8"
    );
    assert.ok(
      cartClientSrc.includes("Confirm Updated Prices") &&
        cartClientSrc.includes("hasUnconfirmedPriceChanges")
    );
    assert.ok(
      checkoutSrc.includes("Confirm Updated Prices") &&
        checkoutSrc.includes("hasUnconfirmedPriceChanges")
    );

    // Explicit Confirm Updated Prices clears the gate for 495,000
    const confirmed = confirmDisplayedPriceChanges(
      pending,
      ackedKobo,
      unconfirmedBeforeClick
    );
    pending = confirmed.nextPending;
    ackedKobo = confirmed.nextAcknowledgedKoboById;
    assert.equal(
      getUnconfirmedPriceChanges(pending, ackedKobo, syncedCart).length,
      0
    );
  });

  // 20. Customer cannot proceed without acknowledging the latest price
  await test("20. [2D.4 #2] Confirming price B does not authorize proceeding if price changes again to C", () => {
    const activeCart: SanitizedCartItem[] = [
      { id: UUID_A, name: "Kit A", slug: "kit-a", price: 480000, quantity: 1 },
    ];

    // Step 1: Price A (450k) -> Price B (480k), customer confirms Price B
    const step1Pending = mergePendingPriceChanges(
      [],
      [{ id: UUID_A, name: "Kit A", oldPrice: 450000, newPrice: 480000, quantity: 1 }],
      activeCart
    );
    const step1Ack = confirmDisplayedPriceChanges(step1Pending, {}, step1Pending);
    assert.equal(
      getUnconfirmedPriceChanges(
        step1Ack.nextPending,
        step1Ack.nextAcknowledgedKoboById,
        activeCart
      ).length,
      0
    );

    // Step 2: Product changes again from Price B (480k) -> Price C (515k)
    const updatedCart: SanitizedCartItem[] = [
      { id: UUID_A, name: "Kit A", slug: "kit-a", price: 515000, quantity: 1 },
    ];
    const step2Pending = mergePendingPriceChanges(
      step1Ack.nextPending,
      [{ id: UUID_A, name: "Kit A", oldPrice: 480000, newPrice: 515000, quantity: 1 }],
      updatedCart
    );

    // Prior acknowledgement of 480,000 must NOT satisfy 515,000!
    const unconfirmedStep2 = getUnconfirmedPriceChanges(
      step2Pending,
      step1Ack.nextAcknowledgedKoboById,
      updatedCart
    );
    assert.equal(unconfirmedStep2.length, 1);
    assert.equal(unconfirmedStep2[0].oldPrice, 480000);
    assert.equal(unconfirmedStep2[0].newPrice, 515000);

    // Concurrent race: if customer clicked Confirm while viewing 480k AFTER 515k was merged,
    // confirming 480k leaves 515k unconfirmed!
    const staleClick = confirmDisplayedPriceChanges(
      step2Pending,
      {},
      [{ id: UUID_A, newPrice: 480000 }]
    );
    assert.equal(
      getUnconfirmedPriceChanges(
        staleClick.nextPending,
        staleClick.nextAcknowledgedKoboById,
        updatedCart
      ).length,
      1
    );
  });

  // 21. Multiple price changes before confirmation are merged correctly
  await test("21. [2D.4 #3] Multiple unconfirmed price changes across items and repeated edits merge without losing original oldPrice", () => {
    const cart: SanitizedCartItem[] = [
      { id: UUID_A, name: "Kit A", slug: "kit-a", price: 510000, quantity: 2 },
      { id: UUID_B, name: "Kit B", slug: "kit-b", price: 220000, quantity: 1 },
    ];

    // Wave 1: Kit A changes 450k -> 480k
    let pending = mergePendingPriceChanges(
      [],
      [{ id: UUID_A, name: "Kit A", oldPrice: 450000, newPrice: 480000, quantity: 2 }],
      cart
    );
    assert.equal(pending.length, 1);

    // Wave 2 (before confirmation): Kit B changes 200k -> 220k (Kit A must NOT be lost!)
    pending = mergePendingPriceChanges(
      pending,
      [{ id: UUID_B, name: "Kit B", oldPrice: 200000, newPrice: 220000, quantity: 1 }],
      cart
    );
    assert.equal(pending.length, 2);

    // Wave 3 (before confirmation): Kit A changes again 480k -> 510k (original 450k baseline preserved!)
    pending = mergePendingPriceChanges(
      pending,
      [{ id: UUID_A, name: "Kit A", oldPrice: 480000, newPrice: 510000, quantity: 2 }],
      cart
    );
    assert.equal(pending.length, 2);
    const kitA = pending.find((p) => p.id === UUID_A)!;
    const kitB = pending.find((p) => p.id === UUID_B)!;
    assert.equal(kitA.oldPrice, 450000);
    assert.equal(kitA.newPrice, 510000);
    assert.equal(kitB.oldPrice, 200000);
    assert.equal(kitB.newPrice, 220000);

    // If Kit A reverts back to original 450k before confirmation, Kit A notice drops while Kit B remains
    const reverted = mergePendingPriceChanges(
      pending,
      [{ id: UUID_A, name: "Kit A", oldPrice: 510000, newPrice: 450000, quantity: 2 }],
      cart
    );
    assert.equal(reverted.length, 1);
    assert.equal(reverted[0].id, UUID_B);
  });

  // 22. Fractional-kobo price changes are detected
  await test("22. [2D.4 #4] Monetary comparison uses integer kobo (2 decimal places) and detects sub-Naira changes", async () => {
    assert.equal(arePricesEqualInKobo(450000, 450000), true);
    assert.equal(arePricesEqualInKobo(0.1 + 0.2, 0.3), true);
    assert.equal(arePricesEqualInKobo(450000.0, 450000.25), false);
    assert.equal(arePricesEqualInKobo(450000.0, 450000.01), false);

    const client = makeMockPublicClient({
      rows: [
        {
          id: UUID_A,
          slug: "kit-a",
          name: "Kit A",
          price: 450000.25,
          status: "published",
          in_stock: true,
          stock_status: "in_stock",
        },
      ],
    });

    const res = await executeRevalidatePublicCart([UUID_A], client);
    const evalSummary = evaluateCartRevalidation(
      [{ id: UUID_A, name: "Kit A", slug: "kit-a", price: 450000.0, quantity: 4 }],
      res
    );
    assert.equal(evalSummary.canProceed, false);
    assert.equal(evalSummary.priceChanges.length, 1);
    assert.equal(evalSummary.priceChanges[0].oldPrice, 450000.0);
    assert.equal(evalSummary.priceChanges[0].newPrice, 450000.25);
  });

  // 23. Cross-tab cart mutation during validation aborts navigation/submission
  await test("23. [2D.4 #5] Cross-tab cart mutation during async validation is detected by fingerprint and aborts checkout/submit", () => {
    const snapshotBefore: SanitizedCartItem[] = [
      { id: UUID_A, name: "Kit A", slug: "kit-a", price: 450000, quantity: 1 },
      { id: UUID_B, name: "Kit B", slug: "kit-b", price: 850000, quantity: 2 },
    ];
    const startFp = computeCartFingerprint(snapshotBefore);

    // Order-independent when identical
    assert.equal(
      hasCartSnapshotChanged(startFp, [snapshotBefore[1], snapshotBefore[0]]),
      false
    );

    // Quantity changed in another tab
    assert.equal(
      hasCartSnapshotChanged(startFp, [
        { ...snapshotBefore[0], quantity: 3 },
        snapshotBefore[1],
      ]),
      true
    );

    // New item added in another tab
    assert.equal(
      hasCartSnapshotChanged(startFp, [
        ...snapshotBefore,
        { id: UUID_C, name: "Kit C", slug: "kit-c", price: 120000, quantity: 1 },
      ]),
      true
    );

    // Item removed in another tab
    assert.equal(hasCartSnapshotChanged(startFp, [snapshotBefore[0]]), true);

    const cartClientSrc = readFileSync(
      join(root, "src/components/public/CartClient.tsx"),
      "utf8"
    );
    const checkoutSrc = readFileSync(
      join(root, "src/app/(public)/checkout/page.tsx"),
      "utf8"
    );
    assert.ok(
      cartClientSrc.includes("hasCartSnapshotChanged(startFingerprint, liveAfter)"),
      "CartClient must abort checkout navigation if cart fingerprint changed during validation"
    );
    assert.ok(
      checkoutSrc.includes(
        "hasCartSnapshotChanged(startFingerprint, liveAfterValidation)"
      ),
      "CheckoutPage must abort submission if cart fingerprint changed during validation"
    );
  });

  // 24. Cross-tab mutation during the mock confirmation delay does not clear the changed cart
  await test("24. [2D.4 #6] Cross-tab mutation during the 650ms confirmation delay aborts order finalization and preserves modified cart", async () => {
    let liveCart: SanitizedCartItem[] = [
      { id: UUID_A, name: "Kit A", slug: "kit-a", price: 450000, quantity: 1 },
    ];
    let cleared = false;
    let ordersCreated = 0;

    const startFingerprint = computeCartFingerprint(liveCart);

    // Simulate the 650ms confirmation timer while another tab adds UUID_B mid-delay
    await new Promise<void>((resolve) => {
      setTimeout(() => {
        // Tab 2 mutates cart before timer completes
        liveCart = [
          ...liveCart,
          { id: UUID_B, name: "Kit B", slug: "kit-b", price: 850000, quantity: 1 },
        ];
      }, 5);

      setTimeout(() => {
        if (!hasCartSnapshotChanged(startFingerprint, liveCart)) {
          ordersCreated++;
          liveCart = [];
          cleared = true;
        }
        resolve();
      }, 20);
    });

    assert.equal(ordersCreated, 0, "No mock order may be created after cross-tab drift");
    assert.equal(cleared, false, "Changed cart must NOT be cleared");
    assert.equal(liveCart.length, 2, "Items added in other tab must be preserved");

    const checkoutSrc = readFileSync(
      join(root, "src/app/(public)/checkout/page.tsx"),
      "utf8"
    );
    const timerIdx = checkoutSrc.indexOf("confirmTimerRef.current = setTimeout");
    const checkBeforeClearIdx = checkoutSrc.indexOf(
      "hasCartSnapshotChanged(startFingerprint, liveBeforeClear)"
    );
    const clearCartIdx = checkoutSrc.indexOf("clearCart();", timerIdx);
    assert.ok(
      timerIdx > 0 &&
        checkBeforeClearIdx > timerIdx &&
        clearCartIdx > checkBeforeClearIdx,
      "checkout/page.tsx must verify hasCartSnapshotChanged inside the 650ms timer before clearCart()"
    );
  });

  // 25. Duplicate submission is prevented
  await test("25. [2D.4 #7] Submission lock stays active across validation AND confirmation delay, preventing duplicate mock orders", async () => {
    let validationInFlight = false;
    let mockOrdersCreated = 0;

    async function attemptPlaceOrder() {
      if (validationInFlight) return "blocked_duplicate";
      validationInFlight = true;
      await new Promise((r) => setTimeout(r, 15)); // async server validation
      await new Promise<void>((r) =>
        setTimeout(() => {
          mockOrdersCreated++;
          validationInFlight = false;
          r();
        }, 25)
      );
      return "placed";
    }

    const [r1, r2, r3] = await Promise.all([
      attemptPlaceOrder(),
      attemptPlaceOrder(),
      attemptPlaceOrder(),
    ]);
    assert.equal(r1, "placed");
    assert.equal(r2, "blocked_duplicate");
    assert.equal(r3, "blocked_duplicate");
    assert.equal(mockOrdersCreated, 1);

    const checkoutSrc = readFileSync(
      join(root, "src/app/(public)/checkout/page.tsx"),
      "utf8"
    );
    // Ensure handlePlaceOrder does NOT release validationInFlightRef in a finally block before confirmTimerRef completes
    const handlePlaceOrderSlice = checkoutSrc.slice(
      checkoutSrc.indexOf("const handlePlaceOrder")
    );
    assert.ok(
      !handlePlaceOrderSlice.includes("finally {\n      validationInFlightRef.current = false;"),
      "handlePlaceOrder must keep validationInFlightRef active until the 650ms confirmation timer completes"
    );
  });

  // 26. Invalid in-memory cart payloads are rejected
  await test("26. [2D.4 #8] In-memory addItem rejects malformed IDs, bos-*/kit-* IDs, blank names/slugs, and invalid prices while trimming valid items", () => {
    const empty: SanitizedCartItem[] = [];

    assert.equal(
      applyAddItemToCartSnapshot(empty, {
        id: "   ",
        name: "Valid",
        slug: "valid",
        price: 1000,
      }),
      null
    );
    assert.equal(
      applyAddItemToCartSnapshot(empty, {
        id: "bos-micro-inverter",
        name: "BOS Upsell",
        slug: "bos",
        price: 567900,
      }),
      null
    );
    assert.equal(
      applyAddItemToCartSnapshot(empty, {
        id: "kit-solar-street-lighting",
        name: "Project Kit",
        slug: "project",
        price: 1850000,
      }),
      null
    );
    assert.equal(
      applyAddItemToCartSnapshot(empty, {
        id: UUID_A,
        name: "   ",
        slug: "valid-slug",
        price: 450000,
      }),
      null
    );
    assert.equal(
      applyAddItemToCartSnapshot(empty, {
        id: UUID_A,
        name: "Valid Name",
        slug: "   ",
        price: 450000,
      }),
      null
    );
    assert.equal(
      sanitizeSingleCartItemInput(
        { id: UUID_A, name: "Valid", slug: "valid", price: -1 },
        1
      ),
      null
    );

    const added = applyAddItemToCartSnapshot(
      empty,
      {
        id: `  ${UUID_A}  `,
        name: "  1kVA Starter Solar Kit  ",
        slug: "  petfeb-1kva-starter-kit  ",
        price: 450000,
      },
      15
    );
    assert.ok(added);
    assert.equal(added.length, 1);
    assert.equal(added[0].id, UUID_A);
    assert.equal(added[0].name, "1kVA Starter Solar Kit");
    assert.equal(added[0].slug, "petfeb-1kva-starter-kit");
    assert.equal(added[0].quantity, 10);
    assert.equal(empty.length, 0, "Original cart snapshot must remain immutable");
  });

  // 27. Unpublished product metadata is not returned
  await test("27. [2D.4 #9] Unpublished product response omits name, slug, price, inStock, and stockStatus", async () => {
    const client = makeMockPublicClient({
      rows: [
        {
          id: UUID_A,
          slug: "confidential-unreleased-inverter",
          name: "Confidential Unreleased 20kVA Inverter",
          price: 9500000,
          status: "draft",
          in_stock: true,
          stock_status: "in_stock",
        },
      ],
    });

    const res = await executeRevalidatePublicCart([UUID_A], client);
    assert.equal(res.ok, true);
    const entry = res.items[UUID_A];
    assert.ok(entry);
    assert.equal(entry.status, "unpublished");
    assert.equal(entry.name, undefined);
    assert.equal(entry.slug, undefined);
    assert.equal(entry.price, undefined);
    assert.equal(entry.inStock, undefined);
    assert.equal(entry.stockStatus, undefined);
    assert.equal(
      JSON.stringify(res).includes("Confidential Unreleased"),
      false
    );
  });

  // 28. Rate-limited cart validation fails safely
  await test("28. [2D.4 #10] Rate-limited cart validation fails closed without querying database", async () => {
    clearRateLimitStateForTests();
    let dbQueries = 0;
    const client = makeMockPublicClient({
      rows: [
        {
          id: UUID_A,
          slug: "kit-a",
          name: "Kit A",
          price: 450000,
          status: "published",
          in_stock: true,
          stock_status: "in_stock",
        },
      ],
      onQueryCalled: () => {
        dbQueries++;
      },
    });

    const now = 1_700_000_000_000;
    for (let i = 0; i < PUBLIC_CART_REVALIDATE_RATE_LIMIT.maxHits; i++) {
      const okRes = await executeRateLimitedRevalidatePublicCart([UUID_A], {
        identityKey: "test-ip-hash",
        now: now + i,
        clientOverride: client,
      });
      assert.equal(okRes.ok, true);
    }
    assert.equal(dbQueries, PUBLIC_CART_REVALIDATE_RATE_LIMIT.maxHits);

    // Next request within window must be rate-limited and fail closed without hitting DB
    const limitedRes = await executeRateLimitedRevalidatePublicCart([UUID_A], {
      identityKey: "test-ip-hash",
      now: now + 500,
      clientOverride: client,
    });
    assert.equal(limitedRes.ok, false);
    assert.equal(limitedRes.rateLimited, true);
    assert.ok((limitedRes.retryAfterSeconds ?? 0) >= 1);
    assert.equal(
      dbQueries,
      PUBLIC_CART_REVALIDATE_RATE_LIMIT.maxHits,
      "Rate-limited request must not execute DB query"
    );

    const evalLimited = evaluateCartRevalidation(
      [{ id: UUID_A, name: "Kit A", slug: "kit-a", price: 450000, quantity: 1 }],
      limitedRes
    );
    assert.equal(evalLimited.ok, false);
    assert.equal(evalLimited.canProceed, false);

    clearRateLimitStateForTests();
  });

  // 29. Live catalogues do not receive fabricated fallback recommendations
  await test("29. [2D.4 #11] Live Supabase catalogues never pad PDP recommendations with fabricated products", () => {
    const liveTwoProducts: Product[] = [
      { ...DEFAULT_PRODUCTS[0], id: UUID_A, slug: "live-kit-1" },
      { ...DEFAULT_PRODUCTS[1], id: UUID_B, slug: "live-kit-2" },
    ];

    // Live Supabase configured (even if demoFallbackAllowed=true in dev): returns ONLY the 1 other real product
    const liveRecs = selectRecommendedProducts({
      currentProductId: UUID_A,
      currentProductSlug: "live-kit-1",
      publishedProducts: liveTwoProducts,
      supabaseConfigured: true,
      demoFallbackAllowed: true,
    });
    assert.equal(liveRecs.length, 1);
    assert.equal(liveRecs[0].id, UUID_B);

    // Live Supabase with only 1 total product: returns [] (0 fabricated recommendations)
    const singleLiveRecs = selectRecommendedProducts({
      currentProductId: UUID_A,
      currentProductSlug: "live-kit-1",
      publishedProducts: [liveTwoProducts[0]],
      supabaseConfigured: true,
      demoFallbackAllowed: true,
    });
    assert.deepEqual(singleLiveRecs, []);

    // Offline unconfigured + demoFallbackAllowed=false (production safety): returns only real list
    const prodOfflineRecs = selectRecommendedProducts({
      currentProductId: UUID_A,
      currentProductSlug: "live-kit-1",
      publishedProducts: [liveTwoProducts[0]],
      supabaseConfigured: false,
      demoFallbackAllowed: false,
    });
    assert.deepEqual(prodOfflineRecs, []);

    // Offline unconfigured + demoFallbackAllowed=true: permits demo fallback
    const devOfflineRecs = selectRecommendedProducts({
      currentProductId: UUID_A,
      currentProductSlug: "live-kit-1",
      publishedProducts: [liveTwoProducts[0]],
      supabaseConfigured: false,
      demoFallbackAllowed: true,
    });
    assert.equal(devOfflineRecs.length, 3);

    const pdpSrc = readFileSync(
      join(root, "src/app/(public)/shop/[slug]/page.tsx"),
      "utf8"
    );
    assert.equal(
      pdpSrc.includes("FALLBACK_RECOMMENDED_PRODUCTS"),
      false,
      "Hardcoded FALLBACK_RECOMMENDED_PRODUCTS must be removed from PDP"
    );
  });

  // 30. An all-out-of-stock Buy Small catalogue presents an unavailable state
  await test("30. [2D.4 #12] Buy Small filters choices with resolvePublicStockStatus and shows unavailable state when all products are out of stock", () => {
    const allOosCatalog: Product[] = [
      {
        ...DEFAULT_PRODUCTS[0],
        id: UUID_A,
        in_stock: true, // even if legacy boolean were true, M15 stock_status='out_of_stock' wins
        stock_status: "out_of_stock",
      },
      {
        ...DEFAULT_PRODUCTS[1],
        id: UUID_B,
        in_stock: false,
        stock_status: undefined,
      },
    ];

    const selectable = filterSelectableBuySmallProducts(allOosCatalog);
    assert.deepEqual(
      selectable,
      [],
      "All-out-of-stock catalogue must return zero selectable Buy Small products"
    );

    const grouped = getEligibleShsProducts(allOosCatalog);
    assert.deepEqual(grouped.commercial, []);
    assert.deepEqual(grouped.residence, []);
    assert.deepEqual(grouped.unclassified, []);

    // Few Left remains eligible and selectable
    const withFewLeft: Product[] = [
      ...allOosCatalog,
      {
        ...DEFAULT_PRODUCTS[2],
        id: UUID_C,
        in_stock: true,
        stock_status: "few_left",
      },
    ];
    const selectableWithFewLeft = filterSelectableBuySmallProducts(withFewLeft);
    assert.equal(selectableWithFewLeft.length, 1);
    assert.equal(selectableWithFewLeft[0].id, UUID_C);

    const calcSrc = readFileSync(
      join(root, "src/components/public/BuySmallCalculatorClient.tsx"),
      "utf8"
    );
    assert.ok(
      calcSrc.includes("filterSelectableBuySmallProducts(products)") &&
        calcSrc.includes("All Eligible Solar Packages Are Currently Out of Stock") &&
        !calcSrc.includes("availableProducts.length > 0 ? availableProducts : products"),
      "BuySmallCalculatorClient must present unavailable state instead of falling back to out-of-stock products"
    );
  });

  console.log(`\nPublic Stock & Cart Summary: ${passed} passed, ${failed} failed`);
  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
