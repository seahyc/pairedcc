// Browser check for item 200 (item 7, keyboard; small steps, each one checked): Check me from the
// keyboard, end to end.
//
// On a fresh 1440 x 900 profile, with the keyboard only after each object is chosen:
//   1. an agent's answer: E opens the explain-first box; ⌘/Ctrl+↵ on an empty box keeps it open and
//      says to write something or skip; typed words then ⌘/Ctrl+↵ commit it; the board has the
//      keyboard with the answer selected, and P picks it.
//   2. a settled thought: E, then Tab to "Skip, show me" and Enter; the thought is selected and the
//      board has the keyboard, so P picks it.
//   3. a question sent and not answered yet: E opens a guess-first box; a guess and ⌘/Ctrl+↵
//      commit it before the answer comes; nothing is selected and the board has the keyboard.
//   4. a question whose answer comes while the guess box is open: ⌘/Ctrl+↵ commits; the answer it
//      held is shown and selected, and P picks it.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-check-keys.mjs <screenshot dir>
//
// Needs a dev server for this checkout with an empty board store (packages/canvas/.local/boards).
// No model is needed: answers come over HTTP. Exits non-zero if any check fails.
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const { chromium } = createRequire(`${process.cwd()}/`)('playwright');
const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-check-keys.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const BASE = process.env.CANVAS_BASE ?? 'http://localhost:5183';
const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'check-keys-')), { viewport: { width: 1440, height: 900 } });
const p = ctx.pages()[0] ?? await ctx.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
await p.goto(`${BASE}/canvas/`);
await p.waitForFunction(() => window.paired?.read().objects.length >= 3, null, { timeout: 30000 });
await p.waitForTimeout(1500);
const mod = process.platform === 'darwin' ? 'Meta' : 'Control';

let n = 0;
async function command(op, input) {
  const sessions = await (await fetch(`${BASE}/api/canvas/sessions`)).json();
  const list = sessions.sessions ?? sessions;
  const sessionId = list[list.length - 1]?.id ?? list[list.length - 1]?.sessionId;
  const res = await fetch(`${BASE}/api/canvas/command`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requestId: `check-keys-${Date.now()}-${++n}`, sessionId, actor: 'Verifier', command: { op, input } }),
  });
  const body = await res.json();
  if (!body.ok) throw new Error(`${op}: ${JSON.stringify(body)}`);
  return body.result;
}

const create = (x, y, text) => p.evaluate(({ x, y, text }) => { const m = window.paired.create({ kind: 'note', x, y, width: 300, text }); return typeof m === 'string' ? m : m.id; }, { x, y, text });
// Choosing what to work on is the one pointer-like step; everything after it is keys.
const select = async (id) => { await p.evaluate((id) => { window.paired.select([id]); window.__pairedEditor.focus(); window.__pairedEditor.getContainer().focus(); }, id); await p.waitForTimeout(300); };
const openPrompt = () => p.evaluate(() => window.__pairedEditor.getCurrentPageShapes().find((s) => s.type === 'prompt' && s.props.status === 'open')?.id ?? null);
const status = (id) => p.evaluate((id) => window.__pairedEditor.getShape(id)?.props.status, id);
const selected = () => p.evaluate(() => window.__pairedEditor.getSelectedShapeIds());
// The board has the keyboard: focus is in the canvas, not on the page body or in a box.
const boardFocus = () => p.evaluate(() => {
  const a = document.activeElement;
  return { onBoard: Boolean(a && a !== document.body && a.closest('.tl-container') && !a.closest('textarea,input,[contenteditable=true]')), at: a ? `${a.tagName}.${a.className}`.slice(0, 60) : 'none' };
});
const mark = (id) => p.evaluate((id) => window.__pairedEditor.getShape(id)?.meta.mark ?? null, id);
const ask = async (question) => (await command('asks', {})).asks.find((a) => a.question === question);

// 1. An agent's answer.
{
  const Q = 'How long should the free trial run?';
  const card = await create(120, 520, Q);
  await select(card);
  await p.keyboard.press(`${mod}+Enter`);
  await p.waitForTimeout(500);
  const a = await ask(Q);
  const answerId = (await command('answer', { id: a.id, text: 'Two weeks: long enough to invite a team, short enough to decide while it is fresh.' })).answers[0].id;
  await p.waitForTimeout(500);
  await select(answerId);
  await p.keyboard.press('e');
  await p.waitForTimeout(600);
  const prompt = await openPrompt();
  check('E on the answer opens a check with the cursor in its box', Boolean(prompt) && await p.evaluate((id) => document.activeElement?.closest('[data-prompt]')?.getAttribute('data-prompt') === id, prompt));
  await p.keyboard.press(`${mod}+Enter`);
  await p.waitForTimeout(300);
  const err = await p.evaluate((id) => document.querySelector(`[data-prompt="${id}"] .learn-error`)?.textContent ?? '', prompt);
  check('⌘/Ctrl+↵ on an empty box keeps it open and says to write something or skip', await status(prompt) === 'open' && /write something/i.test(err), `${await status(prompt)} · ${err}`);
  await p.keyboard.type('Two weeks, so a team can try it together');
  await p.keyboard.press(`${mod}+Enter`);
  await p.waitForTimeout(600);
  check('typed words then ⌘/Ctrl+↵ commit the check', await status(prompt) === 'committed', String(await status(prompt)));
  check('the answer is shown again', !(await p.evaluate((id) => window.__pairedEditor.isShapeHidden(id), answerId)));
  const sel = await selected();
  check('the answer is selected', sel.length === 1 && sel[0] === answerId, JSON.stringify(sel));
  const f = await boardFocus();
  check('the board has the keyboard', f.onBoard, f.at);
  await p.screenshot({ path: `${out}/check-keys-answer-committed.png` });
  await p.keyboard.press('p');
  await p.waitForTimeout(300);
  check('P then picks the answer, with no click', await mark(answerId) === 'picked', String(await mark(answerId)));
  await p.screenshot({ path: `${out}/check-keys-answer-picked.png` });
}

// 2. A settled thought, skipped by Tab and Enter.
{
  const thought = await create(120, 120, 'We keep the price the same for the first year.');
  await select(thought);
  await p.keyboard.press('s');
  await p.waitForTimeout(300);
  await p.keyboard.press('e');
  await p.waitForTimeout(600);
  const prompt = await openPrompt();
  check('E on a settled thought opens a check', Boolean(prompt));
  await p.keyboard.press('Tab');
  await p.keyboard.press('Tab');
  const on = await p.evaluate(() => document.activeElement?.textContent ?? '');
  check('Tab reaches "Skip, show me"', /Skip/.test(on), on);
  await p.keyboard.press('Enter');
  await p.waitForTimeout(600);
  check('Enter skips the check', await status(prompt) === 'skipped', String(await status(prompt)));
  const sel = await selected();
  check('the settled thought is selected', sel.length === 1 && sel[0] === thought, JSON.stringify(sel));
  const f = await boardFocus();
  check('the board has the keyboard after a skip', f.onBoard, f.at);
  await p.keyboard.press('p');
  await p.waitForTimeout(300);
  check('P then picks the thought, with no click', await mark(thought) === 'picked', String(await mark(thought)));
}

// 3. A guess committed before its answer comes.
{
  const Q = 'Will annual billing lift retention?';
  const card = await create(620, 120, Q);
  await select(card);
  await p.keyboard.press(`${mod}+Enter`);
  await p.waitForTimeout(500);
  await select(card);
  await p.keyboard.press('e');
  await p.waitForTimeout(600);
  const prompt = await openPrompt();
  check('E on a waiting question opens a guess-first check', Boolean(prompt) && await p.evaluate((id) => window.__pairedEditor.getShape(id).meta.predict === true, prompt));
  await p.keyboard.type('A little, mostly for teams that already use it weekly');
  await p.keyboard.press(`${mod}+Enter`);
  await p.waitForTimeout(600);
  check('⌘/Ctrl+↵ commits the guess before the answer comes', await status(prompt) === 'committed', String(await status(prompt)));
  const sel = await selected();
  check('nothing is selected (nothing came back yet)', sel.length === 0, JSON.stringify(sel));
  const f = await boardFocus();
  check('the board has the keyboard after an early guess', f.onBoard, f.at);
}

// 4. A guess whose answer has come while the box is open.
{
  const Q = 'Should the team plan include guests?';
  const card = await create(620, 520, Q);
  await select(card);
  await p.keyboard.press(`${mod}+Enter`);
  await p.waitForTimeout(500);
  await select(card);
  await p.keyboard.press('e');
  await p.waitForTimeout(600);
  const prompt = await openPrompt();
  const a = await ask(Q);
  const answerId = (await command('answer', { id: a.id, text: 'Yes, up to three guests free: it brings in the people a team reports to.' })).answers[0].id;
  await p.waitForTimeout(500);
  check('the answer that came is held while the guess box is open', await p.evaluate((id) => window.__pairedEditor.isShapeHidden(id), answerId));
  await p.focus(`[data-prompt="${prompt}"] textarea`);
  await p.keyboard.type('Yes, a few, for managers');
  await p.keyboard.press(`${mod}+Enter`);
  await p.waitForTimeout(600);
  check('⌘/Ctrl+↵ commits the guess', await status(prompt) === 'committed', String(await status(prompt)));
  const sel = await selected();
  check('the answer it held is shown and selected', sel.length === 1 && sel[0] === answerId && !(await p.evaluate((id) => window.__pairedEditor.isShapeHidden(id), answerId)), JSON.stringify(sel));
  await p.keyboard.press('p');
  await p.waitForTimeout(300);
  check('P then picks the answer, with no click', await mark(answerId) === 'picked', String(await mark(answerId)));
  await p.screenshot({ path: `${out}/check-keys-guess-answer.png` });
}

check('no page errors', errors.length === 0, errors.join(' | '));
await ctx.close();
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
