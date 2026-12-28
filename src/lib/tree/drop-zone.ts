// Where a new person dropped on the tree builder goes: above a card is a parent,
// below it a child, beside it a spouse or a brother or sister.

import { CARD_H, CARD_W } from "./layout";

export type Zone = "above" | "below" | "beside";
export type Card = { id: string; x: number; y: number };
export type DropTarget = { personId: string; zone: Zone; side: "left" | "right" };

/** How far outside a card a drop still counts as next to it. */
export const DROP_MARGIN = 64;

/**
 * The card a point (in tree coordinates) is on or next to, and which side of it.
 * The top and bottom 30% of a card count as above and below; when several cards
 * are in reach, the closest one wins.
 */
export function dropTarget(point: { x: number; y: number }, cards: Card[]): DropTarget | null {
  let best: { card: Card; distance: number } | null = null;
  for (const card of cards) {
    const inReach =
      point.x >= card.x - DROP_MARGIN &&
      point.x <= card.x + CARD_W + DROP_MARGIN &&
      point.y >= card.y - DROP_MARGIN &&
      point.y <= card.y + CARD_H + DROP_MARGIN;
    if (!inReach) continue;
    const dx = Math.max(card.x - point.x, 0, point.x - (card.x + CARD_W));
    const dy = Math.max(card.y - point.y, 0, point.y - (card.y + CARD_H));
    const distance = Math.hypot(dx, dy);
    if (!best || distance < best.distance) best = { card, distance };
  }
  if (!best) return null;

  const { card } = best;
  const side = point.x < card.x + CARD_W / 2 ? "left" : "right";
  if (point.y < card.y + CARD_H * 0.3) return { personId: card.id, zone: "above", side };
  if (point.y > card.y + CARD_H * 0.7) return { personId: card.id, zone: "below", side };
  return { personId: card.id, zone: "beside", side };
}
