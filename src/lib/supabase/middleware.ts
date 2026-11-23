import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  STAFF_SESSION_VERSION_COOKIE,
  verifyStaffSessionVersion,
} from "@/lib/staff-session-token";

function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey || typeof url !== "string" || typeof anonKey !== "string") {
    return false;
  }
  const trimmed = url.trim();
  if (
    trimmed === "" ||
    trimmed.includes("YOUR_PROJECT_REF") ||
    trimmed.includes("your_project_ref") ||
    trimmed.includes("example.com") ||
    (!trimmed.startsWith("http://") && !trimmed.startsWith("https://"))
  ) {
    return false;
  }
  return true;
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  if (!isSupabaseConfigured()) {
    if (request.nextUrl.pathname.startsWith("/admin")) {
      const url = request.nextUrl.clone();
      url.pathname = "/staff/login";
      url.searchParams.set("next", request.nextUrl.pathname);
      return NextResponse.redirect(url);
    }
    return supabaseResponse;
  }

  try {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value }) =>
              request.cookies.set(name, value),
            );
            supabaseResponse = NextResponse.next({ request });
            cookiesToSet.forEach(({ name, value, options }) =>
              supabaseResponse.cookies.set(name, value, options),
            );
          },
        },
      },
    );

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (request.nextUrl.pathname.startsWith("/admin")) {
      if (!user) {
        const url = request.nextUrl.clone();
        url.pathname = "/staff/login";
        url.searchParams.set("next", request.nextUrl.pathname);
        return NextResponse.redirect(url);
      }

      // Immediately enforce account status, staff flag & session_version at request boundary
      const profRes = await supabase
        .from("profiles")
        .select("is_staff, account_status, session_version")
        .eq("id", user.id)
        .maybeSingle();

      if (!profRes.error && profRes.data) {
        const isStaff = Boolean(profRes.data.is_staff);
        const status = profRes.data.account_status as string | null | undefined;
        const dbSessionVersion =
          typeof profRes.data.session_version === "number" ? profRes.data.session_version : 1;

        const svCookie = request.cookies.get(STAFF_SESSION_VERSION_COOKIE)?.value;
        const svCheck = await verifyStaffSessionVersion(svCookie, user.id, dbSessionVersion);

        if (!isStaff || (status && status !== "active") || !svCheck.valid) {
          await supabase.auth.signOut();
          const url = request.nextUrl.clone();
          url.pathname = "/staff/login";
          url.searchParams.set(
            "reason",
            !isStaff
              ? "access_revoked"
              : status === "suspended"
              ? "suspended"
              : status && status !== "active"
              ? "inactive"
              : svCheck.reason === "missing_secret"
              ? "session_config_error"
              : "session_expired"
          );
          const redirectRes = NextResponse.redirect(url);
          redirectRes.cookies.delete(STAFF_SESSION_VERSION_COOKIE);
          return redirectRes;
        }
      } else if (!profRes.error && !profRes.data) {
        await supabase.auth.signOut();
        const url = request.nextUrl.clone();
        url.pathname = "/staff/login";
        url.searchParams.set("reason", "access_revoked");
        const redirectRes = NextResponse.redirect(url);
        redirectRes.cookies.delete(STAFF_SESSION_VERSION_COOKIE);
        return redirectRes;
      } else if (profRes.error) {
        const msg = (profRes.error.message || "").toLowerCase();
        const isMissingSessionColumn =
          profRes.error.code === "42703" ||
          ((msg.includes("session_version") || msg.includes("account_status")) &&
            (msg.includes("does not exist") || msg.includes("schema cache")));
        if (!isMissingSessionColumn) {
          await supabase.auth.signOut();
          const url = request.nextUrl.clone();
          url.pathname = "/staff/login";
          url.searchParams.set("reason", "access_revoked");
          const redirectRes = NextResponse.redirect(url);
          redirectRes.cookies.delete(STAFF_SESSION_VERSION_COOKIE);
          return redirectRes;
        }
        // Fallback strictly limited to pre-migration missing session_version/account_status columns
        const fallbackProf = await supabase
          .from("profiles")
          .select("is_staff")
          .eq("id", user.id)
          .maybeSingle();
        if (fallbackProf.error || !fallbackProf.data || fallbackProf.data.is_staff !== true) {
          await supabase.auth.signOut();
          const url = request.nextUrl.clone();
          url.pathname = "/staff/login";
          url.searchParams.set("reason", "access_revoked");
          const redirectRes = NextResponse.redirect(url);
          redirectRes.cookies.delete(STAFF_SESSION_VERSION_COOKIE);
          return redirectRes;
        }
      }
    }
  } catch (error) {
    console.error("Supabase middleware error:", error);
    if (request.nextUrl.pathname.startsWith("/admin")) {
      const url = request.nextUrl.clone();
      url.pathname = "/staff/login";
      url.searchParams.set("next", request.nextUrl.pathname);
      return NextResponse.redirect(url);
    }
  }

  return supabaseResponse;
}
