import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "@/components/admin/form";
import { Badge, Card, PageHeader, inputClass } from "@/components/admin/ui";
import { buildFamily, type Family, type TreeLink, type TreePerson } from "@/lib/tree/family";
import { passedAwayNote, similarPeople, suggestPlan, type Choice } from "@/lib/join-plan";
import type { JoinRequest, Profile } from "@/lib/types";
import { formatPhone } from "@/lib/phone";
import { signedUrls } from "@/lib/storage";
import { approveIntoTree } from "./actions";

export const metadata: Metadata = { title: "Review join request" };

const PERSON_COLUMNS = "id, full_name, full_name_bn, nickname, gender, birth_date, death_date, is_deceased, bio, branch_id";

export default async function JoinReviewPage({ params }: PageProps<"/admin/members/[id]">) {
  const { id } = await params;
  const supabase = await createClient();

  const [{ data: profile }, { data: request }, { data: people }, { data: links }, { data: accounts }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", id).maybeSingle<Profile>(),
    supabase.from("join_requests").select("*").eq("profile_id", id).maybeSingle<JoinRequest>(),
    supabase.from("persons").select(PERSON_COLUMNS).order("full_name").returns<TreePerson[]>(),
    supabase.from("relationships").select("person_a, person_b, type").returns<TreeLink[]>(),
    supabase.from("profiles").select("person_id").not("person_id", "is", null).returns<{ person_id: string }[]>(),
  ]);
  if (!profile) notFound();

  if (!request) {
    return (
      <div>
        <PageHeader title={profile.full_name || profile.email || "Member"} />
        <Card>
          <p className="text-sm text-slate-600">
            There&apos;s no join request for this account. It may have been approved already, or the account was made
            before sign-up asked for family details. Use <Link href="/admin/members" className="underline">Members</Link> to
            approve it and link it to a person by hand.
          </p>
        </Card>
      </div>
    );
  }

  const photoUrl = request.photo_path ? ((await signedUrls(supabase, [request.photo_path])).get(request.photo_path) ?? null) : null;
  const family = buildFamily(people ?? [], links ?? []);
  const linked = new Set((accounts ?? []).map((a) => a.person_id));
  const plan = suggestPlan(request, family, linked);
  const theirs = new Set([request.self_person_id, request.father_person_id, request.mother_person_id].filter(Boolean));
  const spouseWord = request.gender === "female" ? "Husband" : request.gender === "male" ? "Wife" : "Spouse";

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Review: ${request.full_name}`}
        description="Check where this member and the relatives they named belong in the tree, then approve. Everything is added in one go; if anything fails, nothing changes."
      >
        <Link href="/admin/members" className="text-sm text-slate-500 hover:underline">
          ← Members
        </Link>
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <Card title="What they told us">
          {photoUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- a signed URL
            <img src={photoUrl} alt={`Photo sent by ${request.full_name}`} className="mb-4 h-28 w-28 rounded-full border border-slate-200 object-cover" />
          )}
          <dl className="space-y-3 text-sm">
            <Item label="Account" value={profile.email ?? "—"} />
            <Item label="Phone" value={formatPhone(profile.phone) ?? "—"} />
            <Item label="Name" value={[request.full_name, request.full_name_bn].filter(Boolean).join(" · ")} />
            <Item label="Gender" value={request.gender ?? "—"} />
            <Item label="Date of birth" value={request.birth_date ?? "—"} />
            <Item label="Father" value={request.father_name ? request.father_name + passedAwayNote(request, "father") : "—"} />
            <Item label="Mother" value={request.mother_name ? request.mother_name + passedAwayNote(request, "mother") : "—"} />
            <Item label={spouseWord} value={request.spouse_names.map((n, i) => n + passedAwayNote(request, `spouse_${i}`)).join(", ") || "—"} />
            <Item
              label="Children"
              value={
                request.children
                  .map((c, i) => c.name + (c.gender ? ` (${c.gender === "male" ? "son" : "daughter"})` : "") + passedAwayNote(request, `child_${i}`))
                  .join(", ") || "—"
              }
            />
            <Item label="About" value={request.bio ?? "—"} multiline />
            <Item label="Sent" value={new Date(request.created_at).toLocaleString("en-GB")} />
          </dl>
          {theirs.size > 0 && (
            <p className="mt-4 rounded-md bg-sky-50 p-3 text-xs text-sky-900">
              Choices marked <Badge color="blue">their pick</Badge> were picked by the member from the tree search.
            </p>
          )}
        </Card>

        <Card title="Place them in the tree">
          <ActionForm action={approveIntoTree} submitLabel="Approve and add to the tree" className="space-y-5">
            <input type="hidden" name="id" value={id} />
            {request.photo_path && (
              <label className="flex items-start gap-2 rounded-md bg-slate-50 p-3 text-sm text-slate-700">
                <input type="checkbox" name="use_photo" defaultChecked className="mt-0.5" />
                <span>
                  Use the photo they sent for {request.full_name} in the tree.
                  <span className="block text-xs text-slate-500">If the tree entry chosen below already has a photo, this replaces it.</span>
                </span>
              </label>
            )}

            <Slot
              name="self"
              label={`${request.full_name} (the member)`}
              given={request.full_name}
              chosen={plan.self}
              family={family}
              theirs={theirs}
              taken={linked}
              newLabel="Add as a new person, with the details above"
              allowSkip={false}
            />
            <Slot name="father" label="Father" note={passedAwayNote(request, "father")} given={request.father_name} chosen={plan.father} family={family} theirs={theirs} />
            <Slot name="mother" label="Mother" note={passedAwayNote(request, "mother")} given={request.mother_name} chosen={plan.mother} family={family} theirs={theirs} />

            {request.spouse_names.map((n, i) => (
              <Slot key={i} name={`spouse_${i}`} label={spouseWord} note={passedAwayNote(request, `spouse_${i}`)} given={n} chosen={plan.spouses[i]} family={family} theirs={theirs} />
            ))}

            {request.children.map((c, i) => (
              <div key={i} className="space-y-2">
                <Slot
                  name={`child_${i}`}
                  label={c.gender === "male" ? "Son" : c.gender === "female" ? "Daughter" : "Child"}
                  note={passedAwayNote(request, `child_${i}`)}
                  given={c.name}
                  chosen={plan.children[i].person}
                  family={family}
                  theirs={theirs}
                />
                {request.spouse_names.length > 0 && (
                  <label className="ml-4 flex items-center gap-2 text-xs text-slate-600">
                    Other parent
                    <select
                      name={`child_${i}_other`}
                      defaultValue={plan.children[i].other_parent ?? ""}
                      className={`${inputClass} w-auto py-1 text-xs`}
                    >
                      <option value="">Not set</option>
                      {request.spouse_names.map((n, s) => (
                        <option key={s} value={s}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            ))}

            <p className="text-xs text-slate-500">
              New people get a name, gender and, if they passed away, the date of death given; open them afterwards to
              add more. An existing entry chosen for the member only has its empty fields filled in, and anyone marked
              as passed away is recorded so.
            </p>
          </ActionForm>
        </Card>
      </div>
    </div>
  );
}

function Item({ label, value, multiline }: { label: string; value: string; multiline?: boolean }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className={`mt-0.5 text-slate-900 ${multiline ? "whitespace-pre-line" : ""}`}>{value}</dd>
    </div>
  );
}

/** One person from the request: add them as new, leave them out, or choose who they already are in the tree. */
function Slot({
  name,
  label,
  given,
  chosen,
  family,
  theirs,
  taken,
  newLabel = "Add as a new person",
  allowSkip = true,
  note = "",
}: {
  name: string;
  label: string;
  /** e.g. " (passed away 1999)": approval records it on whichever entry is chosen. */
  note?: string;
  given: string | null;
  chosen: Choice;
  family: Family;
  theirs: Set<string | null>;
  /** Tree entries that already belong to an account (only matters for the member themselves). */
  taken?: Set<string>;
  newLabel?: string;
  allowSkip?: boolean;
}) {
  const similar = similarPeople(family, given);
  const similarIds = new Set(similar.map((p) => p.id));
  const rest = [...family.people.values()].filter((p) => !similarIds.has(p.id));
  const chosenPerson = chosen !== "new" && chosen !== "skip" ? family.people.get(chosen) : undefined;

  const option = (p: TreePerson) => (
    <option key={p.id} value={p.id} disabled={taken?.has(p.id) && p.id !== chosen}>
      {describe(family, p)}
      {taken?.has(p.id) ? " · has an account" : ""}
    </option>
  );

  return (
    <div>
      <div className="mb-1 flex flex-wrap items-baseline gap-2">
        <span className="text-sm font-medium text-slate-700">{label}</span>
        {given && <span className="text-sm text-slate-500">“{given}”</span>}
        {note && <Badge color="gray">{note.trim().replace(/^\(|\)$/g, "")}</Badge>}
        {chosenPerson && theirs.has(chosenPerson.id) && <Badge color="blue">their pick</Badge>}
        {chosenPerson && !theirs.has(chosenPerson.id) && <Badge color="green">matched by name</Badge>}
      </div>
      <select name={name} defaultValue={chosen} className={inputClass}>
        <option value="new">{newLabel}</option>
        {allowSkip && <option value="skip">Leave out</option>}
        {similar.length > 0 && <optgroup label="Same or similar name">{similar.map(option)}</optgroup>}
        <optgroup label="Everyone else in the tree">{rest.map(option)}</optgroup>
      </select>
    </div>
  );
}

/** "Kamal Karim (b. 1960), child of Rahim & Jahanara", enough to tell namesakes apart. */
function describe(f: Family, p: TreePerson) {
  const year = p.birth_date?.slice(0, 4);
  const parents = (f.parents.get(p.id) ?? []).map((x) => f.people.get(x)?.full_name.split(" ")[0]).filter(Boolean);
  return `${p.full_name}${year ? ` (b. ${year})` : ""}${parents.length ? `, child of ${parents.join(" & ")}` : ""}`;
}
