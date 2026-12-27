// When a signed-in session ends on its own: after a stretch of inactivity, or after a fixed
// time however active it is. Used by the proxy (enforcement) and the idle warning (in the browser).
// No Next.js imports, so it runs anywhere and is easy to test.

/** Sign out after this long with no activity. Admins hold more data, so their limit is shorter. */
export const IDLE_LIMIT_MINUTES = { member: 30, admin: 15 } as const;
/** Sign in again after this long, however active the session has been. */
export const MAX_SESSION_DAYS = 7;
/** The browser reports activity to the server at most this often. */
export const HEARTBEAT_SECONDS = 60;
/** The warning shows this long before an idle sign-out. */
export const WARNING_SECONDS = 60;

export const ACTIVITY_COOKIE = "ss_activity";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export type Area = keyof typeof IDLE_LIMIT_MINUTES;
export type Activity = {
  sessionId: string;
  startedAt: number;
  lastActive: number;
};
export type Verdict = "active" | "idle" | "expired";

export const idleLimitMs = (area: Area) => IDLE_LIMIT_MINUTES[area] * MINUTE;
export const maxSessionMs = () => MAX_SESSION_DAYS * DAY;

/**
 * Whether a session may continue.
 * `activity` is what the signed cookie says, or null if there is none (or it was tampered with);
 * `signedInAt` comes from the verified login token when Supabase provides it.
 */
export function judge({
  activity,
  sessionId,
  signedInAt,
  now,
  area,
}: {
  activity: Activity | null;
  sessionId: string;
  signedInAt: number | null;
  now: number;
  area: Area;
}): { verdict: Verdict; next: Activity } {
  const known = activity && activity.sessionId === sessionId ? activity : null;
  // Without a trustworthy cookie, assume the last activity was the login itself:
  // a fresh login carries on, and deleting the cookie can't extend an old session.
  const startedAt = signedInAt ?? known?.startedAt ?? now;
  const lastActive = known ? Math.max(known.lastActive, startedAt) : startedAt;

  let verdict: Verdict = "active";
  if (now - startedAt > maxSessionMs()) verdict = "expired";
  else if (now - lastActive > idleLimitMs(area)) verdict = "idle";

  return { verdict, next: { sessionId, startedAt, lastActive: now } };
}

// ---------------------------------------------------------------------------
// The activity cookie: "<sessionId>.<startedAt>.<lastActive>.<signature>", signed with
// HMAC-SHA256 so it can't be edited to stretch a session.
// ---------------------------------------------------------------------------

const encoder = new TextEncoder();

async function hmac(secret: string, data: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, encoder.encode(data)),
  );
  return btoa(String.fromCharCode(...sig))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/** Compares without stopping at the first difference, so timing doesn't reveal the signature. */
function sameText(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function sealActivity(a: Activity, secret: string) {
  const body = `${a.sessionId}.${a.startedAt}.${a.lastActive}`;
  return `${body}.${await hmac(secret, body)}`;
}

export async function openActivity(
  value: string | undefined,
  secret: string,
): Promise<Activity | null> {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 4) return null;
  const [sessionId, started, last, sig] = parts;
  if (!sameText(sig, await hmac(secret, `${sessionId}.${started}.${last}`)))
    return null;
  const startedAt = Number(started);
  const lastActive = Number(last);
  if (!Number.isFinite(startedAt) || !Number.isFinite(lastActive)) return null;
  return { sessionId, startedAt, lastActive };
}

/** The login time from a Supabase token's `amr` claim, in milliseconds, if it has one. */
export function signedInAtFrom(
  claims: { amr?: unknown } | null | undefined,
): number | null {
  const amr = Array.isArray(claims?.amr) ? claims.amr : [];
  const times = amr
    .map((e) =>
      typeof e === "object" && e && "timestamp" in e
        ? Number((e as { timestamp: unknown }).timestamp)
        : NaN,
    )
    .filter(Number.isFinite);
  return times.length ? Math.max(...times) * 1000 : null;
}
