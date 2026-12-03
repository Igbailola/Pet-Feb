"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  FolderKanban,
  GraduationCap,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  Trash2,
} from "lucide-react";
import {
  publishProjectAction,
  publishTrainingAction,
  toggleOtherUpdateStatusAction,
  deleteOtherUpdateAction,
} from "@/app/actions/other-updates";
import { Dialog } from "@/components/ui/dialog";
import { ConfirmActionDialog } from "./confirm-action-dialog";
import { RowActionsMenu, type RowActionItem } from "./row-actions-menu";
import { useToast } from "./toast";
import { StatusBadge } from "./ui";
import { Select } from "@/components/ui/select";
import { AdminImageDropzone } from "./admin-image-dropzone";

export type PublishedItem = {
  key: string;
  value: Record<string, unknown>;
};

interface OtherUpdatesEditorProps {
  existingItems: PublishedItem[];
  canManageProjects?: boolean;
  canManageTraining?: boolean;
}

export function OtherUpdatesEditor({
  existingItems,
  canManageProjects = true,
  canManageTraining = true,
}: OtherUpdatesEditorProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<"projects" | "training">("projects");
  const [previewItem, setPreviewItem] = useState<PublishedItem | null>(null);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<PublishedItem | null>(null);
  const [isPending, startTransition] = useTransition();

  // Project state
  const [projTitle, setProjTitle] = useState("");
  const [projCategory, setProjCategory] = useState("Commercial Solar");
  const [projCapacity, setProjCapacity] = useState("");
  const [projLocation, setProjLocation] = useState("");
  const [projSummary, setProjSummary] = useState("");
  const [projImpact, setProjImpact] = useState("");
  const [projImageUrl, setProjImageUrl] = useState("");

  // Training state
  const [trainCohort, setTrainCohort] = useState("");
  const [trainDuration, setTrainDuration] = useState("4 Weeks Hands-on");
  const [trainFee, setTrainFee] = useState("₦150,000 (Includes Tooling Kit)");
  const [trainLocation, setTrainLocation] = useState("Petfeb Technical Academy, Nigeria");
  const [trainSchedule, setTrainSchedule] = useState("Weekend & Weekday Options Available");
  const [trainCurriculum, setTrainCurriculum] = useState("");
  const [trainImageUrl, setTrainImageUrl] = useState("");

  const handlePublishProject = (status: "published" | "draft") => {
    if (!projTitle.trim() || !projCapacity.trim() || !projLocation.trim()) {
      showToast("Please provide the project title, capacity, and location.", "error");
      return;
    }

    startTransition(async () => {
      const fd = new FormData();
      fd.append("title", projTitle);
      fd.append("category", projCategory);
      fd.append("capacity", projCapacity);
      fd.append("location", projLocation);
      fd.append("summary", projSummary);
      fd.append("impact", projImpact);
      fd.append("imageUrl", projImageUrl);
      fd.append("status", status);

      const res = await publishProjectAction(fd);
      if (res.error) {
        showToast(res.error, "error");
      } else {
        showToast(
          status === "published"
            ? "Project successfully published to the website!"
            : "Project draft saved.",
          "success"
        );
        setProjTitle("");
        setProjCapacity("");
        setProjLocation("");
        setProjSummary("");
        setProjImpact("");
        setProjImageUrl("");
        router.refresh();
      }
    });
  };

  const handlePublishTraining = (status: "published" | "draft") => {
    if (!trainCohort.trim()) {
      showToast("Please provide the training cohort title.", "error");
      return;
    }

    startTransition(async () => {
      const fd = new FormData();
      fd.append("cohortName", trainCohort);
      fd.append("duration", trainDuration);
      fd.append("fee", trainFee);
      fd.append("location", trainLocation);
      fd.append("schedule", trainSchedule);
      fd.append("curriculum", trainCurriculum);
      fd.append("imageUrl", trainImageUrl);
      fd.append("status", status);

      const res = await publishTrainingAction(fd);
      if (res.error) {
        showToast(res.error, "error");
      } else {
        showToast(
          status === "published"
            ? "Training details successfully published to website!"
            : "Training draft saved.",
          "success"
        );
        setTrainCohort("");
        setTrainCurriculum("");
        setTrainImageUrl("");
        router.refresh();
      }
    });
  };

  const handleToggleStatus = (item: PublishedItem) => {
    const val = item.value as Record<string, string>;
    const currentStatus = val.status === "draft" ? "draft" : "published";
    const nextStatus = currentStatus === "published" ? "draft" : "published";
    const isTraining = item.key.startsWith("training.");

    startTransition(async () => {
      const res = await toggleOtherUpdateStatusAction(item.key, nextStatus);
      if (res.error) {
        showToast(res.error, "error");
        return;
      }
      showToast(
        nextStatus === "published"
          ? `${isTraining ? "Training program" : "Project"} published to website.`
          : `${isTraining ? "Training program" : "Project"} unpublished and moved to draft.`,
        "success"
      );
      if (previewItem?.key === item.key) {
        setPreviewItem({
          ...item,
          value: { ...item.value, status: nextStatus },
        });
      }
      router.refresh();
    });
  };

  const buildItemActions = (
    item: PublishedItem,
    canManage: boolean
  ): RowActionItem[] => {
    const val = item.value as Record<string, string>;
    const currentStatus = val.status === "draft" ? "draft" : "published";
    return [
      {
        type: "button",
        label: "Preview",
        icon: <Eye size={13} className="text-[#6B7280]" />,
        onClick: () => setPreviewItem(item),
      },
      ...(canManage
        ? [
            {
              type: "button" as const,
              label: currentStatus === "published" ? "Unpublish" : "Publish",
              icon:
                currentStatus === "published" ? (
                  <EyeOff size={13} className="text-[#92400E]" />
                ) : (
                  <Globe size={13} className="text-[#47701E]" />
                ),
              tone: (currentStatus === "published" ? "default" : "primary") as
                | "default"
                | "primary",
              disabled: isPending,
              onClick: () => handleToggleStatus(item),
            },
            {
              type: "button" as const,
              label: "Delete",
              icon: <Trash2 size={13} />,
              tone: "danger" as const,
              disabled: isPending,
              onClick: () => setConfirmDeleteItem(item),
            },
          ]
        : []),
    ];
  };

  const projectItems = existingItems.filter((i) => i.key.startsWith("project."));
  const trainingItems = existingItems.filter((i) => i.key.startsWith("training."));

  const inputClass =
    "w-full px-3 py-2 rounded-lg border border-[#D1D5DB] bg-white text-xs sm:text-sm text-[#333333] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#47701E]/20 focus:border-[#47701E] transition";

  return (
    <div className="space-y-6 pb-8">
      {/* Clean underline tabs */}
      <div className="flex items-center gap-6 border-b border-[#E5E7EB]">
        <button
          type="button"
          onClick={() => setActiveTab("projects")}
          className={`no-btn-slide inline-flex items-center gap-2 pb-3 text-xs sm:text-sm border-b-2 transition cursor-pointer ${
            activeTab === "projects"
              ? "border-[#47701E] text-[#23410C] font-semibold"
              : "border-transparent text-[#6B7280] hover:text-black font-medium"
          }`}
        >
          <FolderKanban size={16} />
          <span>Projects</span>
          <span className="text-[11px] bg-[#F3F4F6] text-[#4B5563] px-1.5 py-0.5 rounded-md">
            {projectItems.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("training")}
          className={`no-btn-slide inline-flex items-center gap-2 pb-3 text-xs sm:text-sm border-b-2 transition cursor-pointer ${
            activeTab === "training"
              ? "border-[#47701E] text-[#23410C] font-semibold"
              : "border-transparent text-[#6B7280] hover:text-black font-medium"
          }`}
        >
          <GraduationCap size={16} />
          <span>Training</span>
          <span className="text-[11px] bg-[#F3F4F6] text-[#4B5563] px-1.5 py-0.5 rounded-md">
            {trainingItems.length}
          </span>
        </button>
      </div>

      {/* Projects Publisher */}
      {activeTab === "projects" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white p-5 sm:p-6 rounded-xl border border-[#E5E7EB] space-y-4">
            <div className="pb-3 border-b border-[#F3F4F6]">
              <h3 className="font-heading font-bold text-sm sm:text-base text-black">
                Publish Solar Installation Project
              </h3>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Upload showcase installations and community impact projects to the public website.
              </p>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-[#333333] mb-1.5">Project Title *</label>
                <input
                  type="text"
                  placeholder="e.g. 50kVA Hybrid Solar Mini-Grid for Agro Factory"
                  value={projTitle}
                  onChange={(e) => setProjTitle(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-[#333333] mb-1.5">Category</label>
                  <Select
                    value={projCategory}
                    onChange={(e) => setProjCategory(e.target.value)}
                    className={inputClass}
                  >
                    <option value="Commercial Solar">Commercial Solar</option>
                    <option value="Residential Solar">Residential Solar</option>
                    <option value="Industrial Microgrid">Industrial Microgrid</option>
                    <option value="Community Impact">Community Impact</option>
                  </Select>
                </div>

                <div>
                  <label className="block font-semibold text-[#333333] mb-1.5">
                    System Capacity *
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 20kVA Inverter / 40kWh Lithium"
                    value={projCapacity}
                    onChange={(e) => setProjCapacity(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#333333] mb-1.5">Location *</label>
                <input
                  type="text"
                  placeholder="e.g. Ikeja, Lagos State"
                  value={projLocation}
                  onChange={(e) => setProjLocation(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div className="p-4 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] space-y-3">
                <label className="block font-semibold text-[#333333]">Project Showcase Image</label>

                <AdminImageDropzone
                  category="project"
                  compact
                  currentUrl={projImageUrl || null}
                  altText={projTitle || "Project showcase photo"}
                  emptyLabel="Click to browse or drag & drop a project photo"
                  onUploaded={(res) => {
                    setProjImageUrl(res.url);
                  }}
                  onClear={() => {
                    setProjImageUrl("");
                  }}
                />

                <div className="pt-2 border-t border-[#E5E7EB]">
                  <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                    Or enter external Image URL
                  </label>
                  <input
                    type="text"
                    placeholder="https://... or /api/websitepic/community"
                    value={projImageUrl}
                    onChange={(e) => setProjImageUrl(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#333333] mb-1.5">Project Summary</label>
                <textarea
                  rows={2}
                  placeholder="Overview of the client's energy demand and engineered solar solution…"
                  value={projSummary}
                  onChange={(e) => setProjSummary(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block font-semibold text-[#333333] mb-1.5">
                  Measurable Impact / Savings
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Slashed diesel expenditure by 85% and guaranteed 24/7 uptime…"
                  value={projImpact}
                  onChange={(e) => setProjImpact(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-4 border-t border-[#F3F4F6]">
              <button
                type="button"
                disabled={isPending}
                onClick={() => handlePublishProject("published")}
                className="no-btn-slide inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-[#47701E] text-white hover:bg-[#3B5E18] transition cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 size={15} />
                <span>Publish Project</span>
              </button>

              <button
                type="button"
                disabled={isPending}
                onClick={() => handlePublishProject("draft")}
                className="no-btn-slide inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium bg-white border border-[#E5E7EB] text-[#374151] hover:bg-[#F9FAFB] transition cursor-pointer disabled:opacity-50"
              >
                <span>Save as Draft</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white rounded-xl border border-[#E5E7EB]">
            <div className="px-5 py-3.5 border-b border-[#F3F4F6]">
              <h4 className="text-xs font-semibold text-[#6B7280]">
                Published &amp; Draft Projects ({projectItems.length})
              </h4>
            </div>
            {projectItems.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#6B7280]">
                No custom project overrides published yet. Website displays default catalog.
              </div>
            ) : (
              <ul className="divide-y divide-[#F3F4F6]">
                {projectItems.map((item, idx) => {
                  const val = item.value as Record<string, string>;
                  return (
                    <li
                      key={item.key}
                      onClick={() => setPreviewItem(item)}
                      className="p-4 flex items-center gap-3 hover:bg-[#F9FAFB] transition cursor-pointer"
                    >
                      {val.imageUrl && (
                        <div className="w-11 h-11 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] overflow-hidden shrink-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={val.imageUrl} alt={val.title} className="w-full h-full object-cover" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-xs sm:text-sm text-black truncate">
                            {val.title}
                          </span>
                          <StatusBadge status={val.status || "published"} />
                        </div>
                        <p className="text-xs text-[#6B7280] truncate">
                          {val.capacity} · {val.location}
                        </p>
                      </div>
                      <RowActionsMenu
                        label={`Actions for ${val.title || "project"}`}
                        items={buildItemActions(item, canManageProjects)}
                        openUpward={projectItems.length > 1 && idx >= projectItems.length - 1}
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Training Details Publisher */}
      {activeTab === "training" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white p-5 sm:p-6 rounded-xl border border-[#E5E7EB] space-y-4">
            <div className="pb-3 border-b border-[#F3F4F6]">
              <h3 className="font-heading font-bold text-sm sm:text-base text-black">
                Publish Technical Training Program
              </h3>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Update solar installation cohorts, technician masterclasses, and academy schedules.
              </p>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-[#333333] mb-1.5">
                  Cohort / Course Title *
                </label>
                <input
                  type="text"
                  placeholder="e.g. Certified Solar PV & Lithium Storage Installation Masterclass"
                  value={trainCohort}
                  onChange={(e) => setTrainCohort(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-[#333333] mb-1.5">
                    Course Duration
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 4 Weeks (Hands-on practicals)"
                    value={trainDuration}
                    onChange={(e) => setTrainDuration(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#333333] mb-1.5">
                    Tuition / Registration Fee
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. ₦150,000"
                    value={trainFee}
                    onChange={(e) => setTrainFee(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-[#333333] mb-1.5">
                    Venue / Facility Location
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Petfeb Technical Academy, Lagos"
                    value={trainLocation}
                    onChange={(e) => setTrainLocation(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#333333] mb-1.5">
                    Schedule &amp; Cycles
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Next Cohort: November 2026"
                    value={trainSchedule}
                    onChange={(e) => setTrainSchedule(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="p-4 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] space-y-3">
                <label className="block font-semibold text-[#333333]">
                  Training / Academy Feature Image
                </label>

                <AdminImageDropzone
                  category="training"
                  compact
                  currentUrl={trainImageUrl || null}
                  altText={trainCohort || "Training workshop photo"}
                  emptyLabel="Click to browse or drag & drop a training photo"
                  onUploaded={(res) => {
                    setTrainImageUrl(res.url);
                  }}
                  onClear={() => {
                    setTrainImageUrl("");
                  }}
                />

                <div className="pt-2 border-t border-[#E5E7EB]">
                  <label className="block text-[11px] font-medium text-[#6B7280] mb-1">
                    Or enter external Image URL
                  </label>
                  <input
                    type="text"
                    placeholder="https://... or /api/websitepic/training"
                    value={trainImageUrl}
                    onChange={(e) => setTrainImageUrl(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#333333] mb-1.5">
                  Practical Curriculum Focus
                </label>
                <textarea
                  rows={3}
                  placeholder="Inverter sizing, MPPT charge controllers, lithium battery banks, earthing, DC protection…"
                  value={trainCurriculum}
                  onChange={(e) => setTrainCurriculum(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-4 border-t border-[#F3F4F6]">
              <button
                type="button"
                disabled={isPending}
                onClick={() => handlePublishTraining("published")}
                className="no-btn-slide inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-[#47701E] text-white hover:bg-[#3B5E18] transition cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 size={15} />
                <span>Publish Training Details</span>
              </button>

              <button
                type="button"
                disabled={isPending}
                onClick={() => handlePublishTraining("draft")}
                className="no-btn-slide inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium bg-white border border-[#E5E7EB] text-[#374151] hover:bg-[#F9FAFB] transition cursor-pointer disabled:opacity-50"
              >
                <span>Save as Draft</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white rounded-xl border border-[#E5E7EB]">
            <div className="px-5 py-3.5 border-b border-[#F3F4F6]">
              <h4 className="text-xs font-semibold text-[#6B7280]">
                Active Training Programs ({trainingItems.length})
              </h4>
            </div>
            {trainingItems.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#6B7280]">
                No custom training overrides published yet. Website displays standard curriculum.
              </div>
            ) : (
              <ul className="divide-y divide-[#F3F4F6]">
                {trainingItems.map((item, idx) => {
                  const val = item.value as Record<string, string>;
                  return (
                    <li
                      key={item.key}
                      onClick={() => setPreviewItem(item)}
                      className="p-4 flex items-center gap-3 hover:bg-[#F9FAFB] transition cursor-pointer"
                    >
                      {val.imageUrl && (
                        <div className="w-11 h-11 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] overflow-hidden shrink-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={val.imageUrl} alt={val.cohortName} className="w-full h-full object-cover" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-xs sm:text-sm text-black truncate">
                            {val.cohortName}
                          </span>
                          <StatusBadge status={val.status || "published"} />
                        </div>
                        <p className="text-xs text-[#6B7280] truncate">
                          {val.duration} · {val.fee}
                        </p>
                      </div>
                      <RowActionsMenu
                        label={`Actions for ${val.cohortName || "training program"}`}
                        items={buildItemActions(item, canManageTraining)}
                        openUpward={trainingItems.length > 1 && idx >= trainingItems.length - 1}
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Quick-View Modal for Projects & Training Items */}
      <Dialog
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        title={
          previewItem?.key.startsWith("training.")
            ? String((previewItem.value as Record<string, string>).cohortName || "Training Program")
            : String((previewItem?.value as Record<string, string>)?.title || "Showcase Project")
        }
        subtitle={previewItem?.key}
        size="lg"
      >
        {previewItem && (() => {
          const val = previewItem.value as Record<string, string>;
          const isTraining = previewItem.key.startsWith("training.");
          return (
            <div className="space-y-4">
              {val.imageUrl && (
                <div className="aspect-video rounded-xl border border-[#E5E7EB] overflow-hidden bg-[#F9FAFB]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={val.imageUrl}
                    alt={val.title || val.cohortName || "Preview"}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 border border-[#E5E7EB] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E5E7EB] bg-[#F9FAFB]">
                <div className="p-3">
                  <p className="text-[11px] text-[#6B7280]">
                    {isTraining ? "Duration" : "Category"}
                  </p>
                  <p className="text-xs font-semibold text-black mt-0.5">
                    {isTraining ? val.duration : val.category}
                  </p>
                </div>
                <div className="p-3">
                  <p className="text-[11px] text-[#6B7280]">
                    {isTraining ? "Fee" : "Capacity"}
                  </p>
                  <p className="text-xs font-semibold text-black mt-0.5">
                    {isTraining ? val.fee : val.capacity}
                  </p>
                </div>
                <div className="p-3">
                  <p className="text-[11px] text-[#6B7280]">Location</p>
                  <p className="text-xs font-semibold text-black mt-0.5">{val.location || "—"}</p>
                </div>
              </div>

              {(val.summary || val.curriculum) && (
                <div className="rounded-xl border border-[#E5E7EB] p-3.5 text-xs text-[#374151] leading-relaxed">
                  {val.summary || val.curriculum}
                </div>
              )}

              {val.impact && (
                <div className="rounded-xl border border-[#D4E8BE] bg-[#F1F7EA] p-3.5 text-xs text-[#23410C]">
                  <strong>Measured Impact:</strong> {val.impact}
                </div>
              )}

              {(isTraining ? canManageTraining : canManageProjects) && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E5E7EB]">
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => setConfirmDeleteItem(previewItem)}
                    className="no-btn-slide inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#FEF2F2] text-[#B3261E] border border-[#FECACA] hover:bg-[#FEE2E2] transition cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 size={13} />
                    <span>Delete</span>
                  </button>

                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleToggleStatus(previewItem)}
                    className={`no-btn-slide inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                      val.status === "draft"
                        ? "bg-[#47701E] text-white hover:bg-[#3B5E18]"
                        : "bg-white border border-[#D1D5DB] text-[#374151] hover:bg-[#F9FAFB]"
                    }`}
                  >
                    {val.status === "draft" ? (
                      <>
                        <Globe size={13} />
                        <span>Publish</span>
                      </>
                    ) : (
                      <>
                        <EyeOff size={13} />
                        <span>Unpublish</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          );
        })()}
      </Dialog>

      <ConfirmActionDialog
        open={Boolean(confirmDeleteItem)}
        onClose={() => setConfirmDeleteItem(null)}
        title={`Delete "${
          confirmDeleteItem?.key.startsWith("training.")
            ? String((confirmDeleteItem.value as Record<string, string>).cohortName || "training program")
            : String((confirmDeleteItem?.value as Record<string, string>)?.title || "project")
        }"?`}
        description="This permanently removes this entry from the website and cannot be undone."
        confirmLabel="Delete"
        variant="danger"
        onConfirm={async () => {
          if (!confirmDeleteItem) return;
          const res = await deleteOtherUpdateAction(confirmDeleteItem.key);
          if (res.error) {
            showToast(res.error, "error");
            return;
          }
          showToast(
            confirmDeleteItem.key.startsWith("training.")
              ? "Training program deleted."
              : "Project deleted.",
            "success"
          );
          if (previewItem?.key === confirmDeleteItem.key) {
            setPreviewItem(null);
          }
          setConfirmDeleteItem(null);
          router.refresh();
        }}
      />
    </div>
  );
}
