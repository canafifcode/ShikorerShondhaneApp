import Link from "next/link";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { Badge, EmptyState, PageHeader } from "@/components/admin/ui";
import { summarize, type Suggestion } from "@/lib/suggestions";

export const metadata: Metadata = { title: "Suggestions" };

type Row = Suggestion & {
  person: { id: string; full_name: string } | null;
  author: { full_name: string; email: string | null } | null;
};

const STATUS = {
  pending: { color: "amber", label: "waiting" },
  approved: { color: "green", label: "applied" },
  rejected: { color: "gray", label: "rejected" },
} as const;

export default async function SuggestionsPage() {
  const supabase = await createClient();
  const select = "*, person:persons(id, full_name), author:profiles!suggestions_author_id_fkey(full_name, email)";
  const [{ data: pending }, { data: recent }] = await Promise.all([
    supabase.from("suggestions").select(select).eq("status", "pending").order("created_at").returns<Row[]>(),
    supabase.from("suggestions").select(select).neq("status", "pending").order("reviewed_at", { ascending: false }).limit(20).returns<Row[]>(),
  ]);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Suggestions"
        description="Corrections and missing relatives sent by members, often about family who have passed away. Nothing changes in the tree until you apply it."
      />

      <section>
        <h2 className="mb-3 font-semibold text-slate-900">Waiting for review ({pending?.length ?? 0})</h2>
        {pending?.length ? <List rows={pending} /> : <EmptyState>No suggestions waiting.</EmptyState>}
      </section>

      {!!recent?.length && (
        <section>
          <h2 className="mb-3 font-semibold text-slate-900">Recently reviewed</h2>
          <List rows={recent} />
        </section>
      )}
    </div>
  );
}

function List({ rows }: { rows: Row[] }) {
  return (
    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
      {rows.map((s) => (
        <li key={s.id}>
          <Link href={`/admin/suggestions/${s.id}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-slate-50">
            <div className="min-w-0">
              <p className="font-medium text-slate-900">
                {s.person?.full_name ?? "(removed person)"} <span className="font-normal text-slate-500">· {summarize(s)}</span>
              </p>
              <p className="text-xs text-slate-500">
                From {s.author?.full_name || s.author?.email || "a former member"} ·{" "}
                {new Date(s.created_at).toLocaleDateString("en-GB")}
              </p>
            </div>
            <Badge color={STATUS[s.status].color}>{STATUS[s.status].label}</Badge>
          </Link>
        </li>
      ))}
    </ul>
  );
}
