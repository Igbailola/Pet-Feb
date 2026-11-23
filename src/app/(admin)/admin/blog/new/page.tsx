import { requirePermission } from "@/lib/require-section";
import { BlogPostForm } from "@/components/admin/blog-form";

export default async function NewBlogPostPage() {
  await requirePermission("blog.create");
  return <BlogPostForm />;
}
