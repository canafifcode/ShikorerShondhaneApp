import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, PageHeader } from "@/components/admin/ui";
import type { FamilyEvent } from "@/lib/types";
import { eventStatus } from "./events/event-fields";

export default async function AdminDashboard() {
  const supabase = await createClient();
  const count = (table: string, filter?: [string, string]) => {
    const q = supabase.from(table).select("*", { count: "exact", head: true });
    return (filter ? q.eq(...filter) : q).then((r) => r.count ?? 0);
  };

  const [pendingMembers, notInTree, pendingSuggestions, members, persons, branches, pendingMedia, { data: activeEvents }] = await Promise.all([
    count("profiles", ["status", "pending"]),
    supabase
      .from("profiles")
      .select("*", { count: "exact", head: true })
      .eq("status", "approved")
      .is("person_id", null)
      .then((r) => r.count ?? 0),
    count("suggestions", ["status", "pending"]),
    count("profiles", ["status", "approved"]),
    count("persons"),
    count("branches"),
    count("media", ["status", "pending"]),
    supabase
      .from("events")
      .select("*")
      .in("status", ["upcoming", "ongoing"])
      .order("year")
      .returns<FamilyEvent[]>(),
  ]);

  const todo = [
    { label: "Members waiting for approval", value: pendingMembers, href: "/admin/members" },
    { label: "Approved members not in the tree yet", value: notInTree, href: "/admin/members" },
    { label: "Suggestions from members", value: pendingSuggestions, href: "/admin/suggestions" },
    { label: "Uploads waiting for review", value: pendingMedia, href: "/admin/media" },
  ];
  const stats = [
    { label: "Approved members", value: members, href: "/admin/members" },
    { label: "People in the tree", value: persons, href: "/admin/people" },
    { label: "Branches", value: branches, href: "/admin/branches" },
  ];

  return (
    <div className="space-y-8">
      <PageHeader title="Dashboard" />

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {todo.map((c) => (
          <Link
            key={c.label}
            href={c.href}
            className={`block rounded-lg border p-5 hover:border-slate-400 ${c.value > 0 ? "border-amber-300 bg-amber-50" : "border-slate-200 bg-white"}`}
          >
            <p className="text-3xl font-semibold text-slate-900">{c.value}</p>
            <p className="mt-1 text-sm text-slate-600">{c.label}</p>
          </Link>
        ))}
      </section>

      <Card title="Current and upcoming events">
        {!activeEvents?.length ? (
          <p className="text-sm text-slate-600">
            No upcoming events.{" "}
            <Link href="/admin/events" className="font-medium text-slate-900 hover:underline">
              Create one →
            </Link>
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {activeEvents.map((e) => (
              <li key={e.id} className="flex items-center justify-between py-2 text-sm">
                <Link href={`/admin/events/${e.id}`} className="font-medium text-slate-900 hover:underline">
                  {e.title} ({e.year})
                </Link>
                <Badge color={eventStatus(e).color}>{eventStatus(e).label}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <section className="grid gap-4 sm:grid-cols-3">
        {stats.map((c) => (
          <Link key={c.label} href={c.href} className="block rounded-lg border border-slate-200 bg-white p-5 hover:border-slate-400">
            <p className="text-3xl font-semibold text-slate-900">{c.value}</p>
            <p className="mt-1 text-sm text-slate-600">{c.label}</p>
          </Link>
        ))}
      </section>
    </div>
  );
}
