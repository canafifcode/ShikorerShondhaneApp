"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/auth";
import { env } from "@/lib/env";
import { firstIssue, type FormState } from "@/lib/forms";
import { normalizePhone } from "@/lib/phone";
import { getI18n } from "@/lib/i18n/server";
import type { Messages } from "@/lib/i18n";

type Errors = Messages["auth"]["errors"];


const loginSchema = (e: Errors) =>
  z.object({
    email: z.email(e.email),
    password: z.string().min(1, e.password),
  });

export async function login(_: FormState, formData: FormData): Promise<FormState> {
  const e = (await getI18n()).t.auth.errors;
  const parsed = loginSchema(e).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: e.wrongLogin };

  redirect(safeNext(formData.get("next"), "/account"));
}

const signupSchema = (e: Errors) => {
  const name = (message: string) => z.string().trim().min(2, message).max(120, e.nameLong);
  const optionalName = z.string().trim().max(120, e.nameLong);
  const today = new Date().toISOString().slice(0, 10);
  return z.object({
    email: z.email(e.email),
    password: z.string().min(8, e.passwordShort),
    full_name: name(e.fullName),
    phone: z.string().transform((p, ctx) => {
      const phone = normalizePhone(p);
      if (!phone) {
        ctx.addIssue({ code: "custom", message: e.phone });
        return z.NEVER;
      }
      return phone;
    }),
    full_name_bn: optionalName,
    gender: z.enum(["male", "female"], e.gender),
    birth_date: z.iso.date(e.birthDate).refine((d) => d >= "1900-01-01" && d <= today, e.birthDateCheck),
    bio: z.string().trim().min(10, e.bioShort).max(2000, e.bioLong),
    father_name: name(e.fatherName),
    mother_name: name(e.motherName),
    spouse_names: z.array(optionalName).max(6, e.spouses),
    passed_away: z.record(
      z.string(),
      z.iso
        .date(e.deathDate)
        .refine((d) => d >= "1800-01-01" && d <= today, e.deathDateCheck)
        .nullable(),
    ),
    children: z.array(z.object({ name: optionalName, gender: z.enum(["male", "female"]).nullable() })).max(30, e.children),
  });
};

/** The form's values, so it can show them again after an error. */
export type SignupValues = Partial<Record<string, string | string[]>>;
/** `signedIn`: the account is made and signed in; the form sends the photo, if any, then opens the account page. */
export type SignupState = FormState & { values?: SignupValues; signedIn?: boolean };

export async function signup(_: SignupState, formData: FormData): Promise<SignupState> {
  const text = (k: string) => String(formData.get(k) ?? "");
  const all = (k: string) => formData.getAll(k).map(String);
  const childGenders = all("child_gender");
  const values: SignupValues = {
    father_passed: text("father_passed"),
    father_death: text("father_death"),
    mother_passed: text("mother_passed"),
    mother_death: text("mother_death"),
    spouse_passed: all("spouse_passed"),
    spouse_death: all("spouse_death"),
    child_passed: all("child_passed"),
    child_death: all("child_death"),
    email: text("email"),
    phone: text("phone"),
    full_name: text("full_name"),
    full_name_bn: text("full_name_bn"),
    gender: text("gender"),
    birth_date: text("birth_date"),
    bio: text("bio"),
    father_name: text("father_name"),
    mother_name: text("mother_name"),
    spouse_names: all("spouse_name"),
    child_name: all("child_name"),
    child_gender: childGenders,
  };

  // Rows can be left blank; drop those, keeping each row's "passed away" answer with it.
  // Every row sends a name, a passed-away flag and a date field, so the lists line up.
  const spousePassed = all("spouse_passed");
  const spouseDeath = all("spouse_death");
  const spouses = all("spouse_name").map((n, i) => ({ name: n, passed: spousePassed[i] === "1", death: spouseDeath[i] ?? "" }));
  const childDeath = all("child_death");
  const childPassed = all("child_passed");
  const kids = all("child_name").map((n, i) => ({
    name: n,
    gender: childGenders[i] === "male" || childGenders[i] === "female" ? childGenders[i] : null,
    passed: childPassed[i] === "1",
    death: childDeath[i] ?? "",
  }));
  const keptSpouses = spouses.filter((x) => x.name.trim());
  const keptKids = kids.filter((x) => x.name.trim());

  const passedAway: Record<string, string | null> = {};
  const mark = (key: string, passed: boolean, death: string) => {
    if (passed) passedAway[key] = death.trim() || null;
  };
  mark("father", text("father_passed") === "1", text("father_death"));
  mark("mother", text("mother_passed") === "1", text("mother_death"));
  keptSpouses.forEach((x, i) => mark(`spouse_${i}`, x.passed, x.death));
  keptKids.forEach((x, i) => mark(`child_${i}`, x.passed, x.death));

  const { t } = await getI18n();
  const parsed = signupSchema(t.auth.errors).safeParse({
    ...values,
    password: text("password"),
    gender: values.gender || undefined,
    spouse_names: keptSpouses.map((x) => x.name),
    children: keptKids.map(({ name, gender }) => ({ name, gender })),
    passed_away: passedAway,
  });
  if (!parsed.success) return { ...firstIssue(parsed.error), values };

  const { email, password, phone, ...join } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      // The database copies "join" into a request for the admins (0005_join_requests.sql).
      // Only the member and the admins can see the phone number (profiles row-level security).
      data: { full_name: join.full_name, phone, join },
      emailRedirectTo: `${env.siteUrl}/auth/confirm?next=/account`,
    },
  });
  if (error) {
    const taken = error.code === "user_already_exists" || /already registered/i.test(error.message);
    return { error: taken ? t.auth.errors.alreadyRegistered : error.message, values };
  }

  // With "Confirm email" off in Supabase (the family's choice), sign-up signs the person in
  // straight away. The form then uploads their photo, if they chose one, straight from the
  // browser (too big for a server action) and opens their account page, where they wait for
  // an admin. If confirmation is ever turned back on there is no session yet, so tell them
  // to check their email instead.
  if (data.session) return { signedIn: true };
  return { message: t.auth.signup.thanks };
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
