// Browser check (item 268): after a pick folds the thread, the next thought goes under the folded line.
//
// Starts its own dev server of this checkout with an empty board store. At 1440 x 900 the person
// writes a question with N, an agent answers with three options, the person picks B (P) and
// clicks away, so the thread folds to one line. N then Enter must then write the new card just
// under the folded line, not under where the hidden option B was; and a double-click just under
// the folded line must write a card that does not cover the line.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-fold-anchor.mjs <screenshot dir>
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
if (!out) throw new Error('Usage: node verify-fold-anchor.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const port = 5268;
const boards = mkdtempSync(join(tmpdir(), 'fold-anchor-boards-'));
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
    body: JSON.stringify({ requestId: `fold-anchor-${Date.now()}-${++n}`, sessionId, actor: 'Verifier', command: { op, input } }),
  });
  const body = await res.json();
  if (!body.ok) throw new Error(`${op}: ${JSON.stringify(body)}`);
  return body.result;
};
// The folded line and the card being written, on screen.
const where = (p) => p.evaluate(() => {
  const ed = window.__pairedEditor;
  const l = document.querySelector('[data-fold-line]')?.getBoundingClientRect();
  const id = ed.getEditingShapeId();
  const b = id && ed.getShapePageBounds(id);
  const a = b && ed.pageToScreen({ x: b.x, y: b.y }), z = b && ed.pageToScreen({ x: b.maxX, y: b.maxY });
  return { line: l && [l.left, l.top, l.right, l.bottom].map(Math.round), card: a && [a.x, a.y, z.x, z.y].map(Math.round) };
});
const overlaps = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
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
  await p.keyboard.type(question, { delay: 10 });
  await p.keyboard.press('Escape');
  await p.waitForTimeout(1200);
  const askId = (await command('asks', {})).asks.find((a) => a.question === question).id;
  const answered = await command('answer', { id: askId, alternatives: ['Sourdough: the bestseller, and it keeps four days.', 'Rye: fewer bakers offer it, so it stands out.', 'A rotating loaf: a new bread each week.'] });
  await p.waitForTimeout(1500);
  await p.evaluate((id) => window.paired.select([id]), answered.answers[1].id);
  await p.waitForTimeout(300);
  await p.keyboard.press('p');
  await p.waitForTimeout(300);
  await p.mouse.click(1300, 820);
  await p.waitForTimeout(1500);
  const folded = await where(p);
  check('picking B and clicking away folds the thread to one line', Boolean(folded.line), JSON.stringify(folded.line));
  await p.screenshot({ path: `${out}/1-folded.png` });

  await p.keyboard.press('n');
  await p.waitForTimeout(200);
  await p.keyboard.press('Enter');
  await p.waitForTimeout(600);
  const next = await where(p);
  await p.screenshot({ path: `${out}/2-next-thought.png` });
  const gap = next.card && next.line ? next.card[1] - next.line[3] : NaN;
  check('N then Enter: the new card is just under the folded line (within 40 px)', gap >= 0 && gap <= 40, `line ${JSON.stringify(next.line)}, card ${JSON.stringify(next.card)}, gap ${gap} px`);
  check('... lined up with it, and not over it', next.card && next.line && next.card[0] === next.line[0] && !overlaps(next.card, next.line), `card x ${next.card?.[0]}, line x ${next.line?.[0]}`);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);
  await p.keyboard.press('ControlOrMeta+z');
  await p.waitForTimeout(400);

  // A double-click just under the folded line, as a person adds a thought under it.
  const line = (await where(p)).line;
  await p.evaluate(() => { window.__pairedEditor.selectNone(); });
  await p.mouse.dblclick(line[0] + 60, line[3] + 6);
  await p.waitForTimeout(600);
  const dbl = await where(p);
  await p.screenshot({ path: `${out}/3-double-click.png` });
  check('a double-click just under the folded line writes a card that does not cover the line', dbl.card && dbl.line && !overlaps(dbl.card, dbl.line), `line ${JSON.stringify(dbl.line)}, card ${JSON.stringify(dbl.card)}`);
  await p.keyboard.press('Escape');
  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await browser.close();
  child.kill();
  rmSync(boards, { recursive: true, force: true });
}
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
