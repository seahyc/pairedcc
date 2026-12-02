import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

// Item 266: the working spec's implemented sections list every PR merged from #311 to #322, and
// AGENT_API describes what #311 changed in the feedback markdown.
const spec = readFileSync(new URL("../../../docs/canvas/working-spec.md", import.meta.url), "utf8");
const api = readFileSync(new URL("../AGENT_API.md", import.meta.url), "utf8");

describe("the working spec and AGENT_API after #311 to #322 (item 266)", () => {
  it("names every PR from #311 to #322", () => {
    for (let n = 311; n <= 322; n++) expect(spec, `#${n}`).toContain(`#${n}`);
  });
  it("says an answer to since-reworded words is flagged and read as answeredEarlier", () => {
    expect(spec).toMatch(/answered the earlier question[^\n]*`answeredEarlier`[^\n]*#315/);
  });
  it("says an outcome-unknown error names the read to make", () => {
    expect(spec).toMatch(/[Oo]utcome unknown[^\n]*`canvas_read`[^\n]*#318/);
  });
  it("AGENT_API: the feedback markdown labels an ask with its state and says to answer it with canvas_answer", () => {
    const line = api.split("\n").find((l) => l.startsWith("`feedback` takes `status`")) ?? "";
    expect(line).toMatch(/`markdown`[^.]*`Ask \(waiting\)`[^.]*`canvas_answer`/);
  });
});
