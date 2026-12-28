import Link from "next/link";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "@/components/admin/form";
import { PhotoField } from "@/components/admin/photo-field";
import { Badge, Card, EmptyState, PageHeader, inputClass } from "@/components/admin/ui";
import type { Branch, Person } from "@/lib/types";
import { createPerson } from "./actions";
import { PersonFields, personLabel } from "./person-fields";

export const metadata: Metadata = { title: "People" };

type Row = Person & { branches: { name: string } | null };

export default async function PeopleAdminPage({ searchParams }: PageProps<"/admin/people">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const branch = typeof sp.branch === "string" ? sp.branch : "";

  const supabase = await createClient();
  let query = supabase
    .from("persons")
    .select("*, branches!persons_branch_id_fkey(name)")
    .order("full_name")
    .limit(500);
  if (q) {
    const like = `%${q.replace(/[%_,()]/g, " ")}%`;
    query = query.or(`full_name.ilike.${like},full_name_bn.ilike.${like},nickname.ilike.${like}`);
  }
  if (branch === "none") query = query.is("branch_id", null);
  else if (branch) query = query.eq("branch_id", branch);

  const [{ data: people, error }, { data: branches }, { data: links }] = await Promise.all([
    query.returns<Row[]>(),
    supabase.from("branches").select("id, name").order("name").returns<Pick<Branch, "id" | "name">[]>(),
    supabase.from("relationships").select("person_a, person_b").eq("type", "parent_of"),
  ]);

  const parents = new Map<string, number>();
  const children = new Map<string, number>();
  links?.forEach((l) => {
    children.set(l.person_a, (children.get(l.person_a) ?? 0) + 1);
    parents.set(l.person_b, (parents.get(l.person_b) ?? 0) + 1);
  });

  return (
    <div className="space-y-6">
      <PageHeader title="People" description="Everyone in the family tree. Open a person to link parents, children and spouses." />

      <Card>
        <details>
          <summary className="cursor-pointer font-semibold text-slate-900">Add a person</summary>
          <p className="mt-2 text-sm text-slate-600">
            The easiest way to add relatives is the <Link href="/admin/tree" className="underline">Tree builder</Link>:
            drag a new person next to someone already in the tree. You can also open a person and use
            &ldquo;Add a new relative&rdquo;.
          </p>
          <div className="mt-4">
            <ActionForm action={createPerson} submitLabel="Add person">
              <PersonFields branches={branches ?? []} />
              <PhotoField />
            </ActionForm>
          </div>
        </details>
      </Card>

      <form className="flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="Search by name…" className={`${inputClass} max-w-xs`} />
        <select name="branch" defaultValue={branch} className={`${inputClass} max-w-xs`}>
          <option value="">All branches</option>
          {branches?.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
          <option value="none">No branch</option>
        </select>
        <button className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
          Filter
        </button>
      </form>

      {error && <p className="text-sm text-red-700">{error.message}</p>}

      {!people?.length ? (
        <EmptyState>{q || branch ? "No one matches that search." : "No one in the tree yet. Add the first person above."}</EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Branch</th>
                <th className="px-4 py-3 font-medium">Parents</th>
                <th className="px-4 py-3 font-medium">Children</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {people.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3">
                    <Link href={`/admin/people/${p.id}`} className="font-medium text-slate-900 hover:underline">
                      {personLabel(p)}
                    </Link>
                    {p.is_deceased && (
                      <span className="ml-2">
                        <Badge>Deceased</Badge>
                      </span>
                    )}
                    {p.full_name_bn && <p className="text-xs text-slate-500">{p.full_name_bn}</p>}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{p.branches?.name ?? "—"}</td>
                  <td className="px-4 py-3 text-slate-600">{parents.get(p.id) ?? 0}</td>
                  <td className="px-4 py-3 text-slate-600">{children.get(p.id) ?? 0}</td>
                  <td className="px-4 py-3 text-right">
                    <Link href={`/admin/people/${p.id}`} className="font-medium text-slate-900 hover:underline">
                      Edit
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
