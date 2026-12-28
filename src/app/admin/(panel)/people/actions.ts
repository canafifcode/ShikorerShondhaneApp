"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { blankToNull, firstIssue, type FormState } from "@/lib/forms";
import { removeFiles } from "@/lib/storage";
import { isPersonPhotoPath } from "@/lib/join-photo";

const personSchema = z.object({
  full_name: z.string().trim().min(1, "Enter a name."),
  full_name_bn: z.string().nullable(),
  nickname: z.string().nullable(),
  gender: z.enum(["male", "female", "other"]).nullable(),
  birth_date: z.iso.date("Birth date is not a valid date.").nullable(),
  death_date: z.iso.date("Death date is not a valid date.").nullable(),
  is_deceased: z.boolean(),
  bio: z.string().nullable(),
  branch_id: z.uuid().nullable(),
});

function readPerson(fd: FormData) {
  const death = blankToNull(fd.get("death_date"));
  return personSchema.safeParse({
    full_name: fd.get("full_name"),
    full_name_bn: blankToNull(fd.get("full_name_bn")),
    nickname: blankToNull(fd.get("nickname")),
    gender: blankToNull(fd.get("gender")),
    birth_date: blankToNull(fd.get("birth_date")),
    death_date: death,
    is_deceased: fd.get("is_deceased") === "on" || death !== null,
    bio: blankToNull(fd.get("bio")),
    branch_id: blankToNull(fd.get("branch_id")),
  });
}

const relationSchema = z.enum(["parent", "child", "spouse"]);
type Relation = z.infer<typeof relationSchema>;

function refresh(...ids: string[]) {
  revalidatePath("/admin/people");
  revalidatePath("/admin");
  revalidatePath("/tree");
  ids.forEach((id) => revalidatePath(`/admin/people/${id}`));
}

/** Links `otherId` to `personId` as their parent, child or spouse. */
async function link(
  supabase: SupabaseClient,
  personId: string,
  otherId: string,
  relation: Relation,
): Promise<string | null> {
  if (personId === otherId) return "A person can't be linked to themselves.";

  const row =
    relation === "parent"
      ? { person_a: otherId, person_b: personId, type: "parent_of" }
      : relation === "child"
        ? { person_a: personId, person_b: otherId, type: "parent_of" }
        : {
            person_a: personId < otherId ? personId : otherId,
            person_b: personId < otherId ? otherId : personId,
            type: "spouse_of",
          };

  if (row.type === "parent_of") {
    const { count } = await supabase
      .from("relationships")
      .select("*", { count: "exact", head: true })
      .eq("person_b", row.person_b)
      .eq("type", "parent_of");
    if ((count ?? 0) >= 2) return "That person already has two parents linked.";
  }

  const { error } = await supabase.from("relationships").insert(row);
  if (!error) return null;
  if (error.code === "23505") return "These two are already linked that way.";
  if (error.message.includes("own ancestor")) return "That would make someone their own ancestor.";
  return error.message;
}

export async function createPerson(_: FormState, fd: FormData): Promise<FormState> {
  const { profile } = await requireAdmin();
  const parsed = readPerson(fd);
  if (!parsed.success) return firstIssue(parsed.error);

  const relateTo = blankToNull(fd.get("relate_to"));
  const relation = relateTo ? relationSchema.safeParse(fd.get("relation")) : null;
  if (relation && !relation.success) return { error: "Choose how they are related." };
  // A photo the form already uploaded (components/admin/photo-field.tsx).
  const photo = blankToNull(fd.get("photo_path"));
  if (photo && !isPersonPhotoPath(photo)) return { error: "That photo can't be used. Choose it again." };

  const supabase = await createClient();

  // A new relative joins the same branch unless one was chosen.
  let branchId = parsed.data.branch_id;
  if (relateTo && !branchId) {
    const { data } = await supabase.from("persons").select("branch_id").eq("id", relateTo).single();
    branchId = data?.branch_id ?? null;
  }

  const { data: person, error } = await supabase
    .from("persons")
    .insert({ ...parsed.data, branch_id: branchId, photo_path: photo, created_by: profile.id })
    .select("id, full_name")
    .single();
  // The photo stays: the form still holds it for the next try.
  if (error) return { error: error.message };

  if (relateTo && relation?.success) {
    const linkError = await link(supabase, relateTo, person.id, relation.data);
    refresh(relateTo, person.id);
    if (linkError) return { error: `Added ${person.full_name}, but couldn't link them: ${linkError}` };
    return { message: `Added ${person.full_name}.` };
  }

  refresh();
  redirect(`/admin/people/${person.id}`);
}

export async function updatePerson(id: string, _: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = readPerson(fd);
  if (!parsed.success) return firstIssue(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.from("persons").update(parsed.data).eq("id", id);
  if (error) return { error: error.message };

  refresh(id);
  return { message: "Saved." };
}

export async function deletePerson(id: string) {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.from("persons").delete().eq("id", id).select("photo_path").single();
  if (error) throw new Error(error.message);

  await removeFiles(supabase, [data.photo_path]);
  refresh();
  redirect("/admin/people");
}

export async function addRelationship(id: string, _: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const relation = relationSchema.safeParse(fd.get("relation"));
  const other = z.uuid().safeParse(fd.get("other_id"));
  if (!relation.success) return { error: "Choose how they are related." };
  if (!other.success) return { error: "Choose a person." };

  const supabase = await createClient();
  const linkError = await link(supabase, id, other.data, relation.data);
  if (linkError) return { error: linkError };

  refresh(id, other.data);
  return { message: "Linked." };
}

export async function removeRelationship(personId: string, fd: FormData) {
  await requireAdmin();
  const relId = z.uuid().parse(fd.get("relationship_id"));

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("relationships")
    .delete()
    .eq("id", relId)
    .select("person_a, person_b")
    .single();
  if (error) throw new Error(error.message);

  refresh(personId, data.person_a, data.person_b);
}

export async function setPersonPhoto(id: string, path: string): Promise<{ error?: string }> {
  await requireAdmin();
  if (!path.startsWith("admin/")) return { error: "Invalid file." };

  const supabase = await createClient();
  const { data: current } = await supabase.from("persons").select("photo_path").eq("id", id).single();
  const { error } = await supabase.from("persons").update({ photo_path: path }).eq("id", id);
  if (error) return { error: error.message };

  await removeFiles(supabase, [current?.photo_path]);
  refresh(id);
  return {};
}

export async function removePersonPhoto(id: string): Promise<{ error?: string }> {
  await requireAdmin();
  const supabase = await createClient();
  const { data: current } = await supabase.from("persons").select("photo_path").eq("id", id).single();
  const { error } = await supabase.from("persons").update({ photo_path: null }).eq("id", id);
  if (error) return { error: error.message };

  await removeFiles(supabase, [current?.photo_path]);
  refresh(id);
  return {};
}

/** What the tree builder's form gets back: the new person's id once they're in the tree. */
export type PlaceState = FormState & { id?: string };

const placeSchema = z.object({
  relation: z.enum(["parent", "child", "spouse", "sibling", "none"], "Choose how they're related."),
  relate_to: z.uuid().nullable(),
  /** For a child: their other parent (a spouse of relate_to). */
  other_parent: z.uuid().nullable(),
  /** For a parent: the person's other parent, to marry the new one to. */
  spouse_of: z.uuid().nullable(),
});

/**
 * The tree builder (/admin/tree): adds a person and links them where they were dropped.
 * If the main link can't be made, the person isn't kept, so nothing half-done is left behind.
 */
export async function placePerson(_: PlaceState, fd: FormData): Promise<PlaceState> {
  const { profile } = await requireAdmin();
  const parsed = readPerson(fd);
  if (!parsed.success) return firstIssue(parsed.error);
  const place = placeSchema.safeParse({
    relation: fd.get("relation") ?? "",
    relate_to: blankToNull(fd.get("relate_to")),
    other_parent: blankToNull(fd.get("other_parent")),
    spouse_of: blankToNull(fd.get("spouse_of")),
  });
  if (!place.success) return firstIssue(place.error);
  const { relation, relate_to, other_parent, spouse_of } = place.data;
  if (relation !== "none" && !relate_to) return { error: "Choose who they're related to." };
  const photo = blankToNull(fd.get("photo_path"));
  if (photo && !isPersonPhotoPath(photo)) return { error: "That photo can't be used. Choose it again." };

  const supabase = await createClient();
  let branchId = parsed.data.branch_id;
  let siblingParents: string[] = [];
  if (relate_to) {
    const { data: anchor } = await supabase.from("persons").select("branch_id").eq("id", relate_to).maybeSingle();
    if (!anchor) return { error: "The person they were placed next to is no longer in the tree." };
    branchId ??= anchor.branch_id;
  }
  if (relation === "sibling") {
    const { data } = await supabase.from("relationships").select("person_a").eq("person_b", relate_to!).eq("type", "parent_of");
    siblingParents = (data ?? []).map((r) => r.person_a as string);
    if (!siblingParents.length) {
      return { error: "Add their parents first: a brother or sister is linked through the parents." };
    }
  }

  const { data: person, error } = await supabase
    .from("persons")
    .insert({ ...parsed.data, branch_id: branchId, photo_path: photo, created_by: profile.id })
    .select("id, full_name")
    .single();
  if (error) return { error: error.message };

  // The link that puts them where they were dropped; then any extra ones chosen in the form.
  const main: [string, string, Relation][] =
    relation === "none"
      ? []
      : relation === "sibling"
        ? siblingParents.map((p) => [p, person.id, "child"])
        : [[relate_to!, person.id, relation]];
  const extra: [string, string, Relation][] = [
    ...(relation === "child" && other_parent ? [[other_parent, person.id, "child"] as [string, string, Relation]] : []),
    ...(relation === "parent" && spouse_of ? [[spouse_of, person.id, "spouse"] as [string, string, Relation]] : []),
  ];

  for (const [a, b, r] of main) {
    const problem = await link(supabase, a, b, r);
    if (problem) {
      // Keep the uploaded photo: the form still holds it for the next try.
      await supabase.from("persons").delete().eq("id", person.id);
      return { error: problem };
    }
  }
  const warnings: string[] = [];
  for (const [a, b, r] of extra) {
    const problem = await link(supabase, a, b, r);
    if (problem) warnings.push(problem);
  }

  refresh(person.id, ...[relate_to, other_parent, spouse_of, ...siblingParents].filter((x): x is string => Boolean(x)));
  return {
    id: person.id,
    message: warnings.length
      ? `Added ${person.full_name}, but one link couldn't be made: ${warnings[0]}`
      : `Added ${person.full_name}.`,
  };
}
