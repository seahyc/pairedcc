import { describe, expect, it } from "vitest";
import { STATUS_FULL, STATUS_SIDE_GAP, statusSpot, statusWidth } from "../src/ask-rules";

// Item 172: a state line that says what to do next (failed, nobody listening) is never cut short,
// so with a card close under its question it goes beside the question instead of over that card.
describe("where a state line that is never cut short goes (item 172)", () => {
  const q = { x: 400, y: 0, w: 300, h: 72 };
  const width = statusWidth(q.w);
  it("under the question when there is room for every line", () => {
    expect(statusSpot(q, [], width)).toEqual({ side: "under", x: 400, y: 72 });
    expect(statusSpot(q, [{ x: 400, y: 72 + STATUS_FULL + 4, w: 160, h: 100 }], width).side).toBe("under");
  });
  it("beside the question when a card sits close under it and the side is clear", () => {
    const b = { x: 400, y: 96, w: 160, h: 140 };
    const a = { x: 0, y: 0, w: 300, h: 160 };
    expect(statusSpot(q, [a, b], width)).toEqual({ side: "beside", x: 700 + STATUS_SIDE_GAP, y: 0 });
  });
  it("still under when the side is taken too (nothing better to do)", () => {
    const b = { x: 400, y: 96, w: 160, h: 140 };
    const right = { x: 760, y: 10, w: 200, h: 80 };
    expect(statusSpot(q, [b, right], width).side).toBe("under");
  });
  it("a card well clear of the side box does not count", () => {
    const b = { x: 400, y: 96, w: 160, h: 140 };
    const far = { x: 700 + STATUS_SIDE_GAP + width + 20, y: 0, w: 200, h: 80 };
    const lower = { x: 760, y: STATUS_FULL + 10, w: 200, h: 80 };
    expect(statusSpot(q, [b, far, lower], width).side).toBe("beside");
  });
  it("not beside when that would be off screen (a phone): under, as before", () => {
    const b = { x: 400, y: 96, w: 160, h: 140 };
    expect(statusSpot(q, [b], width, { x: 380, y: -50, w: 390, h: 800 }).side).toBe("under");
    expect(statusSpot(q, [b], width, { x: 0, y: -50, w: 1440, h: 900 }).side).toBe("beside");
  });
});
