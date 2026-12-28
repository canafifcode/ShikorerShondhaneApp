import type { Metadata } from "next";
import Image from "next/image";
import { about as a } from "@/lib/i18n/messages/about";

export const metadata: Metadata = { title: "From the developer" };

export default function AboutPage() {
  return (
    <article lang="en" className="mx-auto max-w-2xl">
      <figure className="rise overflow-hidden rounded-t-2xl border border-b-0 border-stone-200 shadow-sm">
        <Image
          src={a.photo}
          alt={a.photoAlt}
          width={851}
          height={685}
          preload
          sizes="(min-width: 42rem) 42rem, 100vw"
          className="aspect-[2/1] w-full object-cover object-[center_40%]"
        />
      </figure>
      <div className="canopy kantha-frame rounded-b-2xl border border-stone-200 bg-white p-7 shadow-sm sm:p-10">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">{a.eyebrow}</p>
        <h1 className="mt-2 text-3xl text-emerald-900 sm:text-4xl">{a.title}</h1>
        <div className="mt-6 space-y-4 text-lg leading-relaxed text-stone-700">
          {a.paragraphs.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </div>
        <div className="mt-8 flex items-center gap-4 border-t border-stone-200 pt-6">
          <Image
            src={a.face}
            alt=""
            width={64}
            height={64}
            className="h-16 w-16 shrink-0 rounded-full object-cover ring-2 ring-white shadow-sm"
          />
          <div>
            <p className="text-sm text-stone-500">{a.signoff}</p>
            <p className="font-display text-2xl leading-tight text-stone-900">{a.name}</p>
            <p className="text-sm text-stone-500">{a.role}</p>
          </div>
        </div>
      </div>
    </article>
  );
}
