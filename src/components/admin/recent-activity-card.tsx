"use client";

import Link from "next/link";
import type { ActivityLogEntry } from "@/lib/activity-log";
import type { AdminSection } from "@/lib/rbac";
import { Clock, ArrowRight, Activity } from "lucide-react";

interface RecentActivityCardProps {
  logs: ActivityLogEntry[];
  userSections?: AdminSection[];
  failed?: boolean;
}

function formatTimestamp(ts: string) {
  try {
    return new Date(ts).toLocaleString("en-NG", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Africa/Lagos",
    });
  } catch {
    return ts;
  }
}

function formatSectionLabel(section: string, entityType?: string): string {
  if (entityType === "staff_auth" || entityType === "staff_invitation" || entityType === "staff_role") {
    return "Team & Access";
  }
  switch (section) {
    case "products":
      return "Products";
    case "blog":
      return "Journal";
    case "testimonials":
      return "Testimonials";
    case "verifications":
      return "Verifications";
    case "other_updates":
      return "Projects & Training";
    case "cms":
      return "Platform";
    default:
      return section.replace(/_/g, " ");
  }
}

export function RecentActivityCard({ logs, failed = false }: RecentActivityCardProps) {
  const recentLogs = logs.slice(0, 5);

  return (
    <section className="bg-white rounded-xl border border-[#E5E7EB] flex flex-col h-full overflow-hidden">
      <div className="px-5 py-4 border-b border-[#F3F4F6] flex items-center justify-between gap-3">
        <div>
          <h2
            className="text-sm sm:text-base font-bold text-black tracking-tight"
            style={{ fontFamily: "'Space Grotesk', sans-serif" }}
          >
            Recent Activity
          </h2>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Latest staff actions across your sections
          </p>
        </div>

        <Link
          href="/admin/activity"
          className="no-btn-slide inline-flex items-center gap-1 text-xs font-medium text-[#47701E] hover:underline shrink-0"
        >
          <span>View all</span>
          <ArrowRight size={13} />
        </Link>
      </div>

      <div className="flex-1">
        {failed ? (
          <div className="py-12 px-5 text-center">
            <p className="text-xs font-medium text-[#B3261E]">
              Unable to load recent activity logs.
            </p>
          </div>
        ) : recentLogs.length === 0 ? (
          <div className="py-12 px-5 flex flex-col items-center justify-center text-center">
            <div className="w-10 h-10 rounded-full bg-[#F3F4F6] text-[#6B7280] flex items-center justify-center mb-3">
              <Activity size={18} />
            </div>
            <p className="text-sm font-semibold text-black">No activity recorded yet</p>
            <p className="text-xs text-[#6B7280] mt-1 max-w-xs">
              Staff actions in products, journal, testimonials, CMS, and verifications will appear
              here.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[#F3F4F6]">
            {recentLogs.map((log) => {
              const author = log.profiles?.full_name ?? log.profiles?.email ?? "Staff member";
              return (
                <li key={log.id} className="px-5 py-3.5 hover:bg-[#FAFAFA] transition">
                  <div className="flex items-start gap-3">
                    <div className="w-7 h-7 rounded-full bg-[#F9FAFB] border border-[#E5E7EB] text-[#6B7280] flex items-center justify-center shrink-0 mt-0.5">
                      <Clock size={13} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs sm:text-[13px] text-[#333333] leading-snug">
                        <span className="font-semibold text-black">{author}</span>{" "}
                        <span className="text-[#4B5563]">{log.action}</span>{" "}
                        <span className="font-medium text-black">
                          &ldquo;{log.entity_name}&rdquo;
                        </span>
                      </p>
                      <div className="flex items-center gap-1.5 mt-1 text-[11px] text-[#6B7280]">
                        <span>{formatSectionLabel(log.section, log.entity_type)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatTimestamp(log.created_at)}</span>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {!failed && recentLogs.length > 0 && (
        <div className="px-5 py-3 border-t border-[#F3F4F6] bg-[#F9FAFB]">
          <Link
            href="/admin/activity"
            className="no-btn-slide inline-flex items-center gap-1.5 text-xs font-medium text-[#374151] hover:text-black"
          >
            <span>Open full audit log</span>
            <ArrowRight size={12} />
          </Link>
        </div>
      )}
    </section>
  );
}
