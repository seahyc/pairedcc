import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

// Item 269: friction from the focused attempt on task 51. The Headings paragraph said how a heading
// names a pile but not what to target to put a note on that group (the loop paragraph does, for loops).
const api = readFileSync(new URL("../AGENT_API.md", import.meta.url), "utf8");
const para = api.split("\n").find((l) => l.startsWith("Headings:")) ?? "";

describe("AGENT_API on a note for a group named by a heading (item 269)", () => {
  it("says to annotate the heading, the cluster's name", () => {
    expect(para).toMatch(/note on a group named by a heading[^.]*`canvas_annotate`[^.]*`targetId`[^.]*heading[^.]*`name`/);
  });
});
