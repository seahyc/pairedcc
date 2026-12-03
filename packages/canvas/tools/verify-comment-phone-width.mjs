// Browser check (item 282): on a phone, a comment on an option opens under it, not under the next
// column.
//
// Starts its own dev servers of this checkout, each with an empty board store. The person writes
// two thoughts with N, sends both with ⌘↵, an agent answers with options A and B, the person crosses
// out A, selects B and comments on it (C at 1440; the bar's Comment on a 390 x 844 phone). On the
// phone the comment must start under B (left edges level, its top within 90 px of B's bottom), be
// wholly in the window with B's last line still on screen, and cover no card. At 1440 it goes right
// of B when a card fits there in the window, else under it with left edges level (item 280 puts
// the answer beside a column of thoughts, so B can end at the window's edge). Before item 282 the phone's card was pulled left into the column of the person's
// cards and slid far down past them.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-comment-phone-width.mjs <screenshot dir>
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
if (!out) throw new Error('Usage: node verify-comment-phone-width.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const PORT = Number(process.env.COMMENT_PHONE_WIDTH_PORT ?? 5264);
// Each window size gets its own dev server and empty board store, so the phone's board does not
// also hold what the 1440 run wrote (the dev server keeps one board for every tab).
const servers = [];
const start = async (port) => {
  const boards = mkdtempSync(join(tmpdir(), 'comment-phone-width-boards-'));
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
    body: JSON.stringify({ requestId: `comment-phone-width-${Date.now()}-${++n}`, sessionId, actor: 'Claude', command: { op, input } }),
  });
  const body = await res.json();
  if (!body.ok) throw new Error(`${op}: ${JSON.stringify(body)}`);
  return body.result;
};

const phone = {
  viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36',
};
const desktop = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };

const browser = await chromium.launch();
try {
  for (const [label, options, port] of [['1440', desktop, PORT], ['phone', phone, PORT + 1]]) {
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
      await p.waitForTimeout(800);
    };
    await write('Option one: move the launch to March so support is ready');
    await write('Option two: launch in January with a smaller group of customers', false);
    const mine = await p.evaluate(() => window.paired.read().objects.filter((o) => /^Option (one|two)/.test(o.text ?? '')).map((o) => o.id));
    await p.evaluate((ids) => window.paired.select(ids), mine);
    await p.waitForTimeout(300);
    await p.keyboard.press('ControlOrMeta+Enter');
    await p.waitForTimeout(1200);
    const asks = (await command('asks', {})).asks;
    const answered = await command('answer', { id: asks[asks.length - 1].id, alternatives: ['March: support trained, fewer tickets, but a quarter of revenue lost', 'January: earlier revenue and real feedback, but support stretched'], dimensions: ['Risk', 'Revenue'], values: [['Low', 'Later'], ['High', 'Sooner']] });
    const [a, b] = answered.answers.map((x) => x.id);
    await p.waitForTimeout(1200);
    await p.evaluate((id) => window.paired.select([id]), a);
    await p.keyboard.press('x');
    await p.waitForTimeout(600);
    await p.evaluate((id) => window.paired.select([id]), b);
    await p.waitForTimeout(400);
    if (label === 'phone') await p.locator('button', { hasText: /^Comment/ }).first().tap();
    else await p.keyboard.press('c');
    await p.waitForTimeout(600);
    await p.keyboard.type('what would support need in January?', { delay: 2 });
    await p.waitForTimeout(300);
    const r = await p.evaluate((target) => {
      const ed = window.__pairedEditor;
      const id = ed.getEditingShapeId();
      const box = (sid) => { const g = ed.getShapePageBounds(sid); return { x: g.x, y: g.y, maxX: g.maxX, maxY: g.maxY }; };
      if (!id) return { id: null };
      const c = box(id), t = box(target);
      const meets = (u, v) => u.x < v.maxX && v.x < u.maxX && u.y < v.maxY && v.y < u.maxY;
      const over = ed.getCurrentPageShapes().filter((s) => s.id !== id && s.type !== 'arrow' && s.type !== 'frame' && !ed.isShapeHidden(s) && meets(box(s.id), c)).length;
      const scr = (g) => { const s0 = ed.pageToScreen({ x: g.x, y: g.y }), s1 = ed.pageToScreen({ x: g.maxX, y: g.maxY }); return [s0.x, s0.y, s1.x, s1.y].map(Math.round); };
      const cs = scr(c), ts = scr(t);
      return { id, comment: cs, target: ts, dx: Math.round(c.x - t.x), gap: Math.round(c.y - t.maxY), right: c.x >= t.maxX, roomRight: innerWidth - ts[2], over, inWindow: cs[0] >= 0 && cs[1] >= 0 && cs[2] <= innerWidth && cs[3] <= innerHeight, targetEnd: ts[3] > 44 && ts[3] <= innerHeight };
    }, b);
    await p.screenshot({ path: `${out}/comment-phone-width-${label}.png` });
    await p.keyboard.press('Escape');
    const show = JSON.stringify({ comment: r.comment, option: r.target, dx: r.dx, gap: r.gap });
    if (label === 'phone') {
      check('phone: the comment starts under the option, left edges level, within 90 px of its bottom', Boolean(r.id) && !r.right && Math.abs(r.dx) <= 4 && r.gap >= 0 && r.gap <= 90, show);
      check("phone: the comment is wholly in the window with the option's last line on screen", Boolean(r.id) && r.inWindow && r.targetEnd, show);
    } else {
      // Right of the option when a card fits there in the window, as before; when the option ends
      // near the window's right edge (the answer beside a column of the person's thoughts), under it
      // with left edges level, as commentSpot has always done when beside is out of view.
      const besideFits = r.roomRight >= 56 + 300;
      check('1440: the comment goes right of the option, or under it when beside is out of the window', Boolean(r.id) && (besideFits ? r.right : !r.right && Math.abs(r.dx) <= 4 && r.gap >= 0 && r.gap <= 90), JSON.stringify({ ...JSON.parse(show), roomRight: r.roomRight }));
    }
    check(`${label}: the comment covers no card`, Boolean(r.id) && r.over === 0, `${r.over} card(s) under it`);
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
