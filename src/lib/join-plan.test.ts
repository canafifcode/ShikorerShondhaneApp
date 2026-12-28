import { describe, expect, it } from "vitest";
import { buildFamily } from "./tree/family";
import { demoLinks, demoPeople, id } from "./tree/demo-fixture";
import {
  normalizeName,
  planFromForm,
  similarPeople,
  suggestPlan,
} from "./join-plan";
import type { JoinRequest } from "./types";

const family = buildFamily(demoPeople, demoLinks);

const request = (over: Partial<JoinRequest>): JoinRequest => ({
  profile_id: "00000000-0000-4000-8000-0000000000aa",
  full_name: "New Person",
  full_name_bn: null,
  gender: "female",
  birth_date: "2000-01-01",
  bio: "Hello there, family.",
  father_name: null,
  mother_name: null,
  spouse_names: [],
  children: [],
  self_person_id: null,
  father_person_id: null,
  mother_person_id: null,
  passed_away: {},
  photo_path: null,
  created_at: "",
  updated_at: "",
  ...over,
});

describe("names", () => {
  it("ignores case, dots and extra spaces", () => {
    expect(normalizeName("  Md.  Abdul   JALIL ")).toBe("md abdul jalil");
  });

  it("finds exact names first, then names that contain each other", () => {
    const found = similarPeople(family, "abdul jalil");
    expect(found[0].id).toBe(id("abdul_jalil"));
    expect(similarPeople(family, "Jalil").map((p) => p.full_name)).toContain(
      "Mitu Jalil",
    );
  });
});

describe("suggesting a plan", () => {
  it("adds a newcomer under the parents named, with a new husband and children", () => {
    const plan = suggestPlan(
      request({
        full_name: "Lina Jalil",
        father_name: "abdul jalil",
        mother_name: "Nasima Akter",
        spouse_names: ["Someone New"],
        children: [{ name: "Baby", gender: "male" }],
      }),
      family,
      new Set(),
    );
    expect(plan).toEqual({
      self: "new",
      father: id("abdul_jalil"),
      mother: id("nasima"),
      spouses: ["new"],
      children: [{ person: "new", other_parent: 0 }],
    });
  });

  it("recognises someone already in the tree, with their real relatives", () => {
    const plan = suggestPlan(
      request({
        full_name: "Arif Jalil",
        gender: "male",
        birth_date: "1980-01-14",
        father_name: "Abdul Jalil",
        mother_name: "Parvin Akter",
        spouse_names: ["Sadia Islam"],
        children: [
          { name: "Ayaan Jalil", gender: "male" },
          { name: "Inaya Jalil", gender: "female" },
        ],
      }),
      family,
      new Set(),
    );
    expect(plan).toEqual({
      self: id("arif"),
      father: id("abdul_jalil"),
      mother: id("parvin"),
      spouses: [id("sadia")],
      children: [
        { person: id("ayaan"), other_parent: 0 },
        { person: id("inaya"), other_parent: 0 },
      ],
    });
  });

  it("doesn't suggest someone already linked to another account, or born on another day", () => {
    const r = request({ full_name: "Arif Jalil", birth_date: "1980-01-14" });
    expect(suggestPlan(r, family, new Set([id("arif")])).self).toBe("new");
    expect(
      suggestPlan({ ...r, birth_date: "1999-09-09" }, family, new Set()).self,
    ).toBe("new");
  });

  it("prefers what the member chose themselves", () => {
    const plan = suggestPlan(
      request({ father_name: "Abdul Jalil", father_person_id: id("arif") }),
      family,
      new Set(),
    );
    expect(plan.father).toBe(id("arif"));
  });

  it("leaves out parents nobody named, and doesn't guess the other parent with two spouses", () => {
    const plan = suggestPlan(
      request({
        spouse_names: ["One", "Two"],
        children: [{ name: "Kid", gender: null }],
      }),
      family,
      new Set(),
    );
    expect(plan.father).toBe("skip");
    expect(plan.mother).toBe("skip");
    expect(plan.children).toEqual([{ person: "new", other_parent: null }]);
  });
});

it("reads the review form back into a plan", () => {
  const form = new FormData();
  form.set("self", "new");
  form.set("father", id("abdul_jalil"));
  form.set("mother", "skip");
  form.set("spouse_0", "new");
  form.set("child_0", "new");
  form.set("child_0_other", "0");
  form.set("child_1", "skip");
  form.set("child_1_other", "");
  expect(
    planFromForm(form, {
      spouse_names: ["A"],
      children: [
        { name: "B", gender: null },
        { name: "C", gender: null },
      ],
    }),
  ).toEqual({
    self: "new",
    father: id("abdul_jalil"),
    mother: "skip",
    spouses: ["new"],
    children: [
      { person: "new", other_parent: 0 },
      { person: "skip", other_parent: null },
    ],
  });
});
