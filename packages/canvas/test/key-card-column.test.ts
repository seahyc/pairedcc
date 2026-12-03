import { describe, expect, it } from "vitest";
import { keyboardAnchor, keyboardCardSpot, KEY_CARD_BELOW } from "../src/keyboard-nav";

// Item 288: at 1024 x 768 five questions written in turn with N then Enter, each answered with two
// options, stepped 80 px left each time (x 320, 240, 160, 80): under the question's own column the
// card must also clear option B, a few pixels lower, and two steps left scored just under four
// steps down. The layout is the walk's, in page units at 100%.
const view = { x: 80, y: 60, w: 920, h: 640 };
const question = { x: 160, y: 82, w: 300, h: 106 };
const optionA = { x: 160, y: 234, w: 250, h: 59 };
const optionB = { x: 430, y: 234, w: 250, h: 82 };
const earlier = [{ x: 240, y: -135, w: 300, h: 73 }, { x: 240, y: -16, w: 250, h: 59 }, { x: 510, y: -16, w: 250, h: 82 }];
const size = { w: 300, h: 72 };

describe("N then Enter after an answered question keeps its column (item 288)", () => {
  it("goes under the answers in the question's column, not a step left", () => {
    const spot = keyboardCardSpot(view, [question, optionA, optionB, ...earlier], size, keyboardAnchor(question, view), KEY_CARD_BELOW);
    expect(spot.x).toBe(question.x);
    expect(spot.y).toBeGreaterThanOrEqual(optionB.y + optionB.h + 24);
  });
  it("in a short window, the column spot that starts in view, not two steps left (the browser's layout)", () => {
    const short = { x: 80, y: 243, w: 920, h: 574 };
    const board = [[282, 192, 460, 40], [282, 235, 460, 21], [282, 287, 400, 128], [390, 471, 300, 106], [390, 623, 250, 59], [660, 623, 250, 82]].map(([x, y, w, h]) => ({ x, y, w, h }));
    const spot = keyboardCardSpot(short, board, size, keyboardAnchor(board[3], short), KEY_CARD_BELOW);
    expect(spot.x).toBe(390);
    expect(spot.y).toBeGreaterThanOrEqual(623 + 82 + 24);
    expect(spot.y).toBeLessThan(short.y + short.h);
  });
  it("still steps aside when the column is blocked far down", () => {
    const wall = { x: 100, y: 212, w: 420, h: 600 };
    const spot = keyboardCardSpot(view, [question, wall], size, keyboardAnchor(question, view), KEY_CARD_BELOW);
    expect(spot.x).not.toBe(question.x);
  });
});
