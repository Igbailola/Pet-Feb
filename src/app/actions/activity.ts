"use server";

import { requireStaff } from "@/lib/session";

export type ActionResult = { success?: boolean; error?: string };

/**
 * Audit logs are immutable per PETFEB MASTER PRD §46 and database RLS.
 * Deletion and clearing from the interface or Server Actions are disabled.
 */
export async function deleteActivityLog(): Promise<ActionResult> {
  await requireStaff();
  return {
    error: "Audit logs are protected and cannot be deleted from the interface.",
  };
}

export async function clearAllActivityLogs(): Promise<ActionResult> {
  await requireStaff();
  return {
    error: "Audit logs are protected and cannot be cleared from the interface.",
  };
}
