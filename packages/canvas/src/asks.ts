import { renderHtmlFromRichTextForMeasurement, reverseRecordsDiff, type Editor, type TLPageId, type TLRichText, type TLShape, type TLShapeId } from "tldraw";
import { loopField, loopOutline } from "./loops";
import { z } from "zod";
import { answerInput, askStates, askStatusInput, asksInput, type AskState } from "./protocol";
import { describeObject, revision, richTextPlain, shapeName } from "./operations";
import { HUMAN, authorOf, inkTargets, resolveMark } from "./scratchbook";
import { hasCommentRow } from "./feedback";
import { createCard, createComment } from "./agent-operations";
import { foldLineBoxes } from "./write-spot";
import { ANSWER_CHROME, BESIDE_GAP, answerObstacles, nudgeDown, slideBelow, OPTION_GAP, answerLayout, answerTexts, askBackClosed, closeRowGaps, levelGaps, levelPadsOf, readsAsAnswerTo, slideRight, optionRichText, pickAnswerSpot, capWords, isQuestion, besideFor, describeImage, inkText, markOf, mergeHistory, earlierRounds, type AskMark, type HistoryEntry, withPenMarks } from "./ask-rules";
import { cardLook, cardTextWidth, type CardTone } from "./card-shape";
import { sourceAuthor, sourceOf, sourceText } from "./import-meta";
import { isLeftOut, isPinned, keepForAgent, pinnedFor } from "./leave-out";
import { followers } from "./follow";
import { foldVisibility, hiddenFromAgents } from "./fold";
import { reviewDate } from "./learning/recall";
import { heldUnderPrompt, holdingPrompt, isOpenCheckPrompt } from "./learning/check";
import { unclipFromFrame } from "./frame-edge";
import { clusterAround, relation } from "./arrangement";
import { arrangementLine, checkArrangement } from "./regroup";
import { prototypeEnabled } from "./prototype-flags";
import { groupName } from "./overview";
import { chartText, datasetText, staleReason } from "./data/model";
import { staleness, type ChartShape, type DatasetShape } from "./data/shapes";

// An ask is the human's question to an agent, attached to what they selected. It is a
// pink card on the board (so it is in the feedback queue like any comment) that carries
// its own state: waiting, working, answered or failed. Nothing about it is hidden.

const askMeta = z.object({
  state: z.enum(askStates),
  attempt: z.number().int().nonnegative(),
  contextIds: z.array(z.string()),
  askedAt: z.number(),
  startedAt: z.number().optional(),
  answeredAt: z.number().optional(),
  agent: z.string().optional(),
  note: z.string().optional(),
  error: z.string().optional(),
  read: z.string().optional(),
  /** The words sent, when the ask is the person's own card: an edit after that is a new ask. */
  sent: z.string().optional(),
  /** Targets the person did not select but that sat right beside their card when it was sent (item 155). */
  beside: z.array(z.string()).optional(),
});
export type AskMeta = z.infer<typeof askMeta>;

export function askOf(shape: TLShape | undefined): AskMeta | undefined {
  const parsed = askMeta.safeParse(shape?.meta.ask);
  return parsed.success ? parsed.data : undefined;
}

const textOf = (s: TLShape) => ("richText" in s.props ? richTextPlain(s.props.richText).trim() : "");
const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
const frameOf = (editor: Editor, shape: TLShape) => {
  const found = editor.findShapeAncestor(shape, (s) => s.type === "frame");
  if (found) return found;
  // A card lifted out of its frame so the frame would not cut it off (item 113) still sits in it.
  const within = typeof shape.meta.within === "string" ? editor.getShape(shape.meta.within as TLShapeId) : undefined;
  return within?.type === "frame" ? within : undefined;
};
const targetsOf = (shape: TLShape) =>
  Array.isArray(shape.meta.targetIds) ? shape.meta.targetIds.filter((id): id is string => typeof id === "string") : [];

function setAsk(editor: Editor, shape: TLShape, ask: AskMeta) {
  // The agent's progress is not the human's edit: keep it off their undo stack.
  // Board metadata must be plain JSON, so absent fields are left out rather than set to undefined.
  const clean = Object.fromEntries(Object.entries(ask).filter(([, value]) => value !== undefined));
  editor.run(() => editor.updateShape({ id: shape.id, type: shape.type, meta: { ...shape.meta, ask: clean } }), { history: "ignore" });
}

/** How close another object must be to count as "beside" what was written. */
const NEAR = 48;

/**
 * What sits right beside a card: position carries meaning, so the agent is given it too. A loop the
 * person drew round it is not given as a thing beside it: it says what belongs together, given as
 * the ask's group (item 151), and has no words of its own.
 */
function beside(editor: Editor, host: TLShape, skip: Set<string>) {
  const box = editor.getShapePageBounds(host);
  if (!box) return [];
  const gap = (b: { x: number; y: number; maxX: number; maxY: number }) =>
    Math.max(0, b.x - box.maxX, box.x - b.maxX) + Math.max(0, b.y - box.maxY, box.y - b.maxY);
  const page = editor.getCurrentPageShapes();
  // What is said about a left-out object (its comments, replies and notes) is as private as it is.
  const leftOut = page.filter((s) => isLeftOut(s.meta)).map((s) => s.id as string);
  const aboutLeftOut = new Set(leftOut.length ? followers(leftOut, page, new Set()) : []);
  const near = page
    .filter((s) => !skip.has(s.id) && !aboutLeftOut.has(s.id) && s.parentId === host.parentId && s.type !== "arrow" && s.type !== "frame" && !s.meta.seed && s.meta.replyTo !== host.id && !hiddenFromAgents(editor, s) && !loopOutline(editor, s))
    .flatMap((s) => {
      const b = editor.getShapePageBounds(s);
      return b && gap(b) <= NEAR ? [{ s, d: gap(b) }] : [];
    })
    .sort((x, y) => x.d - y.d)
    .map((n) => n.s);
  return keepForAgent(near).kept.slice(0, 4);
}

/**
 * The card is the question. What the person wrote is sent as it stands, with the other
 * selected objects and what sits right beside it as context. No second card, no box.
 */
export function askDirect(editor: Editor, hostId: string, otherIds: string[] = []) {
  const host = editor.getShape(hostId as TLShapeId);
  const question = host ? textOf(host) : "";
  if (!host || !question) throw new Error("Write something first, then ask");
  const earlier = askOf(host);
  if (earlier && earlier.sent === question && (earlier.state === "waiting" || earlier.state === "working")) return host.id;
  const others = otherIds.flatMap((id) => editor.getShape(id as TLShapeId) ?? []).filter((s) => s.id !== host.id && s.type !== "arrow");
  // A card that already points at something (an ask written beside an answer) keeps its targets.
  const kept = targetsOf(host).flatMap((id) => editor.getShape(id as TLShapeId) ?? []);
  const skip = new Set<string>([host.id, ...others.map((s) => s.id), ...kept.map((s) => s.id)]);
  // One the canvas placed pointing at something (C, Ask beside an answer, a suggestion) is about
  // that alone: where it happened to land is not the person's arrangement (item 164).
  const near = besideFor(host.meta, beside(editor, host, skip));
  const targets = [...new Map([...kept, ...others, ...near].map((t) => [t.id, t])).values()];
  // Sent again after an edit, a card keeps its earlier targets: those that only sat beside it then
  // still only sit beside it, unless the person has now selected them.
  const wasBeside = new Set(earlier?.beside ?? []);
  const besideIds = [...near.map((t) => t.id), ...kept.filter((t) => wasBeside.has(t.id) && !others.some((o) => o.id === t.id)).map((t) => t.id)];
  const around = frameOf(editor, host);
  // A question card across the frame's edge would be cut off by it; it is lifted onto the page
  // where it is (the frame it sat in is still given as its context).
  unclipFromFrame(editor, host.id);
  const frame = around && keepForAgent([around], targets.map((t) => t.id)).kept.length ? around : undefined;
  const ask: AskMeta = {
    state: "waiting",
    attempt: earlier ? earlier.attempt + 1 : 0,
    contextIds: [...targets.map((t) => t.id), ...(frame ? [frame.id] : [])],
    askedAt: Date.now(),
    sent: question,
    ...(besideIds.length ? { beside: besideIds } : {}),
  };
  editor.run(
    () => editor.updateShape({ id: host.id, type: host.type, meta: { ...host.meta, targetIds: targets.map((t) => t.id), ask } }),
    { history: "ignore" },
  );
  return host.id;
}

/** The person's writing: their own cards, and a first-board card they wrote over. */
export const writtenByPerson = (s: TLShape) => authorOf(s) === HUMAN || (s.meta.seed === true && typeof s.meta.updatedAt === "number");

/** True when a card the person just finished writing should go to the agent by itself. */
export function shouldSend(shape: TLShape | undefined) {
  if (!shape || !writtenByPerson(shape)) return false;
  const text = textOf(shape), ask = askOf(shape);
  if (!text) return false;
  if (ask) return ask.sent !== undefined && ask.sent !== text;
  return shape.meta.askWhenWritten === true || isQuestion(text);
}

/**
 * Asking about something the person did not write (an agent's answer, imported material):
 * a pink card opens beside it, already pointing at it, and what is written there is sent
 * when the person finishes. With a question (agents, tests) it is sent at once.
 */
export function createAsk(editor: Editor, value: { targetIds: string[]; question?: string; at?: { x: number; y: number }; view?: { x: number; y: number; w: number; h: number } }) {
  const targets = value.targetIds.flatMap((id) => editor.getShape(id as TLShapeId) ?? []).filter((s) => s.type !== "arrow");
  if (!targets.length) throw new Error("Select what you mean first, then ask");
  const question = value.question?.trim() ?? "";
  const id = createComment(editor, { targetIds: targets.map((t) => t.id), text: question, at: value.at, view: value.view }, { name: "Ask", askWhenWritten: true }) as TLShapeId;
  if (question) askDirect(editor, id);
  return id;
}

/** Send a failed or stuck ask again. */
export function retryAsk(editor: Editor, id: string) {
  const shape = editor.getShape(id as TLShapeId), ask = askOf(shape);
  if (!shape || !ask) throw new Error("Not an ask");
  setAsk(editor, shape, { ...ask, state: "waiting", attempt: ask.attempt + 1, askedAt: Date.now(), startedAt: undefined, error: undefined, note: undefined });
  if (shape.meta.status === "resolved") resolveMark(editor, editor.getShape(shape.id)!, "open", HUMAN);
}

type Given = { id: string; type: string; author: string; text: string; mark?: AskMark; settled?: true; review?: string; over?: string[]; penMark?: string; inside?: Given[]; insideMore?: number };
/** How many of a selected frame's objects an ask gives, in reading order. */
export const INSIDE_LIMIT = 20;
// Imported material is given with its column names and where it came from.
/**
 * A chart or dataset has no text of its own; an agent answering with no tools reads what it
 * shows instead: the chart's measure, filter, bars and selection, or the dataset's columns and
 * first rows. A stale chart says so and gives the bars the person still sees.
 */
function dataText(editor: Editor, s: TLShape): string {
  if (s.type === "dataset") return datasetText((s as DatasetShape).props.data);
  if (s.type !== "chart") return "";
  const chart = s as ChartShape, found = editor.getShape(chart.props.datasetId as TLShapeId);
  // Anything but a dataset under that id is treated as a deleted dataset, never read as one.
  const dataset = found?.type === "dataset" ? (found as DatasetShape) : undefined;
  if (!dataset) return `Bar chart whose dataset was deleted. Its last bars: ${chart.props.bars.map((b) => `${b.key} ${b.value}`).join(", ") || "none"}.`;
  const stale = staleness(editor, s);
  if (!stale.length) return chartText(dataset.props.data, chart.props.state);
  const nameOf = (id: string) => {
    const shape = editor.getShape(id as TLShapeId);
    return shape && !hiddenFromAgents(editor, shape) ? shapeName(shape) : undefined;
  };
  return chartText(dataset.props.data, chart.props.state, { stale: staleReason(stale, nameOf), bars: chart.props.bars });
}

/**
 * An image or video by what the board knows of it (file name, size, caption, alt text). Its
 * caption is a card of its own: one the person left out of asks, or a learning prompt still
 * hides, is not given through the image either.
 */
function mediaText(editor: Editor, s: TLShape, keep: Keep = (x) => x) {
  if (s.type !== "image" && s.type !== "video") return "";
  const props = s.props as { assetId?: string | null; altText?: string };
  const asset = props.assetId ? (editor.getAsset(props.assetId as never) as { props?: { name?: string; w?: number; h?: number } } | undefined) : undefined;
  // Its caption is on the image's own page, which need not be the one open.
  const pageId = editor.getAncestorPageId(s);
  const found = pageId
    ? [...editor.getPageShapeIds(pageId)].flatMap((id) => editor.getShape(id) ?? []).find((c) => c.meta.role === "caption" && c.meta.captionFor === s.id)
    : undefined;
  const caption = found && !hiddenFromAgents(editor, found) && keep([found]).length ? found : undefined;
  return describeImage({ kind: s.type, name: asset?.props?.name, w: asset?.props?.w, h: asset?.props?.h, caption: caption ? textOf(caption) : undefined, alt: props.altText });
}

/**
 * A pen stroke by what it is drawn over (item 154), by the rule the feedback queue uses for ink. What
 * is hidden from agents or left out of asks under it is not named.
 */
function drawText(editor: Editor, s: TLShape) {
  if (s.type !== "draw") return "";
  return inkText(drawnOver(editor, s).map((t) => textOf(t) || shapeName(t)));
}

/** What a pen stroke is drawn over, less what is hidden from agents or left out of asks. */
function drawnOver(editor: Editor, s: TLShape) {
  const pageId = editor.getAncestorPageId(s);
  const shapes = pageId ? [...editor.getPageShapeIds(pageId)].flatMap((id) => editor.getShape(id) ?? []) : [];
  const under = inkTargets(editor, s, shapes).flatMap((id) => editor.getShape(id as TLShapeId) ?? []).filter((t) => !hiddenFromAgents(editor, t));
  // Filtered without counting: naming what a mark is over must not change how many objects the ask says it withheld.
  return keepForAgent(under, []).kept;
}

/** How many objects a pen mark's `over` lists (item 168 b). */
const OVER_MAX = 12;

const given = (editor: Editor, s: TLShape, max = 2000, keep: Keep = (x) => x): Given => {
  const source = sourceOf(s), mark = markOf(s.meta);
  return {
    id: s.id,
    type: s.type,
    author: source ? sourceAuthor(source) : authorOf(s),
    text: clip(sourceText(s, textOf(s)) || textOf(s) || dataText(editor, s) || mediaText(editor, s, keep) || drawText(editor, s) || `(${shapeName(s)}, no text)`, max),
    ...(mark ? { mark } : {}),
    ...(s.meta.settled === true ? { settled: true as const } : {}),
    ...(reviewDate(s.meta, authorOf(s)) ? { review: reviewDate(s.meta, authorOf(s)) } : {}),
    // A pen mark also gives the ids of what it is drawn over, so an agent can look at the mark with
    // them (item 168 b); they are what its text already names or counts.
    ...(s.type === "draw" && drawnOver(editor, s).length ? { over: drawnOver(editor, s).slice(0, OVER_MAX).map((t) => t.id as string) } : {}),
  };
};
const said = (editor: Editor, s: TLShape, max: number, keep: Keep = (x) => x): HistoryEntry => {
  const mark = markOf(s.meta), source = sourceOf(s);
  // A frame asked about earlier has no text of its own: say what it held, as the ask did then.
  // Imported material is said with its column names, as in the ask itself.
  const text =
    s.type === "frame"
      ? `the frame "${shapeName(s)}", holding: ${inside(editor, s, new Set(), keep).inside.map((o) => o.text).join("; ") || "nothing with text"}`
      : sourceText(s, textOf(s)) || textOf(s) || mediaText(editor, s, keep) || drawText(editor, s);
  return { id: s.id, who: source ? sourceAuthor(source) : authorOf(s), said: clip(text, max), ...(mark ? { mark } : {}) };
};
/** A grouped record is given as its parts: the title line, then each field in column order. */
const parts = (editor: Editor, s: TLShape, keep: Keep = (x) => x): TLShape[] => {
  if (s.type !== "group") return [s];
  const children = keep(editor.getSortedChildIdsForParent(s.id).flatMap((id) => editor.getShape(id) ?? []).filter((c) => c.type !== "arrow"));
  return children.length ? children.flatMap((c) => parts(editor, c, keep)) : [s];
};
/** Drops what the person left out of asks (see leave-out.ts), noting what was withheld. */
type Keep = (shapes: TLShape[]) => TLShape[];

/**
 * What a selected frame holds, nested frames included: the person put these together, so an
 * ask about the frame is about them. Reading order (top to bottom, then left to right).
 */
// Objects worth giving with no text of their own: media, and data the ask can describe.
const media = new Set(["image", "video", "bookmark", "embed", "chart", "dataset"]);
/**
 * Comments, agent notes, replies and answers about what a frame holds. They sit on the page, not
 * in the frame (so it never clips them), but they belong with its contents, as when the drag
 * follower moves them with it (follow.ts). Asks are left out, as frame children always were.
 */
function attachedTo(editor: Editor, frame: TLShape) {
  const pageId = editor.getAncestorPageId(frame);
  if (!pageId) return [];
  const page = [...editor.getPageShapeIds(pageId)].flatMap((id) => editor.getShape(id) ?? []);
  const subtree = [...editor.getShapeAndDescendantIds([frame.id])] as string[];
  const within = new Set(subtree);
  // What the person left out of asks inside the frame, and what it holds, brings nothing along:
  // a comment about a left-out card is as private as the card.
  const leftOut = subtree.filter((id) => id !== frame.id && isLeftOut(editor.getShape(id as TLShapeId)?.meta));
  const blocked = new Set<string>(leftOut.length ? (editor.getShapeAndDescendantIds(leftOut as TLShapeId[]) as Set<string>) : []);
  // A card lifted out of the frame (item 113) follows it by `meta.within`; one the person left out
  // still blocks what hangs off it, wherever it sits.
  const leftOutAnywhere = new Set(page.filter((s) => isLeftOut(s.meta)).map((s) => s.id as string));
  return followers(subtree.filter((id) => !blocked.has(id)), page, leftOutAnywhere)
    .flatMap((id) => editor.getShape(id as TLShapeId) ?? [])
    .filter((s) => !within.has(s.id) && !askOf(s) && !hiddenFromAgents(editor, s) && textOf(s));
}

function inside(editor: Editor, frame: TLShape, skip: Set<string>, keep: Keep = (x) => x) {
  const found: TLShape[] = [];
  const walk = (id: TLShapeId) => {
    for (const childId of editor.getSortedChildIdsForParent(id)) {
      const child = editor.getShape(childId);
      // Anything a learning prompt still hides stays out of what the agent is given.
      if (!child || skip.has(child.id) || child.type === "arrow" || askOf(child) || hiddenFromAgents(editor, child)) continue;
      // What the person left out of asks is not given, and neither is what it holds.
      if (!keep([child]).length) continue;
      if (child.type === "frame" || child.type === "group") walk(child.id);
      if (textOf(child) || media.has(child.type)) found.push(child);
    }
  };
  walk(frame.id);
  for (const s of keep(attachedTo(editor, frame).filter((a) => !skip.has(a.id)))) found.push(s);
  const at = (s: TLShape) => editor.getShapePageBounds(s) ?? { x: 0, y: 0 };
  found.sort((a, b) => at(a).y - at(b).y || at(a).x - at(b).x);
  return { inside: found.slice(0, INSIDE_LIMIT).map((s) => given(editor, s, 400, keep)), more: Math.max(0, found.length - INSIDE_LIMIT) };
}

/** The exchange that led here, oldest first, when the human asks about an agent's answer. */
function thread(editor: Editor, shape: TLShape, keep: Keep, depth = 0, seen = new Set<string>()): HistoryEntry[] {
  if (depth > 4 || seen.has(shape.id)) return [];
  seen.add(shape.id);
  const parent = typeof shape.meta.replyTo === "string" ? editor.getShape(shape.meta.replyTo as TLShapeId) : undefined;
  if (!parent || !askOf(parent)) return [];
  const about = targetsOf(parent).flatMap((id) => editor.getShape(id as TLShapeId) ?? []);
  const earlier = about.flatMap((t) => thread(editor, t, keep, depth + 1, seen));
  // The other answers to that ask, so an agent asked about option A knows what B and C were
  // and which of them the person crossed out.
  const siblings = keep(editor.store
    .allRecords()
    .filter((r): r is TLShape => r.typeName === "shape" && (r as TLShape).meta.replyTo === parent.id && r.id !== shape.id && !askOf(r as TLShape) && !hiddenFromAgents(editor, r as TLShape))
    .sort((a, b) => a.y - b.y || a.x - b.x));
  return [
    ...earlier,
    // A grouped record is said as its parts, as the first ask gave it, not as its textless group.
    ...keep(about).flatMap((t) => parts(editor, t, keep)).map((t) => said(editor, t, 600, keep)),
    // The ask card's id keeps two asks with the same words (a starter used twice) apart.
    ...(keep([parent]).length ? [{ id: parent.id, who: `${HUMAN} asked`, said: clip(textOf(parent), 600) }] : []),
    ...siblings.map((s) => said(editor, s, 600, keep)),
  ];
}

/** What the person pinned on a page for every ask there (see leave-out.ts), minus what is already given. */
export function pinnedOnPage(editor: Editor, pageId: TLPageId, given: Iterable<string>) {
  const marked = [...editor.getPageShapeIds(pageId)].flatMap((id) => editor.getShape(id) ?? []).filter((s) => s.type !== "arrow" && isPinned(s.meta));
  if (!marked.length) return { pinned: [] as TLShape[], more: 0 };
  const found = pinnedFor(
    marked.map((shape) => {
      const b = editor.getShapePageBounds(shape);
      return { id: shape.id, x: b?.x ?? 0, y: b?.y ?? 0, meta: shape.meta, hidden: hiddenFromAgents(editor, shape), shape };
    }),
    given,
  );
  return { pinned: found.pinned.map((p) => p.shape), more: found.more };
}

/**
 * The rest of the group the ask's card sits in (objects chained within CLUSTER_GAP at its own
 * level), each with where it sits relative to the card, minus what the ask already gives.
 * Answers to this ask, the first board's seeded cards, the person's open Check me prompts (item 204),
 * hidden and left-out objects are not part of it.
 */
function groupOf(editor: Editor, host: TLShape, skip: ReadonlySet<string>, keep: Keep) {
  const placed = editor
    .getSortedChildIdsForParent(host.parentId)
    .flatMap((id) => editor.getShape(id) ?? [])
    .filter((s) => s.id === host.id || (s.type !== "arrow" && s.type !== "frame" && !s.meta.seed && s.meta.replyTo !== host.id && !isOpenCheckPrompt(s) && !hiddenFromAgents(editor, s)))
    .flatMap((s) => {
      const b = editor.getShapePageBounds(s);
      return b ? [{ id: s.id as string, x: b.x, y: b.y, w: b.w, h: b.h, ...loopField(editor, s) }] : [];
    });
  // A left-out member is withheld (and counted as such), like anything else around the ask. It is
  // dropped before the cap, so it neither takes a shareable member's slot nor counts as more.
  const found = clusterAround(placed, host.id, skip, undefined, (ids) => keep(ids.flatMap((id) => editor.getShape(id as TLShapeId) ?? [])).map((s) => s.id));
  const members = found.members.map((m) => ({ ...given(editor, editor.getShape(m.id as TLShapeId)!, 400, keep), relation: m.relation }));
  // The group's name, as the overview (O) shows it, from everything in it but the ask's own card
  // (an ask is never the name of what it asks about) and what the person left out.
  const around = clusterAround(placed, host.id, new Set(), Infinity);
  const whole = around.members.flatMap((m) => editor.getShape(m.id as TLShapeId) ?? []);
  // Filtered without counting: naming the group must not change how many objects the ask says it withheld.
  const named = keepForAgent(whole, []).kept;
  // A card written on the loop's line names it first (item 157), unless it was left out.
  const name = whole.length ? groupName(editor, named, around.name) : undefined;
  // Whether the pile has words of its own to be named by, or only a placeholder ("Untitled", "2 things").
  const hasWords = named.some((s) => !askOf(s) && textOf(s));
  // A loop the person left out is not named (and, like the name, not counted as withheld).
  const loopShape = found.loop ? editor.getShape(found.loop as TLShapeId) : undefined;
  const loopShared = Boolean(loopShape && keepForAgent([loopShape], []).kept.length);
  // Every object in the group, targets included, so a target can say it is in the card's group (item 175 (d)).
  // A card standing on its own just after a group (item 187 b) is not in it, so no target is.
  const all = new Set(found.nearest ? [] : around.members.map((m) => m.id));
  return { members, more: found.more, hasWords, all, ...(name ? { name } : {}), ...(loopShared ? { loop: found.loop } : {}), ...(found.nearest ? { nearest: true as const } : {}) };
}

/** Where a target sits relative to the ask's card, in words, when both are on the board and apart from each other. */
function whereFrom(editor: Editor, target: TLShape, host: TLShape): { relation?: string } {
  if (target.id === host.id) return {};
  const a = editor.getShapePageBounds(target), b = editor.getShapePageBounds(host);
  if (!a || !b) return {};
  return { relation: relation({ id: target.id, x: a.x, y: a.y, w: a.w, h: a.h }, { id: host.id, x: b.x, y: b.y, w: b.w, h: b.h }) };
}

/**
 * A card sent again already had answers (item 289): they are given, with the person's marks, so
 * the agent sees what it offered and does not offer a crossed-out idea again. Left-out and hidden
 * answers stay withheld, as everywhere else in an ask.
 */
function ownEarlier(editor: Editor, shape: TLShape, ask: { askedAt: number }, keep: Keep): HistoryEntry[] {
  const pageId = editor.getAncestorPageId(shape);
  if (!pageId) return [];
  const answers = keep(
    [...editor.getPageShapeIds(pageId)]
      .flatMap((id) => editor.getShape(id) ?? [])
      .filter((s) => s.meta.replyTo === shape.id && !askOf(s) && !hiddenFromAgents(editor, s)),
  );
  const byId = new Map(answers.map((s) => [s.id as string, s]));
  const rounds = earlierRounds(
    answers.map((s) => {
      const b = editor.getShapePageBounds(s);
      return {
        id: s.id,
        x: b?.x ?? s.x,
        y: b?.y ?? s.y,
        ...(typeof s.meta.answeredAt === "number" ? { answeredAt: s.meta.answeredAt } : {}),
        ...(typeof s.meta.answered === "string" ? { answered: s.meta.answered } : {}),
      };
    }),
    { askedAt: ask.askedAt, question: textOf(shape) },
  );
  return rounds.map((r) => ("asked" in r ? { who: `${HUMAN} asked`, said: clip(r.asked, 600) } : said(editor, byId.get(r.answer)!, 600, keep)));
}

/** Everything an agent is given for one ask: exactly what the board shows as its context. */
export function describeAsk(editor: Editor, shape: TLShape) {
  const ask = askOf(shape);
  if (!ask) throw new Error("Not an ask");
  const page = editor.getPage(editor.getAncestorPageId(shape)!);
  const selected = targetsOf(shape).flatMap((id) => editor.getShape(id as TLShapeId) ?? []);
  // What the person selected is given even if left out; around it, left-out objects are not.
  const withheld = new Set<string>();
  const keep: Keep = (shapes) => {
    const result = keepForAgent(shapes, selected.map((s) => s.id));
    for (const id of result.withheld) withheld.add(id);
    return result.kept;
  };
  const targets = selected.flatMap((s) => parts(editor, s, keep));
  const around = frameOf(editor, selected[0] ?? shape);
  const frame = around && keep([around]).length ? around : undefined;
  const skip = new Set<string>([shape.id, ...targets.map((t) => t.id)]);
  // Another question the person wrote (one with its own ask) is context, not this ask's subject:
  // said as such, so an agent answering this one does not answer that one too (item 150 c).
  const otherQuestion = (id: string) => (id !== shape.id && askOf(editor.getShape(id as TLShapeId)) ? { question: true as const } : {});
  const givenTargets = targets.map((t) => {
    // A target the person did not select, given because it sat right beside their card, says so.
    const near = ask.beside?.includes(t.id) ? { beside: true as const } : {};
    if (t.type !== "frame") return { ...given(editor, t, 2000, keep), ...whereFrom(editor, t, shape), ...otherQuestion(t.id), ...near };
    const held = inside(editor, t, skip, keep);
    return { ...given(editor, t, 2000, keep), inside: held.inside, ...(held.more ? { insideMore: held.more } : {}) };
  });
  const frameObjects = frame
    ? keep(
        editor
          .getSortedChildIdsForParent(frame.id)
          .flatMap((id) => editor.getShape(id) ?? [])
          .filter((s) => !skip.has(s.id) && s.type !== "arrow" && !askOf(s) && !hiddenFromAgents(editor, s) && (textOf(s) || s.type === "chart" || s.type === "dataset"))
          .concat(attachedTo(editor, frame).filter((a) => !skip.has(a.id))),
      ).slice(0, 12)
    : [];
  // Where things sit carries meaning: the group the card is in, said with relations. What the
  // ask already gives (targets, and the frame objects it sent when the card is in a frame) is not
  // repeated. Only what was sent: a frame past its twelve-object cap still gives the rest as the group.
  const group = editor.getShapePageBounds(shape)
    ? groupOf(editor, shape, new Set([...skip, ...frameObjects.map((s) => s.id)]), keep)
    : { members: [], more: 0, hasWords: false, all: new Set<string>(), loop: undefined };
  // A card with no named group of its own around it still sits in its frame's: the one it is in, or
  // the one it was lifted out of so the frame would not cut it off (item 132). Named as O names a frame.
  // A pile with words names the group; otherwise the card's own frame does, and only then a placeholder.
  const ownFrame = group.name && group.hasWords ? undefined : frameOf(editor, shape);
  const frameName = ownFrame && keepForAgent([ownFrame], []).kept.length ? groupName(editor, [ownFrame]) : undefined;
  const groupCalled = (group.hasWords ? group.name : undefined) ?? frameName ?? group.name;
  // Pinned for every ask on this page, unless this ask already gives it.
  const alreadyGiven = [...skip, ...group.members.map((m) => m.id), ...(frame ? [frame.id] : []), ...frameObjects.map((s) => s.id), ...givenTargets.flatMap((t) => t.inside?.map((i) => i.id) ?? [])];
  const pins = page ? pinnedOnPage(editor, page.id, alreadyGiven) : { pinned: [], more: 0 };
  // The person is guessing what the answer will be before seeing it (item 204): an answer is held
  // behind their guess until they commit or skip.
  const guessing = page
    ? Boolean(holdingPrompt([...editor.getPageShapeIds(page.id)].flatMap((id) => editor.getShape(id) ?? []).map((s) => ({ id: s.id, type: s.type, status: (s.props as { status?: unknown }).status, meta: s.meta })), shape.id))
    : false;
  // What a pen mark given here is drawn over says so, wherever it is given (item 177 a).
  return withPenMarks({
    id: shape.id,
    revision: revision(shape),
    question: textOf(shape),
    state: ask.state,
    attempt: ask.attempt,
    askedAt: new Date(ask.askedAt).toISOString(),
    ...(ask.agent ? { agent: ask.agent } : {}),
    ...(ask.note ? { note: ask.note } : {}),
    ...(ask.error ? { error: ask.error } : {}),
    ...(guessing ? { guessing: true as const } : {}),
    pageId: page?.id,
    pageName: page?.name,
    // A target in the card's own group (inside the loop, when the group is a loop) says so (item 175 (d)).
    targets: givenTargets.map((t) => (t.id !== shape.id && group.all.has(t.id) ? { ...t, inGroup: true as const } : t)),
    history: mergeHistory([...targets.flatMap((t) => thread(editor, t, keep)), ...ownEarlier(editor, shape, ask, keep)], targets.map((t) => t.id)),
    ...(frame
      ? {
          frame: {
            id: frame.id,
            name: shapeName(frame),
            objects: frameObjects.map((s) => given(editor, s, 400, keep)),
          },
        }
      : {}),
    ...(group.members.length ? { cluster: group.members.map((m) => ({ ...m, ...otherQuestion(m.id) })), ...(group.more ? { clusterMore: group.more } : {}) } : {}),
    // The card stands on its own, a little under or right of the group it comes after (item 187 b).
    ...(group.members.length && "nearest" in group && group.nearest ? { clusterNearest: true as const } : {}),
    // The loop the person drew round the card and its group: "these" means what it holds.
    ...(group.loop ? { loop: group.loop } : {}),
    // What the group the card sits in is called, even when everything in it is already a target.
    ...(groupCalled ? { group: groupCalled } : {}),
    // Counted once the parts above are built: how many objects the person kept out of this ask.
    ...(withheld.size ? { leftOut: withheld.size } : {}),
    ...(pins.pinned.length ? { pinned: pins.pinned.map((s) => given(editor, s, 400)), ...(pins.more ? { pinnedMore: pins.more } : {}) } : {}),
  });
}
export type AskView = ReturnType<typeof describeAsk>;

const allAsks = (editor: Editor) =>
  editor.store.allRecords().filter((r): r is TLShape => r.typeName === "shape" && Boolean(askOf(r as TLShape)));

/** Asks across every page, oldest first. */
export function listAsks(editor: Editor, value: unknown = {}) {
  const input = asksInput.parse(value);
  const asks = allAsks(editor)
    .filter((s) => input.state === "all" || askOf(s)!.state === input.state)
    .filter((s) => input.page === "all" || editor.getAncestorPageId(s) === editor.getCurrentPageId())
    .sort((a, b) => askOf(a)!.askedAt - askOf(b)!.askedAt)
    .map((s) => describeAsk(editor, s));
  return { asks };
}

function findAsk(editor: Editor, id: string) {
  const shape = editor.getShape(id as TLShapeId), ask = askOf(shape);
  if (!shape || !ask) throw new Error("Not an ask. Use ids from the asks operation.");
  return { shape, ask };
}

/** An agent says it has picked an ask up, could not answer it, or hands it back. */
export function setAskStatus(editor: Editor, value: unknown, actor: string) {
  const input = askStatusInput.parse(value), { shape, ask } = findAsk(editor, input.id);
  const state: AskState = input.state;
  setAsk(editor, shape, {
    ...ask,
    state,
    agent: actor,
    note: input.note,
    error: state === "failed" ? (input.error ?? "The agent could not answer") : undefined,
    startedAt: state === "working" ? Date.now() : ask.startedAt,
  });
  return describeAsk(editor, editor.getShape(shape.id)!);
}

/**
 * The agent's answer, placed under the ask: one short card, or two to four alternatives
 * side by side. The human's objects are never moved or edited.
 */
export function answerAsk(editor: Editor, value: unknown, actor: string) {
  const input = answerInput.parse(value), { shape, ask } = findAsk(editor, input.id);
  // The answer goes on the ask's page, whichever page the person has open now: they may
  // have moved on while waiting, and the answer is about what is on the ask's page.
  const pageId = editor.getAncestorPageId(shape);
  if (!pageId) throw new Error("Ask is not on a page");
  const anchor = editor.getShapePageBounds(shape);
  if (!anchor) throw new Error("Ask has no bounds");
  const earlier = [...editor.getPageShapeIds(pageId)]
    .flatMap((id) => editor.getShape(id) ?? [])
    .filter((s) => s.meta.replyTo === shape.id)
    .flatMap((s) => editor.getShapePageBounds(s) ?? []);
  const bottom = Math.max(anchor.maxY, ...earlier.map((b) => b.maxY));
  // A proposed arrangement (item 153) is a prototype: refused unless the tab has it on, and every
  // object it names must be one picking may move.
  if (input.arrangements) {
    if (!prototypeEnabled("regroup")) throw new Error("arrangements on canvas_answer are part of the regroup prototype, which is off in this tab. Nothing was changed. Answer without them, or the person can turn it on by opening the canvas with ?prototype=regroup.");
    for (const groups of input.arrangements) checkArrangement(editor, groups, pageId);
  }
  const texts = answerTexts(input).map((text, i) => (input.arrangements ? `${text}\n${arrangementLine(input.arrangements[i])}` : text));
  // The room the person's window has beside the canvas chrome, so no answer lands off screen.
  const available = (editor.getViewportScreenBounds().w - ANSWER_CHROME) / editor.getZoomLevel();
  const layout = answerLayout({ x: anchor.x, y: bottom }, texts, available);
  // What is in the way: what is shown, and each folded line; not what a fold hid (item 278), so an
  // answer to a question written under a folded line sits under its question. The folded lines
  // are drawn for the open page only.
  const pageShapes = [...editor.getPageShapeIds(pageId)].flatMap((id) => editor.getShape(id) ?? []);
  const foldLines = pageId === editor.getCurrentPageId() ? [...foldLineBoxes(editor).values()] : [];
  const inTheWay = (skip: ReadonlySet<string>) =>
    answerObstacles(
      pageShapes
        .filter((s) => s.type !== "frame" && s.type !== "arrow" && !skip.has(s.id))
        .flatMap((s) => {
          const b = editor.getShapePageBounds(s);
          return b ? [{ box: { x: b.x, y: b.y, w: b.w, h: b.h }, foldHidden: foldVisibility(s, editor) === "hidden" }] : [];
        }),
      foldLines,
    );
  const others = inTheWay(new Set([shape.id]));
  // Under the ask, or beside it when the space under it is taken (later asks stacked below),
  // so the answer never ends up under someone else's question.
  const under = nudgeDown(layout.box, others);
  const besideBox = { ...layout.box, x: anchor.maxX + BESIDE_GAP, y: anchor.y };
  const beside = nudgeDown(besideBox, others);
  // The person is guessing first (Check me on their question, item 197): the answer is held behind
  // their prompt until they commit or skip. A clarifying question is never held.
  const held = holdingPrompt(
    [...editor.getPageShapeIds(pageId)].flatMap((id) => editor.getShape(id) ?? []).map((s) => ({ id: s.id, type: s.type, status: (s.props as { status?: unknown }).status, meta: s.meta })),
    shape.id,
    { clarifying: Boolean(input.question) },
  );
  // A guess prompt under its question (a phone): the answer goes under the prompt, in one column with
  // the guess it is to be compared with, not beside the question past the window's edge (item 287).
  const heldPrompt = held ? editor.getShapePageBounds(held as TLShapeId) : undefined;
  const underGuess = heldUnderPrompt(anchor, heldPrompt);
  let spot = underGuess || pickAnswerSpot(under.y - layout.box.y, beside.y - besideBox.y) === "under" ? under : beside;
  // Both taken (questions written close under each other, their answers beside them): where the
  // row slid to may sit just beside or under another question and read as its answer. Then it
  // stays level with its own question instead, to the right of the rows in the way.
  // A question a fold hid is not read as there: its folded line stands for it.
  const questions = pageShapes
    .filter((s) => s.id !== shape.id && askOf(s) && foldVisibility(s, editor) !== "hidden")
    .flatMap((s) => editor.getShapePageBounds(s) ?? []);
  if (questions.some((q) => readsAsAnswerTo(spot, q))) {
    const level = slideRight(besideBox, others);
    if (level && !questions.some((q) => readsAsAnswerTo(level, q))) spot = level;
  }
  // An answer is the agent's work, so it stays off the person's undo stack: their undo takes back
  // only what they did. They remove an answer by crossing it out or deleting it, and the agent can
  // still take back its own run (canvas_undo_run). A failure part way leaves nothing behind.
  const place = <T,>(work: () => T): T => {
    let result!: T;
    editor.run(() => {
      let failed: { error: unknown } | undefined;
      const diff = editor.store.extractingChanges(() => {
        try {
          result = work();
        } catch (error) {
          failed = { error };
        }
      });
      if (!failed) return;
      editor.store.applyDiff(reverseRecordsDiff(diff));
      throw failed.error;
    }, { history: "ignore" });
    return result;
  };
  // One answer's cards share its time, so a later answer is never counted with an earlier one.
  const answeredAt = Date.now();
  const ids = place(() => {
    // Rows stack under the measured height of the row above (a card sizes to its text when made).
    let rowY = spot.y, rowBottom = spot.y, row = 0;
    let rowIds: string[] = [];
    // Options on dimensions: a row's lines are levelled before the next row is placed (and before
    // the room is checked), so rows stack and clear the board at their levelled heights (#174's
    // review). The drawn cards are measured again once the answer is drawn (levelOptionLines).
    const closeRow = () => {
      if (input.dimensions && rowIds.length > 1) levelByEstimate(editor, rowIds);
      rowBottom = Math.max(rowBottom, ...rowIds.map((id) => editor.getShapePageBounds(id as TLShapeId)?.maxY ?? rowY));
      rowIds = [];
    };
    const made = texts.map((text, i) => {
      if (layout.cards[i].row !== row) {
        closeRow();
        row = layout.cards[i].row;
        rowY = rowBottom + OPTION_GAP;
      }
      const id = createCard(editor, { x: spot.x + layout.cards[i].dx, y: rowY, width: layout.cards[i].w, text }, actor, {
        name: input.alternatives ? `Option ${"ABCD"[i]}` : input.question ? "Question" : "Answer",
        role: "annotation",
        status: "open",
        author: actor,
        targetId: shape.id,
        replyTo: shape.id,
        answeredAt,
        // The words it answered: if the person rewords the question, this answer says so (item 251).
        answered: textOf(shape),
        ...(held ? { revealAfter: held } : {}),
        // A question back: the person's turn, said on the board (item 303).
        ...(input.question ? { questionBack: true } : {}),
        ...(input.alternatives ? { option: "ABCD"[i] } : {}),
        ...(input.alternatives && input.dimensions ? { dimensions: input.dimensions } : {}),
        ...(input.arrangements ? { arrangement: { by: actor, groups: input.arrangements[i] } } : {}),
      }, pageId);
      if (input.alternatives && input.dimensions) {
        const card = editor.getShape(id as TLShapeId)!;
        editor.updateShape({ id: card.id, type: card.type, props: { richText: optionRichText(text, input.dimensions) } } as never);
      }
      rowIds.push(id);
      return id;
    });
    closeRow();
    // The room was checked with estimated heights; the cards now have their measured ones. If
    // they reach something, the whole answer moves: searched again from both of the first
    // placement's starting points (under the ask, beside it) with its measured size, each shift
    // compared from its own start, and never to a spot that still covers something.
    const boxes = made.flatMap((id) => editor.getShapePageBounds(id as TLShapeId) ?? []);
    if (boxes.length) {
      const x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y));
      const real = { x, y, w: Math.max(...boxes.map((b) => b.maxX)) - x, h: Math.max(...boxes.map((b) => b.maxY)) - y };
      const skip = new Set<string>([shape.id, ...made]);
      const around = inTheWay(skip);
      if (slideBelow(real, around).y !== real.y) {
        const underStart = { ...real, x: layout.box.x, y: layout.box.y };
        const besideStart = { ...real, x: anchor.maxX + BESIDE_GAP, y: anchor.y };
        const under2 = slideBelow(underStart, around), beside2 = slideBelow(besideStart, around);
        const to = underGuess || pickAnswerSpot(under2.y - underStart.y, beside2.y - besideStart.y) === "under" ? under2 : beside2;
        const dx = to.x - real.x, dy = to.y - real.y;
        for (const id of made) {
          const card = editor.getShape(id as TLShapeId);
          if (card) editor.updateShape({ id: card.id, type: card.type, x: card.x + dx, y: card.y + dy });
        }
      }
    }
    setAsk(editor, editor.getShape(shape.id)!, { ...ask, state: "answered", agent: actor, answeredAt, read: input.read, note: undefined, error: undefined });
    // A clarifying question hands the turn back, so the ask stays open.
    // An answer closes the queue row (a comment's, or the person's own card's); a clarifying
    // question hands the turn back, so it stays open.
    if (!input.question && shape.meta.status !== "resolved") resolveMark(editor, editor.getShape(shape.id)!, "resolved", actor, false);
    // A reply to the agent's question back, answered: the thought the exchange began from is done
    // too, so its row closes as well (item 306).
    const began = askBackClosed(shape.meta, (id) => editor.getShape(id as TLShapeId), Boolean(input.question));
    const thought = began ? editor.getShape(began as TLShapeId) : undefined;
    if (thought && hasCommentRow(authorOf(thought), thought.meta)) resolveMark(editor, thought, "resolved", actor, false);
    return made;
  });
  const after = editor.getShape(shape.id)!;
  // The ask's row in the feedback queue: closed by an answer, still open after a clarifying question;
  // left out when the ask has no row (a starter card the person rewrote is still Paired's).
  const queue = hasCommentRow(authorOf(after), after.meta) ? (after.meta.status === "resolved" ? "resolved" : "open") : undefined;
  // Where the answer went relative to its ask ("under", or "right of" when the space under it was
  // taken), so an agent need not read the board to know (item 150 d).
  // Answers start either under the ask (at its left edge) or beside it (past its right edge), and a
  // clear spot may then push them down: a beside card pushed far down is still beside, so this is
  // read from where the card starts across, not from the larger gap.
  const first = ids.length ? editor.getShapePageBounds(ids[0] as TLShapeId) : undefined, askBox = editor.getShapePageBounds(after);
  const placed = first && askBox ? (first.x >= askBox.maxX ? "right of" : "under") : undefined;
  const heldFor = held ? { held: "The person is writing what they expect first; your answer stays hidden from them until they commit their guess or skip. Nothing to do: do not answer again." } : {};
  return { ask: describeAsk(editor, after), answers: ids.map((id) => describeObject(editor, id, true)), ...(placed ? { placed } : {}), ...(queue ? { queue } : {}), ...heldFor };
}

/**
 * Options on dimensions, once drawn: space goes above a dimension line on the cards whose headline
 * (or value above it) took fewer lines, so each dimension sits level across the row and the eye can
 * run along a line. Measured on the drawn cards, since only the browser's own wrapping is exact; a
 * row that is not drawn (out of view, or on a page that is not open) by the editor's text measure
 * at the width the card's text really wraps at. The space is `meta.levelPads`, a derived field like
 * the card's height: the text is untouched, the answer's revision stays valid and its run still undoes.
 */
export async function levelOptionLines(editor: Editor, askId: string) {
  if (typeof document === "undefined") return;
  const latest = (shapes: TLShape[]) => {
    const at = Math.max(...shapes.map((s) => Number(s.meta.answeredAt) || 0));
    return shapes.filter((s) => (Number(s.meta.answeredAt) || 0) === at);
  };
  // The answer goes to its ask's page, which need not be the open one (#69); nothing there is
  // drawn, so that row is measured by estimate, as a row out of view is.
  const ask = editor.getShape(askId as TLShapeId);
  const pageId = (ask && editor.getAncestorPageId(ask)) ?? editor.getCurrentPageId();
  const onPage = [...editor.getPageShapeIds(pageId)].map((id) => editor.getShape(id)).filter((s): s is TLShape => !!s);
  const cards = latest(onPage.filter((s) => s.meta.replyTo === askId && Array.isArray(s.meta.dimensions)));
  if (cards.length < 2) return;
  // A hidden tab draws no frames; never hold the answer back waiting for one.
  const frame = () =>
    new Promise<void>((done) => {
      const timer = setTimeout(done, 120);
      if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => requestAnimationFrame(() => (clearTimeout(timer), done())));
    });
  await Promise.race([document.fonts?.ready, new Promise((done) => setTimeout(done, 500))]);
  const dimensions = (cards[0].meta.dimensions as unknown[]).length;
  // One dimension at a time, top down: space above a line moves every line under it.
  for (let k = 0; k < dimensions; k++) {
    await frame();
    const zoom = editor.getZoomLevel();
    const drawn = cards.map((card) => {
      const s = editor.getShape(card.id);
      const el = document.querySelector<HTMLElement>(`[data-shape-id="${card.id}"]`);
      const line = el?.offsetParent ? [...el.querySelectorAll("p")].filter((p) => p.querySelector("strong"))[k] : undefined;
      return s && el && line ? { s, offset: (line.getBoundingClientRect().top - el.getBoundingClientRect().top) / zoom } : undefined;
    });
    // A card out of view is not drawn (culled); then the whole row is measured the way a card
    // estimates its height, which is the same for every card of one width and style.
    const measured = drawn.every(Boolean) ? drawn : cards.map((card) => estimateLine(editor, card.id, k));
    if (measured.some((m) => !m)) return; // edited away: leave it as it falls
    const found = measured as { s: TLShape; offset: number }[];
    const gaps = levelGaps(found.map((m) => m.offset), found.map((m) => Math.round(m.s.y)));
    if (gaps.every((n) => n < 0.5)) continue;
    editor.run(() => {
      found.forEach(({ s }, i) => {
        if (gaps[i] < 0.5) return;
        const pads = Array.from({ length: dimensions }, (_, j) => levelPadsOf(s.meta)[j] ?? 0);
        pads[k] += gaps[i];
        editor.updateShape({ id: s.id, type: s.type, meta: { ...s.meta, levelPads: pads } } as never);
      });
    }, { history: "ignore" });
  }
}

/**
 * Item 301: once an answer's options are drawn, each row sits the option gap under the drawn row
 * above. Rows were stacked at the heights the cards estimated when made, which errs tall (the
 * estimate wraps a little narrower than the drawn text, so a card never clips); a card drawn a line
 * shorter left a wider gap under it than between the other rows, on a phone where options stack.
 * Only rows of options are moved, and only up. Like the levelling, it is kept off the undo history: an undo takes the answer whole.
 */
export async function closeOptionGaps(editor: Editor, askId: string) {
  if (typeof document === "undefined") return;
  const ask = editor.getShape(askId as TLShapeId);
  if (!ask || editor.getAncestorPageId(ask) !== editor.getCurrentPageId()) return;
  const options = () => {
    const replies = editor.getCurrentPageShapes().filter((s) => s.meta.replyTo === askId && s.meta.option !== undefined);
    const at = Math.max(...replies.map((s) => Number(s.meta.answeredAt) || 0));
    return replies.filter((s) => (Number(s.meta.answeredAt) || 0) === at);
  };
  if (new Set(options().map((s) => Math.round(s.y))).size < 2) return;
  await Promise.race([document.fonts?.ready, new Promise((done) => setTimeout(done, 500))]);
  // Two frames: the cards are drawn, then each corrects its height to what it drew.
  await new Promise<void>((done) => {
    const timer = setTimeout(done, 120);
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => requestAnimationFrame(() => (clearTimeout(timer), done())));
  });
  // A card out of view is not drawn and keeps its estimate, which only errs tall: the gap under
  // it may stay a little wide, but nothing is pulled onto it.
  const cards = options();
  if (cards.length < 2) return;
  const boxes = cards.map((s) => editor.getShapePageBounds(s)!);
  if (boxes.some((b) => !b)) return;
  const shifts = closeRowGaps(boxes.map((b) => ({ y: b.y, h: b.h })));
  if (shifts.every((dy) => dy === 0)) return;
  editor.run(() => {
    editor.updateShapes(cards.flatMap((s, i) => (shifts[i] && !s.isLocked ? [{ id: s.id, type: s.type, y: s.y + shifts[i] }] : [])));
  }, { history: "ignore" });
}

/**
 * Levels one row of option cards by the editor's text measure, synchronously: space above each
 * dimension line, top down, on the cards whose line sits higher. Leaves the row as it is when a card
 * has lost its dimension lines.
 */
function levelByEstimate(editor: Editor, ids: string[]) {
  const first = editor.getShape(ids[0] as TLShapeId);
  const dimensions = Array.isArray(first?.meta.dimensions) ? first.meta.dimensions.length : 0;
  for (let k = 0; k < dimensions; k++) {
    const found = ids.map((id) => estimateLine(editor, id as TLShapeId, k));
    if (found.some((m) => !m)) return;
    const rows = found as { s: TLShape; offset: number }[];
    const gaps = levelGaps(rows.map((m) => m.offset), rows.map(() => 0));
    rows.forEach(({ s }, i) => {
      if (gaps[i] < 0.5) return;
      const pads = Array.from({ length: dimensions }, (_, j) => levelPadsOf(s.meta)[j] ?? 0);
      pads[k] += gaps[i];
      editor.updateShape({ id: s.id, type: s.type, meta: { ...s.meta, levelPads: pads } } as never);
    });
  }
}

/** Where an option card's k-th dimension line starts below its top, by the editor's text measure. */
function estimateLine(editor: Editor, id: TLShapeId, k: number) {
  const s = editor.getShape(id);
  if (!s || s.type !== "card") return undefined;
  const props = s.props as { w: number; tone: CardTone; richText: TLRichText };
  const paras = ((props.richText as { content?: unknown }).content ?? []) as { content?: { marks?: { type: string }[] }[] }[];
  const at = paras.map((p, n) => (p.content?.[0]?.marks?.some((m) => m.type === "bold") ? n : -1)).filter((n) => n >= 0)[k];
  if (at === undefined) return undefined;
  const t = cardLook(props.tone, s.meta.settled === true);
  const html = renderHtmlFromRichTextForMeasurement(editor, { ...props.richText, content: paras.slice(0, at) } as TLRichText);
  const above = editor.textMeasure.measureHtml(html || "&nbsp;", {
    fontFamily: t.font, fontSize: t.size, lineHeight: t.lineHeight, fontStyle: t.style, fontWeight: t.weight,
    maxWidth: cardTextWidth(props.tone, s.meta.settled === true, props.w), padding: "0px",
  }).h;
  const pads = levelPadsOf(s.meta).slice(0, k + 1).reduce((a, b) => a + b, 0);
  return { s, offset: t.pad + above + pads };
}
