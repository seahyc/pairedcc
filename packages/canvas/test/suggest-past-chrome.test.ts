import { describe, expect, it } from "vitest";
import { placeSuggestions, suggestSpot, SUGGEST_AIR } from "../src/suggest";

// Item 193: on a phone, a record read at 100% is wider than the window and its left edge sits
// under the tool strip; the spot under it slides right, past the strip, still under the record.
const view = { x: 0, y: 0, w: 390, h: 844 };
const strip = { x: 15, y: 66, w: 56, h: 284 }; // the tool strip, in page units at 100%
const record = { x: 20, y: 160, w: 896, h: 140 };
const next = { x: 20, y: 380, w: 896, h: 140 };

describe("suggestions under a selection slide past the window's controls", () => {
  it("go right of the tool strip, under the selection and inside the window", () => {
    const spot = suggestSpot(record, { w: 230, h: 34 }, [next], { view, chrome: [strip] }); // one line fits the 80 px gap
    expect(spot).not.toBeNull();
    expect(spot!.x).toBeGreaterThanOrEqual(strip.x + strip.w + SUGGEST_AIR);
    expect(spot!.x + 230).toBeLessThanOrEqual(view.w);
    expect(spot!.y).toBeGreaterThan(record.y + record.h);
  });

  it("the record's suggestions show on a phone", () => {
    const placed = placeSuggestions(record, ["Is this point valid?", "Is the defence enough?"], [next], { view, chrome: [strip], room: { w: 280, h: 72 } });
    expect(placed).not.toBeNull();
  });

  it("keep the selection's left edge when nothing is in the way, as before", () => {
    expect(suggestSpot(record, { w: 230, h: 60 }, [], { view })!.x).toBe(record.x);
  });

  it("never slide out from under the selection", () => {
    const narrow = { x: 20, y: 160, w: 60, h: 140 }; // as wide as the strip's reach
    const spot = suggestSpot(narrow, { w: 230, h: 60 }, [], { view: { ...view, w: 1440 }, chrome: [strip] });
    if (spot && spot.y > narrow.y + narrow.h) expect(spot.x).toBeLessThan(narrow.x + narrow.w);
  });
});
