import { richTextPlain } from "./operations";
import { clip } from "./text";

// What changed between two kept versions of a board, in a few words, for the "Earlier
// versions" dialog (item 297): a person picks a version by what it held ("You wrote “Which
// bread…”", "Walker answered “Which bread…” with 3 options") rather than by its time and
// revision number. Pure, over the saved snapshots, so it is unit-tested in
// test/history-changes.test.ts.

type Rec = {
  id?: unknown;
  typeName?: unknown;
  type?: unknown;
  x?: unknown;
  y?: unknown;
  rotation?: unknown;
  parentId?: unknown;
  props?: Record<string, unknown>;
  meta?: Record<string, unknown>;
};
export type BoardRecords = { store: Record<string, unknown> } | null | undefined;

const QUOTE = 28;
const PERSON = "Human";

function shapesOf(snapshot: BoardRecords) {
  const out = new Map<string, Rec>();
  const store = snapshot?.store;
  if (!store || typeof store !== "object") return out;
  for (const value of Object.values(store)) {
    const r = value as Rec;
    if (r && typeof r === "object" && r.typeName === "shape" && typeof r.id === "string") out.set(r.id, r);
  }
  return out;
}

const meta = (r: Rec) => (r.meta && typeof r.meta === "object" ? r.meta : {});
const props = (r: Rec) => (r.props && typeof r.props === "object" ? r.props : {});

function textOf(r: Rec) {
  const p = props(r);
  const text = p.richText !== undefined ? richTextPlain(p.richText) : typeof p.text === "string" ? p.text : "";
  return text.replace(/\s+/g, " ").trim();
}

/** The first words in curly quotes, cut at a word where one is near: “Which bread should…”. */
export function quoteWords(text: string, max = QUOTE) {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return `“${flat}”`;
  const cut = clip(flat, max);
  const space = cut.lastIndexOf(" ");
  return `“${(space > max * 0.5 ? cut.slice(0, space) : cut).replace(/[\s,.;:!?·-]+$/, "")}…”`;
}

/** Arrows the canvas draws itself (a comment's or an ask's link) are part of what they join. */
const drawnByCanvas = (r: Rec) => r.type === "arrow" && (typeof meta(r).relation === "string" || typeof meta(r).fromId === "string");

function what(r: Rec) {
  const text = textOf(r);
  const name = typeof meta(r).name === "string" ? (meta(r).name as string) : "";
  if (text) return quoteWords(text);
  if (r.type === "frame") return name ? quoteWords(name) : "a frame";
  if (r.type === "draw" || r.type === "highlight") return "a drawing";
  if (r.type === "image") return "an image";
  if (r.type === "arrow") return "an arrow";
  if (r.type === "line") return "a line";
  return "a shape";
}

function by(r: Rec): { person: true } | { person: false; agent: string } {
  const m = meta(r);
  const tone = props(r).tone;
  if (m.seed === true) return { person: false, agent: "" };
  const author = typeof m.author === "string" ? m.author : typeof m.createdBy === "string" ? m.createdBy : "";
  if (author === PERSON || tone === "human" || (!author && tone !== "agent")) return { person: true };
  return { person: false, agent: author };
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const stable = (v: unknown) => JSON.stringify(v ?? null);

function markOf(r: Rec) {
  const m = meta(r);
  return m.mark === "picked" || m.mark === "rejected" ? m.mark : undefined;
}

/**
 * Up to two short phrases for what changed from `before` to `after`, most telling first, and
 * how many more kinds of change there were. `before` is null for a board's first version.
 */
export function changePhrases(before: BoardRecords, after: BoardRecords): { phrases: string[]; more: number } {
  const was = shapesOf(before);
  const now = shapesOf(after);
  const phrases: string[] = [];

  const added = [...now.values()].filter((r) => !was.has(r.id as string) && !drawnByCanvas(r));
  const removed = [...was.values()].filter((r) => !now.has(r.id as string) && !drawnByCanvas(r));

  const seeds = added.filter((r) => meta(r).seed === true);
  if (seeds.length && seeds.length === added.length && !was.size) phrases.push("The first board");

  const mine = added.filter((r) => meta(r).seed !== true && by(r).person);
  if (mine.length === 1) phrases.push(mine[0].type === "draw" ? "You drew on the board" : `You wrote ${what(mine[0])}`);
  else if (mine.length) phrases.push(`You wrote ${count(mine.length, "thing")}`);

  // An agent's additions, by agent: answers to one question read as an answer to it.
  const agents = new Map<string, Rec[]>();
  for (const r of added) {
    const who = by(r);
    if (meta(r).seed === true || who.person) continue;
    agents.set(who.agent, [...(agents.get(who.agent) ?? []), r]);
  }
  for (const [agent, rs] of agents) {
    const name = agent || "An agent";
    const questions = new Set(rs.map((r) => meta(r).replyTo ?? meta(r).targetId));
    const asked = rs.every((r) => typeof meta(r).answered === "string") && questions.size === 1 ? (meta(rs[0]).answered as string) : undefined;
    if (asked) phrases.push(`${name} answered ${quoteWords(asked)}${rs.length > 1 ? ` with ${rs.length} options` : ""}`);
    else phrases.push(rs.length === 1 ? `${name} added ${what(rs[0])}` : `${name} added ${count(rs.length, "thing")}`);
  }

  const edited: Rec[] = [];
  const picked: Rec[] = [];
  const crossed: Rec[] = [];
  const unmarked: Rec[] = [];
  const settled: Rec[] = [];
  const unsettled: Rec[] = [];
  const sent: Rec[] = [];
  let moved = 0;
  let other = 0;
  for (const [id, r] of now) {
    const old = was.get(id);
    if (!old || drawnByCanvas(r)) continue;
    let changed = false;
    if (textOf(old) !== textOf(r)) (edited.push(r), (changed = true));
    const mark = markOf(r);
    if (mark !== markOf(old)) {
      (mark === "picked" ? picked : mark === "rejected" ? crossed : unmarked).push(r);
      changed = true;
    }
    const settle = meta(r).settled === true;
    if (settle !== (meta(old).settled === true)) ((settle ? settled : unsettled).push(r), (changed = true));
    const ask = meta(r).ask as { askedAt?: unknown } | undefined;
    const oldAsk = meta(old).ask as { askedAt?: unknown } | undefined;
    if (ask?.askedAt !== undefined && ask.askedAt !== oldAsk?.askedAt) (sent.push(r), (changed = true));
    if (changed) continue;
    // A card's height follows its words (re-measured when fonts load), so it is not a change.
    const { w, h: _h, ...restProps } = props(r);
    const { w: ow, h: _oh, ...oldRestProps } = props(old);
    if (r.x !== old.x || r.y !== old.y || r.rotation !== old.rotation || r.parentId !== old.parentId || w !== ow) moved++;
    else if (stable(restProps) !== stable(oldRestProps) || stable(meta(r)) !== stable(meta(old))) other++;
  }

  const one = (verb: string, rs: Rec[], noun = "thing") => {
    if (rs.length === 1) phrases.push(`${verb} ${what(rs[0])}`);
    else if (rs.length) phrases.push(`${verb} ${count(rs.length, noun)}`);
  };
  // A question written and sent in the same version reads once, as written.
  one("Asked", sent.filter((r) => !mine.includes(r)));
  one("Picked", picked);
  one("Crossed out", crossed);
  one("Settled", settled);
  one("Edited", edited);
  one("Removed", removed);
  one("Unsettled", unsettled);
  one("Cleared the mark on", unmarked);
  if (moved) phrases.push(`Moved ${count(moved, "thing")}`);
  if (!phrases.length) phrases.push(other ? "Small changes" : "No visible change");
  return { phrases: phrases.slice(0, 2), more: Math.max(0, phrases.length - 2) };
}

/** One line for a version's row: "You wrote “Ask the bakers” · Picked “Sourdough…” · 3 more". */
export function changeLine(before: BoardRecords, after: BoardRecords) {
  const { phrases, more } = changePhrases(before, after);
  return `${phrases.join(" · ")}${more ? ` · ${more} more` : ""}`;
}

/** The line for the oldest version kept when earlier ones were let go: what it held. */
export function heldLine(snapshot: BoardRecords) {
  const shapes = [...shapesOf(snapshot).values()].filter((r) => !drawnByCanvas(r));
  return shapes.length ? `Oldest kept · ${count(shapes.length, "thing")} on the board` : "Oldest kept · an empty board";
}

/** Kept versions larger than this are not fetched just to describe them. */
export const DESCRIBE_MAX_BYTES = 2 * 1024 * 1024;

/**
 * The line for each kept version whose snapshot (and its predecessor's) is at hand. Versions are
 * compared with the one kept just before them, which after thinning may be several saves back.
 * Revision 1 is the board's start; an older revision let go makes the oldest kept one a summary.
 */
export function versionLines(revisions: { revision: number }[], snapshots: Map<number, BoardRecords>) {
  const sorted = [...revisions].sort((a, b) => a.revision - b.revision);
  const lines = new Map<number, string>();
  sorted.forEach(({ revision }, i) => {
    const after = snapshots.get(revision);
    if (!after) return;
    if (i === 0) return void lines.set(revision, revision === 1 ? changeLine(null, after) : heldLine(after));
    const before = snapshots.get(sorted[i - 1].revision);
    if (before) lines.set(revision, changeLine(before, after));
  });
  return lines;
}

/**
 * Which kept versions to fetch to describe the rows in view (item 299): each row in view, and the
 * version kept just before each (its line compares with it), newest first, leaving out what is
 * already fetched or on its way and versions too large to fetch just for this. A phone shows
 * about five rows; an account keeps up to 50 versions, so the rest wait until scrolled to.
 */
export function versionsToFetch(revisions: readonly { revision: number; sizeBytes: number }[], inView: ReadonlySet<number>, have: ReadonlySet<number>) {
  const newest = [...revisions].sort((a, b) => b.revision - a.revision);
  const small = (r: { sizeBytes: number }) => r.sizeBytes <= DESCRIBE_MAX_BYTES;
  const wanted = new Set<number>();
  newest.forEach((r, i) => {
    const before = newest[i + 1];
    // A row whose own version or the one before it is too large has no line: fetch neither for it.
    if (!inView.has(r.revision) || !small(r) || (before && !small(before))) return;
    wanted.add(r.revision);
    if (before) wanted.add(before.revision);
  });
  return newest.filter((r) => wanted.has(r.revision) && !have.has(r.revision)).map((r) => r.revision);
}
