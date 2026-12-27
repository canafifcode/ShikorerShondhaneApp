import Link from "next/link";
import { Suspense } from "react";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signedUrls } from "@/lib/storage";
import { daysUntil, pickNextEvent } from "@/lib/home";
import type { FamilyEvent, MediaType } from "@/lib/types";
import { Logo } from "@/components/logo";
import { EventStatusBadge, eventWhen } from "@/components/memories/event-bits";
import { getI18n } from "@/lib/i18n/server";
import type { Format, Messages } from "@/lib/i18n";

const primary = "rounded-md bg-emerald-700 px-5 py-2.5 font-medium text-white hover:bg-emerald-800";
const secondary = "rounded-md border border-stone-300 bg-white px-5 py-2.5 font-medium text-stone-800 hover:bg-stone-100";

export default async function HomePage() {
  const { t, lang } = await getI18n();
  const h = t.home;
  return (
    <div className="space-y-12">
      <section className="flex flex-col items-center gap-8 pt-4 text-center sm:flex-row sm:text-left">
        <Logo size={200} preload className="shrink-0" />
        <div>
          <h1 className="text-4xl font-bold tracking-tight text-stone-900">{t.common.siteName}</h1>
          {/* The name in the other language underneath. */}
          <p lang={lang === "bn" ? "en" : "bn"} className="mt-1 text-xl text-emerald-800">
            {lang === "bn" ? "Shikorer Shondhane" : "শেকড় সন্ধানে"}
          </p>
          <p className="mt-4 max-w-xl text-lg text-stone-600">{h.tagline}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3 sm:justify-start">
            <Link href="/tree" className={primary}>
              {h.exploreTree}
            </Link>
            <Link href="/events" className={secondary}>
              {h.picnics}
            </Link>
          </div>
        </div>
      </section>

      <Suspense fallback={<div className="h-40 animate-pulse rounded-xl bg-stone-100" />}>
        <NextPicnic />
      </Suspense>

      <Suspense fallback={null}>
        <ForYou />
      </Suspense>
    </div>
  );
}

async function NextPicnic() {
  const [supabase, { t, fmt }] = await Promise.all([createClient(), getI18n()]);
  const h = t.home;
  const { data: events } = await supabase
    .from("events")
    .select("*")
    .order("year", { ascending: false })
    .limit(20)
    .returns<FamilyEvent[]>();
  const now = new Date();
  const event = pickNextEvent(events ?? [], now);
  if (!event) return null;

  const days = event.status === "upcoming" ? daysUntil(event.event_date, now) : null;
  const heading = h.next[event.status];

  return (
    <section className="overflow-hidden rounded-xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-amber-50">
      <div className="flex flex-col gap-6 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-emerald-800">{heading}</p>
          <h2 className="mt-1 text-2xl font-semibold text-stone-900">{event.title}</h2>
          {event.title_bn && <p className="text-stone-700">{event.title_bn}</p>}
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-stone-700">
            {eventWhen(event, fmt)}
            <EventStatusBadge status={event.status} labels={t.events.status} />
          </p>
          {event.location && <p className="mt-1 text-sm text-stone-600">📍 {event.location}</p>}
        </div>
        <div className="flex items-center gap-6">
          {days !== null && days >= 0 && (
            <div className="text-center">
              <p className="text-4xl font-bold text-emerald-800">{days === 0 ? h.today : fmt.num(days)}</p>
              {days > 0 && <p className="text-sm text-stone-600">{h.daysToGo(days)}</p>}
            </div>
          )}
          <Link href={`/events/${encodeURIComponent(event.slug)}`} className={`${primary} shrink-0 text-sm`}>
            {event.status === "upcoming" ? h.seeDetails : h.seePhotos}
          </Link>
        </div>
      </div>
    </section>
  );
}

type Recent = {
  id: string;
  type: MediaType;
  storage_path: string;
  caption: string | null;
  events: { slug: string; title: string } | null;
};

/** Members: recent photos and the family in numbers. Visitors: how to join. */
async function ForYou() {
  const [session, { t, fmt }] = await Promise.all([getSession(), getI18n()]);
  const h = t.home;
  if (!session) return <HowToJoin m={h.join} fmt={fmt} />;
  if (session.profile.status !== "approved") {
    return (
      <p className="rounded-md bg-amber-50 p-4 text-sm text-amber-900">
        {h.waiting.before}{" "}
        <Link href="/account" className="font-medium underline">
          {h.waiting.link}
        </Link>
        {h.waiting.after}
      </p>
    );
  }

  const supabase = await createClient();
  const [{ data: recent }, people, branches, picnics] = await Promise.all([
    supabase
      .from("media")
      .select("id, type, storage_path, caption, events(slug, title)")
      .eq("status", "approved")
      .order("created_at", { ascending: false })
      .limit(8)
      .returns<Recent[]>(),
    supabase.from("persons").select("id", { count: "exact", head: true }),
    supabase.from("branches").select("id", { count: "exact", head: true }),
    supabase.from("events").select("id", { count: "exact", head: true }),
  ]);
  const urls = await signedUrls(supabase, (recent ?? []).map((r) => r.storage_path));
  const stats = [
    { n: people.count ?? 0, label: h.stats.people, href: "/tree" },
    { n: branches.count ?? 0, label: h.stats.branches, href: "/tree" },
    { n: picnics.count ?? 0, label: h.stats.picnics, href: "/events" },
  ];

  return (
    <>
      <section className="grid grid-cols-3 gap-3 sm:gap-4">
        {stats.map((s) => (
          <Link
            key={s.label}
            href={s.href}
            className="rounded-xl border border-stone-200 bg-white p-4 text-center hover:border-emerald-300 sm:p-5"
          >
            <p className="text-3xl font-bold text-emerald-800">{fmt.num(s.n)}</p>
            <p className="mt-1 text-xs text-stone-600 sm:text-sm">{s.label}</p>
          </Link>
        ))}
      </section>

      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <h2 className="text-xl font-semibold text-stone-900">{h.recent}</h2>
          <Link href="/events" className="text-sm font-medium text-emerald-800 hover:underline">
            {h.allPicnics}
          </Link>
        </div>
        {recent?.length ? (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {recent.map((m) => {
              const url = urls.get(m.storage_path);
              return (
                <li key={m.id}>
                  <Link
                    href={m.events ? `/events/${encodeURIComponent(m.events.slug)}` : "/events"}
                    className="group relative block aspect-square overflow-hidden rounded-lg bg-stone-200"
                    title={m.events?.title}
                  >
                    {url &&
                      (m.type === "video" ? (
                        <video src={`${url}#t=0.1`} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element -- signed URLs change every request
                        <img src={url} alt={m.caption ?? ""} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
                      ))}
                    {m.events && (
                      <span className="keep-colors absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/70 to-transparent px-2 pb-1.5 pt-6 text-xs text-white">
                        {m.events.title}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rounded-md border border-dashed border-stone-300 p-8 text-center text-sm text-stone-500">
            {h.noPhotos}
          </p>
        )}
      </section>
    </>
  );
}

function HowToJoin({ m, fmt }: { m: Messages["home"]["join"]; fmt: Format }) {
  return (
    <section className="rounded-xl border border-stone-200 bg-white p-6">
      <h2 className="text-xl font-semibold text-stone-900">{m.title}</h2>
      <p className="mt-1 text-stone-600">{m.intro}</p>
      <ol className="mt-5 grid gap-4 sm:grid-cols-3">
        {m.steps.map(([title, text], i) => (
          <li key={title} className="flex gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 font-semibold text-emerald-900">
              {fmt.num(i + 1)}
            </span>
            <div>
              <p className="font-medium text-stone-900">{title}</p>
              <p className="text-sm text-stone-600">{text}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/signup" className={primary}>
          {m.cta}
        </Link>
        <Link href="/login" className={secondary}>
          {m.logIn}
        </Link>
      </div>
    </section>
  );
}
