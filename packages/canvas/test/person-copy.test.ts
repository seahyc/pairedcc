import { describe, expect, it } from "vitest";
import type { Editor, TLShape } from "tldraw";
import { asAgentCopy, copiedMeta, installPersonCopies } from "../src/person-copy";

const answeredAsk = {
  name: "What colour should the door be?", revision: 3, createdAt: 1, targetIds: [],
  ask: { state: "answered", attempt: 0, contextIds: [], askedAt: 2, sent: "What colour should the door be?", agent: "Probe agent", answeredAt: 3 },
  resolvedBy: "Probe agent", resolvedAt: 4, status: "resolved", fold: "folded", settled: true, settledAt: 5, recall: { due: 6 },
};
const pickedOption = {
  name: "Option A", revision: 1, createdBy: "Probe agent", role: "annotation", status: "open", author: "Probe agent",
  targetId: "shape:q", replyTo: "shape:q", answeredAt: 3, option: "A", createdAt: 1,
  mark: "picked", markStatus: "open", markedAt: 7, pinned: true, leftOut: true, updatedAt: 8, wordsEditedAt: 8,
};

describe("a copy the person makes (item 217)", () => {
  it("drops an ask's state, its resolution, fold, settled mark and spaced return", () => {
    const meta = copiedMeta(answeredAsk);
    expect(meta).toEqual({ name: "What colour should the door be?", revision: 3, createdAt: 1 });
  });
  it("keeps whose words an option's copy holds, but it answers nothing and is not picked", () => {
    const meta = copiedMeta(pickedOption);
    expect(meta).toEqual({ name: "Option A", revision: 1, createdBy: "Probe agent", role: "annotation", author: "Probe agent", createdAt: 1, leftOut: true });
  });
  it("keeps what is about the content: data inputs, a source, a frame name, left out", () => {
    const meta = { inputs: ["shape:d"], source: { file: "a.csv" }, within: "shape:f", leftOut: true, settled: true };
    expect(copiedMeta(meta)).toEqual({ inputs: ["shape:d"], source: { file: "a.csv" }, within: "shape:f", leftOut: true });
  });
  it("does not change the original", () => {
    const meta = { ...answeredAsk };
    copiedMeta(meta);
    expect(meta).toEqual(answeredAsk);
  });
});

/** Just enough of an editor: duplicate and put create shapes through the before-create handlers. */
function fakeEditor() {
  const handlers: Array<(s: TLShape) => TLShape> = [];
  const made: TLShape[] = [];
  const create = (shapes: TLShape[]) => {
    for (let s of shapes) {
      for (const h of handlers) s = h(s);
      made.push(s);
    }
  };
  const editor = {
    made,
    create,
    sideEffects: {
      registerBeforeCreateHandler: (_type: string, h: (s: TLShape) => TLShape) => {
        handlers.push(h);
        return () => handlers.splice(handlers.indexOf(h), 1);
      },
    },
    duplicateShapes(this: { create: typeof create }, shapes: TLShape[]) {
      this.create(shapes.map((s) => ({ ...s, id: `${s.id}-copy` })) as TLShape[]);
      return this;
    },
    putContentOntoCurrentPage(this: { create: typeof create }, content: { shapes: TLShape[] }, opts: { preserveIds?: boolean } = {}) {
      this.create(content.shapes.map((s) => (opts.preserveIds ? s : { ...s, id: `${s.id}-pasted` })) as TLShape[]);
      return this;
    },
  };
  return editor;
}
const shape = (id: string, meta: Record<string, unknown>) => ({ id, type: "card", meta }) as unknown as TLShape;

describe("installPersonCopies", () => {
  it("a duplicate and a paste are fresh; a page move, undo (a plain create) and an agent's duplicate keep everything", () => {
    const fake = fakeEditor();
    const editor = fake as unknown as Editor;
    const off = installPersonCopies(editor);
    const ask = shape("shape:q", answeredAsk), option = shape("shape:a", pickedOption);
    editor.duplicateShapes([ask, option] as never);
    editor.putContentOntoCurrentPage({ shapes: [ask] } as never);
    editor.putContentOntoCurrentPage({ shapes: [option] } as never, { preserveIds: true });
    fake.create([ask]);
    asAgentCopy(editor, () => editor.duplicateShapes([option] as never));
    const byId = (id: string) => fake.made.filter((s) => s.id === id).map((s) => s.meta);
    expect(byId("shape:q-copy")[0].ask).toBeUndefined();
    expect(byId("shape:a-copy")[0]).not.toHaveProperty("mark");
    expect(byId("shape:a-copy")[0]).not.toHaveProperty("replyTo");
    expect(byId("shape:q-pasted")[0].ask).toBeUndefined();
    expect(byId("shape:a")[0]).toEqual(pickedOption);
    expect(byId("shape:q")[0]).toEqual(answeredAsk);
    expect(fake.made.at(-1)!.meta).toEqual(pickedOption);
    off();
    editor.duplicateShapes([ask] as never);
    expect(fake.made.at(-1)!.meta).toEqual(answeredAsk);
  });
  it("a copy that fails leaves later creates untouched", () => {
    const fresh = fakeEditor();
    fresh.duplicateShapes = () => { throw new Error("no room"); };
    installPersonCopies(fresh as unknown as Editor);
    expect(() => (fresh as unknown as Editor).duplicateShapes([] as never)).toThrow("no room");
    fresh.create([shape("shape:q", answeredAsk)]);
    expect(fresh.made.at(-1)!.meta).toEqual(answeredAsk);
  });
});
