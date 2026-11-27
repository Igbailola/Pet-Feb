# Pet-Feb Resend & Supabase Staging Setup and Controlled Test Plan

> **Scope:** Staging configuration checklist, Supabase Custom SMTP setup, and controlled synthetic-account verification tests on branch `feat/resend-email-verification`. Do not apply these settings to production or commit secrets.

---

## 1. Environment Variable Placement Matrix

Never commit `.env.local` (`.gitignore` rule `.env*`) and never place server secrets in `NEXT_PUBLIC_*` variables.

| Variable | Visibility | Where to Set | Staging / Target Expectation |
| :--- | :--- | :--- | :--- |
| `RESEND_API_KEY` | **Server only** | `.env.local` / Hosting Server Env | Active Resend API key (`re_...`) with sending permission |
| `RESEND_FROM_EMAIL` | **Server only** | `.env.local` / Hosting Server Env | Address on a **Resend-verified** domain (e.g., `noreply@mail.petfebsolar.com`) |
| `RESEND_FROM_NAME` | **Server only** | `.env.local` / Hosting Server Env | `Pet-Feb Solar` |
| `EMAIL_FROM` | **Server only** | Optional legacy fallback | Used only if `RESEND_FROM_EMAIL` is unset |
| `NEXT_PUBLIC_APP_URL` | **Public** | `.env.local` / Hosting Env | Exact staging URL with **no trailing slash** (e.g., `https://staging.petfebsolar.com`) |
| `NEXT_PUBLIC_SITE_URL` | **Public** | Legacy fallback | Set equal to `NEXT_PUBLIC_APP_URL` |
| `NEXT_PUBLIC_SUPABASE_URL` | **Public** | `.env.local` / Hosting Env | **Staging** Supabase project URL (separate from production) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | **Public** | `.env.local` / Hosting Env | Staging Supabase anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server only** | `.env.local` / Hosting Server Env | Staging Supabase service role key |
| `STAFF_SESSION_SECRET` | **Server only** | `.env.local` / Hosting Server Env | Random 32+ char HMAC secret (`openssl rand -base64 48`) |
| `PETFEB_ENABLE_DEV_EMAIL_VERIFICATION_BYPASS` | **Dev only** | **Omit / Unset** | Must **NOT** be enabled in staging or production |

Run the non-secret preflight check after updating `.env.local`:

```bash
npx tsx --env-file=.env.local scripts/check-staging-email-readiness.ts
```

---

## 2. Resend Sending Domain Verification Requirements

Before live customer or staff emails can deliver cleanly to arbitrary test inboxes:

1. In **Resend Dashboard -> Domains**, add your Pet-Feb sending domain or dedicated transactional subdomain (recommended: `mail.petfebsolar.com` or `petfebsolar.com`).
2. Publish the DNS records provided by Resend:
   - **DKIM TXT record(s)** (`resend._domainkey...`)
   - **SPF TXT / MX records** on the sending domain/subdomain
   - Recommended **DMARC TXT record** (`_dmarc...`) for inbox deliverability
3. Wait until Resend shows **Verified** (green check) for the domain.
   - *Important:* Never use an unverified domain in `RESEND_FROM_EMAIL`, and do not mistake `onboarding@resend.dev` sandbox mode (which only delivers to the Resend account owner's verified email) for domain verification.

---

## 3. Supabase Auth Custom SMTP & Template Configuration (Staging Project Only)

> **Do not change production Supabase settings or execute remote SQL without explicit approval.**

### 3.1 Custom SMTP (`Authentication -> SMTP Settings`)
- **Enable Custom SMTP:** `ON`
- **SMTP Host:** `smtp.resend.com`
- **SMTP Port:** `465` *(SSL/TLS; `587` STARTTLS if port 465 is restricted)*
- **SMTP Username:** `resend`
- **SMTP Password:** `<RESEND_API_KEY>` (matches server Resend key)
- **Sender Email:** exact `RESEND_FROM_EMAIL` (must belong to the Resend-verified domain)
- **Sender Name:** `Pet-Feb Solar`
- **Minimum interval per user:** `60` seconds

### 3.2 Providers & Security Limits (`Authentication -> Providers -> Email` & `Rate Limits`)
- **Enable Email provider:** `ON`
- **Confirm email:** `ON` (mandatory — unverified customer accounts remain locked)
- **Email OTP Expiration:** `3600` seconds (1 hour) recommended
- **Secure password change / single-use links:** Enabled
- **Email Rate Limits:** Ensure staging limit accommodates controlled testing without exhausting quota (app enforces 60s per-email cooldown and sliding-window limits).

### 3.3 URL Configuration (`Authentication -> URL Configuration`)
- **Site URL:** `https://<staging-host>` (exact staging origin matching `NEXT_PUBLIC_APP_URL`, **no trailing slash**)
- **Allowed Redirect URLs:**
  - `https://<staging-host>/auth/confirm`
  - `https://<staging-host>/auth/confirm?*`
  - `https://<staging-host>/account`
  - `https://<staging-host>/account?*`
  - `https://<staging-host>/buy-small`
  *(If testing on local dev with staging SMTP temporarily: add `http://localhost:3000/auth/confirm*` and `http://localhost:3000/account*` explicitly; remove localhost allowlist entries before production cutover.)*

*(Staff routes `/staff/activate` and `/staff/login` do NOT use Supabase customer email confirmation links; `/staff/activate` validates CSPRNG hashed invitation tokens via server action and sends invitation emails via Resend REST API, while customer signup/recovery uses `/account` and `/auth/confirm`.)*

### 3.4 Email Templates (`Authentication -> Email Templates`)
Paste the verified Go `html/template` files from this repository:
- **Confirm signup (`type=signup`):** [`supabase/templates/confirm-signup.html`](../supabase/templates/confirm-signup.html)
  - Routes confirmation button to: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=signup&next=/account`
  - Renders 6-digit OTP fallback: `{{ .Token }}`
- **Reset password (`type=recovery`):** [`supabase/templates/reset-password.html`](../supabase/templates/reset-password.html)
  - Routes recovery button to: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/account`

---

## 4. Controlled Staging Test Cases (Synthetic Test Accounts Only)

Use disposable/owned synthetic addresses (for example, `qa+cust1@yourdomain.test` and `qa+staff1@yourdomain.test`). Never test against real customer or staff accounts.

### Case A — Customer Signup & Email Verification
1. Open `/account?mode=register` and register `qa+cust1@yourdomain.test`.
2. **Expected:** Account signs out immediately, screen switches to **Verify your email address** with a 60s resend countdown, and attempting sign-in before verifying fails cleanly and keeps `/buy-small` locked.
3. Check inbox for **Confirm Your Email Address** from `Pet-Feb Solar <RESEND_FROM_EMAIL>`.
4. Click **Verify Email Address** (`/auth/confirm?token_hash=...&type=signup&next=/account`).
5. **Expected:** Redirects to `/account?verified=1`, shows active customer dashboard, and **Buy Small KYC status stays `Not Started`** (financing remains gated).
6. Attempt visiting an already-used link again -> redirects safely to `/account?mode=signin&notice=already_verified` or `invalid_or_expired_link` without error; verify open redirects (`?next=//evil.example`) resolve to `/account`.

### Case B — Customer Verification Resend
1. Register `qa+cust2@yourdomain.test`, wait for the 60s countdown (or observe disabled button while cooling down).
2. Click **Resend verification link & code**.
3. **Expected:** Server returns neutral non-enumerating success banner and restarts 60s timer; a fresh email arrives and confirms the account.
4. Enter a non-existent email (`nobody+qa@yourdomain.test`) and already-verified `qa+cust1@yourdomain.test` on `/account?mode=verify` and resend.
5. **Expected:** Both return the exact same neutral message (`"If an unverified customer account exists..."`), confirming zero email enumeration.

### Case C — Customer Password Recovery
1. On `/account`, click **Forgot password?** and submit `qa+cust1@yourdomain.test`.
2. **Expected:** Neutral confirmation banner appears; **Reset Your Customer Password** email arrives via Resend SMTP.
3. Click the recovery link (`/auth/confirm?token_hash=...&type=recovery&next=/account`).
4. **Expected:** Lands on `/account?mode=reset_password` (**Create a new password** form, not bypassed into dashboard). Set a new 8+ char password -> saves, signs into customer dashboard cleanly, and old password stops working.
5. Verify a staff account attempting customer recovery / confirm callback is signed out and redirected to `/staff/login?reason=staff_portal_required`.

### Case D — Staff Invitation & Activation
1. Sign in at `/staff/login` as an authorized staging **Super Admin**.
2. Open **Admin -> Team & Permissions -> Staff Directory -> Invite Staff Member** (`qa+staff1@yourdomain.test`, single non-Super-Admin role such as `Verification Reviewer`).
3. **Expected:** Invitation email arrives from `Pet-Feb Solar` with role, department, CTA button, visible fallback link, and expiry timestamp; `activity_logs` records `"invited staff member"` (without raw token).
4. Open `/staff/activate?token=...`, confirm email ownership, and set a 10+ char staff password.
5. **Expected:** Staff activation succeeds (no trigger-order collision), old token cannot be reused, signing in at `/staff/login` grants strictly the assigned permissions, and attempting to invite `qa+cust1@yourdomain.test` is rejected (`"This email already belongs to a customer account..."`).

### Case E — Staff Invitation Resend & Expired Reissue
1. Invite `qa+staff2@yourdomain.test`, copy the initial activation URL (`Link #1`), then click **Resend** in **Team & Permissions -> Invitations**.
2. **Expected:** Resend button enforces 60s cooldown on immediate repeat; fresh email arrives (`Updated Link`), **Link #1 immediately returns invalid/used**, `Link #2` activates cleanly, and `activity_logs` records `"resent staff invitation"`.
3. For an expired invitation (expire via aging or test fixture window), switch Invitations filter to `Expired` and click **Reissue**.
4. **Expected:** Status returns to `Pending`, fresh expiry and token hash are saved, email arrives, `"reissued expired staff invitation"` is logged, and `accepted`/`revoked` rows show no Resend/Reissue controls.

### Case F — Failed Email Delivery & Recovery
1. Temporarily set a broken `RESEND_API_KEY` (or blocked sender domain) on an isolated local test run.
2. Attempt a **Resend** on an existing `pending` invite -> **Expected:** Error banner explains delivery failed, original `token_hash` & expiry are **restored cleanly** (Link #1 still works after restoring good Resend credentials!), cooldown resets for immediate retry, and `activity_logs` writes `outcome: "failed"` without leaking the key or token.
3. Attempt a brand-new `Invite Staff Member` while Resend fails -> **Expected:** Action returns an error (no fake success) and removes the unsent invitation record cleanly.
