// Shrinks photos in the browser before they are uploaded, so they take far less of the
// storage allowance (Supabase's free plan has about 1 GB in all) and load faster for everyone.
// A 6 MB phone photo usually comes out well under 1 MB, with no difference you can see on screen.

/** Longest side, in pixels, for each kind of photo. */
export const PHOTO_SIZES = {
  /** Picnic photos and event covers: sharp full screen on a large monitor. */
  full: 2560,
  /** Profile photos: only ever shown small. */
  profile: 1024,
} as const;

const QUALITY = 0.82;

/** The width and height that fit within `max` on the longest side, never enlarging. */
export function fitWithin(width: number, height: number, max: number) {
  const scale = Math.min(1, max / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** "IMG_2041.HEIC" + "webp" → "IMG_2041.webp" */
export function withExtension(name: string, ext: string) {
  const base = name.split(/[\\/]/).pop() || "photo";
  const dot = base.lastIndexOf(".");
  return `${dot > 0 ? base.slice(0, dot) : base}.${ext}`;
}

/**
 * Returns a smaller copy of a photo (WebP, or JPEG where the browser can't make WebP),
 * at most `maxSide` pixels on its longest side. Gives back the original file unchanged
 * if it isn't a photo, if the browser can't read it (HEIC outside Safari, for example),
 * or if the copy wouldn't be smaller. The copy has no hidden details such as
 * the GPS location the phone saved in the original.
 */
export async function shrinkPhoto(
  file: File,
  maxSide: number = PHOTO_SIZES.full,
): Promise<File> {
  if (!file.type.startsWith("image/") || typeof createImageBitmap !== "function") {
    return file;
  }
  let bitmap: ImageBitmap;
  try {
    // "from-image" turns the photo the right way up, as the phone meant it.
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return file;
  }
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height, maxSide);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.imageSmoothingQuality = "high";

    const encode = (type: string) =>
      new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, QUALITY));

    ctx.drawImage(bitmap, 0, 0, width, height);
    let blob = await encode("image/webp");
    if (!blob || blob.type !== "image/webp") {
      // Older Safari can't make WebP. JPEG has no transparency, so put the photo on white.
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(bitmap, 0, 0, width, height);
      blob = await encode("image/jpeg");
    }
    if (!blob || blob.size === 0 || blob.size >= file.size) return file;

    const ext = blob.type === "image/webp" ? "webp" : "jpg";
    return new File([blob], withExtension(file.name, ext), {
      type: blob.type,
      lastModified: file.lastModified,
    });
  } catch {
    return file;
  } finally {
    bitmap.close();
  }
}
