import { describe, expect, it } from "vitest";
import { restoreName } from "../src/history";

// Item 300: a Restore button is heard with its row's time and what changed in that version.
describe("Restore button's accessible name", () => {
  it("names the row's time and its change line", () => {
    expect(restoreName("today 02:42 PM", "Picked “A · Sourdough: the…”")).toBe("Restore today 02:42 PM: Picked “A · Sourdough: the…”");
  });
  it("names the time alone while the change line has not arrived", () => {
    expect(restoreName("today 02:42 PM", undefined)).toBe("Restore today 02:42 PM");
    expect(restoreName("yesterday 18:40", "  ")).toBe("Restore yesterday 18:40");
  });
  it("names a version being restored as such", () => {
    expect(restoreName("today 02:42 PM", "Picked “A”", true)).toBe("Restoring today 02:42 PM: Picked “A”");
  });
});
