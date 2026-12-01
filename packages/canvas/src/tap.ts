/**
 * Item 209: a touch over the board never becomes a click (the board takes the touch for its own
 * gestures), so a button drawn on the board recognises a tap itself: a finger or pen that lifts
 * where it landed, on the same button. A swipe that starts on it does nothing. Mouse, keyboard and
 * screen readers act through click, as before; a click a browser does make from the same tap is
 * not acted on twice.
 */
export const TAP_SLOP = 10;
/** A click this soon after a tap on the same button is that tap's own click. */
const TAP_CLICK_MS = 600;

export type TapStart = { id: number; x: number; y: number };
type PointerLike = { pointerId: number; clientX: number; clientY: number };
type Ev = PointerLike & { pointerType: string; currentTarget: unknown; stopPropagation(): void };
export type TapStore = { current: (TapStart & { el: unknown }) | null; last: { el: unknown; at: number } | null };

/** The finger lifted within the slop of where it landed. */
export function isTap(start: TapStart, end: PointerLike, slop = TAP_SLOP) {
  return start.id === end.pointerId && Math.hypot(end.clientX - start.x, end.clientY - start.y) <= slop;
}

/**
 * Handlers for a button drawn on the board; `store` may be shared by every button of one layer.
 * `act` is told whether it came from a key: a click with no pointer detail (Enter or Space).
 */
export function tapHandlers(store: TapStore, act: (byKey: boolean) => void, now: () => number = Date.now) {
  return {
    onPointerDown(e: Ev) {
      e.stopPropagation();
      store.current = e.pointerType === "mouse" ? null : { id: e.pointerId, x: e.clientX, y: e.clientY, el: e.currentTarget };
    },
    onPointerMove(e: Ev) {
      const t = store.current;
      if (t && t.id === e.pointerId && !isTap(t, e)) store.current = null;
    },
    onPointerCancel() {
      store.current = null;
    },
    onPointerUp(e: Ev) {
      const t = store.current;
      store.current = null;
      if (!t || t.el !== e.currentTarget || !isTap(t, e)) return;
      store.last = { el: e.currentTarget, at: now() };
      act(false);
    },
    onClick(e: { currentTarget: unknown; detail?: number; stopPropagation(): void }) {
      e.stopPropagation();
      const last = store.last;
      if (last && last.el === e.currentTarget && now() - last.at < TAP_CLICK_MS) return;
      act(e.detail === 0);
    },
  };
}
