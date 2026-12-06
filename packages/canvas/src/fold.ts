import type { Editor, TLPageId, TLShape, TLShapeId } from "tldraw";
import { learningVisibility } from "./learning/prompt-shape";
import { textLines } from "./text-lines";
import { followPause, followers } from "./follow";
import { returnsOnFold, unfoldPushes, type UnfoldPushed } from "./grow-push";
import { foldLineBoxes } from "./write-spot";

/**
 * P1, few things in view (finding 1: working memory holds about four things). A finished thread
 * (an ask whose answer the person picked, or which they settled) folds to one line: the question
 * and the picked answer. The person unfolds it with a click and can fold it again; that choice
 * is saved on the ask as `meta.fold`. A thread that has just been finished stays open while the
 * person is still on it (something in it selected or being written), so it never vanishes from
 * under their hand; it folds when they move on.
 */
export type FoldChoice = "open" | "folded";
type Meta = Record<string, unknown>;

/** The person's own choice for this thread, if they made one. */
export function foldChoice(meta: Meta): FoldChoice | undefined {
  return meta.fold === "open" || meta.fold === "folded" ? meta.fold : undefined;
}

/**
 * Finished: the person picked one of its answers, or settled the ask or an answer, and left
 * nothing open on it (`blocked`: a comment of theirs on it is still open, item 220).
 */
export function threadFinished(ask: Meta, answers: Meta[], blocked = false) {
  return !blocked && (ask.settled === true || answers.some((a) => a.mark === "picked" || a.settled === true));
}

/** Folded as saved with the board (what an agent is told): the person's choice, else finished. */
export function foldedSaved(ask: Meta, answers: Meta[], blocked = false) {
  const choice = foldChoice(ask);
  return choice === "folded" || (choice !== "open" && threadFinished(ask, answers, blocked));
}

/** Folded as the board shows it now: as saved, except that a thread the person is on stays open. */
export function foldedShown(ask: Meta, answers: Meta[], touched: boolean, blocked = false) {
  if (foldChoice(ask) === "folded") return true;
  return foldedSaved(ask, answers, blocked) && !touched;
}

type Attachable = { id: string; type: string; meta: Meta };
const targetsOf = (meta: Meta) =>
  Array.isArray(meta.targetIds) && meta.targetIds.length
    ? meta.targetIds.filter((id): id is string => typeof id === "string")
    : typeof meta.targetId === "string" ? [meta.targetId] : [];
/**
 * Item 220: what hangs off a thread besides its question and answers (`members`), so that it folds
 * with it instead of pointing at nothing. `ids`: comments and notes about its cards only (every
 * target in the thread), the replies to those, and so on, and the arrows from them or from `asks`
 * to the thread. `asks`: the person's questions about its cards (a comment ending in ?, or a
 * follow-up about an answer). Those are the person going on with the thread, not finishing it:
 * they are never folded away with it, and it stays open while one of them is still open itself.
 * `open` counts the person's plain comments among `ids` still open, which also keep it open.
 * `comments` counts the comments and notes it folds away, for the folded line.
 */
export function threadAttachments(members: ReadonlySet<string>, shapes: readonly Attachable[]) {
  const within = new Set(members);
  const cards: Attachable[] = [];
  const asks: string[] = [];
  for (let grew = true; grew; ) {
    grew = false;
    for (const s of shapes) {
      if (within.has(s.id) || s.type === "arrow" || asks.includes(s.id)) continue;
      const targets = targetsOf(s.meta);
      const reply = typeof s.meta.replyTo === "string" ? s.meta.replyTo : undefined;
      if (!((reply && within.has(reply)) || (!reply && targets.length && targets.every((t) => within.has(t))))) continue;
      grew = true;
      if (s.meta.ask && typeof s.meta.ask === "object") asks.push(s.id);
      else {
        within.add(s.id);
        cards.push(s);
      }
    }
  }
  const ids = new Set(cards.map((c) => c.id));
  for (const s of shapes) {
    if (s.type !== "arrow" || typeof s.meta.fromId !== "string" || typeof s.meta.toId !== "string") continue;
    const ends = [s.meta.fromId, s.meta.toId];
    if (ends.every((e) => within.has(e) || asks.includes(e)) && ends.some((e) => ids.has(e) || asks.includes(e))) ids.add(s.id);
  }
  return {
    ids,
    asks,
    open: cards.filter((c) => c.meta.author === "Human" && c.meta.status === "open").length,
    comments: cards.filter((c) => typeof c.meta.replyTo !== "string").length,
  };
}

/**
 * The thread's primary answer, one rule for the folded line and an agent's `pick`: the first
 * answer the person picked; only when nothing is picked, the first settled one (`picked: false`).
 * `others` counts the rest that were picked or settled.
 */
export function primaryAnswer<T extends { meta: Meta }>(answers: readonly T[]) {
  const chosen = answers.filter((a) => a.meta.mark === "picked" || a.meta.settled === true);
  const answer = answers.find((a) => a.meta.mark === "picked") ?? chosen[0];
  return answer ? { answer, picked: answer.meta.mark === "picked", others: chosen.length - 1 } : undefined;
}

/** How many options of an undecided thread still wait for a pick: crossed-out ones are not counted. */
function undecidedLine(answers: { meta: Meta }[]) {
  const open = answers.filter((a) => a.meta.mark !== "rejected").length;
  const crossed = answers.length - open;
  if (open === 0) return crossed === 1 ? "1 answer, crossed out" : `all ${crossed} crossed out`;
  if (open === 1) return crossed > 0 ? "1 option left, not picked yet" : "1 answer, not picked yet";
  return `${open} options, none picked yet`;
}

/**
 * What the folded line says: the question, the answer the person picked (or that it is settled).
 * A thread folded only to make room (`undecided`) says instead how many answers wait for a pick.
 */
export type FoldLine = { question: string; answer: string; more: number; comments?: number; undecided?: string };
/**
 * A card's lines as one line, kept apart with a middle dot (item 258): an option on dimensions is
 * a headline and then a line per dimension, which read as one sentence when joined by spaces.
 */
export function oneLine(text: string) {
  return text.split("\n").map((line) => line.trim()).filter(Boolean).join(" · ");
}

export function foldLine(question: string, answers: { text: string; meta: Meta }[], undecided = false, comments = 0): FoldLine {
  const q = oneLine(question) || "(question)";
  if (undecided) {
    return { question: q, answer: "", more: 0, ...(comments ? { comments } : {}), undecided: undecidedLine(answers) };
  }
  const primary = primaryAnswer(answers);
  const first = primary ? oneLine(primary.answer.text) : undefined;
  const answer = first ? `${first}${primary!.others > 0 ? ` (+${primary!.others})` : ""}` : "";
  const more = answers.length - (first ? 1 : 0);
  return { question: q, answer, more, ...(comments ? { comments } : {}) };
}

/**
 * Item 144 (finding 1, working memory holds about four things): at most this many unfinished
 * threads stay open on a page. An older thread that has answers but no pick folds to one line
 * ("question · 3 options, none picked yet") until the person unfolds it.
 */
export const CROWD_LIMIT = 4;
export type ThreadState = {
  id: string;
  askedAt: number;
  /** The ask's state: waiting, working, answered or failed. */
  state: string;
  answers: number;
  finished: boolean;
  choice: FoldChoice | undefined;
  /** The person is on it: something in it selected or being written. */
  touched: boolean;
  /** A comment of the person's on it is still open (item 220): it is never folded to make room. */
  blocked?: boolean;
};
/**
 * The threads on one page folded only because more recent unfinished threads are open. Newest
 * asked first: a waiting, working or failed ask, and one the person unfolded, stay open and count
 * among the four; an answered, undecided one folds once four are open. The thread the person is
 * on stays open and counts too. That never folds another thread: everything older than a thread
 * that was folded is folded already. So the board shows this rule's set less the thread the person
 * is on, and an agent (which is told what is saved, not what is selected) is given the same set.
 * Finished threads and ones the person folded are folded by their own rule and are not counted.
 */
export function crowdFolded(threads: readonly ThreadState[]): Set<string> {
  const folded = new Set<string>();
  let open = 0;
  for (const t of [...threads].sort((a, b) => b.askedAt - a.askedAt || (a.id < b.id ? 1 : -1))) {
    if (t.choice === "folded" || t.finished) continue;
    const foldable = !t.touched && !t.blocked && t.choice !== "open" && t.state === "answered" && t.answers > 0;
    if (foldable && open >= CROWD_LIMIT) folded.add(t.id);
    else open++;
  }
  return folded;
}

/** The value `meta.fold` should take when the person presses the fold line or Fold. */
export function nextFold(foldedNow: boolean, finished: boolean): FoldChoice | undefined {
  // Folding a finished thread is its default, so the choice is cleared rather than stored.
  if (!foldedNow) return finished ? undefined : "folded";
  return "open";
}

/**
 * Replies by the ask they answer, for the open page. Visibility is asked for every reply each
 * time the board changes, so the page is indexed once per change rather than scanned per reply.
 */
let index: { shapes: readonly TLShape[]; byAsk: Map<string, TLShape[]> } | undefined;
function repliesOnOpenPage(editor: Editor) {
  const shapes = editor.getCurrentPageShapes();
  if (index?.shapes !== shapes) {
    const byAsk = new Map<string, TLShape[]>();
    for (const s of shapes) {
      if (typeof s.meta.replyTo !== "string") continue;
      const list = byAsk.get(s.meta.replyTo);
      if (list) list.push(s);
      else byAsk.set(s.meta.replyTo, [s]);
    }
    index = { shapes, byAsk };
  }
  return index.byAsk;
}
const answersOf = (editor: Editor, ask: TLShape) => {
  const pageId = editor.getAncestorPageId(ask);
  if (!pageId) return [];
  if (pageId === editor.getCurrentPageId()) return repliesOnOpenPage(editor).get(ask.id) ?? [];
  return [...editor.getPageShapeIds(pageId)].flatMap((id) => editor.getShape(id) ?? []).filter((s) => s.meta.replyTo === ask.id);
};
const isAsk = (s: TLShape | undefined) => Boolean(s && s.meta.ask && typeof s.meta.ask === "object");

/** True when the person is on this thread: one of its objects is selected or being written. */
function touched(editor: Editor, ask: TLShape, answers: TLShape[]) {
  const ids = new Set<string>([ask.id, ...answers.map((a) => a.id)]);
  const editing = editor.getEditingShapeId();
  return (editing !== null && ids.has(editing)) || editor.getSelectedShapeIds().some((id) => ids.has(id));
}

/** The thread an object belongs to: itself when it is an ask, or the ask it answers. */
export function threadAsk(editor: Editor, shape: TLShape): TLShape | undefined {
  if (isAsk(shape)) return shape;
  const parent = typeof shape.meta.replyTo === "string" ? editor.getShape(shape.meta.replyTo as TLShapeId) : undefined;
  return parent && isAsk(parent) ? parent : undefined;
}

/**
 * The threads on a page folded only to make room (item 144), as saved with the board: what is
 * selected does not enter into it. Indexed once per change of the page's shapes, per editor: two
 * editors in one window can hold pages with the same id and read the same change clock.
 */
const crowdIndex = new WeakMap<Editor, Map<string, { key: unknown; folded: Set<string> }>>();
function pageShapes(editor: Editor, pageId: string): readonly TLShape[] {
  if (pageId === editor.getCurrentPageId()) return editor.getCurrentPageShapes();
  return [...editor.getPageShapeIds(pageId as TLPageId)].flatMap((id) => editor.getShape(id) ?? []);
}
function crowdOnPage(editor: Editor, pageId: string) {
  const current = pageId === editor.getCurrentPageId();
  // Another page's shapes are not one cached list: the store's change clock says when anything changed.
  const key = current ? editor.getCurrentPageShapes() : (editor as Partial<Editor>).store?.history.get();
  let pages = crowdIndex.get(editor);
  if (!pages) crowdIndex.set(editor, (pages = new Map()));
  const hit = pages.get(pageId);
  if (key !== undefined && hit?.key === key) return hit.folded;
  const threads = pageShapes(editor, pageId).flatMap((s): ThreadState[] => {
    if (!isAsk(s)) return [];
    const ask = s.meta.ask as { state?: unknown; askedAt?: unknown };
    const answers = answersOf(editor, s).map((a) => a.meta);
    return [{
      id: s.id,
      askedAt: typeof ask.askedAt === "number" ? ask.askedAt : 0,
      state: typeof ask.state === "string" ? ask.state : "",
      answers: answers.length,
      finished: threadFinished(s.meta, answers, threadBlocked(editor, s)),
      choice: foldChoice(s.meta),
      touched: false,
      blocked: threadBlocked(editor, s),
    }];
  });
  const folded = crowdFolded(threads);
  pages.set(pageId, { key, folded });
  return folded;
}
/**
 * Item 220: per page, what hangs off each thread (threadAttachments) and which threads each such
 * object hangs off. Only shapes that point somewhere (a reply, a comment's targets, an arrow's ends)
 * are scanned, so a change on a big board costs one pass over its shapes. Indexed once per change.
 */
type Attached = ReturnType<typeof threadAttachments>;
const attachIndex = new WeakMap<Editor, Map<string, { key: unknown; byAsk: Map<string, Attached>; owners: Map<string, string[]> }>>();
function attachmentsOnPage(editor: Editor, pageId: string) {
  const current = pageId === editor.getCurrentPageId();
  const key = current ? editor.getCurrentPageShapes() : (editor as Partial<Editor>).store?.history.get();
  let pages = attachIndex.get(editor);
  if (!pages) attachIndex.set(editor, (pages = new Map()));
  const hit = pages.get(pageId);
  if (key !== undefined && hit?.key === key) return hit;
  const shapes = pageShapes(editor, pageId);
  const pointing = shapes.filter((s) =>
    s.type === "arrow" ? typeof s.meta.fromId === "string" : typeof s.meta.replyTo === "string" || targetsOf(s.meta).length > 0);
  const byAsk = new Map<string, Attached>();
  const owners = new Map<string, string[]>();
  if (pointing.length) {
    const replies = new Map<string, string[]>();
    for (const s of pointing) if (typeof s.meta.replyTo === "string") (replies.get(s.meta.replyTo) ?? replies.set(s.meta.replyTo, []).get(s.meta.replyTo)!).push(s.id);
    for (const s of shapes) {
      if (!isAsk(s)) continue;
      const got = threadAttachments(new Set([s.id, ...(replies.get(s.id) ?? [])]), pointing);
      if (!got.ids.size) continue;
      byAsk.set(s.id, got);
      for (const id of got.ids) (owners.get(id) ?? owners.set(id, []).get(id)!).push(s.id);
    }
  }
  const entry = { key, byAsk, owners };
  pages.set(pageId, entry);
  return entry;
}
const none: Attached = { ids: new Set(), asks: [], open: 0, comments: 0 };
/** What hangs off this ask's thread: comments and notes on it, their replies and arrows (item 220). */
export function attachmentsOf(editor: Editor, ask: TLShape): Attached {
  const pageId = editor.getAncestorPageId(ask);
  return (pageId && attachmentsOnPage(editor, pageId).byAsk.get(ask.id)) || none;
}
/**
 * The person left something open on this thread, so it is not finished (item 220): a plain comment
 * of theirs still open, or a question of theirs about its cards whose own thread is not folded as
 * saved (answered and picked, settled, or folded by them). Saved state only, never what is selected
 * or crowded, so the rule reads the same for the board and for an agent.
 */
export function threadBlocked(editor: Editor, ask: TLShape, depth = 0): boolean {
  const got = attachmentsOf(editor, ask);
  if (got.open > 0) return true;
  if (depth > 8) return false;
  return got.asks.some((id) => {
    const q = editor.getShape(id as TLShapeId);
    return q ? !foldedSaved(q.meta, answersOf(editor, q).map((a) => a.meta), threadBlocked(editor, q, depth + 1)) : false;
  });
}

/** Is this ask's thread finished as saved (picked or settled, nothing left open on it)? O counts it once, as settled (item 283). */
export function threadDecided(editor: Editor, ask: TLShape) {
  return isAsk(ask) && threadFinished(ask.meta, answersOf(editor, ask).map((a) => a.meta), threadBlocked(editor, ask));
}

/** Folded only because four more recent unfinished threads are open: the person has not decided it. */
function crowded(editor: Editor, ask: TLShape) {
  const pageId = editor.getAncestorPageId(ask);
  return Boolean(pageId && crowdOnPage(editor, pageId).has(ask.id));
}

/** Is this ask's thread folded on the board right now? */
export function isFoldedNow(editor: Editor, ask: TLShape) {
  const answers = answersOf(editor, ask);
  const on = touched(editor, ask, answers);
  return foldedShown(ask.meta, answers.map((a) => a.meta), on, threadBlocked(editor, ask)) || (!on && crowded(editor, ask));
}

/**
 * The thread an object is in is folded only to make room, not because it was decided: no answer
 * picked or settled, and the person did not fold it. Agents are told so (`undecided: true`).
 */
export function foldedUndecided(editor: Editor, shape: TLShape) {
  if (!shape.meta.ask && typeof shape.meta.replyTo !== "string") return false;
  const ask = threadAsk(editor, shape);
  if (!ask || foldedSaved(ask.meta, answersOf(editor, ask).map((a) => a.meta), threadBlocked(editor, ask))) return false;
  return crowded(editor, ask);
}

/** The threads an object hangs off (a comment on one of their cards, or its arrow; item 220). */
function ownersOf(editor: Editor, shape: TLShape): string[] {
  if (shape.type === "arrow" ? typeof shape.meta.fromId !== "string" : typeof shape.meta.replyTo !== "string" && !targetsOf(shape.meta).length) return [];
  const pageId = editor.getAncestorPageId(shape);
  return (pageId && attachmentsOnPage(editor, pageId).owners.get(shape.id)) || [];
}

/**
 * For <Tldraw getShapeVisibility>: an ask and its answers are out of view while folded, and so
 * are the comments, notes and replies on them and their arrows (item 220).
 */
export function foldVisibility(shape: TLShape, editor: Editor): "hidden" | undefined {
  if (shape.meta.ask || typeof shape.meta.replyTo === "string") {
    const ask = threadAsk(editor, shape);
    if (ask && isFoldedNow(editor, ask)) return "hidden";
  }
  for (const id of ownersOf(editor, shape)) {
    const ask = editor.getShape(id as TLShapeId);
    if (ask && isFoldedNow(editor, ask)) return "hidden";
  }
  return undefined;
}

/** For an agent's read: the thread an object is in is folded (as saved with the board). */
export function foldedForAgent(editor: Editor, shape: TLShape) {
  if (!shape.meta.ask && typeof shape.meta.replyTo !== "string") return false;
  const ask = threadAsk(editor, shape);
  if (!ask) return false;
  return foldedSaved(ask.meta, answersOf(editor, ask).map((a) => a.meta), threadBlocked(editor, ask)) || crowded(editor, ask);
}

/**
 * For an agent's overview or read of a folded thread's ask: the answer the person picked (the one
 * shown on the folded line), so the agent can build on it without reading the thread.
 */
export function foldedPick(editor: Editor, shape: TLShape): { id: string; text: string } | undefined {
  if (!isAsk(shape) || !foldedForAgent(editor, shape)) return undefined;
  // The folded line's answer, but only an explicit pick: a settled-only answer is not a pick.
  const primary = primaryAnswer(answersOf(editor, shape));
  if (!primary?.picked) return undefined;
  const picked = primary.answer;
  // As the folded line shows it: the card's lines kept apart (item 258).
  const text = "richText" in picked.props ? oneLine(textLines(picked.props.richText)) : "";
  return { id: picked.id, text: text.length > 120 ? `${text.slice(0, 119)}…` : text };
}

/**
 * Fold or unfold a thread, as one undo step. Folding only takes it out of view, but the room it
 * freed may have been written in since (#328 puts the next card under the line): unfolding pushes
 * that down, and folding again brings back what it pushed and the person has not moved (item 292).
 */
export function toggleFold(editor: Editor, askId: string) {
  const ask = editor.getShape(askId as TLShapeId);
  if (!ask || !isAsk(ask)) return;
  const answers = answersOf(editor, ask);
  const next = nextFold(isFoldedNow(editor, ask), threadFinished(ask.meta, answers.map((a) => a.meta), threadBlocked(editor, ask)));
  const meta = { ...ask.meta };
  if (next) meta.fold = next;
  else delete meta.fold;
  editor.markHistoryStoppingPoint(next === "open" ? "unfold" : "fold");
  if (next === "open") {
    const pushed = makeRoomToUnfold(editor, ask, answers);
    if (Object.keys(pushed).length) meta.unfoldPushed = pushed;
    else delete meta.unfoldPushed;
  } else if (meta.unfoldPushed) {
    const now = new Map<string, number>();
    for (const id of Object.keys(meta.unfoldPushed as object)) {
      const s = editor.getShape(id as TLShapeId);
      if (s) now.set(id, s.y);
    }
    moveDown(editor, returnsOnFold(meta.unfoldPushed, now));
    delete meta.unfoldPushed;
  }
  // updateShape merges metadata, so a removed key would survive; replace the record's meta.
  editor.store.update(ask.id, (record) => ({ ...record, meta }));
  // Folding the thread the person is on takes it away from their selection.
  if (next !== "open") editor.setSelectedShapes(editor.getSelectedShapeIds().filter((id) => id !== ask.id && !answers.some((a) => a.id === id)));
}

/**
 * Item 295: what to do for a thread whose saved state is folded (`folded`) when the person is on
 * it or not (`on`: one of its objects selected or being written, which shows it, #144), given
 * whether it already made room (`pushed`). Shown by Tab, it makes room as a pressed line does
 * (#356); when the person moves on and it folds again, the room is given back; a thread that
 * stops folding at all stays in view, so what it pushed stays where it is.
 */
export function peekStep(s: { folded: boolean; on: boolean; pushed: boolean }): "push" | "return" | "keep" | undefined {
  if (!s.pushed) return s.folded && s.on ? "push" : undefined;
  if (!s.folded) return "keep";
  return s.on ? undefined : "return";
}

/** Moves each shape down (or up) by its amount. It moves the followers itself, so the drag follower stays out. */
function moveDown(editor: Editor, moves: ReadonlyMap<string, number>) {
  const was = followPause.active;
  followPause.active = true;
  try {
    editor.updateShapes(
      [...moves].flatMap(([id, dy]) => {
        const s = editor.getShape(id as TLShapeId);
        return s && !s.isLocked ? [{ id: s.id, type: s.type, y: s.y + dy }] : [];
      }),
    );
  } finally {
    followPause.active = was;
  }
}

/**
 * Pushes down what the thread, shown again, would cover under its folded line (item 292), with the
 * comments and notes on what it pushes. Returns what moved, as saved on the ask for folding again.
 */
function makeRoomToUnfold(editor: Editor, ask: TLShape, answers: readonly TLShape[]): UnfoldPushed {
  const members = new Set<string>([ask.id, ...answers.map((a) => a.id), ...attachmentsOf(editor, ask).ids]);
  const boxes = [...members].flatMap((id) => {
    const s = editor.getShape(id as TLShapeId);
    const b = s && s.type !== "arrow" ? editor.getShapePageBounds(s) : undefined;
    return b ? [{ x: b.x, y: b.y, w: b.w, h: b.h }] : [];
  });
  const own = editor.getShapePageBounds(ask);
  if (!own || !boxes.length) return {};
  // The line as drawn, else one line's height at the question's top-left.
  const line = foldLineBoxes(editor).get(ask.id) ?? { x: own.x, y: own.y, w: own.w, h: 40 };
  const ancestors = new Set<string>(editor.getShapeAncestors(ask.id).map((s) => s.id));
  const others = editor.getSortedChildIdsForParent(ask.parentId).flatMap((id) => {
    const s = editor.getShape(id);
    if (!s || members.has(s.id) || s.type === "arrow" || s.isLocked || ancestors.has(s.id)) return [];
    const b = editor.getShapePageBounds(s);
    return b ? [{ id: s.id as string, x: b.x, y: b.y, w: b.w, h: b.h }] : [];
  });
  const pushes = unfoldPushes(line, boxes, others);
  if (!pushes.size) return {};
  // Comments and notes on a pushed card go with it, as when the person moves it.
  const moves = new Map(pushes);
  const shapes = editor.getCurrentPageShapes();
  for (const [id, dy] of pushes) for (const f of followers([id], shapes, new Set([...pushes.keys(), ...members]))) if (!moves.has(f)) moves.set(f, dy);
  // A locked follower stays put, so it is not saved as pushed either.
  for (const id of [...moves.keys()]) if (editor.getShape(id as TLShapeId)?.isLocked) moves.delete(id);
  moveDown(editor, moves);
  const saved: UnfoldPushed = {};
  for (const id of moves.keys()) {
    const s = editor.getShape(id as TLShapeId);
    if (s) saved[id] = { dy: moves.get(id)!, y: s.y };
  }
  return saved;
}

/**
 * Item 295: a folded thread shown because the person is on it (Tab onto its question) makes room
 * under its line as a pressed line does (#356), and gives it back when it folds again as they move
 * on. It is only a look, so neither is an undo step; what it pushed is saved on the ask
 * (`meta.peekPushed`), so a reload while it was open still gives the room back. `paused` is true
 * while undo or redo replays history. Returns the unregister function.
 */
export function makeRoomWhileOn(editor: Editor, paused: () => boolean) {
  const sweep = () => {
    if (paused()) return;
    // Only threads that made room, and the one the person is on, can change.
    const candidates = new Set<string>();
    for (const s of editor.getCurrentPageShapes()) if (s.meta.peekPushed && isAsk(s)) candidates.add(s.id);
    for (const id of [...editor.getSelectedShapeIds(), editor.getEditingShapeId()]) {
      const s = id ? editor.getShape(id) : undefined;
      const ask = s && threadAsk(editor, s);
      if (ask) candidates.add(ask.id);
    }
    if (!candidates.size) return;
    editor.run(() => {
      for (const id of candidates) {
        const ask = editor.getShape(id as TLShapeId);
        if (!ask || !isAsk(ask)) continue;
        const answers = answersOf(editor, ask);
        const folded = foldedShown(ask.meta, answers.map((a) => a.meta), false, threadBlocked(editor, ask)) || crowded(editor, ask);
        const step = peekStep({ folded, on: !isFoldedNow(editor, ask), pushed: Boolean(ask.meta.peekPushed) });
        if (!step) continue;
        const meta = { ...ask.meta };
        if (step === "push") {
          const pushed = makeRoomToUnfold(editor, ask, answers);
          if (!Object.keys(pushed).length) continue;
          meta.peekPushed = pushed;
        } else {
          if (step === "return") {
            const now = new Map<string, number>();
            for (const pid of Object.keys(meta.peekPushed as object)) {
              const p = editor.getShape(pid as TLShapeId);
              if (p) now.set(pid, p.y);
            }
            moveDown(editor, returnsOnFold(meta.peekPushed, now));
          }
          delete meta.peekPushed;
        }
        editor.store.update(ask.id, (record) => ({ ...record, meta }));
      }
    }, { history: "ignore" });
  };
  // Run after the change that set it off, outside its transaction: moves made inside another
  // change's side effects reach the drag follower after followPause is lifted, and a selected card's
  // answers would move twice.
  let queued = false;
  const soon = () => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      sweep();
    });
  };
  const off = editor.sideEffects.registerAfterChangeHandler("instance_page_state", (previous, next) => {
    if (previous.editingShapeId !== next.editingShapeId || previous.selectedShapeIds !== next.selectedShapeIds) soon();
  });
  // A board reloaded while a thread was open for a look gives its room back: the board arrives
  // after this is registered, so a sweep follows any ask that comes in having made room.
  // Loading a board puts its records without side effects, so the store's own listener is used.
  const offCreate = editor.store.listen(
    ({ changes }) => {
      for (const r of Object.values(changes.added)) if (r.typeName === "shape" && (r as TLShape).meta.peekPushed) return soon();
    },
    { scope: "document" },
  );
  sweep();
  return () => {
    off();
    offCreate();
  };
}

/**
 * Hidden from an agent's ask context. Folding only takes a thread out of view: the question,
 * its answers and the pick are still what the person has on the board, so they are still given.
 * Anything hidden for another reason (a result behind a learning prompt) stays hidden.
 */
export function hiddenFromAgents(editor: Editor, shape: TLShape) {
  if (!editor.isShapeHidden(shape)) return false;
  if (foldVisibility(shape, editor) !== "hidden") return true;
  if (learningVisibility(shape, editor) === "hidden") return true;
  const parent = editor.getShape(shape.parentId as TLShapeId);
  return parent ? editor.isShapeHidden(parent) : false;
}

/** The folded line's height on the page (`.fold-line` in style.css). */
export const FOLD_LINE_H = 40;
/** Room kept between the folded line's end and a card standing in its row. */
const FOLD_ROOM = 8;
type Span = { x: number; y: number; w: number };
type Edge = { x: number; y: number; maxX: number; maxY: number };

/**
 * Item 203: the folded line spans what it folds (the ask and its answers) within readable limits,
 * but stops short of anything shown in its row (`others`: what stays on the board beside it), so a
 * card the person keeps right of the question is never crossed by it. It is never narrower than
 * the question card it stands for: that room was the question's own.
 */
export function foldWidth(ask: Span, answers: readonly { maxX: number }[], others: readonly Edge[] = []) {
  const span = Math.max(ask.x + ask.w, ...answers.map((a) => a.maxX)) - ask.x;
  const wide = Math.round(Math.min(560, Math.max(320, span)));
  const rowBottom = ask.y + FOLD_LINE_H;
  const stop = others
    .filter((o) => o.x > ask.x && o.x < ask.x + wide && o.y < rowBottom && o.maxY > ask.y)
    .reduce((nearest, o) => Math.min(nearest, o.x), Infinity);
  if (stop === Infinity) return wide;
  return Math.max(Math.round(ask.w), Math.min(wide, Math.floor(stop - ask.x - FOLD_ROOM)));
}

type Box = { x: number; y: number; w: number; h: number };
/**
 * Item 208: what an ask was given, outlined where the person can see it. An object folded away
 * (`line`: its thread's folded line) is outlined by that line instead, once however many of the
 * thread's cards were given; anything given twice is outlined once, in the order first given.
 */
export function outlinesShown(items: readonly { id: string; box: Box; line?: { id: string; box: Box } }[]): (Box & { id: string })[] {
  const seen = new Set<string>();
  return items.flatMap(({ id, box, line }) => {
    const shown = line ?? { id, box };
    if (seen.has(shown.id)) return [];
    seen.add(shown.id);
    return [{ id: shown.id, x: shown.box.x, y: shown.box.y, w: shown.box.w, h: shown.box.h }];
  });
}

/**
 * Item 304: the cards of a thread that count as what the person was looking at when it folded:
 * the question, its answers, and what folds with it (`attached`: their comments on its cards and
 * the replies to those). Looking at a comment under option B is looking at the thread.
 */
export function landingMemberIds(askId: string, shapes: readonly { id: string; meta: Meta }[], attached: ReadonlySet<string>) {
  return [askId, ...shapes.filter((s) => s.id !== askId && (s.meta.replyTo === askId || attached.has(s.id))).map((s) => s.id)];
}

/** Item 304: nothing selected, or all of it folded with the thread, so the person was on the thread. */
export function foldedWithSelection(selected: readonly string[], memberIds: readonly string[]) {
  return selected.every((id) => memberIds.includes(id));
}

/** Page units kept between a folded line brought into view and the edge of what the person can see. */
const FOLD_LANDING_AIR = 16;

/**
 * Item 259: how far to move the board (page units, positive moves it down) so a thread's folded
 * line is in view after it folds, or 0. Only when some of the thread was in view (`members`, its
 * cards as they were drawn before it folded): the person was looking at it, as after picking an
 * option on a phone, where the view had followed the stacked options down past the question.
 * A thread folding out of sight elsewhere never moves the view.
 */
export function foldLandingShift(line: Box, members: readonly Box[], view: Box) {
  const meets = (b: Box) => b.x < view.x + view.w && b.x + b.w > view.x && b.y < view.y + view.h && b.y + b.h > view.y;
  if (!members.some(meets)) return 0;
  if (line.y < view.y) return view.y - line.y + FOLD_LANDING_AIR;
  if (line.y + line.h > view.y + view.h) return view.y + view.h - (line.y + line.h) - FOLD_LANDING_AIR;
  return 0;
}

/** The narrowest a folded line is ever cut to (page units): room for a few words of the question and the pick. */
export const FOLD_FIT_MIN = 160;

/**
 * Item 267: a folded line's width (from `foldWidth`, at least 320 page units) cut to the visible
 * board's width (`visibleW`, page units, so it follows the zoom and the window but not where the
 * view is panned), less FOLD_LANDING_AIR, and never below FOLD_FIT_MIN or the question card's own
 * width (`ownW`: the line is never narrower than the card it stands for, item 203). On a 390 px phone at 100%
 * a 320-unit line ran past the window's right edge; its words end in an ellipsis inside it instead.
 */
export function foldFit(width: number, visibleW: number, ownW = 0) {
  return Math.min(width, Math.max(FOLD_FIT_MIN, Math.round(ownW), Math.floor(visibleW - FOLD_LANDING_AIR)));
}
