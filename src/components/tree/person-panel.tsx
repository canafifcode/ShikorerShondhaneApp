"use client";

import Link from "next/link";
import type { Family, TreePerson } from "@/lib/tree/family";
import { Avatar } from "./avatar";
import { age, names } from "./person-format";
import { useI18n } from "@/components/i18n";

export function PersonPanel({
  family,
  person,
  branchName,
  profileHref,
  onSelect,
  onClose,
}: {
  family: Family;
  person: TreePerson;
  branchName: string | null;
  profileHref: string;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const get = (ids: string[]) =>
    ids.map((x) => family.people.get(x)!).filter(Boolean);
  const parents = get(family.parents.get(person.id) ?? []);
  const spouses = get(family.spouses.get(person.id) ?? []);
  const children = get(family.children.get(person.id) ?? []);
  const siblingIds = new Set(
    parents.flatMap((p) => family.children.get(p.id) ?? []),
  );
  siblingIds.delete(person.id);
  const siblings = get([...siblingIds]).sort((a, b) =>
    (a.birth_date ?? "").localeCompare(b.birth_date ?? ""),
  );

  const { t, fmt, lang } = useI18n();
  const d = t.tree.details;
  const p = t.tree.panel;
  const name = names(person, lang);
  const born = fmt.date(person.birth_date);
  const died = fmt.date(person.death_date);
  const years = age(person);

  return (
    <aside className="absolute inset-x-0 bottom-0 z-10 max-h-[65%] overflow-y-auto rounded-t-xl border border-stone-200 bg-white p-5 shadow-xl sm:inset-x-auto sm:top-3 sm:right-3 sm:bottom-3 sm:max-h-none sm:w-80 sm:rounded-xl">
      <button
        type="button"
        onClick={onClose}
        aria-label={t.common.close}
        className="absolute top-3 right-3 rounded-md px-2 py-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
      >
        ✕
      </button>

      <div className="flex items-center gap-4 pr-6">
        <Avatar person={person} className="h-16 w-16 text-lg" />
        <div className="min-w-0">
          <h2 className="text-lg font-semibold leading-tight text-stone-900">
            {name.main}
          </h2>
          {name.other && <p className="text-stone-600">{name.other}</p>}
          {person.nickname && (
            <p className="text-sm text-stone-500">“{person.nickname}”</p>
          )}
        </div>
      </div>

      <Link
        href={profileHref}
        className="mt-4 block rounded-md bg-emerald-700 px-4 py-2 text-center text-sm font-medium text-white hover:bg-emerald-800"
      >
        {p.viewProfile}
      </Link>

      <dl className="mt-4 space-y-1 text-sm">
        {born && <Row label={d.born} value={born} />}
        {died && <Row label={d.died} value={died} />}
        {!died && person.is_deceased && (
          <Row label={d.died} value={d.dateUnknown} />
        )}
        {years !== null && (
          <Row
            label={person.is_deceased ? d.ageAtDeath : d.age}
            value={fmt.num(years)}
          />
        )}
        {branchName && <Row label={d.branch} value={branchName} />}
      </dl>

      {person.bio && (
        <p className="mt-4 text-sm leading-relaxed text-stone-700">
          {person.bio}
        </p>
      )}

      <div className="mt-5 space-y-4">
        <Group title={p.parents} people={parents} onSelect={onSelect} />
        <Group
          title={spouses.length > 1 ? p.spouses : p.spouse}
          people={spouses}
          onSelect={onSelect}
        />
        <Group title={p.children} people={children} onSelect={onSelect} />
        <Group title={p.siblings} people={siblings} onSelect={onSelect} />
      </div>
    </aside>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-stone-500">{label}</dt>
      <dd className="text-right font-medium text-stone-900">{value}</dd>
    </div>
  );
}

function Group({
  title,
  people,
  onSelect,
}: {
  title: string;
  people: TreePerson[];
  onSelect: (id: string) => void;
}) {
  const { lang } = useI18n();
  if (!people.length) return null;
  return (
    <section>
      <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-stone-500">
        {title}
      </h3>
      <ul className="flex flex-wrap gap-1.5">
        {people.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => onSelect(p.id)}
              className="rounded-full border border-stone-200 px-2.5 py-1 text-sm text-stone-800 hover:border-emerald-600 hover:text-emerald-800"
            >
              {names(p, lang).main}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
