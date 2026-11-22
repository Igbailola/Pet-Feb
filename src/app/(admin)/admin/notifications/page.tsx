import { requireStaff } from "@/lib/session";
import { getAttentionQueue } from "@/lib/attention-queue";
import { NotificationsList } from "@/components/admin/notifications-list";
import { PageHeader } from "@/components/admin/ui";

export const metadata = {
  title: "Notifications - Pet-Feb Solar Admin",
};

export default async function AdminNotificationsPage() {
  const user = await requireStaff();
  const tasks = await getAttentionQueue(user);

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Notifications"
        description="Operational attention items requiring staff action across your assigned sections."
      />

      <NotificationsList user={user} tasks={tasks} />
    </div>
  );
}
