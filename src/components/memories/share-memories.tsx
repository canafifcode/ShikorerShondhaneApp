"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { MEDIA_BUCKET } from "@/lib/storage";
import {
  ACCEPT,
  fileProblem,
  mediaKind,
  MEMORY_LIMITS,
  memoryPath,
} from "@/lib/memories";
import { shrinkPhoto } from "@/lib/shrink-photo";
import { shareMemories } from "@/app/(site)/events/[slug]/actions";
import { useI18n } from "@/components/i18n";

type Chosen = { key: string; file: File; preview: string; caption: string };

/** Pick photos and videos, add captions, and send them to the admins for approval. */
export function ShareMemories({
  userId,
  eventId,
}: {
  userId: string;
  eventId: string;
}) {
  const [chosen, setChosen] = useState<Chosen[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const [progress, setProgress] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [, startTransition] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const busy = progress !== null;
  const { t } = useI18n();
  const m = t.events.share;

  // Free the local previews when files are taken off the list or the panel goes away.
  const previews = useRef(new Set<string>());
  useEffect(() => {
    const all = previews.current;
    return () => all.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  async function add(files: FileList | File[]) {
    setDone(null);
    setProblems([]);
    const picked = [...files];
    const found: string[] = [];
    const next = [...chosen];
    // Photos are shrunk here, before the size check, so a big original that
    // shrinks small enough is fine. Videos are sent as they are.
    if (picked.some((f) => mediaKind(f.type) === "image")) setProgress(m.preparing);
    for (const original of picked) {
      if (next.length >= MEMORY_LIMITS.perBatch) {
        found.push(m.tooMany(MEMORY_LIMITS.perBatch));
        break;
      }
      const file =
        mediaKind(original.type) === "image"
          ? await shrinkPhoto(original)
          : original;
      const problem = fileProblem(file, t.events.files);
      if (problem) {
        found.push(problem);
        continue;
      }
      const preview = URL.createObjectURL(file);
      previews.current.add(preview);
      next.push({ key: crypto.randomUUID(), file, preview, caption: "" });
    }
    setProgress(null);
    setChosen(next);
    setProblems(found);
  }

  function drop(key: string) {
    setChosen((list) => {
      const gone = list.find((c) => c.key === key);
      if (gone) {
        URL.revokeObjectURL(gone.preview);
        previews.current.delete(gone.preview);
      }
      return list.filter((c) => c.key !== key);
    });
  }

  async function send() {
    if (!chosen.length || busy) return;
    setProblems([]);
    const storage = createClient().storage.from(MEDIA_BUCKET);
    const uploaded: {
      path: string;
      type: "image" | "video";
      caption: string;
    }[] = [];

    for (const [i, c] of chosen.entries()) {
      setProgress(m.uploading(i + 1, chosen.length));
      const path = memoryPath(userId, eventId, c.file.name);
      const { error } = await storage.upload(path, c.file, {
        contentType: c.file.type,
      });
      if (error) {
        if (uploaded.length) await storage.remove(uploaded.map((u) => u.path));
        setProgress(null);
        setProblems([m.uploadFailed(c.file.name, error.message)]);
        return;
      }
      uploaded.push({
        path,
        type: mediaKind(c.file.type)!,
        caption: c.caption,
      });
    }

    setProgress(m.saving);
    const res = await shareMemories(eventId, uploaded);
    setProgress(null);
    if (res.error) return setProblems([res.error]);

    chosen.forEach((c) => URL.revokeObjectURL(c.preview));
    previews.current.clear();
    setChosen([]);
    const n = res.count ?? uploaded.length;
    setDone(m.thanks(n));
    startTransition(() => router.refresh());
  }

  return (
    <section className="space-y-5 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-6 shadow-sm sm:p-7">
      <div>
        <h2 className="text-2xl text-stone-900">{m.title}</h2>
        <p className="text-sm text-stone-600">
          {m.intro(MEMORY_LIMITS.imageMB, MEMORY_LIMITS.videoMB)}
        </p>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!busy) add(e.dataTransfer.files);
        }}
        className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-10 text-center text-sm ${
          dragging
            ? "border-emerald-500 bg-emerald-100"
            : "border-stone-300 bg-white"
        }`}
      >
        <p className="text-stone-600" aria-live="polite">
          {progress === m.preparing ? progress : m.drag}
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          className="rounded-md bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
        >
          {m.choose}
        </button>
        <input
          ref={input}
          type="file"
          multiple
          accept={ACCEPT}
          className="sr-only"
          aria-label={m.chooseLabel}
          onChange={(e) => {
            if (e.target.files) add(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {problems.length > 0 && (
        <ul
          role="alert"
          className="space-y-1 rounded-md bg-red-50 p-3 text-sm text-red-800"
        >
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {done && (
        <p
          role="status"
          className="rounded-md bg-white p-3 text-sm text-emerald-900"
        >
          {done}
        </p>
      )}

      {chosen.length > 0 && (
        <>
          <ul className="grid gap-3 sm:grid-cols-2">
            {chosen.map((c) => (
              <li
                key={c.key}
                className="flex gap-3 rounded-lg border border-stone-200 bg-white p-2"
              >
                <Preview chosen={c} />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <p
                      className="truncate text-xs text-stone-500"
                      title={c.file.name}
                    >
                      {c.file.name}
                    </p>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => drop(c.key)}
                      className="shrink-0 text-xs text-stone-500 hover:text-red-700"
                    >
                      {t.common.remove}
                    </button>
                  </div>
                  <input
                    value={c.caption}
                    disabled={busy}
                    maxLength={MEMORY_LIMITS.captionLength}
                    onChange={(e) =>
                      setChosen((list) =>
                        list.map((x) =>
                          x.key === c.key
                            ? { ...x, caption: e.target.value }
                            : x,
                        ),
                      )
                    }
                    placeholder={m.caption}
                    aria-label={m.captionFor(c.file.name)}
                    className="block w-full rounded-md border border-stone-300 px-2 py-1.5 text-sm focus:border-stone-500 focus:outline-none focus:ring-2 focus:ring-stone-200"
                  />
                </div>
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={send}
              disabled={busy}
              className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              {busy ? progress : m.send(chosen.length)}
            </button>
            {!busy && (
              <button
                type="button"
                onClick={() => chosen.forEach((c) => drop(c.key))}
                className="text-sm text-stone-500 hover:text-stone-900"
              >
                {m.clearAll}
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}

function Preview({ chosen }: { chosen: Chosen }) {
  const [broken, setBroken] = useState(false);
  const { t } = useI18n();
  const box =
    "flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-md bg-stone-200 text-xs text-stone-500";
  if (mediaKind(chosen.file.type) === "video") {
    return (
      <div className={box}>
        <video
          src={chosen.preview}
          muted
          playsInline
          preload="metadata"
          className="h-full w-full object-cover"
        />
      </div>
    );
  }
  // HEIC photos from iPhones can't be previewed in most browsers, but upload fine.
  return (
    <div className={box}>
      {broken ? (
        t.events.share.photo
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- a local preview
        <img
          src={chosen.preview}
          alt=""
          onError={() => setBroken(true)}
          className="h-full w-full object-cover"
        />
      )}
    </div>
  );
}
