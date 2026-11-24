/**
 * Read-only, zero-secret staging readiness diagnostic for Resend + Supabase Auth verification.
 * Never prints API keys, JWTs, service secrets, passwords, or personal email local-parts.
 *
 * Run: npx tsx --env-file=.env.local scripts/check-staging-email-readiness.ts
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { execSync } from "node:child_process";
import { getAppBaseUrl } from "@/lib/app-url";
import {
  extractEmailAddress,
  getResendConfigDiagnostics,
  resolveResendSender,
} from "@/services/resend";

function safeEmailDomainOnly(rawSender: string | null): string | null {
  if (!rawSender) return null;
  const addr = extractEmailAddress(rawSender);
  const at = addr.indexOf("@");
  return at > 0 ? addr.slice(at + 1).toLowerCase() : null;
}

function checkItem(label: string, ok: boolean, detail: string) {
  const badge = ok ? "READY  " : "BLOCKED";
  console.log(`  [${badge}] ${label}: ${detail}`);
}

function main() {
  console.log("=== PET-FEB STAGING EMAIL & AUTH READINESS PREFLIGHT ===\n");

  const diag = getResendConfigDiagnostics();
  const sender = resolveResendSender();
  const senderDomain = safeEmailDomainOnly(sender.from);

  const appUrlRaw = process.env.NEXT_PUBLIC_APP_URL?.trim() || "";
  const siteUrlRaw = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "";
  const effectiveBaseUrl = getAppBaseUrl();
  const isHttps = effectiveBaseUrl.startsWith("https://");
  const isLocalOrigin =
    effectiveBaseUrl.startsWith("http://localhost") ||
    effectiveBaseUrl.startsWith("http://127.0.0.1");

  const hasSupabaseUrl =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()) &&
    !process.env.NEXT_PUBLIC_SUPABASE_URL!.includes("YOUR_PROJECT_REF");
  const hasAnonKey = Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim());
  const hasServiceKey = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
  const staffSecretLen = process.env.STAFF_SESSION_SECRET?.trim().length ?? 0;
  const bypassFlag = process.env.PETFEB_ENABLE_DEV_EMAIL_VERIFICATION_BYPASS === "true";

  let envLocalIgnored = false;
  try {
    execSync("git check-ignore -q .env.local");
    envLocalIgnored = true;
  } catch {
    envLocalIgnored = false;
  }

  const root = process.cwd();
  const templatesPresent =
    existsSync(join(root, "supabase/templates/confirm-signup.html")) &&
    existsSync(join(root, "supabase/templates/reset-password.html"));

  console.log("1. Git & Secret Hygiene");
  checkItem(".env.local git-ignored", envLocalIgnored, envLocalIgnored ? ".gitignore matches .env.local" : ".env.local is NOT ignored by git!");
  checkItem(
    "Dev verification bypass disabled",
    !bypassFlag,
    bypassFlag ? "PETFEB_ENABLE_DEV_EMAIL_VERIFICATION_BYPASS=true (must be unset for staging/prod)" : "Unset (clean)"
  );

  console.log("\n2. Resend Server Configuration");
  checkItem("RESEND_API_KEY", diag.hasApiKey, diag.hasApiKey ? "Set (server-only)" : "Missing");
  checkItem(
    "RESEND_FROM_EMAIL / EMAIL_FROM",
    diag.hasSender && diag.senderValid,
    diag.hasSender && diag.senderValid
      ? `Valid syntax (domain: ${senderDomain ?? "unknown"} — verify DNS SPF/DKIM in Resend Dashboard)`
      : diag.hasSender
      ? "Configured sender email syntax is invalid"
      : "Missing"
  );
  checkItem(
    "RESEND_FROM_NAME",
    Boolean(process.env.RESEND_FROM_NAME?.trim()),
    process.env.RESEND_FROM_NAME?.trim()
      ? "Set"
      : "Optional (recommended: Pet-Feb Solar)"
  );

  console.log("\n3. App Origin & Staff Session Signing");
  checkItem(
    "NEXT_PUBLIC_APP_URL",
    Boolean(appUrlRaw),
    appUrlRaw
      ? `Set (${isHttps ? "https" : isLocalOrigin ? "local http" : "non-tls"}) -> effective callback host ready`
      : `Missing (currently falling back to ${siteUrlRaw || "http://localhost:3000"})`
  );
  checkItem(
    "STAFF_SESSION_SECRET",
    staffSecretLen >= 32,
    staffSecretLen >= 32
      ? "Set (>= 32 chars)"
      : "Missing or < 32 characters (required for /staff/login in staging)"
  );

  console.log("\n4. Supabase Project Env & Email Templates");
  checkItem("NEXT_PUBLIC_SUPABASE_URL", hasSupabaseUrl, hasSupabaseUrl ? "Set" : "Missing/placeholder");
  checkItem("NEXT_PUBLIC_SUPABASE_ANON_KEY", hasAnonKey, hasAnonKey ? "Set" : "Missing");
  checkItem("SUPABASE_SERVICE_ROLE_KEY", hasServiceKey, hasServiceKey ? "Set (server-only)" : "Missing");
  checkItem(
    "Supabase Auth HTML templates in repo",
    templatesPresent,
    templatesPresent
      ? "confirm-signup.html & reset-password.html present for Dashboard setup"
      : "Template files missing"
  );

  const blockers: string[] = [];
  if (!envLocalIgnored) blockers.push(".env.local must be ignored by Git");
  if (bypassFlag) blockers.push("Disable PETFEB_ENABLE_DEV_EMAIL_VERIFICATION_BYPASS");
  if (!diag.configured) blockers.push("Configure RESEND_API_KEY and verified RESEND_FROM_EMAIL");
  if (!appUrlRaw) blockers.push("Set NEXT_PUBLIC_APP_URL to target staging origin");
  if (staffSecretLen < 32) blockers.push("Generate 32+ char STAFF_SESSION_SECRET");
  if (!hasSupabaseUrl || !hasAnonKey || !hasServiceKey) blockers.push("Complete Supabase URL/keys");

  console.log("\n5. Summary");
  if (blockers.length === 0) {
    console.log("  STATUS: Local/Staging env prerequisites satisfied.");
    console.log("  REMINDER: Confirm Resend DNS verification (SPF/DKIM) and Supabase Dashboard Custom SMTP + Redirect URLs before running live email tests.");
  } else {
    console.log(`  STATUS: BLOCKED for live staging email tests (${blockers.length} prerequisite(s) incomplete):`);
    for (const b of blockers) {
      console.log(`    - ${b}`);
    }
  }
}

main();
