import { describe, expect, it } from "vitest";
import { placeBar } from "../src/ask-rules";

// Item 290: on a 390 x 664 phone the person taps Write, taps low on the board and types; the
// "Ask now" button went under the card at y 600 to 644, behind the zoom bar (608 to 648), because a
// place counted as inside the window whenever it ended above the window's bottom.
const zoomBar = { x: 92, y: 608, maxX: 282, maxY: 648 };
const undoBar = { x: 14, y: 608, maxX: 84, maxY: 648 };
const strip = { x: 14, y: 64, maxX: 72, maxY: 351 };
const hintCard = { x: 110, y: 274, maxX: 374, maxY: 470 };
const card = { x: 50, y: 482, right: 350, bottom: 588 };

describe("the selection bar is never placed under the bottom controls (item 290)", () => {
  it("not under the card where the zoom bar is: above it, as with no clear place", () => {
    const bar = placeBar(card, 94, 390, 44, { obstacles: [hintCard], viewHeight: 664, controls: [strip, zoomBar, undoBar], dock: false });
    expect(bar.top + 44).toBeLessThanOrEqual(608);
    expect(bar.top).toBeLessThan(card.y);
  });
  it("still under the card when that clears the bottom controls", () => {
    const high = { x: 50, y: 382, right: 350, bottom: 488 };
    const bar = placeBar(high, 94, 390, 44, { obstacles: [{ x: 110, y: 274, maxX: 374, maxY: 370 }], viewHeight: 664, controls: [strip, zoomBar, undoBar], dock: false });
    expect(bar.top).toBe(488 + 12);
  });
  it("a desktop place right of the selection is not taken where the zoom bar is", () => {
    const zoom1024 = { x: 683, y: 712, maxX: 874, maxY: 752 };
    const sel = { x: 300, y: 690, right: 600, bottom: 760 };
    const bar = placeBar(sel, 300, 1024, 44, { obstacles: [{ x: 300, y: 600, maxX: 600, maxY: 680 }], viewHeight: 768, controls: [zoom1024] });
    const meets = bar.left < zoom1024.maxX && zoom1024.x < bar.left + 300 && bar.top < zoom1024.maxY && zoom1024.y < bar.top + 44;
    expect(meets).toBe(false);
  });
});
