import { Field, inputClass } from "@/components/admin/ui";
import type { FamilyEvent } from "@/lib/types";

/** Inputs shared by the "new event" and "edit event" forms. */
export function EventFields({ event, defaultYear }: { event?: FamilyEvent; defaultYear?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Title">
        <input name="title" required defaultValue={event?.title} placeholder="Annual family picnic" className={inputClass} />
      </Field>
      <Field label="Title in Bangla" hint="Optional">
        <input name="title_bn" defaultValue={event?.title_bn ?? ""} className={inputClass} />
      </Field>
      <Field label="Year">
        <input name="year" type="number" required defaultValue={event?.year ?? defaultYear} className={inputClass} />
      </Field>
      <Field label="Date" hint="Optional">
        <input name="event_date" type="date" defaultValue={event?.event_date ?? ""} className={inputClass} />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Location" hint="Optional">
          <input name="location" defaultValue={event?.location ?? ""} className={inputClass} />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label="Description" hint="Optional">
          <textarea name="description" rows={4} defaultValue={event?.description ?? ""} className={inputClass} />
        </Field>
      </div>
    </div>
  );
}

export const EVENT_STATUS: Record<FamilyEvent["status"], { label: string; color: "gray" | "green" | "blue" }> = {
  upcoming: { label: "Upcoming", color: "blue" },
  ongoing: { label: "Ongoing", color: "green" },
  ended: { label: "Ended", color: "gray" },
};

/** Badge info for an event's status. Fails with a clear message if the database is out of date. */
export function eventStatus(event: Pick<FamilyEvent, "status">) {
  const info = EVENT_STATUS[event.status];
  if (!info) {
    throw new Error(
      "Events have no status column. Run supabase/migrations/0003_event_lifecycle.sql in the Supabase SQL editor.",
    );
  }
  return info;
}
