// Item 173: review follow-ups to #218 to #222.
import { describe, expect, it } from "vitest";
import { createPlace } from "../src/create-spot";
import { placedFor } from "../src/placed";
import { unfilledPen } from "../src/loops";
import { shotScale } from "../src/placed";
import { choosePictures } from "../tools/resident-prompt";

const view = { x: 0, y: 0, w: 1000, h: 800 };
describe("(a) placed says where create put the object", () => {
  it("beside the selection when it went beside it", () => {
    const sel = { x: 100, y: 100, w: 200, h: 100 };
    const p = createPlace({ w: 200, h: 100 }, { view, selection: sel }, []);
    expect(p.at).toBe("beside");
    expect(placedFor(p, sel)).toBe("right of the person's selection");
  });
  it("in the view, not beside the selection, when the selection is off screen", () => {
    const sel = { x: 5000, y: 5000, w: 200, h: 100 };
    const p = createPlace({ w: 200, h: 100 }, { view, selection: sel }, []);
    expect(p.at).toBe("view");
    // Item 187 (a): and which side of the selection it went.
    expect(placedFor(p, sel)).toBe("in the person's view, above the person's selection");
  });
  it("below the view when there was no clear room in it", () => {
    const full = [{ x: -10, y: -10, w: 1020, h: 820 }];
    const p = createPlace({ w: 200, h: 100 }, { view }, full);
    expect(p.at).toBe("below");
    expect(placedFor(p, undefined)).toBe("below the person's view (there was no clear room in it)");
  });
});

describe("(b) the pen-mark picture never costs an image its slot unless it was drawn", () => {
  it("takes the last slot when it was drawn", () => {
    expect(choosePictures(["i1", "i2", "i3"], "sketch", 3)).toEqual(["i1", "i2", "sketch"]);
  });
  it("leaves all three to images when it was not", () => {
    expect(choosePictures(["i1", "i2", "i3"], undefined, 3)).toEqual(["i1", "i2", "i3"]);
    expect(choosePictures(["i1"], "sketch", 3)).toEqual(["i1", "sketch"]);
  });
});

describe("(c) only a stroke drawn with the pen loses its fill", () => {
  const loop = { type: "draw", props: { fill: "solid", isClosed: true } };
  it("clears the fill of a stroke drawn with the pen", () => {
    expect(unfilledPen(loop, "draw").props.fill).toBe("none");
  });
  it("keeps the fill of a pen shape pasted, duplicated or brought back by undo", () => {
    expect(unfilledPen(loop, "select")).toBe(loop);
  });
});

describe("(d) a screenshot fits 1,600 px on its longest side", () => {
  it("scales a tall, narrow selection by its height", () => {
    const s = shotScale(300, 9000);
    expect(9000 * s).toBeLessThanOrEqual(1600);
    expect(shotScale(240, 60)).toBe(1);
    expect(shotScale(16000, 60)).toBe(0.1);
  });
});
