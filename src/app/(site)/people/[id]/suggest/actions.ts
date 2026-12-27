"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { removeFiles } from "@/lib/storage";
import type { FormState } from "@/lib/forms";
import { getI18n } from "@/lib/i18n/server";
import {
  RELATIONS,
  changedFields,
  isOwnSuggestionPhoto,
  readPersonForm,
  type PersonValues,
} from "@/lib/suggestions";

const PERSON_COLUMNS = "full_name, full_name_bn, nickname, gender, birth_date, death_date, is_deceased, bio";
async function member() {
  const [session, { t }] = await Promise.all([requireUser("/tree"), getI18n()]);
  if (session.profile.status !== "approved") throw new Error(t.suggest.errors.onlyMembers);
  return { ...session, m: t.suggest };
}

/** The photo field, if the member uploaded one to their own folder. */
function photoFrom(form: FormData, userId: string, invalid: string) {
  const path = String(form.get("photo_path") ?? "");
  if (!path) return null;
  if (!isOwnSuggestionPhoto(path, userId)) throw new Error(invalid);
  return path;
}

const note = (form: FormData) => {
  const n = String(form.get("note") ?? "").trim();
  return n === "" ? null : n.slice(0, 2000);
};

/** Corrections and additions to one person's details (and maybe a photo). */
export async function suggestEdit(_: FormState, form: FormData): Promise<FormState> {
  const { user, m } = await member();
  const personId = z.uuid().parse(form.get("person_id"));
  const photo = photoFrom(form, user.id, m.errors.invalidPhoto);

  const supabase = await createClient();
  const { data: current } = await supabase.from("persons").select(PERSON_COLUMNS).eq("id", personId).maybeSingle<PersonValues>();
  if (!current) return { error: m.errors.gone };

  const parsed = readPersonForm(form, undefined, m.errors);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const changes = changedFields(current, parsed.data);
  if (!Object.keys(changes).length && !photo) return { error: m.errors.nothing };

  const { error } = await supabase.from("suggestions").insert({
    author_id: user.id,
    person_id: personId,
    kind: "edit",
    changes,
    photo_path: photo,
    note: note(form),
  });
  if (error) {
    await removeFiles(supabase, [photo]);
    return { error: error.message };
  }
  revalidatePath("/account");
  return { message: m.thanks };
}

/** A relative missing from the tree: a parent, spouse, child or brother/sister of this person. */
export async function suggestRelative(_: FormState, form: FormData): Promise<FormState> {
  const { user, m } = await member();
  const personId = z.uuid().parse(form.get("person_id"));
  const relation = z.enum(RELATIONS, m.errors.relation).safeParse(form.get("relation"));
  if (!relation.success) return { error: relation.error.issues[0].message };
  const photo = photoFrom(form, user.id, m.errors.invalidPhoto);

  const parsed = readPersonForm(form, undefined, m.errors);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  // The other parent must really be related the right way, so admins get a choice that makes sense.
  const supabase = await createClient();
  const otherRaw = String(form.get("other_parent_id") ?? "");
  let other: string | null = null;
  if (otherRaw) {
    other = z.uuid().parse(otherRaw);
    const { data: rels } = await supabase
      .from("relationships")
      .select("person_a, person_b, type")
      .or(`person_a.eq.${personId},person_b.eq.${personId}`)
      .returns<{ person_a: string; person_b: string; type: string }[]>();
    const parents = (rels ?? []).filter((r) => r.type === "parent_of" && r.person_b === personId).map((r) => r.person_a);
    const spouses = (rels ?? [])
      .filter((r) => r.type === "spouse_of")
      .map((r) => (r.person_a === personId ? r.person_b : r.person_a));
    const allowed = relation.data === "child" ? spouses : relation.data === "spouse" ? [] : parents;
    if (!allowed.includes(other)) return { error: m.errors.otherParent };
  }

  const { gender, ...rest } = parsed.data;
  const { error } = await supabase.from("suggestions").insert({
    author_id: user.id,
    person_id: personId,
    kind: "add_relative",
    changes: {
      relation: relation.data,
      ...rest,
      gender: relation.data === "father" ? "male" : relation.data === "mother" ? "female" : gender,
      other_parent_id: other,
    },
    photo_path: photo,
    note: note(form),
  });
  if (error) {
    await removeFiles(supabase, [photo]);
    return { error: error.message };
  }
  revalidatePath("/account");
  return { message: m.thanks };
}

/** Take back a suggestion that hasn't been reviewed yet. */
export async function withdrawSuggestion(form: FormData) {
  const { user } = await requireUser("/account");
  const id = z.uuid().parse(form.get("id"));
  const supabase = await createClient();
  const { data } = await supabase
    .from("suggestions")
    .delete()
    .eq("id", id)
    .eq("author_id", user.id)
    .eq("status", "pending")
    .select("photo_path");
  await removeFiles(supabase, (data ?? []).map((d) => d.photo_path as string | null));
  revalidatePath("/account");
}
