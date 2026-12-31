"use client";

import { useEffect, useRef } from "react";

/** Only for mice and trackpads, and only when the visitor hasn't asked for less motion. */
function finePointerMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(hover: hover) and (pointer: fine)").matches &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * A spinner and a running bar for a button that's working. Put it inside a button with
 * `relative overflow-hidden`; it shows `busyText` in place of the label while `pending`.
 */
export function Busy({
  pending,
  busyText,
  children,
}: {
  pending: boolean;
  busyText: React.ReactNode;
  children: React.ReactNode;
}) {
  if (!pending) return <>{children}</>;
  return (
    <>
      <span className="busy-bar" aria-hidden="true" />
      <span className="inline-flex items-center justify-center gap-2">
        <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
          <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
        {busyText}
      </span>
    </>
  );
}

/**
 * Pulls its child a little toward the pointer when it comes near, and lets it spring back.
 * Wraps a link or button; does nothing on touch screens or with reduced motion.
 */
export function Magnetic({
  children,
  strength = 0.3,
  className = "",
}: {
  children: React.ReactNode;
  strength?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !finePointerMotion()) return;
    const reach = 40; // pixels around the button that already pull
    let frame = 0;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const near =
        e.clientX > r.left - reach && e.clientX < r.right + reach && e.clientY > r.top - reach && e.clientY < r.bottom + reach;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        el.style.transform = near
          ? `translate(${(e.clientX - cx) * strength}px, ${(e.clientY - cy) * strength}px)`
          : "";
      });
    };
    el.style.transition = "transform 0.25s cubic-bezier(0.2, 0.8, 0.3, 1)";
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
      el.style.transform = "";
    };
  }, [strength]);

  return (
    <span ref={ref} className={`inline-block will-change-transform ${className}`}>
      {children}
    </span>
  );
}

/**
 * Leans its content in the direction the pointer is moving across it, more for faster
 * moves, then settles back flat. Does nothing on touch screens or with reduced motion.
 */
export function VelocityTilt({
  children,
  max = 6,
  className = "",
}: {
  children: React.ReactNode;
  max?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !finePointerMotion()) return;
    let last: { x: number; y: number; t: number } | null = null;
    let tiltX = 0; // degrees, around the vertical axis (left/right moves)
    let tiltY = 0; // degrees, around the horizontal axis (up/down moves)
    let frame = 0;

    const clamp = (v: number) => Math.max(-max, Math.min(max, v));
    const draw = () => {
      // Ease back towards flat every frame; moves push it away again.
      tiltX *= 0.88;
      tiltY *= 0.88;
      el.style.transform = `perspective(800px) rotateY(${tiltX.toFixed(2)}deg) rotateX(${tiltY.toFixed(2)}deg)`;
      if (Math.abs(tiltX) > 0.05 || Math.abs(tiltY) > 0.05) frame = requestAnimationFrame(draw);
      else {
        el.style.transform = "";
        frame = 0;
      }
    };
    const move = (e: PointerEvent) => {
      const now = performance.now();
      if (last) {
        const dt = Math.max(now - last.t, 8);
        tiltX = clamp(tiltX + ((e.clientX - last.x) / dt) * 2.2);
        tiltY = clamp(tiltY - ((e.clientY - last.y) / dt) * 2.2);
      }
      last = { x: e.clientX, y: e.clientY, t: now };
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const leave = () => {
      last = null;
    };
    el.addEventListener("pointermove", move, { passive: true });
    el.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
      el.style.transform = "";
    };
  }, [max]);

  return (
    <div ref={ref} className={`will-change-transform ${className}`}>
      {children}
    </div>
  );
}
