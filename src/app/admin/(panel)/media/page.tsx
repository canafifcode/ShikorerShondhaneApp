import Link from "next/link";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { signedUrls } from "@/lib/storage";
import { SubmitButton } from "@/components/admin/form";
import { EmptyState, PageHeader } from "@/components/admin/ui";
import type { Media, MediaStatus } from "@/lib/types";
import { deleteMedia, reviewMedia } from "./actions";

export const metadata: Metadata = { title: "Uploads" };

const TABS: { status: MediaStatus; label: string }[] = [
  { status: "pending", label: "Waiting for review" },
  { status: "approved", label: "Approved" },
  { status: "rejected", label: "Rejected" },
];

type Row = Media & {
  events: { title: string; year: number } | null;
  profiles: { full_name: string; email: string | null } | null;
};

export default async function MediaAdminPage({ searchParams }: PageProps<"/admin/media">) {
  const sp = await searchParams;
  const status = (TABS.find((t) => t.status === sp.status)?.status ?? "pending") as MediaStatus;
  const eventId = typeof sp.event === "string" ? sp.event : undefined;

  const supabase = await createClient();
  let query = supabase
    .from("media")
    .select("*, events(title, year), profiles!media_uploader_id_fkey(full_name, email)")
    .eq("status", status)
    .order("created_at", { ascending: status !== "pending" ? false : true })
    .limit(200);
  if (eventId) query = query.eq("event_id", eventId);

  const [{ data: items, error }, { data: events }] = await Promise.all([
    query.returns<Row[]>(),
    supabase.from("events").select("id, title, year").order("year", { ascending: false }),
  ]);
  const urls = await signedUrls(supabase, items?.map((m) => m.storage_path) ?? []);

  const href = (s: MediaStatus, ev = eventId) =>
    `/admin/media?status=${s}${ev ? `&event=${ev}` : ""}`;

  return (
    <div className="space-y-6">
      <PageHeader title="Uploads" description="Photos and videos from members appear here before anyone else can see them." />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <nav className="flex gap-1 rounded-lg bg-slate-200/60 p-1 text-sm">
          {TABS.map((t) => (
            <Link
              key={t.status}
              href={href(t.status)}
              className={`rounded-md px-3 py-1.5 ${t.status === status ? "bg-white font-medium text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}
            >
              {t.label}
            </Link>
          ))}
        </nav>
        <nav className="flex flex-wrap gap-2 text-sm">
          <Link
            href={href(status, undefined)}
            className={!eventId ? "font-medium text-slate-900" : "text-slate-500 hover:text-slate-900"}
          >
            All events
          </Link>
          {events?.map((e) => (
            <Link
              key={e.id}
              href={href(status, e.id)}
              className={eventId === e.id ? "font-medium text-slate-900" : "text-slate-500 hover:text-slate-900"}
            >
              {e.title} ({e.year})
            </Link>
          ))}
        </nav>
      </div>

      {error && <p className="text-sm text-red-700">{error.message}</p>}

      {!items?.length ? (
        <EmptyState>Nothing here.</EmptyState>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((m) => {
            const url = urls.get(m.storage_path);
            return (
              <li key={m.id} className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                <div className="aspect-video bg-slate-900">
                  {url &&
                    (m.type === "video" ? (
                      <video src={url} controls preload="metadata" className="h-full w-full object-contain" />
                    ) : (
                      <a href={url} target="_blank" rel="noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={url} alt={m.caption ?? ""} className="h-full w-full object-contain" />
                      </a>
                    ))}
                </div>
                <div className="space-y-3 p-4">
                  <div className="text-sm">
                    <p className="font-medium text-slate-900">
                      {m.events ? `${m.events.title} (${m.events.year})` : "—"}
                    </p>
                    <p className="text-slate-500">
                      by {m.profiles?.full_name || m.profiles?.email || "unknown"} ·{" "}
                      {new Date(m.created_at).toLocaleDateString("en-GB")}
                    </p>
                    {m.caption && <p className="mt-2 text-slate-700">{m.caption}</p>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <form action={reviewMedia} className="flex gap-2">
                      <input type="hidden" name="id" value={m.id} />
                      {m.status !== "approved" && (
                        <SubmitButton name="status" value="approved" variant="success" size="sm">
                          Approve
                        </SubmitButton>
                      )}
                      {m.status !== "rejected" && (
                        <SubmitButton name="status" value="rejected" variant="secondary" size="sm">
                          Reject
                        </SubmitButton>
                      )}
                    </form>
                    <form action={deleteMedia}>
                      <input type="hidden" name="id" value={m.id} />
                      <SubmitButton variant="danger" size="sm" confirm="Delete this file permanently?">
                        Delete
                      </SubmitButton>
                    </form>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
