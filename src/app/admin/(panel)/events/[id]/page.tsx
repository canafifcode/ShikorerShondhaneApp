import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signedUrls } from "@/lib/storage";
import { ActionForm, SubmitButton } from "@/components/admin/form";
import { ImageUpload } from "@/components/admin/image-upload";
import { Badge, Card, PageHeader } from "@/components/admin/ui";
import type { FamilyEvent, MediaStatus } from "@/lib/types";
import {
  deleteEvent,
  removeEventCover,
  setEventCover,
  setEventStatus,
  setUploadsOpen,
  updateEvent,
} from "../actions";
import { EventFields, eventStatus } from "../event-fields";

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : null;

export default async function EventAdminPage({ params }: PageProps<"/admin/events/[id]">) {
  const { id } = await params;
  const supabase = await createClient();

  const [{ data: event }, { data: media }] = await Promise.all([
    supabase.from("events").select("*").eq("id", id).maybeSingle<FamilyEvent>(),
    supabase.from("media").select("status").eq("event_id", id).returns<{ status: MediaStatus }[]>(),
  ]);
  if (!event) notFound();

  const urls = await signedUrls(supabase, [event.cover_path]);
  const count = (s: MediaStatus) => media?.filter((m) => m.status === s).length ?? 0;
  const status = eventStatus(event);

  return (
    <div className="space-y-6">
      <Link href="/admin/events" className="text-sm text-slate-500 hover:text-slate-900">
        ← All events
      </Link>
      <PageHeader title={event.title} description={`${event.year}${event.location ? ` · ${event.location}` : ""}`}>
        <Badge color={status.color}>{status.label}</Badge>
        <Link
          href={`/events/${encodeURIComponent(event.slug)}`}
          className="text-sm font-medium text-slate-600 hover:text-slate-900 hover:underline"
        >
          View on the site →
        </Link>
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Details">
            <ActionForm action={updateEvent.bind(null, event.id)} submitLabel="Save changes">
              <EventFields event={event} />
            </ActionForm>
          </Card>

          <Card title="Cover photo">
            <ImageUpload
              folder="events"
              currentUrl={event.cover_path ? (urls.get(event.cover_path) ?? null) : null}
              onUploaded={setEventCover.bind(null, event.id)}
              onRemove={removeEventCover.bind(null, event.id)}
              label="Upload cover photo"
            />
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Event status">
            <EventLifecycle event={event} />
          </Card>

          <Card title="Member uploads">
            {event.status === "upcoming" ? (
              <p className="text-sm text-slate-600">Members can upload once you start the event.</p>
            ) : (
              <form action={setUploadsOpen.bind(null, event.id)} className="space-y-3">
                <p className="text-sm text-slate-600">
                  Uploads are <strong>{event.uploads_open ? "open" : "closed"}</strong>.
                </p>
                <SubmitButton
                  name="open"
                  value={String(!event.uploads_open)}
                  variant="secondary"
                  size="sm"
                >
                  {event.uploads_open ? "Close uploads" : "Open uploads"}
                </SubmitButton>
              </form>
            )}
            <dl className="mt-4 space-y-1 border-t border-slate-100 pt-4 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">Waiting for review</dt>
                <dd className="font-medium">{count("pending")}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Approved</dt>
                <dd className="font-medium">{count("approved")}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Rejected</dt>
                <dd className="font-medium">{count("rejected")}</dd>
              </div>
            </dl>
            <Link
              href={`/admin/media?event=${event.id}`}
              className="mt-4 inline-block text-sm font-medium text-slate-900 hover:underline"
            >
              Review uploads →
            </Link>
          </Card>

          <Card title="Delete event">
            <p className="mb-3 text-sm text-slate-600">
              Deletes the event and all of its photos and videos. This can&apos;t be undone.
            </p>
            <form action={deleteEvent.bind(null, event.id)}>
              <SubmitButton
                variant="danger"
                size="sm"
                confirm={`Delete "${event.title}" and all its photos and videos?`}
              >
                Delete event
              </SubmitButton>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}

function EventLifecycle({ event }: { event: FamilyEvent }) {
  const action = setEventStatus.bind(null, event.id);
  const started = when(event.started_at);
  const ended = when(event.ended_at);

  return (
    <div className="space-y-4">
      <ol className="space-y-2 text-sm">
        <Step done label="Created" />
        <Step done={event.status !== "upcoming"} label="Started" detail={started} />
        <Step done={event.status === "ended"} label="Ended" detail={ended} />
      </ol>

      <form action={action} className="flex flex-wrap gap-2">
        {event.status === "upcoming" && (
          <SubmitButton name="status" value="ongoing" variant="success" size="sm"
            confirm="Start this event? Members will be able to upload photos and videos.">
            Start event
          </SubmitButton>
        )}
        {event.status === "ongoing" && (
          <>
            <SubmitButton name="status" value="ended" variant="primary" size="sm" confirm="End this event?">
              End event
            </SubmitButton>
            <SubmitButton name="status" value="upcoming" variant="secondary" size="sm"
              confirm="Move this event back to upcoming? Uploads will stop until you start it again.">
              Back to upcoming
            </SubmitButton>
          </>
        )}
        {event.status === "ended" && (
          <SubmitButton name="status" value="ongoing" variant="secondary" size="sm" confirm="Reopen this event?">
            Reopen event
          </SubmitButton>
        )}
      </form>
    </div>
  );
}

function Step({ done, label, detail }: { done: boolean; label: string; detail?: string | null }) {
  return (
    <li className="flex items-start gap-2">
      <span
        className={`mt-0.5 h-4 w-4 shrink-0 rounded-full border-2 ${done ? "border-emerald-600 bg-emerald-600" : "border-slate-300"}`}
      />
      <span>
        <span className={done ? "font-medium text-slate-900" : "text-slate-500"}>{label}</span>
        {detail && <span className="block text-xs text-slate-500">{detail}</span>}
      </span>
    </li>
  );
}
