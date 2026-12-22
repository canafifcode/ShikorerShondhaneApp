import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import type { FamilyEvent } from "@/lib/types";

export const metadata: Metadata = { title: "Picnics & memories" };

export default async function EventsPage() {
  const supabase = await createClient();
  const { data: events } = await supabase
    .from("events")
    .select("*")
    .order("year", { ascending: false })
    .returns<FamilyEvent[]>();

  return (
    <div>
      <h1 className="mb-6 text-2xl font-semibold">Picnics &amp; memories</h1>
      {!events?.length ? (
        <p className="text-stone-600">No events yet. An admin can add one from the admin panel.</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {events.map((e) => (
            <li key={e.id} className="rounded-lg border border-stone-200 bg-white p-5">
              <p className="text-sm font-medium text-emerald-800">{e.year}</p>
              <h2 className="mt-1 text-lg font-semibold">{e.title}</h2>
              {e.location && <p className="mt-1 text-sm text-stone-600">{e.location}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
