import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/public-data";
import {
  DEFAULT_LOW_STOCK_THRESHOLD,
  resolvePublicStockStatus,
  type InventoryItemType,
  type InventoryMovementType,
  type PublicStockStatus,
} from "@/services/inventory";

// ─── Constants & Validation Schemas ──────────────────────────────────────────

export const MANUAL_INVENTORY_MOVEMENT_TYPES = [
  "restock",
  "manual_adjustment",
  "authorized_reversal",
] as const;

export type ManualInventoryMovementType =
  (typeof MANUAL_INVENTORY_MOVEMENT_TYPES)[number];

export const MAX_INVENTORY_ITEMS_LIMIT = 500;
export const DEFAULT_INVENTORY_ITEMS_LIMIT = 200;
export const MAX_MOVEMENTS_LIMIT = 200;
export const DEFAULT_MOVEMENTS_LIMIT = 50;

const uuidSchema = z
  .string()
  .regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    "Invalid inventory item ID."
  );

const reasonSchema = z
  .string()
  .transform((v) => v.trim())
  .pipe(
    z
      .string()
      .min(3, "Provide a clear reason of at least 3 characters.")
      .max(500, "Reason must be 500 characters or fewer.")
  );

const optionalRefSchema = z
  .string()
  .max(120, "Reference must be 120 characters or fewer.")
  .optional()
  .nullable()
  .transform((v) => {
    const trimmed = (v ?? "").trim();
    return trimmed.length > 0 ? trimmed : null;
  });

export const initialStockCountInputSchema = z.object({
  itemType: z.enum(["product", "accessory"]),
  itemId: uuidSchema,
  countedQuantity: z
    .number({ message: "Counted quantity must be a whole number." })
    .int("Counted quantity must be a whole number.")
    .min(0, "Counted quantity cannot be negative.")
    .max(1_000_000, "Counted quantity exceeds maximum allowed value."),
  reason: reasonSchema,
  referenceId: optionalRefSchema,
});

export const adjustInventoryStockInputSchema = z
  .object({
    itemType: z.enum(["product", "accessory"]),
    itemId: uuidSchema,
    movementType: z.enum(MANUAL_INVENTORY_MOVEMENT_TYPES, {
      message:
        "Invalid movement type. Only restock, manual_adjustment, and authorized_reversal are permitted manually.",
    }),
    quantity: z
      .number({ message: "Quantity must be a whole number." })
      .int("Quantity must be a whole number.")
      .refine((n) => n !== 0, "Quantity change cannot be zero.")
      .refine(
        (n) => Math.abs(n) <= 1_000_000,
        "Quantity change exceeds maximum allowed value."
      ),
    reason: reasonSchema,
    referenceType: optionalRefSchema,
    referenceId: optionalRefSchema,
  })
  .superRefine((data, ctx) => {
    if (
      (data.movementType === "restock" ||
        data.movementType === "authorized_reversal") &&
      data.quantity < 0
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["quantity"],
        message: `${data.movementType === "restock" ? "Restock" : "Authorised reversal"} quantity must be a positive whole number.`,
      });
    }
  });

export const updateItemThresholdInputSchema = z.object({
  itemType: z.enum(["product", "accessory"]),
  itemId: uuidSchema,
  lowStockThreshold: z
    .number({ message: "Threshold must be a whole number." })
    .int("Threshold must be a whole number.")
    .min(0, "Low-stock threshold cannot be negative.")
    .max(100_000, "Low-stock threshold exceeds maximum allowed value."),
});

export const updateGlobalInventorySettingsInputSchema = z.object({
  defaultLowStockThreshold: z
    .number({ message: "Default low-stock threshold must be a whole number." })
    .int("Default low-stock threshold must be a whole number.")
    .min(0, "Default low-stock threshold cannot be negative.")
    .max(100_000, "Default low-stock threshold exceeds maximum allowed value."),
  reservationWindowMinutes: z
    .number({ message: "Reservation window must be a whole number." })
    .int("Reservation window must be a whole number.")
    .min(10, "Reservation window must be between 10 and 15 minutes.")
    .max(15, "Reservation window must be between 10 and 15 minutes.")
    .optional(),
});

// ─── Types ───────────────────────────────────────────────────────────────────

export interface InventoryItemRecord {
  inventoryItemId: string | null;
  itemType: InventoryItemType;
  itemId: string;
  name: string;
  slug: string | null;
  category: string | null;
  imageUrl: string | null;
  publishStatus: "draft" | "published";
  inStock: boolean;
  stockStatus: PublicStockStatus;
  stockIsVerified: boolean;
  /** Strictly null when unverified legacy stock — never coerced to 0. */
  stockQuantity: number | null;
  lowStockThreshold: number;
  stockVerifiedAt: string | null;
  stockVerifiedBy: string | null;
  updatedAt: string | null;
}

export interface InventoryMovementRecord {
  id: string;
  itemType: InventoryItemType;
  itemId: string;
  itemName: string | null;
  movementType: InventoryMovementType;
  quantityDelta: number;
  previousQuantity: number | null;
  newQuantity: number;
  reason: string;
  referenceType: string | null;
  referenceId: string | null;
  actorId: string | null;
  actorNameSnapshot: string | null;
  actorEmailSnapshot: string | null;
  createdAt: string;
}

export interface InventorySettingsRecord {
  id: string;
  defaultLowStockThreshold: number;
  reservationWindowMinutes: number;
  updatedBy: string | null;
  updatedAt: string;
}

export interface AdminInventorySummary {
  totalProducts: number;
  totalAccessories: number;
  inStockCount: number;
  fewLeftCount: number;
  outOfStockCount: number;
  verifiedCount: number;
  unverifiedCount: number;
}

export interface AdminInventoryOverviewResult {
  schemaPending: boolean;
  schemaMessage?: string;
  items: InventoryItemRecord[];
  movements: InventoryMovementRecord[];
  settings: InventorySettingsRecord | null;
  summary: AdminInventorySummary;
}

export interface ItemInventoryMovementsResult {
  schemaPending: boolean;
  schemaMessage?: string;
  movements: InventoryMovementRecord[];
  limit: number;
  offset: number;
}

export interface InventoryActionResult<T = undefined> {
  success?: boolean;
  error?: string;
  schemaPending?: boolean;
  movementId?: string;
  data?: T;
  activityLogWarning?: string;
}

// ─── Error Classification & User-Safe Formatting ─────────────────────────────

export function isInventorySchemaPendingError(message?: string | null): boolean {
  const msg = (message ?? "").toLowerCase();
  if (!msg) return false;
  const mentionsM15Object =
    msg.includes("inventory_items") ||
    msg.includes("inventory_movements") ||
    msg.includes("inventory_settings") ||
    msg.includes("apply_inventory_movement") ||
    msg.includes("update_inventory_low_stock_threshold") ||
    msg.includes("stock_status");
  const isMissingObject =
    msg.includes("does not exist") ||
    msg.includes("could not find") ||
    msg.includes("schema cache") ||
    msg.includes("42p01") ||
    msg.includes("42883") ||
    msg.includes("pgrst202") ||
    msg.includes("pgrst205");
  return mentionsM15Object && isMissingObject;
}

export function formatInventoryDbError(
  rawMessage?: string | null,
  rawCode?: string | null
): string {
  const msg = (rawMessage ?? "").toLowerCase();
  const code = (rawCode ?? "").toLowerCase();

  if (isInventorySchemaPendingError(rawMessage)) {
    return "Inventory database tables and RPCs are pending migration approval (M15).";
  }
  if (
    msg.includes("verified product stock availability is derived from inventory_items") ||
    msg.includes("verified accessory stock availability is derived from inventory_items")
  ) {
    return "This item has verified physical stock. Use the Inventory Management page to adjust its quantity.";
  }
  if (msg.includes("already has verified physical stock")) {
    return "Physical stock has already been recorded for this item. Use a stock adjustment or restock instead.";
  }
  if (
    msg.includes("unverified legacy inventory") ||
    msg.includes("complete initial_stock_count first") ||
    msg.includes("complete physical stock count first")
  ) {
    return "This item has unverified legacy stock. Record an initial physical stock count before making stock adjustments.";
  }
  if (
    msg.includes("insufficient stock") ||
    msg.includes("cannot become negative") ||
    msg.includes("cannot be negative") ||
    msg.includes("non-negative")
  ) {
    return "Inventory cannot become negative. Check the available quantity and try again.";
  }
  if (
    code === "23505" ||
    msg.includes("inventory_movements_deduction_idempotency_idx") ||
    msg.includes("duplicate key")
  ) {
    return "This inventory movement reference has already been recorded.";
  }
  if (msg.includes("inventory item not found")) {
    return "The requested inventory item could not be found.";
  }
  if (
    msg.includes("forbidden") ||
    msg.includes("permission denied") ||
    msg.includes("row-level security")
  ) {
    return "You do not have permission to perform this inventory operation.";
  }
  if (msg.includes("reason of at least 3 characters")) {
    return "Provide a clear reason of at least 3 characters.";
  }
  if (msg.includes("cannot be zero")) {
    return "Quantity change cannot be zero.";
  }
  return "Unable to complete the inventory operation. Please check your input or contact an administrator.";
}

// ─── Raw Row Shapes (Explicit Projections) ───────────────────────────────────

type RawProductRow = {
  id: string;
  slug: string;
  name: string;
  category: string;
  status: "draft" | "published";
  in_stock: boolean;
  stock_status?: string | null;
  updated_at: string | null;
  product_images?: Array<{ url: string; is_main: boolean; sort_order: number }> | null;
};

type RawAccessoryRow = {
  id: string;
  name: string;
  status: "draft" | "published";
  in_stock?: boolean | null;
  stock_status?: string | null;
  image_url: string | null;
  updated_at: string | null;
};

type RawInventoryItemRow = {
  id: string;
  item_type: InventoryItemType;
  item_id: string;
  stock_quantity: number | null;
  low_stock_threshold: number;
  stock_is_verified: boolean;
  stock_verified_at: string | null;
  stock_verified_by: string | null;
  updated_at: string | null;
  updated_by: string | null;
};

type RawInventoryMovementRow = {
  id: string;
  item_type: InventoryItemType;
  item_id: string;
  movement_type: InventoryMovementType;
  quantity_delta: number;
  previous_quantity: number | null;
  new_quantity: number;
  reason: string;
  reference_type: string | null;
  reference_id: string | null;
  actor_id: string | null;
  actor_name_snapshot: string | null;
  actor_email_snapshot: string | null;
  created_at: string;
};

type RawInventorySettingsRow = {
  id: string;
  default_low_stock_threshold: number;
  reservation_window_minutes: number;
  updated_by: string | null;
  updated_at: string;
};

type ServerSupabaseClient = Awaited<ReturnType<typeof createClient>>;

function clampLimit(value: number | undefined, fallback: number, max: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(1, Math.min(Math.trunc(value), max));
}

function pickPrimaryProductImage(
  images?: Array<{ url: string; is_main: boolean; sort_order: number }> | null
): string | null {
  if (!images || images.length === 0) return null;
  const main = images.find((i) => i.is_main);
  if (main) return main.url;
  const sorted = [...images].sort((a, b) => a.sort_order - b.sort_order);
  return sorted[0]?.url ?? null;
}

function mapMovementRow(
  row: RawInventoryMovementRow,
  nameMap?: Map<string, string>
): InventoryMovementRecord {
  const key = `${row.item_type}:${row.item_id}`;
  return {
    id: row.id,
    itemType: row.item_type,
    itemId: row.item_id,
    itemName: nameMap?.get(key) ?? null,
    movementType: row.movement_type,
    quantityDelta: row.quantity_delta,
    previousQuantity: row.previous_quantity,
    newQuantity: row.new_quantity,
    reason: row.reason,
    referenceType: row.reference_type,
    referenceId: row.reference_id,
    actorId: row.actor_id,
    actorNameSnapshot: row.actor_name_snapshot,
    actorEmailSnapshot: row.actor_email_snapshot,
    createdAt: row.created_at,
  };
}

function emptySummary(): AdminInventorySummary {
  return {
    totalProducts: 0,
    totalAccessories: 0,
    inStockCount: 0,
    fewLeftCount: 0,
    outOfStockCount: 0,
    verifiedCount: 0,
    unverifiedCount: 0,
  };
}

// ─── Query Functions (Authenticated SSR Client Only — Never service_role) ────

export async function getAdminInventoryOverview(
  options?: { itemLimit?: number; movementLimit?: number },
  clientOverride?: ServerSupabaseClient
): Promise<AdminInventoryOverviewResult> {
  const itemLimit = clampLimit(
    options?.itemLimit,
    DEFAULT_INVENTORY_ITEMS_LIMIT,
    MAX_INVENTORY_ITEMS_LIMIT
  );
  const movementLimit = clampLimit(
    options?.movementLimit,
    DEFAULT_MOVEMENTS_LIMIT,
    MAX_MOVEMENTS_LIMIT
  );

  if (!clientOverride && !isSupabaseConfigured()) {
    return {
      schemaPending: true,
      schemaMessage:
        "Supabase environment variables are not configured in this runtime.",
      items: [],
      movements: [],
      settings: null,
      summary: emptySummary(),
    };
  }

  const supabase = clientOverride ?? (await createClient());

  const [invRes, settingsRes, movementsRes, productsRes, accessoriesRes] =
    await Promise.all([
      supabase
        .from("inventory_items")
        .select(
          "id, item_type, item_id, stock_quantity, low_stock_threshold, stock_is_verified, stock_verified_at, stock_verified_by, updated_at, updated_by"
        )
        .limit(itemLimit * 2),
      supabase
        .from("inventory_settings")
        .select(
          "id, default_low_stock_threshold, reservation_window_minutes, updated_by, updated_at"
        )
        .eq("id", "default")
        .maybeSingle(),
      supabase
        .from("inventory_movements")
        .select(
          "id, item_type, item_id, movement_type, quantity_delta, previous_quantity, new_quantity, reason, reference_type, reference_id, actor_id, actor_name_snapshot, actor_email_snapshot, created_at"
        )
        .order("created_at", { ascending: false })
        .limit(movementLimit),
      supabase
        .from("products")
        .select(
          "id, slug, name, category, status, in_stock, stock_status, updated_at, product_images(url, is_main, sort_order)"
        )
        .order("name", { ascending: true })
        .limit(itemLimit),
      supabase
        .from("accessories")
        .select("id, name, status, in_stock, stock_status, image_url, updated_at")
        .order("name", { ascending: true })
        .limit(itemLimit),
    ]);

  const errors = [
    invRes.error,
    settingsRes.error,
    movementsRes.error,
    productsRes.error,
    accessoriesRes.error,
  ].filter(Boolean);

  if (errors.some((e) => isInventorySchemaPendingError(e?.message))) {
    return {
      schemaPending: true,
      schemaMessage:
        "Inventory database tables (M15: inventory_items, inventory_movements, inventory_settings) are pending migration approval.",
      items: [],
      movements: [],
      settings: null,
      summary: emptySummary(),
    };
  }

  if (errors.length > 0) {
    throw new Error(
      formatInventoryDbError(errors[0]?.message, errors[0]?.code)
    );
  }

  const invMap = new Map<string, RawInventoryItemRow>();
  for (const row of (invRes.data ?? []) as RawInventoryItemRow[]) {
    invMap.set(`${row.item_type}:${row.item_id}`, row);
  }

  const settingsRow = settingsRes.data as RawInventorySettingsRow | null;
  const defaultThreshold =
    settingsRow?.default_low_stock_threshold ?? DEFAULT_LOW_STOCK_THRESHOLD;

  const items: InventoryItemRecord[] = [];
  const nameMap = new Map<string, string>();

  for (const p of (productsRes.data ?? []) as RawProductRow[]) {
    const inv = invMap.get(`product:${p.id}`) ?? null;
    const stockIsVerified = Boolean(inv?.stock_is_verified);
    // Never coerce unverified stock to 0
    const stockQuantity = stockIsVerified ? (inv?.stock_quantity ?? null) : null;
    const lowStockThreshold = inv?.low_stock_threshold ?? defaultThreshold;
    const stockStatus = resolvePublicStockStatus({
      in_stock: p.in_stock,
      stock_status: p.stock_status,
      stock_is_verified: stockIsVerified,
      stock_quantity: stockQuantity,
      low_stock_threshold: lowStockThreshold,
    });

    nameMap.set(`product:${p.id}`, p.name);
    items.push({
      inventoryItemId: inv?.id ?? null,
      itemType: "product",
      itemId: p.id,
      name: p.name,
      slug: p.slug,
      category: p.category,
      imageUrl: pickPrimaryProductImage(p.product_images),
      publishStatus: p.status,
      inStock: stockIsVerified ? (stockQuantity ?? 0) > 0 : Boolean(p.in_stock),
      stockStatus,
      stockIsVerified,
      stockQuantity,
      lowStockThreshold,
      stockVerifiedAt: inv?.stock_verified_at ?? null,
      stockVerifiedBy: inv?.stock_verified_by ?? null,
      updatedAt: inv?.updated_at ?? p.updated_at,
    });
  }

  for (const a of (accessoriesRes.data ?? []) as RawAccessoryRow[]) {
    const inv = invMap.get(`accessory:${a.id}`) ?? null;
    const stockIsVerified = Boolean(inv?.stock_is_verified);
    const stockQuantity = stockIsVerified ? (inv?.stock_quantity ?? null) : null;
    const lowStockThreshold = inv?.low_stock_threshold ?? defaultThreshold;
    const legacyInStock = a.in_stock !== false;
    const stockStatus = resolvePublicStockStatus({
      in_stock: legacyInStock,
      stock_status: a.stock_status,
      stock_is_verified: stockIsVerified,
      stock_quantity: stockQuantity,
      low_stock_threshold: lowStockThreshold,
    });

    nameMap.set(`accessory:${a.id}`, a.name);
    items.push({
      inventoryItemId: inv?.id ?? null,
      itemType: "accessory",
      itemId: a.id,
      name: a.name,
      slug: null,
      category: "Accessory",
      imageUrl: a.image_url,
      publishStatus: a.status,
      inStock: stockIsVerified ? (stockQuantity ?? 0) > 0 : legacyInStock,
      stockStatus,
      stockIsVerified,
      stockQuantity,
      lowStockThreshold,
      stockVerifiedAt: inv?.stock_verified_at ?? null,
      stockVerifiedBy: inv?.stock_verified_by ?? null,
      updatedAt: inv?.updated_at ?? a.updated_at,
    });
  }

  const summary: AdminInventorySummary = {
    totalProducts: (productsRes.data ?? []).length,
    totalAccessories: (accessoriesRes.data ?? []).length,
    inStockCount: items.filter((i) => i.stockStatus === "in_stock").length,
    fewLeftCount: items.filter((i) => i.stockStatus === "few_left").length,
    outOfStockCount: items.filter((i) => i.stockStatus === "out_of_stock").length,
    verifiedCount: items.filter((i) => i.stockIsVerified).length,
    unverifiedCount: items.filter((i) => !i.stockIsVerified).length,
  };

  const movements = ((movementsRes.data ?? []) as RawInventoryMovementRow[]).map(
    (m) => mapMovementRow(m, nameMap)
  );

  return {
    schemaPending: false,
    items,
    movements,
    settings: settingsRow
      ? {
          id: settingsRow.id,
          defaultLowStockThreshold: settingsRow.default_low_stock_threshold,
          reservationWindowMinutes: settingsRow.reservation_window_minutes,
          updatedBy: settingsRow.updated_by,
          updatedAt: settingsRow.updated_at,
        }
      : null,
    summary,
  };
}

export async function getItemInventoryMovements(
  itemType: InventoryItemType,
  itemId: string,
  options?: { limit?: number; offset?: number },
  clientOverride?: ServerSupabaseClient
): Promise<ItemInventoryMovementsResult> {
  const validType = z.enum(["product", "accessory"]).safeParse(itemType);
  const validId = uuidSchema.safeParse(itemId);
  if (!validType.success || !validId.success) {
    throw new Error("Invalid inventory item type or ID.");
  }

  const limit = clampLimit(
    options?.limit,
    DEFAULT_MOVEMENTS_LIMIT,
    MAX_MOVEMENTS_LIMIT
  );
  const offset =
    typeof options?.offset === "number" &&
    Number.isFinite(options.offset) &&
    options.offset >= 0
      ? Math.trunc(options.offset)
      : 0;

  if (!clientOverride && !isSupabaseConfigured()) {
    return {
      schemaPending: true,
      schemaMessage:
        "Supabase environment variables are not configured in this runtime.",
      movements: [],
      limit,
      offset,
    };
  }

  const supabase = clientOverride ?? (await createClient());

  const { data, error } = await supabase
    .from("inventory_movements")
    .select(
      "id, item_type, item_id, movement_type, quantity_delta, previous_quantity, new_quantity, reason, reference_type, reference_id, actor_id, actor_name_snapshot, actor_email_snapshot, created_at"
    )
    .eq("item_type", validType.data)
    .eq("item_id", validId.data)
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (error) {
    if (isInventorySchemaPendingError(error.message)) {
      return {
        schemaPending: true,
        schemaMessage:
          "Inventory movement history (M15) is pending migration approval.",
        movements: [],
        limit,
        offset,
      };
    }
    throw new Error(formatInventoryDbError(error.message, error.code));
  }

  return {
    schemaPending: false,
    movements: ((data ?? []) as RawInventoryMovementRow[]).map((m) =>
      mapMovementRow(m)
    ),
    limit,
    offset,
  };
}

// ─── Testable Action Core Executors (Called by src/app/actions/inventory.ts) ─

export interface InventoryActionActor {
  id: string;
  email: string;
  fullName: string | null;
  department: string | null;
}

export interface SupplementaryActivityInput {
  userId: string;
  action: string;
  entityType: string;
  entityId?: string;
  entityName: string;
  actorName?: string | null;
  actorEmail?: string | null;
  department?: string | null;
  metadata?: Record<string, unknown>;
}

export interface InventoryActionDeps {
  requireInventoryWrite: () => Promise<InventoryActionActor>;
  requireInventoryManage: () => Promise<InventoryActionActor>;
  getClient: () => Promise<ServerSupabaseClient>;
  writeSupplementaryActivity: (
    supabase: ServerSupabaseClient,
    input: SupplementaryActivityInput
  ) => Promise<{ ok: boolean }>;
  revalidate: (productSlug?: string | null, productId?: string | null) => void;
}

export async function writeSupplementaryInventoryActivity(
  supabase: ServerSupabaseClient,
  input: SupplementaryActivityInput
): Promise<{ ok: boolean }> {
  try {
    const basePayload = {
      user_id: input.userId,
      section: "products" as const,
      action: input.action,
      entity_type: input.entityType,
      entity_id: input.entityId ?? null,
      entity_name: (input.entityName || "Inventory Item").slice(0, 200),
    };

    const extendedRes = await supabase.from("activity_logs").insert({
      ...basePayload,
      actor_name_snapshot: input.actorName ?? null,
      actor_email_snapshot: input.actorEmail ?? null,
      department: input.department ?? null,
      outcome: "success",
      metadata: input.metadata ?? {},
    });

    if (!extendedRes.error) {
      return { ok: true };
    }

    if (
      /actor_name_snapshot|outcome|department|schema cache|column/i.test(
        extendedRes.error.message
      )
    ) {
      const fallbackRes = await supabase
        .from("activity_logs")
        .insert(basePayload);
      return { ok: !fallbackRes.error };
    }

    return { ok: false };
  } catch {
    return { ok: false };
  }
}

async function lookupCatalogItemMeta(
  supabase: ServerSupabaseClient,
  itemType: InventoryItemType,
  itemId: string
): Promise<{ name: string; slug: string | null }> {
  if (itemType === "product") {
    const { data } = await supabase
      .from("products")
      .select("name, slug")
      .eq("id", itemId)
      .maybeSingle();
    return { name: data?.name ?? "Product", slug: data?.slug ?? null };
  }
  const { data } = await supabase
    .from("accessories")
    .select("name")
    .eq("id", itemId)
    .maybeSingle();
  return { name: data?.name ?? "Accessory", slug: null };
}

export async function executeRecordInitialStockCount(
  rawInput: unknown,
  deps: InventoryActionDeps
): Promise<InventoryActionResult<InventoryMovementRecord>> {
  let actor: InventoryActionActor;
  try {
    actor = await deps.requireInventoryWrite();
  } catch (err: unknown) {
    return {
      error:
        err instanceof Error
          ? err.message
          : "Forbidden: inventory.update or inventory.manage permission required.",
    };
  }

  const parsed = initialStockCountInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid stock count details.",
    };
  }

  const { itemType, itemId, countedQuantity, reason, referenceId } = parsed.data;
  const supabase = await deps.getClient();

  const { data, error } = await supabase.rpc("apply_inventory_movement", {
    p_item_type: itemType,
    p_item_id: itemId,
    p_movement_type: "initial_stock_count",
    p_quantity: countedQuantity,
    p_reason: reason,
    p_reference_type: "stock_count",
    p_reference_id: referenceId,
  });

  if (error) {
    return {
      error: formatInventoryDbError(error.message, error.code),
      schemaPending: isInventorySchemaPendingError(error.message),
    };
  }

  const movementRow = (Array.isArray(data) ? data[0] : data) as
    | RawInventoryMovementRow
    | null;
  if (!movementRow?.id) {
    return { error: "Inventory movement did not return a confirmation record." };
  }

  const meta = await lookupCatalogItemMeta(supabase, itemType, itemId);
  const movement = mapMovementRow(movementRow);
  movement.itemName = meta.name;

  const logRes = await deps.writeSupplementaryActivity(supabase, {
    userId: actor.id,
    action: `recorded initial physical stock count (${countedQuantity})`,
    entityType: itemType,
    entityId: itemId,
    entityName: meta.name,
    actorName: actor.fullName,
    actorEmail: actor.email,
    department: actor.department,
    metadata: {
      movement_id: movement.id,
      movement_type: "initial_stock_count",
      previous_quantity: null,
      new_quantity: movement.newQuantity,
      reference_id: referenceId,
    },
  });

  deps.revalidate(meta.slug, itemType === "product" ? itemId : null);

  return {
    success: true,
    movementId: movement.id,
    data: movement,
    ...(!logRes.ok
      ? {
          activityLogWarning: `Physical stock count completed and recorded in the inventory ledger (Movement ID: ${movement.id}), but supplementary activity logging failed. Do not retry this stock count.`,
        }
      : {}),
  };
}

export async function executeAdjustInventoryStock(
  rawInput: unknown,
  deps: InventoryActionDeps
): Promise<InventoryActionResult<InventoryMovementRecord>> {
  let actor: InventoryActionActor;
  try {
    actor = await deps.requireInventoryWrite();
  } catch (err: unknown) {
    return {
      error:
        err instanceof Error
          ? err.message
          : "Forbidden: inventory.update or inventory.manage permission required.",
    };
  }

  const parsed = adjustInventoryStockInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      error:
        parsed.error.issues[0]?.message ?? "Invalid stock adjustment details.",
    };
  }

  const {
    itemType,
    itemId,
    movementType,
    quantity,
    reason,
    referenceType,
    referenceId,
  } = parsed.data;
  const supabase = await deps.getClient();

  const { data, error } = await supabase.rpc("apply_inventory_movement", {
    p_item_type: itemType,
    p_item_id: itemId,
    p_movement_type: movementType,
    p_quantity: quantity,
    p_reason: reason,
    p_reference_type: referenceType ?? "manual",
    p_reference_id: referenceId,
  });

  if (error) {
    return {
      error: formatInventoryDbError(error.message, error.code),
      schemaPending: isInventorySchemaPendingError(error.message),
    };
  }

  const movementRow = (Array.isArray(data) ? data[0] : data) as
    | RawInventoryMovementRow
    | null;
  if (!movementRow?.id) {
    return { error: "Inventory movement did not return a confirmation record." };
  }

  const meta = await lookupCatalogItemMeta(supabase, itemType, itemId);
  const movement = mapMovementRow(movementRow);
  movement.itemName = meta.name;

  const signedDelta =
    movement.quantityDelta >= 0
      ? `+${movement.quantityDelta}`
      : `${movement.quantityDelta}`;

  const logRes = await deps.writeSupplementaryActivity(supabase, {
    userId: actor.id,
    action: `inventory ${movementType.replace(/_/g, " ")} (${signedDelta}, now ${movement.newQuantity})`,
    entityType: itemType,
    entityId: itemId,
    entityName: meta.name,
    actorName: actor.fullName,
    actorEmail: actor.email,
    department: actor.department,
    metadata: {
      movement_id: movement.id,
      movement_type: movementType,
      quantity_delta: movement.quantityDelta,
      previous_quantity: movement.previousQuantity,
      new_quantity: movement.newQuantity,
      reference_type: referenceType ?? "manual",
      reference_id: referenceId,
    },
  });

  deps.revalidate(meta.slug, itemType === "product" ? itemId : null);

  return {
    success: true,
    movementId: movement.id,
    data: movement,
    ...(!logRes.ok
      ? {
          activityLogWarning: `Inventory movement completed and recorded in the ledger (Movement ID: ${movement.id}), but supplementary activity logging failed. Do not retry this stock movement.`,
        }
      : {}),
  };
}

export async function executeUpdateItemLowStockThreshold(
  rawInput: unknown,
  deps: InventoryActionDeps
): Promise<
  InventoryActionResult<{
    itemType: InventoryItemType;
    itemId: string;
    lowStockThreshold: number;
  }>
> {
  let actor: InventoryActionActor;
  try {
    actor = await deps.requireInventoryManage();
  } catch (err: unknown) {
    return {
      error:
        err instanceof Error
          ? err.message
          : "Forbidden: inventory.manage permission required.",
    };
  }

  const parsed = updateItemThresholdInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid threshold value.",
    };
  }

  const { itemType, itemId, lowStockThreshold } = parsed.data;
  const supabase = await deps.getClient();

  const { data, error } = await supabase.rpc(
    "update_inventory_low_stock_threshold",
    {
      p_item_type: itemType,
      p_item_id: itemId,
      p_low_stock_threshold: lowStockThreshold,
    }
  );

  if (error) {
    return {
      error: formatInventoryDbError(error.message, error.code),
      schemaPending: isInventorySchemaPendingError(error.message),
    };
  }

  const updatedRow = (Array.isArray(data) ? data[0] : data) as
    | RawInventoryItemRow
    | null;
  if (!updatedRow) {
    return { error: "Threshold update did not return an updated inventory record." };
  }

  const meta = await lookupCatalogItemMeta(supabase, itemType, itemId);

  const logRes = await deps.writeSupplementaryActivity(supabase, {
    userId: actor.id,
    action: `updated low-stock threshold to ${lowStockThreshold}`,
    entityType: itemType,
    entityId: itemId,
    entityName: meta.name,
    actorName: actor.fullName,
    actorEmail: actor.email,
    department: actor.department,
    metadata: {
      low_stock_threshold: lowStockThreshold,
    },
  });

  deps.revalidate(meta.slug, itemType === "product" ? itemId : null);

  return {
    success: true,
    data: {
      itemType,
      itemId,
      lowStockThreshold: updatedRow.low_stock_threshold,
    },
    ...(!logRes.ok
      ? {
          activityLogWarning:
            "Low-stock threshold was updated, but supplementary activity logging failed.",
        }
      : {}),
  };
}

export async function executeUpdateGlobalInventorySettings(
  rawInput: unknown,
  deps: InventoryActionDeps
): Promise<InventoryActionResult<InventorySettingsRecord>> {
  let actor: InventoryActionActor;
  try {
    actor = await deps.requireInventoryManage();
  } catch (err: unknown) {
    return {
      error:
        err instanceof Error
          ? err.message
          : "Forbidden: inventory.manage permission required.",
    };
  }

  const parsed = updateGlobalInventorySettingsInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      error:
        parsed.error.issues[0]?.message ?? "Invalid inventory settings value.",
    };
  }

  const supabase = await deps.getClient();

  // Verified in M15 (L110-L157):
  // - REVOKE ALL + GRANT UPDATE (default_low_stock_threshold, reservation_window_minutes) TO authenticated
  // - RLS inventory_settings_staff_update requires is_active_staff + (is_super_admin OR inventory.manage)
  // - BEFORE UPDATE trigger inventory_settings_audit_fields stamps updated_by := auth.uid() & updated_at := now()
  const updatePayload: {
    default_low_stock_threshold: number;
    reservation_window_minutes?: number;
  } = {
    default_low_stock_threshold: parsed.data.defaultLowStockThreshold,
  };
  if (parsed.data.reservationWindowMinutes !== undefined) {
    updatePayload.reservation_window_minutes =
      parsed.data.reservationWindowMinutes;
  }

  const { data, error } = await supabase
    .from("inventory_settings")
    .update(updatePayload)
    .eq("id", "default")
    .select(
      "id, default_low_stock_threshold, reservation_window_minutes, updated_by, updated_at"
    )
    .single();

  if (error) {
    return {
      error: formatInventoryDbError(error.message, error.code),
      schemaPending: isInventorySchemaPendingError(error.message),
    };
  }

  const row = data as RawInventorySettingsRow;
  const settings: InventorySettingsRecord = {
    id: row.id,
    defaultLowStockThreshold: row.default_low_stock_threshold,
    reservationWindowMinutes: row.reservation_window_minutes,
    updatedBy: row.updated_by,
    updatedAt: row.updated_at,
  };

  const logRes = await deps.writeSupplementaryActivity(supabase, {
    userId: actor.id,
    action: `updated global default low-stock threshold to ${settings.defaultLowStockThreshold}`,
    entityType: "inventory_settings",
    entityId: "default",
    entityName: "Global Inventory Settings",
    actorName: actor.fullName,
    actorEmail: actor.email,
    department: actor.department,
    metadata: {
      default_low_stock_threshold: settings.defaultLowStockThreshold,
      reservation_window_minutes: settings.reservationWindowMinutes,
    },
  });

  deps.revalidate(null, null);

  return {
    success: true,
    data: settings,
    ...(!logRes.ok
      ? {
          activityLogWarning:
            "Global inventory settings were updated, but supplementary activity logging failed.",
        }
      : {}),
  };
}
