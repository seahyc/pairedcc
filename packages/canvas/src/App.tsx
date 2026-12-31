import React, { useState, useRef, useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import {
  Tldraw,
  useEditor,
  useValue,
  DefaultDashStyle,
  DefaultColorStyle,
  DefaultFillStyle,
  DefaultFontStyle,
  serializeTldrawJson,
  parseTldrawJsonFile,
  startEditingShapeWithRichText,
  type Editor,
  type TLShape,
  type TLShapeId,
  Box,
  type TLComponents,
} from "tldraw";
import { deleteAnswersOverrides, deleteWithAnswers } from "./delete-answers";
import {
  MousePointer2,
  Hand,
  Frame,
  Square,
  Circle,
  Pencil,
  Type,
  StickyNote,
  ArrowUpRight,
  ImagePlus,
  ChevronDown,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Undo2,
  Redo2,
  Minus,
  Maximize,
  Download,
  Upload,
  SlidersHorizontal,
  Copy,
  Trash2,
  LockKeyhole,
  UnlockKeyhole,
  Check,
  Braces,
  X,
  Bird,
  MessageSquarePlus,
  MessagesSquare,
  Keyboard,
  Ellipsis,
  Menu,
  LayoutGrid,
  Sparkles,
  Layers,
  FilePlus2,
  FileInput,
  Map as MapIcon,
  History,
  FolderOpen,
} from "lucide-react";
import {
  createObject,
  createBridge,
  patchObject,
  shapeName,
  revision,
  type CanvasBridge,
} from "./operations";
import { agentLink, agentListeners, connectAgentAccess } from "./agent-client";
import { convergeForPerson, createComment, createFor, HUMAN_CARD_W } from "./agent-operations";
import { visibleBoard } from "./comment-spot";
import { pasteFit, pasteShift, pasteSpot, pasteTextWidth } from "./paste-spot";
import { panToShow } from "./duplicate-spot";
import { createBlockers } from "./create-spot";
import { WRITE_OFFSET, foldLineBoxes, shownBoxes, writeAnchor, writeBlockers, writeSpot } from "./write-spot";
import { editCaret, type EditOpenedBy } from "./edit-caret";
import { prototypeEnabled, canvasReturnTo } from "./prototype-flags";
import { toggleLeftOut, togglePinned } from "./leave-out";
import { followConnectors } from "./connector-follow";
import { pushOnGrow } from "./grow-push";
import { FeedbackPanel, SaveState, AgentChip } from "./feedback-panel";
import { textEditStamps } from "./feedback";
import { boardHistory, boardSync, startBoardSync } from "./board-sync-browser";
import { HistoryDialog, SavedBoardsDialog } from "./history-dialog";
import { bringContentIntoView, fitInView, showOpenedBoard, showReadable } from "./reframe";
import { panelToClose } from "./narrow-panels";
import { calmSeed, seed } from "./seed";
import { CALM_PAGE_ID, chosenPageName, isFirstBoardHint } from "./calm-ids";
import { keepAgentProgress } from "./own-undo";
import { checkable, startCheck } from "./learning/check-ui";
import { AskLayer, AutoAsk, SelectionBar, resendAsk, selectedRetry } from "./ask-ui";
import { SuggestLayer } from "./suggest-ui";
import { BoardImageShapeUtil } from "./image-shape";
import { boardImageStore, moveLocalImagesIntoBoard } from "./image-assets";
import { elsewhereNotice, elsewhereShow, markOf, noticeDelay } from "./ask-rules";
import { askOf } from "./asks";
import { landedAnswers, landingBox, replyLandings } from "./ask-rules";
import { CardShapeUtil, CardShapeTool } from "./card-shape";
import { DataTableShapeUtil } from "./table-shape";
import { ImportLayer, chooseImportFile } from "./import-ui";
import { PromptShapeUtil, createLearningPrototypePage, learningPrototypeEnabled, learningVisibility } from "./learning/prompt-shape";
import { ChartShapeUtil, DataLayer, DatasetShapeUtil, createDataPrototypePage, dataPrototypeEnabled } from "./data/shapes";
import {
  PaperBackground,
  ScratchbookLayer,
  MarksCounter,
  toggleMark,
  authorOf,
  humanStyle,
  openFeedbackCount,
  HUMAN,
} from "./scratchbook";
import { richTextPlain } from "./operations";
import { onlyDerivedChange } from "./revision";
import { canvasOptions } from "./canvas-options";
import { layerTree } from "./layer-tree";
import { followPause, followers } from "./follow";
import { toggleSettled } from "./settled";
import { CoverLayer, RecallLine } from "./learning/recall-ui";
import { BoardOverview } from "./overview-ui";
import { foldVisibility, foldedForAgent, hiddenFromAgents, threadAsk, makeRoomWhileOn } from "./fold";
import { endFocus, focusAtom, focusRect, focusable, keepWritingInFocus, startFocus } from "./focus";
import { firstTabStop, keepThreadsTogether, keyboardAnchor, keyboardCardSpot, KEY_CARD_BELOW, selectionAnnouncement, startsCardByTyping, stopAnnouncement, typedWhileOpening } from "./keyboard-nav";
import { useDialogFocus, useMenuKeys } from "./focus-keys";
import { localMcpConfig } from "./mcp-config";
import "tldraw/tldraw.css";
import "./style.css";

declare global {
  interface Window {
    paired?: CanvasBridge;
    /** Development builds only: the editor, for `pnpm eval:canvas` fixtures and timing. */
    __pairedEditor?: Editor;
  }
}
// What a thinker needs is on the strip; everything else is one click away under More.
const mainTools = [
  { id: "select", name: "Select", key: "V", icon: MousePointer2 },
  { id: "card", name: "Write", key: "N", icon: StickyNote },
  { id: "draw", name: "Pen", key: "D", icon: Pencil },
  { id: "arrow", name: "Arrow", key: "A", icon: ArrowUpRight },
];
const moreTools = [
  { id: "hand", name: "Pan", key: "H", icon: Hand },
  { id: "frame", name: "Frame", key: "F", icon: Frame },
  { id: "geo", name: "Rectangle", key: "R", icon: Square },
  // O is the overview of the board (P3); the Ellipse is a click away here.
  { id: "ellipse", name: "Ellipse", key: "", icon: Circle },
  { id: "text", name: "Plain text", key: "T", icon: Type },
];
const tools = [...mainTools, ...moreTools];
const palette = [
  { id: "black", hex: "#242528" },
  { id: "grey", hex: "#9ba1a8" },
  { id: "blue", hex: "#3b5be4" },
  { id: "light-blue", hex: "#a8caee" },
  { id: "yellow", hex: "#f4d65a" },
  { id: "orange", hex: "#f7a45c" },
  { id: "green", hex: "#528e63" },
  { id: "violet", hex: "#9d77d6" },
  { id: "red", hex: "#e66f74" },
] satisfies { id: string; hex: string }[];
function IconButton({
  label,
  children,
  onClick,
  active = false,
  disabled = false,
}: {
  label: string;
  children: React.ReactNode;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={`icon-button ${active ? "active" : ""}`}
      aria-label={label}
      title={label}
      onClick={onClick}
      aria-pressed={active}
      disabled={disabled}
    >
      {children}
    </button>
  );
}
function ShapeIcon({ shape }: { shape: TLShape }) {
  if (shape.type === "frame") return <Frame size={14} />;
  if (shape.type === "text") return <Type size={14} />;
  if (shape.type === "note" || shape.type === "card") return <StickyNote size={14} />;
  if (shape.type === "image") return <ImagePlus size={14} />;
  if (shape.type === "arrow") return <ArrowUpRight size={14} />;
  if (shape.type === "draw") return <Pencil size={14} />;
  return <Square size={14} />;
}
function Numeric({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="number-field">
      <span>{label}</span>
      <input
        aria-label={label}
        type="number"
        value={Math.round(value * 100) / 100}
        onChange={(e) => {
          const n = e.currentTarget.valueAsNumber;
          if (Number.isFinite(n)) onChange(n);
        }}
      />
    </label>
  );
}
/** A copyable code block. */
function CopyBlock({ text, onCopied }: { text: string; onCopied: (notice: string) => void }) {
  return (
    <div className="copy-block">
      <pre>{text}</pre>
      <button
        className="copy-button"
        onClick={() =>
          void navigator.clipboard
            .writeText(text)
            .then(() => onCopied("Copied"))
            .catch(() => onCopied("Select the text and copy it"))
        }
      >
        Copy
      </button>
    </div>
  );
}

/** Agent setup on paired.cc: one sentence for the agent, or one command per client. */
function HostedAgentAccess({ onCopied }: { onCopied: (notice: string) => void }) {
  const link = useValue("agent link", () => agentLink.get(), []);
  const listeners = useValue("agent listeners", () => agentListeners.get(), []);
  const origin = location.origin;
  if (link.mode !== "hosted") return null;
  if (link.state === "signed-out")
    return (
      <>
        <p>
          Claude Code, Codex, Cursor or any MCP agent can read this board and work on it with you.
          Sign in first, so your agent connects to your canvas and nobody else's.
        </p>
        <button
          className="wide-button dark"
          onClick={() => (location.href = `/docs/login?returnTo=${encodeURIComponent(canvasReturnTo())}`)}
        >
          Sign in to connect an agent
        </button>
      </>
    );
  return (
    <>
      <p className="agent-status">
        <span className={`status-dot ${link.state}`} />
        {link.state === "connected" ? `This tab is ready for your agent${link.email ? ` (${link.email})` : ""}.` : "Connecting this tab…"}
      </p>
      {listeners !== null && (
        <p className="agent-status">
          <span className={`status-dot ${listeners.length ? "connected" : "connecting"}`} />
          {listeners.length ? `${listeners.join(", ")} is listening and answers your asks.` : "The resident agent is offline, so asks wait until it is back or you connect your own."}
        </p>
      )}
      <p>Paste this into your agent:</p>
      <CopyBlock text={`Read ${origin}/agent-setup.md and connect me to Paired.`} onCopied={onCopied} />
      <p>Or add it yourself:</p>
      <p className="inspector-help">Claude Code</p>
      <CopyBlock text={`claude mcp add --transport http paired ${origin}/mcp`} onCopied={onCopied} />
      <p className="inspector-help">Codex</p>
      <CopyBlock text={`codex mcp add paired --url ${origin}/mcp && codex mcp login paired`} onCopied={onCopied} />
      <p className="inspector-help">Cursor, Claude.ai, ChatGPT and other clients: add a remote MCP server at</p>
      <CopyBlock text={`${origin}/mcp`} onCopied={onCopied} />
      <p className="inspector-help">
        Your agent opens a sign-in page the first time. Keep this tab open while it works: the board itself is still saved in this browser.
      </p>
    </>
  );
}

const shortcutGroups: { title: string; rows: [string, string][] }[] = [
  {
    title: "Think",
    rows: [
      ["Write a thought", "N, then click or Enter; or double-click the board"],
      ["Ask: write a question and finish, or send any card; also resends a failed ask", keys("end with ?, or ⌘ ↵")],
      ["Comment on the selection, or pin one at the pointer", "C"],
      ["Pick the selection (again to undo)", "P"],
      ["Cross out the selection (again to undo)", "X"],
      ["Check me on an agent's answer: explain it from memory, then compare", "E"],
      ["Settle it: done for now (again to reopen)", "S"],
      ["See the whole board: its groups, open and settled; press one to go there", "O"],
      ["Focus on the selected frame or thread: the rest dims until Esc", "F"],
      ...(prototypeEnabled("context")
        ? [
            ["Leave the selection out of asks (again to bring it back)", "L"] as [string, string],
            ["Pin the selection into every ask on this page (again to unpin)", "I"] as [string, string],
          ]
        : []),
      ["Open or close the feedback queue", "Shift C"],
      ["Bring in a table or document as cards", keys("⌘ V, or drop a file")],
      ["Next / previous imported record", "J / K"],
      ["Go to an answer that landed on another page, while its notice is up", "G"],
      ["Finish typing", "Esc"],
    ],
  },
  { title: "Tools", rows: tools.map((t) => [t.name, t.key || "under More"] as [string, string]) },
  {
    title: "Move around",
    rows: [
      ["Next / previous thing on the board", "Tab / Shift Tab"],
      ["To the menu and tools", "Esc, then Shift Tab"],
      ["Pan", "Space + drag, or scroll"],
      ["Zoom", keys("Pinch, or ⌘ scroll")],
      ["Fit everything", "Shift 1"],
      ["Fit selection", "Shift 2"],
    ],
  },
  {
    title: "Edit",
    rows: [
      ["Undo / redo", keys("⌘ Z / ⇧ ⌘ Z")],
      ["Duplicate", keys("⌘ D")],
      ["Select all", keys("⌘ A")],
      ["Delete", keys("⌫")],
      ["Edit text", "Double-click or Enter"],
      ["Deselect, back to Move", "Esc"],
      ["This list", "?"],
    ],
  },
];

/**
 * The board's Tab order: page-level objects in reading order. Connectors are not stops (they
 * join thoughts and have no next step of their own), nor is anything hidden, such as a result
 * still behind a learning prompt.
 */
function tabStops(editor: Editor) {
  const stops = editor.getCurrentPageShapesInReadingOrder().flatMap((s) => {
    // A folded thread is still a stop, at its question: landing on it opens the thread while the
    // person is on it, so the keyboard reaches what the folded line shows.
    const folded = Boolean(s.meta.ask) && editor.isShapeHidden(s) && !hiddenFromAgents(editor, s);
    const b = s.type === "arrow" || (editor.isShapeHidden(s) && !folded) ? undefined : editor.getShapePageBounds(s.id);
    return b ? [{ id: s.id as string, replyTo: typeof s.meta.replyTo === "string" ? s.meta.replyTo : undefined, box: { x: b.x, y: b.y, w: b.w, h: b.h } }] : [];
  });
  return keepThreadsTogether(stops, (askId) => {
    const ask = editor.getShape(askId as TLShapeId);
    return Boolean(ask && foldedForAgent(editor, ask));
  });
}

/**
 * Says the selection to a screen reader, politely and unseen: who made it, its text, its state
 * and its place in the Tab order. The canvas runs with tldraw's UI hidden, which also drops
 * tldraw's own announcer.
 */
function StopAnnouncer() {
  const editor = useEditor();
  // What is said depends on the selection and the selected object's words, mark and ask, not
  // on where it is: dragging it must not walk a big board's reading order on every step.
  const key = useValue(
    "selection announcement key",
    () => {
      if (editor.getEditingShapeId()) return "editing";
      const ids = editor.getSelectedShapeIds();
      const shape = ids.length === 1 ? editor.getShape(ids[0]) : undefined;
      if (!shape) return ids.join(",");
      // While a drag is under way the place in the order is not said; it is worked out again
      // when the drag ends, and whenever objects are added or removed (an answer lands).
      const dragging = editor.isIn("select.translating");
      const count = editor.getCurrentPageShapeIds().size;
      return JSON.stringify([shape.id, "richText" in shape.props ? shape.props.richText : null, shape.meta.mark, shape.meta.ask, shape.meta.name, editor.isShapeHidden(shape), dragging, dragging ? 0 : count]);
    },
    [editor],
  );
  const said = useMemo(
    () => {
      if (editor.getEditingShapeId()) return "";
      const ids = editor.getSelectedShapeIds();
      if (ids.length !== 1) return selectionAnnouncement(ids);
      const shape = editor.getShape(ids[0]);
      // Nothing hidden is read out, such as a result still behind a learning prompt.
      if (!shape || editor.isShapeHidden(shape)) return "";
      const author = authorOf(shape);
      const ask = askOf(shape);
      const text = "richText" in shape.props ? richTextPlain(shape.props.richText) : "";
      const repliesTo = typeof shape.meta.replyTo === "string" ? editor.getShape(shape.meta.replyTo as TLShapeId) : undefined;
      const answer = shape.meta.role === "annotation" && Boolean(askOf(repliesTo));
      const kind = ask ? "ask" : answer ? "answer" : shape.meta.role === "annotation" ? "comment" : shape.type === "card" ? "card" : "other";
      const type = shape.type[0].toUpperCase() + shape.type.slice(1);
      const name = shapeName(shape);
      const order = tabStops(editor);
      const index = order.findIndex((o) => o.id === shape.id) + 1;
      return stopAnnouncement({
        kind,
        author,
        human: author === HUMAN,
        text,
        name: name === type ? type : `${type}: ${name}`,
        question: answer && shape.meta.name === "Question",
        mark: markOf(shape.meta),
        ask: ask ? { state: ask.state, agent: ask.agent } : undefined,
        ...(index ? { index, total: order.length } : {}),
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [editor, key],
  );
  return createPortal(
    <div role="status" aria-live="polite" data-stop-announcer style={{ position: "absolute", width: 1, height: 1, margin: -1, padding: 0, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap", border: 0 }}>
      {said}
    </div>,
    document.body,
  );
}

/** A dialog's section that takes focus, keeps Tab inside, closes on Escape and gives focus back. */
function FocusSection({ onClose, children, ...rest }: { onClose: () => void } & React.HTMLAttributes<HTMLElement>) {
  const focus = useDialogFocus<HTMLElement>(onClose);
  return (
    <section {...rest} {...focus}>
      {children}
    </section>
  );
}

function ShortcutHelp({ onClose }: { onClose: () => void }) {
  const focus = useDialogFocus<HTMLElement>(onClose);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section {...focus} className="agent-dialog shortcut-dialog" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" onClick={(e) => e.stopPropagation()}>
        <div className="dialog-heading">
          <Keyboard size={18} />
          <h2>Keyboard shortcuts</h2>
          <IconButton label="Close shortcuts" onClick={onClose}>
            <X size={17} />
          </IconButton>
        </div>
        <p>
          Pink handwriting is you, lavender with ✦ is your agent. Write a question and it is asked when you finish; any other card is asked with {keys("⌘↵")}. Everything you ask, comment on, pick or cross out goes into one queue your agent reads.
        </p>
        <div className="shortcut-grid">
          {shortcutGroups.map((group) => (
            <div key={group.title}>
              <h3>{group.title}</h3>
              <dl className="shortcuts">
                {group.rows.map(([name, keys]) => (
                  <div key={name}>
                    <dt>{name}</dt>
                    <dd>{keys}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

/**
 * The layers panel's object list. Its own component, mounted only while the panel is open:
 * it follows every shape on the page, and in the shell that cost a row per object, and a
 * re-render of the whole shell, on every change even with the panel hidden.
 */
function LayerList({ pageId, collapsed, setCollapsed }: { pageId: string; collapsed: Set<string>; setCollapsed: React.Dispatch<React.SetStateAction<Set<string>>> }) {
  const editor = useEditor();
  const shapes = useValue("layers", () => editor.getCurrentPageShapesSorted(), [editor]);
  const selectedIds = useValue("layer selection", () => new Set<string>(editor.getSelectedShapeIds()), [editor]);
  const tree = useMemo(() => layerTree(shapes), [shapes]);
  // A result hidden behind a learning prompt must not leak through its layer name.
  function layerName(s: TLShape) {
    return editor.isShapeHidden(s) ? "Hidden until you answer" : shapeName(s);
  }
  function layerRows(parentId: string, depth = 0): React.ReactNode {
    return tree
      .childrenOf(parentId)
      .map((s) => {
        const children = tree.hasChildren(s.id),
          isCollapsed = collapsed.has(s.id);
        return (
          <React.Fragment key={s.id}>
            <div
              className={`layer ${selectedIds.has(s.id) ? "selected" : ""}`}
              style={{ paddingLeft: 12 + depth * 16 }}
            >
              {children ? (
                <button
                  className="disclosure"
                  aria-label={`${isCollapsed ? "Expand" : "Collapse"} ${layerName(s)}`}
                  onClick={() =>
                    setCollapsed((prev) => {
                      const n = new Set(prev);
                      if (n.has(s.id)) n.delete(s.id);
                      else n.add(s.id);
                      return n;
                    })
                  }
                >
                  {isCollapsed ? (
                    <ChevronRight size={12} />
                  ) : (
                    <ChevronDown size={12} />
                  )}
                </button>
              ) : (
                <span className="disclosure-space" />
              )}
              <button
                className="layer-target"
                onClick={(e) => {
                  editor.setCurrentTool("select");
                  if (e.shiftKey)
                    editor.select(
                      ...new Set([...editor.getSelectedShapeIds(), s.id]),
                    );
                  else editor.select(s.id);
                  editor.focus();
                }}
                onDoubleClick={() => fitInView(editor, "selection")}
                aria-label={`Select ${layerName(s)}`}
                disabled={editor.isShapeHidden(s)}
              >
                <ShapeIcon shape={s} />
                <span>{layerName(s)}</span>
                {s.isLocked && <LockKeyhole size={11} />}
              </button>
            </div>
            {!isCollapsed && layerRows(s.id, depth + 1)}
          </React.Fragment>
        );
      });
  }
  return (
    <>
      <div className="section-heading border-top">
        <span>Objects</span>
        <span>{shapes.length}</span>
      </div>
      <div className="layer-list">
        {layerRows(pageId)}
        {shapes.length === 0 && (
          <p className="empty-layers">
            Your first thought starts here.
            <br />
            Choose a tool and draw.
          </p>
        )}
      </div>
    </>
  );
}

function Shell() {
  const editor = useEditor();
  const [panel, setPanel] = useState<"properties" | "feedback" | null>(null);
  const rightTab = panel ?? "properties";
  const setRightTab = setPanel;
  const [menuOpen, setMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null),
    moreButton = useRef<HTMLButtonElement>(null);
  const mainMenu = useMenuKeys<HTMLDivElement>(menuOpen, () => setMenuOpen(false), menuButton),
    moreMenu = useMenuKeys<HTMLDivElement>(moreOpen, () => setMoreOpen(false), moreButton);
  const [asking, setAsking] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [boardsOpen, setBoardsOpen] = useState(false);
  const sync = useValue("board sync", () => boardSync.get(), []);
  // Versions are kept only for boards saved to an account (or the local dev server).
  const historyWhere = sync.state === "local" ? null : "account" in sync && sync.account === "local" ? "the local server" : "your account";
  // "Saved boards" appears only when the account holds more than one board.
  const [savedBoards, setSavedBoards] = useState(0);
  useEffect(() => {
    if (!menuOpen || !historyWhere) return;
    let live = true;
    boardHistory.boards().then((list) => live && setSavedBoards(list?.length ?? 0), () => live && setSavedBoards(0));
    return () => {
      live = false;
    };
  }, [menuOpen, historyWhere]);
  const openCount = useValue("open feedback", () => openFeedbackCount(editor), [editor]);
  const link = useValue("agent link", () => agentLink.get(), []);
  const listeners = useValue("agent listeners", () => agentListeners.get(), []);
  const editingId = useValue("editing", () => editor.getEditingShapeId(), [editor]);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  // The object last selected: a card written from the keyboard goes under it.
  const lastSelected = useRef<TLShapeId | null>(null);
  const selected = useValue("selection", () => editor.getSelectedShapes(), [
    editor,
  ]);
  const currentTool = useValue("tool", () => editor.getCurrentToolId(), [
    editor,
  ]);
  useEffect(() => {
    const last = [...selected].reverse().find((s) => s.type !== "arrow");
    if (last) lastSelected.current = last.id;
  }, [selected]);
  const zoom = useValue("zoom", () => editor.getZoomLevel(), [editor]);
  const pages = useValue("pages", () => editor.getPages(), [editor]);
  const page = useValue("page", () => editor.getCurrentPage(), [editor]);
  const undo = useValue("can undo", () => editor.getCanUndo(), [editor]),
    redo = useValue("can redo", () => editor.getCanRedo(), [editor]);
  const [leftOpen, setLeftOpen] = useState(false),
    [agentOpen, setAgentOpen] = useState(false),
    [notice, setNoticeShown] = useState(""),
    // Bumped each time a notice is shown, so the same words shown again get their full time.
    [noticeAt, setNoticeAt] = useState(0),
    // The ask a notice is about when it was answered (or failed) on another page: Show goes there.
    [noticeShow, setNoticeShow] = useState<string | null>(null),
    [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  // A panel shown over the board on a narrow screen closes with Escape, like a sheet (item 216).
  useEffect(() => {
    const esc = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || editor.getEditingShapeId()) return;
      const which = panelToClose(window.innerWidth, { right: panel !== null, left: leftOpen });
      if (!which) return;
      event.preventDefault();
      if (which === "right") setPanel(null);
      else setLeftOpen(false);
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [editor, panel, leftOpen]);
  const setNoticeText = (text: string) => {
    setNoticeShown(text);
    setNoticeAt((n) => n + 1);
  };
  // Any other notice is about something else, so it drops the Show from the one before.
  const setNotice = (text: string) => {
    setNoticeText(text);
    setNoticeShow(null);
  };
  const importRef = useRef<HTMLInputElement>(null),
    imageRef = useRef<HTMLInputElement>(null);
  const shape = selected.length === 1 ? selected[0] : undefined;
  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.closest("input,textarea,select,[contenteditable=true],[role=dialog]")
      )
        return;
      if (event.altKey) return;
      const key = event.key.toLowerCase(),
        mod = event.metaKey || event.ctrlKey;
      if (mod) {
        if (key === "z") {
          // The canvas's own shortcut has usually undone already; a second undo here would take two steps.
          if (!event.defaultPrevented) event.shiftKey ? editor.redo() : editor.undo();
          event.preventDefault();
        } else if (key === "a") {
          event.preventDefault();
          editor.selectAll();
        }
        return;
      }
      if (event.shiftKey && key === "1") {
        event.preventDefault();
        fitInView(editor, "page");
        return;
      }
      if (event.shiftKey && key === "2") {
        event.preventDefault();
        fitInView(editor, "selection");
        return;
      }
      if (key === "delete" || key === "backspace") {
        event.preventDefault();
        editor.markHistoryStoppingPoint("delete");
        deleteWithAnswers(editor, editor.getSelectedShapeIds());
        return;
      }
      if (key === "escape") {
        setHelpOpen(false);
        setMenuOpen(false);
        setMoreOpen(false);
        setAsking(false);
        editor.cancel();
        editor.setCurrentTool("select");
        editor.selectNone();
        return;
      }
      const tool = tools.find((t) => t.key.toLowerCase() === key);
      if (tool && !event.shiftKey) {
        event.preventDefault();
        chooseTool(tool.id);
      }
    }
    // P and X judge the selection. Capture first so tldraw's own X (pen) shortcut doesn't fire.
    function judge(event: KeyboardEvent) {
      const target = event.target;
      // Keys meant for the board do nothing behind an open dialog; ? still closes the shortcuts.
      const dialog = target instanceof HTMLElement ? target.closest("[role=dialog]") : null;
      if (dialog) {
        if (event.key === "?" && dialog.getAttribute("aria-label") === "Keyboard shortcuts") {
          event.preventDefault();
          event.stopImmediatePropagation();
          setHelpOpen(false);
        }
        return;
      }
      const typingOnBoard = target instanceof HTMLElement && Boolean(target.closest(".tl-container [contenteditable=true]"));
      // A card started by typing (item 247) is still opening: keep the keys typed meanwhile for it,
      // and hand them over in order once its text editor exists.
      // Its text can take keys before its editor is ready, so they are kept here until then.
      const open = opening.current;
      if (open && editor.getEditingShapeId() === open.id) {
        const ready = editor.getRichTextEditor();
        if (ready && typingOnBoard && !open.pending) opening.current = null;
        else {
          const next = typedWhileOpening(open.pending, event);
          if (next !== undefined) {
            event.preventDefault();
            event.stopImmediatePropagation();
            open.pending = next;
            flushOpening();
            return;
          }
          flushOpening();
        }
      }
      const asksNow = (event.metaKey || event.ctrlKey) && event.key === "Enter" && typingOnBoard;
      if (
        !asksNow &&
        target instanceof HTMLElement &&
        target.closest("input,textarea,select,[contenteditable=true]")
      )
        return;
      const key = event.key.toLowerCase();
      // ⌘↵ asks about what is selected, or about the card being written.
      if ((event.metaKey || event.ctrlKey) && key === "enter") {
        event.preventDefault();
        event.stopImmediatePropagation();
        // The canvas starts editing a selected card when Enter is released; this Enter is ours.
        swallowEnterUp = true;
        if (!event.repeat) askAboutSelection();
        return;
      }
      // ⌘D copies the selection beside it (item 218). Taken here, before the canvas's own
      // shortcut, which also duplicated: one press made two copies, the second over the first.
      if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && key === "d") {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat) duplicateBeside(editor);
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (editor.getEditingShapeId()) return;
      // Without a pointer: N then Enter writes a card in view; Tab with nothing selected
      // lands on the board. Once something is selected the canvas's own Tab moves on.
      // Enter from the board itself or from the armed Write button; any other control keeps its own Enter.
      const boardItself = target === document.body || (target instanceof HTMLElement && /\btl-(container|canvas)\b/.test(target.className));
      const onBoard = !(target instanceof HTMLElement) || boardItself || target.matches(".tool-button.active");
      if (event.key === "Enter" && onBoard && editor.getCurrentToolId() === "card" && !event.shiftKey) {
        event.preventDefault();
        event.stopImmediatePropagation();
        swallowEnterUp = true;
        keepKeysFor(writeFromKeyboard());
        return;
      }
      // N then typing: the first letter starts the card where N then Enter would, and is its
      // first letter (item 247). Without this each letter fired its shortcut (H the hand, C a comment).
      if (onBoard && startsCardByTyping(event, editor.getCurrentToolId())) {
        event.preventDefault();
        event.stopImmediatePropagation();
        keepKeysFor(writeFromKeyboard(false), event.key);
        return;
      }
      // Tab only from the board itself: a flag or button on it keeps the browser's own Tab.
      if (event.key === "Tab" && boardItself && editor.getCurrentToolId() === "select") {
        // Ours either way: the next object, or out to the controls (the browser alone would
        // find nothing before the board, which holds them).
        if (!tabOnBoard(event.shiftKey)) leaveBoard(event.shiftKey);
        event.preventDefault();
        event.stopImmediatePropagation();
        // The canvas moves the selection when Tab is released; this Tab is ours.
        swallowTabUp = true;
        return;
      }
      // ? shows the shortcuts, C comments, Shift+C opens the feedback queue.
      if (event.key === "?" || (key === "c" && !event.repeat)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (event.key === "?") setHelpOpen((open) => !open);
        else if (event.shiftKey) setPanel((tab) => (tab === "feedback" ? null : "feedback"));
        else addComment();
        return;
      }
      if (event.shiftKey) return;
      // O shows the whole board: its groups with what is open and settled in each.
      if (key === "o") {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat) setOverviewOpen((open) => !open);
        return;
      }
      // G goes to an ask answered on another page, while the notice about it is up.
      if (key === "g" && showing.current) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat) showRef.current();
        return;
      }
      // L leaves the selection out of asks (the context prototype). Capture first so tldraw's own L (line) doesn't fire.
      if (key === "l" && prototypeEnabled("context")) {
        const chosen = editor.getSelectedShapes();
        if (!chosen.length) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat) toggleLeftOut(editor, chosen);
        return;
      }
      // F focuses on a selected frame or thread (everything else dims until Esc). Only then:
      // otherwise F stays the Frame tool.
      if (key === "f" && focusable(editor)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat) startFocus(editor);
        return;
      }
      // E checks the person on a selected agent answer. Only then: otherwise E stays tldraw's.
      if (key === "e" && checkable(editor)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat) startCheck(editor, setNotice, keepInView);
        return;
      }
      // I pins the selection into every ask on its page (the context prototype).
      if (key === "i" && prototypeEnabled("context")) {
        const chosen = editor.getSelectedShapes();
        if (!chosen.length) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat) togglePinned(editor, chosen);
        return;
      }
      if (key !== "p" && key !== "x" && key !== "s") return;
      const picked = editor.getSelectedShapes();
      if (!picked.length) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      // S settles (or reopens) what is selected; P and X judge it.
      if (key === "s") toggleSettled(editor, picked);
      else toggleMark(editor, picked, key === "p" ? "picked" : "rejected");
    }
    let swallowEnterUp = false, swallowTabUp = false;
    const enterUp = (event: KeyboardEvent) => {
      if (event.key === "Tab" && swallowTabUp) {
        swallowTabUp = false;
        event.stopImmediatePropagation();
        return;
      }
      if (event.key !== "Enter" || !swallowEnterUp) return;
      swallowEnterUp = false;
      event.stopImmediatePropagation();
    };
    window.addEventListener("keyup", enterUp, { capture: true });
    const track = (event: PointerEvent) => {
      pointer.current = { x: event.clientX, y: event.clientY };
    };
    window.addEventListener("pointermove", track, { capture: true });
    window.addEventListener("pointerdown", track, { capture: true });
    window.addEventListener("keydown", judge, { capture: true });
    window.addEventListener("keydown", keydown);
    return () => {
      window.removeEventListener("pointermove", track, { capture: true });
      window.removeEventListener("pointerdown", track, { capture: true });
      window.removeEventListener("keydown", judge, { capture: true });
      window.removeEventListener("keyup", enterUp, { capture: true });
      window.removeEventListener("keydown", keydown);
    };
  }, [editor]);
  // A comment left empty is dropped when the human stops typing in it.
  const lastEditing = useRef<string | null>(null);
  useEffect(() => {
    const previous = lastEditing.current;
    lastEditing.current = editingId;
    if (!previous || previous === editingId) return;
    const left = editor.getShape(previous as never);
    if (!left || left.meta.role !== "annotation" || authorOf(left) !== HUMAN) return;
    if ("richText" in left.props && richTextPlain(left.props.richText).trim()) return;
    const arrows = editor.getCurrentPageShapes().filter((a) => a.type === "arrow" && a.meta.fromId === left.id);
    editor.deleteShapes([left.id, ...arrows.map((a) => a.id)]);
  }, [editor, editingId]);
  // A note dropped with a single click starts in typing mode, like one drawn by dragging.
  const lastTool = useRef(currentTool);
  useEffect(() => {
    const previous = lastTool.current;
    lastTool.current = currentTool;
    if (previous !== "card" || currentTool !== "select") return;
    const fresh = editor.getOnlySelectedShape();
    if (!fresh || fresh.type !== "card" || editor.getEditingShapeId()) return;
    if ("richText" in fresh.props && richTextPlain(fresh.props.richText).trim()) return;
    startEditingShapeWithRichText(editor, fresh.id, { selectAll: true });
  }, [editor, currentTool]);
  /** Pan just enough that a page-space box clears the chrome and the window edges. */
  function keepInView(box: { x: number; y: number; maxX: number; maxY: number }, opts: { animate?: boolean } = {}) {
    const from = editor.pageToScreen({ x: box.x, y: box.y }), to = editor.pageToScreen({ x: box.maxX, y: box.maxY });
    const left = document.querySelector(".editor-chrome.left-closed") ? 80 : 310;
    const right = window.innerWidth - (document.querySelector(".editor-chrome.right-closed") ? 24 : 260), top = 104, bottom = window.innerHeight - 90;
    const dx = to.x > right ? Math.max(right - to.x, left - from.x) : from.x < left ? left - from.x : 0;
    const dy = to.y > bottom ? Math.max(bottom - to.y, top - from.y) : from.y < top ? top - from.y : 0;
    const camera = editor.getCamera();
    if (dx || dy) editor.setCamera({ x: camera.x + dx / camera.z, y: camera.y + dy / camera.z, z: camera.z }, opts.animate === false ? {} : { animation: { duration: 160 } });
  }
  /** The part of the board the person can see, in page space, clear of the chrome. */
  function visiblePage() {
    return visibleBoard(editor);
  }
  /**
   * A card or comment just opened for writing whose text editor has not yet taken the keyboard,
   * and what was typed for it meanwhile (items 247 and 248). Its text can take keys before its
   * editor is ready, and the editor then moves the caret, so keys typed at once were lost or
   * landed out of order; they are kept here and go in, in order, once the editor exists.
   */
  const opening = useRef<{ id: TLShapeId; pending: string } | null>(null);
  /** Puts what was typed into the opening card and gives it the keyboard, once its editor exists. */
  function flushOpening() {
    const open = opening.current;
    const text = editor.getRichTextEditor();
    if (!open || !text) return;
    const typed = open.pending;
    open.pending = "";
    if (typed) text.chain().focus("end").insertContent(typed).run();
    else text.commands.focus("end");
    if (text.view.hasFocus()) opening.current = null;
  }
  /** Keeps the keys typed for `id` while it opens; `first` is a key already typed for it. */
  function keepKeysFor(id: TLShapeId, first = "") {
    const mine = { id, pending: first };
    opening.current = mine;
    const started = Date.now();
    const tick = () => {
      if (opening.current !== mine) return;
      if (editor.getEditingShapeId() !== id || Date.now() - started > 3000) {
        opening.current = null;
        return;
      }
      // The editor's own opening selects all of an empty text and focuses it; once that is done
      // with nothing kept, there is nothing more to do.
      flushOpening();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  /** N then Enter: a pink card in view, clear of everything, under what was last selected. */
  function writeFromKeyboard(selectAll = true, meta: Record<string, boolean> = {}) {
    const view = visiblePage();
    const boxOf = (id: TLShapeId) => {
      const b = editor.getShapePageBounds(id);
      return b ? { x: b.x, y: b.y, w: b.w, h: b.h } : undefined;
    };
    // What a fold hid is neither in the way nor followed; its folded line is both (item 268).
    const lines = foldLineBoxes(editor);
    const shown = editor.getCurrentPageShapes().filter((s) => s.type !== "arrow" && !s.parentId.startsWith("shape:"));
    const others = shownBoxes(shown.flatMap((s) => { const box = boxOf(s.id); return box ? [{ box, hidden: editor.isShapeHidden(s) }] : []; }), [...lines.values()]);
    const last = lastSelected.current ? editor.getShape(lastSelected.current) : undefined;
    const lastBox = last && boxOf(last.id);
    const lastAsk = last && editor.isShapeHidden(last) ? threadAsk(editor, last) : undefined;
    const near = writeAnchor(last && lastBox ? { box: lastBox, hidden: editor.isShapeHidden(last), line: lastAsk ? lines.get(lastAsk.id) : undefined } : undefined);
    // Room under the card for a second line of words and the ask's state line, which go under it in a
    // window too narrow for the line to go beside (item 212).
    const spot = keyboardCardSpot(view, others, { w: 300, h: 72 }, keyboardAnchor(near, view), KEY_CARD_BELOW);
    const id = createShapeId();
    editor.markHistoryStoppingPoint("write a thought");
    // Narrowed to fit a narrow window (item 212); the card grows taller to fit its words.
    editor.createShape({ id, type: "card", x: spot.x, y: spot.y, props: { tone: "human", ...(spot.w ? { w: spot.w } : {}) }, meta });
    editor.setCurrentTool("select");
    editor.select(id);
    // With no clear room in view, the spot is just outside it: bring it in (item 212), at once, so
    // the card is already in view when writing starts. Animated, the pan was still under way when
    // the write-in-view effect (item 202) measured the card, and that effect's own pan, which
    // leaves the tool strip out, replaced it: on a phone the card ended under the strip (item 239).
    const made = editor.getShapePageBounds(id);
    if (made) keepInView(made, { animate: false });
    startEditingShapeWithRichText(editor, id, { selectAll });
    return id;
  }
  /**
   * Tab on the board: with nothing selected, select the first thing on screen; otherwise move
   * to the next object in reading order, brought clear of the chrome. The board does not trap
   * the keyboard: Shift+Tab with nothing selected, and Tab past either end, return false so
   * the browser moves on to the menu, agent chip and tools.
   */
  function tabOnBoard(backwards: boolean) {
    const ordered = tabStops(editor);
    const selectedIds = editor.getSelectedShapeIds() as string[];
    const at = ordered.findIndex((o) => o.id === selectedIds[selectedIds.length - 1]);
    let id: string | undefined;
    if (!selectedIds.length) {
      if (backwards) return false;
      id = firstTabStop(ordered, visiblePage());
    } else if (at >= 0) {
      id = ordered[at + (backwards ? -1 : 1)]?.id;
      if (!id) {
        editor.selectNone();
        return false;
      }
    } else {
      // Inside a frame or group: the canvas's own order among its siblings, past connectors
      // and anything hidden (the same rule as the page's own stops).
      for (let tries = 0; tries < 200; tries++) {
        editor.selectAdjacentShape(backwards ? "prev" : "next");
        const landed = editor.getOnlySelectedShape();
        if (!landed || (landed.type !== "arrow" && !editor.isShapeHidden(landed))) break;
      }
      id = editor.getOnlySelectedShapeId() ?? undefined;
    }
    if (!id) return false;
    editor.select(id as TLShapeId);
    const box = editor.getShapePageBounds(id as TLShapeId);
    if (box) keepInView(box);
    editor.focus();
    return true;
  }
  /** Out of the board by keyboard: the first control (Tab) or the last (Shift+Tab). */
  function leaveBoard(backwards: boolean) {
    const controls = [...document.querySelectorAll<HTMLElement>("button, a[href], input, select, textarea, [tabindex]:not([tabindex='-1'])")].filter(
      (el) => !el.closest(".tl-shape, .tl-html-layer, [contenteditable=true], [class^='tl-watermark']") && !(el as HTMLButtonElement).disabled && el.getClientRects().length > 0,
    );
    (backwards ? controls[controls.length - 1] : controls[0])?.focus();
  }
  /** Ask: finish typing if a card is being written, then open the question box on the selection. */
  function askAboutSelection() {
    const editing = editor.getEditingShapeId();
    if (editing) {
      editor.complete();
      editor.setCurrentTool("select");
      editor.select(editing);
    }
    // Nothing to ask about: the card is the question, so start one where N would (item 296).
    // The person pressed Ask, so what they write goes when they finish, with or without "?"
    // (as a card opened to ask about something else does); left empty it goes away.
    // Keys typed while it opens are kept.
    if (!editor.getSelectedShapes().some((s) => s.type !== "arrow")) {
      keepKeysFor(writeFromKeyboard(true, { askWhenWritten: true }));
      return;
    }
    // A failed or unheard ask is sent again rather than asked about.
    const retry = editing ? undefined : selectedRetry(editor);
    if (retry) {
      resendAsk(editor, retry.id);
      return;
    }
    setAsking(true);
  }
  /** C: comment on the selection, or pin a comment where the pointer is, and start typing. */
  function addComment() {
    try {
      const targets = editor.getSelectedShapes().filter((s) => s.type !== "arrow");
      let id: string;
      if (targets.length) id = createComment(editor, { targetIds: targets.map((s) => s.id), view: visiblePage() });
      else {
        const at = pointer.current;
        const overCanvas = at && !document.elementFromPoint(at.x, at.y)?.closest("aside,header,nav,.bottom-left,.zoom-controls,.modal-backdrop");
        const point = at && overCanvas ? editor.screenToPage(at) : editor.getViewportPageBounds().center;
        // Clear of what is near the pointer, as a double-click writes (item 236).
        const spot = writeSpot(point, { w: HUMAN_CARD_W, h: 72 }, writeBlockers(editor, point), { x: 12, y: 12 });
        id = createComment(editor, spot);
      }
      editor.setCurrentTool("select");
      editor.select(id as never);
      // Keep the new comment clear of the side panels and the edges of the window.
      const box = editor.getShapePageBounds(id as never);
      if (box) keepInView(box);
      startEditingShapeWithRichText(editor, id as never, { selectAll: true });
      keepKeysFor(id as TLShapeId);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not add a comment");
    }
  }
  const shapeColor =
    shape && "color" in shape.props ? shape.props.color : undefined;
  const bounds = shape ? editor.getShapePageBounds(shape) : undefined;
  // An ask answered (or failed) on a page the person has left: say so where they are now.
  useEffect(
    () =>
      editor.store.listen(
        ({ changes }) => {
          for (const [before, after] of Object.values(changes.updated)) {
            if (after.typeName !== "shape") continue;
            const shape = after as TLShape, pageId = editor.getAncestorPageId(shape);
            const said = elsewhereNotice(askOf(before as TLShape), askOf(shape), {
              onScreen: pageId === editor.getCurrentPageId(),
              question: "richText" in shape.props ? richTextPlain(shape.props.richText).trim() : "",
              pageName: (pageId && editor.getPage(pageId)?.name) || "another page",
            });
            if (said) {
              setNoticeText(said);
              setNoticeShow(shape.id);
            }
          }
        },
        { scope: "document" },
      ),
    [editor],
  );
  // The pointer over the notice, or focus in it, holds it up (timing adjustable).
  const [noticeHeld, setNoticeHeld] = useState(false);
  useEffect(() => {
    if (!notice) return;
    const delay = noticeDelay(Boolean(noticeShow), noticeHeld);
    if (delay === null) return;
    const t = setTimeout(() => setNotice(""), delay);
    return () => clearTimeout(t);
  }, [notice, noticeAt, noticeShow, noticeHeld]);
  useEffect(() => {
    if (!notice) setNoticeHeld(false);
  }, [notice]);
  /** Show: open the ask's page, select its answer (or the failed ask) and bring it into view. */
  function showElsewhere(askId: string) {
    setNotice("");
    const ask = editor.getShape(askId as TLShapeId), pageId = ask && editor.getAncestorPageId(ask);
    if (!ask || !pageId) {
      setNotice("That ask is no longer on the board");
      return;
    }
    editor.setCurrentPage(pageId);
    const onPage = [...editor.getPageShapeIds(pageId)].flatMap((id) => editor.getShape(id) ?? []);
    const ids = elsewhereShow(askOf(ask)?.state ?? "", ask.id, onPage.map((s) => ({ id: s.id, replyTo: s.meta.replyTo, hidden: editor.isShapeHidden(s) })));
    editor.setCurrentTool("select");
    editor.select(...(ids as TLShapeId[]));
    // Centre the ask and what answered it together, so the answer is seen with its question;
    // zoom out only when they do not fit the window at this zoom.
    const box = Box.Common([ask.id, ...ids].flatMap((id) => editor.getShapePageBounds(id as TLShapeId) ?? []));
    const view = editor.getViewportPageBounds();
    if (box.w > view.w * 0.8 || box.h > view.h * 0.7) editor.zoomToBounds(box, { inset: 80, animation: { duration: 180 } });
    else editor.centerOnPoint(box.center, { animation: { duration: 180 } });
    editor.focus();
  }
  const showRef = useRef<() => void>(() => {});
  showRef.current = () => noticeShow && showElsewhere(noticeShow);
  const showing = useRef(false);
  showing.current = Boolean(notice && noticeShow);
  function chooseTool(id: string) {
    // Scratchbook defaults: the human writes in pink ink and handwriting.
    const scratch = id === "draw" || id === "note" || id === "arrow";
    editor.setStyleForNextShapes(
      DefaultColorStyle,
      id === "note" ? humanStyle.note : scratch ? humanStyle.ink : "black",
    );
    editor.setStyleForNextShapes(
      DefaultFontStyle,
      id === "note" ? humanStyle.font : "sans",
    );
    editor.setStyleForNextShapes(DefaultDashStyle, id === "draw" ? "draw" : "solid");
    if (id === "ellipse") {
      editor.setStyleForNextShapes(GeoShapeGeoStyle, "ellipse");
      editor.setCurrentTool("geo");
    } else {
      if (id === "geo")
        editor.setStyleForNextShapes(GeoShapeGeoStyle, "rectangle");
      editor.setCurrentTool(id);
    }
    editor.focus();
  }
  function patch(value: object) {
    if (!shape) return;
    try {
      patchObject(editor, {
        id: shape.id,
        expectedRevision: revision(shape),
        ...value,
      });
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not update object");
    }
  }
  async function addImage(files: FileList | null) {
    if (!files?.length) return;
    try {
      await editor.putExternalContent({
        type: "files",
        files: Array.from(files),
        point: editor.getViewportPageBounds().center,
      });
      setNotice("Image added");
    } catch {
      setNotice("Could not import that image");
    }
  }
  async function exportFile() {
    try {
      const blob = new Blob([await serializeTldrawJson(editor)], {
          type: "application/json",
        }),
        url = URL.createObjectURL(blob),
        a = document.createElement("a");
      a.href = url;
      a.download = "paired.canvas.json";
      a.click();
      URL.revokeObjectURL(url);
      setNotice("Canvas exported");
    } catch {
      setNotice("Could not export the canvas");
    }
  }
  async function importFile(file: File | undefined) {
    if (!file) return;
    try {
      const result = parseTldrawJsonFile({
        json: await file.text(),
        schema: editor.store.schema,
      });
      if (!result.ok) throw Error();
      editor.store.loadStoreSnapshot(result.value.getStoreSnapshot());
      editor.clearHistory();
      // Where it can be read, from what was last touched (item 225), on this window's size.
      showOpenedBoard(editor);
      setNotice("Canvas imported");
    } catch {
      setNotice("That file is not a valid Paired canvas");
    }
  }

  /** A new board is one click: an empty page with the invitation, the old ones kept. */
  function addPage() {
    const id = PageRecordType.createId();
    editor.createPage({ id, name: `Board ${pages.length + 1}`, meta: { seeded: 3 } });
    editor.setCurrentPage(id);
    calmSeed(editor);
    editor.clearHistory();
    setMenuOpen(false);
  }
  /** The longer tour of what the canvas can do, on its own board. */
  function openTour() {
    const existing = pages.find((p) => p.meta.tour === true);
    if (existing) editor.setCurrentPage(existing.id);
    else {
      const id = PageRecordType.createId();
      editor.createPage({ id, name: "Tour", meta: { seeded: 2, tour: true } });
      editor.setCurrentPage(id);
      seed(editor);
      editor.updateShapes(editor.getCurrentPageShapes().map((s) => ({ id: s.id, type: s.type, meta: { ...s.meta, seed: true } })));
      editor.clearHistory();
    }
    // From its first frame, where it can be read (item 225); the whole tour is a zoom out away.
    showReadable(editor, { fromStart: true });
    setMenuOpen(false);
  }
  // What the person is writing stays on screen (item 202): when a card starts being written, and
  // as it grows, the view pans just enough to keep it clear of the window's edges and controls.
  // Tracked in page space, so the person panning away while typing is not undone until the card
  // grows again.
  const editingBox = useValue("editing box", () => {
    const id = editor.getEditingShapeId();
    const b = id && editor.getShapePageBounds(id);
    return b ? `${id}:${b.x}:${b.y}:${b.maxX}:${b.maxY}` : null;
  }, [editor]);
  useEffect(() => {
    const id = editor.getEditingShapeId(), box = id && editor.getShapePageBounds(id);
    if (!box) return;
    const from = editor.pageToScreen({ x: box.x, y: box.y }), to = editor.pageToScreen({ x: box.maxX, y: box.maxY });
    const edge = (selector: string, side: "bottom") =>
      Math.max(0, ...[...document.querySelectorAll(selector)].map((el) => el.getBoundingClientRect()).filter((r) => r.width && r.height).map((r) => r[side]));
    const room = { left: 0, top: edge(".topbar", "bottom"), right: window.innerWidth, bottom: window.innerHeight };
    if (!writingOutOfView({ x: from.x, y: from.y, maxX: to.x, maxY: to.y }, room)) return;
    // Just enough to bring it in, with a little margin, from where it is: never snapped to an edge,
    // and never along an axis the card cannot fit on.
    const { dx, dy } = writingPan({ x: from.x, y: from.y, maxX: to.x, maxY: to.y }, room);
    const camera = editor.getCamera();
    if (dx || dy) editor.setCamera({ x: camera.x - dx / camera.z, y: camera.y - dy / camera.z, z: camera.z }, { animation: { duration: 160 } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingBox]);
  // An answer that lands while the person is looking at its ask is brought wholly into view:
  // four options in a row are wider than the room made when the ask was sent. Never while they
  // are typing, dragging or asking about something else, and never if they have looked away.
  const answeredAsks = useValue("answered asks", () => {
    const shapes = editor.getCurrentPageShapes();
    const answered = shapes.flatMap((s) => {
      const ask = askOf(s);
      return ask?.state === "answered" && ask.answeredAt ? [`${s.id}@${ask.answeredAt}`] : [];
    });
    // An agent's reply to a comment lands the same way (item 228).
    const replies = replyLandings(shapes).map((r) => `${r.id}@${r.answeredAt}`);
    return [...answered, ...replies].join(",");
  }, [editor]);
  const seenAnswers = useRef<Set<string> | null>(null);
  useEffect(() => {
    const asks = answeredAsks ? answeredAsks.split(",").map((key) => { const at = key.lastIndexOf("@"); return { id: key.slice(0, at), answeredAt: Number(key.slice(at + 1)) }; }) : [];
    if (!seenAnswers.current) {
      // Answers already on the board when this tab opened are not landing now.
      seenAnswers.current = new Set(asks.map((a) => `${a.id}@${a.answeredAt}`));
      return;
    }
    const landed = landedAnswers(asks, seenAnswers.current, Date.now());
    if (!landed.length || asking || editor.getEditingShapeId() || !editor.isIn("select.idle")) return;
    const view = editor.getViewportPageBounds();
    for (const id of landed) {
      const ask = editor.getShapePageBounds(id as TLShape["id"]);
      if (!ask || !view.collides(ask)) continue;
      // The answer that just landed: its cards share the ask's answeredAt, so earlier rounds
      // under the same ask do not crowd it out of view.
      const round = askOf(editor.getShape(id as TLShape["id"]))?.answeredAt;
      const replies = editor.getCurrentPageShapes().filter((s) => s.meta.replyTo === id);
      const latest = replies.filter((s) => round !== undefined && s.meta.answeredAt === round);
      const shown = (latest.length ? latest : replies).filter((s) => !editor.isShapeHidden(s));
      // An answer held behind the person's guess is not on screen yet: the view stays on the guess
      // they are writing, and Check me brings the answer in when it is revealed.
      if (replies.length && !shown.length) continue;
      const answers = shown.flatMap((s) => editor.getShapePageBounds(s) ?? []);
      const room = visiblePage();
      keepInView(landingBox(ask, answers, room.h, room.w));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answeredAsks]);
  return (
    <div className={`editor-chrome ${!leftOpen ? "left-closed" : ""} ${panel ? "" : "right-closed"}`}>
      <header className="topbar">
        <div className="brand">
          <Bird size={20} strokeWidth={2.1} />
          <span>paired</span>
        </div>
        <div className="top-actions">
          <SaveState />
          {openCount > 0 && <MarksCounter onOpen={() => setPanel("feedback")} />}
          <AgentChip onOpen={() => setAgentOpen(true)} />
          <button ref={menuButton} className={`subtle-button menu-button ${menuOpen ? "open" : ""}`} aria-label="Menu" aria-haspopup="menu" aria-expanded={menuOpen} title="Boards, panels, export" onClick={() => setMenuOpen((open) => !open)}>
            <Menu size={15} />
          </button>
        </div>
        {menuOpen && (
          <div ref={mainMenu.ref} onClickCapture={mainMenu.onClickCapture} className="menu" role="menu" aria-label="Menu">
            <button role="menuitem" onClick={addPage}>
              <FilePlus2 size={14} /> New board
            </button>
            {pages.length > 1 && <div className="menu-label">Boards</div>}
            {pages.length > 1 &&
              pages.map((p) => (
                <button
                  key={p.id}
                  role="menuitem"
                  className={p.id === page.id ? "current" : ""}
                  onClick={() => {
                    editor.setCurrentPage(p.id);
                    setMenuOpen(false);
                  }}
                >
                  {p.id === page.id ? <Check size={14} /> : <span className="menu-gap" />} {p.name}
                </button>
              ))}
            <div className="menu-rule" />
            <button role="menuitem" onClick={() => { setPanel(panel === "feedback" ? null : "feedback"); setMenuOpen(false); }}>
              <MessagesSquare size={14} /> Feedback queue <kbd>{keys("⇧C")}</kbd>
            </button>
            <button role="menuitem" onClick={() => { setLeftOpen(!leftOpen); setMenuOpen(false); }}>
              <Layers size={14} /> {leftOpen ? "Hide" : "Show"} layers and pages
            </button>
            <button role="menuitem" onClick={() => { setPanel(panel === "properties" ? null : "properties"); setMenuOpen(false); }}>
              <SlidersHorizontal size={14} /> {panel === "properties" ? "Hide" : "Show"} properties
            </button>
            <div className="menu-rule" />
            <button role="menuitem" onClick={() => { setAgentOpen(true); setMenuOpen(false); }}>
              <Braces size={14} /> Connect an agent
            </button>
            <button role="menuitem" onClick={openTour}>
              <MapIcon size={14} /> Tour board
            </button>
            <button role="menuitem" onClick={() => { setOverviewOpen(true); setMenuOpen(false); }}>
              <LayoutGrid size={14} /> The whole board <kbd>O</kbd>
            </button>
            <button role="menuitem" onClick={() => { setHelpOpen(true); setMenuOpen(false); }}>
              <Keyboard size={14} /> Shortcuts <kbd>?</kbd>
            </button>
            <div className="menu-rule" />
            <button role="menuitem" onClick={() => { chooseImportFile(); setMenuOpen(false); }}>
              <FileInput size={14} /> Import a file
            </button>
            {historyWhere && savedBoards > 1 && (
              <button role="menuitem" onClick={() => { setBoardsOpen(true); setMenuOpen(false); }}>
                <FolderOpen size={14} /> Saved boards
              </button>
            )}
            {historyWhere && (
              <button role="menuitem" onClick={() => { setHistoryOpen(true); setMenuOpen(false); }}>
                <History size={14} /> Earlier versions
              </button>
            )}
            <button role="menuitem" onClick={() => { void exportFile(); setMenuOpen(false); }}>
              <Download size={14} /> Export board file
            </button>
            <button role="menuitem" onClick={() => { importRef.current?.click(); setMenuOpen(false); }}>
              <Upload size={14} /> Open board file
            </button>
          </div>
        )}
        <input
          ref={importRef}
          type="file"
          accept=".json"
          hidden
          onChange={(e) => {
            void importFile(e.currentTarget.files?.[0]);
            e.currentTarget.value = "";
          }}
        />
      </header>
      {leftOpen && (
      <aside className="left-panel">
        <div className="panel-tabs">
          <span className="tab-current">Layers</span>
          <span className="panel-caption">Canvas</span>
          <IconButton label="Hide layers" onClick={() => setLeftOpen(false)}>
            <PanelLeftClose size={15} />
          </IconButton>
        </div>
        <div className="section-heading">
          <span>Pages</span>
          <IconButton label="Add page" onClick={addPage}>
            <Plus size={13} />
          </IconButton>
        </div>
        {learningPrototypeEnabled() && (
          <button className="page-row prototype-row" onClick={() => createLearningPrototypePage(editor)}>
            <Plus size={13} />
            <span>Learning prototype page</span>
          </button>
        )}
        {dataPrototypeEnabled() && (
          <button className="page-row prototype-row" onClick={() => createDataPrototypePage(editor)}>
            <Plus size={13} />
            <span>Data prototype page</span>
          </button>
        )}
        <div className="pages">
          {pages.map((p) => (
            <div key={p.id} className="page-row-wrap">
              <button
                className={`page-row ${p.id === page.id ? "current" : ""}`}
                onClick={() => editor.setCurrentPage(p.id)}
              >
                <Frame size={13} />
                <span>{p.name}</span>
                {p.id === page.id && <Check size={12} />}
              </button>
              {p.id === page.id && pages.length > 1 && (
                <IconButton
                  label={`Delete page ${p.name}`}
                  onClick={() => {
                    if (!window.confirm(`Delete page "${p.name}" and everything on it? You can undo.`)) return;
                    editor.markHistoryStoppingPoint("delete page");
                    editor.deletePage(p.id);
                  }}
                >
                  <Trash2 size={12} />
                </IconButton>
              )}
            </div>
          ))}
        </div>
        <LayerList pageId={page.id} collapsed={collapsed} setCollapsed={setCollapsed} />
        <footer className="left-footer">
          <span className="small-bird">
            <Bird size={14} />
          </span>
          A place to think.
        </footer>
      </aside>
      )}
      <nav className="tool-strip" aria-label="Canvas tools">
        {mainTools.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`tool-button ${currentTool === t.id ? "active" : ""}`}
            aria-pressed={currentTool === t.id}
            title={`${t.name} (${t.key})`}
            onClick={() => chooseTool(t.id)}
          >
            <t.icon size={18} strokeWidth={1.6} />
            <span>{t.name}</span>
          </button>
        ))}
        <button type="button" className="tool-button ask" title={keys("Send what you wrote to your agent (⌘↵)")} onClick={askAboutSelection}>
          <Sparkles size={18} strokeWidth={1.6} />
          <span>Ask</span>
        </button>
        <div className="tool-divider" />
        <button ref={moreButton} type="button" className={`tool-button ${moreOpen || moreTools.some((t) => t.id === currentTool) ? "active" : ""}`} aria-haspopup="menu" aria-expanded={moreOpen} title="More tools" onClick={() => setMoreOpen((open) => !open)}>
          <Ellipsis size={18} strokeWidth={1.6} />
          <span>More</span>
        </button>
        {moreOpen && (
          <div ref={moreMenu.ref} onClickCapture={moreMenu.onClickCapture} className="menu more-menu" role="menu" aria-label="More tools">
            {moreTools.map((t) => (
              <button key={t.id} role="menuitem" className={currentTool === t.id ? "current" : ""} onClick={() => { chooseTool(t.id); setMoreOpen(false); }}>
                <t.icon size={14} /> {t.name} {t.key && <kbd>{t.key}</kbd>}
              </button>
            ))}
            <button role="menuitem" onClick={() => { addComment(); setMoreOpen(false); }}>
              <MessageSquarePlus size={14} /> Comment <kbd>C</kbd>
            </button>
            <button role="menuitem" onClick={() => { imageRef.current?.click(); setMoreOpen(false); }}>
              <ImagePlus size={14} /> Add an image
            </button>
          </div>
        )}
        <input
          ref={imageRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            void addImage(e.currentTarget.files);
            e.currentTarget.value = "";
          }}
        />
      </nav>
      <ImportLayer onNotice={setNotice} />
      <StopAnnouncer />
      <SelectionBar asking={asking} setAsking={setAsking} onComment={addComment} onNotice={setNotice} keepInView={keepInView} />
      <AutoAsk keepInView={keepInView} />
      <aside className="right-panel">
        <div className="panel-tabs right-tabs" role="tablist">
          <button role="tab" aria-selected={rightTab === "properties"} className={rightTab === "properties" ? "tab-current" : "tab-other"} onClick={() => setRightTab("properties")}>
            <SlidersHorizontal size={14} /> Properties
          </button>
          <button role="tab" aria-selected={rightTab === "feedback"} className={rightTab === "feedback" ? "tab-current" : "tab-other"} onClick={() => setRightTab("feedback")}>
            <MessagesSquare size={14} /> Feedback
            <span className={openCount ? "tab-count has-open" : "tab-count"}>{openCount}</span>
          </button>
          <IconButton label="Close panel" onClick={() => setPanel(null)}>
            <X size={15} />
          </IconButton>
        </div>
        {rightTab === "feedback" ? (
          // Over the board on a narrow screen, the queue gets out of the way of what it went to.
          <FeedbackPanel onNotice={setNotice} onJump={() => { if (panelToClose(window.innerWidth, { right: true, left: false })) setPanel(null); }} />
        ) : shape && bounds ? (
          <>
            <div className="inspector-section">
              <label className="field-label" htmlFor="object-name">
                Name
              </label>
              <input
                id="object-name"
                className="name-input"
                value={shapeName(shape)}
                onChange={(e) => patch({ name: e.currentTarget.value })}
              />
            </div>
            <div className="inspector-section">
              <div className="section-title">Position & size</div>
              <div className="numeric-grid">
                <Numeric
                  label="X"
                  value={shape.x}
                  onChange={(x) => patch({ x })}
                />
                <Numeric
                  label="Y"
                  value={shape.y}
                  onChange={(y) => patch({ y })}
                />
                {"w" in shape.props && typeof shape.props.w === "number" && (
                  <Numeric
                    label="W"
                    value={shape.props.w}
                    onChange={(width) => {
                      if (width > 0) patch({ width });
                    }}
                  />
                )}
                {"h" in shape.props && typeof shape.props.h === "number" && (
                  <Numeric
                    label="H"
                    value={shape.props.h}
                    onChange={(height) => {
                      if (height > 0) patch({ height });
                    }}
                  />
                )}
              </div>
            </div>
            {"color" in shape.props && (
              <div className="inspector-section">
                <div className="section-title">Color</div>
                <div className="swatches">
                  {palette.map((c) => (
                    <button
                      key={c.id}
                      className={`swatch ${shapeColor === c.id ? "chosen" : ""}`}
                      style={{ background: c.hex }}
                      title={c.id}
                      aria-label={`Color ${c.id}`}
                      aria-pressed={shapeColor === c.id}
                      onClick={() => patch({ color: c.id })}
                    />
                  ))}
                </div>
              </div>
            )}
            {"richText" in shape.props && (
              <div className="inspector-section">
                <div className="section-title">Text</div>
                <div className="segmented">
                  <button
                    onClick={() =>
                      editor.setStyleForSelectedShapes(DefaultFontStyle, "sans")
                    }
                  >
                    Sans
                  </button>
                  <button
                    onClick={() =>
                      editor.setStyleForSelectedShapes(
                        DefaultFontStyle,
                        "serif",
                      )
                    }
                  >
                    Serif
                  </button>
                  <button
                    onClick={() =>
                      editor.setStyleForSelectedShapes(DefaultFontStyle, "mono")
                    }
                  >
                    Mono
                  </button>
                </div>
                <p className="inspector-help">
                  Double-click text on the canvas to edit.
                </p>
              </div>
            )}
            <div className="inspector-section">
              <div className="section-title">Judge</div>
              <div className="arrange-actions">
                <button
                  className={shape.meta.mark === "picked" ? "judge-on" : ""}
                  onClick={() => toggleMark(editor, selected, "picked")}
                >
                  Pick (P)
                </button>
                <button
                  className={shape.meta.mark === "rejected" ? "judge-on" : ""}
                  onClick={() => toggleMark(editor, selected, "rejected")}
                >
                  Cross out (X)
                </button>
              </div>
            </div>
            <div className="inspector-section">
              <div className="section-title">Arrange</div>
              <div className="arrange-actions">
                <button
                  onClick={() =>
                    editor.bringToFront(editor.getSelectedShapeIds())
                  }
                >
                  To front
                </button>
                <button
                  onClick={() =>
                    editor.sendToBack(editor.getSelectedShapeIds())
                  }
                >
                  To back
                </button>
              </div>
              <div className="object-actions">
                <IconButton
                  label="Duplicate selection"
                  onClick={() => duplicateBeside(editor)}
                >
                  <Copy size={16} />
                </IconButton>
                <IconButton
                  label={shape.isLocked ? "Unlock object" : "Lock object"}
                  onClick={() =>
                    editor.updateShape({
                      id: shape.id,
                      type: shape.type,
                      isLocked: !shape.isLocked,
                    })
                  }
                >
                  {shape.isLocked ? (
                    <UnlockKeyhole size={16} />
                  ) : (
                    <LockKeyhole size={16} />
                  )}
                </IconButton>
                <IconButton
                  label="Delete selection"
                  onClick={() => {
                    editor.markHistoryStoppingPoint("delete");
                    deleteWithAnswers(editor, editor.getSelectedShapeIds());
                  }}
                >
                  <Trash2 size={16} />
                </IconButton>
              </div>
            </div>
            <div className="object-identity">
              <span>Object identity</span>
              <code>{shape.id}</code>
              <span>Revision {revision(shape)}</span>
              <span>By {authorOf(shape)}</span>
            </div>
          </>
        ) : (
          <>
            <div className="inspector-section">
              <div className="section-title">Your thinking space</div>
              <p className="inspector-help">
                Select anything to inspect and edit it.
              </p>
            </div>
            {selected.length > 1 && (
              <div className="inspector-section">
                <div className="section-title">Alignment</div>
                <div className="arrange-actions">
                  <button
                    onClick={() =>
                      editor.alignShapes(editor.getSelectedShapeIds(), "left")
                    }
                  >
                    Left
                  </button>
                  <button
                    onClick={() =>
                      editor.alignShapes(editor.getSelectedShapeIds(), "top")
                    }
                  >
                    Top
                  </button>
                  <button
                    onClick={() =>
                      editor.distributeShapes(
                        editor.getSelectedShapeIds(),
                        "horizontal",
                      )
                    }
                  >
                    Space evenly
                  </button>
                  <button
                    onClick={() =>
                      editor.groupShapes(editor.getSelectedShapeIds())
                    }
                  >
                    Group
                  </button>
                </div>
              </div>
            )}
            {selected.length > 1 && prototypeEnabled("converge") && (
              <div className="inspector-section">
                <div className="section-title">Converge · prototype</div>
                <p className="inspector-help">
                  Pull these into one synthesis card that links back to each of them. Write the conclusion in your own words.
                </p>
                <button
                  className="wide-button"
                  onClick={() => convergeForPerson(editor, editor.getSelectedShapes().filter((s) => s.type !== "arrow").map((s) => s.id))}
                >
                  Pull into a synthesis
                </button>
              </div>
            )}
            <div className="inspector-section">
              <div className="section-title">Shortcuts</div>
              <dl className="shortcuts">
                <div>
                  <dt>Comment</dt>
                  <dd>C</dd>
                </div>
                <div>
                  <dt>Pick / cross out</dt>
                  <dd>P / X</dd>
                </div>
                <div>
                  <dt>All shortcuts</dt>
                  <dd>?</dd>
                </div>
                <div>
                  <dt>Pan</dt>
                  <dd>Space + drag</dd>
                </div>
                <div>
                  <dt>Zoom</dt>
                  <dd>Pinch</dd>
                </div>
                <div>
                  <dt>Fit everything</dt>
                  <dd>Shift + 1</dd>
                </div>
                <div>
                  <dt>Fit selection</dt>
                  <dd>Shift + 2</dd>
                </div>
                <div>
                  <dt>Duplicate</dt>
                  <dd>{keys("⌘ D")}</dd>
                </div>
                <div>
                  <dt>Undo</dt>
                  <dd>{keys("⌘ Z")}</dd>
                </div>
              </dl>
            </div>
          </>
        )}
      </aside>
      <div className="bottom-left">
        <IconButton label="Undo" disabled={!undo} onClick={() => editor.undo()}>
          <Undo2 size={16} />
        </IconButton>
        <IconButton label="Redo" disabled={!redo} onClick={() => editor.redo()}>
          <Redo2 size={16} />
        </IconButton>
      </div>
      <div className="zoom-controls">
        <IconButton
          label="Zoom out"
          onClick={() =>
            editor.zoomOut(editor.getViewportScreenCenter(), {
              animation: { duration: 140 },
            })
          }
        >
          <Minus size={14} />
        </IconButton>
        <button
          className="zoom-value"
          onClick={() =>
            editor.resetZoom(editor.getViewportScreenCenter(), {
              animation: { duration: 140 },
            })
          }
          aria-label="Reset zoom to 100 percent"
        >
          {Math.round(zoom * 100)}%
        </button>
        <IconButton
          label="Zoom in"
          onClick={() =>
            editor.zoomIn(editor.getViewportScreenCenter(), {
              animation: { duration: 140 },
            })
          }
        >
          <Plus size={14} />
        </IconButton>
        <span className="bottom-divider" />
        <IconButton
          label="Fit all objects"
          onClick={() => fitInView(editor, "page")}
        >
          <Maximize size={15} />
        </IconButton>
        <IconButton label="Keyboard shortcuts (?)" onClick={() => setHelpOpen(true)}>
          <Keyboard size={15} />
        </IconButton>
      </div>
      <RecallLine
        onCheck={(id) => {
          editor.select(id as TLShapeId);
          startCheck(editor, setNotice, keepInView);
        }}
      />
      {notice && (
        <div
          className="toast"
          role="status"
          onPointerEnter={() => setNoticeHeld(true)}
          onPointerLeave={() => setNoticeHeld(false)}
          onFocus={() => setNoticeHeld(true)}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setNoticeHeld(false);
          }}
        >
          {notice}
          {noticeShow && (
            <button type="button" className="toast-action" onClick={() => showRef.current()}>
              Show{!TOUCH && <kbd>G</kbd>}
            </button>
          )}
        </div>
      )}
      {link.mode === "local" && link.state === "disconnected" && (
        <div className="link-banner" role="alert">
          Lost the connection to the local server, so agents cannot reach this board. Your work is still saved here. It reconnects by itself; reload if it does not.
        </div>
      )}
      {helpOpen && <ShortcutHelp onClose={() => setHelpOpen(false)} />}
      {overviewOpen && <BoardOverview onClose={() => setOverviewOpen(false)} />}
      {historyOpen && historyWhere && <HistoryDialog where={historyWhere} onClose={() => setHistoryOpen(false)} />}
      {boardsOpen && historyWhere && <SavedBoardsDialog where={historyWhere} onClose={() => setBoardsOpen(false)} />}
      {agentOpen && (
        <div className="modal-backdrop" onClick={() => setAgentOpen(false)}>
          <FocusSection
            onClose={() => setAgentOpen(false)}
            className="agent-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Agent access"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="dialog-heading">
              <Braces size={18} />
              <h2>Bring your own agent</h2>
              <IconButton
                label="Close agent access"
                onClick={() => setAgentOpen(false)}
              >
                <X size={17} />
              </IconButton>
            </div>
            {import.meta.env.DEV ? <>
            <p className="agent-status">
              <span className={`status-dot ${listeners?.length ? "connected" : "connecting"}`} />
              {listeners?.length ? `${listeners.join(", ")} is listening and answers your asks.` : "No agent is listening, so asks will wait."}
            </p>
            <p>The resident agent answers asks with Claude Code on this computer. Start it in a terminal and leave it running:</p>
            <CopyBlock text="pnpm --filter @pairedcc/canvas agent" onCopied={setNotice} />
            <p>
              Or connect Claude Code, Codex or another MCP client to this open
              canvas. It uses the same objects and history as your edits.
            </p>
            <CopyBlock
              text={JSON.stringify(localMcpConfig(__CANVAS_DIR__, sessionStorage.getItem("picabird-agent-session") ?? ""), null, 2)}
              onCopied={setNotice}
            />
            <p className="inspector-help">
              HTTP: POST http://localhost:5183/api/canvas/command. Keep this tab
              open. Access is local to this computer.
            </p>
            </> : <HostedAgentAccess onCopied={setNotice} />}
          </FocusSection>
        </div>
      )}
    </div>
  );
}
import { GeoShapeGeoStyle, PageRecordType, createShapeId, defaultHandleExternalTextContent, react, type TLExternalContent, type TLPageId, type TLShapePartial } from "tldraw";
import { TOUCH, keys } from "./keys";
import { unfilledPen } from "./loops";
import { writingOutOfView, writingPan } from "./write-in-view";
import { duplicateBeside } from "./duplicate-beside";
import { installPersonCopies } from "./person-copy";
const scratchShapes = [CardShapeUtil, DataTableShapeUtil, PromptShapeUtil, DatasetShapeUtil, ChartShapeUtil, BoardImageShapeUtil];
const TEXT_WRAP = 460;
// One set of editor options: the page limit, and double-click writes a card rather than plain text.
const editorOptions = { ...canvasOptions, createTextOnCanvasDoubleClick: false };
const scratchTools = [CardShapeTool];
function CanvasLayers() {
  return (
    <>
      <ScratchbookLayer />
      <AskLayer />
      <SuggestLayer />
      <DataLayer />
      <CoverLayer />
      <FocusVeil />
    </>
  );
}

/** While focused (F), everything outside the frame or thread is dimmed; Esc brings it all back. */
function FocusVeil() {
  const editor = useEditor();
  const rect = useValue("focus rect", () => focusRect(editor), [editor]);
  // A card the person writes during focus is about what is in focus: it joins it (item 281).
  useEffect(() => keepWritingInFocus(editor), [editor]);
  // The frame or thread in focus is gone (deleted, or another page opened): end the focus, so an
  // undo or a page switch later never brings the veil back unasked.
  useEffect(() => {
    if (!rect && focusAtom.get()) endFocus();
  }, [rect]);
  useEffect(() => {
    const esc = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !focusAtom.get() || editor.getEditingShapeId()) return;
      endFocus();
    };
    window.addEventListener("keydown", esc, { capture: true });
    return () => window.removeEventListener("keydown", esc, { capture: true });
  }, [editor]);
  if (!rect) return null;
  return (
    <div className="focus-layer" aria-hidden>
      <div className="focus-hole" data-focus-hole style={{ transform: `translate(${rect.x}px, ${rect.y}px)`, width: rect.w, height: rect.h }}>
        <span className="focus-label">Focus · Esc to see everything</span>
      </div>
    </div>
  );
}
/** Out of view: a result still behind a learning prompt, or a finished thread folded to one line. */
const boardVisibility = (shape: TLShape, editor: Editor) =>
  learningVisibility(shape, editor) === "hidden" || foldVisibility(shape, editor) === "hidden" ? "hidden" : "inherit";
function App() {
  const [ready, setReady] = useState(false);
  const [agentEditor, setAgentEditor] = useState<Editor | null>(null);
  useEffect(() => {
    if (agentEditor) return connectAgentAccess(agentEditor);
  }, [agentEditor]);
  if (import.meta.env.PROD && !import.meta.env.VITE_TLDRAW_LICENSE_KEY) {
    return <main style={{ padding: 64, maxWidth: 640, margin: "auto", fontFamily: "sans-serif" }}>
      <h1>Paired canvas</h1>
      <p>The canvas is being set up. The document editor is available now.</p>
      <a href="/documents">Open the document editor</a>
    </main>;
  }
  const components: TLComponents = {
    InFrontOfTheCanvas: Shell,
    OnTheCanvas: CanvasLayers,
    Background: PaperBackground,
  };
  function mount(editor: Editor) {
    editor.user.updateUserPreferences({
      colorScheme: "light",
      isSnapMode: true,
      isDynamicSizeMode: false,
    });
    editor.setStyleForNextShapes(DefaultDashStyle, "solid");
    editor.setStyleForNextShapes(DefaultFontStyle, "sans");
    // Thariq's palette: deep indigo for agent connectors, crimson for the human's ink.
    editor.updateThemes((themes) => {
      const theme = themes.default, light = theme.colors.light;
      return {
        ...themes,
        default: {
          ...theme,
          colors: {
            ...theme.colors,
            light: {
              ...light,
              violet: { ...light.violet, solid: "#3a2fd0" },
              red: { ...light.red, solid: "#c8125a" },
            },
          },
          // Scratchbook type: the pen is a brush marker, plain text is a casual print,
          // serif is for quoted sources and mono for data. Faces load from Google Fonts.
          fonts: {
            ...theme.fonts,
            draw: { ...theme.fonts.draw, fontFamily: "'Caveat Brush', cursive", faces: [] },
            sans: { ...theme.fonts.sans, fontFamily: "'Shantell Sans', sans-serif", faces: [] },
            serif: { ...theme.fonts.serif, fontFamily: "Newsreader, Georgia, serif", faces: [] },
            mono: { ...theme.fonts.mono, fontFamily: "'JetBrains Mono', ui-monospace, monospace", faces: [] },
          },
        },
      };
    });
    editor.setStyleForNextShapes(DefaultFillStyle, "solid");
    const revisions = new Map<string, number>();
    editor.sideEffects.registerBeforeChangeHandler(
      "shape",
      (previous, next) => {
        // Re-derived values (a card re-measuring its text) are not edits: leave the revision.
        if (onlyDerivedChange(previous, next)) return next;
        const version =
          Math.max(
            revisions.get(next.id) ?? 0,
            revision(previous),
            revision(next),
          ) + 1;
        revisions.set(next.id, version);
        return { ...next, meta: { ...next.meta, revision: version } };
      },
    );
    // Timestamps: when each object was made and when its text last changed.
    // A pen stroke the person draws is never filled, so a loop never hides what it circles (item 169).
    // A copy the person makes is a fresh card, not a second answered thread (item 217).
    const stopPersonCopies = installPersonCopies(editor);
    editor.sideEffects.registerBeforeCreateHandler("shape", (shape, source) =>
      source === "user" ? unfilledPen({ ...shape, meta: { ...shape.meta, createdAt: Date.now() } }, editor.getCurrentToolId()) : shape,
    );
    editor.sideEffects.registerBeforeChangeHandler("shape", (previous, next, source) => {
      if (source !== "user" || !("richText" in previous.props) || !("richText" in next.props)) return next;
      // updatedAt on any text change, wordsEditedAt only when the words differ (not bolding).
      const stamps = textEditStamps(previous.props.richText, next.props.richText, previous.meta, Date.now());
      return stamps ? { ...next, meta: { ...next.meta, ...stamps } } : next;
    });
    // The bridge stands in for the person: a note it creates is the person's card, as they write it.
    window.paired = { ...createBridge(editor), create: (input: unknown) => createFor(editor, input, HUMAN) };
    // Images from before boards kept them: copy them into the board so the next save carries
    // them. Done once sync is listening (after a save or load), so the copy is itself saved;
    // a board with no account gets it after a few seconds. A no-op when there is nothing to move.
    let moving = false;
    const moveImages = () => {
      if (moving) return;
      moving = true;
      void moveLocalImagesIntoBoard(editor).finally(() => (moving = false));
    };
    const stopImageMove = react("move older images into the board", () => {
      if (boardSync.get().state === "saved") moveImages();
    });
    const imageMoveTimer = setTimeout(moveImages, 8000);
    if (import.meta.env.DEV) window.__pairedEditor = editor;
    setAgentEditor(editor);
    const page = editor.getCurrentPage();
    // A brand-new canvas: nothing on it and never laid out. It holds no work of the person's own.
    const fresh = editor.getCurrentPageShapes().length === 0 && editor.getPages().length === 1 && !page.meta.seeded;
    // Plain text wraps at a reading width and grows downward instead of running off the board.
    const wrapText = (shape: TLShape) => {
      if (shape.type !== "text" || !("autoSize" in shape.props) || !shape.props.autoSize || shape.meta.fixedWidth) return;
      const scale = "scale" in shape.props && typeof shape.props.scale === "number" ? shape.props.scale : 1;
      if (editor.getShapeGeometry(shape).bounds.w <= TEXT_WRAP * scale) return;
      editor.updateShape({ id: shape.id, type: "text", props: { autoSize: false, w: TEXT_WRAP } });
    };
    editor.sideEffects.registerAfterCreateHandler("shape", (shape) => {
      wrapText(shape);
      // Pasted text arrives at a fixed width close to the whole screen; bring it to a reading width.
      if (shape.type === "text" && "w" in shape.props && !shape.props.autoSize && shape.props.w > TEXT_WRAP && !shape.meta.fixedWidth)
        editor.updateShape({ id: shape.id, type: "text", props: { w: TEXT_WRAP } });
    });
    editor.sideEffects.registerAfterChangeHandler("shape", (_previous, next) => wrapText(next));
    // Pasted plain text goes where it covers nothing (item 240): tldraw's paste puts it in the
    // middle of the view, over whatever is there. The move is part of the paste's undo step.
    editor.registerExternalContentHandler("text", async (content) => {
      const before = new Set(editor.getCurrentPageShapeIds());
      const done = defaultHandleExternalTextContent(editor, content);
      const fresh = editor.getCurrentPageShapes().filter((s) => !before.has(s.id) && s.type === "text");
      if (fresh.length === 1) {
        // No wider than the visible board, so no line runs past a phone's edge (item 291).
        const view = visibleBoard(editor), wide = editor.getShapePageBounds(fresh[0]);
        const props = fresh[0].props as { w?: number; scale?: number; autoSize?: boolean };
        const scale = typeof props.scale === "number" ? props.scale : 1;
        if (wide && typeof props.w === "number" && pasteTextWidth(wide.w, view) < wide.w)
          editor.updateShape({ id: fresh[0].id, type: "text", props: { autoSize: false, w: pasteTextWidth(wide.w, view) / scale } });
        const shape = editor.getShape(fresh[0].id) ?? fresh[0], b = editor.getShapePageBounds(shape);
        if (b) {
          const others = editor.getCurrentPageShapes().flatMap((s) => {
            const o = s.id === shape.id || editor.isShapeHidden(s) ? undefined : editor.getShapePageBounds(s);
            return o ? [{ type: s.type, bounds: { x: o.x, y: o.y, w: o.w, h: o.h } }] : [];
          });
          const spot = pasteSpot({ x: b.x, y: b.y, w: b.w, h: b.h }, view, createBlockers(others, "text", b.center));
          if (spot.x !== b.x || spot.y !== b.y) editor.updateShape({ id: shape.id, type: "text", x: shape.x + spot.x - b.x, y: shape.y + spot.y - b.y });
        }
      }
      await done;
    });
    // A pasted image goes where it covers nothing too (item 255), as pasted text does: tldraw puts
    // it in the middle of the view, over whatever is there. Content that comes with a point (a drop,
    // which the importer places, or Menu → Add image) is left as it is. The move joins the paste's
    // own undo step.
    // tldraw keeps its default handler (with its toasts for refused files) in a field its types do
    // not list; wrapping it keeps those. tldraw is pinned, and verify-paste-image-clear fails if it goes.
    const defaultFiles = (editor as unknown as { externalContentHandlers: Partial<Record<"files", (info: TLExternalContent<unknown> & { type: "files" }) => Promise<void> | void>> }).externalContentHandlers.files;
    if (defaultFiles)
      editor.registerExternalContentHandler("files", async (content) => {
        const before = new Set(editor.getCurrentPageShapeIds());
        await defaultFiles(content);
        if (content.point) return;
        const fresh = editor.getCurrentPageShapes().filter((s) => !before.has(s.id) && s.type !== "arrow" && s.parentId === editor.getCurrentPageId());
        const boxesOf = () =>
          fresh.flatMap((s) => {
            const b = editor.getShapePageBounds(s.id);
            return b ? [{ x: b.x, y: b.y, w: b.w, h: b.h }] : [];
          });
        let boxes = boxesOf();
        if (!boxes.length || boxes.length !== fresh.length) return;
        // Larger than the visible board (a phone, at its readable zoom): it lands scaled to fit.
        const view = visibleBoard(editor);
        const bx = Math.min(...boxes.map((b) => b.x)), by = Math.min(...boxes.map((b) => b.y));
        const fit = pasteFit({ x: bx, y: by, w: Math.max(...boxes.map((b) => b.x + b.w)) - bx, h: Math.max(...boxes.map((b) => b.y + b.h)) - by }, view, 24);
        if (fit < 1) {
          editor.updateShapes(
            fresh.map((s) => {
              const props = s.props as { w?: unknown; h?: unknown };
              const sized = typeof props.w === "number" && typeof props.h === "number" ? { props: { w: props.w * fit, h: props.h * fit } } : {};
              return { id: s.id, type: s.type, x: bx + (s.x - bx) * fit, y: by + (s.y - by) * fit, ...sized } as TLShapePartial;
            }),
          );
          boxes = boxesOf();
        }
        const others = editor.getCurrentPageShapes().flatMap((s) => {
          const o = before.has(s.id) && !editor.isShapeHidden(s) ? editor.getShapePageBounds(s) : undefined;
          return o ? [{ type: s.type, bounds: { x: o.x, y: o.y, w: o.w, h: o.h } }] : [];
        });
        const middle = { x: boxes[0].x + boxes[0].w / 2, y: boxes[0].y + boxes[0].h / 2 };
        const { dx, dy } = pasteShift(boxes, view, createBlockers(others, fresh[0].type, middle));
        if (!dx && !dy) return;
        editor.updateShapes(fresh.flatMap((s) => {
          const now = editor.getShape(s.id);
          return now ? [{ id: now.id, type: now.type, x: now.x + dx, y: now.y + dy }] : [];
        }));
        // With no clear room in view the spot is just outside it: bring it in, as N then Enter does.
        const x = Math.min(...boxes.map((b) => b.x)) + dx, y = Math.min(...boxes.map((b) => b.y)) + dy;
        const block = { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) + dx - x, h: Math.max(...boxes.map((b) => b.y + b.h)) + dy - y };
        const pan = panToShow(visibleBoard(editor), block, 24);
        if (pan) {
          const c = editor.getCamera();
          editor.setCamera({ x: c.x - pan.x, y: c.y - pan.y, z: c.z }, { animation: { duration: 180 } });
        }
      });
    // What the person moves takes its comments, notes and replies along (same step, same undo).
    // Undo, redo and a cancelled drag (bail) restore followers from history themselves, so
    // following pauses while they run.
    let replaying = false;
    for (const name of ["undo", "redo", "bail", "bailToMark"] as const) {
      const original = editor[name].bind(editor) as (...args: unknown[]) => Editor;
      (editor as unknown as Record<string, unknown>)[name] = (...args: unknown[]) => {
        replaying = true;
        try {
          return original(...args);
        } finally {
          replaying = false;
        }
      };
    }
    // The person's undo and redo never put a question back to before its answer came.
    keepAgentProgress(editor, () => replaying);
    editor.sideEffects.registerAfterChangeHandler("shape", (previous, next) => {
      if (replaying || followPause.active) return;
      const dx = next.x - previous.x, dy = next.y - previous.y;
      if ((!dx && !dy) || previous.parentId !== next.parentId) return;
      const selected = new Set<string>(editor.getSelectedShapeIds());
      if (!selected.has(next.id)) return;
      // A frame or group carries its subtree: comments on its children follow, and nothing
      // inside it (say a comment about the frame placed in the frame) is moved a second time.
      const subtree = [...editor.getShapeAndDescendantIds([next.id])] as string[];
      const ids = followers(subtree, editor.getCurrentPageShapes(), new Set([...selected, ...subtree]));
      if (!ids.length) return;
      editor.updateShapes(
        ids.flatMap((id) => {
          const s = editor.getShape(id as TLShape["id"]);
          return s && !s.isLocked ? [{ id: s.id, type: s.type, x: s.x + dx, y: s.y + dy }] : [];
        }),
      );
    });
    followConnectors(editor);
    // A card the person writes in pushes down what it grows into (item 229).
    pushOnGrow(editor, () => replaying);
    // A folded thread shown while the person is on it (Tab) makes room under its line (item 295).
    makeRoomWhileOn(editor, () => replaying);
    // Double-click the empty board to write a thought: a pink card, already in typing mode. The
    // first board's own words say "write a thought, double-click anywhere", and their boxes reach
    // past the words, so a double-click on them writes a thought too rather than editing the hint.
    const writeOnDoubleClick = (info: { type: string; name?: string; phase?: string; target?: string }) => {
      if (info.type !== "click" || info.name !== "double_click" || info.phase !== "up") return;
      if (editor.getCurrentToolId() !== "select") return;
      const point = editor.inputs.getCurrentPagePoint();
      const hit = editor.getShapeAtPoint(point, { hitInside: true, margin: 4 });
      const hint = hit && isFirstBoardHint(hit);
      if (hit && !hint) return;
      const editing = editor.getEditingShapeId();
      if (editing && !(hint && editing === hit.id)) return;
      if (editing) editor.complete();
      // Clear of what is near the tap, so a tap just under or left of a card writes beside it (item 234).
      // On the first board's words, it goes under them, where there is room at any window size.
      const words = hint ? editor.getCurrentPageShapes().filter(isFirstBoardHint).flatMap((s) => editor.getShapePageBounds(s) ?? []) : [];
      const from = words.length
        ? { x: Math.min(...words.map((b) => b.x)) + WRITE_OFFSET.x, y: Math.max(...words.map((b) => b.maxY)) + 16 + WRITE_OFFSET.y }
        : point;
      const spot = writeSpot(from, { w: 300, h: 72 }, writeBlockers(editor, from));
      const id = createShapeId();
      editor.markHistoryStoppingPoint("write a thought");
      editor.createShape({ id, type: "card", x: spot.x, y: spot.y, props: { tone: "human" } });
      editor.select(id);
      startEditingShapeWithRichText(editor, id, { selectAll: true });
    };
    editor.on("event", writeOnDoubleClick);
    // A card opened with words in it keeps them (item 264): tldraw selects all its text on a
    // double-click or Enter, so the first key typed replaced the whole thought. Once its editor
    // exists, the caret goes where the card was clicked, or at the end; an empty card stays whole.
    // How editing started decides the caret, not where the mouse rests (item 275). These run
    // in the capture phase, before tldraw handles the same key or pointer.
    let openedBy: EditOpenedBy = "pointer";
    const byKey = (e: KeyboardEvent) => { if (e.key === "Enter") openedBy = "key"; };
    const byPointer = () => { openedBy = "pointer"; };
    window.addEventListener("keydown", byKey, true);
    window.addEventListener("pointerdown", byPointer, true);
    const keepWords = ({ shapeId }: { shapeId: TLShapeId }) => {
      const shape = editor.getShape(shapeId);
      if (!shape || !("richText" in shape.props)) return;
      const bounds = editor.getShapePageBounds(shape);
      const point = editor.inputs.getCurrentPagePoint();
      const caret = editCaret(richTextPlain(shape.props.richText as never), openedBy, Boolean(bounds?.containsPoint(point)));
      if (caret === "all") return;
      const screen = editor.inputs.getCurrentScreenPoint(), view = editor.getViewportScreenBounds();
      let tries = 0;
      const place = () => {
        const text = editor.getRichTextEditor();
        if (editor.getEditingShapeId() !== shapeId) return;
        if (!text) {
          if (tries++ < 20) requestAnimationFrame(place);
          return;
        }
        const hit = caret === "point" ? text.view.posAtCoords({ left: view.x + screen.x, top: view.y + screen.y }) : null;
        if (hit) text.chain().focus().setTextSelection(hit.pos).run();
        else text.commands.focus("end");
      };
      // After the label's own select-all, which runs when its editor mounts.
      requestAnimationFrame(() => requestAnimationFrame(place));
    };
    editor.on("select-all-text", keepWords);
    // Lay out the first board once the board's fonts are in, so its cards measure right.
    // Existing cards keep their saved heights: a card on screen re-measures itself when
    // its fonts arrive (useAutoHeight), and re-estimating all of them here changed saved
    // objects on every reload.
    const fonts = Promise.all(
      ["16px 'Shantell Sans'", "bold 30px 'Shantell Sans'", "27px 'Caveat Brush'", "italic 19px Newsreader", "13px 'JetBrains Mono'"].map((f) => document.fonts.load(f)),
    );
    const timeout = new Promise((done) => setTimeout(done, 2500));
    const prepare = () => {
      // The calm first board is laid out once per document. A board saved by an earlier
      // version is kept as its own page; the calm board opens beside it.
      const settings = editor.getDocumentSettings();
      if (settings.meta.calm === 3) return;
      const untouched = editor.getPages().length === 1 && editor.getCurrentPageShapes().length === 0;
      if (untouched) {
        // A name someone chose (the person, or an agent's page) is kept (calm-ids.ts).
        const page = editor.getCurrentPage();
        editor.updatePage({ id: page.id, name: chosenPageName(page.name) ? page.name : "Board 1", meta: { ...page.meta, seeded: 3 } });
      }
      else {
        const working = editor.getCurrentPageId();
        // A board that was empty when this tab opened and has been worked on since (an agent
        // acted before the fonts arrived, or the person started writing) keeps that work in
        // view: the calm board is laid out on its own page without moving there. If the tab's
        // first page was left empty (an agent made a page of its own), that page takes it.
        const empty = fresh ? editor.getPages().find((p) => p.id !== working && editor.getSortedChildIdsForParent(p.id).length === 0) : undefined;
        // The calm page has the same id on every device, so two devices opening the same older
        // board before either saves end up with one Thinking page, not two (calm-ids.ts).
        const id = empty?.id ?? (editor.getPage(CALM_PAGE_ID as TLPageId) ? PageRecordType.createId() : (CALM_PAGE_ID as TLPageId));
        if (empty) editor.updatePage({ id: empty.id, name: chosenPageName(empty.name) ? empty.name : "Board 1", meta: { ...empty.meta, seeded: 3 } });
        else editor.createPage({ id, name: "Thinking", meta: { seeded: 3 } });
        editor.setCurrentPage(id);
        if (fresh) {
          calmSeed(editor);
          editor.setCurrentPage(working);
          editor.updateDocumentSettings({ meta: { ...settings.meta, calm: 3 } });
          editor.clearHistory();
          return;
        }
      }
      calmSeed(editor);
      editor.updateDocumentSettings({ meta: { ...settings.meta, calm: 3 } });
      editor.clearHistory();
    };
    let disposed = false;
    let stopSync: (() => void) | undefined;
    void Promise.race([fonts, timeout]).catch(() => undefined).then(() => {
      prepare();
      // A board laid out on a wider screen can open with nothing in view here.
      bringContentIntoView(editor);
      // Then keep the board saved to the account; a brand-new board holds no work of its own.
      // A board saved before the calm canvas, loaded from the account, gets the calm board too:
      // the load replaces what prepare() laid out on this tab's copy.
      if (!disposed) stopSync = startBoardSync(editor, !fresh, () => {
        if (disposed) return;
        prepare();
        bringContentIntoView(editor);
      });
    });
    setReady(true);
    return () => {
      disposed = true;
      stopSync?.();
      editor.off("event", writeOnDoubleClick);
      editor.off("select-all-text", keepWords);
      window.removeEventListener("keydown", byKey, true);
      window.removeEventListener("pointerdown", byPointer, true);
      delete window.paired;
      delete window.__pairedEditor;
      stopPersonCopies();
      stopImageMove();
      clearTimeout(imageMoveTimer);
    };
  }
  return (
    <main className="app">
      <div className="canvas-stage">
        <Tldraw
          licenseKey={import.meta.env.VITE_TLDRAW_LICENSE_KEY}
          persistenceKey="picabird-canvas-v1"
          assets={boardImageStore}
          shapeUtils={scratchShapes}
          getShapeVisibility={boardVisibility}
          tools={scratchTools}
          overrides={deleteAnswersOverrides}
          hideUi
          options={editorOptions}
          components={components}
          onMount={mount}
        />
      </div>
      {!ready && (
        <div className="loading">
          <Bird size={24} />
          <span>Opening your canvas…</span>
        </div>
      )}
    </main>
  );
}
export default App;
