"use client";

import { useState, useRef, useTransition } from "react";
import {
  FolderKanban,
  GraduationCap,
  CheckCircle2,
  ImageIcon,
  X,
} from "lucide-react";
import { publishProjectAction, publishTrainingAction } from "@/app/actions/other-updates";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "./toast";
import { StatusBadge } from "./ui";
import { Select } from "@/components/ui/select";

export type PublishedItem = {
  key: string;
  value: Record<string, unknown>;
};

interface OtherUpdatesEditorProps {
  existingItems: PublishedItem[];
}

export function OtherUpdatesEditor({ existingItems }: OtherUpdatesEditorProps) {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<"projects" | "training">("projects");
  const [previewItem, setPreviewItem] = useState<PublishedItem | null>(null);
  const [isPending, startTransition] = useTransition();

  // Project state
  const [projTitle, setProjTitle] = useState("");
  const [projCategory, setProjCategory] = useState("Commercial Solar");
  const [projCapacity, setProjCapacity] = useState("");
  const [projLocation, setProjLocation] = useState("");
  const [projSummary, setProjSummary] = useState("");
  const [projImpact, setProjImpact] = useState("");
  const [projImageUrl, setProjImageUrl] = useState("");
  const [projImageFile, setProjImageFile] = useState<File | null>(null);
  const [projImagePreview, setProjImagePreview] = useState<string | null>(null);
  const projFileRef = useRef<HTMLInputElement>(null);

  // Training state
  const [trainCohort, setTrainCohort] = useState("");
  const [trainDuration, setTrainDuration] = useState("4 Weeks Hands-on");
  const [trainFee, setTrainFee] = useState("₦150,000 (Includes Tooling Kit)");
  const [trainLocation, setTrainLocation] = useState("Petfeb Technical Academy, Nigeria");
  const [trainSchedule, setTrainSchedule] = useState("Weekend & Weekday Options Available");
  const [trainCurriculum, setTrainCurriculum] = useState("");
  const [trainImageUrl, setTrainImageUrl] = useState("");
  const [trainImageFile, setTrainImageFile] = useState<File | null>(null);
  const [trainImagePreview, setTrainImagePreview] = useState<string | null>(null);
  const trainFileRef = useRef<HTMLInputElement>(null);

  const handleProjFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && file.type.startsWith("image/")) {
      setProjImageFile(file);
      setProjImagePreview(URL.createObjectURL(file));
    }
  };

  const clearProjFile = () => {
    setProjImageFile(null);
    setProjImagePreview(null);
    if (projFileRef.current) projFileRef.current.value = "";
  };

  const handleTrainFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && file.type.startsWith("image/")) {
      setTrainImageFile(file);
      setTrainImagePreview(URL.createObjectURL(file));
    }
  };

  const clearTrainFile = () => {
    setTrainImageFile(null);
    setTrainImagePreview(null);
    if (trainFileRef.current) trainFileRef.current.value = "";
  };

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
      if (projImageFile) {
        fd.append("image_file", projImageFile);
      }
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
        clearProjFile();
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
      if (trainImageFile) {
        fd.append("image_file", trainImageFile);
      }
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
        clearTrainFile();
      }
    });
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

                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                  <div className="w-14 h-14 rounded-lg bg-white border border-[#E5E7EB] flex items-center justify-center overflow-hidden shrink-0">
                    {projImagePreview ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={projImagePreview} alt="Preview" className="w-full h-full object-cover" />
                    ) : projImageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={projImageUrl} alt="URL preview" className="w-full h-full object-cover" />
                    ) : (
                      <ImageIcon size={20} className="text-[#9CA3AF]" />
                    )}
                  </div>

                  <div className="flex-1 w-full space-y-1">
                    <div className="flex items-center gap-2">
                      <input
                        ref={projFileRef}
                        type="file"
                        accept="image/*"
                        onChange={handleProjFileChange}
                        className="block w-full text-xs text-[#333333] file:mr-2.5 file:py-1.5 file:px-3 file:rounded-md file:border file:border-[#D1D5DB] file:text-xs file:font-medium file:bg-white file:text-[#374151] hover:file:bg-[#F3F4F6] file:cursor-pointer"
                      />
                      {(projImagePreview || projImageFile) && (
                        <button
                          type="button"
                          onClick={clearProjFile}
                          className="no-btn-slide p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                          title="Remove uploaded image"
                        >
                          <X size={15} />
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-[#6B7280]">
                      Upload JPG, PNG or WebP installation photo (up to 5MB)
                    </p>
                  </div>
                </div>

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

          <div className="lg:col-span-5 bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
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
                {projectItems.map((item) => {
                  const val = item.value as Record<string, string>;
                  return (
                    <li
                      key={item.key}
                      onClick={() => setPreviewItem(item)}
                      className="p-4 flex items-start gap-3 hover:bg-[#F9FAFB] transition cursor-pointer"
                    >
                      {val.imageUrl && (
                        <div className="w-11 h-11 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] overflow-hidden shrink-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={val.imageUrl} alt={val.title} className="w-full h-full object-cover" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-xs sm:text-sm text-black truncate">
                            {val.title}
                          </span>
                          <StatusBadge status={val.status || "published"} />
                        </div>
                        <p className="text-xs text-[#6B7280] truncate">
                          {val.capacity} · {val.location}
                        </p>
                      </div>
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

                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                  <div className="w-14 h-14 rounded-lg bg-white border border-[#E5E7EB] flex items-center justify-center overflow-hidden shrink-0">
                    {trainImagePreview ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={trainImagePreview} alt="Preview" className="w-full h-full object-cover" />
                    ) : trainImageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={trainImageUrl} alt="URL preview" className="w-full h-full object-cover" />
                    ) : (
                      <ImageIcon size={20} className="text-[#9CA3AF]" />
                    )}
                  </div>

                  <div className="flex-1 w-full space-y-1">
                    <div className="flex items-center gap-2">
                      <input
                        ref={trainFileRef}
                        type="file"
                        accept="image/*"
                        onChange={handleTrainFileChange}
                        className="block w-full text-xs text-[#333333] file:mr-2.5 file:py-1.5 file:px-3 file:rounded-md file:border file:border-[#D1D5DB] file:text-xs file:font-medium file:bg-white file:text-[#374151] hover:file:bg-[#F3F4F6] file:cursor-pointer"
                      />
                      {(trainImagePreview || trainImageFile) && (
                        <button
                          type="button"
                          onClick={clearTrainFile}
                          className="no-btn-slide p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                          title="Remove uploaded image"
                        >
                          <X size={15} />
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-[#6B7280]">
                      Upload workshop, cohort, or lab practical image (up to 5MB)
                    </p>
                  </div>
                </div>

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

          <div className="lg:col-span-5 bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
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
                {trainingItems.map((item) => {
                  const val = item.value as Record<string, string>;
                  return (
                    <li
                      key={item.key}
                      onClick={() => setPreviewItem(item)}
                      className="p-4 flex items-start gap-3 hover:bg-[#F9FAFB] transition cursor-pointer"
                    >
                      {val.imageUrl && (
                        <div className="w-11 h-11 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] overflow-hidden shrink-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={val.imageUrl} alt={val.cohortName} className="w-full h-full object-cover" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-xs sm:text-sm text-black truncate">
                            {val.cohortName}
                          </span>
                          <StatusBadge status={val.status || "published"} />
                        </div>
                        <p className="text-xs text-[#6B7280] truncate">
                          {val.duration} · {val.fee}
                        </p>
                      </div>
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
            </div>
          );
        })()}
      </Dialog>
    </div>
  );
}
