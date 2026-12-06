// Item 169: a loop the person draws round a card never hides it.
import { describe, expect, it } from "vitest";
import { unfilledPen } from "../src/loops";

describe("a pen stroke the person draws", () => {
  it("is never filled, so a closed loop does not cover what it circles", () => {
    const loop = { type: "draw", props: { fill: "solid", isClosed: true, color: "red" } };
    expect(unfilledPen(loop, "draw")).toEqual({ type: "draw", props: { fill: "none", isClosed: true, color: "red" } });
  });
  it("leaves an unfilled stroke and every other kind of shape as it is", () => {
    const open = { type: "draw", props: { fill: "none", isClosed: false } };
    expect(unfilledPen(open, "draw")).toBe(open);
    const rect = { type: "geo", props: { fill: "solid", geo: "rectangle" } };
    expect(unfilledPen(rect, "draw")).toBe(rect);
  });
});
