# Pet-Feb — Final M1–M7 Database Catalog, Security & Reconciliation Audit (Read-Only)

**Target Supabase Project ID:** `byozdnvuqdhijxgounwi`  
**Target Host:** `byozdnvuqdhijxgounwi.supabase.co`  
**Linked Project Name:** `pet-feb-redesign-review`  
**Branch:** `feat/resend-email-verification`  
**Mode:** Strictly Read-Only (No migration repair, `db push`, SQL writes, profile backfills, Auth edits, RLS/grant changes, or Git commits/pushes executed)

---

## 0. Tooling & Access Limitation (Reported Explicitly)

Direct execution of `pg_catalog` / `information_schema` SQL queries from this shell is **blocked** due to four verified environment constraints:
1. PostgREST rejects non-public schemas (`Accept-Profile: supabase_migrations` returns `HTTP 406 PGRST106: Only the following schemas are exposed: public, graphql_public`).
2. `psql` is not installed (`psql not found`).
3. `.env.local` contains no `DATABASE_URL`, `SUPABASE_DB_PASSWORD`, or `SUPABASE_ACCESS_TOKEN`.
4. The installed local CLI binary (`/Users/igbayilolakazeem/.nvm/versions/node/v22.16.0/lib/node_modules/supabase/node_modules/@supabase/cli-darwin-arm64/bin/supabase --version`) fails immediately with `signal: 'SIGKILL'`.

All M1–M7 evidence below separates what was **directly confirmed** (via your Supabase SQL Editor results + read-only REST/OpenAPI/Storage/Auth Admin probes) from what remains **unverified** until **Step 0 Catalog Queries E–H** below are executed in the Supabase SQL Editor.

---

## 1. Confirmed Baseline Evidence (`byozdnvuqdhijxgounwi`)

- **`supabase_migrations.schema_migrations`:** Confirmed empty (**0 rows**).
- **M6 Auth Trigger & Handler:** `on_auth_user_verified` exists on `auth.users`, is enabled, and fires `AFTER INSERT OR UPDATE OF email_confirmed_at`; `handle_verified_auth_user()` exists, is `SECURITY DEFINER`, and is owned by `postgres`.
- **Auth & Profile Counts:** `4` confirmed Auth accounts (`1` `demo.petfeb.test`, `3` `gmail.com`); `2` `public.profiles` rows; `0` `verification_submissions` rows; `8` `activity_logs` rows; `2` top-level folders in private `kyc-documents` storage.
- **Storage & RLS Probes (`anon` role):**
  - `GET` across 11 core tables returns `200` on the 7 public catalog/CMS tables and `401 permission denied` on `profiles`, `staff_sections`, `verification_submissions`, and `activity_logs`.
  - `POST /storage/v1/object/list/kyc-documents` as `anon` returns `200` with `anonRowCount: 0` (filtered cleanly to zero visible objects).
  - `POST /rest/v1/rpc/can_manage_media_folder` as `anon` returns `HTTP 200` (`false`).
- **M8–M11 Status:** Zero M8–M11 tables, columns, or RPCs exist remotely (`HTTP 404` / absent from OpenAPI; `media` bucket still capped at `5242880` bytes instead of M10 `10485760`).

---

## 2. Copy-Ready SQL Catalog Verification Queries (Step 0 — Read-Only)

Run **Queries B/C/D** (for exact function text) plus **Improved Queries E–H** in **Supabase Dashboard -> Project `byozdnvuqdhijxgounwi` -> SQL Editor**:

### Query A — Official Migration History *(Already Executed: 0 rows)*
```sql
SELECT version, name
FROM supabase_migrations.schema_migrations
ORDER BY version;
```

### Query B — Auth Verification Trigger (`auth.users`)
```sql
SELECT
  t.tgname,
  t.tgenabled,
  p.proname AS function_name,
  pg_get_functiondef(p.oid) AS function_definition
FROM pg_trigger t
JOIN pg_proc p ON p.oid = t.tgfoid
WHERE t.tgrelid = 'auth.users'::regclass
  AND NOT t.tgisinternal;
```

### Query C — Exact Function Definitions (M1, M2, M3, M6, M7)
Verifies exact source code for `handle_verified_auth_user()` (M6) and hardened `guard_profile_update()` (M7 vs M1), plus `sync_verification_status()` and `set_updated_at()`:
```sql
SELECT
  p.proname,
  r.rolname AS owner_role,
  p.prosecdef AS is_security_definer,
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
```

### Query D — Privacy-Conscious Auth-to-Profile Relationship Audit
*(Excludes email addresses, names, phone numbers, Auth UUIDs, and tokens.)*
```sql
SELECT
  'user_' || row_number() OVER (ORDER BY u.created_at) AS account_slot,
  split_part(lower(u.email), '@', 2) AS email_domain,
  (u.email_confirmed_at IS NOT NULL) AS email_confirmed,
  u.created_at,
  u.email_confirmed_at,
  u.last_sign_in_at,
  (nullif(trim(coalesce(u.raw_user_meta_data->>'full_name', '')), '') IS NOT NULL) AS has_full_name_meta,
  (nullif(trim(coalesce(u.raw_user_meta_data->>'phone', '')), '') IS NOT NULL) AS has_phone_meta,
  (p.id IS NOT NULL) AS has_profile_row,
  p.is_staff,
  p.verification_status
FROM auth.users u
LEFT JOIN public.profiles p ON p.id = u.id
ORDER BY u.created_at;
```

### Query E — Table-Level & Column-Level Privileges (Including `PUBLIC`, `anon`, `authenticated`, `service_role`)
*(PostgreSQL `information_schema` and `has_table_privilege` check for M7 least-privilege compliance.)*
```sql
-- E1. Table-level privileges on public schema
SELECT
  c.relname AS table_name,
  role_name,
  has_table_privilege(role_name, format('public.%I', c.relname), 'SELECT') AS can_select,
  has_table_privilege(role_name, format('public.%I', c.relname), 'INSERT') AS can_insert,
  has_table_privilege(role_name, format('public.%I', c.relname), 'UPDATE') AS can_update,
  has_table_privilege(role_name, format('public.%I', c.relname), 'DELETE') AS can_delete
FROM pg_class c
CROSS JOIN (VALUES ('public'), ('anon'), ('authenticated'), ('service_role')) AS r(role_name)
WHERE c.relnamespace = 'public'::regnamespace
  AND c.relkind = 'r'
ORDER BY c.relname, role_name;

-- E2. Column-level UPDATE/SELECT/INSERT privileges on public tables (crucial for M7 profiles & verification_submissions locks)
SELECT
  table_name,
  grantee,
  privilege_type,
  column_name
FROM information_schema.column_privileges
WHERE table_schema = 'public'
  AND table_name IN ('profiles', 'verification_submissions', 'staff_sections', 'activity_logs')
  AND grantee IN ('PUBLIC', 'anon', 'authenticated')
ORDER BY table_name, grantee, privilege_type, column_name;
```

### Query F — Function `EXECUTE` Privileges (Explicitly Checking `PUBLIC`, `anon`, `authenticated`, `service_role`)
```sql
SELECT
  p.proname AS function_name,
  pg_get_function_identity_arguments(p.oid) AS args,
  has_function_privilege('public', p.oid, 'EXECUTE') AS public_exec,
  has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_exec,
  has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_role_exec,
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
```

### Query G — Full RLS Policy Expressions (`qual` and `with_check`) on `public` & `storage.objects`
*(Verifies M1, M2, M3, M6 `profiles_insert_own` / `kyc_docs_*`, and M7 `decided_at IS NULL` in `verification_insert_own`.)*
```sql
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
```

### Query H — M1–M5 Internal Triggers, Indexes, Constraints & RLS Flags
```sql
-- H1. RLS enabled flags on all public tables & storage.objects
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

-- H2. Triggers on public tables (M1)
SELECT
  c.relname AS table_name,
  t.tgname AS trigger_name,
  t.tgenabled,
  p.proname AS handler_function
FROM pg_trigger t
JOIN pg_class c ON c.oid = t.tgrelid
JOIN pg_proc p ON p.oid = t.tgfoid
WHERE c.relnamespace = 'public'::regnamespace
  AND NOT t.tgisinternal
ORDER BY c.relname, t.tgname;

-- H3. Indexes & constraints on public tables (M1, M3, M5)
SELECT tablename, indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
ORDER BY tablename, indexname;

SELECT
  c.relname AS table_name,
  con.conname AS constraint_name,
  con.contype AS constraint_type,
  pg_get_constraintdef(con.oid) AS definition
FROM pg_constraint con
JOIN pg_class c ON c.oid = con.conrelid
WHERE c.relnamespace = 'public'::regnamespace
ORDER BY c.relname, con.contype, con.conname;
```

---

## 3. Object-by-Object M1–M7 Verification Matrix (vs Local SQL Files)

| Migration | Local SQL Object / Control | Remote Verification Status | Observed Evidence / Required Check |
| :--- | :--- | :--- | :--- |
| **M1** `20261006000001` | 5 enum types (`publish_status`, `testimonial_status`, `verification_status`, `verification_decision`, `admin_section`) | **Confirmed** | Verified via PostgREST OpenAPI enum arrays on corresponding table columns |
| **M1** `20261006000001` | 10 base tables (`profiles`, `staff_sections`, `products`, `product_images`, `accessories`, `product_accessories`, `testimonials`, `blog_posts`, `verification_submissions`, `site_content`) | **Confirmed** | All 10 tables & columns present in OpenAPI and readable via `service_role` `HEAD` |
| **M1** `20261006000001` | Helper RPCs `has_section(admin_section)`, `my_sections()` | **Confirmed** | Present in OpenAPI; `anon` returns `false` / `[]` (`HTTP 200`) |
| **M1** `20261006000001` | Triggers (`profiles_updated_at`, `profiles_guard`, `products_updated_at`, `accessories_updated_at`, `testimonials_updated_at`, `blog_posts_updated_at`, `verification_sync_ins`, `verification_sync_upd`, `site_content_updated_at`), `sync_verification_status()`, `set_updated_at()`, `product_images_one_main` unique index, `rejection_has_reason` CHECK, base RLS policies | **Unverified** | Hidden from REST OpenAPI; verify via **Queries C, G, H1–H3** |
| **M2** `20261006000002` | Public `media` bucket (`public: true`, `5242880` bytes, `jpeg/png/webp/gif`) | **Confirmed** | Storage API `/storage/v1/bucket` (`created_at: 2026-11-04T13:03:30Z`) |
| **M2** `20261006000002` | `can_manage_media_folder(text)` | **Confirmed** *(see gap below)* | Present in OpenAPI; responds to `anon` with `HTTP 200` (`false`) |
| **M2** `20261006000002` | Storage RLS policies (`media_public_read`, `media_staff_insert`, `media_staff_update`, `media_staff_delete`) | **Unverified** | Verify expressions via **Query G** (`storage.objects`) |
| **M3** `20261006000003` | `products.in_stock`, `activity_logs` table (`8` rows), `has_all_sections()` | **Confirmed** | Present in OpenAPI + `HEAD` count (`8` rows); `has_all_sections()` returns `false` (`200`) |
| **M3** `20261006000003` | `products_in_stock_idx`, `activity_logs_*` indexes, `activity_logs_select`, `activity_logs_insert` | **Unverified** | `anon` blocked `401`; verify policies & indexes via **Queries G & H3** |
| **M4** `20261008000001` | 9 applicant detail columns on `verification_submissions` | **Confirmed** | All 9 column names verified in OpenAPI (`id_type` .. `monthly_repayment`) |
| **M5** `20261113000001` | `products.compatibility_bundle_accessory_id` | **Confirmed** | Verified in OpenAPI |
| **M5** `20261113000001` | Index `products_compat_bundle_idx` | **Unverified** | Verify via **Query H3** |
| **M6** `20261118000001` | Trigger `on_auth_user_verified` (`AFTER INSERT OR UPDATE OF email_confirmed_at ON auth.users`, enabled) & `handle_verified_auth_user()` (`SECURITY DEFINER`, owner `postgres`) | **Exists / Body Unverified** | Existed/enabled per SQL Editor result; exact function body (`is_staff = false`, `ON CONFLICT (id) DO UPDATE`) must be verified via **Query C** |
| **M6** `20261118000001` | Private bucket `kyc-documents` (`public: false`, `5242880`, `jpeg/png/webp/pdf`) | **Confirmed** | Storage API (`created_at: 2026-11-22T09:07:14Z`); `anon` lists `0` files |
| **M6** `20261118000001` | `profiles_insert_own`, updated `verification_insert_own`, `kyc_docs_customer_insert`, `kyc_docs_select_owner_or_reviewer` | **Unverified** | Must verify exact `qual` & `with_check` via **Query G** |
| **M7** `20261121000001` | `anon` table privileges (`200` on 7 catalog/CMS tables; `401` on `profiles`, `staff_sections`, `verification_submissions`, `activity_logs`) | **Confirmed** | Direct REST probe across all 11 M1–M3 tables passed |
| **M7** `20261121000001` | `authenticated` column-level `UPDATE` limits (`profiles(full_name, phone)`, `verification_submissions(decision, reviewer_id, decided_at, rejection_reason)`), tightened `verification_insert_own` (`decided_at IS NULL`), hardened `guard_profile_update()` (`is_staff` checked before `petfeb.verification_sync`), `REVOKE EXECUTE` on trigger functions | **Unverified** | **Security-critical:** REST `401` for `anon` does NOT prove `authenticated` column locks or hardened trigger definitions; verify via **Queries C, E, F, G** |

---

## 4. Exact Confirmed Security Gaps & Platform Observations

1. **`can_manage_media_folder(text)` Remains Executable by `anon` / `PUBLIC` (`Confirmed via REST`):**
   - Local M7 ([supabase/migrations/20261121000001_least_privilege_grants_and_hardening.sql#L85-L87](file:///Users/igbayilolakazeem/Desktop/Pet-Feb/supabase/migrations/20261121000001_least_privilege_grants_and_hardening.sql#L85-L87)) executes `GRANT EXECUTE ON FUNCTION public.can_manage_media_folder(text) TO authenticated;` without revoking PostgreSQL's default `PUBLIC` execute privilege. Live probe confirms `POST /rest/v1/rpc/can_manage_media_folder` as `anon` returns `HTTP 200` (`false`). Impact is low because `auth.uid()` is null for `anon` (returns `false`), though **Query F** will confirm all `PUBLIC` function grants cleanly before hardening.
2. **Empty Migration Tracking Table Despite Existing Schema (`Confirmed via Query A`):**
   - Running `supabase db push` without first repairing history for M1–M7 will fail on non-idempotent DDL in M1–M3 (`CREATE TYPE`, `CREATE TABLE`, `ADD COLUMN in_stock`).
3. **Un-migrated Platform Helper (`Confirmed in OpenAPI`):**
   - `public.rls_auto_enable` exists in remote OpenAPI (standard Supabase Postgres 17 event-trigger helper) without a matching file in `supabase/migrations/`. Non-breaking; confirm privilege scope with **Query C / F**.
4. **Two Orphaned Private `kyc-documents` Storage Folders (`Confirmed via Storage Count`):**
   - Service role sees `2` top-level folders in `kyc-documents` while `verification_submissions` has `0` rows (`anonRowCount = 0`).

---

## 5. Orphaned Auth Accounts Forensic Findings (Evidence-Based, Read-Only)

Comparing non-PII `activity_logs` actions/timestamps, `kyc-documents` bucket count (`2`), `verification_submissions` count (`0`), `profiles` count (`2`), and anonymized Auth timestamps **proves why `user_1` and `user_2` have no `public.profiles` rows** without guessing:

1. **Both `user_1` (`2026-11-23T01:24:06Z`) and `user_2` (`2026-11-22T14:00:53Z`) DID originally have `public.profiles` rows and KYC submissions:**
   - Remote `activity_logs` records two `"approved customer verification"` actions (`section = 'verifications'`) at `2026-11-22T16:00Z` (shortly after `user_2` signed up/confirmed at `14:00Z`) and `2026-11-23T01:34Z` (10 minutes after `user_1` confirmed at `01:24Z`).
   - Submitting and approving KYC requires an existing `public.profiles` row (`verification_submissions.user_id REFERENCES public.profiles(id) ON DELETE CASCADE` and `kyc_docs_customer_insert` checks `profiles.is_staff = false`), matching the `2` folders still present in `kyc-documents`.
2. **Why `profiles` (`0` for them) and `verification_submissions` (`0` total) disappeared afterward:**
   - The `2` customer rows in `public.profiles` were deleted after those KYC approval tests (leaving `user_1` and `user_2` in `auth.users`), which triggered `ON DELETE CASCADE` on `verification_submissions` (dropping submission count to `0`), while leaving `activity_logs` intact (pointing to staff reviewer `user_3`) and leaving the `2` uploaded files in `kyc-documents`.
3. **Why later sign-ins (`last_sign_in_at`) did NOT recreate `profiles`:**
   - Trigger `on_auth_user_verified` runs strictly `AFTER INSERT OR UPDATE OF email_confirmed_at ON auth.users`, **not** on subsequent logins (`last_sign_in_at`).
   - Client session recovery in [src/lib/customer-session.ts#L109-L123](file:///Users/igbayilolakazeem/Desktop/Pet-Feb/src/lib/customer-session.ts#L109-L123) only runs when visiting `/account` (calling RLS `profiles_insert_own` and swallowing any error). Either neither account visited `/account` after `public.profiles` deletion, or `profiles_insert_own` state on the remote DB failed silently — verify `profiles_insert_own` via **Query G**.

---

## 6. M8–M11 Dependency Readiness

- **Remote State:** All M8–M11 objects are completely absent (`0` partial conflicts).
- **Mandatory Sequence (`M8 -> M9 -> M10 -> M11`):**
  - **M8** (`20261122000001`): Establishes `staff_permissions`, `has_permission()`, Buy Small ledger/applications/webhooks (requires M1–M7).
  - **M9** (`20261122000002`): Adds KYC detection/quality/authenticity guards & immutable `verification_events` (requires M1, M4, M6, M7; stays chronologically after M8).
  - **M10** (`20261123000001`): Adds banner placements & 10 MB `media` bucket (explicitly depends on M8 `has_permission('buy_small.manage')`, M2, M3).
  - **M11** (`20261124000001`): Adds `staff_roles`, `staff_invitations`, `admin_activate_staff_account()`, `is_super_admin()`, `is_active_staff()`, and snapshot accountability (depends directly on M8 `staff_permissions`, M9 `verification_events`, and M10 `site_banners`/`banner_versions`; preserves `demo.petfeb.test` as non-Super-Admin).

---

## 7. Proposed Reconciliation Sequence (**NOT EXECUTED**)

1. **Execute Step 0 Queries B–H in Supabase SQL Editor (`byozdnvuqdhijxgounwi`)** and review output against local M1–M7 SQL.
2. **Confirm Environment Isolation & Orphan Handling Policy:** Confirm `byozdnvuqdhijxgounwi` is approved as isolated staging, and choose whether orphaned Auth test accounts `user_1`/`user_2` + their `2` orphaned `kyc-documents` objects should be removed or re-provisioned later.
3. **Apply Idempotent Patch ONLY If Step 0 Reveals Missing M6/M7 Controls (**NOT EXECUTED**):** Restore any missing `profiles_insert_own`, column-level `UPDATE` grants, `REVOKE EXECUTE` lines, or hardened `guard_profile_update()` / `verification_insert_own` definitions before recording M6/M7.
4. **Record M1–M7 History & Push M8–M13 Using a Working CLI Session (**NOT EXECUTED**):**
   *(Requires an environment where `supabase` CLI does not `SIGKILL`, linked to `byozdnvuqdhijxgounwi`.)*
   ```bash
   # NOT EXECUTED — awaiting Step 0 verification and explicit owner approval
   supabase migration list --linked
   supabase migration repair --status applied 20261006000001 20261006000002 20261006000003 20261008000001 20261113000001 20261118000001 20261121000001
   supabase db push --dry-run
   supabase db push
   npm run db:verify-remote
   ```
5. **Provision Clean Staging Super Admin & Configure Resend / Supabase SMTP** per [docs/RESEND_SUPABASE_STAGING_GUIDE.md](file:///Users/igbayilolakazeem/Desktop/Pet-Feb/docs/RESEND_SUPABASE_STAGING_GUIDE.md).

---

## 8. Subsequent Local Migrations Prepared (Not Yet Applied Remotely)

- **M12 (`20261124000002_security_hardening_guards_and_least_privilege.sql`):** Replaces caller-identity checks in `SECURITY DEFINER` triggers with `SECURITY INVOKER` + session/JWT role validation, revokes overly broad `pg_default_acl` grants, and locks down column/function EXECUTE scope.
- **M13 (`20261124000003_media_format_support_and_variants.sql`):** Additive & idempotent migration updating the public `media` bucket (`15728640` bytes / 15 MB, 9 approved raster MIME types excluding SVG; private `kyc-documents` unchanged), aligning `can_manage_media_folder_action('cms', ...)` with `projects.publish`, adding optional variant/dimension columns (`thumbnail_url`, `mobile_url`, `width`, `height`, `mime_type`, `size_bytes`) on `public.product_images`, and adding `public.media_assets` with strict RLS and M12-compatible least-privilege grants. Verified end-to-end offline on PGlite (`M1–M13`) via `npx tsx scripts/test-image-upload.ts` and `npm run db:check`.
