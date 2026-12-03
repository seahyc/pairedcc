import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { DOCK_BELOW } from "../src/ask-rules";
import { SLID_PAN, UNDER_MIN_W } from "../src/comment-spot";

// Item 298: the working spec's implemented sections, README and AGENT_API after the PRs merged from
// #335 to #356 (#357 is still open and updates the docs itself). One check per PR that changed what
// a person or an agent sees. Skipped: #337 (the previous docs sync itself; named in the Checks line
// rather than checked), #338 (a browser check's undo assertion only; no product change) and #339
// (a scorecard re-measure; measurement output only, no code changed).
const spec = readFileSync(new URL("../../../docs/canvas/working-spec.md", import.meta.url), "utf8");
const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
const api = readFileSync(new URL("../AGENT_API.md", import.meta.url), "utf8");
const apiLine = (start: string) => api.split("\n").find((l) => l.startsWith(start)) ?? "";

describe("the working spec after #335 to #356 (item 298)", () => {
  it("#335: a comment on an option in a row goes under it when the spot beside slid under the next", () => {
    expect(spec).toMatch(new RegExp(`option in a row[^\\n]*under that option[^\\n]*${SLID_PAN} px[^\\n]*#335`));
  });
  it("#336: Enter on a selected card puts the caret at the end, wherever the pointer rests", () => {
    expect(spec).toMatch(/Enter on a selected card[^\n]*caret at the end[^\n]*wherever the pointer[^\n]*#336/);
  });
  it("#340: an answer to a question written under a folded line sits under that question", () => {
    expect(spec).toMatch(/folded line[^\n]*answer[^\n]*under (that|its) question[^\n]*#340/);
  });
  it("#341: the selection bar takes the first clear place of above, under, right and left", () => {
    expect(spec).toMatch(/selection bar[^\n]*under, right (and|or) left[^\n]*clear[^\n]*#341/);
  });
  it("#342: on a phone with no clear place the bar docks above the undo and zoom bars", () => {
    expect(spec).toMatch(new RegExp(`under ${DOCK_BELOW} px[^\\n]*docks just above the undo and zoom bars[^\\n]*#342`));
  });
  it("#343: N then Enter in a short window goes straight under the last card", () => {
    expect(spec).toMatch(/short window[^\n]*straight under[^\n]*#343/);
  });
  it("#344: on a phone a comment under an option is no wider than the room beside the view's edge", () => {
    expect(spec).toMatch(new RegExp(`no wider than the room[^\\n]*never under ${UNDER_MIN_W} px[^\\n]*#344`));
  });
  it("#345: a card written in focus joins the focus", () => {
    expect(spec).toMatch(/joins the focus[^\n]*#345/);
  });
  it("#346: O counts a decided thread once, as settled", () => {
    expect(spec).toMatch(/O counts a decided thread[^\n]*once, as settled[^\n]*#346/);
  });
  it("#347: on a phone the held answer goes under the guess and both are shown on commit", () => {
    expect(spec).toMatch(/held behind a guess goes under the prompt[^\n]*#347/);
  });
  it("#348: an answered question's state line is cut to the lines that fit above its own answers", () => {
    expect(spec).toMatch(/state line[^\n]*lines that fit[^\n]*own answers[^\n]*#348/);
  });
  it("#349: deleting a question takes its untouched answers in the same undo step", () => {
    expect(spec).toMatch(/[Dd]eleting a question[^\n]*answers[^\n]*same undo step[^\n]*#349/);
  });
  it("#350: N then Enter after an answered question keeps its column", () => {
    expect(spec).toMatch(/straight down the column[^\n]*#350/);
  });
  it("#351: after Check me on a settled thought, the thought comes into view to compare", () => {
    expect(spec).toMatch(/settled thought[^\n]*comes into view[^\n]*#351/);
  });
  it("#352: a place for the bar that meets the undo and zoom bars is not clear", () => {
    expect(spec).toMatch(/meets the undo and zoom bars is not clear[^\n]*#352/);
  });
  it("#353: a card sent again gives the agent its earlier answers with their marks in history", () => {
    expect(spec).toMatch(/already answered again[^\n]*earlier answers[^\n]*`history`[^\n]*`mark`[^\n]*#353/);
  });
  it("#354: pasted text on a phone is no wider than the visible board", () => {
    expect(spec).toMatch(/[Pp]asted text wider than the visible board[^\n]*#354/);
  });
  it("#355: the dock never covers the selection itself", () => {
    expect(spec).toMatch(/dock[^\n]*clear of[^\n]*the selection itself[^\n]*#355/);
  });
  it("#356: unfolding a thread pushes down what was written in its room, and folding brings it back", () => {
    expect(spec).toMatch(/[Uu]nfold[^\n]*pushed down[^\n]*same undo step[^\n]*fold[^\n]*#356/);
  });
  it("the Checks line says the previous sync (#337) brought the spec up to #334", () => {
    expect(spec).toMatch(/brought up to #334 by #337/);
  });
});

describe("README after #335 to #356 (item 298)", () => {
  it("says where the selection bar goes and when it docks on a phone", () => {
    expect(readme).toMatch(/^- The selection bar[^\n]*clear[^\n]*dock/m);
  });
  it("says Enter opens a selected card with the caret at the end", () => {
    expect(readme).toMatch(/Enter on a selected card[^\n]*caret at the end/);
  });
  it("says unfolding a thread pushes down what was written under its line", () => {
    expect(readme).toMatch(/unfold[^\n]*pushed down/);
  });
  it("says O counts a decided thread once, as settled", () => {
    expect(readme).toMatch(/decided thread[^\n]*once, as settled/);
  });
});

describe("AGENT_API after #335 to #356 (item 298)", () => {
  it("#353: the history row gives a re-sent card's earlier answers with their marks", () => {
    const row = apiLine("| `history` |");
    expect(row).toMatch(/sends a card that was already answered again[^|]*earlier answers[^|]*`mark`/);
  });
  it("#340: an answer keeps clear of what is shown and of folded lines, not of what a fold hid", () => {
    expect(api).toMatch(/folded thread's line is in the way and the cards it hid are not[^\n]*under that question/);
  });
  it("#349: deleting a question can take an agent's answers with it", () => {
    expect(api).toMatch(/deletes a question[^\n]*answers[^\n]*(go|gone)/);
  });
  it("#356: the folded-threads bullet says what an unfold moves", () => {
    expect(apiLine("- **Folded threads:**")).toMatch(/unfolds a thread[^.]*pushed down[^.]*same undo step/);
  });
});
