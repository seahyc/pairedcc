import type { Editor } from "tldraw";

// A board saved on one screen and opened on another (board sync, a new tab, a phone) keeps
// its objects where the first screen's view was, so it can open on an empty view. When none
// of the page's objects is in view, frame them, never zooming in past 100%.

type Box = { x: number; y: number; w: number; h: number };

const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** True when there are objects and not one of them is even partly in view. */
export function needsReframe(view: Box, objects: readonly Box[]) {
  return objects.length > 0 && !objects.some((o) => overlaps(o, view));
}

/**
 * The objects that decide whether a board is "in view": visible top-level ones. A frame stands
 * for its children (which it may clip), and a result hidden behind a learning prompt does not count.
 */
export function framingCandidates<S extends { parentId: string }>(shapes: readonly S[], pageId: string, isHidden: (s: S) => boolean) {
  return shapes.filter((s) => s.parentId === pageId && !isHidden(s));
}

/** Room the ✦ on an agent's heading or caption takes left of its card (style.css `.scratch-spark`). */
export const MARK_ROOM = 22;
/** Screen pixels kept between the board and each edge of the canvas, or the tool strip. */
export const EDGE_MARGIN = 16;

/**
 * The tool strip's right and bottom edges, in screen pixels from the canvas's top-left corner, and
 * `floor`: where the undo and zoom bars along the canvas's bottom begin (item 271), when shown.
 */
export type Strip = { right: number; bottom: number; floor?: number };

/** The controls along the canvas's bottom edge: undo and redo, and the zoom bar. */
const BOTTOM_BARS = ".bottom-left, .zoom-controls";

export function toolStrip(editor: Editor): Strip | undefined {
  if (typeof document === "undefined") return undefined;
  const strip = document.querySelector(".tool-strip")?.getBoundingClientRect();
  if (!strip || strip.width === 0) return undefined;
  const canvas = editor.getContainer().getBoundingClientRect();
  const bars = [...document.querySelectorAll(BOTTOM_BARS)].map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0 && r.top > canvas.top + canvas.height / 2);
  const floor = bars.length ? Math.min(...bars.map((r) => r.top)) - canvas.top : undefined;
  return { right: Math.max(0, strip.right - canvas.left), bottom: Math.max(0, strip.bottom - canvas.top), ...(floor === undefined ? {} : { floor }) };
}

/** The room left for the board: right of the strip, or below it, and above the bottom bars. */
type Room = { left: number; top: number; w: number; h: number };
const rooms = (screen: { w: number; h: number }, strip?: Strip): Room[] => {
  const bottom = Math.min(screen.h, strip?.floor ?? screen.h);
  const room = (left: number, top: number) => ({ left, top, w: screen.w - left - EDGE_MARGIN, h: bottom - top - EDGE_MARGIN });
  const right = room((strip?.right ?? 0) + EDGE_MARGIN, EDGE_MARGIN);
  return strip ? [right, room(EDGE_MARGIN, strip.bottom + EDGE_MARGIN)] : [right];
};
/** The box with room for the ✦ marks left of its cards. */
const marked = (b: Box) => ({ x: b.x - MARK_ROOM, y: b.y, w: b.w + MARK_ROOM, h: b.h });
const zoomIn = (b: Box, r: Room) => Math.max(0.05, Math.min(1, r.w / b.w, r.h / b.h));
/** The room that shows `b` larger, and the zoom it shows it at. Later rooms win only when larger. */
const bestRoom = (b: Box, screen: { w: number; h: number }, strip?: Strip) =>
  rooms(screen, strip).reduce<{ room: Room; z: number } | undefined>((best, room) => {
    const z = zoomIn(b, room);
    return best && best.z >= z ? best : { room, z };
  }, undefined)!;

/**
 * The camera that shows `bounds` (page units) whole in the canvas (`screen`, pixels), clear of the
 * tool strip, with the ✦ marks left of the cards and a margin on every side, never past 100%.
 * The board goes right of the strip or below it, whichever shows it larger.
 * tldraw's camera: screen = (page + camera) * z.
 */
export function fitCamera(bounds: Box, screen: { w: number; h: number }, strip?: Strip) {
  const b = marked(bounds);
  const { room, z } = bestRoom(b, screen, strip);
  // Centred in the room that is left over.
  const sx = room.left + (room.w - b.w * z) / 2, sy = room.top + (room.h - b.h * z) / 2;
  return { x: sx / z - b.x, y: sy / z - b.y, z };
}

/**
 * The smallest zoom a reframe shows the board at: a card's 16 px words at 11 px or more (item 211).
 * Below it a phone showed a 1440 board's cards at about 7 px, to be pinched before it could be read.
 */
export const READABLE_ZOOM = 0.7;
/** How far (page units) an object may stand from the newest one and still be shown with it. */
export const NEXT_TO = 120;

/** When the person or an agent last wrote, answered or marked an object: the newest time it carries. */
export function lastTouched(meta: Record<string, unknown>): number | undefined {
  const ask = meta.ask && typeof meta.ask === "object" ? (meta.ask as Record<string, unknown>).askedAt : undefined;
  const times = [meta.createdAt, meta.updatedAt, meta.answeredAt, meta.markedAt, meta.settledAt, ask].filter((t): t is number => typeof t === "number" && Number.isFinite(t));
  return times.length ? Math.max(...times) : undefined;
}

const gapBetween = (a: Box, b: Box) => Math.hypot(Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w)), Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h)));
const unionOf = (a: Box, b: Box): Box => {
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
};

/**
 * The camera a reframe uses (item 211). The whole page (`page`) when it fits at a readable zoom,
 * as `fitCamera` frames it. Otherwise the object last touched (`at`; the top-left one in reading
 * order when none has a time), with what stands next to it, nearest first, for as long as all of
 * it still reads at `READABLE_ZOOM` or more. An object too big to read whole shows its top-left
 * corner at that zoom, in the room `fitCamera` would choose for it.
 */
export function reframeCamera(page: Box, objects: readonly (Box & { at?: number })[], screen: { w: number; h: number }, strip?: Strip) {
  const whole = fitCamera(page, screen, strip);
  if (whole.z >= READABLE_ZOOM || objects.length === 0) return whole;
  const timed = objects.filter((o) => o.at !== undefined);
  const anchor = timed.length
    ? timed.reduce((a, b) => (b.at! > a.at! ? b : a))
    : objects.reduce((a, b) => (b.y < a.y - 0.5 || (Math.abs(b.y - a.y) <= 0.5 && b.x < a.x) ? b : a));
  const readable = (b: Box) => bestRoom(marked(b), screen, strip).z >= READABLE_ZOOM;
  if (!readable(anchor)) {
    const b = marked(anchor), { room } = bestRoom(b, screen, strip);
    return { x: room.left / READABLE_ZOOM - b.x, y: room.top / READABLE_ZOOM - b.y, z: READABLE_ZOOM };
  }
  let shown: Box = anchor;
  const near = objects.filter((o) => o !== anchor && gapBetween(o, anchor) <= NEXT_TO).sort((a, b) => gapBetween(a, anchor) - gapBetween(b, anchor));
  for (const o of near) {
    const more = unionOf(shown, o);
    if (readable(more)) shown = more;
  }
  return fitCamera(shown, screen, strip);
}

/**
 * The camera for one box that should be read (item 237, an import's first view): the whole box when
 * it reads at `READABLE_ZOOM` or more (never past 100%), else its top-left corner at that zoom, clear
 * of the tool strip. The rule `reframeCamera` keeps for an object too big to read whole.
 */
export function readableCamera(box: Box, screen: { w: number; h: number }, strip?: Strip) {
  return reframeCamera(box, [box], screen, strip);
}

/** The page's visible top-level objects as boxes, each with when it was last touched. */
function framingObjects(editor: Editor) {
  return framingCandidates(editor.getCurrentPageShapes(), editor.getCurrentPageId(), (s) => editor.isShapeHidden(s)).flatMap((s) => {
    const b = editor.getShapePageBounds(s);
    if (!b) return [];
    // A frame was last touched when anything inside it was.
    const inside = [s, ...[...editor.getShapeAndDescendantIds([s.id])].flatMap((id) => editor.getShape(id) ?? [])];
    const times = inside.map((d) => lastTouched(d.meta)).filter((t): t is number => t !== undefined);
    return [{ x: b.x, y: b.y, w: b.w, h: b.h, at: times.length ? Math.max(...times) : undefined }];
  });
}

/**
 * Frame a board just opened (the tour, a board file) where it can be read, whatever was in view
 * (item 225): the whole page when it reads at 0.7 or more, else a readable part of it. `fromStart`
 * starts from the top-left object in reading order (the tour's first frame) rather than the one
 * last touched.
 */
export function showReadable(editor: Editor, opts: { fromStart?: boolean } = {}) {
  const bounds = editor.getCurrentPageBounds();
  if (!bounds) return false;
  const objects = framingObjects(editor).map((o) => (opts.fromStart ? { x: o.x, y: o.y, w: o.w, h: o.h } : o));
  editor.setCamera(reframeCamera(bounds, objects, editor.getViewportScreenBounds(), toolStrip(editor)), { immediate: true });
  return true;
}

/**
 * Fit everything (the zoom bar's button, Shift 1) or the selection (Shift 2) by the canvas's own
 * rule (item 227): whole, clear of the tool strip, with a margin, zoomed out as far as needed but
 * never past 100% (tldraw's own fits took a first board to 296%).
 */
export function fitInView(editor: Editor, which: "page" | "selection") {
  const bounds = which === "page" ? editor.getCurrentPageBounds() : editor.getSelectionPageBounds();
  if (!bounds) return false;
  editor.setCamera(fitCamera(bounds, editor.getViewportScreenBounds(), toolStrip(editor)), { animation: { duration: 180 } });
  return true;
}

/**
 * Frame a board file just opened (Menu → Open board file, item 225) where it can be read, from what
 * was last touched. Loading a snapshot replaces tldraw's instance record, the window's size
 * included: until tldraw measures the canvas again a moment later, it believes the window is the
 * one the file was saved in, and a camera set on that size shows a phone the wrong part of the
 * board. So the canvas is measured first.
 */
export function showOpenedBoard(editor: Editor) {
  editor.updateViewportScreenBounds(editor.getContainer());
  return showReadable(editor);
}

export function bringContentIntoView(editor: Editor) {
  const objects = framingObjects(editor);
  if (!needsReframe(editor.getViewportPageBounds(), objects)) return false;
  const bounds = editor.getCurrentPageBounds();
  if (!bounds) return false;
  const screen = editor.getViewportScreenBounds();
  editor.setCamera(reframeCamera(bounds, objects, screen, toolStrip(editor)), { immediate: true });
  return true;
}
