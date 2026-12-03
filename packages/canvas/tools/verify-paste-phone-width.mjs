// Browser check (item 291): on a phone, pasted text wraps to the visible board.
//
// Starts its own dev servers of this checkout, each with an empty board store. On a 390 x 664 phone
// and at 1024 x 768 the person pastes a seven-line note on the first board. On the phone the text
// must be wholly within the window's width with no line running past its own box, and its first
// line in view; at 1024 it keeps the reading width it had (460). Before item 291 the phone's text
// landed 351 px wide on a 286 px board, every line cut at the window's right edge.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-paste-phone-width.mjs <screenshot dir>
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
if (!out) throw new Error('Usage: node verify-paste-phone-width.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const PORT = Number(process.env.PASTE_PHONE_WIDTH_PORT ?? 5291);
// Each window gets its own dev server and empty board store (the dev server keeps one board for every tab).
const servers = [];
const start = async (port) => {
  const boards = mkdtempSync(join(tmpdir(), 'paste-phone-width-boards-'));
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
    body: JSON.stringify({ requestId: `paste-phone-width-${Date.now()}-${++n}`, sessionId, actor: 'Claude', command: { op, input } }),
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
      const g = ed.getShapePageBounds(s.id);
      const a = ed.pageToScreen({ x: g.x, y: g.y }), b = ed.pageToScreen({ x: g.maxX, y: g.maxY });
      const el = document.querySelector(`[data-shape-id="${s.id}"]`);
      // Each line as drawn: none may run past the text's own box.
      const range = document.createRange();
      const label = el?.querySelector('.tl-text-content, .tl-rich-text, .tl-text') ?? el;
      if (label) range.selectNodeContents(label);
      const lines = label ? [...range.getClientRects()].map((r) => Math.round(r.right)) : [];
      const first = lines.length ? [...range.getClientRects()][0] : null;
      return { page: Math.round(g.w), screen: [a.x, a.y, b.x, b.y].map(Math.round), right: Math.max(...lines), firstTop: first ? Math.round(first.top) : null, w: innerWidth, h: innerHeight, zoom: ed.getZoomLevel() };
    });
    await p.screenshot({ path: `${out}/paste-phone-width-${label}.png` });
    const show = JSON.stringify(r);
    check(`${label}: the note lands as one text`, Boolean(r), show);
    if (label === 'phone') {
      check('phone: the text is within the window\'s width', Boolean(r) && r.screen[0] >= 0 && r.screen[2] <= r.w, show);
      check('phone: no line runs past the window\'s right edge', Boolean(r) && r.right <= r.w, show);
      check('phone: its first line is in view, under the top bar and above the bottom controls', Boolean(r) && r.firstTop >= 44 && r.firstTop <= r.h - 60, show);
    } else {
      check('1024: the text keeps its reading width (460)', Boolean(r) && Math.abs(r.page - 460) <= 1, show);
      check('1024: no line runs past the window\'s right edge', Boolean(r) && r.right <= r.w, show);
    }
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
