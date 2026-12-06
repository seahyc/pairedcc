import { describe, expect, it } from "vitest";
import { clusters, closedOutline, type Placed } from "../src/clusters";
import { clusterAround } from "../src/arrangement";
import { boardGroups, type OverviewItem } from "../src/board-overview";

// Item 151: a loop the person draws round some cards makes them a group of their own
// (principles row 3, "there is no way to draw or name a region without a frame").

const box = (id: string, x: number, y: number, w = 200, h = 100): Placed => ({ id, x, y, w, h });
/** A hand loop: an ellipse round the box, `gap` short of closing (radians left open at the end). */
function ring(cx: number, cy: number, rx: number, ry: number, open = 0.15) {
  const pts = [];
  for (let i = 0; i <= 48; i++) {
    const t = (i / 48) * (Math.PI * 2 - open);
    pts.push({ x: cx + Math.cos(t) * rx, y: cy + Math.sin(t) * ry });
  }
  return pts;
}
/** A loop as a placed object: its box is the outline's bounds. */
function loop(id: string, pts: { x: number; y: number }[]): Placed {
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { id, x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y, loop: closedOutline(pts) };
}
// Five cards in a row, 20 px apart: one pile by nearness.
const row = () => ["a", "b", "c", "d", "e"].map((id, i) => box(id, i * 220, 0));
// A loop round the first three (middles at x 100, 320, 540; y 50).
const round3 = () => loop("loop", ring(320, 50, 340, 110));

describe("whether a stroke is a closed loop", () => {
  it("counts a stroke whose ends come back within reach as closed", () => {
    expect(closedOutline(ring(0, 0, 300, 100))).toBeDefined();
    expect(closedOutline(ring(0, 0, 300, 100, 0.5))?.length).toBeGreaterThan(2);
  });
  it("does not count an open scribble or an arc", () => {
    expect(closedOutline(ring(0, 0, 300, 100, Math.PI))).toBeUndefined();
    expect(closedOutline([{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 800, y: 10 }])).toBeUndefined();
  });
  it("trusts a stroke the canvas already closed", () => {
    expect(closedOutline(ring(0, 0, 300, 100, Math.PI), true)).toBeDefined();
  });
});

describe("a loop makes a group", () => {
  it("without a loop, the row is one pile of five", () => {
    expect(clusters(row()).map((c) => c.ids)).toEqual([["a", "b", "c", "d", "e"]]);
  });
  it("a loop round three of the five makes them a group with the loop, not chained to the two outside", () => {
    const got = clusters([...row(), round3()]);
    const circled = got.find((c) => c.loop === "loop");
    expect(circled?.ids.sort()).toEqual(["a", "b", "c", "loop"]);
    expect(circled?.count).toBe(4);
    // d sits 20 px from c, but c is circled: d and e are a pile of their own.
    expect(got.find((c) => c.ids.includes("d"))?.ids).toEqual(["d", "e"]);
    expect(got.find((c) => c.ids.includes("d"))?.loop).toBeUndefined();
  });
  it("an object belongs to the innermost loop; nested loops give nested groups", () => {
    const inner = loop("inner", ring(210, 50, 230, 80));
    const outer = loop("outer", ring(320, 50, 380, 150));
    const got = clusters([...row(), inner, outer]);
    expect(got.find((c) => c.loop === "inner")?.ids.sort()).toEqual(["a", "b", "inner"]);
    expect(got.find((c) => c.loop === "outer")?.ids.sort()).toEqual(["c", "inner", "outer"]);
    expect(got.find((c) => c.ids.includes("d"))?.ids).toEqual(["d", "e"]);
  });
  it("a loop round one card stays a mark, as circling has always been: nothing is regrouped", () => {
    const one = loop("one", ring(100, 50, 130, 70));
    expect(clusters([...row(), one]).map((c) => c.ids.sort())).toEqual([["a", "b", "c", "d", "e", "one"]]);
  });
  it("an open scribble changes nothing", () => {
    const pts = ring(320, 50, 340, 110, Math.PI);
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const scribble: Placed = { id: "s", x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), loop: closedOutline(pts) };
    expect(scribble.loop).toBeUndefined();
    expect(clusters([...row(), scribble]).map((c) => c.ids.sort())).toEqual([["a", "b", "c", "d", "e", "s"]]);
  });
  it("a card is in a loop by its middle: one the loop only clips stays outside", () => {
    // The loop reaches over d's left edge (d's middle is at x 760) but not its middle.
    const got = clusters([...row(), loop("loop", ring(360, 50, 360, 110))]);
    expect(got.find((c) => c.loop === "loop")?.ids.sort()).toEqual(["a", "b", "c", "loop"]);
  });
  it("stays fast with loops on a large level", () => {
    const many = Array.from({ length: 10_000 }, (_, i) => box(`s${i}`, (i % 100) * 140, Math.floor(i / 100) * 110, 120, 90));
    const loops = Array.from({ length: 20 }, (_, i) => loop(`l${i}`, ring(700 * i + 300, 300, 260, 200)));
    const t = performance.now();
    const got = clusters([...many, ...loops], 60, Infinity, Infinity);
    expect(performance.now() - t).toBeLessThan(1500);
    expect(got.filter((c) => c.loop).length).toBe(20);
  });
});

describe("an ask in a loop", () => {
  it("an ask on a circled card is given only the circled ones, not the loop's stroke", () => {
    const got = clusterAround([...row(), round3()], "b");
    expect(got.members.map((m) => m.id).sort()).toEqual(["a", "c"]);
  });
  it("a question written on empty space inside the loop is about what it circles", () => {
    // Three cards spread round a wide loop, the question in the middle, far from each.
    const cards = [box("p", 0, 0), box("q", 700, 0), box("r", 350, 500)];
    const wide = loop("wide", ring(450, 300, 600, 420));
    const ask = box("ask", 350, 250, 200, 60);
    const got = clusterAround([...cards, wide, ask], "ask");
    expect(got.members.map((m) => m.id).sort()).toEqual(["p", "q", "r"]);
  });
});

describe("the overview (O) draws a loop's group as its own box", () => {
  const item = (p: Placed, text: string): OverviewItem => ({ ...p, text, thought: Boolean(text), settled: false });
  it("labels it as any group, by its first words", () => {
    const words = ["Cost", "Speed", "Risk", "Team", "Users"];
    const items = [...row().map((p, i) => item(p, words[i])), item(round3(), "")];
    const { groups } = boardGroups(items);
    expect(groups.map((g) => g.label).sort()).toEqual(["Cost", "Team"]);
    const circled = groups.find((g) => g.label === "Cost")!;
    expect(circled.open).toBe(3);
    expect(groups.find((g) => g.label === "Team")!.open).toBe(2);
  });
});

// Item 155 (b): an ask says when its group is a loop the person drew, so an agent can tell that
// "these" means what is circled and not only what lies near.
describe("an ask's group names the loop that made it", () => {
  it("gives the loop's id with the members when the card is inside a loop", () => {
    const got = clusterAround([...row(), round3(), box("ask", 220, 108, 200, 36)], "ask");
    expect(got.loop).toBe("loop");
    expect(got.members.map((m) => m.id).sort()).toEqual(["a", "b", "c"]);
  });
  it("gives no loop for a group made by nearness alone", () => {
    const got = clusterAround([...row(), box("ask", 220, 120, 200, 60)], "ask");
    expect(got.members.length).toBeGreaterThan(0);
    expect(got.loop).toBeUndefined();
  });
});
