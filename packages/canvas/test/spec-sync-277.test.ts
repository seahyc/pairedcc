import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import type { Editor } from "tldraw";
import { HEAD_REACH } from "../src/clusters";
import { feedbackHeading } from "../src/feedback";
import { overview, overviewCommand } from "../src/overview";

// Item 277: the working spec's implemented sections list every PR merged from #323 to #334, and
// AGENT_API agrees with the code on what they changed for agents: headings name piles (#324),
// `canvas_overview` gives `prototypes` and the feedback markdown heading names only the open page
// when asked (#334).
const spec = readFileSync(new URL("../../../docs/canvas/working-spec.md", import.meta.url), "utf8");
const api = readFileSync(new URL("../AGENT_API.md", import.meta.url), "utf8");
const apiLine = (start: string) => api.split("\n").find((l) => l.startsWith(start)) ?? "";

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

describe("the working spec after #323 to #334 (item 277)", () => {
  it("names every PR from #323 to #334", () => {
    for (let n = 323; n <= 334; n++) expect(spec, `#${n}`).toContain(`#${n}`);
  });
  it("gives 51 agent-usability tasks and the latest full attempt as 50 of 50 (#332)", () => {
    const checks = spec.split("\n").find((l) => l.startsWith("- **Checks.** `pnpm eval:canvas` writes the sprint scorecard")) ?? "";
    expect(checks).toMatch(/now 51 tasks/);
    expect(checks).toMatch(/51 from #331/);
    expect(checks).toMatch(/50 of 50 with a median of 3 tool calls[^.]*#332/);
  });
  it("says a heading written over a pile names it, within the reach the code uses", () => {
    expect(spec).toMatch(new RegExp(`heading[^\\n]*names it[^\\n]*${HEAD_REACH} px[^\\n]*#324`));
  });
  it("says canvas_overview gives prototypes and the feedback heading names only the open page", () => {
    expect(spec).toMatch(/`prototypes`[^\n]*#334/);
    expect(spec).toMatch(/`allPages: false`[^\n]*open page[^\n]*#334/);
  });
});

describe("AGENT_API agrees with the code after #323 to #334 (item 277)", () => {
  it("documents headings naming piles with the code's reach", () => {
    const line = apiLine("Headings:");
    expect(line).toMatch(/names it/);
    expect(line).toContain(`at most ${HEAD_REACH} px away`);
    expect(line).toMatch(/cluster's `name`/);
  });
  it("lists `prototypes` among what canvas_overview returns, in JSON and in markdown, as the code does", () => {
    expect(Object.keys(overview(editor, {}, ""))).toContain("prototypes");
    expect(overviewCommand(editor, { format: "markdown" }, "?prototype=data")).toMatchObject({ prototypes: ["data"] });
    const markdown = apiLine("Arrangement is often how the person groups ideas");
    expect(markdown).toMatch(/`format: "markdown"`[^\n]*stay[^\n]*`prototypes`|`prototypes`[^\n]*stay/);
    expect(api).toMatch(/`canvas_overview` gives `prototypes`/);
  });
  it("says the feedback markdown heading names the open page alone with allPages false, as the code does", () => {
    const pages = [{ id: "page:a", name: "Plans" }, { id: "page:b", name: "Notes" }];
    expect(feedbackHeading(pages, "page:b", false)).toBe("Notes");
    expect(feedbackHeading(pages, "page:b", true)).toBe("Plans, Notes");
    const line = apiLine("`feedback` takes `status`");
    expect(line).toMatch(/heading names only the open page with `allPages: false`[^.]*every page/);
  });
});
