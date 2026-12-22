"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({
  id: z.uuid(),
  change: z.enum(["approve", "block", "make_admin", "remove_admin"]),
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

  // Don't let an admin lock themselves out.
  if (id === me.id && (change === "block" || change === "remove_admin")) return;

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update(UPDATES[change]).eq("id", id);
  if (error) throw new Error(error.message);

  revalidatePath("/admin/members");
  revalidatePath("/admin");
}
