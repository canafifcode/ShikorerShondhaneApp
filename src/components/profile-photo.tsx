"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { MEDIA_BUCKET } from "@/lib/storage";
import { PHOTO_SIZES, shrinkPhoto } from "@/lib/shrink-photo";
import { ownPhotoPath, PROFILE_PHOTO_MB, type PhotoFolder } from "@/lib/join-photo";
import { saveJoinPhoto, saveMyPhoto } from "@/app/(site)/account/actions";
import { useI18n } from "@/components/i18n";
import type { Messages } from "@/lib/i18n";

/** Checks and shrinks a chosen profile photo: the file to send, or what's wrong with it. */
export async function prepareProfilePhoto(
  file: File,
  m: Messages["common"]["photo"],
): Promise<{ file: File } | { error: string }> {
  if (!file.type.startsWith("image/")) return { error: m.chooseImage };
  const small = await shrinkPhoto(file, PHOTO_SIZES.profile);
  if (small.size > PROFILE_PHOTO_MB * 1024 * 1024) return { error: m.tooBig(PROFILE_PHOTO_MB) };
  return { file: small };
}

// "join": someone waiting for approval (the photo goes with their join request).
// "profile": an approved member (the photo goes onto their tree entry, or waits on their account).
const SAVE = { join: saveJoinPhoto, profile: saveMyPhoto } satisfies Record<PhotoFolder, unknown>;

/**
 * Uploads a photo to one of the signed-in member's own folders and saves it as their photo.
 * Returns an error message, or null when it worked.
 */
export async function uploadOwnPhoto(
  file: File,
  folder: PhotoFolder,
  failed: string,
  userId?: string,
): Promise<string | null> {
  const supabase = createClient();
  const uid = userId ?? (await supabase.auth.getUser()).data.user?.id;
  if (!uid) return failed;
  const path = ownPhotoPath(uid, folder, file.name);
  const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, file, { contentType: file.type });
  if (error) return failed;
  const res = await SAVE[folder](path);
  return res.error ?? null;
}

export const uploadJoinPhoto = (file: File, failed: string, userId?: string) =>
  uploadOwnPhoto(file, "join", failed, userId);

/** A round preview with Choose / Change and Remove buttons. */
export function PhotoChooser({
  previewUrl,
  onPick,
  onRemove,
  busy = false,
  status,
  error,
  label,
}: {
  previewUrl: string | null;
  onPick: (file: File) => void;
  onRemove?: () => void;
  busy?: boolean;
  status?: string | null;
  error?: string | null;
  label: string;
}) {
  const { t } = useI18n();
  const m = t.common.photo;
  const input = useRef<HTMLInputElement>(null);

  return (
    <div className="flex items-center gap-4">
      <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-stone-200 bg-stone-100">
        {previewUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- a local preview or a signed URL
          <img src={previewUrl} alt={m.yours} className="h-full w-full object-cover" />
        ) : (
          <svg viewBox="0 0 24 24" aria-hidden="true" className="h-10 w-10 text-stone-300">
            <path fill="currentColor" d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm0 2c-4.4 0-8 2.7-8 6v2h16v-2c0-3.3-3.6-6-8-6Z" />
          </svg>
        )}
      </div>
      <div className="space-y-1.5 text-sm">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => input.current?.click()}
            className="rounded-md border border-stone-300 bg-white px-3 py-1.5 font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-60"
          >
            {previewUrl ? m.change : m.choose}
          </button>
          {previewUrl && onRemove && !busy && (
            <button type="button" onClick={onRemove} className="text-stone-500 hover:text-stone-900">
              {t.common.remove}
            </button>
          )}
        </div>
        <input
          ref={input}
          type="file"
          accept="image/*"
          className="sr-only"
          aria-label={label}
          tabIndex={-1}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) onPick(file);
          }}
        />
        {status && (
          <p className="text-xs text-stone-500" aria-live="polite">
            {status}
          </p>
        )}
        {error && (
          <p role="alert" className="text-xs text-red-700">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * On the account page: add, change or remove your photo. `folder` "join" while waiting for
 * approval (the photo sent with sign-up), "profile" once approved.
 */
export function OwnPhotoEditor({
  userId,
  currentUrl,
  folder,
}: {
  userId: string;
  currentUrl: string | null;
  folder: PhotoFolder;
}) {
  const { t } = useI18n();
  const m = t.common.photo;
  const a = t.account.photo;
  const router = useRouter();
  const signupFailed = useSearchParams().get("photo") === "failed";
  const [preview, setPreview] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(signupFailed ? a.signupFailed : null);
  const [, startTransition] = useTransition();

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  async function pick(original: File) {
    setError(null);
    setStatus(m.preparing);
    const ready = await prepareProfilePhoto(original, m);
    if ("error" in ready) {
      setStatus(null);
      return setError(ready.error);
    }
    setStatus(m.uploading);
    const problem = await uploadOwnPhoto(ready.file, folder, a.failed, userId);
    setStatus(null);
    if (problem) return setError(problem);
    setPreview(URL.createObjectURL(ready.file));
    startTransition(() => (signupFailed ? router.replace("/account") : router.refresh()));
  }

  async function remove() {
    setError(null);
    setStatus(t.common.pleaseWait);
    const res = await SAVE[folder](null);
    setStatus(null);
    if (res.error) return setError(res.error);
    setPreview(null);
    startTransition(() => (signupFailed ? router.replace("/account") : router.refresh()));
  }

  const shown = preview ?? currentUrl;
  return (
    <PhotoChooser
      previewUrl={shown}
      onPick={pick}
      onRemove={shown ? remove : undefined}
      busy={status !== null}
      status={status ?? (shown ? null : a.none)}
      error={error}
      label={a.title}
    />
  );
}
