// Item 170: moving one card re-draws its own arrows' marker strokes only, not every arrow's.
import { describe, expect, it } from "vitest";
import { strokeCache, strokeKey } from "../src/scratchbook";

describe("an arrow's marker stroke", () => {
  it("is made once while its points and colour stay the same", () => {
    const cache = strokeCache<string>();
    let made = 0;
    const make = () => `stroke ${++made}`;
    const a = strokeKey([{ x: 0, y: 0 }, { x: 100, y: 0 }], "violet");
    expect(cache.get("shape:a", a, make)).toBe("stroke 1");
    expect(cache.get("shape:a", a, make)).toBe("stroke 1");
    expect(made).toBe(1);
  });
  it("is made again when its points move or its colour changes, and only for that arrow", () => {
    const cache = strokeCache<string>();
    let made = 0;
    const make = () => `stroke ${++made}`;
    const pts = [{ x: 0, y: 0 }, { x: 100, y: 0 }];
    cache.get("shape:a", strokeKey(pts, "violet"), make);
    cache.get("shape:b", strokeKey(pts, "violet"), make);
    expect(cache.get("shape:a", strokeKey([{ x: 6, y: 0 }, { x: 100, y: 0 }], "violet"), make)).toBe("stroke 3");
    expect(cache.get("shape:b", strokeKey(pts, "violet"), make)).toBe("stroke 2");
    expect(cache.get("shape:b", strokeKey(pts, "red"), make)).toBe("stroke 4");
  });
  it("ignores movement below a tenth of a pixel, and forgets arrows no longer on the page", () => {
    expect(strokeKey([{ x: 1.001, y: 2 }], "black")).toBe(strokeKey([{ x: 1.004, y: 2 }], "black"));
    const cache = strokeCache<number>();
    cache.get("shape:a", "k", () => 1);
    cache.get("shape:b", "k", () => 2);
    cache.keep(new Set(["shape:b"]));
    expect(cache.size).toBe(1);
  });
});
