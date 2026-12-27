"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/forms";
import { planFromForm } from "@/lib/join-plan";
import type { JoinRequest } from "@/lib/types";

const choice = z.union([z.literal("new"), z.literal("skip"), z.uuid()], "Choose an option for everyone in the list.");

export async function approveIntoTree(_: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const id = z.uuid().parse(formData.get("id"));

  const supabase = await createClient();
  const { data: request } = await supabase
    .from("join_requests")
    .select("spouse_names, children")
    .eq("profile_id", id)
    .maybeSingle<Pick<JoinRequest, "spouse_names" | "children">>();
  if (!request) return { error: "This request has already been handled." };

  const plan = planFromForm(formData, request);
  const parsed = z
    .object({
      self: choice.refine((c) => c !== "skip", "Choose who this member is in the tree, or add them as a new person."),
      father: choice,
      mother: choice,
      spouses: z.array(choice),
      children: z.array(
        z.object({
          person: choice,
          other_parent: z.number().int().min(0).max(request.spouse_names.length - 1).nullable(),
        }),
      ),
    })
    .safeParse(plan);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const picked = [parsed.data.self, parsed.data.father, parsed.data.mother, ...parsed.data.spouses, ...parsed.data.children.map((c) => c.person)]
    .filter((c) => c !== "new" && c !== "skip");
  if (new Set(picked).size !== picked.length) {
    return { error: "The same tree entry is chosen for two different people. Check the list again." };
  }

  const { data: personId, error } = await supabase.rpc("approve_join_request", { target: id, plan: parsed.data });
  if (error) {
    if (error.code === "23505") return { error: "The person chosen for this member is already linked to another account." };
    if (/own ancestor/.test(error.message)) {
      return { error: "That would make someone their own ancestor. Check the parents and children chosen." };
    }
    return { error: error.message };
  }

  revalidatePath("/admin/members");
  revalidatePath("/admin");
  revalidatePath("/admin/people");
  redirect(`/admin/people/${personId as string}`);
}
