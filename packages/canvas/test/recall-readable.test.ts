import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

// Item 243: the recall line (#149) says its whole question. It was cut to one line with an
// ellipsis, so the person saw neither when they last checked nor what was asked.
const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
const rule = (selector: string, from = css) => new RegExp(`(^|\\n)\\s*${selector.replace(/\./g, "\\.")} \\{([^}]*)\\}`).exec(from)?.[2] ?? "";
const phone = /@media \(max-width: 760px\) \{\n  \.recall-line \{[\s\S]*?\n\}/.exec(css)?.[0] ?? "";

describe("the recall line shows its whole sentence (item 243)", () => {
  it("never cuts its text to one line with an ellipsis", () => {
    const text = rule(".recall-text");
    expect(text).not.toBe("");
    expect(text).not.toMatch(/white-space:\s*nowrap/);
    expect(text).not.toMatch(/text-overflow:\s*ellipsis/);
    expect(text).not.toMatch(/overflow:\s*hidden/);
  });
  it("is not a pill, which only suits one line", () => {
    expect(rule(".recall-line")).not.toMatch(/border-radius:\s*999px/);
  });
  it("on a phone puts the text on a row of its own, the buttons under it", () => {
    expect(rule(".recall-line", phone)).toMatch(/flex-wrap:\s*wrap/);
    expect(rule(".recall-text", phone)).toMatch(/flex:\s*1 0 100%/);
  });
});
