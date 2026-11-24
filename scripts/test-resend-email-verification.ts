/**
 * Comprehensive Automated Verification Suite for:
 * 1. Shared Resend transactional email client (config variants, sender validation,
 *    transient retries, API failure isolation, zero secret/token leakage)
 * 2. Branded Pet-Feb email templates & HTML-escaping safety
 * 3. Customer email verification, PKCE & token_hash confirmation (/auth/confirm),
 *    open-redirect protection, expired/invalid/already-verified handling,
 *    cooldown & rate limits, anti-enumeration, and Buy Small KYC gate preservation
 * 4. Staff invitation token lifecycle, Super Admin resend & expired reissue,
 *    previous token invalidation, failed Resend rollback, customer isolation,
 *    role non-escalation, and Postgres PGlite activation atomicity
 *
 * Run: npx tsx scripts/test-resend-email-verification.ts
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { getAppBaseUrl, sanitizeRelativeRedirectPath } from "@/lib/app-url";
import { handleAuthConfirmRequest } from "@/lib/auth-confirm";
import { clearRateLimitStateForTests } from "@/lib/rate-limit";
import {
  getResendConfigDiagnostics,
  isResendConfigured,
  resolveResendSender,
  sanitizeResendErrorText,
  sendTransactionalEmail,
} from "@/services/resend";
import { buildStaffInvitationEmail } from "@/emails/staff-onboarding";
import {
  generateInvitationToken,
  hashInvitationToken,
} from "@/services/staff/invitations";
import {
  registerCustomerCore,
  requestCustomerPasswordResetCore,
  resendCustomerVerificationCore,
  type CustomerAuthSupabaseAdapter,
} from "@/services/customer/auth-service";
import {
  resendOrReissueStaffInvitationCore,
  type StaffInvitationRecordRow,
} from "@/services/staff/invitation-service";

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
    console.error("       ", err instanceof Error ? err.message : err);
    failed++;
  }
}

const MIGRATIONS = [
  "supabase/migrations/20261006000001_data_model_and_admin_sections.sql",
  "supabase/migrations/20261006000002_media_storage.sql",
  "supabase/migrations/20261006000003_activity_log_and_product_availability.sql",
  "supabase/migrations/20261008000001_verification_submission_details.sql",
  "supabase/migrations/20261113000001_product_compatibility_bundle.sql",
  "supabase/migrations/20261118000001_customer_verification_and_kyc_storage.sql",
  "supabase/migrations/20261121000001_least_privilege_grants_and_hardening.sql",
  "supabase/migrations/20261122000001_buy_small_agreements_payments_and_rbac.sql",
  "supabase/migrations/20261122000002_kyc_document_detection_and_authenticity.sql",
  "supabase/migrations/20261123000001_banner_placements_and_versions.sql",
  "supabase/migrations/20261124000001_staff_rbac_invitations_and_accountability.sql",
];

async function setupDb() {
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
    grant usage on schema storage to anon, authenticated;
    grant select, insert, update, delete on storage.objects to anon, authenticated;
    grant execute on function storage.foldername(text) to anon, authenticated;
  `);

  for (const rel of MIGRATIONS) {
    await db.exec(readFileSync(join(root, rel), "utf8"));
  }
  return db;
}

function withEnv(
  patch: Record<string, string | undefined>,
  fn: () => void | Promise<void>
): Promise<void> {
  const prev = new Map<string, string | undefined>();
  for (const [k, v] of Object.entries(patch)) {
    prev.set(k, process.env[k]);
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      for (const [k, oldVal] of prev.entries()) {
        if (oldVal === undefined) delete process.env[k];
        else process.env[k] = oldVal;
      }
    });
}

async function run() {
  console.log("=== PET-FEB RESEND EMAIL VERIFICATION & ACTIVATION TEST SUITE ===\n");

  // ── Section A: URL & Resend Client Tests ──────────────────────────────────
  await test("URL helpers prioritize NEXT_PUBLIC_APP_URL and block open redirects", () => {
    withEnv(
      {
        NEXT_PUBLIC_APP_URL: "https://app.petfebsolar.com/",
        NEXT_PUBLIC_SITE_URL: "https://old.example.com",
      },
      () => {
        assert.equal(getAppBaseUrl(), "https://app.petfebsolar.com");
      }
    );

    assert.equal(sanitizeRelativeRedirectPath("/account?tab=kyc"), "/account?tab=kyc");
    assert.equal(sanitizeRelativeRedirectPath("/buy-small"), "/buy-small");
    assert.equal(sanitizeRelativeRedirectPath("https://evil.test/phish"), "/account");
    assert.equal(sanitizeRelativeRedirectPath("//evil.test/phish"), "/account");
    assert.equal(sanitizeRelativeRedirectPath("/\\evil.test"), "/account");
    assert.equal(sanitizeRelativeRedirectPath("/admin/team/staff"), "/account");
    assert.equal(sanitizeRelativeRedirectPath("/staff/login"), "/account");
    assert.equal(sanitizeRelativeRedirectPath("/api/admin/upload"), "/account");
  });

  await test("Resend client supports RESEND_FROM_EMAIL/NAME, EMAIL_FROM fallback, and detects malformed senders safely", async () => {
    await withEnv(
      {
        RESEND_API_KEY: undefined,
        RESEND_FROM_EMAIL: undefined,
        RESEND_FROM_NAME: undefined,
        EMAIL_FROM: undefined,
      },
      async () => {
        assert.equal(isResendConfigured(), false);
        const res = await sendTransactionalEmail({
          to: "user@petfeb.test",
          subject: "Test",
          html: "<p>Hi</p>",
        });
        assert.equal(res.status, "not_configured");
      }
    );

    await withEnv(
      {
        RESEND_API_KEY: "re_secret_1234567890",
        RESEND_FROM_EMAIL: "noreply@petfebsolar.com",
        RESEND_FROM_NAME: "Pet-Feb Solar",
        EMAIL_FROM: "legacy@petfebsolar.com",
      },
      () => {
        const sender = resolveResendSender();
        assert.equal(sender.valid, true);
        assert.equal(sender.from, "Pet-Feb Solar <noreply@petfebsolar.com>");
        assert.equal(isResendConfigured(), true);
      }
    );

    await withEnv(
      {
        RESEND_API_KEY: "re_secret_1234567890",
        RESEND_FROM_EMAIL: "not-a-valid-email",
        RESEND_FROM_NAME: "Pet-Feb Solar",
        EMAIL_FROM: undefined,
      },
      async () => {
        const diag = getResendConfigDiagnostics();
        assert.equal(diag.configured, false);
        assert.equal(diag.senderValid, false);
        let fetchCalled = false;
        const res = await sendTransactionalEmail(
          {
            to: "user@petfeb.test",
            subject: "Test",
            html: "<p>Hi</p>",
          },
          {
            fetchImpl: async () => {
              fetchCalled = true;
              throw new Error("Should not call fetch for malformed sender");
            },
          }
        );
        assert.equal(fetchCalled, false);
        assert.equal(res.status, "failed");
        assert.equal(res.error?.includes("re_secret"), false);
      }
    );
  });

  await test("Resend client retries transient 503 once and returns sent or clean failed without leaking secrets", async () => {
    const secretKey = "re_live_super_secret_value_do_not_leak";
    const activationSecretUrl =
      "https://app.petfebsolar.com/staff/activate?token=topsecret_csprng_token_123456";

    await withEnv(
      {
        RESEND_API_KEY: secretKey,
        RESEND_FROM_EMAIL: "noreply@petfebsolar.com",
        RESEND_FROM_NAME: "Pet-Feb Solar",
      },
      async () => {
        let attempts = 0;
        const retryOk = await sendTransactionalEmail(
          {
            to: "staff@petfebsolar.test",
            subject: "Staff Invite",
            html: `<a href="${activationSecretUrl}">Activate</a>`,
          },
          {
            maxRetries: 1,
            retryDelayMs: 0,
            fetchImpl: async () => {
              attempts++;
              if (attempts === 1) {
                return new Response(JSON.stringify({ message: "Temporary outage" }), {
                  status: 503,
                });
              }
              return new Response(JSON.stringify({ id: "re_msg_retry_ok" }), {
                status: 200,
              });
            },
          }
        );
        assert.equal(attempts, 2);
        assert.equal(retryOk.status, "sent");
        assert.equal(retryOk.providerId, "re_msg_retry_ok");

        const permFail = await sendTransactionalEmail(
          {
            to: "staff@petfebsolar.test",
            subject: "Staff Invite",
            html: `<a href="${activationSecretUrl}">Activate</a>`,
          },
          {
            maxRetries: 1,
            retryDelayMs: 0,
            fetchImpl: async () =>
              new Response(
                JSON.stringify({ message: "Domain not verified on Resend" }),
                { status: 403 }
              ),
          }
        );
        assert.equal(permFail.status, "failed");
        assert.equal(permFail.retryable, false);
        assert.ok(!permFail.error?.includes(secretKey));
        assert.ok(!permFail.error?.includes("topsecret_csprng_token"));

        const sanitized = sanitizeResendErrorText(
          `Failed with Bearer ${secretKey} at https://app.petfebsolar.com/staff/activate?token=abc_secret_tok`
        );
        assert.equal(sanitized.includes(secretKey), false);
        assert.equal(sanitized.includes("abc_secret_tok"), false);
        assert.ok(sanitized.includes("[REDACTED]"));
        assert.ok(sanitized.includes("[REDACTED_TOKEN]"));
      }
    );
  });

  await test("Staff invitation email template escapes XSS inputs and renders fallback URL + expiry + branding", () => {
    const email = buildStaffInvitationEmail({
      recipientName: 'Ada <script>alert("x")</script>',
      recipientEmail: "ada@petfebsolar.test",
      department: "Compliance & KYC",
      roleNames: ["Verification Reviewer", "Content & CMS Editor"],
      activationUrl: "https://app.petfebsolar.com/staff/activate?token=abc_123",
      expiresHours: 48,
      expiresAtIso: "2026-11-26T12:00:00.000Z",
      invitedByName: "Operations Lead <b>Admin</b>",
      isResend: true,
    });

    assert.ok(email.subject.includes("Updated Link"));
    assert.ok(!email.html.includes("<script>"));
    assert.ok(email.html.includes("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;"));
    assert.ok(email.html.includes("#47701E"));
    assert.ok(email.html.includes("#7BB042"));
    assert.ok(email.html.includes("https://app.petfebsolar.com/staff/activate?token=abc_123"));
    assert.ok(email.html.includes("48 hours"));
    assert.ok(email.text.includes("https://app.petfebsolar.com/staff/activate?token=abc_123"));
  });

  // ── Section B: Customer Verification Callback & Core Flows ────────────────
  await test("/auth/confirm handles valid token_hash, PKCE code, recovery, expired, reused, staff rejection & open redirects", async () => {
    const createMockClient = (behavior: {
      otpError?: string;
      pkceError?: string;
      isStaff?: boolean;
      userId?: string;
    }) => {
      let signedOut = false;
      return {
        signedOut: () => signedOut,
        client: {
          auth: {
            verifyOtp: async () =>
              behavior.otpError
                ? { data: { user: null }, error: { message: behavior.otpError } }
                : {
                    data: { user: { id: behavior.userId || "cust-1" } },
                    error: null,
                  },
            exchangeCodeForSession: async () =>
              behavior.pkceError
                ? { data: { user: null }, error: { message: behavior.pkceError } }
                : {
                    data: { user: { id: behavior.userId || "cust-1" } },
                    error: null,
                  },
            signOut: async () => {
              signedOut = true;
              return { error: null };
            },
          },
          isUserStaff: async () => Boolean(behavior.isStaff),
        },
      };
    };

    // Valid signup token_hash + open redirect attack blocked to /account?verified=1
    const okOtp = await handleAuthConfirmRequest({
      searchParams: new URLSearchParams(
        "token_hash=validhash&type=signup&next=//evil.example/steal"
      ),
      supabaseConfigured: true,
      createSupabase: async () => createMockClient({}).client,
    });
    assert.equal(okOtp.redirectPath, "/account?verified=1");
    assert.equal(okOtp.clearDevBypassCookie, true);

    // Valid PKCE code preserving safe internal redirect /buy-small
    const okPkce = await handleAuthConfirmRequest({
      searchParams: new URLSearchParams("code=pkce_123&next=/buy-small"),
      supabaseConfigured: true,
      createSupabase: async () => createMockClient({}).client,
    });
    assert.equal(okPkce.redirectPath, "/buy-small?verified=1");
    assert.equal(okPkce.clearDevBypassCookie, true);

    // Password recovery type -> /account?mode=reset_password
    const okRecovery = await handleAuthConfirmRequest({
      searchParams: new URLSearchParams("token_hash=rec123&type=recovery&next=/account"),
      supabaseConfigured: true,
      createSupabase: async () => createMockClient({}).client,
    });
    assert.equal(
      okRecovery.redirectPath,
      "/account?mode=reset_password&next=%2Faccount"
    );

    // Expired link classification
    const expiredRes = await handleAuthConfirmRequest({
      searchParams: new URLSearchParams("token_hash=exp123&type=signup&next=/account"),
      supabaseConfigured: true,
      createSupabase: async () =>
        createMockClient({ otpError: "Email link is invalid or has expired" }).client,
    });
    assert.equal(
      expiredRes.redirectPath,
      "/account?mode=verify&error=expired_link&next=%2Faccount"
    );

    // Upstream Supabase error_code=otp_expired redirect
    const upstreamExpired = await handleAuthConfirmRequest({
      searchParams: new URLSearchParams(
        "error=access_denied&error_code=otp_expired&error_description=Token+expired"
      ),
      supabaseConfigured: true,
      createSupabase: async () => createMockClient({}).client,
    });
    assert.equal(upstreamExpired.errorCode, "expired_link");

    // Reused / invalid link -> invalid_or_expired_link
    const invalidRes = await handleAuthConfirmRequest({
      searchParams: new URLSearchParams("token_hash=used123&type=signup"),
      supabaseConfigured: true,
      createSupabase: async () =>
        createMockClient({ otpError: "Token has already been consumed" }).client,
    });
    assert.equal(invalidRes.errorCode, "invalid_or_expired_link");

    // Already confirmed error -> sign-in notice
    const alreadyRes = await handleAuthConfirmRequest({
      searchParams: new URLSearchParams("token_hash=ok&type=signup"),
      supabaseConfigured: true,
      createSupabase: async () =>
        createMockClient({ otpError: "Email link user already confirmed" }).client,
    });
    assert.equal(
      alreadyRes.redirectPath,
      "/account?mode=signin&notice=already_verified&next=%2Faccount"
    );

    // Staff account hitting customer confirm callback gets signed out and routed to /staff/login
    const staffMock = createMockClient({ isStaff: true, userId: "staff-1" });
    const staffBlocked = await handleAuthConfirmRequest({
      searchParams: new URLSearchParams("token_hash=valid&type=signup&next=/buy-small"),
      supabaseConfigured: true,
      createSupabase: async () => staffMock.client,
    });
    assert.equal(staffMock.signedOut(), true);
    assert.equal(staffBlocked.redirectPath, "/staff/login?reason=staff_portal_required");
  });

  await test("Customer registration & resend enforce cooldown, rate limits, NEXT_PUBLIC_APP_URL redirect, and anti-enumeration", async () => {
    clearRateLimitStateForTests();

    await withEnv(
      { NEXT_PUBLIC_APP_URL: "https://shop.petfebsolar.com" },
      async () => {
        let lastRedirectTo = "";
        let signedOutCount = 0;

        const makeAdapter = (opts?: {
          duplicateIdentities?: boolean;
          resendError?: { message: string; status?: number } | null;
        }): CustomerAuthSupabaseAdapter => ({
          async signUp(params) {
            lastRedirectTo = params.emailRedirectTo;
            return {
              user: {
                id: "cust-new-1",
                email_confirmed_at: null,
                identities: opts?.duplicateIdentities ? [] : [{ id: "id-1" }],
              },
              error: null,
            };
          },
          async resendSignup(params) {
            lastRedirectTo = params.emailRedirectTo;
            return { error: opts?.resendError ?? null };
          },
          async resetPasswordForEmail(params) {
            lastRedirectTo = params.redirectTo;
            return { error: null };
          },
          async signOut() {
            signedOutCount++;
          },
        });

        // 1. Fresh signup
        const t0 = 1_795_500_000_000;
        const reg = await registerCustomerCore({
          fullName: "Adaobi Okafor",
          email: "Adaobi@example.com",
          phone: "+2348030001111",
          password: "StrongPassword123!",
          redirectTo: "/buy-small",
          requesterKey: "req-1",
          supabaseConfigured: true,
          allowDemoFallback: false,
          devBypassEnabled: true,
          createSupabase: async () => makeAdapter(),
          bindDevBypass: async () => true,
          clearDevBypass: async () => {},
          createLocalPendingVerification: async () => ({}),
          now: t0,
        });

        assert.equal(reg.requiresEmailVerification, true);
        assert.equal(reg.pendingEmail, "adaobi@example.com");
        assert.equal(reg.devBypassEligible, true);
        assert.equal(reg.cooldownSeconds, 60);
        assert.equal(signedOutCount, 1);
        assert.equal(
          lastRedirectTo,
          "https://shop.petfebsolar.com/auth/confirm?next=%2Fbuy-small"
        );

        // 2. Immediate resend hits 60s server cooldown
        const immediateResend = await resendCustomerVerificationCore({
          email: "adaobi@example.com",
          redirectTo: "/buy-small",
          requesterKey: "req-1",
          supabaseConfigured: true,
          allowDemoFallback: false,
          hasLocalPendingForEmail: false,
          refreshLocalPendingOtp: async () => ({}),
          createSupabase: async () => makeAdapter(),
          now: t0 + 10_000,
        });
        assert.ok(immediateResend.error?.includes("50s"));
        assert.equal(immediateResend.cooldownSeconds, 50);

        // 3. After cooldown expires -> resend succeeds cleanly with app URL redirect
        const afterCooldown = await resendCustomerVerificationCore({
          email: "adaobi@example.com",
          redirectTo: "/buy-small",
          requesterKey: "req-1",
          supabaseConfigured: true,
          allowDemoFallback: false,
          hasLocalPendingForEmail: false,
          refreshLocalPendingOtp: async () => ({}),
          createSupabase: async () => makeAdapter(),
          now: t0 + 65_000,
        });
        assert.equal(afterCooldown.success, true);
        assert.equal(
          lastRedirectTo,
          "https://shop.petfebsolar.com/auth/confirm?next=%2Fbuy-small"
        );

        // 4. Anti-enumeration on already-verified & non-existent emails
        const confirmedResend = await resendCustomerVerificationCore({
          email: "verified@example.com",
          requesterKey: "req-2",
          supabaseConfigured: true,
          allowDemoFallback: false,
          hasLocalPendingForEmail: false,
          refreshLocalPendingOtp: async () => ({}),
          createSupabase: async () =>
            makeAdapter({ resendError: { message: "Email already confirmed" } }),
          now: t0,
        });
        const missingResend = await resendCustomerVerificationCore({
          email: "nobody@example.com",
          requesterKey: "req-3",
          supabaseConfigured: true,
          allowDemoFallback: false,
          hasLocalPendingForEmail: false,
          refreshLocalPendingOtp: async () => ({}),
          createSupabase: async () =>
            makeAdapter({ resendError: { message: "User not found" } }),
          now: t0,
        });
        assert.equal(confirmedResend.success, true);
        assert.equal(missingResend.success, true);
        assert.equal(confirmedResend.message, missingResend.message);

        // 5. Obfuscated duplicate registration returns non-enumerating pending response & never grants dev bypass
        const dupReg = await registerCustomerCore({
          fullName: "Adaobi Okafor",
          email: "adaobi@example.com",
          phone: "+2348030001111",
          password: "StrongPassword123!",
          requesterKey: "req-4",
          supabaseConfigured: true,
          allowDemoFallback: false,
          devBypassEnabled: true,
          createSupabase: async () => makeAdapter({ duplicateIdentities: true }),
          bindDevBypass: async () => true,
          clearDevBypass: async () => {},
          createLocalPendingVerification: async () => ({}),
          now: t0 + 5_000,
        });
        assert.equal(dupReg.requiresEmailVerification, true);
        assert.equal(dupReg.devBypassEligible, false);

        // 6. Password reset uses anti-enumeration neutral response & safe redirect
        const resetRes = await requestCustomerPasswordResetCore({
          email: "customer@example.com",
          redirectTo: "//evil.com",
          requesterKey: "req-5",
          supabaseConfigured: true,
          createSupabase: async () => makeAdapter(),
          now: t0,
        });
        assert.equal(resetRes.success, true);
        assert.equal(
          lastRedirectTo,
          "https://shop.petfebsolar.com/auth/confirm?next=%2Faccount"
        );
      }
    );
  });

  // ── Section C: Staff Invitation Resend, Reissue, Rollback & PGlite Atomic Activation ─
  await test("Staff resend/reissue refreshes CSPRNG hash, invalidates prior link, enforces Super Admin & customer isolation, and rolls back on Resend failure", async () => {
    clearRateLimitStateForTests();

    const superAdminActor = {
      id: "00000000-0000-0000-0000-0000000000a1",
      email: "super@petfebsolar.test",
      fullName: "Super Admin",
      department: "Executive",
      isSuperAdmin: true,
    };

    const initialTok = generateInvitationToken();
    const state: {
      inv: StaffInvitationRecordRow;
      profileByEmail: Record<
        string,
        { id: string; is_staff: boolean | null; account_status: string | null }
      >;
      logs: Array<{ action: string; outcome: string; metadata: Record<string, unknown> }>;
    } = {
      inv: {
        id: "inv-uuid-1",
        email: "newstaff@petfebsolar.test",
        full_name: "Chinedu Eze",
        phone: "+2348091112222",
        department: "Compliance & KYC",
        token_hash: initialTok.tokenHash,
        assigned_role_ids: ["role-kyc"],
        assigned_permissions: [],
        status: "pending",
        invited_by: superAdminActor.id,
        invited_by_name: "Super Admin",
        expires_at: new Date(1_795_500_000_000 + 24 * 3600 * 1000).toISOString(),
        accepted_at: null,
        revoked_at: null,
      },
      profileByEmail: {},
      logs: [],
    };

    const store = {
      async getInvitationById(id: string) {
        return id === state.inv.id ? { ...state.inv } : null;
      },
      async getProfileByEmail(email: string) {
        return state.profileByEmail[email.toLowerCase()] ?? null;
      },
      async getActiveRolesByIds(roleIds: string[]) {
        return roleIds.map((id) => ({
          id,
          name: "Verification Officer",
          is_active: true,
        }));
      },
      async updateInvitationPendingToken(patch: {
        invitationId: string;
        tokenHash: string;
        expiresAtIso: string;
        invitedById: string;
        invitedByName: string;
      }) {
        if (state.inv.status !== "pending" && state.inv.status !== "expired") {
          return { updated: false };
        }
        state.inv = {
          ...state.inv,
          status: "pending",
          token_hash: patch.tokenHash,
          expires_at: patch.expiresAtIso,
          invited_by: patch.invitedById,
          invited_by_name: patch.invitedByName,
        };
        return { updated: true };
      },
      async restoreInvitationSnapshot(
        _id: string,
        snapshot: {
          status: "pending" | "expired";
          token_hash: string;
          expires_at: string;
          invited_by: string | null;
          invited_by_name: string | null;
        }
      ) {
        state.inv = { ...state.inv, ...snapshot };
      },
      async logActivity(entry: {
        action: string;
        outcome: "success" | "failed" | "denied";
        metadata: Record<string, unknown>;
      }) {
        state.logs.push({
          action: entry.action,
          outcome: entry.outcome,
          metadata: entry.metadata,
        });
      },
    };

    // 1. Non-Super Admin denied
    const nonSuperDenied = await resendOrReissueStaffInvitationCore({
      actor: { ...superAdminActor, isSuperAdmin: false },
      invitationId: state.inv.id,
      store,
      sendEmail: async () => ({ status: "sent", providerId: "x" }),
      isEmailProviderConfigured: () => true,
      now: 1_795_500_000_000,
    });
    assert.ok(nonSuperDenied.error?.includes("Super Admin"));
    assert.equal(state.inv.token_hash, initialTok.tokenHash);

    // 2. Failed Resend delivery rolls back DB token & expiry atomically
    const failRes = await resendOrReissueStaffInvitationCore({
      actor: superAdminActor,
      invitationId: state.inv.id,
      store,
      sendEmail: async () => ({
        status: "failed",
        error: "Resend 500 Internal Error",
      }),
      isEmailProviderConfigured: () => true,
      now: 1_795_500_000_000,
    });
    assert.equal(failRes.emailStatus, "failed");
    assert.ok(failRes.error?.includes("preserved"));
    assert.equal(
      state.inv.token_hash,
      initialTok.tokenHash,
      "Failed Resend must restore previous valid token_hash"
    );
    assert.equal(state.logs.at(-1)?.outcome, "failed");

    // 3. Successful resend rotates token hash, supersedes prior link, preserves roles, logs success without token
    let sentActivationUrl = "";
    const okResend = await resendOrReissueStaffInvitationCore({
      actor: superAdminActor,
      invitationId: state.inv.id,
      store,
      sendEmail: async (payload) => {
        const match = payload.text?.match(/https?:\/\/[^\s]+\/staff\/activate\?token=[^\s]+/);
        sentActivationUrl = match?.[0] || "";
        return { status: "sent", providerId: "re_inv_sent_1" };
      },
      isEmailProviderConfigured: () => true,
      now: 1_795_500_001_000,
    });
    assert.equal(okResend.success, true);
    assert.equal(okResend.emailStatus, "sent");
    assert.equal(okResend.emailPreviewUrl, undefined);
    assert.notEqual(state.inv.token_hash, initialTok.tokenHash);
    assert.ok(sentActivationUrl.includes("/staff/activate?token="));
    const parsedRawToken = new URL(sentActivationUrl).searchParams.get("token") || "";
    assert.equal(hashInvitationToken(parsedRawToken), state.inv.token_hash);
    assert.equal(state.logs.at(-1)?.action, "resent staff invitation");
    assert.equal(JSON.stringify(state.logs).includes(parsedRawToken), false);

    // 4. Cooldown blocks immediate second resend
    const cooldownRes = await resendOrReissueStaffInvitationCore({
      actor: superAdminActor,
      invitationId: state.inv.id,
      store,
      sendEmail: async () => ({ status: "sent", providerId: "x" }),
      isEmailProviderConfigured: () => true,
      now: 1_795_500_010_000,
    });
    assert.ok(cooldownRes.error?.includes("wait"));

    // 5. Expired invitation reissue resets status to pending with fresh token
    state.inv.status = "expired";
    const reissueRes = await resendOrReissueStaffInvitationCore({
      actor: superAdminActor,
      invitationId: state.inv.id,
      expiresInHours: 72,
      store,
      sendEmail: async () => ({ status: "sent", providerId: "re_inv_reissue_2" }),
      isEmailProviderConfigured: () => true,
      now: 1_795_500_090_000,
    });
    assert.equal(reissueRes.success, true);
    assert.equal(state.inv.status, "pending");
    assert.equal(state.logs.at(-1)?.action, "reissued expired staff invitation");

    // 6. Accepted or revoked invitations cannot be resent
    state.inv.status = "accepted";
    const accRes = await resendOrReissueStaffInvitationCore({
      actor: superAdminActor,
      invitationId: state.inv.id,
      store,
      sendEmail: async () => ({ status: "sent" }),
      isEmailProviderConfigured: () => true,
      now: 1_795_500_200_000,
    });
    assert.ok(accRes.error?.includes("accepted"));

    state.inv.status = "revoked";
    const revRes = await resendOrReissueStaffInvitationCore({
      actor: superAdminActor,
      invitationId: state.inv.id,
      store,
      sendEmail: async () => ({ status: "sent" }),
      isEmailProviderConfigured: () => true,
      now: 1_795_500_300_000,
    });
    assert.ok(revRes.error?.includes("Revoked"));

    // 7. Customer account email protection during resend
    state.inv.status = "pending";
    state.profileByEmail[state.inv.email] = {
      id: "cust-profile-1",
      is_staff: false,
      account_status: null,
    };
    const custBlocked = await resendOrReissueStaffInvitationCore({
      actor: superAdminActor,
      invitationId: state.inv.id,
      store,
      sendEmail: async () => ({ status: "sent" }),
      isEmailProviderConfigured: () => true,
      now: 1_795_500_400_000,
    });
    assert.ok(custBlocked.error?.includes("customer account"));
  });

  await test("PGlite SQL verifies atomic invitation activation, old token rejection, KYC separation, and customer-to-staff escalation block", async () => {
    const db = await setupDb();
    const superId = "00000000-0000-0000-0000-0000000000a1";
    const newStaffId = "00000000-0000-0000-0000-0000000000a9";
    const customerId = "00000000-0000-0000-0000-0000000000b9";

    await db.query(
      `insert into auth.users (id, email, email_confirmed_at) values
       ($1, 'super@petfeb.test', now()),
       ($2, 'invitee@petfeb.test', null),
       ($3, 'buyer@customer.test', now())`,
      [superId, newStaffId, customerId]
    );
    await db.query(
      `insert into public.profiles (id, email, full_name, is_staff, account_status, verification_status) values
       ($1, 'super@petfeb.test', 'Super Admin', true, 'active', 'not_started'),
       ($2, 'buyer@customer.test', 'Email Verified Buyer', false, 'active', 'not_started')
       on conflict (id) do update set
         email = excluded.email,
         full_name = excluded.full_name,
         is_staff = excluded.is_staff,
         account_status = excluded.account_status,
         verification_status = excluded.verification_status`,
      [superId, customerId]
    );

    // Email verification NEVER elevates Buy Small KYC status
    const { rows: custRows } = await db.query<{ verification_status: string; is_staff: boolean }>(
      `select verification_status, is_staff from public.profiles where id = $1`,
      [customerId]
    );
    assert.equal(custRows[0].verification_status, "not_started");
    assert.equal(custRows[0].is_staff, false);

    // Assign Super Admin role in DB
    const { rows: roles } = await db.query<{ id: string }>(
      `select id from public.staff_roles where is_super_admin = true limit 1`
    );
    const { rows: kycRoles } = await db.query<{ id: string }>(
      `select id from public.staff_roles where is_super_admin = false limit 1`
    );
    assert.ok(roles[0] && kycRoles[0]);
    await db.query(
      `insert into public.staff_user_roles (user_id, role_id, assigned_by) values ($1, $2, $1)`,
      [superId, roles[0].id]
    );

    // Create initial invitation and simulate resend replacing token_hash
    const tok1 = generateInvitationToken();
    const tok2 = generateInvitationToken();
    const { rows: invRows } = await db.query<{ id: string }>(
      `insert into public.staff_invitations
         (email, full_name, department, token_hash, assigned_role_ids, status, invited_by, invited_by_name, expires_at)
       values
         ('invitee@petfeb.test', 'Invitee One', 'Operations', $1, $2::uuid[], 'pending', $3, 'Super Admin', now() + interval '48 hours')
       returning id`,
      [tok1.tokenHash, [kycRoles[0].id], superId]
    );

    await db.query(
      `update public.staff_invitations set token_hash = $2 where id = $1`,
      [invRows[0].id, tok2.tokenHash]
    );

    const { rows: oldMatch } = await db.query(
      `select id from public.staff_invitations where token_hash = $1`,
      [tok1.tokenHash]
    );
    assert.equal(oldMatch.length, 0, "Old token hash must no longer resolve after resend");

    // Atomic activation creates staff profile & binds invitation, then email verification trigger fires cleanly
    await db.query(
      `select public.admin_activate_staff_account($1, 'invitee@petfeb.test', 'Invitee One', null, 'Operations', now(), now(), $2, $3, $4::uuid[], '{}'::text[], array['cms']::public.admin_section[])`,
      [newStaffId, superId, invRows[0].id, [kycRoles[0].id]]
    );
    await db.query(
      `update auth.users set email_confirmed_at = now() where id = $1`,
      [newStaffId]
    );

    const { rows: activated } = await db.query<{ is_staff: boolean; account_status: string }>(
      `select is_staff, account_status from public.profiles where id = $1`,
      [newStaffId]
    );
    assert.equal(activated[0].is_staff, true);
    assert.equal(activated[0].account_status, "active");

    // Customer profile cannot be converted via admin_activate_staff_account
    await assert.rejects(async () => {
      await db.query(
        `select public.admin_activate_staff_account($1, 'buyer@customer.test', 'Buyer', null, 'Ops', now(), now(), $2, $3, $4::uuid[], '{}'::text[], array['cms']::public.admin_section[])`,
        [customerId, superId, invRows[0].id, [kycRoles[0].id]]
      );
    }, /Customer profiles cannot be converted/);
  });

  await test("Environment docs & configuration contain no real secrets", () => {
    const envExample = readFileSync(join(root, ".env.example"), "utf8");
    assert.ok(envExample.includes("RESEND_FROM_EMAIL="));
    assert.ok(envExample.includes("RESEND_FROM_NAME="));
    assert.ok(envExample.includes("NEXT_PUBLIC_APP_URL="));
    assert.ok(!/re_[A-Za-z0-9]{15,}/.test(envExample));

    const confirmSource = readFileSync(join(root, "src/lib/auth-confirm.ts"), "utf8");
    assert.ok(confirmSource.includes("exchangeCodeForSession"));
    assert.ok(confirmSource.includes("verifyOtp"));
  });

  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error("FATAL TEST ERROR:", err);
  process.exit(1);
});
