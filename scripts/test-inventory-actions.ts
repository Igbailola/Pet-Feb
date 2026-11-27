import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  executeAdjustInventoryStock,
  executeRecordInitialStockCount,
  executeUpdateGlobalInventorySettings,
  executeUpdateItemLowStockThreshold,
  formatInventoryDbError,
  getAdminInventoryOverview,
  getItemInventoryMovements,
  isInventorySchemaPendingError,
  type InventoryActionDeps,
} from "@/lib/inventory-queries";
import { hasAnyPermission, hasPermission } from "@/lib/rbac";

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

const VALID_ITEM_ID = "10000000-0000-0000-0000-000000000001";
const VALID_ACC_ID = "20000000-0000-0000-0000-000000000001";
const VALID_MV_ID = "30000000-0000-0000-0000-000000000001";

type MockRpcHandler = (
  fnName: string,
  params: Record<string, unknown>
) => { data: unknown; error: { message: string; code?: string } | null };

function makeMockClient(opts: {
  rpc?: MockRpcHandler;
  tables?: Record<
    string,
    { data: unknown; error: { message: string; code?: string } | null }
  >;
}) {
  const rpcCalls: Array<{ fnName: string; params: Record<string, unknown> }> = [];
  const client = {
    rpc: async (fnName: string, params: Record<string, unknown>) => {
      rpcCalls.push({ fnName, params });
      if (opts.rpc) return opts.rpc(fnName, params);
      return { data: null, error: null };
    },
    from: (table: string) => {
      const tableRes = opts.tables?.[table] ?? { data: [], error: null };
      const chain: Record<string, unknown> = {
        select: () => chain,
        eq: () => chain,
        order: () => chain,
        limit: () => chain,
        range: () => chain,
        update: () => chain,
        insert: async () => tableRes,
        maybeSingle: async () => ({
          data: Array.isArray(tableRes.data) ? tableRes.data[0] ?? null : tableRes.data,
          error: tableRes.error,
        }),
        single: async () => ({
          data: Array.isArray(tableRes.data) ? tableRes.data[0] ?? null : tableRes.data,
          error: tableRes.error,
        }),
        then: (
          resolve: (v: unknown) => void,
          reject?: (e: unknown) => void
        ) => Promise.resolve(tableRes).then(resolve, reject),
      };
      return chain;
    },
  };
  return { client: client as never, rpcCalls };
}

function makeDeps(opts: {
  permissions?: string[];
  isSuperAdmin?: boolean;
  authenticated?: boolean;
  rpc?: MockRpcHandler;
  tables?: Record<
    string,
    { data: unknown; error: { message: string; code?: string } | null }
  >;
  activityLogOk?: boolean;
}) {
  const { client, rpcCalls } = makeMockClient({
    rpc: opts.rpc,
    tables: opts.tables ?? {
      products: {
        data: { name: "Pet-Feb 5kVA Hybrid Inverter", slug: "petfeb-5kva-hybrid" },
        error: null,
      },
      accessories: {
        data: { name: "MC4 Connector Kit" },
        error: null,
      },
      inventory_settings: {
        data: {
          id: "default",
          default_low_stock_threshold: 4,
          reservation_window_minutes: 15,
          updated_by: "00000000-0000-0000-0000-000000000103",
          updated_at: "2026-11-25T22:00:00Z",
        },
        error: null,
      },
    },
  });

  const revalidated: Array<{ slug?: string | null; id?: string | null }> = [];
  const actor = {
    id: "00000000-0000-0000-0000-000000000102",
    email: "ops@petfeb.test",
    fullName: "Dr Dennis",
    department: "Operations",
  };
  const perms = opts.permissions ?? [];
  const isSuperAdmin = Boolean(opts.isSuperAdmin);
  const authenticated = opts.authenticated !== false;

  const deps: InventoryActionDeps = {
    requireInventoryWrite: async () => {
      if (!authenticated) throw new Error("Authentication required");
      if (!hasAnyPermission(perms, ["inventory.update", "inventory.manage"], isSuperAdmin)) {
        throw new Error('Forbidden: missing any of [inventory.update, inventory.manage]');
      }
      return actor;
    },
    requireInventoryManage: async () => {
      if (!authenticated) throw new Error("Authentication required");
      if (!hasPermission(perms, "inventory.manage", isSuperAdmin)) {
        throw new Error('Forbidden: missing permission "inventory.manage"');
      }
      return actor;
    },
    getClient: async () => client,
    writeSupplementaryActivity: async () => ({
      ok: opts.activityLogOk !== false,
    }),
    revalidate: (slug, id) => {
      revalidated.push({ slug, id });
    },
  };

  return { deps, rpcCalls, revalidated };
}

async function main() {
  console.log("=== PET-FEB PHASE 2C.2 (PART 1): INVENTORY QUERIES & ACTIONS TEST SUITE ===\n");

  await test("1. Unauthenticated users and users without required permissions are rejected", async () => {
    const { deps: unauthDeps, rpcCalls: unauthCalls } = makeDeps({ authenticated: false });
    const r1 = await executeRecordInitialStockCount(
      { itemType: "product", itemId: VALID_ITEM_ID, countedQuantity: 5, reason: "Warehouse count" },
      unauthDeps
    );
    assert.ok(r1.error?.includes("Authentication required"));
    assert.equal(unauthCalls.length, 0);

    const { deps: bdmDeps, rpcCalls: bdmCalls } = makeDeps({
      permissions: ["products.view", "inventory.view"],
    });
    const r2 = await executeAdjustInventoryStock(
      {
        itemType: "product",
        itemId: VALID_ITEM_ID,
        movementType: "restock",
        quantity: 2,
        reason: "Unauthorized restock",
      },
      bdmDeps
    );
    assert.ok(r2.error?.includes("Forbidden"));
    assert.equal(bdmCalls.length, 0);
  });

  await test("2. inventory.update can perform permitted stock movements but CANNOT change thresholds", async () => {
    const { deps, rpcCalls, revalidated } = makeDeps({
      permissions: ["products.view", "inventory.view", "inventory.update"],
      rpc: (fnName, params) => {
        assert.equal(fnName, "apply_inventory_movement");
        return {
          data: {
            id: VALID_MV_ID,
            item_type: params.p_item_type,
            item_id: params.p_item_id,
            movement_type: params.p_movement_type,
            quantity_delta: params.p_quantity,
            previous_quantity: null,
            new_quantity: params.p_quantity,
            reason: params.p_reason,
            reference_type: params.p_reference_type,
            reference_id: params.p_reference_id,
            actor_id: "00000000-0000-0000-0000-000000000102",
            actor_name_snapshot: "Dr Dennis",
            actor_email_snapshot: "ops@petfeb.test",
            created_at: "2026-11-25T22:00:00Z",
          },
          error: null,
        };
      },
    });

    const okRes = await executeRecordInitialStockCount(
      {
        itemType: "product",
        itemId: VALID_ITEM_ID,
        countedQuantity: 8,
        reason: "Physical count in Lagos store",
        referenceId: "CNT-2026-01",
      },
      deps
    );
    assert.equal(okRes.success, true);
    assert.equal(okRes.movementId, VALID_MV_ID);
    assert.equal(okRes.activityLogWarning, undefined);
    assert.equal(rpcCalls.length, 1);
    assert.equal(rpcCalls[0].params.p_movement_type, "initial_stock_count");
    assert.equal(revalidated.length, 1);
    assert.equal(revalidated[0].slug, "petfeb-5kva-hybrid");

    // Threshold updates MUST be rejected for inventory.update
    const itemThreshRes = await executeUpdateItemLowStockThreshold(
      { itemType: "product", itemId: VALID_ITEM_ID, lowStockThreshold: 5 },
      deps
    );
    assert.ok(itemThreshRes.error?.includes("Forbidden"));

    const globalThreshRes = await executeUpdateGlobalInventorySettings(
      { defaultLowStockThreshold: 5 },
      deps
    );
    assert.ok(globalThreshRes.error?.includes("Forbidden"));
  });

  await test("3. inventory.manage and Super Admin can perform authorised threshold & global settings updates", async () => {
    const { deps: manageDeps, rpcCalls } = makeDeps({
      permissions: ["inventory.manage"],
      rpc: (fnName, params) => {
        assert.equal(fnName, "update_inventory_low_stock_threshold");
        return {
          data: {
            id: "40000000-0000-0000-0000-000000000001",
            item_type: params.p_item_type,
            item_id: params.p_item_id,
            stock_quantity: 5,
            low_stock_threshold: params.p_low_stock_threshold,
            stock_is_verified: true,
            stock_verified_at: "2026-11-25T22:00:00Z",
            stock_verified_by: "00000000-0000-0000-0000-000000000102",
            updated_at: "2026-11-25T22:00:00Z",
            updated_by: "00000000-0000-0000-0000-000000000102",
          },
          error: null,
        };
      },
    });

    const rItem = await executeUpdateItemLowStockThreshold(
      { itemType: "product", itemId: VALID_ITEM_ID, lowStockThreshold: 6 },
      manageDeps
    );
    assert.equal(rItem.success, true);
    assert.equal(rItem.data?.lowStockThreshold, 6);
    assert.equal(rpcCalls.length, 1);

    const rGlobal = await executeUpdateGlobalInventorySettings(
      { defaultLowStockThreshold: 4 },
      manageDeps
    );
    assert.equal(rGlobal.success, true);
    assert.equal(rGlobal.data?.defaultLowStockThreshold, 4);

    // Super Admin passes with empty explicit permissions array (matches project convention)
    const { deps: superDeps } = makeDeps({ permissions: [], isSuperAdmin: true });
    const rSuper = await executeUpdateGlobalInventorySettings(
      { defaultLowStockThreshold: 4 },
      superDeps
    );
    assert.equal(rSuper.success, true);
  });

  await test("4. Negative, non-integer, zero, invalid movement types, and payment/Buy Small deductions are rejected before RPC", async () => {
    const { deps, rpcCalls } = makeDeps({ permissions: ["inventory.manage"] });

    // Negative & non-integer initial stock counts
    const negInit = await executeRecordInitialStockCount(
      { itemType: "product", itemId: VALID_ITEM_ID, countedQuantity: -1, reason: "Bad count" },
      deps
    );
    assert.ok(negInit.error?.toLowerCase().includes("negative"));

    const floatInit = await executeRecordInitialStockCount(
      { itemType: "product", itemId: VALID_ITEM_ID, countedQuantity: 2.5, reason: "Bad float" },
      deps
    );
    assert.ok(floatInit.error?.toLowerCase().includes("whole number"));

    // Payment & Buy Small deduction types rejected from manual adjustment
    for (const forbiddenType of [
      "order_payment_deduction",
      "buy_small_dispatch_deduction",
      "initial_stock_count",
      "hacked_type",
    ]) {
      const badType = await executeAdjustInventoryStock(
        {
          itemType: "product",
          itemId: VALID_ITEM_ID,
          movementType: forbiddenType,
          quantity: 1,
          reason: "Should be blocked",
        },
        deps
      );
      assert.ok(badType.error);
    }

    // Zero delta & negative restock rejected
    const zeroDelta = await executeAdjustInventoryStock(
      { itemType: "product", itemId: VALID_ITEM_ID, movementType: "manual_adjustment", quantity: 0, reason: "Zero test" },
      deps
    );
    assert.ok(zeroDelta.error?.toLowerCase().includes("zero"));

    const negRestock = await executeAdjustInventoryStock(
      { itemType: "product", itemId: VALID_ITEM_ID, movementType: "restock", quantity: -3, reason: "Negative restock" },
      deps
    );
    assert.ok(negRestock.error?.toLowerCase().includes("positive"));

    // Zero RPC calls were made for any invalid payload
    assert.equal(rpcCalls.length, 0);
  });

  await test("5. Duplicate initial stock counts and database RPC errors are surfaced safely without leaking SQL", async () => {
    const { deps: dupDeps } = makeDeps({
      permissions: ["inventory.update"],
      rpc: () => ({
        data: null,
        error: {
          message:
            "Item already has verified physical stock; use manual_adjustment or restock instead of initial_stock_count.",
        },
      }),
    });
    const dupRes = await executeRecordInitialStockCount(
      { itemType: "product", itemId: VALID_ITEM_ID, countedQuantity: 5, reason: "Duplicate count" },
      dupDeps
    );
    assert.equal(dupRes.success, undefined);
    assert.ok(dupRes.error?.includes("already been recorded"));

    const { deps: negStockDeps } = makeDeps({
      permissions: ["inventory.update"],
      rpc: () => ({
        data: null,
        error: { message: "Inventory cannot become negative: current 2, delta -5." },
      }),
    });
    const negRes = await executeAdjustInventoryStock(
      {
        itemType: "product",
        itemId: VALID_ITEM_ID,
        movementType: "manual_adjustment",
        quantity: -5,
        reason: "Damaged units write-off",
      },
      negStockDeps
    );
    assert.ok(negRes.error?.includes("cannot become negative"));

    // Unexpected raw SQL error does NOT leak internals
    const safeMsg = formatInventoryDbError('syntax error near "SELECT * FROM pg_shadow"');
    assert.equal(safeMsg.includes("pg_shadow"), false);
  });

  await test("6. Supplementary activity-log failure does NOT misrepresent an already completed inventory movement", async () => {
    const { deps } = makeDeps({
      permissions: ["inventory.update"],
      activityLogOk: false,
      rpc: () => ({
        data: {
          id: VALID_MV_ID,
          item_type: "product",
          item_id: VALID_ITEM_ID,
          movement_type: "restock",
          quantity_delta: 4,
          previous_quantity: 2,
          new_quantity: 6,
          reason: "Supplier delivery",
          reference_type: "manual",
          reference_id: "PO-77",
          actor_id: "00000000-0000-0000-0000-000000000102",
          actor_name_snapshot: "Dr Dennis",
          actor_email_snapshot: "ops@petfeb.test",
          created_at: "2026-11-25T22:00:00Z",
        },
        error: null,
      }),
    });

    const res = await executeAdjustInventoryStock(
      {
        itemType: "product",
        itemId: VALID_ITEM_ID,
        movementType: "restock",
        quantity: 4,
        reason: "Supplier delivery",
        referenceId: "PO-77",
      },
      deps
    );
    assert.equal(res.success, true);
    assert.equal(res.error, undefined);
    assert.equal(res.movementId, VALID_MV_ID);
    assert.ok(res.activityLogWarning?.includes(VALID_MV_ID));
    assert.ok(res.activityLogWarning?.includes("Do not retry"));
  });

  await test("7. Query services distinguish verified from unverified stock, handle missing M15 schema, and never expose private stock publicly", async () => {
    // 7a. Verified vs unverified merge (unverified stays null, never 0!)
    const { client: okClient } = makeMockClient({
      tables: {
        products: {
          data: [
            {
              id: VALID_ITEM_ID,
              slug: "petfeb-5kva-hybrid",
              name: "5kVA Hybrid",
              category: "Solar Home System",
              status: "published",
              in_stock: true,
              stock_status: "few_left",
              updated_at: "2026-11-25T20:00:00Z",
              product_images: [{ url: "/img/5kva.jpg", is_main: true, sort_order: 0 }],
            },
            {
              id: "10000000-0000-0000-0000-000000000002",
              slug: "petfeb-legacy-panel",
              name: "Legacy Panel",
              category: "Solar Panels",
              status: "published",
              in_stock: true,
              stock_status: "in_stock",
              updated_at: "2026-11-25T20:00:00Z",
              product_images: [],
            },
          ],
          error: null,
        },
        accessories: {
          data: [
            {
              id: VALID_ACC_ID,
              name: "MC4 Kit",
              status: "published",
              in_stock: true,
              stock_status: "in_stock",
              image_url: null,
              updated_at: "2026-11-25T20:00:00Z",
            },
          ],
          error: null,
        },
        inventory_items: {
          data: [
            {
              id: "inv-1",
              item_type: "product",
              item_id: VALID_ITEM_ID,
              stock_quantity: 2,
              low_stock_threshold: 3,
              stock_is_verified: true,
              stock_verified_at: "2026-11-25T21:00:00Z",
              stock_verified_by: "staff-1",
              updated_at: "2026-11-25T21:00:00Z",
              updated_by: "staff-1",
            },
            {
              id: "inv-2",
              item_type: "product",
              item_id: "10000000-0000-0000-0000-000000000002",
              stock_quantity: null,
              low_stock_threshold: 3,
              stock_is_verified: false,
              stock_verified_at: null,
              stock_verified_by: null,
              updated_at: "2026-11-25T20:00:00Z",
              updated_by: null,
            },
          ],
          error: null,
        },
        inventory_settings: {
          data: {
            id: "default",
            default_low_stock_threshold: 3,
            reservation_window_minutes: 15,
            updated_by: null,
            updated_at: "2026-11-25T20:00:00Z",
          },
          error: null,
        },
        inventory_movements: { data: [], error: null },
      },
    });

    const overview = await getAdminInventoryOverview({ movementLimit: 25 }, okClient);
    assert.equal(overview.schemaPending, false);
    assert.equal(overview.summary.totalProducts, 2);
    assert.equal(overview.summary.totalAccessories, 1);
    assert.equal(overview.summary.verifiedCount, 1);
    assert.equal(overview.summary.unverifiedCount, 2);
    assert.equal(overview.summary.fewLeftCount, 1);

    const verifiedItem = overview.items.find((i) => i.itemId === VALID_ITEM_ID);
    const unverifiedItem = overview.items.find(
      (i) => i.itemId === "10000000-0000-0000-0000-000000000002"
    );
    assert.equal(verifiedItem?.stockQuantity, 2);
    assert.equal(verifiedItem?.stockStatus, "few_left");
    assert.equal(unverifiedItem?.stockIsVerified, false);
    assert.equal(unverifiedItem?.stockQuantity, null); // Never coerced to 0
    assert.equal(unverifiedItem?.stockStatus, "in_stock");

    // 7b. Missing M15 schema returns explicit schemaPending=true
    const { client: pendingClient } = makeMockClient({
      tables: {
        inventory_items: {
          data: null,
          error: { message: 'relation "public.inventory_items" does not exist', code: "42P01" },
        },
      },
    });
    const pendingOverview = await getAdminInventoryOverview(undefined, pendingClient);
    assert.equal(pendingOverview.schemaPending, true);
    assert.ok(pendingOverview.schemaMessage?.includes("M15"));

    const { client: pendingMovementsClient } = makeMockClient({
      tables: {
        inventory_movements: {
          data: null,
          error: { message: 'relation "public.inventory_movements" does not exist' },
        },
      },
    });
    const pendingMovements = await getItemInventoryMovements(
      "product",
      VALID_ITEM_ID,
      undefined,
      pendingMovementsClient
    );
    assert.equal(pendingMovements.schemaPending, true);
    assert.equal(isInventorySchemaPendingError('Could not find the function public.apply_inventory_movement in the schema cache'), true);

    // 7c. Real DB error throws instead of silently returning empty inventory
    const { client: dbFailClient } = makeMockClient({
      tables: {
        inventory_items: {
          data: null,
          error: { message: "connection timeout", code: "08006" },
        },
      },
    });
    await assert.rejects(() => getAdminInventoryOverview(undefined, dbFailClient));

    // 7d. Verify no service_role client is imported in inventory-queries.ts or actions/inventory.ts,
    // and public-data.ts never queries inventory_items or stock_quantity
    const root = process.cwd();
    const queriesSrc = readFileSync(join(root, "src/lib/inventory-queries.ts"), "utf8");
    const actionsSrc = readFileSync(join(root, "src/app/actions/inventory.ts"), "utf8");
    const publicDataSrc = readFileSync(join(root, "src/lib/public-data.ts"), "utf8");
    assert.equal(queriesSrc.includes("createAdminClient"), false);
    assert.equal(actionsSrc.includes("createAdminClient"), false);
    assert.equal(publicDataSrc.includes("inventory_items"), false);
  });

  await test("8. Phase 2C.2 Part 2 UI & permission boundary contracts hold across /admin/inventory, sidebar, and alerts", () => {
    const root = process.cwd();
    const pageSrc = readFileSync(join(root, "src/app/(admin)/admin/inventory/page.tsx"), "utf8");
    const actionsFileSrc = readFileSync(join(root, "src/app/actions/inventory.ts"), "utf8");
    const productsActionSrc = readFileSync(join(root, "src/app/actions/products.ts"), "utf8");
    const productsListSrc = readFileSync(join(root, "src/components/admin/products-list.tsx"), "utf8");
    const productFormSrc = readFileSync(join(root, "src/components/admin/product-form.tsx"), "utf8");
    const managerSrc = readFileSync(join(root, "src/components/admin/inventory/inventory-manager.tsx"), "utf8");
    const adjustSrc = readFileSync(join(root, "src/components/admin/inventory/stock-adjustment-dialog.tsx"), "utf8");
    const historySrc = readFileSync(join(root, "src/components/admin/inventory/movement-history-table.tsx"), "utf8");
    const sidebarSrc = readFileSync(join(root, "src/components/admin/admin-sidebar.tsx"), "utf8");
    const queueSrc = readFileSync(join(root, "src/lib/attention-queue.ts"), "utf8");
    const alertsSrc = readFileSync(join(root, "src/components/admin/inventory-alerts-card.tsx"), "utf8");

    // H1: Server-side permission gate on /admin/inventory & fetchItemInventoryMovementsAction excludes products.view
    assert.ok(pageSrc.includes("requireAnyPermission("));
    assert.ok(pageSrc.includes('"inventory.view"'));
    assert.ok(pageSrc.includes('"inventory.manage"'));
    assert.equal(pageSrc.includes('"products.view"'), false);
    assert.equal(actionsFileSrc.includes('"products.view"'), false);

    // H1: Sidebar gates Inventory nav item on canViewInventory (inventory.* only, not products.*)
    assert.ok(sidebarSrc.includes("const canViewInventory = hasAnyPermission("));
    assert.ok(sidebarSrc.includes("...(canViewInventory"));
    assert.ok(sidebarSrc.includes('href: "/admin/inventory"'));

    // M1: Quick-View drawer hides legacy toggle for verified products & does not optimistically flip before confirmation
    assert.ok(productsListSrc.includes("verifiedSet.has(drawerProduct.id)"));
    assert.ok(productsListSrc.includes("Manage in Inventory"));
    assert.equal(
      productsListSrc.includes("onClick={() => {\n                      handleStockToggle(drawerProduct);\n                      setDrawerProduct"),
      false
    );

    // M2: /admin/inventory links in ProductsList & ProductForm gated on canViewInventory; queue gates inventory alerts on canViewInventory
    assert.ok(productsListSrc.includes("canViewInventory = false"));
    assert.ok(productsListSrc.includes("{canViewInventory && ("));
    assert.ok(productFormSrc.includes("canViewInventory = false"));
    assert.ok(productFormSrc.includes("{canViewInventory && ("));
    assert.ok(queueSrc.includes("const canViewInventory = hasAnyPermission("));
    assert.ok(queueSrc.includes("if (canViewInventory) {"));
    assert.ok(queueSrc.includes("if (isDraft && canEditProducts)"));
    assert.ok(alertsSrc.includes('href="/admin/inventory"'));

    // L1: toggleProductStock sanitizes DB errors via formatInventoryDbError and maps verified stock errors cleanly
    assert.ok(productsActionSrc.includes("formatInventoryDbError(error.message, error.code)"));
    const verifiedToggleMsg = formatInventoryDbError(
      "Forbidden: verified product stock availability is derived from inventory_items; use apply_inventory_movement()."
    );
    assert.ok(verifiedToggleMsg.includes("Inventory Management page"));

    // Threshold dialogs gated strictly by canManageThresholds
    assert.ok(managerSrc.includes("canManageThresholds && !schemaPending"));
    assert.ok(managerSrc.includes("{canManageThresholds && ("));

    // Adjustment dialog never offers payment or Buy Small dispatch deductions
    assert.equal(adjustSrc.includes("order_payment_deduction"), false);
    assert.equal(adjustSrc.includes("buy_small_dispatch_deduction"), false);

    // Movement history is strictly read-only (no delete/edit actions)
    assert.equal(historySrc.includes("deleteMovement"), false);
    assert.equal(historySrc.includes("DeleteButton"), false);
  });

  console.log(`\nPhase 2C.2 (Part 1) Inventory Queries & Actions Summary: ${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
