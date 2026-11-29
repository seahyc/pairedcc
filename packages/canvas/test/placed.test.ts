import { describe, expect, it } from "vitest";
import { placedWords, coveredBy } from "../src/placed";

// Item 163 (a), (b): what an agent's change says about where its object went.
const box = (x: number, y: number, w = 200, h = 100) => ({ x, y, w, h });

describe("where a note or an object without x/y went, in words", () => {
  it("says the side of the object it is about", () => {
    expect(placedWords(box(0, -160), box(0, 0))).toBe("above");
    expect(placedWords(box(260, 0), box(0, 0))).toBe("right of");
    expect(placedWords(box(0, 160), box(0, 0))).toBe("under");
  });
  it("names the person's selection when there is one, else their view", () => {
    expect(placedWords(box(260, 0), box(0, 0), "the person's selection")).toBe("right of the person's selection");
    expect(placedWords(box(260, 0), undefined, "the person's selection")).toBe("in the person's view");
  });
});

describe("what an arrangement now covers", () => {
  it("lists the objects the arranged ones overlap, and nothing when clear", () => {
    const moved = [box(0, 0), box(240, 0)];
    const others = [{ id: "a", ...box(300, 50) }, { id: "b", ...box(0, 400) }];
    expect(coveredBy(moved, others)).toEqual(["a"]);
    expect(coveredBy([box(0, 0)], others)).toEqual([]);
  });
});
