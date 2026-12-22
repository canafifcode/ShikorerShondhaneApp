import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export default async function AdminDashboard() {
  const supabase = await createClient();
  const count = (table: string, filter?: [string, string]) => {
    const q = supabase.from(table).select("*", { count: "exact", head: true });
    return (filter ? q.eq(...filter) : q).then((r) => r.count ?? 0);
  };

  const [pendingMembers, members, persons, events, pendingMedia] = await Promise.all([
    count("profiles", ["status", "pending"]),
    count("profiles", ["status", "approved"]),
    count("persons"),
    count("events"),
    count("media", ["status", "pending"]),
  ]);

  const cards = [
    { label: "Members waiting for approval", value: pendingMembers, href: "/admin/members" },
    { label: "Uploads waiting for review", value: pendingMedia },
    { label: "Approved members", value: members, href: "/admin/members" },
    { label: "People in the tree", value: persons },
    { label: "Events", value: events },
  ];

  return (
    <div>
      <h1 className="mb-6 text-2xl font-semibold text-slate-900">Dashboard</h1>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => {
          const body = (
            <>
              <p className="text-3xl font-semibold text-slate-900">{c.value}</p>
              <p className="mt-1 text-sm text-slate-600">{c.label}</p>
            </>
          );
          const cls = "block rounded-lg border border-slate-200 bg-white p-5";
          return c.href ? (
            <Link key={c.label} href={c.href} className={`${cls} hover:border-slate-400`}>
              {body}
            </Link>
          ) : (
            <div key={c.label} className={cls}>
              {body}
            </div>
          );
        })}
      </div>
    </div>
  );
}
