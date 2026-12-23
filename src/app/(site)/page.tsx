import Link from "next/link";
import { Logo } from "@/components/logo";

export default function HomePage() {
  return (
    <section className="py-12 text-center">
      <Logo size={200} preload className="mx-auto mb-6" />
      <h1 className="text-4xl font-bold tracking-tight text-stone-900">Shikorer Shondhane</h1>
      <p className="mx-auto mt-4 max-w-xl text-lg text-stone-600">
        Our family&apos;s roots and branches, our yearly picnics, and the memories we share.
      </p>
      <div className="mt-8 flex justify-center gap-3">
        <Link
          href="/tree"
          className="rounded-md bg-emerald-700 px-5 py-2.5 font-medium text-white hover:bg-emerald-800"
        >
          Explore the family tree
        </Link>
        <Link
          href="/events"
          className="rounded-md border border-stone-300 bg-white px-5 py-2.5 font-medium text-stone-800 hover:bg-stone-100"
        >
          Picnics &amp; memories
        </Link>
      </div>
    </section>
  );
}
