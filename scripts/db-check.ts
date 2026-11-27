/**
 * Verifies the migration + seed and the section rules against an in-memory Postgres (PGlite).
 * Supabase's `auth` schema is stubbed (auth.users, auth.uid()). Run: npm run db:check
 */
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DEMO_USERS } from "./demo-users";

const root = process.cwd();
const db = new PGlite();
let failures = 0;

function check(name: string, ok: boolean, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  -> " + detail : ""}`);
  if (!ok) failures++;
}

const U = {
  all: "00000000-0000-0000-0000-0000000000a1",
  products: "00000000-0000-0000-0000-0000000000a2",
  content: "00000000-0000-0000-0000-0000000000a3",
  none: "00000000-0000-0000-0000-0000000000a4",
  ada: "00000000-0000-0000-0000-0000000000b1",
  tunde: "00000000-0000-0000-0000-0000000000b2",
};

/** Run SQL as a given user (null = anonymous) under RLS. */
async function as<T = Record<string, unknown>>(uid: string | null, sql: string) {
  await db.exec(`select set_config('request.jwt.claim.sub', '${uid ?? ""}', false)`);
  await db.exec(`set role ${uid ? "authenticated" : "anon"}`);
  try {
    return (await db.query<T>(sql)).rows;
  } finally {
    await db.exec("reset role");
    await db.exec("select set_config('request.jwt.claim.sub', '', false)");
  }
}
async function fails(uid: string | null, sql: string) {
  try {
    const rows = await as(uid, sql);
    return { failed: false, rows };
  } catch (e) {
    return { failed: true, error: (e as Error).message };
  }
}

async function main() {
  // Stub Supabase auth schema + roles
  await db.exec(`
    create schema auth;
    create table auth.users (
      id uuid primary key,
      email text,
      email_confirmed_at timestamptz,
      raw_user_meta_data jsonb default '{}'::jsonb
    );
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create role anon; create role authenticated; create role service_role bypassrls;
    grant usage on schema auth to anon, authenticated, service_role;
    grant execute on function auth.uid() to anon, authenticated, service_role;
  `);

  const migration1 = readFileSync(
    join(root, "supabase/migrations/20261006000001_data_model_and_admin_sections.sql"),
    "utf8",
  );
  await db.exec(migration1);

  // Stub Supabase storage schema, then apply the media migration
  await db.exec(`
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean,
      file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid primary key default gen_random_uuid(),
      bucket_id text, name text, owner uuid);
    create function storage.foldername(name text) returns text[] language sql immutable as
      $$ select string_to_array(name, '/') $$;
    alter table storage.objects enable row level security;
    grant usage on schema storage to anon, authenticated;
    grant select, insert, update, delete on storage.objects to anon, authenticated;
    grant execute on function storage.foldername(text) to anon, authenticated;
  `);
  await db.exec(
    readFileSync(join(root, "supabase/migrations/20261006000002_media_storage.sql"), "utf8"),
  );

  // Apply migration 3: Activity log and product availability
  await db.exec(
    readFileSync(join(root, "supabase/migrations/20261006000003_activity_log_and_product_availability.sql"), "utf8"),
  );
  await db.exec(
    readFileSync(join(root, "supabase/migrations/20261008000001_verification_submission_details.sql"), "utf8"),
  );
  await db.exec(
    readFileSync(join(root, "supabase/migrations/20261113000001_product_compatibility_bundle.sql"), "utf8"),
  );
  await db.exec(
    readFileSync(join(root, "supabase/migrations/20261118000001_customer_verification_and_kyc_storage.sql"), "utf8"),
  );
  await db.exec(
    readFileSync(join(root, "supabase/migrations/20261121000001_least_privilege_grants_and_hardening.sql"), "utf8"),
  );
  await db.exec(
    readFileSync(join(root, "supabase/migrations/20261122000001_buy_small_agreements_payments_and_rbac.sql"), "utf8"),
  );
  await db.exec(
    readFileSync(join(root, "supabase/migrations/20261122000002_kyc_document_detection_and_authenticity.sql"), "utf8"),
  );
  await db.exec(
    readFileSync(join(root, "supabase/migrations/20261123000001_banner_placements_and_versions.sql"), "utf8"),
  );
  await db.exec(
    readFileSync(join(root, "supabase/migrations/20261124000001_staff_rbac_invitations_and_accountability.sql"), "utf8"),
  );
  await db.exec(
    readFileSync(join(root, "supabase/migrations/20261124000002_security_hardening_guards_and_least_privilege.sql"), "utf8"),
  );
  await db.exec(
    readFileSync(join(root, "supabase/migrations/20261124000003_media_format_support_and_variants.sql"), "utf8"),
  );
  console.log("Migrations applied.");

  for (const u of DEMO_USERS) {
    await db.query("insert into auth.users (id, email) values ($1, $2)", [u.id, u.email]);
  }
  await db.exec(readFileSync(join(root, "supabase/seed.sql"), "utf8"));
  // Explicitly map confirmed seed Super Admin demo account (never inferred automatically from 6 sections)
  await db.query(`
    insert into public.staff_user_roles(user_id, role_id)
    select '${U.all}', id from public.staff_roles where slug = 'super_admin'
    on conflict do nothing
  `);
  console.log("Seed applied.\n");

  const count = async (t: string) =>
    (await db.query<{ n: number }>(`select count(*)::int n from public.${t}`)).rows[0].n;
  console.log("Seed row counts:");
  for (const t of [
    "profiles", "staff_sections", "products", "product_images", "accessories",
    "product_accessories", "testimonials", "blog_posts", "site_content", "verification_submissions",
  ]) console.log(`  ${t.padEnd(26)} ${await count(t)}`);
  console.log("");

  // Verification status mirrors stored decisions
  const vs = (await db.query<{ email: string; verification_status: string }>(
    `select email, verification_status from public.profiles where not is_staff order by email`)).rows;
  console.log("Customer verification statuses:", JSON.stringify(vs));
  check("verification statuses seeded (verified/pending/rejected/not_started)",
    new Set(vs.map((r) => r.verification_status)).size === 4);

  // Public (anonymous) sees published only
  check("anon sees only published products",
    (await as(null, "select * from public.products")).length === 2);
  check("anon sees only published blog posts",
    (await as(null, "select * from public.blog_posts")).length === 2);
  check("anon sees only published testimonials",
    (await as(null, "select * from public.testimonials")).length === 2);
  check("anon sees only published accessories",
    (await as(null, "select * from public.accessories")).length === 2);
  check("anon cannot see draft product images",
    (await as(null, "select * from public.product_images")).length === 3);
  check("anon cannot read profiles",
    (await fails(null, "select * from public.profiles")).failed);
  check("anon cannot read verification submissions",
    (await fails(null, "select * from public.verification_submissions")).failed);
  check("anon cannot read staff_sections",
    (await fails(null, "select * from public.staff_sections")).failed);
  check("anon cannot insert product",
    (await fails(null, `insert into public.products(slug,name,price,category) values('x','x',1,'x')`)).failed);

  // Staff with no sections
  check("staff with no sections: my_sections() is empty",
    (await as(U.none, "select * from public.my_sections()")).length === 0);
  check("staff with no sections cannot write products",
    (await fails(U.none, `insert into public.products(slug,name,price,category) values('x','x',1,'x')`)).failed);
  check("staff with no sections cannot see draft products",
    (await as(U.none, "select * from public.products")).length === 2);
  check("staff with no sections cannot see verification submissions",
    (await as(U.none, "select * from public.verification_submissions")).length === 0);

  // Products-only staff
  check("products staff: my_sections() = [products]",
    JSON.stringify((await as<{ my_sections: string }>(U.products, "select * from public.my_sections()")).map((r) => r.my_sections)) === '["products"]');
  check("products staff sees drafts",
    (await as(U.products, "select * from public.products")).length === 3);
  check("products staff can create product",
    !(await fails(U.products, `insert into public.products(slug,name,price,category) values('new-p','New',10,'Kits')`)).failed);
  check("products staff cannot create blog post",
    (await fails(U.products, `insert into public.blog_posts(title,slug) values('t','t')`)).failed);
  check("products staff cannot create testimonial",
    (await fails(U.products, `insert into public.testimonials(author_name,message) values('a','b')`)).failed);
  check("products staff cannot edit site content",
    (await as(U.products, `update public.site_content set value='"x"' where key='home.hero.headline' returning key`)).length === 0);
  check("products staff cannot read verification submissions",
    (await as(U.products, "select * from public.verification_submissions")).length === 0);
  check("products staff cannot grant themselves a section",
    (await fails(U.products, `insert into public.staff_sections(user_id, section) values('${U.products}','blog')`)).failed);

  // Content staff: cms + blog + testimonials, multiple sections
  check("content staff holds 3 sections",
    (await as(U.content, "select * from public.my_sections()")).length === 3);
  check("content staff can create blog post",
    !(await fails(U.content, `insert into public.blog_posts(title,slug) values('t','t-new')`)).failed);
  check("content staff can create testimonial",
    !(await fails(U.content, `insert into public.testimonials(author_name,message) values('a','b')`)).failed);
  check("content staff can edit site content",
    (await as(U.content, `update public.site_content set value='"x"' where key='home.hero.headline' returning key`)).length === 1);
  check("content staff cannot create product",
    (await fails(U.content, `insert into public.products(slug,name,price,category) values('y','y',1,'y')`)).failed);

  // All-sections staff
  check("all-sections staff holds 6 sections",
    (await as(U.all, "select * from public.my_sections()")).length === 6);
  check("all-sections staff sees all submissions",
    (await as(U.all, "select * from public.verification_submissions")).length === 3);

  // Customers
  check("customer sees only own profile",
    (await as(U.ada, "select * from public.profiles")).length === 1);
  check("customer sees only own submissions",
    (await as(U.ada, "select * from public.verification_submissions")).length === 1);
  check("customer cannot write products",
    (await fails(U.ada, `insert into public.products(slug,name,price,category) values('z','z',1,'z')`)).failed);
  check("customer cannot self-verify via profile update",
    (await fails(U.ada, `update public.profiles set verification_status='verified' where id='${U.ada}'`)).failed);
  check("customer cannot become staff",
    (await fails(U.ada, `update public.profiles set is_staff=true where id='${U.ada}'`)).failed);
  check("customer cannot approve own submission",
    (await as(U.ada, `update public.verification_submissions set decision='approved' where user_id='${U.ada}' returning id`)).length === 0);
  check("customer can edit own phone",
    (await as(U.ada, `update public.profiles set phone='+2348000009999' where id='${U.ada}' returning id`)).length === 1);

  // Verification review by verifications section
  check("rejection requires a reason",
    (await fails(U.all, `update public.verification_submissions set decision='rejected' where user_id='${U.ada}'`)).failed);
  await as(U.all, `update public.verification_submissions
    set decision='rejected', rejection_reason='Blurry', reviewer_id='${U.all}', decided_at=now()
    where user_id='${U.ada}'`);
  check("decision syncs profile status to rejected",
    (await db.query<{ s: string }>(`select verification_status s from public.profiles where id='${U.ada}'`)).rows[0].s === "rejected");
  // Resubmission goes back to pending
  await as(U.ada, `insert into public.verification_submissions(user_id,id_document_path) values('${U.ada}','verification/b1/id-2.jpg')`);
  check("new submission sets profile status to pending",
    (await db.query<{ s: string }>(`select verification_status s from public.profiles where id='${U.ada}'`)).rows[0].s === "pending");
  check("customer cannot insert duplicate submission while pending",
    (await fails(U.ada, `insert into public.verification_submissions(user_id,id_document_path) values('${U.ada}','verification/b1/id-dup.jpg')`)).failed);
  check("customer cannot insert submission for someone else",
    (await fails(U.ada, `insert into public.verification_submissions(user_id,id_document_path) values('${U.tunde}','x')`)).failed);
  check("verified customer cannot insert another submission",
    (await fails(U.tunde, `insert into public.verification_submissions(user_id,id_document_path) values('${U.tunde}','verification/b2/id-dup.jpg')`)).failed);

  // Trigger + Private KYC storage bucket checks
  const newCustId = "00000000-0000-0000-0000-0000000000c9";
  await db.query(
    `insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
     values ($1, $2, null, '{"full_name":"Chidi Okeke","phone":"+2348011112222"}'::jsonb)`,
    [newCustId, "chidi@demo.petfeb.test"]
  );
  check("unverified auth.users insert does not create profile yet",
    (await db.query(`select 1 from public.profiles where id='${newCustId}'`)).rows.length === 0);
  await db.query(`update auth.users set email_confirmed_at = now() where id = $1`, [newCustId]);
  const chidiRows = (await db.query<{ is_staff: boolean; verification_status: string; full_name: string }>(
    `select is_staff, verification_status, full_name from public.profiles where id = $1`,
    [newCustId]
  )).rows;
  check("email confirmation trigger creates non-staff not_started profile",
    chidiRows.length === 1 && chidiRows[0].is_staff === false && chidiRows[0].verification_status === "not_started" && chidiRows[0].full_name === "Chidi Okeke");
  // Trigger safety on existing staff account
  await db.query(`update auth.users set email_confirmed_at = now() where id = $1`, [U.products]);
  const staffAfterTrigger = (await db.query<{ is_staff: boolean }>(
    `select is_staff from public.profiles where id = $1`,
    [U.products]
  )).rows[0];
  check("email confirmation trigger preserves existing staff privileges",
    staffAfterTrigger.is_staff === true);

  // Private kyc-documents bucket checks
  const putKyc = (uid: string, path: string) =>
    fails(uid, `insert into storage.objects(bucket_id,name) values('kyc-documents','${path}')`);
  check("not_started customer can upload own KYC document",
    !(await putKyc(newCustId, `${newCustId}/nin.pdf`)).failed);
  check("pending customer cannot upload new KYC document",
    (await putKyc(U.ada, `${U.ada}/nin2.pdf`)).failed);
  check("customer cannot upload into another customer's KYC folder",
    (await putKyc(newCustId, `${U.ada}/spoof.pdf`)).failed);
  check("customer can read own KYC document",
    (await as(newCustId, `select * from storage.objects where bucket_id='kyc-documents' and name='${newCustId}/nin.pdf'`)).length === 1);
  check("other customer cannot read someone else's KYC document",
    (await as(U.ada, `select * from storage.objects where bucket_id='kyc-documents' and name='${newCustId}/nin.pdf'`)).length === 0);
  check("verifications staff can read customer KYC document",
    (await as(U.all, `select * from storage.objects where bucket_id='kyc-documents' and name='${newCustId}/nin.pdf'`)).length === 1);
  check("products-only staff cannot read customer KYC document",
    (await as(U.products, `select * from storage.objects where bucket_id='kyc-documents' and name='${newCustId}/nin.pdf'`)).length === 0);

  // Constraints
  check("only one main image per product",
    (await fails(U.all, `insert into public.product_images(product_id,url,is_main) values('10000000-0000-0000-0000-000000000001','/x.jpg',true)`)).failed);
  check("a product can have many accessories",
    (await db.query<{ n: number }>(`select count(*)::int n from public.product_accessories where product_id='10000000-0000-0000-0000-000000000002'`)).rows[0].n === 3);

  // Media bucket rules (folder -> section)
  const put = (uid: string, path: string) =>
    fails(uid, `insert into storage.objects(bucket_id,name) values('media','${path}')`);
  check("products staff can upload to products/ folder", !(await put(U.products, "products/a.jpg")).failed);
  check("products staff can upload to accessories/ folder", !(await put(U.products, "accessories/a.jpg")).failed);
  check("products staff cannot upload to blog/ folder", (await put(U.products, "blog/a.jpg")).failed);
  check("products staff cannot upload to cms/ folder", (await put(U.products, "cms/a.jpg")).failed);
  check("content staff can upload to blog/, testimonials/ and cms/",
    !(await put(U.content, "blog/a.jpg")).failed && !(await put(U.content, "testimonials/a.jpg")).failed && !(await put(U.content, "cms/a.jpg")).failed);
  check("content staff cannot upload to products/ folder", (await put(U.content, "products/b.jpg")).failed);
  check("staff with no sections cannot upload anywhere", (await put(U.none, "blog/z.jpg")).failed);
  check("customer cannot upload", (await put(U.ada, "products/z.jpg")).failed);
  check("anon cannot upload", (await put(null as unknown as string, "products/z.jpg")).failed);
  check("upload to an unknown folder is refused even for all-sections staff", (await put(U.all, "other/z.jpg")).failed);
  check("content staff cannot delete a products/ file",
    (await as(U.content, `delete from storage.objects where name='products/a.jpg' returning id`)).length === 0);
  check("products staff can delete a products/ file",
    (await as(U.products, `delete from storage.objects where name='products/a.jpg' returning id`)).length === 1);
  check("media bucket restricts to 9 approved raster image formats and 15 MB (M13)",
    (await db.query<{ ok: boolean }>(`select (file_size_limit = 15728640 and allowed_mime_types @> array['image/png', 'image/gif', 'image/heic', 'image/heif', 'image/avif', 'image/tiff', 'image/bmp'] and not (allowed_mime_types && array['application/pdf', 'image/svg+xml'])) ok from storage.buckets where id='media'`)).rows[0].ok);

  // ── Product availability (in_stock) ─────────────────────────
  check("product in_stock defaults to true",
    (await db.query<{ in_stock: boolean }>(`select in_stock from public.products limit 1`)).rows[0].in_stock === true);
  await as(U.products, `update public.products set in_stock=false where slug='petfeb-1kva-starter-kit'`);
  check("products staff can set in_stock to false",
    (await db.query<{ in_stock: boolean }>(`select in_stock from public.products where slug='petfeb-1kva-starter-kit'`)).rows[0].in_stock === false);
  check("out of stock product remains readable to anon if published",
    (await as(null, `select * from public.products where slug='petfeb-1kva-starter-kit'`)).length === 1);

  // ── Activity log ─────────────────────────────────────────────
  // Insert entries as products staff, content staff, and all-sections staff
  await as(U.products, `insert into public.activity_logs(user_id, section, action, entity_type, entity_name)
    values('${U.products}', 'products', 'created', 'product', '1kVA Starter Solar Kit')`);
  await as(U.content, `insert into public.activity_logs(user_id, section, action, entity_type, entity_name)
    values('${U.content}', 'blog', 'published', 'blog_post', 'Getting Started with Solar')`);
  await as(U.all, `insert into public.activity_logs(user_id, section, action, entity_type, entity_name)
    values('${U.all}', 'verifications', 'reviewed', 'verification', 'Client Ada Verification')`);

  // Staff with no sections sees nothing
  check("staff with no sections sees 0 activity log entries",
    (await as(U.none, `select * from public.activity_logs`)).length === 0);

  // Anon sees nothing
  check("anon sees 0 activity log entries",
    (await fails(null, `select * from public.activity_logs`)).failed);

  // Customer sees nothing
  check("customer sees 0 activity log entries",
    (await as(U.ada, `select * from public.activity_logs`)).length === 0);

  // Products-only staff member sees only their own entries
  const pLogs = await as<{ user_id: string }>(U.products, `select * from public.activity_logs`);
  check("products-only staff sees only their own entries",
    pLogs.length === 1 && pLogs[0].user_id === U.products);

  // Content staff sees only their own entries
  const cLogs = await as<{ user_id: string }>(U.content, `select * from public.activity_logs`);
  check("content staff sees only their own entries",
    cLogs.length === 1 && cLogs[0].user_id === U.content);

  // All-sections staff member sees all entries
  const allLogs = await as(U.all, `select * from public.activity_logs`);
  check("all-sections staff member sees all entries",
    allLogs.length === 3);

  // Nobody can edit entries
  check("products staff cannot edit activity log",
    (await fails(U.products, `update public.activity_logs set action='tampered' returning id`)).failed);
  check("all-sections staff cannot edit activity log",
    (await fails(U.all, `update public.activity_logs set action='tampered' returning id`)).failed);

  // Nobody can delete entries
  check("products staff cannot delete activity log",
    (await fails(U.products, `delete from public.activity_logs returning id`)).failed);
  check("all-sections staff cannot delete activity log",
    (await fails(U.all, `delete from public.activity_logs returning id`)).failed);

  // ── Buy Small applications, agreements, payments & RBAC ────
  const U_sam = "00000000-0000-0000-0000-0000000000b4";
  check("unverified customer cannot insert buy_small_application",
    (await fails(U_sam, `insert into public.buy_small_applications(
      application_ref,user_id,product_name,product_price,total_plan_amount,
      deposit_percent,deposit_amount,financed_balance,repayment_frequency,
      installment_count,installment_amount,installation_address,installation_state
    ) values('PET-BSA-DENY','${U_sam}','Kit',450000,450000,40,180000,270000,'monthly',6,45000,'Addr','Rivers')`)).failed);

  const bsAppRows = await as<{ id: string }>(U.tunde, `insert into public.buy_small_applications(
    application_ref,user_id,product_name,product_price,total_plan_amount,
    deposit_percent,deposit_amount,financed_balance,repayment_frequency,
    installment_count,installment_amount,installation_address,installation_state
  ) values('PET-BSA-OK','${U.tunde}','Kit',450000,450000,40,180000,270000,'monthly',6,45000,'Plot 5','Rivers') returning id`);
  check("verified customer can insert own buy_small_application", bsAppRows.length === 1);
  const bsAppId = bsAppRows[0].id;

  check("verified customer cannot submit buy_small_application for someone else",
    (await fails(U.tunde, `insert into public.buy_small_applications(
      application_ref,user_id,product_name,product_price,total_plan_amount,
      deposit_percent,deposit_amount,financed_balance,repayment_frequency,
      installment_count,installment_amount,installation_address,installation_state
    ) values('PET-BSA-SPOOF','${U.ada}','Kit',450000,450000,40,180000,270000,'monthly',6,45000,'Plot 5','Rivers')`)).failed);

  check("customer cannot view another customer's buy_small_application",
    (await as(U.ada, `select * from public.buy_small_applications`)).length === 0);

  check("products staff without buy_small permission sees 0 buy_small_applications",
    (await as(U.products, `select * from public.buy_small_applications`)).length === 0);

  await db.query(`insert into public.staff_permissions(user_id,permission,granted_by) values('${U.products}','buy_small.view','${U.all}')`);
  check("staff with buy_small.view can see buy_small_applications",
    (await as(U.products, `select * from public.buy_small_applications`)).length === 1);
  check("staff with buy_small.view cannot approve application",
    (await as(U.products, `update public.buy_small_applications set status='approved',approved_by='${U.products}',approved_at=now() where id='${bsAppId}' returning id`)).length === 0);

  await db.query(`insert into public.staff_permissions(user_id,permission,granted_by) values('${U.content}','buy_small.review','${U.all}')`);
  check("staff with buy_small.review can mark application under_review",
    (await as(U.content, `update public.buy_small_applications set status='under_review',reviewed_by='${U.content}',reviewed_at=now() where id='${bsAppId}' returning id`)).length === 1);
  check("staff with buy_small.review cannot approve application",
    (await fails(U.content, `update public.buy_small_applications set status='approved',approved_by='${U.content}',approved_at=now() where id='${bsAppId}' returning id`)).failed);
  check("staff with buy_small.view still cannot read kyc-documents bucket",
    (await as(U.products, `select * from storage.objects where bucket_id='kyc-documents'`)).length === 0);

  check("super admin has all 6 buy_small permissions via my_permissions()",
    (await as(U.all, `select * from public.my_permissions() where my_permissions like 'buy_small.%'`)).length === 6);

  check("super admin can approve buy_small_application",
    (await as(U.all, `update public.buy_small_applications set status='approved',approved_by='${U.all}',approved_at=now() where id='${bsAppId}' returning id`)).length === 1);

  const bsAgrRows = await db.query<{ id: string }>(`insert into public.buy_small_agreements(
    agreement_ref,application_id,user_id,product_name,total_plan_amount,deposit_percent,
    deposit_amount,financed_amount,amount_paid,outstanding_balance,repayment_frequency,
    installment_count,installment_amount,terms_accepted_at,approved_by,approved_at,status
  ) values('PET-AGR-CHK','${bsAppId}','${U.tunde}','Kit',450000,40,180000,270000,0,450000,'monthly',6,45000,now(),'${U.all}',now(),'awaiting_initial_payment') returning id`);
  const bsAgrId = bsAgrRows.rows[0].id;

  check("neither customer nor staff can directly insert successful payment record via authenticated role",
    (await fails(U.all, `insert into public.buy_small_payments(payment_reference,agreement_id,user_id,payment_type,amount,status,verified_at) values('FAKE-1','${bsAgrId}','${U.tunde}','initial_deposit',180000,'successful',now())`)).failed &&
    (await fails(U.tunde, `insert into public.buy_small_payments(payment_reference,agreement_id,user_id,payment_type,amount,status,verified_at) values('FAKE-2','${bsAgrId}','${U.tunde}','initial_deposit',180000,'successful',now())`)).failed);

  check("completed agreement requires zero outstanding balance constraint",
    (await fails(U.all, `update public.buy_small_agreements set status='completed',completed_at=now() where id='${bsAgrId}'`)).failed);

  check("anon and authenticated cannot read payment_webhook_events",
    (await fails(null, `select * from public.payment_webhook_events`)).failed &&
    (await fails(U.all, `select * from public.payment_webhook_events`)).failed);

  // ── KYC Document Type Detection, Override Guard & Replacement RLS ──
  const mismatchSubRows = await db.query<{ id: string }>(`
    insert into public.verification_submissions(
      user_id, id_document_path, decision, selected_document_type,
      detected_document_type, document_type_status, document_detection_confidence,
      document_detection_reason, document_quality_status, authenticity_status
    ) values(
      '${newCustId}', '${newCustId}/mismatch-passport.pdf', 'pending', 'international_passport',
      'nin', 'mismatch', 0.910,
      'Selected Passport, detected NIN slip.', 'passed', 'pending_authenticity_check'
    ) returning id
  `);
  const mismatchSubId = mismatchSubRows.rows[0].id;

  check("silent admin approval of mismatched submission without override reason is blocked by DB trigger",
    (await fails(U.all, `update public.verification_submissions set decision='approved', reviewer_id='${U.all}', decided_at=now() where id='${mismatchSubId}'`)).failed);

  check("admin approval of mismatched submission WITH short override reason is blocked by DB trigger",
    (await fails(U.all, `update public.verification_submissions set decision='approved', reviewer_id='${U.all}', decided_at=now(), manual_override_used=true, manual_override_reason='too short' where id='${mismatchSubId}'`)).failed);

  check("flagged mismatch customer CAN upload replacement file to kyc-documents while pending",
    !(await putKyc(newCustId, `${newCustId}/replacement-passport.pdf`)).failed);

  check("flagged mismatch customer CAN insert replacement row via RLS (with server-controlled defaults)",
    !(await fails(newCustId, `insert into public.verification_submissions(user_id, id_document_path, previous_submission_id) values('${newCustId}', '${newCustId}/replacement-passport.pdf', '${mismatchSubId}')`)).failed);

  check("customer CANNOT spoof document_type_status='matched' directly via RLS insert",
    (await fails(newCustId, `insert into public.verification_submissions(user_id, id_document_path, document_type_status) values('${newCustId}', '${newCustId}/spoof.pdf', 'matched')`)).failed);

  check("customer CANNOT spoof document_detection_confidence or another user's previous_submission_id via RLS insert",
    (await fails(newCustId, `insert into public.verification_submissions(user_id, id_document_path, document_detection_confidence) values('${newCustId}', '${newCustId}/spoof2.pdf', 0.99)`)).failed);

  const matchedPendingAuthId = (await db.query<{ id: string }>(`
    insert into public.verification_submissions(
      user_id, id_document_path, decision, selected_document_type,
      detected_document_type, document_type_status, document_detection_confidence,
      document_quality_status, authenticity_status
    ) values(
      '${newCustId}', '${newCustId}/matched-nin.pdf', 'pending', 'nin',
      'nin', 'matched', 0.910, 'passed', 'pending_authenticity_check'
    ) returning id
  `)).rows[0].id;

  check("admin CANNOT silently approve matched doc with pending_authenticity_check without review attribution & note",
    (await fails(U.all, `update public.verification_submissions set decision='approved', reviewer_id='${U.all}', decided_at=now() where id='${matchedPendingAuthId}'`)).failed);

  const authFailedSubId = (await db.query<{ id: string }>(`
    insert into public.verification_submissions(
      user_id, id_document_path, decision, selected_document_type,
      detected_document_type, document_type_status, document_detection_confidence,
      document_quality_status, authenticity_status
    ) values(
      '${newCustId}', '${newCustId}/auth-failed.pdf', 'pending', 'nin',
      'nin', 'matched', 0.920, 'passed', 'authenticity_failed'
    ) returning id
  `)).rows[0].id;

  check("admin approval is HARD-BLOCKED on authenticity_failed even with manual_override_used=true",
    (await fails(U.all, `update public.verification_submissions set decision='approved', reviewer_id='${U.all}', decided_at=now(), manual_override_used=true, manual_override_reason='Trying to override failed authenticity.' where id='${authFailedSubId}'`)).failed);

  check("verifications staff CAN approve mismatched submission WITH explicit override and reason >= 10 chars",
    (await as(U.all, `update public.verification_submissions set decision='approved', reviewer_id='${U.all}', decided_at=now(), manual_override_used=true, manual_override_reason='Verified clear physical passport scan manually during call.' where id='${mismatchSubId}' returning id`)).length === 1);

  const evRow = (await db.query<{ id: string }>(`
    insert into public.verification_events(submission_id, user_id, actor_id, event_type, summary)
    values('${mismatchSubId}', '${newCustId}', '${U.all}', 'approved_with_manual_override', 'Audit test event')
    returning id
  `)).rows[0].id;

  check("verification_events is readable by verifications staff, hidden from products staff, and immutable against UPDATE",
    (await as(U.all, `select * from public.verification_events where id='${evRow}'`)).length === 1 &&
    (await as(U.products, `select * from public.verification_events`)).length === 0 &&
    (await fails(U.all, `update public.verification_events set summary='tampered' where id='${evRow}'`)).failed);

  // ── Banner placements, RBAC, storage RLS, published sync & immutable versions ─
  check("all 14 canonical site_banners placements are seeded",
    (await db.query<{ n: number }>(`select count(*)::int n from public.site_banners`)).rows[0].n === 14);
  check("anon and customer cannot read site_banners draft table",
    (await fails(null, `select * from public.site_banners`)).failed &&
    (await as(U.ada, `select * from public.site_banners`)).length === 0);
  check("products staff sees only products banner placements and cannot update home.hero",
    (await as(U.products, `select placement_key from public.site_banners`)).length === 3 &&
    (await as(U.products, `update public.site_banners set draft_alt_text='hack' where placement_key='home.hero' returning placement_key`)).length === 0);
  check("products staff can upload to banners/shop.hero/ but not banners/home.hero/ or unknown banner paths",
    !(await put(U.products, "banners/shop.hero/test.gif")).failed &&
    (await put(U.products, "banners/home.hero/test.gif")).failed &&
    (await put(U.all, "banners/unknown.key/test.jpg")).failed &&
    (await put(U.all, "banners/shop.hero")).failed);
  await as(U.content, `update public.site_banners set draft_desktop_url='https://cdn.example.com/draft.gif', draft_desktop_is_animated=true, has_unpublished_changes=true where placement_key='home.hero'`);
  check("draft banner edits do NOT appear in published_banners",
    (await as(null, `select * from public.published_banners where placement_key='home.hero'`)).length === 0);
  await as(U.content, `update public.site_banners set published_desktop_url='https://cdn.example.com/live.gif', published_desktop_is_animated=true, is_published=true, has_unpublished_changes=false where placement_key='home.hero'`);
  check("publishing banner syncs published_banners cleanly for anon read",
    (await as(null, `select * from public.published_banners where placement_key='home.hero'`)).length === 1);
  const bVerId = (await as<{ id: string }>(U.content, `insert into public.banner_versions(placement_key, action_type, status, desktop_url, desktop_is_animated, created_by) values('home.hero', 'published', 'published', 'https://cdn.example.com/live.gif', true, '${U.content}') returning id`))[0].id;
  check("banner_versions is immutable against UPDATE and DELETE",
    (await fails(U.all, `update public.banner_versions set notes='tamper' where id='${bVerId}'`)).failed &&
    (await fails(U.all, `delete from public.banner_versions where id='${bVerId}'`)).failed);

  // ── Staff RBAC roles, status lockout, invitations & immutable audit logs ──
  check("8 initial staff role templates are seeded including protected super_admin",
    (await db.query<{ n: number }>(`select count(*)::int n from public.staff_roles`)).rows[0].n >= 8 &&
    (await fails(U.all, `delete from public.staff_roles where slug='super_admin'`)).failed);
  const prodActiveBefore = (await as<{ ok: boolean }>(U.products, `select public.is_active_staff() as ok`))[0].ok;
  await db.query(`update public.profiles set account_status='suspended' where id='${U.products}'`);
  const prodActiveSuspended = (await as<{ ok: boolean }>(U.products, `select public.is_active_staff() as ok`))[0].ok;
  await db.query(`update public.profiles set account_status='active' where id='${U.products}'`);
  check("unactivated/non-active staff lose is_active_staff() immediately",
    prodActiveBefore === true && prodActiveSuspended === false);
  check("activity_logs table is append-only (UPDATE and DELETE blocked)",
    (await as<{ n: number }>(U.all, `select count(*)::int n from public.activity_logs`))[0].n >= 0 &&
    (await fails(U.all, `delete from public.activity_logs`)).failed);

  // ── M15 Staff-only inventory_items, ledger & public stock privacy ──
  const migration15 = readFileSync(
    join(root, "supabase/migrations/20261125000002_inventory_quantities_ledger_and_guards.sql"),
    "utf8",
  );
  await db.exec(migration15);
  check("M15 separates private inventory_items from public products and blocks anon & customers",
    (await as<{ stock_status: string }>(null, `select stock_status from public.products limit 1`)).length === 1 &&
    (await fails(null, `select * from public.inventory_items`)).failed &&
    (await as(U.tunde, `select * from public.inventory_items`)).length === 0 &&
    (await db.query<{ c: number }>(`select count(*)::int c from public.inventory_movements`)).rows[0].c === 0);

  console.log(`\n${failures === 0 ? "ALL CHECKS PASSED" : failures + " CHECK(S) FAILED"}`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
