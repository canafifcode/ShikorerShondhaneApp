"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/components/i18n";
import { VelocityTilt } from "@/components/motion";
import { toggleLike } from "@/app/(site)/events/[slug]/actions";
import { LikeButton, LiquidHeart } from "./like";

export type GalleryItem = {
  id: string;
  type: "image" | "video";
  url: string;
  caption: string | null;
  shared_by: string | null;
  created_at: string;
  likes: number;
  liked: boolean;
};

type LikeState = { likes: number; liked: boolean };

/** Like state for each photo: what the server said, plus this visitor's changes since. */
function useLikes() {
  const [changed, setChanged] = useState<Map<string, LikeState>>(new Map());
  const [failed, setFailed] = useState(false);
  const busy = useRef(new Set<string>());

  const get = (m: GalleryItem): LikeState => changed.get(m.id) ?? { likes: m.likes, liked: m.liked };
  const put = (id: string, v: LikeState) => setChanged((c) => new Map(c).set(id, v));

  const toggle = async (m: GalleryItem) => {
    if (busy.current.has(m.id)) return;
    busy.current.add(m.id);
    const before = get(m);
    // Show it straight away; the server's answer then sets the real count.
    put(m.id, { liked: !before.liked, likes: Math.max(0, before.likes + (before.liked ? -1 : 1)) });
    setFailed(false);
    const result = await toggleLike(m.id).catch(() => ({ error: true as const }));
    busy.current.delete(m.id);
    if ("error" in result) {
      put(m.id, before);
      setFailed(true);
    } else put(m.id, result);
  };

  useEffect(() => {
    if (!failed) return;
    const t = setTimeout(() => setFailed(false), 4000);
    return () => clearTimeout(t);
  }, [failed]);

  return { get, toggle, failed };
}

/** A grid of photos and videos; clicking one opens it full screen, with arrows to move through them. */
export function Gallery({ items }: { items: GalleryItem[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const { t, fmt } = useI18n();
  const v = t.events.viewer;
  const likes = useLikes();
  const labels = (s: LikeState) => ({ like: v.like, unlike: v.unlike, count: fmt.num(s.likes) });

  return (
    <>
      <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4">
        {items.map((m, i) => (
          <li key={m.id}>
            <VelocityTilt className="relative">
            <button
              type="button"
              onClick={() => setOpen(i)}
              className="group relative block aspect-square w-full overflow-hidden rounded-xl bg-stone-200 shadow-sm focus:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300"
              aria-label={t.events.viewer.open(m.type === "video", m.caption)}
            >
              {m.type === "video" ? (
                <>
                  {/* #t= shows the first frame instead of a blank box on phones. */}
                  <video
                    src={`${m.url}#t=0.1`}
                    muted
                    playsInline
                    preload="metadata"
                    className="h-full w-full object-cover"
                  />
                  <span className="keep-colors absolute inset-0 flex items-center justify-center">
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/55 text-white">
                      <svg
                        viewBox="0 0 24 24"
                        className="ml-0.5 h-6 w-6"
                        fill="currentColor"
                        aria-hidden
                      >
                        <path d="M8 5v14l11-7z" />
                      </svg>
                    </span>
                  </span>
                </>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element -- signed URLs change every request
                <img
                  src={m.url}
                  alt={m.caption ?? ""}
                  loading="lazy"
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
              )}
              {m.caption && (
                <span className="keep-colors absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/70 to-transparent pb-1.5 pl-2 pr-16 pt-6 text-left text-xs text-white">
                  {m.caption}
                </span>
              )}
            </button>
            <LikeButton
              liked={likes.get(m).liked}
              likes={likes.get(m).likes}
              onToggle={() => likes.toggle(m)}
              labels={labels(likes.get(m))}
              className="keep-colors absolute bottom-1.5 right-1.5"
            />
            </VelocityTilt>
          </li>
        ))}
      </ul>
      {open !== null && items[open] && (
        <Viewer
          items={items}
          index={open}
          onMove={setOpen}
          onClose={() => setOpen(null)}
          like={likes.get(items[open])}
          onLike={(onlyAdd) => {
            const m = items[open];
            if (!(onlyAdd && likes.get(m).liked)) likes.toggle(m);
          }}
          labels={labels(likes.get(items[open]))}
        />
      )}
      {likes.failed && (
        <p role="alert" className="keep-colors fixed inset-x-4 bottom-4 z-50 mx-auto max-w-sm rounded-lg bg-stone-900 px-4 py-3 text-center text-sm text-white shadow-lg">
          {v.likeFailed}
        </p>
      )}
    </>
  );
}

function Viewer({
  items,
  index,
  onMove,
  onClose,
  like,
  onLike,
  labels,
}: {
  items: GalleryItem[];
  index: number;
  onMove: (i: number) => void;
  onClose: () => void;
  like: LikeState;
  /** `true`: a double-tap, which only ever adds a like. */
  onLike: (onlyAdd: boolean) => void;
  labels: { like: string; unlike: string; count: string };
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const m = items[index];
  const prev = useCallback(
    () => onMove((index - 1 + items.length) % items.length),
    [index, items.length, onMove],
  );
  const next = useCallback(
    () => onMove((index + 1) % items.length),
    [index, items.length, onMove],
  );
  const touchX = useRef<number | null>(null);
  const lastTap = useRef(0);
  // Which photo the big heart is playing over; a new `n` replays it.
  const [burst, setBurst] = useState<{ id: string; n: number } | null>(null);
  const { t, fmt } = useI18n();
  const doubleTap = () => {
    onLike(true);
    setBurst((b) => ({ id: m.id, n: (b?.n ?? 0) + 1 }));
  };
  const v = t.events.viewer;

  // Not closed in a cleanup: that fires onClose, which would shut the viewer as it opens.
  // Removing the dialog from the page ends its modal state anyway.
  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") prev();
      if (e.key === "ArrowRight") next();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [prev, next]);

  const arrow =
    "absolute top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-2xl text-white hover:bg-white/30";

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      aria-label={v.label}
      className="keep-colors m-0 h-dvh max-h-none w-screen max-w-none bg-black/95 p-0 backdrop:bg-black/80"
    >
      <div
        className="relative flex h-full flex-col"
        onClick={(e) => e.target === e.currentTarget && onClose()}
        onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touchX.current === null) return;
          const dx = e.changedTouches[0].clientX - touchX.current;
          touchX.current = null;
          if (Math.abs(dx) > 50) (dx > 0 ? prev : next)();
        }}
      >
        <div className="flex items-center justify-between px-4 py-3 text-sm text-white/80">
          <span>
            {fmt.num(index + 1)} / {fmt.num(items.length)}
          </span>
          <div className="flex items-center gap-4">
            <a
              href={m.url}
              target="_blank"
              rel="noreferrer"
              className="hover:text-white"
            >
              {v.openOriginal}
            </a>
            <button
              type="button"
              onClick={onClose}
              className="text-2xl leading-none hover:text-white"
              aria-label={t.common.close}
            >
              ×
            </button>
          </div>
        </div>

        <div
          className="relative flex min-h-0 flex-1 items-center justify-center px-2 sm:px-16"
          onClick={(e) => e.target === e.currentTarget && onClose()}
        >
          {m.type === "video" ? (
            <video
              key={m.id}
              src={m.url}
              onDoubleClick={doubleTap}
              controls
              autoPlay
              playsInline
              className="max-h-full max-w-full"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- signed URLs change every request
            <img
              key={m.id}
              src={m.url}
              alt={m.caption ?? ""}
              onDoubleClick={doubleTap}
              onTouchEnd={(e) => {
                // Two taps close together like it, as in other photo apps.
                if (e.timeStamp - lastTap.current < 300) {
                  e.preventDefault();
                  doubleTap();
                  lastTap.current = 0;
                } else lastTap.current = e.timeStamp;
              }}
              className="max-h-full max-w-full select-none object-contain"
            />
          )}
          {burst?.id === m.id && (
            <span key={burst.n} className="heart-burst pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
              <LiquidHeart liked className="h-28 w-28 text-white drop-shadow-lg" />
            </span>
          )}
          {items.length > 1 && (
            <>
              <button
                type="button"
                onClick={prev}
                className={`${arrow} left-2 hidden sm:flex`}
                aria-label={v.previous}
              >
                ‹
              </button>
              <button
                type="button"
                onClick={next}
                className={`${arrow} right-2 hidden sm:flex`}
                aria-label={v.next}
              >
                ›
              </button>
            </>
          )}
        </div>

        <div className="flex flex-col items-center gap-2 px-4 py-3 text-center text-sm text-white/90">
          <div>
            {m.caption && (
              <p className="mb-1 text-base text-white">{m.caption}</p>
            )}
            <p className="text-white/60">
              {m.shared_by ? `${v.sharedBy(m.shared_by)} · ` : ""}
              {fmt.date(m.created_at, "medium")}
            </p>
          </div>
          <LikeButton liked={like.liked} likes={like.likes} onToggle={() => onLike(false)} labels={labels} size="lg" />
          {m.type === "image" && <p className="text-xs text-white/40">{v.doubleTap}</p>}
        </div>
      </div>
    </dialog>
  );
}
