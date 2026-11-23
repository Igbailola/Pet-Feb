import { requireSection } from "@/lib/require-section";
import { hasPermission } from "@/lib/rbac";
import { createClient } from "@/lib/supabase/server";
import { BlogList } from "@/components/admin/blog-list";

export default async function BlogPage() {
  const viewer = await requireSection("blog");
  const supabase = await createClient();
  const { data: posts } = await supabase
    .from("blog_posts")
    .select("*")
    .order("created_at", { ascending: false });

  return (
    <BlogList
      posts={posts ?? []}
      canCreate={hasPermission(viewer.permissions, "blog.create", viewer.isSuperAdmin)}
      canEdit={hasPermission(viewer.permissions, "blog.edit", viewer.isSuperAdmin)}
      canDelete={hasPermission(viewer.permissions, "blog.delete", viewer.isSuperAdmin)}
    />
  );
}
