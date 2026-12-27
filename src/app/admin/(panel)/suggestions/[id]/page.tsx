import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { signedUrls } from "@/lib/storage";
import { ActionForm, SubmitButton } from "@/components/admin/form";
import { Badge, Card, Field, PageHeader, inputClass } from "@/components/admin/ui";
import {
  FIELD_LABEL,
  PERSON_FIELDS,
  RELATIONS,
  RELATION_LABEL,
  showValue,
  type PersonField,
  type PersonValues,
  type Suggestion,
} from "@/lib/suggestions";
import { approveSuggestion, rejectSuggestion } from "../actions";

export const metadata: Metadata = { title: "Review suggestion" };

type Brief = { id: string; full_name: string; gender: string | null };

export default async function SuggestionReviewPage({ params }: PageProps<"/admin/suggestions/[id]">) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: s } = await supabase
    .from("suggestions")
    .select("*, author:profiles!suggestions_author_id_fkey(full_name, email)")
    .eq("id", id)
    .maybeSingle<Suggestion & { author: { full_name: string; email: string | null } | null }>();
  if (!s) notFound();

  const [{ data: person }, { data: rels }] = await Promise.all([
    supabase
      .from("persons")
      .select("id, full_name, full_name_bn, nickname, gender, birth_date, death_date, is_deceased, bio, photo_path")
      .eq("id", s.person_id)
      .maybeSingle<PersonValues & { id: string; photo_path: string | null }>(),
    supabase
      .from("relationships")
      .select("person_a, person_b, type")
      .or(`person_a.eq.${s.person_id},person_b.eq.${s.person_id}`)
      .returns<{ person_a: string; person_b: string; type: string }[]>(),
  ]);
  if (!person) notFound();

  const parentIds = (rels ?? []).filter((r) => r.type === "parent_of" && r.person_b === person.id).map((r) => r.person_a);
  const spouseIds = (rels ?? []).filter((r) => r.type === "spouse_of").map((r) => (r.person_a === person.id ? r.person_b : r.person_a));
  const [{ data: relatives }, urls] = await Promise.all([
    supabase.from("persons").select("id, full_name, gender").in("id", [...parentIds, ...spouseIds, s.changes.other_parent_id ?? person.id]).returns<Brief[]>(),
    signedUrls(supabase, [s.photo_path, person.photo_path]),
  ]);
  const named = new Map((relatives ?? []).map((r) => [r.id, r]));
  const parents = parentIds.map((x) => named.get(x)).filter((x): x is Brief => !!x);
  const spouses = spouseIds.map((x) => named.get(x)).filter((x): x is Brief => !!x);

  const pending = s.status === "pending";
  const suggestedPhoto = s.photo_path ? (urls.get(s.photo_path) ?? null) : null;
  const currentPhoto = person.photo_path ? (urls.get(person.photo_path) ?? null) : null;
  const title = s.kind === "edit" ? `Changes to ${person.full_name}` : `New ${RELATION_LABEL[s.changes.relation ?? "child"].toLowerCase()} for ${person.full_name}`;

  return (
    <div className="space-y-6">
      <PageHeader title={title} description={`Sent by ${s.author?.full_name || s.author?.email || "a former member"} on ${new Date(s.created_at).toLocaleString("en-GB")}.`}>
        <div className="flex items-center gap-4">
          <Link href={`/admin/people/${person.id}`} className="text-sm text-slate-500 hover:underline">
            Open {person.full_name} →
          </Link>
          <Link href="/admin/suggestions" className="text-sm text-slate-500 hover:underline">
            ← Suggestions
          </Link>
        </div>
      </PageHeader>

      {s.note && (
        <Card title="Their note">
          <p className="whitespace-pre-line text-sm text-slate-700">{s.note}</p>
        </Card>
      )}

      {!pending && (
        <Card>
          <p className="text-sm text-slate-700">
            <Badge color={s.status === "approved" ? "green" : "gray"}>{s.status === "approved" ? "applied" : "rejected"}</Badge>{" "}
            {s.reviewed_at && `on ${new Date(s.reviewed_at).toLocaleString("en-GB")}`}
            {s.admin_note && ` · ${s.admin_note}`}
          </p>
        </Card>
      )}

      <Card title={pending ? "Check and adjust, then apply" : "What was suggested"}>
        <ActionForm action={approveSuggestion} submitLabel="Apply to the tree" className={`space-y-5 ${pending ? "" : "pointer-events-none opacity-70 [&_button[type=submit]]:hidden"}`}>
          <input type="hidden" name="id" value={s.id} />

          {s.kind === "edit" ? (
            <EditFields suggestion={s} current={person} />
          ) : (
            <RelativeFields suggestion={s} parents={parents} spouses={spouses} />
          )}

          {s.photo_path && (
            <div className="flex flex-wrap items-center gap-6">
              {s.kind === "edit" && <Photo url={currentPhoto} caption="Now" />}
              <Photo url={suggestedPhoto} caption="Suggested photo" />
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" name="use_photo" defaultChecked className="h-4 w-4" />
                Use this photo
              </label>
            </div>
          )}
        </ActionForm>
      </Card>

      {pending && (
        <Card title="Or reject it">
          <form action={rejectSuggestion} className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="id" value={s.id} />
            <div className="min-w-64 flex-1">
              <Field label="Reason (optional, shown to the member)">
                <input name="admin_note" maxLength={2000} className={inputClass} placeholder="e.g. Already in the tree as …" />
              </Field>
            </div>
            <SubmitButton variant="danger" confirm="Reject this suggestion? The member will see it wasn't added.">
              Reject
            </SubmitButton>
          </form>
        </Card>
      )}
    </div>
  );
}

/** Each suggested field next to its current value; the suggested one can be adjusted. */
function EditFields({ suggestion, current }: { suggestion: Suggestion; current: PersonValues }) {
  const keys = PERSON_FIELDS.filter((k) => k in suggestion.changes);
  if (!keys.length) return <p className="text-sm text-slate-600">Only a new photo was suggested.</p>;
  return (
    <div className="overflow-x-auto">
    <table className="w-full text-left text-sm">
      <thead className="text-slate-500">
        <tr>
          <th className="w-40 py-2 font-medium" />
          <th className="w-1/3 py-2 font-medium">Now</th>
          <th className="py-2 font-medium">Suggested</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100 align-top">
        {keys.map((k) => (
          <tr key={k}>
            <td className="py-3 pr-3 font-medium text-slate-700">{FIELD_LABEL[k]}</td>
            <td className="whitespace-pre-line py-3 pr-3 text-slate-500">{showValue(k, current[k])}</td>
            <td className="py-3">
              <FieldInput field={k} value={suggestion.changes[k]} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}

function RelativeFields({ suggestion, parents, spouses }: { suggestion: Suggestion; parents: Brief[]; spouses: Brief[] }) {
  const c = suggestion.changes;
  const others = c.relation === "child" ? spouses : c.relation === "spouse" ? [] : parents;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Relation">
        <select name="relation" defaultValue={c.relation} className={inputClass}>
          {RELATIONS.map((r) => (
            <option key={r} value={r}>
              {RELATION_LABEL[r]}
            </option>
          ))}
        </select>
      </Field>
      <Field
        label={c.relation === "child" ? "Other parent" : c.relation === "sibling" ? "Child of" : "Married to"}
        hint={c.relation === "sibling" ? "Empty: a child of all the person's parents" : "Optional"}
      >
        <select name="other_parent_id" defaultValue={c.other_parent_id ?? ""} className={inputClass}>
          <option value="">{c.relation === "sibling" ? "All of the parents" : "Nobody"}</option>
          {others.map((p) => (
            <option key={p.id} value={p.id}>
              {p.full_name}
            </option>
          ))}
        </select>
      </Field>
      {PERSON_FIELDS.map((k) => (
        <div key={k} className={k === "bio" ? "sm:col-span-2" : ""}>
          <Field label={FIELD_LABEL[k]}>
            <FieldInput field={k} value={c[k]} />
          </Field>
        </div>
      ))}
    </div>
  );
}

function FieldInput({ field, value }: { field: PersonField; value: unknown }) {
  const text = value === null || value === undefined ? "" : String(value);
  switch (field) {
    case "is_deceased":
      return (
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="hidden" name="is_deceased_shown" value="1" />
          <input type="checkbox" name="is_deceased" defaultChecked={value === true} className="h-4 w-4" />
          Passed away
        </label>
      );
    case "gender":
      return (
        <select name="gender" defaultValue={text} className={inputClass}>
          <option value="">Not set</option>
          <option value="male">Male</option>
          <option value="female">Female</option>
          <option value="other">Other</option>
        </select>
      );
    case "birth_date":
    case "death_date":
      return <input type="date" name={field} defaultValue={text} className={inputClass} />;
    case "bio":
      return <textarea name="bio" rows={4} defaultValue={text} className={inputClass} />;
    default:
      return <input name={field} defaultValue={text} required={field === "full_name"} className={inputClass} />;
  }
}

function Photo({ url, caption }: { url: string | null; caption: string }) {
  return (
    <figure className="text-center">
      <div className="h-24 w-24 overflow-hidden rounded-full border border-slate-200 bg-slate-100">
        {/* eslint-disable-next-line @next/next/no-img-element -- signed URL */}
        {url && <img src={url} alt="" className="h-full w-full object-cover" />}
      </div>
      <figcaption className="mt-1 text-xs text-slate-500">{caption}</figcaption>
    </figure>
  );
}
