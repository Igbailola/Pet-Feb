-- Pet-Feb: M12 Security Hardening — SECURITY DEFINER Trigger Fix, M8/M9 Least-Privilege Grants,
-- View-Only Write Separation, and Function Privilege Hardening.
--
-- Strictly additive & idempotent migration following M1–M11 without modifying M1–M11 or touching data.
-- Addresses findings from the Second-Pass Permanent Database Safety Review:
--   1. Fixes SECURITY DEFINER + current_user bypass in guard_profile_update(),
--      guard_site_banners_write_permissions(), and guard_staff_invitation_write() by converting them
--      to SECURITY INVOKER so PostgreSQL current_user reflects the actual calling role cleanly.
--   2. Rebuilds explicit least-privilege grants across M8, M9, M10, M11 tables and public sequences
--      to close Supabase pg_default_acl table-wide UPDATE and TRUNCATE/TRIGGER/REFERENCES exposure.
--   3. Separates *.view permissions from writes on product_images, accessories, product_accessories,
--      non-banner media storage folders, and profiles_update_reviewer while keeping pure legacy staff_sections working.
--   4. Pins search_path and revokes unneeded PUBLIC/anon EXECUTE grants on trigger/helper functions.

-- ─── 0. Pre-Flight Dependency Guard (Fail Safely If M1–M11 Prerequisites Missing) ─

do $$
begin
  if to_regclass('public.profiles') is null
     or to_regclass('public.staff_sections') is null
     or to_regclass('public.staff_permissions') is null
     or to_regclass('public.buy_small_applications') is null
     or to_regclass('public.buy_small_notifications') is null
     or to_regclass('public.payment_webhook_events') is null
     or to_regclass('public.verification_events') is null
     or to_regclass('public.site_banners') is null
     or to_regclass('public.published_banners') is null
     or to_regclass('public.banner_versions') is null
     or to_regclass('public.staff_roles') is null
     or to_regclass('public.staff_user_roles') is null
     or to_regclass('public.staff_invitations') is null
     or to_regclass('storage.objects') is null
     or to_regclass('storage.buckets') is null then
    raise exception 'M12 prerequisite tables (M1–M11) are missing; aborting hardening safely.';
  end if;

  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'profiles'
      and column_name = 'session_version'
  ) then
    raise exception 'M12 prerequisite column public.profiles.session_version (M11) is missing; aborting cleanly.';
  end if;

  if to_regprocedure('public.has_permission(text)') is null
     or to_regprocedure('public.is_active_staff(uuid)') is null
     or to_regprocedure('public.is_super_admin(uuid)') is null
     or to_regprocedure('public.can_perform_banner_action(text,text)') is null then
    raise exception 'M12 prerequisite authorization functions (M8/M11) are missing; aborting safely.';
  end if;
end;
$$;

-- ─── 1. Correct Trigger Authorization Guards (SECURITY INVOKER — Real Caller Role) ─
--
-- Why SECURITY INVOKER:
-- In PostgreSQL, inside a SECURITY DEFINER function owned by `postgres`, `current_user` ALWAYS
-- evaluates to `'postgres'` rather than the invoking role (`authenticated` or `anon`).
-- Switching these guard triggers to SECURITY INVOKER ensures `current_user` reliably identifies
-- whether the caller is a real database superuser/service role (`postgres`, `service_role`,
-- `supabase_admin` — including trusted server-owned SECURITY DEFINER functions like
-- `sync_verification_status()` or `admin_activate_staff_account()`) or a client session
-- (`authenticated` / `anon`), which PostgreSQL prevents from spoofing via `SET ROLE`.

create or replace function public.guard_profile_update() returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  -- Only privileged server roles or SECURITY DEFINER functions owned by postgres
  -- (including sync_verification_status()) may update verification_status / staff fields.
  -- Ordinary authenticated/anon sessions cannot assume these roles in PostgreSQL.
  if current_user in ('postgres', 'service_role', 'supabase_admin') then
    return new;
  end if;

  -- Enforce immutable staff, lifecycle, and session security fields.
  if new.is_staff is distinct from old.is_staff then
    raise exception 'is_staff can only be changed by the service role';
  end if;

  if new.account_status is distinct from old.account_status
     or new.department is distinct from old.department
     or new.session_version is distinct from old.session_version
     or new.invited_at is distinct from old.invited_at
     or new.activated_at is distinct from old.activated_at
     or new.suspended_at is distinct from old.suspended_at
     or new.deactivated_at is distinct from old.deactivated_at
     or new.status_reason is distinct from old.status_reason
     or new.last_login_at is distinct from old.last_login_at
     or new.last_activity_at is distinct from old.last_activity_at then
    raise exception 'Staff account status and metadata can only be changed via Super Admin service actions';
  end if;

  -- L-4: Removed redundant `petfeb.verification_sync` GUC bypass; sync_verification_status()
  -- runs as SECURITY DEFINER owner `postgres` and already passes via current_user check above.
  if new.verification_status is distinct from old.verification_status
     and (
       auth.uid() is null
       or (
         not public.has_permission('verifications.approve')
         and not public.has_permission('verifications.reject')
       )
     ) then
    raise exception 'verification_status can only be changed by authorized verification officers';
  end if;

  return new;
end;
$$;

create or replace function public.guard_site_banners_write_permissions() returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_target_key text;
  v_can_create boolean;
  v_can_edit boolean;
  v_can_publish boolean;
  v_can_restore boolean;
  v_publish_changed boolean;
  v_draft_content_changed boolean;
  v_flag_changed boolean;
  v_is_reset_to_default boolean;
  v_expected_desktop_url text;
  v_expected_desktop_path text;
  v_expected_desktop_mime text;
  v_expected_desktop_size integer;
  v_expected_desktop_w integer;
  v_expected_desktop_h integer;
  v_expected_desktop_anim boolean;
  v_expected_mobile_url text;
  v_expected_mobile_path text;
  v_expected_mobile_mime text;
  v_expected_mobile_size integer;
  v_expected_mobile_w integer;
  v_expected_mobile_h integer;
  v_expected_mobile_anim boolean;
  v_restores_from_version boolean;
begin
  -- Trusted service_role / postgres / supabase_admin server contexts may write directly.
  if current_user in ('postgres', 'service_role', 'supabase_admin') then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  -- Never allow unauthenticated or inactive staff sessions to mutate site_banners.
  if auth.uid() is null or not public.is_active_staff(auth.uid()) then
    raise exception 'Active staff authentication required to modify banner placements';
  end if;

  if public.is_super_admin(auth.uid()) then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  -- H-1: Do not allow banners.restore (or non-Super-Admin authenticated callers) to DELETE
  -- site_banners rows, which would cascade-delete published_banners entries.
  if tg_op = 'DELETE' then
    raise exception 'Insufficient permission to delete banner placements';
  end if;

  v_target_key := new.placement_key;
  v_can_create := public.can_perform_banner_action(v_target_key, 'create');
  v_can_edit := public.can_perform_banner_action(v_target_key, 'edit');
  v_can_publish := public.can_perform_banner_action(v_target_key, 'publish');
  v_can_restore := public.can_perform_banner_action(v_target_key, 'restore');

  if tg_op = 'INSERT' then
    -- L-1 + H-1: Check EVERY published column on INSERT and require banners.publish (never banners.restore).
    v_publish_changed :=
      coalesce(new.is_published, false) = true
      or new.published_desktop_url is not null
      or new.published_desktop_storage_path is not null
      or new.published_desktop_mime_type is not null
      or new.published_desktop_size_bytes is not null
      or new.published_desktop_width is not null
      or new.published_desktop_height is not null
      or coalesce(new.published_desktop_is_animated, false) = true
      or new.published_mobile_url is not null
      or new.published_mobile_storage_path is not null
      or new.published_mobile_mime_type is not null
      or new.published_mobile_size_bytes is not null
      or new.published_mobile_width is not null
      or new.published_mobile_height is not null
      or coalesce(new.published_mobile_is_animated, false) = true
      or new.published_alt_text is not null
      or new.published_cta_label is not null
      or new.published_cta_url is not null
      or new.published_by is not null
      or new.published_by_name is not null
      or new.published_at is not null;

    if not (v_can_create or v_can_edit) then
      raise exception 'Insufficient permission to initialize banner placement';
    end if;

    if v_publish_changed and not v_can_publish then
      raise exception 'Insufficient permission to publish banner placements on insert';
    end if;

    return new;
  end if;

  if new.placement_key is distinct from old.placement_key then
    raise exception 'placement_key cannot be changed';
  end if;

  -- Check EVERY live published field + publication flag.
  v_publish_changed :=
    new.is_published is distinct from old.is_published
    or new.published_desktop_url is distinct from old.published_desktop_url
    or new.published_desktop_storage_path is distinct from old.published_desktop_storage_path
    or new.published_desktop_mime_type is distinct from old.published_desktop_mime_type
    or new.published_desktop_size_bytes is distinct from old.published_desktop_size_bytes
    or new.published_desktop_width is distinct from old.published_desktop_width
    or new.published_desktop_height is distinct from old.published_desktop_height
    or new.published_desktop_is_animated is distinct from old.published_desktop_is_animated
    or new.published_mobile_url is distinct from old.published_mobile_url
    or new.published_mobile_storage_path is distinct from old.published_mobile_storage_path
    or new.published_mobile_mime_type is distinct from old.published_mobile_mime_type
    or new.published_mobile_size_bytes is distinct from old.published_mobile_size_bytes
    or new.published_mobile_width is distinct from old.published_mobile_width
    or new.published_mobile_height is distinct from old.published_mobile_height
    or new.published_mobile_is_animated is distinct from old.published_mobile_is_animated
    or new.published_alt_text is distinct from old.published_alt_text
    or new.published_cta_label is distinct from old.published_cta_label
    or new.published_cta_url is distinct from old.published_cta_url
    or new.published_by is distinct from old.published_by
    or new.published_by_name is distinct from old.published_by_name
    or new.published_at is distinct from old.published_at;

  v_draft_content_changed :=
    new.draft_desktop_url is distinct from old.draft_desktop_url
    or new.draft_desktop_storage_path is distinct from old.draft_desktop_storage_path
    or new.draft_desktop_mime_type is distinct from old.draft_desktop_mime_type
    or new.draft_desktop_size_bytes is distinct from old.draft_desktop_size_bytes
    or new.draft_desktop_width is distinct from old.draft_desktop_width
    or new.draft_desktop_height is distinct from old.draft_desktop_height
    or new.draft_desktop_is_animated is distinct from old.draft_desktop_is_animated
    or new.draft_mobile_url is distinct from old.draft_mobile_url
    or new.draft_mobile_storage_path is distinct from old.draft_mobile_storage_path
    or new.draft_mobile_mime_type is distinct from old.draft_mobile_mime_type
    or new.draft_mobile_size_bytes is distinct from old.draft_mobile_size_bytes
    or new.draft_mobile_width is distinct from old.draft_mobile_width
    or new.draft_mobile_height is distinct from old.draft_mobile_height
    or new.draft_mobile_is_animated is distinct from old.draft_mobile_is_animated
    or new.draft_alt_text is distinct from old.draft_alt_text
    or new.draft_cta_label is distinct from old.draft_cta_label
    or new.draft_cta_url is distinct from old.draft_cta_url;

  v_flag_changed := new.has_unpublished_changes is distinct from old.has_unpublished_changes;

  -- Exact shape of a full reset back to the built-in default (unpublishes & clears all custom assets).
  v_is_reset_to_default :=
    coalesce(new.is_published, false) = false
    and coalesce(new.has_unpublished_changes, false) = false
    and new.draft_desktop_url is null
    and new.draft_desktop_storage_path is null
    and new.draft_desktop_mime_type is null
    and new.draft_desktop_size_bytes is null
    and new.draft_desktop_width is null
    and new.draft_desktop_height is null
    and coalesce(new.draft_desktop_is_animated, false) = false
    and new.draft_mobile_url is null
    and new.draft_mobile_storage_path is null
    and new.draft_mobile_mime_type is null
    and new.draft_mobile_size_bytes is null
    and new.draft_mobile_width is null
    and new.draft_mobile_height is null
    and coalesce(new.draft_mobile_is_animated, false) = false
    and new.draft_alt_text is null
    and new.draft_cta_label is null
    and new.draft_cta_url is null
    and new.published_desktop_url is null
    and new.published_desktop_storage_path is null
    and new.published_desktop_mime_type is null
    and new.published_desktop_size_bytes is null
    and new.published_desktop_width is null
    and new.published_desktop_height is null
    and coalesce(new.published_desktop_is_animated, false) = false
    and new.published_mobile_url is null
    and new.published_mobile_storage_path is null
    and new.published_mobile_mime_type is null
    and new.published_mobile_size_bytes is null
    and new.published_mobile_width is null
    and new.published_mobile_height is null
    and coalesce(new.published_mobile_is_animated, false) = false
    and new.published_alt_text is null
    and new.published_cta_label is null
    and new.published_cta_url is null
    and (new.published_by is null or new.published_by is not distinct from old.published_by)
    and (new.published_by_name is null or new.published_by_name is not distinct from old.published_by_name)
    and (new.published_at is null or new.published_at is not distinct from old.published_at);

  -- H-1: Publication changes require banners.publish (banners.restore may ONLY clear everything to built-in default).
  if v_publish_changed then
    if not (v_can_publish or (v_can_restore and v_is_reset_to_default)) then
      raise exception 'Insufficient permission to publish or modify live banner state';
    end if;
  end if;

  -- M-1 + H-1: Strict separation between draft authoring (create/edit), version restore (restore),
  -- and publishing (publish). Neither publish-only nor publish+restore without create/edit
  -- may inject arbitrary unapproved URLs into draft_* or published_*.
  if not (v_can_create or v_can_edit) then
    if v_draft_content_changed then
      if v_can_restore then
        v_restores_from_version := exists (
          select 1
          from public.banner_versions bv
          where bv.placement_key = v_target_key
            and bv.desktop_url is not distinct from new.draft_desktop_url
            and bv.desktop_storage_path is not distinct from new.draft_desktop_storage_path
            and bv.desktop_mime_type is not distinct from new.draft_desktop_mime_type
            and bv.desktop_size_bytes is not distinct from new.draft_desktop_size_bytes
            and bv.desktop_width is not distinct from new.draft_desktop_width
            and bv.desktop_height is not distinct from new.draft_desktop_height
            and coalesce(bv.desktop_is_animated, false) is not distinct from coalesce(new.draft_desktop_is_animated, false)
            and bv.mobile_url is not distinct from new.draft_mobile_url
            and bv.mobile_storage_path is not distinct from new.draft_mobile_storage_path
            and bv.mobile_mime_type is not distinct from new.draft_mobile_mime_type
            and bv.mobile_size_bytes is not distinct from new.draft_mobile_size_bytes
            and bv.mobile_width is not distinct from new.draft_mobile_width
            and bv.mobile_height is not distinct from new.draft_mobile_height
            and coalesce(bv.mobile_is_animated, false) is not distinct from coalesce(new.draft_mobile_is_animated, false)
            and bv.alt_text is not distinct from new.draft_alt_text
            and (bv.cta_label is not distinct from new.draft_cta_label or new.draft_cta_label is null)
            and (bv.cta_url is not distinct from new.draft_cta_url or new.draft_cta_url is null)
        );
        if not (v_is_reset_to_default or v_restores_from_version) then
          raise exception 'banners.restore may only restore saved version history into draft or reset to built-in default';
        end if;
      elsif v_can_publish
            and not v_is_reset_to_default
            and coalesce(new.is_published, false) = false
            and nullif(btrim(coalesce(old.draft_desktop_url, '')), '') is null
            and nullif(btrim(coalesce(old.published_desktop_url, '')), '') is not null
            and new.draft_desktop_url is not distinct from old.published_desktop_url
            and new.draft_desktop_storage_path is not distinct from old.published_desktop_storage_path
            and new.draft_desktop_mime_type is not distinct from old.published_desktop_mime_type
            and new.draft_desktop_size_bytes is not distinct from old.published_desktop_size_bytes
            and new.draft_desktop_width is not distinct from old.published_desktop_width
            and new.draft_desktop_height is not distinct from old.published_desktop_height
            and coalesce(new.draft_desktop_is_animated, false) is not distinct from coalesce(old.published_desktop_is_animated, false)
            and new.draft_mobile_url is not distinct from old.published_mobile_url
            and new.draft_mobile_storage_path is not distinct from old.published_mobile_storage_path
            and new.draft_mobile_mime_type is not distinct from old.published_mobile_mime_type
            and new.draft_mobile_size_bytes is not distinct from old.published_mobile_size_bytes
            and new.draft_mobile_width is not distinct from old.published_mobile_width
            and new.draft_mobile_height is not distinct from old.published_mobile_height
            and coalesce(new.draft_mobile_is_animated, false) is not distinct from coalesce(old.published_mobile_is_animated, false)
            and new.draft_alt_text is not distinct from old.published_alt_text
            and new.draft_cta_label is not distinct from old.published_cta_label
            and new.draft_cta_url is not distinct from old.published_cta_url then
        null; -- Permitted unpublish fallback preserving previously live assets into draft
      else
        if v_can_publish then
          raise exception 'banners.publish cannot modify draft banner assets, alt text, or CTA URLs without banners.edit';
        end if;
        raise exception 'Insufficient permission to modify banner drafts';
      end if;
    end if;

    if v_publish_changed and not (v_can_restore and v_is_reset_to_default) then
      if coalesce(new.is_published, false) = true then
        -- Expected approved snapshot comes from validated new.draft_* (unchanged old.draft_* or
        -- validated immutable banner_versions restore), else fallback to existing old.published_*.
        if nullif(btrim(coalesce(new.draft_desktop_url, '')), '') is not null then
          v_expected_desktop_url := new.draft_desktop_url;
          v_expected_desktop_path := new.draft_desktop_storage_path;
          v_expected_desktop_mime := new.draft_desktop_mime_type;
          v_expected_desktop_size := new.draft_desktop_size_bytes;
          v_expected_desktop_w := new.draft_desktop_width;
          v_expected_desktop_h := new.draft_desktop_height;
          v_expected_desktop_anim := coalesce(new.draft_desktop_is_animated, false);
        else
          v_expected_desktop_url := old.published_desktop_url;
          v_expected_desktop_path := old.published_desktop_storage_path;
          v_expected_desktop_mime := old.published_desktop_mime_type;
          v_expected_desktop_size := old.published_desktop_size_bytes;
          v_expected_desktop_w := old.published_desktop_width;
          v_expected_desktop_h := old.published_desktop_height;
          v_expected_desktop_anim := coalesce(old.published_desktop_is_animated, false);
        end if;

        if nullif(btrim(coalesce(new.draft_mobile_url, '')), '') is not null then
          v_expected_mobile_url := new.draft_mobile_url;
          v_expected_mobile_path := new.draft_mobile_storage_path;
          v_expected_mobile_mime := new.draft_mobile_mime_type;
          v_expected_mobile_size := new.draft_mobile_size_bytes;
          v_expected_mobile_w := new.draft_mobile_width;
          v_expected_mobile_h := new.draft_mobile_height;
          v_expected_mobile_anim := coalesce(new.draft_mobile_is_animated, false);
        else
          v_expected_mobile_url := old.published_mobile_url;
          v_expected_mobile_path := old.published_mobile_storage_path;
          v_expected_mobile_mime := old.published_mobile_mime_type;
          v_expected_mobile_size := old.published_mobile_size_bytes;
          v_expected_mobile_w := old.published_mobile_width;
          v_expected_mobile_h := old.published_mobile_height;
          v_expected_mobile_anim := coalesce(old.published_mobile_is_animated, false);
        end if;

        if new.published_desktop_url is distinct from v_expected_desktop_url
           or nullif(btrim(coalesce(new.published_desktop_url, '')), '') is null
           or new.published_desktop_storage_path is distinct from v_expected_desktop_path
           or new.published_desktop_mime_type is distinct from v_expected_desktop_mime
           or new.published_desktop_size_bytes is distinct from v_expected_desktop_size
           or new.published_desktop_width is distinct from v_expected_desktop_w
           or new.published_desktop_height is distinct from v_expected_desktop_h
           or coalesce(new.published_desktop_is_animated, false) is distinct from v_expected_desktop_anim
           or new.published_mobile_url is distinct from v_expected_mobile_url
           or new.published_mobile_storage_path is distinct from v_expected_mobile_path
           or new.published_mobile_mime_type is distinct from v_expected_mobile_mime
           or new.published_mobile_size_bytes is distinct from v_expected_mobile_size
           or new.published_mobile_width is distinct from v_expected_mobile_w
           or new.published_mobile_height is distinct from v_expected_mobile_h
           or coalesce(new.published_mobile_is_animated, false) is distinct from v_expected_mobile_anim
           or (
             new.published_alt_text is distinct from coalesce(new.draft_alt_text, old.published_alt_text)
             and new.published_alt_text is distinct from old.published_alt_text
           )
           or (
             new.published_cta_label is distinct from coalesce(new.draft_cta_label, old.published_cta_label)
             and new.published_cta_label is distinct from old.published_cta_label
           )
           or (
             new.published_cta_url is distinct from coalesce(new.draft_cta_url, old.published_cta_url)
             and new.published_cta_url is distinct from old.published_cta_url
           ) then
          raise exception 'banners.publish cannot inject unapproved external asset or CTA URLs during publish';
        end if;

        if v_flag_changed and coalesce(new.has_unpublished_changes, false) <> false then
          raise exception 'Invalid has_unpublished_changes flag state during publish';
        end if;
      else
        if new.published_desktop_url is not null
           or new.published_desktop_storage_path is not null
           or new.published_desktop_mime_type is not null
           or new.published_desktop_size_bytes is not null
           or new.published_desktop_width is not null
           or new.published_desktop_height is not null
           or coalesce(new.published_desktop_is_animated, false) = true
           or new.published_mobile_url is not null
           or new.published_mobile_storage_path is not null
           or new.published_mobile_mime_type is not null
           or new.published_mobile_size_bytes is not null
           or new.published_mobile_width is not null
           or new.published_mobile_height is not null
           or coalesce(new.published_mobile_is_animated, false) = true
           or new.published_alt_text is not null
           or new.published_cta_label is not null
           or new.published_cta_url is not null then
          raise exception 'Unpublishing requires clearing published banner metadata cleanly';
        end if;

        if v_flag_changed and new.has_unpublished_changes is distinct from (
          nullif(btrim(coalesce(new.draft_desktop_url, '')), '') is not null
        ) then
          raise exception 'Invalid has_unpublished_changes flag state during unpublish';
        end if;
      end if;
    elsif not v_draft_content_changed and v_flag_changed then
      if not v_can_restore then
        raise exception 'Insufficient permission to modify banner draft flags';
      end if;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_site_banners_write_permissions on public.site_banners;
create trigger trg_guard_site_banners_write_permissions
  before insert or update or delete on public.site_banners
  for each row execute function public.guard_site_banners_write_permissions();

create or replace function public.guard_staff_invitation_write() returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_has_sensitive boolean := false;
  v_perm text;
begin
  -- Verify real caller identity: only trusted server roles or active Super Admins may write invitations.
  if current_user not in ('postgres', 'service_role', 'supabase_admin') then
    if auth.uid() is null or not public.is_super_admin(auth.uid()) then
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

-- ─── 2. Explicit Least-Privilege Grants for M8, M9, M10 & M11 Tables & Sequences ─
--
-- On Supabase, `pg_default_acl` can automatically grant ALL privileges (including TRUNCATE,
-- TRIGGER, REFERENCES, and table-wide UPDATE) on newly created tables to `anon` and `authenticated`.
-- M7 revoked those privileges only on pre-existing M1–M3 tables. Here we revoke ALL from
-- PUBLIC, anon, and authenticated across all M8–M11 tables and public sequences, then rebuild
-- strictly the intended least-privilege table and column grants while preserving service_role ALL.

revoke all on all sequences in schema public from public, anon, authenticated;
grant all on all sequences in schema public to service_role;

-- M8: staff_permissions & Buy Small tables + webhook log
revoke all on
  public.staff_permissions,
  public.buy_small_policy_config,
  public.buy_small_applications,
  public.buy_small_agreements,
  public.buy_small_installments,
  public.buy_small_payments,
  public.payment_webhook_events,
  public.buy_small_events,
  public.buy_small_notifications
from public, anon, authenticated;

-- Public Buy Small calculator policy config (read-only)
grant select on public.buy_small_policy_config to anon, authenticated;

-- Staff permissions (authenticated staff read own or Super Admin/team.view per RLS; writes service_role only)
grant select on public.staff_permissions to authenticated;

-- Buy Small applications: customer read/insert own; authorized Buy Small staff read & update review fields only
grant select, insert on public.buy_small_applications to authenticated;
grant update (status, reviewed_by, reviewed_at, approved_by, approved_at, rejection_reason, updated_at)
  on public.buy_small_applications to authenticated;

-- Agreements, installments, payments, events: customer/staff read-only via RLS (all writes server-side service_role)
grant select on
  public.buy_small_agreements,
  public.buy_small_installments,
  public.buy_small_payments,
  public.buy_small_events
to authenticated;

-- Customer notifications: read via RLS + column-restricted read_at acknowledgement ONLY
grant select on public.buy_small_notifications to authenticated;
grant update (read_at) on public.buy_small_notifications to authenticated;

-- payment_webhook_events: zero privileges to public, anon, or authenticated (service_role only)

grant all on
  public.staff_permissions,
  public.buy_small_policy_config,
  public.buy_small_applications,
  public.buy_small_agreements,
  public.buy_small_installments,
  public.buy_small_payments,
  public.payment_webhook_events,
  public.buy_small_events,
  public.buy_small_notifications
to service_role;

-- M9: verification_events (read-only for verifications.view staff; append/cascade via service_role only)
revoke all on public.verification_events from public, anon, authenticated;
grant select on public.verification_events to authenticated;
grant all on public.verification_events to service_role;

-- M10: banner tables (also clears any PUBLIC residue left by earlier revokes)
revoke all on
  public.site_banners,
  public.published_banners,
  public.banner_versions
from public, anon, authenticated;

grant select, insert, update on public.site_banners to authenticated;
grant select on public.published_banners to anon, authenticated;
grant select, insert on public.banner_versions to authenticated;
grant all on
  public.site_banners,
  public.published_banners,
  public.banner_versions
to service_role;

-- M11: team RBAC, access requests & invitations (preserve exact grants cleanly without PUBLIC/TRUNCATE)
revoke all on
  public.staff_roles,
  public.staff_role_permissions,
  public.staff_user_roles,
  public.staff_access_requests,
  public.staff_invitations
from public, anon, authenticated;

grant select, insert, update, delete on
  public.staff_roles,
  public.staff_role_permissions,
  public.staff_user_roles
to authenticated;

grant insert on public.staff_access_requests to anon, authenticated;
grant select, update on public.staff_access_requests to authenticated;

grant select, insert, update on public.staff_invitations to authenticated;

grant all on
  public.staff_roles,
  public.staff_role_permissions,
  public.staff_user_roles,
  public.staff_access_requests,
  public.staff_invitations
to service_role;

-- ─── 3. Separate *.view Permissions from Writes Across Catalog Assets, Media & Reviewer Profiles ─
--
-- Helper distinguishing explicit RBAC accounts (assigned role or non-buy_small direct permission)
-- from pure pre-RBAC legacy `staff_sections` accounts, matching M11's design for banners.

create or replace function public.has_explicit_non_buy_small_rbac(uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.staff_user_roles sur where sur.user_id = uid
  )
  or exists (
    select 1
    from public.staff_permissions sp
    where sp.user_id = uid
      and sp.permission not like 'buy_small.%'
  );
$$;

-- Close M11 privilege escalation in has_permission(), my_permissions(), and has_all_sections():
-- Accounts holding direct non-Buy-Small permissions (e.g., custom `products.view` synced into
-- `staff_sections`) MUST NOT fall back to `legacy_section_implies_permission()` even when they
-- hold zero rows in `staff_user_roles`.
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
      not public.has_explicit_non_buy_small_rbac(auth.uid())
      and (select count(distinct ss.section) from public.staff_sections ss where ss.user_id = auth.uid()) = 6
    )
  );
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
      -- Bridge legacy `staff_sections` ONLY for pure pre-RBAC section accounts
      not public.has_explicit_non_buy_small_rbac(auth.uid())
      and exists (
        select 1
        from public.staff_sections ss
        where ss.user_id = auth.uid()
          and public.legacy_section_implies_permission(ss.section, p)
      )
    )
  );
$$;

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
        not public.has_explicit_non_buy_small_rbac(auth.uid())
        and exists (
          select 1 from public.staff_sections ss
          where ss.user_id = auth.uid() and public.legacy_section_implies_permission(ss.section, perm)
        )
      )
    )
  order by perm;
$$;

-- L-2: Fix has_section() and my_sections() so explicit-RBAC users NEVER fall back to
-- synced staff_sections and inactive/suspended/disabled-role staff always return false/empty.
create or replace function public.has_section(s public.admin_section)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_active_staff(auth.uid()) and (
    public.is_super_admin(auth.uid())
    or (
      not public.has_explicit_non_buy_small_rbac(auth.uid())
      and exists (
        select 1 from public.staff_sections ss
        where ss.user_id = auth.uid() and ss.section = s
      )
    )
    or case s
      when 'products' then (
        public.has_permission('products.view') or public.has_permission('products.create')
        or public.has_permission('products.edit') or public.has_permission('products.publish')
        or public.has_permission('products.delete') or public.has_permission('inventory.view')
        or public.has_permission('inventory.update') or public.has_permission('inventory.manage')
      )
      when 'blog' then (
        public.has_permission('blog.view') or public.has_permission('blog.create')
        or public.has_permission('blog.edit') or public.has_permission('blog.publish')
        or public.has_permission('blog.archive') or public.has_permission('blog.delete')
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
        or public.has_permission('verifications.delete')
      )
      when 'other_updates' then (
        public.has_permission('projects.view') or public.has_permission('projects.create')
        or public.has_permission('projects.edit') or public.has_permission('projects.publish')
        or public.has_permission('training.view') or public.has_permission('training.manage')
        or public.has_permission('orders.view') or public.has_permission('orders.manage')
        or public.has_permission('orders.status.update')
        or public.has_permission('installations.view') or public.has_permission('installations.manage')
        or public.has_permission('support.view') or public.has_permission('support.manage')
      )
      else false
    end
  );
$$;

create or replace function public.my_sections()
returns setof public.admin_section
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select sec
  from unnest(enum_range(null::public.admin_section)) as sec
  where public.has_section(sec);
$$;

-- L-2: Close activity_logs_insert loophole (removed unchecked staff_user_roles existence check,
-- constrained has_any_buy_small_permission() to other_updates, and scoped policy TO authenticated).
drop policy if exists activity_logs_select on public.activity_logs;
create policy activity_logs_select on public.activity_logs for select to authenticated
  using (
    public.is_active_staff(auth.uid()) and (
      public.is_super_admin(auth.uid())
      or public.has_permission('activity_logs.view_all')
      or (public.has_permission('activity_logs.view') and user_id = auth.uid())
      or (exists (select 1 from public.my_sections()) and user_id = auth.uid())
      or (public.has_any_buy_small_permission() and user_id = auth.uid())
    )
  );

drop policy if exists activity_logs_insert on public.activity_logs;
create policy activity_logs_insert on public.activity_logs for insert to authenticated
  with check (
    user_id = auth.uid()
    and public.is_active_staff(auth.uid())
    and (
      public.is_super_admin(auth.uid())
      or public.has_section(section)
      or (
        section = 'other_updates'::public.admin_section
        and public.has_any_buy_small_permission()
      )
      or public.has_permission('activity_logs.view')
    )
  );

-- Scope remaining shared staff policies explicitly TO authenticated so anon queries never hit staff helpers
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (
    id = auth.uid()
    or (public.is_active_staff(auth.uid()) and (
      public.is_super_admin(auth.uid())
      or public.has_permission('team.view')
      or public.has_permission('verifications.view')
      or public.has_any_buy_small_permission()
    ))
  );

drop policy if exists verification_select on public.verification_submissions;
create policy verification_select on public.verification_submissions for select to authenticated
  using (
    user_id = auth.uid()
    or (public.is_active_staff(auth.uid()) and public.has_permission('verifications.view'))
  );

drop policy if exists verification_review on public.verification_submissions;
create policy verification_review on public.verification_submissions for update to authenticated
  using (
    public.is_active_staff(auth.uid()) and (
      public.has_permission('verifications.review')
      or public.has_permission('verifications.approve')
      or public.has_permission('verifications.reject')
    )
  )
  with check (
    public.is_active_staff(auth.uid()) and (
      public.has_permission('verifications.review')
      or public.has_permission('verifications.approve')
      or public.has_permission('verifications.reject')
    )
  );

create or replace function public.can_manage_product_catalog_resource(p_action text)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or not public.is_active_staff(auth.uid()) then
    return false;
  end if;

  if public.is_super_admin(auth.uid()) then
    return true;
  end if;

  if p_action not in ('view', 'create', 'edit', 'delete') then
    return false;
  end if;

  if p_action = 'view' then
    return public.has_permission('products.view')
      or public.has_permission('products.create')
      or public.has_permission('products.edit')
      or public.has_permission('products.publish')
      or public.has_permission('products.delete')
      or public.has_permission('inventory.view')
      or public.has_permission('inventory.update')
      or public.has_permission('inventory.manage');
  end if;

  if p_action = 'create' then
    return public.has_permission('products.create')
      or public.has_permission('products.edit');
  end if;

  if p_action = 'edit' then
    return public.has_permission('products.edit')
      or public.has_permission('products.publish');
  end if;

  if p_action = 'delete' then
    return public.has_permission('products.edit')
      or public.has_permission('products.delete');
  end if;

  return false;
end;
$$;

-- product_images: *.view / inventory.view can SELECT only; edits/uploads require products.create/edit/delete
drop policy if exists product_images_staff_all on public.product_images;
drop policy if exists product_images_staff_select on public.product_images;
drop policy if exists product_images_staff_insert on public.product_images;
drop policy if exists product_images_staff_update on public.product_images;
drop policy if exists product_images_staff_delete on public.product_images;

create policy product_images_staff_select on public.product_images for select to authenticated
  using (public.can_manage_product_catalog_resource('view'));

create policy product_images_staff_insert on public.product_images for insert to authenticated
  with check (public.can_manage_product_catalog_resource('create'));

create policy product_images_staff_update on public.product_images for update to authenticated
  using (
    public.has_permission('products.create')
    or public.has_permission('products.edit')
    or public.has_permission('products.publish')
  )
  with check (
    public.has_permission('products.create')
    or public.has_permission('products.edit')
    or public.has_permission('products.publish')
  );

create policy product_images_staff_delete on public.product_images for delete to authenticated
  using (public.can_manage_product_catalog_resource('delete'));

-- accessories: *.view / inventory.view can SELECT only; create/update/delete require corresponding permissions
drop policy if exists accessories_staff_all on public.accessories;
drop policy if exists accessories_staff_select on public.accessories;
drop policy if exists accessories_staff_insert on public.accessories;
drop policy if exists accessories_staff_update on public.accessories;
drop policy if exists accessories_staff_delete on public.accessories;

create policy accessories_staff_select on public.accessories for select to authenticated
  using (public.can_manage_product_catalog_resource('view'));

create policy accessories_staff_insert on public.accessories for insert to authenticated
  with check (public.can_manage_product_catalog_resource('create'));

create policy accessories_staff_update on public.accessories for update to authenticated
  using (public.can_manage_product_catalog_resource('edit'))
  with check (public.can_manage_product_catalog_resource('edit'));

create policy accessories_staff_delete on public.accessories for delete to authenticated
  using (public.has_permission('products.delete'));

-- product_accessories: *.view / inventory.view can SELECT only; attach/detach matches products.ts
drop policy if exists product_accessories_staff_all on public.product_accessories;
drop policy if exists product_accessories_staff_select on public.product_accessories;
drop policy if exists product_accessories_staff_insert on public.product_accessories;
drop policy if exists product_accessories_staff_update on public.product_accessories;
drop policy if exists product_accessories_staff_delete on public.product_accessories;

create policy product_accessories_staff_select on public.product_accessories for select to authenticated
  using (public.can_manage_product_catalog_resource('view'));

create policy product_accessories_staff_insert on public.product_accessories for insert to authenticated
  with check (public.can_manage_product_catalog_resource('create'));

create policy product_accessories_staff_update on public.product_accessories for update to authenticated
  using (public.has_permission('products.edit'))
  with check (public.has_permission('products.edit'));

create policy product_accessories_staff_delete on public.product_accessories for delete to authenticated
  using (public.can_manage_product_catalog_resource('delete'));

-- Non-banner media folder write/delete authorization:
-- Strictly separates *.view staff from folder writes while preserving Super Admin and pure legacy staff_sections.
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

  -- Check explicit granular write permissions first (never *.view)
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
         or public.has_permission('training.manage') then
        return true;
      end if;
      v_legacy_sec := 'cms'::public.admin_section;
    else
      return false;
  end case;

  -- Accounts using explicit RBAC roles or explicit non-Buy-Small permissions
  -- NEVER escalate via synced staff_sections.
  if public.has_explicit_non_buy_small_rbac(auth.uid()) then
    return false;
  end if;

  -- Backward-compatible path ONLY for pure pre-RBAC legacy section accounts
  return exists (
    select 1
    from public.staff_sections ss
    where ss.user_id = auth.uid()
      and ss.section = v_legacy_sec
  );
end;
$$;

-- Tighten legacy signatures so direct callers also obey strict write separation (no *.view writes)
create or replace function public.can_manage_media_folder(folder text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.can_manage_media_folder_action(folder, 'write');
$$;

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
  return public.can_manage_media_folder_action(parts[1], 'write');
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
        else public.can_manage_media_folder_action((storage.foldername(name))[1], 'insert')
      end
    )
  );

create or replace function public.is_published_banner_storage_object(obj_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  normalized_name text;
begin
  normalized_name := nullif(btrim(obj_name), '');
  if normalized_name is null then
    return false;
  end if;

  return exists (
    select 1
    from public.site_banners sb
    where sb.is_published = true
      and (
        sb.published_desktop_storage_path = normalized_name
        or sb.published_mobile_storage_path = normalized_name
        or (
          sb.published_desktop_storage_path is not null
          and (
            regexp_replace(sb.published_desktop_storage_path, '-opt\.[^.]+$', '-sm.webp') = normalized_name
            or regexp_replace(sb.published_desktop_storage_path, '-opt\.[^.]+$', '-thumb.webp') = normalized_name
          )
        )
        or (
          sb.published_mobile_storage_path is not null
          and (
            regexp_replace(sb.published_mobile_storage_path, '-opt\.[^.]+$', '-sm.webp') = normalized_name
            or regexp_replace(sb.published_mobile_storage_path, '-opt\.[^.]+$', '-thumb.webp') = normalized_name
          )
        )
      )
  );
end;
$$;

drop policy if exists media_staff_update on storage.objects;
create policy media_staff_update on storage.objects for update to authenticated
  using (
    bucket_id = 'media' and (
      case when (storage.foldername(name))[1] = 'banners'
        then name ~ '^banners/[^/]+/[^/]+'
          and public.is_active_staff(auth.uid())
          and (
            public.is_super_admin(auth.uid())
            or public.can_perform_banner_action((storage.foldername(name))[2], 'create')
            or public.can_perform_banner_action((storage.foldername(name))[2], 'edit')
          )
          and not public.is_published_banner_storage_object(name)
        else public.can_manage_media_folder_action((storage.foldername(name))[1], 'update')
      end
    )
  )
  with check (
    bucket_id = 'media' and (
      case when (storage.foldername(name))[1] = 'banners'
        then name ~ '^banners/[^/]+/[^/]+'
          and public.is_active_staff(auth.uid())
          and (
            public.is_super_admin(auth.uid())
            or public.can_perform_banner_action((storage.foldername(name))[2], 'create')
            or public.can_perform_banner_action((storage.foldername(name))[2], 'edit')
          )
          and not public.is_published_banner_storage_object(name)
        else public.can_manage_media_folder_action((storage.foldername(name))[1], 'update')
      end
    )
  );

drop policy if exists media_staff_delete on storage.objects;
create policy media_staff_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'media' and (
      case when (storage.foldername(name))[1] = 'banners'
        then name ~ '^banners/[^/]+/[^/]+'
          and public.is_active_staff(auth.uid())
          and (
            public.is_super_admin(auth.uid())
            or public.can_perform_banner_action((storage.foldername(name))[2], 'create')
            or public.can_perform_banner_action((storage.foldername(name))[2], 'edit')
          )
          and not public.is_published_banner_storage_object(name)
        else public.can_manage_media_folder_action((storage.foldername(name))[1], 'delete')
      end
    )
  );

-- Profiles: verifications.view alone must remain read-only (cannot update customer full_name/phone)
drop policy if exists profiles_update_reviewer on public.profiles;
create policy profiles_update_reviewer on public.profiles for update to authenticated
  using (
    public.is_active_staff(auth.uid()) and (
      public.is_super_admin(auth.uid())
      or public.has_permission('verifications.review')
      or public.has_permission('verifications.approve')
      or public.has_permission('verifications.reject')
      or (
        not public.has_explicit_non_buy_small_rbac(auth.uid())
        and exists (
          select 1
          from public.staff_sections ss
          where ss.user_id = auth.uid()
            and ss.section = 'verifications'::public.admin_section
        )
      )
    )
  )
  with check (
    public.is_active_staff(auth.uid()) and (
      public.is_super_admin(auth.uid())
      or public.has_permission('verifications.review')
      or public.has_permission('verifications.approve')
      or public.has_permission('verifications.reject')
      or (
        not public.has_explicit_non_buy_small_rbac(auth.uid())
        and exists (
          select 1
          from public.staff_sections ss
          where ss.user_id = auth.uid()
            and ss.section = 'verifications'::public.admin_section
        )
      )
    )
  );

-- ─── 4. Function search_path Pinning & Explicit EXECUTE Privileges ──────────────

alter function public.set_updated_at() set search_path = public, pg_temp;
alter function public.sync_verification_status() set search_path = public, pg_temp;
alter function public.handle_verified_auth_user() set search_path = public, pg_temp;
alter function public.guard_verification_review_override() set search_path = public, pg_temp;
alter function public.prevent_verification_event_mutation() set search_path = public, pg_temp;
alter function public.can_customer_submit_kyc(uuid) set search_path = public, pg_temp;
alter function public.is_own_verification_submission(uuid, uuid) set search_path = public, pg_temp;
alter function public.set_site_banners_updated_at() set search_path = public, pg_temp;
alter function public.sync_published_banner() set search_path = public, pg_temp;
alter function public.assign_banner_version_number() set search_path = public, pg_temp;
alter function public.prevent_banner_version_mutation() set search_path = public, pg_temp;
alter function public.legacy_section_implies_permission(public.admin_section, text) set search_path = public, pg_temp;
alter function public.guard_staff_role_delete() set search_path = public, pg_temp;
alter function public.prevent_activity_log_mutation() set search_path = public, pg_temp;
alter function public.populate_activity_log_snapshot() set search_path = public, pg_temp;

-- Revoke PUBLIC/anon/authenticated EXECUTE on ALL trigger and guard functions
revoke all on function
  public.set_updated_at(),
  public.guard_profile_update(),
  public.sync_verification_status(),
  public.handle_verified_auth_user(),
  public.guard_verification_review_override(),
  public.prevent_verification_event_mutation(),
  public.set_site_banners_updated_at(),
  public.sync_published_banner(),
  public.assign_banner_version_number(),
  public.prevent_banner_version_mutation(),
  public.populate_activity_log_snapshot(),
  public.prevent_activity_log_mutation(),
  public.guard_staff_role_delete(),
  public.guard_staff_invitation_write(),
  public.guard_site_banners_write_permissions()
from public, anon, authenticated;

grant execute on function
  public.set_updated_at(),
  public.guard_profile_update(),
  public.sync_verification_status(),
  public.handle_verified_auth_user(),
  public.guard_verification_review_override(),
  public.prevent_verification_event_mutation(),
  public.set_site_banners_updated_at(),
  public.sync_published_banner(),
  public.assign_banner_version_number(),
  public.prevent_banner_version_mutation(),
  public.populate_activity_log_snapshot(),
  public.prevent_activity_log_mutation(),
  public.guard_staff_role_delete(),
  public.guard_staff_invitation_write(),
  public.guard_site_banners_write_permissions()
to service_role;

-- Service-only internal helpers & admin mutation RPCs
revoke all on function
  public.legacy_section_implies_permission(public.admin_section, text),
  public.admin_replace_staff_access(uuid, uuid, text, uuid[], text[], public.admin_section[], boolean),
  public.admin_activate_staff_account(uuid, text, text, text, text, timestamptz, timestamptz, uuid, uuid, uuid[], text[], public.admin_section[]),
  public.admin_replace_role_permissions(uuid, text[])
from public, anon, authenticated;

grant execute on function
  public.legacy_section_implies_permission(public.admin_section, text),
  public.admin_replace_staff_access(uuid, uuid, text, uuid[], text[], public.admin_section[], boolean),
  public.admin_activate_staff_account(uuid, text, text, text, text, timestamptz, timestamptz, uuid, uuid, uuid[], text[], public.admin_section[]),
  public.admin_replace_role_permissions(uuid, text[])
to service_role;

-- Staff RBAC, banner, media storage & KYC helpers: authenticated & service_role only (no PUBLIC or anon EXECUTE)
revoke all on function
  public.has_section(public.admin_section),
  public.my_sections(),
  public.has_all_sections(),
  public.has_permission(text),
  public.my_permissions(),
  public.has_any_buy_small_permission(),
  public.is_active_staff(uuid),
  public.is_super_admin(uuid),
  public.has_explicit_non_buy_small_rbac(uuid),
  public.can_manage_banner_placement(text),
  public.can_perform_banner_action(text, text),
  public.is_published_banner_storage_object(text),
  public.can_manage_media_folder(text),
  public.can_manage_media_folder_action(text, text),
  public.can_manage_media_object(text),
  public.can_customer_submit_kyc(uuid),
  public.is_own_verification_submission(uuid, uuid),
  public.can_manage_product_catalog_resource(text)
from public, anon;

grant execute on function
  public.has_section(public.admin_section),
  public.my_sections(),
  public.has_all_sections(),
  public.has_permission(text),
  public.my_permissions(),
  public.has_any_buy_small_permission(),
  public.is_active_staff(uuid),
  public.is_super_admin(uuid),
  public.has_explicit_non_buy_small_rbac(uuid),
  public.can_manage_banner_placement(text),
  public.can_perform_banner_action(text, text),
  public.is_published_banner_storage_object(text),
  public.can_manage_media_folder(text),
  public.can_manage_media_folder_action(text, text),
  public.can_manage_media_object(text),
  public.can_customer_submit_kyc(uuid),
  public.is_own_verification_submission(uuid, uuid),
  public.can_manage_product_catalog_resource(text)
to authenticated, service_role;
