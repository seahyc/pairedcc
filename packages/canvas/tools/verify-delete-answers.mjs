// Browser check (item 285): deleting a question takes its untouched answers with it.
//
// Starts its own dev server of this checkout with an empty board store. At 1024 x 768 the person
// writes a question with N, an agent answers with three options, the person crosses out A and
// comments on C, then selects the question and presses Delete. A and B (untouched) must go with
// it; C (commented on) and the comment stay. One undo brings the question, A and B back, and a
// reload changes nothing.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-delete-answers.mjs <screenshot dir>
//
// Exits non-zero if any check fails.
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(`${process.cwd()}/`)('playwright');

const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-delete-answers.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const port = 5285;
const boards = mkdtempSync(join(tmpdir(), 'delete-answers-boards-'));
const child = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(port), '--strictPort'], {
  cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: boards }, stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('dev server did not start')), 30000);
  child.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(timer); resolve(); } });
  child.on('exit', (code) => reject(new Error(`dev server exited ${code}`)));
});
const base = `http://localhost:${port}`;

let n = 0;
const command = async (op, input) => {
  const sessions = await (await fetch(`${base}/api/canvas/sessions`)).json();
  const list = sessions.sessions ?? sessions;
  const sessionId = list[list.length - 1]?.id ?? list[list.length - 1]?.sessionId;
  const res = await fetch(`${base}/api/canvas/command`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requestId: `delete-answers-${Date.now()}-${++n}`, sessionId, actor: 'Verifier', command: { op, input } }),
  });
  const body = await res.json();
  if (!body.ok) throw new Error(`${op}: ${JSON.stringify(body)}`);
  return body.result;
};
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
try {
  await p.goto(`${base}/canvas/`);
  await p.waitForFunction(() => window.paired?.read().objects.length >= 3, null, { timeout: 30000 });
  await p.waitForTimeout(1500);
  const question = 'Which bread should the subscription start with?';
  await p.keyboard.press('n');
  await p.waitForTimeout(200);
  await p.keyboard.press('Enter');
  await p.keyboard.type(question, { delay: 5 });
  await p.keyboard.press('Escape');
  await p.waitForTimeout(1200);
  const askId = (await command('asks', {})).asks.find((a) => a.question === question).id;
  const answered = await command('answer', { id: askId, alternatives: ['Sourdough: the bestseller.', 'Rye: fewer bakers offer it.', 'A rotating loaf each week.'] });
  const [a, b, c] = answered.answers.map((x) => x.id);
  await p.waitForTimeout(1500);
  await p.evaluate((id) => window.paired.select([id]), a);
  await p.waitForTimeout(200);
  await p.keyboard.press('x');
  await p.waitForTimeout(300);
  await p.evaluate((id) => window.paired.select([id]), c);
  await p.waitForTimeout(200);
  await p.keyboard.press('c');
  await p.waitForTimeout(400);
  await p.keyboard.type('too much work for the bakers', { delay: 5 });
  await p.keyboard.press('Escape');
  await p.waitForTimeout(600);
  const on = () => p.evaluate(() => window.paired.read().objects.map((o) => o.id));
  const comment = await p.evaluate(() => window.paired.read().objects.find((o) => o.text === 'too much work for the bakers')?.id);
  check('the comment on C is on the board', Boolean(comment));
  await p.screenshot({ path: `${out}/1-before-delete.png` });
  await p.evaluate((id) => window.paired.select([id]), askId);
  await p.waitForTimeout(200);
  await p.keyboard.press('Delete');
  await p.waitForTimeout(800);
  let ids = await on();
  await p.screenshot({ path: `${out}/2-deleted.png` });
  check('Delete removes the question', !ids.includes(askId));
  check('... and its untouched answers, the crossed-out A and B', !ids.includes(a) && !ids.includes(b), `A ${ids.includes(a) ? 'stays' : 'gone'}, B ${ids.includes(b) ? 'stays' : 'gone'}`);
  check('... but keeps C, which the person commented on, and the comment', ids.includes(c) && ids.includes(comment));
  check('the first board\'s cards are untouched', ['shape:page-calm-title', 'shape:page-calm-hint', 'shape:page-calm-ask'].every((id) => ids.includes(id)));
  await p.keyboard.press('ControlOrMeta+z');
  await p.waitForTimeout(800);
  ids = await on();
  await p.screenshot({ path: `${out}/3-undone.png` });
  check('one undo brings back the question, A and B', [askId, a, b, c, comment].every((id) => ids.includes(id)));
  const marks = await p.evaluate((id) => window.paired.read().objects.find((o) => o.id === id)?.meta?.mark, a);
  check('... with A still crossed out', marks === 'rejected', String(marks));
  await p.waitForTimeout(2500);
  await p.reload();
  await p.waitForFunction(() => window.paired?.read().objects.length >= 3, null, { timeout: 30000 });
  await p.waitForTimeout(1500);
  ids = await on();
  check('a reload keeps the question and all its answers', [askId, a, b, c, comment].every((id) => ids.includes(id)));
  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await browser.close();
  child.kill();
  rmSync(boards, { recursive: true, force: true });
}
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
