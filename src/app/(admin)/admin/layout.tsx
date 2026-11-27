import { headers } from "next/headers";
import { requireStaff } from "@/lib/session";
import { AdminShell } from "@/components/admin/admin-shell";
import {
  AdminDeviceGuard,
  AdminMobileRestricted,
} from "@/components/admin/admin-mobile-restricted";
import { ToastProvider } from "@/components/admin/toast";
import { getAttentionQueue } from "@/lib/attention-queue";
import { isMobileAdminDeviceFromHeaders } from "@/lib/admin-device";

export const metadata = {
  title: "Pet-Feb Solar — Admin Portal",
  robots: { index: false, follow: false },
};

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireStaff();
  const headersList = await headers();

  // Application-level server device check: never execute dashboard queries or
  // render admin dashboard markup when accessed from a mobile handset UA.
  if (isMobileAdminDeviceFromHeaders(headersList)) {
    return <AdminMobileRestricted showSignOut />;
  }

  const attentionTasks = await getAttentionQueue(user);

  return (
    <AdminDeviceGuard serverIsMobile={false} showSignOut>
      <ToastProvider>
        <AdminShell
          user={user}
          attentionCount={attentionTasks.length}
          attentionTasks={attentionTasks}
        >
          {children}
        </AdminShell>
      </ToastProvider>
    </AdminDeviceGuard>
  );
}
