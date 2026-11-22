"use client";

import { useState, useMemo, useSyncExternalStore } from "react";
import type { SessionUser } from "@/lib/session";
import type { AttentionTask } from "@/lib/attention-queue";
import { AdminSidebar } from "./admin-sidebar";
import { AdminHeader } from "./admin-header";
import { subscribeToNotificationChanges } from "@/lib/notifications-client";

// Retained for backward compatibility; Phase 1 only exposes implemented, live modules.
export const SHOW_PLANNED_MODULES = false;

interface AdminShellProps {
  user: SessionUser;
  attentionCount?: number;
  attentionTasks?: AttentionTask[];
  children: React.ReactNode;
}

const getDismissedSnapshot = () => {
  try {
    return localStorage.getItem("petfeb_dismissed_notifications") ?? "[]";
  } catch {
    return "[]";
  }
};

export function AdminShell({
  user,
  attentionCount = 0,
  attentionTasks = [],
  children,
}: AdminShellProps) {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);

  const dismissedRaw = useSyncExternalStore(
    subscribeToNotificationChanges,
    getDismissedSnapshot,
    () => "[]"
  );

  const dismissedIds = useMemo<string[]>(() => {
    try {
      const parsed = JSON.parse(dismissedRaw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [dismissedRaw]);

  const effectiveAttentionCount = Math.max(
    0,
    attentionTasks.length > 0
      ? attentionTasks.filter((t) => !dismissedIds.includes(t.id)).length
      : attentionCount - dismissedIds.length
  );

  return (
    <div className="flex h-screen bg-[#F9FAFB] text-[#333333] overflow-hidden">
      <AdminSidebar
        user={user}
        effectiveAttentionCount={effectiveAttentionCount}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        desktopCollapsed={desktopCollapsed}
        onToggleDesktopCollapse={() => setDesktopCollapsed((prev) => !prev)}
      />

      {/* Main content column */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <AdminHeader
          user={user}
          attentionTasks={attentionTasks}
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
        />

        <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
          <div className="max-w-[1280px] mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
}
