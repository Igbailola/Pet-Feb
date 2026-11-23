-- Pet-Feb: Staff Management, Configurable Roles, Granular RBAC, Onboarding Invitations,
-- Account Status Enforcement, Activity Snapshots, and Verification Reviewer Attribution.
-- Strictly additive migration preserving existing tables, Banner Management, and KYC safeguards.

-- ─── 1. Extend profiles with Staff Lifecycle & Department Metadata ───────────

alter table public.profiles
  add column if not exists account_status text not null default 'active',
  add column if not exists department text,
  add column if not exists invited_at timestamptz,
  add column if not exists activated_at timestamptz,
  add column if not exists suspended_at timestamptz,
  add column if not exists deactivated_at timestamptz,
  add column if not exists status_reason text,
  add column if not exists last_login_at timestamptz,
  add column if not exists last_activity_at timestamptz,
  add column if not exists session_version integer not null default 1;

do $$ begin
  alter table public.profiles
    add constraint profiles_account_status_check check (
      account_status in (
        'pending_approval',
        'invited',
        'pending_activation',
        'active',
        'suspended',
        'deactivated'
      )
    );
exception when duplicate_object then null; end $$;

-- ─── 2. Configurable Role Templates & Role-Permission Assignments ────────────

create table if not exists public.staff_roles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null unique,
  description text,
  department text,
  is_system boolean not null default false,
  is_super_admin boolean not null default false,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists staff_roles_updated_at on public.staff_roles;
create trigger staff_roles_updated_at
  before update on public.staff_roles
  for each row execute function public.set_updated_at();

create table if not exists public.staff_role_permissions (
  role_id uuid not null references public.staff_roles(id) on delete cascade,
  permission text not null,
  granted_by uuid references public.profiles(id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (role_id, permission)
);

create table if not exists public.staff_user_roles (
  user_id uuid not null references public.profiles(id) on delete cascade,
  role_id uuid not null references public.staff_roles(id) on delete cascade,
  assigned_by uuid references public.profiles(id) on delete set null,
  assigned_at timestamptz not null default now(),
  primary key (user_id, role_id)
);

create index if not exists idx_staff_user_roles_role on public.staff_user_roles(role_id, user_id);

-- Expand staff_permissions constraint cleanly to support all granular permissions
alter table public.staff_permissions
  drop constraint if exists staff_permissions_permission_check;

alter table public.staff_permissions
  add constraint staff_permissions_permission_check check (
    permission in (
      'dashboard.view', 'reports.view',
      'products.view', 'products.create', 'products.edit', 'products.delete', 'products.publish',
      'inventory.view', 'inventory.update', 'inventory.manage',
      'orders.view', 'orders.manage', 'orders.status.update',
      'buy_small.view', 'buy_small.review', 'buy_small.approve', 'buy_small.manage', 'buy_small.payments.view', 'buy_small.reports.view',
      'verifications.view', 'verifications.review', 'verifications.approve', 'verifications.reject', 'verifications.delete',
      'banners.view', 'banners.create', 'banners.edit', 'banners.publish', 'banners.restore',
      'blog.view', 'blog.create', 'blog.edit', 'blog.publish', 'blog.archive', 'blog.delete',
      'projects.view', 'projects.create', 'projects.edit', 'projects.publish',
      'training.view', 'training.manage',
      'testimonials.view', 'testimonials.create', 'testimonials.edit', 'testimonials.publish', 'testimonials.delete',
      'cms.view', 'cms.edit', 'cms.publish',
      'support.view', 'support.manage',
      'installations.view', 'installations.manage',
      'team.view', 'team.invite', 'team.manage', 'team.requests.review', 'team.roles.view', 'team.roles.manage',
      'activity_logs.view', 'activity_logs.view_all',
      'settings.view', 'settings.manage'
    )
  );

alter table public.staff_role_permissions
  drop constraint if exists staff_role_permissions_permission_check;

alter table public.staff_role_permissions
  add constraint staff_role_permissions_permission_check check (
    permission in (
      'dashboard.view', 'reports.view',
      'products.view', 'products.create', 'products.edit', 'products.delete', 'products.publish',
      'inventory.view', 'inventory.update', 'inventory.manage',
      'orders.view', 'orders.manage', 'orders.status.update',
      'buy_small.view', 'buy_small.review', 'buy_small.approve', 'buy_small.manage', 'buy_small.payments.view', 'buy_small.reports.view',
      'verifications.view', 'verifications.review', 'verifications.approve', 'verifications.reject', 'verifications.delete',
      'banners.view', 'banners.create', 'banners.edit', 'banners.publish', 'banners.restore',
      'blog.view', 'blog.create', 'blog.edit', 'blog.publish', 'blog.archive', 'blog.delete',
      'projects.view', 'projects.create', 'projects.edit', 'projects.publish',
      'training.view', 'training.manage',
      'testimonials.view', 'testimonials.create', 'testimonials.edit', 'testimonials.publish', 'testimonials.delete',
      'cms.view', 'cms.edit', 'cms.publish',
      'support.view', 'support.manage',
      'installations.view', 'installations.manage',
      'team.view', 'team.invite', 'team.manage', 'team.requests.review', 'team.roles.view', 'team.roles.manage',
      'activity_logs.view', 'activity_logs.view_all',
      'settings.view', 'settings.manage'
    )
  );

-- ─── 3. Staff Access Requests & Secure Single-Use Invitations ────────────────

create table if not exists public.staff_access_requests (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(trim(full_name)) >= 2),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text,
  department text not null,
  requested_responsibilities text not null,
  message text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewer_name_snapshot text,
  reviewer_note text,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_staff_access_requests_status
  on public.staff_access_requests(status, created_at desc);

create unique index if not exists idx_staff_access_requests_one_pending_email
  on public.staff_access_requests (lower(email))
  where status = 'pending';

create table if not exists public.staff_invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  full_name text not null,
  phone text,
  department text,
  access_request_id uuid references public.staff_access_requests(id) on delete set null,
  token_hash text not null unique,
  assigned_role_ids uuid[] not null default '{}',
  assigned_permissions text[] not null default '{}',
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked', 'expired')),
  invited_by uuid references public.profiles(id) on delete set null,
  invited_by_name text,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  revoked_at timestamptz,
  user_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_staff_invitations_email_status
  on public.staff_invitations(lower(email), status, created_at desc);

-- ─── 4. Verification Reviewer Attribution Snapshot & Extended Activity Logs ───

alter table public.verification_submissions
  add column if not exists reviewer_name_snapshot text,
  add column if not exists reviewer_email_snapshot text,
  add column if not exists reviewer_role_snapshot text;

alter table public.verification_events
  add column if not exists actor_name_snapshot text,
  add column if not exists actor_email_snapshot text,
  add column if not exists actor_role_snapshot text;

alter table public.activity_logs
  add column if not exists actor_name_snapshot text,
  add column if not exists actor_email_snapshot text,
  add column if not exists department text,
  add column if not exists outcome text not null default 'success' check (outcome in ('success', 'denied', 'failed')),
  add column if not exists metadata jsonb not null default '{}'::jsonb;

-- Enforce append-only immutability at trigger level too
create or replace function public.prevent_activity_log_mutation() returns trigger
language plpgsql as $$
begin
  raise exception 'activity_logs audit history is append-only and cannot be modified or deleted';
end;
$$;

create or replace function public.populate_activity_log_snapshot() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  prof record;
begin
  if new.user_id is not null and (
    new.actor_name_snapshot is null
    or new.actor_email_snapshot is null
    or new.department is null
  ) then
    select full_name, email, department into prof
    from public.profiles
    where id = new.user_id;

    if found then
      new.actor_name_snapshot := coalesce(new.actor_name_snapshot, prof.full_name);
      new.actor_email_snapshot := coalesce(new.actor_email_snapshot, prof.email);
      new.department := coalesce(new.department, prof.department);
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_activity_logs_snapshot on public.activity_logs;
create trigger trg_activity_logs_snapshot
  before insert on public.activity_logs
  for each row execute function public.populate_activity_log_snapshot();

drop trigger if exists trg_activity_logs_immutable on public.activity_logs;
create trigger trg_activity_logs_immutable
  before update or delete on public.activity_logs
  for each row execute function public.prevent_activity_log_mutation();

-- ─── 5. Seed Initial Configurable Role Templates ─────────────────────────────

insert into public.staff_roles (slug, name, description, department, is_system, is_super_admin, is_active)
values
  ('super_admin', 'Super Admin', 'Full platform administrative, staff onboarding, RBAC, verification, financial, and audit oversight.', 'Executive', true, true, true),
  ('operations_manager', 'Operations Manager', 'Manages orders, installations, Buy Small operations, inventory, and operational reporting.', 'Operations', false, false, true),
  ('content_manager', 'Content Manager', 'Manages CMS content, banners, journal articles, projects, and testimonials.', 'Content & Editorial', false, false, true),
  ('product_inventory_manager', 'Product & Inventory Manager', 'Manages solar catalog products, categories, pricing, stock availability, and shop banners.', 'Commerce & Inventory', false, false, true),
  ('verification_officer', 'Verification Officer', 'Reviews submitted KYC documents and records audited approval or rejection decisions.', 'Compliance & KYC', false, false, true),
  ('training_manager', 'Training Manager', 'Manages Solar Academy programmes, training cohorts, applicants, and alumni records.', 'Solar Academy', false, false, true),
  ('marketing_manager', 'Marketing Manager', 'Manages journal content, testimonials, promotional campaigns, and marketing banners.', 'Marketing & Growth', false, false, true),
  ('customer_support_officer', 'Customer Support Officer', 'Manages customer enquiries, order tracking support, and installation scheduling inquiries.', 'Customer Support', false, false, true)
on conflict (slug) do nothing;

with role_perms(role_slug, perms) as (
  values
    ('super_admin', array[
      'dashboard.view','reports.view','products.view','products.create','products.edit','products.delete','products.publish',
      'inventory.view','inventory.update','inventory.manage','orders.view','orders.manage','orders.status.update',
      'buy_small.view','buy_small.review','buy_small.approve','buy_small.manage','buy_small.payments.view','buy_small.reports.view',
      'verifications.view','verifications.review','verifications.approve','verifications.reject','verifications.delete',
      'banners.view','banners.create','banners.edit','banners.publish','banners.restore',
      'blog.view','blog.create','blog.edit','blog.publish','blog.archive','blog.delete',
      'projects.view','projects.create','projects.edit','projects.publish','training.view','training.manage',
      'testimonials.view','testimonials.create','testimonials.edit','testimonials.publish','testimonials.delete',
      'cms.view','cms.edit','cms.publish','support.view','support.manage','installations.view','installations.manage',
      'team.view','team.invite','team.manage','team.requests.review','team.roles.view','team.roles.manage',
      'activity_logs.view','activity_logs.view_all','settings.view','settings.manage'
    ]),
    ('operations_manager', array[
      'dashboard.view','reports.view','orders.view','orders.manage','orders.status.update',
      'installations.view','installations.manage','buy_small.view','buy_small.review','buy_small.approve',
      'buy_small.manage','buy_small.payments.view','buy_small.reports.view','inventory.view','inventory.update','inventory.manage',
      'projects.view','activity_logs.view'
    ]),
    ('content_manager', array[
      'dashboard.view','cms.view','cms.edit','cms.publish','banners.view','banners.create','banners.edit','banners.publish','banners.restore',
      'blog.view','blog.create','blog.edit','blog.publish','projects.view','projects.create','projects.edit','projects.publish',
      'testimonials.view','testimonials.create','testimonials.edit','testimonials.publish','activity_logs.view'
    ]),
    ('product_inventory_manager', array[
      'dashboard.view','products.view','products.create','products.edit','products.publish','products.delete',
      'inventory.view','inventory.update','inventory.manage','banners.view','banners.create','banners.edit','banners.publish','activity_logs.view'
    ]),
    ('verification_officer', array[
      'dashboard.view','verifications.view','verifications.review','verifications.approve','verifications.reject',
      'buy_small.view','activity_logs.view'
    ]),
    ('training_manager', array[
      'dashboard.view','training.view','training.manage','projects.view','banners.view','banners.create','banners.edit','banners.publish','activity_logs.view'
    ]),
    ('marketing_manager', array[
      'dashboard.view','reports.view','blog.view','blog.create','blog.edit','blog.publish',
      'testimonials.view','testimonials.create','testimonials.edit','testimonials.publish',
      'banners.view','banners.create','banners.edit','banners.publish','banners.restore','activity_logs.view'
    ]),
    ('customer_support_officer', array[
      'dashboard.view','support.view','support.manage','orders.view','orders.status.update','installations.view','activity_logs.view'
    ])
)
insert into public.staff_role_permissions (role_id, permission)
select sr.id, unnest(rp.perms)
from role_perms rp
join public.staff_roles sr on sr.slug = rp.role_slug
on conflict do nothing;

-- Super Admin role assignments are NOT auto-promoted from 6 legacy sections.
-- Only explicitly confirmed accounts receive the super_admin role via admin assignment or approved seed/migration step.

-- ─── 6. Server-Enforced Authorization Functions & Suspension Guards ─────────

create or replace function public.is_active_staff(uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = uid
      and p.is_staff = true
      and p.account_status = 'active'
  );
$$;

create or replace function public.is_super_admin(uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_active_staff(uid)
    and exists (
      select 1
      from public.staff_user_roles sur
      join public.staff_roles sr on sr.id = sur.role_id
      where sur.user_id = uid
        and sr.is_active = true
        and sr.is_super_admin = true
    );
$$;

-- Preserve existing access for legacy 6-section staff on module data while keeping Super Admin governance strictly separate
create or replace function public.has_all_sections()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_active_staff(auth.uid()) and (
    public.is_super_admin(auth.uid())
    or (
      not exists (select 1 from public.staff_user_roles sur where sur.user_id = auth.uid())
      and (select count(distinct ss.section) from public.staff_sections ss where ss.user_id = auth.uid()) = 6
    )
  );
$$;

create or replace function public.legacy_section_implies_permission(sec public.admin_section, p text)
returns boolean
language sql
immutable
as $$
  select case sec
    when 'cms' then p in ('dashboard.view','cms.view','cms.edit','cms.publish','settings.view','activity_logs.view')
    when 'blog' then p in ('dashboard.view','blog.view','blog.create','blog.edit','blog.publish','blog.archive','blog.delete','activity_logs.view')
    when 'products' then p in ('dashboard.view','products.view','products.create','products.edit','products.delete','products.publish','inventory.view','inventory.update','inventory.manage','activity_logs.view')
    when 'verifications' then p in ('dashboard.view','verifications.view','verifications.review','verifications.approve','verifications.reject','verifications.delete','activity_logs.view')
    when 'testimonials' then p in ('dashboard.view','testimonials.view','testimonials.create','testimonials.edit','testimonials.publish','testimonials.delete','activity_logs.view')
    when 'other_updates' then p in ('dashboard.view','projects.view','projects.create','projects.edit','projects.publish','training.view','training.manage','orders.view','orders.manage','orders.status.update','installations.view','installations.manage','support.view','support.manage','activity_logs.view')
    else false
  end;
$$;

create or replace function public.has_permission(p text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_active_staff(auth.uid()) and (
    public.is_super_admin(auth.uid())
    or (public.has_all_sections() and p like 'buy_small.%')
    or exists (
      select 1
      from public.staff_user_roles sur
      join public.staff_roles sr on sr.id = sur.role_id
      join public.staff_role_permissions srp on srp.role_id = sr.id
      where sur.user_id = auth.uid()
        and sr.is_active = true
        and (
          srp.permission = p
          or (p like 'buy_small.%' and srp.permission = 'buy_small.manage')
        )
    )
    or exists (
      select 1
      from public.staff_permissions sp
      where sp.user_id = auth.uid()
        and (
          sp.permission = p
          or (p like 'buy_small.%' and sp.permission = 'buy_small.manage')
        )
    )
    or (
      -- Bridge existing staff_sections grants when staff account has no explicit role assignments overriding it
      not exists (select 1 from public.staff_user_roles sur2 where sur2.user_id = auth.uid())
      and exists (
        select 1
        from public.staff_sections ss
        where ss.user_id = auth.uid()
          and public.legacy_section_implies_permission(ss.section, p)
      )
    )
  );
$$;

-- Reconcile has_section(s) with active staff status + role/granular permissions
create or replace function public.has_section(s public.admin_section)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_active_staff(auth.uid()) and (
    public.is_super_admin(auth.uid())
    or exists (
      select 1 from public.staff_sections ss
      where ss.user_id = auth.uid() and ss.section = s
    )
    or case s
      when 'products' then (
        public.has_permission('products.view') or public.has_permission('products.create')
        or public.has_permission('products.edit') or public.has_permission('products.publish')
        or public.has_permission('products.delete') or public.has_permission('inventory.view')
        or public.has_permission('inventory.update')
      )
      when 'blog' then (
        public.has_permission('blog.view') or public.has_permission('blog.create')
        or public.has_permission('blog.edit') or public.has_permission('blog.publish')
        or public.has_permission('blog.delete')
      )
      when 'testimonials' then (
        public.has_permission('testimonials.view') or public.has_permission('testimonials.create')
        or public.has_permission('testimonials.edit') or public.has_permission('testimonials.publish')
        or public.has_permission('testimonials.delete')
      )
      when 'cms' then (
        public.has_permission('cms.view') or public.has_permission('cms.edit')
        or public.has_permission('cms.publish')
      )
      when 'verifications' then (
        public.has_permission('verifications.view') or public.has_permission('verifications.review')
        or public.has_permission('verifications.approve') or public.has_permission('verifications.reject')
      )
      when 'other_updates' then (
        public.has_permission('projects.view') or public.has_permission('projects.edit')
        or public.has_permission('training.view') or public.has_permission('training.manage')
      )
      else false
    end
  );
$$;

-- Update my_permissions() to return union of role permissions + direct permissions (+ Super Admin all)
create or replace function public.my_permissions()
returns setof text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with all_perms(perm) as (
    select unnest(array[
      'dashboard.view','reports.view',
      'products.view','products.create','products.edit','products.delete','products.publish',
      'inventory.view','inventory.update','inventory.manage',
      'orders.view','orders.manage','orders.status.update',
      'buy_small.view','buy_small.review','buy_small.approve','buy_small.manage','buy_small.payments.view','buy_small.reports.view',
      'verifications.view','verifications.review','verifications.approve','verifications.reject','verifications.delete',
      'banners.view','banners.create','banners.edit','banners.publish','banners.restore',
      'blog.view','blog.create','blog.edit','blog.publish','blog.archive','blog.delete',
      'projects.view','projects.create','projects.edit','projects.publish',
      'training.view','training.manage',
      'testimonials.view','testimonials.create','testimonials.edit','testimonials.publish','testimonials.delete',
      'cms.view','cms.edit','cms.publish',
      'support.view','support.manage',
      'installations.view','installations.manage',
      'team.view','team.invite','team.manage','team.requests.review','team.roles.view','team.roles.manage',
      'activity_logs.view','activity_logs.view_all',
      'settings.view','settings.manage'
    ])
  )
  select perm
  from all_perms
  where public.is_active_staff(auth.uid())
    and (
      public.is_super_admin(auth.uid())
      or (public.has_all_sections() and perm like 'buy_small.%')
      or exists (
        select 1
        from public.staff_user_roles sur
        join public.staff_roles sr on sr.id = sur.role_id
        join public.staff_role_permissions srp on srp.role_id = sr.id
        where sur.user_id = auth.uid() and sr.is_active = true and srp.permission = perm
      )
      or exists (
        select 1 from public.staff_permissions sp
        where sp.user_id = auth.uid() and sp.permission = perm
      )
      or (
        not exists (select 1 from public.staff_user_roles sur2 where sur2.user_id = auth.uid())
        and exists (
          select 1 from public.staff_sections ss
          where ss.user_id = auth.uid() and public.legacy_section_implies_permission(ss.section, perm)
        )
      )
    )
  order by perm;
$$;

create or replace function public.has_any_buy_small_permission()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_active_staff(auth.uid()) and (
    public.is_super_admin(auth.uid())
    or public.has_all_sections()
    or exists (
      select 1
      from public.staff_user_roles sur
      join public.staff_roles sr on sr.id = sur.role_id
      join public.staff_role_permissions srp on srp.role_id = sr.id
      where sur.user_id = auth.uid()
        and sr.is_active = true
        and srp.permission like 'buy_small.%'
    )
    or exists (
      select 1 from public.staff_permissions sp
      where sp.user_id = auth.uid() and sp.permission like 'buy_small.%'
    )
  );
$$;

-- Coordinate Banner Management cleanly with granular banners.* permissions + active status check
create or replace function public.can_manage_banner_placement(p_key text)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_has_explicit_rbac boolean;
begin
  if not public.is_active_staff(auth.uid()) then
    return false;
  end if;

  if coalesce(p_key, '') not in (
    'home.hero', 'home.training_cta', 'shop.hero', 'shop.promo_carousel',
    'buy_small.hero', 'training.hero', 'installation.hero', 'projects.training_cta',
    'blog.training_cta', 'about.hero', 'contact.hero', 'support.hero',
    'cart.hero', 'track_order.hero'
  ) then
    return false;
  end if;

  if public.is_super_admin(auth.uid()) then
    return true;
  end if;

  -- Explicit granular banner permission grants placement visibility (writes enforce action permission separately)
  if public.has_permission('banners.view')
     or public.has_permission('banners.create')
     or public.has_permission('banners.edit')
     or public.has_permission('banners.publish')
     or public.has_permission('banners.restore') then
    return true;
  end if;

  -- Buy Small Manager permission grants Buy Small banner hero placement only
  if p_key = 'buy_small.hero' and public.has_permission('buy_small.manage') then
    return true;
  end if;

  -- Accounts with explicit RBAC roles or explicit non-Buy-Small granular permissions
  -- NEVER inherit banner access via synced staff_sections
  v_has_explicit_rbac :=
    exists (select 1 from public.staff_user_roles sur where sur.user_id = auth.uid())
    or exists (
      select 1 from public.staff_permissions sp
      where sp.user_id = auth.uid()
        and sp.permission not like 'buy_small.%'
    );

  if v_has_explicit_rbac then
    return false;
  end if;

  -- Backward-compatible section scoping ONLY for pure pre-RBAC legacy section accounts
  case p_key
    when 'home.hero', 'home.training_cta', 'about.hero', 'contact.hero', 'support.hero' then
      return exists (select 1 from public.staff_sections ss where ss.user_id = auth.uid() and ss.section = 'cms');
    when 'shop.hero', 'shop.promo_carousel', 'cart.hero' then
      return exists (select 1 from public.staff_sections ss where ss.user_id = auth.uid() and ss.section = 'products');
    when 'blog.training_cta' then
      return exists (select 1 from public.staff_sections ss where ss.user_id = auth.uid() and ss.section = 'blog');
    when 'training.hero', 'installation.hero', 'projects.training_cta', 'track_order.hero' then
      return exists (select 1 from public.staff_sections ss where ss.user_id = auth.uid() and ss.section = 'other_updates');
    when 'buy_small.hero' then
      return exists (select 1 from public.staff_sections ss where ss.user_id = auth.uid() and ss.section = 'other_updates');
    else
      return false;
  end case;
end;
$$;

create or replace function public.can_perform_banner_action(p_key text, p_action text)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_has_explicit_rbac boolean;
begin
  if not public.can_manage_banner_placement(p_key) then
    return false;
  end if;

  if public.is_super_admin(auth.uid()) then
    return true;
  end if;

  if coalesce(p_action, '') not in ('view', 'create', 'edit', 'publish', 'restore') then
    return false;
  end if;

  if p_key = 'buy_small.hero' and public.has_permission('buy_small.manage') then
    return true;
  end if;

  v_has_explicit_rbac :=
    exists (select 1 from public.staff_user_roles sur where sur.user_id = auth.uid())
    or exists (
      select 1 from public.staff_permissions sp
      where sp.user_id = auth.uid()
        and sp.permission not like 'buy_small.%'
    )
    or public.has_permission('banners.view')
    or public.has_permission('banners.create')
    or public.has_permission('banners.edit')
    or public.has_permission('banners.publish')
    or public.has_permission('banners.restore');

  if v_has_explicit_rbac then
    if p_action = 'view' then
      return public.has_permission('banners.view')
        or public.has_permission('banners.create')
        or public.has_permission('banners.edit')
        or public.has_permission('banners.publish')
        or public.has_permission('banners.restore');
    end if;
    return public.has_permission('banners.' || p_action);
  end if;

  -- Pure legacy section account (no explicit roles, no explicit staff_permissions)
  return true;
end;
$$;

-- Protect system roles & immutable fields against privilege escalation
create or replace function public.guard_profile_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_user not in ('postgres', 'service_role', 'supabase_admin') and auth.uid() is not null then
    if new.is_staff is distinct from old.is_staff then
      raise exception 'is_staff can only be changed by the service role';
    end if;
    if new.account_status is distinct from old.account_status
       or new.department is distinct from old.department
       or new.session_version is distinct from old.session_version
       or new.invited_at is distinct from old.invited_at
       or new.activated_at is distinct from old.activated_at
       or new.suspended_at is distinct from old.suspended_at
       or new.deactivated_at is distinct from old.deactivated_at then
      raise exception 'Staff account status and metadata can only be changed via Super Admin service actions';
    end if;
    if current_setting('petfeb.verification_sync', true) = 'on' then
      return new;
    end if;
    if new.verification_status is distinct from old.verification_status
       and not public.has_permission('verifications.approve')
       and not public.has_permission('verifications.reject') then
      raise exception 'verification_status can only be changed by authorized verification officers';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.guard_staff_role_delete() returns trigger
language plpgsql as $$
begin
  if old.is_system or old.is_super_admin then
    raise exception 'System-critical roles (such as Super Admin) cannot be deleted';
  end if;
  if exists (select 1 from public.staff_user_roles where role_id = old.id) then
    raise exception 'Cannot delete a role that is currently assigned to one or more staff members';
  end if;
  return old;
end;
$$;

drop trigger if exists trg_guard_staff_role_delete on public.staff_roles;
create trigger trg_guard_staff_role_delete
  before delete on public.staff_roles
  for each row execute function public.guard_staff_role_delete();

-- Protect KYC verification approvals so suspended staff or non-verifiers cannot bypass
create or replace function public.guard_verification_review_override() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  has_flagged_check boolean;
begin
  if new.decision = 'approved' then
    if auth.uid() is not null then
      if not public.has_permission('verifications.approve') then
        raise exception 'Only active staff with verifications.approve permission may approve KYC submissions';
      end if;
      if new.reviewer_id is distinct from auth.uid() then
        raise exception 'reviewer_id must match authenticated reviewer';
      end if;
    end if;

    if new.reviewer_id is null or new.decided_at is null then
      raise exception 'reviewer_id and decided_at are required for KYC approval';
    end if;

    if new.authenticity_status = 'authenticity_failed' then
      raise exception 'Cannot approve KYC submission because identity authenticity verification failed';
    end if;

    has_flagged_check :=
      new.document_type_status in ('mismatch', 'unreadable', 'manual_review')
      or new.document_quality_status in (
        'blurry',
        'low_resolution',
        'cropped_or_incomplete',
        'poor_contrast',
        'suspected_manipulation',
        'unreadable'
      );

    if has_flagged_check then
      if not coalesce(new.manual_override_used, false)
         or char_length(trim(coalesce(new.manual_override_reason, ''))) < 10
         or new.reviewer_id is null then
        raise exception 'Cannot silently approve KYC submission with flagged/uncertain checks without an explicit logged manual override reason (min 10 chars)';
      end if;
    elsif new.authenticity_status = 'pending_authenticity_check' then
      if new.reviewed_by is null
         or new.reviewed_at is null
         or (
           char_length(trim(coalesce(new.review_notes, ''))) < 10
           and not (
             coalesce(new.manual_override_used, false)
             and char_length(trim(coalesce(new.manual_override_reason, ''))) >= 10
           )
         ) then
        raise exception 'Cannot silently approve KYC submission while authenticity_status is pending_authenticity_check without explicit authorized manual review attribution and inspection note (min 10 chars)';
      end if;
    end if;
  end if;
  return new;
end;
$$;

-- ─── 7. Row-Level Security & Least-Privilege Grants on New & Existing Tables ─

alter table public.staff_roles enable row level security;
alter table public.staff_role_permissions enable row level security;
alter table public.staff_user_roles enable row level security;
alter table public.staff_access_requests enable row level security;
alter table public.staff_invitations enable row level security;

revoke all on
  public.staff_roles,
  public.staff_role_permissions,
  public.staff_user_roles,
  public.staff_access_requests,
  public.staff_invitations
from anon, authenticated;

-- Roles & Permissions: active staff can view roles they hold or if authorized; ONLY Super Admin / team.roles.manage mutates
grant select on public.staff_roles, public.staff_role_permissions, public.staff_user_roles to authenticated;
grant insert, update, delete on public.staff_roles, public.staff_role_permissions, public.staff_user_roles to authenticated;

drop policy if exists staff_roles_select on public.staff_roles;
create policy staff_roles_select on public.staff_roles for select to authenticated
  using (
    public.is_super_admin()
    or public.has_permission('team.view')
    or public.has_permission('team.roles.view')
    or exists (select 1 from public.staff_user_roles sur where sur.user_id = auth.uid() and sur.role_id = id)
  );

drop policy if exists staff_roles_super_write on public.staff_roles;
create policy staff_roles_super_write on public.staff_roles for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

drop policy if exists staff_role_permissions_select on public.staff_role_permissions;
create policy staff_role_permissions_select on public.staff_role_permissions for select to authenticated
  using (
    public.is_super_admin()
    or public.has_permission('team.view')
    or public.has_permission('team.roles.view')
    or exists (select 1 from public.staff_user_roles sur where sur.user_id = auth.uid() and sur.role_id = role_id)
  );

drop policy if exists staff_role_permissions_super_write on public.staff_role_permissions;
create policy staff_role_permissions_super_write on public.staff_role_permissions for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

drop policy if exists staff_user_roles_select on public.staff_user_roles;
create policy staff_user_roles_select on public.staff_user_roles for select to authenticated
  using (
    user_id = auth.uid()
    or public.is_super_admin()
    or public.has_permission('team.view')
  );

drop policy if exists staff_user_roles_super_write on public.staff_user_roles;
create policy staff_user_roles_super_write on public.staff_user_roles for all to authenticated
  using (public.is_super_admin() and user_id <> auth.uid())
  with check (public.is_super_admin() and user_id <> auth.uid());

-- Ensure profiles & staff_sections & staff_permissions support team viewers / Super Admin safely
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select
  using (
    id = auth.uid()
    or (public.is_active_staff() and (
      public.is_super_admin()
      or public.has_permission('team.view')
      or public.has_permission('verifications.view')
      or public.has_any_buy_small_permission()
    ))
  );

drop policy if exists staff_permissions_select on public.staff_permissions;
create policy staff_permissions_select on public.staff_permissions for select to authenticated
  using (
    user_id = auth.uid()
    or public.is_super_admin()
    or public.has_permission('team.view')
  );

-- Staff access requests: public submit ONLY with pending/unreviewed state; ONLY Super Admin / team.requests.review selects/updates
grant insert on public.staff_access_requests to anon, authenticated;
grant select, update on public.staff_access_requests to authenticated;

drop policy if exists staff_access_requests_public_insert on public.staff_access_requests;
create policy staff_access_requests_public_insert on public.staff_access_requests for insert
  to anon, authenticated
  with check (
    status = 'pending'
    and reviewed_by is null
    and reviewer_name_snapshot is null
    and reviewer_note is null
    and decided_at is null
  );

drop policy if exists staff_access_requests_super_select on public.staff_access_requests;
create policy staff_access_requests_super_select on public.staff_access_requests for select to authenticated
  using (public.is_super_admin());

drop policy if exists staff_access_requests_super_update on public.staff_access_requests;
create policy staff_access_requests_super_update on public.staff_access_requests for update to authenticated
  using (
    public.is_super_admin()
    and lower(email) <> lower(coalesce((select p.email from public.profiles p where p.id = auth.uid()), ''))
  )
  with check (
    public.is_super_admin()
    and lower(email) <> lower(coalesce((select p.email from public.profiles p where p.id = auth.uid()), ''))
  );

-- Staff invitations: Super Admin governance only for writes; team viewers / Super Admin may read metadata (never tokens)
grant select, insert, update on public.staff_invitations to authenticated;

drop policy if exists staff_invitations_super_select on public.staff_invitations;
create policy staff_invitations_super_select on public.staff_invitations for select to authenticated
  using (public.is_super_admin() or public.has_permission('team.view'));

drop policy if exists staff_invitations_super_write on public.staff_invitations;
drop policy if exists staff_invitations_super_insert on public.staff_invitations;
drop policy if exists staff_invitations_super_update on public.staff_invitations;
drop policy if exists staff_invitations_super_delete on public.staff_invitations;

create policy staff_invitations_super_insert on public.staff_invitations for insert to authenticated
  with check (public.is_super_admin());

create policy staff_invitations_super_update on public.staff_invitations for update to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

create policy staff_invitations_super_delete on public.staff_invitations for delete to authenticated
  using (public.is_super_admin());

-- Database-level trigger enforcing Super Admin ownership and valid role/permission grants on invitations
create or replace function public.guard_staff_invitation_write() returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_has_sensitive boolean := false;
  v_perm text;
begin
  if current_user not in ('postgres', 'service_role', 'supabase_admin') and auth.uid() is not null then
    if not public.is_super_admin(auth.uid()) then
      raise exception 'Only an active Super Admin may create, modify, or revoke staff invitations';
    end if;
  end if;

  if tg_op = 'INSERT'
     or (new.assigned_role_ids is distinct from old.assigned_role_ids)
     or (new.assigned_permissions is distinct from old.assigned_permissions) then
    if exists (
      select 1
      from unnest(coalesce(new.assigned_role_ids, '{}')) as rid
      left join public.staff_roles sr on sr.id = rid
      where sr.id is null or sr.is_active = false
    ) then
      raise exception 'Staff invitation references an unknown or inactive role';
    end if;

    if exists (
      select 1 from public.staff_roles sr
      where sr.id = any(coalesce(new.assigned_role_ids, '{}'))
        and sr.is_super_admin = true
    ) then
      v_has_sensitive := true;
    end if;

    if exists (
      select 1 from public.staff_role_permissions srp
      where srp.role_id = any(coalesce(new.assigned_role_ids, '{}'))
        and (
          srp.permission like 'team.%'
          or srp.permission in (
            'verifications.approve', 'verifications.reject', 'verifications.delete',
            'buy_small.approve', 'buy_small.manage', 'banners.publish',
            'settings.manage', 'activity_logs.view_all'
          )
        )
    ) then
      v_has_sensitive := true;
    end if;

    foreach v_perm in array coalesce(new.assigned_permissions, '{}')
    loop
      if v_perm like 'team.%'
         or v_perm in (
           'verifications.approve', 'verifications.reject', 'verifications.delete',
           'buy_small.approve', 'buy_small.manage', 'banners.publish',
           'settings.manage', 'activity_logs.view_all'
         ) then
        v_has_sensitive := true;
      end if;
    end loop;

    if v_has_sensitive and (new.invited_by is null or not public.is_super_admin(new.invited_by)) then
      raise exception 'Privileged roles or sensitive permissions on invitations must be authorized by an active Super Admin';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_staff_invitation_write on public.staff_invitations;
create trigger trg_guard_staff_invitation_write
  before insert or update on public.staff_invitations
  for each row execute function public.guard_staff_invitation_write();

-- Expand activity_logs policies for active team accountability while staying strictly append-only
drop policy if exists activity_logs_select on public.activity_logs;
create policy activity_logs_select on public.activity_logs for select
  using (
    public.is_active_staff() and (
      public.is_super_admin()
      or public.has_permission('activity_logs.view_all')
      or (public.has_permission('activity_logs.view') and user_id = auth.uid())
      or (exists (select 1 from public.my_sections()) and user_id = auth.uid())
      or (public.has_any_buy_small_permission() and user_id = auth.uid())
    )
  );

drop policy if exists activity_logs_insert on public.activity_logs;
create policy activity_logs_insert on public.activity_logs for insert
  with check (
    user_id = auth.uid()
    and public.is_active_staff()
    and (
      public.is_super_admin()
      or public.has_permission('activity_logs.view')
      or public.has_section(section)
      or public.has_any_buy_small_permission()
      or exists (select 1 from public.staff_user_roles sur where sur.user_id = auth.uid())
    )
  );

-- Enforce granular KYC permissions on verification_submissions, events & private KYC storage
drop policy if exists verification_select on public.verification_submissions;
create policy verification_select on public.verification_submissions for select
  using (
    user_id = auth.uid()
    or (public.is_active_staff() and public.has_permission('verifications.view'))
  );

drop policy if exists verification_review on public.verification_submissions;
create policy verification_review on public.verification_submissions for update
  using (
    public.is_active_staff() and (
      public.has_permission('verifications.review')
      or public.has_permission('verifications.approve')
      or public.has_permission('verifications.reject')
    )
  )
  with check (
    public.is_active_staff() and (
      public.has_permission('verifications.review')
      or public.has_permission('verifications.approve')
      or public.has_permission('verifications.reject')
    )
  );

drop policy if exists verification_events_select on public.verification_events;
create policy verification_events_select on public.verification_events for select to authenticated
  using (public.is_active_staff() and public.has_permission('verifications.view'));

drop policy if exists kyc_docs_select_owner_or_reviewer on storage.objects;
create policy kyc_docs_select_owner_or_reviewer on storage.objects for select to authenticated
  using (
    bucket_id = 'kyc-documents' and (
      (storage.foldername(name))[1] = auth.uid()::text
      or (
        public.is_active_staff() and (
          public.has_permission('verifications.review')
          or public.has_permission('verifications.approve')
          or public.has_permission('verifications.reject')
        )
      )
    )
  );

grant update (
  decision,
  reviewer_id,
  decided_at,
  rejection_reason,
  reviewed_by,
  reviewed_at,
  review_notes,
  replacement_requested,
  replacement_request_reason,
  replacement_requested_by,
  replacement_requested_at,
  manual_override_used,
  manual_override_reason,
  reviewer_name_snapshot,
  reviewer_email_snapshot,
  reviewer_role_snapshot
) on public.verification_submissions to authenticated;

-- Enforce granular resource permissions across products, accessories, blog, testimonials, cms
drop policy if exists products_staff_all on public.products;
drop policy if exists products_staff_select on public.products;
create policy products_staff_select on public.products for select to authenticated
  using (public.has_permission('products.view') or public.has_permission('inventory.view'));
drop policy if exists products_staff_insert on public.products;
create policy products_staff_insert on public.products for insert to authenticated
  with check (public.has_permission('products.create'));
drop policy if exists products_staff_update on public.products;
create policy products_staff_update on public.products for update to authenticated
  using (public.has_permission('products.edit') or public.has_permission('products.publish') or public.has_permission('inventory.update'))
  with check (public.has_permission('products.edit') or public.has_permission('products.publish') or public.has_permission('inventory.update'));
drop policy if exists products_staff_delete on public.products;
create policy products_staff_delete on public.products for delete to authenticated
  using (public.has_permission('products.delete'));

drop policy if exists blog_staff_all on public.blog_posts;
drop policy if exists blog_staff_select on public.blog_posts;
create policy blog_staff_select on public.blog_posts for select to authenticated
  using (public.has_permission('blog.view'));
drop policy if exists blog_staff_insert on public.blog_posts;
create policy blog_staff_insert on public.blog_posts for insert to authenticated
  with check (public.has_permission('blog.create'));
drop policy if exists blog_staff_update on public.blog_posts;
create policy blog_staff_update on public.blog_posts for update to authenticated
  using (public.has_permission('blog.edit') or public.has_permission('blog.publish') or public.has_permission('blog.archive'))
  with check (public.has_permission('blog.edit') or public.has_permission('blog.publish') or public.has_permission('blog.archive'));
drop policy if exists blog_staff_delete on public.blog_posts;
create policy blog_staff_delete on public.blog_posts for delete to authenticated
  using (public.has_permission('blog.delete'));

drop policy if exists testimonials_staff_all on public.testimonials;
drop policy if exists testimonials_staff_select on public.testimonials;
create policy testimonials_staff_select on public.testimonials for select to authenticated
  using (public.has_permission('testimonials.view'));
drop policy if exists testimonials_staff_insert on public.testimonials;
create policy testimonials_staff_insert on public.testimonials for insert to authenticated
  with check (public.has_permission('testimonials.create'));
drop policy if exists testimonials_staff_update on public.testimonials;
create policy testimonials_staff_update on public.testimonials for update to authenticated
  using (public.has_permission('testimonials.edit') or public.has_permission('testimonials.publish'))
  with check (public.has_permission('testimonials.edit') or public.has_permission('testimonials.publish'));
drop policy if exists testimonials_staff_delete on public.testimonials;
create policy testimonials_staff_delete on public.testimonials for delete to authenticated
  using (public.has_permission('testimonials.delete'));

drop policy if exists site_content_staff_all on public.site_content;
drop policy if exists site_content_staff_select on public.site_content;
create policy site_content_staff_select on public.site_content for select to authenticated
  using (public.has_permission('cms.view') or public.has_permission('projects.view') or public.has_permission('training.view'));
drop policy if exists site_content_staff_insert on public.site_content;
create policy site_content_staff_insert on public.site_content for insert to authenticated
  with check (public.has_permission('cms.edit') or public.has_permission('projects.create') or public.has_permission('training.manage'));
drop policy if exists site_content_staff_update on public.site_content;
create policy site_content_staff_update on public.site_content for update to authenticated
  using (public.has_permission('cms.edit') or public.has_permission('cms.publish') or public.has_permission('projects.edit') or public.has_permission('training.manage'))
  with check (public.has_permission('cms.edit') or public.has_permission('cms.publish') or public.has_permission('projects.edit') or public.has_permission('training.manage'));
drop policy if exists site_content_staff_delete on public.site_content;
create policy site_content_staff_delete on public.site_content for delete to authenticated
  using (public.has_permission('cms.publish'));

-- Tighten banner tables and banner storage RLS so view-only banners.view and synced sections cannot write
drop policy if exists site_banners_staff_select on public.site_banners;
create policy site_banners_staff_select on public.site_banners for select to authenticated
  using (public.can_perform_banner_action(placement_key, 'view'));

drop policy if exists site_banners_staff_insert on public.site_banners;
create policy site_banners_staff_insert on public.site_banners for insert to authenticated
  with check (
    public.can_perform_banner_action(placement_key, 'create')
    or public.can_perform_banner_action(placement_key, 'edit')
  );

drop policy if exists site_banners_staff_update on public.site_banners;
create policy site_banners_staff_update on public.site_banners for update to authenticated
  using (
    public.can_perform_banner_action(placement_key, 'create')
    or public.can_perform_banner_action(placement_key, 'edit')
    or public.can_perform_banner_action(placement_key, 'publish')
    or public.can_perform_banner_action(placement_key, 'restore')
  )
  with check (
    public.can_perform_banner_action(placement_key, 'create')
    or public.can_perform_banner_action(placement_key, 'edit')
    or public.can_perform_banner_action(placement_key, 'publish')
    or public.can_perform_banner_action(placement_key, 'restore')
  );

drop policy if exists banner_versions_staff_select on public.banner_versions;
create policy banner_versions_staff_select on public.banner_versions for select to authenticated
  using (public.can_perform_banner_action(placement_key, 'view'));

drop policy if exists banner_versions_staff_insert on public.banner_versions;
create policy banner_versions_staff_insert on public.banner_versions for insert to authenticated
  with check (
    created_by = auth.uid()
    and (
      (action_type = 'uploaded' and public.can_perform_banner_action(placement_key, 'create'))
      or (action_type = 'draft_saved' and public.can_perform_banner_action(placement_key, 'edit'))
      or (action_type in ('published', 'unpublished') and public.can_perform_banner_action(placement_key, 'publish'))
      or (action_type in ('restored_version', 'restored_default') and public.can_perform_banner_action(placement_key, 'restore'))
    )
  );

create or replace function public.can_manage_media_object(obj_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = public, storage, pg_temp
as $$
declare
  parts text[];
begin
  parts := storage.foldername(obj_name);
  if parts[1] = 'banners' then
    return obj_name ~ '^banners/[^/]+/[^/]+'
      and coalesce(parts[2], '') <> ''
      and (
        public.can_perform_banner_action(parts[2], 'create')
        or public.can_perform_banner_action(parts[2], 'edit')
      );
  end if;
  return public.can_manage_media_folder(parts[1]);
end;
$$;

drop policy if exists media_staff_insert on storage.objects;
create policy media_staff_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'media' and (
      case when (storage.foldername(name))[1] = 'banners'
        then name ~ '^banners/[^/]+/[^/]+'
          and (
            public.can_perform_banner_action((storage.foldername(name))[2], 'create')
            or public.can_perform_banner_action((storage.foldername(name))[2], 'edit')
          )
        else public.can_manage_media_folder((storage.foldername(name))[1])
      end
    )
  );

drop policy if exists media_staff_update on storage.objects;
create policy media_staff_update on storage.objects for update to authenticated
  using (
    bucket_id = 'media' and (
      case when (storage.foldername(name))[1] = 'banners'
        then name ~ '^banners/[^/]+/[^/]+'
          and (
            public.can_perform_banner_action((storage.foldername(name))[2], 'create')
            or public.can_perform_banner_action((storage.foldername(name))[2], 'edit')
          )
        else public.can_manage_media_folder((storage.foldername(name))[1])
      end
    )
  )
  with check (
    bucket_id = 'media' and (
      case when (storage.foldername(name))[1] = 'banners'
        then name ~ '^banners/[^/]+/[^/]+'
          and (
            public.can_perform_banner_action((storage.foldername(name))[2], 'create')
            or public.can_perform_banner_action((storage.foldername(name))[2], 'edit')
          )
        else public.can_manage_media_folder((storage.foldername(name))[1])
      end
    )
  );

drop policy if exists media_staff_delete on storage.objects;
create policy media_staff_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'media' and (
      case when (storage.foldername(name))[1] = 'banners'
        then name ~ '^banners/[^/]+/[^/]+'
          and (
            public.can_perform_banner_action((storage.foldername(name))[2], 'create')
            or public.can_perform_banner_action((storage.foldername(name))[2], 'edit')
            or public.can_perform_banner_action((storage.foldername(name))[2], 'restore')
          )
        else public.can_manage_media_folder((storage.foldername(name))[1])
      end
    )
  );

create or replace function public.guard_site_banners_write_permissions() returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_publish_changed boolean;
  v_draft_changed boolean;
begin
  if current_user in ('postgres', 'service_role', 'supabase_admin') or auth.uid() is null then
    return new;
  end if;

  if public.is_super_admin(auth.uid()) then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if not (
      public.can_perform_banner_action(new.placement_key, 'create')
      or public.can_perform_banner_action(new.placement_key, 'edit')
    ) then
      raise exception 'Insufficient permission to initialize banner placement';
    end if;
    return new;
  end if;

  v_publish_changed :=
    new.is_published is distinct from old.is_published
    or new.published_desktop_url is distinct from old.published_desktop_url
    or new.published_mobile_url is distinct from old.published_mobile_url;

  v_draft_changed :=
    new.draft_desktop_url is distinct from old.draft_desktop_url
    or new.draft_mobile_url is distinct from old.draft_mobile_url
    or new.draft_alt_text is distinct from old.draft_alt_text
    or new.draft_cta_label is distinct from old.draft_cta_label
    or new.draft_cta_url is distinct from old.draft_cta_url;

  if v_publish_changed and not (
    public.can_perform_banner_action(new.placement_key, 'publish')
    or public.can_perform_banner_action(new.placement_key, 'restore')
  ) then
    raise exception 'Insufficient permission to publish or restore banner placements';
  end if;

  if v_draft_changed and not (
    public.can_perform_banner_action(new.placement_key, 'create')
    or public.can_perform_banner_action(new.placement_key, 'edit')
    or public.can_perform_banner_action(new.placement_key, 'restore')
    or public.can_perform_banner_action(new.placement_key, 'publish')
  ) then
    raise exception 'Insufficient permission to modify banner drafts';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_site_banners_write_permissions on public.site_banners;
create trigger trg_guard_site_banners_write_permissions
  before insert or update on public.site_banners
  for each row execute function public.guard_site_banners_write_permissions();

drop policy if exists activity_logs_insert_banner_managers on public.activity_logs;
create policy activity_logs_insert_banner_managers on public.activity_logs for insert to authenticated
  with check (
    user_id = auth.uid()
    and public.is_active_staff()
    and entity_type = 'banner'
    and (
      public.can_perform_banner_action(entity_id, 'create')
      or public.can_perform_banner_action(entity_id, 'edit')
      or public.can_perform_banner_action(entity_id, 'publish')
      or public.can_perform_banner_action(entity_id, 'restore')
    )
  );

-- ─── 8. Atomic Service-Only RPCs for Staff RBAC Swaps & Invitation Activation ─

create or replace function public.admin_replace_staff_access(
  p_staff_id uuid,
  p_actor_id uuid,
  p_department text,
  p_role_ids uuid[],
  p_direct_permissions text[],
  p_legacy_sections public.admin_section[],
  p_bump_session boolean default true
) returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_next_session_version integer;
begin
  if not exists (select 1 from public.profiles where id = p_staff_id and is_staff = true) then
    raise exception 'Target profile is not a staff member';
  end if;

  delete from public.staff_user_roles where user_id = p_staff_id;
  if coalesce(array_length(p_role_ids, 1), 0) > 0 then
    insert into public.staff_user_roles (user_id, role_id, assigned_by)
    select p_staff_id, rid, p_actor_id
    from unnest(p_role_ids) as rid
    on conflict (user_id, role_id) do nothing;
  end if;

  delete from public.staff_permissions where user_id = p_staff_id;
  if coalesce(array_length(p_direct_permissions, 1), 0) > 0 then
    insert into public.staff_permissions (user_id, permission, granted_by)
    select p_staff_id, perm, p_actor_id
    from unnest(p_direct_permissions) as perm
    on conflict (user_id, permission) do nothing;
  end if;

  delete from public.staff_sections where user_id = p_staff_id;
  if coalesce(array_length(p_legacy_sections, 1), 0) > 0 then
    insert into public.staff_sections (user_id, section, granted_by)
    select p_staff_id, sec, p_actor_id
    from unnest(p_legacy_sections) as sec
    on conflict (user_id, section) do nothing;
  end if;

  update public.profiles
  set department = coalesce(nullif(trim(p_department), ''), department),
      session_version = case
        when coalesce(p_bump_session, true) then coalesce(session_version, 1) + 1
        else coalesce(session_version, 1)
      end
  where id = p_staff_id
  returning session_version into v_next_session_version;

  return coalesce(v_next_session_version, 1);
end;
$$;

create or replace function public.admin_activate_staff_account(
  p_user_id uuid,
  p_email text,
  p_full_name text,
  p_phone text,
  p_department text,
  p_invited_at timestamptz,
  p_activated_at timestamptz,
  p_invited_by uuid,
  p_invitation_id uuid,
  p_role_ids uuid[],
  p_direct_permissions text[],
  p_legacy_sections public.admin_section[]
) returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_existing_is_staff boolean;
begin
  select p.is_staff into v_existing_is_staff
  from public.profiles p
  where p.id = p_user_id;

  if found and v_existing_is_staff = false then
    raise exception 'Customer profiles cannot be converted to staff accounts via invitation activation';
  end if;

  insert into public.profiles (
    id, email, full_name, phone, is_staff, account_status,
    department, invited_at, activated_at, session_version
  )
  values (
    p_user_id, lower(p_email), p_full_name, p_phone, true, 'active',
    p_department, p_invited_at, p_activated_at, 1
  )
  on conflict (id) do update set
    email = excluded.email,
    full_name = excluded.full_name,
    phone = excluded.phone,
    is_staff = true,
    account_status = 'active',
    department = excluded.department,
    invited_at = excluded.invited_at,
    activated_at = excluded.activated_at,
    session_version = coalesce(public.profiles.session_version, 1) + 1;

  delete from public.staff_user_roles where user_id = p_user_id;
  if coalesce(array_length(p_role_ids, 1), 0) > 0 then
    insert into public.staff_user_roles (user_id, role_id, assigned_by)
    select p_user_id, rid, p_invited_by
    from unnest(p_role_ids) as rid
    on conflict (user_id, role_id) do nothing;
  end if;

  delete from public.staff_permissions where user_id = p_user_id;
  if coalesce(array_length(p_direct_permissions, 1), 0) > 0 then
    insert into public.staff_permissions (user_id, permission, granted_by)
    select p_user_id, perm, p_invited_by
    from unnest(p_direct_permissions) as perm
    on conflict (user_id, permission) do nothing;
  end if;

  delete from public.staff_sections where user_id = p_user_id;
  if coalesce(array_length(p_legacy_sections, 1), 0) > 0 then
    insert into public.staff_sections (user_id, section, granted_by)
    select p_user_id, sec, p_invited_by
    from unnest(p_legacy_sections) as sec
    on conflict (user_id, section) do nothing;
  end if;

  update public.staff_invitations
  set user_id = p_user_id
  where id = p_invitation_id;
end;
$$;

create or replace function public.admin_replace_role_permissions(
  p_role_id uuid,
  p_permissions text[]
) returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  delete from public.staff_role_permissions where role_id = p_role_id;
  if coalesce(array_length(p_permissions, 1), 0) > 0 then
    insert into public.staff_role_permissions (role_id, permission)
    select p_role_id, perm
    from unnest(p_permissions) as perm
    on conflict (role_id, permission) do nothing;
  end if;
end;
$$;

-- Grant execute on new RLS helpers
grant execute on function
  public.is_active_staff(uuid),
  public.is_super_admin(uuid),
  public.legacy_section_implies_permission(public.admin_section, text),
  public.has_permission(text),
  public.my_permissions(),
  public.can_manage_banner_placement(text),
  public.can_perform_banner_action(text, text)
to anon, authenticated;

revoke execute on function
  public.prevent_activity_log_mutation(),
  public.guard_staff_role_delete(),
  public.guard_staff_invitation_write(),
  public.guard_site_banners_write_permissions(),
  public.admin_replace_staff_access(uuid, uuid, text, uuid[], text[], public.admin_section[], boolean),
  public.admin_activate_staff_account(uuid, text, text, text, text, timestamptz, timestamptz, uuid, uuid, uuid[], text[], public.admin_section[]),
  public.admin_replace_role_permissions(uuid, text[])
from public, anon, authenticated;

grant execute on function
  public.admin_replace_staff_access(uuid, uuid, text, uuid[], text[], public.admin_section[], boolean),
  public.admin_activate_staff_account(uuid, text, text, text, text, timestamptz, timestamptz, uuid, uuid, uuid[], text[], public.admin_section[]),
  public.admin_replace_role_permissions(uuid, text[])
to service_role;
