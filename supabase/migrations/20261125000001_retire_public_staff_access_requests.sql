-- =============================================================================
-- Pet-Feb M14: Retire Public Staff Access Requests (Invite-Only Staff Onboarding)
-- =============================================================================
-- Prepared for Phase 1C.1 (25 November 2026 Master PRD reconciliation).
-- DO NOT MODIFY M1–M13. This migration is strictly additive, idempotent, and
-- preserves historical rows in public.staff_access_requests (no DROP/DELETE/TRUNCATE).
--
-- Security effect:
-- 1. Revokes ALL table privileges (INSERT, SELECT, UPDATE, DELETE, TRUNCATE) on
--    public.staff_access_requests from PUBLIC, anon, and authenticated.
-- 2. Drops obsolete public/self-service and admin-review RLS policies confirmed
--    to belong solely to public.staff_access_requests:
--      - staff_access_requests_public_insert
--      - staff_access_requests_super_select
--      - staff_access_requests_super_update
-- 3. Keeps Row Level Security enabled on public.staff_access_requests and
--    preserves service_role privileges for trusted audit/historical access.
-- 4. Leaves staff_roles, staff_role_permissions, staff_user_roles,
--    staff_invitations, staff_permissions, profiles, and all unrelated objects
--    completely untouched.
-- =============================================================================

do $$
begin
  if to_regclass('public.staff_access_requests') is not null then
    alter table public.staff_access_requests enable row level security;

    -- Remove all direct client privileges (anonymous & authenticated users)
    revoke all on public.staff_access_requests from public, anon, authenticated;

    -- Preserve trusted server-side access for historical/audit inspection only
    grant all on public.staff_access_requests to service_role;

    -- Drop obsolete policies belonging exclusively to the retired access-request workflow
    drop policy if exists staff_access_requests_public_insert on public.staff_access_requests;
    drop policy if exists staff_access_requests_super_select on public.staff_access_requests;
    drop policy if exists staff_access_requests_super_update on public.staff_access_requests;
  end if;
end;
$$;
