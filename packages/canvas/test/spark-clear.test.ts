import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { cardType } from "../src/card-shape";

// Item 263: the ✦ on an agent's card sat inside the card's text box, so a first line that fills
// the card ran under it. It must sit in the corner the padding leaves, for every padded tone.
describe("the agent's mark sits in the card's corner, clear of its text", () => {
  const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
  // The last plain `.scratch-spark` rule is the one in force (a later rule wins).
  const rules = [...css.matchAll(/\n\.scratch-spark \{([^}]*)\}/g)].map((m) => m[1]);
  const rule = rules.at(-1) ?? "";
  const px = (prop: string) => Number(new RegExp(`(?:^|;|\\n)\\s*${prop}:\\s*(\\d+(?:\\.\\d+)?)px`).exec(rule)?.[1] ?? NaN);
  const padded = Object.values(cardType).map((t) => t.pad).filter((pad) => pad > 0);
  const room = Math.min(...padded);

  it("has one rule to read, with a line height of 1 so its box is its font size", () => {
    expect(rule).toMatch(/line-height:\s*1\s*;/);
  });
  it("ends above the text: top plus its size is within the smallest padding", () => {
    expect(px("top") + px("font-size")).toBeLessThanOrEqual(room);
  });
  it("ends right of the text: right plus its size is within the smallest padding", () => {
    expect(px("right") + px("font-size")).toBeLessThanOrEqual(room);
  });
});
