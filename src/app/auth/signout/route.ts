import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ACTIVITY_COOKIE } from "@/lib/session-policy";

// Where the idle timer in the browser sends someone when their time is up.
// POST only, so another site can't sign people out with a link or an image.
export async function POST(request: NextRequest) {
  const form = await request.formData();
  const admin = form.get("area") === "admin";

  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });

  const url = new URL(admin ? "/admin/login" : "/login", request.nextUrl.origin);
  url.searchParams.set("reason", "idle");
  const response = NextResponse.redirect(url, { status: 303 });
  response.cookies.delete(ACTIVITY_COOKIE);
  return response;
}
