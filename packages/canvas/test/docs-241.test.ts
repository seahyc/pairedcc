import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

// Item 241: friction from the focused fresh attempt on task 50 (#301).
const api = readFileSync(new URL("../AGENT_API.md", import.meta.url), "utf8");
const startHere = /\n## Start here\n([\s\S]*?)\n## /.exec(api)?.[1] ?? "";
const data = /\n### Data prototype\n([\s\S]*?)\n### /.exec(api)?.[1] ?? "";

describe("AGENT_API for a note about a chart (item 241)", () => {
  it("(a) Start here points a chart or dataset task to the data section and to `inputs`", () => {
    // The agent read the whole 70 KB guide in passes to find `inputs` and `stale`.
    expect(startHere).toMatch(/chart[^.]*`inputs`[^.]*\(#data-prototype\)/);
  });
  it("(b) says a filter or selection change, by the person or canvas_chart_state, bumps the chart's version and makes such a note stale", () => {
    expect(data).toMatch(/filter or selection change[^.]*person[^.]*`canvas_chart_state`[^.]*`version`[^.]*stale/);
  });
  it("(c) says annotate and create return the inputs they recorded", () => {
    expect(data).toMatch(/result[^.]*`inputs`[^.]*recorded/);
  });
});
