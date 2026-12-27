"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { MEDIA_BUCKET, removeFiles } from "@/lib/storage";
import type { FormState } from "@/lib/forms";
import { PERSON_FIELDS, RELATIONS, readPersonForm, type PersonValues, type Suggestion } from "@/lib/suggestions";

const PERSON_COLUMNS = "full_name, full_name_bn, nickname, gender, birth_date, death_date, is_deceased, bio, photo_path";

function refresh(personId?: string) {
  revalidatePath("/admin/suggestions");
  revalidatePath("/admin");
  revalidatePath("/admin/people");
  if (personId) revalidatePath(`/admin/people/${personId}`);
}

/** Apply a suggestion, with whatever the admin changed in the review form. */
export async function approveSuggestion(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const id = z.uuid().parse(form.get("id"));
  const supabase = await createClient();

  const { data: s } = await supabase.from("suggestions").select("*").eq("id", id).maybeSingle<Suggestion>();
  if (!s) return { error: "Suggestion not found." };
  if (s.status !== "pending") return { error: "This suggestion has already been reviewed." };
  const { data: person } = await supabase
    .from("persons")
    .select(PERSON_COLUMNS)
    .eq("id", s.person_id)
    .maybeSingle<PersonValues & { photo_path: string | null }>();
  if (!person) return { error: "The person this is about is no longer in the tree." };

  let changes: Record<string, unknown>;
  if (s.kind === "edit") {
    // Only the fields that were suggested are on the form; the rest stay as they are.
    const parsed = readPersonForm(form, person);
    if (!parsed.success) return { error: parsed.error.issues[0].message };
    const keys = PERSON_FIELDS.filter((k) => k in s.changes);
    changes = Object.fromEntries(keys.map((k) => [k, parsed.data[k]]));
  } else {
    const parsed = readPersonForm(form);
    if (!parsed.success) return { error: parsed.error.issues[0].message };
    const relation = z.enum(RELATIONS).safeParse(form.get("relation"));
    if (!relation.success) return { error: "Choose how they're related." };
    const other = String(form.get("other_parent_id") ?? "");
    changes = { ...parsed.data, relation: relation.data, other_parent_id: other ? z.uuid().parse(other) : null };
  }

  // Members' photos live in their own folder, which other members can't read: copy it in with the tree's photos.
  let photo: string | null = null;
  if (s.photo_path && form.get("use_photo") === "on") {
    const ext = s.photo_path.split(".").pop() || "jpg";
    photo = `admin/people/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from(MEDIA_BUCKET).copy(s.photo_path, photo);
    if (error) return { error: `Couldn't copy the photo: ${error.message}` };
  }

  const { data: personId, error } = await supabase.rpc("apply_suggestion", { sid: id, changes, photo });
  if (error) {
    await removeFiles(supabase, [photo]);
    if (/own ancestor/.test(error.message)) return { error: "That would make someone their own ancestor." };
    return { error: error.message };
  }

  // The member's copy is no longer needed, nor the photo it replaced.
  await removeFiles(supabase, [s.photo_path, photo && s.kind === "edit" ? person.photo_path : null]);
  refresh(personId as string);
  redirect(`/admin/people/${personId as string}`);
}

export async function rejectSuggestion(form: FormData) {
  const { profile } = await requireAdmin();
  const id = z.uuid().parse(form.get("id"));
  const note = String(form.get("admin_note") ?? "").trim().slice(0, 2000) || null;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("suggestions")
    .update({ status: "rejected", admin_note: note, reviewed_by: profile.id, reviewed_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "pending")
    .select("photo_path");
  if (error) throw new Error(error.message);
  await removeFiles(supabase, (data ?? []).map((d) => d.photo_path as string | null));
  await supabase.from("suggestions").update({ photo_path: null }).eq("id", id);

  refresh();
  redirect("/admin/suggestions");
}
