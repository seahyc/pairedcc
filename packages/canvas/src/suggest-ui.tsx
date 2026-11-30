import { useEffect, useRef, useState } from "react";
import { useEditor, useValue, type Editor, type TLShape, type TLShapeId } from "tldraw";
import { askOf, createAsk, writtenByPerson } from "./asks";
import { sendAsk } from "./ask-ui";
import { recordOf, selectedRecords } from "./import-board";
import { MATERIAL_LINES } from "./thought-language";
import type { ChartShape, DatasetShape } from "./data/shapes";
import { HUMAN_CARD_W } from "./agent-operations";
import { richTextPlain } from "./operations";
import { textLines } from "./text-lines";
import { collectTexts, datasetWords, panToShow, SUGGEST_FONT, SUGGEST_LINE, SUGGEST_LINE_TOUCH, SUGGEST_PAUSE_MS, selectionKey, suggestScale, placeSuggestions, suggestionsFor, type Rect, type Selected } from "./suggest";
import { TOUCH } from "./keys";
import { windowControls } from "./window-controls";

const textOf = (s: TLShape) => ("richText" in s.props ? richTextPlain(s.props.richText).trim() : "");

/** Room for the card a suggestion becomes, so clicking one never lands it on something. */
const CARD_ROOM = { w: HUMAN_CARD_W, h: 72 };
/** How far a finger may move and still tap, in screen px. */
const TAP_SLOP = 10;
/** An ask's state line is drawn under it; it counts as part of the ask. */
const STATUS_ROOM = 36;

/**
 * The words of what a selected object holds, so its suggestions can be written in their language
 * (item 180): a frame's (or an imported record's) name and the text of everything inside it, a
 * dataset's title, columns and values, and a chart's dataset.
 */
function holdsOf(editor: Editor, s: TLShape): string {
  if (s.type === "dataset") return datasetWords((s as DatasetShape).props.data).join("\n");
  if (s.type === "chart") {
    const data = editor.getShape((s as ChartShape).props.datasetId as TLShapeId) as DatasetShape | undefined;
    return datasetWords(data?.type === "dataset" ? data.props.data : undefined).join("\n");
  }
  const record = recordOf(editor, s) ?? s;
  const name = record.type === "frame" && "name" in record.props ? String(record.props.name ?? "") : "";
  const inside = collectTexts(
    editor.getSortedChildIdsForParent(record.id),
    (id) => editor.getSortedChildIdsForParent(id as TLShapeId),
    (id) => {
      const child = editor.getShape(id as TLShapeId);
      if (!child) return "";
      if ("richText" in child.props) return textLines(child.props.richText).trim();
      return child.type === "frame" && "name" in child.props ? String(child.props.name ?? "") : "";
    },
    MATERIAL_LINES,
  );
  const self = record === s ? [] : ["richText" in record.props ? textLines(record.props.richText).trim() : ""];
  return [name, ...self, ...inside].filter(Boolean).join("\n");
}

function describe(editor: Editor, s: TLShape, withHolds = false): Selected {
  return {
    type: s.type,
    text: "richText" in s.props ? textLines(s.props.richText).trim() : "",
    holds: withHolds ? holdsOf(editor, s) || undefined : undefined,
    byPerson: writtenByPerson(s),
    untouchedSeed: s.meta.seed === true && typeof s.meta.updatedAt !== "number",
    conversation: Boolean(askOf(s)) || s.meta.role === "annotation" || s.meta.role === "caption" || Boolean(s.meta.replyTo) || s.type === "prompt",
    blank: "richText" in s.props && !textOf(s),
  };
}

/** Screen px kept clear of the window's controls when a new card is brought into view. */
const CHROME = { left: 80, top: 56, right: 16, bottom: 90 };
/** The narrowest a card made from a suggestion is drawn to fit a phone's window. */
const MIN_CARD_W = 160;

function showCard(editor: Editor, id: string) {
  const box = editor.getShapePageBounds(id as TLShapeId);
  if (!box) return;
  const z = editor.getZoomLevel(), v = editor.getViewportPageBounds();
  // The board's own state line under an ask counts as part of it.
  const view = { x: v.x + CHROME.left / z, y: v.y + CHROME.top / z, w: v.w - (CHROME.left + CHROME.right) / z, h: v.h - (CHROME.top + CHROME.bottom) / z };
  // On a phone the card can be wider than the room beside the tool strip: narrow it to fit, so it is
  // shown whole rather than run past the window's edge (its height follows its text).
  const room = view.w - 32 / z;
  const shape = editor.getShape(id as TLShapeId);
  if (shape?.type === "card" && box.w > room && room >= MIN_CARD_W) {
    editor.updateShape({ id: shape.id, type: "card", props: { w: Math.floor(room) } });
    box.w = Math.floor(room);
  }
  const { dx, dy } = panToShow({ x: box.x, y: box.y, w: box.w, h: box.h + STATUS_ROOM }, view, 16 / z);
  if (!dx && !dy) return;
  const camera = editor.getCamera();
  editor.setCamera({ x: camera.x - dx, y: camera.y - dy, z: camera.z }, { animation: { duration: 160 } });
}

type Offer = { key: string; texts: string[]; x: number; y: number; w: number; h: number; scale: number; targetIds: string[]; cardHere: boolean };

/** The suggestions for what is selected now, placed clear of everything, or null. */
export function offerFor(editor: Editor): Offer | null {
  if (!editor.isIn("select.idle") || editor.getEditingShapeId()) return null;
  const shapes = editor.getSelectedShapes().filter((s) => s.type !== "arrow");
  const record = selectedRecords(editor).length === 1;
  // What the selection holds is read for its language only when it will get suggestions (item 191).
  if (!suggestionsFor(shapes.map((s) => describe(editor, s)), record).length) return null;
  const texts = suggestionsFor(shapes.map((s) => describe(editor, s, true)), record);
  const box = editor.getSelectionPageBounds();
  if (!texts.length || !box) return null;
  // Everything else on the page: not the selection, not what it holds or sits in.
  const mine = new Set<string>(shapes.map((s) => s.id));
  const related = (s: TLShape) =>
    mine.has(s.id) || shapes.some((t) => editor.hasAncestor(s, t.id) || editor.hasAncestor(t, s.id));
  const others: Rect[] = editor.getCurrentPageShapes().flatMap((s) => {
    if (s.type === "arrow" || related(s) || editor.isShapeHidden(s)) return [];
    const b = editor.getShapePageBounds(s);
    if (!b) return [];
    return [{ x: b.x, y: b.y, w: b.w, h: b.h + (s.meta.ask ? STATUS_ROOM : 0) }];
  });
  // The selection bar sits above the selection unless there is no room; then it is under it.
  const zoom = editor.getZoomLevel(), scale = suggestScale(zoom);
  const bar = document.querySelector(".selection-bar")?.getBoundingClientRect();
  const bottom = editor.pageToScreen({ x: box.x, y: box.maxY }).y;
  const under = bar && bar.top >= bottom - 1 ? (bar.bottom - bottom + 6) / zoom : 0;
  // The window's controls, as page rectangles: covering the tool strip or the zoom bar is as bad
  // as covering a card. Only what is shown counts.
  const chrome: Rect[] = windowControls(editor);
  const v = editor.getViewportPageBounds(), view = { x: v.x, y: v.y, w: v.w, h: v.h };
  const sel = { x: box.x, y: box.y, w: box.w, h: box.h };
  // Both suggestions if they fit; on a narrow window, the first alone rather than none; in a tight
  // gap (a record in a stack, item 185), without room for the card, which then goes beside.
  const placed = placeSuggestions(sel, texts, others, { under, scale, view, room: CARD_ROOM, chrome, touch: TOUCH });
  return placed && { key: selectionKey(shapes.map((s) => s.id)), ...placed, scale, targetIds: shapes.map((s) => s.id) };
}

/**
 * P4. When the person pauses on a selection of their own, at most two faint suggestions are
 * written under it. Clicking one writes it as their own pink card there, which asks as any card
 * does (one undo takes it back). Any other action makes them go, and they are offered once per
 * selection, so ignoring them is enough.
 */
export function SuggestLayer() {
  const editor = useEditor();
  // Cheap to follow: which objects are selected, and whether the person is idle on them.
  const ids = useValue("suggest selection", () => selectionKey(editor.getSelectedShapeIds()), [editor]);
  const idle = useValue("suggest idle", () => editor.isIn("select.idle") && !editor.getEditingShapeId(), [editor]);
  const key = idle ? ids : "";
  const [offer, setOffer] = useState<Offer | null>(null);
  // A touch on a suggestion, until it lifts (a tap) or moves away (a swipe).
  const tap = useRef<{ id: number; x: number; y: number } | null>(null);
  // Selections whose suggestions the person has moved past. Pressing on the selected card (and
  // so leaving idle for a moment) keeps it the same selection; selecting anything else, or
  // nothing, is a new one, which gets a new chance.
  const done = useRef(new Set<string>());
  useEffect(() => {
    done.current = new Set([...done.current].filter((k) => k === ids));
  }, [ids]);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const shown = useRef<Offer | null>(null);
  shown.current = offer;

  useEffect(() => {
    clearTimeout(timer.current);
    setOffer(null);
    if (!key || done.current.has(key)) return;
    const wait = () => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        const next = offerFor(editor);
        if (next && next.key === key) setOffer(next);
      }, SUGGEST_PAUSE_MS);
    };
    // Any action: an offer on screen goes for good; one not yet shown waits for a new pause.
    const act = (event?: Event) => {
      if (event?.target instanceof Element && event.target.closest("[data-suggestions]")) return;
      if (shown.current) {
        done.current.add(key);
        clearTimeout(timer.current);
        setOffer(null);
      } else wait();
    };
    const events = ["pointerdown", "keydown", "wheel"] as const;
    for (const name of events) window.addEventListener(name, act, { capture: true });
    const stop = editor.store.listen(() => act(), { scope: "document" });
    wait();
    return () => {
      clearTimeout(timer.current);
      for (const name of events) window.removeEventListener(name, act, { capture: true });
      stop();
    };
  }, [key, editor]);

  if (!offer) return null;
  const choose = (text: string) => {
    done.current.add(offer.key);
    setOffer(null);
    const id = createAsk(editor, { targetIds: offer.targetIds, question: text, at: offer.cardHere ? { x: offer.x, y: offer.y } : undefined });
    sendAsk(editor, id);
    // The card may run past the window: beside a pasted record when there was no room where the
    // suggestion was, or at the suggestion's spot near the window's edge. Pan just enough to show
    // it, keeping the zoom (item 194).
    showCard(editor, id);
    // Sent as it stands, like a card sent with Ask: nothing stays selected, so the bar never
    // covers the thought the question is about; the ask's state line says what happens.
    editor.selectNone();
    editor.focus();
  };
  return (
    <div className="scratch-layer suggest-layer">
      <div
        className="suggestions"
        data-suggestions={offer.key}
        role="group"
        aria-label="Suggested questions"
        style={{
          transform: `translate(${offer.x}px, ${offer.y}px)`,
          width: offer.w,
          height: offer.h,
          // One size on screen at every zoom (page units = screen px × scale).
          fontSize: SUGGEST_FONT * offer.scale,
          lineHeight: `${(TOUCH ? SUGGEST_LINE_TOUCH : SUGGEST_LINE) * offer.scale}px`,
          gap: 2 * offer.scale,
        }}
      >
        {offer.texts.map((text) => (
          <button
            key={text}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              // A touch over the board never becomes a click, so a tap is recognised here: the
              // finger lifts where it landed. A swipe that starts on a suggestion sends nothing.
              // A mouse click, a key or a screen reader uses onClick.
              tap.current = e.pointerType === "mouse" ? null : { id: e.pointerId, x: e.clientX, y: e.clientY };
            }}
            onPointerMove={(e) => {
              const t = tap.current;
              if (t && t.id === e.pointerId && Math.hypot(e.clientX - t.x, e.clientY - t.y) > TAP_SLOP) tap.current = null;
            }}
            onPointerCancel={() => {
              tap.current = null;
            }}
            onPointerUp={(e) => {
              const t = tap.current;
              tap.current = null;
              if (t && t.id === e.pointerId && Math.hypot(e.clientX - t.x, e.clientY - t.y) <= TAP_SLOP) choose(text);
            }}
            onClick={(e) => {
              e.stopPropagation();
              choose(text);
            }}
            title="Write this as your question under what is selected; it goes to your agent"
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}
