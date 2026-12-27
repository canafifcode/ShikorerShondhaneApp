import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseCookieOptions } from "@/lib/supabase/cookie-options";
import {
  ACTIVITY_COOKIE,
  judge,
  maxSessionMs,
  openActivity,
  sealActivity,
  signedInAtFrom,
  type Area,
} from "@/lib/session-policy";

// Paths that need a signed-in user. Role checks (admin, approved member)
// happen in the layouts, which can read the database.
const MEMBER_PATHS = ["/tree", "/people", "/account"];
const ADMIN_LOGIN = "/admin/login";
const under = (pathname: string, paths: string[]) => paths.some((p) => pathname === p || pathname.startsWith(p + "/"));

/** Signs the activity cookie. Required in production; a fixed stand-in keeps development simple. */
function sessionSecret() {
  const secret = process.env.SESSION_SECRET;
  if (secret && secret.length >= 32) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("Set SESSION_SECRET (32+ random characters) to run the site. See README → Security.");
  }
  return "development-only-session-secret-not-for-production";
}

/** Prefetches and similar background requests aren't someone using the site. */
function isUserActivity(request: NextRequest) {
  const h = request.headers;
  return !(h.get("next-router-prefetch") || h.get("purpose") === "prefetch" || h.get("sec-purpose")?.includes("prefetch"));
}

export async function proxy(request: NextRequest) {
  // Checked on every request so a missing secret shows up at once, not only for signed-in visitors.
  const secret = sessionSecret();
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookieOptions: supabaseCookieOptions,
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
          Object.entries(headers ?? {}).forEach(([key, value]) =>
            response.headers.set(key, value),
          );
        },
      },
    },
  );

  // Refreshes the session cookie when needed, and verifies the token. Do not remove.
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;

  const { pathname } = request.nextUrl;
  const isAdminArea = pathname.startsWith("/admin") && pathname !== ADMIN_LOGIN;
  const isMemberArea = under(pathname, MEMBER_PATHS);
  const area: Area = pathname.startsWith("/admin") ? "admin" : "member";

  // Sessions end after a stretch of inactivity, and after a fixed time however active.
  if (claims) {
    const { verdict, next } = judge({
      activity: await openActivity(request.cookies.get(ACTIVITY_COOKIE)?.value, secret),
      sessionId: String(claims.session_id ?? claims.sub),
      signedInAt: signedInAtFrom(claims),
      now: Date.now(),
      area,
    });

    if (verdict !== "active") {
      await supabase.auth.signOut({ scope: "local" }); // also revokes this session's refresh token
      const url = request.nextUrl.clone();
      url.pathname = area === "admin" ? ADMIN_LOGIN : "/login";
      url.search = `?reason=${verdict}${isAdminArea || isMemberArea ? `&next=${encodeURIComponent(pathname)}` : ""}`;
      const redirect = NextResponse.redirect(url);
      response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
      redirect.cookies.delete(ACTIVITY_COOKIE);
      return privateResponse(redirect);
    }

    if (isUserActivity(request)) {
      response.cookies.set(ACTIVITY_COOKIE, await sealActivity(next, secret), {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: Math.ceil(maxSessionMs() / 1000),
      });
    }
  } else if (request.cookies.has(ACTIVITY_COOKIE)) {
    response.cookies.delete(ACTIVITY_COOKIE);
  }

  if (!claims && (isAdminArea || isMemberArea)) {
    const url = request.nextUrl.clone();
    url.pathname = isAdminArea ? ADMIN_LOGIN : "/login";
    url.search = `?next=${encodeURIComponent(pathname)}`;
    return NextResponse.redirect(url);
  }

  // Signed-in pages and anything personal: never stored by the browser or shared caches
  // (so Back after signing out shows nothing), and never indexed by search engines.
  if (claims || isAdminArea || isMemberArea || pathname.startsWith("/auth")) privateResponse(response);
  return response;
}

function privateResponse(response: NextResponse) {
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
