/**
 * The loop without a pointer: where a card written from the keyboard goes, and which object
 * Tab lands on first. Pure so the rules are tested without a browser.
 */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const GAP = 24;
const STEP = 40;
/** How many steps past the view N then Enter looks for room when none is in view. */
const OUTSIDE_RINGS = 25;

const clear = (a: Box, b: Box, gap: number) =>
  a.x + a.w + gap <= b.x || b.x + b.w + gap <= a.x || a.y + a.h + gap <= b.y || b.y + b.h + gap <= a.y;
const inside = (a: Box, view: Box) => a.x >= view.x && a.y >= view.y && a.x + a.w <= view.x + view.w && a.y + a.h <= view.y + view.h;

/** The narrowest a card written from the keyboard is made to fit a narrow view (item 212). */
export const KEY_CARD_MIN_W = 160;
/** Room kept under a keyboard card: a second line of words (34 px) and its ask's state line (51 px and a gap). */
export const KEY_CARD_BELOW = 96;

/**
 * Which card N then Enter writes under: the one last selected, while any of it is in `view`
 * (item 242). Writing continues down the column even when that card's bottom has slipped below
 * the view, as the first thought on a phone's full first board does; requiring it wholly in view
 * sent the next card to the nearest clear spot from the view's middle, beside the board, and the
 * pan to it took the board off screen. A card wholly off screen is not followed.
 */
export function keyboardAnchor(near: Box | undefined, view: Box): Box | undefined {
  return near && !clear(near, view, 0) ? near : undefined;
}

/**
 * Where N then Enter puts a new card: wholly in `view`, clear of every other object by a
 * gap, as close as possible to just under `near` (the object last selected) or else to the
 * middle of the view. In a view narrower than the card (a phone, beside the tool strip) the
 * card is narrowed to fit, and `w` says how wide (item 212). With no clear room in view, the
 * nearest clear spot outside it, never on top of anything; the caller brings it into view.
 * `below` keeps that much room clear under the card as well.
 */
export function keyboardCardSpot(view: Box, others: Box[], size: { w: number; h: number }, near?: Box, below = 0): { x: number; y: number; w?: number } {
  const w = Math.min(size.w, Math.max(KEY_CARD_MIN_W, Math.floor(view.w)));
  // `below`: room kept clear under the card for it to grow and for its ask's state line (item 212).
  const card = { w, h: size.h + below };
  const narrowed = w !== size.w ? { w } : {};
  const start = near
    ? { x: near.x, y: near.y + near.h + GAP }
    : { x: view.x + (view.w - card.w) / 2, y: view.y + (view.h - size.h) / 2 };
  const ranked = (reach: number) => {
    const candidates: { x: number; y: number; d: number }[] = [];
    for (let i = -reach; i <= reach; i++)
      for (let j = -reach; j <= reach; j++) {
        // Prefer going down and right of the start, the way writing continues.
        const d = Math.hypot(i, j) + (j < 0 ? 0.5 : 0) + (i < 0 ? 0.25 : 0);
        candidates.push({ x: start.x + i * STEP, y: start.y + j * STEP, d });
      }
    return candidates.sort((a, b) => a.d - b.d);
  };
  const free = (c: { x: number; y: number }) => others.every((o) => clear({ x: c.x, y: c.y, ...card }, o, GAP));
  // Straight under the card last written, when that is clear and starts in view: writing continues
  // down the column and the caller brings the rest of the card in. Requiring it wholly in view sent
  // the next thought in a short window (1024 x 768) to the top of the view, above the ones it
  // follows (item 280).
  if (near && free(start) && start.x >= view.x && start.x + card.w <= view.x + view.w && start.y >= view.y && start.y < view.y + view.h)
    return { x: start.x, y: start.y, ...narrowed };
  const reach = Math.ceil(Math.max(view.w, view.h) / STEP);
  // The card itself must be in view; the room under it must only be clear. It may run past the
  // view's bottom, where the ask's own pan brings the state line in (item 260): requiring it in view
  // sent a thought written low on the board to the left of the card it follows.
  const best = ranked(reach).find((c) => inside({ x: c.x, y: c.y, w: card.w, h: size.h }, view) && free(c));
  // Down the column of the card last written: the first clear spot straight under it that starts in
  // view, unless a spot in view is more than a step nearer; the caller brings the rest of the card
  // in. Requiring it wholly in view sent the next thought in a short window (1024 x 768) to the top
  // of the view, above the ones it follows (item 280), and a question written under answered ones
  // two steps left each time, a staircase towards the tool strip (item 288).
  if (near && start.x >= view.x && start.x + card.w <= view.x + view.w)
    for (let j = 0; j <= reach; j++) {
      const c = { x: start.x, y: start.y + j * STEP };
      if (c.y >= view.y + view.h || (best && j > best.d + 1)) break;
      if (c.y >= view.y && free(c)) return { ...c, ...narrowed };
    }
  if (best) return { x: best.x, y: best.y, ...narrowed };
  // No clear room in view: the nearest clear spot anywhere close, rather than on top of something.
  // A fixed number of rings past the view, so a zoomed-out view of a crowded board stays quick.
  for (const c of ranked(reach + OUTSIDE_RINGS)) if (free(c)) return { x: c.x, y: c.y, ...narrowed };
  return { x: view.x + (view.w - card.w) / 2, y: view.y + (view.h - card.h) / 2, ...narrowed };
}

/**
 * The first Tab stop when nothing is selected: the first object in reading order that is
 * wholly on screen, else the first partly on screen, else the first of all.
 */
export function firstTabStop<T extends { id: string; box: Box }>(list: T[], view: Box): string | undefined {
  const touches = (b: Box) => !clear(b, view, 0);
  return (list.find((o) => inside(o.box, view)) ?? list.find((o) => touches(o.box)) ?? list[0])?.id;
}

/** One selected object, as a screen reader needs it. */
export interface Stop {
  kind: "card" | "ask" | "answer" | "comment" | "other";
  /** For "answer": the agent asked a clarifying question back instead. */
  question?: boolean;
  /** Who made it: the person ("Human") or the agent's name. */
  author: string;
  human: boolean;
  text: string;
  /** For "other": the object's name, such as "Frame: Pricing". */
  name?: string;
  mark?: "picked" | "rejected";
  ask?: { state: string; agent?: string };
  index?: number;
  total?: number;
}

const SAY_MAX = 140;
const sentence = (text: string) => (/[.?!…]$/.test(text) ? text : `${text}.`);
function clipWords(text: string) {
  const plain = text.replace(/\s+/g, " ").trim();
  if (plain.length <= SAY_MAX) return plain;
  const cut = plain.slice(0, SAY_MAX);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), SAY_MAX / 2)).trimEnd()}…`;
}
const askState: Record<string, (agent?: string) => string> = {
  waiting: () => "Waiting for an agent.",
  working: (agent) => `${agent ?? "An agent"} is working on it.`,
  answered: (agent) => `Answered by ${agent ?? "an agent"}.`,
  failed: () => "It failed; Retry is under it.",
};

/**
 * What is said when one object is selected: who made it and what kind of thing it is, its
 * text, its state (an ask's progress, picked or crossed out) and its place in the Tab order.
 * Finding 4 for the ear: whose is what, and what state it is in.
 */
export function stopAnnouncement(stop: Stop): string {
  const body = clipWords(stop.text) || "(empty)";
  const lead =
    stop.kind === "ask" ? (stop.human ? "Your ask" : `Ask from ${stop.author}`)
    : stop.kind === "answer" ? `${stop.author} ${stop.question ? "asks back" : "answered"}`
    : stop.kind === "comment" ? (stop.human ? "Your comment" : `Note from ${stop.author}`)
    : stop.kind === "card" ? (stop.human ? "You wrote" : `${stop.author} wrote`)
    : undefined;
  const parts = [sentence(lead ? `${lead}: ${body}` : stop.name || body)];
  const state = stop.ask && askState[stop.ask.state];
  if (state) parts.push(state(stop.ask?.agent));
  if (stop.mark) parts.push(stop.mark === "picked" ? "Picked." : "Crossed out.");
  if (stop.index && stop.total) parts.push(`${stop.index} of ${stop.total}.`);
  return parts.join(" ");
}

/** What is said for a selection of several objects (one object is a `stopAnnouncement`). */
export function selectionAnnouncement(ids: string[]): string {
  return ids.length > 1 ? `${ids.length} objects selected.` : "";
}

/**
 * The Tab order with a folded thread's answers straight after its question. A folded thread is
 * open only while the person is on it, so reaching its answers by reading order (with something
 * else in between) would fold it away first; its answers are visited before moving on.
 */
export function keepThreadsTogether<T extends { id: string; replyTo?: string }>(stops: readonly T[], folded: (askId: string) => boolean): T[] {
  const replies = new Map<string, T[]>();
  for (const s of stops) if (s.replyTo && folded(s.replyTo)) replies.set(s.replyTo, [...(replies.get(s.replyTo) ?? []), s]);
  const moved = new Set([...replies.values()].flat().map((s) => s.id));
  return stops.flatMap((s) => (moved.has(s.id) ? [] : [s, ...(replies.get(s.id) ?? [])]));
}

/** The parts of a key press the type-to-write rules read. */
export interface KeyPress {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  isComposing?: boolean;
}

/** One printable character (a letter, digit, mark or emoji), not a named key such as "Enter". */
const printable = (k: KeyPress) =>
  !k.metaKey && !k.ctrlKey && !k.altKey && !k.isComposing && [...k.key].length === 1 && k.key.trim() !== "";

/**
 * Pressing N and typing writes the thought (item 247). With the Write tool armed and no card
 * being written, a printable key starts a card where N then Enter would and becomes its first
 * letter, rather than firing the shortcut that letter has. Esc, Enter, Tab, space, arrows and
 * keys with ⌘, Ctrl or Alt keep what they do; so does a key inside an input method's composition.
 */
export function startsCardByTyping(k: KeyPress, tool: string): boolean {
  return tool === "card" && printable(k);
}

/**
 * The text typed so far while a card started by typing is opening, before its text editor
 * takes the keyboard: letters and spaces add on, Backspace takes back the last character.
 * Undefined for a key it does not keep, which then does what it does now.
 */
export function typedWhileOpening(pending: string, k: KeyPress): string | undefined {
  if (k.metaKey || k.ctrlKey || k.altKey || k.isComposing) return undefined;
  if (k.key === "Backspace") return [...pending].slice(0, -1).join("");
  if (k.key === " ") return pending + " ";
  return printable(k) ? pending + k.key : undefined;
}
