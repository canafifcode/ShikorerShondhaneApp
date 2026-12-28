"use client";

import "@xyflow/react/dist/style.css";

import { startTransition, useActionState, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Background,
  Controls,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  ViewportPortal,
  useReactFlow,
  type Edge,
} from "@xyflow/react";
import { buildFamily, familyUnits, generations, type Family, type TreeLink, type TreePerson } from "@/lib/tree/family";
import { CARD_H, CARD_W, layoutUnits, memberX } from "@/lib/tree/layout";
import { dropTarget, type Card, type DropTarget } from "@/lib/tree/drop-zone";
import { UnitNodeComponent, type UnitNode } from "@/components/tree/unit-node";
import { placePerson, type PlaceState } from "@/app/admin/(panel)/people/actions";
import { PhotoField } from "./photo-field";
import { inputClass } from "./ui";
import { buttonClass } from "./form";

type Gender = "male" | "female" | "other";
type Relation = "parent" | "child" | "spouse" | "sibling";

/** A person about to be added: next to whom, how (null: the admin picks), and their gender if known. */
type Draft = { relateTo: string | null; relation: Relation | "none" | null; gender: Gender | "" };

const nodeTypes = { unit: UnitNodeComponent };
// Room around the tree when fitting it on screen; extra at the top for the toolbar.
const FIT = { padding: { top: 80, bottom: "6%", x: "6%" }, maxZoom: 1 } as const;
const NO_ONE = new Set<string>();

type PlaceAction = (state: PlaceState, form: FormData) => Promise<PlaceState>;
type BuilderProps = {
  people: TreePerson[];
  links: TreeLink[];
  /** What saves a placed person; the development preview swaps in one that saves nothing. */
  action?: PlaceAction;
};

export function TreeBuilder(props: BuilderProps) {
  return (
    <ReactFlowProvider>
      <Builder {...props} />
    </ReactFlowProvider>
  );
}

function Builder({ people, links, action = placePerson }: BuilderProps) {
  const router = useRouter();
  const { screenToFlowPosition, setCenter, fitView } = useReactFlow();
  const family = useMemo(() => buildFamily(people, links), [people, links]);
  const gen = useMemo(() => generations(family), [family]);
  const { placed, unitEdges } = useMemo(() => {
    const { units, edges } = familyUnits(family, new Set(family.people.keys()));
    return { placed: layoutUnits(units, edges, gen), unitEdges: edges };
  }, [family, gen]);

  // Every card's top-left corner, for working out where a drop lands.
  const cards: Card[] = useMemo(
    () => placed.flatMap((p) => p.unit.members.map((id, i) => ({ id, x: p.x + memberX(i), y: p.y }))),
    [placed],
  );
  const cardAt = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);

  const [hover, setHover] = useState<DropTarget | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  // The gender of the card being dragged (a drag's data can't be read until the drop).
  const dragging = useRef<Gender | null>(null);

  const centerOn = useCallback(
    (id: string) => {
      const c = cardAt.get(id);
      if (c) setCenter(c.x + CARD_W / 2, c.y + CARD_H / 2, { zoom: 1, duration: 400 });
    },
    [cardAt, setCenter],
  );

  // After a person is added and the tree reloads, show them with their own "add relative" menu.
  useEffect(() => {
    if (!focusId || !cardAt.has(focusId)) return;
    const t = requestAnimationFrame(() => {
      centerOn(focusId);
      setSelectedId(focusId);
      setFocusId(null);
    });
    return () => cancelAnimationFrame(t);
  }, [focusId, cardAt, centerOn]);

  const selectCard = useCallback((id: string) => setSelectedId(id), []);
  const ringed = hover?.personId ?? selectedId;
  const nodes: UnitNode[] = useMemo(
    () =>
      placed.map((p) => ({
        id: p.unit.id,
        type: "unit",
        position: { x: p.x, y: p.y },
        width: p.width,
        height: CARD_H,
        draggable: false,
        selectable: false,
        data: {
          people: p.unit.members.map((m) => family.people.get(m)!),
          selectedId: ringed,
          dimmed: NO_ONE,
          onSelect: selectCard,
        },
      })),
    [placed, family, ringed, selectCard],
  );
  const edges: Edge[] = useMemo(
    () =>
      unitEdges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: e.sourceHandle,
        targetHandle: e.targetHandle,
        type: "smoothstep",
        pathOptions: { borderRadius: 10 },
        style: { stroke: "var(--color-stone-400)", strokeWidth: 1.5 },
      })),
    [unitEdges],
  );

  const startDrag = (g: Gender) => {
    dragging.current = g;
    setNotice(null);
  };
  const endDrag = () => {
    dragging.current = null;
    setHover(null);
  };
  const targetAt = (e: React.DragEvent) => dropTarget(screenToFlowPosition({ x: e.clientX, y: e.clientY }), cards);
  const empty = family.people.size === 0;

  function onDragOver(e: React.DragEvent) {
    if (!dragging.current) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    const t = targetAt(e);
    setHover((h) => (h?.personId === t?.personId && h?.zone === t?.zone && h?.side === t?.side ? h : t));
  }

  function onDrop(e: React.DragEvent) {
    if (!dragging.current) return;
    e.preventDefault();
    const gender = dragging.current;
    dragging.current = null;
    setHover(null);
    const t = targetAt(e);
    if (t) {
      setDraft({ relateTo: t.personId, relation: t.zone === "above" ? "parent" : t.zone === "below" ? "child" : null, gender });
    } else if (empty) {
      setDraft({ relateTo: null, relation: "none", gender });
    } else {
      setNotice("Drop the new person on or right next to someone in the tree.");
    }
  }

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return [...family.people.values()]
      .filter((p) => [p.full_name, p.full_name_bn, p.nickname].some((n) => n?.toLowerCase().includes(q)))
      .slice(0, 8);
  }, [query, family]);

  const selected = selectedId ? family.people.get(selectedId) : undefined;

  return (
    <div
      className="relative h-full w-full"
      onDragOver={onDragOver}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHover(null);
      }}
      onDrop={onDrop}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onInit={() => void fitView(FIT)}
        minZoom={0.1}
        maxZoom={2}
        nodesConnectable={false}
        nodesDraggable={false}
        elementsSelectable={false}
        onPaneClick={() => setSelectedId(null)}
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={24} color="var(--color-stone-200)" />
        <Controls showInteractive={false} position="bottom-left" />

        {hover && cardAt.get(hover.personId) && (
          <ViewportPortal>
            <DropPreview target={hover} card={cardAt.get(hover.personId)!} name={family.people.get(hover.personId)!.full_name} />
          </ViewportPortal>
        )}

        <Panel position="top-left" className="flex max-w-[calc(100%-1rem)] flex-wrap items-center gap-2">
          <NewPersonCard gender="male" label="New man" onStart={startDrag} onEnd={endDrag} />
          <NewPersonCard gender="female" label="New woman" onStart={startDrag} onEnd={endDrag} />
          <div className="relative">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find someone…"
              aria-label="Find someone in the tree"
              className="w-44 rounded-md border border-stone-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-emerald-600 focus:outline-none"
            />
            {matches.length > 0 && (
              <ul className="absolute z-20 mt-1 w-64 overflow-hidden rounded-md border border-stone-200 bg-white shadow-lg">
                {matches.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => {
                        centerOn(p.id);
                        setSelectedId(p.id);
                        setQuery("");
                      }}
                      className="block w-full px-3 py-2 text-left text-sm hover:bg-emerald-50"
                    >
                      {p.full_name}
                      {p.full_name_bn && <span className="ml-2 text-stone-500">{p.full_name_bn}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <button
            type="button"
            onClick={() => setDraft({ relateTo: null, relation: "none", gender: "" })}
            className="rounded-md bg-white/90 px-2 py-1 text-xs text-stone-600 underline shadow-sm hover:text-stone-900"
          >
            Add someone not connected yet
          </button>
        </Panel>

        {empty && (
          <Panel position="top-center" className="!top-1/3 rounded-lg border-2 border-dashed border-stone-300 bg-white/90 px-6 py-5 text-center text-sm text-stone-600">
            The tree is empty. Drag <strong>New man</strong> or <strong>New woman</strong> here to add the first person.
          </Panel>
        )}

        {notice && (
          <Panel position="bottom-center" className="flex items-center gap-3 rounded-md bg-stone-900 px-4 py-2 text-sm text-white shadow-lg keep-colors">
            <span role="status">{notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="text-stone-300 hover:text-white" aria-label="Dismiss">
              ✕
            </button>
          </Panel>
        )}
      </ReactFlow>

      {selected && (
        <AddRelativeMenu
          family={family}
          person={selected}
          onAdd={(relation, gender) => setDraft({ relateTo: selected.id, relation, gender })}
          onClose={() => setSelectedId(null)}
        />
      )}

      {draft && (
        <AddPersonDialog
          key={JSON.stringify(draft)}
          action={action}
          draft={draft}
          family={family}
          onClose={() => setDraft(null)}
          onAdded={(id, message) => {
            setDraft(null);
            setNotice(message);
            setFocusId(id);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

/** One of the "New man" / "New woman" cards to drag onto the tree. */
function NewPersonCard({
  gender,
  label,
  onStart,
  onEnd,
}: {
  gender: Gender;
  label: string;
  onStart: (gender: Gender) => void;
  onEnd: () => void;
}) {
  return (
    <div
      draggable
      onDragStart={(e) => {
        onStart(gender);
        e.dataTransfer.setData("text/plain", label);
        e.dataTransfer.effectAllowed = "copy";
      }}
      onDragEnd={onEnd}
      title="Drag onto the tree"
      className={`flex cursor-grab select-none items-center gap-2 rounded-lg border border-t-4 bg-white px-3 py-2 text-sm font-medium text-stone-800 shadow-sm active:cursor-grabbing ${
        gender === "male" ? "border-stone-200 border-t-sky-500" : "border-stone-200 border-t-rose-400"
      }`}
    >
      <span aria-hidden="true" className="text-stone-400">
        ⠿
      </span>
      {label}
    </div>
  );
}

const ZONE_TEXT = {
  above: (n: string) => `Parent of ${n}`,
  below: (n: string) => `Child of ${n}`,
  beside: (n: string) => `Husband, wife, brother or sister of ${n}`,
};

/** A dashed card showing where the new person will go while it's dragged over the tree. */
function DropPreview({ target, card, name }: { target: DropTarget; card: Card; name: string }) {
  const h = 64;
  const gap = 16;
  const pos =
    target.zone === "above"
      ? { x: card.x, y: card.y - h - gap }
      : target.zone === "below"
        ? { x: card.x, y: card.y + CARD_H + gap }
        : { x: target.side === "left" ? card.x - CARD_W - gap : card.x + CARD_W + gap, y: card.y + (CARD_H - h) / 2 };
  return (
    <div
      className="pointer-events-none absolute flex items-center justify-center rounded-lg border-2 border-dashed border-emerald-600 bg-emerald-50/90 px-2 text-center text-xs font-medium text-emerald-900 shadow"
      style={{ transform: `translate(${pos.x}px, ${pos.y}px)`, width: CARD_W, height: h }}
    >
      {ZONE_TEXT[target.zone](name)}
    </div>
  );
}

const WORDS: Record<Relation, Record<Gender | "", string>> = {
  parent: { male: "Father", female: "Mother", other: "Parent", "": "Father or mother" },
  child: { male: "Son", female: "Daughter", other: "Child", "": "Son or daughter" },
  spouse: { male: "Husband", female: "Wife", other: "Spouse", "": "Husband or wife" },
  sibling: { male: "Brother", female: "Sister", other: "Sibling", "": "Brother or sister" },
};

/** Tapping a person (or clicking one): add a relative without dragging, which phones can't do. */
function AddRelativeMenu({
  family,
  person,
  onAdd,
  onClose,
}: {
  family: Family;
  person: TreePerson;
  onAdd: (relation: Relation, gender: Gender) => void;
  onClose: () => void;
}) {
  const parents = family.parents.get(person.id) ?? [];
  const partner: Gender = person.gender === "female" ? "male" : "female";
  const options: [Relation, Gender, boolean][] = [
    ["parent", "male", parents.length < 2],
    ["parent", "female", parents.length < 2],
    ["spouse", partner, true],
    ["child", "male", true],
    ["child", "female", true],
    ["sibling", "male", parents.length > 0],
    ["sibling", "female", parents.length > 0],
  ];

  return (
    <aside className="absolute inset-x-0 bottom-0 z-10 max-h-[60%] overflow-y-auto rounded-t-xl border border-stone-200 bg-white p-4 shadow-xl sm:inset-x-auto sm:right-3 sm:top-3 sm:bottom-auto sm:w-72 sm:rounded-xl">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold text-stone-900">{person.full_name}</p>
          {person.full_name_bn && <p className="truncate text-sm text-stone-500">{person.full_name_bn}</p>}
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="text-stone-400 hover:text-stone-700">
          ✕
        </button>
      </div>
      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-stone-500">Add a relative</p>
      <div className="grid grid-cols-2 gap-2">
        {options.map(([relation, gender, ok]) => (
          <button
            key={`${relation}-${gender}`}
            type="button"
            disabled={!ok}
            onClick={() => onAdd(relation, gender)}
            className="rounded-md border border-stone-300 px-2 py-1.5 text-sm text-stone-700 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {WORDS[relation][gender]}
          </button>
        ))}
      </div>
      {parents.length === 0 && (
        <p className="mt-2 text-xs text-stone-500">Add a parent first to add a brother or sister.</p>
      )}
      <Link href={`/admin/people/${person.id}`} className="mt-4 block text-sm text-emerald-700 hover:underline">
        Edit their details →
      </Link>
    </aside>
  );
}

/** The short form that opens after a drop: who they are, and exactly how they're related. */
function AddPersonDialog({
  action: save,
  draft,
  family,
  onClose,
  onAdded,
}: {
  action: PlaceAction;
  draft: Draft;
  family: Family;
  onClose: () => void;
  onAdded: (id: string, message: string) => void;
}) {
  const [state, action, pending] = useActionState<PlaceState, FormData>(save, {});
  const dialog = useRef<HTMLDialogElement>(null);
  const [gender, setGender] = useState<Gender | "">(draft.gender);
  const [passed, setPassed] = useState(false);

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
  }, []);
  useEffect(() => {
    if (state.id) onAdded(state.id, state.message ?? "Added.");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when a new person comes back
  }, [state.id]);

  const anchor = draft.relateTo ? family.people.get(draft.relateTo) : undefined;
  const name = anchor?.full_name ?? "";
  const parents = anchor ? (family.parents.get(anchor.id) ?? []) : [];
  const spouses = anchor ? (family.spouses.get(anchor.id) ?? []) : [];
  const nameOf = (id: string) => family.people.get(id)?.full_name ?? "";

  const choices: Relation[] = draft.relation === null ? ["spouse", "sibling"] : ["parent", "child", "spouse", "sibling"];
  const disabled = (r: Relation) => (r === "sibling" && !parents.length) || (r === "parent" && parents.length >= 2);
  // Start with how they were dropped, unless that can't be done (e.g. a third parent).
  const [relation, setRelation] = useState<Relation | "none" | null>(
    draft.relation && draft.relation !== "none" && disabled(draft.relation) ? null : draft.relation,
  );

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-xl border border-stone-200 bg-white p-0 text-stone-900 shadow-2xl backdrop:bg-black/40"
    >
      <form
        // Sent by hand rather than with action=, so a failed try doesn't clear what was typed.
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          startTransition(() => action(form));
        }}
        className="space-y-4 p-5"
      >
        <div>
          <h2 className="text-lg font-semibold">
            {anchor ? `Add a relative of ${name}` : "Add a person"}
          </h2>
          {!anchor && <p className="text-sm text-stone-600">They can be linked to the family later from their page.</p>}
        </div>

        <input type="hidden" name="relate_to" value={draft.relateTo ?? ""} />
        {anchor ? (
          <fieldset>
            <legend className="mb-1 text-sm font-medium text-stone-700">They are {name}&apos;s…</legend>
            <div className="flex flex-wrap gap-2">
              {choices.map((r) => (
                <label
                  key={r}
                  className={`flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm ${
                    relation === r ? "border-emerald-600 bg-emerald-50 text-emerald-900" : "border-stone-300 text-stone-700"
                  } ${disabled(r) ? "opacity-40" : "cursor-pointer"}`}
                >
                  <input
                    type="radio"
                    name="relation"
                    value={r}
                    required
                    disabled={disabled(r)}
                    checked={relation === r}
                    onChange={() => setRelation(r)}
                    className="accent-emerald-700"
                  />
                  {WORDS[r][gender]}
                </label>
              ))}
            </div>
            {relation === "sibling" && (
              <p className="mt-2 text-xs text-stone-500">Linked as a child of {parents.map(nameOf).join(" and ")}.</p>
            )}
            {draft.relation === null && !parents.length && (
              <p className="mt-2 text-xs text-stone-500">To add a brother or sister, add {name}&apos;s parents first.</p>
            )}
            {draft.relation === "parent" && parents.length >= 2 && (
              <p className="mt-2 text-xs text-red-700">
                {name} already has two parents in the tree. Choose another way they&apos;re related, or drop the new
                person on one of {name}&apos;s parents.
              </p>
            )}
          </fieldset>
        ) : (
          <input type="hidden" name="relation" value="none" />
        )}

        {relation === "child" && spouses.length > 0 && (
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-stone-700">Other parent</span>
            <select name="other_parent" defaultValue={spouses.length === 1 ? spouses[0] : ""} className={inputClass}>
              {spouses.map((s) => (
                <option key={s} value={s}>
                  {nameOf(s)}
                </option>
              ))}
              <option value="">Not in the tree / not known</option>
            </select>
          </label>
        )}
        {relation === "parent" && parents.length === 1 && (
          <label className="flex items-center gap-2 text-sm text-stone-700">
            <input type="checkbox" name="spouse_of" value={parents[0]} defaultChecked className="accent-emerald-700" />
            Married to {nameOf(parents[0])}
          </label>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block sm:col-span-2">
            <span className="mb-1 block text-sm font-medium text-stone-700">Full name</span>
            <input name="full_name" required autoFocus className={inputClass} />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-stone-700">Name in Bangla</span>
            <input name="full_name_bn" className={inputClass} />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-stone-700">Gender</span>
            <select name="gender" value={gender} onChange={(e) => setGender(e.target.value as Gender | "")} className={inputClass}>
              <option value="">Not set</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-stone-700">Date of birth</span>
            <input name="birth_date" type="date" className={inputClass} />
          </label>
          <div className="space-y-2">
            <label className="flex items-center gap-2 pt-7 text-sm text-stone-700">
              <input type="checkbox" name="is_deceased" checked={passed} onChange={(e) => setPassed(e.target.checked)} className="accent-emerald-700" />
              Passed away
            </label>
          </div>
          {passed && (
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-sm font-medium text-stone-700">Date of death (if known)</span>
              <input name="death_date" type="date" className={inputClass} />
            </label>
          )}
        </div>

        <PhotoField />

        {state.error && (
          <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">
            {state.error}
          </p>
        )}

        <div className="flex justify-end gap-2 border-t border-stone-200 pt-4">
          <button type="button" onClick={() => dialog.current?.close()} className={buttonClass("secondary")}>
            Cancel
          </button>
          <button type="submit" disabled={pending} className={buttonClass("primary")}>
            {pending ? "Adding…" : "Add to the tree"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
