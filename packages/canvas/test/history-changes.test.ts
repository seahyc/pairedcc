import { describe, expect, it } from "vitest";
import { changeLine, heldLine, quoteWords, versionLines } from "../src/history-changes";

// Item 297: each row of "Earlier versions" says what changed since the version before it.

const doc = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
type Shape = { id: string; type?: string; x?: number; y?: number; text?: string; tone?: string; meta?: Record<string, unknown>; w?: number };
const shape = (s: Shape) => ({
  id: s.id,
  typeName: "shape",
  type: s.type ?? "card",
  x: s.x ?? 0,
  y: s.y ?? 0,
  rotation: 0,
  parentId: "page:page",
  props: { w: s.w ?? 300, h: 100, ...(s.text !== undefined ? { richText: doc(s.text), tone: s.tone ?? "human" } : {}) },
  meta: s.meta ?? {},
});
const board = (...shapes: Shape[]) => ({
  store: {
    "document:document": { id: "document:document", typeName: "document" },
    "page:page": { id: "page:page", typeName: "page" },
    ...Object.fromEntries(shapes.map((s) => [s.id, shape(s)])),
  },
});

const seed = [
  { id: "shape:page-calm-title", text: "Write a thought.", tone: "heading", meta: { seed: true, createdBy: "Paired" } },
  { id: "shape:page-calm-hint", text: "Double-click anywhere", tone: "caption", meta: { seed: true, createdBy: "Paired" } },
];
const question = { id: "shape:q", text: "Which bread should the subscription start with?", meta: { ask: { state: "waiting", askedAt: 1 } } };
const answers = ["Sourdough: the bestseller.", "Rye: fewer bakers offer it.", "A rotating loaf each week."].map((text, i) => ({
  id: `shape:a${i}`,
  text,
  tone: "agent",
  meta: { createdBy: "Walker", author: "Walker", replyTo: "shape:q", targetId: "shape:q", answered: question.text, option: "ABC"[i] },
}));

describe("what changed in a version", () => {
  it("names the first board", () => {
    expect(changeLine(null, board(...seed))).toBe("The first board");
  });

  it("quotes what the person wrote, in their first words", () => {
    expect(changeLine(board(...seed), board(...seed, question))).toBe("You wrote “Which bread should the…”");
    expect(quoteWords("Short one?")).toBe("“Short one?”");
    expect(quoteWords("Averyveryverylongwordwithoutanyspacesatall")).toBe("“Averyveryverylongwordwithout…”");
  });

  it("says an agent answered which question, with how many options", () => {
    expect(changeLine(board(...seed, question), board(...seed, question, ...answers))).toBe("Walker answered “Which bread should the…” with 3 options");
    expect(changeLine(board(...seed, question), board(...seed, question, answers[0]))).toBe("Walker answered “Which bread should the…”");
  });

  it("names an agent's card that answers nothing as added", () => {
    const note = { id: "shape:n", text: "A note from the agent", tone: "agent", meta: { createdBy: "Codex" } };
    expect(changeLine(board(...seed), board(...seed, note))).toBe("Codex added “A note from the agent”");
  });

  it("says what was picked, crossed out and settled", () => {
    const before = board(...seed, question, ...answers);
    const after = board(
      ...seed,
      question,
      { ...answers[0], meta: { ...answers[0].meta, mark: "picked" } },
      { ...answers[1], meta: { ...answers[1].meta, mark: "rejected" } },
      answers[2],
    );
    expect(changeLine(before, after)).toBe("Picked “Sourdough: the bestseller.” · Crossed out “Rye: fewer bakers offer it.”");
    const settled = board(...seed, { ...question, meta: { ...question.meta, settled: true } }, ...answers);
    expect(changeLine(before, settled)).toBe("Settled “Which bread should the…”");
  });

  it("says what was edited, by its new words, and what was removed", () => {
    const before = board(...seed, question, ...answers);
    const edited = board(...seed, { ...question, text: "Which loaf first?" }, ...answers);
    expect(changeLine(before, edited)).toBe("Edited “Which loaf first?”");
    expect(changeLine(before, board(...seed, question, answers[0]))).toBe("Removed 2 things");
    expect(changeLine(before, board(...seed, question, answers[0], answers[1]))).toBe("Removed “A rotating loaf each week.”");
  });

  it("counts moves, and says when nothing visible changed", () => {
    const before = board(...seed, question, ...answers);
    const moved = board(...seed, { ...question, x: 40 }, { ...answers[0], y: 300 }, answers[1], answers[2]);
    expect(changeLine(before, moved)).toBe("Moved 2 things");
    expect(changeLine(before, board(...seed, question, ...answers))).toBe("No visible change");
    // The canvas re-measures a card's height to its words; nobody moved anything.
    const remeasured = board(...seed, question, ...answers);
    (remeasured.store as unknown as Record<string, { props: { h: number } }>)["shape:page-calm-title"].props.h = 40;
    expect(changeLine(before, remeasured)).toBe("No visible change");
    const folded = board(...seed, { ...question, meta: { ...question.meta, fold: "folded" } }, ...answers);
    expect(changeLine(before, folded)).toBe("Small changes");
  });

  it("says a question was sent again, but not when it was written and sent at once", () => {
    const before = board(...seed, question);
    const again = board(...seed, { ...question, meta: { ask: { state: "waiting", askedAt: 2 } } });
    expect(changeLine(before, again)).toBe("Asked “Which bread should the…”");
    expect(changeLine(board(...seed), board(...seed, question))).not.toContain("Asked");
  });

  it("keeps to two phrases and counts the rest", () => {
    const before = board(...seed, question, ...answers);
    const after = board(
      ...seed,
      { ...question, x: 99 },
      { ...answers[0], meta: { ...answers[0].meta, mark: "picked" } },
      { ...answers[1], text: "Rye, for sure." },
      { id: "shape:mine", text: "Ask the bakers" },
    );
    expect(changeLine(before, after)).toBe("You wrote “Ask the bakers” · Picked “Sourdough: the bestseller.” · 3 more");
  });

  it("leaves out the arrows the canvas draws itself, and names a drawing", () => {
    const link = { id: "shape:arrow", type: "arrow", meta: { fromId: "shape:c", toId: "shape:q", relation: "feedback" } };
    const comment = { id: "shape:c", text: "Why not rye?", meta: { author: "Human", role: "annotation" } };
    expect(changeLine(board(...seed, question), board(...seed, question, comment, link))).toBe("You wrote “Why not rye?”");
    expect(changeLine(board(...seed), board(...seed, { id: "shape:d", type: "draw" }))).toBe("You drew on the board");
  });

  it("describes the oldest kept version by what it held", () => {
    expect(heldLine(board(...seed, question))).toBe("Oldest kept · 3 things on the board");
    expect(heldLine(board())).toBe("Oldest kept · an empty board");
  });

  it("does not throw on a malformed snapshot", () => {
    expect(changeLine({ store: { x: null, y: 3, z: { typeName: "shape" } } } as never, undefined)).toBe("No visible change");
  });
});

describe("lines for the kept versions", () => {
  it("compares each version with the one kept before it, and only when both are at hand", () => {
    const snaps = new Map([
      [1, board(...seed)],
      [2, board(...seed, question)],
      [4, board(...seed, question, ...answers)],
    ]);
    const lines = versionLines([{ revision: 4 }, { revision: 2 }, { revision: 1 }, { revision: 5 }], snaps);
    expect(Object.fromEntries(lines)).toEqual({
      1: "The first board",
      2: "You wrote “Which bread should the…”",
      4: "Walker answered “Which bread should the…” with 3 options",
    });
  });
  it("summarises the oldest kept version when earlier ones were let go", () => {
    const lines = versionLines([{ revision: 7 }, { revision: 9 }], new Map([[7, board(...seed)], [9, board(...seed, question)]]));
    expect(lines.get(7)).toBe("Oldest kept · 2 things on the board");
    expect(lines.get(9)).toBe("You wrote “Which bread should the…”");
  });
});
