"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { blankToNull, firstIssue, type FormState } from "@/lib/forms";
import { removeFiles, slugify } from "@/lib/storage";
import type { EventStatus } from "@/lib/types";

const eventSchema = z.object({
  title: z.string().trim().min(2, "Enter a title."),
  title_bn: z.string().nullable(),
  year: z.coerce.number().int().min(1900, "Enter a valid year.").max(2200, "Enter a valid year."),
  event_date: z.iso.date().nullable(),
  location: z.string().nullable(),
  description: z.string().nullable(),
});

function readEvent(fd: FormData) {
  return eventSchema.safeParse({
    title: fd.get("title"),
    title_bn: blankToNull(fd.get("title_bn")),
    year: fd.get("year"),
    event_date: blankToNull(fd.get("event_date")),
    location: blankToNull(fd.get("location")),
    description: blankToNull(fd.get("description")),
  });
}

function refresh(id?: string) {
  revalidatePath("/admin/events");
  revalidatePath("/admin");
  revalidatePath("/events");
  if (id) revalidatePath(`/admin/events/${id}`);
}

export async function createEvent(_: FormState, fd: FormData): Promise<FormState> {
  const { profile } = await requireAdmin();
  const parsed = readEvent(fd);
  if (!parsed.success) return firstIssue(parsed.error);

  const supabase = await createClient();
  const { title, year } = parsed.data;
  const base = slugify(title.includes(String(year)) ? title : `${title} ${year}`) || `event-${year}`;

  // Retry with a suffix if the slug is taken.
  for (let attempt = 0; attempt < 5; attempt++) {
    const slug = attempt === 0 ? base : `${base}-${Math.random().toString(36).slice(2, 6)}`;
    const { data, error } = await supabase
      .from("events")
      .insert({ ...parsed.data, slug, created_by: profile.id })
      .select("id")
      .single();

    if (!error) {
      refresh();
      redirect(`/admin/events/${data.id}`);
    }
    if (error.code !== "23505") return { error: error.message };
  }
  return { error: "Couldn't create a unique link for this event. Try a different title." };
}

export async function updateEvent(id: string, _: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = readEvent(fd);
  if (!parsed.success) return firstIssue(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.from("events").update(parsed.data).eq("id", id);
  if (error) return { error: error.message };

  refresh(id);
  return { message: "Saved." };
}

export async function setEventStatus(id: string, fd: FormData) {
  await requireAdmin();
  const status = z.enum(["upcoming", "ongoing", "ended"]).parse(fd.get("status")) as EventStatus;
  const now = new Date().toISOString();

  const supabase = await createClient();
  const { data: current } = await supabase
    .from("events")
    .select("started_at")
    .eq("id", id)
    .single();

  const changes =
    status === "upcoming"
      ? { status, started_at: null, ended_at: null }
      : status === "ongoing"
        ? { status, started_at: current?.started_at ?? now, ended_at: null }
        : { status, started_at: current?.started_at ?? now, ended_at: now };

  const { error } = await supabase.from("events").update(changes).eq("id", id);
  if (error) throw new Error(error.message);
  refresh(id);
}

export async function setUploadsOpen(id: string, fd: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase
    .from("events")
    .update({ uploads_open: fd.get("open") === "true" })
    .eq("id", id);
  if (error) throw new Error(error.message);
  refresh(id);
}

export async function setEventCover(id: string, path: string): Promise<{ error?: string }> {
  await requireAdmin();
  if (!path.startsWith("admin/")) return { error: "Invalid file." };

  const supabase = await createClient();
  const { data: current } = await supabase.from("events").select("cover_path").eq("id", id).single();
  const { error } = await supabase.from("events").update({ cover_path: path }).eq("id", id);
  if (error) return { error: error.message };

  await removeFiles(supabase, [current?.cover_path]);
  refresh(id);
  return {};
}

export async function removeEventCover(id: string): Promise<{ error?: string }> {
  await requireAdmin();
  const supabase = await createClient();
  const { data: current } = await supabase.from("events").select("cover_path").eq("id", id).single();
  const { error } = await supabase.from("events").update({ cover_path: null }).eq("id", id);
  if (error) return { error: error.message };

  await removeFiles(supabase, [current?.cover_path]);
  refresh(id);
  return {};
}

export async function deleteEvent(id: string) {
  await requireAdmin();
  const supabase = await createClient();

  const [{ data: event }, { data: media }] = await Promise.all([
    supabase.from("events").select("cover_path").eq("id", id).single(),
    supabase.from("media").select("storage_path").eq("event_id", id),
  ]);

  const { error } = await supabase.from("events").delete().eq("id", id);
  if (error) throw new Error(error.message);

  await removeFiles(supabase, [event?.cover_path, ...(media ?? []).map((m) => m.storage_path)]);
  refresh();
  redirect("/admin/events");
}
