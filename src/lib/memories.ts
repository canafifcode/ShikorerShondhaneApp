import type { EventStatus, MediaType } from "./types";
import { messagesFor, type Messages } from "./i18n";

/** Matches the media bucket's allowed types (0001_init.sql). */
const ALLOWED: Record<string, MediaType> = {
  "image/jpeg": "image",
  "image/png": "image",
  "image/webp": "image",
  "image/heic": "image",
  "image/heif": "image",
  "video/mp4": "video",
  "video/quicktime": "video",
  "video/webm": "video",
};

/** Supabase's free plan refuses files over 50 MB, whatever the bucket allows. */
export const MEMORY_LIMITS = {
  imageMB: 15,
  videoMB: 50,
  perBatch: 20,
  captionLength: 500,
} as const;

export const ACCEPT = Object.keys(ALLOWED).join(",");

export function mediaKind(mime: string): MediaType | null {
  return ALLOWED[mime.toLowerCase()] ?? null;
}

/** Why this file can't be shared, or null if it can (in the reader's language). */
export function fileProblem(
  file: { name: string; type: string; size: number },
  m: Messages["events"]["files"] = messagesFor("en").events.files,
): string | null {
  const kind = mediaKind(file.type);
  if (!kind) return m.type(file.name);
  const limit =
    kind === "image" ? MEMORY_LIMITS.imageMB : MEMORY_LIMITS.videoMB;
  if (file.size > limit * 1024 * 1024) return m.size(file.name, kind, limit);
  if (file.size === 0) return m.empty(file.name);
  return null;
}

/** Where a member's upload is stored: <user>/<event>/<random>.<ext>, as the storage rules require. */
export function memoryPath(
  userId: string,
  eventId: string,
  fileName: string,
  id = crypto.randomUUID(),
) {
  const base = fileName.split(/[\\/]/).pop() ?? "";
  const ext = base.includes(".")
    ? base
        .split(".")
        .pop()!
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "")
        .slice(0, 5)
    : "";
  return `${userId}/${eventId}/${id}${ext ? `.${ext}` : ""}`;
}

export function isOwnMemoryPath(userId: string, eventId: string, path: string) {
  const parts = path.split("/");
  return (
    parts.length === 3 &&
    parts[0] === userId &&
    parts[1] === eventId &&
    /^[\w-]+(\.[a-z0-9]+)?$/.test(parts[2])
  );
}

/** Members can share once an admin starts the event, until uploads are closed. */
export function takesUploads(event: {
  status: EventStatus;
  uploads_open: boolean;
}) {
  return event.status !== "upcoming" && event.uploads_open;
}

/** Turns a URL segment back into an event slug ("eid-picnic-2025" or Bangla). */
export function slugParam(raw: string) {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}
