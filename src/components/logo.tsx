import Image from "next/image";

// Source image is 550×482 (public/logo.webp).
const RATIO = 482 / 550;

/** The family tree logo. `size` is the rendered width in pixels. */
export function Logo({ size = 32, preload = false, className = "" }: { size?: number; preload?: boolean; className?: string }) {
  return (
    <Image
      src="/logo.webp"
      alt=""
      width={size}
      height={Math.round(size * RATIO)}
      preload={preload}
      className={className}
    />
  );
}
