import { Suspense } from "react";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import type { FamilyEvent } from "@/lib/types";

export const metadata: Metadata = { title: "Picnics & memories" };

export default function EventsPage() {
  return (
    <div>
      <h1 className="mb-6 text-2xl font-semibold">Picnics &amp; memories</h1>
      <Suspense fallback={<EventsSkeleton />}>
        <EventList />
      </Suspense>
    </div>
  );
}

async function EventList() {
  const supabase = await createClient();
  const { data: events } = await supabase
    .from("events")
    .select("*")
    .order("year", { ascending: false })
    .returns<FamilyEvent[]>();

  if (!events?.length) {
    return <p className="text-stone-600">No events yet. An admin can add one from the admin panel.</p>;
  }

  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {events.map((e) => (
        <li key={e.id} className="rounded-lg border border-stone-200 bg-white p-5">
          <p className="flex items-center gap-2 text-sm font-medium text-emerald-800">
            {e.year}
            {e.status === "ongoing" && (
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-900">Happening now</span>
            )}
            {e.status === "upcoming" && (
              <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs text-sky-900">Upcoming</span>
            )}
          </p>
          <h2 className="mt-1 text-lg font-semibold">{e.title}</h2>
          {e.location && <p className="mt-1 text-sm text-stone-600">{e.location}</p>}
        </li>
      ))}
    </ul>
  );
}

function EventsSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {[0, 1].map((i) => (
        <div key={i} className="h-28 animate-pulse rounded-lg bg-stone-100" />
      ))}
    </div>
  );
}
