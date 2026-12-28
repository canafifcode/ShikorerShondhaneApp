"use client";

import { useRef, useState, useTransition } from "react";
import type { JoinMatch } from "@/lib/types";
import {
  searchTree,
  setTreeMatch,
  type TreeSlot,
} from "@/app/(site)/account/actions";
import { useI18n } from "@/components/i18n";

type Slot = {
  slot: TreeSlot;
  title: string;
  /** The name they gave at sign-up, used as the first search. */
  name: string | null;
  chosen: JoinMatch | null;
  hint: string;
};

/** While waiting for approval: point at yourself and your parents in the family tree. */
export function PlaceInTree({ slots }: { slots: Slot[] }) {
  return (
    <div className="space-y-3">
      {slots.map((s) => (
        <Picker key={s.slot} {...s} />
      ))}
    </div>
  );
}

function Picker({ slot, title, name, chosen, hint }: Slot) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(name ?? "");
  const [results, setResults] = useState<JoinMatch[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef("");
  const { t } = useI18n();
  const m = t.account.place;

  const search = (q: string) => {
    clearTimeout(timer.current);
    latest.current = q;
    if (q.trim().length < 3) {
      setResults(null);
      return;
    }
    timer.current = setTimeout(async () => {
      try {
        const found = await searchTree(q);
        if (latest.current === q) setResults(found);
      } catch {
        setError(m.searchFailed);
      }
    }, 250);
  };

  const save = (id: string | null) =>
    startSaving(async () => {
      try {
        setError(null);
        await setTreeMatch(slot, id);
        setOpen(false);
      } catch (e) {
        setError(e instanceof Error ? e.message : m.saveFailed);
      }
    });

  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-stone-900">{title}</p>
          {chosen ? (
            <MatchLine match={chosen} className="mt-1 text-emerald-800" />
          ) : (
            <p className="mt-1 text-sm text-stone-500">{hint}</p>
          )}
        </div>
        <div className="flex shrink-0 gap-2">
          {chosen && (
            <button
              type="button"
              disabled={saving}
              onClick={() => save(null)}
              className="rounded-md px-3 py-1.5 text-sm text-stone-600 hover:bg-stone-100"
            >
              {m.clear}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setOpen((o) => !o);
              if (!open) search(query);
            }}
            className="rounded-md border border-stone-300 px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-50"
          >
            {open ? m.close : chosen ? m.change : m.find}
          </button>
        </div>
      </div>

      {open && (
        <div className="mt-3 space-y-2">
          <input
            type="search"
            value={query}
            autoFocus
            onChange={(e) => {
              setQuery(e.target.value);
              search(e.target.value);
            }}
            placeholder={m.searchPlaceholder}
            aria-label={m.searchLabel(title)}
            className="block w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-stone-500 focus:outline-none focus:ring-2 focus:ring-stone-200"
          />
          {results && results.length === 0 && (
            <p className="text-sm text-stone-500">{m.none}</p>
          )}
          {results && results.length > 0 && (
            <ul className="divide-y divide-stone-100 rounded-md border border-stone-200">
              {results.map((m) => {
                const blocked = slot === "self" && m.taken;
                return (
                  <li key={m.id}>
                    <button
                      type="button"
                      disabled={saving || blocked}
                      onClick={() => save(m.id)}
                      className="w-full px-3 py-2 text-left hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
                    >
                      <MatchLine match={m} />
                      {blocked && (
                        <span className="text-xs text-stone-500">
                          {m.taken}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

function MatchLine({
  match,
  className = "text-stone-900",
}: {
  match: JoinMatch;
  className?: string;
}) {
  const { t } = useI18n();
  const m = t.account.place;
  return (
    <span className="block text-sm">
      <span className={`font-medium ${className}`}>{match.full_name}</span>
      {match.full_name_bn && (
        <span className="text-stone-600"> · {match.full_name_bn}</span>
      )}
      {match.birth_year && (
        <span className="text-stone-500"> · {m.born(match.birth_year)}</span>
      )}
      {match.parents && (
        <span className="block text-xs text-stone-500">
          {m.childOf(match.parents)}
        </span>
      )}
    </span>
  );
}
