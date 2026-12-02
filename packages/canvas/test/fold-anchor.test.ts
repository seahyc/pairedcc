import { describe, expect, it } from "vitest";
import { keyboardCardSpot, KEY_CARD_BELOW } from "../src/keyboard-nav";
import { shownBoxes, writeAnchor } from "../src/write-spot";

// Item 268: after a pick folds the thread, what the fold hid neither blocks nor anchors a card
// written from the keyboard; the folded line, drawn over the board, does both.
// The walk's board at 1440 x 900, in page units: the first board's three cards, the question
// (hidden) under them, its three answers (hidden) under it, and the folded line over the question.
const firstBoard = [
  { box: { x: 490, y: 258, w: 400, h: 40 }, hidden: false },
  { box: { x: 490, y: 301, w: 400, h: 21 }, hidden: false },
  { box: { x: 490, y: 353, w: 400, h: 128 }, hidden: false },
];
const question = { box: { x: 598, y: 537, w: 300, h: 106 }, hidden: true };
const answers = [598, 868, 1138].map((x) => ({ box: { x, y: 689, w: 250, h: 82 }, hidden: true }));
const line = { x: 598, y: 537, w: 560, h: 40 };
const view = { x: 72, y: 44, w: 1368, h: 856 };

describe("shownBoxes (item 268)", () => {
  it("leaves out what is hidden and adds each folded line", () => {
    expect(shownBoxes([...firstBoard, question, ...answers], [line])).toEqual([...firstBoard.map((s) => s.box), line]);
  });
});

describe("writeAnchor (item 268)", () => {
  it("is the last selected card while it is shown", () => {
    expect(writeAnchor({ box: firstBoard[2].box, hidden: false })).toEqual(firstBoard[2].box);
  });
  it("is the folded line standing for a card the fold hid", () => {
    expect(writeAnchor({ box: answers[1].box, hidden: true, line })).toEqual(line);
  });
  it("is nothing for a card hidden some other way (no folded line stands for it)", () => {
    expect(writeAnchor({ box: answers[1].box, hidden: true })).toBeUndefined();
  });
  it("is nothing with nothing selected before", () => {
    expect(writeAnchor(undefined)).toBeUndefined();
  });
});

describe("N then Enter after picking option B and clicking away (item 268)", () => {
  it("goes just under the folded line, clear of it, not under where B was", () => {
    const spot = keyboardCardSpot(view, shownBoxes([...firstBoard, question, ...answers], [line]), { w: 300, h: 72 }, writeAnchor({ box: answers[1].box, hidden: true, line }), KEY_CARD_BELOW);
    expect(spot.x).toBe(line.x);
    expect(spot.y).toBeGreaterThanOrEqual(line.y + line.h);
    expect(spot.y).toBeLessThanOrEqual(line.y + line.h + 40);
  });
});
