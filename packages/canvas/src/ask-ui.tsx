import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { atom, startEditingShapeWithRichText, useEditor, useValue, type Editor, type TLShape, type TLShapeId } from "tldraw";
import { agentActivity, agentListeners, agentLink, announceAsk, chatAgentActivity } from "./agent-client";
import { visibleBoard, visibleBoardWidth } from "./comment-spot";
import { askDirect, askOf, createAsk, describeAsk, retryAsk, shouldSend, writtenByPerson } from "./asks";
import { textLines } from "./text-lines";
import { announceState, askAnnouncement, askStatusLine, askedBack, isQuestion, isQuestionBack, liveText, optionsInLatestRound, retryLabel, BAR_MARGIN, placeBar, statusRoom, statusLinesFit, statusSpot, statusWidth, STATUS_ROOM, ownAnswersInWay, fullLineSpot, statusView } from "./ask-rules";
import { sourceOf } from "./import-meta";
import { bringCited, citedBy, selectedRecords, sideBySide } from "./import-board";
import { richTextPlain, shapeName } from "./operations";
import { toggleMark } from "./scratchbook";
import { isLeftOut, isPinned, leftOutLabel, pinnedLabel, toggleLeftOut, togglePinned } from "./leave-out";
import { toggleSettled } from "./settled";
import { unclipFromFrame } from "./frame-edge";
import { tapHandlers, type TapStore } from "./tap";
import { attachmentsOf, FOLD_LINE_H, foldedWithSelection, landingMemberIds, foldChoice, foldFit, foldLandingShift, foldLine, foldVisibility, foldWidth, isFoldedNow, outlinesShown, threadAsk, threadBlocked, threadFinished, toggleFold } from "./fold";
import { prototypeEnabled } from "./prototype-flags";
import { TOUCH, keys } from "./keys";
import { checkable, startCheck } from "./learning/check-ui";
import { heldByGuess } from "./learning/check";
import { windowControlBoxes } from "./window-controls";

/** A key cap, left out on a touch screen where it names a key nobody has. */
const Kbd = ({ children }: { children: string }) => (TOUCH ? null : <kbd>{children}</kbd>);

const textOf = (s: TLShape) => ("richText" in s.props ? richTextPlain(s.props.richText).trim() : "");
/** Its text with its line breaks, for the folded line to keep lines apart (item 258). */
const linesOf = (s: TLShape) => ("richText" in s.props ? textLines(s.props.richText) : "");
const short = (text: string, max = 28) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/** "your card “Charge per seat…” + 1 more + frame “Pricing”": what the agent was handed. */
function givenLabel(editor: Editor, ids: string[]) {
  const shapes = ids.flatMap((id) => editor.getShape(id as TLShapeId) ?? []);
  const frames = shapes.filter((s) => s.type === "frame"), things = shapes.filter((s) => s.type !== "frame");
  if (!shapes.length) return "";
  const first = things[0] ? `“${short(textOf(things[0]) || shapeName(things[0]))}”` : "nothing";
  return `${first}${things.length > 1 ? ` + ${things.length - 1} more` : ""}${frames[0] ? ` + frame “${short(shapeName(frames[0]), 20)}”` : ""}`;
}

/** "“card” + 1 pinned · 1 left out", or just "1 pinned" when nothing else is given. */
function givenWith(base: string, pins: string, kept: string) {
  const main = [base, pins].filter(Boolean).join(" + ");
  return [main, kept].filter(Boolean).join(" · ");
}

export function sendAsk(editor: Editor, id: string) {
  const shape = editor.getShape(id as TLShapeId);
  if (shape) announceAsk(describeAsk(editor, shape));
}

/**
 * The one selected ask that can be sent again (failed, went quiet, or not heard), with the
 * word its state line uses: Retry or Send again. Reads the same signals as the state line.
 */
/**
 * A clock the selection bar reads, so an ask that goes quiet while selected turns its first
 * button to Retry when its state line does. It ticks only while a selected ask is waiting or
 * working.
 */
export const askClock = atom("ask clock", Date.now());

export function selectedRetry(editor: Editor, now = Date.now()): { id: string; label: "Retry" | "Send again" } | undefined {
  const shapes = editor.getSelectedShapes().filter((s) => s.type !== "arrow");
  const ask = shapes.length === 1 ? askOf(shapes[0]) : undefined;
  if (!ask) return undefined;
  const listeners = agentListeners.get(), hosted = agentLink.get().mode === "hosted";
  const line = askStatusLine(ask, { listeners: hosted ? listeners : (listeners ?? []), hosted, now, given: "", recent: chatAgentActivity(agentActivity.get()) });
  const label = retryLabel(line);
  return label ? { id: shapes[0].id, label } : undefined;
}

/** Send an ask again as a new attempt. */
export function resendAsk(editor: Editor, id: string) {
  retryAsk(editor, id);
  sendAsk(editor, id);
}

/**
 * What stays shown beside a folded line, for it to stop short of (item 203). `pageBoxes` gathers
 * every object's box once per page (cached bounds, no other work); each folded thread then looks
 * only at those in its own row, leaves out its thread and the frames it sits in, and keeps what is
 * shown: an object not hidden, or another folded thread's line where its question was.
 */
type Neighbour = { shape: TLShape; x: number; y: number; maxX: number; maxY: number };
function pageBoxes(editor: Editor): Neighbour[] {
  return editor.getCurrentPageShapes().flatMap((shape) => {
    if (shape.type === "arrow") return [];
    const b = editor.getShapePageBounds(shape);
    return b ? [{ shape, x: b.x, y: b.y, maxX: b.maxX, maxY: b.maxY }] : [];
  });
}
function foldNeighbours(editor: Editor, all: readonly Neighbour[], ask: TLShape, at: { x: number; y: number }, answers: readonly TLShape[]) {
  const own = new Set<string>([ask.id, ...answers.map((a) => a.id), ...editor.getShapeAncestors(ask).map((a) => a.id)]);
  return all.flatMap((n) => {
    // Only what could stand in the line's row (foldWidth never draws it wider than 560).
    if (n.x <= at.x || n.x >= at.x + 560 || n.y >= at.y + FOLD_LINE_H || n.maxY <= at.y || own.has(n.shape.id)) return [];
    if (!editor.isShapeHidden(n.shape)) return [n];
    return n.shape.meta.ask && isFoldedNow(editor, n.shape) ? [{ ...n, maxY: n.y + FOLD_LINE_H }] : [];
  });
}
type Outline = { id: string; x: number; y: number; w: number; h: number };
type Group = { x: number; y: number; w: number; h: number; count: number };
/** Page-space layer: each ask's state under it, and an outline around what the agent was given. */
export function AskLayer() {
  const editor = useEditor();
  // A touch over the board never becomes a click: its buttons recognise a tap themselves (item 209).
  const taps = useRef<TapStore>({ current: null, last: null });
  const listeners = useValue("ask listeners", () => agentListeners.get(), []);
  const hosted = useValue("ask link mode", () => agentLink.get().mode === "hosted", []);
  const recent = useValue("ask recent agent", () => chatAgentActivity(agentActivity.get()), []);
  const asks = useValue(
    "asks on page",
    () => {
      const selected = new Set<string>(editor.getSelectedShapeIds());
      // Counting what was kept back reads each ask's whole context, so only on a page that has a left-out object.
      const anyLeftOut = editor.getCurrentPageShapes().some((s) => isLeftOut(s.meta));
      // Likewise pins: an ask gives what is pinned now, so its outline and label follow the pins.
      const anyPinned = editor.getCurrentPageShapes().some((s) => isPinned(s.meta));
      // What a folded line must stop short of: collected on the first folded thread, once per page.
      let neighbours: Neighbour[] | undefined;
      let visibleW: number | undefined;
      // Each folded thread's line on the page, measured once: drawn there, and outlined there in
      // place of its folded-away cards when another ask was given them (item 208).
      const lines = new Map<string, { x: number; y: number; w: number; h: number } | undefined>();
      const lineOf = (ask: TLShape) => {
        if (!lines.has(ask.id)) {
          const b = editor.getShapePageBounds(ask);
          const answers = editor.getCurrentPageShapes().filter((r) => r.meta.replyTo === ask.id);
          // Never wider than the visible board, so on a phone it ends inside the window (item 267).
          lines.set(ask.id, b && isFoldedNow(editor, ask) ? { x: b.x, y: b.y, w: foldFit(foldWidth(b, answers.flatMap((r) => editor.getShapePageBounds(r) ?? []), foldNeighbours(editor, (neighbours ??= pageBoxes(editor)), ask, b, answers)), (visibleW ??= visibleBoardWidth(editor)), b.w), h: FOLD_LINE_H } : undefined);
        }
        return lines.get(ask.id);
      };
      /** An object as the person sees it: its own box, or its thread's folded line when folded away. */
      const seen = (id: string) => {
        const shape = editor.getShape(id as TLShapeId), box = shape && editor.getShapePageBounds(shape);
        if (!shape || !box) return [];
        const ask = foldVisibility(shape, editor) === "hidden" ? threadAsk(editor, shape) : undefined;
        const line = ask && lineOf(ask);
        return [{ id, box: { x: box.x, y: box.y, w: box.w, h: box.h }, line: line && { id: ask.id, box: line } }];
      };
      // What the person's cards point at (a reply, a comment, Ask beside it): a question back
      // with one is answered, so the turn is no longer theirs (item 303).
      let replied: Set<string> | undefined;
      const repliedTo = () =>
        (replied ??= new Set(
          editor.getCurrentPageShapes().flatMap((o) => (writtenByPerson(o) ? [o.meta.targetId, ...(Array.isArray(o.meta.targetIds) ? o.meta.targetIds : [])].filter((t): t is string => typeof t === "string") : [])),
        ));
      return editor.getCurrentPageShapes().flatMap((s) => {
        // Most objects are not asks: skip them before parsing or measuring.
        if (!s.meta.ask) return [];
        const ask = askOf(s), b = editor.getShapePageBounds(s);
        if (!ask || !b) return [];
        const answers = editor.getCurrentPageShapes().filter((r) => r.meta.replyTo === s.id);
        // A finished thread folded away is one line where its question was: nothing else is drawn.
        // Not finished while the person left something open on it (item 220).
        const finished = threadFinished(s.meta, answers.map((r) => r.meta), threadBlocked(editor, s));
        if (isFoldedNow(editor, s))
          return [{ id: s.id, ask, tight: false, lines: undefined as number | undefined, full: undefined as ReturnType<typeof statusSpot> | undefined, question: textOf(s), answers: 0, x: b.x, y: b.y, w: lineOf(s)?.w ?? b.w, given: "", held: false, outlines: [] as Outline[], group: undefined as Group | undefined, finished, fold: foldLine(linesOf(s), answers.map((r) => ({ text: linesOf(r), meta: r.meta })), !threadFinished(s.meta, answers.map((r) => r.meta)), attachmentsOf(editor, s).comments), unfolded: false, gone: false, askedBack: false }];
        const focused = selected.has(s.id) || answers.some((r) => selected.has(r.id)) || ask.state === "working";
        const view = focused || anyLeftOut || anyPinned ? describeAsk(editor, s) : undefined;
        const pinnedIds = view?.pinned?.map((p) => p.id) ?? [];
        const outlines: Outline[] = focused ? outlinesShown([...ask.contextIds, ...pinnedIds].flatMap(seen)) : [];
        // While the ask is in view of the person (selected or being answered), the group its card
        // sits in is drawn as one soft outline: the agent is given it, so the person sees it.
        const groupIds = focused ? (view?.cluster ?? []).map((m) => m.id) : [];
        // A member folded away is where the person sees it: on its thread's folded line (item 208).
        const groupBoxes = groupIds.length ? outlinesShown([s.id, ...groupIds].flatMap(seen)) : [];
        const group = groupBoxes.length
          ? (() => {
              const x = Math.min(...groupBoxes.map((g) => g.x)), y = Math.min(...groupBoxes.map((g) => g.y));
              return { x, y, w: Math.max(...groupBoxes.map((g) => g.x + g.w)) - x, h: Math.max(...groupBoxes.map((g) => g.y + g.h)) - y, count: groupIds.length + (view?.clusterMore ?? 0) };
            })()
          : undefined;
        // What the person kept back from this ask, as an agent reading it now would be given it.
        const kept = anyLeftOut && view ? leftOutLabel(view.leftOut ?? 0) : "";
        const pins = anyPinned && view ? pinnedLabel(pinnedIds.length + (view.pinnedMore ?? 0)) : "";
        const groupSaid = group ? `${group.count} more in its group` : "";
        const base = [givenLabel(editor, ask.contextIds.filter((id) => id !== s.id)), groupSaid].filter(Boolean).join(" + ");
        // Something written close under the question (the next question, say) leaves the state
        // line no room for a second line: it keeps to one, and never runs over that card.
        // Its own answers too while it is asked again: an earlier answer still sits under it (item 252).
        const near = editor.getCurrentPageShapes().filter((o) => o.id !== s.id && o.type !== "arrow" && o.type !== "frame" && (o.meta.replyTo !== s.id || (ownAnswersInWay(ask.state) && !editor.isShapeHidden(o)))).flatMap((o) => editor.getShapePageBounds(o) ?? []);
        const tight = statusRoom(b, near, statusWidth(b.w)) < STATUS_ROOM;
        // Item 284: what sits under the question, its own answers included, bounds how many lines
        // the state line keeps; the answers leave room for two, and a longer line is cut, not drawn over them.
        const own = editor.getCurrentPageShapes().filter((o) => o.meta.replyTo === s.id && o.type !== "arrow" && !editor.isShapeHidden(o)).flatMap((o) => editor.getShapePageBounds(o) ?? []);
        const lines = statusLinesFit(statusRoom(b, [...near, ...own], statusWidth(b.w)));
        // A line that is never cut short goes beside the question rather than over that card, when
        // that is on screen (only then is the view read, so panning does not recompute every ask).
        const full = fullLineSpot(b, near, statusWidth(b.w), statusView(editor.getViewportPageBounds(), editor.getZoomLevel()));
        return [{ id: s.id, ask, tight, lines, full, question: textOf(s), answers: optionsInLatestRound(answers.map((r) => ({ answeredAt: typeof r.meta.answeredAt === "number" ? r.meta.answeredAt : undefined, at: typeof r.meta.createdAt === "number" ? r.meta.createdAt : undefined }))), x: b.x, y: b.maxY, w: b.w, given: givenWith(base, pins, kept), held: heldByGuess(answers, (id) => { const p = editor.getShape(id as TLShapeId); return p && { type: p.type, status: "status" in p.props ? p.props.status : undefined, meta: p.meta }; }), outlines, group, finished, fold: undefined as ReturnType<typeof foldLine> | undefined, unfolded: foldChoice(s.meta) === "open" && answers.length > 0, gone: ask.state === "answered" && answers.length === 0, askedBack: ask.state === "answered" && answers.some((r) => isQuestionBack(r.meta)) && Boolean(askedBack(answers, repliedTo())) }];
      });
    },
    [editor],
  );
  // Each change of an ask's state is said once in a polite live region; the state lines tick
  // every second, so they are not live themselves. Asks already there when this page opened
  // (or when the person changes page) are the baseline, not news.
  const pageId = useValue("ask page", () => editor.getCurrentPageId(), [editor]);
  // A thread that folds while the person was looking at it (they picked an option and moved on,
  // so nothing is selected) is brought into view when its line folded to where the question was,
  // out of sight: on a phone the view had followed the stacked options down (item 259). A thread
  // folding elsewhere, or while the person has something else selected, never moves the view;
  // a selection that folded with the thread (a comment of theirs on it) is not something else.
  const folds = useRef<{ page: string; ids: Set<string> } | null>(null);
  useEffect(() => {
    const ids = new Set(asks.filter((a) => a.fold).map((a) => a.id));
    const before = folds.current;
    folds.current = { page: pageId, ids };
    if (!before || before.page !== pageId) return;
    const selected = editor.getSelectedShapeIds() as string[];
    for (const a of asks) {
      if (!a.fold || before.ids.has(a.id)) continue;
      const shape = editor.getShape(a.id as TLShapeId);
      const attached = shape ? attachmentsOf(editor, shape).ids : new Set<string>();
      const memberIds = landingMemberIds(a.id, editor.getCurrentPageShapes(), attached);
      // Something else selected: the person is elsewhere. What they had selected folding with the
      // thread (their comment, resolved) is still being on it (item 304).
      if (!foldedWithSelection(selected, memberIds)) continue;
      const members = memberIds
        .flatMap((id) => editor.getShapePageBounds(id as TLShapeId) ?? [])
        .map((b) => ({ x: b.x, y: b.y, w: b.w, h: b.h }));
      const shift = foldLandingShift({ x: a.x, y: a.y, w: a.w, h: FOLD_LINE_H }, members, visibleBoard(editor));
      if (!shift) continue;
      const camera = editor.getCamera();
      editor.setCamera({ ...camera, y: camera.y + shift }, { animation: { duration: 160 } });
      return;
    }
  }, [asks, pageId, editor]);
  const heard = useRef<{ page: string; states: Map<string, string> } | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const active = asks.some((a) => a.ask.state === "waiting" || a.ask.state === "working");
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  useEffect(() => {
    // An agent that goes quiet past the timeout is news too (its line then offers Retry).
    const at = Math.max(now, Date.now());
    const states = new Map(asks.map((a) => [a.id, announceState(a.ask, at, a.gone)]));
    if (!heard.current || heard.current.page !== pageId) {
      heard.current = { page: pageId, states };
      return;
    }
    const said = asks.flatMap((a) => askAnnouncement(heard.current!.states.get(a.id), { ...a.ask, state: states.get(a.id) ?? a.ask.state, question: a.question, held: a.held }, a.answers) ?? []);
    heard.current.states = states;
    // The same words twice in a row still have to change the region to be said.
    if (said.length) setAnnouncement((previous) => liveText(previous, said.join(" ")));
  }, [asks, pageId, now]);
  return (
    <div className="scratch-layer ask-layer">
      {createPortal(
        <div className="visually-hidden" role="status" aria-live="polite" data-ask-announcer>
          {announcement}
        </div>,
        document.body,
      )}
      {asks.map((a) => {
        if (a.fold)
          return (
            <button
              key={a.id}
              type="button"
              className={`fold-line${a.fold.undecided ? " fold-line--undecided" : ""}`}
              data-fold-line={a.id}
              data-fold-undecided={a.fold.undecided ? "" : undefined}
              aria-expanded={false}
              title="Unfold this thread"
              style={{ transform: `translate(${a.x}px, ${a.y}px)`, width: a.w }}
              {...tapHandlers(taps.current, () => toggleFold(editor, a.id))}
            >
              <span className="fold-q">{a.fold.question}</span>
              <span className="fold-a">{a.fold.undecided ? `· ${a.fold.undecided}` : a.fold.answer ? `✓ ${a.fold.answer}` : "✓ settled"}</span>
              {a.fold.more > 0 && <span className="fold-more" aria-label={`${a.fold.more} more folded`}>+{a.fold.more}</span>}
              {(a.fold.comments ?? 0) > 0 && <span className="fold-more fold-comments" aria-label={`${a.fold.comments} ${a.fold.comments === 1 ? "comment" : "comments"} folded`}>· {a.fold.comments} {a.fold.comments === 1 ? "comment" : "comments"}</span>}
            </button>
          );
        const line = askStatusLine(a.ask, { listeners: hosted ? listeners : (listeners ?? []), hosted, now: Math.max(now, Date.now()), given: a.given, recent, held: a.held, gone: a.gone, askedBack: a.askedBack });
        // A line that says what to do next (failed, unheard, no agent for this account) is never cut short.
        const whole = "whole" in line && line.whole === true;
        const tight = a.tight && !whole;
        const clamp = !tight && !whole && a.lines !== undefined ? a.lines : undefined;
        const cut = tight || clamp !== undefined;
        const beside = whole && a.full?.side === "beside";
        // On a phone, with no room beside, a whole line goes above the question: its bottom at the spot (item 265).
        const above = whole && a.full?.side === "above";
        const spot = (beside || above) && a.full ? { x: a.full.x, y: a.full.y - 6 } : { x: a.x, y: a.y };
        return (
          <div key={a.id}>
            {a.group && (
              <div className="ask-group" data-ask-group={a.id} style={{ transform: `translate(${a.group.x - 18}px, ${a.group.y - 18}px)`, width: a.group.w + 36, height: a.group.h + 36 }} />
            )}
            {a.outlines.map((o) => (
              <div key={o.id} className="ask-given" style={{ transform: `translate(${o.x - 6}px, ${o.y - 6}px)`, width: o.w + 12, height: o.h + 12 }} />
            ))}
            <div className={`ask-status ${line.tone}${tight ? " ask-status--tight" : ""}`} data-ask-state={a.ask.state} data-ask-tone={line.tone} data-ask-side={beside ? "beside" : above ? "above" : "under"} style={{ transform: `translate(${spot.x}px, ${spot.y + 6}px)${above ? " translateY(-100%)" : ""}`, maxWidth: statusWidth(a.w) }}>
              {(line.tone === "working" || line.tone === "waiting") && <span className="ask-pulse" />}
              <span className={`ask-status-text${clamp !== undefined ? " ask-status-text--clamp" : ""}`} style={clamp !== undefined ? { WebkitLineClamp: clamp } : undefined} title={cut ? `${line.text}${line.tone !== "done" && line.tone !== "failed" && line.tone !== "nobody" && a.given ? ` · with ${a.given}` : ""}` : undefined}>
                {line.tone === "working" || line.tone === "done" ? "✦ " : ""}
                {line.text}
                {line.tone !== "done" && line.tone !== "failed" && line.tone !== "nobody" && a.given ? ` · with ${a.given}` : ""}
              </span>
              {line.retry && (
                <button {...tapHandlers(taps.current, () => resendAsk(editor, a.id))}>
                  {line.tone === "nobody" ? "Send again" : "Retry"}
                </button>
              )}
              {/* A thread the person unfolded can be folded again, finished or not, so unfolding never
                  takes one of the four open places for good. */}
              {(a.finished || a.unfolded) && (
                <button
                  className="fold-button"
                  data-fold={a.id}
                  aria-expanded={true}
                  title="Fold this thread to one line"
                  {...tapHandlers(taps.current, () => toggleFold(editor, a.id))}
                >
                  Fold
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

type Box = { x: number; y: number; maxX: number; maxY: number };

/** Send a card to the agent as it stands, and bring the room for its answer into view. */
function sendCard(editor: Editor, hostId: string, otherIds: string[], keepInView: (box: Box) => void) {
  const id = askDirect(editor, hostId, otherIds);
  sendAsk(editor, id);
  const box = editor.getShapePageBounds(id as TLShapeId);
  if (box) keepInView({ x: box.x, y: box.y, maxX: box.maxX + 60, maxY: box.maxY + 240 });
}

/**
 * Ask, with no box in between. A card the person wrote is sent as it is. For anything else
 * (an agent's answer, imported material) a pink card opens beside it to write the question on.
 */
export function askSelection(editor: Editor, onNotice: (text: string) => void, keepInView: (box: Box) => void) {
  try {
    const editing = editor.getEditingShapeId();
    if (editing) {
      editor.complete();
      editor.setCurrentTool("select");
      editor.select(editing);
    }
    const shapes = editor.getSelectedShapes().filter((s) => s.type !== "arrow");
    if (!shapes.length) return onNotice("Write a thought first. A question is sent as soon as you finish writing it.");
    const host = shapes.find((s) => writtenByPerson(s) && textOf(s) && !sourceOf(s));
    if (host) {
      sendCard(editor, host.id, shapes.map((s) => s.id), keepInView);
      editor.selectNone();
    } else {
      const id = createAsk(editor, { targetIds: shapes.map((s) => s.id), view: visibleBoard(editor) });
      editor.setCurrentTool("select");
      editor.select(id);
      const box = editor.getShapePageBounds(id);
      if (box) keepInView(box);
      startEditingShapeWithRichText(editor, id, { selectAll: true });
    }
    editor.focus();
  } catch (error) {
    onNotice(error instanceof Error ? error.message : "Could not ask");
  }
}

/** Writing is asking: when the person finishes a card that is a question, it goes to the agent. */
export function AutoAsk({ keepInView }: { keepInView: (box: Box) => void }) {
  const editor = useEditor();
  const editing = useValue("editing shape", () => editor.getEditingShapeId(), [editor]);
  const last = useRef<TLShapeId | null>(null);
  useEffect(() => {
    const done = last.current;
    last.current = editing;
    if (!done || done === editing) return;
    const shape = editor.getShape(done);
    if (!shape) return;
    if (shape.meta.askWhenWritten === true && !askOf(shape) && !textOf(shape)) {
      // Its arrows to what it was about go with it: an empty question leaves nothing behind.
      const arrows = editor.getBindingsInvolvingShape(shape.id).map((b) => b.fromId).filter((id) => id !== shape.id);
      editor.run(() => editor.deleteShapes([shape.id, ...arrows]), { history: "ignore" });
      return;
    }
    // The person finished writing: a card of theirs across a frame's edge would be cut off. A
    // question being sent is lifted by the ask itself, after it has noted the frame as context.
    if (shouldSend(shape)) sendCard(editor, shape.id, [], keepInView);
    else if (writtenByPerson(shape)) unclipFromFrame(editor, shape.id);
  }, [editing, editor, keepInView]);
  return null;
}

/**
 * The next step, shown at the moment it is possible: a small bar on the selection with
 * Ask, Pick, Cross out and Comment. Ask sends what is written; there is no question box.
 */
// Shapes the bar may sit over without hiding anyone's words: lines, strokes and the frames that hold things.
const BAR_SEE_THROUGH = new Set(["arrow", "frame", "draw", "line", "highlight", "group"]);
// Small grey labels (a caption, an import's "3 records from paste" line): covering one for a moment
// costs less than taking the room under the selection, where its suggestions go.
const BAR_OVER_LABELS = new Set(["caption", "sourceNote"]);

/** What the selection bar should not cover, in screen pixels: the board's other objects in view and the asks' state lines (item 273). */
function barObstacles(editor: Editor) {
  const selected = new Set<string>(editor.getSelectedShapeIds());
  const view = editor.getViewportPageBounds();
  const obstacles: { x: number; y: number; maxX: number; maxY: number }[] = [];
  for (const s of editor.getCurrentPageShapes()) {
    if (selected.has(s.id) || BAR_SEE_THROUGH.has(s.type) || editor.isShapeHidden(s)) continue;
    if (BAR_OVER_LABELS.has(String((s.props as { tone?: unknown }).tone))) continue;
    const b = editor.getShapePageBounds(s);
    if (!b || b.maxX < view.x || b.x > view.maxX || b.maxY < view.y || b.y > view.maxY) continue;
    const a = editor.pageToScreen({ x: b.x, y: b.y }), z = editor.pageToScreen({ x: b.maxX, y: b.maxY });
    obstacles.push({ x: a.x, y: a.y, maxX: z.x, maxY: z.y });
  }
  for (const el of document.querySelectorAll(".ask-status")) {
    const r = el.getBoundingClientRect();
    if (r.width && r.height) obstacles.push({ x: r.left, y: r.top, maxX: r.right, maxY: r.bottom });
  }
  return { obstacles, viewHeight: window.innerHeight, controls: windowControlBoxes() };
}

export function SelectionBar({ asking, setAsking, onComment, onNotice, keepInView }: {
  asking: boolean;
  setAsking: (open: boolean) => void;
  onComment: () => void;
  onNotice: (text: string) => void;
  keepInView: (box: { x: number; y: number; maxX: number; maxY: number }) => void;
}) {
  const editor = useEditor();
  const state = useValue(
    "selection bar",
    () => {
      const shapes = editor.getSelectedShapes().filter((s) => s.type !== "arrow");
      const box = editor.getSelectionRotatedPageBounds();
      if (!shapes.length || !box || !editor.isInAny("select.idle", "select.editing_shape")) return null;
      const from = editor.pageToScreen({ x: box.x, y: box.y }), to = editor.pageToScreen({ x: box.maxX, y: box.maxY });
      const only = shapes.length === 1 ? shapes[0] : undefined;
      return {
        // A failed or unheard ask: the first button sends it again.
        retry: selectedRetry(editor, Math.max(askClock.get(), Date.now()))?.label ?? "",
        // A selected ask still in progress: the clock ticks so going quiet shows on the bar.
        pending: Boolean(only && ["waiting", "working"].includes(askOf(only)?.state ?? "")),
        ids: shapes.map((s) => s.id).join(","),
        x: Math.round(from.x),
        y: Math.round(from.y),
        bottom: Math.round(to.y),
        right: Math.round(to.x),
        editing: Boolean(editor.getEditingShapeId()),
        picked: shapes.every((s) => s.meta.mark === "picked"),
        rejected: shapes.every((s) => s.meta.mark === "rejected"),
        settled: shapes.every((s) => s.meta.settled === true),
        leftOut: shapes.every((s) => isLeftOut(s.meta)),
        pinned: shapes.every((s) => isPinned(s.meta)),
        text: only ? textOf(only) : "",
        blank: shapes.every((s) => "richText" in s.props && !textOf(s)),
        question: Boolean(only && writtenByPerson(only) && (isQuestion(textOf(only)) || only.meta.askWhenWritten === true)),
        // The agent's question back to the person: the first button replies (item 303).
        back: Boolean(only && !writtenByPerson(only) && isQuestionBack(only.meta)),
        mine: shapes.some((s) => writtenByPerson(s) && textOf(s) && !sourceOf(s)),
        asked: shapes.some((s) => writtenByPerson(s) && Boolean(askOf(s))),
        // One agent answer: the person can ask to be checked on it (explain it, then compare).
        check: Boolean(checkable(editor)),
        // On their own question before the answer came, Check me is a guess first (item 197).
        guess: Boolean(checkable(editor)?.predict),
        // One record that cites sections of an imported document: they can be brought beside it.
        cites: (() => {
          const records = selectedRecords(editor);
          return records.length === 1 ? citedBy(editor, records[0]).found : [];
        })().join(" "),
        // Exactly two records of one import: they can be put side by side to compare.
        pair: (() => {
          const records = selectedRecords(editor);
          return records.length === 2 && sourceOf(records[0])?.importId === sourceOf(records[1])?.importId;
        })(),
      };
    },
    [editor],
  );
  // The bar's real width (it depends on its labels and font), measured after each render, so
  // placing it never assumes a size it does not have.
  const bar = useRef<HTMLElement | null>(null);
  const setBar = (el: HTMLElement | null) => {
    bar.current = el;
  };
  const [measured, setMeasured] = useState(0);
  const [measuredHeight, setMeasuredHeight] = useState(0);
  const [viewWidth, setViewWidth] = useState(() => window.innerWidth);
  useLayoutEffect(() => {
    const w = bar.current?.offsetWidth ?? 0;
    if (w && w !== measured) setMeasured(w);
    const h = bar.current?.offsetHeight ?? 0;
    if (h && h !== measuredHeight) setMeasuredHeight(h);
  });
  useEffect(() => {
    const onResize = () => setViewWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  const pending = Boolean(state?.pending);
  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(() => askClock.set(Date.now()), 5000);
    return () => clearInterval(timer);
  }, [pending]);
  // There is no question box any more: "asking" means send what is selected now.
  useEffect(() => {
    if (!asking) return;
    setAsking(false);
    askSelection(editor, onNotice, keepInView);
  }, [asking, setAsking, editor, onNotice, keepInView]);
  if (!state) return null;

  // The Ask box asks for 430 px; the bar is as wide as its buttons. Both narrow to the window.
  // The Ask box keeps its usual place; the bar is lifted by its real height when its buttons wrap.
  const placed = placeBar(state, measured || 380, viewWidth, state.editing ? undefined : measuredHeight || undefined, { ...barObstacles(editor), dock: !state.editing });
  const { left, width } = placed;
  // A selection taller than the screen (two records far apart) keeps the bar on screen
  // instead of pushing it out of reach.
  const top = Math.max(52, Math.min(placed.top, window.innerHeight - 64));
  // Keys keep working after a click: the board takes the keyboard back.
  const judge = (mark: "picked" | "rejected") => {
    toggleMark(editor, editor.getSelectedShapes(), mark);
    editor.focus();
  };
  const bringSources = () => {
    const [record] = selectedRecords(editor);
    const result = record ? bringCited(editor, record) : { ok: false as const, reason: "Select one record." };
    if (!result.ok) onNotice(result.reason);
    else if (result.missing.length) onNotice(`Not on this page: ${result.missing.join(", ")}`);
    editor.focus();
  };
  const compare = () => {
    const [a, b] = selectedRecords(editor);
    const result = a && b ? sideBySide(editor, a, b) : { ok: false as const, reason: "Select two records to see them side by side." };
    if (!result.ok) onNotice(result.reason);
    editor.focus();
  };
  const askAboutWriting = () => askSelection(editor, onNotice, keepInView);
  if (state.editing) {
    // An empty card says nothing, unless it was started by Ask: then it says it will be asked (item 296).
    if (state.blank && !state.question) return null;
    // On a touch screen the hint is the way to ask: no keyboard shortcut can be pressed.
    if (TOUCH && !state.blank)
      return (
        <button
          ref={setBar}
          className="selection-bar hint tappable"
          style={{ left, top, maxWidth: viewWidth - 2 * BAR_MARGIN }}
          onPointerDown={(e) => {
            // Act on the press, before the text editor loses focus and the bar changes under the finger.
            e.preventDefault();
            e.stopPropagation();
            askAboutWriting();
          }}
          // A screen reader or switch activates a button with a click and no pointer press.
          onClick={askAboutWriting}
        >
          ✦ {state.question ? "Ask now" : "Ask this"}
        </button>
      );
    return (
      <div ref={setBar} className="selection-bar hint" style={{ left, top, maxWidth: viewWidth - 2 * BAR_MARGIN }}>
        {state.question && TOUCH ? (
          // Nothing names a key on a touch screen (a blank card started by Ask; item 296).
          <>✦ Goes to your agent when you finish · tap away</>
        ) : state.question ? (
          <>✦ Goes to your agent when you finish · <kbd>Esc</kbd> or click away</>
        ) : (
          <>End with <kbd>?</kbd> and it is asked when you finish · <kbd>{keys("⌘↵")}</kbd> asks now</>
        )}
      </div>
    );
  }
  return (
    <div ref={setBar} className="selection-bar" style={{ left, top, maxWidth: viewWidth - 2 * BAR_MARGIN }} role="toolbar" aria-label="What next">
      {state.retry ? (
        <button
          className="primary"
          onClick={() => {
            const retry = selectedRetry(editor);
            if (retry) resendAsk(editor, retry.id);
            editor.focus();
          }}
          title={keys(`${state.retry}: send this ask to your agent again (⌘↵)`)}
        >
          ↻ {state.retry} <Kbd>{keys("⌘↵")}</Kbd>
        </button>
      ) : (
        <button
          className="primary"
          onClick={() => askSelection(editor, onNotice, keepInView)}
          title={keys(state.mine ? "Send what you wrote to your agent (⌘↵)" : state.back ? "Reply: write your answer to its question beside it; it is sent when you finish (⌘↵)" : "Write a question beside this for your agent (⌘↵)")}
        >
          ✦ {state.mine ? (state.asked ? "Ask again" : "Ask") : state.back ? "Reply" : "Ask about this"} <Kbd>{keys("⌘↵")}</Kbd>
        </button>
      )}
      {/* A question back is not an option to pick or an answer to check yourself on (item 303). */}
      {!state.back && (
        <button className={state.picked ? "on" : ""} onClick={() => judge("picked")} title="Pick: this one (P)">
          Pick <Kbd>P</Kbd>
        </button>
      )}
      <button className={state.rejected ? "on" : ""} onClick={() => judge("rejected")} title="Cross out: not this (X)">
        Cross out <Kbd>X</Kbd>
      </button>
      <button className={state.settled ? "on" : ""} onClick={() => { toggleSettled(editor, editor.getSelectedShapes()); editor.focus(); }} title={state.settled ? "Reopen: not settled after all (S)" : "Settle: done for now (S)"}>
        {state.settled ? "Settled ✓" : "Settle"} <Kbd>S</Kbd>
      </button>
      <button onClick={onComment} title="Comment on it (C)">
        Comment <Kbd>C</Kbd>
      </button>
      {state.check && !state.back && (
        <button onClick={() => startCheck(editor, onNotice, keepInView)} title={state.guess ? "Check me: guess the answer first, then compare when it comes (E; one undo)" : "Check me: put the answer away, explain it from memory, then compare (E; one undo)"}>
          Check me <Kbd>E</Kbd>
        </button>
      )}
      {prototypeEnabled("context") && (
        <button
          className={state.leftOut ? "on" : ""}
          onClick={() => {
            toggleLeftOut(editor, editor.getSelectedShapes());
            editor.focus();
          }}
          title={state.leftOut ? "Bring back: asks about things nearby may give this to the agent again (L)" : "Leave out: asks about things nearby will not give this to the agent (L)"}
        >
          {state.leftOut ? "Bring back" : "Leave out"} <Kbd>L</Kbd>
        </button>
      )}
      {prototypeEnabled("context") && (
        <button
          className={state.pinned ? "on" : ""}
          onClick={() => {
            togglePinned(editor, editor.getSelectedShapes());
            editor.focus();
          }}
          title={state.pinned ? "Unpin: asks give this only when it is selected or nearby (I)" : "Pin: every ask on this page gives this to the agent, selected or not (I)"}
        >
          {state.pinned ? "Unpin" : "Pin"} <Kbd>I</Kbd>
        </button>
      )}
      {state.cites && (
        <button onClick={bringSources} title={`Bring the sections this record cites (${state.cites.split(" ").join(", ")}) beside it, linked by arrows (one undo)`}>
          Show {state.cites.split(" ").join(", ")}
        </button>
      )}
      {state.pair && (
        <button onClick={compare} title="Put these two records next to each other, the same columns lined up (one undo)">
          Side by side
        </button>
      )}
    </div>
  );
}
