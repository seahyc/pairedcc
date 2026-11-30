// Item 187 (a): an object create put somewhere other than beside its reference (a chart that could
// not go beside its dataset in view) still says where it went relative to that reference, so the
// agent need not read the board to find it.
import { describe, expect, it } from "vitest";
import { createPlace } from "../src/create-spot";
import { placedFor } from "../src/placed";

const view = { x: 0, y: 0, w: 1000, h: 800 };
describe("placed names the reference it could not go beside", () => {
  it("below the view, under its dataset, when the view had no clear room", () => {
    // The dataset fills the view's lower part; everything else in view is taken too.
    const dataset = { x: 100, y: 500, w: 800, h: 290 };
    const full = [{ x: -10, y: -10, w: 1020, h: 500 }, dataset];
    const p = createPlace({ w: 300, h: 200 }, { view, selection: dataset }, full);
    expect(p.at).toBe("below");
    expect(placedFor(p, dataset, "its dataset")).toBe("below the person's view (there was no clear room in it), under its dataset");
  });
  it("in the view, and which side of the reference, when nothing beside it was clear and in view", () => {
    const dataset = { x: 5000, y: 5000, w: 200, h: 100 };
    const p = createPlace({ w: 200, h: 100 }, { view, selection: dataset }, []);
    expect(p.at).toBe("view");
    expect(placedFor(p, dataset, "its dataset")).toBe("in the person's view, above its dataset");
  });
  it("beside the reference reads as before", () => {
    const dataset = { x: 100, y: 100, w: 200, h: 100 };
    const p = createPlace({ w: 200, h: 100 }, { view, selection: dataset }, []);
    expect(placedFor(p, dataset, "its dataset")).toBe("right of its dataset");
  });
  it("with no reference, only where in the view", () => {
    expect(placedFor(createPlace({ w: 200, h: 100 }, { view }, []), undefined)).toBe("in the person's view");
    expect(placedFor(createPlace({ w: 200, h: 100 }, { view }, [{ x: -10, y: -10, w: 1020, h: 820 }]), undefined)).toBe("below the person's view (there was no clear room in it)");
  });
});
