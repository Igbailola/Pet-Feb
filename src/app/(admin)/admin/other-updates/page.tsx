import { requireSection } from "@/lib/require-section";
import { hasAnyPermission } from "@/lib/rbac";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/admin/ui";
import { OtherUpdatesEditor, PublishedItem } from "@/components/admin/other-updates-editor";

export const dynamic = "force-dynamic";

export default async function OtherUpdatesPage() {
  const user = await requireSection("other_updates");
  const supabase = await createClient();

  const { data } = await supabase
    .from("site_content")
    .select("key, value, status")
    .or("key.like.project.%,key.like.training.%")
    .order("key");

  const existingItems: PublishedItem[] = (data ?? []).map((item) => {
    const val = (typeof item.value === "object" && item.value !== null ? item.value : {}) as Record<
      string,
      unknown
    >;
    return {
      key: String(item.key),
      value: {
        ...val,
        status: val.status ?? item.status ?? "published",
      },
    };
  });

  const canManageProjects = hasAnyPermission(
    user.permissions,
    ["projects.publish", "projects.edit", "cms.publish"],
    user.isSuperAdmin
  );
  const canManageTraining = hasAnyPermission(
    user.permissions,
    ["training.manage", "cms.publish"],
    user.isSuperAdmin
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Projects & Training"
        description="Publish solar installations, showcase projects, and technical training cohort details."
      />
      <OtherUpdatesEditor
        existingItems={existingItems}
        canManageProjects={canManageProjects}
        canManageTraining={canManageTraining}
      />
    </div>
  );
}
