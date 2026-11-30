import { describe, expect, it } from "vitest";
import { withPenMarks } from "../src/ask-rules";

// Item 177 (a): a loop round one card is a mark, not a group, so the ask's `group` is named by the
// pile's first words, which can be the card the person did not circle. The object a given pen mark
// is drawn over says so itself, wherever the ask gives it.
const mark = (id: string, over: string[]) => ({ id, type: "draw", text: "A pen mark drawn over …", over });
describe("objects a pen mark in the ask is drawn over", () => {
  it("are marked with the mark's id in targets, wherever the mark is given", () => {
    const ask = {
      targets: [{ id: "a", type: "card", text: "Plan A" }, { id: "b", type: "card", text: "Plan B" }],
      cluster: [mark("m", ["b"])],
    };
    const out = withPenMarks(ask);
    expect(out.targets).toEqual([{ id: "a", type: "card", text: "Plan A" }, { id: "b", type: "card", text: "Plan B", penMark: "m" }]);
    expect(out.cluster).toEqual([mark("m", ["b"])]);
  });
  it("covers cluster, a frame's objects, what a selected frame holds and pinned objects", () => {
    const out = withPenMarks({
      targets: [{ id: "f", type: "frame", text: "", inside: [{ id: "i", type: "card", text: "x" }] }, mark("m1", ["i", "c"])],
      cluster: [{ id: "c", type: "card", text: "y" }],
      frame: { id: "g", name: "G", objects: [{ id: "o", type: "card", text: "z" }, mark("m2", ["o"])] },
      pinned: [{ id: "p", type: "card", text: "w" }, mark("m3", ["p", "p"])],
    });
    expect((out.targets[0] as any).inside[0].penMark).toBe("m1");
    expect((out.cluster[0] as any).penMark).toBe("m1");
    expect((out.frame!.objects[0] as any).penMark).toBe("m2");
    expect((out.pinned![0] as any).penMark).toBe("m3");
  });
  it("names the first mark when several are drawn over one object, and never marks a pen mark itself", () => {
    const out = withPenMarks({ targets: [{ id: "a", type: "card", text: "A" }, mark("m1", ["a", "m2"]), mark("m2", ["a"])] });
    expect((out.targets[0] as any).penMark).toBe("m1");
    expect((out.targets[2] as any).penMark).toBeUndefined();
  });
  it("leaves an ask with no pen mark as it was", () => {
    const ask = { targets: [{ id: "a", type: "card", text: "A" }], cluster: [{ id: "b", type: "card", text: "B" }] };
    expect(withPenMarks(ask)).toEqual(ask);
  });
});
