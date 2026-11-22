/**
 * End-to-end automated verification for the Buy Small lifecycle:
 * - Applies all SQL migrations + seed in local in-memory Postgres (PGlite)
 * - Tests calculation math, rounding, schedule generation & due-date classification
 * - Tests KYC gate, admin review/approval/rejection, RBAC & customer isolation
 * - Tests server-side payment verification, failed/pending handling, installment tracking,
 *   final completion, Paystack HMAC-SHA512 webhook verification & duplicate idempotency
 * - Tests honest Resend notification status when email delivery is not configured
 *
 * Run: npx tsx scripts/test-buy-small-lifecycle.ts
 */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { DEMO_USERS } from "./demo-users";
import {
  calculateBuySmallPlan,
  classifyUpcomingDueDate,
  generateInstallmentSchedule,
} from "../src/services/buy-small/calculations";
import {
  processVerifiedBuySmallPayment,
  type BuySmallLedgerStore,
} from "../src/services/buy-small/payment-processor";
import {
  isPaystackConfigured,
  verifyPaystackWebhookSignature,
} from "../src/services/paystack";
import { isResendConfigured, sendTransactionalEmail } from "../src/services/resend";
import type {
  BuySmallAgreementRecord,
  BuySmallInstallmentRecord,
  BuySmallNotificationRecord,
  BuySmallPaymentRecord,
} from "../src/services/buy-small/types";

const root = process.cwd();
const U = {
  superAdmin: "00000000-0000-0000-0000-0000000000a1",
  productsStaff: "00000000-0000-0000-0000-0000000000a2",
  contentStaff: "00000000-0000-0000-0000-0000000000a3",
  noSections: "00000000-0000-0000-0000-0000000000a4",
  adaPending: "00000000-0000-0000-0000-0000000000b1",
  tundeVerified: "00000000-0000-0000-0000-0000000000b2",
  samNotStarted: "00000000-0000-0000-0000-0000000000b4",
};

function createPgliteLedgerStore(db: PGlite): BuySmallLedgerStore {
  return {
    async findPaymentByReference(reference) {
      const { rows } = await db.query<BuySmallPaymentRecord>(
        `select * from public.buy_small_payments where payment_reference = $1`,
        [reference]
      );
      if (!rows[0]) return null;
      return {
        ...rows[0],
        amount: Number(rows[0].amount),
        remaining_balance_after:
          rows[0].remaining_balance_after != null
            ? Number(rows[0].remaining_balance_after)
            : null,
      };
    },

    async markPaymentSuccessfulIfPending(paymentId, patch) {
      const { rows } = await db.query<BuySmallPaymentRecord>(
        `update public.buy_small_payments
           set status = 'successful',
               failure_reason = null,
               verified_at = $2,
               provider_transaction_id = $3,
               payment_method = $4,
               verification_source = $5,
               provider_payload = $6::jsonb
         where id = $1 and status <> 'successful'
         returning *`,
        [
          paymentId,
          patch.verified_at,
          patch.provider_transaction_id,
          patch.payment_method,
          patch.verification_source,
          JSON.stringify(patch.provider_payload),
        ]
      );
      if (!rows[0]) return null;
      return {
        ...rows[0],
        amount: Number(rows[0].amount),
        remaining_balance_after:
          rows[0].remaining_balance_after != null
            ? Number(rows[0].remaining_balance_after)
            : null,
      };
    },

    async markPaymentFailedIfNotSuccessful(paymentId, patch) {
      const { rows } = await db.query<BuySmallPaymentRecord>(
        `update public.buy_small_payments
           set status = 'failed',
               failure_reason = $2,
               provider_transaction_id = $3,
               payment_method = $4,
               verification_source = $5,
               provider_payload = $6::jsonb
         where id = $1 and status <> 'successful'
         returning *`,
        [
          paymentId,
          patch.failure_reason,
          patch.provider_transaction_id,
          patch.payment_method,
          patch.verification_source,
          JSON.stringify(patch.provider_payload),
        ]
      );
      if (!rows[0]) return null;
      return { ...rows[0], amount: Number(rows[0].amount) };
    },

    async setPaymentRemainingBalance(paymentId, balanceAfter) {
      await db.query(
        `update public.buy_small_payments set remaining_balance_after = $2 where id = $1`,
        [paymentId, balanceAfter]
      );
    },

    async getAgreementById(agreementId) {
      const { rows } = await db.query<BuySmallAgreementRecord>(
        `select * from public.buy_small_agreements where id = $1`,
        [agreementId]
      );
      if (!rows[0]) return null;
      return {
        ...rows[0],
        total_plan_amount: Number(rows[0].total_plan_amount),
        deposit_amount: Number(rows[0].deposit_amount),
        financed_amount: Number(rows[0].financed_amount),
        amount_paid: Number(rows[0].amount_paid),
        outstanding_balance: Number(rows[0].outstanding_balance),
        installment_amount: Number(rows[0].installment_amount),
      };
    },

    async updateAgreementLedger(agreementId, patch) {
      const { rows } = await db.query<BuySmallAgreementRecord>(
        `update public.buy_small_agreements
           set amount_paid = $2,
               outstanding_balance = $3,
               status = $4::public.buy_small_agreement_status,
               activated_at = $5,
               initial_payment_verified_at = $6,
               next_payment_date = $7,
               expected_completion_date = $8,
               completed_at = $9
         where id = $1
         returning *`,
        [
          agreementId,
          patch.amount_paid,
          patch.outstanding_balance,
          patch.status,
          patch.activated_at ?? null,
          patch.initial_payment_verified_at ?? null,
          patch.next_payment_date ?? null,
          patch.expected_completion_date ?? null,
          patch.completed_at ?? null,
        ]
      );
      return {
        ...rows[0],
        total_plan_amount: Number(rows[0].total_plan_amount),
        deposit_amount: Number(rows[0].deposit_amount),
        financed_amount: Number(rows[0].financed_amount),
        amount_paid: Number(rows[0].amount_paid),
        outstanding_balance: Number(rows[0].outstanding_balance),
        installment_amount: Number(rows[0].installment_amount),
      };
    },

    async listPaymentsByAgreement(agreementId) {
      const { rows } = await db.query<BuySmallPaymentRecord>(
        `select * from public.buy_small_payments where agreement_id = $1 order by created_at asc`,
        [agreementId]
      );
      return rows.map((r) => ({ ...r, amount: Number(r.amount) }));
    },

    async listInstallmentsByAgreement(agreementId) {
      const { rows } = await db.query<BuySmallInstallmentRecord>(
        `select * from public.buy_small_installments where agreement_id = $1 order by installment_number asc`,
        [agreementId]
      );
      return rows.map((r) => ({
        ...r,
        expected_amount: Number(r.expected_amount),
        paid_amount: Number(r.paid_amount),
        due_date:
          typeof r.due_date === "string"
            ? r.due_date.slice(0, 10)
            : new Date(r.due_date as unknown as string).toISOString().slice(0, 10),
      }));
    },

    async ensureInstallmentsCreated(drafts) {
      for (const d of drafts) {
        await db.query(
          `insert into public.buy_small_installments (
             agreement_id, user_id, installment_number, due_date, expected_amount, paid_amount, status
           ) values ($1, $2, $3, $4, $5, $6, $7::public.buy_small_installment_status)
           on conflict (agreement_id, installment_number) do nothing`,
          [
            d.agreement_id,
            d.user_id,
            d.installment_number,
            d.due_date,
            d.expected_amount,
            d.paid_amount,
            d.status,
          ]
        );
      }
    },

    async markInstallmentPaid(installmentId, paidAmount, paidAt) {
      await db.query(
        `update public.buy_small_installments
           set status = 'paid', paid_amount = $2, paid_at = $3
         where id = $1 and status <> 'paid'`,
        [installmentId, paidAmount, paidAt]
      );
    },

    async markInstallmentFailedIfUnpaid(installmentId) {
      await db.query(
        `update public.buy_small_installments
           set status = 'payment_failed'
         where id = $1 and status <> 'paid'`,
        [installmentId]
      );
    },

    async getCustomerContact(userId) {
      const { rows } = await db.query<{ email: string; full_name: string | null }>(
        `select email, full_name from public.profiles where id = $1`,
        [userId]
      );
      if (!rows[0]) return null;
      return { email: rows[0].email, fullName: rows[0].full_name || "Customer" };
    },

    async insertEvent(event) {
      await db.query(
        `insert into public.buy_small_events (
           application_id, agreement_id, payment_id, user_id, actor_id, event_type, summary, metadata
         ) values ($1, $2, $3, $4, null, $5, $6, $7::jsonb)`,
        [
          event.applicationId ?? null,
          event.agreementId,
          event.paymentId,
          event.userId,
          event.eventType,
          event.summary,
          JSON.stringify(event.metadata ?? {}),
        ]
      );
    },
  };
}

async function run() {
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
      id text primary key, name text, public boolean,
      file_size_limit bigint, allowed_mime_types text[]
    );
    create table storage.objects (
      id uuid primary key default gen_random_uuid(),
      bucket_id text, name text, owner uuid
    );
    create function storage.foldername(name text) returns text[] language sql immutable as
      $$ select string_to_array(name, '/') $$;
    alter table storage.objects enable row level security;
    grant usage on schema storage to anon, authenticated, service_role;
    grant select, insert, update, delete on storage.objects to anon, authenticated, service_role;
    grant execute on function storage.foldername(text) to anon, authenticated, service_role;
  `);

  const migrationFiles = [
    "20261006000001_data_model_and_admin_sections.sql",
    "20261006000002_media_storage.sql",
    "20261006000003_activity_log_and_product_availability.sql",
    "20261008000001_verification_submission_details.sql",
    "20261113000001_product_compatibility_bundle.sql",
    "20261118000001_customer_verification_and_kyc_storage.sql",
    "20261121000001_least_privilege_grants_and_hardening.sql",
    "20261122000001_buy_small_agreements_payments_and_rbac.sql",
  ];

  for (const file of migrationFiles) {
    await db.exec(readFileSync(join(root, "supabase/migrations", file), "utf8"));
  }

  for (const u of DEMO_USERS) {
    await db.query("insert into auth.users (id, email) values ($1, $2)", [u.id, u.email]);
  }
  await db.exec(readFileSync(join(root, "supabase/seed.sql"), "utf8"));

  async function asUser<T = Record<string, unknown>>(uid: string | null, sql: string) {
    await db.exec(`select set_config('request.jwt.claim.sub', '${uid ?? ""}', false)`);
    await db.exec(`set role ${uid ? "authenticated" : "anon"}`);
    try {
      return (await db.query<T>(sql)).rows;
    } finally {
      await db.exec("reset role");
    }
  }

  // 1. Calculation & Schedule Remainder Exactness
  const plan = calculateBuySmallPlan({
    productPrice: 500000,
    installationIncluded: false,
    installationFee: 120000,
    depositPercent: 40,
    frequency: "monthly",
    installmentCount: 3,
  });
  assert.equal(plan.totalPlanAmount, 500000);
  assert.equal(plan.depositAmount, 200000);
  assert.equal(plan.financedBalance, 300000);
  assert.equal(plan.installmentAmount, 100000);

  // Odd remainder rounding test (e.g. 100000 / 3 = 33333.33 + 33333.33 + 33333.34)
  const oddDrafts = generateInstallmentSchedule({
    agreementId: "00000000-0000-0000-0000-000000000123",
    userId: U.tundeVerified,
    financedBalance: 100000,
    installmentCount: 3,
    frequency: "monthly",
    activationDate: new Date("2026-11-22T00:00:00Z"),
  });
  const oddSum =
    Math.round(oddDrafts.reduce((s, d) => s + d.expected_amount, 0) * 100) / 100;
  assert.equal(oddSum, 100000, "Installments sum must match financed balance to the kobo");
  console.log("PASS 1: Calculation & exact kobo rounding schedule verified");

  // 2. Application Submission & KYC Gate Enforcement
  let unverifiedRejected = false;
  try {
    await asUser(
      U.samNotStarted,
      `insert into public.buy_small_applications (
         application_ref, user_id, product_id, product_name, product_price,
         installation_included, installation_fee, total_plan_amount, deposit_percent,
         deposit_amount, financed_balance, repayment_frequency, installment_count,
         installment_amount, installation_address, installation_state
       ) values (
         'PET-BSA-FAIL', '${U.samNotStarted}', '10000000-0000-0000-0000-000000000001',
         '1kVA Starter Solar Kit', 450000, false, 0, 450000, 40, 180000, 270000,
         'monthly', 3, 90000, 'Plot 1', 'Rivers'
       )`
    );
  } catch {
    unverifiedRejected = true;
  }
  assert.equal(unverifiedRejected, true, "Unverified customer must fail Buy Small application RLS");

  const appInsert = await asUser<{ id: string }>(
    U.tundeVerified,
    `insert into public.buy_small_applications (
       application_ref, user_id, product_id, product_name, product_price,
       installation_included, installation_fee, total_plan_amount, deposit_percent,
       deposit_amount, financed_balance, repayment_frequency, installment_count,
       installment_amount, installation_address, installation_state
     ) values (
       'PET-BSA-TEST-01', '${U.tundeVerified}', '10000000-0000-0000-0000-000000000001',
       '1kVA Starter Solar Kit', 450000, false, 0, 450000, 40, 180000, 270000,
       'monthly', 3, 90000, 'Plot 10 GRA Phase 2', 'Rivers'
     ) returning id`
  );
  const applicationId = appInsert[0].id;
  assert.ok(applicationId, "KYC-verified customer can submit Buy Small application");
  console.log("PASS 2: Application submission enforces KYC verified gate cleanly");

  // 3. Admin Permissions & Review/Approval/Rejection Separation
  await db.query(
    `insert into public.staff_permissions (user_id, permission, granted_by)
     values ($1, 'buy_small.view', $2)`,
    [U.productsStaff, U.superAdmin]
  );

  const viewOnlyAttempt = await asUser<{ id: string }>(
    U.productsStaff,
    `update public.buy_small_applications set status = 'approved', approved_by = '${U.productsStaff}', approved_at = now() where id = '${applicationId}' returning id`
  );
  assert.equal(
    viewOnlyAttempt.length,
    0,
    "buy_small.view staff cannot approve applications (0 rows updated)"
  );

  // Verify rejection constraint requires a non-empty rejection reason and allows rejection when provided
  const rejAppInsert = await asUser<{ id: string }>(
    U.tundeVerified,
    `insert into public.buy_small_applications (
       application_ref, user_id, product_id, product_name, product_price,
       installation_included, installation_fee, total_plan_amount, deposit_percent,
       deposit_amount, financed_balance, repayment_frequency, installment_count,
       installment_amount, installation_address, installation_state
     ) values (
       'PET-BSA-REJ-01', '${U.tundeVerified}', '10000000-0000-0000-0000-000000000001',
       '1kVA Starter Solar Kit', 450000, false, 0, 450000, 30, 135000, 315000,
       'monthly', 6, 52500, 'Plot 12 GRA Phase 2', 'Rivers'
     ) returning id`
  );
  const rejAppId = rejAppInsert[0].id;
  let emptyReasonBlocked = false;
  try {
    await asUser(
      U.superAdmin,
      `update public.buy_small_applications set status = 'rejected', rejection_reason = '  ' where id = '${rejAppId}'`
    );
  } catch {
    emptyReasonBlocked = true;
  }
  assert.equal(emptyReasonBlocked, true, "Rejection without reason must be blocked by constraint");

  await asUser(
    U.superAdmin,
    `update public.buy_small_applications set status = 'rejected', rejection_reason = 'Outside supported site range', reviewed_by = '${U.superAdmin}', reviewed_at = now() where id = '${rejAppId}'`
  );

  const kycDocsForBuySmallStaff = await asUser(
    U.productsStaff,
    `select * from storage.objects where bucket_id = 'kyc-documents'`
  );
  assert.equal(
    kycDocsForBuySmallStaff.length,
    0,
    "Buy Small permission does NOT grant access to raw KYC documents"
  );

  // Super Admin moves to under_review then approves + creates awaiting_initial_payment agreement
  const approvedAt = "2026-11-22T10:00:00.000Z";
  await asUser(
    U.superAdmin,
    `update public.buy_small_applications
     set status = 'approved', reviewed_by = '${U.superAdmin}', reviewed_at = '${approvedAt}',
         approved_by = '${U.superAdmin}', approved_at = '${approvedAt}'
     where id = '${applicationId}'`
  );

  const { rows: agrInsert } = await db.query<{ id: string }>(
    `insert into public.buy_small_agreements (
       agreement_ref, application_id, user_id, product_id, product_name,
       total_plan_amount, deposit_percent, deposit_amount, financed_amount,
       amount_paid, outstanding_balance, repayment_frequency, installment_count,
       installment_amount, terms_accepted_at, approved_by, approved_at, status
     ) values (
       'PET-AGR-TEST-01', $1, $2, '10000000-0000-0000-0000-000000000001',
       '1kVA Starter Solar Kit', 450000, 40, 180000, 270000,
       0, 450000, 'monthly', 3, 90000, $3, $4, $3, 'awaiting_initial_payment'
     ) returning id`,
    [applicationId, U.tundeVerified, approvedAt, U.superAdmin]
  );
  const agreementId = agrInsert[0].id;
  console.log("PASS 3: Admin RBAC, KYC isolation & approval -> awaiting_initial_payment verified");

  // 4. Notification & Honest Resend unconfigured handling
  const prevResendKey = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;
  assert.equal(isResendConfigured(), false);
  const emailAttempt = await sendTransactionalEmail({
    to: "tunde@demo.petfeb.test",
    subject: "Test",
    html: "<p>Test</p>",
    text: "Test",
  });
  assert.equal(emailAttempt.status, "not_configured");
  if (prevResendKey) process.env.RESEND_API_KEY = prevResendKey;

  const store = createPgliteLedgerStore(db);
  const recordedNotifications: Array<Pick<BuySmallNotificationRecord, "event_type" | "email_status">> = [];
  const testNotifier = async (input: Parameters<NonNullable<Parameters<typeof processVerifiedBuySmallPayment>[0]["notifier"]>>[0]) => {
    const emailRes = input.emailTemplate
      ? await sendTransactionalEmail({ to: input.recipientEmail || "tunde@demo.petfeb.test", ...input.emailTemplate })
      : { status: "skipped" as const };
    await db.query(
      `insert into public.buy_small_notifications (user_id, application_id, agreement_id, payment_id, event_type, title, message, email_status)
       values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        input.userId,
        input.applicationId ?? null,
        input.agreementId ?? null,
        input.paymentId ?? null,
        input.eventType,
        input.title,
        input.message,
        emailRes.status,
      ]
    );
    recordedNotifications.push({ event_type: input.eventType, email_status: emailRes.status });
    return { emailStatus: emailRes.status };
  };
  console.log("PASS 4: Honest Resend not_configured reporting verified");

  // 5. Failed & Pending Initial Deposit Attempts NEVER activate plan or alter balance
  assert.equal(isPaystackConfigured(), false);
  await db.query(
    `insert into public.buy_small_payments (
       payment_reference, agreement_id, user_id, payment_type, amount, status
     ) values ('PET-DEP-FAIL-1', $1, $2, 'initial_deposit', 180000, 'pending')`,
    [agreementId, U.tundeVerified]
  );

  const failRes = await processVerifiedBuySmallPayment({
    store,
    paymentReference: "PET-DEP-FAIL-1",
    verification: {
      status: "failed",
      amountKobo: 18000000,
      currency: "NGN",
      transactionId: "tx_fail_1",
      channel: "card",
      gatewayResponse: "Insufficient Funds",
      sanitizedPayload: { id: "tx_fail_1", status: "failed" },
    },
    source: "test_failed",
    notifier: testNotifier,
    now: new Date("2026-11-22T12:00:00.000Z"),
  });
  assert.equal(failRes.outcome, "failed");
  const agrAfterFail = await store.getAgreementById(agreementId);
  assert.equal(agrAfterFail?.status, "awaiting_initial_payment");
  assert.equal(agrAfterFail?.outstanding_balance, 450000);
  console.log("PASS 5: Failed initial deposit keeps plan unactivated & balance untouched");

  // 6. Paystack Webhook HMAC Verification & Verified Initial Deposit Activation + Idempotency
  const secret = "sk_test_petfeb_verification_secret_key_12345";
  const webhookBody = JSON.stringify({
    event: "charge.success",
    data: { id: 99001, reference: "PET-DEP-OK-1", amount: 18000000, currency: "NGN" },
  });
  const validSig = crypto
    .createHmac("sha512", secret)
    .update(webhookBody, "utf8")
    .digest("hex");
  assert.equal(verifyPaystackWebhookSignature(webhookBody, validSig, secret), true);
  assert.equal(verifyPaystackWebhookSignature(webhookBody, "bad_sig", secret), false);

  await db.query(
    `insert into public.buy_small_payments (
       payment_reference, agreement_id, user_id, payment_type, amount, status
     ) values ('PET-DEP-OK-1', $1, $2, 'initial_deposit', 180000, 'pending')`,
    [agreementId, U.tundeVerified]
  );

  const activationNow = new Date("2026-11-22T12:05:00.000Z");
  const actRes = await processVerifiedBuySmallPayment({
    store,
    paymentReference: "PET-DEP-OK-1",
    verification: {
      status: "success",
      amountKobo: 18000000,
      currency: "NGN",
      transactionId: "99001",
      channel: "card",
      gatewayResponse: "Approved",
      sanitizedPayload: { id: 99001, status: "success", channel: "card" },
    },
    source: "paystack_webhook",
    notifier: testNotifier,
    now: activationNow,
  });
  assert.equal(actRes.outcome, "activated");
  assert.equal(actRes.agreement?.status, "active");
  assert.equal(actRes.agreement?.amount_paid, 180000);
  assert.equal(actRes.agreement?.outstanding_balance, 270000);

  // Duplicate webhook replay MUST be idempotent (zero double credit!)
  const dupRes = await processVerifiedBuySmallPayment({
    store,
    paymentReference: "PET-DEP-OK-1",
    verification: {
      status: "success",
      amountKobo: 18000000,
      currency: "NGN",
      transactionId: "99001",
      channel: "card",
      gatewayResponse: "Approved",
      sanitizedPayload: { id: 99001, status: "success" },
    },
    source: "paystack_webhook",
    notifier: testNotifier,
    now: new Date("2026-11-22T12:06:00.000Z"),
  });
  assert.equal(dupRes.outcome, "already_verified");
  const agrAfterDup = await store.getAgreementById(agreementId);
  assert.equal(agrAfterDup?.amount_paid, 180000);
  assert.equal(agrAfterDup?.outstanding_balance, 270000);
  console.log("PASS 6: Webhook HMAC, plan activation & duplicate webhook idempotency verified");

  // 7. Upcoming Payments Classification without unapproved overdue rules
  const installments = await store.listInstallmentsByAgreement(agreementId);
  assert.equal(installments.length, 3);
  assert.equal(
    classifyUpcomingDueDate(installments[0].due_date, new Date(installments[0].due_date + "T00:00:00Z"), false),
    "due_today"
  );
  assert.equal(
    classifyUpcomingDueDate(installments[0].due_date, new Date("2026-12-18T00:00:00Z"), false),
    "due_this_week"
  );
  assert.equal(
    classifyUpcomingDueDate(installments[0].due_date, new Date("2026-11-25T00:00:00Z"), false),
    "upcoming"
  );
  assert.equal(
    classifyUpcomingDueDate(installments[0].due_date, new Date("2027-01-10T00:00:00Z"), false),
    "past_due_unapproved"
  );
  console.log("PASS 7: Upcoming due classification respects unapproved overdue rule");

  // 8. Customer Data Isolation under RLS
  const otherCustomerAgreements = await asUser(
    U.adaPending,
    `select * from public.buy_small_agreements`
  );
  assert.equal(otherCustomerAgreements.length, 0, "Customer A cannot view Customer B agreement");

  const ownAgreements = await asUser(
    U.tundeVerified,
    `select * from public.buy_small_agreements`
  );
  assert.equal(ownAgreements.length, 1, "Verified customer sees own active agreement");
  console.log("PASS 8: Customer data isolation verified under Postgres RLS");

  // 9. Installment Payments (#1 failed then retried, #2, #3 -> Completed!)
  await db.query(
    `insert into public.buy_small_payments (
       payment_reference, agreement_id, installment_id, user_id, payment_type, amount, status
     ) values ('PET-INS-FAIL-1', $1, $2, $3, 'installment', 90000, 'pending')`,
    [agreementId, installments[0].id, U.tundeVerified]
  );
  await processVerifiedBuySmallPayment({
    store,
    paymentReference: "PET-INS-FAIL-1",
    verification: {
      status: "failed",
      amountKobo: 9000000,
      currency: "NGN",
      transactionId: "tx_ins_fail",
      channel: "card",
      gatewayResponse: "Declined",
      sanitizedPayload: { status: "failed" },
    },
    source: "paystack_callback",
    notifier: testNotifier,
  });
  const afterInsFail = await store.listInstallmentsByAgreement(agreementId);
  assert.equal(afterInsFail[0].status, "payment_failed");

  for (let idx = 0; idx < installments.length; idx++) {
    const inst = installments[idx];
    const ref = `PET-INS-OK-${idx + 1}`;
    await db.query(
      `insert into public.buy_small_payments (
         payment_reference, agreement_id, installment_id, user_id, payment_type, amount, status
       ) values ($1, $2, $3, $4, 'installment', $5, 'pending')`,
      [ref, agreementId, inst.id, U.tundeVerified, inst.expected_amount]
    );
    const res = await processVerifiedBuySmallPayment({
      store,
      paymentReference: ref,
      verification: {
        status: "success",
        amountKobo: Math.round(inst.expected_amount * 100),
        currency: "NGN",
        transactionId: `tx_ins_${idx + 1}`,
        channel: "bank_transfer",
        gatewayResponse: "Successful",
        sanitizedPayload: { status: "success", channel: "bank_transfer" },
      },
      source: "paystack_webhook",
      notifier: testNotifier,
      now: new Date(`2026-12-${10 + idx}T12:00:00.000Z`),
    });
    if (idx < installments.length - 1) {
      assert.equal(res.outcome, "installment_recorded");
      assert.equal(res.agreement?.status, "active");
    } else {
      assert.equal(res.outcome, "completed");
      assert.equal(res.agreement?.status, "completed");
      assert.equal(res.agreement?.outstanding_balance, 0);
      assert.equal(res.agreement?.amount_paid, 450000);
      assert.ok(res.agreement?.completed_at);
    }
  }
  console.log("PASS 9: Sequential installments, retry, balance reduction & completion verified");

  // 10. Confirm audit events & notifications recorded accurately
  const { rows: events } = await db.query<{ event_type: string }>(
    `select event_type from public.buy_small_events where agreement_id = $1 order by created_at asc`,
    [agreementId]
  );
  assert.ok(events.some((e) => e.event_type === "initial_payment_verified"));
  assert.ok(events.some((e) => e.event_type === "plan_activated"));
  assert.ok(events.some((e) => e.event_type === "installment_paid"));
  assert.ok(events.some((e) => e.event_type === "plan_completed"));
  assert.ok(
    recordedNotifications.every((n) => n.email_status === "not_configured"),
    "Notification logs must honestly reflect not_configured email status when Resend is unset"
  );
  console.log("PASS 10: Audit events & notification delivery honesty verified");
  console.log("\nALL_BUY_SMALL_LIFECYCLE_TESTS_PASSED");
}

run().catch((err) => {
  console.error("BUY_SMALL_TEST_FAILED:", err);
  process.exit(1);
});
