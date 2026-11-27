-- =============================================================================
-- PET-FEB — PHASE 1A, STAGE 0: CONSOLIDATED READ-ONLY VERIFICATION SCRIPT
-- =============================================================================
-- Target Supabase Project : byozdnvuqdhijxgounwi (byozdnvuqdhijxgounwi.supabase.co)
-- Authoritative Repository: https://github.com/teeraboh/pet-feb-redesign-review
-- Scope                   : Strictly READ-ONLY catalog verification of M1–M7
--                           and legacy staff_access_requests presence/grants.
--
-- SAFETY GUARANTEE:
-- - Contains ONLY SELECT queries against pg_catalog, information_schema,
--   storage.buckets, and supabase_migrations.schema_migrations.
-- - Contains ZERO write operations (no INSERT, UPDATE, DELETE, ALTER, CREATE,
--   DROP, GRANT, REVOKE, TRUNCATE, NOTIFY, or migration repair).
-- - Returns ZERO credentials, tokens, customer PII, or KYC document contents.
--
-- HOW TO RUN IN SUPABASE SQL EDITOR:
-- Supabase SQL Editor returns only the LAST result set when running an entire
-- multi-statement script at once. Highlight and run ONE labeled query block
-- at a time (0A, 0B, 0C, B, C, E1, E2, F, G, H1, H2, H3a, H3b, H4, H5, I1, I2),
-- or export each block's JSON/CSV output for review.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- QUERY 0A — Enum Types, Labels, and Ordering (M1)
-- -----------------------------------------------------------------------------
-- Verifies exact enum names, values, and sort order in schema `public`.
-- EXPECTED CORRECT RESULT (5 enums):
--   1. admin_section         : {cms,blog,products,verifications,testimonials,other_updates}
--   2. publish_status        : {draft,published}
--   3. testimonial_status    : {published,hidden}
--   4. verification_decision : {pending,approved,rejected}
--   5. verification_status   : {not_started,pending,verified,rejected}
SELECT
  t.typname AS enum_name,
  array_agg(e.enumlabel ORDER BY e.enumsortorder) AS labels
FROM pg_type t
JOIN pg_enum e ON e.enumtypid = t.oid
JOIN pg_namespace n ON n.oid = t.typnamespace
WHERE n.nspname = 'public'
GROUP BY t.typname
ORDER BY t.typname;


-- -----------------------------------------------------------------------------
-- QUERY 0B — `supabase_migrations.schema_migrations` Structure Check
-- -----------------------------------------------------------------------------
-- Verifies exact columns and types of the official Supabase migration tracking
-- table before any Stage 2 history reconciliation is approved.
-- EXPECTED CORRECT RESULT:
--   Columns typically include `version` (text, NO), `statements` (ARRAY, YES),
--   and `name` (text, YES).
SELECT
  column_name,
  data_type,
  is_nullable
FROM information_schema.columns
WHERE table_schema = 'supabase_migrations'
  AND table_name = 'schema_migrations'
ORDER BY ordinal_position;


-- -----------------------------------------------------------------------------
-- QUERY 0C (Query A) — Recorded Migration History
-- -----------------------------------------------------------------------------
-- Lists all migrations currently recorded by Supabase.
-- EXPECTED CURRENT STATE (before reconciliation):
--   0 rows (confirming history is empty despite M1–M7 objects existing).
SELECT
  version,
  name
FROM supabase_migrations.schema_migrations
ORDER BY version;


-- -----------------------------------------------------------------------------
-- QUERY B — Auth Verification Trigger on `auth.users` (M6)
-- -----------------------------------------------------------------------------
-- Verifies that `on_auth_user_verified` exists on `auth.users`, is enabled
-- (`tgenabled = 'O'`), fires AFTER INSERT OR UPDATE OF email_confirmed_at,
-- and invokes `public.handle_verified_auth_user()` with the exact M6 body.
-- EXPECTED CORRECT RESULT:
--   - tgname = 'on_auth_user_verified', tgenabled = 'O'
--   - trigger_definition shows `AFTER INSERT OR UPDATE OF email_confirmed_at ON auth.users`
--   - function_definition inserts baseline customer profile (`is_staff = false`,
--     `verification_status = 'not_started'`) and `ON CONFLICT (id) DO UPDATE`
--     only backfills null `full_name` / `phone` (never alters `is_staff`).
SELECT
  t.tgname,
  t.tgenabled,
  pg_get_triggerdef(t.oid) AS trigger_definition,
  p.proname AS function_name,
  pg_get_functiondef(p.oid) AS function_definition
FROM pg_trigger t
JOIN pg_proc p ON p.oid = t.tgfoid
WHERE t.tgrelid = to_regclass('auth.users')
  AND NOT t.tgisinternal
ORDER BY t.tgname;


-- -----------------------------------------------------------------------------
-- QUERY C — Exact Public Function Definitions & Owners (M1, M2, M3, M6, M7)
-- -----------------------------------------------------------------------------
-- Verifies exact source code, owner role, and SECURITY DEFINER flag for all
-- M1–M7 functions (plus platform helper `rls_auto_enable`).
-- EXPECTED CORRECT RESULT:
--   - `guard_profile_update` (M7 hardened): checks `new.is_staff is distinct from old.is_staff`
--     BEFORE checking `current_setting('petfeb.verification_sync', true) = 'on'`.
--     (If `petfeb.verification_sync` appears BEFORE `is_staff`, remote still has M1, NOT M7!)
--   - `handle_verified_auth_user` (M6): SECURITY DEFINER, `set search_path = public`,
--     inserts `is_staff = false`, `verification_status = 'not_started'`.
--   - `sync_verification_status` (M1): SECURITY DEFINER, mirrors decision to `profiles.verification_status`.
--   - `has_section`, `my_sections`, `has_all_sections`, `can_manage_media_folder`:
--     SECURITY DEFINER, `set search_path = public`.
--   - `set_updated_at`: SECURITY INVOKER (`is_security_definer = false`).
SELECT
  p.proname,
  r.rolname AS owner_role,
  p.prosecdef AS is_security_definer,
  pg_get_function_identity_arguments(p.oid) AS args,
  pg_get_functiondef(p.oid) AS function_definition
FROM pg_proc p
JOIN pg_roles r ON r.oid = p.proowner
WHERE p.pronamespace = 'public'::regnamespace
  AND p.proname IN (
    'handle_verified_auth_user',
    'guard_profile_update',
    'sync_verification_status',
    'set_updated_at',
    'can_manage_media_folder',
    'has_section',
    'my_sections',
    'has_all_sections',
    'rls_auto_enable'
  )
ORDER BY p.proname;


-- -----------------------------------------------------------------------------
-- QUERY E1 — Table-Level Privileges on `public` Tables (M7)
-- -----------------------------------------------------------------------------
-- Checks table-level SELECT, INSERT, UPDATE, DELETE, TRUNCATE privileges for
-- `public`, `anon`, `authenticated`, and `service_role`.
-- EXPECTED CORRECT RESULT (M7 least-privilege):
--   - `public`       : ALL false on every table.
--   - `anon`         : `can_select = true` ONLY on the 7 public catalog/CMS tables
--                      (`products`, `product_images`, `accessories`, `product_accessories`,
--                      `testimonials`, `blog_posts`, `site_content`); ALL false on
--                      `profiles`, `staff_sections`, `verification_submissions`, `activity_logs`;
--                      `can_insert/update/delete/truncate = false` on ALL tables.
--   - `authenticated`: `can_truncate = false` on ALL tables;
--                      `profiles`: SELECT/INSERT true, table-wide UPDATE/DELETE false (column UPDATE checked in E2);
--                      `staff_sections`: SELECT true only;
--                      `verification_submissions`: SELECT/INSERT true, table-wide UPDATE/DELETE false (column UPDATE in E2);
--                      `activity_logs`: SELECT/INSERT true only (append-only);
--                      7 catalog/CMS tables: SELECT/INSERT/UPDATE/DELETE true (RLS-gated).
--   - `service_role` : ALL true on every table.
SELECT
  c.relname AS table_name,
  r.role_name,
  has_table_privilege(r.role_name, c.oid, 'SELECT')   AS can_select,
  has_table_privilege(r.role_name, c.oid, 'INSERT')   AS can_insert,
  has_table_privilege(r.role_name, c.oid, 'UPDATE')   AS can_update,
  has_table_privilege(r.role_name, c.oid, 'DELETE')   AS can_delete,
  has_table_privilege(r.role_name, c.oid, 'TRUNCATE') AS can_truncate
FROM pg_class c
CROSS JOIN (VALUES ('public'), ('anon'), ('authenticated'), ('service_role')) AS r(role_name)
WHERE c.relnamespace = 'public'::regnamespace
  AND c.relkind = 'r'
ORDER BY c.relname, r.role_name;


-- -----------------------------------------------------------------------------
-- QUERY E2 — Column-Level Privileges on Sensitive Tables (M7)
-- -----------------------------------------------------------------------------
-- Verifies M7's exact column-level UPDATE locks on `profiles` and
-- `verification_submissions` (and confirms no column grants exist for PUBLIC/anon).
-- EXPECTED CORRECT RESULT (M7):
--   - `profiles` (`authenticated`, `UPDATE`): ONLY `full_name` and `phone`
--     (NOT `is_staff`, `verification_status`, `email`, or `id`).
--   - `verification_submissions` (`authenticated`, `UPDATE`): ONLY `decision`,
--     `reviewer_id`, `decided_at`, `rejection_reason`.
--   - `staff_sections` & `activity_logs`: zero UPDATE/DELETE column grants.
--   - `PUBLIC` and `anon`: zero rows.
--   - `service_role`: full column privileges across all 4 tables.
SELECT
  table_name,
  grantee,
  privilege_type,
  column_name
FROM information_schema.column_privileges
WHERE table_schema = 'public'
  AND table_name IN ('profiles', 'verification_submissions', 'staff_sections', 'activity_logs')
  AND grantee IN ('PUBLIC', 'anon', 'authenticated', 'service_role')
ORDER BY table_name, grantee, privilege_type, column_name;


-- -----------------------------------------------------------------------------
-- QUERY F — Function `EXECUTE` Privileges (M7)
-- -----------------------------------------------------------------------------
-- Verifies EXECUTE grants for `public`, `anon`, `authenticated`, `service_role`.
-- EXPECTED CORRECT RESULT (M7):
--   - Trigger functions (`set_updated_at`, `guard_profile_update`,
--     `sync_verification_status`, `handle_verified_auth_user`):
--     `public_exec = false`, `anon_exec = false`, `authenticated_exec = false`,
--     `service_role_exec = true`.
--   - RLS helpers (`has_section`, `my_sections`, `has_all_sections`):
--     `anon_exec = true`, `authenticated_exec = true`, `service_role_exec = true`.
--   - `can_manage_media_folder`: `authenticated_exec = true`, `service_role_exec = true`
--     (NOTE: M7 omitted `REVOKE FROM PUBLIC`, so `public_exec`/`anon_exec` may currently
--     show `true`; M12 explicitly revokes `PUBLIC`/`anon` execute).
SELECT
  p.proname AS function_name,
  pg_get_function_identity_arguments(p.oid) AS args,
  has_function_privilege('public', p.oid, 'EXECUTE')        AS public_exec,
  has_function_privilege('anon', p.oid, 'EXECUTE')          AS anon_exec,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_exec,
  has_function_privilege('service_role', p.oid, 'EXECUTE')  AS service_role_exec,
  coalesce(array_to_string(p.proacl, ', '), '(default PUBLIC grant)') AS raw_proacl
FROM pg_proc p
WHERE p.pronamespace = 'public'::regnamespace
  AND p.proname IN (
    'handle_verified_auth_user',
    'guard_profile_update',
    'sync_verification_status',
    'set_updated_at',
    'can_manage_media_folder',
    'has_section',
    'my_sections',
    'has_all_sections',
    'rls_auto_enable'
  )
ORDER BY p.proname;


-- -----------------------------------------------------------------------------
-- QUERY G — Full RLS Policy Expressions on `public` & `storage.objects` (M1–M7)
-- -----------------------------------------------------------------------------
-- Verifies exact `roles`, `cmd`, `qual`, and `with_check` for all M1–M7 policies.
-- EXPECTED CORRECT RESULT:
--   - M1: `profiles_select`, `profiles_update_own`, `profiles_update_reviewer`,
--         `staff_sections_select_own`, `products_*`, `product_images_*`,
--         `accessories_*`, `product_accessories_*`, `testimonials_*`, `blog_*`,
--         `verification_select`, `verification_review`, `site_content_*`.
--   - M2 (`storage.objects`): `media_public_read`, `media_staff_insert`,
--         `media_staff_update`, `media_staff_delete`.
--   - M3: `activity_logs_select`, `activity_logs_insert` (no UPDATE/DELETE policies).
--   - M6: `profiles_insert_own` (`id = auth.uid() AND is_staff = false AND verification_status = 'not_started'`),
--         `kyc_docs_customer_insert` & `kyc_docs_select_owner_or_reviewer` on `storage.objects`.
--   - M7: `verification_insert_own` MUST include `decided_at IS NULL` AND
--         `is_staff = false AND verification_status IN ('not_started', 'rejected')`.
SELECT
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
FROM pg_policies
WHERE schemaname = 'public'
   OR (schemaname = 'storage' AND tablename = 'objects')
ORDER BY schemaname, tablename, policyname;


-- -----------------------------------------------------------------------------
-- QUERY H1 — RLS Enabled Status on All `public` Tables & `storage.objects` (M1–M3)
-- -----------------------------------------------------------------------------
-- EXPECTED CORRECT RESULT:
--   `rls_enabled = true` on all 11 M1–M3 `public` tables AND `storage.objects`.
SELECT
  n.nspname AS schema_name,
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS force_rls
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE (n.nspname = 'public' AND c.relkind = 'r')
   OR (n.nspname = 'storage' AND c.relname = 'objects')
ORDER BY n.nspname, c.relname;


-- -----------------------------------------------------------------------------
-- QUERY H2 — Triggers on All `public` Tables (M1)
-- -----------------------------------------------------------------------------
-- Verifies every M1 trigger exists, is enabled (`tgenabled = 'O'`), and matches
-- exact timing/events/handler function.
-- EXPECTED CORRECT RESULT (9 triggers):
--   - `accessories`              : `accessories_updated_at`  (BEFORE UPDATE -> `set_updated_at`)
--   - `blog_posts`               : `blog_posts_updated_at`   (BEFORE UPDATE -> `set_updated_at`)
--   - `products`                 : `products_updated_at`     (BEFORE UPDATE -> `set_updated_at`)
--   - `profiles`                 : `profiles_guard`          (BEFORE UPDATE -> `guard_profile_update`)
--   - `profiles`                 : `profiles_updated_at`     (BEFORE UPDATE -> `set_updated_at`)
--   - `site_content`             : `site_content_updated_at` (BEFORE UPDATE -> `set_updated_at`)
--   - `testimonials`             : `testimonials_updated_at` (BEFORE UPDATE -> `set_updated_at`)
--   - `verification_submissions` : `verification_sync_ins`   (AFTER INSERT -> `sync_verification_status`)
--   - `verification_submissions` : `verification_sync_upd`   (AFTER UPDATE OF decision -> `sync_verification_status`)
SELECT
  c.relname AS table_name,
  t.tgname AS trigger_name,
  t.tgenabled,
  p.proname AS handler_function,
  pg_get_triggerdef(t.oid) AS trigger_definition
FROM pg_trigger t
JOIN pg_class c ON c.oid = t.tgrelid
JOIN pg_proc p ON p.oid = t.tgfoid
WHERE c.relnamespace = 'public'::regnamespace
  AND NOT t.tgisinternal
ORDER BY c.relname, t.tgname;


-- -----------------------------------------------------------------------------
-- QUERY H3a — Indexes on All `public` Tables (M1, M3, M5)
-- -----------------------------------------------------------------------------
-- EXPECTED CORRECT RESULT (in addition to PK/UNIQUE indexes):
--   - M1: `products_status_idx`, `product_images_product_idx`,
--         `product_images_one_main` (UNIQUE partial `WHERE is_main`),
--         `blog_posts_status_idx`, `verification_user_idx`
--   - M3: `products_in_stock_idx`, `activity_logs_user_idx`,
--         `activity_logs_section_idx`, `activity_logs_created_at_idx`
--   - M5: `products_compat_bundle_idx`
SELECT
  tablename,
  indexname,
  indexdef
FROM pg_indexes
WHERE schemaname = 'public'
ORDER BY tablename, indexname;


-- -----------------------------------------------------------------------------
-- QUERY H3b — Constraints (PK, FK, CHECK, UNIQUE) on All `public` Tables (M1, M5)
-- -----------------------------------------------------------------------------
-- Verifies exact foreign-key delete behaviours and CHECK constraints.
-- EXPECTED CORRECT RESULT:
--   - `products.price >= 0`, `accessories.price >= 0`
--   - `verification_submissions` CHECK `rejection_has_reason`:
--     `(decision <> 'rejected' OR rejection_reason IS NOT NULL)`
--   - `products.compatibility_bundle_accessory_id` FK -> `accessories(id) ON DELETE SET NULL`
--   - `profiles.id` FK -> `auth.users(id) ON DELETE CASCADE`
--   - `verification_submissions.user_id` FK -> `profiles(id) ON DELETE CASCADE`
--   - `verification_submissions.reviewer_id` FK -> `profiles(id) ON DELETE SET NULL`
SELECT
  c.relname AS table_name,
  con.conname AS constraint_name,
  con.contype AS constraint_type,
  pg_get_constraintdef(con.oid) AS definition
FROM pg_constraint con
JOIN pg_class c ON c.oid = con.conrelid
WHERE c.relnamespace = 'public'::regnamespace
ORDER BY c.relname, con.contype, con.conname;


-- -----------------------------------------------------------------------------
-- QUERY H4 — Complete Columns, Data Types, Nullability & Defaults (M1, M3, M4, M5)
-- -----------------------------------------------------------------------------
-- Confirms exact column types and defaults across all `public` tables, including
-- M3 `products.in_stock` (`boolean`, default `true`), M4 9 columns on
-- `verification_submissions`, and M5 `products.compatibility_bundle_accessory_id` (`uuid`).
-- EXPECTED CORRECT RESULT:
--   Exact match with M1, M3, M4, and M5 column definitions (no missing columns,
--   no unexpected type drift, no M8–M13 columns present yet).
SELECT
  table_name,
  ordinal_position,
  column_name,
  data_type,
  udt_name,
  numeric_precision,
  numeric_scale,
  is_nullable,
  column_default
FROM information_schema.columns
WHERE table_schema = 'public'
ORDER BY table_name, ordinal_position;


-- -----------------------------------------------------------------------------
-- QUERY H5 — Storage Bucket Configuration (M2, M6)
-- -----------------------------------------------------------------------------
-- Verifies `media` (M2) and `kyc-documents` (M6) bucket visibility, size limits,
-- and allowed MIME types.
-- EXPECTED CORRECT RESULT (pre-M10/M13 baseline):
--   - `media`         : `public = true`, `file_size_limit = 5242880`,
--                       `allowed_mime_types = {image/jpeg,image/png,image/webp,image/gif}`
--   - `kyc-documents` : `public = false`, `file_size_limit = 5242880`,
--                       `allowed_mime_types = {image/jpeg,image/png,image/webp,application/pdf}`
SELECT
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types,
  created_at
FROM storage.buckets
WHERE id IN ('media', 'kyc-documents')
ORDER BY id;


-- -----------------------------------------------------------------------------
-- QUERY I1 — Legacy `staff_access_requests` Existence & RLS Status Check
-- -----------------------------------------------------------------------------
-- Safely checks whether `public.staff_access_requests` exists (never errors if
-- absent) and, if present, reports its RLS status (`rls_enabled`, `force_rls`).
-- Role-level grants and RLS policies are reported in Query I2 below.
-- EXPECTED CURRENT RESULT (before M11 or Option B):
--   `table_exists = false` (and 0 rows in Query I2).
--   If `table_exists = true`, confirm `rls_enabled = true` and inspect Query I2.
SELECT
  (to_regclass('public.staff_access_requests') IS NOT NULL) AS table_exists,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS force_rls
FROM (SELECT 1) AS dummy
LEFT JOIN pg_class c
  ON c.oid = to_regclass('public.staff_access_requests');


-- -----------------------------------------------------------------------------
-- QUERY I2 — Legacy `staff_access_requests` Role Grants & RLS Policies (If Present)
-- -----------------------------------------------------------------------------
-- Returns 0 rows when `public.staff_access_requests` does not exist; otherwise
-- reports exact privileges for `public`, `anon`, `authenticated`, `service_role`
-- (highlighting whether `anon`/`authenticated` hold INSERT) and all RLS policies.
SELECT
  'privilege' AS check_kind,
  r.role_name AS subject,
  coalesce(
    nullif(
      concat_ws(', ',
        CASE WHEN has_table_privilege(r.role_name, c.oid, 'SELECT')   THEN 'SELECT'   END,
        CASE WHEN has_table_privilege(r.role_name, c.oid, 'INSERT')   THEN 'INSERT'   END,
        CASE WHEN has_table_privilege(r.role_name, c.oid, 'UPDATE')   THEN 'UPDATE'   END,
        CASE WHEN has_table_privilege(r.role_name, c.oid, 'DELETE')   THEN 'DELETE'   END,
        CASE WHEN has_table_privilege(r.role_name, c.oid, 'TRUNCATE') THEN 'TRUNCATE' END
      ),
      ''
    ),
    '(none)'
  ) AS detail,
  NULL::text AS policy_qual,
  NULL::text AS policy_with_check
FROM pg_class c
CROSS JOIN (VALUES ('public'), ('anon'), ('authenticated'), ('service_role')) AS r(role_name)
WHERE c.oid = to_regclass('public.staff_access_requests')

UNION ALL

SELECT
  'policy' AS check_kind,
  p.policyname AS subject,
  p.cmd || ' TO ' || array_to_string(p.roles, ',') AS detail,
  p.qual AS policy_qual,
  p.with_check AS policy_with_check
FROM pg_policies p
WHERE p.schemaname = 'public'
  AND p.tablename = 'staff_access_requests'
ORDER BY check_kind, subject;
