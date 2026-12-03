// Browser check (item 283): the whole board (O) counts a decided thread once, as settled, not as
// its question and every option open.
//
// Starts its own dev servers of this checkout, each with an empty board store. At 1024 x 768 and on
// a 390 x 664 phone the person writes two thoughts and a question; an agent answers with three
// options. O then counts the undecided thread's question and options open (6 open). The person
// picks B (the thread folds to one line), settles the first thought and writes two more thoughts;
// O must then read "3 open · 2 settled" for the whole board and for the one group. Before item 283
// it read "7 open · 1 settled". Then the person unfolds nothing, crosses out the second thought,
// and O reads "2 open · 2 settled".
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-overview-decided.mjs <screenshot dir>
//
// No model is needed. Exits non-zero if any check fails.
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(`${process.cwd()}/`)('playwright');

const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-overview-decided.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const PORT = Number(process.env.OVERVIEW_DECIDED_PORT ?? 5283);
// Each window gets its own dev server and empty board store (the dev server keeps one board for every tab).
const servers = [];
const start = async (port) => {
  const boards = mkdtempSync(join(tmpdir(), 'overview-decided-boards-'));
  const child = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(port), '--strictPort'], {
    cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: boards }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  servers.push({ child, boards });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('dev server did not start')), 30000);
    child.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(timer); resolve(); } });
    child.on('exit', (code) => reject(new Error(`dev server exited ${code}`)));
  });
  return `http://localhost:${port}`;
};
let base = '';

let n = 0;
const command = async (op, input) => {
  const sessions = await (await fetch(`${base}/api/canvas/sessions`)).json();
  const list = sessions.sessions ?? sessions;
  const sessionId = list[list.length - 1]?.id ?? list[list.length - 1]?.sessionId;
  const res = await fetch(`${base}/api/canvas/command`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requestId: `overview-decided-${Date.now()}-${++n}`, sessionId, actor: 'Claude', command: { op, input } }),
  });
  const body = await res.json();
  if (!body.ok) throw new Error(`${op}: ${JSON.stringify(body)}`);
  return body.result;
};

const phone = {
  viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36',
};
const desktop = { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2 };

const browser = await chromium.launch();
try {
  for (const [label, options, port] of [['1024', desktop, PORT], ['phone', phone, PORT + 1]]) {
    base = await start(port);
    const ctx = await browser.newContext(options);
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
    await p.goto(`${base}/canvas/`);
    await p.waitForFunction(() => window.paired?.read().objects.length >= 1, null, { timeout: 30000 });
    await p.waitForTimeout(1500);
    const write = async (text, fresh = true) => {
      if (fresh) await p.evaluate(() => { window.__pairedEditor.selectNone(); });
      await p.keyboard.press('n');
      await p.waitForTimeout(400);
      await p.keyboard.type(text, { delay: 2 });
      await p.waitForTimeout(300);
      await p.keyboard.press('Escape');
      await p.waitForTimeout(900);
    };
    const ids = async (re) => p.evaluate((src) => window.paired.read().objects.filter((o) => new RegExp(src).test(o.text ?? '')).map((o) => o.id), re.source);
    const key = async (id, k) => {
      await p.evaluate((i) => window.paired.select([i]), id);
      await p.waitForTimeout(300);
      await p.keyboard.press(k);
      await p.waitForTimeout(800);
    };
    // O's whole-board total and each group's counts, as the person reads them.
    const overview = async (shot) => {
      await p.evaluate(() => { window.__pairedEditor.selectNone(); });
      await p.keyboard.press('o');
      await p.waitForSelector('.overview-total', { timeout: 5000 });
      await p.waitForTimeout(400);
      const got = await p.evaluate(() => ({
        total: document.querySelector('.overview-total')?.textContent ?? '',
        groups: [...document.querySelectorAll('.overview-counts')].map((e) => e.textContent ?? ''),
      }));
      if (shot) await p.screenshot({ path: `${out}/overview-decided-${label}-${shot}.png` });
      await p.keyboard.press('Escape');
      await p.waitForTimeout(500);
      return got;
    };

    await write('Rent is 40% of what we spend each month');
    await write('The lease ends in March', false);
    await write('Should we move to a smaller office?', false);
    await p.waitForTimeout(1200);
    const asks = (await command('asks', {})).asks;
    const answered = await command('answer', {
      id: asks[asks.length - 1].id,
      alternatives: ['Move: a smaller office saves about a third of the rent', 'Stay and sublet the empty desks', 'Go remote and keep a meeting room'],
      dimensions: ['Saving', 'Disruption'], values: [['A third', 'High'], ['A fifth', 'Low'], ['Most', 'Very high']],
    });
    await p.waitForTimeout(1500);
    const undecided = await overview('undecided');
    check(`${label}: an undecided thread counts its question and options open`, undecided.total === '6 open', JSON.stringify(undecided));

    await key(answered.answers[1].id, 'p');
    const [rent] = await ids(/^Rent is/);
    await key(rent, 's');
    await write('Hiring two engineers in Q1');
    await write('Each needs a desk three days a week', false);
    await p.waitForTimeout(600);
    const folded = await p.evaluate(() => [...document.querySelectorAll('.fold-line')].some((e) => /✓/.test(e.textContent ?? '')));
    const decided = await overview('decided');
    check(`${label}: the picked thread is folded to one line on the board`, folded);
    check(`${label}: O counts the decided thread once, as settled: 3 open · 2 settled`, decided.total === '3 open · 2 settled', JSON.stringify(decided));
    check(`${label}: the group's counts agree with the total`, decided.groups.length === 1 && decided.groups[0] === '3 open · 2 settled', JSON.stringify(decided.groups));

    const [lease] = await ids(/^The lease/);
    await key(lease, 'x');
    const crossed = await overview('crossed');
    check(`${label}: a crossed-out thought is neither open nor settled`, crossed.total === '2 open · 2 settled', JSON.stringify(crossed));
    check(`${label}: no page errors`, errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
} finally {
  await browser.close();
  for (const { child, boards } of servers) {
    child.kill();
    rmSync(boards, { recursive: true, force: true });
  }
}
const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
