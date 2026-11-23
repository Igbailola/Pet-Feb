import { createClient } from "@/lib/supabase/server";
import type { AdminSection } from "@/lib/rbac";

export type ActivityOutcome = "success" | "denied" | "failed";

export type ActivityLogEntry = {
  id: string;
  user_id: string;
  section: AdminSection;
  action: string;
  entity_type: string;
  entity_id: string | null;
  entity_name: string;
  actor_name_snapshot?: string | null;
  actor_email_snapshot?: string | null;
  department?: string | null;
  outcome?: ActivityOutcome;
  metadata?: Record<string, unknown> | null;
  created_at: string;
  profiles?: {
    full_name: string | null;
    email: string;
  } | null;
};

/**
 * Records an append-only administrative activity event via the caller's authenticated
 * RLS client, automatically including safe actor/department/outcome snapshots with
 * graceful backward compatibility if extended audit columns are pending migration.
 */
export async function logActivity({
  userId,
  section,
  action,
  entityType,
  entityId,
  entityName,
  actorName,
  actorEmail,
  department,
  outcome = "success",
  metadata,
}: {
  userId: string;
  section: AdminSection;
  action: string;
  entityType: string;
  entityId?: string;
  entityName: string;
  actorName?: string | null;
  actorEmail?: string | null;
  department?: string | null;
  outcome?: ActivityOutcome;
  metadata?: Record<string, unknown>;
}) {
  try {
    const supabase = await createClient();
    const basePayload = {
      user_id: userId,
      section,
      action,
      entity_type: entityType,
      entity_id: entityId ?? null,
      entity_name: (entityName || "Item").slice(0, 200),
    };

    const extendedRes = await supabase.from("activity_logs").insert({
      ...basePayload,
      actor_name_snapshot: actorName ?? null,
      actor_email_snapshot: actorEmail ?? null,
      department: department ?? null,
      outcome,
      metadata: metadata ?? {},
    });

    if (
      extendedRes.error &&
      /actor_name_snapshot|outcome|department|schema cache|column/i.test(
        extendedRes.error.message
      )
    ) {
      await supabase.from("activity_logs").insert(basePayload);
    }
  } catch (err) {
    console.error("Failed to log activity:", err);
  }
}
