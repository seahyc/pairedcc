// Browser check for item 198 (item 7's 390 px layout; text never leaves its container): Check me
// fits a phone.
//
// On a fresh profile emulating an iPhone 13 (390 x 664, touch): the person writes a question and
// sends it with Ask on the bar. Check me on the bar opens a guess-first prompt that is wholly in
// the window, below the top bar and above the bottom controls, with every word inside it and on
// nothing. An agent answers over HTTP; Check me on the answer opens an explain-first prompt that
// fits the same way. Then on a 1440 x 900 window the prompt is still beside what it checks.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-check-phone.mjs <screenshot dir>
//
// Needs a dev server for this checkout with an empty board store (packages/canvas/.local/boards).
// No model is needed. Exits non-zero if any check fails.
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const { chromium, devices } = createRequire(`${process.cwd()}/`)('playwright');
const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-check-phone.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const BASE = process.env.CANVAS_BASE ?? 'http://localhost:5183';
const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const errors = [];

let n = 0;
async function command(op, input) {
  const sessions = await (await fetch(`${BASE}/api/canvas/sessions`)).json();
  const list = sessions.sessions ?? sessions;
  // The newest tab: each part of this check opens its own.
  const sessionId = list[list.length - 1]?.id ?? list[list.length - 1]?.sessionId;
  const res = await fetch(`${BASE}/api/canvas/command`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requestId: `check-phone-${Date.now()}-${++n}`, sessionId, actor: 'Verifier', command: { op, input } }),
  });
  const body = await res.json();
  if (!body.ok) throw new Error(`${op}: ${JSON.stringify(body)}`);
  return body.result;
}

async function open(options) {
  const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'check-phone-')), options);
  const p = ctx.pages()[0] ?? await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  await p.goto(`${BASE}/canvas/`);
  await p.waitForFunction(() => window.paired?.read().objects.length >= 3, null, { timeout: 30000 });
  await p.waitForTimeout(1500);
  return { ctx, p };
}
const select = (p, id) => p.evaluate((id) => window.paired.select([id]), id).then(() => p.waitForTimeout(300));
const tapBar = (p, label) => p.evaluate((label) => {
  const b = [...document.querySelectorAll('.selection-bar > button')].find((b) => b.textContent.includes(label));
  b?.click();
  return Boolean(b);
}, label);
const openPrompt = (p) => p.evaluate(() => window.__pairedEditor.getCurrentPageShapes().find((s) => s.type === 'prompt' && s.props.status === 'open')?.id ?? null);
// The prompt on screen: inside the window, under the top bar, above the bottom controls, every word inside it.
const fit = (p, id) => p.evaluate((id) => {
  const el = document.querySelector(`[data-prompt="${id}"]`), r = el.getBoundingClientRect();
  const top = document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0;
  const spill = [...el.querySelectorAll('*')].filter((c) => {
    const q = c.getBoundingClientRect();
    return q.width && (q.right > r.right + 1 || q.bottom > r.bottom + 1 || q.left < r.left - 1);
  }).length;
  return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), w: innerWidth, h: innerHeight, bar: Math.round(top), spill };
}, id);
const inWindow = (f) => f.left >= 0 && f.right <= f.w && f.top >= f.bar && f.bottom <= f.h - 56;
const covers = (p, id) => p.evaluate((id) => {
  const e = window.__pairedEditor, a = e.getShapePageBounds(id);
  return e.getCurrentPageShapes().filter((s) => s.id !== id && s.type !== 'frame' && s.type !== 'arrow' && !e.isShapeHidden(s))
    .filter((s) => { const b = e.getShapePageBounds(s); return b && a.x < b.maxX && b.x < a.maxX && a.y < b.maxY && b.y < a.maxY; })
    .map((s) => s.id);
}, id);

// On a phone.
{
  const { ctx, p } = await open({ ...devices['iPhone 13'] });
  const view = await p.evaluate(() => { const v = window.__pairedEditor.getViewportPageBounds(); return { x: v.x, y: v.y, w: v.w, h: v.h }; });
  const QUESTION = 'Will a per-seat price put off small teams?';
  const made = await p.evaluate(({ v, text }) => window.paired.create({ kind: 'note', x: v.x + 20, y: v.y + v.h * 0.45, width: 300, text }), { v: view, text: QUESTION });
  const cardId = typeof made === 'string' ? made : made.id;
  await select(p, cardId);
  await tapBar(p, 'Ask');
  await p.waitForTimeout(800);
  await select(p, cardId);
  check('on a phone, the waiting question offers Check me on the bar', await tapBar(p, 'Check me'));
  await p.waitForTimeout(800);
  const guess = await openPrompt(p);
  check('a guess-first prompt opens', Boolean(guess));
  if (guess) {
    const f = await fit(p, guess);
    check('the guess-first prompt is wholly in the window', inWindow(f), JSON.stringify(f));
    check("the guess-first prompt's words stay inside it", f.spill === 0, `${f.spill} outside`);
    check('the guess-first prompt covers nothing', (await covers(p, guess)).length === 0, JSON.stringify(await covers(p, guess)));
  }
  await p.screenshot({ path: `${out}/check-phone-guess.png` });

  // The agent answers; the person skips the guess, then checks themselves on the answer.
  const ask = (await command('asks', {})).asks.find((a) => a.question === QUESTION);
  const answered = await command('answer', { id: ask.id, text: 'Some will: a three-person team pays for three seats where a flat plan costs less. A two-seat floor keeps it cheap.' });
  const answerId = answered.answers[0].id;
  await p.waitForTimeout(500);
  // The person commits a guess: the answer is shown, and brought into the window to compare.
  if (guess) {
    await p.fill(`[data-prompt="${guess}"] textarea`, 'Probably yes for teams of two or three');
    await p.click(`[data-prompt="${guess}"] .learn-commit`);
  }
  await p.waitForTimeout(700);
  const shownAt = await p.evaluate((id) => {
    const e = window.__pairedEditor, b = e.getShapePageBounds(id), a = e.pageToViewport({ x: b.x, y: b.y }), z = e.pageToViewport({ x: b.maxX, y: b.maxY });
    const top = document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0;
    return { left: Math.round(a.x), right: Math.round(z.x), top: Math.round(a.y), bottom: Math.round(z.y), w: innerWidth, h: innerHeight, bar: Math.round(top), hidden: e.isShapeHidden(id) };
  }, answerId);
  check('after the guess, the answer is shown wholly in the window', !shownAt.hidden && shownAt.left >= 0 && shownAt.right <= shownAt.w && shownAt.top >= shownAt.bar && shownAt.bottom <= shownAt.h - 56, JSON.stringify(shownAt));
  await p.screenshot({ path: `${out}/check-phone-compare.png` });
  await select(p, answerId);
  check('the answer offers Check me on the bar', await tapBar(p, 'Check me'));
  await p.waitForTimeout(800);
  const explain = await openPrompt(p);
  check('an explain-first prompt opens', Boolean(explain));
  if (explain) {
    const f = await fit(p, explain);
    check('the explain-first prompt is wholly in the window', inWindow(f), JSON.stringify(f));
    check("the explain-first prompt's words stay inside it", f.spill === 0, `${f.spill} outside`);
    check('the explain-first prompt covers nothing', (await covers(p, explain)).length === 0, JSON.stringify(await covers(p, explain)));
  }
  await p.screenshot({ path: `${out}/check-phone-explain.png` });
  await ctx.close();
}

// On a wide window nothing changes: beside what it checks, top aligned.
{
  const { ctx, p } = await open({ viewport: { width: 1440, height: 900 } });
  const QUESTION = 'Should the trial last two weeks or a month?';
  const made = await p.evaluate((text) => window.paired.create({ kind: 'note', x: 120, y: 560, width: 300, text }), QUESTION);
  const cardId = typeof made === 'string' ? made : made.id;
  await select(p, cardId);
  await tapBar(p, 'Ask');
  await p.waitForTimeout(800);
  await select(p, cardId);
  await tapBar(p, 'Check me');
  await p.waitForTimeout(800);
  const id = await openPrompt(p);
  const boxes = id && await p.evaluate(({ a, b }) => { const e = window.__pairedEditor; const x = e.getShapePageBounds(a), y = e.getShapePageBounds(b); return { q: { x: x.x, y: x.y, maxX: x.maxX }, p: { x: y.x, y: y.y, w: y.w } }; }, { a: cardId, b: id });
  check('at 1440 the prompt is beside the question, top aligned, at its usual width', Boolean(boxes) && Math.abs(boxes.q.y - boxes.p.y) < 1 && boxes.p.x >= boxes.q.maxX && boxes.p.w === 340, JSON.stringify(boxes));
  await ctx.close();
}

check('no page errors', errors.length === 0, errors.join(' | '));
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
