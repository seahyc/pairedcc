import { describe, expect, it } from "vitest";
import { answerInput } from "../src/protocol";
import { arrangePiles, arrangementLine, PILE_GAP, COLUMN_GAP } from "../src/regroup";
import { clusters } from "../src/clusters";
import { prototypeEnabled } from "../src/prototype-flags";

// Item 153 (prototype, ?prototype=regroup): the agent proposes an arrangement; picking it arranges.

const id = (n: string) => `shape:${n}`;
const two = [{ label: "Costs", ids: [id("a"), id("b")] }, { label: "Risks", ids: [id("c")] }];

describe("arrangements on an answer", () => {
  it("goes with text (one arrangement) or with alternatives (one each)", () => {
    expect(answerInput.safeParse({ id: id("q"), text: "Two piles.", arrangements: [two] }).success).toBe(true);
    expect(answerInput.safeParse({ id: id("q"), alternatives: ["By cost", "By risk"], arrangements: [two, two] }).success).toBe(true);
  });
  it("refuses a count that does not match the answer", () => {
    expect(answerInput.safeParse({ id: id("q"), text: "Two piles.", arrangements: [two, two] }).success).toBe(false);
    expect(answerInput.safeParse({ id: id("q"), alternatives: ["By cost", "By risk"], arrangements: [two] }).success).toBe(false);
  });
  it("needs two to four named groups, each object in one group only", () => {
    expect(answerInput.safeParse({ id: id("q"), text: "x", arrangements: [[two[0]]] }).success).toBe(false);
    expect(answerInput.safeParse({ id: id("q"), text: "x", arrangements: [[two[0], { label: "", ids: [id("c")] }]] }).success).toBe(false);
    expect(answerInput.safeParse({ id: id("q"), text: "x", arrangements: [[two[0], { label: "Again", ids: [id("a")] }]] }).success).toBe(false);
    expect(answerInput.safeParse({ id: id("q"), text: "x", arrangements: [[two[0], { label: "Empty", ids: [] }]] }).success).toBe(false);
  });
  it("is a prototype: on only with ?prototype=regroup", () => {
    expect(prototypeEnabled("regroup", "")).toBe(false);
    expect(prototypeEnabled("regroup", "?prototype=regroup")).toBe(true);
  });
});

describe("what picking does, in one line", () => {
  it("names each pile and how many go in it", () => {
    expect(arrangementLine(two)).toBe("Pick to arrange: Costs (2) · Risks (1)");
  });
});

describe("the piles", () => {
  const groups = [
    { label: "Costs", items: [{ id: "a", w: 200, h: 80 }, { id: "b", w: 160, h: 120 }] },
    { label: "Risks", items: [{ id: "c", w: 240, h: 60 }] },
  ];
  const got = arrangePiles(groups, { x: 100, y: 50 }, [40, 40], 180);
  it("puts each group's heading on top and its objects under it, in the order given", () => {
    expect(got.headings).toEqual([
      { label: "Costs", x: 100, y: 50, w: 200 },
      { label: "Risks", x: 100 + 200 + COLUMN_GAP, y: 50, w: 240 },
    ]);
    expect(got.moves).toEqual([
      { id: "a", x: 100, y: 50 + 40 + PILE_GAP },
      { id: "b", x: 100, y: 50 + 40 + PILE_GAP + 80 + PILE_GAP },
      { id: "c", x: 100 + 200 + COLUMN_GAP, y: 50 + 40 + PILE_GAP },
    ]);
  });
  it("a column is at least as wide as its heading", () => {
    const narrow = arrangePiles([{ label: "A", items: [{ id: "a", w: 100, h: 50 }] }, { label: "B", items: [{ id: "b", w: 100, h: 50 }] }], { x: 0, y: 0 }, [40, 40], 180);
    expect(narrow.headings[1].x).toBe(180 + COLUMN_GAP);
  });
  it("each pile reads as one group and the piles as separate groups", () => {
    const boxes = [
      ...got.headings.map((h, i) => ({ id: `h${i}`, x: h.x, y: h.y, w: h.w, h: 40 })),
      ...got.moves.map((m) => { const it = groups.flatMap((g) => g.items).find((i) => i.id === m.id)!; return { id: m.id, x: m.x, y: m.y, w: it.w, h: it.h }; }),
    ];
    expect(clusters(boxes).map((c) => c.ids.sort())).toEqual([["a", "b", "h0"], ["c", "h1"]]);
  });
  it("gives the whole arrangement's size, so it can be placed clear of the rest", () => {
    expect(got.size).toEqual({ w: 200 + COLUMN_GAP + 240, h: 40 + PILE_GAP + 80 + PILE_GAP + 120 });
  });
});
