import { expect, it } from "vitest";
import { formatPhone, normalizePhone } from "./phone";

it("understands Bangladeshi numbers however they're written", () => {
  for (const n of [
    "01712345678",
    "01712-345678",
    "017 1234 5678",
    "8801712345678",
    "+8801712345678",
    "008801712345678",
  ]) {
    expect(normalizePhone(n)).toBe("+8801712345678");
  }
});

it("accepts other countries with their code", () => {
  expect(normalizePhone("+44 7911 123456")).toBe("+447911123456");
  expect(normalizePhone("(+1) 415-555-2671")).toBe("+14155552671");
});

it("refuses things that aren't phone numbers", () => {
  for (const n of [
    "",
    "12345",
    "0171234567",
    "01212345678",
    "+880123",
    "phone please",
    "+0123456789",
    "7911123456",
  ]) {
    expect(normalizePhone(n)).toBeNull();
  }
});

it("shows Bangladeshi numbers in a readable way", () => {
  expect(formatPhone("+8801712345678")).toBe("+880 1712-345678");
  expect(formatPhone("+447911123456")).toBe("+447911123456");
  expect(formatPhone(null)).toBeNull();
});

it("reads numbers typed with Bangla digits", () => {
  expect(normalizePhone("০১৭১২-৩৪৫৬৭৮")).toBe("+8801712345678");
  expect(normalizePhone("+৮৮০ ১৭১২ ৩৪৫৬৭৮")).toBe("+8801712345678");
});
