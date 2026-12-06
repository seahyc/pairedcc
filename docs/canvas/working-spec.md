> Ownership update, 17 Nov 2026: this canvas now belongs to Paired (`packages/canvas`). Mentions of Picabird below describe the original discussion; Picabird is again a separate shopping/data project.

# Picabird thinking canvas: working specification

Summary: YC wants a rich thinking canvas for web exploration, research, understanding, learning and data analysis. It should feel like tldraw, Figma, Paper and Miro, with agent primitives treated as foundational. This document separates confirmed requirements from proposals for discussion.

Status: current design discussion; not an implementation or release specification. Created 2026-11-17.

## Confirmed by YC

- Develop this direction in the Picabird project.
- Both a built-in assistant and external agents are required from day one, using the same object operations.
- Work out the specifications together before implementation.
- Familiar spatial canvas experience inspired by tldraw, Figma, Paper and Miro.
- Rich content including data and interactive widgets; strong primitives for agents are critical.
- The broader ambition covers the web, research, understanding, learning and analysis.
- Investigate combining the experience with Answer.AI Solveit's approach.

## Existing project, inspected 2026-11-17

AGENTS.md, README.md and STATUS.md describe a live-data-for-agents API and landing page. The inspected tree contains the Worker and source adapters, not an existing thinking canvas. Deployment descriptions are historical project records, not live verification in this session. Source-level provenance is a potentially reusable concept. No implementation, deployment, account, branding or pricing change is implied by this discussion.

## Proposed product contract

A persistent shared workspace where a person and agents manipulate the same addressable objects to investigate questions, test ideas and preserve understanding.

The canvas is the primary surface. Conversations, code, tables and widgets are working objects within it. Their exact presentation remains open.

## Proposed interaction loop

1. Bring material onto the canvas: URL, file, image, text, dataset or an initial question.
2. Arrange and annotate it; select particular objects or parts of them.
3. Ask an agent to explain, investigate, transform, compare or build from that selection.
4. Inspect the resulting artifacts beside the originals; try interactive outputs.
5. Edit directly, annotate specific parts, or explore another branch.
6. Preserve useful results and the sources, assumptions and transformations behind them.

## Proposed canvas behaviour

- Pan/zoom, selection and multiselection, direct manipulation, text editing, drawing, connectors, frames, alignment and undo/redo.
- Useful overview at a distance, readable/editable content when focused; exact zoom behaviour to prototype.
- Handwritten and typed annotations can target a whole object or a specific region.
- Object relationships are distinct from visual proximity. Moving a chart does not silently change execution order or context.
- Human and agent edits appear in the same workspace with inspectable authorship/history.

## How humans think intuitively

Endorsed by YC as design grounding, 2026-11-18. These are well-supported findings from cognitive science; the agent primitives below exist to serve them.

1. **Working memory holds only about four things.** People think well by putting their thinking out into the world and working on it there (Clark and Chalmers, the "extended mind").
2. **Moving things is thinking.** People rearrange Scrabble tiles and Tetris pieces to work things out, not to make progress (Kirsh, "epistemic actions"). Arranging a canvas is reasoning, not tidying.
3. **Spatial thinking comes first.** Abstract thought builds on spatial thought (Tversky, *Mind in Motion*). "Close", "above" and "central" are how we reason about ideas.
4. **We think with our eyes.** Grouping, outliers and contrast are seen before they are reasoned about, so a good representation turns a reasoning problem into a seeing problem.
5. **Concrete before abstract.** Understanding starts from specific examples and moves outward. Abstractions without examples don't stick.
6. **Comparing beats describing.** Two alternatives side by side show what one alone can't. This is why Thariq's board works.
7. **Recognising beats recalling.** Picking from options is much easier than producing an answer from nothing.
8. **Rough means unfinished.** A sketchy, rough look tells people an idea is still open to change. A polished look makes them stop questioning it.
9. **Understanding needs effort and repetition.** Reading an explanation feels like understanding, but often isn't.

## What produces understanding

Reading a clear explanation creates familiarity, not understanding (Matuschak, "Why books don't work"). The learning-science findings below describe what does. In each case the learner does the work.

| Mechanism | Finding | Canvas implication (proposal) |
|---|---|---|
| Predict, then check | Committing to a guess before seeing the answer makes the surprise stick, and the error is what teaches. | Before revealing a chart or result, optionally ask "what do you expect?" and keep the guess next to the outcome. |
| Generate and self-explain | Producing an answer or explaining "why" in your own words beats reading it (generation effect; Chi on self-explanation). | Agent asks the human to state a claim or explanation first, then critiques it, rather than writing the conclusion. |
| Retrieve | Recalling something strengthens it far more than rereading it (Roediger and Karpicke, the testing effect). | Resumed work opens with "what did we conclude here, and why?" before showing the answer. |
| Space and revisit | Returning after a delay beats massed study (Bjork, desirable difficulties; Matuschak's mnemonic medium). | Resurface open questions and stale conclusions on return, on a widening interval. |
| Contrast cases | Comparing well-chosen examples reveals which features matter, especially before any explanation (Schwartz and Bransford). | Comparison is a first-class action; agents propose contrasting cases, not only examples. |
| Manipulate the model | Changing an input and watching the effect builds an intuition that static text can't (Victor, explorable explanations; Papert, constructionism). | Any assumption can become a control; dependents update or show as stale. |
| Struggle productively, then get help | Attempting a problem before instruction improves later understanding, if help arrives at the right moment (Kapur, productive failure). | Agent help is offered at a sticking point, not before the attempt. |
| Use it for real | Knowledge applied to a real project in varied contexts transfers; knowledge only rehearsed does not. | Learning sits inside actual work on the canvas, not in a separate tutor panel. |

These mechanisms cost effort, so they apply only when understanding is the goal. See "Working and learning" below.

## Prior art: Bret Victor

Victor's work asks how to make thinking visible and directly manipulable. Its value is in **seeing**, not in effort, so it helps whether you are learning or just getting work done.

| Work | Key point | Canvas implication (proposal) |
|---|---|---|
| "Magic Ink" (2006) | Most software is information software: its job is to answer a question through graphic design, with as little interaction as possible. Interaction is a cost. | The default view of any object answers its likely question at a glance. Controls appear on demand. |
| "Up and Down the Ladder of Abstraction" (2011) | Understand a system by moving between one concrete instance, many instances and the aggregate, with the views linked. | Any aggregate drills down to its rows; any row can be lifted to the pattern. This is the core answer for the 230-tab workbook. |
| "Explorable Explanations" and "Kill Math" (2011) | Numbers in an argument should be adjustable, so readers can explore what depends on them. Replace symbol manipulation with direct manipulation of concrete representations. | Any assumption in a note, table or model can become a control, with dependents updating or marked stale. |
| "Inventing on Principle" (2012) | Creators need an immediate connection to what they create. Any delay between a change and seeing its effect blocks ideas. | Edits, filters and parameter changes show their effect immediately; agent runs show partial progress. |
| "Learnable Programming" (2012) | Show the data, not just the code. Make state and flow visible. Create by reacting to something on screen rather than starting from nothing. | Transformations show sample inputs and outputs inline. New objects start from an example or a suggestion, not a blank card. |
| "Media for Thinking the Unthinkable" (2013) | New representations make new thoughts possible. Multiple linked views of one model let you see it from several angles at once. | Tables, charts, notes and widgets are views of the same underlying object, not copies of it. |
| "Seeing Spaces" (2014) and Dynamicland / Realtalk (2017–present) | Computation should be visible, physical and shared, so people can gather around it, point at it and change it together. "Realtalk is not a codebase. It's a poster gallery." | Everything that matters stays on the canvas, inspectable and pointable. Agent work is visible objects, not hidden state. |

## Prior art: Andy Matuschak

Matuschak's work asks how people actually come to understand and remember things, and what that means for tools. Much of it is about **learning specifically**, so most of it applies in learning mode (see "Working and learning").

| Work | Key point | Canvas implication (proposal) |
|---|---|---|
| "Why books don't work" (2019) | Books and lectures assume understanding transfers by exposure. It doesn't; the reader must do the cognitive work, and the medium can be designed to prompt it. | In learning mode, the canvas prompts the learner to engage instead of only presenting conclusions. |
| "How can we develop transformative tools for thought?" (with Michael Nielsen, 2019) | Transformative tools change how people think, not just how fast they work. They come from deep insight into a real problem, built with serious users, not from generic features. | Prove the canvas on one demanding real workflow, such as the workbook, before generalising. |
| Quantum Country and the mnemonic medium (2019) | Embedding spaced-repetition review in the reading makes memory a choice. Memory is the foundation that understanding is built on. | Learning frames can turn key claims into review prompts that resurface over time. Off by default elsewhere. |
| Evergreen notes (working notes) | Notes should be atomic, concept-oriented and densely linked, and keep developing over time. They compound across projects instead of being written once for one task. | Notes are addressable objects that can be reused and linked across canvases, not trapped on one board. |
| "Tools for thought as cultural practices, not construction projects" | A tool succeeds only alongside the practices people develop around it. | Ship worked example canvases that show how to use it, alongside the features. |
| AI-augmented learning and the "Wizard-of-Oz" learning assistant (2024–2026) | He tested what a good tutor actually does, using a human before building any AI version. Guidance should be embedded in the learner's real work, not a separate chat. An AI that thinks for you skips the processing that creates understanding. | The agent works on the same objects, at the point of need. In learning mode it scaffolds instead of answering. |
| "Apps and programming: two accidental tyrannies" (early 2026) | Apps trap capabilities in silos, and programming is too hard for most people to escape them. His malleable reading prototype lets extensions by different authors compose on the same text without knowing about each other. | Widgets and extensions declare what they contribute and compose on shared objects, as in the widget contract. |

## Working and learning

The canvas serves two kinds of sessions, and many sessions mix them.

- **Working:** the goal is a result, such as an answer, a decision, a chart or a draft. Understanding beyond what the task needs is optional.
- **Learning:** the goal is that the human comes to understand or remember something.

Rules:

1. **Working is the default, and it must be seamless.** The agent does what is asked, directly and quickly. No quizzes, predictions or "explain it yourself" prompts by default.
2. **Victor's principles are always on.** Visible state, linked views, adjustable assumptions, drill-down and immediate feedback make work faster and safer as well as more understandable. They cost the user nothing.
3. **Matuschak's effort-based mechanisms are opt-in.** Prediction, retrieval, self-explanation, spaced resurfacing and "struggle first" turn on only when the human signals a learning goal, for example on a frame brief ("I want to understand this") or on a single request.
4. **Learning prompts never block.** Any prediction, review or explanation prompt can be skipped in one action, and the result is then shown directly.
5. **Mode belongs to a frame or request, not the user.** One canvas can hold a frame for learning a topic beside frames that just get work done.
6. **Cheap understanding is always available.** Even in working mode, every result keeps its sources, assumptions and transformations, so the human can check *why* whenever they choose.

Open question: whether the agent should ever suggest switching to learning mode, for example when the same concept is repeatedly re-asked. Proposed default: no unprompted suggestions until tested with YC.

## Working-mode reference: Thariq's board

Source: frames sampled every three seconds from the 36-second clip in [Thariq's post](https://x.com/trq212/status/2122438328079524159), inspected 2026-11-18. The clip shows the board, not the agent's implementation.

The board is a scratchbook: the agent generates, the human judges, and ideas branch out by association. It fits most of the principles above:

- Thinking lives on the board.
- Arrangement carries meaning.
- Alternatives sit side by side.
- The human recognises and picks rather than specifying.
- Roughness is visible.
- Pointing replaces prose.
- Rejected options stay visible.
- Selected directions become playable.

### Visual language: whose is what, at a glance

| | Human | Agent |
|---|---|---|
| Notes | Pink cards, handwriting font, short ("I like A here.") | Lavender cards, plain type, ✦ mark, long and structured |
| Ink | Pink circles around picks, X through rejects | Indigo arrows linking its notes to what they discuss |
| Captions | — | ✦ caption under every generated artifact, with status: rough, try A/B, locked, PLAYING |
| Role | Judges: picks, rejects, asks | Generates, interprets, critiques, asks, reports back |

Authorship must be **visible at a glance** through this visual language, not only inspectable in history.

### Agent conversation loop

1. **Read back:** restate how it understood the human's mark before acting ("How I read your note: … Correct me on the board if I've got it wrong").
2. **Propose:** generate options side by side, labelled rough until a direction is picked.
3. **Give a view:** "My read: … I lean to the spikes", with reasons.
4. **Ask:** hand decisions back as short numbered questions.
5. **Tell the human how to answer:** "Mark the ones worth a proper render, or mix them."
6. **Close:** "Done: smash A and the spikes are in; the cracks and smash B are out." Resolve the marks it addressed.

### Marks as a queue

Human feedback (notes, picks, rejects, ink over an artifact) counts as an **open mark** until the agent addresses it. The canvas shows the count ("96 items · 0 open marks"), and resolved marks show a ✓. Judgement belongs to the human: agents read picks and rejects but do not set them.

### Gaps for Paired beyond the board

- **Converge:** branching by association sprawls. Paired needs a way to pull branches into a synthesis or conclusion.
- **Data and models:** the board is creative work. Research and analysis also need the ladder of abstraction, adjustable assumptions and stale-marking.
- **Learning:** picking from options suits working mode. Learning mode asks the human to generate first.

The research equivalent of "four character concepts" is several hypotheses, framings or *definitions* side by side, for example three definitions of "paying hirer", each with its own number and trend.

## Proposed foundational primitives

| Primitive | Contract |
|---|---|
| Object | Stable ID, type, content/state and revision; both humans and agents can read and modify it. Position is presentation state. |
| Selection | Explicit targets: object IDs, text ranges, image regions, rows/cells or data points, as supported by object type. |
| Frame | A named spatial grouping that can carry an investigation brief; rules for inherited context remain to be decided. |
| Relationship | An inspectable connection such as derived-from, alternative-to or depends-on. Decorative connectors remain possible. |
| Source | A reference to origin and retrieved version, with exact location where available. Generated interpretation remains distinguishable from source material. |
| Transformation | Named inputs and parameters producing outputs. Records the input revisions used; changed inputs can mark results stale. |
| Widget | An interactive view with readable state, supported actions and outputs. Manipulation updates shared state, rather than hiding essential meaning inside a rendered page. |
| Agent run | Request, context, allowed edits, progress and resulting changes; cancellable, inspectable and attributable. |

## Proposed agent interface requirements

- Discover an overview, then read only relevant object details; do not require full-board dumps or screenshots for ordinary operations.
- Read semantic object state as well as inspect visual appearance when needed.
- Create, update, connect, group, arrange and annotate objects through structured operations.
- Work against known revisions. Detect stale edits; never silently replace a newer human edit.
- Make a coherent operation reversible without undoing unrelated human work. Concurrency semantics remain an architectural question.
- Widgets expose state and actions to the agent; generated HTML alone is insufficient for critical interactions.
- Execution and other side effects have explicit boundaries. Storage, sandbox, permissions and external-agent authentication are unresolved.
- MCP is a possible transport, not the domain model or the entire agent product contract.

## Solveit: what to borrow, what to verify

Borrow editable working context, small inspectable steps, code/notes/dialogue together, and shared execution state. A spatial workspace needs explicit context and dependencies because it has no single linear order.

Unresolved: integrate the actual Solveit runtime/client, offer an optional bridge, or adopt its principles with another execution system. No dependency chosen.

Sources inspected in the discussion:
- https://www.answer.ai/posts/2025-10-01-solveit-full.html
- https://www.fast.ai/posts/2025-11-07-solveit-features.html
- https://github.com/AnswerDotAI/solveit_client
- https://gist.github.com/jph00/9e7b444aba5ecf6d14295ba2cee890c3

## Proposed first end-to-end acceptance scenario

Import a non-confidential dataset and references. Select a subset and ask for an explanation plus an interactive chart. Filter or manipulate the chart directly. The agent can read that exact state, explain the selected values, and add another result nearby. A manual annotation survives agent revisions. Changing an input marks dependent outputs stale. Reopening restores the saved work and useful context.

This tests the shared human/agent workflow before choosing the full object catalogue. Use synthetic or expressly permitted data; do not copy employer data into this project.

## Decisions to discuss first

1. Confirmed: both built-in and external agents from day one. Authentication, transports and supported first clients remain open.
2. First proof of value: research/learning, data analysis, or visual creation?
3. Canvas execution model: object graph with notebook-like execution inside frames, or one shared notebook/runtime with a spatial view?
4. Collaboration scope: one person with agents initially, or multi-human collaboration immediately?
5. Generated-widget freedom: constrained composable components, sandboxed custom widgets, or both?

## Next step

Confirm the first proof of value (research plus data analysis is proposed), collaboration scope and widget extensibility with YC. Refine the user journeys and object contracts before choosing a canvas engine, runtime or implementation plan.

## Proposed first-session scope (awaiting YC)

Research and data analysis first, with native text, drawing, image and annotation support. First-class content objects: note, source/document, dataset, view/chart, interactive widget and dialogue/execution block. These use the shared identities, selections, relationships, runs and revision contracts above.

### Proposed context contract

An agent request starts with explicit selection plus a visible context bundle: selected objects/regions, the local frame brief and pinned references. Agents can discover additional relevant material through structured reads; spatial proximity alone never grants edit scope or silently changes context. Reads and edits have separate scopes. An agent proposal can expand the bundle visibly.

### Proposed widget contract

A widget declares inputs, serializable state, supported actions and outputs. Manual interactions and agent actions update the same state. Agent-generated custom widgets are a proposal; sandbox policy, dependencies, network permissions and trusted actions remain unresolved. Embedding a webpage does not automatically make it agent-operable.

### Proposed collaboration contract

Start with one human working with multiple agents. Design revision/conflict handling for that concurrency immediately. Multi-human live collaboration is a separate product-scope decision, not a prerequisite assumed here.

## Canvas foundation authorised and built: 2026-11-17

YC requested a running, smooth canvas first, with Paper as the visual/interaction reference. The local prototype in `canvas/` uses tldraw 5.6.1, a Paper-inspired shell and a revision-aware browser object interface. See `canvas/README.md` for actual features, checks and limitations. This supersedes the earlier no-implementation checkpoint for the canvas foundation only. Built-in AI, external-agent transport, interactive data widgets and the broader specification remain open. No production deployment or paid license was authorised or performed.

## Local agent access implemented: 2026-11-17

YC requested API/agent access to reproduce Thariq's reference/alternatives/feedback workflow. `canvas/AGENT_API.md` documents the local HTTP/browser relay and stdio MCP adapter. Agents can add image artifacts, bind connections, read targeted feedback, revise specific objects, resolve annotations and render PNG screenshots. Transport is local/development-only and requires an open browser. The Agent studio SVG fixture verifies the workflow but is not an autonomous image-generation agent. A built-in assistant and actual model/provider integration remain open.

## Scratchbook visual language implemented: 2026-11-18

YC asked to replicate Thariq's board. The local canvas now has:

- Human/agent styling (pink handwriting and ink versus lavender ✦ cards and violet arrows).
- Human-only pick (P) and reject (X) marks drawn as rough ink.
- Image captions.
- An "items · open marks" counter.
- Marks in `read`, and `resolve` for any mark.
- MCP instructions describing the agent loop.

Verified live in Dia on a demo page with synthetic data: keyboard pick/reject, agent read-back, questions, a Done note and resolution to zero open marks. Detection of freehand pen ink over an object is implemented but was not exercised live, because synthetic pointer events did not produce a tldraw stroke. Not built: converging branches, learning mode, data widgets. (Each was later built as a prototype behind its flag; see below.)

## Feedback queue and heuristics pass: 2026-11-26

YC asked to anchor the UX on Jakob Nielsen's ten heuristics and Michael Nielsen's augmentation ideas, and to be able to leave feedback inside the canvas as a native primitive. The audit, what was fixed and what remains are in `usability-heuristics.md`.

Built: one-key comments (C) on objects or on a spot on the board; a board-wide queue of comments, picks, rejects and ink with open/resolved state, shown in a Feedback tab with jump, resolve, reopen and Markdown/JSON export; `feedback` and `reply` agent operations (and MCP tools) alongside `resolve`; timestamps on new objects; live save state, an agent status chip, a lost-link banner and a shortcut sheet on `?`.

Verified in headless Chromium against the local dev server: each feedback action, an HTTP and an MCP read returning a comment just left, reply and resolve by an agent, reopen by the human, export, the queue across two pages, and persistence across reload. Not built: comments on part of an object, a human reply box, separate undo per author, a rejected tray, a working chip on objects, a command palette.

## Sprint prototypes merged: 2026-11-26

Built on the sprint integration branch, not deployed. Details are in `packages/canvas/AGENT_API.md`; decisions taken without the maintainer are recorded in `SPRINT.md` under Decisions needed.

- **First acceptance scenario, as a prototype** (`?prototype=data`). A dataset object with typed columns and editable cells, a bar chart view over it, direct filtering and selection by clicking, and agent tools (`canvas_dataset`, `canvas_chart`, `canvas_chart_state`, `canvas_cell`) that drive the same state. `read` reports exactly what a chart shows, including the rows behind the selected bars, and summarises datasets without their rows. Any object can record the inputs it was derived from (`inputs` on create); changing an input marks dependents stale, both in `read` and on the board. Synthetic data only. Not built at the time: import from a file or URL, other chart types, references, a general Transformation object, server-side storage (CSV drop, server-side boards and derived transformations followed the same day; see below).
- **Agent interface.** `canvas_overview` lists one level of a page compactly with paging, so agents read detail only for the IDs they need. Each agent operation is recorded as a run; `canvas_undo_run` reverses one run, field by field, and refuses if the human or a later run has since changed what it touched or locked it. The run ledger lives in the open tab and is lost on reload.
- **Learning mode, as a prototype** (`?prototype=learning`, `canvas_learn`). Predict-then-check and generate-first prompt cards hide a result until the person answers or skips in one click; agents read the response but cannot answer. Not built: a per-frame learning switch. Check me and a spaced return of settled thoughts later reached every board without a flag (#141, #149; see below).

Verified with unit tests and headless-browser scripts over the HTTP relay and MCP stdio (`tools/verify-data-agent.cjs`, `verify-data-prototype.cjs`, `verify-runs.ts`, `verify-learning.cjs`). `pnpm test` runs the unit tests only; these scripts and every other browser check that needs no model or outside service run with one command, `pnpm --filter @pairedcc/canvas verify:all` (`tools/verify-all.mjs`, #113).
## Calm canvas and the Ask loop: 2026-11-26

YC tried the heuristics build and rejected it: hard to use, noisy, too flexible and open-ended, text ran off the board, and nothing showed how to get the agent to respond. The anchor moved from Jakob Nielsen's heuristics to the nine findings above plus Solveit; `principles.md` records what each demands, what is built and what is missing.

Built: a first board of three things with panels behind one menu; a five-tool strip; double-click to write; an action bar on the selection (Ask, Pick, Cross out, Comment); asks as board objects that show waiting, working, answered or failed and what the agent was given; a resident agent that answers asks with the local Claude Code CLI in about three seconds, with one short card or two to four alternatives; plain and pasted text wrapping at a reading width. An existing saved board is kept as its own page and the calm board opens beside it.

Verified in headless Chromium on a fresh profile with `packages/canvas/tools/verify-calm.mjs` (36 checks). Not built at the time: learning mode, context pinning or hiding, streaming answers, images in context. Since then Check me is on every board (#141, #149), Leave out and Pin are in the context prototype (#90, #121) and an ask gives an image by what the board knows of it (#109); streaming answers are still not built (see below). Listener presence on the hosted relay exists only for accounts the resident agent serves (#21, `CANVAS_RESIDENT_ALLOW`); for any other account an ask says no agent is listening for it, because the relay cannot tell whether an MCP client will read asks.

## Sprint work merged later: 26 Nov 2026

Built on the sprint integration branch, not deployed; PR numbers refer to `seahyc/pairedcc`. Prototype features stay behind their `?prototype=` flag.

- **Boards saved on the server.** Per-account boards with revisions and stale-write rejection (409) in Postgres (#12). The canvas saves to the account a moment after each change, merges a stale save by object, moves a browser's board up at first sign-in and opens the account's board in a clean browser (#15). A refused save (too large, or over the account limit) says why on the save chip and is not re-uploaded until the board changes (#29); an account keeps at most 50 boards (#28). The dev canvas can be pointed at a real server with `PAIRED_SERVER_URL`, and `verify:sync-server` checks sign-in, save, a clean browser and account isolation against Postgres and Redis (#30). The API also lists an account's boards and their revisions and deletes a board. Menu → Earlier versions lists the open board's kept revisions and restores one as the newest revision: edits are saved first, the board as it was stays in history, and a save from another tab or device in the meantime is refused, not merged (#32, #35). Each version says in a few words what changed since the one kept before it ("You wrote “Which bread…”", "Walker answered “…” with 3 options", "Picked “A · …”", "Moved 2 things"), worked out in the browser from the kept snapshots (item 297, `src/history-changes.ts`). Menu → Saved boards, shown only when the account holds more than one board, opens another (for example a browser's earlier work kept as its own board); the current board is saved first and the browser reopens the chosen one after a reload (#39). There is no rename or delete on the canvas.
- **Data prototype, continued.** Staleness follows inputs up the chain and `read` names the upstream cause (#11). Dropping a CSV creates a typed dataset, or creates nothing and names the bad row and column (#18). The prototype's agent writes have unit tests and eval races (#25). Converge (`?prototype=converge`, `canvas_converge`): one agent synthesis card that records its sources as inputs, with a derived-from arrow from each (#27).
- **Prototypes stay off the default board.** A tab without the matching flag refuses `canvas_dataset`, `canvas_chart`, `canvas_chart_state`, `canvas_cell` and `canvas_learn` and changes nothing (#20); `canvas_converge` joined the same gate (#27). One switch (`hostedPrototypeTools`, still on) leaves prototype tools out of the hosted manifest (#13).
- **Foundational primitives, as derived views.** Relationship, Source, Transformation and Agent run are typed values computed from what the board already records (#23). `canvas_get` shows an object's relationships (incoming and outgoing, with hand-drawn arrows as `decorative`), its source and the transformation behind it (#26). There is no stored Relationship or Transformation record and no UI for them.
- **Shared edits.** Reload leaves saved objects and their revisions unchanged (#17). Run undo refuses to restore a shape whose parent frame has since been deleted; an agent lists and undoes only its own runs; a learning prompt can hide only agent output (#22).
- **Large boards.** Up to 20,000 objects per page (#14); a 10k-object board opens in about 8 s (#16). Panning a fully zoomed-out 10k board takes about 40 ms per frame, though single measurements on a busy machine range up to about 75 ms. At 100% zoom, where cards can be read, the same pan holds the 16.7 ms frame budget at 1k and 10k, and the scorecard reports and compares that figure too (#244); the zoomed-out figure is tldraw drawing every object, and is kept as recorded (Decisions needed).
- **Checks.** `pnpm eval:canvas` writes the sprint scorecard (#8). Agent usability: board tasks with machine-checked end states and recorded attempts by a fresh agent (#24), now 51 tasks (33 and 34 from #202, 35 from #207, 36 to 38 from #216, 39 from #225, 40 to 42 from #234, 43 and 44 from #247, 45 from #256, 46 from #262, 47 from #264, 48 and 49 from #282, 50 from #301, 51 from #331); the latest full attempt merged, made on all 50 tasks before task 51 merged, completed 50 of 50 with a median of 3 tool calls (#332, by one fresh agent that read only AGENT_API, with nothing re-run); the one before completed 49 of 49 with a median of 2 tool calls (#310, before task 50 merged; task 07 there is from a focused re-run after the tab was reloaded under the agent; the one before that, #268, completed 46 of 46; the attempt before it, 41 of 42, failed task 11 on a guessed `side` value, fixed in the tool listing by #242). The document-editor end-to-end test signs in through the real magic-link flow (#19).

## Sprint work merged later: 26 to 28 Nov 2026

Built on the sprint integration branch; PR numbers refer to `seahyc/pairedcc`. Items P1 to P5 are YC's direct request (`SPRINT.md`, Backlog) and are on every board; the context prototype stays behind its flag.

- **The card is the question.** A card ending in `?` is sent when the person finishes writing it, any other card is sent with ⌘↵, and there is no question box or starter chips (`7cc29ef`).
- **Few things in view (P1).** A finished thread (its answer picked, or settled) folds to one line, the question and the pick, once the person moves on; pressing the line unfolds it, the choice is saved, and `read` and `canvas_overview` report `folded: true` (#144). F on a frame or a thread dims everything else until Esc; with anything else selected F stays the Frame tool (#145). A card the person writes while in focus joins the focus, with the answers to it, so their words are never behind the veil; an agent's object made elsewhere does not, and the next focus starts without them (#345). At most four unfinished threads stay open on a page: an older answered thread with nothing picked or settled folds to one line (the question, how many options, none picked yet) once four more recently asked unfinished threads are open; waiting, working and failed asks, threads the person unfolded and the thread they are on never fold this way, and agents read it as folded and undecided (#199).
- **Arrangement carries meaning (P2).** An ask gives the group its card sits in, each member with where it sits in words, and the board outlines the group while the ask is answered (#135); each target also carries its `relation` to the card (#142). A question written on empty space inside a group is about that group (#178). Overview clusters and asks carry the group's name (#169). An ask gives up to twelve members of its group, marks a member or target that is another question of the person's with `question: true`, and an answer's result says where its card went (`placed`: `under`, or `right of`) (#205). A closed loop drawn with the pen round two or more objects makes them a group of their own, never chained to what lies outside it; nested loops give nested groups, and O, `canvas_overview` (`loop`) and asks all use it (#204). A pen mark given with an ask says what it is drawn over, at most three named and the rest counted (#208).
- **The whole board and what is settled (P3).** S settles or reopens a thought: a clean print with a small check, saved, one undo, and `settled: true` for agents (#138). O (or Menu → The whole board) shows the page's groups as labelled boxes with open and settled counts; pressing one flies there (#146, follow-ups #166).
- **Suggestions on the board (P4).** A pause on the person's own selection writes at most two faint suggestions under it, or beside it when under is taken, never on agent work, asks or while typing; clicking one writes it as the person's card and asks (#156). They keep one size on screen at any zoom and on a phone (#161) and follow what a thought says, not only its kind (#164); a reason or a proposal is also read in Spanish, French, German, Portuguese, Italian, Dutch, Chinese and Japanese (#203), and a single thought in one of those languages gets its suggestions written in that language; short, mixed or unclear text stays English (#217).
- **Understanding needs effort (P5).** Check me (E) puts an agent's answer away until the person explains it from memory, then shows it to compare (#141). It also works on a settled thought, which then comes back as one quiet line at the board's edge after 1, 3, 7 and 21 days; nothing appears on a board where it was never used (#149).
- **Options on stated dimensions.** `canvas_answer` takes `dimensions` and `values` with alternatives, and each option card lists the same dimensions in the same order (#165); the dimension lines line up across cards (#174), also on an answer that lands on another page (#184).
- **Regroup prototype** (`?prototype=regroup`). `canvas_answer` accepts `arrangements`: two to four named groups of objects on the ask's page per alternative. Each answer card says what picking it does, and picking it (P) moves the objects into one pile per group under a heading with the group's name, clear of the rest of the board, as one undo step with the pick. The agent itself never moves anything, and a tab without the flag refuses arrangements (#206).
- **Context prototype** (`?prototype=context`). Leave out (L) keeps an object out of what asks give (#90); Pin (I) gives an object to every ask on its page (#121). An image or video in an ask is given by its file name, size, caption and alt text (#109); this is on every board. Agents over MCP get only that text; the resident agent also sees the pictures (below).
- **Agent interface.** `canvas_create` without x and y puts the object beside the person's selection, or in their view, clear of everything (#190). `canvas_annotate` takes `side: "beside"` to put the note to the right of its object (#196). A feedback target carries `editedAt` when its words changed after the comment (#194). An answer's result says whether it closed the ask's queue item (#183).
- **Checks.** `verify:all` runs every browser check that needs no model or outside service and prints a pass/fail table (#113).

Not built: streaming answers; the look of the whole board given to the agent as pixels. (The resident agent is given the pictures of up to three images an ask gives, item 167, and of a pen mark it gives drawn with what is around it, item 168.)

## Sprint work merged 26 to 29 Nov, not listed above

Built on the sprint integration branch; PR numbers refer to `seahyc/pairedcc`. These merged between the sections above but were not written into them. Import and paste are on every board; a CSV dropped as a dataset stays under `?prototype=data`.

- **Converge prototype, part 2** (`?prototype=converge`). The person's synthesis card, with claims cited by source letter (#31).
- **Bringing material in.** A pasted or dropped table, document or spreadsheet becomes cards: records or a table (#46), `.xlsx` workbooks read as the same records or table (#60), saved web pages or a stretch copied from one as section cards (#65), text PDFs as section cards without a library (#73). Two records can be set side by side with their columns lined up (#55), and the sections a record cites brought beside it, linked by arrows (#58); both bring their comments along (#92). Imports keep what the source said: the delimiter guess respects quotes, a table that keeps only its first 2,000 rows says so, and switching between table and cards is refused once the person changed the import (#85); asks use the record as it is on the board, and table headers, pipe-less Markdown tables and fenced code are read as written (#89). A dropped CSV keeps long IDs, quoted empty rows and leading zeros as text and refuses a file that is not UTF-8 with the line and how to re-save it (#68, #84). The web page and PDF readers stay quick or refuse on awkward input (#98, #111). An agent may correct what it imported; the person's imports stay protected (#125).
- **Images.** A dropped or pasted image is placed no larger than 2,048 px on its longest side, keeping its full-resolution asset (#77); imported images are saved in the board, so a clean browser shows them (#76), and images no object shows are left out of the saved board (#107).
- **Asks carry what the person meant.** An ask names the agent that recently acted on the tab instead of saying none is listening (#41). It carries the person's picks and cross-outs, and an ask about one option its sibling options with their marks (#64); an ask about a frame gives what the frame holds (#67); an ask about a chart or dataset gives what it shows (#86); an ask about something in a frame is never hidden by the frame (#104). Comments on the page are followed and read like a frame's contents (#122). A question lifted out of its frame sits in the frame's group, and the overview and O keep it with the frame (#179, #180, #187); a ring of cards inside a full frame is given to the ask, not only named (#185); a target says `inGroup` when it is in the card's own group or loop (#235). Ask starters chosen by the selection (#42) now appear as suggestions on the board, not chips, since the card became the question.
- **Answers land where the person sees them.** An answer goes under its ask on the ask's own page, whatever page is open (#69), and the notice's Show (G) opens that page with the answer selected (#119). An answer that lands while the person looks at its ask is brought wholly into view, and options wrap into rows that fit the window (#87); a tall answer moves clear of what is below and is brought into view (#150, #151); each answer stays next to its own ask (#120), also for questions written close under each other, and state lines never run over the next card (#182); options in two rows stack at their levelled heights (#188). The person's own asks are in the queue (#154). The selection bar and an ask's state line stay inside the window (#80).
- **Agents never take the person's voice.** No agent-facing tool offers an author field (#44); an agent's update that changes the words of something the person wrote is refused and points to annotate (#99); a learning prompt never hides the person's comments or an agent frame holding their work (#62). An agent's note never lands on top of something (#106) and goes beside its target on a card that fits it (#163). A note the person makes by script is the card they would write, keeping its opacity, rotation and a name that follows its text (#176, #193).
- **Agent reads.** `canvas_overview` reports clusters of nearby objects (#47), marks what the person left out of asks (#112), and says marks, card style, settled, what a chart shows (#162), a folded thread's pick and a settled thought's next review (#177). `canvas_read` and `canvas_get` report a card's `style` (#51); `canvas_read` finds objects by their text (#74), matching partly formatted words, Greek sigma, vowel signs and ß (#78, #96, #103, #198); reads give words once and runs list at most ten ids each (#152). `canvas_runs` says which pages each run touched (#139). A change's result gives words as text and a card's style, and `read` lists pages by id and name (#195). `canvas_group` wraps revision-guarded objects in a named frame without moving them, as one undoable run (#33). Folded lines and picks agree, and review dates reach the resident agent but stay off agent copies (#186); O never names a group after a thought being recalled, and agent clusters are O's groups (#191). AGENT_API starts with what most tasks need (#181), with frictions from the fresh attempts answered (#63, #102, #137, #192, #238). The tool descriptions say which tool answers the person's feedback (#53).
- **Keyboard and screen readers.** N then Enter writes a card and Tab moves through the board (#105); menus and dialogs work from the keyboard (#115); a failed ask is retried with the bar's first button or ⌘/Ctrl+↵ (#118); a folded thread is reachable from the keyboard (#160). Each selection is announced (who made it, its text, its state, its place) (#108), and an ask's progress is announced (#101, #129). Staleness is worked out once per object and a repeated cause is reported by reference (#71). Stale flags name the input that changed (#34), show their whole reason when selected or focused (#72), stay readable at the canvas edge and are Tab stops by their drawn size (#94, #124).
- **Keys and devices.** Key hints name Ctrl on Windows and Linux and ⌘ on Apple devices (#83); a touch screen says tap instead of naming keys (#88); the first board keeps a margin on a phone (#130), and the tour's header lines stay apart (#40). A board opened with nothing in view frames its objects, never past 100% (#38). Suggestions work on zoomed-in and narrow phones, survive swipes and read cues in any script (#171); several objects, a frame, a chart, a dataset or a record get theirs in the material's language (#239).
- **Boards and sync.** Board history keeps the newest 20 revisions and about one per 15 minutes before that, at most 50 (#75). A restored or freshly loaded board survives an immediate reload (#59); the account's board is never overwritten when this browser's work cannot be set aside (#61); a board holding half an emoji saves, and merged changes stay out of undo (#66); edits made while the account's board loads are kept (#70); a refused upload does not cancel a newer edit's save (#50). A board saved before the calm canvas gets the calm board when sync loads it (#91), opened on two devices at once it gets one Thinking page (#167), and work done before the first board is laid out stays in view (#95). A tab's prototype flags survive signing in (#54); the development board store survives its folder being removed (#81).
- **On the board.** Comments, notes and replies move with the object they are about (#52); connectors re-pick facing sides when either end moves (#48); a comment's arrow goes round other cards (#200). A card written across a frame's edge is not cut off (#155); a layer name made from an object's text follows the text (#136); a notice stays while the pointer or focus is on it (#128). Moving one object on a big board stays quick (#127).
- **Checks.** The scorecard measures the Ask loop (#56), races a stale restore against a newer save (#82), runs the e2e suite with real services (#36), and reports the 10k pan as the lower quartile of twelve short samples (#43, #100). Agent-usability tasks 22 to 32 and full attempts on 24, 26, 28 and 32 tasks: #57, #97, #131, #159, #172, #173, #175, #189.

## Sprint work merged later: 29 and 30 Nov 2026

Built on the sprint integration branch; PR numbers refer to `seahyc/pairedcc`. All of it is on every board.

- **Groups drawn with the pen.** An ask says which targets only sat beside its card (`beside: true`) and which loop made its group (`loop`) (#209). A short card of the person's (at most six words, not a question) written astride a group-making loop's line names the group: O labels the loop's box by it, `canvas_overview` gives it as the cluster's `name` and `label`, and an ask from inside the loop names its group by it (#212). A loop the person draws round a card is made without a fill, so it never hides what it circles; a pen shape pasted, duplicated or brought back by undo keeps its fill (#221, #229). A note an agent puts on a group targets the frame or the loop and stays outside it, tied by its arrow (#226).
- **Comments are about what they point at.** A card the canvas placed pointing at something (a comment from C, the card Ask opens beside an answer, a clicked suggestion) is sent with exactly its targets and anything else selected, never what it happens to land beside; a card written freely still gives what sits beside it (#223).
- **The agent must visibly respond.** A failed or unheard ask's state line, and on paired.cc the line saying how to get an answer for an account no agent listens for, keep every word and go beside the question when a card sits close under it (#228, #230).
- **Where an agent's object went.** `canvas_image`, `canvas_scene` (with `place: true`) and `canvas_arrange` can leave out x and y as `canvas_create` can (#213), and so can `canvas_dataset` and `canvas_chart`, a chart going beside its dataset (#232). Results say where the object went (`placed`, naming the rule that chose the spot), and `canvas_arrange` lists the objects it now lies over (`covers`) (#218, #229). A note asked for beside a card never lands beside the next card along (#211).
- **The resident agent sees pictures.** It fetches up to three images an ask gives and sends the PNG, JPEG, GIF or WebP ones (at most 3.75 MB) to the model with the prompt, each marked in the prompt; other images keep their text description (#219). A pen mark an ask gives is sent as one screenshot of the marks with what they are drawn over (#222), and a pen mark in an ask carries `over`, the ids of what it is drawn over (#222). A screenshot of a few objects is drawn at their own size, at most 1,600 px on its longest side (#220, #229). An ask on a page that is not open gets no pictures.
- **Replies and Asks.** `canvas_reply` refuses an Ask that is not yet answered and names `canvas_answer` (#233). The hosted manifest leaves out `canvas_answer`'s prototype `arrangements` when prototype tools are off, and the fold index of crowded threads is kept per editor (#215).
- **Dragging on a 1k board.** Moving a card with comments re-routes their arrows from nearby objects only (#224), and only the moved card's arrows re-draw their marker strokes (#227): a plain drag went from about 19 to 24 ms per frame to about 17 to 18, and a card with comments from about 30 to about 21. The performance measure reports both drags.
- **Checks.** Agent-usability tasks 36 to 42 cover placing beside a crowded card and the selection, a scene and a row in place, a note on a named loop, `placed`, `covers` and a pen mark's `over` (#216, #225, #234); the latest merged full attempt completed 41 of 42 with a median of 2 tool calls (#240).

## Sprint work merged later: 30 Nov and 1 Dec 2026

Built on the sprint integration branch; PR numbers refer to `seahyc/pairedcc`. All of it is on every board.

- **Predict, then check (P5).** Check me (E) on the person's own question while its answer has not come is a guess first: a prompt beside the question asks what they expect; when the answer lands it is held behind the prompt (not in the queue either) until they commit their guess or skip, then shown beside the guess to compare. A clarifying question from the agent is never held, `canvas_answer`'s result says `held` so the agent answers once, and undo removes the prompt in one step (#258). Only an answer held behind an open guess makes the question's state line say "held until you commit your guess or skip"; an answer put away to explain from memory leaves the usual line (#261). On a phone the prompt narrows to the window and goes under what it checks when beside would not fit (#259). There, an answer held behind a guess goes under the prompt, and committing shows the answer whole with as much of the guess above it as fits, so the two can be compared (#347). ⌘/Ctrl+↵ in the box commits, and afterwards the board has focus with what came back selected, so P picks the answer at once (#260).
- **Asks read what is written around them.** A question card standing on its own (nothing within the 60 px group gap, inside no group's bounds) is given the nearest group that ends just above it or just left of it within 160 px as its `cluster`, with `clusterNearest: true`; nothing under or right of it is taken, and the group is outlined while the ask is answered (#251). Each object a pen mark given in the ask is drawn over carries `penMark`, the mark's id, so a card circled with one loop says it was circled though the group is named by another card's words (#237). An answer in Chinese or Japanese is held to the same length as one in English (two characters count as a word, cut between characters), and the resident agent and `canvas_answer` say to answer in the person's language (#250).
- **An agent's object stays off the person's frame.** An object placed without x and y never lands over a frame the person is not working in, nor across the edge of one they are working in; one placed wholly inside the frame they are working in is put in it, so it moves with it (#246). A note from `canvas_annotate` without x and y is never drawn across a frame's edge either (#248). A chart that could not go beside its dataset says in `placed` where it went relative to it (#249).
- **Suggestions under a record in a stack (P4).** A record among pasted records gets its suggestions in the gap under it; when the gap is too small for the card a suggestion becomes, the click puts the card beside the selection (#245). On a phone a record read at 100% gets them too, the spot sliding right past the tool strip (#254), and the card a click makes is brought into view, narrowed to the window on a phone, keeping the zoom (#255). Reading a big frame's language reads only its first lines (5,000 lines: 48.5 to 1.3 ms) (#253). A short abstract claim in Chinese or Japanese asks for a concrete example in that language (#241).
- **The first board speaks this device.** A hint card still holding one of the shipped wordings is shown in the words of the device it is opened on (⌘, Ctrl, or tap ✦ Ask), its stored text unchanged; a hint the person edited is shown as they wrote it (#257).
- **Agent interface.** `canvas_overview` takes `format: "markdown"` for the same listing as compact text, one line per object and per cluster (#236). The brief tool listing gives a parameter's allowed values (`side?: under|beside`), and Start here says how to make a heading, that `canvas_page` switches the person's view, which revision `resolve` takes and that `update` keeps a derived card's inputs (#242).
- **Checks.** Agent-usability tasks 43 to 46 cover a dataset and chart clear of the person's frame, a reply to an open question card, an answer in Chinese, and a question written under three plans (#247, #256, #262); each setup refuses on the code before its feature. The latest merged full attempt is still 41 of 42 (#240).

## Sprint work merged later: 1 Dec 2026

Built on the sprint integration branch; PR numbers refer to `seahyc/pairedcc`. All of it is on every board.

- **Nothing on top of anything.** A card the person writes in that grows into a card it did not overlap before pushes that card down by the growth, with the column under it, keeping the gap the person left, in the same undo step; nothing beside or above moves, and words taken out bring the pushed cards back up, never past where they stood (#290). N then Enter in a window too narrow for a card wholly in view (a phone) puts the card clear of everything, with room under it for its state line, instead of over the middle of the view (#273). A copy made with ⌘D or the menu's Duplicate goes to the nearest clear spot beside or under what it copies, inside the frame the original sits in, and the view pans to it when that spot is off screen; one press makes one copy (tldraw's own shortcut used to make a second) and one undo removes it; Alt-drag and paste still place where the person puts them (#284).
- **A copy the person makes is a fresh card.** ⌘D, Alt-drag, the menu's Duplicate and copy-paste keep a card's words, look and author but drop the state of the thread it came from (ask, pick or cross-out, fold, settled, recall, reply target, answered and resolved stamps, first-board seed, pin), so a copied question never says it was answered and a copied option is not a second pick; a page move, undo and the agent's `duplicate` keep everything (#280).
- **What the person is doing stays in view.** A card the person is writing that runs past the window's edge, under the top bar or into the zoom bar's room is brought back into view just enough, with a 16 px margin; along an axis where it cannot fit, the view stays put (#263). A comment or a question about an option (C, or ⌘↵) goes right of it when that spot is in the visible board, else under it when that is, else right as before, never covering anything (#289); on a phone, where neither fits, it takes whichever needs the smaller pan (#292). An agent's reply to a comment the person is looking at is brought wholly into view with the comment, by the same rule as answers, never zooming (#287), and an answer whose question and cards together are wider than the visible board (four options beside a question, or any answer on a phone) brings the answers into view, as one too tall already did (#294).
- **Framing that can be read.** A board opened with nothing in view (a phone, a new tab) is framed whole when it reads at 70% or more, else at 70% on what was last written, answered or marked, clear of the tool strip (#275). Menu → Tour board opens on the tour's first frame in reading order (8% → 70% on a phone) (#286), and Menu → Open board file on what was last touched, measured on this window rather than the one the file was saved in (#293). The zoom bar's fit, Shift 1 and Shift 2 frame the page or selection whole and clear of the tool strip, never past 100% (#291).
- **The agent must visibly respond.** An answered ask with no answer left on its page (undone with ⌘Z or deleted) says "the answer is gone: undone or deleted" with Retry, which asks again, and is announced like a failed ask; a redo shows it answered again (#288). Whether the person's ⌘Z should skip the agent's work altogether is under Decisions needed in `SPRINT.md`.
- **Folded threads (P1).** A folded line stops short of a card the person keeps right of its question, keeping the question's words before the answer's (#267). An ask written beside a folded thread outlines the folded line it was given, not the hidden cards (#271). A thread does not fold while an open comment, note or ask of the person's points at its question or answers; once nothing open points at it, it folds with its comments, notes, replies and their arrows, the folded line saying how many comments it holds, and they come back when it is unfolded (#283).
- **The whole board names what was written (P3).** O and `canvas_overview` count and name only what the person wrote: the first board's untouched heading, subtitle and hint are not open thoughts and never name a group, and a fresh board says nothing is written yet (#277). A thread on its own is named by the person's question, not its first option (#278). O counts a decided thread (picked or settled, nothing left open on it) once, as settled, not its question and every option open, and a crossed-out card as neither open nor settled (#346).
- **Touch and narrow screens.** A tap works on the folded line, Retry / Send again and Fold (#274), and on Check me's commit and Skip buttons (#276). On a screen too narrow for the side panels (800 px or less for properties and the feedback queue, 520 px or less for layers), a panel the person opens shows over the board and closes with its button or Escape (#279). The shortcuts sheet is one column with wrapping keys at 520 px or less, every row inside it (#281).
- **Agent interface.** An ask says `guessing: true` while the person guesses first, and their open Check me prompt is not given as the ask's context until they commit or skip (#269). A note from `canvas_annotate` without a side never lands under the next card down: it stays nearer its target than anything else (#270). `canvas_annotate` takes `inputs`, so a note about a chart goes stale when the chart changes, and AGENT_API gives a note's width rule (200 to 420 px by its longest line) (#272). Start here says to look around with `canvas_overview` only when the question points at the board, and that `canvas_annotate` without x and y picks its own spot (#285).
- **Checks.** Agent-usability tasks 47 to 49 cover answering once while the person guesses first, a note on a tight grid and the `guessing` field (#264, #282). The latest merged full attempt completed 46 of 46 with a median of 2 tool calls (#268).

## Sprint work merged later: 1 and 2 Dec 2026

Built on the sprint integration branch; PR numbers refer to `seahyc/pairedcc`. All of it is on every board.

- **Nothing on top of anything.** A double-click or double-tap near a card writes the new card in the nearest spot that covers nothing (within 600 page units, preferring down and right), and exactly where it always went when that is clear (#296); a comment pinned with C on empty board near a card follows the same rule (#299). Pasted plain text keeps its reading width and goes to the nearest clear spot in view, the rule an agent's `canvas_create` uses, in the same undo step as the paste; records and tables still go to the importer (#303).
- **Writing continues down the column.** N then Enter keeps the last selected card as the anchor while any of it is in view, so on a phone's first board the next thought goes under the last one (#304); a card it places outside the view is brought in at once, never under the tool strip (#302). With the Write tool armed, typing a letter starts the card and keeps every key typed while it opens (#309); a comment pinned with C and a card from N then Enter keep every key typed at once while they open, in order (#314). N then Enter under a thought near the view's bottom goes under it: the card itself must be in view, and the room kept under it for its ask's line may run past the view's bottom (#321). The next card goes to the first clear spot straight down the column of the card last written that starts in view, unless a spot in view is more than a step nearer, so questions written under answered ones stay in one column instead of stepping left towards the tool strip (#350).
- **Framing that can be read.** An import on a phone opens where its first records read at 70% or more, clear of the tool strip (#297). Going to a group from O, or to a mark from the feedback queue, lands where it reads by the same rule (#300). An agent's `canvas_focus` shows its objects whole, clear of the tool strip, never past 100% (#295). An answer held behind the person's guess does not pull the view away from the guess (#305). On a phone, a thread folded by a pick stays in view: when it folds on the open page with nothing selected and some of it was in view, the board moves to keep its folded line in view (#320).
- **Text never leaves its container.** The recall line of a settled thought says its whole sentence, wrapping instead of an ellipsis, its buttons under it on a phone (#307). A stale flag's opened or focused reason is never wider than the view and is moved left to end inside it (#308). A re-asked question's state line looks for room for the whole line when the question's own earlier answers are under it, so it never runs over them (#316). A folded thread's line joins each card's lines with " · ", so an option's dimension lines stay apart from its headline; the `pick` that `canvas_overview` and `canvas_read` give on a folded ask reads the same (#317).
- **What an answer answered.** Each answer records the words of the question it answered. When the person rewords the question, its answers' stale flag says `stale · answered the earlier question “…”`, and `canvas_read`, `canvas_get` and `canvas_overview` give `answeredEarlier` on them; rewording back moves the flag (#315).
- **Agent interface.** `canvas_annotate` and `canvas_create` return the `inputs` they recorded; Start here points chart and dataset tasks to the data section, which says a filter or selection change bumps the chart's `version` (#306). The brief tool listing shows the fields of array parameters (`objects: [{id, expectedRevision}]`); the feedback markdown labels an ask with its state (`Ask (waiting)`) and says to answer it with `canvas_answer`; `canvas_annotate`'s result gives `why` when its note is not on the side asked for (#311). AGENT_API says an annotate with explicit `x`, `y` goes exactly there, keeps its arrow and is not checked for room (#312). An "Outcome unknown" error from either relay (the tab did not answer, closed or reloaded) says to check with `canvas_read` before going on, that `canvas_runs` is cleared by a reload, and not to report the change done or retry it until checked; Start here says the same (#318).
- **Checks.** Agent-usability task 50 covers a note that reads a chart recording it as its input (#301). A fresh agent's full attempt completed 49 of 49 with a median of 2 tool calls (#310). This section was brought up to #310 by #313. The keyboard spot's speed test measures CPU time, so a busy machine no longer turns the scorecard red (#319); `verify-write-beside` no longer serializes the editor (#322).

## Sprint work merged later: 2 Dec 2026

Built on the sprint integration branch; PR numbers refer to `seahyc/pairedcc`. All of it is on every board unless a prototype flag is named.

- **A heading names a pile.** A short card of the person's (at most six words, not a question, ask, comment or agent card) written just over a pile names it, as a word on a loop's line names a loop: what is nearest to it, at most 120 px away edge to edge, must all be under it, share some of its width and be one pile of two or more, with nothing beside or above it as near. It joins the pile and is its name in O, in `canvas_overview` (the cluster's `name` and `label`) and in an ask's `group`. A heading is never chained by nearness, so a title written between two piles joins only the one under it; of two headings over one pile the higher names it; a pile in a drawn loop is named only from the loop's line (#324).
- **Nothing on top of anything.** A pasted image lands clear of the person's cards, as pasted text does: what one paste made moves as one block to the nearest clear spot, an image wider than the visible board is first scaled to fit it (keeping its full-resolution asset), the move is in the paste's own undo step, and the view is brought to the image when its clear spot is just outside it (#323). Pasted text wider than the visible board (a phone beside the tool strip) is made as wide as the board, wrapping, so no line runs past the window's edge (#354). A folded thread's line is an obstacle: a double-click or C just under it never writes a card over it (#328). The ✦ on an agent's card sits in the corner its padding leaves, so it never sits on the card's words (#330).
- **Writing continues down the column.** After a pick folds a thread, N then Enter writes under the folded line, not under where the now-hidden option was: hidden questions and answers are no longer obstacles, and the folded line stands in as the anchor for the card it hid (#328).
- **Editing never loses words.** A double-click or double-tap into a card that already holds words puts the caret where it was clicked (Enter puts it at the end) instead of selecting all the text, so the first key typed never wipes the thought; an empty card is still selected whole (#326).
- **Framing that can be read.** Every reframe (a board opened on another device, Fit, Fit selection, an import's first view, a flight from O, a jump from the feedback queue) keeps its cards above the undo and zoom bars as well as clear of the tool strip (#333).
- **Text never leaves its container.** On a phone a folded thread's line is cut to the visible board's width, never below 160 or its question card's width, so it ends inside the window with its words inside it; desktop lines keep their width (#327). On a phone, when a re-asked question's state line has no room under or beside it, it goes above the question when that is clear and in view below the top bar, so it never meets the question's earlier answer (#329).
- **Agent interface.** `canvas_overview` gives `prototypes`, the prototypes this tab runs (for example `["data"]`, or `[]`), in JSON and in markdown, and AGENT_API says to check it before using a prototype tool; the feedback markdown's heading with `allPages: false` names the open page alone, and every page only when the read covers the whole board; Start here says to find a card by its words with `canvas_read` and `text` (#334). AGENT_API's Headings paragraph says to annotate the heading for a note on the group it names (#331).
- **Checks.** Agent-usability task 51 covers a note on a group named by a heading written over it, next to a second headed pile whose card shares the word (#331). A fresh agent's full attempt on all 50 tasks then merged completed 50 of 50 with a median of 3 tool calls; its friction became item 272, fixed by #334 (#332). The section above was brought up to #322 by #325.

## Sprint work merged later: 2 and 3 Dec 2026

Built on the sprint integration branch; PR numbers refer to `seahyc/pairedcc`. All of it is on every board unless a prototype flag is named. #345, #346, #347, #350 and #354 are described in the sections above.

- **The selection bar keeps off the words.** The selection bar still goes above the selection by default; when that place meets another object or an ask's state line, it takes the first of under, right and left of the selection (level with its top) that is clear and inside the window. Lines, strokes, frames, hidden objects, captions and an import's source line do not count, and with no clear place it stays above as before (#341). A place that meets the undo and zoom bars is not clear either, so a phone's Ask this button never goes behind them; the tool strip is not counted (#352). On a window under 600 px wide with no clear place, the bar docks just above the undo and zoom bars, across the window, when that strip is clear of objects; never while the person is writing, since a phone's keyboard may cover it (#342). The dock is taken only when it is also clear of the selection itself, so a pasted note running past the window's bottom never has the bar on its own words (#355).
- **A comment stays with what it is about.** A comment or question about an option in a row (C, or ⌘↵ on an agent's card) goes under that option when the spot right of it had to slide down under the next option to be clear, if under is in view or at most 120 px of pan away (#335). On a phone a comment under an option is made no wider than the room from the option's left edge to the visible board's right edge, never under 200 px, so it stays under that option instead of sliding down past the next column (#344).
- **Writing continues down the column.** In a short window (1024 x 768) N then Enter goes straight under the card last written whenever that spot is clear and starts in view, the rest being brought in, instead of to the top of the view (#343).
- **Editing never loses words.** Enter on a selected card opens it with the caret at the end, wherever the pointer rests; only a double-click or double-tap puts the caret where it was clicked (#336).
- **An answer sits under its question.** An agent's answer keeps clear of what is shown and of folded lines, not of the cards a fold hid, so the answer to a question written under a folded line goes under that question, on a phone too, rather than past the hidden cards or beside it (#340).
- **Unfolding never draws over words.** When the person unfolds a thread, what was written in the room under its line since (with the column under it, and the comments and notes on it) is pushed down by the thread's extra height, keeping the gap the person left, in the same undo step; folding it again brings back up what still stands where the push left it, and something moved since stays put. Locked objects never move, and agents never trigger it (#356).
- **Text never leaves its container.** An answered question's state line keeps to the lines that fit above what sits under the question, its own answers included: a longer line is cut with an ellipsis and kept whole as its title, never drawn over option A (#348).
- **Few things in view.** Deleting a question (Delete, Backspace or the selection's Delete button) takes the agent's answers to it that the person never engaged with, a crossed-out one too, in the same undo step; an answer picked, settled, edited, behind Check me, or with a comment, note or question about it stays, and loading, restoring and agent operations never do this (#349).
- **Understanding needs effort (P5).** After Check me on a settled thought is committed or skipped, the settled thought comes into view with the prompt holding what the person wrote, to compare; when both do not fit, the thought is shown first (#351).
- **Agent interface.** When the person sends a card that was already answered again (⌘↵ or Retry), its earlier answers come in the ask's `history`, oldest round first, each with its `mark`, so an agent sees what it offered and what was crossed out; a round that answered since-reworded words is preceded by those words (#353). AGENT_API says an answer keeps clear of folded lines rather than what a fold hid (#340), that deleting a question can take untouched answers with it (#349), and what an unfold moves (#356).
- **Checks.** The section on 2 Dec was brought up to #334 by #337. The paste's undo check confirms the person's objects are back where they were (#338). The scorecard was measured again on the integration branch after #338, with every row passing (#339).
