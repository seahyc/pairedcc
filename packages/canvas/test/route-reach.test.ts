// Item 165 (review lane): dragging a card with comments re-routes their arrows round other cards on
// every frame. Routing looks only at objects within reach of the arrow's two ends, found with the
// editor's spatial index instead of reading every object on the page.
import { describe, expect, it } from "vitest";
import { ROUTE_REACH, clearRoute, routeReach } from "../src/arrow-route";
import { routeObstacles } from "../src/connector-follow";

type B = { x: number; y: number; w: number; h: number };
const overlaps = (a: B, b: B) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

describe("how far routing looks", () => {
  it("is the box round both ends, 400 px out on every side", () => {
    expect(ROUTE_REACH).toBe(400);
    expect(routeReach({ x: 0, y: 0, w: 100, h: 50 }, { x: 300, y: 200, w: 80, h: 40 })).toEqual({ x: -400, y: -400, w: 380 + 800, h: 240 + 800 });
  });
  it("an obstacle out of reach never changes the route", () => {
    const from = { x: 0, y: 0, w: 100, h: 50 }, to = { x: 0, y: 300, w: 100, h: 50 };
    const preferred = { start: { x: 0.5, y: 1 }, end: { x: 0.5, y: 0 }, bend: 0 };
    const blocker = { x: 0, y: 150, w: 100, h: 50 };
    const far = Array.from({ length: 50 }, (_, i) => ({ x: 2000 + i * 10, y: 2000, w: 5, h: 5 }));
    expect(clearRoute(from, to, [blocker, ...far], preferred)).toEqual(clearRoute(from, to, [blocker], preferred));
  });
});

/** A stand-in editor: a page of cards, a spatial index over it, and a count of whole-page reads. */
function fakeEditor(boxes: Record<string, B & { type?: string }>, current = "page:a") {
  const reads = { wholePage: 0, bounds: 0 };
  const shape = (id: string) => (boxes[id] ? { id, type: boxes[id].type ?? "card" } : undefined);
  const editor = {
    reads,
    getCurrentPageId: () => current,
    getAncestorPageId: () => "page:a",
    getShapeAndDescendantIds: (ids: string[]) => new Set(ids),
    getShapeAncestors: () => [],
    getPageShapeIds: () => { reads.wholePage++; return new Set(Object.keys(boxes)); },
    getShapeIdsInsideBounds: (r: B) => new Set(Object.keys(boxes).filter((id) => overlaps(boxes[id], r))),
    getShape: (id: string) => shape(id),
    getShapePageBounds: (s: { id: string } | string) => { reads.bounds++; const b = boxes[typeof s === "string" ? s : s.id]; return b && { x: b.x, y: b.y, w: b.w, h: b.h }; },
  };
  return editor;
}

describe("the obstacles an arrow is routed round", () => {
  const page: Record<string, B & { type?: string }> = {
    from: { x: 0, y: 0, w: 200, h: 60 },
    to: { x: 0, y: 300, w: 200, h: 60 },
    near: { x: 0, y: 150, w: 200, h: 60 },
    ink: { x: 0, y: 100, w: 50, h: 50, type: "draw" },
  };
  for (let i = 0; i < 500; i++) page[`far${i}`] = { x: 5000 + (i % 25) * 300, y: (Math.floor(i / 25)) * 200, w: 200, h: 60 };
  it("on the open page come from the spatial index, never a read of the whole page", () => {
    const editor = fakeEditor(page);
    const got = routeObstacles(editor as never, editor.getShape("from") as never, editor.getShape("to") as never);
    expect(got).toEqual([{ x: 0, y: 150, w: 200, h: 60 }]);
    expect(editor.reads.wholePage).toBe(0);
    expect(editor.reads.bounds).toBeLessThan(10);
  });
  it("on a page that is not open, the whole page is read as before", () => {
    const editor = fakeEditor(page, "page:b");
    const got = routeObstacles(editor as never, editor.getShape("from") as never, editor.getShape("to") as never);
    expect(got).toContainEqual({ x: 0, y: 150, w: 200, h: 60 });
    expect(editor.reads.wholePage).toBe(1);
  });
});
