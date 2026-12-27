import { describe, expect, it } from "vitest";
import {
  fileProblem,
  isOwnMemoryPath,
  mediaKind,
  memoryPath,
  slugParam,
  takesUploads,
} from "./memories";

const MB = 1024 * 1024;
const user = "11111111-1111-4111-8111-111111111111";
const event = "22222222-2222-4222-8222-222222222222";

describe("memories", () => {
  it("knows photos from videos, and refuses anything else", () => {
    expect(mediaKind("image/jpeg")).toBe("image");
    expect(mediaKind("VIDEO/MP4")).toBe("video");
    expect(mediaKind("application/pdf")).toBeNull();
    expect(mediaKind("image/svg+xml")).toBeNull();
  });

  it("explains files that can't be shared", () => {
    expect(
      fileProblem({ name: "a.jpg", type: "image/jpeg", size: 2 * MB }),
    ).toBeNull();
    expect(
      fileProblem({ name: "a.mp4", type: "video/mp4", size: 40 * MB }),
    ).toBeNull();
    expect(
      fileProblem({ name: "a.jpg", type: "image/jpeg", size: 16 * MB }),
    ).toMatch(/under 15 MB/);
    expect(
      fileProblem({ name: "a.mov", type: "video/quicktime", size: 51 * MB }),
    ).toMatch(/under 50 MB/);
    expect(
      fileProblem({ name: "notes.pdf", type: "application/pdf", size: MB }),
    ).toMatch(/isn't a photo or video/);
    expect(fileProblem({ name: "a.png", type: "image/png", size: 0 })).toMatch(
      /empty/,
    );
  });

  it("stores uploads in the member's folder for that event, with a safe name", () => {
    const path = memoryPath(user, event, "My Picnic Photo.JPEG", "abc");
    expect(path).toBe(`${user}/${event}/abc.jpeg`);
    expect(memoryPath(user, event, "../../etc/passwd", "abc")).toBe(
      `${user}/${event}/abc`,
    );
    expect(isOwnMemoryPath(user, event, path)).toBe(true);
  });

  it("accepts only paths in the member's own folder for that event", () => {
    const other = "33333333-3333-4333-8333-333333333333";
    expect(isOwnMemoryPath(user, event, `${other}/${event}/abc.jpg`)).toBe(
      false,
    );
    expect(isOwnMemoryPath(user, event, `${user}/${other}/abc.jpg`)).toBe(
      false,
    );
    expect(isOwnMemoryPath(user, event, `${user}/${event}/x/abc.jpg`)).toBe(
      false,
    );
    expect(isOwnMemoryPath(user, event, `${user}/${event}/../abc.jpg`)).toBe(
      false,
    );
  });

  it("takes uploads only once the event has started and while they're open", () => {
    expect(takesUploads({ status: "upcoming", uploads_open: true })).toBe(
      false,
    );
    expect(takesUploads({ status: "ongoing", uploads_open: true })).toBe(true);
    expect(takesUploads({ status: "ended", uploads_open: true })).toBe(true);
    expect(takesUploads({ status: "ended", uploads_open: false })).toBe(false);
  });

  it("reads slugs from the address, Bangla included", () => {
    expect(slugParam("eid-picnic-2025")).toBe("eid-picnic-2025");
    expect(slugParam(encodeURIComponent("বনভোজন-২০২৫"))).toBe("বনভোজন-২০২৫");
    expect(slugParam("100%")).toBe("100%");
  });
});
