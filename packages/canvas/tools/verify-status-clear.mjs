// Browser check (item 284): an answered question's state line never runs onto its own answers.
//
// Starts its own dev server of this checkout with an empty board store. The person writes two
// thoughts, asks about the first with Ctrl+Enter, and the agent answers with a long card; the person
// comments a question on that answer, and the agent answers it with two options. With the
// follow-up selected its state line names what the agent also read and its group, which wraps to
// three lines in the card's width: it must never overlap the options placed under the question,
// and the whole line must stay readable as its title. Run at 1024 x 768 and on a 390 x 664 phone.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-status-clear.mjs <screenshot dir>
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
if (!out) throw new Error('Usage: node verify-status-clear.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const overlaps = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

const browser = await chromium.launch();
const run = async ({ label, width, height, port }) => {
  const boards = mkdtempSync(join(tmpdir(), 'status-clear-boards-'));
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
      body: JSON.stringify({ requestId: `status-clear-${Date.now()}-${++n}`, sessionId, actor: 'Verifier', command: { op, input } }),
    });
    const body = await res.json();
    if (!body.ok) throw new Error(`${op}: ${JSON.stringify(body)}`);
    return body.result;
  };
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
  const write = async (text) => {
    await p.keyboard.press('n');
    await p.waitForTimeout(200);
    await p.keyboard.press('Enter');
    await p.keyboard.type(text, { delay: 3 });
    await p.keyboard.press('Escape');
    await p.waitForTimeout(700);
  };
  try {
    await p.goto(`${base}/canvas/`);
    await p.waitForFunction(() => window.paired?.read().objects.length >= 3, null, { timeout: 30000 });
    await p.waitForTimeout(1500);
    await write('Customers say the loaves go stale by day three.');
    await write('Delivery is on Mondays only.');
    const first = await p.evaluate(() => window.paired.read().objects.find((o) => o.text?.startsWith('Customers')).id);
    await p.evaluate((id) => window.paired.select([id]), first);
    await p.waitForTimeout(300);
    await p.keyboard.press('ControlOrMeta+Enter');
    await p.waitForTimeout(1200);
    const ask = (await command('asks', {})).asks.at(-1);
    const answered = await command('answer', { id: ask.id, text: 'Sourdough keeps longer than tin loaves because its acidity slows mould and staling. If Monday is the only delivery, a dense rye or a sourdough would still be good on Thursday; a soft white loaf would not.' });
    await p.waitForTimeout(1500);
    await p.evaluate((id) => window.paired.select([id]), answered.answers?.[0]?.id ?? answered.id);
    await p.waitForTimeout(300);
    await p.keyboard.press('c');
    await p.waitForTimeout(400);
    const question = 'Would a two-delivery week cost more than it saves?';
    await p.keyboard.type(question, { delay: 3 });
    await p.keyboard.press('Escape');
    await p.waitForTimeout(1500);
    const follow = (await command('asks', {})).asks.find((a) => a.question === question);
    const options = await command('answer', { id: follow.id, alternatives: ['Yes: a second van run costs more than the waste.', 'No: waste is a quarter of loaves.'] });
    await p.waitForTimeout(1500);
    await p.evaluate((id) => window.paired.select([id]), follow.id);
    await p.waitForTimeout(800);
    const seen = await p.evaluate(({ q, ids }) => {
      const ed = window.__pairedEditor;
      const box = (id) => {
        const b = ed.getShapePageBounds(id);
        const a = ed.pageToScreen({ x: b.x, y: b.y }), z = ed.pageToScreen({ x: b.maxX, y: b.maxY });
        return [a.x, a.y, z.x, z.y].map(Math.round);
      };
      const qb = box(q);
      // The state line under (or beside) this question: the one whose left edge is the question's.
      const lines = [...document.querySelectorAll('.ask-status')].map((el) => ({ el, r: el.getBoundingClientRect() }));
      const mine = lines.find(({ r }) => Math.abs(r.left - qb[0]) < 3 && r.top >= qb[3] - 2 && r.top < qb[3] + 30);
      const text = mine?.el.querySelector('.ask-status-text');
      const tr = text?.getBoundingClientRect();
      return {
        question: qb,
        line: tr && [tr.left, tr.top, tr.right, tr.bottom].map(Math.round),
        words: text?.textContent ?? '',
        title: text?.getAttribute('title') ?? '',
        options: ids.map(box),
      };
    }, { q: follow.id, ids: options.answers.map((a) => a.id) });
    await p.screenshot({ path: `${out}/${label}-follow-up-selected.png` });
    check(`${label}: the follow-up's state line is under it and names its group`, Boolean(seen.line) && /in its group/.test(seen.title || seen.words), `${JSON.stringify(seen.line)} "${seen.title || seen.words}"`);
    const hit = seen.options.filter((o) => seen.line && overlaps(seen.line, o));
    check(`${label}: the state line never overlaps its own answers`, Boolean(seen.line) && hit.length === 0, `line ${JSON.stringify(seen.line)}, options ${JSON.stringify(seen.options)}`);
    check(`${label}: what is cut short stays readable as the line's title`, seen.title ? /also read/.test(seen.title) && /in its group/.test(seen.title) : /in its group/.test(seen.words), `title "${seen.title}"`);
    check(`${label}: no page errors`, errs.length === 0, errs.join(' | '));
  } finally {
    await ctx.close();
    child.kill();
    rmSync(boards, { recursive: true, force: true });
  }
};
try {
  await run({ label: '1024', width: 1024, height: 768, port: 5284 });
  await run({ label: 'phone', width: 390, height: 664, port: 5285 });
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
