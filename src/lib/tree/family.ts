// Family graph logic, independent of the UI so it can be tested on its own.

import type { Gender } from "@/lib/types";

export type TreePerson = {
  id: string;
  full_name: string;
  full_name_bn: string | null;
  nickname: string | null;
  gender: Gender | null;
  birth_date: string | null;
  death_date: string | null;
  is_deceased: boolean;
  bio: string | null;
  branch_id: string | null;
  photo_url?: string | null;
};

export type TreeLink = {
  person_a: string;
  person_b: string;
  type: "parent_of" | "spouse_of";
};

export type Family = {
  people: Map<string, TreePerson>;
  parents: Map<string, string[]>;
  children: Map<string, string[]>;
  spouses: Map<string, string[]>;
};

const byBirth = (f: Pick<Family, "people">) => (a: string, b: string) => {
  const pa = f.people.get(a)!;
  const pb = f.people.get(b)!;
  return (
    (pa.birth_date ?? "9999").localeCompare(pb.birth_date ?? "9999") ||
    pa.full_name.localeCompare(pb.full_name)
  );
};

/** Index people and links. Links to people who aren't in `people` are ignored. */
export function buildFamily(people: TreePerson[], links: TreeLink[]): Family {
  const f: Family = {
    people: new Map(people.map((p) => [p.id, p])),
    parents: new Map(),
    children: new Map(),
    spouses: new Map(),
  };
  for (const p of people) {
    f.parents.set(p.id, []);
    f.children.set(p.id, []);
    f.spouses.set(p.id, []);
  }
  for (const l of links) {
    if (
      !f.people.has(l.person_a) ||
      !f.people.has(l.person_b) ||
      l.person_a === l.person_b
    )
      continue;
    if (l.type === "parent_of") {
      f.children.get(l.person_a)!.push(l.person_b);
      f.parents.get(l.person_b)!.push(l.person_a);
    } else {
      f.spouses.get(l.person_a)!.push(l.person_b);
      f.spouses.get(l.person_b)!.push(l.person_a);
    }
  }
  const sort = byBirth(f);
  for (const m of [f.parents, f.children, f.spouses])
    for (const list of m.values()) list.sort(sort);
  return f;
}

function walk(start: string, next: (id: string) => string[]): Set<string> {
  const seen = new Set<string>();
  const stack = [...next(start)];
  while (stack.length) {
    const id = stack.pop()!;
    if (seen.has(id) || id === start) continue;
    seen.add(id);
    stack.push(...next(id));
  }
  return seen;
}

export const ancestors = (f: Family, id: string) =>
  walk(id, (x) => f.parents.get(x) ?? []);
export const descendants = (f: Family, id: string) =>
  walk(id, (x) => f.children.get(x) ?? []);

/** A person, everyone they descend from, everyone descended from them, and the spouses on their line. */
export function lineage(f: Family, id: string): Set<string> {
  const down = descendants(f, id);
  const set = new Set<string>([id, ...ancestors(f, id), ...down]);
  for (const p of [id, ...down])
    for (const s of f.spouses.get(p) ?? []) set.add(s);
  return set;
}

/** Everyone in a branch: its head, their descendants, and the spouses of all of them. */
export function branchMembers(f: Family, rootId: string): Set<string> {
  const core = [rootId, ...descendants(f, rootId)];
  const set = new Set(core);
  for (const p of core) for (const s of f.spouses.get(p) ?? []) set.add(s);
  return set;
}

/**
 * Generation number for everyone, 0 = oldest. Children are one below their lowest parent;
 * someone who married into the family (no parents in the tree) sits level with their spouse.
 */
export function generations(f: Family): Map<string, number> {
  const gen = new Map<string, number>();
  for (const id of f.people.keys()) gen.set(id, 0);

  // Values only ever increase and the database forbids cycles, so this settles quickly.
  for (let round = 0; round <= f.people.size; round++) {
    let changed = false;
    for (const id of f.people.keys()) {
      const parents = f.parents.get(id)!;
      let g: number;
      if (parents.length) {
        g = Math.max(...parents.map((p) => gen.get(p)!)) + 1;
      } else {
        const anchored = f.spouses
          .get(id)!
          .filter((s) => f.parents.get(s)!.length > 0);
        g = anchored.length ? Math.max(...anchored.map((s) => gen.get(s)!)) : 0;
      }
      if (g > gen.get(id)!) {
        gen.set(id, g);
        changed = true;
      }
    }
    if (!changed) break;
  }
  return gen;
}

/** A married couple (or a person with several spouses, or a single person) drawn as one block. */
export type Unit = { id: string; members: string[] };

export type UnitEdge = {
  id: string;
  source: string;
  target: string;
  /** "gap-i": between members i and i+1 (both parents); "m-i": under member i (one parent). */
  sourceHandle: string;
  /** "t-i": above member i, the child. */
  targetHandle: string;
  child: string;
  parents: string[];
};

/** Left-to-right order inside a unit: husband left of wife; a person with several spouses in the middle. */
function orderMembers(f: Family, members: string[]): string[] {
  if (members.length === 1) return members;
  const inUnit = new Set(members);
  const spousesIn = (id: string) =>
    (f.spouses.get(id) ?? []).filter((s) => inUnit.has(s));

  if (members.length === 2) {
    const [a, b] = members;
    const ga = f.people.get(a)!.gender;
    const gb = f.people.get(b)!.gender;
    if (ga === "female" && gb === "male") return [b, a];
    if (ga === gb || !ga || !gb) {
      // Put the one born into the family on the left, for a stable order.
      return f.parents.get(b)!.length > f.parents.get(a)!.length
        ? [b, a]
        : [a, b];
    }
    return [a, b];
  }

  const hub = [...members].sort(
    (a, b) => spousesIn(b).length - spousesIn(a).length || byBirth(f)(a, b),
  )[0];
  // Spouses in birth order, split around the hub: [first spouse, hub, second spouse].
  const partners = spousesIn(hub);
  const half = Math.ceil(partners.length / 2);
  const ordered = [...partners.slice(0, half), hub, ...partners.slice(half)];
  // Anyone further away in a chain of marriages goes on the ends.
  const rest = members.filter((m) => !ordered.includes(m)).sort(byBirth(f));
  return [...ordered, ...rest];
}

/** Group the visible people into units (connected by marriage) and connect parents' units to children. */
export function familyUnits(
  f: Family,
  visible: Set<string>,
): { units: Unit[]; unitOf: Map<string, Unit>; edges: UnitEdge[] } {
  const units: Unit[] = [];
  const unitOf = new Map<string, Unit>();
  const sort = byBirth(f);

  for (const id of [...visible].sort(sort)) {
    if (unitOf.has(id)) continue;
    const members: string[] = [];
    const stack = [id];
    while (stack.length) {
      const x = stack.pop()!;
      if (members.includes(x)) continue;
      members.push(x);
      for (const s of f.spouses.get(x) ?? []) if (visible.has(s)) stack.push(s);
    }
    const unit = {
      id: `u:${[...members].sort()[0]}`,
      members: orderMembers(f, members),
    };
    units.push(unit);
    for (const m of members) unitOf.set(m, unit);
  }

  const edges: UnitEdge[] = [];
  for (const child of visible) {
    const parents = (f.parents.get(child) ?? []).filter((p) => visible.has(p));
    if (!parents.length) continue;
    const target = unitOf.get(child)!;
    const targetHandle = `t-${target.members.indexOf(child)}`;

    const byUnit = new Map<Unit, string[]>();
    for (const p of parents)
      byUnit.set(unitOf.get(p)!, [...(byUnit.get(unitOf.get(p)!) ?? []), p]);

    for (const [source, ps] of byUnit) {
      if (source === target) continue; // only possible with inconsistent data
      const idx = ps
        .map((p) => source.members.indexOf(p))
        .sort((a, b) => a - b);
      const sourceHandle =
        idx.length >= 2 && idx[1] - idx[0] === 1
          ? `gap-${idx[0]}`
          : `m-${idx[0]}`;
      edges.push({
        id: `e:${source.id}>${child}`,
        source: source.id,
        target: target.id,
        sourceHandle,
        targetHandle,
        child,
        parents: ps,
      });
    }
  }
  return { units, unitOf, edges };
}

/** One marriage (or children whose other parent isn't in the tree) for a profile page. */
export type ProfileFamily = {
  spouse: TreePerson | null;
  children: TreePerson[];
};

export type Profile = {
  person: TreePerson;
  father: TreePerson | null;
  mother: TreePerson | null;
  /** Parents whose gender isn't set, so they can't be called father or mother. */
  otherParents: TreePerson[];
  /** Each spouse with the children they had together, then children with no other parent in the tree. */
  families: ProfileFamily[];
  /** Brothers and sisters; `half` when they share only one parent. */
  siblings: { person: TreePerson; half: boolean }[];
};

/** Everything a person's profile page shows about their close family. */
export function profileOf(f: Family, id: string): Profile | null {
  const person = f.people.get(id);
  if (!person) return null;
  const get = (x: string) => f.people.get(x)!;

  const parents = (f.parents.get(id) ?? []).map(get);
  const father = parents.find((p) => p.gender === "male") ?? null;
  const mother = parents.find((p) => p.gender === "female") ?? null;
  const otherParents = parents.filter((p) => p !== father && p !== mother);

  const children = f.children.get(id) ?? [];
  const families: ProfileFamily[] = (f.spouses.get(id) ?? []).map((s) => ({
    spouse: get(s),
    children: children.filter((c) => f.parents.get(c)!.includes(s)).map(get),
  }));
  const placed = new Set(
    families.flatMap((fam) => fam.children.map((c) => c.id)),
  );
  const unplaced = children.filter((c) => !placed.has(c)).map(get);
  if (unplaced.length) families.push({ spouse: null, children: unplaced });

  const myParents = new Set(f.parents.get(id) ?? []);
  const siblingIds = new Set(
    [...myParents].flatMap((p) => f.children.get(p) ?? []),
  );
  siblingIds.delete(id);
  const siblings = [...siblingIds].sort(byBirth(f)).map((s) => {
    const theirs = f.parents.get(s) ?? [];
    const shared = theirs.filter((p) => myParents.has(p)).length;
    const half = shared < Math.max(myParents.size, theirs.length);
    return { person: get(s), half };
  });

  return { person, father, mother, otherParents, families, siblings };
}
