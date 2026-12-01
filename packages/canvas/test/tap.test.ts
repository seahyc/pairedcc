import { describe, expect, it, vi } from "vitest";
import { TAP_SLOP, isTap, tapHandlers, type TapStore } from "../src/tap";

// Item 209: a touch over the board never becomes a click, so buttons drawn on the board recognise
// a tap themselves (the finger lifts where it landed); mouse, keys and screen readers use click.
const el = {}, other = {};
const ev = (over: Partial<{ pointerType: string; pointerId: number; clientX: number; clientY: number; currentTarget: object }> = {}) => ({
  pointerType: "touch", pointerId: 1, clientX: 100, clientY: 100, currentTarget: el, stopPropagation: vi.fn(), preventDefault: vi.fn(), ...over,
});
const setup = (now = { t: 1000 }) => {
  const store: TapStore = { current: null, last: null };
  const act = vi.fn();
  return { store, act, h: tapHandlers(store, act, () => now.t), now };
};

describe("a tap on a button drawn on the board", () => {
  it("is a tap when the finger lifts within the slop of where it landed", () => {
    expect(isTap({ id: 1, x: 0, y: 0 }, { pointerId: 1, clientX: TAP_SLOP - 1, clientY: 0 })).toBe(true);
    expect(isTap({ id: 1, x: 0, y: 0 }, { pointerId: 1, clientX: TAP_SLOP + 1, clientY: 0 })).toBe(false);
    expect(isTap({ id: 1, x: 0, y: 0 }, { pointerId: 2, clientX: 0, clientY: 0 })).toBe(false);
  });
  it("a touch tap acts once, and the board never sees its press", () => {
    const { h, act } = setup();
    const down = ev();
    h.onPointerDown(down);
    h.onPointerUp(ev());
    expect(act).toHaveBeenCalledTimes(1);
    expect(down.stopPropagation).toHaveBeenCalled();
  });
  it("a pen tap acts too", () => {
    const { h, act } = setup();
    h.onPointerDown(ev({ pointerType: "pen" }));
    h.onPointerUp(ev({ pointerType: "pen" }));
    expect(act).toHaveBeenCalledTimes(1);
  });
  it("a swipe that starts on the button does nothing", () => {
    const { h, act } = setup();
    h.onPointerDown(ev());
    h.onPointerMove(ev({ clientX: 100 + TAP_SLOP + 5 }));
    h.onPointerUp(ev());
    expect(act).not.toHaveBeenCalled();
  });
  it("a cancelled touch (the board took it for a pan) does nothing", () => {
    const { h, act } = setup();
    h.onPointerDown(ev());
    h.onPointerCancel();
    h.onPointerUp(ev());
    expect(act).not.toHaveBeenCalled();
  });
  it("a finger that lifts on another button does not act on this one", () => {
    const { h, act } = setup();
    h.onPointerDown(ev());
    h.onPointerUp(ev({ currentTarget: other }));
    expect(act).not.toHaveBeenCalled();
  });
  it("a mouse press does not act; its click does, once", () => {
    const { h, act } = setup();
    h.onPointerDown(ev({ pointerType: "mouse" }));
    h.onPointerUp(ev({ pointerType: "mouse" }));
    expect(act).not.toHaveBeenCalled();
    h.onClick(ev({ pointerType: "mouse" }));
    expect(act).toHaveBeenCalledTimes(1);
  });
  it("a click a browser makes from the same tap does not act a second time", () => {
    const { h, act, now } = setup();
    h.onPointerDown(ev());
    h.onPointerUp(ev());
    now.t += 50;
    h.onClick(ev());
    expect(act).toHaveBeenCalledTimes(1);
  });
  it("a click from the keyboard later still acts", () => {
    const { h, act, now } = setup();
    h.onPointerDown(ev());
    h.onPointerUp(ev());
    now.t += 5000;
    h.onClick(ev());
    expect(act).toHaveBeenCalledTimes(2);
  });
});

describe("what the action is told", () => {
  it("a tap and a pointer click are not from a key; a click with no pointer detail (Enter, Space) is", () => {
    const { h, act, now } = setup();
    h.onPointerDown(ev());
    h.onPointerUp(ev());
    expect(act).toHaveBeenLastCalledWith(false);
    now.t += 5000;
    h.onClick({ ...ev({ pointerType: "mouse" }), detail: 1 });
    expect(act).toHaveBeenLastCalledWith(false);
    h.onClick({ ...ev(), detail: 0 });
    expect(act).toHaveBeenLastCalledWith(true);
  });
});
