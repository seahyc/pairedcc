import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import type { Editor } from "tldraw";
import { overview, overviewCommand } from "../src/overview";
import { prototypesOn } from "../src/prototype-flags";

// Item 272, friction from the 50-task attempt (#332): (b) an agent read a 60-card overview to find
// one card by its words; (c) it could not tell whether its tab runs the prototype tools.
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const startHere = () => read("../AGENT_API.md").split("## Start here")[1]?.split("\n## ")[0] ?? "";

const fake = {
  getCurrentPage: () => ({ id: "page:p", name: "Board" }),
  getCurrentPageShapesSorted: () => [],
  getCurrentPageShapes: () => [],
  getPages: () => [{ id: "page:p", name: "Board" }],
  getSelectedShapeIds: () => [],
  getShapePageBounds: () => undefined,
  isShapeOrAncestorLocked: () => false,
};
const editor = new Proxy(fake, { get: (t, k) => (k in t ? (t as Record<string | symbol, unknown>)[k] : () => { throw new Error(`fake editor lacks ${String(k)}`); }) }) as unknown as Editor;

describe("the tab says which prototypes it runs (item 272 c)", () => {
  it("lists the known prototypes in this tab's address, once each, and nothing else", () => {
    expect(prototypesOn("")).toEqual([]);
    expect(prototypesOn("?prototype=data&prototype=learning&prototype=data&prototype=bogus&x=1")).toEqual(["data", "learning"]);
  });
  it("canvas_overview reports them, in JSON and in markdown", () => {
    expect(overview(editor, {}, "?prototype=data").prototypes).toEqual(["data"]);
    expect(overview(editor, {}, "").prototypes).toEqual([]);
    expect(overviewCommand(editor, { format: "markdown" }, "?prototype=converge")).toMatchObject({ prototypes: ["converge"] });
  });
  it("AGENT_API documents the field where it describes prototype tools", () => {
    const api = read("../AGENT_API.md");
    expect(api).toMatch(/`prototypes`[^\n]*canvas_overview|canvas_overview[^\n]*`prototypes`/);
  });
});

describe("Start here says how to find a card by its words (item 272 b)", () => {
  it("names canvas_read with text for finding a card by its words", () => {
    expect(startHere()).toMatch(/by its words[^\n]*canvas_read[^\n]*`text`|canvas_read[^\n]*`text`[^\n]*by its words/);
  });
  it("stays under 3,000 bytes", () => {
    expect(Buffer.byteLength(startHere())).toBeLessThan(3000);
  });
});
