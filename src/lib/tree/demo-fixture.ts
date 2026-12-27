// The demo family (supabase/seed/demo-family.json) as tree data, with the same ids the SQL seed uses.
// Used by the tests.

import data from "../../../supabase/seed/demo-family.json";
// Plain JS module shared with the seed generator.
import { demoIds } from "../../../scripts/demo-ids.mjs";
import type { TreeLink, TreePerson } from "./family";
import type { Gender } from "@/lib/types";

const { personId, branchId } = demoIds(data) as {
  personId: (key: string) => string;
  branchId: (key: string) => string;
};

export const demo = { data, personId, branchId };

/** Person id by demo key, e.g. id("rayyan"). */
export const id = personId;

export const demoPeople: TreePerson[] = data.persons.map((p) => {
  const extra = p as {
    nickname?: string;
    death_date?: string;
    bio?: string;
    branch?: string;
  };
  return {
    id: personId(p.key),
    full_name: p.full_name,
    full_name_bn: p.full_name_bn,
    nickname: extra.nickname ?? null,
    gender: p.gender as Gender,
    birth_date: p.birth_date,
    death_date: extra.death_date ?? null,
    is_deceased: Boolean(extra.death_date),
    bio: extra.bio ?? null,
    branch_id: extra.branch ? branchId(extra.branch) : null,
  };
});

export const demoLinks: TreeLink[] = [
  ...data.children.flatMap(({ parents, children }) =>
    parents.flatMap((parent) =>
      children.map((child) => ({
        person_a: personId(parent),
        person_b: personId(child),
        type: "parent_of" as const,
      })),
    ),
  ),
  ...data.spouses.map(([a, b]) => {
    const [x, y] = [personId(a), personId(b)].sort();
    return { person_a: x, person_b: y, type: "spouse_of" as const };
  }),
];
