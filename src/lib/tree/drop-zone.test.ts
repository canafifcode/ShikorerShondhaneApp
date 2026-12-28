import { describe, expect, it } from "vitest";
import { dropTarget, DROP_MARGIN } from "./drop-zone";
import { CARD_H, CARD_W } from "./layout";

const a = { id: "a", x: 0, y: 0 };
const b = { id: "b", x: CARD_W + 28, y: 0 };

describe("dropTarget", () => {
  it("reads above, below and beside a card", () => {
    expect(dropTarget({ x: CARD_W / 2, y: -20 }, [a])).toMatchObject({ personId: "a", zone: "above" });
    expect(dropTarget({ x: CARD_W / 2, y: 10 }, [a])).toMatchObject({ zone: "above" });
    expect(dropTarget({ x: CARD_W / 2, y: CARD_H + 30 }, [a])).toMatchObject({ zone: "below" });
    expect(dropTarget({ x: -30, y: CARD_H / 2 }, [a])).toEqual({ personId: "a", zone: "beside", side: "left" });
    expect(dropTarget({ x: CARD_W + 30, y: CARD_H / 2 }, [a])).toEqual({ personId: "a", zone: "beside", side: "right" });
  });

  it("ignores drops too far from any card", () => {
    expect(dropTarget({ x: CARD_W + DROP_MARGIN + 5, y: CARD_H / 2 }, [a])).toBeNull();
    expect(dropTarget({ x: 0, y: -DROP_MARGIN - 5 }, [a])).toBeNull();
    expect(dropTarget({ x: 0, y: 0 }, [])).toBeNull();
  });

  it("picks the closer card when two are in reach", () => {
    // In the gap between two spouses, nearer to b.
    expect(dropTarget({ x: CARD_W + 20, y: CARD_H / 2 }, [a, b])).toMatchObject({ personId: "b", zone: "beside", side: "left" });
    // On top of a counts as a, even though b is also in reach.
    expect(dropTarget({ x: CARD_W - 5, y: CARD_H / 2 }, [a, b])).toMatchObject({ personId: "a" });
  });
});
