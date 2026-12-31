import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signedUrls } from "@/lib/storage";
import type { FamilyEvent } from "@/lib/types";
import { EventStatusBadge, eventWhen } from "@/components/memories/event-bits";
import { getI18n } from "@/lib/i18n/server";
import { VelocityTilt } from "@/components/motion";

export const metadata: Metadata = { title: "Picnics & memories" };

export default async function EventsPage() {
  const { t } = await getI18n();
  return (
    <div>
      <h1 className="mb-2 text-3xl sm:text-4xl">{t.events.list.title}</h1>
      <p className="mb-6 text-stone-600">{t.events.list.intro}</p>
      <Suspense fallback={<EventsSkeleton />}>
        <EventList />
      </Suspense>
    </div>
  );
}

async function EventList() {
  const [supabase, session, { t, fmt }] = await Promise.all([createClient(), getSession(), getI18n()]);
  const member = session?.profile.status === "approved";

  const { data: events } = await supabase
    .from("events")
    .select("*")
    .order("year", { ascending: false })
    .order("event_date", { ascending: false, nullsFirst: false })
    .returns<FamilyEvent[]>();

  if (!events?.length) {
    return <p className="text-stone-600">{t.events.list.none}</p>;
  }

  // Covers and photo counts are for family members only (the storage rules enforce this too).
  const [covers, { data: approved }] = member
    ? await Promise.all([
        signedUrls(supabase, events.map((e) => e.cover_path)),
        supabase.from("media").select("event_id").eq("status", "approved").returns<{ event_id: string }[]>(),
      ])
    : [new Map<string, string>(), { data: [] as { event_id: string }[] }];
  const counts = new Map<string, number>();
  approved?.forEach((m) => counts.set(m.event_id, (counts.get(m.event_id) ?? 0) + 1));

  return (
    <ul className="handoff grid gap-4 sm:grid-cols-2">
      {events.map((e) => {
        const cover = e.cover_path ? covers.get(e.cover_path) : undefined;
        const n = counts.get(e.id) ?? 0;
        return (
          <li key={e.id}>
            <VelocityTilt className="h-full">
            <Link
              href={`/events/${encodeURIComponent(e.slug)}`}
              className="group block h-full overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md"
            >
              {cover ? (
                // eslint-disable-next-line @next/next/no-img-element -- signed URLs change every request
                <img src={cover} alt="" className="aspect-[2/1] w-full object-cover transition duration-500 group-hover:scale-[1.02]" />
              ) : (
                <div className="kantha-frame font-display flex aspect-[2/1] w-full items-center justify-center bg-gradient-to-br from-emerald-50 via-white to-amber-50 text-6xl text-emerald-800/45">
                  {fmt.plain(e.year)}
                </div>
              )}
              <div className="p-5">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-emerald-800">
                  {eventWhen(e, fmt)}
                  <EventStatusBadge status={e.status} labels={t.events.status} />
                </p>
                <h2 className="mt-1.5 text-xl group-hover:text-emerald-900">{e.title}</h2>
                {e.location && <p className="mt-1 text-sm text-stone-600">{e.location}</p>}
                {member && (
                  <p className="mt-3 text-sm text-stone-500">
                    {n ? t.events.list.shared(n) : t.events.list.noPhotos}
                  </p>
                )}
              </div>
            </Link>
            </VelocityTilt>
          </li>
        );
      })}
    </ul>
  );
}

function EventsSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {[0, 1].map((i) => (
        // Same shape as a card, so the real one lands where this was.
        <div key={i} className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
          <div className="aspect-[2/1] animate-pulse bg-stone-100" />
          <div className="space-y-2.5 p-5">
            <div className="h-3.5 w-40 animate-pulse rounded bg-stone-100" />
            <div className="h-5 w-56 animate-pulse rounded bg-stone-100" />
            <div className="h-3.5 w-32 animate-pulse rounded bg-stone-100" />
          </div>
        </div>
      ))}
    </div>
  );
}
