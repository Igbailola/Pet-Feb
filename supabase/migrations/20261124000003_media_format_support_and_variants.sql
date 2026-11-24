-- Pet-Feb: M13 Comprehensive Image Format Support, Media Metadata & Variants
--
-- Strictly additive & idempotent migration compatible with M1–M12 without
-- modifying M1–M11 or weakening any M12 security controls.
--   1. Expands public 'media' bucket MIME allowlist to all 9 approved raster formats
--      (excluding SVG/active content) and updates max object limit to 15 MB while
--      leaving private 'kyc-documents' untouched.
--   2. Adds public.media_assets table (per Master PRD Section 38 / 58) for image
--      dimensions, format audit metadata, and responsive/thumbnail variant tracking
--      with strict RBAC & least-privilege grants.
--   3. Adds optional dimension/variant metadata columns to public.product_images
--      while preserving all existing rows and URLs untouched.
--   4. Updates can_manage_media_folder_action() cleanly to allow projects.publish
--      on 'cms' folder (matching publishProjectAction) so server actions no longer
--      need service_role bypasses for project showcase uploads.

-- ─── 0. Pre-Flight Dependency Check ─────────────────────────────────────────

do $$
begin
  if to_regclass('storage.buckets') is null
     or to_regclass('storage.objects') is null
     or to_regclass('public.profiles') is null
     or to_regclass('public.product_images') is null
     or to_regprocedure('public.is_active_staff(uuid)') is null
     or to_regprocedure('public.has_permission(text)') is null then
    raise exception 'M13 prerequisite schema (M1–M11) is missing; aborting safely.';
  end if;
end;
$$;

-- ─── 1. Update 'media' Storage Bucket (Keep 'kyc-documents' Unchanged) ──────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'media',
  'media',
  true,
  15728640, -- 15 MB
  array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/avif',
    'image/heic',
    'image/heif',
    'image/tiff',
    'image/bmp'
  ]
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = greatest(coalesce(storage.buckets.file_size_limit, 0), excluded.file_size_limit),
      allowed_mime_types = excluded.allowed_mime_types;

-- ─── 2. Align Folder RBAC Helper With projects.publish (Preserves M12 Guards) ─

create or replace function public.can_manage_media_folder_action(
  folder text,
  p_action text default 'write'
)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_legacy_sec public.admin_section;
  v_has_explicit_rbac boolean;
begin
  if auth.uid() is null or not public.is_active_staff(auth.uid()) then
    return false;
  end if;

  if coalesce(folder, '') not in ('products', 'accessories', 'blog', 'testimonials', 'cms') then
    return false;
  end if;

  if coalesce(p_action, '') not in ('insert', 'update', 'delete', 'write') then
    return false;
  end if;

  if public.is_super_admin(auth.uid()) then
    return true;
  end if;

  case folder
    when 'products', 'accessories' then
      if p_action = 'delete' then
        if public.has_permission('products.edit') or public.has_permission('products.delete') then
          return true;
        end if;
      else
        if public.has_permission('products.create') or public.has_permission('products.edit') then
          return true;
        end if;
      end if;
      v_legacy_sec := 'products'::public.admin_section;
    when 'blog' then
      if p_action = 'delete' then
        if public.has_permission('blog.edit') or public.has_permission('blog.delete') then
          return true;
        end if;
      else
        if public.has_permission('blog.create') or public.has_permission('blog.edit') then
          return true;
        end if;
      end if;
      v_legacy_sec := 'blog'::public.admin_section;
    when 'testimonials' then
      if p_action = 'delete' then
        if public.has_permission('testimonials.edit') or public.has_permission('testimonials.delete') then
          return true;
        end if;
      else
        if public.has_permission('testimonials.create') or public.has_permission('testimonials.edit') then
          return true;
        end if;
      end if;
      v_legacy_sec := 'testimonials'::public.admin_section;
    when 'cms' then
      if public.has_permission('cms.edit')
         or public.has_permission('cms.publish')
         or public.has_permission('projects.create')
         or public.has_permission('projects.edit')
         or public.has_permission('projects.publish')
         or public.has_permission('training.manage') then
        return true;
      end if;
      v_legacy_sec := 'cms'::public.admin_section;
    else
      return false;
  end case;

  -- Preserve M12 isolation: explicit RBAC accounts never escalate via synced staff_sections.
  if to_regprocedure('public.has_explicit_non_buy_small_rbac(uuid)') is not null then
    if public.has_explicit_non_buy_small_rbac(auth.uid()) then
      return false;
    end if;
  else
    v_has_explicit_rbac :=
      exists (select 1 from public.staff_user_roles sur where sur.user_id = auth.uid())
      or exists (
        select 1
        from public.staff_permissions sp
        where sp.user_id = auth.uid()
          and sp.permission not like 'buy_small.%'
      );
    if v_has_explicit_rbac then
      return false;
    end if;
  end if;

  return exists (
    select 1
    from public.staff_sections ss
    where ss.user_id = auth.uid()
      and ss.section = v_legacy_sec
  );
end;
$$;

revoke all on function public.can_manage_media_folder_action(text, text) from public, anon;
grant execute on function public.can_manage_media_folder_action(text, text) to authenticated, service_role;

-- ─── 3. Additive Product Image Variant/Dimension Columns ───────────────────

alter table public.product_images
  add column if not exists thumbnail_url text,
  add column if not exists mobile_url text,
  add column if not exists width integer,
  add column if not exists height integer,
  add column if not exists mime_type text,
  add column if not exists size_bytes integer;

-- ─── 4. Additive CMS Media Library Registry (public.media_assets) ─────────

create table if not exists public.media_assets (
  id                  uuid primary key default gen_random_uuid(),
  bucket_id           text not null default 'media' check (bucket_id = 'media'),
  folder              text not null,
  storage_path        text not null unique,
  public_url          text not null,
  thumbnail_path      text,
  thumbnail_url       text,
  mobile_path         text,
  mobile_url          text,
  original_filename   text,
  original_format     text not null,
  original_mime_type  text,
  original_size_bytes integer not null check (original_size_bytes > 0),
  output_format       text not null,
  output_mime_type    text not null check (output_mime_type ~ '^image/(jpeg|png|webp|gif|avif)$'),
  output_size_bytes   integer not null check (output_size_bytes > 0),
  width               integer not null check (width > 0),
  height              integer not null check (height > 0),
  is_animated         boolean not null default false,
  alt_text            text,
  entity_type         text,
  entity_id           text,
  uploaded_by         uuid references public.profiles(id) on delete set null,
  created_at          timestamptz not null default now()
);

create index if not exists idx_media_assets_folder_created
  on public.media_assets (folder, created_at desc);

create index if not exists idx_media_assets_entity
  on public.media_assets (entity_type, entity_id, created_at desc);

alter table public.media_assets enable row level security;

revoke all on public.media_assets from public, anon, authenticated;
grant select, insert, delete on public.media_assets to authenticated;
grant all on public.media_assets to service_role;

drop policy if exists media_assets_staff_select on public.media_assets;
create policy media_assets_staff_select on public.media_assets for select to authenticated
  using (
    public.is_active_staff(auth.uid()) and (
      public.is_super_admin(auth.uid())
      or public.has_permission('products.view')
      or public.has_permission('inventory.view')
      or public.has_permission('blog.view')
      or public.has_permission('testimonials.view')
      or public.has_permission('cms.view')
      or public.has_permission('projects.view')
      or public.has_permission('training.view')
      or public.has_permission('banners.view')
      or (
        not exists (select 1 from public.staff_user_roles sur where sur.user_id = auth.uid())
        and not exists (
          select 1 from public.staff_permissions sp
          where sp.user_id = auth.uid() and sp.permission not like 'buy_small.%'
        )
        and exists (select 1 from public.staff_sections ss where ss.user_id = auth.uid())
      )
    )
  );

drop policy if exists media_assets_staff_insert on public.media_assets;
create policy media_assets_staff_insert on public.media_assets for insert to authenticated
  with check (
    public.is_active_staff(auth.uid())
    and (uploaded_by is null or uploaded_by = auth.uid())
    and (
      case
        when split_part(storage_path, '/', 1) = 'banners' then
          storage_path ~ '^banners/[^/]+/[^/]+'
          and (
            public.can_perform_banner_action(split_part(storage_path, '/', 2), 'create')
            or public.can_perform_banner_action(split_part(storage_path, '/', 2), 'edit')
          )
        else
          public.can_manage_media_folder_action(split_part(storage_path, '/', 1), 'insert')
      end
    )
  );

drop policy if exists media_assets_staff_delete on public.media_assets;
create policy media_assets_staff_delete on public.media_assets for delete to authenticated
  using (
    public.is_active_staff(auth.uid())
    and (
      case
        when split_part(storage_path, '/', 1) = 'banners' then
          storage_path ~ '^banners/[^/]+/[^/]+'
          and public.can_perform_banner_action(split_part(storage_path, '/', 2), 'publish')
        else
          public.can_manage_media_folder_action(split_part(storage_path, '/', 1), 'delete')
      end
    )
  );
