import { describe, expect, it } from "vitest";
import { clusters, closedOutline, type Placed } from "../src/clusters";
import { clusterAround } from "../src/arrangement";
import { boardGroups, groupLabel, type OverviewItem } from "../src/board-overview";
import { canName } from "../src/loops";

// Item 157: a word written on a drawn loop's line names its group (principles row 3, "a drawn
// region still has no name of its own beyond its first words").

const box = (id: string, x: number, y: number, w = 200, h = 100, extra: Partial<Placed> = {}): Placed => ({ id, x, y, w, h, ...extra });
function ring(cx: number, cy: number, rx: number, ry: number, open = 0.15) {
  const pts = [];
  for (let i = 0; i <= 48; i++) {
    const t = (i / 48) * (Math.PI * 2 - open);
    pts.push({ x: cx + Math.cos(t) * rx, y: cy + Math.sin(t) * ry });
  }
  return pts;
}
function loop(id: string, pts: { x: number; y: number }[]): Placed {
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { id, x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y, loop: closedOutline(pts) };
}
// Five cards in a row, 20 px apart; a loop round the first three (its top at y -60, its bottom at y 160).
const row = () => ["a", "b", "c", "d", "e"].map((id, i) => box(id, i * 220, 0));
const round3 = () => loop("loop", ring(320, 50, 340, 110));
// A short card written astride the loop's top line, its middle on the line (x 320, y -60).
const onTop = (id = "name", names = true) => box(id, 240, -80, 160, 40, names ? { names: true } : {});

describe("a card on a loop's line names the loop's group", () => {
  it("joins the group and is its name", () => {
    const got = clusters([...row(), round3(), onTop()]);
    const circled = got.find((c) => c.loop === "loop")!;
    expect(circled.ids.sort()).toEqual(["a", "b", "c", "loop", "name"]);
    expect(circled.name).toBe("name");
  });
  it("a card that cannot name (a question, an ask, a long card) stays out and names nothing", () => {
    const got = clusters([...row(), round3(), onTop("q", false)]);
    const circled = got.find((c) => c.loop === "loop")!;
    expect(circled.ids.sort()).toEqual(["a", "b", "c", "loop"]);
    expect(circled.name).toBeUndefined();
  });
  it("a card well off the line names nothing, even just outside it", () => {
    // 60 px above the loop's top, clear of the line.
    const got = clusters([...row(), round3(), box("far", 240, -170, 160, 40, { names: true })]);
    expect(got.find((c) => c.loop === "loop")!.name).toBeUndefined();
  });
  it("a loop that only clips a card's edge does not make the card its name", () => {
    // The loop reaches 60 px into d (d's middle is at x 760); d is short enough to name.
    const cards = row().map((p) => (p.id === "d" ? { ...p, names: true } : p));
    const got = clusters([...cards, loop("loop", ring(360, 50, 360, 110))]);
    const circled = got.find((c) => c.loop === "loop")!;
    expect(circled.name).toBeUndefined();
    expect(circled.ids).not.toContain("d");
  });
  it("of two cards on the line, the higher one names it; the other is only placed by its middle", () => {
    const low = box("low", 240, 140, 160, 40, { names: true }); // astride the bottom line (y 160)
    const got = clusters([...row(), round3(), onTop(), low]);
    expect(got.find((c) => c.loop === "loop")!.name).toBe("name");
  });
  it("a loop round one card with a word on its line is a mark, not a group", () => {
    const one = loop("one", ring(100, 50, 130, 70));
    const word = box("w", 20, -40, 160, 40, { names: true }); // astride y -20
    expect(clusters([...row(), one, word]).some((c) => c.name)).toBe(false);
  });
  it("on nested loops the word names the loop whose line it is on", () => {
    const inner = loop("inner", ring(210, 50, 230, 80)); // top line at y -30
    const outer = loop("outer", ring(320, 50, 380, 150)); // top line at y -100
    const innerName = box("in", 130, -50, 160, 40, { names: true });
    const outerName = box("out", 240, -120, 160, 40, { names: true });
    const got = clusters([...row(), inner, outer, innerName, outerName]);
    expect(got.find((c) => c.loop === "inner")!.name).toBe("in");
    expect(got.find((c) => c.loop === "outer")!.name).toBe("out");
  });
});

describe("the name reaches an ask and the overview (O)", () => {
  it("an ask on a circled card is given the name card as one of its group", () => {
    const got = clusterAround([...row(), round3(), onTop()], "b");
    expect(got.members.map((m) => m.id).sort()).toEqual(["a", "c", "name"]);
    expect(got.name).toBe("name");
  });
  it("O labels the loop's box by the name, before a heading or first words inside", () => {
    const item = (p: Placed, text: string, heading = false): OverviewItem => ({ ...p, text, thought: Boolean(text), settled: false, ...(heading ? { heading } : {}) });
    const words = ["Cost", "Speed", "Risk", "Team", "Users"];
    const items = [...row().map((p, i) => item(p, words[i], i === 1)), item(round3(), ""), item(onTop(), "Constraints")];
    const { groups } = boardGroups(items);
    expect(groups.map((g) => g.label).sort()).toEqual(["Constraints", "Team"]);
  });
  it("groupLabel falls back to a heading when the named member has no words to show", () => {
    const m = (id: string, text: string, heading = false): OverviewItem => ({ ...box(id, 0, id === "h" ? 50 : 0), text, thought: Boolean(text), settled: false, heading });
    expect(groupLabel([m("n", ""), m("h", "Plan", true)], "n")).toBe("Plan");
    expect(groupLabel([m("n", "Named"), m("h", "Plan", true)], "n")).toBe("Named");
  });
});

describe("what can name a loop", () => {
  it("a short statement of the person's", () => {
    expect(canName("Constraints")).toBe(true);
    expect(canName("Ways to reach first users")).toBe(true);
  });
  it("not a question, an empty card or more than six words", () => {
    expect(canName("Which is cheapest?")).toBe(false);
    expect(canName("どれが安い？")).toBe(false);
    expect(canName("  ")).toBe(false);
    expect(canName("We should launch in March because the season starts")).toBe(false);
  });
});
