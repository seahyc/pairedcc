import { describe, it, expect } from "vitest";
import { fullLineSpot, statusSpot, statusWidth, STATUS_FULL, STATUS_SIDE_GAP } from "../src/ask-rules";

// Item 265: on a phone a re-asked question's earlier answer sits close under it and there is no
// room beside it, so a line that is never cut short ("No agent is listening…", a failure with
// Retry) stayed under the question and ran over the earlier answer's words. It now goes above the
// question when that is clear and on screen; with nowhere clear it stays under, as before.
describe("a whole state line on a phone, with an earlier answer close under the question", () => {
  // Page units from a 390 x 664 phone at 74%: the question, its earlier answer 47 under it.
  const q = { x: 120, y: 360, w: 300, h: 105 };
  const earlier = { x: 120, y: q.y + q.h + 47, w: 340, h: 58 };
  const view = { x: 0, y: 70, w: 527, h: 830 };
  const width = statusWidth(q.w);

  it("goes above the question, its bottom a gap over the question's top", () => {
    expect(statusSpot(q, [earlier], width, view)).toEqual({ side: "above", x: q.x, y: q.y - STATUS_SIDE_GAP });
    expect(fullLineSpot(q, [earlier], width, view)).toMatchObject({ side: "above" });
  });
  it("not above when a card sits close over the question: under, as before", () => {
    const over = { x: 140, y: q.y - 60, w: 200, h: 40 };
    expect(statusSpot(q, [earlier, over], width, view).side).toBe("under");
  });
  it("a card above but well clear of the line's room does not count", () => {
    const high = { x: 140, y: q.y - STATUS_SIDE_GAP - STATUS_FULL - 30, w: 200, h: 20 };
    expect(statusSpot(q, [earlier, high], width, view).side).toBe("above");
  });
  it("not above when that would be under the top of the view (the top bar): under, as before", () => {
    expect(statusSpot(q, [earlier], width, { ...view, y: q.y - 60 }).side).toBe("under");
  });
  it("beside still comes first where the side is clear and on screen", () => {
    expect(statusSpot(q, [earlier], width, { x: 0, y: 70, w: 1440, h: 900 }).side).toBe("beside");
  });
  it("without a view (not known to be on screen), never above", () => {
    expect(statusSpot(q, [earlier, { x: q.x + q.w + 20, y: q.y, w: 200, h: 80 }], width).side).toBe("under");
  });
});

describe("the view a whole state line may use keeps clear of the top bar", () => {
  it("trims the top bar's height, in page units at the board's zoom", async () => {
    const { statusView, STATUS_TOP_CLEAR } = await import("../src/ask-rules");
    expect(statusView({ x: 0, y: 0, w: 527, h: 900 }, 0.74)).toEqual({ x: 0, y: STATUS_TOP_CLEAR / 0.74, w: 527, h: 900 - STATUS_TOP_CLEAR / 0.74 });
    expect(statusView({ x: 10, y: 20, w: 1440, h: 900 }, 1).y).toBe(20 + STATUS_TOP_CLEAR);
  });
});
