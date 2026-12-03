import { describe, expect, it } from "vitest";
import { closeRowGaps, OPTION_GAP } from "../src/ask-rules";

// Item 301: an answer's options stacked in rows sit the option gap under the drawn row above.
describe("closeRowGaps", () => {
  it("pulls a row up to the option gap under the row above once that row is drawn shorter than estimated", () => {
    // A was placed as three lines (105) but drawn as two (82): B was put at 651 + 105 + 20.
    const cards = [{ y: 651, h: 82 }, { y: 776, h: 82 }, { y: 878, h: 82 }];
    expect(closeRowGaps(cards)).toEqual([0, -23, -23]);
  });
  it("moves a whole row of side-by-side cards together, measured from its tallest card", () => {
    const cards = [{ y: 0, h: 100 }, { y: 0, h: 82 }, { y: 150, h: 82 }, { y: 150, h: 60 }];
    expect(closeRowGaps(cards)).toEqual([0, 0, -30, -30]);
  });
  it("leaves evenly spaced rows and a single row alone", () => {
    expect(closeRowGaps([{ y: 0, h: 82 }, { y: 82 + OPTION_GAP, h: 82 }])).toEqual([0, 0]);
    expect(closeRowGaps([{ y: 10, h: 82 }, { y: 10, h: 104 }, { y: 10, h: 82 }])).toEqual([0, 0, 0]);
  });
  it("never moves a row down, even when the row above was drawn taller than its gap allows", () => {
    expect(closeRowGaps([{ y: 0, h: 120 }, { y: 110, h: 82 }])).toEqual([0, 0]);
  });
  it("ignores gaps under half a unit", () => {
    expect(closeRowGaps([{ y: 0, h: 82 }, { y: 102.4, h: 82 }])).toEqual([0, 0]);
  });
});
