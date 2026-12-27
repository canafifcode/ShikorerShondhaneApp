import Image from "next/image";

/** The "শেকড় সন্ধানে" logo (public/logo-transparent.webp, square, transparent background). `size` is the rendered width and height in pixels. */
export function Logo({
  size = 32,
  preload = false,
  className = "",
}: {
  size?: number;
  preload?: boolean;
  className?: string;
}) {
  return (
    <Image
      src="/logo-transparent.webp"
      alt=""
      width={size}
      height={size}
      preload={preload}
      // The logo's brown lettering needs a light backing in dark mode.
      className={`dark:rounded-full dark:bg-[#f5f5f4] ${className}`}
    />
  );
}
