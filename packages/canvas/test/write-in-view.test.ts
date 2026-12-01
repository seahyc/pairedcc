import { describe, expect, it } from "vitest";
import { writingOutOfView } from "../src/write-in-view";

// Item 202: the card being written is kept in view as it starts and grows. Screen pixels.
const room = { left: 72, top: 44, right: 1440, bottom: 900 };

describe("writingOutOfView", () => {
  it("is false for a card in open space", () => {
    expect(writingOutOfView({ x: 736, y: 612, maxX: 1036, maxY: 685 }, room)).toBe(false);
  });
  it("is true for a card started near the right edge (double-click at x 1380)", () => {
    expect(writingOutOfView({ x: 1356, y: 472, maxX: 1656, maxY: 545 }, room)).toBe(true);
  });
  it("is true on a phone when a card runs past the window's right edge", () => {
    expect(writingOutOfView({ x: 276, y: 222, maxX: 576, maxY: 295 }, { left: 72, top: 44, right: 390, bottom: 844 })).toBe(true);
  });
  it("is true when the card grows near the bottom, into the room the zoom bar takes", () => {
    expect(writingOutOfView({ x: 600, y: 760, maxX: 900, maxY: 860 }, room)).toBe(true);
  });
  it("is true for a card started under the tool strip or the top bar", () => {
    expect(writingOutOfView({ x: 40, y: 300, maxX: 340, maxY: 373 }, room)).toBe(true);
    expect(writingOutOfView({ x: 600, y: 20, maxX: 900, maxY: 93 }, room)).toBe(true);
  });
  it("leaves a card that just touches the edges alone", () => {
    expect(writingOutOfView({ x: 72, y: 44, maxX: 1440, maxY: 840 }, room)).toBe(false);
  });
});
