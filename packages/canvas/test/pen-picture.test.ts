// Item 168 (b): an ask that gives a pen mark (item 154) describes it only in words; the resident
// agent attaches one picture of the marks drawn with the other objects the ask gives.
import { describe, expect, it } from "vitest";
import { buildPrompt, sketchGiven, type AskForPrompt } from "../tools/resident-prompt";

const ink = (id: string) => ({ id, type: "draw", author: "Human", text: 'Pen mark drawn over "Ten a seat"' });
const card = (id: string, text: string) => ({ id, type: "card", author: "Human", text });

describe("which pen marks an ask gives, and what is drawn with them", () => {
  it("gives the marks, then every other object the ask gives, once each, never a frame", () => {
    const ask: AskForPrompt = {
      question: "Does this arrow make sense?",
      targets: [ink("shape:m1"), card("shape:a", "Ten a seat"), { id: "shape:f", type: "frame", author: "Human", text: "(Pricing, no text)", inside: [card("shape:in", "Twelve"), ink("shape:m2")] }],
      frame: { name: "Board", objects: [card("shape:fr", "Notes")] },
      pinned: [card("shape:pin", "Goal")],
      cluster: [{ ...card("shape:cl", "Team of three"), relation: "under" }, { ...card("shape:a", "Ten a seat"), relation: "left of" }],
    };
    expect(sketchGiven(ask)).toEqual({ marks: ["shape:m1", "shape:m2"], with: ["shape:a", "shape:in", "shape:fr", "shape:pin", "shape:cl"] });
  });
  it("puts what a mark is drawn over first, though the ask gives it nowhere else", () => {
    const ask: AskForPrompt = { question: "Which first?", targets: [{ ...ink("shape:m"), over: ["shape:post"] }], cluster: [{ ...card("shape:seat", "Seat"), relation: "left of" }] };
    expect(sketchGiven(ask)).toEqual({ marks: ["shape:m"], with: ["shape:post", "shape:seat"] });
  });
  it("gives nothing when the ask has no pen mark", () => {
    expect(sketchGiven({ question: "Why?", targets: [card("shape:a", "Price")] })).toBeUndefined();
  });
  it("caps what is drawn with the marks", () => {
    const cluster = Array.from({ length: 40 }, (_, i) => ({ ...card(`shape:c${i}`, `c${i}`), relation: "under" }));
    expect(sketchGiven({ question: "?", targets: [ink("shape:m")], cluster })!.with).toHaveLength(24);
  });
});

describe("the prompt names the picture of the marks", () => {
  it("marks each pen mark drawn in it, beside the images attached", () => {
    const ask: AskForPrompt = {
      question: "Does this arrow make sense?",
      targets: [ink("shape:m1"), { id: "shape:p", type: "image", author: "Human", text: "image photo.png, 40 × 40" }],
      cluster: [{ ...ink("shape:m2"), relation: "right of" }],
    };
    const prompt = buildPrompt(ask, ["shape:p", ["shape:m1", "shape:m2"]]);
    expect(prompt).toContain('"""image photo.png, 40 × 40""" (attached as picture 1)');
    expect(prompt).toContain('"""Pen mark drawn over "Ten a seat"""" (drawn in picture 2, with what the ask gives around it)');
    expect(prompt.match(/drawn in picture 2/g)).toHaveLength(2);
    expect(prompt).toContain("2 pictures are attached");
  });
});
