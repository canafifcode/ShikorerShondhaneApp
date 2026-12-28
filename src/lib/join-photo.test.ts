import { expect, it } from "vitest";
import { isJoinPhotoPath, isOwnPhotoPath, isPersonPhotoPath, joinPhotoPath, ownPhotoPath, personPhotoPath } from "./join-photo";

const uid = "11111111-2222-4333-8444-555555555555";

it("puts a sign-up photo in the member's own join folder", () => {
  expect(joinPhotoPath(uid, "me.webp", "abc")).toBe(`${uid}/join/abc.webp`);
  expect(joinPhotoPath(uid, "C:\\fakepath\\Photo.JPG", "abc")).toBe(`${uid}/join/abc.jpg`);
  expect(joinPhotoPath(uid, "no-extension", "abc")).toBe(`${uid}/join/abc.jpg`);
  expect(isJoinPhotoPath(uid, joinPhotoPath(uid, "me.webp"))).toBe(true);
});

it("refuses join paths outside the member's own folder", () => {
  for (const p of [
    `other/join/a.webp`,
    `${uid}/suggestions/a.webp`,
    `${uid}/join/../a.webp`,
    `${uid}/join/x/a.webp`,
    `${uid}/join/a`,
  ]) {
    expect(isJoinPhotoPath(uid, p)).toBe(false);
  }
});

it("keeps the tree's photos under admin/people", () => {
  expect(personPhotoPath("a.png", "abc")).toBe("admin/people/abc.png");
  expect(isPersonPhotoPath("admin/people/abc.webp")).toBe(true);
  expect(isPersonPhotoPath("admin/events/abc.webp")).toBe(false);
  expect(isPersonPhotoPath("admin/people/../x.webp")).toBe(false);
  expect(isPersonPhotoPath(`${uid}/join/abc.webp`)).toBe(false);
});

it("keeps an approved member's own photo in their profile folder", () => {
  expect(ownPhotoPath(uid, "profile", "me.webp", "abc")).toBe(`${uid}/profile/abc.webp`);
  expect(isOwnPhotoPath(uid, "profile", `${uid}/profile/abc.webp`)).toBe(true);
  expect(isOwnPhotoPath(uid, "profile", `${uid}/join/abc.webp`)).toBe(false);
  expect(isOwnPhotoPath(uid, "join", `${uid}/profile/abc.webp`)).toBe(false);
});
