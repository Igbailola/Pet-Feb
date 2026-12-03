"use client";

import { useState, useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import type { SessionUser } from "@/lib/session";
import { hasAnyPermission, type AdminSection } from "@/lib/rbac";
import type { AttentionTask } from "@/lib/attention-queue";
import { useToast } from "./toast";
import {
  dismissNotification,
  dismissAllNotifications,
  subscribeToNotificationChanges,
} from "@/lib/notifications-client";
import {
  CheckCircle2,
  ArrowRight,
  AlertCircle,
  FileEdit,
  ImageOff,
  EyeOff,
  Clock,
  X,
  Trash2,
} from "lucide-react";

interface NotificationsListProps {
  user: SessionUser;
  tasks: AttentionTask[];
}

type FilterCategory = "all" | "verifications" | "products" | "blog" | "testimonials" | "trash";

interface CategoryMeta {
  id: FilterCategory;
  label: string;
}

const getDismissedSnapshot = () => {
  try {
    return localStorage.getItem("petfeb_dismissed_notifications") ?? "[]";
  } catch {
    return "[]";
  }
};

export function NotificationsList({ user, tasks }: NotificationsListProps) {
  const [filter, setFilter] = useState<FilterCategory>("all");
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

  const hasSection = (s: AdminSection) => {
    if (user.isSuperAdmin || user.sections.includes(s)) return true;
    const permMap: Record<AdminSection, string[]> = {
      products: ["products.view", "inventory.view"],
      blog: ["blog.view"],
      testimonials: ["testimonials.view"],
      verifications: ["verifications.view", "verifications.review"],
      cms: ["cms.view"],
      other_updates: ["projects.view", "training.view"],
    };
    return hasAnyPermission(user.permissions, permMap[s], user.isSuperAdmin);
  };

  const getCategoryForTask = (task: AttentionTask): FilterCategory => {
    if (task.type === "verification_pending") return "verifications";
    if (
      task.type === "product_out_of_stock" ||
      task.type === "product_draft" ||
      task.type === "product_missing_image"
    ) {
      return "products";
    }
    if (task.type === "blog_draft" || task.type === "blog_missing_cover") {
      return "blog";
    }
    if (task.type === "testimonial_hidden") return "testimonials";
    return "all";
  };

  const activeTasks = tasks.filter((t) => !dismissedIds.includes(t.id));
  const trashedTasks = tasks.filter((t) => dismissedIds.includes(t.id));
  const verifTasks = activeTasks.filter((t) => getCategoryForTask(t) === "verifications");
  const productTasks = activeTasks.filter((t) => getCategoryForTask(t) === "products");
  const blogTasks = activeTasks.filter((t) => getCategoryForTask(t) === "blog");
  const testimonialTasks = activeTasks.filter((t) => getCategoryForTask(t) === "testimonials");

  const availableTabs: CategoryMeta[] = [{ id: "all", label: "All" }];

  if (hasSection("verifications")) {
    availableTabs.push({ id: "verifications", label: "Verifications" });
  }
  if (hasSection("products")) {
    availableTabs.push({ id: "products", label: "Products" });
  }
  if (hasSection("blog")) {
    availableTabs.push({ id: "blog", label: "Journal" });
  }
  if (hasSection("testimonials")) {
    availableTabs.push({ id: "testimonials", label: "Testimonials" });
  }
  availableTabs.push({ id: "trash", label: "Trash" });

  const getCountForCategory = (cat: FilterCategory) => {
    switch (cat) {
      case "all":
        return activeTasks.length;
      case "verifications":
        return verifTasks.length;
      case "products":
        return productTasks.length;
      case "blog":
        return blogTasks.length;
      case "testimonials":
        return testimonialTasks.length;
      case "trash":
        return trashedTasks.length;
      default:
        return 0;
    }
  };

  const isTrashView = filter === "trash";
  const filteredTasks = isTrashView
    ? trashedTasks
    : filter === "all"
      ? activeTasks
      : activeTasks.filter((t) => getCategoryForTask(t) === filter);

  const getTaskIcon = (type: AttentionTask["type"]) => {
    switch (type) {
      case "verification_pending":
        return <Clock size={15} className="text-[#92400E]" />;
      case "product_out_of_stock":
        return <AlertCircle size={15} className="text-[#B3261E]" />;
      case "product_draft":
      case "blog_draft":
        return <FileEdit size={15} className="text-[#4B5563]" />;
      case "product_missing_image":
      case "blog_missing_cover":
        return <ImageOff size={15} className="text-[#92400E]" />;
      case "testimonial_hidden":
        return <EyeOff size={15} className="text-[#4B5563]" />;
    }
  };

  const getTagBadgeStyle = (color: AttentionTask["tagColor"]) => {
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
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
        {/* Toolbar */}
        <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0">
            {availableTabs.map((tab) => {
              const count = getCountForCategory(tab.id);
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`no-btn-slide px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition cursor-pointer ${
                    active
                      ? "bg-[#F1F7EA] text-[#23410C] font-semibold"
                      : "text-[#6B7280] hover:text-black hover:bg-[#F9FAFB]"
                  }`}
                >
                  {tab.label}{" "}
                  <span className={active ? "text-[#47701E]" : "text-[#9CA3AF]"}>({count})</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!isTrashView && filteredTasks.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  dismissAllNotifications(filteredTasks.map((t) => t.id));
                  showToast(`Moved ${filteredTasks.length} notifications to Trash`);
                }}
                className="no-btn-slide px-3 py-1.5 rounded-lg text-xs font-medium text-[#B3261E] bg-[#FEF2F2] border border-[#FECACA] hover:bg-[#FEE2E2] transition cursor-pointer"
              >
                Clear {filter === "all" ? "all" : "section"} ({filteredTasks.length})
              </button>
            )}
          </div>
        </div>

        {/* List Content */}
        {filteredTasks.length === 0 ? (
          <div className="py-14 px-5 text-center">
            <div className="w-11 h-11 rounded-full bg-[#F1F7EA] text-[#47701E] flex items-center justify-center mx-auto mb-3">
              {isTrashView ? <Trash2 size={20} /> : <CheckCircle2 size={22} />}
            </div>
            <h3
              className="text-base font-bold text-black"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              {isTrashView ? "Trash is empty" : "Nothing needs attention"}
            </h3>
            <p className="text-xs sm:text-sm text-[#6B7280] max-w-md mx-auto mt-1">
              {isTrashView
                ? "Deleted notifications appear here for reference only and cannot be restored."
                : trashedTasks.length > 0
                  ? "All active notifications in this view have been cleared."
                  : filter === "all"
                    ? "All items across your assigned sections are up to date."
                    : `No items require attention in ${availableTabs.find((t) => t.id === filter)?.label}.`}
            </p>
            {!isTrashView && trashedTasks.length > 0 && (
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => setFilter("trash")}
                  className="no-btn-slide inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-[#374151] bg-[#F9FAFB] border border-[#E5E7EB] hover:bg-[#F3F4F6] transition cursor-pointer"
                >
                  <Trash2 size={13} />
                  <span>View Trash ({trashedTasks.length})</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-[#F3F4F6]">
            {filteredTasks.map((task) => {
              const badge = getTagBadgeStyle(task.tagColor);
              return (
                <li
                  key={task.id}
                  className={`px-5 py-4 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    isTrashView ? "bg-[#FAFAFA]/70 opacity-85" : "hover:bg-[#FAFAFA]"
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] flex items-center justify-center shrink-0 mt-0.5">
                      {isTrashView ? <Trash2 size={14} className="text-[#9CA3AF]" /> : getTaskIcon(task.type)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className={`text-sm font-semibold ${isTrashView ? "text-[#4B5563]" : "text-black"}`}>
                          {task.title}
                        </p>
                        <span
                          className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-full border ${badge.pill}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                          {task.tag}
                        </span>
                        {isTrashView && (
                          <span className="inline-flex items-center text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#F3F4F6] text-[#6B7280] border border-[#E5E7EB]">
                            Deleted
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#6B7280] mt-1">{task.description}</p>
                    </div>
                  </div>

                  {!isTrashView && (
                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      <Link
                        href={task.href}
                        className="no-btn-slide inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#47701E] text-white hover:bg-[#3B5E18] transition whitespace-nowrap"
                      >
                        <span>{task.actionLabel}</span>
                        <ArrowRight size={13} />
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          dismissNotification(task.id);
                          showToast("Notification moved to Trash");
                        }}
                        className="no-btn-slide p-1.5 rounded-lg text-[#9CA3AF] hover:text-[#B3261E] hover:bg-[#FEF2F2] transition cursor-pointer"
                        title="Delete notification"
                        aria-label={`Delete ${task.title}`}
                      >
                        <X size={14} />
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
