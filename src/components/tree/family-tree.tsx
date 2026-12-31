"use client";

import "@xyflow/react/dist/style.css";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  Controls,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
} from "@xyflow/react";
import {
  branchMembers,
  buildFamily,
  familyUnits,
  generations,
  lineage,
  type TreeLink,
  type TreePerson,
} from "@/lib/tree/family";
import { CARD_H, CARD_W, layoutUnits, memberX } from "@/lib/tree/layout";
import { PersonPanel } from "./person-panel";
import { UnitNodeComponent, type UnitNode } from "./unit-node";
import { names } from "./person-format";
import { useI18n } from "@/components/i18n";

export type TreeBranch = {
  id: string;
  name: string;
  root_person_id: string | null;
};

const nodeTypes = { unit: UnitNodeComponent };

// Room around the tree when fitting it to the screen; extra at the top for the search bar.
const FIT = {
  padding: { top: 72, bottom: "6%", x: "6%" },
  maxZoom: 1,
} as const;
/** Width of the details panel on wider screens, so a centred person isn't hidden behind it. */
const PANEL_W = 336;

type TreeProps = {
  people: TreePerson[];
  links: TreeLink[];
  branches: TreeBranch[];
  /** Open with this person selected (from a ?person= link). */
  initialPersonId?: string | null;
  /** Open showing this branch (from a ?branch= link). */
  initialBranchId?: string | null;
  /** Start of a person's profile address; their id is added to the end. */
  profileBase?: string;
};

export function FamilyTree(props: TreeProps) {
  return (
    <ReactFlowProvider>
      <TreeCanvas {...props} />
    </ReactFlowProvider>
  );
}

function TreeCanvas({
  people,
  links,
  branches,
  initialPersonId,
  initialBranchId,
  profileBase = "/people/",
}: TreeProps) {
  const { fitView, setCenter } = useReactFlow();
  const { t, lang } = useI18n();
  const bar = t.tree.toolbar;
  const family = useMemo(() => buildFamily(people, links), [people, links]);
  const gen = useMemo(() => generations(family), [family]);

  const [branchId, setBranchId] = useState<string>(
    initialBranchId && branches.some((b) => b.id === initialBranchId)
      ? initialBranchId
      : "",
  );
  const [chosenId, setSelectedId] = useState<string | null>(
    initialPersonId ?? null,
  );
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const searchOpen = searching || query !== "";

  const branch = branches.find((b) => b.id === branchId);
  const visible = useMemo(() => {
    if (branch?.root_person_id && family.people.has(branch.root_person_id)) {
      return branchMembers(family, branch.root_person_id);
    }
    return new Set(family.people.keys());
  }, [family, branch]);
  // A selection only counts while that person is on screen (switching branch can hide them).
  const selectedId = chosenId && visible.has(chosenId) ? chosenId : null;

  const { placed, edges: unitEdges } = useMemo(() => {
    const { units, edges } = familyUnits(family, visible);
    return { placed: layoutUnits(units, edges, gen), edges };
  }, [family, visible, gen]);

  // Where each person's card is, for centering the view on them.
  const cardCenter = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    for (const p of placed) {
      p.unit.members.forEach((m, i) =>
        map.set(m, { x: p.x + memberX(i) + CARD_W / 2, y: p.y + CARD_H / 2 }),
      );
    }
    return map;
  }, [placed]);

  const highlighted = useMemo(
    () => (selectedId ? lineage(family, selectedId) : null),
    [family, selectedId],
  );
  const dimmed = useMemo(() => {
    if (!highlighted) return new Set<string>();
    return new Set([...visible].filter((id) => !highlighted.has(id)));
  }, [highlighted, visible]);

  const centerOn = (id: string, duration = 500) => {
    const c = cardCenter.get(id);
    if (!c) return;
    const panelShift =
      typeof window !== "undefined" && window.innerWidth >= 640
        ? PANEL_W / 2
        : 0;
    setCenter(c.x + panelShift, c.y, { zoom: 1, duration });
  };

  const select = useCallback(
    (id: string, center = true) => {
      if (!visible.has(id)) {
        // Someone outside the current branch (e.g. the branch head's parents): show everyone.
        setBranchId("");
        setSelectedId(id);
        return;
      }
      setSelectedId(id);
      if (center) centerOn(id);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- centerOn only depends on cardCenter
    [cardCenter, visible],
  );
  // Clicking a card selects without moving the view; choosing from search or the panel moves to them.
  const selectInPlace = useCallback(
    (id: string) => select(id, false),
    [select],
  );

  const nodes: UnitNode[] = useMemo(
    () =>
      placed.map((p) => ({
        id: p.unit.id,
        type: "unit",
        position: { x: p.x, y: p.y },
        // Known sizes let the first "fit to screen" be exact, before React Flow measures anything.
        width: p.width,
        height: CARD_H,
        draggable: false,
        selectable: false,
        data: {
          people: p.unit.members.map((m) => family.people.get(m)!),
          selectedId,
          dimmed,
          onSelect: selectInPlace,
        },
      })),
    [placed, family, selectedId, dimmed, selectInPlace],
  );

  const edges: Edge[] = useMemo(
    () =>
      unitEdges.map((e) => {
        const on =
          !highlighted ||
          (highlighted.has(e.child) &&
            e.parents.some((p) => highlighted.has(p)));
        return {
          id: e.id,
          source: e.source,
          target: e.target,
          sourceHandle: e.sourceHandle,
          targetHandle: e.targetHandle,
          type: "smoothstep",
          pathOptions: { borderRadius: 10 },
          style: {
            stroke:
              on && highlighted
                ? "var(--color-emerald-700)"
                : "var(--color-stone-400)",
            strokeWidth: on && highlighted ? 2.5 : 1.5,
            opacity: on ? 1 : 0.25,
          },
        };
      }),
    [unitEdges, highlighted],
  );

  // The whole tree on wider screens. On phones that makes the cards too small to read,
  // so start at the eldest generation instead, at a readable size, and let people scroll down.
  const box = useRef<HTMLDivElement>(null);
  const showStart = (duration = 0) => {
    if (
      typeof window === "undefined" ||
      window.innerWidth >= 640 ||
      !placed.length
    ) {
      void fitView({ ...FIT, duration });
      return;
    }
    const top = placed.reduce((a, b) =>
      b.y < a.y || (b.y === a.y && b.x < a.x) ? b : a,
    );
    const zoom = 0.8;
    const height = box.current?.clientHeight ?? window.innerHeight;
    // Put the eldest couple just under the search controls (about 180px down).
    setCenter(top.x + top.width / 2, top.y + (height / 2 - 180) / zoom, {
      zoom,
      duration,
    });
  };

  // First view: the person from a ?person= link, otherwise the start of the tree.
  const onInit = () => {
    if (selectedId) centerOn(selectedId, 0);
    else showStart();
  };

  // Fit the tree to the screen again whenever the branch changes (not on first load).
  // Compares with the last set shown, so it also behaves when React runs effects twice in development.
  const shown = useRef(visible);
  useEffect(() => {
    if (shown.current === visible) return;
    shown.current = visible;
    const t = requestAnimationFrame(() => showStart(400));
    return () => cancelAnimationFrame(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- showStart only depends on the layout, which follows `visible`
  }, [visible, fitView]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return [...visible]
      .map((id) => family.people.get(id)!)
      .filter((p) =>
        [p.full_name, p.full_name_bn, p.nickname].some((n) =>
          n?.toLowerCase().includes(q),
        ),
      )
      .slice(0, 8);
  }, [query, visible, family]);

  const selected = selectedId ? family.people.get(selectedId) : undefined;
  const branchName = (id: string | null) =>
    branches.find((b) => b.id === id)?.name ?? null;

  return (
    <div ref={box} className="relative h-full w-full">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onInit={onInit}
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
        <MiniMap
          pannable
          zoomable
          position="bottom-right"
          nodeColor="var(--color-emerald-200)"
          maskColor="color-mix(in oklab, var(--color-stone-100) 70%, transparent)"
          className="!hidden sm:!block"
        />

        <Panel position="top-left" className="flex flex-wrap items-start gap-2">
          {/* Search: a round button that opens into a field, and closes again when left empty. */}
          <div className="group/search relative">
            <svg
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-500 group-focus-within/search:text-emerald-700"
            >
              <path
                fillRule="evenodd"
                d="M9 3.5a5.5 5.5 0 1 0 3.4 9.8l3.1 3.2a.8.8 0 1 0 1.1-1.1l-3.1-3.2A5.5 5.5 0 0 0 9 3.5ZM5 9a4 4 0 1 1 8 0 4 4 0 0 1-8 0Z"
                clipRule="evenodd"
              />
            </svg>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setQuery("");
                  e.currentTarget.blur();
                }
              }}
              onFocus={() => setSearching(true)}
              onBlur={() => setSearching(false)}
              placeholder={searchOpen ? bar.find : ""}
              aria-label={bar.findLabel}
              className={`h-10 rounded-full border bg-white py-2 text-sm shadow-sm transition-[width,padding,border-color,box-shadow] duration-300 ease-out focus:outline-none motion-reduce:transition-none ${
                searchOpen
                  ? "w-64 cursor-text border-emerald-600 pl-9 pr-3 shadow-md"
                  : "w-10 cursor-pointer border-stone-300 px-0 text-transparent"
              }`}
            />
            {matches.length > 0 && (
              <ul className="absolute z-20 mt-1 w-72 overflow-hidden rounded-md border border-stone-200 bg-white shadow-lg">
                {matches.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => {
                        select(p.id);
                        setQuery("");
                      }}
                      className="block w-full px-3 py-2 text-left text-sm hover:bg-emerald-50"
                    >
                      <span className="font-medium text-stone-900">
                        {names(p, lang).main}
                      </span>
                      {names(p, lang).other && (
                        <span className="ml-2 text-stone-500">
                          {names(p, lang).other}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {branches.some((b) => b.root_person_id) && (
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              aria-label={bar.branch}
              className="rounded-md border border-stone-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-emerald-600 focus:outline-none"
            >
              <option value="">{bar.whole}</option>
              {branches
                .filter((b) => b.root_person_id)
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
            </select>
          )}

          <span className="rounded-md bg-white/90 px-3 py-2 text-sm text-stone-600 shadow-sm">
            {bar.count(
              visible.size,
              new Set([...visible].map((id) => gen.get(id))).size,
            )}
          </span>
        </Panel>
      </ReactFlow>

      {selected && (
        <PersonPanel
          family={family}
          person={selected}
          branchName={branchName(selected.branch_id)}
          profileHref={`${profileBase}${selected.id}`}
          onSelect={(id) => select(id)}
          onClose={() => setSelectedId(null)}
        />
      )}
    </div>
  );
}
