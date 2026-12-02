import { describe, it, expect } from "vitest";
import { fullLineSpot, ownAnswersInWay, statusRoom, statusSpot, statusWidth, STATUS_FULL, STATUS_ROOM } from "../src/ask-rules";

// Item 252: a question asked again (reworded or retried) still has its earlier answer close under
// it, and a state line that is never cut short ("No agent is listening…", a failure) was drawn
// over that answer's words, because the question's own answers were never in the line's way.
describe("a re-asked question's state line and its earlier answer", () => {
  const q = { x: 598, y: 465, w: 300, h: 105 };
  const earlier = { x: 598, y: q.y + q.h + 47, w: 340, h: 58 };
  const view = { x: 0, y: 0, w: 1440, h: 900 };

  it("an answered question's own answers leave room for its line by placement, so they are not in its way", () => {
    expect(ownAnswersInWay("answered")).toBe(false);
  });
  it("while it is asked again (waiting, working or failed), its earlier answers are in the way like any card", () => {
    expect(ownAnswersInWay("waiting")).toBe(true);
    expect(ownAnswersInWay("working")).toBe(true);
    expect(ownAnswersInWay("failed")).toBe(true);
  });
  it("so the whole line goes beside the question when that side is clear", () => {
    const others = ownAnswersInWay("waiting") ? [earlier] : [];
    // Room for one line (so a waiting line is not cut), but not for a whole "No agent is listening" line.
    expect(statusRoom(q, others, statusWidth(q.w))).toBeGreaterThanOrEqual(STATUS_ROOM);
    expect(statusRoom(q, others, statusWidth(q.w))).toBeLessThan(STATUS_FULL);
    expect(statusSpot(q, others, statusWidth(q.w), view)).toMatchObject({ side: "beside", y: q.y });
  });
  it("a whole line looks for room whenever there is less than it needs, not only when one line is tight", () => {
    expect(fullLineSpot(q, [earlier], statusWidth(q.w), view)).toMatchObject({ side: "beside" });
    expect(fullLineSpot(q, [], statusWidth(q.w), view)).toBeUndefined();
  });
  it("a first ask, with no earlier answer, keeps its line under the question as before", () => {
    expect(statusRoom(q, [], statusWidth(q.w))).toBeGreaterThanOrEqual(STATUS_FULL);
    expect(statusSpot(q, [], statusWidth(q.w), view).side).toBe("under");
  });
});
