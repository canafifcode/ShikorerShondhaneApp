"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { MEDIA_BUCKET } from "@/lib/storage";
import { PHOTO_SIZES, shrinkPhoto } from "@/lib/shrink-photo";
import { buttonClass } from "./form";

const MAX_MB = 10;

/**
 * Uploads one image straight from the browser to storage (admin/<folder>/...),
 * then hands the stored path to a server action that saves it on the record.
 */
export function ImageUpload({
  folder,
  currentUrl,
  onUploaded,
  onRemove,
  label = "Upload photo",
  shape = "wide",
}: {
  folder: string;
  currentUrl: string | null;
  onUploaded: (path: string) => Promise<{ error?: string }>;
  onRemove?: () => Promise<{ error?: string }>;
  label?: string;
  shape?: "wide" | "round";
}) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();
  const router = useRouter();

  async function upload(original: File) {
    setError(null);
    if (!original.type.startsWith("image/")) return setError("Choose an image file.");

    setBusy(true);
    // Round photos are people's portraits, shown small; wide ones are event covers.
    const file = await shrinkPhoto(original, shape === "round" ? PHOTO_SIZES.profile : PHOTO_SIZES.full);
    if (file.size > MAX_MB * 1024 * 1024) {
      setBusy(false);
      return setError(`Images must be under ${MAX_MB} MB.`);
    }
    const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
    const path = `admin/${folder}/${crypto.randomUUID()}.${ext}`;
    const { error: upErr } = await createClient()
      .storage.from(MEDIA_BUCKET)
      .upload(path, file, { contentType: file.type });

    if (upErr) {
      setBusy(false);
      return setError(upErr.message);
    }
    const res = await onUploaded(path);
    setBusy(false);
    if (res.error) return setError(res.error);
    startTransition(() => router.refresh());
  }

  async function remove() {
    if (!onRemove || !window.confirm("Remove this photo?")) return;
    setBusy(true);
    const res = await onRemove();
    setBusy(false);
    if (res.error) return setError(res.error);
    startTransition(() => router.refresh());
  }

  const frame =
    shape === "round"
      ? "h-28 w-28 rounded-full"
      : "aspect-video w-full max-w-md rounded-lg";

  return (
    <div className="space-y-3">
      <div className={`${frame} overflow-hidden border border-slate-200 bg-slate-100`}>
        {currentUrl ? (
          // Signed URLs change every request, so the image optimizer can't cache them.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={currentUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-slate-400">No photo</div>
        )}
      </div>
      <div className="flex items-center gap-2">
        <input
          ref={input}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) upload(file);
            e.target.value = "";
          }}
        />
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className={buttonClass("secondary", "sm")}>
          {busy ? "Uploading…" : currentUrl ? "Replace photo" : label}
        </button>
        {currentUrl && onRemove && (
          <button type="button" disabled={busy} onClick={remove} className={buttonClass("danger", "sm")}>
            Remove
          </button>
        )}
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
