// Rules for asks that need no editor, so they can be tested directly.
import { SHORT_CJK, SUGGESTIONS, hasAbstractEnding, materialLanguage, thoughtLanguage } from "./thought-language";

/** Chinese and Japanese characters, written without spaces between words: two make a word (item 188). */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
/** Their punctuation and full-width forms, which count for nothing. */
const UNSPACED_MARK = /[\u3000-\u303f\u30fb\u30fc\uff00-\uffef]/u;

/**
 * Cut an answer that runs long: one step, never a wall of text. Words are counted by spaces, and
 * in Chinese and Japanese, which have none, two characters count as a word and the cut falls
 * between characters, the text otherwise as written.
 */
export function capWords(text: string, max: number) {
  const t = text.trim();
  if (!UNSPACED.test(t)) {
    const words = t.split(/\s+/);
    return words.length <= max ? t : `${words.slice(0, max).join(" ")}…`;
  }
  let weight = 0;
  for (const m of t.matchAll(/\s+|[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\u3000-\u303f\u30fb\u30fc\uff00-\uffef]|[^\s\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\u3000-\u303f\u30fb\u30fc\uff00-\uffef]+/gu)) {
    const token = m[0];
    const w = /^\s/.test(token) || UNSPACED_MARK.test(token) ? 0 : UNSPACED.test(token) ? 0.5 : 1;
    if (weight + w > max) return `${t.slice(0, m.index).trimEnd()}…`;
    weight += w;
  }
  return t;
}

/**
 * The text of each answer card. Options are lettered; with dimensions, each option lists the
 * same dimensions in the same order under its headline (finding 6: compare down a line).
 */
export function answerTexts(input: { text?: string; alternatives?: string[]; dimensions?: string[]; values?: string[][] }) {
  if (!input.alternatives) return [capWords(input.text ?? "", 90)];
  return input.alternatives.map((text, i) => {
    // With dimensions each card is one line per field, so a field's own line breaks become spaces.
    const one = (t: string) => (input.dimensions ? t.replace(/\s+/g, " ").trim() : t);
    const head = `${"ABCD"[i]} · ${capWords(one(text), input.dimensions ? 30 : 60)}`;
    const lines = (input.dimensions ?? []).map((d, j) => `${one(d)}: ${capWords(one(input.values?.[i]?.[j] ?? ""), 12)}`);
    return [head, ...lines].join("\n");
  });
}

/** An option card's rich text: its headline, then one paragraph per dimension with the name in bold. */
export function optionRichText(text: string, dimensions: string[]) {
  const [head, ...lines] = text.split("\n");
  // An empty line is an empty paragraph: the editor refuses a text node with no text.
  const para = (content: { type: string; text: string; marks?: unknown[] }[]) => {
    const filled = content.filter((t) => t.text.length > 0);
    return filled.length ? { type: "paragraph", content: filled } : { type: "paragraph" };
  };
  return {
    type: "doc",
    content: [
      para([{ type: "text", text: head }]),
      ...lines.map((line, j) => {
        const label = `${dimensions[j]}:`;
        return line.startsWith(label)
          ? para([{ type: "text", text: label, marks: [{ type: "bold" }] }, ...(line.length > label.length ? [{ type: "text", text: line.slice(label.length) }] : [])])
          : para([{ type: "text", text: line }]);
      }),
    ],
  };
}

export const ANSWER_W = 340;
export const OPTION_W = 250;
export const OPTION_GAP = 20;
/** Room under the ask for its status line. */
export const STATUS_ROOM = 46;

/** One line of an ask's state line on the board (12.5 px type at 1.35 line height, page units). */
export const STATUS_LINE_H = 12.5 * 1.35;

/**
 * How many lines an ask's state line may take when something sits `room` under its question (from
 * `statusRoom`), or undefined when nothing does. The line starts 6 px under the question; each line
 * it keeps ends above what is under it, and it keeps at least one (item 284: an answered question's
 * own answers sit STATUS_ROOM under it, room for two).
 */
export function statusLinesFit(room: number) {
  if (!Number.isFinite(room)) return undefined;
  return Math.max(1, Math.floor((room - 6) / STATUS_LINE_H));
}

/** Narrowest an answer card gets on a small window. */
export const MIN_ANSWER_W = 200;
/** Screen room the canvas chrome takes beside an answer: the tool strip on the left, a margin on the right. */
export const ANSWER_CHROME = 104;

/**
 * How answers fit the room they land in (page units): a card narrows to the room on a phone,
 * and alternatives go as many to a row as fit, so none lands off screen.
 */
export function answerFit(count: number, available: number) {
  const multi = count > 1, full = multi ? OPTION_W : ANSWER_W;
  const w = Math.max(MIN_ANSWER_W, Math.min(full, Math.floor(available)));
  const perRow = multi ? Math.max(1, Math.min(count, Math.floor((available + OPTION_GAP) / (w + OPTION_GAP)))) : 1;
  return { w, perRow };
}

/**
 * Where answers go: under the ask, alternatives side by side so they can be compared, in as
 * many rows as the room (`available`, page units) needs.
 */
export function answerLayout(anchor: { x: number; y: number }, texts: string[], available = Infinity) {
  const count = texts.length, { w, perRow } = answerFit(count, available);
  const cards = Array.from({ length: count }, (_, i) => ({ dx: (i % perRow) * (w + OPTION_GAP), row: Math.floor(i / perRow), w }));
  // Roughly how tall each row's tallest card will be, so the answers are placed clear of what is below.
  const perLine = Math.max(12, Math.floor((w - 40) / 8.6));
  const tall = (t: string) => Math.max(Math.ceil(t.length / perLine) * 23 + 40, 70);
  const rows = Math.ceil(count / perRow);
  const heights = Array.from({ length: rows }, (_, r) => Math.max(...texts.slice(r * perRow, (r + 1) * perRow).map(tall)));
  const h = heights.reduce((sum, x) => sum + x, 0) + (rows - 1) * OPTION_GAP;
  const across = Math.min(count, perRow);
  return { box: { x: anchor.x, y: anchor.y + STATUS_ROOM, w: across * w + (across - 1) * OPTION_GAP, h }, cards };
}

/** A card that ends in a question mark is a question, and is sent as soon as it is written. */
export const isQuestion = (text: string) => /[?？]\s*$/.test(text.trim());

/**
 * A card the canvas placed pointing at something: a comment from C, the pink card Ask opens beside
 * an agent's answer, a clicked suggestion. The canvas chose where it sits, so what it lands beside
 * means nothing (item 164). Only these carry `targetId`; a card the person wrote freely gets
 * `targetIds` when it is sent, never `targetId`.
 */
export const pointsAt = (meta: Record<string, unknown>) =>
  typeof meta.targetId === "string" && Array.isArray(meta.targetIds) && meta.targetIds.length > 0;

/** What sitting beside a card adds to an ask: nothing when the card points at something. */
export const besideFor = <T>(meta: Record<string, unknown>, near: T[]): T[] => (pointsAt(meta) ? [] : near);

/** A sensible first question for what is selected: a question is answered, a thought is probed. */
export function suggestQuestion(selectedText: string) {
  return /\?\s*$/.test(selectedText.trim()) ? "Answer this" : "";
}

export const starters = [SUGGESTIONS.en.missing, SUGGESTIONS.en.alternatives, SUGGESTIONS.en.holes];
/** An imported record is an argument to judge, so its first starter asks exactly that. */
export const recordStarters = [SUGGESTIONS.en.valid, SUGGESTIONS.en.defence, SUGGESTIONS.en.holes];

/** A whole word in any script: no letter, mark or digit right before or after it. */
const word = (alternatives: string) => new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${alternatives})(?![\\p{L}\\p{M}\\p{N}])`, "iu");
/** Abstract nouns: a short thought made of them is a claim that needs an example. */
const ABSTRACT = word("\\p{L}+(?:ity|ness|ism|ance|ence)|quality|quantity|value|strategy|vision|culture|growth|freedom|focus");
/**
 * A reason or a proposal, in English and in other languages people write their thoughts in
 * (item 149): Spanish, French, German, Portuguese, Italian and Dutch as whole words; Chinese and
 * Japanese, written without spaces, as they stand. A word that is also common English ("car",
 * "also", "da") is left out, so English text never gets a false cue.
 */
const REASON_WORDS = [
  "because|since|so|therefore|thus|hence",
  "porque|ya que|así que|por eso|por lo tanto", // es
  "parce que|puisque|donc|c['’]est pourquoi", // fr
  "weil|deshalb|daher|deswegen|darum", // de
  "portanto|por isso|já que", // pt ("pois" is also French for peas)
  "perché|poiché|quindi|dunque", // it
  "omdat|dus|daarom", // nl ("want" is English)
];
const PROPOSAL_WORDS = [
  "should|must|ought|need to|needs to|let['’]s",
  "deberíamos|debemos|debería|hay que|tenemos que", // es
  "il faut|devrions|devons|devrait|on doit", // fr
  "sollten|sollte|müssen", // de (not "muss": an English verb too)
  "devemos|deveríamos|devia|precisamos", // pt
  "dovremmo|dobbiamo|bisogna|dovrebbe", // it
  "moeten|zouden|zou moeten|laten we", // nl
];
const REASON = word(REASON_WORDS.join("|"));
const PROPOSAL = word(PROPOSAL_WORDS.join("|"));
// "ので" only as the reason it says: not inside "もので" (a thing that was) or "のでは" (isn't it).
const REASON_CJK = /因为|因為|所以|因此|(?<!も)ので(?!は)|だから|なぜなら/u;
// French elides "parce que" before a vowel ("parce qu'il"): a letter follows the apostrophe, so it
// cannot take word()'s closing boundary and is matched on its own.
const REASON_ELIDED = /(?<![\p{L}\p{M}\p{N}])parce qu['’]/iu;
const PROPOSAL_CJK = /应该|應該|必须|必須|我们要|べき|しなければ|しましょう/u;

/**
 * What one thought's own words invite, if anything (principles row 7, recognising beats
 * recalling; and row 5, concrete before abstract): a list, which matters most; a number, where it
 * comes from; a reason, the strongest objection; a proposal, what would make it wrong; a short
 * abstract claim, a concrete example. Reasons and proposals are read in several languages, and a
 * short abstract claim by its abstract-noun endings in English and the Romance and Germanic
 * languages, and by listed abstract nouns in Chinese and Japanese (item 181). The suggestion is
 * written in the thought's own language (item 158), English when that is unclear.
 */
export function textCue(text: string): string | undefined {
  const t = text.trim();
  if (!t) return undefined;
  const lang = thoughtLanguage(t), say = SUGGESTIONS[lang];
  const lines = t.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  if (lines.length >= 2) return say.list;
  if (/\p{Nd}/u.test(t)) return say.number;
  if (REASON.test(t) || REASON_ELIDED.test(t) || REASON_CJK.test(t)) return say.reason;
  if (PROPOSAL.test(t) || PROPOSAL_CJK.test(t)) return say.proposal;
  // Chinese and Japanese are written without spaces: short is counted in characters (item 181).
  const short = lang === "zh" || lang === "ja"
    ? (t.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu) ?? []).length <= SHORT_CJK
    : t.split(/\s+/).length <= 6;
  if (short && (lang === "en" ? ABSTRACT.test(t) : hasAbstractEnding(t, lang))) return say.abstract;
  return undefined;
}

/**
 * Starters chosen from what is selected, so the person recognises a next step rather than
 * recalling one. Several objects invite comparison on stated dimensions, not a verdict. They are
 * written in the language of the material (items 158 and 180): one thought's own words, or for
 * several objects, a frame, a chart, a dataset or a record, the text of all of them and of what
 * they hold (`holds`: a frame's name and contents, a record's fields, a dataset's title, columns
 * and values). English when that is unclear.
 */
export function startersFor(selection: readonly { type: string; text: string; holds?: string }[], record = false): string[] {
  const [only] = selection;
  // One thought is read as one text, as textCue reads it, so its cue and next steps agree.
  const one = !record && selection.length === 1 && !only.holds && only.type !== "frame" && only.type !== "chart" && only.type !== "dataset";
  const lang = one ? thoughtLanguage(only.text) : materialLanguage(selection.flatMap((s) => [s.text, s.holds ?? ""]));
  const say = SUGGESTIONS[lang];
  if (record) return [say.valid, say.defence, say.holes];
  if (!only) return starters;
  if (selection.length > 1) return [say.compare, say.differ, say.common];
  // A frame is what the person put together, and its contents are sent with the ask (`inside`).
  if (only.type === "frame") return [say.groupCommon, say.groupMissing, say.list];
  // A chart's bars, filter and selection, and a dataset's columns and first rows, go with the ask.
  if (only.type === "chart") return [say.shows, say.standsOut, say.explain];
  if (only.type === "dataset") return [say.dataIn, say.dataChart, say.dataOdd];
  if (isQuestion(only.text)) return [say.answer, say.change, say.alternatives];
  // One thought: what its words invite comes first, then the usual next step.
  const cue = textCue(only.text);
  if (cue) return [cue, say.missing, say.alternatives];
  return [say.missing, say.alternatives, say.holes];
}
/** How long an agent that acted on the tab counts as still connected. */
export const RECENT_MS = 10 * 60_000;

type StatusAsk = { state: string; agent?: string; note?: string; error?: string; read?: string; askedAt: number; startedAt?: number; answeredAt?: number };
type StatusOpts = Parameters<typeof statusLineOf>[1];

/**
 * What an ask shows under itself, for each state. `whole` marks a line that says what to do next
 * (failed, nobody listening, and on paired.cc an account no agent listens for, whose lines are
 * "waiting"): it is never cut to one line (item 173), and goes where it has room (item 172).
 */
export function askStatusLine(ask: StatusAsk, opts: StatusOpts) {
  const line = statusLineOf(ask, opts);
  const whole = line.tone === "failed" || line.tone === "nobody" || (opts.listeners === null && line.tone === "waiting");
  return whole ? { ...line, whole: true as const } : line;
}

function statusLineOf(
  ask: StatusAsk,
  opts: {
    listeners: string[] | null;
    hosted?: boolean;
    now: number;
    given: string;
    /** The last agent that acted on this tab (any operation), if any. */
    recent?: { actor: string; at: number } | null;
    /** The answer is held behind the person's guess (Check me before it came, item 197). */
    held?: boolean;
    /** Answered, but no answer is left on the board: undone or deleted (item 219). */
    gone?: boolean;
    /** The answer is a question back the person has not replied to: their turn (item 303). */
    askedBack?: boolean;
  },
) {
  const secs = (from: number, to: number) => `${Math.max(1, Math.round((to - from) / 1000))}s`;
  // Never "answered" over nothing: the person's undo takes the agent's answer back too, and so
  // does deleting it (item 219). Retry asks again.
  if (ask.state === "answered" && opts.gone) return { tone: "failed", text: `${ask.agent ?? "The agent"}'s answer is gone: undone or deleted.`, retry: true };
  if (ask.state === "answered" && opts.askedBack)
    return { tone: "done", text: `${ask.agent ?? "Agent"} asked you back in ${secs(ask.askedAt, ask.answeredAt ?? opts.now)} · Reply on its question` };
  if (ask.state === "answered")
    return {
      tone: "done",
      text: `${ask.agent ?? "Agent"} answered in ${secs(ask.askedAt, ask.answeredAt ?? opts.now)}${opts.held ? " · held until you commit your guess or skip" : opts.given ? ` · also read ${opts.given}` : ""}`,
    };
  if (ask.state === "failed") return { tone: "failed", text: `No answer: ${ask.error ?? "something went wrong"}`, retry: true };
  if (ask.state === "working") {
    // An agent that says nothing for two minutes has stopped; offer the way out.
    if (opts.now - (ask.startedAt ?? ask.askedAt) > QUIET_MS) return { tone: "failed", text: `${ask.agent ?? "The agent"} went quiet.`, retry: true };
    return { tone: "working", text: `${ask.agent ?? "Agent"}: ${ask.note ?? "thinking"} · ${secs(ask.startedAt ?? ask.askedAt, opts.now)}` };
  }
  // Nothing watches for asks, but an agent connected to this tab acted recently: it is there
  // and will answer when the person asks it in their own chat. Say that, not "no agent".
  const seen = !opts.listeners?.length && opts.recent && opts.now - opts.recent.at < RECENT_MS ? opts.recent : null;
  if (seen) {
    const ago = opts.now - seen.at < 60_000 ? secs(seen.at, opts.now) : `${Math.round((opts.now - seen.at) / 60_000)} min`;
    const text = `${seen.actor} was here ${ago} ago. In your chat, ask it to answer this.`;
    return opts.listeners === null ? { tone: "waiting", text } : { tone: "nobody", text, retry: true };
  }
  if (opts.listeners === null) return { tone: "waiting", text: "No agent is listening for this account. Connect yours to get an answer: Menu → Connect an agent." };
  if (!opts.listeners.length && opts.hosted)
    return { tone: "nobody", text: "No agent is listening right now. This ask is answered when one is back; or Menu → Connect an agent.", retry: true };
  if (!opts.listeners.length)
    return { tone: "nobody", text: "No agent is listening. Start one: pnpm --filter @pairedcc/canvas agent", retry: true };
  return { tone: "waiting", text: `Waiting for ${opts.listeners[0]} · ${secs(ask.askedAt, opts.now)}` };
}

/**
 * Item 303: a card the agent placed under an ask as a question back (`answer` with
 * `question: true`). Boards from before the mark know it by its name, "Question", under an ask.
 */
export function isQuestionBack(meta: Record<string, unknown>) {
  if (typeof meta.replyTo !== "string" || meta.option !== undefined) return false;
  return meta.questionBack === true || meta.name === "Question";
}

/**
 * Item 303: the agent's question back that waits for the person: in the ask's latest round, with
 * nothing yet pointed at it (`replied` holds the ids something of the person's points at, as the
 * pink card Reply or Ask opens beside it does). Undefined once they replied, or when the latest
 * round is an answer.
 */
export function askedBack(replies: readonly { id: string; meta: Record<string, unknown> }[], replied: ReadonlySet<string>) {
  if (!replies.length) return undefined;
  const at = Math.max(...replies.map((r) => Number(r.meta.answeredAt) || 0));
  const latest = replies.filter((r) => (Number(r.meta.answeredAt) || 0) === at);
  const back = latest.find((r) => isQuestionBack(r.meta));
  return back && !replied.has(back.id) ? back.id : undefined;
}

/**
 * Item 306: the thought whose queue row an answer also closes. A question back leaves the row of
 * the ask it answered open (the turn is the person's); when the person's reply to that question
 * (`reply`, the asking card's meta) is answered, and not with another question back, the exchange
 * is done, so that ask's row closes too, if still open. `find` looks a shape up by id.
 */
export function askBackClosed(
  reply: Record<string, unknown>,
  find: (id: string) => { id: string; meta: Record<string, unknown> } | undefined,
  answeredWithQuestion: boolean,
) {
  if (answeredWithQuestion || typeof reply.targetId !== "string") return undefined;
  const back = find(reply.targetId);
  if (!back || !isQuestionBack(back.meta)) return undefined;
  const thought = find(back.meta.replyTo as string);
  if (!thought || !thought.meta.ask || thought.meta.status === "resolved") return undefined;
  return thought.id;
}

/** The person's judgement on an object, as the board shows it: boxed (picked) or struck through (crossed out). */
export type AskMark = "picked" | "rejected";
export function markOf(meta: Record<string, unknown>): AskMark | undefined {
  return meta.mark === "picked" || meta.mark === "rejected" ? meta.mark : undefined;
}

export type HistoryEntry = { who: string; said: string; id?: string; mark?: AskMark };
/**
 * One thread from several selected answers: each earlier object once, in order, and none
 * that is already among the selected objects (those are given with their own marks).
 */
export function mergeHistory(entries: HistoryEntry[], targetIds: string[]) {
  const skip = new Set(targetIds), seen = new Set<string>();
  return entries.filter((e) => {
    if (e.id && skip.has(e.id)) return false;
    const key = e.id ?? `${e.who}\u0000${e.said}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** One of a card's own answers, as `earlierRounds` needs it. */
export type OwnAnswer = { id: string; x: number; y: number; answeredAt?: number; answered?: string };
export type EarlierRound = { asked: string } | { answer: string };
/**
 * What a card sent again already had back (item 289): its own answers from before this sending,
 * oldest round first and each round in reading order, so the agent sees what it offered and what
 * the person made of it (the marks travel with each answer). When a round answered other words
 * than the ones before it (the person reworded the question), those words come first. An answer
 * with no time (an older board) counts as the oldest.
 */
export function earlierRounds(answers: readonly OwnAnswer[], ask: { askedAt: number; question: string }): EarlierRound[] {
  const at = (a: OwnAnswer) => a.answeredAt ?? 0;
  const before = answers.filter((a) => at(a) < ask.askedAt).sort((a, b) => at(a) - at(b) || a.y - b.y || a.x - b.x);
  const out: EarlierRound[] = [];
  let words: string | undefined = ask.question, round: number | undefined;
  for (const a of before) {
    if (at(a) !== round) {
      round = at(a);
      if (a.answered !== undefined && a.answered !== words) out.push({ asked: a.answered });
      if (a.answered !== undefined) words = a.answered;
    }
    out.push({ answer: a.id });
  }
  return out;
}

/** How recent an answer must be to count as landing now (a board loaded later is not "landing"). */
export const LANDING_MS = 5_000;

/**
 * Asks whose answer has just landed in this tab: answered, not seen answered before (the key
 * includes the answer time, so a retry's answer lands again), and answered within LANDING_MS.
 * Every key is added to `seen`.
 */
export function landedAnswers(asks: readonly { id: string; answeredAt?: number }[], seen: Set<string>, now: number) {
  const landed: string[] = [];
  for (const a of asks) {
    if (a.answeredAt === undefined) continue;
    const key = `${a.id}@${a.answeredAt}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (now - a.answeredAt <= LANDING_MS) landed.push(a.id);
  }
  return landed;
}

/**
 * Item 228: an agent's reply to a comment (not an ask: an ask's answers land as the ask) lands on
 * that comment at the time it was made, one entry per comment for its newest reply, in the shape
 * landedAnswers takes, so a reply is brought into view by the same rule as an answer (#87).
 */
export function replyLandings(shapes: readonly { id: string; meta: Record<string, unknown> }[]) {
  const asks = new Set(shapes.filter((s) => s.meta.ask && typeof s.meta.ask === "object").map((s) => s.id));
  const newest = new Map<string, number>();
  for (const s of shapes) {
    const to = s.meta.replyTo, at = s.meta.createdAt;
    if (typeof to !== "string" || typeof at !== "number" || asks.has(to) || s.meta.author === "Human") continue;
    newest.set(to, Math.max(newest.get(to) ?? 0, at));
  }
  return [...newest].map(([id, answeredAt]) => ({ id, answeredAt }));
}

/**
 * What to tell the person when an ask on a page they are not looking at is answered or fails:
 * the agent responded, so it must be seen (never silence). Nothing when the ask is on screen,
 * where its own status line says it, or when its state did not just change to an outcome.
 */
export function elsewhereNotice(
  before: { state: string } | undefined,
  after: { state: string; agent?: string } | undefined,
  where: { onScreen: boolean; question: string; pageName: string },
) {
  if (!after || where.onScreen || before?.state === after.state) return undefined;
  const asked = `“${where.question.length > 40 ? `${where.question.slice(0, 39)}…` : where.question}”`;
  const page = `on the page “${where.pageName}”`;
  if (after.state === "answered") return `✦ ${after.agent ?? "Your agent"} answered ${asked} ${page}.`;
  if (after.state === "failed") return `Your ask ${asked} ${page} could not be answered. Show it to retry.`;
  return undefined;
}

/**
 * What Show selects on the ask's page: the answers to the ask (board order, hidden ones left
 * out), or the ask itself when it failed or its answers are gone, so Retry or the ask's status
 * is on the selection. Nothing for a state that is not an outcome.
 */
export function elsewhereShow(
  state: string,
  askId: string,
  shapes: { id: string; replyTo?: unknown; hidden?: boolean }[],
): string[] {
  if (state === "failed") return [askId];
  if (state !== "answered") return [];
  const answers = shapes.filter((s) => s.replyTo === askId && !s.hidden).map((s) => s.id);
  return answers.length ? answers : [askId];
}

/** How long a notice stays: long enough to read, and to press its button when it has one. */
export const noticeMs = (hasAction: boolean) => (hasAction ? 12000 : 3500);

/**
 * When a notice goes: never while the pointer is over it or focus is in it (the person is
 * reading it or about to press Show), and its full time again once they leave it.
 */
export const noticeDelay = (hasAction: boolean, held: boolean) => (held ? null : noticeMs(hasAction));

/** Gap kept between the selection bar and the window's edges. */
export const BAR_MARGIN = 8;
/** Left edge that keeps the bar clear of the tool strip, when the window has room for that. */
export const TOOLS_CLEAR = 70;
/** Height of the bar when its buttons fit on one row. */
export const BAR_ROW = 44;

/**
 * Where the selection bar (or the Ask box) goes, given its real width and the window's width:
 * at the selection's left edge, above it if there is room, never past either edge of the
 * window. On a phone it narrows to the window and may cover the tool strip rather than run off
 * screen, because a send button nobody can reach is worse than a strip hidden for a moment.
 */
type ScreenBox = { x: number; y: number; maxX: number; maxY: number };
/** Gap between the selection and a bar placed under, right or left of it. */
const BAR_GAP = 12;

/**
 * Where the selection bar goes, in screen pixels. Above the selection by default. Given what else
 * is on screen (`around`), it never covers the person's words when a clear place exists: the first
 * of above, under, right and left of the selection (level with its top) that meets no obstacle and
 * stays inside the window. When none is clear it stays above, as before (item 273), except that a
 * phone docks it just above the bottom controls when that strip is clear (item 274).
 */
export function placeBar(
  sel: { x: number; y: number; bottom: number; right?: number },
  barWidth: number,
  viewWidth: number,
  barHeight = BAR_ROW,
  around?: { obstacles: ScreenBox[]; viewHeight: number; controls?: ScreenBox[]; dock?: boolean },
) {
  const width = Math.min(barWidth, viewWidth - 2 * BAR_MARGIN);
  const right = viewWidth - width - BAR_MARGIN;
  const minLeft = right >= TOOLS_CLEAR ? TOOLS_CLEAR : BAR_MARGIN;
  const left = Math.max(minLeft, Math.min(sel.x, right));
  // A bar whose buttons wrap to a second row (a phone) is taller: it is lifted by its real
  // height, so it never covers the top of what is selected.
  const height = Math.max(BAR_ROW, barHeight);
  const lift = height + 6;
  const above = { left, top: sel.y - lift, width };
  const fallback = { left, top: sel.y - lift > 52 ? sel.y - lift : sel.bottom + BAR_GAP, width };
  if (!around?.obstacles.length) return fallback;
  const candidates = [above, { left, top: sel.bottom + BAR_GAP, width }];
  if (sel.right !== undefined) {
    candidates.push({ left: sel.right + BAR_GAP, top: sel.y, width });
    candidates.push({ left: sel.x - BAR_GAP - width, top: sel.y, width });
  }
  const inside = (c: { left: number; top: number }) =>
    c.left >= minLeft && c.left + width <= viewWidth - BAR_MARGIN && c.top > 52 && c.top + height <= around.viewHeight - BAR_MARGIN;
  const meets = (c: { left: number; top: number }, o: ScreenBox) => o.x < c.left + width && c.left < o.maxX && o.y < c.top + height && c.top < o.maxY;
  const clear = (c: { left: number; top: number }) => !around.obstacles.some((o) => meets(c, o));
  // The window's bottom controls (undo, zoom) hide a bar as a card would: a place under them is not
  // clear (item 290). The tool strip is left out: on a phone the bar may cover it rather than leave.
  const bottomControls = (around.controls ?? []).filter((c) => c.y > around.viewHeight / 2);
  const near = candidates.find((c) => inside(c) && clear(c) && !bottomControls.some((o) => meets(c, o)));
  // Never while the person writes: a phone's keyboard may cover the bottom of the window.
  if (near || viewWidth >= DOCK_BELOW || around.dock === false) return near ?? fallback;
  // A phone with nothing clear next to the selection (options about 20 px apart): the bar docks
  // just above the bottom controls, if that strip is clear (item 274).
  const controls = around.controls ?? [];
  const floor = Math.min(around.viewHeight, ...controls.filter((c) => c.y > around.viewHeight / 2).map((c) => c.y));
  const dock = { left, top: floor - BAR_MARGIN - height, width };
  const offControls = !controls.some((o) => meets(dock, o));
  // Never over the selection itself: a selection running past the window's bottom (a pasted note)
  // reaches the dock, and the bar would sit on its own words (item 293).
  const selected = { x: sel.x, y: sel.y, maxX: sel.right ?? Infinity, maxY: sel.bottom };
  return inside(dock) && clear(dock) && offControls && !meets(dock, selected) ? dock : fallback;
}

/** Windows narrower than this (phones) may dock the selection bar at the bottom (item 274). */
export const DOCK_BELOW = 600;

/** An ask's state line wraps within its card's width (page units): readable, never a long strip. */
export function statusWidth(cardWidth: number) {
  return Math.min(640, Math.max(260, Math.round(cardWidth)));
}

/** Gap between an ask and an answer placed beside it. */
export const BESIDE_GAP = 40;
/** How far an answer may slide down from under its ask before beside is tried. */
export const ANSWER_SLIDE = 28;

/**
 * Under the ask, or beside it: an answer belongs next to its own ask. Under is the default; when
 * the space under the ask is taken (later asks stacked below it), the answer would slide down
 * past them and sit under someone else's question, so it goes beside its ask instead, unless
 * beside would slide further.
 */
export function pickAnswerSpot(underSlide: number, besideSlide: number): "under" | "beside" {
  return underSlide <= ANSWER_SLIDE || underSlide <= besideSlide ? "under" : "beside";
}

type XYWH = { x: number; y: number; w: number; h: number };
/**
 * What an answer keeps clear of (item 278): each object shown, and each folded line, drawn over
 * the board in place of the thread it folded. What a fold hid is not in the way: its line stands
 * for it, as for a card written with N since item 268.
 */
export function answerObstacles(shapes: readonly { box: XYWH; foldHidden: boolean }[], foldLines: readonly XYWH[]): XYWH[] {
  return [...shapes.filter((s) => !s.foldHidden).map((s) => s.box), ...foldLines];
}

const meets = (a: XYWH, b: XYWH) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** An answer's first spot: nudged down until it, with a little air, covers nothing in `others`. */
export function nudgeDown(box: XYWH, others: readonly XYWH[]): XYWH {
  const spot = { ...box };
  // Leave a little air around the new card, and keep going past a tall column of earlier answers.
  const roomy = () => ({ x: spot.x - 8, y: spot.y - 14, w: spot.w + 16, h: spot.h + 28 });
  for (let i = 0; i < 60 && others.some((o) => meets(roomy(), o)); i++) spot.y += 28;
  return spot;
}

/**
 * An answer's measured re-check: the nearest spot at or below `box` that covers nothing in
 * `others` (with the same air as `nudgeDown`), stepping past the bottom of whatever it meets, so a
 * tall obstacle is never accepted as a place to land.
 */
export function slideBelow(box: XYWH, others: readonly XYWH[]): XYWH {
  const spot = { ...box };
  for (let i = 0; i < 200; i++) {
    const room = { x: spot.x - 8, y: spot.y - 14, w: spot.w + 16, h: spot.h + 28 };
    const hit = others.filter((o) => meets(room, o));
    if (!hit.length) return spot;
    spot.y = Math.max(...hit.map((o) => o.y + o.h)) + 14;
  }
  return spot;
}
/**
 * Where an answer row starting at `row` would be read as the answer to the question `q`: just
 * under it (left edges aligned) or just beside it (level with its top).
 */
export function readsAsAnswerTo(row: { x: number; y: number }, q: XYWH) {
  const under = Math.abs(row.x - q.x) <= 4 && row.y >= q.y + q.h && row.y <= q.y + q.h + 90;
  const beside = row.x >= q.x + q.w && row.x <= q.x + q.w + 90 && Math.abs(row.y - q.y) <= 30;
  return under || beside;
}

/**
 * The same row moved right, level, until it covers nothing (with the air `freeSpot` leaves), or
 * undefined when nothing within `reach` is clear. For an answer whose question has its neighbours'
 * answers both under and beside it: level with its own question, past the rows in the way.
 */
export function slideRight(box: XYWH, others: readonly XYWH[], reach = 1600) {
  const hit = (a: XYWH, b: XYWH) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const roomy = (x: number) => ({ x: x - 8, y: box.y - 14, w: box.w + 16, h: box.h + 28 });
  for (let x = box.x; x <= box.x + reach; ) {
    const blocking = others.filter((o) => hit(roomy(x), o));
    if (!blocking.length) return { ...box, x };
    // Jump past the furthest-right thing in the way rather than creeping.
    x = Math.max(x + 28, ...blocking.map((o) => o.x + o.w + 8 + 1));
  }
  return undefined;
}

/** Room a state line needs to show every line (up to four, with its button): page units. */
export const STATUS_FULL = 84;
/** Gap between a question and a state line placed beside it. */
export const STATUS_SIDE_GAP = 14;
/** Screen px at the window's top a state line placed above its question keeps clear of (the top bar). */
export const STATUS_TOP_CLEAR = 52;

/** The visible board in page units, less the top bar, for where a whole state line may go. */
export function statusView(viewport: XYWH, zoom: number): XYWH {
  const top = STATUS_TOP_CLEAR / (zoom || 1);
  return { x: viewport.x, y: viewport.y + top, w: viewport.w, h: Math.max(0, viewport.h - top) };
}

/**
 * Where a state line that is never cut short (failed, or nobody listening: it says what to do
 * next) goes: under its question when there is room for every line, else beside the question when
 * that side is clear, so it is never drawn over a card close under the question (item 172). On a
 * phone there is no room beside, so it goes above the question when that is clear and on screen
 * (item 265; `y` is then where the line's bottom sits). With nowhere clear it stays under, as before.
 */
export function statusSpot(q: XYWH, others: readonly XYWH[], width: number, view?: XYWH): { side: "under" | "beside" | "above"; x: number; y: number } {
  const under = { side: "under" as const, x: q.x, y: q.y + q.h };
  if (statusRoom(q, others, width) >= STATUS_FULL) return under;
  const clear = (box: XYWH) => !others.some((o) => o.x < box.x + box.w && o.x + o.w > box.x && o.y < box.y + box.h && o.y + o.h > box.y);
  const box = { x: q.x + q.w + STATUS_SIDE_GAP, y: q.y, w: width, h: Math.max(STATUS_FULL, q.h) };
  // Beside must be on screen too (a phone has no room right of the card).
  const offScreen = view !== undefined && box.x + box.w > view.x + view.w;
  if (!offScreen && clear(box)) return { side: "beside", x: box.x, y: box.y };
  // Above, only where the view is known: a line pushed under the top bar is no better than under.
  const over = { x: q.x, y: q.y - STATUS_SIDE_GAP - STATUS_FULL, w: width, h: STATUS_FULL };
  if (view !== undefined && over.y >= view.y && clear(over)) return { side: "above", x: q.x, y: q.y - STATUS_SIDE_GAP };
  return under;
}

/**
 * How much room there is under a question for its state line: the gap to the nearest object below
 * it that the line would run into (`width` wide from the question's left edge).
 */
export function statusRoom(q: XYWH, others: readonly XYWH[], width: number) {
  const bottom = q.y + q.h;
  const below = others.filter((o) => o.x < q.x + width && o.x + o.w > q.x && o.y + o.h > bottom && o.y >= bottom - 4);
  return below.length ? Math.max(0, Math.min(...below.map((o) => o.y)) - bottom) : Infinity;
}

/**
 * What a screen reader is told when an ask's state changes, once per change: sent and
 * waiting, taken by an agent, answered (and where), or failed (and that Retry is there).
 * Undefined when nothing changed, so the ticking clock on the state line is never read out.
 */
export function askAnnouncement(
  previous: string | undefined,
  ask: { state: string; question?: string; agent?: string; note?: string; error?: string; held?: boolean },
  answers: number,
): string | undefined {
  if (previous === ask.state) return undefined;
  const who = ask.agent ?? "An agent";
  switch (ask.state) {
    case "waiting":
      return `Asked “${ask.question ?? ""}”. Waiting for an agent.`;
    case "working":
      return `${ask.agent ?? "An agent"} is working on your ask${ask.note ? `: ${ask.note}` : ""}.`;
    case "answered":
      // Held behind the person's guess (Check me before it came, item 197): not shown yet.
      if (ask.held) return `${who} answered. It is held until you commit your guess or skip.`;
      return `${who} answered${answers > 1 ? ` with ${answers} options` : ""}, under your ask.`;
    case "failed":
      return `Your ask failed${ask.error ? `: ${ask.error}` : ""}. Retry is under the ask.`;
    case "quiet":
      return `${who} went quiet. Retry is under the ask.`;
    case "gone":
      return `${ask.agent ?? "The agent"}'s answer is gone: undone or deleted. Retry is under the ask.`;
    default:
      return undefined;
  }
}

/** How long a working agent may say nothing before the ask is treated as gone quiet. */
export const QUIET_MS = 120_000;

/**
 * The state an announcement is about: the ask's own state, or "quiet" once a working agent has
 * said nothing past the timeout (its line then offers Retry, so that change is news too).
 */
export function announceState(ask: { state: string; askedAt: number; startedAt?: number }, now: number, gone = false) {
  if (ask.state === "answered" && gone) return "gone";
  return ask.state === "working" && now - (ask.startedAt ?? ask.askedAt) > QUIET_MS ? "quiet" : ask.state;
}

/**
 * Text for a polite live region. The same words twice in a row would leave the region unchanged
 * and unspoken, so a repeat alternates a trailing no-break space that changes the text, not the words.
 */
export function liveText(previous: string, text: string) {
  return previous === text ? `${text}\u00a0` : text;
}

/**
 * How many cards the latest answer to an ask placed: one card, or two to four options. Cards an
 * answer places share its `answeredAt`, so an earlier clarifying question or round of options is
 * not counted with it. Cards from before that stamp are grouped by creation within two seconds.
 */
export function optionsInLatestRound(replies: { answeredAt?: number; at?: number; option?: unknown }[]) {
  if (!replies.length) return 0;
  const stamped = replies.filter((r) => typeof r.answeredAt === "number");
  if (stamped.length) {
    const latest = Math.max(...stamped.map((r) => r.answeredAt!));
    return stamped.filter((r) => r.answeredAt === latest).length;
  }
  const latest = Math.max(...replies.map((r) => r.at ?? 0));
  return replies.filter((r) => (r.at ?? 0) >= latest - 2000).length;
}

/**
 * What the selection bar's first button does for one selected ask: an ask that failed, went
 * quiet or was not heard is sent again (its state line offers the same), anything else is asked
 * about. Undefined: Ask as usual.
 */
export function retryLabel(line: { tone: string; retry?: boolean }): "Retry" | "Send again" | undefined {
  if (!line.retry) return undefined;
  return line.tone === "nobody" ? "Send again" : "Retry";
}

/**
 * An image or video as an ask gives it: the agent answers from text only, so it gets the file
 * name, size, caption and alt text the board holds, and is told plainly when there is none.
 */
export function describeImage(i: { kind: "image" | "video"; name?: string; w?: number; h?: number; caption?: string; alt?: string }) {
  const label = i.kind === "video" ? "Video" : "Image";
  const name = i.name?.trim(), caption = i.caption?.trim(), alt = i.alt?.trim();
  const size = i.w && i.h ? `${Math.round(i.w)}×${Math.round(i.h)} px` : "";
  if (!name && !caption && !alt) return size ? `${label}, ${size}.` : `${label} with no file name, caption or alt text: you cannot see it.`;
  const head = [`${label}${name ? ` "${name}"` : ""}`, size].filter(Boolean).join(", ");
  return [`${head}.`, caption ? `Caption: "${caption}".` : "", alt ? `Alt text: "${alt}".` : ""].filter(Boolean).join(" ");
}

type Rect = { x: number; y: number; maxX: number; maxY: number };
const union = (boxes: readonly Rect[]): Rect => ({
  x: Math.min(...boxes.map((b) => b.x)),
  y: Math.min(...boxes.map((b) => b.y)),
  maxX: Math.max(...boxes.map((b) => b.maxX)),
  maxY: Math.max(...boxes.map((b) => b.maxY)),
});
/**
 * What to bring into view when an answer lands: the ask with its answer, or, when the two are
 * taller or wider than the room on screen (on a phone, answers beside the ask), the answer alone,
 * so the news is what is seen (its top first), not the question the person already knows.
 */
export function landingBox(ask: Rect, answers: readonly Rect[], roomHeight: number, roomWidth = Infinity): Rect {
  const both = union([ask, ...answers]);
  if (!answers.length || (both.maxY - both.y <= roomHeight && both.maxX - both.x <= roomWidth)) return both;
  return union(answers);
}

/**
 * Item 301: how far to move each of an answer's cards (page units) so every row of options sits
 * `gap` under the drawn row above it. Rows were stacked at the heights the cards estimated when
 * made; a card drawn shorter leaves a wider gap under it. Cards with the same top are one row and
 * move together; a row is only pulled up, never pushed down onto what lies below.
 */
export function closeRowGaps(cards: readonly { y: number; h: number }[], gap = OPTION_GAP): number[] {
  const tops = [...new Set(cards.map((c) => Math.round(c.y)))].sort((a, b) => a - b);
  const shift = new Map<number, number>();
  let bottom = -Infinity;
  for (const top of tops) {
    const row = cards.filter((c) => Math.round(c.y) === top);
    const target = bottom + gap;
    const dy = Number.isFinite(bottom) && top - target >= 0.5 ? target - top : 0;
    shift.set(top, dy);
    bottom = Math.max(...row.map((c) => c.y + dy + c.h));
  }
  return cards.map((c) => shift.get(Math.round(c.y)) ?? 0);
}

/**
 * How much space each option card needs above one of its dimension lines so that line sits level
 * with the lowest one in its row. `offsets` are where each card's line starts below the card's
 * top and `rows` which row each card is in, in page units; the result is in page units too.
 */
export function levelGaps(offsets: number[], rows: number[]) {
  return offsets.map((o, i) => {
    const lowest = Math.max(...offsets.filter((_, j) => rows[j] === rows[i]));
    return Math.max(0, Math.round((lowest - o) * 10) / 10);
  });
}

/** A card's `meta.levelPads`: one gap per dimension line, or none when the meta is not that. */
export function levelPadsOf(meta: unknown): number[] {
  const pads = (meta as { levelPads?: unknown } | undefined)?.levelPads;
  return Array.isArray(pads) && pads.every((n) => typeof n === "number" && Number.isFinite(n) && n >= 0) ? pads : [];
}

/**
 * A pen stroke has no words of its own; given with an ask it says what it is drawn over (item 154),
 * by the names of the objects under it: at most three, the rest counted.
 */
export function inkText(names: readonly string[]) {
  if (!names.length) return "A pen mark, drawn over nothing with words";
  const quote = (n: string) => {
    const one = n.replace(/\s+/g, " ").trim();
    return `“${one.length > 40 ? `${one.slice(0, 39)}…` : one}”`;
  };
  const shown = names.slice(0, 3).map(quote), more = names.length - shown.length;
  const list = more ? `${shown.join(", ")} and ${more} more` : shown.length > 1 ? `${shown.slice(0, -1).join(", ")} and ${shown[shown.length - 1]}` : shown[0];
  return `A pen mark drawn over ${list}`;
}

type PenGiven = { id: string; type: string; over?: string[]; inside?: PenGiven[] };
/**
 * Item 177 (a): each object a pen mark given in the ask is drawn over carries `penMark`, the mark's
 * id, wherever the ask gives it (targets, what a selected frame holds, cluster, frame objects,
 * pinned). A loop round one card is a mark, not a group, so the group's name can be another card's
 * words; the circled card says it was circled. A pen mark is never marked; the first mark wins.
 */
export function withPenMarks<
  T extends { targets: PenGiven[]; cluster?: PenGiven[]; frame?: { objects: PenGiven[] }; pinned?: PenGiven[] },
>(ask: T): T {
  const lists = [ask.targets, ...ask.targets.map((t) => t.inside ?? []), ask.cluster ?? [], ask.frame?.objects ?? [], ask.pinned ?? []];
  const by = new Map<string, string>();
  for (const list of lists) for (const g of list) if (g.type === "draw") for (const id of g.over ?? []) if (!by.has(id)) by.set(id, g.id);
  if (!by.size) return ask;
  const mark = <G extends PenGiven>(g: G): G => {
    const inside = g.inside ? { inside: g.inside.map(mark) } : {};
    const pen = g.type !== "draw" && by.has(g.id) ? { penMark: by.get(g.id) } : {};
    return { ...g, ...inside, ...pen };
  };
  return {
    ...ask,
    targets: ask.targets.map(mark),
    ...(ask.cluster ? { cluster: ask.cluster.map(mark) } : {}),
    ...(ask.frame ? { frame: { ...ask.frame, objects: ask.frame.objects.map(mark) } } : {}),
    ...(ask.pinned ? { pinned: ask.pinned.map(mark) } : {}),
  };
}

/**
 * Whether a question's own answers are in its state line's way (item 252). Answered, they were
 * placed to leave room for the line under the question, so they are not. Asked again (reworded,
 * retried) while an earlier answer still sits close under it, they are like any card: a line that
 * is never cut short goes beside the question when it can, never over the earlier answer's words.
 */
export function ownAnswersInWay(state: string) {
  return state !== "answered";
}

/**
 * Where a line that is never cut short goes, or undefined when there is room for all of it under
 * the question (then the view is not read, so panning does not recompute every ask). Asked
 * whenever the room is short of a whole line, not only when it is short of one line (item 252):
 * a card 46 to 84 page units under the question was drawn over.
 */
export function fullLineSpot(q: XYWH, others: readonly XYWH[], width: number, view: XYWH) {
  return statusRoom(q, others, width) < STATUS_FULL ? statusSpot(q, others, width, view) : undefined;
}

const sameWords = (text: string) => text.replace(/\s+/g, " ").trim();

/**
 * The question an answer was given to, when the person has reworded it since (item 251). Rewording
 * an answered question sends it again; the earlier answer stays (the agent's cards are the
 * person's to keep or delete) and must not read as an answer to the new words. `answered` is the
 * answer card's `meta.answered`; answers made before it was recorded are never flagged.
 */
export function answeredEarlier(answered: unknown, questionNow: string | undefined): string | undefined {
  if (typeof answered !== "string" || questionNow === undefined) return undefined;
  const then = sameWords(answered), now = sameWords(questionNow);
  return then && now && then !== now ? answered.trim() : undefined;
}

/** What the stale flag on such an answer says, in one readable line. */
export function rewordedReason(earlier: string) {
  const words = sameWords(earlier);
  return `answered the earlier question “${words.length > 120 ? `${words.slice(0, 119).trimEnd()}…` : words}”`;
}
