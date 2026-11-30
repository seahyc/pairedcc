// Item 187: friction from #247's focused attempt on tasks 43 and 44.
import { describe, expect, it } from "vitest";
import { placedFor } from "../src/placed";

describe("(a) placed names where the object is relative to what it was put beside, even when it fell back", () => {
  const dataset = { x: 110, y: 428, w: 420, h: 460 };
  it("a chart that went under its dataset below the view says it is under its dataset", () => {
    const chart = { x: 40, y: 896, w: 560, h: 420 };
    const words = placedFor({ spot: chart, at: "below" }, dataset, "its dataset");
    expect(words).toMatch(/^under its dataset/);
    expect(words).toMatch(/below the person's view/);
  });
  it("one that landed in view right next to its dataset says so too", () => {
    const chart = { x: 560, y: 428, w: 560, h: 420 };
    expect(placedFor({ spot: chart, at: "view" }, dataset, "its dataset")).toBe("right of its dataset, in the person's view");
  });
  it("one far from what it was meant to go beside does not claim to be beside it", () => {
    const chart = { x: 3000, y: 3000, w: 560, h: 420 };
    expect(placedFor({ spot: chart, at: "below" }, dataset, "its dataset")).toBe("below the person's view (there was no clear room in it)");
  });
  it("beside, as before", () => {
    const chart = { x: 586, y: 428, w: 560, h: 420 };
    expect(placedFor({ spot: chart, at: "beside" }, dataset, "its dataset")).toBe("right of its dataset");
  });
});

import { readFileSync } from "node:fs";
const agentApi = readFileSync(new URL("../AGENT_API.md", import.meta.url), "utf8");

describe("(b) Start here says what an ask with nothing beside it gives, and where to look", () => {
  it("an ask whose card stands apart gives only that card, so look with canvas_overview before answering", () => {
    const start = agentApi.slice(agentApi.indexOf("- **The person is waiting for an answer.**"), agentApi.indexOf("- **Look before you act.**"));
    expect(start).toMatch(/no `cluster`/);
    expect(start).toMatch(/`canvas_overview`/);
  });
});

describe("(a) AGENT_API says placed still names the dataset when the chart fell back", () => {
  it("documents the fallback wording", () => {
    expect(agentApi).toMatch(/under its dataset, below the person's view/);
  });
});
