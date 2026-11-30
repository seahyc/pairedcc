import { describe, expect, it } from "vitest";
import { panToShow } from "../src/suggest";

// Item 194: the card a suggestion makes beside a record is brought into view, panning just
// enough and keeping the zoom.
const view = { x: 0, y: 0, w: 1440, h: 900 };

describe("panToShow", () => {
  it("pans left just enough to show a card past the right edge, with a margin", () => {
    expect(panToShow({ x: 1300, y: 200, w: 280, h: 72 }, view, 16)).toEqual({ dx: 1300 + 280 + 16 - 1440, dy: 0 });
  });
  it("does nothing for a card already in view", () => {
    expect(panToShow({ x: 100, y: 100, w: 280, h: 72 }, view, 16)).toEqual({ dx: 0, dy: 0 });
  });
  it("shows the card's top-left first when it is bigger than the view", () => {
    expect(panToShow({ x: 2000, y: -500, w: 3000, h: 2000 }, view, 16)).toEqual({ dx: 2000 - 16, dy: -500 - 16 });
  });
  it("pans up or down too", () => {
    expect(panToShow({ x: 100, y: 950, w: 280, h: 72 }, view, 16)).toEqual({ dx: 0, dy: 950 + 72 + 16 - 900 });
  });
});
