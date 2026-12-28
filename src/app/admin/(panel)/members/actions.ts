"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { memberChangeAllowed } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";
import { removeFiles } from "@/lib/storage";

const schema = z.object({
  id: z.uuid(),
  change: z.enum(["approve", "block", "make_admin", "remove_admin", "remove"]),
});

const UPDATES = {
  approve: { status: "approved" },
  block: { status: "blocked" },
  make_admin: { role: "admin", status: "approved" },
  remove_admin: { role: "member" },
} as const;

export async function updateMember(formData: FormData) {
  const { profile: me } = await requireAdmin();
  const { id, change } = schema.parse(Object.fromEntries(formData));

  const supabase = await createClient();
  const { data: target } = await supabase
    .from("profiles")
    .select("id, role, status, is_super_admin")
    .eq("id", id)
    .single<Pick<Profile, "id" | "role" | "status" | "is_super_admin">>();
  if (!target) throw new Error("Member not found.");

  const refusal = memberChangeAllowed(me, target, change);
  if (refusal) throw new Error(refusal);

  if (change === "remove") {
    // Deletes the login and profile; their place in the tree and approved photos stay.
    const { data: files, error } = await supabase.rpc("remove_member", { target: id });
    if (error) throw new Error(error.message);
    await removeFiles(supabase, (files as string[] | null) ?? []);
    revalidatePath("/admin/people");
  } else {
    const { error } = await supabase.from("profiles").update(UPDATES[change]).eq("id", id);
    if (error) throw new Error(error.message);
  }

  revalidatePath("/admin/members");
  revalidatePath("/admin");
}

export async function linkPerson(formData: FormData) {
  await requireAdmin();
  const id = z.uuid().parse(formData.get("id"));
  const raw = formData.get("person_id");
  const personId = raw ? z.uuid().parse(raw) : null;

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ person_id: personId }).eq("id", id);
  if (error) {
    throw new Error(
      error.code === "23505" ? "That person is already linked to another account." : error.message,
    );
  }

  revalidatePath("/admin/members");
  if (personId) revalidatePath(`/admin/people/${personId}`);
}
