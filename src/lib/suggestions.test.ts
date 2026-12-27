import { describe, expect, it } from "vitest";
import {
  changedFields,
  isOwnSuggestionPhoto,
  readPersonForm,
  showValue,
  summarize,
  type PersonValues,
} from "./suggestions";

const grandpa: PersonValues = {
  full_name: "Haji Abdul Karim",
  full_name_bn: null,
  nickname: null,
  gender: "male",
  birth_date: "1920-01-01",
  death_date: null,
  is_deceased: false,
  bio: null,
};

const form = (values: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
};

describe("reading a person form", () => {
  it("tidies blanks and treats a date of death as passed away", () => {
    const r = readPersonForm(
      form({
        full_name: " Karim ",
        full_name_bn: "",
        gender: "male",
        death_date: "1995-03-02",
        is_deceased_shown: "1",
      }),
    );
    expect(r.success && r.data).toMatchObject({
      full_name: "Karim",
      full_name_bn: null,
      death_date: "1995-03-02",
      is_deceased: true,
    });
  });

  it("keeps fields the form doesn't show, including the passed-away tick", () => {
    const r = readPersonForm(form({ bio: "A farmer." }), {
      ...grandpa,
      is_deceased: true,
    });
    expect(r.success && r.data).toEqual({
      ...grandpa,
      is_deceased: true,
      bio: "A farmer.",
    });
  });

  it("refuses impossible dates", () => {
    expect(
      readPersonForm(
        form({ full_name: "X Y", death_date: "1910-01-01" }),
        grandpa,
      ).success,
    ).toBe(false);
    expect(
      readPersonForm(form({ full_name: "X Y", birth_date: "2999-01-01" }))
        .success,
    ).toBe(false);
    expect(
      readPersonForm(form({ full_name: "X Y", birth_date: "1990-02-30" }))
        .success,
    ).toBe(false);
  });
});

describe("what changed", () => {
  it("lists only changed fields, without repeating 'passed away' when a date is given", () => {
    expect(
      changedFields(grandpa, {
        ...grandpa,
        death_date: "1995-03-02",
        is_deceased: true,
        bio: "A farmer.",
      }),
    ).toEqual({
      death_date: "1995-03-02",
      bio: "A farmer.",
    });
    expect(changedFields(grandpa, { ...grandpa, is_deceased: true })).toEqual({
      is_deceased: true,
    });
    expect(changedFields(grandpa, grandpa)).toEqual({});
  });

  it("describes suggestions for lists", () => {
    expect(
      summarize({
        kind: "edit",
        changes: { death_date: "1995-03-02", bio: "x" },
        photo_path: "u/suggestions/a.jpg",
      }),
    ).toBe("Date of death, About, Photo");
    expect(
      summarize({
        kind: "add_relative",
        changes: { relation: "father", full_name: "Abdul" },
        photo_path: null,
      }),
    ).toBe("Add father: Abdul");
    expect(showValue("death_date", "1995-03-02")).toBe("2 March 1995");
    expect(showValue("is_deceased", true)).toBe("Yes");
  });
});

it("accepts suggestion photos only from the member's own folder", () => {
  expect(isOwnSuggestionPhoto("abc/suggestions/1.jpg", "abc")).toBe(true);
  expect(isOwnSuggestionPhoto("admin/people/1.jpg", "abc")).toBe(false);
  expect(isOwnSuggestionPhoto("abc/suggestions/../../admin/x.jpg", "abc")).toBe(
    false,
  );
});
