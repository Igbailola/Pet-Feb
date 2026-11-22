import { Suspense } from "react";
import { cookies } from "next/headers";
import { CustomerAccountClient } from "@/components/public/CustomerAccountClient";
import {
  DEV_EMAIL_BYPASS_COOKIE,
  isDevEmailVerificationBypassEnabled,
  verifyDevBypassToken,
} from "@/lib/dev-email-bypass";

export const dynamic = "force-dynamic";

export default async function CustomerAccountPage() {
  const devBypassAvailable = isDevEmailVerificationBypassEnabled();
  let initialDevBypassEmail: string | null = null;

  if (devBypassAvailable) {
    try {
      const cookieStore = await cookies();
      const rawToken = cookieStore.get(DEV_EMAIL_BYPASS_COOKIE)?.value;
      const ctx = verifyDevBypassToken(rawToken);
      if (ctx) {
        initialDevBypassEmail = ctx.email;
      }
    } catch {
      initialDevBypassEmail = null;
    }
  }

  return (
    <Suspense
      fallback={
        <div className="bg-[#FBF9F8] py-24 min-h-[65vh] font-sans text-center text-sm text-[#5C5C5C]">
          Loading customer account...
        </div>
      }
    >
      <CustomerAccountClient
        devBypassAvailable={devBypassAvailable}
        initialDevBypassEmail={initialDevBypassEmail}
      />
    </Suspense>
  );
}
