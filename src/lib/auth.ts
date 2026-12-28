import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

/** The signed-in user and their profile, or null. Cached per request. */
export const getSession = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single<Profile>();

  if (!profile) return null;
  return { user, profile };
});

/** For member pages. Any signed-in account; check `profile.status` for approval. */
export async function requireUser(next = "/") {
  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(next)}`);
  return session;
}

/** For the admin panel. Sends anyone who isn't an approved admin to the admin login. */
export async function requireAdmin() {
  const session = await getSession();
  if (!session) redirect("/admin/login");
  // Signed in, but not an admin: say so instead of just asking them to sign in again.
  if (session.profile.role !== "admin" || session.profile.status !== "approved") {
    redirect("/admin/login?reason=denied");
  }
  return session;
}

/** Only allow same-site relative redirects after login. */
export function safeNext(value: FormDataEntryValue | null, fallback: string) {
  const next = typeof value === "string" ? value : "";
  return next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}
