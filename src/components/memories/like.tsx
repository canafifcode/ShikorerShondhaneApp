"use client";

import { useId } from "react";

const HEART =
  "M12 20.6l-1.3-1.2C5.9 15.1 3 12.4 3 8.9 3 6.1 5.2 4 7.9 4c1.6 0 3.1.7 4.1 1.9C13 4.7 14.5 4 16.1 4 18.8 4 21 6.1 21 8.9c0 3.5-2.9 6.2-7.7 10.5L12 20.6z";
/** A wavy block of red, twice as wide as the heart so it can slide sideways forever. */
const WAVE = "M-24 3 q6 -3 12 0 t12 0 t12 0 t12 0 t12 0 t12 0 V26 H-24 Z";

/**
 * A heart outline that fills with a sloshing red liquid when `liked`, and drains when not.
 * The motion is in globals.css (.heart-*); with reduced motion it simply fills.
 */
export function LiquidHeart({ liked, className = "" }: { liked: boolean; className?: string }) {
  const clip = `heart-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <svg viewBox="0 0 24 24" data-liked={liked} className={`heart-icon ${className}`} aria-hidden="true">
      <defs>
        <clipPath id={clip}>
          <path d={HEART} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <g className="heart-liquid">
          <path className="heart-wave" d={WAVE} />
        </g>
      </g>
      <path className="heart-outline" d={HEART} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

/** The like button: the heart and how many people liked it. */
export function LikeButton({
  liked,
  likes,
  onToggle,
  labels,
  size = "sm",
  className = "",
}: {
  liked: boolean;
  likes: number;
  onToggle: () => void;
  labels: { like: string; unlike: string; count: string };
  size?: "sm" | "lg";
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={liked}
      aria-label={`${liked ? labels.unlike : labels.like} (${labels.count})`}
      className={`inline-flex items-center gap-1.5 rounded-full font-medium text-white transition active:scale-95 ${
        size === "lg" ? "bg-white/10 px-3.5 py-2 text-sm hover:bg-white/20" : "bg-black/45 px-2 py-1 text-xs backdrop-blur-sm hover:bg-black/60"
      } ${className}`}
    >
      <LiquidHeart liked={liked} className={size === "lg" ? "h-6 w-6" : "h-4 w-4"} />
      {likes > 0 && <span className="tabular-nums">{labels.count}</span>}
    </button>
  );
}
