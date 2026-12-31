import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signedUrls } from "@/lib/storage";
import { daysUntil, pickNextEvent } from "@/lib/home";
import type { FamilyEvent, MediaType } from "@/lib/types";
import { Logo } from "@/components/logo";
import { Magnetic, VelocityTilt } from "@/components/motion";
import { EventStatusBadge, eventWhen } from "@/components/memories/event-bits";
import { getI18n } from "@/lib/i18n/server";
import type { Format, Messages } from "@/lib/i18n";
import { about } from "@/lib/i18n/messages/about";

const primary =
  "inline-flex items-center justify-center rounded-full bg-emerald-700 px-6 py-2.5 font-medium text-white shadow-sm transition hover:bg-emerald-800 hover:shadow";
const secondary =
  "inline-flex items-center justify-center rounded-full border border-stone-300 bg-white px-6 py-2.5 font-medium text-stone-800 transition hover:border-stone-400 hover:bg-stone-50";
/** A small label above a section's heading. */
const eyebrow = "text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700";

export default async function HomePage() {
  const { t, lang } = await getI18n();
  const h = t.home;
  return (
    <div className="space-y-14 sm:space-y-16">
      <section className="canopy -mx-4 -mt-8 flex flex-col items-center gap-6 px-4 pb-4 pt-10 text-center sm:-mt-12 sm:flex-row sm:gap-12 sm:pt-16 sm:text-left">
        <Logo size={220} preload className="rise shrink-0 drop-shadow-sm" />
        <div className="rise rise-2">
          {/* The name in the other language, as a small line above. */}
          <p lang={lang === "bn" ? "en" : "bn"} className={`${eyebrow} ${lang === "bn" ? "" : "normal-case tracking-normal text-sm"}`}>
            {lang === "bn" ? "Shekor Shondhane" : "শেকড় সন্ধানে"}
          </p>
          <h1 className="mt-2 text-5xl text-emerald-900 sm:text-6xl">{t.common.siteName}</h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-stone-600">{h.tagline}</p>
          <div className="mt-7 flex flex-wrap justify-center gap-3 sm:justify-start">
            <Magnetic>
              <Link href="/tree" className={primary}>
                {h.exploreTree}
              </Link>
            </Magnetic>
            <Magnetic>
              <Link href="/events" className={secondary}>
                {h.picnics}
              </Link>
            </Magnetic>
          </div>
        </div>
      </section>

      <Suspense fallback={<div className="h-48 animate-pulse rounded-2xl border border-stone-200 bg-stone-100" />}>
        <NextPicnic />
      </Suspense>

      <Suspense fallback={null}>
        <ForYou />
      </Suspense>

      <FromTheDeveloper />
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
    <section className="handoff kantha-frame overflow-hidden rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-amber-50 shadow-sm">
      <div className="flex flex-col gap-6 p-7 sm:flex-row sm:items-center sm:justify-between sm:p-9">
        <div>
          <p className={eyebrow}>{heading}</p>
          <h2 className="mt-2 text-3xl text-stone-900">{event.title}</h2>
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
              <p className="font-display text-5xl leading-none text-emerald-800">{days === 0 ? h.today : fmt.num(days)}</p>
              {days > 0 && <p className="text-sm text-stone-600">{h.daysToGo(days)}</p>}
            </div>
          )}
          <Magnetic className="shrink-0">
            <Link href={`/events/${encodeURIComponent(event.slug)}`} className={`${primary} text-sm`}>
              {event.status === "upcoming" ? h.seeDetails : h.seePhotos}
            </Link>
          </Magnetic>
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
      <section className="handoff grid grid-cols-3 gap-3 sm:gap-4">
        {stats.map((s) => (
          <Link
            key={s.label}
            href={s.href}
            className="rounded-2xl border border-stone-200 bg-white p-4 text-center shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow sm:p-6"
          >
            <p className="font-display text-4xl leading-none text-emerald-800">{fmt.num(s.n)}</p>
            <p className="mt-1 text-xs text-stone-600 sm:text-sm">{s.label}</p>
          </Link>
        ))}
      </section>

      <section className="handoff space-y-4">
        <div className="flex items-end justify-between gap-4">
          <h2 className="text-2xl text-stone-900">{h.recent}</h2>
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
                  <VelocityTilt>
                  <Link
                    href={m.events ? `/events/${encodeURIComponent(m.events.slug)}` : "/events"}
                    className="group relative block aspect-square overflow-hidden rounded-xl bg-stone-200 shadow-sm"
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
                  </VelocityTilt>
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

/** A short note from whoever built the site, linking to the full one on /about. Always in English. */
function FromTheDeveloper() {
  const m = about;
  return (
    <section lang="en" className="flex flex-col gap-5 rounded-2xl border border-stone-200 bg-white p-7 shadow-sm sm:flex-row sm:items-center sm:gap-8 sm:p-9">
      <div className="flex-1">
        <p className={eyebrow}>{m.eyebrow}</p>
        <blockquote className="font-display mt-3 text-xl leading-relaxed text-stone-800 sm:text-2xl">
          “{m.teaser}”
        </blockquote>
        <p className="mt-4 flex items-center gap-3 text-sm text-stone-600">
          <Image
            src={m.face}
            alt=""
            width={40}
            height={40}
            className="h-10 w-10 rounded-full object-cover ring-2 ring-white shadow-sm"
          />
          {m.name}
        </p>
      </div>
      <Link href="/about" className={`${secondary} shrink-0 text-sm`}>
        {m.readMore}
      </Link>
    </section>
  );
}

function HowToJoin({ m, fmt }: { m: Messages["home"]["join"]; fmt: Format }) {
  return (
    <section className="handoff rounded-2xl border border-stone-200 bg-white p-7 shadow-sm sm:p-9">
      <h2 className="text-3xl text-stone-900">{m.title}</h2>
      <p className="mt-2 max-w-2xl text-stone-600">{m.intro}</p>
      <ol className="mt-7 grid gap-6 sm:grid-cols-3">
        {m.steps.map(([title, text], i) => (
          <li key={title} className="flex gap-3">
            <span className="font-display flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-lg text-emerald-800">
              {fmt.num(i + 1)}
            </span>
            <div>
              <p className="font-medium text-stone-900">{title}</p>
              <p className="text-sm text-stone-600">{text}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-8 flex flex-wrap gap-3">
        <Magnetic>
          <Link href="/signup" className={primary}>
            {m.cta}
          </Link>
        </Magnetic>
        <Link href="/login" className={secondary}>
          {m.logIn}
        </Link>
      </div>
    </section>
  );
}
