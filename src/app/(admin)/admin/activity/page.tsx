import { requireStaff } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { hasAnyBuySmallPermission, hasAnyPermission } from "@/lib/rbac";
import { ActivityList } from "@/components/admin/activity-list";
import type { ActivityLogEntry } from "@/lib/activity-log";
import { redirect } from "next/navigation";

export const metadata = {
  title: "Staff Activity & Audit Logs - Pet-Feb Solar Admin",
};

export default async function AdminActivityPage() {
  const user = await requireStaff();

  const canViewActivity =
    user.isSuperAdmin ||
    user.sections.length > 0 ||
    hasAnyBuySmallPermission(user.permissions, user.isSuperAdmin) ||
    hasAnyPermission(
      user.permissions,
      ["activity_logs.view", "activity_logs.view_all", "team.view", "banners.view"],
      user.isSuperAdmin
    );

  if (!canViewActivity) {
    redirect("/admin");
  }

  const supabase = await createClient();

  const { data: logsData, error } = await supabase
    .from("activity_logs")
    .select(
      "id, user_id, section, action, entity_type, entity_id, entity_name, actor_name_snapshot, actor_email_snapshot, department, outcome, metadata, created_at, profiles(full_name, email)"
    )
    .order("created_at", { ascending: false })
    .limit(300);

  let logs = logsData;
  if (error && /actor_name_snapshot|department|outcome|column/i.test(error.message)) {
    const fallback = await supabase
      .from("activity_logs")
      .select(
        "id, user_id, section, action, entity_type, entity_id, entity_name, created_at, profiles(full_name, email)"
      )
      .order("created_at", { ascending: false })
      .limit(300);
    logs = (fallback.data ?? []) as unknown as typeof logsData;
  }

  // PostgREST infers joined profiles as array; normalize cleanly
  const mappedLogs: ActivityLogEntry[] = ((logs ?? []) as Record<string, unknown>[]).map((l) => {
    const prof = l.profiles;
    const profileObj = Array.isArray(prof)
      ? (prof[0] ?? null)
      : (prof as { full_name: string | null; email: string } | null);
    return {
      id: String(l.id),
      user_id: String(l.user_id),
      section: l.section as ActivityLogEntry["section"],
      action: String(l.action),
      entity_type: String(l.entity_type),
      entity_id: (l.entity_id as string | null) ?? null,
      entity_name: String(l.entity_name),
      actor_name_snapshot: l.actor_name_snapshot ? String(l.actor_name_snapshot) : null,
      actor_email_snapshot: l.actor_email_snapshot ? String(l.actor_email_snapshot) : null,
      department: l.department ? String(l.department) : null,
      outcome: (l.outcome as ActivityLogEntry["outcome"]) ?? "success",
      metadata:
        l.metadata && typeof l.metadata === "object"
          ? (l.metadata as Record<string, unknown>)
          : null,
      created_at: String(l.created_at),
      profiles: profileObj ?? null,
    };
  });

  return (
    <ActivityList
      logs={mappedLogs}
      userSections={user.sections}
      canViewTeamScope={
        user.isSuperAdmin || user.permissions.includes("activity_logs.view_all")
      }
    />
  );
}
