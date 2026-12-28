import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signedUrls } from "@/lib/storage";
import { ActionForm, SubmitButton } from "@/components/admin/form";
import { ImageUpload } from "@/components/admin/image-upload";
import { PhotoField } from "@/components/admin/photo-field";
import { Card, Field, PageHeader, inputClass } from "@/components/admin/ui";
import type { Branch, Person, Relationship } from "@/lib/types";
import {
  addRelationship,
  createPerson,
  deletePerson,
  removePersonPhoto,
  removeRelationship,
  setPersonPhoto,
  updatePerson,
} from "../actions";
import { PersonFields, personLabel } from "../person-fields";

type Brief = Pick<Person, "id" | "full_name" | "nickname" | "birth_date">;

export default async function PersonAdminPage({ params }: PageProps<"/admin/people/[id]">) {
  const { id } = await params;
  const supabase = await createClient();

  const [{ data: person }, { data: everyone }, { data: rels }, { data: branches }, { data: account }] =
    await Promise.all([
      supabase.from("persons").select("*").eq("id", id).maybeSingle<Person>(),
      supabase.from("persons").select("id, full_name, nickname, birth_date").order("full_name").returns<Brief[]>(),
      supabase.from("relationships").select("*").or(`person_a.eq.${id},person_b.eq.${id}`).returns<Relationship[]>(),
      supabase.from("branches").select("id, name").order("name").returns<Pick<Branch, "id" | "name">[]>(),
      supabase.from("profiles").select("full_name, email").eq("person_id", id).maybeSingle(),
    ]);
  if (!person) notFound();

  const byId = new Map((everyone ?? []).map((p) => [p.id, p]));
  const related = (rel: Relationship, otherId: string) => ({ rel, person: byId.get(otherId) });

  const parents = (rels ?? []).filter((r) => r.type === "parent_of" && r.person_b === id).map((r) => related(r, r.person_a));
  const children = (rels ?? []).filter((r) => r.type === "parent_of" && r.person_a === id).map((r) => related(r, r.person_b));
  const spouses = (rels ?? [])
    .filter((r) => r.type === "spouse_of")
    .map((r) => related(r, r.person_a === id ? r.person_b : r.person_a));

  const others = (everyone ?? []).filter((p) => p.id !== id);
  const urls = await signedUrls(supabase, [person.photo_path]);

  return (
    <div className="space-y-6">
      <Link href="/admin/people" className="text-sm text-slate-500 hover:text-slate-900">
        ← All people
      </Link>
      <PageHeader
        title={person.full_name}
        description={[person.full_name_bn, account ? `Account: ${account.full_name || account.email}` : null]
          .filter(Boolean)
          .join(" · ")}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Family links">
            <div className="grid gap-6 sm:grid-cols-3">
              <RelList title="Parents" items={parents} personId={id} empty="No parents linked" />
              <RelList title="Spouses" items={spouses} personId={id} empty="No spouse linked" />
              <RelList title="Children" items={children} personId={id} empty="No children linked" />
            </div>
          </Card>

          <Card title="Link someone already in the tree">
            {others.length === 0 ? (
              <p className="text-sm text-slate-600">There&apos;s no one else in the tree yet. Add a new relative below.</p>
            ) : (
              <ActionForm action={addRelationship.bind(null, id)} submitLabel="Link" resetOnSuccess className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Person">
                    <select name="other_id" required defaultValue="" className={inputClass}>
                      <option value="" disabled>
                        Choose…
                      </option>
                      {others.map((p) => (
                        <option key={p.id} value={p.id}>
                          {personLabel(p)}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <RelationSelect name={person.full_name} />
                </div>
              </ActionForm>
            )}
          </Card>

          <Card title="Add a new relative">
            <ActionForm action={createPerson} submitLabel="Add relative" resetOnSuccess className="space-y-4">
              <input type="hidden" name="relate_to" value={id} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Full name">
                  <input name="full_name" required className={inputClass} />
                </Field>
                <RelationSelect name={person.full_name} />
                <Field label="Gender">
                  <select name="gender" defaultValue="" className={inputClass}>
                    <option value="">Not set</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                </Field>
                <Field label="Date of birth" hint="Optional">
                  <input name="birth_date" type="date" className={inputClass} />
                </Field>
              </div>
              <PhotoField />
              <p className="text-xs text-slate-500">They join the same branch. You can add more details on their own page.</p>
            </ActionForm>
          </Card>

          <Card title="Details">
            <ActionForm action={updatePerson.bind(null, id)} submitLabel="Save changes">
              <PersonFields person={person} branches={branches ?? []} />
            </ActionForm>
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Photo">
            <ImageUpload
              folder="people"
              shape="round"
              currentUrl={person.photo_path ? (urls.get(person.photo_path) ?? null) : null}
              onUploaded={setPersonPhoto.bind(null, id)}
              onRemove={removePersonPhoto.bind(null, id)}
            />
          </Card>

          <Card title="Delete person">
            <p className="mb-3 text-sm text-slate-600">
              Removes {person.full_name} and all of their family links. Their relatives stay in the tree.
            </p>
            <form action={deletePerson.bind(null, id)}>
              <SubmitButton variant="danger" size="sm" confirm={`Delete ${person.full_name} from the family tree?`}>
                Delete person
              </SubmitButton>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}

function RelationSelect({ name }: { name: string }) {
  return (
    <Field label={`Relation to ${name}`}>
      <select name="relation" required defaultValue="" className={inputClass}>
        <option value="" disabled>
          Choose…
        </option>
        <option value="parent">Parent (father or mother)</option>
        <option value="child">Child (son or daughter)</option>
        <option value="spouse">Spouse (husband or wife)</option>
      </select>
    </Field>
  );
}

function RelList({
  title,
  items,
  personId,
  empty,
}: {
  title: string;
  items: { rel: Relationship; person?: Brief }[];
  personId: string;
  empty: string;
}) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-medium text-slate-500">{title}</h3>
      {items.length === 0 ? (
        <p className="text-sm text-slate-400">{empty}</p>
      ) : (
        <ul className="space-y-2">
          {items.map(({ rel, person }) => (
            <li key={rel.id} className="flex items-center justify-between gap-2 text-sm">
              {person ? (
                <Link href={`/admin/people/${person.id}`} className="font-medium text-slate-900 hover:underline">
                  {personLabel(person)}
                </Link>
              ) : (
                <span className="text-slate-400">Unknown</span>
              )}
              <form action={removeRelationship.bind(null, personId)}>
                <input type="hidden" name="relationship_id" value={rel.id} />
                <SubmitButton variant="secondary" size="sm" confirm="Remove this family link? Both people stay in the tree.">
                  Unlink
                </SubmitButton>
              </form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
