"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createTestimonial, updateTestimonial, type ActionResult } from "@/app/actions/testimonials";
import { PageHeader, FormField, useUnsavedChanges } from "./ui";
import { AdminImageDropzone } from "./admin-image-dropzone";
import { useToast } from "./toast";
import { Select } from "@/components/ui/select";
import { ArrowLeft, CheckCircle2 } from "lucide-react";

type Testimonial = {
  id: string;
  author_name: string;
  author_role: string | null;
  message: string;
  photo_url: string | null;
  status: string;
};

export function TestimonialForm({ testimonial }: { testimonial?: Testimonial }) {
  const isEdit = !!testimonial;
  const router = useRouter();
  const { showToast } = useToast();

  const [isDirty, setIsDirty] = useState(false);
  useUnsavedChanges(isDirty);

  const action = isEdit ? updateTestimonial : createTestimonial;
  const [, formAction, pending] = useActionState<ActionResult, FormData>(async (prev, fd) => {
    const result = await action(prev, fd);
    if (result.success) {
      showToast(isEdit ? "Testimonial updated successfully" : "Testimonial created successfully", "success");
      setIsDirty(false);
      if (!isEdit) {
        router.push("/admin/testimonials");
      } else {
        router.refresh();
      }
    } else if (result.error) {
      showToast(result.error, "error");
    }
    return result;
  }, {});
  const [statusVal, setStatusVal] = useState<"published" | "hidden">(testimonial?.status === "published" ? "published" : "hidden");
  const [photoUrl, setPhotoUrl] = useState(testimonial?.photo_url ?? "");

  return (
    <div>
      <PageHeader
        title={isEdit ? `Edit: ${testimonial.author_name}` : "New testimonial"}
        description={isEdit ? "Update client review" : "Add customer testimonial to display on the site"}
        breadcrumbs={[
          { label: "Testimonials", href: "/admin/testimonials" },
          { label: isEdit ? `Edit: ${testimonial.author_name}` : "New testimonial" },
        ]}
        action={
          <Link
            href="/admin/testimonials"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#3F6B1A] hover:underline"
          >
            <ArrowLeft size={16} /> Back to testimonials
          </Link>
        }
      />

      <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 sm:p-6 mb-6">
        <form
          action={formAction}
          onChange={() => setIsDirty(true)}
          className="space-y-4"
        >
          {isEdit && <input type="hidden" name="id" value={testimonial.id} />}
          <input type="hidden" name="photo_url" value={photoUrl} />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
              label="Author Name"
              name="author_name"
              defaultValue={testimonial?.author_name}
              required
              placeholder="e.g. Chioma Adeyemi"
            />
            <FormField
              label="Role or Location"
              name="author_role"
              defaultValue={testimonial?.author_role ?? ""}
              placeholder="e.g. Homeowner, Lekki Phase 1"
            />
          </div>

          <FormField
            label="Testimonial Message"
            name="message"
            type="textarea"
            defaultValue={testimonial?.message}
            required
            placeholder="What the customer said about Petfeb products and solar installation…"
          />

          <FormField label="Display Status" name="status">
            <Select
              id="status"
              name="status"
              value={statusVal}
              onChange={(e) => setStatusVal(e.target.value as "published" | "hidden")}
              className="w-full rounded-lg border border-[#8A8A8A] px-4 py-2.5 text-sm text-[#333] focus:outline-none focus:ring-2 focus:ring-[#7BB042] focus:border-transparent transition bg-white"
            >
              <option value="hidden">Hidden / Draft</option>
              <option value="published">Published</option>
            </Select>
          </FormField>

          <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-[#F2F2F2]">
            <button
              type="submit"
              onClick={() => setStatusVal("published")}
              disabled={pending}
              className="no-btn-slide inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs sm:text-sm font-semibold bg-[#47701E] text-white hover:bg-[#3B5E18] transition cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 size={16} />
              <span>{isEdit ? "Publish Changes" : "Publish Testimonial"}</span>
            </button>
            <button
              type="submit"
              onClick={() => setStatusVal("hidden")}
              disabled={pending}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-white border border-[#D9D9D9] text-[#333] hover:bg-[#F2F2F2] transition cursor-pointer disabled:opacity-50"
            >
              <span>Save as Hidden</span>
            </button>
            <Link
              href="/admin/testimonials"
              className="px-4 py-2 text-xs sm:text-sm font-semibold text-[#5C5C5C] hover:bg-[#F2F2F2] rounded-lg transition"
            >
              Cancel
            </Link>
          </div>
        </form>
      </div>

      {/* Photo upload */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 sm:p-6">
        <h2 className="text-lg font-bold text-black mb-1" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
          Author Photo (Optional)
        </h2>
        <p className="text-xs text-[#767676] mb-4">
          Upload an avatar or headshot of the client (auto-optimised on upload)
        </p>

        <AdminImageDropzone
          category="testimonial"
          avatarCircle
          currentUrl={photoUrl || null}
          altText={testimonial?.author_name || "Author preview"}
          emptyLabel="Click to browse or drag & drop author photo"
          onUploaded={(res) => {
            setPhotoUrl(res.url);
            setIsDirty(true);
          }}
          onClear={() => {
            setPhotoUrl("");
            setIsDirty(true);
          }}
        />
      </div>
    </div>
  );
}
