import { describe, expect, it } from "vitest";
import { fitWithin, PHOTO_SIZES, shrinkPhoto, withExtension } from "./shrink-photo";

describe("fitWithin", () => {
  it("shrinks the longest side to the limit and keeps the shape", () => {
    expect(fitWithin(8000, 6000, 2560)).toEqual({ width: 2560, height: 1920 });
    expect(fitWithin(3000, 4000, 1024)).toEqual({ width: 768, height: 1024 });
  });

  it("never enlarges a small photo", () => {
    expect(fitWithin(800, 600, PHOTO_SIZES.full)).toEqual({ width: 800, height: 600 });
  });
});

describe("withExtension", () => {
  it("swaps the ending and keeps the name", () => {
    expect(withExtension("IMG_2041.HEIC", "webp")).toBe("IMG_2041.webp");
    expect(withExtension("picnic.2025.jpeg", "jpg")).toBe("picnic.2025.jpg");
    expect(withExtension("photo", "webp")).toBe("photo.webp");
    expect(withExtension("C:\\fakepath\\a.png", "webp")).toBe("a.webp");
  });
});

describe("shrinkPhoto", () => {
  it("leaves videos alone", async () => {
    const video = new File(["x"], "clip.mp4", { type: "video/mp4" });
    expect(await shrinkPhoto(video)).toBe(video);
  });

  it("gives back the original where the browser can't read photos", async () => {
    // The test runner has no createImageBitmap, like a browser that can't decode the file.
    const photo = new File(["x"], "a.jpg", { type: "image/jpeg" });
    expect(await shrinkPhoto(photo)).toBe(photo);
  });
});
