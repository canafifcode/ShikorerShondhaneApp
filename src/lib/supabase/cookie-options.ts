import type { CookieOptionsWithName } from "@supabase/ssr";
import { MAX_SESSION_DAYS } from "@/lib/session-policy";

/**
 * Supabase's session cookies: HTTPS-only in production, not sent on cross-site requests,
 * and gone after the longest a session may last (the proxy also ends idle sessions sooner).
 * They can't be httpOnly: the browser client reads them for direct-to-storage uploads.
 */
export const supabaseCookieOptions: CookieOptionsWithName = {
  path: "/",
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  maxAge: MAX_SESSION_DAYS * 24 * 60 * 60,
};
