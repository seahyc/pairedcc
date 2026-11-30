import { describe, expect, it } from "vitest";
import { briefListing } from "../eval/brief";

// Item 179 (a): the brief listing showed `side?` without its values, so a fresh agent guessed
// side: "right" for canvas_annotate, was refused, and failed task 11. A parameter with a fixed set
// of values lists them.
describe("the brief tool listing", () => {
  it("lists a parameter's allowed values", () => {
    const tools = [{ name: "canvas_annotate", inputSchema: { properties: { targetId: { type: "string" }, side: { type: "string", enum: ["under", "beside"] } }, required: ["targetId"] } }];
    expect(briefListing(tools)).toBe("canvas_annotate(targetId, side?: under|beside)");
  });
  it("lists the values of an enum given as anyOf or inside an array, and leaves other parameters bare", () => {
    const tools = [
      {
        name: "canvas_x",
        inputSchema: {
          properties: { a: { anyOf: [{ type: "string", enum: ["row", "column"] }, { type: "null" }] }, b: { type: "array", items: { enum: ["x", "y"] } }, c: { type: "number" }, d: { const: "only" } },
          required: ["c"],
        },
      },
    ];
    expect(briefListing(tools)).toBe("canvas_x(a?: row|column, b?: x|y, c, d?: only)");
  });
});
