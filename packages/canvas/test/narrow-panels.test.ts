import { describe, expect, it } from "vitest";
import { LEFT_OVER_BOARD, RIGHT_OVER_BOARD, panelToClose } from "../src/narrow-panels";
import { readFileSync } from "node:fs";

// Item 216: on a narrow screen a side panel shows over the board, and Escape closes it.
describe("which panel Escape closes", () => {
  it("on a phone, the panel over the board: the right one first, then the layers", () => {
    expect(panelToClose(390, { right: true, left: true })).toBe("right");
    expect(panelToClose(390, { right: false, left: true })).toBe("left");
    expect(panelToClose(390, { right: false, left: false })).toBeNull();
  });
  it("between the breakpoints, only the right panel is over the board", () => {
    expect(panelToClose(700, { right: true, left: true })).toBe("right");
    expect(panelToClose(700, { right: false, left: true })).toBeNull();
  });
  it("on a wide screen, none: the panels sit beside the board and Escape is the board's", () => {
    expect(panelToClose(1440, { right: true, left: true })).toBeNull();
  });
});

describe("the style sheet shows an open panel over the board below the same widths", () => {
  const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
  it("has a rule that shows an open right panel at or below RIGHT_OVER_BOARD", () => {
    expect(css).toMatch(new RegExp(`@media \\(max-width: ${RIGHT_OVER_BOARD}px\\) \\{[^}]*\\.editor-chrome:not\\(\\.right-closed\\) \\.right-panel \\{[^}]*display: flex`));
  });
  it("has a rule that shows an open left panel at or below LEFT_OVER_BOARD", () => {
    expect(css).toMatch(new RegExp(`@media \\(max-width: ${LEFT_OVER_BOARD}px\\) \\{[^}]*\\.editor-chrome:not\\(\\.left-closed\\) \\.left-panel \\{[^}]*display: flex`));
  });
});
