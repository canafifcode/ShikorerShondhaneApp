import type { FamilyEvent } from "./types";

type EventLike = Pick<FamilyEvent, "status" | "event_date" | "year">;

/**
 * The picnic to feature on the home page: one happening now, else the soonest upcoming one,
 * else the most recent past one.
 */
export function pickNextEvent<E extends EventLike>(
  events: E[],
  now: Date,
): E | null {
  const ongoing = events.find((e) => e.status === "ongoing");
  if (ongoing) return ongoing;

  const key = (e: EventLike) => e.event_date ?? `${e.year}-12-31`;
  const today = now.toISOString().slice(0, 10);
  const upcoming = events
    .filter((e) => e.status === "upcoming")
    .sort((a, b) => {
      // Ones still ahead first, soonest first; ones whose date has passed (not yet started) after.
      const pa = key(a) < today,
        pb = key(b) < today;
      return pa !== pb ? (pa ? 1 : -1) : key(a).localeCompare(key(b));
    });
  if (upcoming.length) return upcoming[0];

  return [...events].sort((a, b) => key(b).localeCompare(key(a)))[0] ?? null;
}

/** Whole days from today until `date` (YYYY-MM-DD) in Bangladesh time; negative once it has passed. */
export function daysUntil(date: string | null, now: Date): number | null {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const dhaka = new Date(now.getTime() + 6 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  return Math.round(
    (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${dhaka}T00:00:00Z`)) /
      86_400_000,
  );
}
