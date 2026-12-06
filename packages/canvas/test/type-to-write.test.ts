import { describe, it, expect } from "vitest";
import { startsCardByTyping, typedWhileOpening } from "../src/keyboard-nav";

const key = (k: string, mods: Partial<{ metaKey: boolean; ctrlKey: boolean; altKey: boolean; shiftKey: boolean; isComposing: boolean }> = {}) => ({
  key: k, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, isComposing: false, ...mods,
});

describe("pressing N and typing writes the thought (item 247)", () => {
  it("a letter, digit or mark with the Write tool armed starts a card", () => {
    for (const k of ["S", "s", "h", "c", "n", "7", "¿", "é", "你", "😀"]) expect(startsCardByTyping(key(k), "card"), k).toBe(true);
  });
  it("a question mark typed with Shift starts a card too", () => {
    expect(startsCardByTyping(key("?", { shiftKey: true }), "card")).toBe(true);
  });
  it("leaves every key alone when another tool is armed", () => {
    for (const tool of ["select", "draw", "hand", "arrow", "frame"]) expect(startsCardByTyping(key("s"), tool)).toBe(false);
  });
  it("leaves Esc, Enter, Tab, space, arrows and Backspace to what they do now", () => {
    for (const k of ["Escape", "Enter", "Tab", " ", "ArrowDown", "Backspace", "Delete", "Shift", "Dead", "Process", "F1"]) expect(startsCardByTyping(key(k), "card"), k).toBe(false);
  });
  it("leaves keys with ⌘, Ctrl or Alt to their shortcuts", () => {
    expect(startsCardByTyping(key("z", { metaKey: true }), "card")).toBe(false);
    expect(startsCardByTyping(key("v", { ctrlKey: true }), "card")).toBe(false);
    expect(startsCardByTyping(key("n", { altKey: true }), "card")).toBe(false);
  });
  it("leaves a key that is part of an input method's composition alone", () => {
    expect(startsCardByTyping(key("a", { isComposing: true }), "card")).toBe(false);
  });
});

describe("keys typed while the new card opens are kept (item 247)", () => {
  it("adds letters and spaces in order", () => {
    expect(typedWhileOpening("S", key("h"))).toBe("Sh");
    expect(typedWhileOpening("Sh", key(" "))).toBe("Sh ");
  });
  it("Backspace takes back the last character, even an emoji", () => {
    expect(typedWhileOpening("Sho", key("Backspace"))).toBe("Sh");
    expect(typedWhileOpening("a😀", key("Backspace"))).toBe("a");
  });
  it("returns undefined for keys it does not keep, so they do what they do now", () => {
    for (const k of ["Escape", "Enter", "Tab", "ArrowLeft", "Shift"]) expect(typedWhileOpening("S", key(k)), k).toBeUndefined();
    expect(typedWhileOpening("S", key("z", { metaKey: true }))).toBeUndefined();
  });
});
