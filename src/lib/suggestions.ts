// Suggestions from members (0006_passed_away_and_suggestions.sql): reading the forms,
// working out what changed, and describing it.

import { z } from "zod";
import { messagesFor, type Messages } from "./i18n";
import type { Gender } from "@/lib/types";

export const RELATIONS = [
  "father",
  "mother",
  "spouse",
  "child",
  "sibling",
] as const;
export type Relation = (typeof RELATIONS)[number];

export const RELATION_LABEL: Record<Relation, string> = {
  father: "Father",
  mother: "Mother",
  spouse: "Wife or husband",
  child: "Son or daughter",
  sibling: "Brother or sister",
};

export type SuggestionKind = "edit" | "add_relative";
export type SuggestionStatus = "pending" | "approved" | "rejected";

/** The person fields a suggestion can set, as the database stores them. */
export type PersonValues = {
  full_name: string;
  full_name_bn: string | null;
  nickname: string | null;
  gender: Gender | null;
  birth_date: string | null;
  death_date: string | null;
  is_deceased: boolean;
  bio: string | null;
};
export type PersonField = keyof PersonValues;
export type PersonChanges = Partial<PersonValues>;

export const FIELD_LABEL: Record<PersonField, string> = {
  full_name: "Full name",
  full_name_bn: "Name in Bangla",
  nickname: "Nickname",
  gender: "Gender",
  birth_date: "Date of birth",
  death_date: "Date of death",
  is_deceased: "Passed away",
  bio: "About",
};
export const PERSON_FIELDS = Object.keys(FIELD_LABEL) as PersonField[];

export type Suggestion = {
  id: string;
  author_id: string | null;
  person_id: string;
  kind: SuggestionKind;
  changes: PersonChanges & {
    relation?: Relation;
    other_parent_id?: string | null;
  };
  photo_path: string | null;
  note: string | null;
  status: SuggestionStatus;
  admin_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
};

const today = () => new Date().toISOString().slice(0, 10);
const optionalText = (max: number, tooLong: string) =>
  z
    .string()
    .trim()
    .max(max, tooLong)
    .transform((s) => (s === "" ? null : s));
const optionalDate = (invalid: string, check: string) =>
  z
    .string()
    .trim()
    .transform((s) => (s === "" ? null : s))
    .pipe(
      z.iso
        .date(invalid)
        .refine((d) => d >= "1700-01-01" && d <= today(), check)
        .nullable(),
    );

type FormErrors = Messages["suggest"]["errors"];

const personSchema = (e: FormErrors) =>
  z
    .object({
      full_name: z.string().trim().min(2, e.name).max(120, e.nameLong),
      full_name_bn: optionalText(120, e.bnLong),
      nickname: optionalText(60, e.nicknameLong),
      gender: z
        .enum(["male", "female", "other", ""])
        .transform((g) => (g === "" ? null : g)),
      birth_date: optionalDate(e.birthInvalid, e.birthCheck),
      death_date: optionalDate(e.deathInvalid, e.deathCheck),
      is_deceased: z.boolean(),
      bio: optionalText(4000, e.aboutLong),
    })
    .refine(
      (p) => !p.birth_date || !p.death_date || p.death_date >= p.birth_date,
      e.deathBeforeBirth,
    )
    .transform((p) => ({
      ...p,
      is_deceased: p.is_deceased || p.death_date !== null,
    }));

/**
 * Reads person fields from a form (names as in the forms: full_name, …, is_deceased as a tick box).
 * Fields missing from the form are taken from `fallback`, so a partial form can still be checked as a whole.
 */
export function readPersonForm(
  form: FormData,
  fallback?: PersonValues,
  errors: FormErrors = messagesFor("en").suggest.errors,
) {
  const get = (k: PersonField) => {
    if (form.has(k)) return String(form.get(k) ?? "");
    const v = fallback?.[k];
    return v === null || v === undefined ? "" : String(v);
  };
  return personSchema(errors).safeParse({
    full_name: get("full_name"),
    full_name_bn: get("full_name_bn"),
    nickname: get("nickname"),
    gender: get("gender"),
    birth_date: get("birth_date"),
    death_date: get("death_date"),
    // An unticked box isn't sent at all, so forms that show it also send is_deceased_shown.
    is_deceased: form.has("is_deceased_shown")
      ? form.get("is_deceased") === "on"
      : (fallback?.is_deceased ?? false),
    bio: get("bio"),
  });
}

/** Only the fields that differ from what the tree has now. */
export function changedFields(
  current: PersonValues,
  proposed: PersonValues,
): PersonChanges {
  const out: PersonChanges = {};
  for (const k of PERSON_FIELDS) {
    if ((current[k] ?? null) !== (proposed[k] ?? null))
      (out as Record<string, unknown>)[k] = proposed[k];
  }
  // Marking someone passed away is implied by a date of death; don't list it twice.
  if (out.death_date && out.is_deceased === true) delete out.is_deceased;
  return out;
}

/** How a field's value reads to people: dates in full, yes/no, and so on. */
export function showValue(field: PersonField, value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (field === "is_deceased") return value ? "Yes" : "No";
  if (field === "gender")
    return value === "male" ? "Male" : value === "female" ? "Female" : "Other";
  if (
    (field === "birth_date" || field === "death_date") &&
    typeof value === "string"
  ) {
    return new Date(`${value}T00:00:00Z`).toLocaleDateString("en-GB", {
      timeZone: "UTC",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  }
  return String(value);
}

/** One-line summary for lists, e.g. "Date of death, About" or "Add father: Abdul Karim". */
export function summarize(
  s: Pick<Suggestion, "kind" | "changes" | "photo_path">,
  m: {
    summary: Messages["suggest"]["summary"];
    relations: Messages["suggest"]["relations"];
  } = messagesFor("en").suggest,
) {
  if (s.kind === "add_relative") {
    const rel = s.changes.relation
      ? m.relations[s.changes.relation]
      : m.summary.relative;
    return m.summary.add(rel, s.changes.full_name ?? "?");
  }
  const fields = PERSON_FIELDS.filter((k) => k in s.changes).map(
    (k) => m.summary.fields[k],
  );
  if (s.photo_path) fields.push(m.summary.photo);
  return fields.join(", ") || m.summary.none;
}

/** Storage path for a member's suggestion photo; the database only accepts their own folder. */
export const isOwnSuggestionPhoto = (path: string, userId: string) =>
  path.startsWith(`${userId}/suggestions/`) && !path.includes("..");
