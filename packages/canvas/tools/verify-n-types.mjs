// Browser check (item 245): pressing N and typing writes the thought.
//
// Starts its own dev server of this checkout with an empty board store. On a fresh first board
// at 1440 x 900 the person presses N (as the first board says) and types a question straight
// away, as fast as a key-repeat and at an ordinary pace. The words must all land in one pink card,
// in order, at the spot N then Enter gives, with no shortcut fired on the way (no hand tool, no
// comment, no open mark); finishing the card asks it with the whole question. N then Enter, Esc
// after N, and Backspace while the card opens keep working. Keys typed at once after C (a
// comment) or after N then Enter are kept too, in order (item 248).
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-n-types.mjs <screenshot dir>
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
if (!out) throw new Error('Usage: node verify-n-types.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const port = 5246;
const child = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(port), '--strictPort'], {
  cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: mkdtempSync(join(tmpdir(), 'n-types-boards-')) }, stdio: ['ignore', 'pipe', 'pipe'],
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
    body: JSON.stringify({ requestId: `n-types-${Date.now()}-${++n}`, sessionId, actor: 'Verifier', command: { op, input } }),
  });
  const body = await res.json();
  if (!body.ok) throw new Error(`${op}: ${JSON.stringify(body)}`);
  return body.result;
};

const state = (p) => p.evaluate(() => {
  const ed = window.__pairedEditor;
  const shapes = ed.getCurrentPageShapes();
  const text = (s) => ('richText' in s.props ? window.paired.read().objects.find((o) => o.id === s.id)?.text ?? '' : '');
  const editing = ed.getEditingShapeId();
  const box = editing ? ed.getShapePageBounds(editing) : null;
  return {
    tool: ed.getCurrentToolId(),
    editing,
    editingText: editing ? text(ed.getShape(editing)) : null,
    box: box && { x: Math.round(box.x), y: Math.round(box.y) },
    count: shapes.length,
    comments: shapes.filter((s) => s.meta?.role === 'annotation').length,
    marks: document.querySelector('.open-marks, [class*="open-mark"]')?.textContent?.trim() ?? '',
  };
});

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
try {
  await p.goto(`${base}/canvas/`);
  await p.waitForFunction(() => window.paired?.read().objects.length >= 3, null, { timeout: 30000 });
  await p.waitForTimeout(1500);
  const start = await state(p);

  // Where N then Enter puts a card on this board, then undone.
  await p.keyboard.press('n');
  await p.waitForTimeout(300);
  await p.keyboard.press('Enter');
  await p.waitForTimeout(500);
  const viaEnter = await state(p);
  check('N then Enter still starts an empty card being written', Boolean(viaEnter.editing) && viaEnter.editingText === '', JSON.stringify(viaEnter));
  await p.keyboard.press('Escape');
  await p.waitForTimeout(400);
  await p.keyboard.press('ControlOrMeta+z');
  await p.waitForTimeout(400);
  const undone = await state(p);
  check('one undo takes the empty card away again', undone.count === start.count, `${start.count} → ${undone.count}`);

  // Esc after N disarms the Write tool and writes nothing.
  await p.keyboard.press('n');
  await p.waitForTimeout(200);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);
  const disarmed = await state(p);
  check('Esc after N goes back to Select and writes nothing', disarmed.tool === 'select' && disarmed.count === start.count, JSON.stringify(disarmed));

  // N, then the question typed at once, as fast as the keyboard sends it.
  const question = 'Should a small bakery offer a subscription for weekly bread?';
  await p.keyboard.press('n');
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${out}/1-armed.png` });
  await p.keyboard.type(question, { delay: 0 });
  await p.waitForTimeout(600);
  await p.screenshot({ path: `${out}/2-typed.png` });
  const typed = await state(p);
  check('every letter typed after N lands in one card, in order', typed.editingText === question, JSON.stringify(typed.editingText));
  check('the card goes where N then Enter puts it', typed.box && viaEnter.box && typed.box.x === viaEnter.box.x && typed.box.y === viaEnter.box.y, `typed ${JSON.stringify(typed.box)}, Enter ${JSON.stringify(viaEnter.box)}`);
  check('no shortcut fired on the way: one card more, no comment, no hand tool', typed.count === start.count + 1 && typed.comments === 0 && typed.tool !== 'hand', JSON.stringify({ count: typed.count, comments: typed.comments, tool: typed.tool }));
  await p.keyboard.press('Escape');
  await p.waitForTimeout(1200);
  await p.screenshot({ path: `${out}/3-asked.png` });
  const asks = (await command('asks', {})).asks;
  check('finishing the card asks the whole question', asks.some((a) => a.question === question), JSON.stringify(asks.map((a) => a.question)));
  const openMarks = (await p.evaluate(() => document.body.innerText)).match(/(\d+) open marks?/)?.[1] ?? '0';
  check('the only open mark is the ask itself (no stray comment)', openMarks === '1', `${openMarks} open`);

  // At an ordinary typing pace, with a slip taken back with Backspace while the card opens.
  await p.evaluate(() => { window.__pairedEditor.selectNone(); });
  await p.keyboard.press('n');
  await p.waitForTimeout(300);
  await p.keyboard.type('Hx', { delay: 0 });
  await p.keyboard.press('Backspace');
  await p.keyboard.type('ow many loaves a week', { delay: 70 });
  await p.waitForTimeout(500);
  const paced = await state(p);
  check('at an ordinary pace, with Backspace while the card opens, the words are exact', paced.editingText === 'How many loaves a week', JSON.stringify(paced.editingText));
  await p.keyboard.press('Escape');
  await p.waitForTimeout(600);
  await p.screenshot({ path: `${out}/4-second.png` });

  // Item 248: keys typed at once after C (a comment) or after N then Enter are kept, in order.
  // The moment the editor takes to open is short, so each is tried at several typing speeds.
  const speeds = [0, 2, 4, 8, 12];
  const comment = 'Ask the regulars before deciding anything';
  const commentsSeen = [];
  for (const [k, delay] of speeds.entries()) {
    await p.evaluate(() => { window.__pairedEditor.selectNone(); });
    await p.mouse.move(700 + k * 130, 700);
    await p.keyboard.press('c');
    await p.keyboard.type(comment, { delay });
    await p.waitForTimeout(500);
    commentsSeen.push((await state(p)).editingText);
    if (k === 0) await p.screenshot({ path: `${out}/5-comment.png` });
    await p.keyboard.press('Escape');
    await p.waitForTimeout(300);
  }
  check('C then typing at once: each comment holds every letter, in order', commentsSeen.every((t) => t === comment), JSON.stringify(commentsSeen.filter((t) => t !== comment)));
  const line = 'Weekly bread is the habit';
  const linesSeen = [];
  for (const delay of speeds) {
    await p.evaluate(() => { window.__pairedEditor.selectNone(); });
    await p.keyboard.press('n');
    await p.waitForTimeout(200);
    await p.keyboard.press('Enter');
    await p.keyboard.type(line, { delay });
    await p.waitForTimeout(500);
    linesSeen.push((await state(p)).editingText);
    await p.keyboard.press('Escape');
    await p.waitForTimeout(300);
  }
  check('N, Enter, then typing at once: each card holds every letter, in order', linesSeen.every((t) => t === line), JSON.stringify(linesSeen.filter((t) => t !== line)));

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await browser.close();
  child.kill();
}
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
