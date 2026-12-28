"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { JoinMatch } from "@/lib/types";
import { normalizePhone } from "@/lib/phone";
import type { FormState } from "@/lib/forms";
import { getI18n } from "@/lib/i18n/server";
import { isJoinPhotoPath, isOwnPhotoPath } from "@/lib/join-photo";
import { removeFiles } from "@/lib/storage";

const SLOTS = { self: "self_person_id", father: "father_person_id", mother: "mother_person_id" } as const;
export type TreeSlot = keyof typeof SLOTS;

/** Search the tree by name, as someone waiting for approval (names, birth years and parents only). */
export async function searchTree(query: string): Promise<JoinMatch[]> {
  await requireUser("/account");
  const q = z.string().trim().max(60).parse(query);
  if (q.length < 3) return [];
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("join_find_people", { q });
  if (error) throw new Error(error.message);
  return (data ?? []) as JoinMatch[];
}

/** Say which tree entry is you, your father or your mother (or clear it with null). */
export async function setTreeMatch(slot: TreeSlot, personId: string | null) {
  const { user } = await requireUser("/account");
  const column = SLOTS[z.enum(["self", "father", "mother"]).parse(slot)];
  const id = personId === null ? null : z.uuid().parse(personId);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("join_requests")
    .update({ [column]: id })
    .eq("profile_id", user.id)
    .select("profile_id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error((await getI18n()).t.account.place.locked);

  revalidatePath("/account");
}

/** Add or change your own phone number. */
export async function updatePhone(_: FormState, form: FormData): Promise<FormState> {
  const [{ user }, { t }] = await Promise.all([requireUser("/account"), getI18n()]);
  const phone = normalizePhone(String(form.get("phone") ?? ""));
  if (!phone) return { error: t.auth.errors.phone };

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ phone }).eq("id", user.id);
  if (error) return { error: t.account.phone.saveFailed };
  revalidatePath("/account");
  return { message: t.account.phone.saved };
}

/**
 * While waiting for approval: use the photo just uploaded to your join folder (or none, with null).
 * The photo it replaces is removed. If it can't be saved, the new upload is removed instead.
 */
export async function saveJoinPhoto(path: string | null): Promise<{ error?: string }> {
  const [{ user }, { t }] = await Promise.all([requireUser("/account"), getI18n()]);
  if (path !== null && !isJoinPhotoPath(user.id, path)) return { error: t.account.photo.failed };

  const supabase = await createClient();
  const { data: before } = await supabase
    .from("join_requests")
    .select("photo_path")
    .eq("profile_id", user.id)
    .maybeSingle<{ photo_path: string | null }>();
  const { data, error } = await supabase
    .from("join_requests")
    .update({ photo_path: path })
    .eq("profile_id", user.id)
    .select("profile_id");
  if (error || !data?.length) {
    await removeFiles(supabase, [path]);
    return { error: error ? t.account.photo.failed : t.account.place.locked };
  }

  if (before?.photo_path && before.photo_path !== path) await removeFiles(supabase, [before.photo_path]);
  revalidatePath("/account");
  return {};
}

/**
 * For approved members: use the photo just uploaded to your profile folder (or none, with null).
 * It goes onto your entry in the tree, or waits on your account until an admin links you
 * (set_my_photo, 0010_member_photo.sql). A replaced photo of your own is removed.
 */
export async function saveMyPhoto(path: string | null): Promise<{ error?: string }> {
  const [{ user, profile }, { t }] = await Promise.all([requireUser("/account"), getI18n()]);
  if (path !== null && !isOwnPhotoPath(user.id, "profile", path)) return { error: t.account.photo.failed };

  const supabase = await createClient();
  const { data: old, error } = await supabase.rpc("set_my_photo", { path });
  if (error) {
    await removeFiles(supabase, [path]);
    return { error: t.account.photo.failed };
  }
  // A photo an admin added (admin/...) stays in storage; only admins can remove those.
  if (typeof old === "string" && old !== path && old.startsWith(`${user.id}/`)) await removeFiles(supabase, [old]);

  revalidatePath("/account");
  revalidatePath("/tree");
  if (profile.person_id) revalidatePath(`/people/${profile.person_id}`);
  return {};
}
