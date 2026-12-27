import type { EventStatus, FamilyEvent } from "@/lib/types";
import type { Format, Messages } from "@/lib/i18n";

/** "Friday 10 January 2025" (in the reader's language), or just the year when there's no date. */
export function eventWhen(
  event: Pick<FamilyEvent, "year" | "event_date">,
  fmt: Format,
) {
  return fmt.date(event.event_date, "weekday") ?? fmt.plain(event.year);
}

export function EventStatusBadge({
  status,
  labels,
}: {
  status: EventStatus;
  labels: Messages["events"]["status"];
}) {
  if (status === "ongoing") {
    return (
      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-900">
        {labels.ongoing}
      </span>
    );
  }
  if (status === "upcoming") {
    return (
      <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs text-sky-900">
        {labels.upcoming}
      </span>
    );
  }
  return null;
}
