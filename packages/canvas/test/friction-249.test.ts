import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { briefListing } from "../eval/brief";

// Item 249: friction from #310's full 49-task attempt.
describe("(a) the brief listing shows what each item of an array of objects holds", () => {
  it("lists the item's fields, optional ones marked, for an array of objects", () => {
    const tools = [{
      name: "canvas_arrange",
      inputSchema: {
        properties: {
          objects: { type: "array", items: { type: "object", properties: { id: { type: "string" }, expectedRevision: { type: "number" } }, required: ["id", "expectedRevision"] } },
          layout: { type: "string", enum: ["row", "column"] },
        },
        required: ["objects", "layout"],
      },
    }];
    expect(briefListing(tools)).toBe("canvas_arrange(objects: [{id, expectedRevision}], layout: row|column)");
  });
  it("marks an item's optional fields and leaves arrays of plain values as before", () => {
    const tools = [{
      name: "canvas_x",
      inputSchema: {
        properties: {
          items: { type: "array", items: { type: "object", properties: { id: { type: "string" }, note: { type: "string" } }, required: ["id"] } },
          ids: { type: "array", items: { type: "string" } },
        },
      },
    }];
    expect(briefListing(tools)).toBe("canvas_x(items?: [{id, note?}], ids?)");
  });
  it("does so for the real arrange, duplicate and group tools in the hosted manifest", () => {
    const manifest = JSON.parse(readFileSync(new URL("../../server/src/canvas/tool-manifest.json", import.meta.url), "utf8"));
    const brief = briefListing(manifest.tools).split("\n");
    for (const name of ["canvas_arrange", "canvas_duplicate", "canvas_group"]) {
      expect(brief.find((l) => l.startsWith(`${name}(`))).toMatch(/objects: \[\{id, expectedRevision\}\]/);
    }
  });
});

import { feedbackMarkdown, type FeedbackItem } from "../src/feedback";
describe("(b) canvas_feedback's markdown says when an item is an ask", () => {
  const item = (over: Partial<FeedbackItem>): FeedbackItem => ({
    id: "shape:q", revision: 1, kind: "comment", status: "open", text: "Which plan suits small teams?", author: "Human",
    pageId: "page:1", pageName: "Board 1", targetIds: [], targets: [], replies: [], ...over,
  });
  it("labels an ask with its state and says to answer it with canvas_answer while it is open", () => {
    const md = feedbackMarkdown([item({ ask: "waiting" })]);
    expect(md).toMatch(/\*\*Ask \(waiting\)\*\*/);
    expect(md).toMatch(/canvas_answer/);
    expect(md).not.toMatch(/\*\*Comment\*\*/);
  });
  it("labels an answered ask without telling the agent to answer it again", () => {
    const md = feedbackMarkdown([item({ ask: "answered" })]);
    expect(md).toMatch(/\*\*Ask \(answered\)\*\*/);
    expect(md).not.toMatch(/canvas_answer/);
  });
  it("leaves a plain comment as it was", () => {
    expect(feedbackMarkdown([item({})])).toMatch(/\*\*Comment\*\*/);
  });
});

import { placedWhy } from "../src/placed";
describe("(c) canvas_annotate says why its note is not on the side asked for", () => {
  it("says beside was not clear when side beside lands elsewhere", () => {
    expect(placedWhy("beside", "under")).toMatch(/beside .*not clear/);
    expect(placedWhy("beside", "left of")).toMatch(/beside .*not clear/);
  });
  it("says the space under was taken when the default lands elsewhere", () => {
    expect(placedWhy(undefined, "above")).toMatch(/under .*taken/);
    expect(placedWhy("under", "right of")).toMatch(/under .*taken/);
  });
  it("says nothing when the note is where it was asked to go", () => {
    expect(placedWhy("beside", "right of")).toBeUndefined();
    expect(placedWhy(undefined, "under")).toBeUndefined();
    expect(placedWhy("under", "under")).toBeUndefined();
  });
});

describe("(e) AGENT_API's examples follow its own rule for a 'supports' label", () => {
  const api = readFileSync(new URL("../AGENT_API.md", import.meta.url), "utf8");
  it("gives every example connection labelled supports the relation reference", () => {
    const labelled = api.split("\n").filter((l) => /"label":\s*"supports"/.test(l));
    expect(labelled.length).toBeGreaterThan(0);
    for (const line of labelled) expect(line).toMatch(/"relation":\s*"reference"/);
  });
});
