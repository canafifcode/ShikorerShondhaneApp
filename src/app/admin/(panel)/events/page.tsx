import Link from "next/link";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "@/components/admin/form";
import { Badge, Card, EmptyState, PageHeader } from "@/components/admin/ui";
import type { FamilyEvent, MediaStatus } from "@/lib/types";
import { createEvent } from "./actions";
import { EventFields, eventStatus } from "./event-fields";

export const metadata: Metadata = { title: "Events" };

type Row = FamilyEvent & { media: { status: MediaStatus }[] };

export default async function EventsAdminPage() {
  const supabase = await createClient();
  const { data: events } = await supabase
    .from("events")
    .select("*, media(status)")
    .order("year", { ascending: false })
    .order("created_at", { ascending: false })
    .returns<Row[]>();

  return (
    <div className="space-y-6">
      <PageHeader title="Events" description="Create each year's picnic, start it, end it, and manage its uploads." />

      <Card>
        <details>
          <summary className="cursor-pointer font-semibold text-slate-900">New event</summary>
          <div className="mt-4">
            <ActionForm action={createEvent} submitLabel="Create event">
              <EventFields defaultYear={new Date().getFullYear()} />
            </ActionForm>
          </div>
        </details>
      </Card>

      {!events?.length ? (
        <EmptyState>No events yet. Create the first one above.</EmptyState>
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Event</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Uploads</th>
                <th className="px-4 py-3 font-medium">Photos &amp; videos</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {events.map((e) => {
                const pending = e.media.filter((m) => m.status === "pending").length;
                const approved = e.media.filter((m) => m.status === "approved").length;
                const s = eventStatus(e);
                return (
                  <tr key={e.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{e.title}</p>
                      <p className="text-xs text-slate-500">
                        {e.year}
                        {e.location ? ` · ${e.location}` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge color={s.color}>{s.label}</Badge>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {e.status === "upcoming" ? "Not started" : e.uploads_open ? "Open" : "Closed"}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {approved} approved
                      {pending > 0 && (
                        <Link href={`/admin/media?event=${e.id}`} className="ml-2">
                          <Badge color="amber">{pending} to review</Badge>
                        </Link>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link href={`/admin/events/${e.id}`} className="font-medium text-slate-900 hover:underline">
                        Manage
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
