"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { blankToNull, firstIssue, type FormState } from "@/lib/forms";

const schema = z.object({
  name: z.string().trim().min(1, "Enter a branch name."),
  name_bn: z.string().nullable(),
  description: z.string().nullable(),
  root_person_id: z.uuid().nullable(),
});

function read(fd: FormData) {
  return schema.safeParse({
    name: fd.get("name"),
    name_bn: blankToNull(fd.get("name_bn")),
    description: blankToNull(fd.get("description")),
    root_person_id: blankToNull(fd.get("root_person_id")),
  });
}

function refresh() {
  revalidatePath("/admin/branches");
  revalidatePath("/admin/people", "layout");
  revalidatePath("/tree");
}

export async function createBranch(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = read(fd);
  if (!parsed.success) return firstIssue(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.from("branches").insert(parsed.data);
  if (error) return { error: error.message };

  refresh();
  return { message: `Added ${parsed.data.name}.` };
}

export async function updateBranch(id: string, _: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = read(fd);
  if (!parsed.success) return firstIssue(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.from("branches").update(parsed.data).eq("id", id);
  if (error) return { error: error.message };

  refresh();
  return { message: "Saved." };
}

export async function deleteBranch(id: string) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("branches").delete().eq("id", id);
  if (error) throw new Error(error.message);
  refresh();
}
