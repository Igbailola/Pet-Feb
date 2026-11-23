/**
 * Automated 15-Scenario Verification Suite for Customer KYC Document Type
 * Detection, Quality Checks, Replacement Uploads, RBAC, and Authenticity Separation.
 *
 * Run: npx tsx scripts/test-kyc-detection.ts
 */
import zlib from "node:zlib";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { DEMO_USERS } from "./demo-users";
import { runKycDocumentAnalysis } from "../src/services/kyc/pipeline";
import {
  formatDocumentTypeLabel,
  isAuthenticityFailed,
  isLegacyKycSubmission,
  requiresManualOverrideForApproval,
  requiresManualReviewForPendingAuthenticity,
  resolveKycLifecyclePresentation,
  resolveSelectedDocumentLabel,
} from "../src/services/kyc/types";
import type { KycOcrProvider } from "../src/services/kyc/ocr";
import type { KycAuthenticityProvider } from "../src/services/kyc/authenticity";

let failures = 0;
function assert(name: string, condition: boolean, detail = "") {
  console.log(`${condition ? "PASS" : "FAIL"}  ${name}${detail ? ` -> ${detail}` : ""}`);
  if (!condition) failures += 1;
}

// ── Synthetic Real Binary Generators (Valid PNG & FlateDecode PDF) ──────────

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function buildSyntheticPng(params: {
  width: number;
  height: number;
  mode: "sharp_card" | "blurry" | "poor_contrast" | "cropped_border" | "portrait_photo";
  textChunk?: { keyword: string; value: string };
}): Buffer {
  const { width, height, mode, textChunk } = params;
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 8-bit
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = 1 + width * 3;
  const raw = Buffer.alloc(height * stride);

  for (let y = 0; y < height; y += 1) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter 0
    for (let x = 0; x < width; x += 1) {
      const px = rowStart + 1 + x * 3;
      let r = 240;
      let g = 240;
      let b = 240;

      if (mode === "sharp_card" || mode === "portrait_photo") {
        // High-frequency crisp pattern simulating sharp printed document lines
        const isTextBand =
          y > height * 0.15 &&
          y < height * 0.85 &&
          ((x % 14 < 5 && y % 12 < 6) || (x > width * 0.12 && x < width * 0.25 && y > height * 0.22 && y < height * 0.72));
        if (isTextBand) {
          r = 25;
          g = 35;
          b = 25;
        }
      } else if (mode === "blurry") {
        // Ultra-smooth slow linear gradient with high contrast across full image, zero sharp local edges
        const v = Math.round(60 + (x / width) * 140);
        r = v;
        g = v;
        b = v;
      } else if (mode === "poor_contrast") {
        // Near-uniform washed out white/glare frame
        const v = 244 + ((x + y) % 3);
        r = v;
        g = v;
        b = v;
      } else if (mode === "cropped_border") {
        // Dense printed blocks/text sliced abruptly at the outer crop edges
        if (x % 8 < 4 && y % 8 < 4) {
          r = 25;
          g = 25;
          b = 25;
        } else {
          r = 235;
          g = 235;
          b = 235;
        }
      }

      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
    }
  }

  const chunks: Buffer[] = [sig, makePngChunk("IHDR", ihdr)];
  if (textChunk) {
    chunks.push(
      makePngChunk(
        "tEXt",
        Buffer.concat([
          Buffer.from(textChunk.keyword, "latin1"),
          Buffer.from([0]),
          Buffer.from(textChunk.value, "latin1"),
        ])
      )
    );
  }
  chunks.push(makePngChunk("IDAT", zlib.deflateSync(raw)));
  chunks.push(makePngChunk("IEND", Buffer.alloc(0)));
  return Buffer.concat(chunks);
}

function buildSyntheticPdf(lines: string[], producer = "PetFeb-Test"): Buffer {
  const escapedLines = lines
    .map((l) => l.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)"))
    .map((l, idx) => `BT /F1 12 Tf 40 ${720 - idx * 20} Td (${l}) Tj ET`)
    .join("\n");

  const compressedStream = zlib.deflateSync(Buffer.from(escapedLines, "latin1"));
  const header = `%PDF-1.4\n1 0 obj << /Producer (${producer}) >> endobj\n2 0 obj << /Length ${compressedStream.length} /Filter /FlateDecode >> stream\n`;
  const footer = `\nendstream\nendobj\n%%EOF\n`;
  return Buffer.concat([
    Buffer.from(header, "latin1"),
    compressedStream,
    Buffer.from(footer, "latin1"),
  ]);
}

async function setupDb() {
  const root = process.cwd();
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
    create role anon; create role authenticated; create role service_role bypassrls;
    grant usage on schema auth to anon, authenticated, service_role;
    grant execute on function auth.uid() to anon, authenticated, service_role;
  `);

  await db.exec(readFileSync(join(root, "supabase/migrations/20261006000001_data_model_and_admin_sections.sql"), "utf8"));
  await db.exec(`
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
    create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
    alter table storage.objects enable row level security;
    grant usage on schema storage to anon, authenticated;
    grant select, insert, update, delete on storage.objects to anon, authenticated;
    grant execute on function storage.foldername(text) to anon, authenticated;
  `);
  await db.exec(readFileSync(join(root, "supabase/migrations/20261006000002_media_storage.sql"), "utf8"));
  await db.exec(readFileSync(join(root, "supabase/migrations/20261006000003_activity_log_and_product_availability.sql"), "utf8"));
  await db.exec(readFileSync(join(root, "supabase/migrations/20261008000001_verification_submission_details.sql"), "utf8"));
  await db.exec(readFileSync(join(root, "supabase/migrations/20261113000001_product_compatibility_bundle.sql"), "utf8"));
  await db.exec(readFileSync(join(root, "supabase/migrations/20261118000001_customer_verification_and_kyc_storage.sql"), "utf8"));
  await db.exec(readFileSync(join(root, "supabase/migrations/20261121000001_least_privilege_grants_and_hardening.sql"), "utf8"));
  await db.exec(readFileSync(join(root, "supabase/migrations/20261122000001_buy_small_agreements_payments_and_rbac.sql"), "utf8"));
  await db.exec(readFileSync(join(root, "supabase/migrations/20261122000002_kyc_document_detection_and_authenticity.sql"), "utf8"));

  for (const u of DEMO_USERS) {
    await db.query("insert into auth.users (id, email) values ($1, $2)", [u.id, u.email]);
  }
  await db.exec(readFileSync(join(root, "supabase/seed.sql"), "utf8"));
  return db;
}

async function main() {
  const ninSlipPdf = buildSyntheticPdf([
    "FEDERAL REPUBLIC OF NIGERIA",
    "NATIONAL IDENTITY MANAGEMENT COMMISSION (NIMC)",
    "DIGITAL NIN SLIP",
    "Surname: ADEYEMI",
    "First Name: FOLASHADE",
    "Tracking ID: TRK987654",
    "Issue Date: 12 Jan 2024",
    "NIN: 98765432109",
  ]);

  const passportPdf = buildSyntheticPdf([
    "FEDERAL REPUBLIC OF NIGERIA",
    "ECOWAS INTERNATIONAL PASSPORT",
    "NIGERIA IMMIGRATION SERVICE",
    "PASSPORT NO: A12345678",
    "SURNAME: OKONKWO",
    "NATIONALITY: NIGERIAN",
    "PLACE OF BIRTH: LAGOS",
    "DATE OF ISSUE: 01 MAR 2023  DATE OF EXPIRY: 28 FEB 2028",
    "P<NGAOKONKWO<<CHUKWUEMEKA<<<<<<<<<<<<<<<<<<<",
    "A123456780NGA9001015M2802288<<<<<<<<<<<<<<04",
  ]);

  // ── Scenario 1: NIN Selected + NIN Slip PDF Uploaded -> Matched ──────────
  const s1 = await runKycDocumentAnalysis({
    buffer: ninSlipPdf,
    selectedRawType: "National Identity Number (NIN)",
  });
  assert(
    "Scenario 1: NIN selected + NIN Slip PDF -> matched, pending authenticity",
    s1.fileSupported &&
      s1.documentTypeStatus === "matched" &&
      s1.detectedDocumentType === "nin" &&
      s1.qualityStatus === "passed" &&
      s1.authenticityStatus === "pending_authenticity_check",
    `status=${s1.documentTypeStatus}, detected=${s1.detectedDocumentType}, auth=${s1.authenticityStatus}`
  );

  // ── Scenario 2: Passport Selected + Passport PDF -> Matched ─────────────
  const s2 = await runKycDocumentAnalysis({
    buffer: passportPdf,
    selectedRawType: "International Passport",
  });
  assert(
    "Scenario 2: Passport selected + ECOWAS Passport -> matched, pending authenticity",
    s2.fileSupported &&
      s2.documentTypeStatus === "matched" &&
      s2.detectedDocumentType === "international_passport" &&
      s2.authenticityStatus === "pending_authenticity_check",
    `status=${s2.documentTypeStatus}, detected=${s2.detectedDocumentType}`
  );

  // ── Scenario 3: NIN Selected + Passport Uploaded -> Mismatch ────────────
  const s3 = await runKycDocumentAnalysis({
    buffer: passportPdf,
    selectedRawType: "National Identity Number (NIN)",
  });
  assert(
    "Scenario 3: NIN selected + Passport uploaded -> mismatch",
    s3.documentTypeStatus === "mismatch" &&
      s3.selectedDocumentType === "nin" &&
      s3.detectedDocumentType === "international_passport",
    `status=${s3.documentTypeStatus}, detected=${s3.detectedDocumentType}`
  );

  // ── Scenario 4: Passport Selected + NIN Slip Uploaded -> Mismatch ───────
  const s4 = await runKycDocumentAnalysis({
    buffer: ninSlipPdf,
    selectedRawType: "International Passport",
  });
  assert(
    "Scenario 4: Passport selected + NIN Slip uploaded -> mismatch",
    s4.documentTypeStatus === "mismatch" &&
      s4.selectedDocumentType === "international_passport" &&
      s4.detectedDocumentType === "nin",
    `status=${s4.documentTypeStatus}, detected=${s4.detectedDocumentType}`
  );

  // ── Scenario 5: Unrelated Photo Uploaded for Passport ───────────────────
  const sharpPortraitPng = buildSyntheticPng({
    width: 600,
    height: 750,
    mode: "portrait_photo",
  });
  const unrelatedOcrMock: KycOcrProvider = {
    name: "test_unrelated_ocr",
    async extractText() {
      return {
        text: "Customer selfie portrait photo studio receipt Pet-Feb invoice #9941",
        lines: ["Customer selfie portrait photo"],
        source: "external_http",
        available: true,
      };
    },
  };
  const s5WithOcr = await runKycDocumentAnalysis({
    buffer: sharpPortraitPng,
    selectedRawType: "International Passport",
    ocrProvider: unrelatedOcrMock,
  });
  const s5WithoutOcr = await runKycDocumentAnalysis({
    buffer: sharpPortraitPng,
    selectedRawType: "International Passport",
  });
  assert(
    "Scenario 5: Unrelated photo with OCR -> mismatch (unrelated_or_photo); without OCR -> manual_review",
    s5WithOcr.documentTypeStatus === "mismatch" &&
      s5WithOcr.detectedDocumentType === "unrelated_or_photo" &&
      s5WithoutOcr.documentTypeStatus === "manual_review",
    `withOcr=${s5WithOcr.documentTypeStatus}/${s5WithOcr.detectedDocumentType}, noOcr=${s5WithoutOcr.documentTypeStatus}`
  );

  // ── Scenario 6: Blurry, Low-Res, Cropped, Poor Contrast, Unsupported File ─
  const blurryPng = buildSyntheticPng({ width: 640, height: 420, mode: "blurry" });
  const lowResPng = buildSyntheticPng({ width: 160, height: 100, mode: "sharp_card" });
  const poorContrastPng = buildSyntheticPng({ width: 640, height: 420, mode: "poor_contrast" });
  const croppedPng = buildSyntheticPng({ width: 640, height: 420, mode: "cropped_border" });
  const disguised = Buffer.from("MZ-EXECUTABLE-NOT-AN-IMAGE-DOCUMENT", "ascii");

  const s6Blur = await runKycDocumentAnalysis({ buffer: blurryPng, selectedRawType: "NIN" });
  const s6Low = await runKycDocumentAnalysis({ buffer: lowResPng, selectedRawType: "NIN" });
  const s6Contrast = await runKycDocumentAnalysis({ buffer: poorContrastPng, selectedRawType: "NIN" });
  const s6Crop = await runKycDocumentAnalysis({ buffer: croppedPng, selectedRawType: "NIN" });
  const s6BadFmt = await runKycDocumentAnalysis({ buffer: disguised, selectedRawType: "NIN" });

  assert(
    "Scenario 6: Quality & binary format gates detect blurry/low_resolution/poor_contrast/cropped/unsupported",
    s6Blur.qualityStatus === "blurry" &&
      s6Blur.documentTypeStatus === "unreadable" &&
      s6Low.qualityStatus === "low_resolution" &&
      s6Low.documentTypeStatus === "unreadable" &&
      s6Contrast.qualityStatus === "poor_contrast" &&
      s6Crop.qualityStatus === "cropped_or_incomplete" &&
      s6BadFmt.fileSupported === false,
    `blur=${s6Blur.qualityStatus}, low=${s6Low.qualityStatus}, contrast=${s6Contrast.qualityStatus}, crop=${s6Crop.qualityStatus}, badFmt=${s6BadFmt.fileSupported}`
  );

  // ── Scenario 7: Edited / Manipulated Metadata Warning ───────────────────
  const editedPng = buildSyntheticPng({
    width: 640,
    height: 420,
    mode: "sharp_card",
    textChunk: { keyword: "Software", value: "Adobe Photoshop CC 2025" },
  });
  const s7 = await runKycDocumentAnalysis({ buffer: editedPng, selectedRawType: "NIN" });
  assert(
    "Scenario 7: Editing software metadata triggers suspected_manipulation + manual_review",
    s7.qualityStatus === "suspected_manipulation" &&
      s7.documentTypeStatus === "manual_review",
    `quality=${s7.qualityStatus}, docStatus=${s7.documentTypeStatus}`
  );

  // ── Scenario 9: Single-Keyword / Standalone 11-Digit Negative Guard ─────
  const weakSingleCuePdf = buildSyntheticPdf([
    "Customer Identity Verification Memo",
    "NIN Reference Only: 98765432109",
    "Submitted without official header or fields",
  ]);
  const s9WeakCue = await runKycDocumentAnalysis({
    buffer: weakSingleCuePdf,
    selectedRawType: "NIN",
  });
  const numericOnlyFormPdf = buildSyntheticPdf([
    "Reference Document Sheet",
    "Application Account Code: 98765432109",
    "General Customer Survey Form",
  ]);
  const s9UnrelatedNumeric = await runKycDocumentAnalysis({
    buffer: numericOnlyFormPdf,
    selectedRawType: "NIN",
  });
  assert(
    "Scenario 9: Weak single NIN cue + 11 digits routes to manual_review; zero-ID numeric form rejects as unrelated_or_photo",
    s9WeakCue.documentTypeStatus === "manual_review" &&
      s9WeakCue.detectedDocumentType === "unknown" &&
      s9UnrelatedNumeric.documentTypeStatus === "mismatch" &&
      s9UnrelatedNumeric.detectedDocumentType === "unrelated_or_photo",
    `weakCue=${s9WeakCue.documentTypeStatus}/${s9WeakCue.detectedDocumentType}, numericOnly=${s9UnrelatedNumeric.documentTypeStatus}/${s9UnrelatedNumeric.detectedDocumentType}`
  );

  // ── Scenario 9b: Low-confidence noisy OCR & uncompressed PDF stream & unrelated PDF ─
  const uncompressedPassportPdf = Buffer.from(
    "%PDF-1.4\n1 0 obj << /Length 220 >> stream\nBT /F1 12 Tf 40 700 Td (NIGERIA IMMIGRATION SERVICE) Tj 0 -20 Td (ECOWAS INTERNATIONAL PASSPORT) Tj 0 -20 Td (PASSPORT NO: B88776655 SURNAME: BELLO NATIONALITY: NIGERIAN) Tj 0 -20 Td (P<NGABELLO<<IBRAHIM<<<<<<<<<<<<<<<<<<<<<<<<) Tj ET\nendstream\n%%EOF\n",
    "latin1"
  );
  const sUncompressed = await runKycDocumentAnalysis({
    buffer: uncompressedPassportPdf,
    selectedRawType: "International Passport",
  });
  const lowConfidenceOcrMock: KycOcrProvider = {
    name: "low_confidence_noisy_ocr",
    async extractText() {
      return {
        text: "faint glare scan NIMC blurry crop 9876",
        lines: ["faint glare scan NIMC blurry crop"],
        source: "external_http",
        available: true,
      };
    },
  };
  const sharpCardPng = buildSyntheticPng({ width: 640, height: 420, mode: "sharp_card" });
  const sLowConf = await runKycDocumentAnalysis({
    buffer: sharpCardPng,
    selectedRawType: "National Identity Number (NIN)",
    ocrProvider: lowConfidenceOcrMock,
  });
  const unrelatedLetterPdf = buildSyntheticPdf([
    "AGREEMENT FOR SOLAR INSTALLATION",
    "Customer acknowledges roof mounting warranty terms.",
    "Signed at Victoria Island, Lagos.",
  ]);
  const sUnrelatedPdf = await runKycDocumentAnalysis({
    buffer: unrelatedLetterPdf,
    selectedRawType: "International Passport",
  });
  assert(
    "Scenario 9b: Uncompressed passport PDF matches; low-confidence noisy OCR -> manual_review; zero-ID-cue PDF -> mismatch (unrelated_or_photo)",
    sUncompressed.documentTypeStatus === "matched" &&
      sUncompressed.detectedDocumentType === "international_passport" &&
      sLowConf.documentTypeStatus === "manual_review" &&
      sUnrelatedPdf.documentTypeStatus === "mismatch" &&
      sUnrelatedPdf.detectedDocumentType === "unrelated_or_photo",
    `uncomp=${sUncompressed.documentTypeStatus}, lowConf=${sLowConf.documentTypeStatus}, unrelatedPdf=${sUnrelatedPdf.documentTypeStatus}/${sUnrelatedPdf.detectedDocumentType}`
  );

  // ── Scenario 15: Raw OCR Text & PII Never Exposed or Returned ───────────
  const serializedS1 = JSON.stringify(s1);
  const serializedS2 = JSON.stringify(s2);
  assert(
    "Scenario 15: Pipeline outputs never leak extracted 11-digit NIN or passport number / raw OCR",
    !serializedS1.includes("98765432109") &&
      !serializedS1.includes("ADEYEMI") &&
      !serializedS2.includes("A12345678") &&
      !serializedS2.includes("CHUKWUEMEKA")
  );

  // ── Scenario 13: External Authenticity Provider Verification & Degradation ─
  const verifiedAuthProvider: KycAuthenticityProvider = {
    providerName: "mock_verified_nimc_gateway",
    isConfigured: () => true,
    async verify() {
      return {
        status: "authenticity_verified",
        provider: "mock_verified_nimc_gateway",
        reference: "AUTH-REF-2026-8812",
        checkedAt: new Date().toISOString(),
        notes: "Registry check confirmed.",
      };
    },
  };
  const unavailableAuthProvider: KycAuthenticityProvider = {
    providerName: "mock_down_provider",
    isConfigured: () => true,
    async verify() {
      return {
        status: "pending_authenticity_check",
        provider: "mock_down_provider",
        reference: null,
        checkedAt: null,
        notes: "Provider temporarily unavailable.",
        unavailableReason: "provider_unreachable",
      };
    },
  };

  const failedAuthProvider: KycAuthenticityProvider = {
    providerName: "mock_failed_nimc_gateway",
    isConfigured: () => true,
    async verify() {
      return {
        status: "authenticity_failed",
        provider: "mock_failed_nimc_gateway",
        reference: "FAIL-REF-2026-0091",
        checkedAt: new Date().toISOString(),
        notes: "Registry mismatch reported by issuer.",
      };
    },
  };
  const s13MatchedAuth = await runKycDocumentAnalysis({
    buffer: ninSlipPdf,
    selectedRawType: "NIN",
    authenticityProvider: verifiedAuthProvider,
  });
  const s13FailedAuth = await runKycDocumentAnalysis({
    buffer: ninSlipPdf,
    selectedRawType: "NIN",
    authenticityProvider: failedAuthProvider,
  });
  const s13MismatchSkipsAuth = await runKycDocumentAnalysis({
    buffer: passportPdf,
    selectedRawType: "NIN",
    authenticityProvider: verifiedAuthProvider,
  });
  const s13Unavailable = await runKycDocumentAnalysis({
    buffer: ninSlipPdf,
    selectedRawType: "NIN",
    authenticityProvider: unavailableAuthProvider,
  });
  assert(
    "Scenario 13: Authenticity stage handles verified, failed, mismatch-skip, and unavailable gracefully",
    s13MatchedAuth.authenticityStatus === "authenticity_verified" &&
      s13MatchedAuth.authenticityReference === "AUTH-REF-2026-8812" &&
      s13FailedAuth.authenticityStatus === "authenticity_failed" &&
      s13MismatchSkipsAuth.authenticityStatus === "pending_authenticity_check" &&
      s13Unavailable.authenticityStatus === "pending_authenticity_check",
    `matchedAuth=${s13MatchedAuth.authenticityStatus}, failedAuth=${s13FailedAuth.authenticityStatus}, mismatchAuth=${s13MismatchSkipsAuth.authenticityStatus}, down=${s13Unavailable.authenticityStatus}`
  );

  // ── Database / RLS / Override Guard / Replacement / Authenticity Split Scenarios (8, 10, 11, 12, 14) ─
  const db = await setupDb();
  const U_admin = DEMO_USERS.find((u) => u.label === "all sections")!.id;
  const U_products = DEMO_USERS.find((u) => u.id.endsWith("a2"))!.id;
  const custId = "00000000-0000-0000-0000-0000000000d9";

  await db.query(
    `insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values ($1, 'kyc.tester@petfeb.test', now(), '{"full_name":"Kemi Balogun"}'::jsonb)`,
    [custId]
  );

  const runAs = async <T = Record<string, unknown>>(uid: string, sql: string) => {
    await db.exec(`select set_config('request.jwt.claim.sub', '${uid}', false)`);
    await db.exec("set role authenticated");
    try {
      return (await db.query<T>(sql)).rows;
    } finally {
      await db.exec("reset role");
    }
  };
  const failsAs = async (uid: string, sql: string) => {
    try {
      await runAs(uid, sql);
      return false;
    } catch {
      return true;
    }
  };

  // Insert mismatch submission (Scenario 3/8)
  const sub1 = (
    await db.query<{ id: string }>(
      `insert into public.verification_submissions(
        user_id, id_document_path, decision, selected_document_type,
        detected_document_type, document_type_status, document_detection_confidence,
        document_detection_reason, document_quality_status, authenticity_status
      ) values(
        $1, $2, 'pending', 'international_passport', 'nin', 'mismatch',
        0.900, $3, 'passed', 'pending_authenticity_check'
      ) returning id`,
      [custId, `${custId}/wrong-nin.pdf`, s4.detectionReason]
    )
  ).rows[0].id;

  // Scenario 10: No silent approval on mismatch
  const silentBlocked = await failsAs(
    U_admin,
    `update public.verification_submissions set decision='approved', reviewer_id='${U_admin}', decided_at=now() where id='${sub1}'`
  );
  assert(
    "Scenario 10: Silent admin approval of mismatch blocked by DB guard",
    silentBlocked
  );

  // Scenario 11 & 14: Unauthorized staff cannot read/approve or access kyc-documents
  await db.query(
    `insert into storage.objects(bucket_id, name, owner) values('kyc-documents', '${custId}/wrong-nin.pdf', '${custId}')`
  );
  const prodDocs = await runAs(
    U_products,
    `select * from storage.objects where bucket_id='kyc-documents' and name='${custId}/wrong-nin.pdf'`
  );
  const prodSubs = await runAs(
    U_products,
    `select * from public.verification_submissions where id='${sub1}'`
  );
  const otherCustDocs = await runAs(
    "00000000-0000-0000-0000-0000000000b1",
    `select * from storage.objects where bucket_id='kyc-documents' and name='${custId}/wrong-nin.pdf'`
  );
  assert(
    "Scenario 14: Products-only staff and other customers cannot access private KYC file or submission",
    prodDocs.length === 0 && prodSubs.length === 0 && otherCustDocs.length === 0
  );

  // Scenario 8: Customer uploads matched replacement document after mismatch
  const replacementStorageOk = !(await failsAs(
    custId,
    `insert into storage.objects(bucket_id, name) values('kyc-documents', '${custId}/valid-passport.pdf')`
  ));
  const sub2 = (
    await db.query<{ id: string }>(
      `insert into public.verification_submissions(
        user_id, id_document_path, decision, selected_document_type,
        detected_document_type, document_type_status, document_detection_confidence,
        document_detection_reason, document_quality_status, authenticity_status,
        previous_submission_id
      ) values(
        $1, $2, 'pending', 'international_passport', 'international_passport', 'matched',
        0.920, $3, 'passed', 'pending_authenticity_check', $4
      ) returning id`,
      [custId, `${custId}/valid-passport.pdf`, s2.detectionReason, sub1]
    )
  ).rows[0].id;

  const duplicateMatchedBlocked = await failsAs(
    custId,
    `insert into public.verification_submissions(user_id, id_document_path) values('${custId}', '${custId}/dup.pdf')`
  );
  assert(
    "Scenario 8: Mismatch enables replacement upload & supersedes previous submission; clean matched locks duplicates",
    replacementStorageOk && Boolean(sub2) && duplicateMatchedBlocked
  );

  // Scenario 12a: Attempt to approve while authenticity remains pending WITHOUT explicit manual review attribution/note MUST FAIL
  const pendingAuthSilentBlocked = await failsAs(
    U_admin,
    `update public.verification_submissions set decision='approved', reviewer_id='${U_admin}', decided_at=now() where id='${sub2}'`
  );
  assert(
    "Scenario 12a: Silent approval while authenticity_status='pending_authenticity_check' (without reviewed_by & review_notes >= 10 chars) is blocked by DB guard",
    pendingAuthSilentBlocked
  );

  // Scenario 12b: Authorized manual review while authenticity remains pending sets decision='approved' WITHOUT fabricating authenticity_verified
  await runAs(
    U_admin,
    `update public.verification_submissions set decision='approved', reviewer_id='${U_admin}', decided_at=now(), reviewed_by='${U_admin}', reviewed_at=now(), review_notes='Passport bio page inspected and confirmed manually.' where id='${sub2}'`
  );
  const approvedRow = (
    await db.query<{
      decision: string;
      authenticity_status: string;
      manual_override_used: boolean;
    }>(
      `select decision, authenticity_status, manual_override_used from public.verification_submissions where id=$1`,
      [sub2]
    )
  ).rows[0];
  assert(
    "Scenario 12b: Authorized manual review sets decision='approved' without fabricating authenticity_verified",
    approvedRow.decision === "approved" &&
      approvedRow.authenticity_status === "pending_authenticity_check" &&
      approvedRow.manual_override_used === false
  );

  // Scenario 12c: authenticity_failed HARD-BLOCKS approval even with override reason, plus browser spoofing & unauthorized approval blocks & event immutability
  const subAuthFailed = (
    await db.query<{ id: string }>(
      `insert into public.verification_submissions(
        user_id, id_document_path, decision, selected_document_type,
        detected_document_type, document_type_status, document_quality_status, authenticity_status
      ) values($1, $2, 'pending', 'nin', 'nin', 'matched', 'passed', 'authenticity_failed') returning id`,
      [custId, `${custId}/failed-nin.pdf`]
    )
  ).rows[0].id;

  const failedAuthBlocked = await failsAs(
    U_admin,
    `update public.verification_submissions set decision='approved', reviewer_id='${U_admin}', decided_at=now(), manual_override_used=true, manual_override_reason='Attempting unauthorized exception on failed check.' where id='${subAuthFailed}'`
  );
  const prodStaffApproveBlocked =
    (
      await runAs<{ id: string }>(
        U_products,
        `update public.verification_submissions set decision='approved', reviewer_id='${U_products}', decided_at=now(), reviewed_by='${U_products}', reviewed_at=now(), review_notes='Unauthorized approval attempt.' where id='${sub2}' returning id`
      )
    ).length === 0;
  const spoofDetectionBlocked = await failsAs(
    custId,
    `insert into public.verification_submissions(user_id, id_document_path, document_type_status, authenticity_status, review_notes) values('${custId}', '${custId}/spoof.pdf', 'matched', 'authenticity_verified', 'spoof')`
  );
  const evId = (
    await db.query<{ id: string }>(
      `insert into public.verification_events(submission_id, user_id, actor_id, event_type, summary) values($1, $2, $3, 'manual_review_recorded', 'Initial audit event') returning id`,
      [sub2, custId, U_admin]
    )
  ).rows[0].id;
  const eventUpdateBlocked = await failsAs(
    U_admin,
    `update public.verification_events set summary='Rewritten history' where id='${evId}'`
  );
  const eventDeleteBlocked = await failsAs(
    U_admin,
    `delete from public.verification_events where id='${evId}' returning id`
  );
  assert(
    "Scenario 12c: authenticity_failed blocks approval, unauthorized staff cannot approve, browser spoofing blocked, and verification_events audit history is immutable",
    failedAuthBlocked &&
      prodStaffApproveBlocked &&
      spoofDetectionBlocked &&
      eventUpdateBlocked &&
      eventDeleteBlocked
  );

  // Scenario 11b: Verifications admin CAN approve sub1 with explicit override + reason
  const overrideAllowed =
    (
      await runAs<{ id: string }>(
        U_admin,
        `update public.verification_submissions set decision='approved', reviewer_id='${U_admin}', decided_at=now(), manual_override_used=true, manual_override_reason='Verified secondary physical ID card on video verification call.' where id='${sub1}' returning id`
      )
    ).length === 1;
  assert(
    "Scenario 11: Authorized verifications officer can explicitly override flagged check with logged audit reason",
    overrideAllowed
  );

  // Server-side policy guard parity assertions
  assert(
    "Scenario 16: Server-side approval policy helpers mirror DB trigger rules",
    isAuthenticityFailed({ authenticity_status: "authenticity_failed" }) === true &&
      requiresManualOverrideForApproval({
        document_type_status: "matched",
        document_quality_status: "passed",
        authenticity_status: "pending_authenticity_check",
      }) === false &&
      requiresManualReviewForPendingAuthenticity({
        authenticity_status: "pending_authenticity_check",
      }) === true &&
      requiresManualReviewForPendingAuthenticity({
        authenticity_status: "authenticity_verified",
      }) === false &&
      requiresManualOverrideForApproval({
        document_type_status: "mismatch",
        document_quality_status: "passed",
        authenticity_status: "pending_authenticity_check",
      }) === true &&
      requiresManualOverrideForApproval({
        document_type_status: "not_checked",
        document_quality_status: "not_checked",
      }) === true &&
      requiresManualOverrideForApproval({
        hasExtendedSchema: false,
        document_type_status: "matched",
        document_quality_status: "passed",
      }) === true
  );

  // Scenario 17: Legacy approval reconciliation & 8-state presentation helper
  const legacyPreMigration = resolveKycLifecyclePresentation({
    decision: "approved",
    hasExtendedSchema: false,
    id_type: "NIN",
    selected_document_type: null,
  });
  const legacyPostMigration = resolveKycLifecyclePresentation({
    decision: "approved",
    hasExtendedSchema: true,
    id_type: "International Passport",
    selected_document_type: "international_passport",
    detected_document_type: null,
    document_type_status: "not_checked",
    document_quality_status: "not_checked",
    authenticity_status: "pending_authenticity_check",
    authenticity_provider: "none",
  });
  const awaitingState = resolveKycLifecyclePresentation({
    decision: "pending",
    hasExtendedSchema: true,
    id_type: "NIN",
    selected_document_type: "nin_slip",
    document_type_status: "not_checked",
    document_quality_status: "not_checked",
  });
  const manualReviewState = resolveKycLifecyclePresentation({
    decision: "pending",
    hasExtendedSchema: true,
    selected_document_type: "nin_card",
    document_type_status: "manual_review",
    document_quality_status: "passed",
    authenticity_status: "pending_authenticity_check",
  });
  const mismatchState = resolveKycLifecyclePresentation({
    decision: "pending",
    hasExtendedSchema: true,
    selected_document_type: "international_passport",
    detected_document_type: "nin_slip",
    document_type_status: "mismatch",
    document_quality_status: "passed",
  });
  const qualityState = resolveKycLifecyclePresentation({
    decision: "pending",
    hasExtendedSchema: true,
    selected_document_type: "nin_slip",
    detected_document_type: "nin_slip",
    document_type_status: "matched",
    document_quality_status: "blurry",
  });
  const pendingAuthState = resolveKycLifecyclePresentation({
    decision: "pending",
    hasExtendedSchema: true,
    selected_document_type: "nin_slip",
    detected_document_type: "nin_slip",
    document_type_status: "matched",
    document_quality_status: "passed",
    authenticity_status: "pending_authenticity_check",
    authenticity_provider: "none",
  });
  const failedAuthState = resolveKycLifecyclePresentation({
    decision: "pending",
    hasExtendedSchema: true,
    selected_document_type: "nin_slip",
    detected_document_type: "nin_slip",
    document_type_status: "matched",
    document_quality_status: "passed",
    authenticity_status: "authenticity_failed",
    authenticity_provider: "sandbox_registry",
  });
  const approvedNewState = resolveKycLifecyclePresentation({
    decision: "approved",
    hasExtendedSchema: true,
    selected_document_type: "international_passport",
    detected_document_type: "international_passport",
    document_type_status: "matched",
    document_quality_status: "passed",
    authenticity_status: "pending_authenticity_check",
  });
  const rejectedState = resolveKycLifecyclePresentation({
    decision: "rejected",
    hasExtendedSchema: true,
    selected_document_type: "nin_slip",
    document_type_status: "mismatch",
    document_quality_status: "passed",
  });

  assert(
    "Scenario 17: Legacy approved fallback labels, unconfigured authenticity distinction, and all 8 lifecycle states render accurately",
    resolveSelectedDocumentLabel({ id_type: "Drivers License", selected_document_type: null }) ===
      "Driver's Licence" &&
      resolveSelectedDocumentLabel({
        id_type: "NIN",
        selected_document_type: "international_passport",
      }) === formatDocumentTypeLabel("international_passport") &&
      isLegacyKycSubmission({
        decision: "approved",
        hasExtendedSchema: false,
      }) === true &&
      isLegacyKycSubmission({
        decision: "pending",
        hasExtendedSchema: false,
      }) === false &&
      legacyPreMigration.state === "legacy_approved" &&
      legacyPreMigration.overallLabel === "Legacy Approved" &&
      legacyPreMigration.selectedMethodLabel === "NIN" &&
      legacyPreMigration.authStageLabel === "Not Run (Previous Workflow)" &&
      legacyPreMigration.authStageTone === "legacy" &&
      legacyPostMigration.state === "legacy_approved" &&
      legacyPostMigration.overallLabel === "Legacy Approved" &&
      legacyPostMigration.selectedMethodLabel === "International Passport" &&
      legacyPostMigration.authStageTone !== "danger" &&
      awaitingState.state === "awaiting_detection" &&
      awaitingState.overallLabel === "Awaiting Document Detection" &&
      awaitingState.hasIncompleteChecks === true &&
      manualReviewState.state === "manual_review_required" &&
      mismatchState.state === "document_mismatch" &&
      qualityState.state === "document_quality_concerns" &&
      pendingAuthState.state === "pending_authenticity" &&
      pendingAuthState.overallLabel === "Pending Authenticity Verification" &&
      pendingAuthState.authStageTone !== "danger" &&
      failedAuthState.overallLabel === "Authenticity Failed" &&
      failedAuthState.overallTone === "danger" &&
      approvedNewState.state === "approved" &&
      approvedNewState.isLegacy === false &&
      rejectedState.state === "rejected"
  );

  // Scenario 18: View-only KYC PII restriction (M-1), orphan cleanup (M-2), and approved authenticity lock (M-3)
  const kycDetailPageSrc = readFileSync(
    join(process.cwd(), "src/app/(admin)/admin/verifications/[id]/page.tsx"),
    "utf8"
  );
  const kycActionsSrc = readFileSync(
    join(process.cwd(), "src/app/actions/verifications.ts"),
    "utf8"
  );
  const kycDetailComponentSrc = readFileSync(
    join(process.cwd(), "src/components/admin/verification-detail-review.tsx"),
    "utf8"
  );

  // Also test PGlite storage.objects RLS blocks verifications.view-only from reading private kyc-documents
  const dbPii = new PGlite();
  await dbPii.exec(`
    create schema auth;
    create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz, raw_user_meta_data jsonb default '{}'::jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create role anon; create role authenticated; create role service_role bypassrls;
    grant usage on schema auth to anon, authenticated, service_role;
    grant execute on function auth.uid() to anon, authenticated, service_role;
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
    create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
    alter table storage.objects enable row level security;
    grant usage on schema storage to anon, authenticated;
    grant select, insert, update, delete on storage.objects to anon, authenticated;
    grant execute on function storage.foldername(text) to anon, authenticated;
  `);
  for (const m of [
    "20261006000001_data_model_and_admin_sections.sql",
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
    await dbPii.exec(readFileSync(join(process.cwd(), "supabase/migrations", m), "utf8"));
  }
  const piiCustId = "00000000-0000-0000-0000-0000000000d1";
  const viewOnlyOfficerId = "00000000-0000-0000-0000-0000000000d2";
  await dbPii.query(`insert into auth.users(id, email) values('${piiCustId}', 'kyc.cust@test'), ('${viewOnlyOfficerId}', 'kyc.viewer@test')`);
  await dbPii.query(`
    insert into public.profiles(id, email, full_name, is_staff, account_status)
    values('${piiCustId}', 'kyc.cust@test', 'KYC Cust', false, 'active'),
          ('${viewOnlyOfficerId}', 'kyc.viewer@test', 'KYC Viewer', true, 'active')
  `);
  const [{ id: viewerRoleId }] = (
    await dbPii.query<{ id: string }>(
      `insert into public.staff_roles(slug, name, department, is_system, is_super_admin, is_active)
       values('kyc_viewer_only', 'KYC Viewer Only', 'Compliance', false, false, true) returning id`
    )
  ).rows;
  await dbPii.query(`insert into public.staff_role_permissions(role_id, permission) values('${viewerRoleId}', 'verifications.view')`);
  await dbPii.query(`insert into public.staff_user_roles(user_id, role_id) values('${viewOnlyOfficerId}', '${viewerRoleId}')`);
  await dbPii.query(`insert into storage.objects(bucket_id, name, owner) values('kyc-documents', '${piiCustId}/secret-nin.png', '${piiCustId}')`);

  await dbPii.exec(`select set_config('request.jwt.claim.sub', '${viewOnlyOfficerId}', false); set role authenticated;`);
  const kycObjCount = (await dbPii.query(`select name from storage.objects where bucket_id = 'kyc-documents'`)).rows.length;
  await dbPii.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);

  assert(
    "Scenario 18: View-only KYC cannot access private kyc-documents storage or signed URLs/raw NIN, approved records block authenticity overwrite, and failed submissions clean up uploads",
    kycObjCount === 0 &&
      kycDetailPageSrc.includes("canInspectSensitiveKyc") &&
      kycDetailPageSrc.includes("(Restricted)") &&
      kycDetailComponentSrc.includes("kyc-preview-restricted") &&
      kycActionsSrc.includes("cleanupUploadedDoc") &&
      kycActionsSrc.includes('if (sub.decision === "approved")') &&
      kycActionsSrc.includes('.neq("decision", "approved")')
  );

  console.log(`\n${failures === 0 ? "ALL KYC DETECTION & SECURITY SCENARIOS PASSED" : `${failures} FAILURE(S)`}`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
