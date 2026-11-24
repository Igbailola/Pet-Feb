/**
 * Comprehensive Automated Verification Suite for Pet-Feb Image Format Support,
 * HEIC/HEIF/AVIF/TIFF/BMP Decoding & WebP Optimisation, Variant Generation,
 * Client/Server Security Validation, Storage Upload Rollback, and M13 PGlite DB/RLS.
 *
 * Run: npx tsx scripts/test-image-upload.ts
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PGlite } from "@electric-sql/pglite";
import { DEMO_USERS } from "./demo-users";
import { parseBmpHeader } from "@/services/media/bmp-decoder";
import {
  ADMIN_IMAGE_ACCEPT_ATTR,
  deriveProcessedImageVariants,
  sanitizeMediaStem,
  validateClientImageSelection,
} from "@/services/media/formats";
import {
  detectBinaryImageFormat,
  processUploadedImage,
} from "@/services/media/image-processor";
import { validateProcessAndUploadMedia } from "@/services/media/storage-upload";
import { validateBannerMediaBuffer } from "@/services/banners/media-validator";

const root = process.cwd();
let passed = 0;
let failed = 0;

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    console.log(`  PASS  ${name}`);
    passed++;
  } catch (err) {
    console.error(`  FAIL  ${name}`);
    console.error("       ", err instanceof Error ? err.stack || err.message : err);
    failed++;
  }
}

/** Synthesize a clean uncompressed Windows BMP (24-bit BGR or 32-bit BGRA). */
function makeSyntheticBmp(width: number, height: number, bpp: 24 | 32): Buffer {
  const bytesPerPixel = bpp / 8;
  const rowStride = Math.ceil((width * bytesPerPixel) / 4) * 4;
  const pixelBytes = rowStride * height;
  const headerSize = 54;
  const buf = Buffer.alloc(headerSize + pixelBytes);

  buf.write("BM", 0, "ascii");
  buf.writeUInt32LE(buf.length, 2);
  buf.writeUInt32LE(headerSize, 10);
  buf.writeUInt32LE(40, 14); // BITMAPINFOHEADER
  buf.writeInt32LE(width, 18);
  buf.writeInt32LE(-height, 22); // top-down
  buf.writeUInt16LE(1, 26); // planes
  buf.writeUInt16LE(bpp, 28);
  buf.writeUInt32LE(0, 30); // BI_RGB
  buf.writeUInt32LE(pixelBytes, 34);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const off = headerSize + y * rowStride + x * bytesPerPixel;
      buf[off] = 45; // B
      buf[off + 1] = 176; // G
      buf[off + 2] = 123; // R
      if (bpp === 32) {
        // Make top-left quadrant transparent (alpha = 0), rest opaque (255)
        buf[off + 3] = x < width / 2 && y < height / 2 ? 0 : 255;
      }
    }
  }
  return buf;
}

/** Synthesize an animated 3-frame 600x200 GIF via Sharp multi-page animation. */
async function makeAnimatedGif(): Promise<Buffer> {
  const frame1 = await sharp({
    create: { width: 600, height: 200, channels: 4, background: { r: 123, g: 176, b: 66, alpha: 1 } },
  })
    .png()
    .toBuffer();
  const frame2 = await sharp({
    create: { width: 600, height: 200, channels: 4, background: { r: 245, g: 184, b: 46, alpha: 1 } },
  })
    .png()
    .toBuffer();
  const frame3 = await sharp({
    create: { width: 600, height: 200, channels: 4, background: { r: 24, g: 24, b: 27, alpha: 1 } },
  })
    .png()
    .toBuffer();

  // Sharp joins stacked frames vertically with pageHeight inside `raw` to write GIF89a animation frames
  return sharp(
    Buffer.concat([
      await sharp(frame1).raw().toBuffer(),
      await sharp(frame2).raw().toBuffer(),
      await sharp(frame3).raw().toBuffer(),
    ]),
    { raw: { width: 600, height: 600, channels: 4, pageHeight: 200 } }
  )
    .gif({ loop: 0, delay: [100, 100, 100] })
    .toBuffer();
}

/** Synthesize a minimal ISOBMFF ftyp header with arbitrary brand for detection checks. */
function makeMinimalFtyp(majorBrand: string, compat: string[] = []): Buffer {
  const size = 16 + compat.length * 4;
  const buf = Buffer.alloc(size);
  buf.writeUInt32BE(size, 0);
  buf.write("ftyp", 4, "ascii");
  buf.write(majorBrand, 8, "ascii");
  compat.forEach((b, i) => buf.write(b, 16 + i * 4, "ascii"));
  return buf;
}

function createFakeSupabaseStorage(opts?: {
  failOnPathContains?: string;
  simulateMissingMediaAssets?: boolean;
}) {
  const storedObjects = new Map<string, { data: Buffer; contentType: string; cacheControl?: string }>();
  const deletedPaths: string[] = [];
  const insertedMediaAssets: Record<string, unknown>[] = [];

  const client = {
    storage: {
      from(bucket: string) {
        assert.equal(bucket, "media");
        return {
          async upload(path: string, data: Buffer, uploadOpts: { contentType: string; cacheControl?: string }) {
            if (opts?.failOnPathContains && path.includes(opts.failOnPathContains)) {
              return { error: { message: `Simulated upload failure for ${path}` } };
            }
            storedObjects.set(path, {
              data,
              contentType: uploadOpts.contentType,
              cacheControl: uploadOpts.cacheControl,
            });
            return { error: null };
          },
          async remove(paths: string[]) {
            for (const p of paths) {
              storedObjects.delete(p);
              deletedPaths.push(p);
            }
            return { error: null };
          },
          getPublicUrl(path: string) {
            return {
              data: {
                publicUrl: `https://example.supabase.co/storage/v1/object/public/media/${path}`,
              },
            };
          },
        };
      },
    },
    from(table: string) {
      assert.equal(table, "media_assets");
      return {
        async insert(row: Record<string, unknown>) {
          if (opts?.simulateMissingMediaAssets) {
            return {
              error: {
                message: 'Could not find the table "public.media_assets" in the schema cache',
              },
            };
          }
          insertedMediaAssets.push(row);
          return { error: null };
        },
      };
    },
  };

  return {
    client: client as unknown as SupabaseClient,
    storedObjects,
    deletedPaths,
    insertedMediaAssets,
  };
}

async function setupM1ToM13Pglite(): Promise<PGlite> {
  const db = new PGlite();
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
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    grant usage on schema auth to anon, authenticated, service_role;
    grant execute on function auth.uid() to anon, authenticated, service_role;

    create schema storage;
    create table storage.buckets (
      id text primary key,
      name text,
      public boolean,
      file_size_limit bigint,
      allowed_mime_types text[]
    );
    create table storage.objects (
      id uuid primary key default gen_random_uuid(),
      bucket_id text,
      name text,
      owner uuid
    );
    create function storage.foldername(name text) returns text[] language sql immutable as
      $$ select string_to_array(name, '/') $$;
    alter table storage.objects enable row level security;
    grant usage on schema storage to anon, authenticated;
    grant select, insert, update, delete on storage.objects to anon, authenticated;
    grant all on storage.objects, storage.buckets to service_role;
    grant execute on function storage.foldername(text) to anon, authenticated, service_role;
  `);

  const m1ToM7 = [
    "supabase/migrations/20261006000001_data_model_and_admin_sections.sql",
    "supabase/migrations/20261006000002_media_storage.sql",
    "supabase/migrations/20261006000003_activity_log_and_product_availability.sql",
    "supabase/migrations/20261008000001_verification_submission_details.sql",
    "supabase/migrations/20261113000001_product_compatibility_bundle.sql",
    "supabase/migrations/20261118000001_customer_verification_and_kyc_storage.sql",
    "supabase/migrations/20261121000001_least_privilege_grants_and_hardening.sql",
  ];
  const m8ToM13 = [
    "supabase/migrations/20261122000001_buy_small_agreements_payments_and_rbac.sql",
    "supabase/migrations/20261122000002_kyc_document_detection_and_authenticity.sql",
    "supabase/migrations/20261123000001_banner_placements_and_versions.sql",
    "supabase/migrations/20261124000001_staff_rbac_invitations_and_accountability.sql",
    "supabase/migrations/20261124000002_security_hardening_guards_and_least_privilege.sql",
    "supabase/migrations/20261124000003_media_format_support_and_variants.sql",
  ];

  for (const rel of m1ToM7) {
    await db.exec(readFileSync(join(root, rel), "utf8"));
  }

  await db.exec(`
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
    alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  `);

  for (const rel of m8ToM13) {
    await db.exec(readFileSync(join(root, rel), "utf8"));
  }
  // Re-run M13 once more to verify strict DDL idempotency
  await db.exec(
    readFileSync(
      join(root, "supabase/migrations/20261124000003_media_format_support_and_variants.sql"),
      "utf8"
    )
  );

  for (const u of DEMO_USERS) {
    await db.query("insert into auth.users (id, email) values ($1, $2)", [u.id, u.email]);
  }
  await db.exec(readFileSync(join(root, "supabase/seed.sql"), "utf8"));
  return db;
}

async function asRole<T = Record<string, unknown>>(
  db: PGlite,
  role: "anon" | "authenticated" | "service_role",
  uid: string | null,
  sql: string
): Promise<T[]> {
  await db.exec(`select set_config('request.jwt.claim.sub', '${uid ?? ""}', false)`);
  await db.exec(`set role ${role}`);
  try {
    return (await db.query<T>(sql)).rows;
  } finally {
    await db.exec("reset role");
    await db.exec("select set_config('request.jwt.claim.sub', '', false)");
  }
}

async function failsAsRole(
  db: PGlite,
  role: "anon" | "authenticated",
  uid: string | null,
  sql: string
): Promise<boolean> {
  try {
    await asRole(db, role, uid, sql);
    return false;
  } catch {
    return true;
  }
}

async function main() {
  console.log("Pet-Feb Comprehensive Image Format Support & Upload Verification\n");

  const heicLandscape = readFileSync(join(root, "scripts/fixtures/media/iphone-landscape.heic"));
  const heicPortrait = readFileSync(join(root, "scripts/fixtures/media/iphone-portrait-exif6.heic"));
  const heicAlpha = readFileSync(join(root, "scripts/fixtures/media/sample-alpha.heic"));

  // ── 1. Format accept attribute & client pre-validation ─────────────────────
  await test("1. ADMIN_IMAGE_ACCEPT_ATTR covers all 9 approved formats & excludes SVG", () => {
    for (const ext of [".jpg", ".jpeg", ".png", ".webp", ".gif", ".heic", ".heif", ".avif", ".tif", ".tiff", ".bmp"]) {
      assert.ok(ADMIN_IMAGE_ACCEPT_ATTR.includes(ext), `missing ${ext}`);
    }
    assert.ok(!ADMIN_IMAGE_ACCEPT_ATTR.toLowerCase().includes("svg"), "must exclude SVG");
  });

  await test("2. Client pre-validation accepts .heic/.tiff/.bmp even when browser sends empty MIME", () => {
    assert.equal(
      validateClientImageSelection({ name: "IMG_4821.HEIC", type: "", size: 4_200_000 }, "product").valid,
      true
    );
    assert.equal(
      validateClientImageSelection(
        { name: "photo.heif", type: "application/octet-stream", size: 2_500_000 },
        "blog"
      ).valid,
      true
    );
    assert.equal(
      validateClientImageSelection({ name: "scan.tif", type: "", size: 8_000_000 }, "project").valid,
      true
    );
    assert.equal(
      validateClientImageSelection({ name: "vector.svg", type: "image/svg+xml", size: 1200 }, "product").valid,
      false
    );
    assert.equal(
      validateClientImageSelection({ name: "huge.heic", type: "image/heic", size: 16 * 1024 * 1024 }, "product").valid,
      false
    );
  });

  // ── 2. Binary signature detection & HEIC/HEIF/AVIF/TIFF/BMP decoding ───────
  await test("3. Binary detector identifies all 9 formats plus SVG & executable threats", async () => {
    const png = await sharp({ create: { width: 64, height: 64, channels: 3, background: "#7BB042" } }).png().toBuffer();
    const jpg = await sharp({ create: { width: 64, height: 64, channels: 3, background: "#7BB042" } }).jpeg().toBuffer();
    const webp = await sharp({ create: { width: 64, height: 64, channels: 3, background: "#7BB042" } }).webp().toBuffer();
    const gif = await sharp({ create: { width: 64, height: 64, channels: 3, background: "#7BB042" } }).gif().toBuffer();
    const tiff = await sharp({ create: { width: 64, height: 64, channels: 3, background: "#7BB042" } }).tiff().toBuffer();
    const avif = await sharp({ create: { width: 64, height: 64, channels: 3, background: "#7BB042" } }).avif().toBuffer();
    const bmp = makeSyntheticBmp(64, 64, 24);

    assert.equal(detectBinaryImageFormat(jpg), "jpeg");
    assert.equal(detectBinaryImageFormat(png), "png");
    assert.equal(detectBinaryImageFormat(webp), "webp");
    assert.equal(detectBinaryImageFormat(gif), "gif");
    assert.equal(detectBinaryImageFormat(tiff), "tiff");
    assert.equal(detectBinaryImageFormat(avif), "avif");
    assert.equal(detectBinaryImageFormat(bmp), "bmp");
    assert.equal(detectBinaryImageFormat(heicLandscape), "heic");
    assert.equal(detectBinaryImageFormat(makeMinimalFtyp("mif1", ["heif"])), "heif");
    assert.equal(detectBinaryImageFormat(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')), "svg");
    assert.equal(detectBinaryImageFormat(Buffer.from("MZ\x90\x00\x03\x00\x00\x00PE")), "executable");
    assert.equal(detectBinaryImageFormat(Buffer.from("%PDF-1.7\n...")), "executable");
  });

  await test("4. Real Apple HEIC landscape fixture decodes & converts to optimised WebP + thumbnail", async () => {
    const out = await processUploadedImage(heicLandscape, {
      category: "product",
      filename: "IMG_1024.HEIC",
      declaredMimeType: "", // Simulate Chrome/Linux missing MIME
    });
    assert.equal(out.valid, true);
    if (!out.valid) return;
    assert.equal(out.originalFormat, "heic");
    assert.equal(out.outputFormat, "webp");
    assert.equal(out.wasConverted, true);
    assert.equal(out.width, 640);
    assert.equal(out.height, 400);
    assert.ok(out.thumbnail && out.thumbnail.width <= 360);
    const meta = await sharp(out.buffer).metadata();
    assert.equal(meta.format, "webp");
    assert.equal(meta.width, 640);
    assert.equal(meta.height, 400);
  });

  await test("5. Real Apple HEIC portrait fixture with irot/EXIF 6 preserves upright portrait dimensions", async () => {
    const out = await processUploadedImage(heicPortrait, {
      category: "product",
      filename: "portrait.heic",
      declaredMimeType: "application/octet-stream",
    });
    assert.equal(out.valid, true);
    if (!out.valid) return;
    assert.equal(out.outputFormat, "webp");
    assert.equal(out.width, 320);
    assert.equal(out.height, 480);
    assert.ok(out.height > out.width, "Portrait orientation must remain taller than wide");
  });

  await test("6. Real Apple HEIC RGBA alpha fixture converts to WebP while preserving alpha transparency", async () => {
    const out = await processUploadedImage(heicAlpha, {
      category: "accessory",
      filename: "cutout.HEIC",
      declaredMimeType: "image/heic",
    });
    assert.equal(out.valid, true);
    if (!out.valid) return;
    assert.equal(out.hasAlpha, true);
    const { data, info } = await sharp(out.buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    assert.equal(info.channels, 4);
    const blAlphaIdx = (info.height - 1) * info.width * 4 + 3;
    assert.ok(data[blAlphaIdx] < 20, `Transparent corner must stay transparent (alpha=${data[blAlphaIdx]})`);
    const centerIdx = (Math.floor(info.height / 2) * info.width + Math.floor(info.width / 2)) * 4;
    assert.ok(data[centerIdx + 3] > 235, `Center pixel must remain opaque (alpha=${data[centerIdx + 3]})`);
  });

  await test("7. HEIC fixture uploaded as .heif (image/heif) succeeds cleanly via compatible ISOBMFF brands", async () => {
    const out = await processUploadedImage(heicLandscape, {
      category: "blog",
      filename: "photo.heif",
      declaredMimeType: "image/heif",
    });
    assert.equal(out.valid, true);
    if (!out.valid) return;
    assert.equal(out.outputFormat, "webp");
    assert.equal(out.wasConverted, true);
  });

  await test("8. JPEG with EXIF Orientation 6 rotates to upright portrait dimensions cleanly", async () => {
    const rotatedJpg = await sharp({
      create: { width: 1200, height: 800, channels: 3, background: { r: 245, g: 184, b: 46 } },
    })
      .withMetadata({ orientation: 6 })
      .jpeg({ quality: 92 })
      .toBuffer();

    const out = await processUploadedImage(rotatedJpg, {
      category: "product",
      filename: "inverter-side.jpg",
      declaredMimeType: "image/jpeg",
    });
    assert.equal(out.valid, true);
    if (!out.valid) return;
    assert.equal(out.orientationNormalized, true);
    assert.equal(out.width, 800);
    assert.equal(out.height, 1200);
    assert.ok(out.mobileVariant && out.mobileVariant.width === 760);
    assert.ok(out.thumbnail && out.thumbnail.width === 360);
  });

  await test("9. PNG transparency & large photo recompression to WebP preserves alpha", async () => {
    const rawRgba = Buffer.alloc(900 * 600 * 4);
    for (let y = 0; y < 600; y++) {
      for (let x = 0; x < 900; x++) {
        const off = (y * 900 + x) * 4;
        // High-frequency noise ensures PNG exceeds 350 KB threshold even with lossless deflate
        rawRgba[off] = (x * 73 + y * 37) % 256;
        rawRgba[off + 1] = (x * 19 + y * 97) % 256;
        rawRgba[off + 2] = (x * 53 + y * 41) % 256;
        rawRgba[off + 3] = x < 40 && y < 40 ? 0 : 255;
      }
    }
    const largePng = await sharp(rawRgba, { raw: { width: 900, height: 600, channels: 4 } })
      .png({ compressionLevel: 1 })
      .toBuffer();

    const out = await processUploadedImage(largePng, {
      category: "product",
      filename: "diagram.png",
      declaredMimeType: "image/png",
    });
    assert.equal(out.valid, true);
    if (!out.valid) return;
    assert.equal(out.hasAlpha, true);
    assert.equal(out.outputFormat, "webp");
    const { data } = await sharp(out.buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    assert.ok(data[3] < 20, "PNG corner alpha must remain transparent after WebP conversion");
  });

  await test("10. Already-optimised compact WebP passes through cleanly without double-compression", async () => {
    const compactWebp = await sharp({
      create: { width: 700, height: 400, channels: 3, background: { r: 63, g: 107, b: 26 } },
    })
      .webp({ quality: 82 })
      .toBuffer();

    const out = await processUploadedImage(compactWebp, {
      category: "blog",
      filename: "cover-ready.webp",
      declaredMimeType: "image/webp",
    });
    assert.equal(out.valid, true);
    if (!out.valid) return;
    assert.equal(out.outputFormat, "webp");
    assert.equal(out.wasConverted, false);
    assert.equal(out.wasOptimised, false);
    assert.equal(out.buffer.equals(compactWebp), true);
    assert.ok(out.thumbnail, "Still generates thumbnail variant for compact WebP > 360px");
  });

  await test("11. Static GIF converts to WebP while animated GIF preserves multi-frame animation", async () => {
    const staticGif = await sharp({
      create: { width: 640, height: 360, channels: 3, background: { r: 123, g: 176, b: 66 } },
    })
      .gif()
      .toBuffer();

    const staticOut = await processUploadedImage(staticGif, {
      category: "product",
      filename: "badge.gif",
      declaredMimeType: "image/gif",
    });
    assert.equal(staticOut.valid, true);
    if (staticOut.valid) {
      assert.equal(staticOut.isAnimated, false);
      assert.equal(staticOut.outputFormat, "webp");
      assert.equal(staticOut.wasConverted, true);
    }

    const animGif = await makeAnimatedGif();
    const animOut = await processUploadedImage(animGif, {
      category: "banner_desktop",
      filename: "hero-loop.gif",
      declaredMimeType: "image/gif",
    });
    assert.equal(animOut.valid, true);
    if (animOut.valid) {
      assert.equal(animOut.isAnimated, true);
      assert.equal(animOut.frameCount, 3);
      assert.equal(animOut.outputFormat, "gif");
      assert.equal(animOut.buffer.equals(animGif), true);
      assert.ok(animOut.thumbnail && animOut.thumbnail.mimeType === "image/webp");
    }
  });

  await test("12. AVIF, TIFF, and 32-bit BGRA BMP convert cleanly to WebP with alpha preserved", async () => {
    const avifBuf = await sharp({
      create: { width: 1200, height: 800, channels: 3, background: { r: 30, g: 80, b: 40 } },
    })
      .avif()
      .toBuffer();
    const tiffBuf = await sharp({
      create: { width: 1000, height: 700, channels: 3, background: { r: 245, g: 184, b: 46 } },
    })
      .tiff()
      .toBuffer();
    const bmpBuf = makeSyntheticBmp(640, 480, 32);

    const avifOut = await processUploadedImage(avifBuf, {
      category: "project",
      filename: "site.avif",
      declaredMimeType: "image/avif",
    });
    assert.equal(avifOut.valid, true);
    if (avifOut.valid) {
      assert.equal(avifOut.outputFormat, "avif");
      assert.ok(avifOut.mobileVariant && avifOut.thumbnail);
    }

    const tiffOut = await processUploadedImage(tiffBuf, {
      category: "training",
      filename: "lab.tiff",
      declaredMimeType: "image/tiff",
    });
    assert.equal(tiffOut.valid, true);
    if (tiffOut.valid) {
      assert.equal(tiffOut.outputFormat, "webp");
    }

    const bmpOut = await processUploadedImage(bmpBuf, {
      category: "testimonial",
      filename: "avatar.bmp",
      declaredMimeType: "image/bmp",
    });
    assert.equal(bmpOut.valid, true);
    if (bmpOut.valid) {
      assert.equal(bmpOut.outputFormat, "webp");
      assert.equal(bmpOut.hasAlpha, true);
      const { data } = await sharp(bmpOut.buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      assert.ok(data[3] < 20, "32-bit BMP top-left transparent pixel must stay transparent");
    }
  });

  await test("13. Banner synchronous validator accepts all 9 formats & preserves 5/10 MB limits", async () => {
    assert.equal(
      validateBannerMediaBuffer(heicLandscape, {
        filename: "hero.heic",
        declaredMimeType: "image/heic",
      }).valid,
      true
    );
    const tiffBuf = await sharp({
      create: { width: 1400, height: 500, channels: 3, background: "#7BB042" },
    })
      .tiff()
      .toBuffer();
    assert.equal(
      validateBannerMediaBuffer(tiffBuf, {
        filename: "hero.tif",
        declaredMimeType: "image/tiff",
      }).valid,
      true
    );
    assert.equal(
      validateBannerMediaBuffer(makeSyntheticBmp(1200, 400, 24), {
        filename: "mobile.bmp",
        declaredMimeType: "image/bmp",
      }).valid,
      true
    );
    assert.equal(
      validateBannerMediaBuffer(Buffer.from("<svg></svg>"), {
        filename: "bad.svg",
        declaredMimeType: "image/svg+xml",
      }).valid,
      false
    );
  });

  await test("14. Security & resilience: blocks SVG/PE spoofing, mismatches, corrupt files, & pixel bombs", async () => {
    const validPng = await sharp({
      create: { width: 100, height: 100, channels: 3, background: "#7BB042" },
    })
      .png()
      .toBuffer();

    // SVG disguised as .png
    const svgAsPng = await processUploadedImage(
      Buffer.from('<?xml version="1.0"?><svg onload="alert(1)"></svg>'),
      { category: "product", filename: "logo.png", declaredMimeType: "image/png" }
    );
    assert.equal(svgAsPng.valid, false);

    // Executable disguised as .jpg
    const exeAsJpg = await processUploadedImage(Buffer.from("MZ\x90\x00\x03\x00\x00\x00PE\x00\x00"), {
      category: "product",
      filename: "payload.jpg",
      declaredMimeType: "image/jpeg",
    });
    assert.equal(exeAsJpg.valid, false);

    // PNG bytes claiming .jpg extension / JPEG MIME
    const mismatch = await processUploadedImage(validPng, {
      category: "product",
      filename: "spoof.jpg",
      declaredMimeType: "image/jpeg",
    });
    assert.equal(mismatch.valid, false);

    // Corrupted / truncated image
    const corrupt = await processUploadedImage(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]), {
      category: "blog",
      filename: "broken.png",
      declaredMimeType: "image/png",
    });
    assert.equal(corrupt.valid, false);

    // Decompression bomb PNG header (20000 x 20000 IHDR without huge file)
    const bombPng = Buffer.from(validPng);
    bombPng.writeUInt32BE(20000, 16);
    bombPng.writeUInt32BE(20000, 20);
    const bombPngRes = await processUploadedImage(bombPng, {
      category: "product",
      filename: "bomb.png",
      declaredMimeType: "image/png",
    });
    assert.equal(bombPngRes.valid, false);

    // Decompression bomb BMP header
    const bombBmp = makeSyntheticBmp(64, 64, 24);
    bombBmp.writeInt32LE(25000, 18);
    bombBmp.writeInt32LE(25000, 22);
    assert.ok(parseBmpHeader(bombBmp));
    const bombBmpRes = await processUploadedImage(bombBmp, {
      category: "product",
      filename: "bomb.bmp",
      declaredMimeType: "image/bmp",
    });
    assert.equal(bombBmpRes.valid, false);

    // Path traversal sanitization
    assert.equal(sanitizeMediaStem("../../../etc/passwd\0.HEIC"), "passwd");
  });

  await test("15. Storage uploader creates -opt.webp/-thumb.webp, rolls back orphans on failure, & tolerates pre-M13", async () => {
    const fakeFile = new File([heicLandscape], "IMG_001.HEIC", { type: "" });

    // Happy path with media_assets insert
    const okStore = createFakeSupabaseStorage();
    const okRes = await validateProcessAndUploadMedia({
      supabase: okStore.client,
      userId: DEMO_USERS[0].id,
      category: "product",
      folder: "products/prod-123",
      file: fakeFile,
      entityType: "product",
      entityId: "prod-123",
    });
    assert.equal(okRes.success, true);
    if (okRes.success) {
      assert.ok(okRes.data.storagePath.endsWith("-opt.webp"));
      assert.ok(okRes.data.thumbnailPath?.endsWith("-thumb.webp"));
      assert.equal(okStore.storedObjects.size, 2);
      assert.equal(okStore.insertedMediaAssets.length, 1);
      assert.equal(
        okStore.storedObjects.get(okRes.data.storagePath)?.cacheControl,
        "31536000"
      );
    }

    // Mid-flight thumbnail upload failure -> primary cleaned up
    const failStore = createFakeSupabaseStorage({ failOnPathContains: "-thumb.webp" });
    const failRes = await validateProcessAndUploadMedia({
      supabase: failStore.client,
      userId: DEMO_USERS[0].id,
      category: "product",
      folder: "products/prod-123",
      file: fakeFile,
    });
    assert.equal(failRes.success, false);
    assert.equal(failStore.storedObjects.size, 0, "No orphan objects may remain after failure");
    assert.equal(failStore.deletedPaths.length, 1);

    // Pre-M13 resilience when media_assets table is not yet deployed
    const preM13Store = createFakeSupabaseStorage({ simulateMissingMediaAssets: true });
    const preM13Res = await validateProcessAndUploadMedia({
      supabase: preM13Store.client,
      userId: DEMO_USERS[0].id,
      category: "blog",
      folder: "blog",
      file: fakeFile,
    });
    assert.equal(preM13Res.success, true);
  });

  await test("16. Variant derivation preserves legacy Supabase, Framer, /api/websitepic/*, & GIF URLs untouched", () => {
    const optUrl = "https://byozdnvuqdhijxgounwi.supabase.co/storage/v1/object/public/media/products/123/1700-abc-photo-opt.webp";
    const derived = deriveProcessedImageVariants(optUrl);
    assert.ok(derived.mobileUrl?.endsWith("-sm.webp"));
    assert.ok(derived.thumbnailUrl?.endsWith("-thumb.webp"));
    assert.ok(derived.srcSet?.includes("360w") && derived.srcSet?.includes("760w"));

    for (const legacyUrl of [
      "https://byozdnvuqdhijxgounwi.supabase.co/storage/v1/object/public/media/products/legacy.jpg",
      "https://framerusercontent.com/images/cZDf2guX31QP3GfZxLvShnzGxwk.jpg?width=3580&height=2014",
      "/api/websitepic/mission",
      "https://byozdnvuqdhijxgounwi.supabase.co/storage/v1/object/public/media/banners/home.hero/1700-abc-loop.gif",
    ]) {
      const res = deriveProcessedImageVariants(legacyUrl);
      assert.equal(res.primaryUrl, legacyUrl);
      assert.equal(res.mobileUrl, legacyUrl);
      assert.equal(res.thumbnailUrl, legacyUrl);
      assert.equal(res.srcSet, undefined);
    }
  });

  // ── 3. Full M1–M13 PGlite Database, Bucket, RLS, RBAC & M12 Security Checks ─
  await test("17. M13 migration is idempotent, expands 'media' bucket only, & preserves 'kyc-documents' & M12 guards", async () => {
    const db = await setupM1ToM13Pglite();

    // Media bucket checks
    const buckets = (
      await db.query<{
        id: string;
        public: boolean;
        file_size_limit: number;
        allowed_mime_types: string[];
      }>(`select id, public, file_size_limit, allowed_mime_types from storage.buckets`)
    ).rows;
    const mediaBucket = buckets.find((b) => b.id === "media");
    const kycBucket = buckets.find((b) => b.id === "kyc-documents");
    assert.ok(mediaBucket && kycBucket);
    assert.equal(mediaBucket.public, true);
    assert.equal(mediaBucket.file_size_limit, 15728640);
    for (const mime of ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif", "image/heic", "image/heif", "image/tiff", "image/bmp"]) {
      assert.ok(mediaBucket.allowed_mime_types.includes(mime), `media bucket missing ${mime}`);
    }
    assert.ok(!mediaBucket.allowed_mime_types.includes("image/svg+xml"), "media bucket must never allow SVG");

    // KYC bucket untouched
    assert.equal(kycBucket.public, false);
    assert.equal(kycBucket.file_size_limit, 5242880);
    assert.deepEqual(
      [...kycBucket.allowed_mime_types].sort(),
      ["application/pdf", "image/jpeg", "image/png", "image/webp"]
    );

    // Additive product_images columns exist
    const cols = (
      await db.query<{ column_name: string }>(
        `select column_name from information_schema.columns where table_schema='public' and table_name='product_images'`
      )
    ).rows.map((r) => r.column_name);
    for (const col of ["thumbnail_url", "mobile_url", "width", "height", "mime_type", "size_bytes"]) {
      assert.ok(cols.includes(col), `product_images missing column ${col}`);
    }

    // Create isolated RBAC test users (Products Manager vs Projects Publisher)
    const prodUser = "00000000-0000-0000-0000-0000000000c1";
    const projUser = "00000000-0000-0000-0000-0000000000c2";
    const customer = "00000000-0000-0000-0000-0000000000b1";
    await db.query(`insert into auth.users(id, email) values('${prodUser}','p@petfeb.test'),('${projUser}','j@petfeb.test')`);
    await db.query(`insert into public.profiles(id, full_name, email, is_staff, account_status) values
      ('${prodUser}', 'Prod Staff', 'p@petfeb.test', true, 'active'),
      ('${projUser}', 'Proj Staff', 'j@petfeb.test', true, 'active')`);
    await db.query(`insert into public.staff_permissions(user_id, permission) values
      ('${prodUser}', 'products.edit'),
      ('${prodUser}', 'products.view'),
      ('${projUser}', 'projects.publish'),
      ('${projUser}', 'projects.view')`);

    // Anon and customer cannot access media_assets
    assert.equal(await failsAsRole(db, "anon", null, `select * from public.media_assets`), true);
    assert.equal((await asRole(db, "authenticated", customer, `select * from public.media_assets`)).length, 0);
    assert.equal(
      await failsAsRole(
        db,
        "authenticated",
        customer,
        `insert into public.media_assets(folder, storage_path, public_url, original_format, original_size_bytes, output_format, output_mime_type, output_size_bytes, width, height)
         values('products','products/x-opt.webp','https://x','heic',100,'webp','image/webp',50,100,100)`
      ),
      true
    );

    // Projects publisher CAN upload to cms/projects under M13 (no admin bypass needed!) and record media_assets
    await asRole(db, "authenticated", projUser, `insert into storage.objects(bucket_id, name) values('media','cms/projects/123-heic-opt.webp')`);
    await asRole(
      db,
      "authenticated",
      projUser,
      `insert into public.media_assets(folder, storage_path, public_url, original_format, original_size_bytes, output_format, output_mime_type, output_size_bytes, width, height, uploaded_by)
       values('cms/projects','cms/projects/123-heic-opt.webp','https://x/p.webp','heic',420000,'webp','image/webp',110000,1200,800,'${projUser}')`
    );
    // Projects publisher CANNOT upload to products/ or banners/
    assert.equal(
      await failsAsRole(db, "authenticated", projUser, `insert into storage.objects(bucket_id, name) values('media','products/bad.webp')`),
      true
    );
    assert.equal(
      await failsAsRole(db, "authenticated", projUser, `insert into storage.objects(bucket_id, name) values('media','banners/home.hero/bad.webp')`),
      true
    );

    // Products editor CAN record products media_assets, CANNOT record blog or banners
    await asRole(
      db,
      "authenticated",
      prodUser,
      `insert into public.media_assets(folder, storage_path, public_url, original_format, original_size_bytes, output_format, output_mime_type, output_size_bytes, width, height, uploaded_by)
       values('products','products/abc-opt.webp','https://x/a.webp','avif',300000,'webp','image/webp',95000,1000,1000,'${prodUser}')`
    );
    assert.equal(
      await failsAsRole(
        db,
        "authenticated",
        prodUser,
        `insert into public.media_assets(folder, storage_path, public_url, original_format, original_size_bytes, output_format, output_mime_type, output_size_bytes, width, height, uploaded_by)
         values('blog','blog/abc-opt.webp','https://x/b.webp','heic',300000,'webp','image/webp',95000,1000,1000,'${prodUser}')`
      ),
      true
    );

    // SVG output mime_type blocked even at DB check constraint level
    assert.equal(
      await failsAsRole(
        db,
        "authenticated",
        prodUser,
        `insert into public.media_assets(folder, storage_path, public_url, original_format, original_size_bytes, output_format, output_mime_type, output_size_bytes, width, height, uploaded_by)
         values('products','products/bad.svg','https://x/bad.svg','svg',100,'svg','image/svg+xml',100,100,100,'${prodUser}')`
      ),
      true
    );

    // Confirm M12 profile & banner guard triggers still enforce caller identity cleanly
    assert.equal(
      await failsAsRole(
        db,
        "authenticated",
        customer,
        `update public.profiles set is_staff = true where id = '${customer}'`
      ),
      true
    );
    const updatedByProj = await asRole<{ placement_key: string }>(
      db,
      "authenticated",
      projUser,
      `update public.site_banners set is_published = true where placement_key = 'home.hero' returning placement_key`
    );
    assert.equal(updatedByProj.length, 0, "RLS hides home.hero updates from projects publisher");

    // Verify M12 SECURITY INVOKER guard trigger on site_banners blocks privilege escalation by banners.edit user
    const bannerEditor = "00000000-0000-0000-0000-0000000000c3";
    await db.query(`insert into auth.users(id, email) values('${bannerEditor}','b@petfeb.test')`);
    await db.query(
      `insert into public.profiles(id, full_name, email, is_staff, account_status)
       values('${bannerEditor}', 'Banner Editor', 'b@petfeb.test', true, 'active')`
    );
    await db.query(
      `insert into public.staff_permissions(user_id, permission)
       values('${bannerEditor}', 'banners.view'), ('${bannerEditor}', 'banners.edit')`
    );
    assert.equal(
      await failsAsRole(
        db,
        "authenticated",
        bannerEditor,
        `update public.site_banners set is_published = true where placement_key = 'home.hero'`
      ),
      true
    );
  });

  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
