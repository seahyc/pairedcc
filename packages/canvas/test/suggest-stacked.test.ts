import { describe, expect, it } from "vitest";
import { placeSuggestions, suggestSize } from "../src/suggest";

// Item 185: a record in the middle of a stack of pasted records has a gap under it too small for
// the suggestions and the card one becomes. The suggestions still go there when they fit alone,
// and the card a click makes goes to a clear spot of its own (`cardHere: false`).
const room = { w: 280, h: 72 };
const view = { x: 0, y: 0, w: 1440, h: 900 };
const record = { x: 272, y: 280, w: 896, h: 140 };
const next = { x: 272, y: 500, w: 896, h: 140 }; // 80 px below
const fr = ["Ce point est-il valable ?", "La défense suffit-elle ?"];

describe("suggestions under a stacked record", () => {
  it("fit in the gap without room for the card, which then goes elsewhere", () => {
    const placed = placeSuggestions(record, fr, [next], { view, room });
    expect(placed).not.toBeNull();
    expect(placed!.cardHere).toBe(false);
    // Never on top of the next record, with air kept.
    expect(placed!.y + placed!.h).toBeLessThanOrEqual(next.y - 10);
    expect(placed!.y).toBeGreaterThanOrEqual(record.y + record.h);
  });

  it("keep both suggestions and the card's room where there is space, as before", () => {
    const placed = placeSuggestions(record, fr, [], { view, room });
    expect(placed).toMatchObject({ texts: fr, cardHere: true, x: record.x });
  });

  it("show nothing when not even one fits", () => {
    expect(placeSuggestions(record, fr, [{ ...next, y: record.y + record.h + 20 }], { view, room })).toBeNull();
  });

  it("report the size of what is shown", () => {
    const placed = placeSuggestions(record, fr, [], { view, room })!;
    expect({ w: placed.w, h: placed.h }).toEqual(suggestSize(placed.texts));
  });
});
