// Browser check (item 230): a comment or a question about the last card in a row opens where it
// can be seen, not past the window's edge.
//
// Starts its own dev server of this checkout with an empty board store. At 1440 x 900 the person
// writes a question and an agent answers with four options, which fill the window's width. The
// person selects option D and asks about it (⌘↵), then comments on it (C): each pink card must open
// wholly in the window, clear of the window's controls and of every other card, and the view must
// not swing sideways. A card asked about in the open middle of the board still gets its pink card
// to its right, as before. On a 390 px phone, tapping Ask on option D opens the card wholly in the
// window with D still on screen.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-comment-in-view.mjs <screenshot dir>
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
if (!out) throw new Error('Usage: node verify-comment-in-view.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const port = 5231;
const boards = mkdtempSync(join(tmpdir(), 'comment-view-boards-'));
const child = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(port), '--strictPort'], {
  cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: boards }, stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('dev server did not start')), 30000);
  child.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(timer); resolve(); } });
  child.on('exit', (code) => reject(new Error(`dev server exited ${code}`)));
});
const base = `http://localhost:${port}`;

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
  await p.goto(`${base}/canvas/`);
  await p.waitForFunction(() => window.paired?.read().objects.length >= 3, null, { timeout: 30000 });
  await p.waitForTimeout(1200);

  let n = 0;
  const command = async (op, input) => {
    const sessions = await (await fetch(`${base}/api/canvas/sessions`)).json();
    const list = sessions.sessions ?? sessions;
    const sessionId = list[list.length - 1]?.id ?? list[list.length - 1]?.sessionId;
    const res = await fetch(`${base}/api/canvas/command`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: `comment-view-${Date.now()}-${++n}`, sessionId, actor: 'Verifier', command: { op, input } }),
    });
    const body = await res.json();
    if (!body.ok) throw new Error(`${op}: ${JSON.stringify(body)}`);
    return body.result;
  };
  const camera = () => p.evaluate(() => { const c = window.__pairedEditor.getCamera(); return { x: c.x, y: c.y, z: c.z }; });
  // The card being written: on screen, in the window, clear of controls and of every other card.
  const editing = () => p.evaluate(() => {
    const ed = window.__pairedEditor;
    const id = ed.getEditingShapeId();
    const b = id && ed.getShapePageBounds(id);
    if (!b) return { id: null };
    const a = ed.pageToScreen({ x: b.x, y: b.y }), z = ed.pageToScreen({ x: b.maxX, y: b.maxY });
    const box = { x: a.x, y: a.y, maxX: z.x, maxY: z.y };
    const covered = [];
    for (const el of document.querySelectorAll('.topbar, .tool-strip, .bottom-left, .zoom-controls')) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (r.left < box.maxX && r.right > box.x && r.top < box.maxY && r.bottom > box.y) covered.push(el.className.split(' ')[0]);
    }
    const over = [];
    for (const s of ed.getCurrentPageShapes()) {
      if (s.id === id || s.type === 'arrow' || s.type === 'frame') continue;
      const o = ed.getShapePageBounds(s.id);
      if (o && o.x < b.maxX && o.maxX > b.x && o.y < b.maxY && o.maxY > b.y) over.push(s.id);
    }
    const inWindow = box.x >= 0 && box.y >= 0 && box.maxX <= innerWidth - 24 && box.maxY <= innerHeight;
    return { id, page: { x: b.x, y: b.y, maxX: b.maxX }, box: [box.x, box.y, box.maxX, box.maxY].map(Math.round), inWindow, covered, over };
  });
  const seen = (e) => e.id && e.inWindow && e.covered.length === 0 && e.over.length === 0;
  const show = (e) => `card at ${JSON.stringify(e.box)}${e.covered.length ? `, under ${e.covered.join(', ')}` : ''}${e.over.length ? `, over ${e.over.length} card(s)` : ''}`;
  const moved = (a, b) => Math.round(Math.hypot((b.x - a.x) * a.z, (b.y - a.y) * a.z));
  const leave = async () => {
    await p.keyboard.press('Escape');
    await p.keyboard.press('Escape');
    await p.waitForTimeout(300);
    await p.evaluate(() => { const ed = window.__pairedEditor; ed.setCurrentTool('select'); ed.selectNone(); });
  };

  // The person's question, and four options across the window.
  const question = 'Which pricing should we test first?';
  const card = await p.evaluate((text) => window.paired.create({ kind: 'note', x: 120, y: 260, width: 300, text }), question).then((r) => (typeof r === 'string' ? r : r.id));
  await p.evaluate((id) => window.paired.select([id]), card);
  await p.waitForTimeout(200);
  await p.keyboard.press('ControlOrMeta+Enter');
  await p.waitForTimeout(600);
  const askId = (await command('asks', {})).asks.find((a) => a.question === question).id;
  const answered = await command('answer', { id: askId, alternatives: ['Per seat, monthly', 'Usage based, billed after', 'Flat team price', 'Free tier, then per seat'] });
  const options = answered.answers.map((a) => a.id);
  await p.waitForTimeout(800);
  await p.evaluate(() => void window.__pairedEditor.selectNone());
  await p.screenshot({ path: `${out}/0-four-options.png` });
  const start = await camera();
  const reset = () => p.evaluate((c) => { window.__pairedEditor.setCamera(c); }, start).then(() => p.waitForTimeout(200));
  const lastOnScreen = await p.evaluate((id) => { const ed = window.__pairedEditor, b = ed.getShapePageBounds(id); return Math.round(ed.pageToScreen({ x: b.maxX, y: b.y }).x); }, options[3]);
  check('the four options fill the window: option D ends near its right edge', lastOnScreen > 1440 - 360, `D ends at x=${lastOnScreen}`);

  // 1. Ask about option D (⌘↵ on something the person did not write opens a pink card).
  await p.evaluate((id) => window.paired.select([id]), options[3]);
  await p.waitForTimeout(200);
  let before = await camera();
  await p.keyboard.press('ControlOrMeta+Enter');
  await p.waitForTimeout(600);
  let e = await editing();
  let after = await camera();
  check('asking about option D opens the pink card wholly in view, over nothing', seen(e), show(e));
  check('asking about option D does not swing the view sideways', Math.abs((after.x - before.x) * before.z) < 40, `view moved ${moved(before, after)} px`);
  await p.screenshot({ path: `${out}/1-ask-about-D.png` });
  const qBox = await p.evaluate((id) => {
    const ed = window.__pairedEditor, b = ed.getShapePageBounds(id), a = ed.pageToScreen({ x: b.x, y: b.y });
    const strip = document.querySelector('.tool-strip')?.getBoundingClientRect();
    return { x: Math.round(a.x), clear: a.x >= 0 && (!strip || !strip.width || a.x >= strip.right) };
  }, card);
  check("the person's question stays on screen, clear of the tool strip", qBox.clear, `question at x=${qBox.x}`);
  await leave();

  // 2. Comment on option D (C), from the same view.
  await reset();
  await p.evaluate((id) => window.paired.select([id]), options[3]);
  await p.waitForTimeout(200);
  before = await camera();
  await p.keyboard.press('c');
  await p.waitForTimeout(600);
  e = await editing();
  after = await camera();
  check('a comment on option D opens wholly in view, over nothing', seen(e), show(e));
  check('a comment on option D does not swing the view sideways', Math.abs((after.x - before.x) * before.z) < 40, `view moved ${moved(before, after)} px`);
  await p.screenshot({ path: `${out}/2-comment-on-D.png` });
  await leave();

  await reset();
  // 3. A card in the open middle of the board: the pink card goes to its right, as before.
  const mid = await p.evaluate(() => { const v = window.__pairedEditor.getViewportPageBounds(); return { x: v.x + v.w / 2 - 260, y: v.y + v.h - 300 }; });
  const lone = await command('create', { kind: 'note', x: Math.round(mid.x), y: Math.round(mid.y), width: 240, text: 'A lone thought in open space' }).then((r) => r.id ?? r.object?.id ?? r);
  await p.waitForTimeout(300);
  await p.evaluate((id) => window.paired.select([id]), lone);
  await p.waitForTimeout(200);
  await p.keyboard.press('ControlOrMeta+Enter');
  await p.waitForTimeout(600);
  e = await editing();
  const loneBox = await p.evaluate((id) => { const b = window.__pairedEditor.getShapePageBounds(id); return { y: b.y, maxY: b.maxY, maxX: b.maxX }; }, lone);
  check('a card in open space gets its pink card to its right, beside it, as before', e.id && Math.round(e.page.x) === Math.round(loneBox.maxX + 56) && e.page.y >= loneBox.y - 1 && e.page.y < loneBox.maxY, `${show(e)}; page ${JSON.stringify(e.page)}; lone card ${JSON.stringify(loneBox)}`);
  await p.screenshot({ path: `${out}/3-open-space.png` });
  await leave();

  check('no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();

  // 4. A phone: the visible board (between the tool strip and the window's edge) is narrower than
  // a pink card, so neither spot fits wholly. The person scrolls to option D and taps Ask: the
  // card must open wholly in the window, with D still on screen, and the view must not swing.
  const pctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36',
  });
  const q = await pctx.newPage();
  const perrs = [];
  q.on('pageerror', (e) => perrs.push(e.message.slice(0, 200)));
  await q.goto(`${base}/canvas/`);
  await q.waitForFunction(() => window.paired?.read().objects.length >= 3, null, { timeout: 30000 });
  await q.waitForTimeout(1200);
  const pq = 'Which launch city should we try first?';
  const pcard = await q.evaluate((text) => { const ed = window.__pairedEditor, v = ed.getViewportPageBounds(); return window.paired.create({ kind: 'note', x: Math.round(v.x + 90), y: Math.round(v.y + v.h - 380), width: 280, text }); }, pq).then((r) => (typeof r === 'string' ? r : r.id));
  await q.evaluate((id) => window.paired.select([id]), pcard);
  await q.waitForTimeout(200);
  await q.keyboard.press('ControlOrMeta+Enter');
  await q.waitForTimeout(600);
  const pask = (await command('asks', {})).asks.find((a) => a.question === pq).id;
  const pans = (await command('answer', { id: pask, alternatives: ['Lisbon', 'Porto', 'Madrid', 'Valencia'] })).answers.map((a) => a.id);
  await q.waitForTimeout(800);
  // Bring option D to the left of the visible board, as a person scrolling to it would, at 100%.
  await q.evaluate((id) => {
    // At 100%, where the visible board (about 286 px) is narrower than a pink card (300).
    const ed = window.__pairedEditor, b = ed.getShapePageBounds(id);
    ed.setCamera({ x: 90 - b.x, y: 420 - b.y, z: 1 });
    ed.select(id);
  }, pans[3]);
  await q.waitForTimeout(300);
  const pc0 = await q.evaluate(() => { const c = window.__pairedEditor.getCamera(); return { x: c.x, y: c.y, z: c.z }; });
  await q.locator('.tool-strip .tool-button.ask').tap();
  await q.waitForTimeout(700);
  const pr = await q.evaluate((d) => {
    const ed = window.__pairedEditor, id = ed.getEditingShapeId(), c = ed.getCamera();
    const scr = (sid) => { const b = ed.getShapePageBounds(sid); if (!b) return null; const a = ed.pageToScreen({ x: b.x, y: b.y }), z = ed.pageToScreen({ x: b.maxX, y: b.maxY }); return [a.x, a.y, z.x, z.y].map(Math.round); };
    const over = [];
    const b = id && ed.getShapePageBounds(id);
    if (b) for (const s of ed.getCurrentPageShapes()) {
      if (s.id === id || s.type === 'arrow' || s.type === 'frame') continue;
      const o = ed.getShapePageBounds(s.id);
      if (o && o.x < b.maxX && o.maxX > b.x && o.y < b.maxY && o.maxY > b.y) over.push(s.id);
    }
    return { id, card: id && scr(id), d: scr(d), camera: { x: c.x, y: c.y, z: c.z }, over, win: innerWidth, winH: innerHeight };
  }, pans[3]);
  await q.screenshot({ path: `${out}/4-phone-ask-about-D.png` });
  const [cx, cy, cr, cb] = pr.card ?? [0, 0, 0, 0];
  check('phone: tapping Ask on option D opens the pink card wholly in the window, over nothing', pr.id && cx >= 0 && cy >= 0 && cr <= pr.win && cb <= pr.winH && pr.over.length === 0, `card at ${JSON.stringify(pr.card)} in ${pr.win}${pr.over.length ? `, over ${pr.over.length} card(s)` : ''}`);
  check('phone: option D stays wholly on screen', pr.d && pr.d[0] >= 0 && pr.d[2] <= pr.win, `D at ${JSON.stringify(pr.d)}`);
  check('phone: the view does not swing sideways', Math.abs((pr.camera.x - pc0.x) * pc0.z) < 40, `view moved ${Math.round(Math.abs((pr.camera.x - pc0.x) * pc0.z))} px sideways`);
  check('phone: no page errors', perrs.length === 0, perrs.join(' | '));
  await pctx.close();
} finally {
  await browser.close();
  child.kill();
  rmSync(boards, { recursive: true, force: true });
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
