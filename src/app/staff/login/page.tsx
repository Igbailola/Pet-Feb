import { Suspense } from "react";
import { headers } from "next/headers";
import { isMobileAdminDeviceFromHeaders } from "@/lib/admin-device";
import { AdminDeviceGuard } from "@/components/admin/admin-mobile-restricted";
import { StaffLoginForm } from "@/components/admin/staff-login-form";

export const metadata = {
  title: "Staff Sign In | Pet-Feb Admin Portal",
  robots: { index: false, follow: false },
};

export default async function StaffLoginPage() {
  const headersList = await headers();
  const serverIsMobile = isMobileAdminDeviceFromHeaders(headersList);

  return (
    <AdminDeviceGuard serverIsMobile={serverIsMobile} showSignOut={false}>
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-[#F8F8F8] text-sm text-[#5C5C5C]">
            Loading sign-in portal…
          </div>
        }
      >
        <StaffLoginForm />
      </Suspense>
    </AdminDeviceGuard>
  );
}
