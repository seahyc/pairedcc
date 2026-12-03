import { describe, expect, it } from "vitest";
import { boardGroups, thoughtCount, type OverviewItem } from "../src/board-overview";

// Item 283: O said "7 open · 1 settled" for two thoughts, a settled thought, a question whose
// answer B was picked (folded to one line) and two more thoughts. A decided thread counts once,
// as settled; its options are not counted; a crossed-out card is neither open nor settled.
const card = (id: string, x: number, y: number, text: string, extra: Partial<OverviewItem> = {}): OverviewItem => ({
  id, x, y, w: 300, h: 80, text, thought: Boolean(text), settled: false, ...extra,
});

describe("O counts a decided thread once (item 283)", () => {
  it("the pure rule: decided question settled, its answers not counted, crossed out not counted", () => {
    expect(thoughtCount({ thought: true, settled: false })).toBe("open");
    expect(thoughtCount({ thought: true, settled: true })).toBe("settled");
    expect(thoughtCount({ thought: true, settled: false, decided: true })).toBe("settled");
    expect(thoughtCount({ thought: true, settled: false, inDecided: true })).toBeUndefined();
    expect(thoughtCount({ thought: true, settled: true, inDecided: true })).toBeUndefined();
    expect(thoughtCount({ thought: true, settled: false, crossed: true })).toBeUndefined();
    expect(thoughtCount({ thought: false, settled: false })).toBeUndefined();
    expect(thoughtCount({ thought: true, settled: false, hint: true })).toBeUndefined();
  });

  it("the walk's board reads 3 open · 2 settled, not 7 open · 1 settled", () => {
    const items = [
      card("rent", 0, 0, "Rent is 40% of what we spend each month", { settled: true }),
      card("lease", 0, 100, "The lease ends in March"),
      card("q", 0, 200, "Should we move to a smaller office?", { ask: true, decided: true }),
      card("a", 0, 300, "A · Move", { answer: true, inDecided: true }),
      card("b", 0, 300, "B · Stay and sublet", { answer: true, inDecided: true }),
      card("c", 0, 300, "C · Go remote", { answer: true, inDecided: true }),
      card("h1", 0, 400, "Hiring two engineers in Q1"),
      card("h2", 0, 500, "Each needs a desk three days a week"),
    ];
    const { groups, open, settled } = boardGroups(items);
    expect([open, settled]).toEqual([3, 2]);
    expect(groups).toHaveLength(1);
    expect([groups[0].open, groups[0].settled]).toEqual([3, 2]);
  });

  it("an undecided thread still counts its question and options open; a crossed-out option is not counted", () => {
    const items = [
      card("q", 0, 0, "Which city?", { ask: true }),
      card("a", 0, 100, "A · Lisbon", { answer: true }),
      card("b", 0, 200, "B · Porto", { answer: true, crossed: true }),
    ];
    const { open, settled } = boardGroups(items);
    expect([open, settled]).toEqual([2, 0]);
  });
});
