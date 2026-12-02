import { relationships, relationshipsOf, sourceOf, transformationOf, type ArrowEnd, type PrimitiveRecord } from "./primitives";
import { foldedForAgent, foldedPick, foldedUndecided } from "./fold";
import { reviewDate } from "./learning/recall";
import { followPause, followers } from "./follow";
import { prototypeRefusal } from "./prototype-flags";
import {
  AssetRecordType,
  createShapeId,
  PageRecordType,
  toRichText,
  type Editor,
  type TLPageId,
  type TLShape,
  type TLShapeId,
} from "tldraw";
import { asAgentCopy } from "./person-copy";
import { sceneInput, orderedScene, arrangeInput, duplicateInput, layoutPositions, arrangeOrigin, groupInput, frameAround, chooseDuplicateOffset } from "./composition";
import { z } from "zod";
import {
  annotationInput,
  connectionInput,
  imageInput,
  resolveInput,
  feedbackInput,
  replyInput,
  type CanvasCommand,
} from "./protocol";
import {
  createObject,
  createInput,
  nameFrom,
  patchObject,
  describeObject,
  shapeName,
  createBridge,
  richTextPlain,
  cardStyle,
  revision,
} from "./operations";
import { createPrompt } from "./learning/prompt-shape";
import { bendFor, chooseAnchors, feedbackRoute } from "./connector-follow";
import { convergeInput, placeBeside, synthesisText } from "./converge/model";
import { overviewCommand } from "./overview";
import { matchesText, richTextSearch } from "./read-filter";
import { textLines } from "./text-lines";
import { createChart, createDataset, dataFields, describeData, recordInputs, setChartState, setDatasetCell, summaryProps } from "./data/agent";
import { rewriteRefusal } from "./authorship";
import { notePlace, noteWidth } from "./note-place";
import { createBlockers, createPlace, homeFrame } from "./create-spot";
import { commentSpot, underStart, underWidth } from "./comment-spot";
import { windowControls } from "./window-controls";
import { coveredBy, placedFor, placedWhy, placedWords, shotScale } from "./placed";
import { agentStyle, collectMarks, collectFeedback, collectLooseNotes, authorOf, humanStyle, HUMAN, resolveMark } from "./scratchbook";
import { answerAsk, levelOptionLines, listAsks, setAskStatus } from "./asks";
import { earlierQuestionOf } from "./reworded";
import { feedbackCounts, feedbackHeading, feedbackMarkdown, filterFeedback, replyRefusal } from "./feedback";
import { importForAgent } from "./import-board";
import { fitInView } from "./reframe";

const cardInput = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  width: z.number().min(80).max(4000).optional(),
  text: z.string().max(50000).default(""),
  name: z.string().max(200).optional(),
  style: z.enum(["note", "heading", "quote", "code"]).optional(),
  // The same bounds as createInput, so a scripted note keeps them as other primitives do.
  opacity: createInput.shape.opacity,
  rotation: createInput.shape.rotation,
});
/** A comfortable line of handwriting: about six words. */
export const HUMAN_CARD_W = 300;
const agentWidths = { agent: 420, heading: 440, quote: 380, code: 360 } as const;

/**
 * The style a card was written in, as agents name it on create: note, heading, quote or
 * code; "handwriting" for the person's cards and "caption" for image captions.
 */
export { cardStyle } from "./operations";

/** Scratchbook card: lavender typed note for agents, pink handwritten scrap for the human. */
export function createCard(editor: Editor, value: unknown, author: string, meta: Record<string, unknown> = {}, pageId?: TLPageId, fixedId?: TLShapeId) {
  const input = cardInput.parse(value), id = fixedId ?? createShapeId(), human = author === HUMAN;
  // The human always writes by hand; agents pick a text style for what they are writing.
  const tone = human ? "human" : input.style && input.style !== "note" ? input.style : "agent";
  editor.createShape({
    id,
    type: "card",
    // Straight on a page (above any frame there, which would clip it), or on a page other than the one on screen.
    ...(pageId ? { parentId: pageId } : {}),
    x: input.x,
    y: input.y,
    ...(input.opacity !== undefined ? { opacity: input.opacity } : {}),
    ...(input.rotation !== undefined ? { rotation: input.rotation } : {}),
    meta: {
      // Named as nameAfterText expects, so the name follows the text when it is replaced.
      name: input.name ?? (nameFrom(input.text) || (human ? "Note" : "Agent note")),
      revision: 0,
      ...(human ? {} : { createdBy: author }),
      ...meta,
    },
    props: { w: input.width ?? (human ? HUMAN_CARD_W : agentWidths[tone as keyof typeof agentWidths]), richText: toRichText(input.text), tone },
  });
  return id;
}

/** `create` without x/y: a provisional spot, placed for real once the object has its size. */
function unplaced(value: unknown) {
  if (!value || typeof value !== "object") return undefined;
  const { x, y } = value as { x?: unknown; y?: unknown };
  if (x === undefined && y === undefined) return { x: 0, y: 0 };
  if (x === undefined || y === undefined) throw new Error("Give both x and y, or neither to place it beside the person's selection or in the middle of their view");
  return undefined;
}

/** The box around what the person has selected of their own, if anything. */
function personSelection(editor: Editor) {
  const boxes = editor.getSelectedShapes().filter((s) => authorOf(s) === HUMAN && s.type !== "arrow").flatMap((s) => editor.getShapePageBounds(s) ?? []);
  if (!boxes.length) return undefined;
  const x = Math.min(...boxes.map((b) => b.minX)), y = Math.min(...boxes.map((b) => b.minY));
  return { x, y, w: Math.max(...boxes.map((b) => b.maxX)) - x, h: Math.max(...boxes.map((b) => b.maxY)) - y };
}

/**
 * What a new object of `newType` placed without x/y keeps clear of on this page (create-spot.ts):
 * the objects `counts` keeps, with a frame wholly in the way unless the person is working in it
 * (their selection's middle, else their view's, is inside it), when only its edge is.
 */
function inTheWay(editor: Editor, counts: (s: TLShape) => boolean, newType: string, selection: ReturnType<typeof personSelection>) {
  const shapes = [...editor.getPageShapeIds(editor.getCurrentPageId())]
    .flatMap((other) => editor.getShape(other) ?? [])
    .filter(counts)
    .flatMap((s) => {
      const b = editor.getShapePageBounds(s);
      return b ? [{ id: s.id as string, type: s.type, bounds: { x: b.x, y: b.y, w: b.w, h: b.h } }] : [];
    });
  return createBlockers(shapes, newType, placingFocus(editor, selection));
}

/** Where the person is working: their selection's middle, else their view's. */
function placingFocus(editor: Editor, selection: ReturnType<typeof personSelection>) {
  const v = editor.getViewportPageBounds();
  return selection ? { x: selection.x + selection.w / 2, y: selection.y + selection.h / 2 } : { x: v.x + v.w / 2, y: v.y + v.h / 2 };
}

/**
 * Put objects just placed wholly inside a frame the person is working in into that frame, keeping
 * where they are on the page, so they move with it as the person's own cards do (a new frame never
 * goes into a frame: it keeps clear of them).
 */
function adoptIntoFrame(editor: Editor, ids: string[], spot: { x: number; y: number; w: number; h: number }, selection: ReturnType<typeof personSelection>, newType: string, skip: Set<string>) {
  if (newType === "frame") return;
  const frames = [...editor.getPageShapeIds(editor.getCurrentPageId())]
    .flatMap((id) => editor.getShape(id) ?? [])
    .filter((s) => s.type === "frame" && !skip.has(s.id))
    .flatMap((s) => {
      const b = editor.getShapePageBounds(s);
      return b ? [{ id: s.id as string, bounds: { x: b.x, y: b.y, w: b.w, h: b.h } }] : [];
    });
  const home = homeFrame(spot, frames, placingFocus(editor, selection));
  if (home && !editor.isShapeOrAncestorLocked(home as TLShapeId)) editor.reparentShapes(ids as TLShapeId[], home as TLShapeId);
}

/**
 * Beside the person's selection or in the middle of their view, clear of everything (create-spot.ts).
 * `near` is what to go beside and how the result names it: the person's selection by default.
 */
function placeCreated(editor: Editor, id: string, selection: ReturnType<typeof personSelection>, near?: string): string | undefined {
  const made = editor.getShapePageBounds(id as TLShapeId);
  if (!made) return undefined;
  const v = editor.getViewportPageBounds();
  const shape = find(editor, id);
  const others = inTheWay(editor, (s) => s.id !== id, shape.type, selection);
  const place = createPlace({ w: made.w, h: made.h }, { view: { x: v.x, y: v.y, w: v.w, h: v.h }, selection }, [...others, ...windowControls(editor)]);
  const spot = place.spot;
  editor.updateShape({ id: shape.id, type: shape.type, x: spot.x + (shape.x - made.x), y: spot.y + (shape.y - made.y) });
  adoptIntoFrame(editor, [shape.id], spot, selection, shape.type, new Set([shape.id]));
  return placedFor(place, selection, near);
}

/**
 * Several objects just made, moved together as one block to where `create` without x/y puts an
 * object (item 159 (e)): an image with its caption, or a whole scene. `ids` are the block's
 * top-level objects; nothing in the block counts as in its own way.
 */
function placeBlock(editor: Editor, ids: string[], selection: ReturnType<typeof personSelection>, newType: string): string | undefined {
  const boxes = ids.flatMap((id) => editor.getShapePageBounds(id as TLShapeId) ?? []);
  if (!boxes.length) return undefined;
  const x = Math.min(...boxes.map((b) => b.minX)), y = Math.min(...boxes.map((b) => b.minY));
  const w = Math.max(...boxes.map((b) => b.maxX)) - x, h = Math.max(...boxes.map((b) => b.maxY)) - y;
  const inBlock = new Set<string>(editor.getShapeAndDescendantIds(ids as TLShapeId[]));
  const v = editor.getViewportPageBounds();
  const others = inTheWay(editor, (s) => !inBlock.has(s.id), newType, selection);
  const place = createPlace({ w, h }, { view: { x: v.x, y: v.y, w: v.w, h: v.h }, selection }, [...others, ...windowControls(editor)]);
  const spot = place.spot;
  for (const id of ids) {
    const shape = find(editor, id);
    editor.updateShape({ id: shape.id, type: shape.type, x: shape.x + spot.x - x, y: shape.y + spot.y - y });
  }
  adoptIntoFrame(editor, ids, spot, selection, newType, inBlock);
  return placedFor(place, selection);
}

/**
 * Notes become cards: an agent's note is its typed card (and is selected), the person's is their
 * handwritten card, as the Write tool makes, at the width asked for. A sticky note cannot take a
 * width, so a person's note made by script would otherwise sit wider apart than it said. Other
 * primitives pass through unchanged. With `pageId` the object is made straight on that page;
 * without it, tldraw puts it in a frame that covers its x/y.
 */
export function createFor(editor: Editor, value: unknown, actor: string, pageId?: TLPageId) {
  const kind = value && typeof value === "object" ? (value as { kind?: unknown }).kind : undefined;
  if (kind === "note") {
    editor.markHistoryStoppingPoint("create card");
    const id = createCard(editor, value, actor, {}, pageId);
    if (actor !== HUMAN) editor.select(id);
    return id;
  }
  return createObject(editor, value, pageId);
}

function placeCaption(editor: Editor, imageId: string) {
  const image = find(editor, imageId);
  const caption = editor.getCurrentPageShapes().find(s => s.meta.role === "caption" && s.meta.captionFor === image.id);
  if (!caption || !("h" in image.props)) return;
  if (caption.parentId !== image.parentId) editor.reparentShapes([caption.id], image.parentId);
  editor.updateShape({ id: caption.id, type: caption.type, x: image.x, y: image.y + image.props.h + 6 });
}

const idInput = z.object({
  id: z.string().startsWith("shape:"),
  includeAsset: z.boolean().default(false),
});
export const focusInput = z.object({ ids: z.array(z.string()).optional() });

export const readInput = z.object({
  ids: z.array(z.string()).optional(),
  text: z.string().max(200).optional(),
});

function find(editor: Editor, id: string) {
  const s = editor.getCurrentPageShapes().find((s) => s.id === id);
  if (!s) throw new Error(`Object not found: ${id}`);
  return s;
}

function checkedObjects(editor: Editor, objects: z.infer<typeof arrangeInput>["objects"]) {
  if (new Set(objects.map(object => object.id)).size !== objects.length)
    throw new Error("Object IDs must be unique");
  const shapes = objects.map(object => {
    const shape = find(editor, object.id);
    if (shape.isLocked || editor.isShapeOrAncestorLocked(shape)) throw new Error("Unlock objects before changing them");
    if (revision(shape) !== object.expectedRevision) throw new Error(`Object changed: ${shape.id}. Read before changing it.`);
    return shape;
  });
  const ids = new Set(shapes.map(shape => shape.id));
  for (const shape of shapes) {
    let parent = editor.getShape(shape.parentId);
    while (parent) {
      if (ids.has(parent.id)) throw new Error("Specify the parent or its descendants, not both");
      parent = editor.getShape(parent.parentId);
    }
  }
  return shapes;
}

export function atomic<T>(editor: Editor, name: string, work: () => T): T {
  const mark = editor.markHistoryStoppingPoint(name);
  try {
    const result = work();
    editor.squashToMark(mark);
    return result;
  } catch (error) {
    editor.bailToMark(mark);
    throw error;
  }
}

function composeScene(editor: Editor, value: unknown, actor: string) {
  const input = sceneInput.parse(value), nodes = orderedScene(input);
  const selection = input.place ? personSelection(editor) : undefined;
  return atomic(editor, input.name, () => {
    const objects = new Map<string, TLShape>();
    for (const node of nodes) {
      const created = node.shape.kind === "image"
        ? image(editor, node.shape, actor)
        : describeObject(editor, createFor(editor, node.shape, actor));
      if (!created) throw new Error(`Could not create ${node.key}`);
      let shape = find(editor, created.id);
      if (node.parentKey) {
        const parent = objects.get(node.parentKey);
        if (!parent) throw new Error(`Missing frame ${node.parentKey}`);
        editor.reparentShapes([shape.id], parent.id);
      }
      editor.updateShape({ id: shape.id, type: shape.type, x: node.shape.x, y: node.shape.y,
        meta: { ...shape.meta, createdBy: actor, scene: input.name, sceneKey: node.key } });
      if (shape.type === "image") placeCaption(editor, shape.id);
      shape = find(editor, shape.id);
      objects.set(node.key, shape);
    }
    const connections = input.connections.map(connection => {
      const from = objects.get(connection.fromKey), to = objects.get(connection.toKey);
      if (!from || !to) throw new Error("Missing connection endpoint");
      return connect(editor, { ...connection, fromId: from.id, toId: to.id }, actor);
    });
    const roots = [...objects.values()].filter(shape => shape.parentId === editor.getCurrentPageId());
    // Captions of images in the scene move with it.
    const captions = editor.getCurrentPageShapes().filter((c) => c.meta.role === "caption" && roots.some((r) => r.id === c.meta.captionFor)).map((c) => c.id);
    const placed = input.place ? placeBlock(editor, [...roots.map((r) => r.id), ...captions], selection, roots.some((r) => r.type === "frame") ? "frame" : "card") : undefined;
    editor.select(...roots.map(shape => shape.id));
    return { name: input.name, objects: Object.fromEntries([...objects].map(([key, shape]) => [key, describeObject(editor, shape.id)])), connections, ...(placed ? { placed } : {}) };
  });
}
export function image(editor: Editor, value: unknown, actor: string) {
  const parsed = imageInput.parse(value),
    assetId = AssetRecordType.createId(),
    id = createShapeId();
  // Without x/y (item 159 (e)): made at the origin on the page, then placed with its caption as create places an object.
  const placing = unplaced(parsed);
  const selection = placing ? personSelection(editor) : undefined;
  const input = { ...parsed, x: parsed.x ?? 0, y: parsed.y ?? 0 };
  const mimeType = input.src.slice(5, input.src.indexOf(";"));
  editor.markHistoryStoppingPoint("agent image");
  editor.run(() => {
    editor.createAssets([
      AssetRecordType.create({
        id: assetId,
        type: "image",
        props: {
          src: input.src,
          w: input.width,
          h: input.height,
          name: input.name,
          mimeType,
          isAnimated: input.isAnimated,
        },
      }),
    ]);
    editor.createShape({
      id,
      type: "image",
      x: input.x,
      y: input.y,
      meta: {
        name: input.name,
        createdBy: actor,
        revision: 0,
        ...(input.sourceUrl ? { sourceUrl: input.sourceUrl } : {}),
      },
      props: { assetId, w: input.width, h: input.height },
    });
    if (input.caption)
      editor.createShape({
        type: "card",
        x: input.x,
        y: input.y + input.height + 6,
        meta: { name: "Caption", role: "caption", captionFor: id, createdBy: actor, revision: 0 },
        props: { w: Math.max(80, input.width), richText: toRichText(input.caption), tone: "caption" },
      });
  });
  const captionId = editor.getCurrentPageShapes().find(s => s.meta.role === "caption" && s.meta.captionFor === id)?.id;
  const placed = placing ? placeBlock(editor, [id, ...(captionId ? [captionId] : [])], selection, "image") : undefined;
  const described = describeObject(editor, id);
  if (!described) throw new Error("Could not place the image");
  return { ...described, ...(captionId ? { captionId } : {}), ...(placed ? { placed } : {}) };
}
type Anchor = { x: number; y: number };
/** Fixed anchors (normalised 0..1 on each shape) instead of choosing sides from the angle. */
export type ConnectAnchors = { start: Anchor; end: Anchor };
export function connect(editor: Editor, value: unknown, actor: string, anchors?: ConnectAnchors) {
  const input = connectionInput.parse(value),
    { fromId, toId } = input,
    from = find(editor, fromId),
    to = find(editor, toId);
  if (from.id === to.id) throw new Error("Connect two different objects");
  const a = editor.getShapePageBounds(from),
    b = editor.getShapePageBounds(to);
  if (!a || !b) throw new Error("Objects must have visible bounds");
  const id = createShapeId();
  // Thariq-style connector: thin indigo line with a filled head. Arrows leaving the same
  // side of a card share one anchor point, so several of them fan out from it.
  // Facing sides; src/connector-follow.ts re-picks them when either object moves.
  const facing = chooseAnchors(a, b);
  // A comment's arrow takes the facing sides too, unless that line would cross another card's words.
  const routed = !anchors && input.relation === "feedback" ? feedbackRoute(editor, from, to) : undefined;
  const startAnchor = anchors?.start ?? routed?.start ?? facing.start;
  const endAnchor = anchors?.end ?? routed?.end ?? facing.end;
  // A fixed edge-to-edge route runs straight; the bend is tuned for the chosen sides only.
  const bend = anchors ? 0 : routed?.bend ?? bendFor(facing);
  editor.markHistoryStoppingPoint("connect objects");
  editor.run(() => {
    editor.createShape({
      id,
      type: "arrow",
      x: a.x + startAnchor.x * a.w,
      y: a.y + startAnchor.y * a.h,
      meta: { fromId, toId, relation: input.relation, createdBy: actor, ...(anchors ? { fixedAnchors: true } : {}) },
      props: {
        start: { x: 0, y: 0 },
        end: { x: b.x + endAnchor.x * b.w - (a.x + startAnchor.x * a.w), y: b.y + endAnchor.y * b.h - (a.y + startAnchor.y * a.h) },
        color: actor === HUMAN ? humanStyle.ink : agentStyle.ink,
        dash: "solid",
        size: "s",
        arrowheadEnd: "triangle",
        bend,
        richText: toRichText(input.label),
      },
    });
    for (const [terminal, target, anchor] of [
      ["start", from, startAnchor],
      ["end", to, endAnchor],
    ] satisfies ["start" | "end", typeof from, { x: number; y: number }][]) {
      editor.createBinding({
        type: "arrow",
        fromId: id,
        toId: target.id,
        props: {
          terminal,
          normalizedAnchor: anchor,
          isPrecise: true,
          isExact: false,
          snap: "none",
        },
      });
    }
  });
  return describeObject(editor, id);
}
/**
 * PROTOTYPE: pull alternatives into one synthesis card. The card records each source as an
 * input (so it shows as stale when a source changes) and gets a derived-from arrow from each.
 */
export function converge(editor: Editor, value: unknown, actor: string) {
  const input = convergeInput.parse(value);
  return placeSynthesis(editor, input.sourceIds, actor, { ...synthesisText(input), name: input.name ?? "Synthesis", points: input.points, at: input.x !== undefined && input.y !== undefined ? { x: input.x, y: input.y } : undefined });
}

/**
 * The person's converge: from two or more selected objects, an empty synthesis card linked
 * the same way, in typing mode, so they write the conclusion in their own words.
 */
export function convergeForPerson(editor: Editor, sourceIds: string[]) {
  if (sourceIds.length < 2) throw new Error("Select at least two objects to pull together");
  const { letters } = synthesisText({ sourceIds, text: "", points: [] });
  const made = placeSynthesis(editor, sourceIds, HUMAN, { text: "", letters, name: "Synthesis" });
  editor.setEditingShape(made.synthesis!.id as TLShapeId);
  return made;
}

function placeSynthesis(
  editor: Editor,
  sourceIds: string[],
  actor: string,
  card: { text: string; letters: Map<string, string>; name: string; points?: unknown; at?: { x: number; y: number } },
) {
  const sources = sourceIds.map((id) => find(editor, id));
  for (const s of sources) if (editor.isShapeHidden(s)) throw new Error(`${s.id} is hidden; a synthesis must come from what the person can see`);
  if (sources.some((s) => s.type === "arrow")) throw new Error("Connections cannot be sources; pass the objects they join");
  const boxes = sources.map((s) => editor.getShapePageBounds(s)).filter((b): b is NonNullable<typeof b> => !!b);
  const at = card.at ?? placeBeside(boxes);
  const inputs = recordInputs(editor, sourceIds);
  editor.markHistoryStoppingPoint("converge");
  let id = "";
  const connections: unknown[] = [];
  editor.run(() => {
    id = createCard(editor, { kind: "note", x: at.x, y: at.y, text: card.text, name: card.name }, actor, {
      role: "synthesis",
      convergedFrom: sourceIds,
      ...(card.points ? { points: card.points } : {}),
      inputs,
    });
    // Each arrow carries its source's letter, which the card's claims cite. With the synthesis
    // to the right of its sources, arrows run from each source's right edge to the card's left
    // edge, so they never cut across the stacked sources.
    const placed = editor.getShapePageBounds(id as never);
    for (const [i, source] of sourceIds.entries()) {
      const box = boxes[i];
      const rightward = placed && box && placed.x >= box.x + box.w;
      const anchors = rightward ? { start: { x: 1, y: 0.5 }, end: { x: 0, y: (i + 1) / (sourceIds.length + 1) } } : undefined;
      connections.push(connect(editor, { fromId: source, toId: id, relation: "derived-from", label: card.letters.get(source) }, actor, anchors));
    }
  });
  return { synthesis: describeObject(editor, id), sources: sourceIds, labels: Object.fromEntries(card.letters), connections };
}

/** The page's frames as walls for a new card whose focus is `focus` (create-spot.ts `createBlockers`). */
function frameWalls(editor: Editor, focus: { x: number; y: number }) {
  const frames = [...editor.getPageShapeIds(editor.getCurrentPageId())]
    .flatMap((id) => editor.getShape(id) ?? [])
    .filter((s) => s.type === "frame")
    .flatMap((s) => {
      const b = editor.getShapePageBounds(s);
      return b ? [{ type: "frame", bounds: { x: b.x, y: b.y, w: b.w, h: b.h } }] : [];
    });
  return createBlockers(frames, "card", focus);
}

export function annotateObject(editor: Editor, value: unknown) {
  const input = annotationInput.parse(value),
    target = find(editor, input.targetId),
    bounds = editor.getShapePageBounds(target);
  if (!bounds) throw new Error("Target must have bounds");
  // Under the target, or the nearest clear spot beside it when that is taken (note-place.ts),
  // unless the agent chose a spot. A short note gets a card that fits it.
  const chosen = input.x !== undefined || input.y !== undefined;
  const width = noteWidth(input.text);
  const lines = Math.ceil(input.text.length / Math.max(16, Math.floor((width - 44) / 8.5))) + (input.text.match(/\n/g)?.length ?? 0);
  // The person's frames: one holding the target only at its edge, any other wholly (item 186).
  const walls = chosen ? [] : frameWalls(editor, { x: bounds.midX, y: bounds.midY });
  const placed = chosen ? undefined : notePlace(bounds, { w: width, h: 28 + 22 * Math.max(1, lines) }, othersOnPage(editor, new Set([target.id])), input.side, walls);
  const x = input.x ?? placed?.x ?? bounds.x, y = input.y ?? placed?.y ?? bounds.maxY + 60;
  // What the note was derived from, as create records it (item 210 a): the note shows as stale when one changes.
  const inputs = input.inputs ? recordInputs(editor, input.inputs) : undefined;
  const meta = { name: input.author === HUMAN ? "Feedback" : "Agent note", role: "annotation", targetId: target.id, status: "open", author: input.author, ...(inputs ? { inputs } : {}) };
  editor.markHistoryStoppingPoint("add feedback");
  let id = createShapeId();
  editor.run(() => {
    // On the page, above any frame there: a frame would clip a note that runs past its edge.
    id = createCard(editor, { x, y, width, text: input.text }, input.author, meta, editor.getCurrentPageId());
    // The height above was a guess; the card sizes to its text when made. Place again with its real size.
    const made = placed && editor.getShapePageBounds(id);
    if (made) {
      const again = notePlace(bounds, { w: made.w, h: made.h }, othersOnPage(editor, new Set([target.id, id])), input.side, walls);
      if (again.x !== made.x || again.y !== made.y) editor.updateShape({ id, type: "card", x: again.x, y: again.y });
    }
    connect(
      editor,
      { fromId: id, toId: target.id, relation: "feedback" },
      input.author,
    );
  });
  // Where the note went relative to its object, so an agent need not read coordinates (item 163 a).
  const note = editor.getShapePageBounds(id);
  // What it recorded as its inputs, so an agent need not read the note to check (item 241 c).
  const where = note ? placedWords(note, bounds) : undefined;
  // When it is not on the side asked for (under by default), why (item 249 c). Not for a chosen spot.
  const why = where && !chosen ? placedWhy(input.side, where) : undefined;
  return { ...describeObject(editor, id), ...(where ? { placed: where } : {}), ...(why ? { why } : {}), ...(inputs ? { inputs } : {}) };
}
type Rect = { x: number; y: number; w: number; h: number };
const hits = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** The boxes of everything a new card must not cover on a page: not frames or arrows. */
export function othersOnPage(editor: Editor, ignore: Set<string>, pageId: TLPageId = editor.getCurrentPageId()) {
  return [...editor.getPageShapeIds(pageId)]
    .flatMap((id) => editor.getShape(id) ?? [])
    .filter((s) => s.type !== "frame" && s.type !== "arrow" && !ignore.has(s.id))
    .flatMap((s) => editor.getShapePageBounds(s) ?? []);
}

/** Nudge a new card down until it no longer sits on top of something else. */
export function freeSpot(editor: Editor, box: Rect, ignore: Set<string> = new Set(), pageId: TLPageId = editor.getCurrentPageId()) {
  const others = othersOnPage(editor, ignore, pageId);
  const spot = { ...box };
  // Leave a little air around the new card, and keep going past a tall column of earlier answers.
  const roomy = () => ({ x: spot.x - 8, y: spot.y - 14, w: spot.w + 16, h: spot.h + 28 });
  for (let i = 0; i < 60 && others.some((o) => hits(roomy(), o)); i++) spot.y += 28;
  return spot;
}

/**
 * The human's comment: a pink handwritten card pinned to the selected objects (with an
 * arrow to each) or to a spot on the board. It joins the feedback queue as an open item.
 */
export function createComment(editor: Editor, value: { targetIds?: string[]; x?: number; y?: number; text?: string; at?: { x: number; y: number }; view?: Rect }, extra: Record<string, unknown> = {}) {
  const targets = (value.targetIds ?? []).map((id) => find(editor, id));
  let x = value.at?.x ?? value.x ?? 0, y = value.at?.y ?? value.y ?? 0;
  let width: number | undefined;
  // `at` is a place already chosen clear of the board (a suggestion the person clicked).
  if (targets.length && !value.at) {
    const boxes = targets.flatMap((t) => editor.getShapePageBounds(t) ?? []);
    if (!boxes.length) throw new Error("Target must have bounds");
    // A card inside a group (an imported record) is commented on from beside the whole group, level with the card.
    const outer = (t: TLShape): TLShape => {
      const parent = editor.getShape(t.parentId);
      return parent?.type === "group" ? outer(parent) : t;
    };
    const around = targets.flatMap((t) => editor.getShapePageBounds(outer(t)) ?? []);
    const right = Math.max(...boxes.map((b) => b.maxX), ...around.map((b) => b.maxX)), top = Math.min(...boxes.map((b) => b.y));
    const ignore = new Set<string>(targets.map((t) => t.id));
    const rightSpot = freeSpot(editor, { x: right + 56, y: top, w: HUMAN_CARD_W, h: 72 }, ignore);
    // The person's own C or Ask passes the visible board: past its right edge, the card goes under
    // the targets instead, so the thread stays in view (comment-spot.ts).
    let spot = rightSpot;
    if (value.view) {
      const all = [...boxes, ...around];
      const left = Math.min(...all.map((b) => b.x));
      // On a narrow view, as wide as the room under the targets, so it stays under them (item 282).
      const w = underWidth(left, HUMAN_CARD_W, value.view);
      const start = underStart({ x: left, maxX: right, maxY: Math.max(...all.map((b) => b.maxY)) }, w, value.view);
      spot = commentSpot(rightSpot, freeSpot(editor, { ...start, w, h: 72 }, ignore), value.view, { y: top, maxY: Math.max(...boxes.map((b) => b.maxY)) });
    }
    x = spot.x;
    y = spot.y;
    if (spot.w !== HUMAN_CARD_W) width = spot.w;
  }
  const meta = {
    name: "Feedback",
    role: "annotation",
    status: "open",
    author: HUMAN,
    ...(targets.length ? { targetId: targets[0].id, targetIds: targets.map((t) => t.id) } : {}),
    ...extra,
  };
  let id = createShapeId();
  return atomic(editor, "add comment", () => {
    // A comment about objects sits on the page, above any frame it overlaps, so the frame never
    // clips it; it still follows its target when that or its frame moves (follow.ts). A comment
    // pinned to a spot inside a frame stays in that frame, where the person put it.
    id = createCard(editor, { x, y, text: value.text ?? "", ...(width ? { width } : {}) }, HUMAN, meta, targets.length ? editor.getCurrentPageId() : undefined);
    for (const target of targets) connect(editor, { fromId: id, toId: target.id, relation: "feedback" }, HUMAN);
    return id;
  });
}

/** An agent's answer to a feedback item, placed directly under it (and under earlier replies). */
export function replyToFeedback(editor: Editor, value: unknown, actor: string) {
  const input = replyInput.parse(value);
  const item = collectFeedback(editor).find((i) => i.id === input.id);
  if (!item) throw new Error("Not a feedback item. Use ids from the feedback operation.");
  const refused = replyRefusal(item);
  if (refused) throw new Error(refused);
  if (item.pageId !== editor.getCurrentPageId())
    throw new Error(`That item is on page "${item.pageName}". Ask the human to open that page, then reply.`);
  const anchor = editor.getShapePageBounds(find(editor, input.id));
  if (!anchor) throw new Error("Feedback item has no bounds");
  let bottom = anchor.maxY;
  for (const reply of item.replies) {
    const shape = editor.getShape(reply.id as TLShape["id"]);
    const bounds = shape && editor.getShapePageBounds(shape);
    if (bounds) bottom = Math.max(bottom, bounds.maxY);
  }
  const id = atomic(editor, "reply to feedback", () =>
    createCard(editor, { x: anchor.x + 14, y: bottom + 10, width: 300, text: input.text }, actor, {
      name: "Reply",
      role: "annotation",
      status: "open",
      author: actor,
      targetId: input.id,
      replyTo: input.id,
    }, editor.getCurrentPageId()),
  );
  return { reply: describeObject(editor, id), item: collectFeedback(editor).find((i) => i.id === input.id) };
}

/** The whole feedback queue in one call: comments, picks, rejects and ink, with replies. */
export function readFeedback(editor: Editor, value: unknown = {}) {
  const input = feedbackInput.parse(value);
  const all = collectFeedback(editor, { allPages: input.allPages });
  const items = filterFeedback(all, input.status);
  const title = feedbackHeading(editor.getPages(), editor.getCurrentPageId(), input.allPages);
  return {
    board: { currentPageId: editor.getCurrentPageId(), pages: editor.getPages().map((p) => ({ id: p.id, name: p.name })) },
    counts: feedbackCounts(all),
    items,
    notes: collectLooseNotes(editor),
    ...(input.format === "markdown" ? { markdown: feedbackMarkdown(items, { title, exportedAt: new Date() }) } : {}),
  };
}

function withoutRichText(props: Record<string, unknown>) {
  if (!("richText" in props)) return props;
  const { richText: _richText, ...rest } = props;
  return rest;
}

export function readCanvas(editor: Editor, value: unknown = {}) {
  const input = readInput.parse(value);
  const objects = editor
    .getCurrentPageShapesSorted()
    .filter((s) => !input.ids || input.ids.includes(s.id))
    .filter((s) => !input.text || matchesText(input.text, "richText" in s.props ? richTextSearch(s.props.richText) : undefined, shapeName(s)))
    .map((s) => {
      const object = describeObject(editor, s.id);
      let asset;
      if ("assetId" in s.props && s.props.assetId) {
        const a = editor.getAsset(s.props.assetId);
        if (a && a.type !== "bookmark")
          asset = {
            id: a.id,
            name: a.props.name,
            mimeType: a.props.mimeType,
            width: a.props.w,
            height: a.props.h,
            isAnimated: a.props.isAnimated,
          };
      }
      // Data objects are summarised: rows and bars appear in dataset/widget, rows only via get.
      // Rich text is given once, as plain `text`; canvas_get has the structured form.
      const props = object && withoutRichText(summaryProps(s.type, object.props as Record<string, unknown>));
      return {
        ...object,
        props,
        ...dataFields(editor, s),
        text:
          "richText" in s.props ? textLines(s.props.richText) : undefined,
        author: authorOf(s),
        ...(s.type === "card" ? { style: cardStyle((s.props as { tone?: unknown }).tone) } : {}),
        ...(s.meta.settled === true ? { settled: true } : {}),
        // An answer to words the person has since reworded: not an answer to the question as it stands (item 251).
        ...(earlierQuestionOf(editor, s) !== undefined ? { answeredEarlier: earlierQuestionOf(editor, s) } : {}),
        // A finished thread the person has out of view as one line: still theirs, still in context.
        ...(foldedForAgent(editor, s) ? { folded: true } : {}),
        // Folded only to make room for four more recent unfinished threads: nothing was decided.
        ...(foldedUndecided(editor, s) ? { undecided: true } : {}),
        ...(foldedPick(editor, s) ? { pick: foldedPick(editor, s) } : {}),
        ...(reviewDate(s.meta, authorOf(s)) ? { review: reviewDate(s.meta, authorOf(s)) } : {}),
        meta: s.meta,
        asset,
      };
    });
  const annotations = editor
    .getCurrentPageShapes()
    .filter((s) => s.meta.role === "annotation")
    .map((s) => ({
      id: s.id,
      revision: revision(s),
      targetId: s.meta.targetId,
      status: s.meta.status,
      author: s.meta.author,
      text: "richText" in s.props ? textLines(s.props.richText) : "",
    }));
  return {
    page: editor.getCurrentPage(),
    // Each page's id and name, as canvas_overview lists them: what an agent needs to switch pages.
    pages: editor.getPages().map((p) => ({ id: p.id, name: p.name })),
    selection: editor.getSelectedShapeIds(),
    objects,
    annotations,
    marks: collectMarks(editor),
    bindings: editor
      .getCurrentPageShapes()
      .filter((s) => s.type === "arrow")
      .flatMap((s) => editor.getBindingsFromShape(s.id, "arrow")),
  };
}

/** PROTOTYPE: the object's relationships on its page, its source and the transformation behind it. */
function primitiveFields(editor: Editor, s: TLShape) {
  const page = editor.getAncestorPageId(s.id);
  const shapes = page ? [...editor.getSortedChildIdsForParent(page)].flatMap(function all(id): TLShape[] {
    const shape = editor.getShape(id);
    return shape ? [shape, ...editor.getSortedChildIdsForParent(id).flatMap(all)] : [];
  }) : [s];
  const ends: ArrowEnd[] = shapes
    .filter((a) => a.type === "arrow")
    .flatMap((a) => editor.getBindingsFromShape(a.id, "arrow").map((b) => ({ arrowId: a.id, terminal: (b.props as { terminal: "start" | "end" }).terminal, toId: b.toId })));
  const source = sourceOf(s as PrimitiveRecord), transformation = transformationOf(s as PrimitiveRecord);
  return {
    relationships: relationshipsOf(s.id, relationships(shapes as PrimitiveRecord[], ends)),
    ...(source ? { source } : {}),
    ...(transformation ? { transformation } : {}),
  };
}

export async function executeCommand(
  editor: Editor,
  command: CanvasCommand,
  actor: string,
): Promise<unknown> {
  const refusal = prototypeRefusal(command.op);
  if (refusal) throw new Error(refusal);
  switch (command.op) {
    case "scene":
      return composeScene(editor, command.input, actor);
    case "arrange": {
      const input = arrangeInput.parse(command.input);
      const shapes = checkedObjects(editor, input.objects);
      const boxes = shapes.map(shape => {
        const bounds = editor.getShapePageBounds(shape);
        if (!bounds) throw new Error("Object has no visible bounds");
        return bounds;
      });
      const positions = layoutPositions(boxes, { ...input, ...arrangeOrigin(boxes, input) });
      return atomic(editor, "arrange objects", () => {
        // Comments, notes and replies about what moves come along, as with the person's own drag.
        // This one pass owns them: the drag follower is paused, so a selected object's are not moved
        // twice, and what moves is decided by the arranged objects, never by the selection.
        const moving = new Set<string>(editor.getShapeAndDescendantIds(shapes.map((s) => s.id)));
        const page = editor.getCurrentPageShapes();
        followPause.active = true;
        try { editor.run(() => shapes.forEach((shape, i) => {
          const bounds = boxes[i], target = positions[i];
          const transform = editor.getShapePageTransform(shape);
          const origin = transform.applyToPoint({ x: 0, y: 0 });
          const point = editor.getPointInParentSpace(shape, { x: origin.x + target.x - bounds.x, y: origin.y + target.y - bounds.y });
          editor.updateShape({ id: shape.id, type: shape.type, x: point.x, y: point.y });
          const dx = target.x - bounds.x, dy = target.y - bounds.y;
          if (!dx && !dy) return;
          const attached = followers([...editor.getShapeAndDescendantIds([shape.id])], page, moving);
          editor.updateShapes(attached.flatMap((id) => {
            const s = editor.getShape(id as TLShape["id"]);
            return s && !editor.isShapeOrAncestorLocked(s) ? [{ id: s.id, type: s.type, x: s.x + dx, y: s.y + dy }] : [];
          }));
        })); } finally { followPause.active = false; }
        // What the arranged objects now lie over, so an agent can see it without a read (item 163 b):
        // not what moved with them, connectors, or frames (a frame holds things; it is not covered).
        const moved = shapes.flatMap((shape) => editor.getShapePageBounds(shape) ?? []);
        const along = new Set(followers([...moving], page, moving));
        const others = editor.getCurrentPageShapes()
          .filter((o) => !moving.has(o.id) && !along.has(o.id) && o.type !== "arrow" && o.type !== "frame")
          .flatMap((o) => { const b = editor.getShapePageBounds(o); return b ? [{ id: o.id as string, x: b.x, y: b.y, w: b.w, h: b.h }] : []; });
        const covers = coveredBy(moved, others);
        return { objects: shapes.map(shape => describeObject(editor, shape.id)), ...(covers.length ? { covers } : {}) };
      });
    }
    case "group": {
      // Wrap objects in a named frame without moving them. All or nothing: a stale or locked
      // object rejects the whole call, and the frame and its reparenting are one undo step.
      const input = groupInput.parse(command.input);
      const shapes = checkedObjects(editor, input.objects);
      const parentId = shapes[0].parentId;
      if (shapes.some((shape) => shape.parentId !== parentId)) throw new Error("Group objects that share a parent: all on the page, or all in one frame");
      const boxes = shapes.map((shape) => editor.getShapePageBounds(shape));
      if (boxes.some((b) => !b)) throw new Error("Objects must have visible bounds");
      const box = frameAround(boxes.map((b) => ({ x: b!.x, y: b!.y, w: b!.w, h: b!.h })), input.padding);
      // A frame over objects outside the group would hide them and misstate what belongs together.
      const grouped = new Set(shapes.map((shape) => shape.id));
      const covered = editor
        .getSortedChildIdsForParent(parentId)
        .map((childId) => editor.getShape(childId)!)
        .filter((other) => other && !grouped.has(other.id) && other.type !== "arrow")
        .filter((other) => {
          const b = editor.getShapePageBounds(other);
          return b && b.x < box.x + box.w && b.x + b.w > box.x && b.y < box.y + box.h && b.y + b.h > box.y;
        });
      if (covered.length)
        throw new Error(`The frame would cover ${covered.map((o) => o.id).join(", ")}, which ${covered.length === 1 ? "is" : "are"} not in the group. Include ${covered.length === 1 ? "it" : "them"}, move ${covered.length === 1 ? "it" : "them"} (canvas_arrange), or lower padding. Nothing was changed.`);
      return atomic(editor, "group objects", () => {
        const id = createShapeId();
        editor.createShape({ id, type: "frame", x: box.x, y: box.y, meta: { name: input.name, revision: 0, createdBy: actor }, props: { w: box.w, h: box.h, name: input.name } });
        if (parentId !== editor.getCurrentPageId()) editor.reparentShapes([id], parentId);
        editor.reparentShapes(shapes.map((shape) => shape.id), id);
        return { frame: describeObject(editor, id), objects: shapes.map((shape) => describeObject(editor, shape.id)) };
      });
    }
    case "duplicate": {
      const input = duplicateInput.parse(command.input);
      const shapes = checkedObjects(editor, input.objects);
      return atomic(editor, "duplicate exploration", () => {
        const before = new Set(editor.getCurrentPageShapeIds());
        let offset = { x: input.offsetX ?? 0, y: input.offsetY ?? 0 };
        if (input.offsetX === undefined && input.offsetY === undefined) {
          // Copies keep a parent frame that is not itself duplicated, and that frame clips them.
          const ids = new Set(shapes.map((shape) => shape.id));
          const items = shapes.flatMap((shape) => {
            const box = editor.getShapePageBounds(shape);
            if (!box) return [];
            const parent = editor.getShape(shape.parentId as TLShape["id"]);
            const container = parent && parent.type === "frame" && !ids.has(parent.id) ? editor.getShapePageBounds(parent) : undefined;
            return [{ box, ...(container ? { container } : {}) }];
          });
          const chosen = chooseDuplicateOffset(items);
          if (!chosen) throw new Error("No room for the copy beside or below the originals inside their frame, where it would be hidden. Pass offsetX/offsetY, or duplicate the frame itself. Nothing was changed.");
          offset = chosen;
        }
        asAgentCopy(editor, () => editor.duplicateShapes(shapes, offset));
        const created = editor.getCurrentPageShapes().filter(shape => !before.has(shape.id));
        if (!created.length) throw new Error("Canvas could not create the duplicate objects");
        const feedbackTargets = new Map<string, string>();
        for (const shape of created) {
          if (shape.type !== "arrow" || shape.meta.relation !== "feedback") continue;
          const bindings = editor.getBindingsFromShape(shape.id, "arrow");
          const start = bindings.find(binding => binding.props.terminal === "start");
          const end = bindings.find(binding => binding.props.terminal === "end");
          if (start && end) feedbackTargets.set(start.toId, end.toId);
        }
        editor.run(() => {
          for (const shape of created) {
            const bindings = shape.type === "arrow" ? editor.getBindingsFromShape(shape.id, "arrow") : [];
            const start = bindings.find(binding => binding.props.terminal === "start");
            const end = bindings.find(binding => binding.props.terminal === "end");
            editor.updateShape({ id: shape.id, type: shape.type,
              meta: { ...shape.meta, createdBy: actor, duplicated: true,
                ...(start ? { fromId: start.toId } : {}),
                ...(end ? { toId: end.toId } : {}),
                ...(feedbackTargets.has(shape.id) ? { targetId: feedbackTargets.get(shape.id) } : {}),
              } });
          }
        });
        return { objects: created.map(shape => describeObject(editor, shape.id)), selection: editor.getSelectedShapeIds() };
      });
    }
    case "overview":
      return overviewCommand(editor, command.input ?? {});
    case "runs":
    case "undo_run":
      throw new Error("Agent runs are handled by the command runner");
    case "read":
      return readCanvas(editor, command.input ?? {});
    case "get": {
      const { id, includeAsset } = idInput.parse(command.input),
        s = find(editor, id);
      const result = describeObject(editor, id);
      const asset =
        "assetId" in s.props && s.props.assetId
          ? editor.getAsset(s.props.assetId)
          : undefined;
      return {
        ...result,
        ...(s.type === "card" ? { style: cardStyle((s.props as { tone?: unknown }).tone) } : {}),
        meta: s.meta,
        ...(earlierQuestionOf(editor, s) !== undefined ? { answeredEarlier: earlierQuestionOf(editor, s) } : {}),
        ...dataFields(editor, s, true),
        ...primitiveFields(editor, s),
        ...(asset && includeAsset ? { asset } : {}),
      };
    }
    case "create": {
      const inputIds = z.object({ inputs: z.array(z.string().startsWith("shape:")).max(50).optional() }).parse(command.input ?? {}).inputs;
      const inputs = inputIds ? recordInputs(editor, inputIds) : undefined;
      const placing = unplaced(command.input);
      const selection = placing ? personSelection(editor) : undefined;
      // A provisional spot at the origin must not take the new object into a frame that covers the
      // origin: it would stay that frame's child, clipped by it, once moved into the person's view.
      const id = placing
        ? createFor(editor, { ...(command.input as object), ...placing }, actor, editor.getCurrentPageId())
        : createFor(editor, command.input, actor);
      const placed = placing ? placeCreated(editor, id, selection) : undefined;
      const s = find(editor, id);
      editor.updateShape({
        id: s.id,
        type: s.type,
        meta: { ...s.meta, createdBy: actor, ...(inputs ? { inputs } : {}) },
      });
      return { ...describeObject(editor, id), ...(placed ? { placed } : {}), ...(inputs ? { inputs } : {}) };
    }
    case "update": {
      // The person's words stay theirs; checked before anything is written.
      const target = z.object({ id: z.string(), text: z.unknown().optional() }).safeParse(command.input);
      const shape = target.success ? editor.getShape(target.data.id as TLShapeId) : undefined;
      // A copy an agent made of the person's card is still their words in their hand.
      const inTheirHand = shape?.type === "card" && (shape.props as { tone?: unknown }).tone === "human";
      const refusal = shape && rewriteRefusal(inTheirHand ? HUMAN : authorOf(shape), target.success ? target.data : {});
      if (refusal) throw new Error(refusal);
      return patchObject(editor, command.input);
    }
    case "learn":
      return createPrompt(editor, command.input, actor);
    case "converge":
      return converge(editor, command.input, actor);
    case "dataset":
    case "chart": {
      // Without x/y (item 175 (a)): made at the origin, then placed as create places an object; a
      // chart goes beside its own dataset rather than the person's selection.
      const placing = unplaced(command.input);
      // A provisional spot at the origin must not take it into a frame that covers the origin (as create).
      const parent = placing ? editor.getCurrentPageId() : undefined;
      const made = command.op === "dataset" ? createDataset(editor, command.input, actor, parent) : createChart(editor, command.input, actor, parent);
      if (!placing) return made;
      const datasetId = command.op === "chart" ? (command.input as { datasetId: string }).datasetId : undefined;
      const anchor = datasetId ? editor.getShapePageBounds(datasetId as TLShapeId) : undefined;
      const placed = anchor
        ? placeCreated(editor, made.id, { x: anchor.x, y: anchor.y, w: anchor.w, h: anchor.h }, "its dataset")
        : placeCreated(editor, made.id, personSelection(editor));
      return { ...describeData(editor, find(editor, made.id)), ...(placed ? { placed } : {}) };
    }
    case "chart_state":
      return setChartState(editor, command.input);
    case "cell":
      return setDatasetCell(editor, command.input);
    case "image":
      return image(editor, command.input, actor);
    case "connect":
      return connect(editor, command.input, actor);
    case "annotate":
      return annotateObject(editor, {
        ...annotationInput.parse(command.input),
        author: actor,
      });
    case "resolve": {
      // Marks on other pages can be resolved too: the queue spans the board.
      const input = resolveInput.parse(command.input),
        s = editor.getShape(input.id as TLShape["id"]);
      if (!s) throw new Error(`Object not found: ${input.id}`);
      if (s.isLocked) throw new Error("Unlock the mark before editing it");
      if (revision(s) !== input.expectedRevision)
        throw new Error("Mark changed. Read it before updating.");
      resolveMark(editor, s, input.status, actor);
      return describeObject(editor, s.id) ?? { id: s.id, revision: revision(editor.getShape(s.id) ?? s) };
    }
    case "feedback":
      return readFeedback(editor, command.input ?? {});
    case "reply":
      return replyToFeedback(editor, command.input, actor);
    case "asks":
      return listAsks(editor, command.input ?? {});
    case "ask_status":
      return setAskStatus(editor, command.input, actor);
    case "answer": {
      const result = answerAsk(editor, command.input, actor);
      // Options on dimensions: level the dimension lines across the row once the cards are drawn.
      await levelOptionLines(editor, z.object({ id: z.string() }).parse(command.input).id);
      // The cards as they are now, with any space the levelling added (#174's review).
      return { ...result, answers: result.answers.map((a) => (a ? describeObject(editor, a.id, true) ?? a : a)) };
    }
    case "import":
      return importForAgent(editor, command.input, actor);
    case "remove": {
      const input = z
          .object({
            id: z.string().startsWith("shape:"),
            expectedRevision: z.number().int().nonnegative(),
          })
          .parse(command.input),
        s = find(editor, input.id);
      if (s.isLocked) throw new Error("Unlock the object before deleting it");
      if (revision(s) !== input.expectedRevision)
        throw new Error("Object changed. Read it before deleting.");
      editor.markHistoryStoppingPoint("agent delete");
      editor.deleteShapes([s.id]);
      return { removed: s.id };
    }
    case "select":
      return createBridge(editor).select(
        z.object({ ids: z.array(z.string()) }).parse(command.input).ids,
      );
    case "focus": {
      const input = focusInput.parse(command.input ?? {});
      if (input.ids) {
        createBridge(editor).select(input.ids);
        // By the canvas's own rule, as Shift 2 and Shift 1 are (items 227 and 233): whole, clear of
        // the tool strip, never past 100% (tldraw's fits took one short card to 437%).
        fitInView(editor, "selection");
      } else fitInView(editor, "page");
      return { focused: input.ids ?? "all" };
    }
    case "page": {
      const input = z
          .object({ name: z.string().min(1).max(100) })
          .parse(command.input),
        id = PageRecordType.createId();
      editor.createPage({ id, name: input.name });
      editor.setCurrentPage(id);
      return { id, name: input.name };
    }
    case "screenshot": {
      const { ids } = focusInput.parse(command.input ?? {}),
        shapes = ids
          ? ids.map((id) => find(editor, id))
          : editor.getCurrentPageShapes();
      if (!shapes.length) throw new Error("Canvas has no objects to render");
      // Scaled by what is drawn: the objects asked for, or the whole page (item 168 a). Scaling a
      // few objects by the page's width drew one card a few pixels wide on any wide board.
      const boxes = shapes.flatMap((s) => editor.getShapePageBounds(s) ?? []);
      // Scaled so the longest side is at most 1,600 px (item 173 d): a tall column drawn 1:1 was
      // past what a model takes.
      const page = editor.getCurrentPageBounds();
      const [width, height] = ids && boxes.length
        ? [Math.max(...boxes.map((b) => b.maxX)) - Math.min(...boxes.map((b) => b.minX)), Math.max(...boxes.map((b) => b.maxY)) - Math.min(...boxes.map((b) => b.minY))]
        : [page?.w ?? boxes[0]?.w ?? 1000, page?.h ?? boxes[0]?.h ?? 1000];
      const result = await editor.toImageDataUrl(shapes, {
        format: "png",
        scale: shotScale(width, height),
        background: true,
        padding: 24,
      });
      return {
        mimeType: "image/png",
        data: result.url.slice(result.url.indexOf(",") + 1),
        width: result.width,
        height: result.height,
      };
    }
  }
}
