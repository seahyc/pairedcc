// Browser check (item 290): the selection bar is never placed under the bottom controls.
//
// Starts its own dev servers of this checkout, each with an empty board store. On a 390 x 664 touch
// phone the person taps Write, taps low on the board and types a thought; at 1024 x 768 the person
// double-clicks low on the board and types one. While they write, the bar beside the card (on the
// phone the "Ask this" button, the only way to ask from a touch screen) must be wholly in the window
// and meet neither the undo bar nor the zoom bar. Before item 290 the phone's button went under the
// card, behind the zoom bar.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-bar-controls.mjs <screenshot dir>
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
if (!out) throw new Error('Usage: node verify-bar-controls.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const PORT = Number(process.env.BAR_CONTROLS_PORT ?? 5290);
// Each window gets its own dev server and empty board store (the dev server keeps one board for every tab).
const servers = [];
const start = async (port) => {
  const boards = mkdtempSync(join(tmpdir(), 'bar-controls-boards-'));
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
    body: JSON.stringify({ requestId: `bar-controls-${Date.now()}-${++n}`, sessionId, actor: 'Claude', command: { op, input } }),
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
  for (const [label, options, port, at] of [['phone', phone, PORT, { x: 200, y: 560 }], ['1024', desktop, PORT + 1, { x: 500, y: 640 }]]) {
    base = await start(port);
    const ctx = await browser.newContext(options);
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
    await p.goto(`${base}/canvas/`);
    await p.waitForFunction(() => window.paired?.read().objects.length >= 1, null, { timeout: 30000 });
    await p.waitForTimeout(1500);
    if (label === 'phone') {
      await p.locator('button', { hasText: /^Write$/ }).first().tap();
      await p.waitForTimeout(500);
      await p.touchscreen.tap(at.x, at.y);
    } else {
      await p.mouse.dblclick(at.x, at.y);
    }
    await p.waitForTimeout(700);
    await p.keyboard.type('Our team meets every Monday at nine', { delay: 2 });
    await p.waitForTimeout(800);
    const r = await p.evaluate(() => {
      const box = (el) => { const b = el.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(Math.round); };
      const bar = document.querySelector('.selection-bar');
      const controls = [...document.querySelectorAll('.zoom-controls, .bottom-left')].filter((e) => e.getBoundingClientRect().height).map(box);
      return { editing: Boolean(window.__pairedEditor.getEditingShapeId()), bar: bar ? box(bar) : null, text: bar?.textContent ?? '', controls, w: innerWidth, h: innerHeight };
    });
    await p.screenshot({ path: `${out}/bar-controls-${label}.png` });
    const meets = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
    const show = JSON.stringify({ bar: r.bar, text: r.text, controls: r.controls });
    check(`${label}: the person is writing and the bar shows`, r.editing && Boolean(r.bar), show);
    check(`${label}: the bar is wholly in the window`, Boolean(r.bar) && r.bar[0] >= 0 && r.bar[1] >= 0 && r.bar[2] <= r.w && r.bar[3] <= r.h, show);
    check(`${label}: the bar meets neither the undo bar nor the zoom bar`, Boolean(r.bar) && r.controls.length > 0 && !r.controls.some((c) => meets(r.bar, c)), show);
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
