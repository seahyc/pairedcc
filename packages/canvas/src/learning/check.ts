// "Check me" (P5, finding 9: understanding needs effort). On an agent's answer the person can
// ask to be checked: the answer is put away behind a prompt that asks them to explain it from
// memory, in their own words (self-explanation, retrieval); when they commit or skip, the answer
// comes back beside what they wrote, so the two can be compared. On the person's own question
// before its answer has come, it is predict-then-check instead (item 197): they write what they
// expect, and the answer is held behind the prompt when it lands until they commit or skip.
// Pure rules here; the board side is in check-ui.ts.

type Shapeish = { type: string; text: string; author: string; meta: Record<string, unknown> };
type Box = { x: number; y: number; w: number; h: number };

/** The prompt's size on the board: the learning prompt's width, with room for the quoted ask. */
export const CHECK_SIZE = { w: 340, h: 300 } as const;
const GAP = 24;

/** An ask still waiting for its answer (nobody has answered it, and it has not failed). */
const pendingAsk = (meta: Record<string, unknown>) => {
  const ask = meta.ask;
  if (!ask || typeof ask !== "object") return false;
  const state = (ask as { state?: unknown }).state;
  return state === "waiting" || state === "working";
};

/**
 * What a check on this object would quote, or null when Check me does not apply: an agent's
 * answer to an ask, a thought the person settled, or the person's own question whose answer has
 * not come yet (a guess first); with text, and not one already waiting behind an open check.
 */
export function checkTarget(shape: Shapeish, askText: (id: string) => string | undefined, waiting: (promptId: string) => boolean = () => false) {
  if (shape.type !== "card" || !shape.text.trim()) return null;
  // The person's own question, sent and not answered yet: they guess first (predict, then check).
  if (shape.author === "Human" && pendingAsk(shape.meta)) {
    const cover = shape.meta.coveredBy;
    if (typeof cover === "string" && waiting(cover)) return null;
    return { question: shape.text.trim(), predict: true as const };
  }
  // A thought the person settled: they can check they can still say why (it is covered while
  // they answer, never hidden or taken away). Their writing that is still rough is not checked.
  if (shape.author === "Human") {
    if (shape.meta.settled !== true) return null;
    const cover = shape.meta.coveredBy;
    if (typeof cover === "string" && waiting(cover)) return null;
    return { question: "", settled: true as const };
  }
  const replyTo = shape.meta.replyTo;
  if (typeof replyTo !== "string") return null;
  const behind = shape.meta.revealAfter;
  if (typeof behind === "string" && waiting(behind)) return null;
  return { question: (askText(replyTo) ?? "").trim() };
}

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

/** The prompt's wording: recall and explain before looking again, or guess before it comes. */
export function checkQuestion(question: string, settled = false, predict = false) {
  if (predict) {
    const q = question.trim();
    return q ? `Before the answer comes: what do you expect for “${clip(q, 90)}”, and why? Write your guess.` : "Before the answer comes: what do you expect, and why? Write your guess.";
  }
  if (settled) return "Before you look again: what did you settle on here, and why? Say it in your own words.";
  const q = question.trim();
  return q
    ? `Before you look again: what was the answer to “${clip(q, 90)}”, and why? Say it in your own words.`
    : "Before you look again: what did this answer say, and why? Say it in your own words.";
}

const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Narrowest the prompt gets on a small window. */
export const CHECK_MIN_W = 220;

/**
 * Where the prompt goes and how big it is: beside what it checks (right, then left, then under),
 * top aligned, so that once the answer is shown the two sit side by side; never on top of anything
 * else on the page, and if all three are taken, further right until clear. `room` is the width the
 * window has for the board (page units): on a phone the prompt narrows to it, taller so its words
 * still fit, and goes under what it checks, stepping down past anything in the way, when beside
 * would not fit in the window (item 198).
 */
export function checkLayout(target: Box, others: readonly Box[], room = Infinity) {
  const w = Math.round(Math.max(CHECK_MIN_W, Math.min(CHECK_SIZE.w, room)));
  const h = w === CHECK_SIZE.w ? CHECK_SIZE.h : Math.min(480, Math.round((CHECK_SIZE.h * CHECK_SIZE.w) / w));
  const air = (s: { x: number; y: number }): Box => ({ x: s.x - 8, y: s.y - 8, w: w + 16, h: h + 16 });
  const free = (s: { x: number; y: number }) => !others.some((o) => overlaps(air(s), o));
  const under = { x: target.x, y: target.y + target.h + GAP };
  if (target.w + GAP + w > room) {
    const spot = { ...under };
    for (let i = 0; i < 200 && !free(spot); i++) {
      const hit = others.filter((o) => overlaps(air(spot), o));
      spot.y = Math.max(...hit.map((o) => o.y + o.h)) + GAP;
    }
    return { ...spot, w, h };
  }
  const tries = [{ x: target.x + target.w + GAP, y: target.y }, { x: target.x - GAP - w, y: target.y }, under];
  const found = tries.find(free);
  if (found) return { ...found, w, h };
  const spot = { ...tries[0] };
  for (let i = 0; i < 200 && !free(spot); i++) spot.x += 40;
  return { ...spot, w, h };
}

/**
 * How far to move the view (page units) so `box` is in `view`: just enough, never zooming; a box
 * bigger than the view shows its top-left first. Used to bring an answer into view when a check
 * is answered and it comes back (item 198): on a phone it may sit beside, past the window's edge.
 */
export function revealPan(view: Box, box: Box) {
  const axis = (v: number, vw: number, b: number, bw: number) => (bw > vw || b < v ? b - v : b + bw > v + vw ? b + bw - (v + vw) : 0);
  return { dx: axis(view.x, view.w, box.x, box.w), dy: axis(view.y, view.h, box.y, box.h) };
}

/**
 * Whether an answer held behind this guess prompt goes under the prompt (item 287): the prompt sits
 * under its question (a phone, where it would not fit beside), so the answer beside the question
 * would land past the window's edge, away from the guess it is to be compared with.
 */
export function heldUnderPrompt(question: Box, prompt: Box | undefined) {
  if (!prompt) return false;
  return prompt.y >= question.y + question.h - 1 && prompt.x < question.x + question.w && question.x < prompt.x + prompt.w;
}

/**
 * How far to move the view when a check comes back (item 287): the prompt (what the person
 * expected or explained) and what it waited for, together when they fit; when too tall for both,
 * the answer whole at the bottom of the view with as much of the prompt above it as fits; when too
 * wide, or the answer is itself taller than the view, as `revealPan` on the answer.
 */
export function comparePan(view: Box, prompt: Box | undefined, revealed: Box) {
  if (!prompt) return revealPan(view, revealed);
  const x = Math.min(prompt.x, revealed.x), y = Math.min(prompt.y, revealed.y);
  const both = { x, y, w: Math.max(prompt.x + prompt.w, revealed.x + revealed.w) - x, h: Math.max(prompt.y + prompt.h, revealed.y + revealed.h) - y };
  if (both.w > view.w || revealed.h > view.h) return revealPan(view, revealed);
  if (both.h <= view.h) return revealPan(view, both);
  return revealPan(view, { x: both.x, w: both.w, y: revealed.y + revealed.h - view.h, h: view.h });
}

/** Where the prompt goes on a window with room for it beside what it checks (see checkLayout). */
export function checkPlacement(answer: Box, others: readonly Box[]) {
  const { x, y } = checkLayout(answer, others);
  return { x, y };
}

type Promptish = { id: string; type: string; status?: unknown; meta: Record<string, unknown> };

/**
 * The open guess-first prompt an answer to this ask is held behind as it lands, if any. A
 * clarifying question from the agent is never held: the person has to read it to reply.
 */
export function holdingPrompt(prompts: readonly Promptish[], askId: string, opts: { clarifying?: boolean } = {}) {
  if (opts.clarifying) return undefined;
  return prompts.find((p) => p.type === "prompt" && p.status === "open" && p.meta.check === askId && p.meta.predict === true)?.id;
}

/**
 * A Check me prompt the person has open (explain-first on an answer or a settled thought, or
 * guess-first on their own waiting question): their private attempt, not given as an ask's context
 * until they commit or skip it (item 204). A committed guess is theirs to share, so it is given.
 */
export function isOpenCheckPrompt(shape: { type: string; meta: Record<string, unknown>; props?: unknown }) {
  return shape.type === "prompt" && typeof shape.meta.check === "string" && (shape.props as { status?: unknown } | undefined)?.status === "open";
}

type KeyLike = { key: string; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean; isComposing?: boolean };

/** ⌘/Ctrl+↵ in a Check me box commits it, as it sends a card on the board (item 200). */
export function checkCommitKey(e: KeyLike) {
  return e.key === "Enter" && (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && !e.isComposing;
}

/**
 * What is selected once a check is committed or skipped, so the person's next key (P, X, S, C)
 * acts on what came back (item 200): the answer the check held, or the settled thought it
 * covered; nothing when a guess was committed before its answer came.
 */
export function checkReturn(c: { revealed: readonly string[]; checked: string | undefined; ownSettled: boolean }): string[] {
  if (c.revealed.length) return [...c.revealed];
  return c.ownSettled && c.checked ? [c.checked] : [];
}

/**
 * What is brought into view once a check is committed or skipped, to compare (items 198, 286):
 * the answer the check held; or the settled thought it covered, with the prompt holding what the
 * person wrote (a covered thought is never hidden, so it is not among what came back); nothing for
 * a guess committed before its answer came. When both do not fit, the top-left (the thought, on a
 * phone) is shown first.
 */
export function checkCompare(c: { revealed: readonly string[]; checked: string | undefined; ownSettled: boolean; prompt: string }): string[] {
  if (c.revealed.length) return [...c.revealed];
  return c.ownSettled && c.checked ? [c.checked, c.prompt] : [];
}

/**
 * Whether any of an ask's answers is held behind the person's open guess (item 201): only then
 * does the question say "held until you commit your guess or skip". An answer the person put away
 * to explain from memory (explain-first Check me) is not behind a guess.
 */
export function heldByGuess(answers: readonly { meta: Record<string, unknown> }[], prompt: (id: string) => { type: string; status?: unknown; meta: Record<string, unknown> } | undefined) {
  return answers.some((a) => {
    const id = a.meta.revealAfter;
    if (typeof id !== "string") return false;
    const p = prompt(id);
    return p?.type === "prompt" && p.status === "open" && typeof p.meta.check === "string" && p.meta.predict === true;
  });
}
