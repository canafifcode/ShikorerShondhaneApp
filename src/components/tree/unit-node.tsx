"use client";

import { memo } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import type { TreePerson } from "@/lib/tree/family";
import { CARD_H, CARD_W, SPOUSE_GAP, memberX } from "@/lib/tree/layout";
import { Avatar } from "./avatar";
import { lifeYears, names } from "./person-format";
import { useI18n } from "@/components/i18n";

export type UnitData = {
  people: TreePerson[];
  selectedId: string | null;
  /** People to fade out because they aren't on the selected person's line. */
  dimmed: Set<string>;
  onSelect: (id: string) => void;
};

export type UnitNode = Node<UnitData, "unit">;

const hidden = "!h-1 !w-1 !min-h-0 !min-w-0 !border-0 !bg-transparent";

function UnitNodeView({ data }: NodeProps<UnitNode>) {
  const { people, selectedId, dimmed, onSelect } = data;
  const width = people.length * CARD_W + (people.length - 1) * SPOUSE_GAP;

  return (
    <div className="relative" style={{ width, height: CARD_H }}>
      {people.map((p, i) => (
        <div key={p.id}>
          {/* Line in from this person's parents, and out to children who only have this parent here. */}
          <Handle
            id={`t-${i}`}
            type="target"
            position={Position.Top}
            isConnectable={false}
            className={hidden}
            style={{ left: memberX(i) + CARD_W / 2 }}
          />
          <Handle
            id={`m-${i}`}
            type="source"
            position={Position.Bottom}
            isConnectable={false}
            className={hidden}
            style={{ left: memberX(i) + CARD_W / 2 }}
          />

          {i < people.length - 1 && (
            <>
              {/* Marriage line; children of this couple hang from its middle. */}
              <div
                className={`absolute h-0.5 bg-rose-300 transition-opacity ${dimmed.has(p.id) || dimmed.has(people[i + 1].id) ? "opacity-30" : ""}`}
                style={{
                  left: memberX(i) + CARD_W,
                  top: CARD_H / 2,
                  width: SPOUSE_GAP,
                }}
              />
              <Handle
                id={`gap-${i}`}
                type="source"
                position={Position.Bottom}
                isConnectable={false}
                className={hidden}
                style={{
                  left: memberX(i) + CARD_W + SPOUSE_GAP / 2,
                  top: CARD_H / 2,
                }}
              />
            </>
          )}

          <PersonCard
            person={p}
            selected={p.id === selectedId}
            dimmed={dimmed.has(p.id)}
            onSelect={onSelect}
            style={{ left: memberX(i), width: CARD_W, height: CARD_H }}
          />
        </div>
      ))}
    </div>
  );
}

const ACCENT = {
  male: "border-t-sky-500",
  female: "border-t-rose-400",
  other: "border-t-violet-400",
} as const;

function PersonCard({
  person,
  selected,
  dimmed,
  onSelect,
  style,
}: {
  person: TreePerson;
  selected: boolean;
  dimmed: boolean;
  onSelect: (id: string) => void;
  style: React.CSSProperties;
}) {
  const g = person.gender ?? "other";
  const { t, lang } = useI18n();
  const name = names(person, lang);
  return (
    <button
      type="button"
      onClick={() => onSelect(person.id)}
      title={person.full_name}
      // React Flow turns off pointer events on nodes that can't be selected or dragged; the card opts back in.
      className={`nodrag pointer-events-auto cursor-pointer absolute top-0 flex items-center gap-3 rounded-lg border border-t-4 px-3 text-left shadow-sm transition ${ACCENT[g]} ${
        person.is_deceased
          ? "border-stone-200 bg-stone-50"
          : "border-stone-200 bg-white"
      } ${selected ? "ring-2 ring-emerald-600 ring-offset-2" : "hover:shadow-md"} ${dimmed ? "opacity-30" : ""}`}
      style={style}
    >
      <Avatar person={person} />
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold text-stone-900">
          {name.main}
        </span>
        {name.other && (
          <span className="block truncate text-xs text-stone-600">
            {name.other}
          </span>
        )}
        <span className="block text-xs text-stone-500">
          {lifeYears(person, t.tree.years)}
        </span>
      </span>
    </button>
  );
}

export const UnitNodeComponent = memo(UnitNodeView);
