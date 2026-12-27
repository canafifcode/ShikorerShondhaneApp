// Turning a join request into a plan for approve_join_request (0005_join_requests.sql):
// for each person the new member named, which tree entry to use.

import type { Family, TreePerson } from "@/lib/tree/family";
import type { JoinRequest } from "@/lib/types";

/** "new" adds a person, "skip" leaves them out, anything else is an existing person's id. */
export type Choice = "new" | "skip" | (string & {});

export type JoinPlan = {
  self: Choice;
  father: Choice;
  mother: Choice;
  spouses: Choice[];
  children: { person: Choice; other_parent: number | null }[];
};

/** Lower-case, no punctuation, single spaces: "Md. Abdul  Jalil" → "md abdul jalil". */
export function normalizeName(name: string) {
  return name
    .toLowerCase()
    .replace(/[.,'"()\-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const sameName = (p: TreePerson, name: string) => {
  const n = normalizeName(name);
  return (
    n !== "" &&
    [p.full_name, p.full_name_bn, p.nickname].some(
      (x) => x && normalizeName(x) === n,
    )
  );
};

/** People whose name is the same as, or contains / is contained in, the given name. Exact matches first. */
export function similarPeople(
  f: Family,
  name: string | null | undefined,
  limit = 8,
): TreePerson[] {
  const n = normalizeName(name ?? "");
  if (n.length < 2) return [];
  const scored: [number, TreePerson][] = [];
  for (const p of f.people.values()) {
    if (sameName(p, n)) scored.push([0, p]);
    else {
      const names = [p.full_name, p.full_name_bn, p.nickname]
        .filter((x): x is string => !!x)
        .map(normalizeName);
      if (names.some((x) => x.length >= 3 && (x.includes(n) || n.includes(x))))
        scored.push([1, p]);
    }
  }
  return scored
    .sort((a, b) => a[0] - b[0] || a[1].full_name.localeCompare(b[1].full_name))
    .slice(0, limit)
    .map(([, p]) => p);
}

/** The one person with exactly this name among `ids`, if there is exactly one. */
function onlyMatch(
  f: Family,
  ids: Iterable<string>,
  name: string | null | undefined,
) {
  if (!name) return null;
  const found = [...ids].filter((id) => {
    const p = f.people.get(id);
    return p && sameName(p, name);
  });
  return found.length === 1 ? found[0] : null;
}

/**
 * A sensible first plan for the admin to check: what the member chose themselves, then relatives of
 * those people with the right names, then anyone in the tree with exactly that name, otherwise a new person.
 * People already linked to another account are never suggested as the member themselves.
 */
export function suggestPlan(
  r: JoinRequest,
  f: Family,
  linkedToAccounts: Set<string>,
): JoinPlan {
  const exists = (id: string | null) => (id && f.people.has(id) ? id : null);
  const everyone = [...f.people.keys()];

  const self =
    exists(r.self_person_id) ??
    onlyMatch(
      f,
      everyone.filter(
        (id) =>
          !linkedToAccounts.has(id) &&
          (!r.birth_date ||
            !f.people.get(id)!.birth_date ||
            f.people.get(id)!.birth_date === r.birth_date),
      ),
      r.full_name,
    );

  const parentsOfSelf = self ? (f.parents.get(self) ?? []) : [];
  const father =
    exists(r.father_person_id) ??
    onlyMatch(f, parentsOfSelf, r.father_name) ??
    onlyMatch(f, everyone, r.father_name);
  const mother =
    exists(r.mother_person_id) ??
    onlyMatch(f, parentsOfSelf, r.mother_name) ??
    (father
      ? onlyMatch(f, f.spouses.get(father) ?? [], r.mother_name)
      : null) ??
    onlyMatch(f, everyone, r.mother_name);

  const spousesOfSelf = self ? (f.spouses.get(self) ?? []) : [];
  const childrenOfSelf = self ? (f.children.get(self) ?? []) : [];
  const spouses = r.spouse_names.map(
    (n) => onlyMatch(f, spousesOfSelf, n) ?? onlyMatch(f, everyone, n) ?? "new",
  );

  return {
    self: self ?? "new",
    father: father ?? (r.father_name ? "new" : "skip"),
    mother: mother ?? (r.mother_name ? "new" : "skip"),
    spouses,
    children: r.children.map((c) => {
      const existing = onlyMatch(f, childrenOfSelf, c.name);
      const parents = existing ? (f.parents.get(existing) ?? []) : [];
      const known = spouses.findIndex(
        (s) => s !== "new" && parents.includes(s),
      );
      return {
        person: existing ?? "new",
        other_parent: known >= 0 ? known : spouses.length === 1 ? 0 : null,
      };
    }),
  };
}

/** Reads the review form back into a plan. Field names match the review page. */
export function planFromForm(
  form: FormData,
  r: Pick<JoinRequest, "spouse_names" | "children">,
): JoinPlan {
  const choice = (key: string): Choice => {
    const v = String(form.get(key) ?? "skip");
    return v === "" ? "skip" : v;
  };
  return {
    self: choice("self"),
    father: choice("father"),
    mother: choice("mother"),
    spouses: r.spouse_names.map((_, i) => choice(`spouse_${i}`)),
    children: r.children.map((_, i) => {
      const other = String(form.get(`child_${i}_other`) ?? "");
      return {
        person: choice(`child_${i}`),
        other_parent: other === "" ? null : Number(other),
      };
    }),
  };
}

/** " (passed away 1999)", " (passed away)" or "", for a relative in a join request. */
export function passedAwayNote(
  r: Pick<JoinRequest, "passed_away">,
  key: string,
) {
  if (!(key in r.passed_away)) return "";
  const date = r.passed_away[key];
  return date ? ` (passed away ${date.slice(0, 4)})` : " (passed away)";
}
