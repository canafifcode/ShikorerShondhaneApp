"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { removeFiles } from "@/lib/storage";
import { isOwnMemoryPath, MEMORY_LIMITS, takesUploads } from "@/lib/memories";
import type { FamilyEvent } from "@/lib/types";
import { getI18n } from "@/lib/i18n/server";
import type { Messages } from "@/lib/i18n";

const itemsSchema = (e: Messages["events"]["errors"]) =>
  z
    .array(
      z.object({
        path: z.string().max(300),
        type: z.enum(["image", "video"]),
        caption: z
          .string()
          .trim()
          .max(
            MEMORY_LIMITS.captionLength,
            e.captionLong(MEMORY_LIMITS.captionLength),
          )
          .transform((c) => c || null),
      }),
    )
    .min(1, e.chooseOne)
    .max(MEMORY_LIMITS.perBatch, e.batch(MEMORY_LIMITS.perBatch));

export type ShareItem = {
  path: string;
  type: "image" | "video";
  caption: string;
};

/**
 * Saves photos and videos the browser has already put in the member's folder,
 * as waiting for an admin. If anything goes wrong, the files are removed again.
 */
export async function shareMemories(
  eventId: string,
  items: ShareItem[],
): Promise<{ error?: string; count?: number }> {
  const [{ user, profile }, { t }] = await Promise.all([
    requireUser("/events"),
    getI18n(),
  ]);
  const e = t.events.errors;
  const supabase = await createClient();
  // Only ever clean up files in this member's folder for this event.
  const paths = (Array.isArray(items) ? items : [])
    .map((i) => i?.path)
    .filter(
      (p): p is string =>
        typeof p === "string" && isOwnMemoryPath(user.id, eventId, p),
    );
  const fail = async (error: string) => {
    await removeFiles(supabase, paths);
    return { error };
  };

  if (profile.status !== "approved") return fail(e.notApproved);
  if (!z.uuid().safeParse(eventId).success) return fail(e.noEvent);
  const parsed = itemsSchema(e).safeParse(items);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? e.check);
  if (parsed.data.some((i) => !isOwnMemoryPath(user.id, eventId, i.path)))
    return fail(e.uploadWrong);

  const { data: event } = await supabase
    .from("events")
    .select("id, slug, status, uploads_open")
    .eq("id", eventId)
    .maybeSingle<
      Pick<FamilyEvent, "id" | "slug" | "status" | "uploads_open">
    >();
  if (!event) return fail(e.noEvent);
  if (!takesUploads(event)) return fail(e.closed);

  const { error } = await supabase.from("media").insert(
    parsed.data.map((i) => ({
      event_id: eventId,
      uploader_id: user.id,
      type: i.type,
      storage_path: i.path,
      caption: i.caption,
    })),
  );
  if (error) return fail(error.code === "23505" ? e.duplicate : e.saveFailed);

  revalidatePath(`/events/${event.slug}`);
  revalidatePath("/admin/media");
  revalidatePath("/admin");
  return { count: parsed.data.length };
}

/** Take back an upload the admins haven't looked at yet. */
export async function removeMyUpload(form: FormData) {
  const { user } = await requireUser("/events");
  const id = z.uuid().parse(form.get("id"));
  const supabase = await createClient();
  const { data } = await supabase
    .from("media")
    .delete()
    .eq("id", id)
    .eq("uploader_id", user.id)
    .eq("status", "pending")
    .select("storage_path, events(slug)")
    .returns<{ storage_path: string; events: { slug: string } | null }[]>();

  await removeFiles(
    supabase,
    (data ?? []).map((d) => d.storage_path),
  );
  const slug = data?.[0]?.events?.slug;
  if (slug) revalidatePath(`/events/${slug}`);
  revalidatePath("/admin/media");
}

/** Likes or unlikes an approved photo or video for the member; returns the new state. */
export async function toggleLike(mediaId: string): Promise<{ liked: boolean; likes: number } | { error: true }> {
  const id = z.uuid().safeParse(mediaId);
  if (!id.success) return { error: true };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("toggle_like", { target: id.data }).single<{ liked: boolean; likes: number }>();
  if (error || !data) return { error: true };
  return { liked: data.liked, likes: Number(data.likes) };
}
