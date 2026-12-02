import { describe, expect, it } from "vitest";
import { clusters, closedOutline, HEAD_REACH, type Placed } from "../src/clusters";
import { clusterAround } from "../src/arrangement";
import { boardGroups, type OverviewItem } from "../src/board-overview";

// Item 256: a heading written over a group names it (principles row 3, "a region still cannot be
// named without drawing a loop or a frame"). A short card of the person's (`names`, as for a word
// on a loop's line) written just above a pile, nearer to it than to anything else, joins the pile
// and names it, even when it sits further above than the 60 px that chains a pile.

const box = (id: string, x: number, y: number, w = 200, h = 100, extra: Partial<Placed> = {}): Placed => ({ id, x, y, w, h, ...extra });
const heading = (id: string, x: number, y: number, names = true) => box(id, x, y, 160, 40, names ? { names: true } : {});
// Three cards in a row at y 0..100, 20 px apart: x 0..640.
const row = (y = 0, prefix = "") => ["a", "b", "c"].map((id, i) => box(prefix + id, i * 220, y));
const groupOf = (got: ReturnType<typeof clusters>, id: string) => got.find((c) => c.ids.includes(id));

describe("a heading over a group names it", () => {
  it("a heading 90 px above a pile joins it and names it", () => {
    const got = clusters([...row(), heading("h", 240, -130)]);
    const g = groupOf(got, "a")!;
    expect([...g.ids].sort()).toEqual(["a", "b", "c", "h"]);
    expect(g.name).toBe("h");
    expect(g.bounds.y).toBe(-130);
  });
  it("a heading within the chaining gap names the pile too", () => {
    const got = clusters([...row(), heading("h", 240, -70)]);
    expect(groupOf(got, "a")!.name).toBe("h");
  });
  it("a heading reaches as far as HEAD_REACH and no further", () => {
    const at = (gap: number) => clusters([...row(), heading("h", 240, -40 - gap)]);
    expect(groupOf(at(HEAD_REACH), "a")!.name).toBe("h");
    const far = at(HEAD_REACH + 10);
    expect(groupOf(far, "a")!.name).toBeUndefined();
    expect(groupOf(far, "a")!.ids).not.toContain("h");
  });
  it("a heading between two groups names the one under it that it is nearer to, and joins only that one", () => {
    // Upper row y 0..100; heading at y 190..230 (90 below the upper row); lower row from y 310 (80 below the heading).
    const got = clusters([...row(), heading("h", 240, 190), ...row(310, "l")]);
    const lower = groupOf(got, "la")!, upper = groupOf(got, "a")!;
    expect(lower.name).toBe("h");
    expect(lower.ids).toContain("h");
    expect(upper.ids).not.toContain("h");
    expect(upper.name).toBeUndefined();
  });
  it("a heading nearer to the group above it names nothing: a heading is written over what it names", () => {
    const got = clusters([...row(), heading("h", 240, 170), ...row(320, "l")]);
    expect(groupOf(got, "la")!.name).toBeUndefined();
    expect(groupOf(got, "a")!.name).toBeUndefined();
  });
  it("a heading far from both groups names nothing and stays on its own", () => {
    const got = clusters([...row(), heading("h", 240, 300), ...row(600, "l")]);
    expect(groupOf(got, "h")).toBeUndefined();
    expect(got.every((c) => c.name === undefined)).toBe(true);
  });
  it("a heading that would chain two groups together (within 60 px of both) no longer joins the far one", () => {
    // 50 px under the upper row, 40 px over the lower row: before, it chained both into one pile.
    const got = clusters([...row(), heading("h", 240, 150), ...row(230, "l")]);
    // Something of the person's sits within the chaining gap above it, so it is not a heading:
    // the board keeps its old reading, one pile, named by nothing in particular.
    expect(got.length).toBe(1);
    expect(got[0].name).toBeUndefined();
  });
  it("a card that cannot name (a question, an ask, a long thought) names nothing", () => {
    const got = clusters([...row(), heading("q", 240, -130, false)]);
    expect(groupOf(got, "a")!.ids).not.toContain("q");
    expect(groupOf(got, "a")!.name).toBeUndefined();
  });
  it("a heading over a single card names nothing: one card is not a group", () => {
    const got = clusters([box("a", 0, 0), heading("h", 20, -130)]);
    expect(got).toEqual([]);
  });
  it("a heading off to the side of the pile, its middle beyond the pile's width, names nothing", () => {
    // The pile spans x 0..640; the heading's middle is at x 680, over nothing.
    const got = clusters([...row(), heading("h", 600, -130)]);
    expect(groupOf(got, "a")!.name).toBeUndefined();
  });
  it("in a column of short cards only the top one is a heading; the rest stay in the pile", () => {
    const col = [heading("t", 0, -100), heading("r", 0, -20), heading("f", 0, 40), box("x", 0, 100)];
    const got = clusters(col);
    expect(got.length).toBe(1);
    expect([...got[0].ids].sort()).toEqual(["f", "r", "t", "x"]);
    expect(got[0].name).toBe("t");
  });
  it("a short card inside a column, nearer the card under it than the one above, stays a member, not a heading", () => {
    const col = [box("top", 0, 0), heading("s", 0, 130), box("c", 0, 190), box("d", 0, 310)];
    const got = clusters(col);
    expect(got.length).toBe(1);
    expect(got[0].name).toBeUndefined();
  });
  it("a heading over a drawn loop's group does not name it: the loop's line is where its name goes", () => {
    const pts = [];
    for (let i = 0; i <= 48; i++) {
      const t = (i / 48) * (Math.PI * 2 - 0.15);
      pts.push({ x: 320 + Math.cos(t) * 360, y: 50 + Math.sin(t) * 110 });
    }
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const ring = { id: "loop", x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), loop: closedOutline(pts) };
    const got = clusters([...row(), ring, heading("h", 240, -170)]);
    expect(got.find((c) => c.loop === "loop")!.name).toBeUndefined();
  });
  it("of two headings over one pile the higher names it", () => {
    // Side by side, both over the pile; the left one is 10 px higher.
    const got = clusters([...row(), heading("h1", 40, -140), heading("h2", 420, -130)]);
    expect(groupOf(got, "a")!.name).toBe("h1");
  });
});

describe("the heading's name reaches O and an ask", () => {
  const item = (p: Placed, text: string): OverviewItem => ({ ...p, text, thought: true, settled: false });
  it("O labels the pile by the heading, not by its first card", () => {
    const items = [item(box("a", 0, 0), "Rent is high"), item(box("b", 220, 0), "Food"), item(box("c", 440, 0), "Travel"), item(heading("h", 240, -130), "Costs")];
    const { groups } = boardGroups(items);
    expect(groups.length).toBe(1);
    expect(groups[0].label).toBe("Costs");
  });
  it("an ask's group reports the heading as its name", () => {
    const got = clusterAround([...row(), heading("h", 240, -130)], "b");
    expect(got.name).toBe("h");
    expect(got.members.map((m) => m.id)).toContain("h");
  });
});
