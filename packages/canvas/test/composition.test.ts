import { describe, expect, it } from "vitest";
import { sceneInput, orderedScene, layoutPositions, arrangeOrigin, arrangeInput } from "../src/composition";
import { imageInput } from "../src/protocol";

describe("scene composition", () => {
  it("orders nested frames before children regardless of input order", () => {
    const scene = sceneInput.parse({ nodes: [
      { key: "child", parentKey: "frame", shape: { kind: "text", x: 20, y: 30 } },
      { key: "frame", shape: { kind: "frame", x: 100, y: 100 } },
    ] });
    expect(orderedScene(scene).map(node => node.key)).toEqual(["frame", "child"]);
  });
  it("rejects duplicate keys, missing endpoints and circular nesting before mutation", () => {
    const node = { key: "a", shape: { kind: "frame", x: 0, y: 0 } };
    expect(() => orderedScene(sceneInput.parse({ nodes: [node, node] }))).toThrow("unique");
    expect(() => orderedScene(sceneInput.parse({ nodes: [node], connections: [{ fromKey: "a", toKey: "missing" }] }))).toThrow("reference");
    expect(() => orderedScene(sceneInput.parse({ nodes: [{ ...node, parentKey: "a" }] }))).toThrow("cycle");
  });
  it("lays out variable-sized objects without overlapping their grid cells", () => {
    expect(layoutPositions([{ w: 100, h: 50 }, { w: 200, h: 80 }, { w: 70, h: 40 }],
      { layout: "grid", columns: 2, gap: 20, x: 10, y: 30 })).toEqual([
      { x: 10, y: 30 }, { x: 130, y: 30 }, { x: 10, y: 130 },
    ]);
  });
});

import { frameAround, groupInput } from "../src/composition";
describe("group", () => {
  it("needs guarded objects and a name, with sensible padding", () => {
    const g = groupInput.parse({ objects: [{ id: "shape:a", expectedRevision: 0 }], name: "Evidence" });
    expect(g.padding).toBe(40);
    expect(groupInput.safeParse({ objects: [], name: "Evidence" }).success).toBe(false);
    expect(groupInput.safeParse({ objects: [{ id: "shape:a", expectedRevision: 0 }], name: "" }).success).toBe(false);
    expect(groupInput.safeParse({ objects: [{ id: "shape:a" }], name: "x" }).success).toBe(false);
  });
  it("frames the combined bounds with padding on every side", () => {
    expect(frameAround([{ x: 100, y: 50, w: 200, h: 100 }, { x: 400, y: 120, w: 50, h: 300 }], 40)).toEqual({ x: 60, y: 10, w: 430, h: 450 });
  });
});

// Item 159 (e): image, scene and arrange can leave out x/y, as create can.
describe("placing without x/y", () => {
  const boxes = [{ x: 300, y: 120, w: 100, h: 50 }, { x: 80, y: 400, w: 200, h: 80 }];
  it("arranges in place, from the objects' current top-left corner, when x and y are left out", () => {
    expect(arrangeOrigin(boxes, {})).toEqual({ x: 80, y: 120 });
    expect(layoutPositions(boxes, { layout: "row", gap: 40, columns: 3, ...arrangeOrigin(boxes, {}) })).toEqual([{ x: 80, y: 120 }, { x: 220, y: 120 }]);
  });
  it("uses x and y when both are given, and refuses one without the other", () => {
    expect(arrangeOrigin(boxes, { x: 0, y: 10 })).toEqual({ x: 0, y: 10 });
    expect(() => arrangeOrigin(boxes, { x: 5 })).toThrow(/both x and y, or neither/);
  });
  it("accepts an arrange and an image without x/y, and a scene with place", () => {
    const id = { id: "shape:a", expectedRevision: 0 };
    expect(arrangeInput.safeParse({ objects: [id], layout: "row" }).success).toBe(true);
    const img = { src: "data:image/png;base64,AAAA", width: 8, height: 8 };
    expect(imageInput.safeParse(img).success).toBe(true);
    const scene = sceneInput.parse({ place: true, nodes: [{ key: "a", shape: { kind: "note", x: 0, y: 0, text: "A" } }] });
    expect(scene.place).toBe(true);
    expect(sceneInput.parse({ nodes: [{ key: "a", shape: { kind: "note", x: 0, y: 0 } }] }).place).toBe(false);
  });
  it("still needs x/y on a scene's nodes, images included", () => {
    expect(sceneInput.safeParse({ nodes: [{ key: "i", shape: { kind: "image", src: "data:image/png;base64,AAAA", width: 8, height: 8 } }] }).success).toBe(false);
  });
});
