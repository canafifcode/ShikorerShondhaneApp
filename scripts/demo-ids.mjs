// Fixed ids for the demo family. Shared by the seed generator and the tests,
// so the SQL and the tests describe exactly the same tree.

export const PERSON_PREFIX = "d3e00000-0000-4000-8000-";
export const BRANCH_PREFIX = "d3e0b000-0000-4000-8000-";

const pad = (n) => n.toString(16).padStart(12, "0");

export function demoIds(data) {
  const persons = new Map(data.persons.map((p, i) => [p.key, `${PERSON_PREFIX}${pad(i + 1)}`]));
  const branches = new Map(data.branches.map((b, i) => [b.key, `${BRANCH_PREFIX}${pad(i + 1)}`]));

  const get = (map, kind) => (key) => {
    const id = map.get(key);
    if (!id) throw new Error(`Demo data refers to unknown ${kind} "${key}"`);
    return id;
  };
  return { personId: get(persons, "person"), branchId: get(branches, "branch") };
}
