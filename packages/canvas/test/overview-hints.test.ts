import { describe, expect, it } from "vitest";
import { boardGroups, groupLabel, untouchedHint, type OverviewItem } from "../src/board-overview";

// Item 214: the whole board (O) counts and names only what was written, not the first board's own
// hints. The walk from the filing, as laid out at 1440: the first board's heading, subtitle and
// hint card, the person's question under them (settled) and four options under that.
const card = (id: string, x: number, y: number, text: string, extra: Partial<OverviewItem> = {}): OverviewItem => ({
  id, x, y, w: 300, h: 80, text, thought: Boolean(text), settled: false, ...extra,
});
const hints = [
  card("heading", 248, 250, "Write a thought.", { heading: true, hint: true }),
  card("subtitle", 248, 290, "Double-click anywhere, or press N. Pink handwriting is you.", { hint: true }),
  { ...card("how", 248, 345, "End it with a question mark and I answer under it when you finish writing.", { hint: true }), h: 128 },
];
const question = { ...card("q", 356, 530, "What should the garden grow first next spring?", { ask: true, settled: true }), h: 100 };
const options = ["Peas", "Lettuce", "Potatoes", "Garlic"].map((t, i) => card(`o${i}`, 350 + i * 270, 682, t));

describe("the first board's own hints in the whole board", () => {
  it("are counted neither open nor settled", () => {
    const { groups, open, settled } = boardGroups([...hints, question, ...options]);
    expect([open, settled]).toEqual([4, 1]);
    expect(groups.map((g) => [g.open, g.settled])).toEqual([[4, 1]]);
  });
  it("never name a group that holds the person's own words", () => {
    const { groups } = boardGroups([...hints, question, ...options]);
    // Named as if the hints were not there (an ask never names its group, by the older rule, so
    // the first option does), never after the hint heading.
    expect(groups[0].label).not.toBe("Write a thought.");
    expect(groups[0].label).toBe(groupLabel([question, ...options]));
    expect(groupLabel([...hints, card("mine", 248, 520, "Budget for seeds")])).toBe("Budget for seeds");
  });
  it("name a group of nothing else, which says nothing is written", () => {
    const { groups, open, settled } = boardGroups(hints);
    expect(groups.map((g) => g.label)).toEqual(["Write a thought."]);
    expect([open, settled]).toEqual([0, 0]);
  });
  it("count as the person's once the person edits one", () => {
    const edited = { ...hints[2], hint: false, text: "My own note now" };
    expect(boardGroups([hints[0], hints[1], edited]).open).toBe(1);
  });
});

describe("which first-board objects are untouched hints", () => {
  it("is a seeded object never edited", () => {
    expect(untouchedHint({ seed: true })).toBe(true);
    expect(untouchedHint({ seed: true, createdAt: 5 })).toBe(true);
    expect(untouchedHint({ seed: true, updatedAt: 9 })).toBe(false);
    expect(untouchedHint({})).toBe(false);
    expect(untouchedHint({ seed: "yes" })).toBe(false);
  });
});
