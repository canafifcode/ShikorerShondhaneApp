import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { env } from "@/lib/env";
import { supabaseCookieOptions } from "./cookie-options";

/** Supabase client for Server Components, Server Actions and Route Handlers. */
export async function createClient() {
  // The client reads the clock (session expiry) and the user's real cookies,
  // so it must only run for an actual request, never during prerendering.
  // Callers in Server Components must sit inside <Suspense> (or loading.tsx).
  await connection();
  const cookieStore = await cookies();

  return createServerClient(env.supabaseUrl, env.supabaseKey, {
    cookieOptions: supabaseCookieOptions,
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Called from a Server Component, where cookies are read-only.
          // The proxy refreshes the session, so this is safe to ignore.
        }
      },
    },
  });
}
