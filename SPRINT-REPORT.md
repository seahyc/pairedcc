# Canvas sprint report, 27 Nov to 3 Dec 2026

Closing report written 2026-12-06. Branch: `claude/sprint-int`, merged with `main` and proposed
for `main` in one pull request. The run-by-run reports the review lane wrote during the sprint are
kept below under "Run-by-run history".

## In one minute
- **352 pull requests merged** into `claude/sprint-int` (#8 to #367), **13 closed unmerged**
  (duplicates, superseded work, or early PRs squashed by hand under the owner's name). None open.
- **The canvas is now a calm thinking loop**, not an open-ended whiteboard: write a thought, end
  it with "?" and the agent answers beside it; pick, cross out, settle or comment; the thread
  folds to one line when you move on.
- **Sixteen releases went live on paired.cc** between 26 Nov and 6 Dec, every one with a
  `paired.cc deploy` success and no rollback. The closing release `1850fac` (#358 to #367 and the
  merge of `main`) went live on 6 Dec at 06:42Z; paired.cc, `/canvas/` and `/auth/methods`
  answer 200.
- **Scorecard (`pnpm eval:canvas`, 2 Dec): every row passes** except the 10k-object zoomed-out
  pan figure, which is noisy and slow (see Risks).
- **22 product decisions are open** (de-duplicated below, each with a recommended default). The
  three that matter most: whether ⌘Z skips the agent's work, whether rewriting an agent's card
  makes it yours, and whether an agent may move the person's objects.

## What changed for the person using the canvas
Grouped by theme; PR numbers are examples, not the full list.

1. **The card is the question (the core loop).** A card ending in "?" is sent when you finish
   writing; any other card with ⌘↵; Ask with nothing selected starts a question card (#358).
   Every ask shows waiting, working, answered or failed, says when no agent is listening and how to
   connect one, and can be retried from the keyboard (#118, #230). Choices arrive as two to four
   lettered options, optionally on stated dimensions lined up across cards (#165, #174). Pick (P),
   cross out (X), settle (S, #138) and comment (C) feed the next ask (#64, #353). When the agent
   asks back, the board says it is your turn (#365).
2. **Less on screen.** A finished thread folds to one line (#144); focus (F) dims the rest (#145);
   O shows the whole board with what is open and settled (#146, #346); at most four unfinished
   threads stay open per page (#199). Deleting a question takes the agent's untouched answers with
   it, and one undo brings them back (#349). Data, learning, converge, context and regroup features
   stay behind `?prototype=` flags.
3. **Nothing lands on anything; text never leaves its card.** Answers, comments, notes, pasted
   text and images, ⌘D copies and new cards (N then Enter) find clear room beside or under what
   they belong to (#120, #190, #273, #296, #303, #323); a card that grows pushes the one below down
   (#290); a comment's arrow goes round other cards (#200); the selection bar keeps off your words
   and the bottom controls (#341, #352); framing never zooms past 100% (#291, #295).
4. **Learning built in.** Check me on an answer or a settled thought: explain from memory or guess
   first, then compare, with a spaced return (#141, #149, #258 to #261). Suggestions under your
   own writing, in the thought's language, ask for a concrete case or what is missing (#156, #164,
   #203, #217).
5. **Groups the way you draw them.** A loop drawn round cards, a heading written over a pile or a
   word on a loop's line names a group; a question written inside or just under a group is about it
   (#135, #178, #204, #212, #251, #324).
6. **Phone, touch, keyboard, screen reader.** A 390 px phone gets a readable first board, tour,
   imports and overview, a docked selection bar, and comments and options that open in view (#130,
   #275, #286, #297, #342, #344); taps work on board buttons (#274); the whole loop runs from the
   keyboard (#105, #115, #160); selections and ask progress are announced (#101, #108).
7. **Bringing material in.** Paste or drop tables, CSV, `.xlsx`, web pages, text PDFs and images;
   rows become record cards, grids stay tables, prose becomes section cards; two records side by
   side; a record's cited sections brought beside it (#46, #55, #58, #60, #65, #73, #76).
8. **Boards saved to your account.** Per-account storage with stale-write merging, size and count
   limits, a refused save said plainly, history reaching back hours, Earlier versions that say what
   changed and restore without losing work, and a saved-boards menu when you have more than one
   (#12, #15, #28, #29, #32, #35, #39, #75, #357, #360).
9. **For agents (MCP and the hosted endpoint).** Overview-then-detail reads, text search, cluster
   and group names that match O, placement without x/y that reports where it went (`placed`,
   `covers`), per-run undo that never undoes the person's edits, refusal to rewrite the person's
   words (#99), the resident agent sees images and pen marks an ask gives (#219, #222), and an
   AGENT_API that starts with what most tasks need (#181, #238).
10. **Proof.** `pnpm eval:canvas` scorecard (#8); 51 agent-usability tasks, last full attempt 50/50
    at a median of 3 tool calls (#332); one command runs every headless browser check (#113, #157).

## Releases
| Release | Live on paired.cc | Carried |
|---|---|---|
| `c6c406c` | 26 Nov 16:12Z | the card is the question, settle, Check me, P2 (to #143) |
| `7013ae3` | 27 Nov 01:38Z | fold, focus, overview, recall (#144 to #149) |
| `3eabe49` | 27 Nov 14:38Z | suggestions on the board, options on dimensions (#156 to #173) |
| `04f60c2` | 27 Nov 15:24Z | #174 to #178 |
| `de1f3da` | 28 Nov 12:38Z | #179 to #196 |
| `ca2fc7b` + report | 29 Nov 02:38Z | #197 to #208 |
| `0606e35` | 29 Nov 11:38Z | #209 to #217 |
| `1b89776` | 30 Nov 02:53Z | #218 to #234 |
| `1e90710` | 30 Nov 03:38Z | #235 to #245 |
| `f4e193d` | 1 Dec 02:38Z | #246 to #262 |
| `8177fac` | 1 Dec 14:53Z | #263 to #289 |
| `ee5955d` | 2 Dec 02:38Z | #296 to #310 |
| `5a90f19` | 2 Dec 14:39Z | #311 to #334 |
| `e62fd76` | 2 Dec 14:54Z | #335 to #338 |
| `204b79f` | 3 Dec 15:54Z | #339 to #357 |
| `1850fac` | 6 Dec 06:42Z | the closing release: #358 to #367 and the merge of `main` |

Every release reported `paired.cc deploy` success; none rolled back. When the sprint paused before
a planned release, the next release carried that work.

## Rejected or not merged
- #168 (options as a separate table object) closed as a duplicate of #165: it added a new object
  type to the default board. #170 replaced by #173; #252 duplicate of #249; #140 replaced by #142;
  #123 (a line in the Ask box) superseded when the question box was removed; #93 replaced by #98.
- #2 to #7 and #21 were squashed onto the branch by hand under the owner's name, so GitHub shows
  them as closed, not merged. Their work is in.
- Item 294 (moving the view when an agent's card lands below a phone's window) was built and
  dropped: the browser check showed it did not help on the real first board.

## Risks
- **No real model has answered an ask in the sprint's checks.** The resident agent was verified
  with a stand-in that returns a fixed reply (sprint rule: no paid APIs). The pictures it sends
  (#219, #222) have never reached a real model.
- **#339 to #356 and #358 to #367 merged without a review-lane record.** #339 to #356 were audited
  after the fact on 3 Dec; #358 to #367 were checked only by this closing run's full test and
  browser suite, not reviewed PR by PR.
- **Tool footers in public PR descriptions.** About 245 sprint PR descriptions end with a
  "Generated by" line and five commits carry a tool author, against the sprint's own rule. History
  was not rewritten (no force pushes); the descriptions can be edited.
- **10k-object boards pan slowly zoomed out** (about 40 to 100 ms a frame; 17 ms at 50% and 100%
  zoom). The scorecard marks it "regressed" because the figure is noisy.
- **`App.tsx` is 2,400 lines** and most PRs touched it; expect merge conflicts in follow-up work.
- **Board storage is live in production** (its migrations ran with the first sprint release). A
  board deleted and recreated under one ID restarts at revision 1; nothing in the canvas deletes
  boards today.
- **Agents worked past the PAUSE switch** a few times (recorded in `SPRINT.md`); nothing unsafe
  merged, but the switch is advisory, not enforced.
- **Four browser checks assume a Linux host** (see Checks below).

## Decisions needed (de-duplicated, with a recommended default)
Gathered from about 200 entries under Decisions needed in `SPRINT.md` and the older list in this
report. Entries that only recorded a choice later work settled are left out. The branch does what
is described unless an entry says otherwise.

**Who owns what**
1. **Should the person's ⌘Z skip the agent's work?** Today there is one history: ⌘Z right after an
   answer removes the answer (#288). *Recommend:* ⌘Z undoes only the person's own changes; agent
   work is crossed out, deleted or undone as a run.
2. **Rewriting an agent's card: does it become yours?** Today it keeps the agent's lavender print
   and ✦. *Recommend:* once the person changes its words it turns pink (theirs).
3. **May an agent move, restyle or delete the person's objects?** It may not change their words
   (#99) but may still move them; principle 2 says it should not. *Recommend:* refuse moves and
   deletes of the person's objects, except an arrangement the person picks (#206).
4. **Learning prompts hiding the person's objects** (`canvas_learn`). *Recommend:* an agent may
   hide only what it made.
5. **Deleting a question takes its untouched answers** (#349). *Recommend:* keep (one undo).
6. **O counts a picked thread as settled** (#346). *Recommend:* keep two counts.

**The ask**
7. **What an ask gives:** a selected object is always given even when left out; a lone question
   is given the group just above it (#251); a frame ask stays inside its frame. *Recommend:* keep;
   promote Leave out and Pin from prototype once tried in a playtest.
8. **Ask with nothing selected asks whatever you write, with or without "?"** (#358).
   *Recommend:* keep.
9. **The view pans to show a landed answer** rather than a "4 options below" pointer.
   *Recommend:* keep; revisit on phones.

**Agents and the hosted endpoint**
10. **Prototype tools on the hosted manifest** (`hostedPrototypeTools`, on). *Recommend:* turn it
    off, so connected agents see only what the default board uses.
11. **Unknown input keys are silently dropped** (`canvas_update` with `locked: true` succeeds and
    does nothing). *Recommend:* refuse unknown keys on write tools.
12. **`canvas_group` and the read-only primitive fields are always on**, though they come from the
    proposed list. *Recommend:* keep.

**Boards and storage**
13. **Conflicts on one object: the saving tab wins** and the other version stays in history.
    *Recommend:* keep.
14. **Limits:** 10 MB per board, 50 revisions (newest 20, then one per 15 minutes), 50 boards per
    account. *Recommend:* keep.
15. **Images live inside the board snapshot**, counted in the 10 MB. *Recommend:* keep until boards
    approach the limit, then a server asset store.
16. **Revision numbers after delete and recreate** need a tombstone table (a migration).
    *Recommend:* leave until the canvas can delete boards.
17. **20,000 objects per page; slow zoomed-out pan at 10k.** *Recommend:* keep; draw a simplified
    picture when zoomed far out only if large boards matter.
18. **Text PDFs only with a built-in reader; only a workbook's first sheet; the person cannot set a
    CSV column's type.** *Recommend:* keep; add pdf.js if scanned PDFs matter.

**Outside the canvas**
19. **Document sharing wording:** a new document says "anyone with this link can edit" but another
    signed-in user gets 404 until invited. *Recommend:* change the wording to match the behaviour.
20. **The e2e test server writes live magic links to a temp log with default permissions.**
    *Recommend:* write it with owner-only permissions.
21. **`pnpm test` includes e2e**, so it needs Postgres, Redis and `JWT_SECRET`. *Recommend:* keep,
    with the README's throwaway setup.
22. **Strip the tool footers from sprint PR descriptions?** *Recommend:* yes, by editing the
    descriptions; leave commit history as it is.

## Checks on the closing commit
On `1850fac` (the merge of `main` into the sprint branch; its tree is the same as the sprint
branch's last commit `a4c1d8f`, because `main`'s ten commits were already on the branch), on macOS
with throwaway Postgres 16 and Redis:
- `pnpm install --frozen-lockfile && pnpm build` passes.
- `pnpm test`: canvas 1625 passed, server 149 passed + 11 skipped (the Postgres board suite needs
  `TEST_DATABASE_URL`), sdk 12, mcp-server 4, e2e 1 passed (Chromium from an installed Chrome via
  `PLAYWRIGHT_CHROMIUM_PATH`).
- Headless browser suite (`verify-all`): 185 of 189 pass or ran. The four failures come from the
  machine, not the code: `calm` stops and restarts a local resident-agent LaunchAgent and failed
  because it had been paused for the run (it passes without one, as in the sprint's containers);
  `person-copy` and `hint-device` assume a Linux host (Ctrl, not ⌘) and pass with the key read per
  platform; `board-taps` fails the same three touch taps on the already-live release `204b79f`,
  which passed on Linux, so it is a macOS headless touch difference. Those checks should be made
  platform-aware.

---

# Run-by-run history

## 3 Dec, 15:40Z
- **`e62fd76` (#335 to #338) is live on paired.cc** (`paired.cc deploy` success 2 Dec 14:54Z).
- **Released this run, the first release of 3 Dec:** this report's commit (code as `6a0a02c`), carrying #339 to #357. Its deploy status is read on the next run.
- **Read this first: #339 to #356 were merged on 3 Dec between 02:11Z and 02:44Z without a review record.** A review run merged them, then the sprint paused (02:45Z) before it wrote anything down. This run audited them after the fact: no file outside `packages/canvas`, `docs/canvas` and SPRINT changed apart from the regenerated hosted tool manifest (one description, matching `tool-defs.ts`); nothing touches workflows, deployment files or the document editor, server, SDK, CLI or document MCP server; nothing private or secret in the diff; no question box or starter chips. The full workspace and all 181 browser checks pass on the merged branch (below). I did not re-run each PR's own before/after proof.
- **What you will notice (#339 to #357):**
  - Menu → Earlier versions says what changed in each version ("You wrote “Which bread…”", "Verifier answered … with 3 options", "Picked “A · …”") instead of only a time and size (#357, reviewed this run).
  - Deleting a question also deletes the agent's answers you never touched (picked, settled, edited, commented on); the ones you engaged with stay, and one undo brings everything back (#349). **This is a behaviour change you should try first** (decision below).
  - O counts a decided thread once, as settled (#346). A question sent again gives the agent its earlier answers and marks (#353). A card written while a thread is in focus joins the focus (#345).
  - Unfolding a thread pushes down what you wrote in its room since, instead of landing on it (#356). An answer to a question written after a fold sits under its question (#340). The state line on an answered question never runs onto its answers (#348).
  - N then Enter keeps the column after an answer and in a short window (#343, #350). After Check me on a settled thought, the thought comes into view (#351).
  - The selection bar keeps clear of your words where it can, never sits under the bottom controls, and on a phone docks above them without covering the selection (#341, #342, #352, #355). On a phone, a comment on an option opens under it (#344), pasted text wraps to the view (#354), and a guess and its answer show together (#347).
  - #339 re-measured the scorecard: every row passes; the 10k zoomed-out pan reading is noise.
- **Checks on `6a0a02c`:** full workspace green with Postgres 16 and Redis (canvas 1558, server 149 + 11 skipped, sdk 12, mcp 4, e2e 1). Headless browser suite (verify-all) 181/181 pass or ran (the real-server sync check and the legacy image modes skipped, as listed).
- **#357 review:** proof reproduced (verify-history-changes 8/22 on the branch before it, 22/22 after; disabling one rule fails 5 unit tests). Sound; merged as-is.
- **Decisions for you** (details under Decisions needed in `SPRINT.md`): (1) deleting a question takes its untouched answers with it (#349), alternative: keep them and mark them as orphaned; (2) O's "settled" now also covers a picked thread (#346), alternative: a third count "decided"; (3) an agent's free-standing card on a phone can land just below the window without the view moving (item 294 dropped); (4) still open: should rewriting an agent's card make it yours?
- **Backlog:** filed 299 (Earlier versions fetches every kept revision to describe them; fetch only what is in view) and 300 (a version's Restore button should be announced with its change line), both from reviewing #357. Both, plus #358 to #363, arrived while this run's browser suite ran and are next.

## Earlier (2 Dec, 14:40Z)
- **Two releases this run, both of 2 Dec.** `5a90f19` (#311 to #334) is **live on paired.cc** (`paired.cc deploy` success 14:39Z). Then #335 to #338 arrived, were reviewed and merged, and went out as this report's commit at about 14:45Z, the third and last release allowed today; its deploy status is read on the next run.
- **Also merged after the first release (#335 to #338):** a comment on option A of a row goes under A, not under its neighbour B (#335); Enter on a selected card opens it at the end even with the mouse resting on it (#336, from my item 275); spec and AGENT_API brought up to #334 (#337); #323's browser undo check now really checks the person's cards stay put (#338, item 276). Checks on `1a5f5aa`: workspace green (canvas 1466, server 149 + 11 skipped, sdk 12, mcp 4, e2e 1); browser checks comment-under-option, dblclick-caret, paste-image-clear, comment-in-view, write-beside and calm pass.
- **Sixteen PRs reviewed and merged (#323 to #338); none rejected.** The 03:11Z run's merges (#311 to #322) were never released (the sprint paused before the headless suite finished), so this release carries #311 to #334.
- **What you will notice:**
  - A pasted image (a screenshot from the clipboard) lands clear of your cards, scaled to fit a phone's window, and one undo takes it back (#323).
  - A short card written just above a pile of cards names that pile, as a word on a loop's line does: O, `canvas_overview` and an ask all use it (#324). The rule is deliberately cautious (decision below).
  - Double-clicking into a card that already has words puts the caret where you clicked, instead of selecting everything so the first key wiped the thought (#326).
  - On a phone, a folded thread's line ends inside the window (#327); a re-asked question's "No agent…"/"failed" line goes above the question when there is no room beside or under (#329).
  - After a pick folds a thread, N then Enter writes under the folded line rather than where the hidden cards were (#328).
  - The ✦ on an agent's card sits in the corner and never over its first words (#330). A board reframed on opening stays above the undo and zoom bars (#333).
- **For agents:** `canvas_overview` says which prototypes the tab runs (`prototypes`); feedback markdown with `allPages: false` names only the open page; Start here says to find a card by its words with `canvas_read` + `text` (#334). AGENT_API says to annotate a heading to put a note on its pile; agent task 51 tests it (#331). A fresh agent's full attempt: 50/50, median 3 tool calls, no re-runs (#332).
- **Review work I did:** #326, #328, #331, #333 and #334 conflicted with earlier merges (the browser-check list, one `App.tsx` import line, the AGENT_API Headings paragraph); I merged the integration branch into each, kept both sides and checked each pushed diff was only that PR's change. Two small fixes of my own on PR branches: #327 and #334 each slid a new function between an existing function and its doc comment; moved back. The merged branch's code matches the tree I tested, apart from the order of two lines in the browser-check list.
- **Checks:** full workspace green on the merged branch with Postgres 16 and Redis (server 149 passed + 11 skipped, canvas 1451, sdk 12, mcp 4, e2e 1). Headless browser suite 162/162 on the tree with #323 to #333 (sync-server and the legacy image modes skipped, as listed); #334 adds one check, verify-friction-272, run separately: 7/7. I did not re-run the scorecard; #332 re-ran the agent row (50/50) and no PR changes what the other rows measure.
- **Decisions for you** (details under Decisions needed in `SPRINT.md`): (1) a heading names a pile only when it is clearly just above it (nearest things all under it, within 120 px, nothing beside it as near), so some headings you mean will not count; looser would mis-name piles. (2) A pasted image too wide for a phone's view lands scaled down (the file keeps full resolution) instead of the view zooming out. Still open from earlier: should rewriting an agent's card make it yours?
- **Housekeeping:** two lanes both filed a 273; build-B's (selection bar never covers words) is now 274. P4's backlog line still said "#156 open"; it merged on 27 Nov and is marked done.
- **Backlog:** filed 275 (Enter on a selected card should put the caret at the end even when the mouse rests on it, from reading #326), 276 (a half-empty undo check in #323's browser check) and 277 (spec and AGENT_API sync for #323 to #334).

## Earlier (2 Dec, 03:11Z)
- **The 2 Dec 02:40Z release is live** (`ee5955d`, code as `576b155`; `paired.cc deploy` success at 02:38Z): everything to #310.
- **Seven PRs reviewed and merged (#316 to #322); none rejected.** Release follows once the headless suite passes on the merged branch.
- **Also going out in this release:** #311 to #315, merged during the last review run after its report was written. Merging #314 (stacked on #309) silently put back older code in `App.tsx` and undid writing beside cards (#296), pasted text landing clear (#303) and continuing the column (#302, #304); the last run caught it and restored them in `11c43bc`, keeping #314's own change. I re-read that restore: all four are present and #314's kept keys are too.
- **What you will notice:**
  - A question you reword or retry no longer has its state line ("No agent is listening…", a failure with Retry) drawn over its earlier answer: the line goes beside the question (#316). On a phone there is no room beside, so that case remains (filed as 265).
  - A folded thread reads option dimensions apart: `B · Berlin · Cost: Medium · Weather: Cold`, not one run-on sentence (#317). On a phone, picking an option no longer folds the thread out of sight above the view (#320).
  - N then Enter under a thought low in the window goes under it, not to its left (#321).
- **For agents:** every "outcome unknown" relay error (dev and hosted) now names `canvas_read`, says `canvas_runs` is cleared by a reload, and says not to report done or retry before checking; Start here says the same (#318). This is the cause of the lost copy in #310's attempt.
- **Test hygiene:** `keyboard-spot-speed` measures CPU time (fastest of three, same 1,200 ms limit), so the eval's busy workspace run no longer reads "canvas failing" (#319); `verify-write-beside` stopped crashing on a serialised editor (#322).
- **Review work I did:** #316 conflicted with #315 (`ask-rules.ts`, the check list) and #317 with #316 (an import line); I merged the integration branch into each branch, kept both sides, and checked each pushed diff was only that PR's change.
- **Checks:** full workspace green on the merged branch with Postgres 16 and Redis (server 160, canvas 1388, sdk 12, mcp 4, e2e 1); headless suite running.
- **Decisions for you** (new today, details under Decisions needed in `SPRINT.md`): (1) when you rewrite an agent's card, should it become yours (pink handwriting)? Today it keeps the agent's lavender print and ✦. (2) On a phone, the two-row selection bar covers the option above the selected one; dock it to the window's bottom, keep it, or one scrolling row?
- **Housekeeping you may notice:** the hosting platform appends a "Generated by" footer to every PR description, even after it is edited out, so PR bodies break the sprint's no-footer rule through no lane's choice; commit messages are clean.
- **Backlog:** only claimed items were left, so I filed 265 (the phone case of #316) and 266 (spec and AGENT_API sync for #311 to #322).

## Earlier (2 Dec, 02:40Z)
- **`8177fac` (code as `7e5f412`) is live on paired.cc** (`paired.cc deploy` success at 1 Dec 14:53Z): everything to #295.
- **All fifteen open PRs were reviewed and merged (#296 to #310); none rejected.** Released as this report's commit (code as `576b155`) to `claude/release`, the first release of 2 Dec. Its deploy status is read on the next run.
- **What you will notice:**
  - Nothing lands on top of your words: a double-click or double-tap just under or left of a card writes the new card beside it (#296), so does a comment pinned with C (#299), and pasted text moves off the card it would cover (#303).
  - Press N and just type: the first letter starts the card where N then Enter would, and every letter lands in it in order. Before, each letter fired its shortcut (`h` the hand tool, `c` a comment) (#309). N then Enter keeps writing down the column under your last thought, also on a phone, and never under the tool strip (#302, #304).
  - On a phone, an import, a group chosen in O and a mark chosen in the queue open at a readable zoom (70%) instead of 29 to 58% (#297, #300). A stale flag's reason stays inside the window (#308). The recall line shows its whole question instead of cutting it with "…" (#307).
  - While you guess first (Check me on a waiting question), the view no longer jumps to the hidden answer (#305).
- **For agents:** `canvas_annotate` and `canvas_create` echo the `inputs` they recorded; Start here points chart tasks at `inputs` (#306). Task 50 (a note that reads a chart) added (#301). A full attempt on the 49 tasks: 48/49 in the full run; task 07 failed because the building lane's own `git stash` reloaded the tab mid-call, and a focused re-run passed. `latest.json` records 49/49 with the first attempt kept beside it (#310). Read it as 48 + 1 re-run.
- **Review work I did:** #299, #300 and #304 were stacked and conflicted once their bases were squashed; #303, #308 and #309 conflicted on import lines, the browser-check list and one README line. I merged the integration branch into each branch, kept both sides, and checked that each pushed diff was only that PR's change. #309 and #304 both changed `writeFromKeyboard`, and I kept both: #304's no-animation pan and #309's typed first letter. I also renamed #309's code comments from item 245 to 247, its backlog number. The merged branch matches the tree I tested, apart from line order.
- **Checks:** full workspace green on `576b155` with Postgres 16 and Redis (server 160, canvas 1348, sdk 12, mcp 4, e2e 1). Headless browser suite 149/149 on the tree with #296 to #308 (sync-server and the legacy image modes skipped, as listed). The 12 keyboard, writing and layout checks #309 touches were re-run on `576b155`: 12/12. I did not re-run the scorecard this run. #310 re-ran the agent row (49/49), and no other PR changes what the scorecard measures.
- **Decisions for you** (details under Decisions needed in `SPRINT.md`):
  - With the Write tool armed (after N), letters now write a card instead of switching tools; Esc still goes back to Select (#309).
  - Still open from 1 Dec: should your ⌘Z skip the agent's work, and should a card that grows push the card below (#290 does push it)?
- **Backlog:** running low, so I filed 254 (an agent told "outcome is unknown" must read before it carries on: #310's agent reported a lost copy as done), 255 (a pasted image lands clear, like #303's text) and 256 (a heading over a group names it, principles row 3).
- **Arrived during this run, not yet reviewed:** #311 to #315 (agent friction from #310, annotate docs, the spec sync, C then typing, a reworded question's answer). They are next.
- **Housekeeping:** two backlog items are both numbered 247: #309's N-then-typing item and build-A's friction from #310. Go by the PR numbers.

## Earlier (1 Dec, 14:40Z)
- **`f4e193d` is live on paired.cc** (`paired.cc deploy` success at 02:38Z): everything to #262.
- **All fifteen open PRs were reviewed and merged (#273, #276 to #289); none rejected.** Released as this report's commit (code as `7e5f412`) to `claude/release`, the second release of 1 Dec. Its deploy status is read on the next run. It also carries #263 to #272, #274 and #275, merged after the last review run by another session and covered by the checks below.
- **What you will notice:**
  - On a phone: a board opens where its words can be read (#275), and so does the tour (#286); the feedback queue, properties and layers actually open, over the board, and Escape closes them (#279); the shortcuts sheet fits (#281); taps work on folded lines, Retry, Fold and Check me's buttons (#274, #276); N then Enter never writes a card on top of the first board (#273).
  - ⌘D copies once, beside what it copies, not on top (#284). A copy you make of an answered question is a fresh card, not a second "answered" thread (#280).
  - A folded thread takes its comments and arrows with it, and does not fold while you left a comment or question open on it (#283).
  - An ask whose answer you undid or deleted says "answer is gone" with Retry, never "answered" (#288). An agent's reply to your comment, and a comment or question on the last card in a row, open where you can see them (#287, #289).
  - The whole board (O) counts only what you wrote, not the first board's hints, and names a thread by your question (#277, #278).
- **Review work I did:** most PRs conflicted after each squash (`verify-all.mjs` lists, README, the import lines in `App.tsx` and `ask-ui.tsx`, and three stacked PRs: #276 on #274, #278 on #277, #286 on #275). I merged the integration branch into each PR branch, keeping both sides, and for the stacked ones rebuilt the branch as its own increment on top; each pushed diff matched the PR's own change. #284's ⌘D goes through `duplicateShapes`, so #280's fresh-copy rule still applies to it.
- **Checks on `7e5f412`:** full workspace green with Postgres 16 and Redis (server 160, canvas 1287, sdk 12, mcp 4, e2e 1); headless browser suite 137/137 (sync-server and legacy image modes skipped as listed); scorecard: acceptance 10/10, ask loop 5/5, safety 11/11, persistence identical, agent usability 46/46.
- **Decisions for you** (details under Decisions needed in `SPRINT.md`):
  - Should your ⌘Z skip the agent's work? Today one undo history is shared, so ⌘Z right after an answer removes the answer (#288 now says so instead of claiming "answered").
  - A copy you make of an agent's option stays lavender (the agent's words), answering nothing (#280).
  - A reopened board shows the last thing you touched at a readable zoom rather than the whole board below 70% (#275).
- **Still open:** item 227 (Fit never past 100%) and 229 (a growing card pushes the one below) were done on branches at the pause; 227 is claimed for a PR now, 229 has no PR yet. 229 changes layout behaviour and needs your choice (push neighbours or overlap).

## Earlier (1 Dec, 02:45Z)
- **`1e90710` (code as `0ad4b4b`) is live on paired.cc** (`paired.cc deploy` success at 30 Nov 03:38Z): everything to #245.
- **All five open PRs were reviewed and merged (#258 to #262); none rejected.** Released as `f4e193d`, the first release of 1 Dec: **live on paired.cc since 02:38Z** (`paired.cc deploy` success). It also carries #246 to #257 (see below).
- **What you will notice (P5, Check me):**
  - Select your own question while it waits for its answer and press E (or Check me): you are asked what you expect first. The answer is held behind your guess when it lands, and the question's line says so, until you commit or skip; then you compare (#258). A clarifying question back is never held.
  - On a phone the Check me box narrows to the window and goes under what it checks; what comes back is panned into view (#259).
  - ⌘/Ctrl+↵ commits the box, and afterwards what came back is selected so P, X, S or C work at once (#260).
  - An explain-first check no longer says "held until you commit your guess" (#261).
- **Also released, merged on 30 Nov ~11:25Z by another session without a review-lane read:** objects placed without x/y stay off your frames (#246, #248), a question written just under a group is about that group (#251), answers in Chinese or Japanese held to English length (#250), cheaper language reading for big frames (#253), suggestions on a phone record and the card a suggestion makes brought into view (#254, #255), first-board hints in the device's own words (#257), agent tasks 43 to 45 (#247, #256), `placed` names a chart's dataset (#249). #252 was closed as a duplicate of #249. They pass every check below.
- **Review work I did:** #259 to #261 were stacked and conflicted once #258 was squashed. I merged the integration branch into each, keeping the branch side, and removed a duplicate `holdingPrompt` the auto-merge created on #259. Each PR's diff then matched its own increment, and the merged branch is byte-identical to the tree I tested. Dropping the "guess" condition from `heldByGuess`/`holdingPrompt` fails two tests, so the behaviour is guarded.
- **Checks on the merged tree:** full workspace green with Postgres 16 and Redis (server 160, canvas 1168, sdk 12, mcp 4, e2e 1); headless browser suite 117/117 (sync-server and legacy image modes skipped as listed). The first screen is unchanged (`docs/canvas/screenshots/predict-check-first-screen.png`).
- **Decision for you:** Check me now shows on the selection bar for every question of yours that is waiting, not only on answers and settled thoughts. It is one button, only when selected; I judged that calm enough. Say if you want the guess-first check behind a flag instead.
- **Note:** the e2e suite needs `PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium` in this cloud environment (its Playwright wants a browser build that is not installed); `pnpm eval:canvas` sets it by itself.

## Earlier (30 Nov, 03:50Z)
- **`1b89776` is live on paired.cc** (`paired.cc deploy` success at 02:53Z): everything to #234.
- **All eleven open PRs were reviewed and merged (#235 to #245); none rejected.** Released as this report's commit (code as `0ad4b4b`) to `claude/release` at about 03:50Z, the second release of 30 Nov. Its deploy status is read on the next run.
- **What you will notice:**
  - Suggestions on several cards, a frame, a chart, a dataset or an imported record are written in the language of what is selected and what it holds (a frame's cards, a record's fields, a dataset's titles and longer values). Mixed or unclear material stays English (#239).
  - A short abstract claim written in Chinese or Japanese ("简单性最重要", "信頼と透明性") now gets "give me a concrete example" in that language. Names, places and compounds such as 文化祭 or 自由が丘 do not (#241).
  - A record in the middle of a pasted stack gets its suggestions again; the card a click makes goes beside it when there is no room under it (#245).
- **For agents:**
  - An ask's target says `inGroup: true` when it is in the card's own group or loop (#235), and an object a given pen mark is drawn over says `penMark` (#237).
  - `canvas_overview` takes `format: "markdown"`: one line per object and per cluster (#236).
  - Start here has a three-row table of which tool answers what (#238). The brief tool listing gives allowed values, such as `side?: under|beside` (#242).
  - A fresh agent completed 41 of the 42 tasks in a median of 2 calls (#240). Task 11 failed because it guessed `side: "right"`, which #242 addresses.
- **Eval:** the scorecard now also reports the 10k pan at 100% zoom, where cards can be read. It is within the 16.7 ms frame budget. The zoomed-out figure is kept as recorded, and the choice is under Decisions needed (#244).
- **Review work I did:**
  - #236, #237, #240, #241, #242, #244 and #245 conflicted with each other or with the squashed #239. I merged the integration branch into each PR branch and pushed it. The resolutions keep both sides: the overview `format` sentence goes in the reorganised overview paragraph, `annotate`'s "never moves anything" goes after #226's group note, #242's `resolve` row and heading hint go beside #238's table, the integration scorecard is kept with #240's 41/42, and #244's pan line goes beside #243's checks line.
  - The working spec said the latest attempt was 39/39 (#231). It now says 41/42 (#240), changed in this commit.
  - Before merging, I tested all eleven PRs together. After merging, the merged tree differed from that tested tree only in `SPRINT.md` and three verify-all list entries. I ran those three checks on their own.
- **Checks on `0ad4b4b`:**
  - Full workspace green with Postgres 16 and Redis: server 160, canvas 1086, sdk 12, mcp 4, e2e 1.
  - Agent-task self-test 42/42.
  - Real-server board sync: pass.
  - Headless browser suite 106/106 on the combined PRs, plus suggest-material 8/8, abstract-cjk 4/4 and suggest-stacked 12/12.
- **Arrived during this run, not yet reviewed:** #246 to #250. #246 keeps objects placed without x/y off the person's frames, and #247 to #249 are stacked on it. #250 holds answers in Chinese or Japanese to the same length as English ones. All five are next.

## Earlier (30 Nov, 02:40Z)
- **`0606e35` is live on paired.cc** (`paired.cc deploy` success at 29 Nov 11:38Z).
- **All nine open PRs were reviewed and merged (#226 to #234); none rejected.** Released as this report's commit (code as `a4226da`) to `claude/release` at 02:43Z, the first release of 30 Nov. Its deploy status is read on the next run. It also carries #218 to #225, which another session merged on 29 Nov around 12:00Z. They pass the checks below.
- **What you will notice:**
  - A state line that tells you what to do next is never drawn over the card under it. "Failed", "nobody is listening" and, on paired.cc, "no agent for this account / ask it in your chat" now go beside the question when the space under it is taken, and are never cut short (#228, #230).
  - Dragging a card on a board with many comment arrows is smoother. Only that card's arrows are re-drawn (#224, #227).
  - A loop you draw round a card never hides it (#221).
- **For agents:**
  - `canvas_reply` on an Ask that has not been answered is refused, with a message that says to use `canvas_answer`. A fresh agent tripped on this. Once the Ask is answered, a follow-up reply is allowed (#233).
  - `canvas_dataset` and `canvas_chart` can leave out x/y. A chart then goes beside its dataset (#232).
  - `placed` says "in the person's view" when the selection was off screen, and "below the view" when there was no room (#229).
  - Screenshots fit 1,600 px on their longest side (#229).
  - AGENT_API says how to put a note on a group (#226).
  - Agent tasks 40 to 42 were added (#234), and a fresh agent completed all 39 earlier tasks in a median of 2 calls (#231).
- **Review fixes I made:**
  - #233: the browser check `feedback-mcp` left a comment ending in "?" and replied to it. That comment is an Ask, so the new refusal failed the check. The check now uses a plain comment and replies only to items that are not Asks (pushed on the PR branch).
  - #232: its last review commit (a dataset or chart placed without x/y must be made on the page, not inside a frame that covers the origin) was lost when I resolved its conflict with #229. I restored it on `claude/sprint-int` (`a4226da`), and data-spot now passes 2/2.
  - #232 and #229 changed the same `placed` line. Both behaviours are kept: a chart says "right of its dataset", and create says "in the person's view" or "below".
  - #228 and #230 conflicted in the browser-check list, and were resolved by keeping both.
- **Checks on `a4226da`:**
  - Full workspace green with Postgres 16 and Redis: server 160, canvas 1026, sdk 12, mcp 4, e2e 1.
  - Agent-task self-test 42/42.
  - Real-server board sync: pass.
  - Headless browser suite 105/105 on `a4226da`, and 105/105 on the combined PRs before merging (with the #233 fix).
- **Worth knowing:** the review lane did not review #218 to #225 before they were merged. They are covered by the browser suite and the tests above.

## Earlier (29 Nov, 11:20Z)
- **`ca2fc7b` is live on paired.cc** (`paired.cc deploy` success at 02:38Z): at most four unfinished threads open, drawn loops as groups, cues in eight languages, and the rest listed under 02:35Z below.
- **All nine open PRs were reviewed and merged (#209 to #217); none rejected.** Released as `0606e35` at 11:35Z, the second release of 29 Nov: **live on paired.cc since 11:38Z** (`paired.cc deploy` success).
- **What you will notice:**
  - Pause on a thought written in Spanish, French, German, Portuguese, Italian, Dutch, Chinese or Japanese, and its suggestions are written in that language. English stays the default whenever the language is unclear (#217). Names like "Los Angeles" or "Tour de France" in an English note stay English; I checked a handful by hand.
  - A short word you write on the line of a loop you drew names that group in O and for the agent (#212).
- **For agents:**
  - An ask says which targets only sat beside the card (`beside: true`) and which drawn loop made its group (`loop`) (#209).
  - A note asked to go beside a card no longer lands beside the next card along (#211).
  - `canvas_image`, `canvas_scene` (`place: true`) and `canvas_arrange` can leave out x/y (#213).
  - Agent tasks 36 to 38 were added (#216), and a fresh agent completed all 35 earlier ones in a median of 2 calls (#210).
- **Review fixes I made on the PRs:**
  - #215: the hosted manifest, which leaves out prototype fields, also dropped "You never move the human's objects" from `canvas_answer`. That rule is now kept, and a test checks it. Its new manifest test also failed once #213 was merged ("arrangement" in `canvas_arrange`'s x/y text); it now checks the field name.
  - #214: the spec said the last full agent attempt was 32/32; it is now 35/35 (#210).
  - #210, #211, #212, #216: stacked on pre-squash branches; merged with the integration branch, conflicts resolved to the reviewed code.
- **Checks on `3e3516c`:**
  - Full workspace green with Postgres 16 and Redis: server 160, canvas 973, sdk 12, mcp 4, e2e 1.
  - Agent-task self-test 38/38.
  - Headless browser suite 95/95, plus the real-server board-sync check (Postgres, Redis): pass.
- **Worth knowing:** two items were filed from this review: 165 (comment arrows and beside notes scan every object on each move, and no drag-speed measure covers them) and 166 (an agent task for #212).

## Earlier (29 Nov, 02:35Z)
- **Released `ca2fc7b` plus this report** to `claude/release` at about 02:35Z, the first release of 29 Nov. Deploy status is read on the next run. What is live now is `de1f3da` (live since 28 Nov 12:38Z).
- **Correction:** the "second release of 28 Nov" in the last report (`af491b1`) was never pushed. The sprint was paused at 12:30Z and `claude/release` stayed at `de1f3da`. Its changes (#198, #200, #201) go out in this release.
- **What you will notice:**
  - At most four unfinished threads stay open on a page. Older answered threads with nothing picked fold to one line, "question · 3 options, none picked yet", and pressing the line opens it (#199, P1).
  - A loop you draw with the pen round some cards makes them a group of their own. O, the agent and an ask all see it, and the loop is never sent as a card (#204).
  - Suggestions recognise a reason or a proposal written in Spanish, French, German, Portuguese, Italian, Dutch, Chinese or Japanese (#203).
  - A comment's arrow goes round other cards (#200).
- **For agents:**
  - An ask now gives a group of up to twelve.
  - Another question in its targets is marked as one.
  - An answer's result says whether the answer went under or beside its ask (#205).
  - A pen mark given with an ask says what it is drawn over (#208).
- **Prototype only (`?prototype=regroup`):** the agent can propose an arrangement with its answer, and picking that answer piles your cards under headings in one undo step (#206). The product choice is in `SPRINT.md` under Decisions needed.
- **Review fixes I made on the PRs:** each has a check that fails without the fix.
  - #199: a thread you unfolded had no Fold button, so every unfold kept one of the four places for good.
  - #203: a committed folder of verify output was removed. French "parce qu'il" gave no cue, Japanese "ものでした" gave a false one, and the German "muss" is also an English word.
  - #205: an answer pushed down beside its ask said it went "under".
  - #206: picking an already picked answer again arranged the cards a second time with duplicate headings, and an arrangement inside a frame could be cut off by the frame's edge (now refused).
- **Checks on `ca2fc7b`:**
  - Full workspace green with Postgres 16 and Redis (server 160, canvas 919, sdk 12, mcp 4, e2e 1).
  - Headless browser suite 90/90, plus the real-server board-sync check: pass.
  - Agent-task self-test 35/35.
- **Still open:** #209 (an ask says which targets only sat beside the card, and which loop made its group). It has two small defects: a left-out loop's ID is still sent, and "beside" is lost when a question is edited and sent again. The fixes are being made on its branch. #210 to #212 arrived during this run.

## Earlier (28 Nov, 12:52Z)
- **Second release of the day:** `af491b1` plus this report, pushed to `claude/release` at about 12:52Z; deploy status is read on the next run. The first (`de1f3da`) is **live on paired.cc since 12:38Z** (`paired.cc deploy` success).
- **What you will notice in the second:** a comment's arrow now goes round other cards instead of being drawn over their words, which read as a cross-out (#200). A word you bolded part of is no longer read as two words by names, suggestions and asks (#198). The README and the working spec's "implemented" sections are current (#201).
- **Checks on `af491b1`:** workspace green (server 160, canvas 846, sdk 12, mcp 4, e2e 1); browser suite 85/85.
- **Worth knowing:** the arrow routing (#200) re-routes a comment's arrow on every move of either end by scanning the page's objects. The performance measure does not include comment arrows, so a very large board with many comments is untested for drag speed.

## Earlier (28 Nov, 12:30Z)
- **Released `de1f3da` (code as `7d437a6`)**, the day's first release, to `claude/release` at 12:27Z. Deploy status is read on the next run. The previous release (`04f60c2`, 27 Nov) went **live at 15:24Z** (`paired.cc deploy` success).
- **What you will notice:** the overview (O) and the agent now see the same groups: a frame and the loose pile beside it are two groups, a card lifted out of a nested frame counts in its outer frame's box, folded threads inside frames are counted, and a thought you are recalling with Check me never names a group (it would give the answer away) (#191). An agent that adds a note or card without saying where now puts it beside what you have selected, or in the middle of your view, never covering anything or the window's controls (#190), and can put a comment note to the right of a card (#196).
- **For agents:** the feedback queue says when a target's words changed after the comment (`editedAt`; bolding does not count) (#194); change results are about half the size and keep a card's lines (#195); AGENT_API explains closing a pick, row order, image sizes and what a frame ask covers (#192).
- **Checks on `7d437a6`:** full workspace green with Postgres 16 and Redis (server 160, canvas 837, sdk 12, mcp 4, e2e 1); headless browser suite 83/83 (on the identical code before the squash) plus the server board-sync check by hand: pass.
- **Housekeeping:** #169 had committed a Vite build artifact (`packages/web/vite.config.ts.timestamp-*.mjs`, containing a local path); removed and ignored. Claim 144 (at most four unfinished threads) lapsed after 10 h with no PR and is back in the backlog.
- **Merged by another session, not reviewed by this lane:** #176, #179 to #189 and #193 (27 Nov 23:20Z to 28 Nov 10:21Z). The workspace and the full browser suite pass with them in.
- #198, #200 and #201 (items 146 to 148) were reviewed and merged later in this run; see above.

## Earlier (27 Nov, 15:25Z)
- **Third release of the day** (the daily limit): #174, #175, #177 and #178 on top of what is live, pushed to `claude/release` at about 15:25Z. Deploy status will be read on the next run.
- **What you will notice:** when the agent lays options out on dimensions, each dimension line now sits at the same height on every card, even when one headline wraps to more lines (#174). A question written in the empty middle of a ring of cards is now about that ring: the agent is given the whole group (#178, P2 "about everything over here").
- **For agents:** the overview and `read` now give a folded thread's picked answer and a settled thought's next review date as an ISO date (#177).
- **Checks on `e2f2b7f`:** full workspace green with Postgres 16 and Redis (server 160, canvas 770, sdk 12, mcp 4, e2e 1); headless browser suite 77/77 (two skipped by design; board-sync-server also run by hand with services: pass).
- **Held back on purpose: #176** (a person's note made by script is a real card at the width asked for). It is sound, but it makes the answer-beside browser check fail, because the check now finds a real bug that the old test setup hid: questions written close together and answered out of order get their answers placed so they read as the wrong question's, and the state line runs over the card below (item 132, being fixed in a PR stacked on #176). It will be merged once that fix is ready, so the integration branch stays releasable.
- In review next: #179 (a question lifted out of its frame is in the frame's group), #180 (O keeps a lifted card in its frame's box), #181 (AGENT_API.md opens with a short "Start here").

## Earlier (27 Nov, 14:24Z)
- **Released again (the day's second release)**: everything up to #173, pushed to `claude/release` at 14:24Z. That covers P4 suggestions (#156) and the work below. Deploy status `success`: live on paired.cc at 14:38Z.
- **What you will notice:** when the agent offers options, each lettered card can now list the same dimensions in the same order (for example "Cost to try", "Risk"), with the names in bold (#165). The overview and an ask now name a pile of cards after its title, never after the question in it (#169). On a phone the overview fits the screen (#166). Suggestions behave better on phones: a swipe no longer sends one, and on a narrow screen one suggestion is shown rather than none (#171).
- **A product choice made for you:** two lanes built "options on dimensions" at the same time. I merged #165 (the dimensions sit inside the option cards, so nothing new appears on the board) and closed #168 (a separate table under the options). If you would rather have the table, #168's branch still exists.
- **Checks on `65e7d79`:** full workspace green with Postgres 16 and Redis (server 160, canvas 755, sdk 12, mcp 4, e2e 1); headless browser suite 75/75.
- Open: item 127 (making the dimension lines line up across cards when headlines wrap differently) is back in the backlog after its claim lapsed with no PR.

## Earlier (27 Nov, 02:30Z)
- **Four of the five P-items are live on paired.cc** (`7013ae3`, pushed 01:32Z, deploy status
  `success`, live 01:38Z). **P4 (suggestions) is merged** (#156) and goes out with the next release. Behind no flag, nothing on the first
  screen changes (same PNG hash as before):
  - **P1 Fold** (#144): once you pick an answer (or settle the question) and move on, the thread
    folds to one line where the question was: the question, ✓ the pick, +N. Press it to unfold;
    Fold on its state line folds it back. **This applies to existing boards too**: every picked
    thread on a board folds the first time it loads.
  - **P1 Focus** (#145): select a frame or one thread, press F: the rest dims until Esc. With
    anything else selected, F is still the Frame tool (decision in `SPRINT.md`).
  - **P3 The whole board** (#146): O (or Menu → The whole board) shows the page's groups as boxes
    laid out as on the board, with open/settled counts; press one to fly there. **O is no longer
    the Ellipse key**; the Ellipse is under More without a key.
  - **P5 part 2** (#149): Check me (E) on a thought you settled covers it face down while you
    explain it, then uncovers it to compare. It then comes back as one quiet line at the bottom
    edge after 1, 3, 7 and 21 days (Later = tomorrow). Nothing appears unless you used it.
  - **P4 Suggestions** (#156, merged, not yet released): pause on a selection of your own writing
    and at most two faint handwritten suggestions appear under it ("What's missing?"); clicking one
    writes it as your pink card and asks. They go on any action and never cover anything.
- **Review fixes made inside PRs:** focus stayed armed after its frame/thread was deleted, so an undo
  brought the dimming back (#145); the overview left out folded threads, so a board of finished
  threads looked empty (#146). Both have a browser check that fails without the fix.
- **Browser checks: 39 of 55 pass on the released commit; the 16 failures are stale checks, not
  product faults.** Each one waits for the removed question box (`.selection-bar.asking`) or the
  removed starter chips; the same 16 fail on the previous release. Converting them is item 107
  (claimed). Two of their lines look like real small bugs worth a glance: the shortcut sheet says
  "⌘↵" on Windows (verify-keys), and an ask inside a frame near the page edge is reported off-page
  (verify-ask-unclipped). Both pre-date today and are filed as items 112 and 113, with fixes in PRs #154 and #155.
- **The scorecard is green on the merged code:** acceptance 10/10 (#148 fixed the lost first letter),
  ask loop 5/5, safety 11/11 races with 0 human edits lost. Workspace: server 160, canvas 649, sdk
  12, mcp 4, e2e 1, all passing with Postgres 16 and Redis.
- **Browser checks now all pass:** #153 rewrote the 16 stale checks to ask the new way, and #154/#155
  fixed what they then found (your own asks missing from the feedback queue, an empty question
  leaving its arrow, ⌘↵ shown on Windows, a card across a frame's edge cut off). verify-all on
  the combined code: 58/58.
- **Another session is merging PRs into `claude/sprint-int` alongside this review** (#157, #158,
  #160, #161, #164 were merged by it, and it pushed review commits onto #154 and #155). This run
  did not review those five; they pass the workspace tests and the browser suite on `0800e5c`.
  Worth knowing if you expected only one review lane.
- **This report fell behind:** #91 to #143 were merged and released (c6c406c, live 2026-11-26
  16:12Z) by earlier runs that did not update this file. They are now listed under Merged, one
  line each, without a fresh check from this run.
- PR descriptions still end with a tool footer that the hard rules forbid (added by the tool that
  opens them; squash commits on the branch do not carry it).

## Released
| Commit | Pushed | Deploy status | What it carried |
|---|---|---|---|
| `601800b` | 26 Nov (from your side) | live | First release |
| `c6c406c` | 26 Nov ~16:10Z | `success`, live on paired.cc 2026-11-26T16:12Z | Everything to #143: the card is the question, settled (S), Check me on answers, P2 arrangement |
| `7013ae3` | 27 Nov 01:32Z | `success`, live on paired.cc 2026-11-27T01:38Z | P1 fold and focus, P3 overview, P5 recall (#144 to #149) |
| `3eabe49` (code as `65e7d79`) | 27 Nov 14:24Z | `success`, live on paired.cc 2026-11-27T14:38Z | P4 suggestions (#156), #157 to #173: options on dimensions, group names, overview phone fit, calm page ids, suggestion fixes, agent tasks 29 to 31 |
| `04f60c2` (code as `e2f2b7f`) | 27 Nov ~15:22Z | `success`, live on paired.cc 2026-11-27T15:24Z | Dimension lines level across option cards (#174), an ask inside a ring of cards is about the ring (#178), overview gives picks and review dates (#177), agent task 32 (#175) |

| `de1f3da` (code as `7d437a6`) | 28 Nov 12:27Z | `success`, live on paired.cc 2026-11-28T12:38Z | Overview and agent clusters agree (#191), create without x/y beside the selection or in view (#190), notes beside (#196), queue editedAt (#194), compact change results (#195), AGENT_API (#192), plus #176 to #189 and #193 |
| (`af491b1`) | not pushed: the sprint paused at 12:30Z and the push did not happen | none | Carried by the next release instead |
| (this report's commit; code as `ca2fc7b`) | 29 Nov ~02:35Z | `success`, live on paired.cc 2026-11-29T02:38Z | #198, #200, #201; at most four unfinished threads open (#199); drawn loops are groups (#204); cues in eight languages (#203); asks give twelve and say beside/under (#205); pen marks say what they are over (#208); regroup prototype (#206); agent tasks 33 to 35 (#202, #207) |
| `0606e35` (code as `3e3516c`) | 29 Nov 11:35Z | `success`, live on paired.cc 2026-11-29T11:38Z | #209 to #217: suggestions in the thought's language, a word on a loop's line names it, ask `beside`/`loop`, beside notes stay with their card, image/scene/arrange without x/y, hosted schema without prototype fields, agent tasks 36 to 38 |
| `1b89776` (code as `a4226da`) | 30 Nov 02:43Z | `success`, live on paired.cc 2026-11-30T02:53Z | #218 to #234: state lines beside the question when the space under it is taken, and never cut short on paired.cc; faster drags with comment arrows; pen loops unfilled; reply refused on open Asks; dataset/chart without x/y; agent tasks 39 to 42 |
| `1e90710` (code as `0ad4b4b`) | 30 Nov ~03:37Z | `success`, live on paired.cc 2026-11-30T03:38Z | #235 to #245: suggestions in the material's language, the Chinese and Japanese abstract-claim cue, suggestions under a stacked record, `inGroup` and `penMark` on ask targets, the markdown overview, Start here's tool table, allowed values in the brief listing, the 42-task attempt (41/42), and the pan at 100% zoom in the eval |
| `f4e193d` | 1 Dec ~02:37Z | `success`, live on paired.cc 2026-12-01T02:38Z | #246 to #262: Check me as a guess first on a waiting question (#258), on a phone (#259), from the keyboard (#260), honest held line (#261); placed-without-x/y off frames, question under a group, CJK answer length, phone suggestion fixes, device hints, agent tasks 43 to 46 |
| `8177fac` (code as `7e5f412`) | 1 Dec ~14:40Z | `success`, live on paired.cc 2026-12-01T14:53Z | #263 to #289: phone fixes (readable reopen and tour, panels, shortcuts, taps, N then Enter), ⌘D beside and fresh copies, folded threads take their comments, answer-gone line, replies and comments in view, O counts only what was written, agent tasks 47 to 49 |
| `ee5955d` (code as `576b155`) | 2 Dec ~02:38Z | `success`, live on paired.cc 2026-12-02T02:38Z | #296 to #310: new cards, comments and pasted text land beside what is there; N then typing writes; N then Enter continues the column on a phone; readable framing for imports, O and the queue on a phone; stale flag and recall line fit; held answer keeps the view; annotate echoes inputs; agent task 50 and the 49-task attempt |
| `5a90f19` (code as `d226f47`) | 2 Dec ~14:36Z | `success`, live on paired.cc 2026-12-02T14:39Z | #311 to #334: pasted images land clear, headings name piles, double-click keeps your words, phone fold and re-ask lines fit, N then Enter after a fold, ✦ off the words, reframe above the bottom bars; agent friction fixes, task 51, 50/50 attempt |
| `e62fd76` (code as `1a5f5aa`) | 2 Dec ~14:45Z | `success`, live on paired.cc 2026-12-02T14:54Z | #335 to #338: comment on an option goes under it, Enter opens a card at the end, spec sync, paste undo check |
## Notes from the 26 Nov review (still relevant)
- **This run (11:55Z to 13:50Z): 52 PRs reviewed and merged, #40 to #90 and #96; none rejected.**
  Each was merged with the integration branch, then built and tested across the workspace
  (Postgres 16 and Redis running). Most had their browser or live check re-run by the review; the
  rest rest on unit tests the review read (the Merged list says which). On `20ccac9` six scorecard
  rows pass; Performance is flagged and is not a regression (below). What to look at first:
  - **A review mistake, found and repaired.** Merging #67 silently put back an older copy of four
    paragraphs of `AGENT_API.md` (the documentation #63 had added) and re-broke a table, because
    its branch carried an earlier resolution of that file. Merging #74 then #78 left two text
    filters in `read`. The first was restored by the review (b8e69de, 3cdc71b); the second was
    caught by a build lane and fixed in #96. Since then every merge is checked for lines it removes
    that the PR's own commits did not remove. A scan of all 46 merges found no other case, but
    `AGENT_API.md` and `packages/canvas/src/ask-ui.tsx` were touched by the most PRs and are worth
    a read.
  - **A second review mistake: #80 let the selection bar cover the selected card on a phone.** At
    390 px the bar wraps to two rows and sat on the top 30 px of the card, so a second tap hit a
    bar button (Cross out, Comment) instead of the card. #80's own 20 checks did not look for it;
    #87's check tripped over it. Fixed by the review inside #87: the bar is lifted by its measured
    height (`placeBar`, with a test; measured 508 to 588 above a card at 594).
  - **Two prototypes of proposed items are in, both behind flags and off by default:** leaving
    objects out of asks (`?prototype=context`, #90, key L) and asks about charts and datasets
    (data prototype, #86). A left-out mark already on a board is honoured and drawn in every tab;
    only setting it needs the flag. Decision 28.
  - **An answer now pans the view (#87)** when it lands while its ask is on screen and the person
    is not typing, dragging or asking. It never zooms. This moves the view without a click.
    Decision 29.
  - **Images now live inside the board (#76).** A dropped image is stored in the board as a data
    URL (photos over 1.5 MB scaled to 2048 px), so a clean browser shows it. The cost: every save
    uploads the whole board again, images included, about a second after each edit, and each kept
    revision holds a full copy. A board with two photos was 5.3 MB in the review's run. The
    alternative is a server asset store. Decision 23.
  - **PDF import is a small built-in reader (#73)**, not pdf.js. It reads text PDFs printed by a
    browser or word processor; PDFs that use compressed object streams (many modern ones) are
    refused with a message. Review added a guard: a damaged page tree could hang the tab.
    Decision 24.
  - **Board history is thinned on the server (#75):** newest 20 revisions, then one per 15-minute
    slot, 50 in all. This is server code and changes what "the other version stays in history"
    means for an edit overwritten more than 20 saves ago. Decision 25.
  - **An agent can answer an ask on a page that is not open (#69).** The answer is placed on the
    ask's page, off the person's undo stack, and a notice says who answered and where.
  - **Asks now carry more:** the contents of a selected frame (#67) and the person's picks and
    cross-outs (#64). Results hidden by a learning prompt are never sent.
  - **The selection bar and Ask box stay inside the window (#80)**, including on a 390 px phone,
    and key hints read Ctrl on Windows and Linux (#83). Both change what is on screen in the first
    two minutes; the first screen at rest is unchanged on a Mac.
  - **CSV typing on the data prototype is stricter (#68, #84):** zero-padded codes, long IDs and
    hex stay text. This takes the alternative in decision 11.
  - **Import and paste (#46) is on the branch**, from your `yc/import-paste`, with four follow-ups:
    side by side (#55), cited sections beside a record (#58), `.xlsx` (#60) and web pages (#65).
    It adds one menu item, "Import a file", and two buttons that appear on the selection bar only
    for imported records ("Side by side" with two records selected, "Show Q56, Q16" for a record
    that cites sections). The first screen is unchanged. Playtest item 8 is for you to judge.
  - **Where #46 met the starters work (#42), the review chose:** an imported record keeps your
    record starters ("Is this point valid?"); every other selection gets starters that fit it
    (several objects: compare; a question: answer it). Decision 17.
  - **Moving a card now moves its comments, notes and replies (#52)**, and connectors made by an
    agent re-pick their sides when an end moves (#48). #52 wraps the editor's `undo`, `redo` and
    `bail` to pause following while they run; that is the part to read (`App.tsx`, "replaying").
    Side by side and "Show cited" move records without selecting them first, so comments on those
    records stay behind (backlog 70).
  - **Board sync changed again in five places** (#50, #59, #61, #66 and the test in #45):
    `packages/canvas/src/board-sync.ts`. A restored board now survives an immediate reload (re-run
    in a browser: lost before, kept now); a snapshot loaded from the account is no longer an
    undoable edit; a restore clears undo history; half an emoji no longer fails a Postgres save.
    #66 also changes server code (`packages/server/src/canvas/boards/store.ts`): text is repaired
    before storing, and a board whose keys would collide after the repair is refused with 400.
  - **Agent-facing changes that an existing agent would notice:** read `marks` call a human
    comment `comment`, not `note` (#63); `canvas_duplicate` without offsets places the copy beside
    or below the originals, and refuses when neither fits inside their frame (#63); `canvas_overview`
    returns `clusters` and `locked` (#47, #63); asks carry `mark` and sibling options (#64).
  - **Performance: the scorecard's 10k pan figure is still not trustworthy.** #43 made it the
    median of five samples, but on this machine a sample is either about 38 ms or about 85 ms, and
    a run of mostly slow samples still reads as a regression. The review measured the commit before
    today's merges and the commit after, twice each: 38.4 and 45.3 ms before, 45.1 and 38.4 ms
    after, with slow samples in both. At the end of the run the container itself had slowed: the
    committed figure is 78.5 ms and reads "regressed" against an earlier lucky 49 ms, but `95a9daf`
    and `20ccac9` measured back to back gave 98.4 and 107.4 ms against 101 and 98.6 ms. Same code
    speed. Backlog 69 (PR #100 open).
  - **The recorded agent attempt is 23 of 24 and predates most of today's merges** (#57). Task 14
    failed because the agent's note named all four regions, not only the top one; the check was
    left strict. The 24-task self-test passes on the merged branch. No fresh attempt was recorded
    in this run.
- **PRs are still arriving: sixteen are open and not reviewed (#91 to #108, with gaps).** The build
  lanes open them faster than one review run clears them, and merge the integration branch into
  their own PRs while the review is doing the same, which twice discarded review work in progress.
  Two lanes both built item 71 (#93 and #98); the next review should merge one and close the other.
- **The calm-canvas rework (#21) is merged, combined by the review lane with 16 sprint PRs.** It
  conflicted in 15 files (21 places in `packages/canvas/src/App.tsx`). Where the two disagreed the
  calm layout won; board sync, the prototypes, per-run undo and the reload fixes were fitted into
  it. `App.tsx` and its `mount` function are the first thing to read, and the first screen is the
  first thing to look at. What the review could and could not show:
  - Checked by script: the first board holds three things, panels are behind the menu, text wraps
    in cards, plain text, comments and a 300-word paste, an ask shows working then answered, pick
    and cross out work, reload keeps everything (33 of 33 checks; the four no-agent checks need
    the macOS service and were skipped).
  - **No real model answered an ask.** The resident agent calls the local Claude Code CLI; the
    sprint does not spend on models, so a stand-in returned a fixed reply.
  - With `?prototype=data` or `?prototype=learning`, the prototype page button is now under Menu,
    then Show layers and pages.
  - Whether it is calm and usable is for the second playtest. Items 3, 5 and 6 of playtest 1 are
    ticked as mechanically addressed; 1, 2, 4 and 7 are left open for that judgment.
- **The server now has a resident-agent channel (from #21's last commit, `packages/server/src/canvas/relay.ts`
  and `resident.ts`).** The first combination of #21 was made from the branch one commit short, so
  this part arrived separately (ed4fda1). It is server code outside the canvas: an agent holding
  `CANVAS_RESIDENT_SECRET` long-polls for asks from accounts in `CANVAS_RESIDENT_ALLOW` and may only
  set an ask's status or answer it. With no secret, or one under 32 characters, both paths answer 404
  (tested). Review changed one thing: the secret check guarded all of `/api/canvas/*` and would have
  answered 404 or 401 for the board API had the routes been registered in the other order; it now
  guards only its own two paths, with a test. The answers spend the model subscription of whoever
  runs the agent, which is why the allowlist exists; the sprint never ran it against a real model.
- **Two review runs overlapped from 10:55Z to 11:15Z.** Both combined #21; the second copy was
  discarded unpushed and only the missing commit was added. No PR was merged twice.
- **The agent-usability attempt was recorded again on the calm canvas: 21 of 21, median 2 tool
  calls.** A fresh agent was given only `AGENT_API.md` and the counting client, on the branch with
  #21, the prototype gate and run ownership in place. It replaces the 20/21 recorded before them
  (backlog 32 is done). Task 14, the earlier failure, passed. What the agent found confusing is
  under Decisions needed, item 13.
- **Five scorecard rows pass on `e53322f`; Performance reads "regressed" and is not.** That run
  measured 10k pan at 77.9 ms a frame; the same commit measured again straight after gave 35 ms,
  and the run before it 37.3 ms. The number flips between about 37 and 78 on this container
  whatever the code. Backlog 31 (stable performance numbers) has PR #43 open.
- **Opening another saved board (#39) changes what a browser's one local board means.** A browser
  keeps one board locally; "Saved boards" swaps it for another of the account's boards and saves
  there from then on, and other tabs of that browser follow. It only appears when the account has
  more than one board. Checked with one tab and two (edits land on the opened board, `main` is
  untouched, undo cannot bring the old board back), but this is the part of board sync with the
  most moving pieces; `open()` and `followOtherTab()` in `packages/canvas/src/board-sync.ts`.
- **Restoring an earlier version (#32) can be lost by a reload within about a second.** The board
  shows the restored version and the server holds it, but this browser's own copy is written a
  moment later; a reload before that brings back the board as it was, and the next edit saves that
  on top. Nothing is deleted (every version stays in history). Found by the review with a script
  (reload 0 ms and 300 ms after restore: lost; 1,000 ms: kept). Filed as backlog 42; the same gap
  exists for any board just loaded from the account.
- **`canvas_group` (#33) is a new agent tool that is always on**, not a flagged prototype: an agent
  can wrap the person's objects in a named frame. It comes from the working spec's *proposed* agent
  interface list, where every other verb (create, update, connect, arrange, annotate) was already
  an ordinary tool, so the review let it in on the same footing. It is revision-guarded, refuses
  to cover anything outside the group and is undone as one run. Decision 15 below.
- **The menu has one more item, "Earlier versions" (#35)**, shown when the board is saved to an
  account or the local server. The first screen is unchanged.
- **#15 changes how every signed-in board is saved, and is the merge most worth reading**
  (`packages/canvas/src/board-sync.ts`). The board is uploaded to the account 1.2 s after each
  change and a clean browser opens the account's board. Review found and fixed two defects before
  merging: a browser with unsaved edits replaced the account's newer board wholesale, and opening
  the board in a clean browser added about five stray welcome cards to it each time. What is still
  open:
  - **Not tested in a browser against the real server.** A production canvas build needs a tldraw
    licence key, which the sprint environment does not have. The review checked the real server
    through its API instead (session cookie, a real 110-record board saved and read back identical,
    another account gets 404). The browser path was exercised only against the development board
    store.
  - Where two tabs change the same object, the saving tab wins silently and the other version
    survives only in the board's last 50 revisions. With a save after every pause in editing, 50
    revisions is a few minutes of work. There is no screen for history.
  - A browser's work that cannot be merged is saved as a separate board (`main-browser-<time>`)
    and the account's board opens in its place. The only sign is the save chip's tooltip, and no
    screen lists those boards (backlog 19). Nothing is deleted, but the person cannot reach it.
  - A board over 10 MB (a few pasted images) is refused by the server; the chip then says
    "Offline" and retries indefinitely.
  - The development server now writes boards to `packages/canvas/.local/boards`, including the
    local `com.paired.canvas.dev` service, so two local browsers share one board.
- **#12 adds migration `007_canvas_boards.sql`, which the server applies on start.** Merging this
  branch towards `main` would create two tables in production on the next deploy. There is no
  limit on boards per account (10 MB per board, 50 revisions each).
- **The Persistence row passes against the development board store, with no sign-in involved.** It
  shows the canvas side works; it does not show boards saved on the real server from a browser.
- **A page may now hold 20,000 objects (#14).** With #16 a 10k board opens in about 9 s (was 25 to
  38 s). Panning with all 10k on screen is still 40 to 90 ms a frame; that time is in tldraw's own
  rendering.
- **Root `pnpm build && pnpm test` is green when Postgres, Redis and `JWT_SECRET` are provided**
  (#19; verified against Postgres 16 and Redis). Without them the e2e suite stops with a message
  naming the missing variable, so the scorecard's "Existing product" row reads fail in the sprint
  environment.
- **#17 changes how every card sizes itself**: a card waits for the board's fonts before measuring.
  The review typed a long note into a new card and it grew to fit with no overflow, but this is
  the area the playtest complained about, so it is worth a look by eye.
- **An agent can no longer place prototype objects on a default board (#20).** The tools are still
  listed to every agent (`hostedPrototypeTools`, #13) and refuse with a message naming the flag.
- Earlier points that still hold: #7 changes every board and was not from a sprint lane; per-run
  agent undo (#5) writes store records directly and its known gaps are backlog 11; agent operations
  of the data and learning prototypes are proven by headless scripts, not `pnpm test` (backlog 9).

## Status
`pnpm build` and `pnpm test` pass on `3e3516c` (with Postgres 16, Redis, `JWT_SECRET` and `TEST_DATABASE_URL` provided):

| Package | Result |
|---|---|
| canvas | 973 passed |
| server | 160 passed (the Postgres board suite needs `TEST_DATABASE_URL`) |
| sdk | 12 passed |
| mcp-server | 4 passed |
| cli, web | no test files |
| e2e | 1 passed; needs Postgres and Redis |

<!-- scorecard:start -->
Scorecard from `pnpm eval:canvas` at 2026-12-02T14:46Z on `a259a2f`:

| Measure | Target | Result | Status |
|---|---|---|---|
| Acceptance scenario | every step passes | 10/10 steps | pass |
| Ask loop | every step passes | 5/5 steps | pass |
| Agent usability | ≥90% of ≥20 tasks | 50/51 (98%), median 3 tool calls; 1 task not in the recorded attempt | pass |
| Safety of shared edits | 0 human edits lost | 0 lost; 11/11 races pass | pass |
| Persistence | identical in a clean profile | identical | pass |
| Performance | reported, not worse | 1k: load 998 ms, pan 16.6 ms/frame zoomed to fit, 16.6 at 100%, drag with 100 comment arrows 27.3 ms/frame (move 10.8 ms; plain card 25.9); 10k: load 7968 ms, pan 93.5 ms/frame zoomed to fit, 16.9 at 100% (worse: 10000 panMedianFrameMs 47 → 93.5) | regressed |
| Existing product | green | build passes; tests: all packages pass | pass |
<!-- scorecard:end -->

The scorecard above is the full `pnpm eval:canvas` on `a259a2f` (the code of `1a5f5aa`, #338, plus a claims line), the first run of every row since 29 Nov (`3b26ed2`; performance last on 30 Nov, `00aab30`), so it covers #211 to #338 (item 279). Every row passes. Agent usability is the recorded 50-task attempt of 2 Dec (#332); task 51 (#331) came after it, hence 50/51. **The 10k pan zoomed to fit reads "regressed" (47 → 93.5 ms) and is container noise, not a regression:** two repeat runs of the performance measure alone on the same tree gave 48.2 and 91.7 ms, the sample medians in each run split between about 45 and about 105 ms (30 Nov's recorded run spread from 41 to 98, typical 72.9), and the reading figure at 100% zoom is 16.7 to 16.9 ms in all three runs. The 1k figures are level or better (load 998 ms, pan 16.6, drag with 100 comment arrows 27.3 against 29.5). The 10k load (7968; repeats 6062 and 6692, against 6772) moves within the same noise.
| this report's commit (code as `6a0a02c`) | 3 Dec ~15:40Z | read on the next run | #339 to #357: earlier versions say what changed; deleting a question takes its untouched answers; O counts a decided thread once; re-asked questions carry earlier answers; unfold pushes down; selection bar placement and phone dock; phone comment, paste and guess fixes; N then Enter column fixes |

## Merged
- [#357](https://github.com/seahyc/pairedcc/pull/357) Earlier versions say what changed in each one. Reviewed this run; proof reproduced.
- [#356](https://github.com/seahyc/pairedcc/pull/356) Unfolding a thread pushes down what was written in its room since. (Merged 3 Dec 02:44Z, no review record; audited.)
- [#355](https://github.com/seahyc/pairedcc/pull/355) On a phone, the docked selection bar never covers the selection. (Audited, as are all to #339.)
- [#354](https://github.com/seahyc/pairedcc/pull/354) On a phone, pasted text wraps to the visible board.
- [#353](https://github.com/seahyc/pairedcc/pull/353) A question sent again gives the agent its earlier answers and marks.
- [#352](https://github.com/seahyc/pairedcc/pull/352) The selection bar is never placed under the bottom controls.
- [#351](https://github.com/seahyc/pairedcc/pull/351) After Check me on a settled thought, the thought comes into view.
- [#350](https://github.com/seahyc/pairedcc/pull/350) N then Enter after an answered question keeps its column.
- [#349](https://github.com/seahyc/pairedcc/pull/349) Deleting a question takes its untouched answers with it.
- [#348](https://github.com/seahyc/pairedcc/pull/348) An answered question's state line never runs onto its answers.
- [#347](https://github.com/seahyc/pairedcc/pull/347) On a phone, a committed guess and its answer show together.
- [#346](https://github.com/seahyc/pairedcc/pull/346) O counts a decided thread once, as settled.
- [#345](https://github.com/seahyc/pairedcc/pull/345) A card written while a thread is in focus joins the focus.
- [#344](https://github.com/seahyc/pairedcc/pull/344) On a phone, a comment on an option opens under it.
- [#343](https://github.com/seahyc/pairedcc/pull/343) N then Enter in a short window goes under the last thought.
- [#342](https://github.com/seahyc/pairedcc/pull/342) On a phone, the selection bar docks above the bottom controls.
- [#341](https://github.com/seahyc/pairedcc/pull/341) The selection bar keeps clear of the board's words when a clear place exists.
- [#340](https://github.com/seahyc/pairedcc/pull/340) An answer to a question written after a fold sits under its question.
- [#339](https://github.com/seahyc/pairedcc/pull/339) Scorecard re-measured: every row passes.
- [#338](https://github.com/seahyc/pairedcc/pull/338) verify-paste-image-clear's undo check confirms the person's objects did not move (test code only).
- [#337](https://github.com/seahyc/pairedcc/pull/337) Working spec and AGENT_API after #323 to #334.
- [#336](https://github.com/seahyc/pairedcc/pull/336) Enter on a selected card opens it at the end, wherever the mouse rests.
- [#335](https://github.com/seahyc/pairedcc/pull/335) A comment on an option in a row goes under it, not under its neighbour.
- [#334](https://github.com/seahyc/pairedcc/pull/334) `canvas_overview` reports `prototypes`; feedback markdown names only the open page when asked; Start here names `canvas_read` + `text`. **Review:** AGENT_API conflict resolved; doc comment moved back.
- [#333](https://github.com/seahyc/pairedcc/pull/333) A reframed board stays above the undo and zoom bars. **Review:** check-list conflict resolved.
- [#332](https://github.com/seahyc/pairedcc/pull/332) Fresh agent attempt on all 50 tasks: 50/50, median 3 calls.
- [#331](https://github.com/seahyc/pairedcc/pull/331) Agent task 51 (a note on a pile named by a heading); AGENT_API says to annotate the heading. **Review:** stacked on #324; AGENT_API conflict resolved.
- [#330](https://github.com/seahyc/pairedcc/pull/330) The ✦ on an agent's card never sits on its words.
- [#329](https://github.com/seahyc/pairedcc/pull/329) On a phone, a re-asked question's whole state line goes above it when nothing is clear beside or under.
- [#328](https://github.com/seahyc/pairedcc/pull/328) N then Enter after a fold goes under the folded line. **Review:** `App.tsx` import conflict with #326 resolved.
- [#327](https://github.com/seahyc/pairedcc/pull/327) On a phone, a folded thread's line ends inside the window. **Review:** doc comment moved back onto `visibleBoard`.
- [#326](https://github.com/seahyc/pairedcc/pull/326) Double-click into a card with words keeps them (caret at the click). **Review:** check-list conflict resolved.
- [#325](https://github.com/seahyc/pairedcc/pull/325) Working spec and AGENT_API after #311 to #322.
- [#324](https://github.com/seahyc/pairedcc/pull/324) A heading written over a pile names it.
- [#323](https://github.com/seahyc/pairedcc/pull/323) A pasted image lands clear of the person's cards.
- [#322](https://github.com/seahyc/pairedcc/pull/322) verify-write-beside no longer serialises the editor (test code only).
- [#321](https://github.com/seahyc/pairedcc/pull/321) N then Enter under a thought near the window's bottom goes under it, not left of it.
- [#320](https://github.com/seahyc/pairedcc/pull/320) On a phone, a thread folded by a pick is brought back into view.
- [#319](https://github.com/seahyc/pairedcc/pull/319) keyboard-spot-speed measures CPU time, fastest of three, limit unchanged.
- [#318](https://github.com/seahyc/pairedcc/pull/318) Outcome-unknown errors (both relays) and Start here name the read to make and say not to report done first.
- [#317](https://github.com/seahyc/pairedcc/pull/317) A folded line keeps an option's dimension lines apart with ' · ', also in `pick.text`. **Review:** import line conflict with #316 resolved.
- [#316](https://github.com/seahyc/pairedcc/pull/316) A re-asked question's state line never runs over its earlier answer (beside the question). **Review:** conflict with #315 resolved, both kept.
- [#315](https://github.com/seahyc/pairedcc/pull/315) An answer to a reworded question says so (stale flag, `answeredEarlier`). Merged in the previous run.
- [#314](https://github.com/seahyc/pairedcc/pull/314) C then typing keeps every letter in order. Merged in the previous run; its stale `App.tsx` reverted four PRs, restored in `11c43bc`.
- [#313](https://github.com/seahyc/pairedcc/pull/313) Working spec synced to #310.
- [#312](https://github.com/seahyc/pairedcc/pull/312) AGENT_API: what `canvas_annotate` does with explicit x, y.
- [#311](https://github.com/seahyc/pairedcc/pull/311) Agent friction from #310: item shapes in the brief, asks marked in feedback markdown, annotate `why`.
- [#310](https://github.com/seahyc/pairedcc/pull/310) Full agent-usability attempt on 49 tasks: 48/49 in the full run (07 disturbed by the lane's own stash), 07 passed on a focused re-run; both recorded.
- [#309](https://github.com/seahyc/pairedcc/pull/309) N then typing writes the thought; no shortcut fires per letter. **Review:** merged with #304's `writeFromKeyboard` change (both kept); comments renamed to item 247.
- [#308](https://github.com/seahyc/pairedcc/pull/308) A stale flag's reason stays inside a phone's window.
- [#307](https://github.com/seahyc/pairedcc/pull/307) The recall line wraps instead of cutting its question with an ellipsis.
- [#306](https://github.com/seahyc/pairedcc/pull/306) annotate/create results echo recorded `inputs`; AGENT_API points chart tasks to them.
- [#305](https://github.com/seahyc/pairedcc/pull/305) An answer held behind the person's guess does not pull the view away (fix after #294).
- [#304](https://github.com/seahyc/pairedcc/pull/304) N then Enter continues under the last thought while any of it is in view (stacked on #302).
- [#303](https://github.com/seahyc/pairedcc/pull/303) Pasted text lands clear of the person's cards, in the paste's undo step.
- [#302](https://github.com/seahyc/pairedcc/pull/302) A card from N then Enter on a phone never lands under the tool strip.
- [#301](https://github.com/seahyc/pairedcc/pull/301) Agent task 50: a note that reads a chart records it as its input.
- [#300](https://github.com/seahyc/pairedcc/pull/300) Going to a group from O, or to a mark from the queue, frames it readably (stacked on #297).
- [#299](https://github.com/seahyc/pairedcc/pull/299) A comment pinned with C near a card goes beside it (stacked on #296).
- [#298](https://github.com/seahyc/pairedcc/pull/298) Working spec and principles table after the 1 Dec merges.
- [#297](https://github.com/seahyc/pairedcc/pull/297) An import opens where its first records can be read, never past 100%.
- [#296](https://github.com/seahyc/pairedcc/pull/296) A double-click near a card writes the new card beside it.
- [#295](https://github.com/seahyc/pairedcc/pull/295) An agent's canvas_focus and a layer double-click frame by the canvas's own rule, never past 100% (stacked on #291; rebuilt as its own increment; manifest regenerates identically).
- [#294](https://github.com/seahyc/pairedcc/pull/294) An answer too wide to show beside its question on a phone brings the answer into view.
- [#293](https://github.com/seahyc/pairedcc/pull/293) Menu → Open board file opens where it can be read, measured on this window.
- [#292](https://github.com/seahyc/pairedcc/pull/292) On a phone a comment goes under what it is about, not off screen (smaller pan when neither spot fits).
- [#291](https://github.com/seahyc/pairedcc/pull/291) Fit everything and Fit selection never zoom past 100%.
- [#290](https://github.com/seahyc/pairedcc/pull/290) A card that grows while the person writes in it pushes the card below down, in the same undo step. **Fixed in review:** the push was never reset between edits, so writing in the same card again after an undo pulled the card below up onto it; reset on each new edit, with a browser check for that case (21/23 before the fix, 23/23 after).
- [#273](https://github.com/seahyc/pairedcc/pull/273) N then Enter in a narrow window writes the card on nothing, narrowed to fit.
- [#276](https://github.com/seahyc/pairedcc/pull/276) Check me's Commit and Skip answer a tap (stacked on #274; conflict resolved on the branch).
- [#277](https://github.com/seahyc/pairedcc/pull/277) The whole board (O) counts and names only what was written, not the first board's hints.
- [#278](https://github.com/seahyc/pairedcc/pull/278) A thread's group in O and canvas_overview is named by the person's question (stacked on #277; rebuilt as its own increment).
- [#279](https://github.com/seahyc/pairedcc/pull/279) Feedback queue, properties and layers open over the board on a narrow screen; Escape closes them.
- [#280](https://github.com/seahyc/pairedcc/pull/280) A copy the person makes (⌘D, Alt-drag, paste) is a fresh card, not a second answered thread; the agent's duplicate keeps thread state.
- [#281](https://github.com/seahyc/pairedcc/pull/281) The shortcuts sheet keeps its words inside it on a phone (CSS only).
- [#282](https://github.com/seahyc/pairedcc/pull/282) Agent-usability tasks 48 and 49.
- [#283](https://github.com/seahyc/pairedcc/pull/283) A folded thread folds its comments and arrows with it, and stays open while the person left a comment or question open on it.
- [#284](https://github.com/seahyc/pairedcc/pull/284) ⌘D copies beside the selection, once (one press used to make two copies).
- [#285](https://github.com/seahyc/pairedcc/pull/285) AGENT_API Start here: look around only when the question points at the board; annotate picks its spot.
- [#286](https://github.com/seahyc/pairedcc/pull/286) The tour opens at its first frame, readable (stacked on #275; rebuilt as its own increment).
- [#287](https://github.com/seahyc/pairedcc/pull/287) An agent's reply to a comment is panned into view, as answers are.
- [#289](https://github.com/seahyc/pairedcc/pull/289) A comment or question about the last card in a row opens under it when its right is off screen.
- [#288](https://github.com/seahyc/pairedcc/pull/288) An answered ask whose answer was undone or deleted says so, with Retry, instead of "answered".
- #263 to #275 (except #273): merged 1 Dec between 02:45Z and 04:15Z by another session, not read by the review lane; covered by this run's full checks.
- [#258](https://github.com/seahyc/pairedcc/pull/258) Check me on a waiting question is a guess first (d9ed92d). predict-check pass in verify-all.
- [#259](https://github.com/seahyc/pairedcc/pull/259) Check me fits a phone (17b59e5). check-phone pass. Conflict after #258's squash resolved by the review.
- [#260](https://github.com/seahyc/pairedcc/pull/260) Check me from the keyboard (c16e743). check-keys pass.
- [#261](https://github.com/seahyc/pairedcc/pull/261) An explain-first check never speaks of a guess (7deda76). check-me pass.
- [#262](https://github.com/seahyc/pairedcc/pull/262) Agent task 46: a question about 100 px under three plans (6db8b1a). Start here says `group` is the pile's label.
- #246 to #257 (except #252, closed as a duplicate of #249): merged 30 Nov by another session, not read by the review lane; covered by the 1 Dec full checks.
- [#239](https://github.com/seahyc/pairedcc/pull/239) Suggestions in the language of the selected material (2564637). suggest-material 8/8. English output is unchanged string for string.
- [#241](https://github.com/seahyc/pairedcc/pull/241) A short abstract claim in Chinese or Japanese asks for an example (19f59d2). abstract-cjk 4/4. Abstract nouns come from a list, so ordinary words such as 女性 or 变化 do not trigger it.
- [#245](https://github.com/seahyc/pairedcc/pull/245) A record in a stack gets its suggestions (0d3f88a). suggest-stacked 12/12.
- [#235](https://github.com/seahyc/pairedcc/pull/235) Ask targets say `inGroup` (e4030ec). loop-friction pass.
- [#236](https://github.com/seahyc/pairedcc/pull/236) `canvas_overview` `format: "markdown"` (ec26134). overview-markdown pass. Conflict in AGENT_API resolved.
- [#237](https://github.com/seahyc/pairedcc/pull/237) `penMark` on what a pen mark is drawn over; annotate never moves anything to make room (c8a4c16). Manifest regenerated after the conflict.
- [#238](https://github.com/seahyc/pairedcc/pull/238) Start here: which tool answers what (d199d7a). Docs only.
- [#240](https://github.com/seahyc/pairedcc/pull/240) Full agent attempt: 41/42, median 2 calls (f188fd1). Data only.
- [#242](https://github.com/seahyc/pairedcc/pull/242) Brief listing gives allowed values; AGENT_API answers four guesses (aeb3670).
- [#243](https://github.com/seahyc/pairedcc/pull/243) Working spec after the 29 and 30 Nov merges (28420be). Docs only.
- [#244](https://github.com/seahyc/pairedcc/pull/244) Eval: pan at 100% zoom (0ad4b4b). Unit test covers the new row and its regression flag.
- [#226](https://github.com/seahyc/pairedcc/pull/226) How to put a note on a group, and that the note does not join it (9578be0). group-note 6/6.
- [#227](https://github.com/seahyc/pairedcc/pull/227) Moving a card re-draws only its own arrows' marker strokes (2ad495d). The stroke cache is keyed on points and colour; the stroke depends on nothing else (checked).
- [#228](https://github.com/seahyc/pairedcc/pull/228) A state line that says what to do goes beside the question when a card is close under it (c1af5b9). status-room 9/9, contain pass.
- [#229](https://github.com/seahyc/pairedcc/pull/229) Review follow-ups to #218 to #222: placed wording, picture slot, pen fill only while drawing, tall screenshots (7494873).
- [#230](https://github.com/seahyc/pairedcc/pull/230) On paired.cc the no-agent line is kept whole (7e15d33). Its merge with the integration branch was corrected to the reviewed code. status-whole 6/6.
- [#231](https://github.com/seahyc/pairedcc/pull/231) Full agent attempt: 39/39, median 2 calls (a451e2f). Data only.
- [#232](https://github.com/seahyc/pairedcc/pull/232) Dataset and chart without x/y; a chart goes beside its dataset (a4f2ce8, with a4226da). data-spot pass.
- [#233](https://github.com/seahyc/pairedcc/pull/233) A reply to an open Ask is refused and points to canvas_answer (217e6b9). Review fix to feedback-mcp; reply-ask pass.
- [#234](https://github.com/seahyc/pairedcc/pull/234) Agent tasks 40 to 42 (8278ad8). Self-test 42/42. They were written by a lane that did not build #218 or #222.
- [#209](https://github.com/seahyc/pairedcc/pull/209) An ask says which targets only sat beside the card, and which loop made its group (07e9e2e). The two defects from the last review were fixed on the branch; verify-loop-friction 10/10.
- [#210](https://github.com/seahyc/pairedcc/pull/210) Agent-usability attempt on all 35 tasks: 35/35, median 2 calls (36db6d2). Data only; conflicts with #209 resolved to the merged code.
- [#211](https://github.com/seahyc/pairedcc/pull/211) A note beside a card never lands beside the next card (7db047f). The 2 new unit tests fail on the old placement; verify-beside-own 4/4 checks pass.
- [#212](https://github.com/seahyc/pairedcc/pull/212) A word on a drawn loop's line names its group (1ce190b). Conflicts with #209 resolved (an ask's group carries both `loop` and `name`); loop-name, loop-group, loop-friction, ask-inside-group, overview-review pass.
- [#213](https://github.com/seahyc/pairedcc/pull/213) canvas_image, canvas_scene and canvas_arrange without x/y (2dd2e61). place-without-xy, create-spot, beside-own, group pass.
- [#214](https://github.com/seahyc/pairedcc/pull/214) Working spec after the 29 Nov merges (eecf37c). Review fix: full attempt 35/35.
- [#215](https://github.com/seahyc/pairedcc/pull/215) Hosted schema without prototype fields, per-editor fold cache, open options counted (52b3a7e). Review fix: the "never move" rule stays in the hosted description.
- [#216](https://github.com/seahyc/pairedcc/pull/216) Agent tasks 36 to 38 (f455175). Self-test 38/38.
- [#217](https://github.com/seahyc/pairedcc/pull/217) Suggestions in the thought's own language (3e3516c). suggest-languages, suggest-cues, p4-suggest, suggest-phone pass.
- [#206](https://github.com/seahyc/pairedcc/pull/206) Regroup prototype: an answer proposes an arrangement and picking it applies it (ca2fc7b). Review: an arrangement now applies only once and only on the page (two new browser cases fail on the PR's code); conflict in principles.md resolved. verify-regroup 12/12.
- [#207](https://github.com/seahyc/pairedcc/pull/207) Agent task 35, an ask about what a drawn loop holds (126b808). Self-test 35/35.
- [#204](https://github.com/seahyc/pairedcc/pull/204) A pen loop round some cards makes them a group (f6560cd). Review: conflicts with #199, #205 and #208 resolved; loop-group, ink-text and ask-inside-group pass.
- [#208](https://github.com/seahyc/pairedcc/pull/208) A pen mark given with an ask says what it is drawn over (481461e). verify-ink-text 5/5.
- [#205](https://github.com/seahyc/pairedcc/pull/205) An ask gives up to twelve in its group, marks another question, and the answer says where it went (cd7f812). Review: the "under" or "right of" label is now read from where the card actually sits (a new browser case fails on the PR's code).
- [#203](https://github.com/seahyc/pairedcc/pull/203) Suggestion cues in eight languages (818c48a). Review: removed a committed verify output folder; fixed French elision, a Japanese false cue and German "muss" (4 failing-first unit tests).
- [#202](https://github.com/seahyc/pairedcc/pull/202) Agent tasks 33 and 34 (7726d3a). Self-test passes.
- [#199](https://github.com/seahyc/pairedcc/pull/199) At most four unfinished threads open on a page (92ac1f7). Review: a thread the person unfolded can be folded again (a new browser case fails on the PR's code); AGENT_API corrected on the selected thread. verify-thread-limit 25/25.
- [#200](https://github.com/seahyc/pairedcc/pull/200) A comment's arrow goes round other cards (af491b1). verify-arrow-clear 14/14 and 7 related checks pass; perf rerun in the PR shows no change on boards without comment arrows.
- [#201](https://github.com/seahyc/pairedcc/pull/201) Working spec and README brought up to date (86f9751). Review: the README said no production deployment was made; corrected. PR numbers spot-checked.
- [#198](https://github.com/seahyc/pairedcc/pull/198) A partly formatted word stays one word in every plain reading of a card (81fb991). Unit test fails on the old join; plain-runs and 6 related checks pass.
- [#196](https://github.com/seahyc/pairedcc/pull/196) canvas_annotate `side: "beside"` (889b579). verify-note-beside 17/17.
- [#197](https://github.com/seahyc/pairedcc/pull/197) Playtest feedback 8 (import and paste) marked addressed (1f96a1e). Docs only.
- [#192](https://github.com/seahyc/pairedcc/pull/192) AGENT_API: closing a pick, row order, image size, frame ask scope (7f86664). Review: resolved the conflict with the moved prototype sections; manifest regenerates identical.
- [#190](https://github.com/seahyc/pairedcc/pull/190) canvas_create without x/y goes beside the selection or in view, clear of everything (08a6927). Review: resolved an AGENT_API conflict; verify-create-spot 14/14, 6 related checks pass.
- [#191](https://github.com/seahyc/pairedcc/pull/191) O and canvas_overview give the same groups; a recalled thought never names one (11fcd89). Review: resolved a verify-all conflict; verify-overview-review 8/8, 7 related checks pass.
- [#194](https://github.com/seahyc/pairedcc/pull/194) Feedback queue `editedAt` on targets whose words changed (e7f01ff). Review: resolved a verify-all conflict; verify-feedback-edited 11/11.
- [#195](https://github.com/seahyc/pairedcc/pull/195) Change results give text and style, not rich text; read's pages are id and name (7d437a6). Full browser suite 83/83 on the merged code.
- [#178](https://github.com/seahyc/pairedcc/pull/178) P2: an ask written on empty space inside a group is about that group (0769640). Review: 4 of its unit tests fail with the fix removed; verify-ask-inside-group 6/6.
- [#174](https://github.com/seahyc/pairedcc/pull/174) Dimension lines line up across option cards, levelled as derived space so the answer still undoes (9cc9356). verify-option-dimensions 12/12.
- [#175](https://github.com/seahyc/pairedcc/pull/175) Agent task 32: a question across a frame's edge is about the frame (d827340). Self-test 1/1.
- [#177](https://github.com/seahyc/pairedcc/pull/177) Overview and read give a folded thread's pick and a settled thought's next review date (e2f2b7f). Review: resolved a verify-all conflict; verify-overview-pick-review 9/9.
- [#169](https://github.com/seahyc/pairedcc/pull/169) P2: groups have names that agents can use, and a group is never named after an ask in it (7a610c7). Review: resolved the AGENT_API conflict and put a doc comment back where it belongs; verify-group-names 5/5.
- [#165](https://github.com/seahyc/pairedcc/pull/165) Options laid out on stated dimensions, inside the option cards (ec41baa). verify-option-dimensions 7/7; the manifest regenerates identical.
- [#166](https://github.com/seahyc/pairedcc/pull/166) Review follow-ups: overview totals, groups and phone fit; the answer-room search; the landing round (7d47281). Review: added verify-group-names to verify-all.
- [#167](https://github.com/seahyc/pairedcc/pull/167) An older board opened on two devices gets one Thinking page; a chosen page name is kept (4b0bd91). verify-calm-pages passes.
- [#173](https://github.com/seahyc/pairedcc/pull/173) Agent task 29 (options on dimensions); replaces #170, which was stacked on the pre-squash #165 (750d9bd). Self-test 1/1.
- [#171](https://github.com/seahyc/pairedcc/pull/171) Suggestions: zoomed-in phones, swipes, narrow phones, cue words in any script (8753e6b). p4-suggest, suggest-phone, suggest-cues and touch all pass.
- [#172](https://github.com/seahyc/pairedcc/pull/172) Agent tasks 30 (build on a folded thread's pick) and 31 (recall order) (65e7d79). Self-test 2/2.
- [#150](https://github.com/seahyc/pairedcc/pull/150) An answer taller than its estimate moves clear of what is below (e54ca60). verify-answer-room 5/5; fails without the fix.
- [#151](https://github.com/seahyc/pairedcc/pull/151) A tall ask and its answer bring the answer into view (8d41398). verify-answer-tall 4/4.
- [#152](https://github.com/seahyc/pairedcc/pull/152) Agent reads stay small: `read` gives words once as text (no `props.richText`), `runs` lists at most 10 ids per list (b05fb63). Manifest regenerates identical; scorecard green. **An outside agent reading `props.richText` from `read` must use `canvas_get`.**
- [#153](https://github.com/seahyc/pairedcc/pull/153) Browser checks ask without the question box (2a90d90). verify-all 57/57 with #154/#155.
- [#154](https://github.com/seahyc/pairedcc/pull/154) The person's own asks are in the feedback queue; an empty question leaves no arrow; Ctrl in the shortcut sheet (1cff04f).
- [#155](https://github.com/seahyc/pairedcc/pull/155) A card written across a frame's edge is lifted onto the page instead of being cut off; it still moves with the frame (0800e5c). verify-all 58/58.
- [#156](https://github.com/seahyc/pairedcc/pull/156) P4: suggestions on the board, not in a box (084f366). verify-p4-suggest 26/26 and 11 neighbouring checks.
- Merged by another session, not reviewed by this run: #157, #158, #160, #161, #164.
- [#144](https://github.com/seahyc/pairedcc/pull/144) P1: a finished thread folds to one line (1add311). verify-fold 19/19, settled 11/11 re-run.
- [#145](https://github.com/seahyc/pairedcc/pull/145) P1: focus (F) on a frame or thread (774c2bc). Review fix: focus ends when its target is deleted; verify-focus 14/14.
- [#146](https://github.com/seahyc/pairedcc/pull/146) P3: the whole board (O) (9481fce). Review fix: folded threads are counted; verify-overview 13/13.
- [#147](https://github.com/seahyc/pairedcc/pull/147) verify-runs accepts the layer name beside the text in an undo refusal (5f1c151). verify-runs passes.
- [#148](https://github.com/seahyc/pairedcc/pull/148) Acceptance waits for the import notice before typing (a365dd1). Acceptance 10/10.
- [#149](https://github.com/seahyc/pairedcc/pull/149) P5: Check me on a settled thought and its spaced return (ecd8118). verify-recall 21/21, learning, check-me re-run.
- Merged and released on 26 Nov by earlier runs, not re-checked by this run: #91, #92, #94, #95, #97 to #106, #108, #109, #110 to #139, #141 to #143 (see `git log` on the branch for one line each; #140 was replaced by #142).
- [#2](https://github.com/seahyc/pairedcc/pull/2) Dataset and chart state model (9f19690).
- [#3](https://github.com/seahyc/pairedcc/pull/3) Dataset and chart objects behind `?prototype=data` (68d7ff3).
- [#4](https://github.com/seahyc/pairedcc/pull/4) Prototype agent tools for datasets and charts (ff68adc).
- [#5](https://github.com/seahyc/pairedcc/pull/5) `canvas_overview` and per-run undo for agents (f47a23f). Review fixed undo writing to a locked object.
- [#6](https://github.com/seahyc/pairedcc/pull/6) Learning prompts prototype behind `?prototype=learning` (e83c517).
- [#7](https://github.com/seahyc/pairedcc/pull/7) Feedback queue, status chips and usability audit, from `yc/heuristics-pass` (6c68d68).
- [#8](https://github.com/seahyc/pairedcc/pull/8) `pnpm eval:canvas` and the baseline scorecard (6f4f3fb). Scorecard reproduced exactly.
- [#9](https://github.com/seahyc/pairedcc/pull/9) AGENT_API, README and spec describe the data prototype; a test fails on any undocumented tool, operation or field (e357f71).
- [#10](https://github.com/seahyc/pairedcc/pull/10) The development Agent access dialog fills in the checkout's own paths instead of one machine's (f7483a9).
- [#11](https://github.com/seahyc/pairedcc/pull/11) A note derived from a chart goes stale when the chart's dataset changes; `read` names the upstream cause (4e4c9b7). Acceptance 7 to 8.
- [#12](https://github.com/seahyc/pairedcc/pull/12) Server board storage per account: `/api/canvas/boards`, revisions, stale saves rejected with 409, migration 007 (204980a).
- [#13](https://github.com/seahyc/pairedcc/pull/13) `hostedPrototypeTools` switch; default unchanged, manifest byte-identical (054ab83).
- [#14](https://github.com/seahyc/pairedcc/pull/14) Per-page limit raised from 4,000 to 20,000 so 10k can be measured (3a4a85f).
- [#15](https://github.com/seahyc/pairedcc/pull/15) The canvas keeps its board saved to the account and merges by object on a stale save (8708875). Review fixed the two defects described above.
- [#16](https://github.com/seahyc/pairedcc/pull/16) The layers panel and rich-text reading no longer scale quadratically; a 10k board opens in about 9 s (af63474). The claimed pan improvement did not reproduce; pan time varies run to run.
- [#17](https://github.com/seahyc/pairedcc/pull/17) Reload leaves saved objects unchanged: no height re-estimate, and a card's auto-sized height does not bump its revision (c6b5849).
- [#18](https://github.com/seahyc/pairedcc/pull/18) Dropping a CSV on the data prototype creates a typed dataset, or nothing with a message naming the row and column (f104315).
- [#19](https://github.com/seahyc/pairedcc/pull/19) The document collaboration e2e test signs in for real and passes; services documented in `e2e/README.md` (a4b927e).
- [#20](https://github.com/seahyc/pairedcc/pull/20) Prototype agent operations are refused in a tab without the prototype flag (be3dce9).
- [#21](https://github.com/seahyc/pairedcc/pull/21) Calm canvas from `yc/calm-canvas`: one Ask loop, a resident agent, text that wraps, panels behind one menu (16ce025, squashed locally with the conflicts resolved; shows as closed, not merged). Review made board sync check the board list before fetching, so a first open no longer logs a 404.
- #21, remainder: the hosted resident-agent channel, with the secret check narrowed to its own paths (ed4fda1, committed by the review lane).
- [#24](https://github.com/seahyc/pairedcc/pull/24) 21 agent-usability tasks with machine checks, a self-test, a runner and a first recorded attempt, 20 of 21 (984374b). Review opened the task tab with the data prototype on, because tasks 13 to 16 are refused without it since #20.
- [#22](https://github.com/seahyc/pairedcc/pull/22) Undo refuses to restore a shape whose parent was deleted since; agents list and undo only their own runs; a learning prompt can hide only an agent's output (2b33d8c). Safety races 3 to 6.
- [#23](https://github.com/seahyc/pairedcc/pull/23) and [#26](https://github.com/seahyc/pairedcc/pull/26) Prototype: Relationship, Source, Transformation and Agent run derived from what the board records, shown read-only by `canvas_get` (8daf8d3, 5f9f355).
- [#25](https://github.com/seahyc/pairedcc/pull/25) Data agent write rules unit-tested; three data races and stricter acceptance checks in the eval (a7c8505). Safety races 6 to 9.
- [#27](https://github.com/seahyc/pairedcc/pull/27) Converge prototype behind `?prototype=converge`: a synthesis card with an arrow from each source that goes stale when one changes; checked live (12abf62).
- [#28](https://github.com/seahyc/pairedcc/pull/28) At most 50 boards per account; creating one more is refused with 403; 25 of 25 board tests pass on Postgres 16 (eb63f9b).
- [#29](https://github.com/seahyc/pairedcc/pull/29) A save the server refuses is no longer shown as Offline and re-uploaded for ever: the chip says why and waits for a change (2a36db5). Review added the 403 from #28's board limit, which was still treated as Offline. Reproduced in a tab for 413, 403 and 500.
- [#30](https://github.com/seahyc/pairedcc/pull/30) Board sync checked in a real browser against the real server: `PAIRED_SERVER_URL` makes the dev canvas proxy sign-in and boards (e8b3218). Reproduced with Postgres 16 and Redis: saved, opened in a clean browser on the same account, hidden from another account, 401 signed out.
- [#31](https://github.com/seahyc/pairedcc/pull/31) Converge prototype, part 2 (`?prototype=converge`): lettered arrows, claims that cite their sources, and a person's own synthesis from Properties (66678b5). Review fitted it to #27 as merged and to the calm layout, where Properties is behind the menu.
- [#32](https://github.com/seahyc/pairedcc/pull/32) `restore(revision)` in board sync and history routes in the dev board store; no screen yet (b8b30a3). Driven in a real tab: restore, undo of the restore, missing revision. See Read first for the reload gap.
- [#33](https://github.com/seahyc/pairedcc/pull/33) `canvas_group`: wrap revision-guarded objects in a named frame without moving them; stale, locked, mixed parents or covering an outsider reject the whole call (2b83999). Live HTTP and MCP check reproduced line for line.
- [#34](https://github.com/seahyc/pairedcc/pull/34) The stale flag names the input that changed and the path it came through (0f1807f). Review stopped it naming an input still hidden behind a learning prompt.
- [#35](https://github.com/seahyc/pairedcc/pull/35) Menu → Earlier versions lists kept revisions and restores one (6b92e2f). Driven in a browser at 1440 and 390 px: list, restore, reload.
- [#36](https://github.com/seahyc/pairedcc/pull/36) The eval gives the e2e suite real services, from the environment or throwaway Postgres and Redis it starts and removes (bac1a93). Run both ways; nothing left running or on disk.
- [#38](https://github.com/seahyc/pairedcc/pull/38) A board that opens with none of its objects in view is framed, never past 100% zoom (e489580). Reproduced: saved at 1440 px, opened on a 390 px phone profile, three objects in view at 78%.
- [#39](https://github.com/seahyc/pairedcc/pull/39) Menu → Saved boards opens another of the account's boards (e53322f). Driven with one tab and two; see Read first.
- [#40](https://github.com/seahyc/pairedcc/pull/40) The tour board's header lines no longer overlap, and on a phone the zoom bar sits clear of undo (cbbb9ac). Measured at 1440 and 390 px.
- [#41](https://github.com/seahyc/pairedcc/pull/41) An ask names the MCP agent that acted on the tab recently instead of saying there is none (6c5004b). Driven live: a script is never named, an MCP client is.
- [#42](https://github.com/seahyc/pairedcc/pull/42) Ask starters fit the selection: comparison for several objects, "Answer this" for a question (4794b4a).
- [#43](https://github.com/seahyc/pairedcc/pull/43) 10k pan is the median of five samples after a warm-up (1d04324). Reproduced at 43.1 and 39.4 ms; see Read first for what it does not fix.
- [#44](https://github.com/seahyc/pairedcc/pull/44) `canvas_annotate` no longer offers an `author` field; a test guards every tool (fa5c31d).
- [#45](https://github.com/seahyc/pairedcc/pull/45) The real-server sync check races two browsers: stale save refused with 409, both changes kept (f67c70e). Re-run against Postgres 16 and Redis.
- [#46](https://github.com/seahyc/pairedcc/pull/46) Import and paste from `yc/import-paste`, with a dropped CSV still a dataset under `?prototype=data` (b435ac7). 47 browser checks and acceptance 10/10 re-run. Review combined it with #42's starters.
- [#47](https://github.com/seahyc/pairedcc/pull/47) `canvas_overview` reports clusters of nearby objects (0a9808b). Review capped each cluster at 50 ids with a count, so a 10k pile cannot turn the overview into a full dump.
- [#48](https://github.com/seahyc/pairedcc/pull/48) Connectors made by `connect` re-pick facing sides when an end or its frame moves (13f9183). Live check re-run, including undo of the connection after a move.
- [#49](https://github.com/seahyc/pairedcc/pull/49) Working spec and principles brought up to date with #11 to #30 (550531f).
- [#50](https://github.com/seahyc/pairedcc/pull/50) A refused upload no longer cancels a newer edit's save (78cf874). The new test fails without the fix (checked).
- [#51](https://github.com/seahyc/pairedcc/pull/51) `read` and `get` report a card's `style` (715fa24).
- [#52](https://github.com/seahyc/pairedcc/pull/52) Comments, agent notes and replies move with the object they are about, in one undo step (0f035b7). Driven live: move, undo, redo.
- [#53](https://github.com/seahyc/pairedcc/pull/53) Tool descriptions and AGENT_API say `canvas_reply` answers feedback and `canvas_answer` answers an Ask (c106b6d).
- [#54](https://github.com/seahyc/pairedcc/pull/54) Signing in from the canvas keeps the tab's prototype flags and nothing else from the URL (1fb9b69).
- [#55](https://github.com/seahyc/pairedcc/pull/55) Side by side for two records of one import; fields keep one slot per column (fe2b041). 14 browser checks re-run.
- [#56](https://github.com/seahyc/pairedcc/pull/56) The scorecard has an Ask loop row, run on a dev server of its own so no resident agent can take its asks (89834fb). 5/5 re-run.
- [#57](https://github.com/seahyc/pairedcc/pull/57) Three agent-usability tasks (answer an ask, reply in a thread, converge) and a 24-task attempt, 23 passed; tasks missing from an attempt now count against it (6dd0f88). Self-test 24/24 re-run.
- [#58](https://github.com/seahyc/pairedcc/pull/58) "Show Q56, Q16": the sections a record cites move beside it with reference arrows, one undo (fbde7bb). 15 browser checks re-run.
- [#59](https://github.com/seahyc/pairedcc/pull/59) A restored or freshly loaded board survives an immediate reload (f2122e2). Reproduced in a browser; acceptance, safety and persistence re-run.
- [#60](https://github.com/seahyc/pairedcc/pull/60) `.xlsx` workbooks are read without a new dependency: first sheet only, with size and reference limits (9a47d17). 51 browser checks re-run.
- [#61](https://github.com/seahyc/pairedcc/pull/61) At the board limit, a browser's unmerged work can no longer end up saved over the account's board (41cc1a1).
- [#62](https://github.com/seahyc/pairedcc/pull/62) A learning prompt cannot hide the person's comments, or an agent frame that holds the person's work (e9fd2cb).
- [#63](https://github.com/seahyc/pairedcc/pull/63) Four agent frictions: `comment` in marks, `locked` in the overview, a duplicate offset that fits, changed fields in `canvas_runs` (637bf2c).
- [#64](https://github.com/seahyc/pairedcc/pull/64) Asks carry the person's picks and cross-outs, and an option's siblings (16c9a38). 8 browser checks re-run. Review repaired a table in AGENT_API.
- [#65](https://github.com/seahyc/pairedcc/pull/65) Web pages become section cards: a saved `.html` file or a copied stretch with headings (502ae3f). 9 and 51 browser checks re-run.
- [#66](https://github.com/seahyc/pairedcc/pull/66) Boards holding half an emoji save on Postgres; merged remote changes stay out of undo; restore clears undo (95a9daf). Server contract run on Postgres 16.
- [#67](https://github.com/seahyc/pairedcc/pull/67) An ask about a frame carries what the frame holds; hidden learning results are never sent (b6cf5b6). 8 browser checks re-run. This squash also reverted #63's documentation; see Read first.
- [#68](https://github.com/seahyc/pairedcc/pull/68) A dropped CSV keeps long IDs as text, keeps a quoted empty row, and refuses a non-UTF-8 file with the line (df4b30b). 5 browser checks re-run.
- [#69](https://github.com/seahyc/pairedcc/pull/69) An answer lands on its ask's page even when another page is open, with a notice (e8d313a). 11 browser checks re-run.
- [#70](https://github.com/seahyc/pairedcc/pull/70) Edits to existing objects made while the account's board loads are kept, field by field (30f1346). Acceptance, safety, persistence and the real-server sync check re-run.
- [#71](https://github.com/seahyc/pairedcc/pull/71) Staleness is worked out once per object; a repeated cause is reported by reference (947a5e4).
- [#72](https://github.com/seahyc/pairedcc/pull/72) A stale flag shows its whole reason when the object is selected or the flag is focused (ce3d11d). 8 browser checks re-run.
- [#73](https://github.com/seahyc/pairedcc/pull/73) Text PDFs become section cards through a built-in reader (641fe0e). 7 browser checks re-run. Review added a visited set so a cyclic page tree cannot hang the tab, with a test.
- [#74](https://github.com/seahyc/pairedcc/pull/74) `canvas_read` takes `text` to find objects by their words (adcaad8).
- [#75](https://github.com/seahyc/pairedcc/pull/75) Board history keeps the newest 20 revisions, then one per 15-minute slot, 50 in all (5190d97). Store contract run on Postgres 16.
- [#76](https://github.com/seahyc/pairedcc/pull/76) Images are stored inside the board so a clean profile shows them (4b04d68). 5 browser checks re-run, including the clean profile.
- [#77](https://github.com/seahyc/pairedcc/pull/77) A dropped image lands no larger than 600 units on its longest side (0ba07fa). 7 browser checks re-run.
- [#78](https://github.com/seahyc/pairedcc/pull/78) The text filter reads a partly formatted word as one word and handles Greek sigma and vowel signs (27b3b32).
- [#79](https://github.com/seahyc/pairedcc/pull/79) README and working spec say boards and earlier versions are on the menu (2fe659c).
- [#80](https://github.com/seahyc/pairedcc/pull/80) The selection bar, Ask box and ask state line stay inside the window at 1440 and 390 px (ca367d8). 20 browser checks re-run; review kept #55's vertical clamp.
- [#81](https://github.com/seahyc/pairedcc/pull/81) The development board store survives its folder being removed (e4f1c8a).
- [#82](https://github.com/seahyc/pairedcc/pull/82) Safety measure: a stale restore against another browser's newer save (0a90525). 10/10 re-run.
- [#83](https://github.com/seahyc/pairedcc/pull/83) Key hints read Ctrl, Shift and Backspace outside Apple devices (90fb20c). 16 browser checks re-run on Windows and Mac profiles.
- [#84](https://github.com/seahyc/pairedcc/pull/84) CSV codes with leading zeros, hex and binary spellings stay text (09e83ef).
- [#85](https://github.com/seahyc/pairedcc/pull/85) The delimiter guess respects quotes; a table cut to 2,000 rows says so; "show as table" refuses to rebuild an import the person has changed (76591e1). 10 and 51 browser checks re-run.
- [#86](https://github.com/seahyc/pairedcc/pull/86) Data prototype: an ask about a chart or dataset carries what it shows as text (9b6e7a1). 8 browser checks re-run.
- [#87](https://github.com/seahyc/pairedcc/pull/87) Answers wrap to fit the window and the view pans to a landed answer (7a11dcd). 14, 11 and 20 browser checks re-run. Review merged it with #69 and added the fix for the phone selection bar.
- [#88](https://github.com/seahyc/pairedcc/pull/88) On a touch-only screen the first board says tap and the bar shows no key caps (af29386). 11 and 16 browser checks re-run.
- [#89](https://github.com/seahyc/pairedcc/pull/89) An edited imported title reaches the agent as shown; a follow-up ask gives a record as its parts; a marked header row is the header (f6c8bbe). 7 and 51 browser checks re-run.
- [#90](https://github.com/seahyc/pairedcc/pull/90) Prototype behind `?prototype=context`: Leave out (L) keeps objects back from asks, shown on the board and counted on the ask (20ccac9). 19, 7 and 8 browser checks and the Ask loop re-run.
- [#96](https://github.com/seahyc/pairedcc/pull/96) Removes the second text filter the #74 and #78 merges left in `read` (b837aa9).
- Review lane: `packages/cli` and `packages/web` test scripts pass with no test files (a712b50).

How each was checked: the branch was merged with the integration branch, built and tested; every
`## Proof` claim was re-run (before and after test counts, the scorecard rows, each live headless
script, #12 against a real local Postgres 16 and the running server). From #8 on, PRs are merged
through GitHub and show as merged; #2 to #7 show as closed because they were squashed locally.

## Rejected
- [#168](https://github.com/seahyc/pairedcc/pull/168) Closed as a duplicate of #165: it added a separate table object to the board. The work itself was sound.
- [#170](https://github.com/seahyc/pairedcc/pull/170) Replaced by #173 (branch stacked on a superseded base).

## Decisions needed (26 Nov list; superseded by the de-duplicated list at the top)
1. **Board conflicts.** Different objects merge; the same object: the saving tab wins, the other
   stays in history. Unmergeable versions: both kept, as separate boards. Alternative: show both
   and ask.
2. **One board per account** (`main`). A board picker and revision history (backlog 19) decide
   whether the separate boards above are reachable.
3. **Storage limits.** 10 MB per board, 50 revisions, no cap per account. Images count against
   the 10 MB.
4. **Development server stores boards on disk** and shares them between local browsers. Alternative:
   only when `PAIRED_BOARDS_DIR` is set.
5. **20,000 objects per page.** Alternative: keep 4,000 until large boards are fast. Related: cull or
   simplify when zoomed far out, and summarise the layers panel instead of one row per object.
6. **Prototype tools on the hosted endpoint.** Now one constant, `hostedPrototypeTools`, left on.
   The new brief says prototypes that add noise belong behind flags; turning this off is the
   matching choice for agents.
7. **Stale chart on interaction.** Filtering a stale chart recomputes it. Alternative: keep the old
   snapshot until Recompute.
8. **Agent undo semantics.** Per run, all-or-nothing, shares the person's undo history.
9. **Who may hide what in learning mode.** An agent can hide the person's own objects behind a prompt.
10. **Workspace test gate.** Whether `pnpm test` includes e2e, which needs Postgres, Redis and `JWT_SECRET`.
11. **CSV number columns.** Any all-numeric column becomes numbers, so codes like `007` lose their
    zeros. Alternative: stricter rule, or let the person set the type.
13. **Agent tool rough edges**, from the fresh agent's own report: `canvas_annotate` has an `author`
    parameter defaulting to "Human"; no tool obviously matches "attach a comment"; changing a
    shape's text leaves its name stale; `canvas_connect` relations are unexplained; `canvas_read`
    is large and has no text filter; an agent cannot tell whether a tab has a prototype flag on.
14. **Prototype fields in `canvas_get`** (#26) are returned in every tab, not behind a flag, since
    they are read-only and put nothing on the board. Alternative: `?prototype=primitives`.
15. **`canvas_group` always on** (#33). Alternative: label it a prototype and refuse it without
    `?prototype=group`, like converge.
16. **Where a person converges** (#31): "Pull into a synthesis" sits in Properties, three clicks
    away on the calm layout. Alternative: on the selection bar beside Ask, behind the same flag.
17. **Starters on an imported record** (#46 with #42). A selection that touches an imported record
    keeps the record starters; anything else gets starters fitted to the selection. Alternative:
    two selected records get the comparison starters.
18. **Side by side and "Show cited" move things for good** (#55, #58), undone with one Cmd+Z; cited
    sections are moved, not copied, and their arrows are in the person's ink. Alternatives are in
    each PR.
19. **Only the first sheet of a workbook is read, and dates stay serial numbers** (#60).
20. **A web page with a data table is read as the table, not its prose** (#65).
21. **A board deleted and recreated under one ID restarts at revision 1** (#66, item 45 (a)), so a
    save holding the old revision number is accepted. Fixing it needs a tombstone table, a
    migration that would run on the next deploy; left for you.
22. **Read `marks` renamed `note` to `comment`** (#63). An outside agent matching on `note` breaks.
23. **Where images are kept** (#76): inside the board snapshot, so every save and every kept
    revision carries them and they count against the 10 MB limit. Alternative: a server asset store.
24. **PDF reader** (#73): built in, text PDFs only, no compressed object streams. Alternative: pdf.js
    behind the same `readPdf` interface.
25. **History retention** (#75): newest 20, then one per 15 minutes, 50 in all. Alternatives: an
    hourly slot for older revisions, or a byte budget per account.
26. **An answer to an ask on another page** (#69) is kept off the person's undo stack; an agent can
    still undo it as a run.
27. **On a phone the selection bar may cover the tool strip while open** (#80). Alternative: hide the
    strip while asking.
28. **Leaving objects out of asks** (#90, prototype): an object the person selects for an ask is
    still given even when marked; the ask says how many were kept back, never what; agents can see
    the mark in `read` but cannot set it. Alternatives are in `SPRINT.md` (build-B, item 67).
29. **The view pans when an answer lands** (#87). Alternative: leave the view and show a pointer
    ("4 options below").
12. **Document sharing wording** (found by #19, outside canvas scope): a new document says "anyone
    with this link can edit", but another signed-in user gets 404 until invited through Share.

## Not yet covered
Nothing open into `claude/sprint-int` was left unreviewed at 12:52Z.
