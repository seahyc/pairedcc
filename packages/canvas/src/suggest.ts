// P4: suggestions on the board, not in a box. When the person pauses on a selection of their own
// material, at most two faint suggestions are written under it. They are chosen by the same
// starters logic that once filled the question box (`startersFor`), never shown on an agent's
// work, never while typing, and never on top of anything on the board.
import { startersFor } from "./ask-rules";

/** How long a selection must stay still before suggestions are written under it. */
export const SUGGEST_PAUSE_MS = 1200;
/** Never more than two: one obvious next step, and one alternative. */
export const MAX_SUGGESTIONS = 2;

/** What the rules need to know of one selected object. */
export type Selected = {
  type: string;
  text: string;
  /** The words of what it holds (a frame's name and contents, a record's fields, a dataset's or chart's words): read for their language. */
  holds?: string;
  /** Made by the person (their writing, their import, their frame or chart). */
  byPerson: boolean;
  /** A first-board card the person has not written over. */
  untouchedSeed?: boolean;
  /** An ask, an answer, a comment, a caption or a learning prompt: part of a conversation already. */
  conversation?: boolean;
  /** Holds text (a card) but nothing is written in it yet. */
  blank?: boolean;
};

/**
 * The suggestions for a selection, or none. Only the person's own material gets them: one agent
 * object in the selection, a first-board card nobody wrote over, an empty card, or anything that
 * is already part of an ask or a comment, and nothing is suggested.
 */
export function suggestionsFor(selection: readonly Selected[], record = false): string[] {
  if (!selection.length) return [];
  if (selection.some((s) => !s.byPerson || s.untouchedSeed || s.conversation || s.blank)) return [];
  return startersFor(selection, record).slice(0, MAX_SUGGESTIONS);
}

/**
 * The texts of objects in a tree, depth first in the order given, stopping once `limit` texts are
 * found (item 191): a frame holding thousands of cards is not walked whole each time the person
 * pauses on it. `textOf` gives an object's own text, or "" for none.
 */
export function collectTexts(ids: readonly string[], childrenOf: (id: string) => readonly string[], textOf: (id: string) => string, limit: number): string[] {
  const out: string[] = [];
  const walk = (list: readonly string[]) => {
    for (const id of list) {
      if (out.length >= limit) return;
      const text = textOf(id);
      if (text) out.push(text);
      walk(childrenOf(id));
    }
  };
  walk(ids);
  return out;
}

/** A value of at least this many words is prose the person wrote, not a name or a code. */
const PROSE_WORDS = 4;

/**
 * A dataset's words for reading its language (item 180): its title, its column names and the
 * values that are prose. Short values are left out: they are mostly names of places, people or
 * products ("Asunción", "Logroño"), which would make an English table read as Spanish.
 */
export function datasetWords(data: { title: string; columns: readonly { name: string }[]; rows: readonly Record<string, unknown>[] } | undefined, firstRows = 20): string[] {
  if (!data) return [];
  const prose = data.rows.slice(0, firstRows).flatMap((r) =>
    data.columns.flatMap((c) => {
      const v = r[c.name];
      return typeof v === "string" && (v.match(/\p{L}+/gu) ?? []).length >= PROSE_WORDS ? [v] : [];
    }),
  );
  return [data.title, ...data.columns.map((c) => c.name), ...prose];
}

export type Rect = { x: number; y: number; w: number; h: number };

/** Air kept between the suggestions and anything else on the board. */
export const SUGGEST_AIR = 10;
/** Gap from the selection's edge to the suggestions. */
export const SUGGEST_GAP = 14;
/** How far suggestions may slide down past something under the selection before trying beside it. */
const SLIDE = 3;
const STEP = 28;

const hits = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Text size on screen, in px: legible whatever the zoom. */
export const SUGGEST_FONT = 19;
/** Line height on screen, in px; on a touch screen each line is a tap target. */
export const SUGGEST_LINE = 26;
export const SUGGEST_LINE_TOUCH = 34;
/** Page units per screen px: suggestions keep one size on screen at every zoom. */
export const suggestScale = (zoom: number) => 1 / (zoom > 0 ? zoom : 1);

/** Chinese and Japanese characters (and full-width punctuation) take about two Latin letters' room. */
const WIDE = /[ᄀ-ᅟ⺀-〾ぁ-㏿㐀-䶿一-鿿ꥠ-꥿가-힣豈-﫿︰-﹏＀-｠￠-￦]/u;
const columns = (text: string) => [...text].reduce((n, c) => n + (WIDE.test(c) ? 2 : 1), 0);

/** The page-space size the suggestions take: one line each, in the board's handwriting. */
export function suggestSize(texts: readonly string[], opts: { scale?: number; touch?: boolean } = {}): { w: number; h: number } {
  const scale = opts.scale ?? 1, line = opts.touch ? SUGGEST_LINE_TOUCH : SUGGEST_LINE;
  const longest = Math.max(0, ...texts.map((t) => columns(t) + 2));
  return { w: Math.ceil(longest * SUGGEST_FONT * 0.5 + 24) * scale, h: (texts.length * line + 8) * scale };
}

/**
 * Where the suggestions go: under the selection, sliding down a little past something in the
 * way, then beside it on the right. `others` is everything else on the board (not the selection,
 * not a frame it sits in) and the window's own controls, in page units. With a `view`, a spot
 * must lie wholly inside it. Gaps are screen sizes times `scale`. Returns null when there is no
 * clear place nearby: then nothing is shown, because a suggestion must never cover anything.
 */
export function suggestSpot(
  selection: Rect,
  size: { w: number; h: number },
  others: readonly Rect[],
  opts: { under?: number; view?: Rect; scale?: number; room?: { w: number; h: number }; chrome?: readonly Rect[] } = {},
): { x: number; y: number } | null {
  const scale = opts.scale ?? 1, air = SUGGEST_AIR * scale, gap = SUGGEST_GAP * scale, step = STEP * scale, view = opts.view;
  // The suggestions must fit the window and keep off its controls; the card one becomes (`room`,
  // board-sized) must only keep off objects, since the view can follow it once it is made.
  const room = { w: Math.max(size.w, opts.room?.w ?? 0), h: Math.max(size.h, opts.room?.h ?? 0) };
  const around = (x: number, y: number, s: { w: number; h: number }) => ({ x: x - air, y: y - air, w: s.w + 2 * air, h: s.h + 2 * air });
  const clear = (x: number, y: number) => {
    if (view && (x < view.x || y < view.y || x + size.w > view.x + view.w || y + size.h > view.y + view.h)) return false;
    if ((opts.chrome ?? []).some((c) => hits(around(x, y, size), c))) return false;
    return !others.some((o) => hits(around(x, y, room), o));
  };
  const below = selection.y + selection.h + gap + (opts.under ?? 0);
  // Under the selection from its left edge; failing that, slid right past a window control in the
  // way (a phone's tool strip over a record wider than the window, item 193), still starting under
  // the selection.
  const xs = [selection.x, ...(opts.chrome ?? []).map((c) => c.x + c.w + air)]
    .filter((x, i) => i === 0 || (x > selection.x && x < selection.x + selection.w));
  for (let i = 0; i <= SLIDE; i++) for (const x of xs) if (clear(x, below + i * step)) return { x, y: below + i * step };
  const right = selection.x + selection.w + gap;
  for (let i = 0; i <= SLIDE; i++) if (clear(right, selection.y + i * step)) return { x: right, y: selection.y + i * step };
  return null;
}

/**
 * Where the suggestions go and how many are shown: both if they fit, else the first alone, each
 * with room beside them for the card a click makes. Failing that (a record in a stack, item 185),
 * the same without that room: the suggestions still cover nothing, and the card a click makes
 * goes to a clear spot of its own beside the selection (`cardHere: false`). Null when nothing fits.
 */
export function placeSuggestions(
  selection: Rect,
  texts: readonly string[],
  others: readonly Rect[],
  opts: { under?: number; view?: Rect; scale?: number; room?: { w: number; h: number }; chrome?: readonly Rect[]; touch?: boolean } = {},
): { texts: string[]; x: number; y: number; w: number; h: number; cardHere: boolean } | null {
  const tries = [texts.slice(), texts.slice(0, 1)].filter((t, i) => t.length && (i === 0 || texts.length > 1));
  for (const cardHere of [true, false]) {
    for (const shown of tries) {
      const size = suggestSize(shown, { scale: opts.scale, touch: opts.touch });
      const spot = suggestSpot(selection, size, others, { ...opts, room: cardHere ? opts.room : undefined });
      if (spot) return { texts: shown, ...spot, ...size, cardHere };
    }
  }
  return null;
}

/**
 * How far to move the view (page units; positive moves it right or down) so `box` is in it with a
 * margin, panning just enough and never zooming (item 194). A box bigger than the view shows its
 * top-left corner first.
 */
export function panToShow(box: Rect, view: Rect, margin = 0): { dx: number; dy: number } {
  const axis = (start: number, size: number, vStart: number, vSize: number) => {
    if (size + 2 * margin > vSize) return start - margin - vStart;
    if (start + size + margin > vStart + vSize) return start + size + margin - (vStart + vSize);
    if (start - margin < vStart) return start - margin - vStart;
    return 0;
  };
  return { dx: axis(box.x, box.w, view.x, view.w), dy: axis(box.y, box.h, view.y, view.h) };
}

/** A key for "this selection, as it stands": suggestions are offered once per selection. */
export const selectionKey = (ids: readonly string[]) => [...ids].sort().join(",");
