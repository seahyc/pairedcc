import { describe, expect, it } from "vitest";
import { outlinesShown } from "../src/fold";

// Item 208: what an ask was given is outlined where the person can see it. An object folded away
// is outlined by its thread's folded line instead, once however many of its cards were given.
const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });
const line = { id: "ask-1", box: box(0, 0, 342, 40) };

describe("outlines of what an ask was given", () => {
  it("an object in view keeps its own outline", () => {
    expect(outlinesShown([{ id: "card", box: box(400, 0, 300, 80) }])).toEqual([{ id: "card", x: 400, y: 0, w: 300, h: 80 }]);
  });
  it("a folded-away card is outlined by its thread's folded line", () => {
    expect(outlinesShown([{ id: "b", box: box(270, 120, 250, 105), line }])).toEqual([{ id: "ask-1", x: 0, y: 0, w: 342, h: 40 }]);
  });
  it("several cards of one folded thread make one outline, in the order first given", () => {
    const out = outlinesShown([
      { id: "next", box: box(400, 8, 300, 106) },
      { id: "b", box: box(270, 120, 250, 105), line },
      { id: "c", box: box(540, 120, 250, 105), line },
      { id: "ask-1", box: box(0, 0, 300, 73), line },
    ]);
    expect(out.map((o) => o.id)).toEqual(["next", "ask-1"]);
  });
  it("two folded threads give two lines", () => {
    const other = { id: "ask-2", box: box(0, 300, 320, 40) };
    expect(outlinesShown([{ id: "b", box: box(0, 0, 1, 1), line }, { id: "x", box: box(0, 0, 1, 1), line: other }]).map((o) => o.id)).toEqual(["ask-1", "ask-2"]);
  });
  it("an object given twice (context and pinned) is outlined once", () => {
    expect(outlinesShown([{ id: "card", box: box(0, 0, 10, 10) }, { id: "card", box: box(0, 0, 10, 10) }])).toHaveLength(1);
  });
});
