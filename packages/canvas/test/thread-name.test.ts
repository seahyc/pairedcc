import { describe, expect, it } from "vitest";
import { boardGroups, groupLabel, type OverviewItem } from "../src/board-overview";

// Item 215: a thread's group in O is named by the person's question, not the agent's first answer.
const card = (id: string, x: number, y: number, text: string, extra: Partial<OverviewItem> = {}): OverviewItem => ({
  id, x, y, w: 260, h: 80, text, thought: Boolean(text), settled: false, ...extra,
});
const question = card("q", 0, 0, "What should the garden grow first next spring?", { ask: true });
const options = ["A · Peas", "B · Lettuce", "C · Potatoes"].map((t, i) => card(`o${i}`, i * 280, 120, t, { answer: true }));

describe("naming a thread in the whole board", () => {
  it("a thread on its own is named by its question (the case to prove)", () => {
    expect(groupLabel([question, ...options])).toBe("What should the garden grow first next spring?");
    expect(boardGroups([question, ...options]).groups.map((g) => g.label)).toEqual(["What should the garden grow first next spring?"]);
  });
  it("the person's own note still names the pile its question and answers sit in", () => {
    expect(groupLabel([card("n", 0, 400, "Seeds budget: £40"), question, ...options])).toBe("Seeds budget: £40");
  });
  it("a heading of the person's still comes first", () => {
    expect(groupLabel([card("n", 0, 400, "Notes"), card("h", 0, 300, "Garden plan", { heading: true }), question, ...options])).toBe("Garden plan");
  });
  it("answers alone (their question moved away) are named by the first in reading order", () => {
    expect(groupLabel(options)).toBe("A · Peas");
  });
  it("of two questions in one pile, the first in reading order names it", () => {
    const later = card("q2", 0, 260, "And what after that?", { ask: true });
    expect(groupLabel([later, ...options, question])).toBe("What should the garden grow first next spring?");
  });
});
