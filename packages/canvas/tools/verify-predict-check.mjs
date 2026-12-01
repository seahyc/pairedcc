// Browser check for item 197 (P5, finding 9: understanding needs effort): predict, then check.
//
// On a fresh profile at 1440 x 900: the first board shows no Check me and no prompt. The person
// writes a question and sends it (⌘/Ctrl+↵); nobody has answered yet. With the question selected
// the bar offers Check me (E) as a guess first. E opens a prompt beside the question (on nothing
// else, in view, cursor in its box) that asks what they expect; one undo from the empty box takes
// it back. Again, then an agent answers over HTTP: the answer is held behind the prompt (hidden,
// not in the queue), the agent is told so, and the question's state line says it came and is
// held. The person writes their guess and commits: the answer is shown and the prompt says to
// compare; nothing overlaps the prompt and its text stays inside. A reload keeps it. A clarifying
// question back from the agent is never held.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-predict-check.mjs <screenshot dir>
//
// Needs a dev server for this checkout with an empty board store (packages/canvas/.local/boards).
// No model is needed. Playwright is loaded from the directory you run this in. Exits non-zero
// if any check fails.
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const { chromium } = createRequire(`${process.cwd()}/`)('playwright');
const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-predict-check.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const BASE = process.env.CANVAS_BASE ?? 'http://localhost:5183';
const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'predict-check-')), { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const p = ctx.pages()[0] ?? await ctx.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
await p.goto(`${BASE}/canvas/`);
await p.waitForFunction(() => window.paired?.read().objects.length >= 3, null, { timeout: 30000 });
await p.waitForTimeout(1500);
const mod = process.platform === 'darwin' ? 'Meta' : 'Control';

async function finish() {
  check('no page errors', errors.length === 0, errors.join(' | '));
  await ctx.close();
  const passed = results.filter(Boolean).length;
  console.log(`\n${passed}/${results.length} checks passed`);
  process.exit(passed === results.length ? 0 : 1);
}

let n = 0;
async function command(op, input) {
  const sessions = await (await fetch(`${BASE}/api/canvas/sessions`)).json();
  const list = sessions.sessions ?? sessions;
  const sessionId = list[0]?.id ?? list[0]?.sessionId;
  const res = await fetch(`${BASE}/api/canvas/command`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requestId: `predict-check-${Date.now()}-${++n}`, sessionId, actor: 'Verifier', command: { op, input } }),
  });
  const body = await res.json();
  if (!body.ok) throw new Error(`${op}: ${JSON.stringify(body)}`);
  return body.result;
}
const barButtons = () => p.evaluate(() => [...document.querySelectorAll('.selection-bar > button')].map((b) => ({ text: b.textContent.trim(), title: b.title })));
const select = async (id) => { await p.evaluate((id) => { window.paired.select([id]); window.__pairedEditor.focus(); }, id); await p.waitForTimeout(300); };
const prompts = () => p.evaluate(() => window.__pairedEditor.getCurrentPageShapes().filter((s) => s.type === 'prompt').map((s) => ({ id: s.id, status: s.props.status, check: s.meta.check, predict: s.meta.predict === true, createdBy: s.meta.createdBy })));
const hidden = (id) => p.evaluate((id) => window.__pairedEditor.isShapeHidden(id), id);
const bounds = (id) => p.evaluate((id) => { const b = window.__pairedEditor.getShapePageBounds(id); return b && { x: b.x, y: b.y, w: b.w, h: b.h }; }, id);
const overlapsAny = (id) => p.evaluate((id) => {
  const e = window.__pairedEditor, a = e.getShapePageBounds(id);
  return e.getCurrentPageShapes().filter((s) => s.id !== id && s.type !== 'frame' && s.type !== 'arrow' && !e.isShapeHidden(s))
    .filter((s) => { const b = e.getShapePageBounds(s); return b && a.x < b.maxX && b.x < a.maxX && a.y < b.maxY && b.y < a.maxY; })
    .map((s) => s.id);
}, id);
const inView = (id) => p.evaluate((id) => {
  const e = window.__pairedEditor, b = e.getShapePageBounds(id), v = e.getViewportPageBounds();
  return b.x >= v.x && b.y >= v.y && b.maxX <= v.maxX && b.maxY <= v.maxY;
}, id);
const promptText = (id) => p.evaluate((id) => document.querySelector(`[data-prompt="${id}"]`)?.innerText.replace(/\s+/g, ' ') ?? '', id);
const stateLine = (id) => p.evaluate((id) => {
  const e = window.__pairedEditor, b = e.getShapePageBounds(id);
  // The state line under (or beside) this question: the one nearest its bottom-left corner on screen.
  const corner = e.pageToViewport({ x: b.x, y: b.maxY });
  const lines = [...document.querySelectorAll('.ask-status')].map((el) => ({ el, r: el.getBoundingClientRect() }));
  lines.sort((a, c) => Math.hypot(a.r.left - corner.x, a.r.top - corner.y) - Math.hypot(c.r.left - corner.x, c.r.top - corner.y));
  return lines[0]?.el.textContent.trim() ?? '';
}, id);
// The feedback queue as an agent or the person's queue panel reads it.
const queueHas = async (text) => JSON.stringify(await command('feedback', {})).includes(text);

// The first board: nothing of this is shown until it applies.
const first = await p.evaluate(() => ({ text: document.body.innerText.includes('Check me'), prompts: window.__pairedEditor.getCurrentPageShapes().filter((s) => s.type === 'prompt').length }));
check('the first board shows no Check me and no prompt', !first.text && first.prompts === 0, JSON.stringify(first));
await p.screenshot({ path: `${out}/predict-check-first-screen.png` });

// The person writes a question and sends it; nobody has answered yet.
const QUESTION = 'Will a per-seat price put off small teams?';
const card = await p.evaluate((text) => window.paired.create({ kind: 'note', x: 120, y: 560, width: 300, text }), QUESTION);
const cardId = typeof card === 'string' ? card : card.id;
await select(cardId);
await p.keyboard.press(`${mod}+Enter`);
await p.waitForTimeout(500);
const ask = (await command('asks', {})).asks.find((a) => a.question === QUESTION);
check('the question was sent and waits for an answer', Boolean(ask) && ask.state === 'waiting', JSON.stringify(ask?.state));

await select(cardId);
const buttons = await barButtons();
const checkButton = buttons.find((b) => /Check me/.test(b.text));
check('the waiting question offers Check me with its key, as a guess first', Boolean(checkButton) && /E$/.test(checkButton.text) && /guess/i.test(checkButton.title), JSON.stringify(buttons.map((b) => b.text)));
await p.screenshot({ path: `${out}/predict-check-bar.png` });

// E opens a guess-first prompt beside the question.
await p.keyboard.press('e');
await p.waitForTimeout(600);
let made = await prompts();
check('E makes one guess-first prompt, by the person, about this question', made.length === 1 && made[0].check === cardId && made[0].predict && made[0].createdBy === 'Human' && made[0].status === 'open', JSON.stringify(made));
const promptId = made[0]?.id;
if (!promptId) {
  check('the rest of the check needs a prompt; not run', false);
  await finish();
}
check('the question stays in view and is not hidden', !(await hidden(cardId)) && (await inView(cardId)));
check('the prompt covers nothing on the board', (await overlapsAny(promptId)).length === 0, JSON.stringify(await overlapsAny(promptId)));
check('the prompt is in view', await inView(promptId));
const focused = await p.evaluate(() => document.activeElement?.closest('[data-prompt]')?.getAttribute('data-prompt') ?? null);
check('the cursor is in the prompt, ready to write', focused === promptId, String(focused));
let shown = await promptText(promptId);
check('the prompt quotes the question and asks what they expect', shown.includes(QUESTION) && /what do you expect/i.test(shown) && /held here when it comes/.test(shown), shown);

await p.keyboard.press(`${mod}+z`);
await p.waitForTimeout(400);
check('Ctrl/⌘+Z in the empty box takes the guess back in one step', (await prompts()).length === 0, JSON.stringify(await prompts()));

// Again; then the agent answers while the person is still guessing.
await select(cardId);
await p.keyboard.press('e');
await p.waitForTimeout(600);
made = await prompts();
const id2 = made[0]?.id;
await p.keyboard.type('Probably yes for teams of two or three');
const ANSWER = 'Some will: a three-person team pays for three seats where a flat plan costs less. A two-seat floor keeps it cheap.';
const answered = await command('answer', { id: ask.id, text: ANSWER });
const answerId = answered.answers[0].id;
await p.waitForTimeout(600);
check('the agent is told the answer is held for the guess', typeof answered.held === 'string' && /commit/.test(answered.held), JSON.stringify(answered.held));
check('the answer is held while the person guesses', await hidden(answerId));
const inQueue = await queueHas('a flat plan costs less');
check('the held answer is not in the queue', inQueue !== true, String(inQueue));
const line = await stateLine(cardId);
check('the question says the answer came and is held', /answered/.test(line) && /held until you commit your guess/.test(line), line);
const heard = await p.evaluate(() => document.querySelector('[data-ask-announcer]')?.textContent ?? '');
check('a screen reader hears that the answer came and is held', /held until you commit your guess/.test(heard) && !/under your ask/.test(heard), heard);
shown = await promptText(id2);
check('the prompt says the answer has come and waits for the guess', /The answer has come/.test(shown), shown);
await p.screenshot({ path: `${out}/predict-check-held.png` });

await p.click(`[data-prompt="${id2}"] .learn-commit`);
await p.waitForTimeout(500);
made = await prompts();
check('the guess is committed', made[0]?.status === 'committed', JSON.stringify(made));
check('the answer is shown', !(await hidden(answerId)));
check('once shown, the answer is in the queue with its question', (await queueHas('a flat plan costs less')) === true);
shown = await promptText(id2);
check('the prompt shows the guess and says to compare', /You expected/.test(shown) && /teams of two or three/.test(shown) && /compare/.test(shown), shown);
check('nothing overlaps the prompt', (await overlapsAny(id2)).length === 0, JSON.stringify(await overlapsAny(id2)));
check('the answer covers nothing', (await overlapsAny(answerId)).length === 0, JSON.stringify(await overlapsAny(answerId)));
const spill = await p.evaluate((id) => {
  const box = document.querySelector(`[data-prompt="${id}"]`).getBoundingClientRect();
  return [...document.querySelectorAll(`[data-prompt="${id}"] *`)].filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width && (r.right > box.right + 1 || r.bottom > box.bottom + 1 || r.left < box.left - 1);
  }).length;
}, id2);
check("the prompt's text stays inside it", spill === 0, `${spill} elements outside`);
const line2 = await stateLine(cardId);
check('the state line no longer says held', /answered/.test(line2) && !/held/.test(line2), line2);
await p.evaluate(() => window.paired.select([]));
await p.screenshot({ path: `${out}/predict-check-compare.png` });

// A reload keeps it.
await p.waitForTimeout(1500);
await p.reload();
await p.waitForFunction(() => window.paired?.read().objects.length >= 3, null, { timeout: 30000 });
await p.waitForTimeout(1500);
made = await prompts();
check('after a reload the guess is still committed and the answer shown', made.length === 1 && made[0].status === 'committed' && !(await hidden(answerId)), JSON.stringify(made));

// A clarifying question back from the agent is never held: the person must read it to reply.
const Q2 = 'Should we offer a yearly discount?';
const card2 = await p.evaluate((text) => window.paired.create({ kind: 'note', x: 120, y: 1100, width: 300, text }), Q2);
const card2Id = typeof card2 === 'string' ? card2 : card2.id;
await select(card2Id);
await p.keyboard.press(`${mod}+Enter`);
await p.waitForTimeout(500);
const ask2 = (await command('asks', {})).asks.find((a) => a.question === Q2);
await select(card2Id);
await p.keyboard.press('e');
await p.waitForTimeout(600);
const clar = await command('answer', { id: ask2.id, text: 'Discount against what: the monthly price or the per-seat floor?', question: true });
await p.waitForTimeout(400);
check('a clarifying question is shown at once, never held', !(await hidden(clar.answers[0].id)) && clar.held === undefined, JSON.stringify({ held: clar.held }));

// Once the answer is there, E on the question offers nothing new (Check me is on the answer).
await select(cardId);
const after = await barButtons();
check('an answered question no longer offers a guess', !after.some((b) => /Check me/.test(b.text)), JSON.stringify(after.map((b) => b.text)));

await finish();
