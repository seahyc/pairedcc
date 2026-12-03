import { describe, it, expect } from "vitest";
import { STATUS_LINE_H, STATUS_ROOM, statusLinesFit, statusRoom, statusWidth } from "../src/ask-rules";

// Item 284: an answered question's own answers are placed STATUS_ROOM under it, which is room for
// two lines of its state line. A line naming what the agent also read and its group wraps to three
// lines in a 300 px card, and its last line ran onto option A. The line keeps to the lines that fit.
describe("how many lines an ask's state line may take", () => {
  const q = { x: 480, y: 340, w: 300, h: 98 };
  const optionA = { x: 480, y: q.y + q.h + STATUS_ROOM, w: 250, h: 82 };

  it("with its answers placed under it, two lines, and two lines end above option A", () => {
    const room = statusRoom(q, [optionA], statusWidth(q.w));
    expect(room).toBe(STATUS_ROOM);
    expect(statusLinesFit(room)).toBe(2);
    // The line starts 6 px under the question.
    expect(6 + 2 * STATUS_LINE_H).toBeLessThanOrEqual(room);
    expect(6 + 3 * STATUS_LINE_H).toBeGreaterThan(room);
  });
  it("with nothing under the question, no limit", () => {
    expect(statusLinesFit(statusRoom(q, [], statusWidth(q.w)))).toBeUndefined();
  });
  it("with more room, more lines, each wholly above what is under it", () => {
    for (const room of [40, 46, 60, 75, 120]) {
      const lines = statusLinesFit(room)!;
      expect(6 + lines * STATUS_LINE_H).toBeLessThanOrEqual(room);
      expect(6 + (lines + 1) * STATUS_LINE_H).toBeGreaterThan(room);
    }
  });
  it("never fewer than one line, however little room", () => {
    expect(statusLinesFit(0)).toBe(1);
    expect(statusLinesFit(12)).toBe(1);
  });
});
