-- Pet-Feb: Banner placements, published snapshot isolation, immutable version history, and storage RLS
-- Strictly additive migration preserving existing tables, policies, and legacy content.

-- ─── 1. Helper: RBAC Authorization per Banner Placement ──────────────────────

create or replace function public.can_manage_banner_placement(p_key text)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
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

  if public.has_all_sections() then
    return true;
  end if;

  case p_key
    when 'home.hero', 'home.training_cta', 'about.hero', 'contact.hero', 'support.hero' then
      return public.has_section('cms');
    when 'shop.hero', 'shop.promo_carousel', 'cart.hero' then
      return public.has_section('products');
    when 'blog.training_cta' then
      return public.has_section('blog');
    when 'training.hero', 'installation.hero', 'projects.training_cta', 'track_order.hero' then
      return public.has_section('other_updates');
    when 'buy_small.hero' then
      return public.has_section('other_updates') or public.has_permission('buy_small.manage');
    else
      return false;
  end case;
end;
$$;

revoke all on function public.can_manage_banner_placement(text) from public;
grant execute on function public.can_manage_banner_placement(text) to authenticated;

-- ─── 2. Tables: site_banners (admin draft+live) & published_banners (public read) ─

create table if not exists public.site_banners (
  placement_key text primary key check (
    placement_key in (
      'home.hero',
      'home.training_cta',
      'shop.hero',
      'shop.promo_carousel',
      'buy_small.hero',
      'training.hero',
      'installation.hero',
      'projects.training_cta',
      'blog.training_cta',
      'about.hero',
      'contact.hero',
      'support.hero',
      'cart.hero',
      'track_order.hero'
    )
  ),

  -- Draft slot (visible ONLY to authorized banner administrators)
  draft_desktop_url text,
  draft_desktop_storage_path text,
  draft_desktop_mime_type text,
  draft_desktop_size_bytes integer,
  draft_desktop_width integer,
  draft_desktop_height integer,
  draft_desktop_is_animated boolean not null default false,

  draft_mobile_url text,
  draft_mobile_storage_path text,
  draft_mobile_mime_type text,
  draft_mobile_size_bytes integer,
  draft_mobile_width integer,
  draft_mobile_height integer,
  draft_mobile_is_animated boolean not null default false,

  draft_alt_text text,
  draft_cta_label text,
  draft_cta_url text,

  -- Published snapshot (only populated on explicit Publish; cleared on Unpublish / Restore Default)
  published_desktop_url text,
  published_desktop_storage_path text,
  published_desktop_mime_type text,
  published_desktop_size_bytes integer,
  published_desktop_width integer,
  published_desktop_height integer,
  published_desktop_is_animated boolean not null default false,

  published_mobile_url text,
  published_mobile_storage_path text,
  published_mobile_mime_type text,
  published_mobile_size_bytes integer,
  published_mobile_width integer,
  published_mobile_height integer,
  published_mobile_is_animated boolean not null default false,

  published_alt_text text,
  published_cta_label text,
  published_cta_url text,

  is_published boolean not null default false,
  has_unpublished_changes boolean not null default false,

  updated_by uuid references public.profiles(id) on delete set null,
  updated_by_name text,
  updated_at timestamptz not null default now(),
  published_by uuid references public.profiles(id) on delete set null,
  published_by_name text,
  published_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.published_banners (
  placement_key text primary key references public.site_banners(placement_key) on delete cascade,
  desktop_url text not null,
  desktop_mime_type text,
  desktop_width integer,
  desktop_height integer,
  desktop_is_animated boolean not null default false,
  mobile_url text,
  mobile_mime_type text,
  mobile_width integer,
  mobile_height integer,
  mobile_is_animated boolean not null default false,
  alt_text text,
  cta_label text,
  cta_url text,
  published_at timestamptz not null default now()
);

create table if not exists public.banner_versions (
  id uuid primary key default gen_random_uuid(),
  placement_key text not null references public.site_banners(placement_key) on delete cascade,
  version_number integer not null default 1,
  action_type text not null check (
    action_type in (
      'uploaded',
      'draft_saved',
      'published',
      'unpublished',
      'restored_version',
      'restored_default'
    )
  ),
  desktop_url text,
  desktop_storage_path text,
  desktop_mime_type text,
  desktop_size_bytes integer,
  desktop_width integer,
  desktop_height integer,
  desktop_is_animated boolean not null default false,
  mobile_url text,
  mobile_storage_path text,
  mobile_mime_type text,
  mobile_size_bytes integer,
  mobile_width integer,
  mobile_height integer,
  mobile_is_animated boolean not null default false,
  alt_text text,
  cta_label text,
  cta_url text,
  status text not null check (status in ('draft', 'published')),
  created_by uuid references public.profiles(id) on delete set null,
  created_by_name text,
  created_at timestamptz not null default now(),
  notes text,
  constraint banner_versions_placement_version_unique unique (placement_key, version_number)
);

create index if not exists idx_banner_versions_placement_created
  on public.banner_versions (placement_key, version_number desc, created_at desc);

-- ─── 3. Triggers: updated_at, published_banners sync, immutable version log ─

create or replace function public.set_site_banners_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_site_banners_updated_at on public.site_banners;
create trigger trg_site_banners_updated_at
  before update on public.site_banners
  for each row execute function public.set_site_banners_updated_at();

create or replace function public.sync_published_banner()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'DELETE' then
    delete from public.published_banners where placement_key = old.placement_key;
    return old;
  end if;

  if new.is_published and new.published_desktop_url is not null and btrim(new.published_desktop_url) <> '' then
    insert into public.published_banners (
      placement_key,
      desktop_url,
      desktop_mime_type,
      desktop_width,
      desktop_height,
      desktop_is_animated,
      mobile_url,
      mobile_mime_type,
      mobile_width,
      mobile_height,
      mobile_is_animated,
      alt_text,
      cta_label,
      cta_url,
      published_at
    ) values (
      new.placement_key,
      new.published_desktop_url,
      new.published_desktop_mime_type,
      new.published_desktop_width,
      new.published_desktop_height,
      coalesce(new.published_desktop_is_animated, false),
      nullif(btrim(coalesce(new.published_mobile_url, '')), ''),
      new.published_mobile_mime_type,
      new.published_mobile_width,
      new.published_mobile_height,
      coalesce(new.published_mobile_is_animated, false),
      new.published_alt_text,
      new.published_cta_label,
      new.published_cta_url,
      coalesce(new.published_at, now())
    )
    on conflict (placement_key) do update set
      desktop_url = excluded.desktop_url,
      desktop_mime_type = excluded.desktop_mime_type,
      desktop_width = excluded.desktop_width,
      desktop_height = excluded.desktop_height,
      desktop_is_animated = excluded.desktop_is_animated,
      mobile_url = excluded.mobile_url,
      mobile_mime_type = excluded.mobile_mime_type,
      mobile_width = excluded.mobile_width,
      mobile_height = excluded.mobile_height,
      mobile_is_animated = excluded.mobile_is_animated,
      alt_text = excluded.alt_text,
      cta_label = excluded.cta_label,
      cta_url = excluded.cta_url,
      published_at = excluded.published_at;
  else
    delete from public.published_banners where placement_key = new.placement_key;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_sync_published_banner on public.site_banners;
create trigger trg_sync_published_banner
  after insert or update or delete on public.site_banners
  for each row execute function public.sync_published_banner();

create or replace function public.assign_banner_version_number()
returns trigger
language plpgsql
as $$
declare
  next_ver integer;
begin
  select coalesce(max(version_number), 0) + 1
    into next_ver
    from public.banner_versions
   where placement_key = new.placement_key;
  new.version_number := next_ver;
  return new;
end;
$$;

drop trigger if exists trg_assign_banner_version_number on public.banner_versions;
create trigger trg_assign_banner_version_number
  before insert on public.banner_versions
  for each row execute function public.assign_banner_version_number();

create or replace function public.prevent_banner_version_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'banner_versions is an append-only audit history and cannot be updated or deleted';
end;
$$;

drop trigger if exists trg_banner_versions_immutable on public.banner_versions;
create trigger trg_banner_versions_immutable
  before update or delete on public.banner_versions
  for each row execute function public.prevent_banner_version_mutation();

-- ─── 4. Row-Level Security & Least-Privilege Grants ─────────────────────────

alter table public.site_banners enable row level security;
alter table public.published_banners enable row level security;
alter table public.banner_versions enable row level security;

revoke all on public.site_banners from anon, authenticated;
grant select, insert, update on public.site_banners to authenticated;

drop policy if exists site_banners_staff_select on public.site_banners;
create policy site_banners_staff_select on public.site_banners
  for select to authenticated
  using (public.can_manage_banner_placement(placement_key));

drop policy if exists site_banners_staff_insert on public.site_banners;
create policy site_banners_staff_insert on public.site_banners
  for insert to authenticated
  with check (public.can_manage_banner_placement(placement_key));

drop policy if exists site_banners_staff_update on public.site_banners;
create policy site_banners_staff_update on public.site_banners
  for update to authenticated
  using (public.can_manage_banner_placement(placement_key))
  with check (public.can_manage_banner_placement(placement_key));

-- published_banners: public read-only view table (contains ZERO draft fields)
revoke all on public.published_banners from anon, authenticated;
grant select on public.published_banners to anon, authenticated;

drop policy if exists published_banners_public_read on public.published_banners;
create policy published_banners_public_read on public.published_banners
  for select to anon, authenticated
  using (true);

-- banner_versions: append-only for authorized placement managers
revoke all on public.banner_versions from anon, authenticated;
grant select, insert on public.banner_versions to authenticated;

drop policy if exists banner_versions_staff_select on public.banner_versions;
create policy banner_versions_staff_select on public.banner_versions
  for select to authenticated
  using (public.can_manage_banner_placement(placement_key));

drop policy if exists banner_versions_staff_insert on public.banner_versions;
create policy banner_versions_staff_insert on public.banner_versions
  for insert to authenticated
  with check (
    public.can_manage_banner_placement(placement_key)
    and (created_by is null or created_by = auth.uid())
  );

-- Allow banner managers (including buy_small.manage managing buy_small.hero) to insert banner activity logs
drop policy if exists activity_logs_insert_banner_managers on public.activity_logs;
create policy activity_logs_insert_banner_managers on public.activity_logs
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and entity_type = 'banner'
    and entity_id is not null
    and public.can_manage_banner_placement(entity_id)
  );

-- ─── 5. Seed the 14 Canonical Placements (Default State: Not Overridden) ────

insert into public.site_banners (placement_key, is_published, has_unpublished_changes)
values
  ('home.hero', false, false),
  ('home.training_cta', false, false),
  ('shop.hero', false, false),
  ('shop.promo_carousel', false, false),
  ('buy_small.hero', false, false),
  ('training.hero', false, false),
  ('installation.hero', false, false),
  ('projects.training_cta', false, false),
  ('blog.training_cta', false, false),
  ('about.hero', false, false),
  ('contact.hero', false, false),
  ('support.hero', false, false),
  ('cart.hero', false, false),
  ('track_order.hero', false, false)
on conflict (placement_key) do nothing;

-- ─── 6. Storage Bucket Update (10 MB for Animated GIFs) & Placement RLS ─────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'media',
  'media',
  true,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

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
      and public.can_manage_banner_placement(parts[2]);
  end if;
  return public.can_manage_media_folder(parts[1]);
end;
$$;

revoke all on function public.can_manage_media_object(text) from public;
grant execute on function public.can_manage_media_object(text) to authenticated;

drop policy if exists media_staff_insert on storage.objects;
create policy media_staff_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.can_manage_media_object(name));

drop policy if exists media_staff_update on storage.objects;
create policy media_staff_update on storage.objects for update to authenticated
  using (bucket_id = 'media' and public.can_manage_media_object(name))
  with check (bucket_id = 'media' and public.can_manage_media_object(name));

drop policy if exists media_staff_delete on storage.objects;
create policy media_staff_delete on storage.objects for delete to authenticated
  using (bucket_id = 'media' and public.can_manage_media_object(name));
