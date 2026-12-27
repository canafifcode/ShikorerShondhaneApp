import { createBrowserClient } from "@supabase/ssr";
import { env } from "@/lib/env";
import { supabaseCookieOptions } from "./cookie-options";

/** Supabase client for Client Components (e.g. direct-to-storage uploads). */
export function createClient() {
  return createBrowserClient(env.supabaseUrl, env.supabaseKey, {
    cookieOptions: supabaseCookieOptions,
  });
}
