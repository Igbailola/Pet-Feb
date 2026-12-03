"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createBlogPost, updateBlogPost, type ActionResult } from "@/app/actions/blog";
import { PageHeader, FormField, useUnsavedChanges } from "./ui";
import { AdminImageDropzone } from "./admin-image-dropzone";
import { useToast } from "./toast";
import { Select } from "@/components/ui/select";
import { ArrowLeft, CheckCircle2 } from "lucide-react";

type Post = {
  id: string;
  title: string;
  slug: string;
  cover_image: string | null;
  body: string;
  category: string | null;
  status: string;
  published_at: string | null;
};

export function BlogPostForm({ post }: { post?: Post }) {
  const isEdit = !!post;
  const router = useRouter();
  const { showToast } = useToast();

  const [isDirty, setIsDirty] = useState(false);
  useUnsavedChanges(isDirty);

  const action = isEdit ? updateBlogPost : createBlogPost;
  const [, formAction, pending] = useActionState<ActionResult, FormData>(async (prev, fd) => {
    const result = await action(prev, fd);
    if (result.success) {
      showToast(isEdit ? "Blog post updated successfully" : "Blog post created successfully", "success");
      setIsDirty(false);
      if (!isEdit) {
        router.push("/admin/blog");
      } else {
        router.refresh();
      }
    } else if (result.error) {
      showToast(result.error, "error");
    }
    return result;
  }, {});
  const [statusVal, setStatusVal] = useState<"draft" | "published">(post?.status === "published" ? "published" : "draft");
  const [coverUrl, setCoverUrl] = useState(post?.cover_image ?? "");

  return (
    <div>
      <PageHeader
        title={isEdit ? `Edit: ${post.title}` : "New journal post"}
        description={isEdit ? `Slug: ${post.slug}` : "Draft or publish an informational article"}
        breadcrumbs={[
          { label: "Journal", href: "/admin/blog" },
          { label: isEdit ? `Edit: ${post.title}` : "New journal post" },
        ]}
        action={
          <Link
            href="/admin/blog"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#3F6B1A] hover:underline"
          >
            <ArrowLeft size={16} /> Back to journal
          </Link>
        }
      />

      <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 sm:p-6 mb-6">
        <form
          action={formAction}
          onChange={() => setIsDirty(true)}
          className="space-y-4"
        >
          {isEdit && <input type="hidden" name="id" value={post.id} />}
          <input type="hidden" name="cover_image" value={coverUrl} />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
              label="Article Title"
              name="title"
              defaultValue={post?.title}
              required
              placeholder="e.g. How to size a home solar system in Nigeria"
            />
            <FormField
              label="URL Slug"
              name="slug"
              defaultValue={post?.slug}
              required
              placeholder="e.g. how-to-size-solar-system"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField
              label="Category"
              name="category"
              defaultValue={post?.category ?? ""}
              placeholder="e.g. Solar Guides"
            />
            <FormField label="Status" name="status">
              <Select
                id="status"
                name="status"
                value={statusVal}
                onChange={(e) => setStatusVal(e.target.value as "draft" | "published")}
                className="w-full rounded-lg border border-[#8A8A8A] px-4 py-2.5 text-sm text-[#333] focus:outline-none focus:ring-2 focus:ring-[#7BB042] focus:border-transparent transition bg-white"
              >
                <option value="draft">Draft</option>
                <option value="published">Published</option>
              </Select>
            </FormField>
            <FormField
              label="Publish Date"
              name="published_at"
              type="datetime-local"
              defaultValue={post?.published_at ? post.published_at.slice(0, 16) : ""}
            />
          </div>

          <FormField
            label="Article Body"
            name="body"
            type="textarea"
            defaultValue={post?.body}
            placeholder="Write your article content here…"
          />

          <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-[#F2F2F2]">
            <button
              type="submit"
              onClick={() => setStatusVal("published")}
              disabled={pending}
              className="no-btn-slide inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs sm:text-sm font-semibold bg-[#47701E] text-white hover:bg-[#3B5E18] transition cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 size={16} />
              <span>{isEdit ? "Publish Changes" : "Publish Blog Post"}</span>
            </button>
            <button
              type="submit"
              onClick={() => setStatusVal("draft")}
              disabled={pending}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-white border border-[#D9D9D9] text-[#333] hover:bg-[#F2F2F2] transition cursor-pointer disabled:opacity-50"
            >
              <span>Save as Draft</span>
            </button>
            <Link
              href="/admin/blog"
              className="px-4 py-2 text-xs sm:text-sm font-semibold text-[#5C5C5C] hover:bg-[#F2F2F2] rounded-lg transition"
            >
              Cancel
            </Link>
          </div>
        </form>
      </div>

      {/* Cover image upload */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 sm:p-6">
        <h2 className="text-lg font-bold text-black mb-1" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
          Cover Image
        </h2>
        <p className="text-xs text-[#767676] mb-4">
          Upload a feature banner for the post (auto-converted and optimised on upload)
        </p>

        <AdminImageDropzone
          category="blog"
          currentUrl={coverUrl || null}
          altText={post?.title || "Blog cover preview"}
          emptyLabel="Click to browse or drag & drop cover image"
          onUploaded={(res) => {
            setCoverUrl(res.url);
            setIsDirty(true);
          }}
          onClear={() => {
            setCoverUrl("");
            setIsDirty(true);
          }}
        />
      </div>
    </div>
  );
}
