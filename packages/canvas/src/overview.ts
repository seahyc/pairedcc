import { isLeftOut } from "./leave-out";
import { loopField } from "./loops";
import { foldedForAgent, foldedPick, foldedUndecided } from "./fold";
import { reviewDate } from "./learning/recall";
import { z } from "zod";
import type { Editor, TLShape, TLShapeId } from "tldraw";
import { cardStyle, revision, richTextPlain, shapeName } from "./operations";
import { chartLine } from "./data/agent";
import { earlierQuestionOf } from "./reworded";
import { authorOf, collectMarks } from "./scratchbook";
import { clusters } from "./clusters";
import { coveredThoughts } from "./learning/check-ui";
import { groupLabel, liftedFrame, untouchedHint, type OverviewItem } from "./board-overview";
import { prototypesOn } from "./prototype-flags";

// Overview-then-detail: a compact, paginated listing of one level of the board, so an
// agent can find what matters and then canvas_read/canvas_get only those IDs.

export const overviewInput = z.object({
  parentId: z.string().optional().describe("List the children of this frame or group. Defaults to the page's top level."),
  limit: z.number().int().min(1).max(500).default(100),
  cursor: z.string().optional().describe("nextCursor from a previous overview call."),
  format: z
    .enum(["json", "markdown"])
    .default("json")
    .describe("markdown gives `markdown`, one line per object and per cluster, in place of the objects and clusters lists."),
});

const round = (n: number) => Math.round(n);
export const snippetLength = 80;

export function snippet(shape: TLShape) {
  if (!("richText" in shape.props)) return undefined;
  const text = richTextPlain(shape.props.richText).replace(/\s+/g, " ").trim();
  return text.length > snippetLength ? `${text.slice(0, snippetLength - 1)}…` : text || undefined;
}

/**
 * A group's name as the overview (O) shows it: a frame's name, else a heading in it, else its first
 * words in reading order. One function for the person's overview and for agents.
 */
export function groupName(editor: Editor, shapes: readonly TLShape[], nameId?: string) {
  // A thought Check me is covering never names a group, as in O: the name would give it away.
  const covered = new Set<string>(coveredThoughts(editor).map((c) => c.id));
  const items = shapes.flatMap((s): OverviewItem[] => {
    const b = editor.getShapePageBounds(s);
    if (!b) return [];
    const text = "richText" in s.props && !covered.has(s.id) ? richTextPlain(s.props.richText).trim() : "";
    const base = { id: s.id, x: b.x, y: b.y, w: b.w, h: b.h, text, thought: Boolean(text), settled: false, ...(untouchedHint(s.meta) ? { hint: true } : {}) };
    if (s.type === "frame") return [{ ...base, text: "", thought: false, frame: String((s.props as { name?: unknown }).name ?? "") }];
    return [{ ...base, heading: s.type === "card" && (s.props as { tone?: unknown }).tone === "heading", ...(s.meta.ask ? { ask: true } : {}), ...(typeof s.meta.replyTo === "string" ? { answer: true } : {}) }];
  });
  // The overview (O) draws a frame as a group of its own and names the loose pile beside it
  // separately; a cluster that holds both is named after the pile, as that box is. A pile with
  // nothing to be named by but a question (one lifted out of its frame, item 132) is the frame's.
  const loose = items.filter((i) => i.frame === undefined);
  const pileNamed = loose.some((i) => !i.ask && !i.hint && i.text.trim());
  if (!pileNamed) {
    // The frame a card in the pile was lifted out of, before any neighbouring frame.
    const own = shapes.flatMap((s) => (typeof s.meta.within === "string" ? items.filter((i) => i.frame !== undefined && i.id === s.meta.within) : []))[0];
    if (own) return groupLabel([own]);
  }
  return items.length ? groupLabel(pileNamed || loose.length === items.length ? loose : items, nameId) : undefined;
}

/**
 * The groups the person's overview (O) draws at this level, as agents get them: piles the person
 * made (edges within 60 px, chained) and, as a group of its own, a frame with any card lifted out
 * of it (#155). A frame is never in one cluster with a loose pile beside it: O shows them as two
 * boxes, so the agent's name and members match the person's map. Largest first.
 */
function levelGroups(editor: Editor, level: readonly TLShape[], byId: Map<string, TLShape>) {
  const frameIds = new Set(level.filter((s) => s.type === "frame").map((s) => s.id as string));
  // The frame at this level a card was lifted out of, by the rule O uses.
  const ownFrame = (s: TLShape) => liftedFrame(s.meta.within, frameIds, (id) => editor.getShape(id as TLShapeId)?.parentId);
  const box = (s: TLShape) => {
    const b = s.type === "arrow" ? undefined : editor.getShapePageBounds(s);
    return b ? [{ id: s.id as string, x: b.x, y: b.y, w: b.w, h: b.h, ...loopField(editor, s) }] : [];
  };
  const loose = level.filter((s) => s.type !== "frame" && !ownFrame(s));
  const piles = clusters(loose.flatMap(box)).map((c) => ({ ...c, label: groupName(editor, c.ids.flatMap((id) => byId.get(id) ?? []), c.name) }));
  const lifted = level.filter((s) => s.type !== "frame" && ownFrame(s));
  const frames = [...frameIds].flatMap((frameId) => {
    const members = [byId.get(frameId)!, ...lifted.filter((s) => ownFrame(s) === frameId)];
    if (members.length < 2) return [];
    const boxes = members.flatMap(box);
    if (!boxes.length) return [];
    const x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y));
    const w = Math.max(...boxes.map((b) => b.x + b.w)) - x, h = Math.max(...boxes.map((b) => b.y + b.h)) - y;
    return [{ ids: members.slice(0, 50).map((m) => m.id as string), count: members.length, bounds: { x: round(x), y: round(y), w: round(w), h: round(h) }, label: groupName(editor, members.slice(0, 1)) }];
  });
  return [...piles, ...frames].sort((p, q) => q.count - p.count || p.bounds.x - q.bounds.x).slice(0, 50);
}

type OverviewObject = {
  id: string;
  type: string;
  name?: string;
  author?: string;
  revision?: number;
  bounds?: { x: number; y: number; w: number; h: number };
  children?: number;
  text?: string;
  chart?: { summary: string } | { stale: true };
  pick?: { id: string; text: string };
  mark?: string;
  style?: string;
  review?: string;
  [flag: string]: unknown;
};
type OverviewCluster = { ids: string[]; count: number; label?: string; loop?: string };
const FLAGS = ["locked", "leftOut", "folded", "undecided", "settled"] as const;
const quoted = (text: string) => JSON.stringify(text);

/**
 * The overview as compact text (item 175 (f)): a heading line, one line per object and per cluster,
 * and how to get the next page. Pure, so it is tested on a fixed result.
 */
export function overviewMarkdown(o: {
  page: { id: string; name: string };
  pages: { id: string; name: string }[];
  counts: { openMarks: number };
  selection: string[];
  parentId: string;
  total: number;
  objects: OverviewObject[];
  clusters: OverviewCluster[];
  nextCursor?: string;
}) {
  const level = o.parentId === o.page.id ? "top level" : `inside ${o.parentId}`;
  const marks = `${o.counts.openMarks} open mark${o.counts.openMarks === 1 ? "" : "s"}`;
  const others = o.pages.filter((p) => p.id !== o.page.id);
  const head = [
    `Page ${quoted(o.page.name)} (${o.page.id}), ${level}: ${o.objects.length} of ${o.total} objects shown, ${marks}.`,
    ...(o.selection.length ? [`Selected: ${o.selection.join(", ")}.`] : []),
    ...(others.length ? [`Other pages: ${others.map((p) => `${quoted(p.name)} (${p.id})`).join(", ")}.`] : []),
  ].join(" ");
  // A frame by its name, and anything with no words of its own (a dataset's title, an image's name),
  // unless the name only repeats the type ("Card", "Draw").
  const named = (x: OverviewObject) =>
    Boolean(x.name) && x.name!.toLowerCase() !== x.type.toLowerCase() && (x.type === "frame" || (!x.text && !x.chart));
  const object = (x: OverviewObject) => {
    const b = x.bounds;
    const parts = [
      `${x.id} ${x.type}${named(x) ? ` ${quoted(x.name!)}` : ""} by ${x.author ?? "unknown"}`,
      `rev ${x.revision ?? 0}`,
      ...(b ? [`at ${b.x},${b.y} ${b.w}×${b.h}`] : []),
      ...(x.children ? [`${x.children} ${x.children === 1 ? "child" : "children"}`] : []),
      ...(x.mark ? [x.mark] : []),
      // Handwriting is every person's card ("by Human" says it); only another style is worth a word.
      ...(x.style && x.style !== "handwriting" ? [`style ${x.style}`] : []),
      ...FLAGS.filter((f) => x[f] === true),
      ...(x.pick ? [`pick ${x.pick.id} ${quoted(x.pick.text)}`] : []),
      ...(x.review ? [`review ${x.review}`] : []),
    ];
    const chart = x.chart && ("summary" in x.chart ? x.chart.summary : "stale");
    const says = x.text ? `: ${quoted(x.text)}` : chart ? `: ${chart}` : "";
    return `- ${parts.join(", ")}${says}`;
  };
  const cluster = (c: OverviewCluster) =>
    `- ${quoted(c.label ?? "Untitled")}${c.loop ? ` (loop ${c.loop})` : ""}, ${c.count}: ${c.ids.join(", ")}${c.ids.length < c.count ? `, and ${c.count - c.ids.length} more` : ""}`;
  return [
    head,
    "Objects:",
    ...o.objects.map(object),
    ...(o.clusters.length ? ["Clusters:", ...o.clusters.map(cluster)] : []),
    ...(o.nextCursor ? [`More: pass cursor ${quoted(o.nextCursor)}.`] : []),
  ].join("\n");
}

export function overview(editor: Editor, value: unknown = {}, search?: string) {
  const input = overviewInput.parse(value);
  const page = editor.getCurrentPage();
  const all = editor.getCurrentPageShapesSorted();
  const parentId = input.parentId ?? page.id;
  if (input.parentId && !all.some((s) => s.id === input.parentId)) throw new Error(`Object not found: ${input.parentId}`);
  const level = all.filter((s) => s.parentId === parentId);
  const start = input.cursor ? Number.parseInt(input.cursor, 10) : 0;
  if (!Number.isInteger(start) || start < 0 || start > level.length) throw new Error("Invalid cursor");
  const slice = level.slice(start, start + input.limit);
  const childCount = new Map<string, number>();
  for (const s of all) childCount.set(s.parentId, (childCount.get(s.parentId) ?? 0) + 1);
  const byType: Record<string, number> = {};
  for (const s of all) byType[s.type] = (byType[s.type] ?? 0) + 1;
  const marks = collectMarks(editor);
  const byId = new Map(level.map((s) => [s.id as string, s]));
  const next = start + slice.length;
  return {
    page: { id: page.id, name: page.name },
    pages: editor.getPages().map((p) => ({ id: p.id, name: p.name })),
    counts: { objects: all.length, byType, openMarks: marks.filter((m) => m.status === "open").length },
    selection: editor.getSelectedShapeIds(),
    // The prototypes this tab runs (?prototype=…): their tools are refused elsewhere (item 272).
    prototypes: prototypesOn(search),
    parentId,
    total: level.length,
    objects: slice.map((s) => {
      const b = editor.getShapePageBounds(s);
      return {
        id: s.id,
        type: s.type,
        name: shapeName(s),
        author: authorOf(s),
        revision: revision(s),
        bounds: b ? { x: round(b.x), y: round(b.y), w: round(b.w), h: round(b.h) } : undefined,
        ...(childCount.get(s.id) ? { children: childCount.get(s.id) } : {}),
        // A child of a locked frame is locked too: agents cannot change it.
        ...(editor.isShapeOrAncestorLocked(s) ? { locked: true } : {}),
        // The person chose to keep it out of asks (the context prototype): do not use it to answer one.
        ...(isLeftOut(s.meta) ? { leftOut: true } : {}),
        // A finished thread folded to one line on the board (the question and the pick).
        ...(foldedForAgent(editor, s) ? { folded: true } : {}),
        // Folded only to make room for four more recent unfinished threads: nothing was decided.
        ...(foldedUndecided(editor, s) ? { undecided: true } : {}),
        // On a folded thread's ask: the answer the person picked, as the folded line shows it.
        ...(foldedPick(editor, s) ? { pick: foldedPick(editor, s) } : {}),
        // What would otherwise take a full read: the person's judgement, the card's style, settled, what a chart shows.
        ...(s.meta.mark === "picked" || s.meta.mark === "rejected" ? { mark: s.meta.mark } : {}),
        ...(s.type === "card" && cardStyle((s.props as { tone?: unknown }).tone) ? { style: cardStyle((s.props as { tone?: unknown }).tone) } : {}),
        ...(s.meta.settled === true ? { settled: true } : {}),
        // An answer to words the person has since reworded: not an answer to the question as it stands (item 251).
        ...(earlierQuestionOf(editor, s) !== undefined ? { answeredEarlier: earlierQuestionOf(editor, s) } : {}),
        // A settled thought the person checked themselves on comes back for review on this date.
        ...(reviewDate(s.meta, authorOf(s)) ? { review: reviewDate(s.meta, authorOf(s)) } : {}),
        ...(s.type === "chart" ? { chart: chartLine(editor, s) } : {}),
        ...(snippet(s) ? { text: snippet(s) } : {}),
      };
    }),
    clusters: levelGroups(editor, level, byId),
    ...(next < level.length ? { nextCursor: String(next) } : {}),
  };
}

/** The `overview` operation: the listing, or with format "markdown" the same as compact text in place of its lists. */
export function overviewCommand(editor: Editor, value: unknown = {}, search?: string) {
  const result = overview(editor, value, search);
  if (overviewInput.parse(value).format !== "markdown") return result;
  const { objects: _objects, clusters: _clusters, pages: _pages, counts: _counts, ...rest } = result;
  return { ...rest, markdown: overviewMarkdown(result) };
}
