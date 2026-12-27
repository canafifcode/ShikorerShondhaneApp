"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/components/i18n";
import {
  HEARTBEAT_SECONDS,
  WARNING_SECONDS,
  idleLimitMs,
  type Area,
} from "@/lib/session-policy";

const KEY = "ss:last-activity";
const EVENTS = [
  "pointerdown",
  "pointermove",
  "keydown",
  "scroll",
  "touchstart",
  "wheel",
] as const;

/**
 * Signs a member out after a stretch of inactivity, even if the page is just left open
 * (the proxy enforces the same limit on the next request). Activity in any tab counts,
 * and a warning gives a minute to stay signed in.
 */
export function IdleTimeout({ area }: { area: Area }) {
  const limit = idleLimitMs(area);
  const { t, fmt } = useI18n();
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    let lastBeat = Date.now();
    let lastWrite = 0;
    const read = () => Number(localStorage.getItem(KEY)) || Date.now();

    const active = (force = false) => {
      const now = Date.now();
      if (force || now - lastWrite > 5_000) {
        localStorage.setItem(KEY, String(now));
        lastWrite = now;
      }
      // Tell the server too, so a page read for a long time without clicking doesn't count as idle.
      if (force || now - lastBeat > HEARTBEAT_SECONDS * 1000) {
        lastBeat = now;
        void fetch("/auth/activity", {
          method: "POST",
          keepalive: true,
          credentials: "same-origin",
        }).catch(() => {});
      }
    };
    const onActivity = () => active();

    active(true);
    EVENTS.forEach((e) =>
      window.addEventListener(e, onActivity, { passive: true }),
    );
    const tick = setInterval(() => {
      const idle = Date.now() - read();
      if (idle >= limit) {
        clearInterval(tick);
        form.current?.submit();
      } else {
        const left = Math.ceil((limit - idle) / 1000);
        setSecondsLeft(left <= WARNING_SECONDS ? left : null);
      }
    }, 1000);

    return () => {
      clearInterval(tick);
      EVENTS.forEach((e) => window.removeEventListener(e, onActivity));
    };
  }, [limit]);

  return (
    <>
      <form ref={form} method="post" action="/auth/signout" hidden>
        <input type="hidden" name="area" value={area} />
      </form>
      {secondsLeft !== null && (
        <div
          role="alertdialog"
          aria-labelledby="idle-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="w-full max-w-sm rounded-xl bg-white p-6 text-center shadow-xl">
            <h2
              id="idle-title"
              className="text-lg font-semibold text-stone-900"
            >
              {t.common.idle.title}
            </h2>
            <p className="mt-2 text-sm text-stone-600">
              {t.common.idle.before}{" "}
              <span className="font-semibold tabular-nums">
                {fmt.num(secondsLeft)}
              </span>{" "}
              {t.common.idle.after}
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <button
                type="button"
                autoFocus
                onClick={() => {
                  localStorage.setItem(KEY, String(Date.now()));
                  void fetch("/auth/activity", {
                    method: "POST",
                    credentials: "same-origin",
                  });
                  setSecondsLeft(null);
                }}
                className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800"
              >
                {t.common.idle.stay}
              </button>
              <button
                type="button"
                onClick={() => form.current?.submit()}
                className="rounded-md border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
              >
                {t.common.idle.signOutNow}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
