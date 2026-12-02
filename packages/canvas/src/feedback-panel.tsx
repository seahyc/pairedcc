import { useEffect, useState } from "react";
import { Box, useEditor, useValue, type Editor, type TLShapeId } from "tldraw";
import { Check, CircleCheck, Download, MessageCircle, PenLine, RotateCcw, X, ClipboardCopy } from "lucide-react";
import { agentActivity, agentLink, agentListeners, chatAgentActivity } from "./agent-client";
import { RECENT_MS } from "./ask-rules";
import { reframeCamera, toolStrip } from "./reframe";
import { boardSync } from "./board-sync-browser";
import { collectFeedback, collectLooseNotes, resolveMark, HUMAN } from "./scratchbook";
import {
  feedbackCounts,
  feedbackMarkdown,
  feedbackTitle,
  filterFeedback,
  type FeedbackItem,
  type FeedbackStatus,
} from "./feedback";

const ago = (iso: string | undefined, now: number) => {
  if (!iso) return "";
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 45) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
};

function useNow(ms: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** Everything an export needs: the queue, the counts and the human's other notes. */
export function feedbackExport(editor: Editor) {
  const items = collectFeedback(editor);
  return {
    exportedAt: new Date().toISOString(),
    pages: editor.getPages().map((p) => ({ id: p.id, name: p.name })),
    counts: feedbackCounts(items),
    items,
    notes: collectLooseNotes(editor),
  };
}
export function feedbackExportMarkdown(editor: Editor) {
  const title = editor.getPages().map((p) => p.name).join(", ");
  const notes = collectLooseNotes(editor);
  const extra = notes.length
    ? `\n## Other notes on the board (${notes.length})\n\n${notes.map((n) => `- ${n.text.replace(/\s*\n\s*/g, " ")} · page "${n.pageName}" · ${n.createdAt} · id ${n.id}`).join("\n")}\n`
    : "";
  return feedbackMarkdown(collectFeedback(editor), { title, exportedAt: new Date() }) + extra;
}

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** Go to a feedback item: switch page if needed, select it and bring it and its target into view. */
export function jumpToFeedback(editor: Editor, item: FeedbackItem) {
  if (item.pageId !== editor.getCurrentPageId()) editor.setCurrentPage(item.pageId as never);
  const ids = [item.id, ...item.targetIds].filter((id) => editor.getShape(id as TLShapeId)) as TLShapeId[];
  if (!ids.length) return;
  editor.setCurrentTool("select");
  editor.select(item.id as TLShapeId);
  const box = Box.Common(ids.flatMap((id) => editor.getShapePageBounds(id) ?? []));
  // Where it can be read (item 238): the mark and what it is about whole when they read at 0.7 or
  // more, else the mark (with what it is about while that still reads), clear of the tool strip.
  const parts = ids.flatMap((id) => {
    const b = editor.getShapePageBounds(id);
    return b ? [{ x: b.x, y: b.y, w: b.w, h: b.h, at: id === item.id ? 1 : undefined }] : [];
  });
  editor.setCamera(reframeCamera(box, parts, editor.getViewportScreenBounds(), toolStrip(editor)), { animation: { duration: 220 } });
}

const kindIcon = { comment: MessageCircle, pick: CircleCheck, reject: X, ink: PenLine } as const;

/** The feedback queue: every open and resolved mark on the board, with replies and export. */
export function FeedbackPanel({ onNotice, onJump }: { onNotice: (text: string) => void; onJump?: () => void }) {
  const editor = useEditor();
  const [filter, setFilter] = useState<FeedbackStatus | "all">("open");
  const items = useValue("feedback queue", () => collectFeedback(editor), [editor]);
  const selected = useValue("feedback selection", () => new Set<string>(editor.getSelectedShapeIds()), [editor]);
  const now = useNow(30_000);
  const counts = feedbackCounts(items);
  const shown = filterFeedback(items, filter);

  function setStatus(item: FeedbackItem, status: FeedbackStatus) {
    const shape = editor.getShape(item.id as TLShapeId);
    if (!shape) return;
    try {
      resolveMark(editor, shape, status, HUMAN);
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Could not update that item");
    }
  }

  return (
    <div className="feedback-panel">
      <div className="feedback-filters" role="tablist" aria-label="Feedback filter">
        {(
          [
            ["open", `Open ${counts.open}`],
            ["resolved", `Resolved ${counts.resolved}`],
            ["all", `All ${counts.total}`],
          ] as const
        ).map(([id, label]) => (
          <button key={id} role="tab" aria-selected={filter === id} className={filter === id ? "on" : ""} onClick={() => setFilter(id)}>
            {label}
          </button>
        ))}
      </div>
      <ol className="feedback-list">
        {shown.map((item) => {
          const Icon = kindIcon[item.kind];
          return (
            <li
              key={`${item.kind}:${item.id}`}
              className={`feedback-item ${item.status} ${selected.has(item.id) ? "current" : ""}`}
              data-feedback-id={item.id}
            >
              <button className="feedback-jump" onClick={() => { jumpToFeedback(editor, item); onJump?.(); }} title="Go to this on the board">
                <span className={`feedback-kind ${item.kind}`}>
                  <Icon size={13} strokeWidth={2.2} />
                </span>
                <span className="feedback-body">
                  <span className={item.kind === "comment" ? "feedback-text hand" : "feedback-text"}>{feedbackTitle(item)}</span>
                  <span className="feedback-meta">
                    {item.ask ? `ask · ${item.ask} · ` : ""}
                    {item.kind === "comment" &&
                      (item.targets.length ? `on ${item.targets.map((t) => t.name ?? "deleted object").join(", ")} · ` : "pinned to the board · ")}
                    {item.pageName}
                    {item.createdAt ? ` · ${ago(item.createdAt, now)}` : ""}
                    {item.status === "resolved" ? ` · resolved${item.resolvedBy ? ` by ${item.resolvedBy === HUMAN ? "you" : item.resolvedBy}` : ""}` : ""}
                  </span>
                  {item.replies.map((r) => (
                    <span key={r.id} className="feedback-reply">
                      <b>✦ {r.author}</b> {r.text}
                    </span>
                  ))}
                </span>
              </button>
              <button
                className="feedback-resolve"
                aria-label={item.status === "open" ? "Resolve" : "Reopen"}
                title={item.status === "open" ? "Mark resolved" : "Reopen"}
                onClick={() => setStatus(item, item.status === "open" ? "resolved" : "open")}
              >
                {item.status === "open" ? <Check size={14} /> : <RotateCcw size={13} />}
              </button>
            </li>
          );
        })}
      </ol>
      {!shown.length && (
        <p className="feedback-empty">
          {items.length && filter === "open" ? (
            <>Nothing open. Everything you marked has been resolved.</>
          ) : (
            <>
              No feedback {filter === "resolved" ? "resolved " : ""}yet.
              <br />
              Select anything and press <kbd>C</kbd> to comment, <kbd>P</kbd> to pick or <kbd>X</kbd> to reject. With nothing selected, <kbd>C</kbd> pins a comment where your pointer is.
            </>
          )}
        </p>
      )}
      <div className="feedback-export">
        <span>Export</span>
        <button
          onClick={() =>
            void navigator.clipboard
              .writeText(feedbackExportMarkdown(editor))
              .then(() => onNotice("Feedback copied as Markdown"))
              .catch(() => onNotice("Could not copy. Use the .md download instead"))
          }
        >
          <ClipboardCopy size={12} /> Copy
        </button>
        <button onClick={() => download("paired-feedback.md", feedbackExportMarkdown(editor), "text/markdown")}>
          <Download size={12} /> .md
        </button>
        <button onClick={() => download("paired-feedback.json", `${JSON.stringify(feedbackExport(editor), null, 2)}\n`, "application/json")}>
          <Download size={12} /> .json
        </button>
      </div>
    </div>
  );
}

/** Live save state: tldraw writes each change to this browser's storage a moment after it happens. */
export function SaveState() {
  const editor = useEditor();
  const [state, setState] = useState<{ saving: boolean; at?: number }>({ saving: false });
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = editor.store.listen(
      () => {
        setState((s) => (s.saving ? s : { ...s, saving: true }));
        clearTimeout(timer);
        timer = setTimeout(() => setState({ saving: false, at: Date.now() }), 700);
      },
      { source: "user", scope: "document" },
    );
    return () => {
      stop();
      clearTimeout(timer);
    };
  }, [editor]);
  const sync = useValue("board sync", () => boardSync.get(), []);
  const clock = (at?: number) => (at ? new Date(at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }) : "");
  if (sync.state !== "local") {
    // Signed in (or the development board store): the account copy is what counts.
    const busy = sync.state === "loading" || sync.state === "saving" || state.saving;
    const offline = sync.state === "offline";
    // The server refused this board itself (too large, invalid): saying "offline" would be wrong.
    const refused = sync.state === "refused";
    // The development server keeps boards for one local person, not an account.
    const where = "account" in sync && sync.account === "local" ? "the local server" : "your account";
    const label = refused
      ? sync.code === 413
        ? "Too large to save · kept on this device"
        : "Save refused · kept on this device"
      : offline
      ? "Offline · saved on this device"
      : busy
        ? sync.state === "loading"
          ? "Loading your board…"
          : "Saving…"
        : `Saved to ${where}${sync.state === "saved" ? ` · ${clock(sync.at)}` : ""}`;
    const title = refused
      ? `${where === "your account" ? "Your account" : "The local server"} refused this board: ${sync.error.replace(/\.$/, "")}. ${
          sync.code === 413 ? "Remove large images or objects to save it there. " : ""
        }Your work is safe in this browser; saving is tried again when the board changes.`
      : offline
      ? `Could not reach the server (${sync.error}). Your work is safe in this browser and is saved to your account when the connection returns.`
      : sync.state === "saved" && sync.note
        ? sync.note
        : where === "your account"
          ? "Saved to your account and in this browser. Open it from any browser where you are signed in."
          : "Saved to the development server's board store (.local/boards) and in this browser.";
    return (
      <span className={`save-state${busy ? " saving" : ""}${offline || refused ? " offline" : ""}`} role="status" title={title}>
        {busy ? <span className="save-dot" /> : <Check size={12} />}
        {label}
      </span>
    );
  }
  const time = clock(state.at);
  return (
    <span className={state.saving ? "save-state saving" : "save-state"} role="status" title={sync.note ?? "This board is saved in this browser only. Sign in to keep it in your account, or export it to move it."}>
      {state.saving ? <span className="save-dot" /> : <Check size={12} />}
      {state.saving ? "Saving…" : time ? `Saved on this device · ${time}` : "Saved on this device"}
    </span>
  );
}

/** Whether an agent can reach this tab, and what one last did here. */
export function AgentChip({ onOpen }: { onOpen: () => void }) {
  const link = useValue("agent link", () => agentLink.get(), []);
  const activity = useValue("agent activity", () => agentActivity.get(), []);
  const now = useNow(2000);
  const listeners = useValue("agent listeners", () => agentListeners.get(), []);
  const nobody = listeners !== null && listeners.length === 0;
  // Nobody watches for asks, but an agent connected to this tab acted recently: name it.
  const chat = chatAgentActivity(activity);
  const seen = nobody && chat && now - chat.at < RECENT_MS ? chat : null;
  const down = link.mode === "local" ? link.state === "disconnected" : link.state !== "connected";
  const fresh = activity && now - activity.at < 6000;
  const label = down
    ? link.mode === "hosted" && link.state === "signed-out"
      ? "No agent connected"
      : link.mode === "hosted"
        ? "Connecting agent link…"
        : "Agent link down"
    : fresh
      ? `${activity.actor}: ${activity.op}${activity.ok ? "" : " failed"}`
      : listeners?.length
        ? `${listeners[0]} is listening`
        : seen
          ? `${seen.actor} · ${ago(new Date(seen.at).toISOString(), now)}`
          : nobody
          ? "No agent listening"
          : activity
            ? `Agent ready · ${activity.actor} ${ago(new Date(activity.at).toISOString(), now)}`
            : "Agent ready";
  return (
    <button
      type="button"
      className={`agent-chip ${down ? "down" : "up"} ${fresh ? (activity.ok ? "working" : "failed") : nobody && !seen ? "idle" : ""}`}
      title={
        down
          ? "Agents cannot reach this tab right now. Click for setup."
          : activity && !activity.ok
            ? `Last agent action failed: ${activity.error}`
            : seen
              ? `${seen.actor} acted on this board recently. It does not watch for asks: ask it in your chat to answer them.`
              : nobody
              ? "Nothing will answer an ask until an agent is listening. Click to see how to start one."
              : "Agents can read and write this board while this tab is open. Click for setup."
      }
      onClick={onOpen}
    >
      <span className="agent-chip-dot" />
      {fresh && "✦ "}
      {label}
    </button>
  );
}
