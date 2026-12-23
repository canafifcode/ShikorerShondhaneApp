"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/auth";
import type { FormState } from "@/app/(site)/login/actions";

const schema = z.object({
  email: z.email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

export async function adminLogin(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error || !data.user) return { error: "Email or password is incorrect." };

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, status")
    .eq("id", data.user.id)
    .single();

  if (profileError) {
    console.error("Admin login: could not read profile", profileError);
    await supabase.auth.signOut();
    return { error: "Couldn't check admin access. Please try again, or check the server log." };
  }

  if (profile.role !== "admin" || profile.status !== "approved") {
    await supabase.auth.signOut();
    return { error: "This account does not have admin access." };
  }

  const next = safeNext(formData.get("next"), "/admin");
  redirect(next.startsWith("/admin") ? next : "/admin");
}

export async function adminLogout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/admin/login");
}
