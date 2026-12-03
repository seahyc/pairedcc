import { describe, expect, it } from "vitest";
import { BESIDE_GAP, answerObstacles, nudgeDown, pickAnswerSpot, slideBelow } from "../src/ask-rules";

// Item 278, on the phone layout of the filing (page units): a thread folded to one line after a
// pick, and a follow-up question written with N under that line (#328), over where the fold's
// hidden question and options still are.
const foldLine = { x: 0, y: -150, w: 286, h: 40 };
const followUp = { x: 0, y: -96, w: 286, h: 106 };
const hidden = [
  { x: 0, y: -100, w: 286, h: 106 }, // the folded question
  { x: 0, y: 40, w: 250, h: 105 }, // option A (picked)
  { x: 0, y: 165, w: 250, h: 105 }, // option B
  { x: 0, y: 290, w: 250, h: 105 }, // option C
];
const thought = { x: 0, y: -400, w: 286, h: 205 };
const shapes = [
  { box: thought, foldHidden: false },
  ...hidden.map((box) => ({ box, foldHidden: true })),
];
const under = { x: followUp.x, y: followUp.y + followUp.h + 20, w: 286, h: 128 };
const beside = { ...under, x: followUp.x + followUp.w + BESIDE_GAP, y: followUp.y };

describe("what an answer keeps clear of (item 278)", () => {
  it("leaves out what a fold hid and keeps what is shown and each folded line", () => {
    expect(answerObstacles(shapes, [foldLine])).toEqual([thought, foldLine]);
  });

  it("puts the answer to a question written after a fold straight under it", () => {
    const others = answerObstacles(shapes, [foldLine]);
    const spot = nudgeDown(under, others);
    expect(spot).toEqual(under);
    expect(pickAnswerSpot(spot.y - under.y, nudgeDown(beside, others).y - beside.y)).toBe("under");
  });

  it("(the fault) with the hidden cards in the way, the answer slid past them or went beside", () => {
    const all = [thought, ...hidden, foldLine];
    const spot = nudgeDown(under, all);
    expect(spot.y - under.y).toBeGreaterThan(200);
    expect(pickAnswerSpot(spot.y - under.y, nudgeDown(beside, all).y - beside.y)).toBe("beside");
  });

  it("still keeps clear of a folded line and of a card that is shown", () => {
    const line = { x: 0, y: under.y + 40, w: 286, h: 40 };
    expect(nudgeDown(under, answerObstacles([], [line])).y).toBeGreaterThanOrEqual(line.y + line.h);
    const card = { x: 20, y: under.y + 10, w: 200, h: 80 };
    expect(nudgeDown(under, answerObstacles([{ box: card, foldHidden: false }], [])).y).toBeGreaterThanOrEqual(card.y + card.h);
  });

  it("the measured re-check steps past what is shown, not past what a fold hid", () => {
    const shown = { x: 0, y: under.y + 50, w: 286, h: 300 };
    const others = answerObstacles([{ box: shown, foldHidden: false }, ...hidden.map((box) => ({ box: { ...box, y: box.y + 200 }, foldHidden: true }))], []);
    expect(slideBelow(under, others).y).toBe(shown.y + shown.h + 14);
    expect(slideBelow(under, answerObstacles(hidden.map((box) => ({ box, foldHidden: true })), []))).toEqual(under);
  });
});
