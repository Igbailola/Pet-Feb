/**
 * Server-side CLI utility to provision or update an authorized staff account
 * and explicitly assign admin sections.
 *
 * Usage:
 *   npx tsx --env-file=.env.local scripts/provision-staff.ts <email> <password> "<fullName>" [cms,blog,products,...]
 */
import { createClient } from "@supabase/supabase-js";
import { ADMIN_SECTIONS, type AdminSection } from "../src/lib/rbac";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !serviceKey || (anonKey && serviceKey === anonKey)) {
  console.error(
    "Missing or invalid NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY in environment."
  );
  process.exit(1);
}

const [, , rawEmail, password, fullName, rawSections] = process.argv;

if (!rawEmail || !password || password.length < 8 || !fullName) {
  console.error(
    'Usage: npx tsx --env-file=.env.local scripts/provision-staff.ts <email> <password(8+)> "<fullName>" [sections csv]'
  );
  process.exit(1);
}

const email = rawEmail.trim().toLowerCase();
const requestedSections = (rawSections ? rawSections.split(",") : [...ADMIN_SECTIONS])
  .map((s) => s.trim())
  .filter((s): s is AdminSection =>
    (ADMIN_SECTIONS as readonly string[]).includes(s)
  );

const admin = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function main() {
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });

  let userId = created?.user?.id;

  if (createErr) {
    const { data: listData, error: listErr } = await admin.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });
    if (listErr) {
      console.error("Failed to list users:", listErr.message);
      process.exit(1);
    }
    const existing = listData.users.find((u) => u.email?.toLowerCase() === email);
    if (!existing) {
      console.error("Failed to create staff user:", createErr.message);
      process.exit(1);
    }
    userId = existing.id;
  }

  if (!userId) {
    console.error("Could not resolve user ID.");
    process.exit(1);
  }

  const { error: profileErr } = await admin.from("profiles").upsert(
    {
      id: userId,
      email,
      full_name: fullName,
      is_staff: true,
    },
    { onConflict: "id" }
  );

  if (profileErr) {
    console.error("Failed to upsert staff profile:", profileErr.message);
    process.exit(1);
  }

  // Replace section assignments with explicit requested sections
  await admin.from("staff_sections").delete().eq("user_id", userId);

  if (requestedSections.length > 0) {
    const rows = requestedSections.map((section) => ({
      user_id: userId,
      section,
      granted_by: userId,
    }));
    const { error: secErr } = await admin.from("staff_sections").insert(rows);
    if (secErr) {
      console.error("Failed to assign staff sections:", secErr.message);
      process.exit(1);
    }
  }

  console.log(
    `Provisioned staff user ${email} (${userId}) with sections: [${requestedSections.join(", ")}]`
  );
}

main();
