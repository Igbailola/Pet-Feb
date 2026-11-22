"use client";

import { useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import type { AttentionTask } from "@/lib/attention-queue";
import { useToast } from "./toast";
import {
  dismissNotification,
  dismissAllNotifications,
  restoreAllNotifications,
  subscribeToNotificationChanges,
} from "@/lib/notifications-client";
import {
  CheckCircle2,
  AlertTriangle,
  FilePen,
  ShieldAlert,
  ImageOff,
  EyeOff,
  ArrowRight,
  X,
  RotateCcw,
} from "lucide-react";

const getDismissedSnapshot = () => {
  try {
    return localStorage.getItem("petfeb_dismissed_notifications") ?? "[]";
  } catch {
    return "[]";
  }
};

export function AttentionQueueCard({ tasks }: { tasks: AttentionTask[] }) {
  const { showToast } = useToast();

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

  const visibleTasks = tasks.filter((t) => !dismissedIds.includes(t.id));

  const getIcon = (type: AttentionTask["type"]) => {
    switch (type) {
      case "verification_pending":
        return <ShieldAlert size={15} className="text-[#92400E]" />;
      case "product_out_of_stock":
        return <AlertTriangle size={15} className="text-[#B3261E]" />;
      case "product_draft":
      case "blog_draft":
        return <FilePen size={15} className="text-[#4B5563]" />;
      case "product_missing_image":
      case "blog_missing_cover":
        return <ImageOff size={15} className="text-[#92400E]" />;
      case "testimonial_hidden":
        return <EyeOff size={15} className="text-[#4B5563]" />;
      default:
        return <AlertTriangle size={15} className="text-[#92400E]" />;
    }
  };

  const getTagStyle = (color: AttentionTask["tagColor"]) => {
    switch (color) {
      case "red":
        return { pill: "bg-[#FEF2F2] text-[#B3261E] border-[#FECACA]", dot: "bg-[#DC2626]" };
      case "amber":
        return { pill: "bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]", dot: "bg-[#D97706]" };
      case "green":
        return { pill: "bg-[#F1F7EA] text-[#23410C] border-[#D4E8BE]", dot: "bg-[#47701E]" };
      default:
        return { pill: "bg-[#F9FAFB] text-[#4B5563] border-[#E5E7EB]", dot: "bg-[#9CA3AF]" };
    }
  };

  return (
    <section
      id="attention-queue"
      className="bg-white rounded-xl border border-[#E5E7EB] flex flex-col h-full overflow-hidden"
    >
      <div className="px-5 py-4 border-b border-[#F3F4F6] flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2
              className="text-sm sm:text-base font-bold text-black tracking-tight"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              Needs Attention
            </h2>
            <span className="text-xs font-medium bg-[#F3F4F6] text-[#374151] px-2 py-0.5 rounded-full">
              {visibleTasks.length}
            </span>
          </div>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Pending reviews, drafts, and stock issues requiring action
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {visibleTasks.length > 0 && (
            <button
              type="button"
              onClick={() => {
                dismissAllNotifications(visibleTasks.map((t) => t.id));
                showToast("All attention items cleared");
              }}
              className="no-btn-slide text-xs font-medium text-[#6B7280] hover:text-[#B3261E] transition cursor-pointer"
            >
              Clear all
            </button>
          )}
          <Link
            href="/admin/notifications"
            className="no-btn-slide text-xs font-medium text-[#47701E] hover:underline"
          >
            View all
          </Link>
        </div>
      </div>

      <div className="flex-1">
        {visibleTasks.length === 0 ? (
          <div className="py-12 px-5 flex flex-col items-center justify-center text-center">
            <div className="w-10 h-10 rounded-full bg-[#F1F7EA] text-[#47701E] flex items-center justify-center mb-3">
              <CheckCircle2 size={18} />
            </div>
            <p
              className="text-sm font-semibold text-black"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              {dismissedIds.length > 0 ? "All notifications cleared" : "Nothing requires attention"}
            </p>
            <p className="text-xs text-[#6B7280] max-w-xs mt-1">
              {dismissedIds.length > 0
                ? "You cleared all pending items from this view."
                : "No pending verifications, drafts, or out-of-stock products right now."}
            </p>
            {dismissedIds.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  restoreAllNotifications();
                  showToast("Cleared items restored");
                }}
                className="no-btn-slide mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#374151] bg-[#F9FAFB] border border-[#E5E7EB] hover:bg-[#F3F4F6] px-3 py-1.5 rounded-lg transition cursor-pointer"
              >
                <RotateCcw size={13} />
                <span>Restore ({dismissedIds.length})</span>
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-[#F3F4F6]">
            {visibleTasks.slice(0, 6).map((task) => {
              const tagStyle = getTagStyle(task.tagColor);
              return (
                <li
                  key={task.id}
                  className="px-5 py-3.5 hover:bg-[#FAFAFA] transition flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] flex items-center justify-center shrink-0 mt-0.5">
                      {getIcon(task.type)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium text-black truncate">{task.title}</p>
                        <span
                          className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-full border shrink-0 ${tagStyle.pill}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${tagStyle.dot}`} />
                          {task.tag}
                        </span>
                      </div>
                      <p className="text-xs text-[#6B7280] mt-0.5 line-clamp-1">
                        {task.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                    <Link
                      href={task.href}
                      className="no-btn-slide inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#47701E] hover:bg-[#3B5E18] px-3 py-1.5 rounded-lg transition whitespace-nowrap"
                    >
                      <span>{task.actionLabel}</span>
                      <ArrowRight size={12} />
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        dismissNotification(task.id);
                        showToast("Notification cleared");
                      }}
                      className="no-btn-slide p-1.5 text-[#9CA3AF] hover:text-[#B3261E] hover:bg-[#FCE8E6] rounded-lg transition cursor-pointer"
                      title="Dismiss item"
                      aria-label={`Dismiss ${task.title}`}
                    >
                      <X size={14} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {dismissedIds.length > 0 && visibleTasks.length > 0 && (
        <div className="px-5 py-2.5 border-t border-[#F3F4F6] bg-[#F9FAFB] flex items-center justify-between text-xs text-[#6B7280]">
          <span>{dismissedIds.length} dismissed</span>
          <button
            type="button"
            onClick={() => {
              restoreAllNotifications();
              showToast("Cleared items restored");
            }}
            className="no-btn-slide inline-flex items-center gap-1 font-medium text-[#47701E] hover:underline cursor-pointer"
          >
            <RotateCcw size={12} /> Restore cleared
          </button>
        </div>
      )}
    </section>
  );
}
