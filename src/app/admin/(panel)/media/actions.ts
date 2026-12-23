"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { removeFiles } from "@/lib/storage";

function refresh() {
  revalidatePath("/admin/media");
  revalidatePath("/admin/events", "layout");
  revalidatePath("/admin");
}

export async function reviewMedia(fd: FormData) {
  const { profile } = await requireAdmin();
  const id = z.uuid().parse(fd.get("id"));
  const status = z.enum(["approved", "rejected", "pending"]).parse(fd.get("status"));

  const supabase = await createClient();
  const { error } = await supabase
    .from("media")
    .update({
      status,
      reviewed_by: status === "pending" ? null : profile.id,
      reviewed_at: status === "pending" ? null : new Date().toISOString(),
    })
    .eq("id", id);
  if (error) throw new Error(error.message);
  refresh();
}

export async function deleteMedia(fd: FormData) {
  await requireAdmin();
  const id = z.uuid().parse(fd.get("id"));

  const supabase = await createClient();
  const { data, error } = await supabase.from("media").delete().eq("id", id).select("storage_path").single();
  if (error) throw new Error(error.message);

  await removeFiles(supabase, [data.storage_path]);
  refresh();
}
