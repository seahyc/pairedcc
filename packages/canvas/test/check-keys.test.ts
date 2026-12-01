import { describe, expect, it } from "vitest";
import { checkCommitKey, checkReturn } from "../src/learning/check";

// Item 200: Check me from the keyboard. ⌘/Ctrl+↵ in the box commits, and after commit or skip the
// board has focus with what came back selected, so P, X, S or C work straight away.

const key = (k: string, mods: Partial<{ metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean; isComposing: boolean }> = {}) => ({
  key: k, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, isComposing: false, ...mods,
});

describe("the key that commits a Check me box", () => {
  it("is ⌘↵ or Ctrl+↵, as for sending a card", () => {
    expect(checkCommitKey(key("Enter", { metaKey: true }))).toBe(true);
    expect(checkCommitKey(key("Enter", { ctrlKey: true }))).toBe(true);
  });
  it("is not a plain Enter, which starts a new line", () => {
    expect(checkCommitKey(key("Enter"))).toBe(false);
    expect(checkCommitKey(key("Enter", { shiftKey: true }))).toBe(false);
  });
  it("is not taken while an input method is still composing", () => {
    expect(checkCommitKey(key("Enter", { metaKey: true, isComposing: true }))).toBe(false);
  });
  it("is not another key with ⌘ or Ctrl", () => {
    expect(checkCommitKey(key("z", { metaKey: true }))).toBe(false);
    expect(checkCommitKey(key("Enter", { ctrlKey: true, altKey: true }))).toBe(false);
  });
});

describe("what is selected after a check is committed or skipped", () => {
  it("is the answer the check held, now shown again", () => {
    expect(checkReturn({ revealed: ["shape:answer"], checked: "shape:answer", ownSettled: false })).toEqual(["shape:answer"]);
  });
  it("is the held answer for a guess whose answer has come", () => {
    expect(checkReturn({ revealed: ["shape:answer"], checked: "shape:question", ownSettled: false })).toEqual(["shape:answer"]);
  });
  it("is the settled thought it covered", () => {
    expect(checkReturn({ revealed: [], checked: "shape:thought", ownSettled: true })).toEqual(["shape:thought"]);
  });
  it("is nothing for a guess committed before its answer came", () => {
    expect(checkReturn({ revealed: [], checked: "shape:question", ownSettled: false })).toEqual([]);
  });
  it("is nothing for a prompt that checks nothing", () => {
    expect(checkReturn({ revealed: [], checked: undefined, ownSettled: false })).toEqual([]);
  });
});
