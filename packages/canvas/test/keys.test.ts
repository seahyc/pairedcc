import { describe, expect, it } from "vitest";
import { firstBoardHint, isApple, keyHint } from "../src/keys";

describe("isApple: which keyboard the person has", () => {
  it("knows Apple platforms", () => {
    expect(isApple({ platform: "MacIntel", userAgent: "" })).toBe(true);
    expect(isApple({ platform: "iPhone", userAgent: "" })).toBe(true);
    expect(isApple({ platform: "", userAgent: "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)" })).toBe(true);
    expect(isApple({ platform: "", userAgent: "", userAgentData: { platform: "macOS" } })).toBe(true);
  });
  it("knows everything else is not", () => {
    expect(isApple({ platform: "Win32", userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" })).toBe(false);
    expect(isApple({ platform: "Linux x86_64", userAgent: "Mozilla/5.0 (X11; Linux x86_64)" })).toBe(false);
    expect(isApple({ platform: "", userAgent: "", userAgentData: { platform: "Windows" } })).toBe(false);
  });
});

describe("keyHint: hints name the person's own keys", () => {
  it("leaves hints alone on Apple keyboards", () => {
    expect(keyHint("⌘↵", true)).toBe("⌘↵");
    expect(keyHint("⇧ ⌘ Z", true)).toBe("⇧ ⌘ Z");
  });
  it("says Ctrl on other keyboards, in the order those keyboards use", () => {
    expect(keyHint("⌘↵", false)).toBe("Ctrl+↵");
    expect(keyHint("⌘ ↵", false)).toBe("Ctrl ↵");
    expect(keyHint("⌘ Z / ⇧ ⌘ Z", false)).toBe("Ctrl Z / Ctrl Shift Z");
    expect(keyHint("⌘D, then edit", false)).toBe("Ctrl+D, then edit");
    expect(keyHint("Pinch, or ⌘ scroll", false)).toBe("Pinch, or Ctrl scroll");
    expect(keyHint("⌫", false)).toBe("Backspace");
    expect(keyHint("Then select it and press ⌘↵ to ask.", false)).toBe("Then select it and press Ctrl+↵ to ask.");
  });
  it("leaves no Apple symbol behind", () => {
    for (const t of ["⌘↵", "⌘ ↵", "⇧ ⌘ Z", "⌘ V, or drop a file", "⌫", "⇧ C"]) expect(keyHint(t, false)).not.toMatch(/[⌘⇧⌫]/);
  });
});

import { firstBoardLines, touchOnly } from "../src/keys";

describe("touchOnly: a touch screen with no pointer that hovers", () => {
  const device = (queries: string[]) => (q: string) => queries.includes(q);
  it("is true for a phone", () => {
    expect(touchOnly(device(["(hover: none) and (pointer: coarse)"]))).toBe(true);
  });
  it("is false for a laptop, and for a touch laptop or a tablet with a trackpad", () => {
    expect(touchOnly(device(["(any-pointer: fine)"]))).toBe(false);
    expect(touchOnly(device(["(hover: none) and (pointer: coarse)", "(any-pointer: fine)"]))).toBe(false);
  });
});

describe("firstBoardLines: the first board speaks the device's language", () => {
  it("on a touch screen says tap and names no key", () => {
    const { write, ask } = firstBoardLines(true, false);
    expect(ask).toMatch(/tap ✦ Ask/);
    expect(write).toMatch(/tap/i);
    expect(write + ask).not.toMatch(/[⌘⇧⌫]|Ctrl|press|\([PXC]\)/);
  });
  it("on a keyboard keeps today's lines, in the keyboard's keys", () => {
    expect(firstBoardLines(false, true).ask).toMatch(/End it with a question mark.*press ⌘↵\./);
    expect(firstBoardLines(false, false).ask).toMatch(/press Ctrl\+↵\./);
    expect(firstBoardLines(false, true).write).toBe("Double-click anywhere, or press N. Pink handwriting is you.");
  });
});

describe("firstBoardHint: the first board's hints speak the device it is opened on (item 195)", () => {
  const seed = (name: string) => ({ seed: true, name });
  const desktopMac = firstBoardLines(false, true), desktopPc = firstBoardLines(false, false), phone = firstBoardLines(true, false);
  const oldMac = "Then select it and press ⌘↵ to ask. I answer beside it in a few lines; lavender is me. After that you pick (P), cross out (X) or comment (C), and ask again.";
  const oldPhone = "Then tap it and tap ✦ Ask. I answer beside it in a few lines; lavender is me. After that you pick, cross out or comment, and ask again.";
  it("shows a Mac-made hint in a phone's words", () => {
    expect(firstBoardHint(seed("How to ask"), desktopMac.ask, true, false)).toBe(phone.ask);
    expect(firstBoardHint(seed("How to write"), desktopMac.write, true, false)).toBe(phone.write);
  });
  it("shows a phone-made hint in a desktop's words, with this keyboard's keys", () => {
    expect(firstBoardHint(seed("How to ask"), phone.ask, false, false)).toBe(desktopPc.ask);
    expect(firstBoardHint(seed("How to ask"), desktopPc.ask, false, true)).toBe(desktopMac.ask);
    expect(firstBoardHint(seed("How to write"), phone.write, false, true)).toBe(desktopMac.write);
  });
  it("brings a hint in the wording before the card became the question up to date", () => {
    expect(firstBoardHint(seed("How to ask"), oldMac, false, false)).toBe(desktopPc.ask);
    expect(firstBoardHint(seed("How to ask"), keyHint(oldMac, false), true, false)).toBe(phone.ask);
    expect(firstBoardHint(seed("How to ask"), oldPhone, false, true)).toBe(desktopMac.ask);
  });
  it("tolerates the line break and spacing the stored text may carry", () => {
    expect(firstBoardHint(seed("How to write"), ` ${desktopMac.write}\n`, true, false)).toBe(phone.write);
  });
  it("leaves a hint the person edited as they wrote it", () => {
    expect(firstBoardHint(seed("How to ask"), desktopMac.ask + " Mine.", true, false)).toBeNull();
    expect(firstBoardHint(seed("How to write"), "Double-click to write.", true, false)).toBeNull();
  });
  it("touches only the first board's two hint cards", () => {
    expect(firstBoardHint({ name: "How to ask" }, desktopMac.ask, true, false)).toBeNull();
    expect(firstBoardHint(seed("Write a thought."), desktopMac.write, true, false)).toBeNull();
    expect(firstBoardHint(seed("How to write"), desktopMac.ask, true, false)).toBeNull();
    expect(firstBoardHint(undefined, desktopMac.ask, true, false)).toBeNull();
  });
});
