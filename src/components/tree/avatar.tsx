import type { TreePerson } from "@/lib/tree/family";
import { initials } from "./person-format";

// Default pictures for people without a photo (public/avatars, made from man_icon.png / woman_icon.jpg).
const SILHOUETTE = {
  male: { src: "/avatars/man.png", bg: "bg-sky-100" },
  female: { src: "/avatars/woman.png", bg: "bg-rose-100" },
} as const;

/**
 * A person's photo; otherwise a man or woman silhouette; otherwise (gender not set) their initials,
 * so we never guess someone's gender.
 */
export function Avatar({
  person,
  className = "h-11 w-11 text-sm",
}: {
  person: Pick<TreePerson, "full_name" | "gender" | "photo_url">;
  className?: string;
}) {
  const base = `shrink-0 overflow-hidden rounded-full ${className}`;

  if (person.photo_url) {
    // Signed URLs change per request, so the image optimizer can't cache them.
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={person.photo_url} alt="" className={`${base} object-cover`} />
    );
  }

  const silhouette =
    person.gender === "male" || person.gender === "female"
      ? SILHOUETTE[person.gender]
      : null;
  if (silhouette) {
    return (
      <span className={`${base} ${silhouette.bg}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- tiny static icon, no optimisation needed */}
        <img src={silhouette.src} alt="" className="h-full w-full" />
      </span>
    );
  }

  return (
    <span
      className={`${base} flex items-center justify-center bg-violet-100 font-semibold text-violet-800`}
    >
      {initials(person.full_name)}
    </span>
  );
}
