// Browser check (item 293): on a phone, the docked selection bar never covers the selection itself.
//
// Starts its own dev servers of this checkout, each with an empty board store. On a 390 x 664 phone
// and at 1024 x 768 the person pastes a seven-line note on the first board; it is selected and, on
// the phone, runs past the window's bottom. The selection bar must cover none of the note's lines
// and be wholly in the window. Before item 293 the phone's bar docked above the bottom controls, on
// the note's second line.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-dock-selection.mjs <screenshot dir>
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
if (!out) throw new Error('Usage: node verify-dock-selection.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const PORT = Number(process.env.DOCK_SELECTION_PORT ?? 5293);
// Each window gets its own dev server and empty board store (the dev server keeps one board for every tab).
const servers = [];
const start = async (port) => {
  const boards = mkdtempSync(join(tmpdir(), 'dock-selection-boards-'));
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
    body: JSON.stringify({ requestId: `dock-selection-${Date.now()}-${++n}`, sessionId, actor: 'Claude', command: { op, input } }),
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

const note = `Notes from the customer call, 2 December

They like the weekly summary but nobody reads it after week three.
The export to spreadsheets breaks when a name has a comma.
Their admin wants to remove people without emailing us.
Pricing: they would pay more for single sign-on, not for more storage.

Next step: send them the beta of the admin page.`;

const browser = await chromium.launch();
try {
  for (const [label, options, port] of [['phone', phone, PORT], ['1024', desktop, PORT + 1]]) {
    base = await start(port);
    const ctx = await browser.newContext(options);
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
    await p.goto(`${base}/canvas/`);
    await p.waitForFunction(() => window.paired?.read().objects.length >= 1, null, { timeout: 30000 });
    await p.waitForTimeout(1500);
    await p.evaluate((t) => {
      const dt = new DataTransfer();
      dt.setData('text/plain', t);
      (document.activeElement || document.body).dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    }, note);
    await p.waitForTimeout(2000);
    const r = await p.evaluate(() => {
      const ed = window.__pairedEditor;
      const s = ed.getCurrentPageShapes().find((x) => x.type === 'text' && !x.meta.seed);
      if (!s) return null;
      const el = document.querySelector(`[data-shape-id="${s.id}"]`);
      const label = el?.querySelector('.tl-text-content, .tl-rich-text, .tl-text') ?? el;
      const range = document.createRange();
      if (label) range.selectNodeContents(label);
      const lines = label ? [...range.getClientRects()].filter((q) => q.width > 4 && q.bottom > 0 && q.top < innerHeight).map((q) => [q.left, q.top, q.right, q.bottom].map(Math.round)) : [];
      const barEl = document.querySelector('.selection-bar');
      const b = barEl?.getBoundingClientRect();
      return { selected: ed.getSelectedShapeIds().includes(s.id), bar: b ? [b.left, b.top, b.right, b.bottom].map(Math.round) : null, lines, w: innerWidth, h: innerHeight };
    });
    await p.screenshot({ path: `${out}/dock-selection-${label}.png` });
    const meets = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
    const covered = r && r.bar ? r.lines.filter((l) => meets(r.bar, l)) : [];
    const show = JSON.stringify({ bar: r?.bar, covered, lines: r?.lines.length });
    check(`${label}: the pasted note is selected and the bar shows`, Boolean(r && r.selected && r.bar), show);
    check(`${label}: the bar covers none of the note's lines`, Boolean(r && r.bar) && covered.length === 0, show);
    check(`${label}: the bar is wholly in the window`, Boolean(r && r.bar) && r.bar[0] >= 0 && r.bar[1] >= 0 && r.bar[2] <= r.w && r.bar[3] <= r.h, show);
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
