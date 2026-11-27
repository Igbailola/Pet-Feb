-- Pet-Feb: M15 — Staff-Only Inventory Foundation (`inventory_items`), Append-Only Movement Ledger,
-- Public Availability Synchronisation, and Hardened RBAC/Privilege Guards.
--
-- Strictly additive & idempotent local migration following M1–M14.
-- Remediates all five Phase 2B.1 security findings (V1–V5):
--   V1: Moves private inventory fields (stock_quantity, low_stock_threshold, stock_is_verified,
--       stock_verified_at, stock_verified_by) to staff-only public.inventory_items so neither
--       anon nor signed-in ordinary customers can read them via PostgREST.
--   V2: Revokes direct INSERT/UPDATE/DELETE on public.inventory_items from authenticated so
--       100% of quantity changes flow atomically through apply_inventory_movement() and 100%
--       of threshold changes flow through update_inventory_low_stock_threshold().
--   V3: Uses zero custom session GUC bypasses. Column guards rely strictly on unspoofable
--       PostgreSQL execution role (current_user) and explicit RBAC checks.
--   V4: Hardens service-role detection in apply_inventory_movement() using both execution role
--       (current_setting('role', true)) and JWT role claim rather than auth.uid() IS NULL alone.
--   V5: Adds explicit GRANT ALL TO service_role on all new inventory tables and enforces
--       inventory_settings.updated_by server-side via trigger (removed from client UPDATE grant).
--
-- CRITICAL LEGACY STOCK RULE:
--   Existing products and accessories are NEVER assigned arbitrary or guessed numeric quantities.
--   They start with stock_is_verified = false and stock_quantity = NULL while preserving their
--   existing in_stock availability flag until an authorised physical stock count is recorded.
--   Payment-backed and dispatch deductions are hard-blocked against unverified legacy rows.

-- ============================================================
-- 0. Pre-Flight Dependency Guard
-- ============================================================
do $$
begin
  if to_regclass('public.products') is null
     or to_regclass('public.accessories') is null
     or to_regclass('public.profiles') is null
     or to_regclass('public.staff_roles') is null
     or to_regclass('public.staff_permissions') is null
     or to_regclass('public.activity_logs') is null then
    raise exception 'M15 dependency error: M1–M14 tables must exist before applying M15.';
  end if;
end $$;

-- ============================================================
-- 1. Public-Safe Stock Status Columns on public.products & public.accessories
-- ============================================================
-- ONLY public-safe availability columns live on public.products and public.accessories:
--   - in_stock (boolean, backward-compatible)
--   - stock_status ('in_stock' | 'few_left' | 'out_of_stock')
-- Private numeric quantities, thresholds, and verification metadata live strictly in
-- staff-only public.inventory_items.
alter table public.products
  add column if not exists stock_status text not null default 'in_stock';

alter table public.accessories
  add column if not exists in_stock boolean not null default true,
  add column if not exists stock_status text not null default 'in_stock';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'products_stock_status_valid'
  ) then
    alter table public.products
      add constraint products_stock_status_valid
      check (stock_status in ('in_stock', 'few_left', 'out_of_stock'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'accessories_stock_status_valid'
  ) then
    alter table public.accessories
      add constraint accessories_stock_status_valid
      check (stock_status in ('in_stock', 'few_left', 'out_of_stock'));
  end if;
end $$;

create index if not exists products_stock_status_idx on public.products (stock_status);
create index if not exists accessories_in_stock_idx on public.accessories (in_stock);
create index if not exists accessories_stock_status_idx on public.accessories (stock_status);

-- ============================================================
-- 2. Global Inventory Settings (Configurable Default Threshold)
-- ============================================================
create table if not exists public.inventory_settings (
  id                          text primary key default 'default' check (id = 'default'),
  default_low_stock_threshold integer not null default 3 check (default_low_stock_threshold >= 0),
  reservation_window_minutes  integer not null default 15 check (reservation_window_minutes between 10 and 15),
  updated_by                  uuid references public.profiles (id) on delete set null,
  updated_at                  timestamptz not null default now()
);

create or replace function public.set_inventory_settings_audit_fields()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  if auth.uid() is not null then
    new.updated_by := auth.uid();
  end if;
  return new;
end;
$$;

drop trigger if exists inventory_settings_updated_at on public.inventory_settings;
drop trigger if exists inventory_settings_audit_fields on public.inventory_settings;
create trigger inventory_settings_audit_fields
  before update on public.inventory_settings
  for each row execute function public.set_inventory_settings_audit_fields();

insert into public.inventory_settings (id, default_low_stock_threshold, reservation_window_minutes)
values ('default', 3, 15)
on conflict (id) do nothing;

alter table public.inventory_settings enable row level security;

revoke all on table public.inventory_settings from public, anon, authenticated;
grant all on table public.inventory_settings to service_role;
grant select on table public.inventory_settings to authenticated;
-- V5: updated_by is intentionally excluded from client UPDATE grants; enforced by trigger.
grant update (default_low_stock_threshold, reservation_window_minutes) on table public.inventory_settings to authenticated;

drop policy if exists inventory_settings_staff_select on public.inventory_settings;
create policy inventory_settings_staff_select on public.inventory_settings
  for select to authenticated
  using (
    public.is_active_staff(auth.uid())
    and (
      public.is_super_admin(auth.uid())
      or public.has_permission('inventory.view')
      or public.has_permission('inventory.update')
      or public.has_permission('inventory.manage')
    )
  );

drop policy if exists inventory_settings_staff_update on public.inventory_settings;
create policy inventory_settings_staff_update on public.inventory_settings
  for update to authenticated
  using (
    public.is_active_staff(auth.uid())
    and (
      public.is_super_admin(auth.uid())
      or public.has_permission('inventory.manage')
    )
  )
  with check (
    public.is_active_staff(auth.uid())
    and (
      public.is_super_admin(auth.uid())
      or public.has_permission('inventory.manage')
    )
  );

-- ============================================================
-- 3. Staff-Only Inventory Table: public.inventory_items (V1 & V2)
-- ============================================================
create table if not exists public.inventory_items (
  id                  uuid primary key default gen_random_uuid(),
  item_type           text not null check (item_type in ('product', 'accessory')),
  product_id          uuid references public.products (id) on delete cascade,
  accessory_id        uuid references public.accessories (id) on delete cascade,
  item_id             uuid not null,
  stock_quantity      integer check (stock_quantity is null or stock_quantity >= 0),
  low_stock_threshold integer not null default 3 check (low_stock_threshold >= 0),
  stock_is_verified   boolean not null default false,
  stock_verified_at   timestamptz,
  stock_verified_by   uuid references public.profiles (id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  updated_by          uuid references public.profiles (id) on delete set null,
  constraint inventory_items_unique_item unique (item_type, item_id),
  constraint inventory_items_fk_match check (
    (item_type = 'product' and product_id is not null and accessory_id is null and item_id = product_id)
    or (item_type = 'accessory' and accessory_id is not null and product_id is null and item_id = accessory_id)
  ),
  constraint inventory_items_verification_state_valid check (
    (stock_is_verified = false and stock_quantity is null)
    or (stock_is_verified = true and stock_quantity is not null and stock_quantity >= 0)
  )
);

create index if not exists inventory_items_verified_qty_idx
  on public.inventory_items (item_type, stock_is_verified, stock_quantity);
create index if not exists inventory_items_product_idx
  on public.inventory_items (product_id) where product_id is not null;
create index if not exists inventory_items_accessory_idx
  on public.inventory_items (accessory_id) where accessory_id is not null;

drop trigger if exists inventory_items_updated_at on public.inventory_items;
create trigger inventory_items_updated_at
  before update on public.inventory_items
  for each row execute function public.set_updated_at();

alter table public.inventory_items enable row level security;

-- V1 & V2: anon has zero privileges; authenticated has SELECT only (gated by active staff RLS).
-- All quantity mutations must go through apply_inventory_movement(); threshold changes through
-- update_inventory_low_stock_threshold().
revoke all on table public.inventory_items from public, anon, authenticated;
grant all on table public.inventory_items to service_role;
grant select on table public.inventory_items to authenticated;

drop policy if exists inventory_items_staff_select on public.inventory_items;
create policy inventory_items_staff_select on public.inventory_items
  for select to authenticated
  using (
    public.is_active_staff(auth.uid())
    and (
      public.is_super_admin(auth.uid())
      or public.has_permission('inventory.view')
      or public.has_permission('inventory.update')
      or public.has_permission('inventory.manage')
    )
  );

-- Seed unverified legacy inventory rows for existing products and accessories without inventing quantities
insert into public.inventory_items (item_type, product_id, item_id, low_stock_threshold, stock_is_verified)
select 'product', p.id, p.id, 3, false
from public.products p
on conflict (item_type, item_id) do nothing;

insert into public.inventory_items (item_type, accessory_id, item_id, low_stock_threshold, stock_is_verified)
select 'accessory', a.id, a.id, 3, false
from public.accessories a
on conflict (item_type, item_id) do nothing;

-- Sync public stock_status on legacy unverified rows from their preserved in_stock flag
update public.products p
set stock_status = case when p.in_stock then 'in_stock' else 'out_of_stock' end
where exists (
  select 1 from public.inventory_items ii
  where ii.item_type = 'product' and ii.item_id = p.id and ii.stock_is_verified = false
);

update public.accessories a
set stock_status = case when a.in_stock then 'in_stock' else 'out_of_stock' end
where exists (
  select 1 from public.inventory_items ii
  where ii.item_type = 'accessory' and ii.item_id = a.id and ii.stock_is_verified = false
);

-- ============================================================
-- 4. Automatic Inventory Item Provisioning & Public Status Sync Triggers
-- ============================================================
create or replace function public.ensure_inventory_item_for_catalog_row()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_default_threshold integer;
begin
  select default_low_stock_threshold
  into v_default_threshold
  from public.inventory_settings
  where id = 'default';

  v_default_threshold := coalesce(v_default_threshold, 3);

  if tg_table_name = 'products' then
    insert into public.inventory_items (item_type, product_id, item_id, low_stock_threshold, stock_is_verified)
    values ('product', new.id, new.id, v_default_threshold, false)
    on conflict (item_type, item_id) do nothing;
  elsif tg_table_name = 'accessories' then
    insert into public.inventory_items (item_type, accessory_id, item_id, low_stock_threshold, stock_is_verified)
    values ('accessory', new.id, new.id, v_default_threshold, false)
    on conflict (item_type, item_id) do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists products_ensure_inventory_item on public.products;
create trigger products_ensure_inventory_item
  after insert on public.products
  for each row execute function public.ensure_inventory_item_for_catalog_row();

drop trigger if exists accessories_ensure_inventory_item on public.accessories;
create trigger accessories_ensure_inventory_item
  after insert on public.accessories
  for each row execute function public.ensure_inventory_item_for_catalog_row();

-- Sync public.products / public.accessories in_stock & stock_status whenever verified inventory changes
create or replace function public.sync_catalog_stock_from_inventory_item()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_in_stock boolean;
  v_status   text;
begin
  if new.stock_is_verified then
    v_in_stock := (coalesce(new.stock_quantity, 0) > 0);
    if new.stock_quantity <= 0 then
      v_status := 'out_of_stock';
    elsif new.stock_quantity <= new.low_stock_threshold then
      v_status := 'few_left';
    else
      v_status := 'in_stock';
    end if;

    if new.item_type = 'product' then
      update public.products
      set in_stock = v_in_stock,
          stock_status = v_status
      where id = new.item_id
        and (in_stock is distinct from v_in_stock or stock_status is distinct from v_status);
    elsif new.item_type = 'accessory' then
      update public.accessories
      set in_stock = v_in_stock,
          stock_status = v_status
      where id = new.item_id
        and (in_stock is distinct from v_in_stock or stock_status is distinct from v_status);
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists inventory_items_sync_catalog_status on public.inventory_items;
create trigger inventory_items_sync_catalog_status
  after insert or update of stock_quantity, low_stock_threshold, stock_is_verified on public.inventory_items
  for each row execute function public.sync_catalog_stock_from_inventory_item();

-- Keep stock_status consistent on legacy unverified catalog rows and prevent client spoofing of stock_status
create or replace function public.sync_legacy_catalog_stock_status()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_is_internal boolean := (current_user in ('service_role', 'postgres', 'supabase_admin'));
begin
  -- Internal SECURITY DEFINER sync trigger writes exact verified status
  if v_is_internal and pg_trigger_depth() > 1 then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.in_stock := coalesce(new.in_stock, true);
    new.stock_status := case when new.in_stock then 'in_stock' else 'out_of_stock' end;
    return new;
  end if;

  -- On client UPDATE of legacy unverified rows, derive stock_status strictly from in_stock
  if new.in_stock is distinct from old.in_stock then
    new.stock_status := case when new.in_stock then 'in_stock' else 'out_of_stock' end;
  elsif new.stock_status is distinct from old.stock_status and not v_is_internal then
    new.stock_status := old.stock_status;
  end if;

  return new;
end;
$$;

drop trigger if exists products_sync_inventory_status on public.products;
create trigger products_sync_inventory_status
  before insert or update on public.products
  for each row execute function public.sync_legacy_catalog_stock_status();

drop trigger if exists accessories_sync_inventory_status on public.accessories;
create trigger accessories_sync_inventory_status
  before insert or update on public.accessories
  for each row execute function public.sync_legacy_catalog_stock_status();

-- ============================================================
-- 5. Append-Only Inventory Movement Ledger
-- ============================================================
create table if not exists public.inventory_movements (
  id                   uuid primary key default gen_random_uuid(),
  item_type            text not null check (item_type in ('product', 'accessory')),
  item_id              uuid not null,
  movement_type        text not null check (
    movement_type in (
      'initial_stock_count',
      'manual_adjustment',
      'restock',
      'order_payment_deduction',
      'buy_small_dispatch_deduction',
      'authorized_reversal'
    )
  ),
  quantity_delta       integer not null,
  previous_quantity    integer,
  new_quantity         integer not null check (new_quantity >= 0),
  reason               text not null check (char_length(trim(reason)) >= 3),
  reference_type       text,
  reference_id         text,
  actor_id             uuid references public.profiles (id) on delete set null,
  actor_name_snapshot  text,
  actor_email_snapshot text,
  created_at           timestamptz not null default now(),
  constraint inventory_movements_quantity_math_valid check (
    (
      movement_type = 'initial_stock_count'
      and previous_quantity is null
      and quantity_delta = new_quantity
    )
    or (
      previous_quantity is not null
      and previous_quantity >= 0
      and (previous_quantity + quantity_delta) = new_quantity
    )
  )
);

create index if not exists inventory_movements_item_idx
  on public.inventory_movements (item_type, item_id, created_at desc);

create index if not exists inventory_movements_type_idx
  on public.inventory_movements (movement_type, created_at desc);

create index if not exists inventory_movements_reference_idx
  on public.inventory_movements (reference_type, reference_id)
  where reference_id is not null;

-- Idempotency guard for future verified order payment and Buy Small dispatch deductions
create unique index if not exists inventory_movements_deduction_idempotency_idx
  on public.inventory_movements (reference_type, reference_id, item_type, item_id, movement_type)
  where movement_type in ('order_payment_deduction', 'buy_small_dispatch_deduction')
    and reference_type is not null
    and reference_id is not null;

create or replace function public.populate_inventory_movement_actor_snapshot()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_name text;
  v_email text;
begin
  if new.actor_id is not null and (new.actor_name_snapshot is null or new.actor_email_snapshot is null) then
    select pr.full_name, pr.email
    into v_name, v_email
    from public.profiles pr
    where pr.id = new.actor_id;

    new.actor_name_snapshot := coalesce(new.actor_name_snapshot, nullif(trim(coalesce(v_name, '')), ''), v_email);
    new.actor_email_snapshot := coalesce(new.actor_email_snapshot, v_email);
  end if;
  return new;
end;
$$;

drop trigger if exists inventory_movements_actor_snapshot on public.inventory_movements;
create trigger inventory_movements_actor_snapshot
  before insert on public.inventory_movements
  for each row execute function public.populate_inventory_movement_actor_snapshot();

create or replace function public.prevent_inventory_movement_mutation()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  raise exception 'inventory_movements is append-only; historical movement records cannot be updated or deleted.';
end;
$$;

drop trigger if exists inventory_movements_no_mutation on public.inventory_movements;
create trigger inventory_movements_no_mutation
  before update or delete on public.inventory_movements
  for each row execute function public.prevent_inventory_movement_mutation();

alter table public.inventory_movements enable row level security;

revoke all on table public.inventory_movements from public, anon, authenticated;
grant all on table public.inventory_movements to service_role;
grant select on table public.inventory_movements to authenticated;

drop policy if exists inventory_movements_staff_select on public.inventory_movements;
create policy inventory_movements_staff_select on public.inventory_movements
  for select to authenticated
  using (
    public.is_active_staff(auth.uid())
    and (
      public.is_super_admin(auth.uid())
      or public.has_permission('inventory.view')
      or public.has_permission('inventory.update')
      or public.has_permission('inventory.manage')
    )
  );

-- ============================================================
-- 6. Controlled Atomic Inventory RPCs (V2, V3, V4 Hardened)
-- ============================================================
create or replace function public.apply_inventory_movement(
  p_item_type      text,
  p_item_id        uuid,
  p_movement_type  text,
  p_quantity       integer,
  p_reason         text,
  p_reference_type text default null,
  p_reference_id   text default null
)
returns public.inventory_movements
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor          uuid := auth.uid();
  v_exec_role      text := coalesce(nullif(current_setting('role', true), ''), 'none');
  v_jwt_role       text := nullif(current_setting('request.jwt.claim.role', true), '');
  v_is_service     boolean;
  v_prev_qty       integer;
  v_is_verified    boolean;
  v_delta          integer;
  v_new_qty        integer;
  v_movement       public.inventory_movements;
begin
  -- V4: Never infer service_role from auth.uid() IS NULL alone.
  -- Require BOTH absence of user sub AND trusted execution role + compatible JWT role claim.
  v_is_service := (
    v_actor is null
    and v_exec_role in ('service_role', 'postgres', 'supabase_admin', 'none')
    and (v_jwt_role is null or v_jwt_role = 'service_role')
  );

  if not v_is_service then
    if v_actor is null or v_exec_role <> 'authenticated' then
      raise exception 'Forbidden: valid authenticated staff identity required.';
    end if;

    if not public.is_active_staff(v_actor) then
      raise exception 'Forbidden: active staff authentication required.';
    end if;

    if p_movement_type in ('order_payment_deduction', 'buy_small_dispatch_deduction') then
      raise exception 'Forbidden: % can only be executed by verified server-side payment/dispatch workflows.', p_movement_type;
    end if;

    if not (
      public.is_super_admin(v_actor)
      or public.has_permission('inventory.update')
      or public.has_permission('inventory.manage')
    ) then
      raise exception 'Forbidden: updating inventory quantities requires inventory.update or inventory.manage permission.';
    end if;
  end if;

  if p_item_type not in ('product', 'accessory') then
    raise exception 'Invalid item_type: %. Expected product or accessory.', coalesce(p_item_type, '<null>');
  end if;

  if p_movement_type not in (
    'initial_stock_count',
    'manual_adjustment',
    'restock',
    'order_payment_deduction',
    'buy_small_dispatch_deduction',
    'authorized_reversal'
  ) then
    raise exception 'Invalid movement_type: %.', coalesce(p_movement_type, '<null>');
  end if;

  if p_quantity is null then
    raise exception 'p_quantity is required.';
  end if;

  if p_reason is null or char_length(trim(p_reason)) < 3 then
    raise exception 'A movement reason of at least 3 characters is required.';
  end if;

  -- Lock target inventory_items row to serialize concurrent updates
  select stock_quantity, stock_is_verified
  into v_prev_qty, v_is_verified
  from public.inventory_items
  where item_type = p_item_type
    and item_id = p_item_id
  for update;

  if not found then
    raise exception 'Inventory item not found: % (%).', p_item_type, p_item_id;
  end if;

  if p_movement_type = 'initial_stock_count' then
    if p_quantity < 0 then
      raise exception 'Initial physical stock count cannot be negative.';
    end if;
    if v_is_verified then
      raise exception 'Item already has verified physical stock; use manual_adjustment or restock instead of initial_stock_count.';
    end if;
    v_prev_qty := null;
    v_delta := p_quantity;
    v_new_qty := p_quantity;

  elsif p_movement_type in ('order_payment_deduction', 'buy_small_dispatch_deduction') then
    if not v_is_verified or v_prev_qty is null then
      raise exception 'Cannot deduct stock for unverified legacy inventory item % (%): complete physical stock count first.', p_item_type, p_item_id;
    end if;
    if p_quantity <= 0 then
      raise exception 'Deduction quantity must be a positive integer.';
    end if;
    v_delta := -p_quantity;
    v_new_qty := v_prev_qty + v_delta;
    if v_new_qty < 0 then
      raise exception 'Insufficient stock for % (%): available %, requested %.', p_item_type, p_item_id, v_prev_qty, p_quantity;
    end if;

  elsif p_movement_type in ('restock', 'authorized_reversal') then
    if not v_is_verified or v_prev_qty is null then
      raise exception 'Cannot record % for unverified legacy inventory item % (%): complete initial_stock_count first.', p_movement_type, p_item_type, p_item_id;
    end if;
    if p_quantity <= 0 then
      raise exception '% quantity must be a positive integer.', p_movement_type;
    end if;
    v_delta := p_quantity;
    v_new_qty := v_prev_qty + v_delta;

  else
    if not v_is_verified or v_prev_qty is null then
      raise exception 'Cannot record manual_adjustment for unverified legacy inventory item % (%): complete initial_stock_count first.', p_item_type, p_item_id;
    end if;
    if p_quantity = 0 then
      raise exception 'Manual stock adjustment delta cannot be zero.';
    end if;
    v_delta := p_quantity;
    v_new_qty := v_prev_qty + v_delta;
    if v_new_qty < 0 then
      raise exception 'Inventory cannot become negative: current %, delta %.', v_prev_qty, v_delta;
    end if;
  end if;

  -- Atomic update on staff-only inventory_items (triggers public stock_status sync)
  update public.inventory_items
  set stock_is_verified = true,
      stock_quantity = v_new_qty,
      stock_verified_at = coalesce(stock_verified_at, now()),
      stock_verified_by = coalesce(stock_verified_by, v_actor),
      updated_by = v_actor
  where item_type = p_item_type
    and item_id = p_item_id;

  insert into public.inventory_movements (
    item_type,
    item_id,
    movement_type,
    quantity_delta,
    previous_quantity,
    new_quantity,
    reason,
    reference_type,
    reference_id,
    actor_id
  )
  values (
    p_item_type,
    p_item_id,
    p_movement_type,
    v_delta,
    v_prev_qty,
    v_new_qty,
    trim(p_reason),
    nullif(trim(coalesce(p_reference_type, '')), ''),
    nullif(trim(coalesce(p_reference_id, '')), ''),
    v_actor
  )
  returning * into v_movement;

  return v_movement;
end;
$$;

revoke all on function public.apply_inventory_movement(text, uuid, text, integer, text, text, text) from public, anon;
grant execute on function public.apply_inventory_movement(text, uuid, text, integer, text, text, text) to authenticated, service_role;

-- Dedicated RPC for configuring per-item low_stock_threshold (inventory.manage or Super Admin ONLY)
create or replace function public.update_inventory_low_stock_threshold(
  p_item_type           text,
  p_item_id             uuid,
  p_low_stock_threshold integer
)
returns public.inventory_items
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor      uuid := auth.uid();
  v_exec_role  text := coalesce(nullif(current_setting('role', true), ''), 'none');
  v_jwt_role   text := nullif(current_setting('request.jwt.claim.role', true), '');
  v_is_service boolean;
  v_updated    public.inventory_items;
begin
  v_is_service := (
    v_actor is null
    and v_exec_role in ('service_role', 'postgres', 'supabase_admin', 'none')
    and (v_jwt_role is null or v_jwt_role = 'service_role')
  );

  if not v_is_service then
    if v_actor is null or v_exec_role <> 'authenticated' then
      raise exception 'Forbidden: valid authenticated staff identity required.';
    end if;

    if not public.is_active_staff(v_actor) then
      raise exception 'Forbidden: active staff authentication required.';
    end if;

    if not (
      public.is_super_admin(v_actor)
      or public.has_permission('inventory.manage')
    ) then
      raise exception 'Forbidden: changing low_stock_threshold requires inventory.manage permission.';
    end if;
  end if;

  if p_item_type not in ('product', 'accessory') then
    raise exception 'Invalid item_type: %.', coalesce(p_item_type, '<null>');
  end if;

  if p_low_stock_threshold is null or p_low_stock_threshold < 0 then
    raise exception 'low_stock_threshold must be a non-negative integer.';
  end if;

  update public.inventory_items
  set low_stock_threshold = p_low_stock_threshold,
      updated_by = v_actor
  where item_type = p_item_type
    and item_id = p_item_id
  returning * into v_updated;

  if not found then
    raise exception 'Inventory item not found: % (%).', p_item_type, p_item_id;
  end if;

  return v_updated;
end;
$$;

revoke all on function public.update_inventory_low_stock_threshold(text, uuid, integer) from public, anon;
grant execute on function public.update_inventory_low_stock_threshold(text, uuid, integer) to authenticated, service_role;

-- ============================================================
-- 7. Database-Level Column Permission Guard Triggers (V3: Zero GUC Bypass)
-- ============================================================
-- SECURITY INVOKER so current_user accurately reflects the actual calling role (M12 standard).
create or replace function public.guard_products_column_permissions()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_catalog_changed   boolean;
  v_publish_changed   boolean;
  v_inventory_changed boolean;
  v_is_verified       boolean := false;
begin
  -- Unspoofable trusted internal context: service_role, Postgres superuser, or SECURITY DEFINER sync trigger
  if current_user in ('service_role', 'postgres', 'supabase_admin') then
    return new;
  end if;

  if auth.uid() is null or not public.is_active_staff(auth.uid()) then
    raise exception 'Forbidden: active staff authentication required to update products.';
  end if;

  if public.is_super_admin(auth.uid()) then
    return new;
  end if;

  v_catalog_changed :=
    new.slug is distinct from old.slug
    or new.name is distinct from old.name
    or new.description is distinct from old.description
    or new.price is distinct from old.price
    or new.category is distinct from old.category
    or new.specs is distinct from old.specs
    or new.compatibility_bundle_accessory_id is distinct from old.compatibility_bundle_accessory_id;

  v_publish_changed := new.status is distinct from old.status;

  v_inventory_changed :=
    new.in_stock is distinct from old.in_stock
    or new.stock_status is distinct from old.stock_status;

  if v_catalog_changed and not public.has_permission('products.edit') then
    raise exception 'Forbidden: modifying product details, specifications, or pricing requires products.edit permission.';
  end if;

  if v_publish_changed and not public.has_permission('products.publish') then
    raise exception 'Forbidden: changing product publication status requires products.publish permission.';
  end if;

  if v_inventory_changed then
    if not (public.has_permission('inventory.update') or public.has_permission('inventory.manage')) then
      raise exception 'Forbidden: modifying product availability requires inventory.update or inventory.manage permission.';
    end if;

    select coalesce(ii.stock_is_verified, false)
    into v_is_verified
    from public.inventory_items ii
    where ii.item_type = 'product' and ii.item_id = old.id;

    if v_is_verified then
      raise exception 'Forbidden: verified product stock availability is derived from inventory_items; use apply_inventory_movement().';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists products_guard_column_permissions on public.products;
create trigger products_guard_column_permissions
  before update on public.products
  for each row execute function public.guard_products_column_permissions();

create or replace function public.guard_accessories_column_permissions()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_catalog_changed   boolean;
  v_publish_changed   boolean;
  v_inventory_changed boolean;
  v_is_verified       boolean := false;
begin
  if current_user in ('service_role', 'postgres', 'supabase_admin') then
    return new;
  end if;

  if auth.uid() is null or not public.is_active_staff(auth.uid()) then
    raise exception 'Forbidden: active staff authentication required to update accessories.';
  end if;

  if public.is_super_admin(auth.uid()) then
    return new;
  end if;

  v_catalog_changed :=
    new.name is distinct from old.name
    or new.description is distinct from old.description
    or new.price is distinct from old.price
    or new.image_url is distinct from old.image_url;

  v_publish_changed := new.status is distinct from old.status;

  v_inventory_changed :=
    new.in_stock is distinct from old.in_stock
    or new.stock_status is distinct from old.stock_status;

  if v_catalog_changed and not public.has_permission('products.edit') then
    raise exception 'Forbidden: modifying accessory details or pricing requires products.edit permission.';
  end if;

  if v_publish_changed and not (
    public.has_permission('products.edit')
    or public.has_permission('products.publish')
  ) then
    raise exception 'Forbidden: changing accessory publication status requires products.edit or products.publish permission.';
  end if;

  if v_inventory_changed then
    if not (public.has_permission('inventory.update') or public.has_permission('inventory.manage')) then
      raise exception 'Forbidden: modifying accessory availability requires inventory.update or inventory.manage permission.';
    end if;

    select coalesce(ii.stock_is_verified, false)
    into v_is_verified
    from public.inventory_items ii
    where ii.item_type = 'accessory' and ii.item_id = old.id;

    if v_is_verified then
      raise exception 'Forbidden: verified accessory stock availability is derived from inventory_items; use apply_inventory_movement().';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists accessories_guard_column_permissions on public.accessories;
create trigger accessories_guard_column_permissions
  before update on public.accessories
  for each row execute function public.guard_accessories_column_permissions();

-- ============================================================
-- 8. Updated RLS Policies on public.products & public.accessories
-- ============================================================
drop policy if exists products_staff_select on public.products;
create policy products_staff_select on public.products for select to authenticated
  using (
    public.has_permission('products.view')
    or public.has_permission('inventory.view')
    or public.has_permission('inventory.update')
    or public.has_permission('inventory.manage')
  );

drop policy if exists products_staff_update on public.products;
create policy products_staff_update on public.products for update to authenticated
  using (
    public.has_permission('products.edit')
    or public.has_permission('products.publish')
    or public.has_permission('inventory.update')
    or public.has_permission('inventory.manage')
  )
  with check (
    public.has_permission('products.edit')
    or public.has_permission('products.publish')
    or public.has_permission('inventory.update')
    or public.has_permission('inventory.manage')
  );

drop policy if exists accessories_staff_select on public.accessories;
create policy accessories_staff_select on public.accessories for select to authenticated
  using (
    public.can_manage_product_catalog_resource('view')
    or public.has_permission('inventory.view')
    or public.has_permission('inventory.update')
    or public.has_permission('inventory.manage')
  );

drop policy if exists accessories_staff_update on public.accessories;
create policy accessories_staff_update on public.accessories for update to authenticated
  using (
    public.can_manage_product_catalog_resource('edit')
    or public.has_permission('inventory.update')
    or public.has_permission('inventory.manage')
  )
  with check (
    public.can_manage_product_catalog_resource('edit')
    or public.has_permission('inventory.update')
    or public.has_permission('inventory.manage')
  );

-- ============================================================
-- 9. Revoke Direct Client EXECUTE on All Trigger Functions
-- ============================================================
revoke all on function
  public.set_inventory_settings_audit_fields(),
  public.ensure_inventory_item_for_catalog_row(),
  public.sync_catalog_stock_from_inventory_item(),
  public.sync_legacy_catalog_stock_status(),
  public.populate_inventory_movement_actor_snapshot(),
  public.prevent_inventory_movement_mutation(),
  public.guard_products_column_permissions(),
  public.guard_accessories_column_permissions()
from public, anon, authenticated;
