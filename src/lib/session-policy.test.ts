import { describe, expect, it } from "vitest";
import {
  judge,
  openActivity,
  sealActivity,
  signedInAtFrom,
  type Activity,
} from "./session-policy";

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const now = Date.UTC(2026, 11, 27, 12);
const SECRET = "test-secret-that-is-long-enough-123";

describe("deciding whether a session continues", () => {
  const base = {
    sessionId: "s1",
    signedInAt: now - 2 * 60 * MIN,
    now,
    area: "member" as const,
  };

  it("keeps an active session going and records the activity", () => {
    const r = judge({
      ...base,
      activity: {
        sessionId: "s1",
        startedAt: base.signedInAt,
        lastActive: now - 10 * MIN,
      },
    });
    expect(r.verdict).toBe("active");
    expect(r.next).toEqual({
      sessionId: "s1",
      startedAt: base.signedInAt,
      lastActive: now,
    });
  });

  it("signs out after 30 idle minutes, or 15 in the admin panel", () => {
    const activity = {
      sessionId: "s1",
      startedAt: base.signedInAt,
      lastActive: now - 20 * MIN,
    };
    expect(judge({ ...base, activity }).verdict).toBe("active");
    expect(judge({ ...base, activity, area: "admin" }).verdict).toBe("idle");
    expect(
      judge({ ...base, activity: { ...activity, lastActive: now - 31 * MIN } })
        .verdict,
    ).toBe("idle");
  });

  it("ends any session after 7 days, however active", () => {
    const signedInAt = now - 8 * DAY;
    const r = judge({
      ...base,
      signedInAt,
      activity: {
        sessionId: "s1",
        startedAt: signedInAt,
        lastActive: now - MIN,
      },
    });
    expect(r.verdict).toBe("expired");
  });

  it("treats a missing or foreign cookie as 'last active at login'", () => {
    expect(
      judge({ ...base, signedInAt: now - 5 * MIN, activity: null }).verdict,
    ).toBe("active");
    expect(judge({ ...base, activity: null }).verdict).toBe("idle"); // logged in 2 hours ago, cookie deleted
    const other: Activity = {
      sessionId: "someone-else",
      startedAt: now,
      lastActive: now,
    };
    expect(judge({ ...base, activity: other }).verdict).toBe("idle");
  });

  it("falls back to the cookie's start time when the token has no login time", () => {
    const activity = {
      sessionId: "s1",
      startedAt: now - 8 * DAY,
      lastActive: now - MIN,
    };
    expect(judge({ ...base, signedInAt: null, activity }).verdict).toBe(
      "expired",
    );
    expect(judge({ ...base, signedInAt: null, activity: null }).verdict).toBe(
      "active",
    ); // brand new
  });
});

describe("the activity cookie", () => {
  const a: Activity = {
    sessionId: "0b5f-uuid",
    startedAt: now - DAY,
    lastActive: now,
  };

  it("round-trips with the right secret", async () => {
    expect(await openActivity(await sealActivity(a, SECRET), SECRET)).toEqual(
      a,
    );
  });

  it("rejects edits, other secrets and junk", async () => {
    const sealed = await sealActivity(a, SECRET);
    const [id, started, , sig] = sealed.split(".");
    expect(
      await openActivity(`${id}.${started}.${now + DAY}.${sig}`, SECRET),
    ).toBeNull();
    expect(
      await openActivity(sealed, "another-secret-entirely-000000"),
    ).toBeNull();
    expect(await openActivity("nonsense", SECRET)).toBeNull();
    expect(await openActivity(undefined, SECRET)).toBeNull();
  });
});

it("reads the login time from the token's amr claim", () => {
  expect(
    signedInAtFrom({ amr: [{ method: "password", timestamp: 1_700_000_000 }] }),
  ).toBe(1_700_000_000_000);
  expect(signedInAtFrom({ amr: ["password"] })).toBeNull();
  expect(signedInAtFrom(null)).toBeNull();
});
