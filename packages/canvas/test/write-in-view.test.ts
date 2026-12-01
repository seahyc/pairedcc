import { describe, expect, it } from "vitest";
import { writingOutOfView, writingPan } from "../src/write-in-view";

// Item 202: the card being written is kept in view as it starts and grows. Screen pixels.
const room = { left: 0, top: 44, right: 1440, bottom: 900 };

describe("writingOutOfView", () => {
  it("is false for a card in open space", () => {
    expect(writingOutOfView({ x: 736, y: 612, maxX: 1036, maxY: 685 }, room)).toBe(false);
  });
  it("is true for a card started near the right edge (double-click at x 1380)", () => {
    expect(writingOutOfView({ x: 1356, y: 472, maxX: 1656, maxY: 545 }, room)).toBe(true);
  });
  it("is true on a phone when a card runs past the window's right edge", () => {
    expect(writingOutOfView({ x: 276, y: 222, maxX: 576, maxY: 295 }, { left: 0, top: 44, right: 390, bottom: 844 })).toBe(true);
  });
  it("is true when the card grows near the bottom, into the room the zoom bar takes", () => {
    expect(writingOutOfView({ x: 600, y: 760, maxX: 900, maxY: 860 }, room)).toBe(true);
  });
  it("is true for a card past the window's left edge or under the top bar", () => {
    expect(writingOutOfView({ x: -40, y: 300, maxX: 260, maxY: 373 }, room)).toBe(true);
    expect(writingOutOfView({ x: 600, y: 20, maxX: 900, maxY: 93 }, room)).toBe(true);
  });
  it("leaves a card whose edge is under the tool strip alone (a phone's card beside the strip)", () => {
    expect(writingOutOfView({ x: 50, y: 224, maxX: 350, maxY: 330 }, { left: 0, top: 44, right: 390, bottom: 844 })).toBe(false);
  });
  it("leaves a card that just touches the edges alone", () => {
    expect(writingOutOfView({ x: 0, y: 44, maxX: 1440, maxY: 840 }, room)).toBe(false);
  });
});

describe("writingPan", () => {
  const room = { left: 0, top: 44, right: 1440, bottom: 900 };
  it("brings a card past the right edge in, just enough, with a margin", () => {
    expect(writingPan({ x: 1356, y: 472, maxX: 1656, maxY: 545 }, room)).toEqual({ dx: 1656 + 16 - 1440, dy: 0 });
  });
  it("brings a card growing into the zoom bar's room up", () => {
    expect(writingPan({ x: 600, y: 700, maxX: 900, maxY: 860 }, room)).toEqual({ dx: 0, dy: 860 + 16 - (900 - 60) });
  });
  it("never pans along an axis the card cannot fit on: a long card being edited keeps the view where the person is", () => {
    expect(writingPan({ x: 400, y: -600, maxX: 700, maxY: 700 }, room)).toEqual({ dx: 0, dy: 0 });
    expect(writingPan({ x: -200, y: 300, maxX: 1600, maxY: 400 }, room)).toEqual({ dx: 0, dy: 0 });
  });
  it("is zero for a card in view", () => {
    expect(writingPan({ x: 736, y: 612, maxX: 1036, maxY: 685 }, room)).toEqual({ dx: 0, dy: 0 });
  });
});
