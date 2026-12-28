"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { MEDIA_BUCKET } from "@/lib/storage";
import { PHOTO_SIZES, shrinkPhoto } from "@/lib/shrink-photo";
import { personPhotoPath, PROFILE_PHOTO_MB } from "@/lib/join-photo";

/**
 * An optional photo for a person who is being added. The photo uploads as soon as it is
 * chosen (to admin/people/...); the form sends its path as `photo_path`.
 * Clears itself when its form is reset, as "Add relative" does after each person.
 */
export function PhotoField() {
  const [path, setPath] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hidden = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const form = hidden.current?.form;
    if (!form) return;
    const clear = () => {
      setPath("");
      setPreview(null);
      setError(null);
    };
    form.addEventListener("reset", clear);
    return () => form.removeEventListener("reset", clear);
  }, []);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  async function upload(original: File) {
    setError(null);
    if (!original.type.startsWith("image/")) return setError("Choose an image file.");
    setBusy(true);
    const file = await shrinkPhoto(original, PHOTO_SIZES.profile);
    if (file.size > PROFILE_PHOTO_MB * 1024 * 1024) {
      setBusy(false);
      return setError(`Images must be under ${PROFILE_PHOTO_MB} MB.`);
    }
    const target = personPhotoPath(file.name);
    const { error: upErr } = await createClient().storage.from(MEDIA_BUCKET).upload(target, file, { contentType: file.type });
    setBusy(false);
    if (upErr) return setError(upErr.message);
    setPath(target);
    setPreview(URL.createObjectURL(file));
  }

  return (
    <div>
      <span className="mb-1 block text-sm font-medium text-slate-700">Photo (optional)</span>
      <input ref={hidden} type="hidden" name="photo_path" value={path} />
      <div className="flex items-center gap-4">
        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full border border-slate-200 bg-slate-100">
          {preview && (
            // eslint-disable-next-line @next/next/no-img-element -- a local preview
            <img src={preview} alt="" className="h-full w-full object-cover" />
          )}
        </div>
        <div className="space-y-1 text-sm">
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => picker.current?.click()}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60"
            >
              {busy ? "Uploading…" : preview ? "Change photo" : "Choose a photo"}
            </button>
            {preview && !busy && (
              <button
                type="button"
                onClick={() => {
                  setPath("");
                  setPreview(null);
                }}
                className="text-slate-500 hover:text-slate-900"
              >
                Remove
              </button>
            )}
          </div>
          <input
            ref={picker}
            type="file"
            accept="image/*"
            className="sr-only"
            aria-label="Photo (optional)"
            tabIndex={-1}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) upload(file);
            }}
          />
          {error && (
            <p role="alert" className="text-xs text-red-700">
              {error}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
