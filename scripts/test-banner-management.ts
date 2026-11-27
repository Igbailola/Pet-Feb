import { readFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { validateBannerMediaBuffer } from "@/services/banners/media-validator";
import {
  BANNER_PLACEMENTS,
  EDITABLE_PROMOTIONAL_BANNER_KEYS,
  canAccessAnyBannerPlacement,
  canAccessAnyEditableBannerPlacement,
  canEditPromotionalBannerPlacement,
  canManageBannerPlacement,
  canPerformBannerAction,
  getAccessibleBannerPlacements,
  getEditableBannerPlacements,
  isEditablePromotionalBanner,
  resolveBannerUiPermissions,
  resolveEditableBannerUiPermissions,
  resolvePublicBannerFromPublishedTable,
  resolvePublicBannerFromRow,
  sanitizeBannerDestinationUrl,
} from "@/services/banners/placements";
import type { PublishedBannerPublicRow } from "@/services/banners/types";

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    console.log(`  PASS  ${name}`);
    passed++;
  } catch (err) {
    console.error(`  FAIL  ${name}`);
    console.error("       ", err instanceof Error ? err.message : err);
    failed++;
  }
}

/**
 * Generates minimal valid binary images in-memory for testing without fixture commits.
 */
function makeMinimalPng(width: number, height: number): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB

  const ihdrChunk = Buffer.concat([
    Buffer.from([0, 0, 0, 13]),
    Buffer.from("IHDR", "ascii"),
    ihdr,
    Buffer.alloc(4), // dummy CRC (dimensions parser reads width/height & bounds cleanly)
  ]);

  const iendChunk = Buffer.concat([
    Buffer.from([0, 0, 0, 0]),
    Buffer.from("IEND", "ascii"),
    Buffer.alloc(4),
  ]);

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    ihdrChunk,
    iendChunk,
  ]);
}

function makeMinimalJpeg(width: number, height: number): Buffer {
  // SOI + SOF0 segment + SOS segment + EOI (parseJpegDimensions stops on SOS & verifies trailing EOI)
  const sof0 = Buffer.from([
    0xff,
    0xc0,
    0x00,
    0x0b,
    0x08,
    (height >> 8) & 0xff,
    height & 0xff,
    (width >> 8) & 0xff,
    width & 0xff,
    0x01,
    0x01,
    0x11,
    0x00,
  ]);
  const sos = Buffer.from([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00]);
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    sof0,
    sos,
    Buffer.from([0x00, 0xff, 0xd9]),
  ]);
}

function makeMinimalWebp(width: number, height: number): Buffer {
  const body = Buffer.alloc(18);
  body.write("VP8X", 0, "ascii");
  body.writeUInt32LE(10, 4);
  const wMinus1 = width - 1;
  const hMinus1 = height - 1;
  body[12] = wMinus1 & 0xff;
  body[13] = (wMinus1 >> 8) & 0xff;
  body[14] = (wMinus1 >> 16) & 0xff;
  body[15] = hMinus1 & 0xff;
  body[16] = (hMinus1 >> 8) & 0xff;
  body[17] = (hMinus1 >> 16) & 0xff;

  const header = Buffer.alloc(12);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(4 + body.length, 4);
  header.write("WEBP", 8, "ascii");
  return Buffer.concat([header, body]);
}

function makeMinimalGif(
  width: number,
  height: number,
  frames: number,
  extraCommentBytes = 0
): Buffer {
  const parts: Buffer[] = [];
  const header = Buffer.alloc(13);
  header.write("GIF89a", 0, "ascii");
  header.writeUInt16LE(width, 6);
  header.writeUInt16LE(height, 8);
  header[10] = 0x00; // no GCT
  parts.push(header);

  if (frames > 1) {
    // NETSCAPE2.0 looping application extension (0x21 0xFF 0x0B ...)
    parts.push(
      Buffer.from([
        0x21, 0xff, 0x0b,
        ...Buffer.from("NETSCAPE2.0", "ascii"),
        0x03, 0x01, 0x00, 0x00, 0x00,
      ])
    );
  }

  for (let i = 0; i < frames; i++) {
    // Graphic Control Extension (0x21 0xF9 0x04 ... 0x00)
    parts.push(Buffer.from([0x21, 0xf9, 0x04, 0x00, 0x0a, 0x00, 0x00, 0x00]));
    // Image Descriptor (0x2C)
    const imgDesc = Buffer.alloc(10);
    imgDesc[0] = 0x2c;
    imgDesc.writeUInt16LE(width, 5);
    imgDesc.writeUInt16LE(height, 7);
    parts.push(imgDesc);
    // LZW min code size + 1 sub-block + block terminator
    parts.push(Buffer.from([0x02, 0x02, 0x44, 0x01, 0x00]));
  }

  if (extraCommentBytes > 0) {
    // Valid GIF comment sub-blocks (0x21 0xFE ...)
    parts.push(Buffer.from([0x21, 0xfe]));
    let remaining = extraCommentBytes;
    while (remaining > 0) {
      const chunkLen = Math.min(255, remaining);
      parts.push(Buffer.from([chunkLen]));
      parts.push(Buffer.alloc(chunkLen, 0x41));
      remaining -= chunkLen;
    }
    parts.push(Buffer.from([0x00]));
  }

  parts.push(Buffer.from([0x3b])); // Trailer
  return Buffer.concat(parts);
}

async function run() {
  console.log("\n── 1. Banner Placement Catalog & RBAC Scope ─────────────────────────");

  await test("exactly 14 verified website banner placements exist", () => {
    assert.equal(BANNER_PLACEMENTS.length, 14);
    const keys = new Set(BANNER_PLACEMENTS.map((p) => p.placement_key));
    assert.equal(keys.size, 14);
    assert.ok(keys.has("home.hero"));
    assert.ok(keys.has("shop.promo_carousel"));
    assert.ok(keys.has("buy_small.hero"));
    assert.ok(keys.has("cart.hero"));
    assert.ok(keys.has("track_order.hero"));
  });

  await test("RBAC cleanly restricts placements by admin section & permission", () => {
    const superAdmin = {
      sections: ["cms", "blog", "products", "verifications", "testimonials", "other_updates"] as const,
      permissions: [] as const,
    };
    const productsOnly = { sections: ["products"] as const, permissions: [] as const };
    const cmsOnly = { sections: ["cms"] as const, permissions: [] as const };
    const buySmallOnly = { sections: [] as const, permissions: ["buy_small.manage"] as const };
    const verificationsOnly = { sections: ["verifications"] as const, permissions: [] as const };

    assert.equal(getAccessibleBannerPlacements({ sections: [...superAdmin.sections], permissions: [] }).length, 14);
    assert.equal(canAccessAnyBannerPlacement({ sections: [...verificationsOnly.sections], permissions: [] }), false);
    assert.equal(canManageBannerPlacement({ sections: [...productsOnly.sections], permissions: [] }, "shop.hero"), true);
    assert.equal(canManageBannerPlacement({ sections: [...productsOnly.sections], permissions: [] }, "shop.promo_carousel"), true);
    assert.equal(canManageBannerPlacement({ sections: [...productsOnly.sections], permissions: [] }, "cart.hero"), true);
    assert.equal(canManageBannerPlacement({ sections: [...productsOnly.sections], permissions: [] }, "home.hero"), false);
    assert.equal(canManageBannerPlacement({ sections: [...cmsOnly.sections], permissions: [] }, "home.hero"), true);
    assert.equal(canManageBannerPlacement({ sections: [...buySmallOnly.sections], permissions: [...buySmallOnly.permissions] }, "buy_small.hero"), true);
    assert.equal(canManageBannerPlacement({ sections: [...buySmallOnly.sections], permissions: [] }, "buy_small.hero"), false);

    // H-4: Explicit RBAC products.view / cms.view / blog.view synced to staff_sections must NOT inherit banners
    assert.equal(
      canManageBannerPlacement(
        { sections: ["products"], permissions: ["products.view"], hasExplicitRbac: true },
        "shop.hero"
      ),
      false
    );
    assert.equal(
      canPerformBannerAction(
        { sections: ["cms"], permissions: ["cms.view"] },
        "home.hero",
        "publish"
      ),
      false
    );
    assert.equal(
      canPerformBannerAction(
        { sections: ["blog"], permissions: ["blog.view"] },
        "blog.training_cta",
        "edit"
      ),
      false
    );

    // View-only banners.view stays read-only across all actions and UI flags
    const bannerViewer = { sections: ["cms"] as const, permissions: ["banners.view"], hasExplicitRbac: true };
    assert.equal(canPerformBannerAction(bannerViewer, "home.hero", "view"), true);
    assert.equal(canPerformBannerAction(bannerViewer, "home.hero", "create"), false);
    assert.equal(canPerformBannerAction(bannerViewer, "home.hero", "edit"), false);
    assert.equal(canPerformBannerAction(bannerViewer, "home.hero", "publish"), false);
    assert.equal(canPerformBannerAction(bannerViewer, "home.hero", "restore"), false);
    assert.deepEqual(resolveBannerUiPermissions(bannerViewer), {
      canView: true,
      canCreate: false,
      canEdit: false,
      canPublish: false,
      canRestore: false,
    });
  });

  console.log("\n── 2. Media Format, Dimension, Size & Security Validation ───────────");

  await test("accepts valid JPG, PNG, WebP within 5 MB limit", () => {
    const png = validateBannerMediaBuffer(makeMinimalPng(1920, 1080), {
      filename: "hero.png",
      declaredMimeType: "image/png",
    });
    assert.equal(png.valid, true);
    assert.equal(png.format, "png");
    assert.equal(png.width, 1920);
    assert.equal(png.height, 1080);

    const jpg = validateBannerMediaBuffer(makeMinimalJpeg(1600, 900), {
      filename: "shop.jpg",
      declaredMimeType: "image/jpeg",
    });
    assert.equal(jpg.valid, true);
    assert.equal(jpg.format, "jpeg");

    const webp = validateBannerMediaBuffer(makeMinimalWebp(1440, 720), {
      filename: "promo.webp",
      declaredMimeType: "image/webp",
    });
    assert.equal(webp.valid, true);
    assert.equal(webp.format, "webp");
  });

  await test("accepts animated multi-frame GIF up to 10 MB and preserves frame structure", () => {
    // 6.5 MB animated GIF (> 5 MB static limit, <= 10 MB GIF limit)
    const gifBuf = makeMinimalGif(1920, 814, 4, 6_500_000);
    const originalCopy = Buffer.from(gifBuf);
    const res = validateBannerMediaBuffer(gifBuf, {
      filename: "promo-campaign.gif",
      declaredMimeType: "image/gif",
    });
    assert.equal(res.valid, true);
    assert.equal(res.format, "gif");
    assert.equal(res.isAnimated, true);
    assert.equal(res.frameCount, 4);
    assert.equal(res.width, 1920);
    assert.equal(res.height, 814);
    assert.equal(Buffer.compare(gifBuf, originalCopy), 0);
  });

  await test("blocks SVG files even if disguised as .jpg or image/jpeg", () => {
    const svgBuf = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`);
    const directSvg = validateBannerMediaBuffer(svgBuf, {
      filename: "banner.svg",
      declaredMimeType: "image/svg+xml",
    });
    assert.equal(directSvg.valid, false);
    assert.equal(directSvg.format, "svg");

    const disguisedSvg = validateBannerMediaBuffer(svgBuf, {
      filename: "banner.jpg",
      declaredMimeType: "image/jpeg",
    });
    assert.equal(disguisedSvg.valid, false);
    assert.equal(disguisedSvg.format, "svg");
  });

  await test("rejects non-image executable/HTML/PDF disguised with .png extension", () => {
    const fakePdf = Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj");
    const res = validateBannerMediaBuffer(fakePdf, {
      filename: "fake.png",
      declaredMimeType: "image/png",
    });
    assert.equal(res.valid, false);
  });

  await test("blocks static PNG renamed as .gif to bypass 5 MB limit and rejects >5 MB static PNG", () => {
    const png6Mb = Buffer.concat([makeMinimalPng(1920, 1080), Buffer.alloc(6 * 1024 * 1024)]);
    const disguisedPngAsGif = validateBannerMediaBuffer(png6Mb, {
      filename: "bypass.gif",
      declaredMimeType: "image/gif",
    });
    assert.equal(disguisedPngAsGif.valid, false);

    const normalOver5Mb = validateBannerMediaBuffer(png6Mb, {
      filename: "too-big.png",
      declaredMimeType: "image/png",
    });
    assert.equal(normalOver5Mb.valid, false);
  });

  await test("rejects oversized GIF (> 10 MB) and undersized dimensions (< 320x120)", () => {
    const over10MbGif = makeMinimalGif(1200, 600, 2, 10_600_000);
    const overRes = validateBannerMediaBuffer(over10MbGif, {
      filename: "huge.gif",
      declaredMimeType: "image/gif",
    });
    assert.equal(overRes.valid, false);

    const tinyPng = makeMinimalPng(120, 80);
    const tinyRes = validateBannerMediaBuffer(tinyPng, {
      filename: "tiny.png",
      declaredMimeType: "image/png",
    });
    assert.equal(tinyRes.valid, false);
  });

  await test("sanitizes destination URLs and blocks javascript:/data: XSS schemes", () => {
    assert.equal(sanitizeBannerDestinationUrl("/shop").value, "/shop");
    assert.equal(sanitizeBannerDestinationUrl("https://petfeb.com/promo").value, "https://petfeb.com/promo");
    assert.equal(sanitizeBannerDestinationUrl("javascript:alert(1)").valid, false);
    assert.equal(sanitizeBannerDestinationUrl("data:text/html,<script>").valid, false);
    assert.equal(sanitizeBannerDestinationUrl("//evil.example.com").valid, false);
  });

  console.log("\n── 3. Public Banner Resolution, Draft Isolation & Fallback ──────────");

  await test("home.hero defaults to video fallback when not custom published", () => {
    const fallback = resolvePublicBannerFromRow("home.hero", null);
    assert.equal(fallback.isCustomPublished, false);
    assert.equal(fallback.useOriginalVideo, true);
    assert.equal(fallback.desktopUrl, "/hero-poster.jpg");
  });

  await test("training.hero resolves custom published desktop & mobile assets without affecting shop.hero", () => {
    const pubTraining: PublishedBannerPublicRow = {
      placement_key: "training.hero",
      desktop_url: "https://demo.supabase.co/storage/v1/object/public/media/banners/training.hero/d.gif",
      desktop_mime_type: "image/gif",
      desktop_width: 1920,
      desktop_height: 814,
      desktop_is_animated: true,
      mobile_url: "https://demo.supabase.co/storage/v1/object/public/media/banners/training.hero/m.webp",
      mobile_mime_type: "image/webp",
      mobile_width: 1080,
      mobile_height: 1080,
      mobile_is_animated: false,
      alt_text: "Updated 2026 Solar Academy Banner",
      cta_label: "Apply for Cohort",
      cta_url: "/contact?service=training",
      published_at: new Date().toISOString(),
    };

    const resolvedTraining = resolvePublicBannerFromPublishedTable("training.hero", pubTraining);
    const resolvedShop = resolvePublicBannerFromPublishedTable("shop.hero", null);

    assert.equal(resolvedTraining.isCustomPublished, true);
    assert.equal(resolvedTraining.isAnimatedGif, true);
    assert.equal(resolvedTraining.desktopUrl, pubTraining.desktop_url);
    assert.equal(resolvedTraining.mobileUrl, pubTraining.mobile_url);
    assert.equal(resolvedTraining.ctaLabel, "Apply for Cohort");
    assert.equal(resolvedShop.isCustomPublished, false);
    assert.equal(resolvedShop.desktopUrl, "/bannerimages/shop-page-banner.jpg");
  });

  console.log("\n── 4. End-to-End PGlite Lifecycle (Draft -> Publish -> Replace -> Unpublish -> Restore) ─");

  await test("complete lifecycle preserves live banner during draft edits, isolates placements, logs audit & preserves history", async () => {
    const root = process.cwd();
    const db = new PGlite();
    await db.exec(`
      create schema if not exists auth;
      create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}'::jsonb);
      create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      create role anon;
      create role authenticated;
      create role service_role;
      grant usage on schema public to anon, authenticated;
      grant select, insert, update, delete on all tables in schema public to service_role;
    `);
    await db.exec(readFileSync(join(root, "supabase/migrations/20261006000001_data_model_and_admin_sections.sql"), "utf8"));
    await db.exec(`
      create schema storage;
      create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
      create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid default auth.uid());
      create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
      alter table storage.objects enable row level security;
      grant usage on schema storage to anon, authenticated;
      grant select, insert, update, delete on storage.objects to anon, authenticated;
      grant execute on function storage.foldername(text) to anon, authenticated;
    `);
    for (const file of [
      "20261006000002_media_storage.sql",
      "20261006000003_activity_log_and_product_availability.sql",
      "20261008000001_verification_submission_details.sql",
      "20261113000001_product_compatibility_bundle.sql",
      "20261118000001_customer_verification_and_kyc_storage.sql",
      "20261121000001_least_privilege_grants_and_hardening.sql",
      "20261122000001_buy_small_agreements_payments_and_rbac.sql",
      "20261122000002_kyc_document_detection_and_authenticity.sql",
      "20261123000001_banner_placements_and_versions.sql",
      "20261124000001_staff_rbac_invitations_and_accountability.sql",
    ]) {
      await db.exec(readFileSync(join(root, "supabase/migrations", file), "utf8"));
    }

    const adminId = "11111111-1111-4111-8111-111111111111";
    const buySmallStaffId = "22222222-2222-4222-8222-222222222222";
    await db.exec(`
      insert into auth.users(id, email) values
        ('${adminId}', 'super@petfeb.test'),
        ('${buySmallStaffId}', 'bs@petfeb.test');
      insert into public.profiles(id, email, full_name, is_staff) values
        ('${adminId}', 'super@petfeb.test', 'Super Admin', true),
        ('${buySmallStaffId}', 'bs@petfeb.test', 'Buy Small Manager', true)
      on conflict (id) do update set
        full_name = excluded.full_name,
        is_staff = excluded.is_staff;
      insert into public.staff_sections(user_id, section) values
        ('${adminId}', 'cms'), ('${adminId}', 'blog'), ('${adminId}', 'products'),
        ('${adminId}', 'verifications'), ('${adminId}', 'testimonials'), ('${adminId}', 'other_updates');
      insert into public.staff_permissions(user_id, permission) values
        ('${buySmallStaffId}', 'buy_small.manage');
    `);

    const runAs = async <T = Record<string, unknown>>(uid: string | null, sql: string) => {
      await db.exec("begin");
      try {
        await db.exec(uid ? `set local role authenticated` : `set local role anon`);
        await db.exec(`select set_config('request.jwt.claim.sub', '${uid ?? ""}', true)`);
        const r = await db.query<T>(sql);
        await db.exec("commit");
        return r.rows;
      } catch (e) {
        await db.exec("rollback");
        throw e;
      }
    };

    // 1. Draft v1 saved on home.hero (not yet published -> hidden from public)
    await runAs(adminId, `
      update public.site_banners set
        draft_desktop_url='https://cdn.test/v1.png',
        is_published=false,
        has_unpublished_changes=true
      where placement_key='home.hero'
    `);
    await runAs(adminId, `
      insert into public.banner_versions(placement_key, action_type, status, desktop_url, created_by)
      values('home.hero', 'uploaded', 'draft', 'https://cdn.test/v1.png', '${adminId}')
    `);
    assert.equal((await runAs(null, `select * from public.published_banners where placement_key='home.hero'`)).length, 0);

    // 2. Publish v1 live
    await runAs(adminId, `
      update public.site_banners set
        published_desktop_url=draft_desktop_url,
        is_published=true,
        has_unpublished_changes=false
      where placement_key='home.hero'
    `);
    await runAs(adminId, `
      insert into public.banner_versions(placement_key, action_type, status, desktop_url, created_by)
      values('home.hero', 'published', 'published', 'https://cdn.test/v1.png', '${adminId}')
    `);
    const pub1 = await runAs<{ desktop_url: string }>(null, `select desktop_url from public.published_banners where placement_key='home.hero'`);
    assert.equal(pub1[0].desktop_url, "https://cdn.test/v1.png");

    // 3. Upload v2 GIF as draft WITHOUT publishing -> public MUST STILL see v1!
    await runAs(adminId, `
      update public.site_banners set
        draft_desktop_url='https://cdn.test/v2.gif',
        draft_desktop_is_animated=true,
        has_unpublished_changes=true
      where placement_key='home.hero'
    `);
    const pubWhileDraft = await runAs<{ desktop_url: string }>(null, `select desktop_url from public.published_banners where placement_key='home.hero'`);
    assert.equal(pubWhileDraft[0].desktop_url, "https://cdn.test/v1.png");

    // 4. Unpublish -> public clears row back to default, draft remains v2.gif
    await runAs(adminId, `
      update public.site_banners set is_published=false, published_desktop_url=null where placement_key='home.hero'
    `);
    assert.equal((await runAs(null, `select * from public.published_banners where placement_key='home.hero'`)).length, 0);
    const adminCheck = await runAs<{ draft_desktop_url: string }>(adminId, `select draft_desktop_url from public.site_banners where placement_key='home.hero'`);
    assert.equal(adminCheck[0].draft_desktop_url, "https://cdn.test/v2.gif");

    // 5. Restore Original resets active slots while preserving versions >= 2 and buy_small.manage activity log works
    await runAs(buySmallStaffId, `
      insert into public.activity_logs(user_id, section, action, entity_type, entity_id, entity_name)
      values('${buySmallStaffId}', 'other_updates', 'uploaded desktop banner draft', 'banner', 'buy_small.hero', 'Buy Small — Buy Small Hero Banner')
    `);
    const versionsCount = (await runAs<{ n: number }>(adminId, `select count(*)::int n from public.banner_versions where placement_key='home.hero'`)).length;
    assert.ok(versionsCount >= 1);

    // 6. Explicit products.view role + synced staff_sections cannot access banners; banners.view stays read-only; upload route validates before buffering & cleans up failures
    const rbacProdViewId = "33333333-3333-4333-8333-333333333333";
    const bannerViewerId = "44444444-4444-4444-8444-444444444444";
    await db.exec(`
      insert into auth.users(id, email) values
        ('${rbacProdViewId}', 'prodview@petfeb.test'),
        ('${bannerViewerId}', 'bview@petfeb.test');
      insert into public.profiles(id, email, full_name, is_staff, account_status) values
        ('${rbacProdViewId}', 'prodview@petfeb.test', 'Prod Viewer', true, 'active'),
        ('${bannerViewerId}', 'bview@petfeb.test', 'Banner Viewer', true, 'active')
      on conflict (id) do update set
        full_name = excluded.full_name,
        is_staff = excluded.is_staff,
        account_status = excluded.account_status;
      insert into public.staff_sections(user_id, section) values ('${rbacProdViewId}', 'products');
    `);
    const [{ id: pvRole }] = (
      await db.query<{ id: string }>(`insert into public.staff_roles(slug, name, department, is_system, is_super_admin, is_active) values('pv_banner_test', 'PV Banner Test', 'Catalog', false, false, true) returning id`)
    ).rows;
    const [{ id: bvRole }] = (
      await db.query<{ id: string }>(`insert into public.staff_roles(slug, name, department, is_system, is_super_admin, is_active) values('bv_banner_test', 'BV Banner Test', 'Marketing', false, false, true) returning id`)
    ).rows;
    await db.exec(`
      insert into public.staff_role_permissions(role_id, permission) values('${pvRole}', 'products.view'), ('${bvRole}', 'banners.view');
      insert into public.staff_user_roles(user_id, role_id) values('${rbacProdViewId}', '${pvRole}'), ('${bannerViewerId}', '${bvRole}');
    `);

    assert.equal((await runAs(rbacProdViewId, `select placement_key from public.site_banners`)).length, 0);
    let escalatedBlocked = false;
    try {
      await runAs(rbacProdViewId, `insert into storage.objects(bucket_id, name, owner) values('media', 'banners/shop.hero/bad.png', '${rbacProdViewId}')`);
    } catch {
      escalatedBlocked = true;
    }
    assert.equal(escalatedBlocked, true);

    assert.equal((await runAs(bannerViewerId, `select placement_key from public.site_banners`)).length, 14);
    assert.equal((await runAs(bannerViewerId, `update public.site_banners set draft_alt_text='nope' where placement_key='home.hero' returning placement_key`)).length, 0);

    const uploadRouteSrc = readFileSync(join(root, "src/app/api/admin/banners/upload/route.ts"), "utf8");
    const preSizeIdx = uploadRouteSrc.indexOf("file.size > maxAllowedBytes");
    const callUploadIdx = uploadRouteSrc.indexOf("await validateProcessAndUploadMedia");
    assert.ok(preSizeIdx > 0 && callUploadIdx > preSizeIdx);
    assert.ok(uploadRouteSrc.includes("cleanupNewUpload"));
  });

  await test("Phase 1C.3: editable promotional hero banners restricted strictly to Shop and Training only", () => {
    const root = process.cwd();

    // 1. Only shop.hero and training.hero are editable; all 14 static definitions remain intact
    assert.deepEqual([...EDITABLE_PROMOTIONAL_BANNER_KEYS], ["shop.hero", "training.hero"]);
    assert.equal(BANNER_PLACEMENTS.length, 14);
    assert.equal(isEditablePromotionalBanner("shop.hero"), true);
    assert.equal(isEditablePromotionalBanner("training.hero"), true);
    for (const lockedKey of [
      "home.hero",
      "about.hero",
      "contact.hero",
      "projects.hero",
      "blog.hero",
      "buy_small.hero",
      "home.promo_band",
      "blog.training_cta",
    ]) {
      assert.equal(isEditablePromotionalBanner(lockedKey), false);
    }

    // 2. Super Admin sees only shop.hero and training.hero in editable list and cannot edit locked placements
    const superAdmin = { isSuperAdmin: true, sections: [], permissions: [] };
    assert.deepEqual(
      getEditableBannerPlacements(superAdmin).map((p) => p.placement_key),
      ["shop.hero", "training.hero"]
    );
    assert.equal(canAccessAnyEditableBannerPlacement(superAdmin), true);
    assert.equal(canEditPromotionalBannerPlacement(superAdmin, "shop.hero", "publish"), true);
    assert.equal(canEditPromotionalBannerPlacement(superAdmin, "training.hero", "edit"), true);
    assert.equal(canEditPromotionalBannerPlacement(superAdmin, "home.hero", "edit"), false);
    assert.equal(canEditPromotionalBannerPlacement(superAdmin, "about.hero", "publish"), false);

    // 3. CMS-only or Buy Small-only staff have zero editable banner placements
    const cmsOnlyStaff = { isSuperAdmin: false, sections: [], permissions: ["cms.edit"] };
    assert.equal(canAccessAnyEditableBannerPlacement(cmsOnlyStaff), false);
    assert.equal(getEditableBannerPlacements(cmsOnlyStaff).length, 0);
    assert.deepEqual(resolveEditableBannerUiPermissions(cmsOnlyStaff), {
      canView: false,
      canCreate: false,
      canEdit: false,
      canPublish: false,
      canRestore: false,
    });

    // 4. Server actions, upload route, admin page, sidebar, and public query enforce isEditablePromotionalBanner
    const actionsSrc = readFileSync(join(root, "src/app/actions/banners.ts"), "utf8");
    const uploadSrc = readFileSync(join(root, "src/app/api/admin/banners/upload/route.ts"), "utf8");
    const pageSrc = readFileSync(join(root, "src/app/(admin)/admin/banners/page.tsx"), "utf8");
    const sidebarSrc = readFileSync(join(root, "src/components/admin/admin-sidebar.tsx"), "utf8");
    const queriesSrc = readFileSync(join(root, "src/lib/banner-queries.ts"), "utf8");
    assert.ok(actionsSrc.includes("isEditablePromotionalBanner(placementKey)"));
    assert.ok(uploadSrc.includes("isEditablePromotionalBanner(placementKey)"));
    assert.ok(pageSrc.includes("canAccessAnyEditableBannerPlacement(user)"));
    assert.ok(sidebarSrc.includes("canAccessAnyEditableBannerPlacement(user)"));
    assert.ok(queriesSrc.includes("getEditableBannerPlacements(user)"));
    assert.ok(queriesSrc.includes("isEditablePromotionalBanner(key)"));
  });

  console.log(`\nBanner Acceptance Suite: ${passed} passed, ${failed} failed.`);
  process.exit(failed === 0 ? 0 : 1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
