import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signedUrls } from "@/lib/storage";
import { slugParam, takesUploads } from "@/lib/memories";
import type { FamilyEvent, Media, Memory } from "@/lib/types";
import { ApprovalNotice } from "@/components/approval-notice";
import { Gallery } from "@/components/memories/gallery";
import { ShareMemories } from "@/components/memories/share-memories";
import { EventStatusBadge, eventWhen } from "@/components/memories/event-bits";
import { getI18n } from "@/lib/i18n/server";
import type { Messages } from "@/lib/i18n";
import { removeMyUpload } from "./actions";

export const metadata: Metadata = { title: "Picnic memories" };

const PAGE = 48;
const MOST = PAGE * 4; // event_memories() returns at most 200

export default async function EventPage({ params, searchParams }: PageProps<"/events/[slug]">) {
  const { t } = await getI18n();
  return (
    <div className="space-y-6">
      <Link href="/events" className="inline-flex items-center gap-1 text-sm text-stone-500 hover:text-stone-900">
        {t.events.page.back}
      </Link>
      <Suspense
        fallback={
          // The picnic's header card, as it will look.
          <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-7 shadow-sm sm:p-9">
            <div className="h-4 w-48 animate-pulse rounded bg-stone-100" />
            <div className="h-9 w-72 max-w-full animate-pulse rounded bg-stone-100" />
            <div className="h-4 w-60 max-w-full animate-pulse rounded bg-stone-100" />
          </div>
        }
      >
        <EventContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function EventContent({ params, searchParams }: PageProps<"/events/[slug]">) {
  const [{ slug }, sp, session, { t, fmt }] = await Promise.all([params, searchParams, getSession(), getI18n()]);
  const m = t.events.page;
  const supabase = await createClient();
  const { data: event } = await supabase
    .from("events")
    .select("*")
    .eq("slug", slugParam(slug))
    .maybeSingle<FamilyEvent>();
  if (!event) notFound();

  const member = session?.profile.status === "approved";
  const cover = member && event.cover_path ? (await signedUrls(supabase, [event.cover_path])).get(event.cover_path) : null;
  const when = eventWhen(event, fmt);

  return (
    <div className="handoff space-y-10">
      <header className={`overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm ${cover ? "" : "canopy kantha-frame"}`}>
        {cover && (
          // eslint-disable-next-line @next/next/no-img-element -- signed URLs change every request
          <img src={cover} alt="" className="aspect-[2/1] w-full object-cover sm:aspect-[3/1]" />
        )}
        <div className="space-y-2 p-7 sm:p-9">
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-emerald-800">
            {when}
            <EventStatusBadge status={event.status} labels={t.events.status} />
          </p>
          <h1 className="text-3xl sm:text-4xl text-stone-900">{event.title}</h1>
          {event.title_bn && <p className="font-display text-xl text-emerald-800">{event.title_bn}</p>}
          {event.location && <p className="text-sm text-stone-600">📍 {event.location}</p>}
          {event.description && <p className="max-w-2xl whitespace-pre-line pt-3 leading-relaxed text-stone-700">{event.description}</p>}
        </div>
      </header>

      {!session ? (
        <div className="kantha-frame rounded-2xl border border-stone-200 bg-white p-9 text-center shadow-sm">
          <p className="mx-auto max-w-md text-stone-700">{m.membersOnly}</p>
          <div className="mt-4 flex justify-center gap-3 text-sm">
            <Link
              href={`/login?next=${encodeURIComponent(`/events/${event.slug}`)}`}
              className="rounded-full bg-emerald-700 px-5 py-2 font-medium text-white shadow-sm hover:bg-emerald-800"
            >
              {m.logInToSee}
            </Link>
            <Link href="/signup" className="rounded-full border border-stone-300 bg-white px-5 py-2 font-medium text-stone-800 hover:bg-stone-50">
              {m.join}
            </Link>
          </div>
        </div>
      ) : !member ? (
        <ApprovalNotice status={session.profile.status} />
      ) : (
        <>
          {takesUploads(event) ? (
            <ShareMemories userId={session.user.id} eventId={event.id} />
          ) : (
            <p className="rounded-xl border border-stone-200 bg-stone-100 p-4 text-sm text-stone-700">
              {event.status === "upcoming" ? m.notYet : m.closed}
            </p>
          )}
          <MyUploads eventId={event.id} userId={session.user.id} m={m} />
          <Memories eventId={event.id} slug={event.slug} show={Number(sp.show) || PAGE} m={m} num={fmt.num} />
        </>
      )}
    </div>
  );
}

async function Memories({
  eventId,
  slug,
  show,
  m,
  num,
}: {
  eventId: string;
  slug: string;
  show: number;
  m: Messages["events"]["page"];
  num: (n: number) => string;
}) {
  const supabase = await createClient();
  const lim = Math.min(Math.max(Math.ceil(show / PAGE), 1) * PAGE, MOST);
  const { data, error } = await supabase.rpc("event_memories", { target: eventId, lim, skip: 0 });
  const rows = (data ?? []) as Memory[];
  const urls = await signedUrls(supabase, rows.map((r) => r.storage_path));
  const items = rows
    .filter((r) => urls.has(r.storage_path))
    // Before migration 0012 there are no likes yet: start everyone at none.
    .map((r) => ({ ...r, url: urls.get(r.storage_path)!, likes: Number(r.likes ?? 0), liked: Boolean(r.liked) }));
  const total = Number(rows[0]?.total ?? 0);

  return (
    <section className="space-y-4">
      <h2 className="text-3xl text-stone-900">
        {m.memories} {total > 0 && <span className="text-xl text-stone-400">{num(total)}</span>}
      </h2>
      {error ? (
        <p className="text-sm text-red-700">{m.loadError}</p>
      ) : items.length ? (
        <>
          <Gallery items={items} />
          {total > rows.length && rows.length < MOST && (
            <div className="text-center">
              <Link
                href={`/events/${encodeURIComponent(slug)}?show=${rows.length + PAGE}`}
                scroll={false}
                className="inline-block rounded-full border border-stone-300 bg-white px-6 py-2 text-sm font-medium text-stone-800 shadow-sm hover:bg-stone-50"
              >
                {m.showMore}
              </Link>
            </div>
          )}
        </>
      ) : (
        <p className="rounded-2xl border border-dashed border-stone-300 bg-white/60 p-10 text-center text-sm text-stone-500">
          {m.empty}
        </p>
      )}
    </section>
  );
}

const STATUS_NOTE = {
  pending: "bg-amber-100 text-amber-900",
  rejected: "bg-stone-200 text-stone-700",
} as const;

/** What this member has sent that the family can't see yet. */
async function MyUploads({ eventId, userId, m }: { eventId: string; userId: string; m: Messages["events"]["page"] }) {
  const remove = (await getI18n()).t.common.remove;
  const supabase = await createClient();
  const { data } = await supabase
    .from("media")
    .select("id, type, storage_path, caption, status, created_at")
    .eq("event_id", eventId)
    .eq("uploader_id", userId)
    .in("status", ["pending", "rejected"])
    .order("created_at", { ascending: false })
    .returns<Pick<Media, "id" | "type" | "storage_path" | "caption" | "status" | "created_at">[]>();
  if (!data?.length) return null;
  const urls = await signedUrls(supabase, data.map((d) => d.storage_path));

  return (
    <section className="space-y-3">
      <h2 className="text-2xl text-stone-900">{m.yourUploads}</h2>
      <p className="text-sm text-stone-600">{m.yourUploadsHint}</p>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {data.map((item) => {
          const url = urls.get(item.storage_path);
          const status = item.status as keyof typeof STATUS_NOTE;
          return (
            <li key={item.id} className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
              <div className="aspect-square bg-stone-200">
                {url &&
                  (item.type === "video" ? (
                    <video src={`${url}#t=0.1`} controls preload="metadata" playsInline className="h-full w-full object-cover" />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element -- signed URLs change every request
                    <img src={url} alt={item.caption ?? ""} className="h-full w-full object-cover" />
                  ))}
              </div>
              <div className="space-y-2 p-2 text-xs">
                <span className={`inline-block rounded-full px-2 py-0.5 font-medium ${STATUS_NOTE[status]}`}>{m[status]}</span>
                {item.caption && <p className="truncate text-stone-700">{item.caption}</p>}
                {item.status === "pending" && (
                  <form action={removeMyUpload}>
                    <input type="hidden" name="id" value={item.id} />
                    <button className="text-stone-500 hover:text-red-700">{remove}</button>
                  </form>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
