import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/public-data";
import { DEV_EMAIL_BYPASS_COOKIE } from "@/lib/dev-email-bypass";
import { handleAuthConfirmRequest } from "@/lib/auth-confirm";

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);

  const result = await handleAuthConfirmRequest({
    searchParams: requestUrl.searchParams,
    supabaseConfigured: isSupabaseConfigured(),
    createSupabase: async () => {
      const supabase = await createClient();
      return {
        auth: supabase.auth,
        isUserStaff: async (userId: string) => {
          const { data } = await supabase
            .from("profiles")
            .select("is_staff")
            .eq("id", userId)
            .maybeSingle();
          return Boolean(data?.is_staff);
        },
      };
    },
  });

  const redirectRes = NextResponse.redirect(
    new URL(result.redirectPath, requestUrl.origin)
  );
  if (result.clearDevBypassCookie) {
    redirectRes.cookies.delete(DEV_EMAIL_BYPASS_COOKIE);
  }
  return redirectRes;
}
