import { describe, expect, it } from "vitest";
import { keyboardAnchor, keyboardCardSpot, KEY_CARD_BELOW } from "../src/keyboard-nav";

// Item 280: at 1024 x 768 the third card written with N then Enter went to the top of the view,
// above the two thoughts it follows, because the spot under the second thought, though clear, was
// not wholly inside the visible board (the zoom bar's room). The caller brings a card into view.
const view = { x: 80, y: 60, w: 920, h: 574 }; // the visible board at 1024 x 768, as measured in the walk
const first = { x: 390, y: 311, w: 300, h: 139 };
const second = { x: 390, y: 474, w: 300, h: 106 };
const size = { w: 300, h: 72 };

describe("N then Enter in a short window continues down the column (item 280)", () => {
  it("goes under the last thought when that spot is clear and starts in view", () => {
    const spot = keyboardCardSpot(view, [first, second], size, keyboardAnchor(second, view), KEY_CARD_BELOW);
    expect(spot).toEqual({ x: 390, y: second.y + second.h + 24 });
  });
  it("never under it when something is there; then a clear spot in view, as before", () => {
    const below = { x: 390, y: 620, w: 300, h: 60 };
    const spot = keyboardCardSpot(view, [first, second, below], size, keyboardAnchor(second, view), KEY_CARD_BELOW);
    const hits = [first, second, below].some((o) => spot.x < o.x + o.w && spot.x + 300 > o.x && spot.y < o.y + o.h && spot.y + 72 > o.y);
    expect(hits).toBe(false);
    expect(spot.y).not.toBe(second.y + second.h + 24);
  });
  it("not under a card whose bottom is at the view's bottom (the spot would start out of view)", () => {
    const low = { x: 390, y: 560, w: 300, h: 110 };
    const spot = keyboardCardSpot(view, [low], size, keyboardAnchor(low, view), KEY_CARD_BELOW);
    expect(spot.y + 72).toBeLessThanOrEqual(view.y + view.h);
  });
});
