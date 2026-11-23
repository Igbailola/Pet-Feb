import { requireSection } from "@/lib/require-section";
import { hasPermission } from "@/lib/rbac";
import { createClient } from "@/lib/supabase/server";
import { TestimonialsList } from "@/components/admin/testimonials-list";

export default async function TestimonialsPage() {
  const viewer = await requireSection("testimonials");
  const supabase = await createClient();
  const { data } = await supabase.from("testimonials").select("*").order("created_at", { ascending: false });
  return (
    <TestimonialsList
      testimonials={data ?? []}
      canCreate={hasPermission(viewer.permissions, "testimonials.create", viewer.isSuperAdmin)}
      canEdit={hasPermission(viewer.permissions, "testimonials.edit", viewer.isSuperAdmin)}
      canDelete={hasPermission(viewer.permissions, "testimonials.delete", viewer.isSuperAdmin)}
    />
  );
}
