-- Pet-Feb: Least-Privilege Grants & Security Hardening
--
-- 1. Replaces broad table-level privileges with least-privilege GRANTs for
--    anon (public storefront) and authenticated (customers + section-gated staff).
-- 2. Restricts authenticated UPDATE on public.profiles to (full_name, phone) only,
--    protecting is_staff, verification_status, email, and id at the privilege layer.
-- 3. Restricts authenticated UPDATE on public.verification_submissions to
--    (decision, reviewer_id, decided_at, rejection_reason) only (gated by
--    verification_review RLS for staff holding the 'verifications' section).
-- 4. Preserves service_role full access and SECURITY DEFINER trigger sync.
-- 5. Hardens guard_profile_update() so is_staff immutability is always checked
--    before any petfeb.verification_sync bypass.
-- 6. Tightens verification_insert_own to require decided_at IS NULL on insert.

-- ============================================================
-- 1. Schema & table privilege reset for anon / authenticated
-- ============================================================
grant usage on schema public to anon, authenticated, service_role;

revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all sequences in schema public from public, anon, authenticated;

-- ============================================================
-- 2. Public storefront (anon): read-only on published catalog & CMS
-- ============================================================
grant select on
  public.products,
  public.product_images,
  public.accessories,
  public.product_accessories,
  public.testimonials,
  public.blog_posts,
  public.site_content
to anon;

-- ============================================================
-- 3. Authenticated users (customers + staff, enforced by RLS)
-- ============================================================
-- Profiles: customers may read/insert their own baseline row and update
-- only ordinary contact fields (full_name, phone).
grant select, insert on public.profiles to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

-- Staff sections: read-only own grants (writes are service_role only).
grant select on public.staff_sections to authenticated;

-- Verification submissions: customers select/insert own; verifications staff
-- select all and update only the review decision columns.
grant select, insert on public.verification_submissions to authenticated;
grant update (decision, reviewer_id, decided_at, rejection_reason)
  on public.verification_submissions to authenticated;

-- Catalog & CMS tables: customers read published rows; section staff manage via RLS.
grant select, insert, update, delete on
  public.products,
  public.product_images,
  public.accessories,
  public.product_accessories,
  public.testimonials,
  public.blog_posts,
  public.site_content
to authenticated;

-- Activity logs: append-only for staff holding sections (no UPDATE or DELETE).
grant select, insert on public.activity_logs to authenticated;

-- ============================================================
-- 4. Server-side service_role: full access
-- ============================================================
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant all on all functions in schema public to service_role;

-- ============================================================
-- 5. Function execution privileges
-- ============================================================
-- Policy helper functions evaluated in RLS policies (including public-read
-- tables where anon queries also evaluate permissive staff policies).
grant execute on function
  public.has_section(public.admin_section),
  public.my_sections(),
  public.has_all_sections()
to anon, authenticated;

grant execute on function
  public.can_manage_media_folder(text)
to authenticated;

-- Trigger functions must not be directly callable via RPC by anon/authenticated.
revoke execute on function
  public.set_updated_at(),
  public.guard_profile_update(),
  public.sync_verification_status(),
  public.handle_verified_auth_user()
from public, anon, authenticated;

-- ============================================================
-- 6. Profile update guard hardening (defense-in-depth)
-- ============================================================
-- Always enforce is_staff immutability for non-service-role sessions
-- before checking petfeb.verification_sync, while preserving
-- sync_verification_status() (SECURITY DEFINER) updates to verification_status.
create or replace function public.guard_profile_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    if new.is_staff is distinct from old.is_staff then
      raise exception 'is_staff can only be changed by the service role';
    end if;
    if current_setting('petfeb.verification_sync', true) = 'on' then
      return new;
    end if;
    if new.verification_status is distinct from old.verification_status
       and not public.has_section('verifications') then
      raise exception 'verification_status can only be changed by the verifications section';
    end if;
  end if;
  return new;
end $$;

-- ============================================================
-- 7. Tighten verification_insert_own (require decided_at IS NULL)
-- ============================================================
drop policy if exists verification_insert_own on public.verification_submissions;
create policy verification_insert_own on public.verification_submissions for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and decision = 'pending'
    and reviewer_id is null
    and decided_at is null
    and rejection_reason is null
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.is_staff = false
        and p.verification_status in ('not_started', 'rejected')
    )
  );
