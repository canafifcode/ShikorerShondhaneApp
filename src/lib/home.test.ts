import { describe, expect, it } from "vitest";
import { daysUntil, pickNextEvent } from "./home";

const ev = (
  id: string,
  status: "upcoming" | "ongoing" | "ended",
  event_date: string | null,
  year = 2026,
) => ({ id, status, event_date, year });
const now = new Date("2026-12-27T10:00:00Z");

describe("home page picnic", () => {
  it("features a picnic happening now first", () => {
    expect(
      pickNextEvent(
        [ev("a", "upcoming", "2027-01-15"), ev("b", "ongoing", "2026-12-27")],
        now,
      )?.id,
    ).toBe("b");
  });

  it("otherwise the soonest upcoming one still ahead", () => {
    const list = [
      ev("late", "upcoming", "2027-03-01"),
      ev("past", "upcoming", "2026-01-01"),
      ev("soon", "upcoming", "2027-01-15"),
    ];
    expect(pickNextEvent(list, now)?.id).toBe("soon");
  });

  it("otherwise the most recent past one, or nothing", () => {
    expect(
      pickNextEvent(
        [
          ev("old", "ended", "2024-01-10", 2024),
          ev("new", "ended", "2025-01-12", 2025),
        ],
        now,
      )?.id,
    ).toBe("new");
    expect(pickNextEvent([], now)).toBeNull();
  });

  it("counts days to go in Bangladesh time", () => {
    expect(daysUntil("2027-01-15", now)).toBe(19);
    expect(daysUntil("2026-12-28", new Date("2026-12-27T19:00:00Z"))).toBe(0); // already the 28th in Dhaka
    expect(daysUntil("2026-12-20", now)).toBe(-7);
    expect(daysUntil(null, now)).toBeNull();
    expect(daysUntil("soon", now)).toBeNull();
  });
});
