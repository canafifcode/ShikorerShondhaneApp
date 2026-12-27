// Positions family units on a canvas: one row per generation, children under their parents.

import dagre from "@dagrejs/dagre";
import type { Unit, UnitEdge } from "./family";

export const CARD_W = 184;
export const CARD_H = 92;
/** Space between spouses inside a unit (the marriage line is drawn here). */
export const SPOUSE_GAP = 28;
const UNIT_GAP = 48;
const ROW_GAP = 96;

export const unitWidth = (u: Unit) =>
  u.members.length * CARD_W + (u.members.length - 1) * SPOUSE_GAP;

/** Left edge of member `i` inside its unit. */
export const memberX = (i: number) => i * (CARD_W + SPOUSE_GAP);

export type Placed = {
  unit: Unit;
  x: number;
  y: number;
  width: number;
  generation: number;
};

export function layoutUnits(
  units: Unit[],
  edges: UnitEdge[],
  gen: Map<string, number>,
): Placed[] {
  if (!units.length) return [];
  const unitGen = new Map(
    units.map((u) => [
      u.id,
      Math.max(...u.members.map((m) => gen.get(m) ?? 0)),
    ]),
  );
  const minGen = Math.min(...unitGen.values());

  // dagre orders units within each row to keep parent → child lines short and uncrossed.
  const g = new dagre.graphlib.Graph();
  g.setGraph({
    rankdir: "TB",
    nodesep: UNIT_GAP,
    ranksep: ROW_GAP,
    ranker: "network-simplex",
  });
  g.setDefaultEdgeLabel(() => ({}));
  for (const u of units)
    g.setNode(u.id, { width: unitWidth(u), height: CARD_H });
  for (const e of edges) {
    const span = Math.max(1, unitGen.get(e.target)! - unitGen.get(e.source)!);
    g.setEdge(e.source, e.target, { minlen: span });
  }
  dagre.layout(g);

  // Rows come from generations, so cousins line up even across separate parts of the tree.
  const placed: Placed[] = units.map((u) => {
    const n = g.node(u.id);
    const width = unitWidth(u);
    const generation = unitGen.get(u.id)! - minGen;
    return {
      unit: u,
      x: n.x - width / 2,
      y: generation * (CARD_H + ROW_GAP),
      width,
      generation,
    };
  });

  // Keep dagre's left-to-right order but make sure nothing in a row overlaps.
  const rows = new Map<number, Placed[]>();
  for (const p of placed)
    rows.set(p.generation, [...(rows.get(p.generation) ?? []), p]);
  for (const row of rows.values()) {
    row.sort((a, b) => a.x - b.x);
    for (let i = 1; i < row.length; i++) {
      const min = row[i - 1].x + row[i - 1].width + UNIT_GAP;
      if (row[i].x < min) row[i].x = min;
    }
  }
  return placed;
}
