"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { JoinMatch } from "@/lib/types";
import { normalizePhone } from "@/lib/phone";
import type { FormState } from "@/lib/forms";
import { getI18n } from "@/lib/i18n/server";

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
