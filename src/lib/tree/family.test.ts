import { describe, expect, it } from "vitest";
import {
  ancestors,
  branchMembers,
  buildFamily,
  descendants,
  familyUnits,
  generations,
  lineage,
  profileOf,
} from "./family";
import { CARD_W, layoutUnits, memberX } from "./layout";
import { demo, demoLinks, demoPeople, id } from "./demo-fixture";

const family = buildFamily(demoPeople, demoLinks);
const everyone = new Set(family.people.keys());
const names = (ids: Iterable<string>) =>
  [...ids].map((x) => family.people.get(x)!.full_name).sort();

describe("building the family", () => {
  it("loads every demo person and link", () => {
    expect(family.people.size).toBe(demo.data.persons.length);
    const parentLinks = [...family.children.values()].reduce(
      (n, c) => n + c.length,
      0,
    );
    expect(parentLinks).toBe(44);
    const marriages =
      [...family.spouses.values()].reduce((n, s) => n + s.length, 0) / 2;
    expect(marriages).toBe(13);
  });

  it("lists children oldest first", () => {
    expect(
      family.children
        .get(id("karim"))!
        .map((c) => family.people.get(c)!.full_name),
    ).toEqual(["Abdur Rahman", "Fatema Begum", "Abdul Jalil", "Rokeya Khatun"]);
  });

  it("keeps half-siblings' mothers apart", () => {
    expect(names(family.parents.get(id("arif"))!)).toEqual([
      "Abdul Jalil",
      "Parvin Akter",
    ]);
    expect(names(family.parents.get(id("mitu"))!)).toEqual([
      "Abdul Jalil",
      "Nasima Akter",
    ]);
  });

  it("ignores links to people who aren't loaded (e.g. hidden or deleted)", () => {
    const f = buildFamily(demoPeople.slice(0, 2), demoLinks);
    expect(f.children.get(id("karim"))).toEqual([]);
    expect(f.spouses.get(id("karim"))).toEqual([id("rahima")]);
  });
});

describe("generations", () => {
  const gen = generations(family);

  it("puts the eldest couple at the top and spans five generations", () => {
    expect(gen.get(id("karim"))).toBe(0);
    expect(gen.get(id("rahima"))).toBe(0);
    expect(Math.max(...gen.values())).toBe(4);
    expect(gen.get(id("rayyan"))).toBe(4);
    expect(gen.get(id("aaraf"))).toBe(4);
  });

  it("puts people who married in level with their spouse", () => {
    expect(gen.get(id("salma"))).toBe(gen.get(id("abdur_rahman")));
    expect(gen.get(id("parvin"))).toBe(1);
    expect(gen.get(id("nasima"))).toBe(1);
    expect(gen.get(id("mim"))).toBe(gen.get(id("sakib")));
  });

  it("puts every child exactly one row below their lowest parent", () => {
    for (const [child, parents] of family.parents) {
      if (!parents.length) continue;
      expect(gen.get(child)).toBe(
        Math.max(...parents.map((p) => gen.get(p)!)) + 1,
      );
    }
  });
});

describe("ancestors and descendants", () => {
  it("finds both sides of a second-cousin marriage", () => {
    expect(names(ancestors(family, id("aaraf")))).toEqual(
      names(
        [
          "afif",
          "tania",
          "kamal",
          "shirin",
          "habib",
          "rina",
          "abdur_rahman",
          "salma",
          "mohammad_ali",
          "fatema",
          "karim",
          "rahima",
        ].map(id),
      ),
    );
  });

  it("counts the eldest couple's descendants without the people who married in", () => {
    const down = descendants(family, id("karim"));
    expect(down.has(id("rayyan"))).toBe(true);
    expect(down.has(id("salma"))).toBe(false);
    expect(down.has(id("rahima"))).toBe(false);
    const marriedIn = [
      "salma",
      "mohammad_ali",
      "parvin",
      "nasima",
      "shirin",
      "ruma",
      "tanvir",
      "laila",
      "habib",
      "sadia",
      "mim",
    ];
    expect(down.size).toBe(demo.data.persons.length - 2 - marriedIn.length);
  });

  it("lineage includes the person's spouse and their descendants' spouses", () => {
    const line = lineage(family, id("shafiq"));
    for (const k of [
      "shafiq",
      "laila",
      "sakib",
      "mim",
      "rayyan",
      "fatema",
      "mohammad_ali",
      "karim",
    ]) {
      expect(line.has(id(k)), k).toBe(true);
    }
    expect(line.has(id("rina"))).toBe(false); // his sister isn't on his direct line
  });

  it("a branch is its head, their descendants and all their spouses", () => {
    const fatema = branchMembers(family, id("fatema"));
    for (const k of [
      "fatema",
      "mohammad_ali",
      "shafiq",
      "laila",
      "rina",
      "habib",
      "sakib",
      "mim",
      "tania",
      "afif",
      "rayyan",
      "aaraf",
    ]) {
      expect(fatema.has(id(k)), k).toBe(true);
    }
    expect(fatema.has(id("kamal"))).toBe(false);
    expect(fatema.has(id("karim"))).toBe(false);
  });
});

describe("family units", () => {
  const { units, unitOf, edges } = familyUnits(family, everyone);
  const unit = (k: string) => unitOf.get(id(k))!;
  const memberNames = (k: string) =>
    unit(k).members.map((m) => family.people.get(m)!.full_name);

  it("puts every person in exactly one unit", () => {
    const all = units.flatMap((u) => u.members);
    expect(all.length).toBe(family.people.size);
    expect(new Set(all).size).toBe(family.people.size);
  });

  it("draws couples husband-left, wife-right", () => {
    expect(memberNames("karim")).toEqual(["Haji Abdul Karim", "Rahima Khatun"]);
    expect(memberNames("nazma")).toEqual(["Tanvir Ahmed", "Nazma Rahman"]);
  });

  it("puts a man with two wives between them, first wife on the left", () => {
    expect(memberNames("abdul_jalil")).toEqual([
      "Parvin Akter",
      "Abdul Jalil",
      "Nasima Akter",
    ]);
  });

  it("draws each half-sibling from their own parents' marriage", () => {
    const toArif = edges.find((e) => e.child === id("arif"))!;
    const toMitu = edges.find((e) => e.child === id("mitu"))!;
    expect(toArif.sourceHandle).toBe("gap-0"); // between Parvin and Jalil
    expect(toMitu.sourceHandle).toBe("gap-1"); // between Jalil and Nasima
  });

  it("connects a second-cousin couple to both their families", () => {
    const into = edges.filter((e) => e.target === unit("afif").id);
    expect(into.map((e) => e.source).sort()).toEqual(
      [unit("kamal").id, unit("rina").id].sort(),
    );
    expect(edges.filter((e) => e.child === id("aaraf"))).toHaveLength(1);
  });

  it("keeps someone who never married on their own", () => {
    expect(memberNames("rokeya")).toEqual(["Rokeya Khatun"]);
  });

  it("only shows people in the visible set", () => {
    const visible = branchMembers(family, id("abdul_jalil"));
    const sub = familyUnits(family, visible);
    expect(
      sub.units.flatMap((u) => u.members).every((m) => visible.has(m)),
    ).toBe(true);
    expect(
      sub.edges.every(
        (e) => visible.has(e.child) && e.parents.every((p) => visible.has(p)),
      ),
    ).toBe(true);
  });
});

describe("layout", () => {
  const gen = generations(family);
  const { units, unitOf, edges } = familyUnits(family, everyone);
  const placed = layoutUnits(units, edges, gen);
  const at = new Map(placed.map((p) => [p.unit.id, p]));

  it("never overlaps two cards", () => {
    const boxes = placed.flatMap((p) =>
      p.unit.members.map((_, i) => ({ x: p.x + memberX(i), y: p.y })),
    );
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const sameRow = boxes[i].y === boxes[j].y;
        expect(sameRow && Math.abs(boxes[i].x - boxes[j].x) < CARD_W).toBe(
          false,
        );
      }
    }
  });

  it("puts each generation on its own row, children below parents", () => {
    for (const e of edges)
      expect(at.get(e.target)!.y).toBeGreaterThan(at.get(e.source)!.y);
    expect(at.get(unitOf.get(id("rayyan"))!.id)!.y).toBe(
      at.get(unitOf.get(id("aaraf"))!.id)!.y,
    );
  });

  it("returns nothing for an empty tree", () => {
    expect(layoutUnits([], [], new Map())).toEqual([]);
  });
});

describe("profile", () => {
  const p = (k: string) => profileOf(family, id(k))!;
  const name = (x: { full_name: string } | null) => x?.full_name ?? null;

  it("names the father and mother", () => {
    expect(name(p("mitu").father)).toBe("Abdul Jalil");
    expect(name(p("mitu").mother)).toBe("Nasima Akter");
    expect(p("karim").father).toBeNull();
  });

  it("groups a man's children under the wife they had them with", () => {
    const families = p("abdul_jalil").families.map((f) => [
      name(f.spouse),
      f.children.map((c) => c.full_name),
    ]);
    expect(families).toEqual([
      ["Parvin Akter", ["Arif Jalil"]],
      ["Nasima Akter", ["Mitu Jalil"]],
    ]);
  });

  it("shows a wife's view of the same marriage", () => {
    expect(
      p("salma").families.map((f) => [
        name(f.spouse),
        f.children.map((c) => c.full_name),
      ]),
    ).toEqual([
      ["Abdur Rahman", ["Kamal Hossain", "Jamal Uddin", "Nazma Rahman"]],
    ]);
  });

  it("marks half-siblings", () => {
    expect(p("arif").siblings.map((s) => [s.person.full_name, s.half])).toEqual(
      [["Mitu Jalil", true]],
    );
    expect(
      p("kamal").siblings.map((s) => [s.person.full_name, s.half]),
    ).toEqual([
      ["Jamal Uddin", false],
      ["Nazma Rahman", false],
    ]);
  });

  it("lists children whose other parent isn't in the tree separately", () => {
    // Leave Parvin out of the tree: Arif's mother is then unknown.
    const withoutParvin = profileOf(
      buildFamily(
        demoPeople.filter((x) => x.id !== id("parvin")),
        demoLinks,
      ),
      id("abdul_jalil"),
    )!;
    expect(
      withoutParvin.families.map((x) => [
        name(x.spouse),
        x.children.map((c) => c.full_name),
      ]),
    ).toEqual([
      ["Nasima Akter", ["Mitu Jalil"]],
      [null, ["Arif Jalil"]],
    ]);
  });

  it("returns null for someone not in the tree", () => {
    expect(profileOf(family, "missing")).toBeNull();
  });
});
