// Browser check for item 185: an object an agent makes without x/y never lands over the person's
// frame (a region they drew) unless they are working in that frame, and never across a frame's edge.
// Seen first when #232 put a dataset made without x/y over the person's "Q3 plan" frame, sticking out
// of its bottom: frames did not count as in the way of anything but a new frame.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-frame-clear.mjs <screenshot dir>
//
// Needs the dev server on :5183 (`pnpm dev:canvas`; another port through CANVAS_BASE) with an empty
// board store (PAIRED_BOARDS_DIR set to a new folder). Opens its own tab with ?prototype=data.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(`${process.cwd()}/`)('playwright');
const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-frame-clear.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const BASE = process.env.CANVAS_BASE ?? 'http://localhost:5183';
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };

const browser = await chromium.launch();
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
p.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
await p.goto(`${BASE}/canvas/?prototype=data`);
await p.waitForFunction(() => window.paired?.read().objects.length >= 3, null, { timeout: 30000 });
await p.waitForTimeout(800);
const sessions = await (await fetch(`${BASE}/api/canvas/sessions`)).json();
const list = sessions.sessions ?? sessions;
const sessionId = list[list.length - 1].id ?? list[list.length - 1].sessionId;
let n = 0;
async function command(op, input) {
  const res = await fetch(`${BASE}/api/canvas/command`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requestId: `frame-clear-${Date.now()}-${++n}`, sessionId, actor: 'Verifier', command: { op, input } }) });
  const body = await res.json();
  if (!body.ok) throw new Error(`${op}: ${JSON.stringify(body).slice(0, 300)}`);
  return body.result;
}
const bounds = (id) => p.evaluate((id) => { const b = window.__pairedEditor.getShapePageBounds(id); return b && { x: b.x, y: b.y, w: b.w, h: b.h }; }, id);
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const within = (a, f) => a.x >= f.x && a.y >= f.y && a.x + a.w <= f.x + f.w && a.y + a.h <= f.y + f.h;
const fmt = (b) => b && `${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.w)}×${Math.round(b.h)}`;

// A page of its own: the person's "Q3 plan" frame at the origin with two of their cards, and the view
// zoomed in on it, so the frame fills most of what the person sees.
await command('page', { name: 'Frame clear' });
const setup = await p.evaluate(() => {
  const P = window.paired, e = window.__pairedEditor;
  const frame = P.create({ kind: 'frame', x: 0, y: 0, width: 640, height: 420, name: 'Q3 plan' });
  const a = P.create({ kind: 'note', x: 40, y: 60, width: 240, text: 'Open a second site in the north?' });
  const b = P.create({ kind: 'note', x: 320, y: 60, width: 240, text: 'Staffing is the main cost' });
  e.selectNone();
  e.zoomToBounds(e.getShapePageBounds(frame), { inset: 200, immediate: true });
  return { frame, cards: [a, b].map((r) => (typeof r === 'string' ? r : r.id)) };
});
const frame = typeof setup.frame === 'string' ? setup.frame : setup.frame.id;
const fb = await bounds(frame);

// 1. The view's middle is inside the frame, so the person counts as working in it: a dataset and its
// chart made without x/y may go wholly inside it, but neither may be drawn across its edge (the
// dataset is too tall for this frame, so it goes outside it).
const ds = await command('dataset', { synthetic: 'orders' });
const db = await bounds(ds.id);
check("a dataset without x/y is not drawn across the person's frame edge", within(db, fb) || !overlaps(db, fb), `dataset ${fmt(db)}, frame ${fmt(fb)}; placed: ${ds.placed}`);
const ch = await command('chart', { datasetId: ds.id, state: { x: 'region', y: 'orders' } });
const cb = await bounds(ch.id);
check("its chart is not drawn across the person's frame edge either", within(cb, fb) || !overlaps(cb, fb), `chart ${fmt(cb)}; placed: ${ch.placed}`);
// Item 187 (a): placed under its dataset because the view had no room, the result still names the dataset.
check("the chart's placed says where it is relative to its dataset", /its dataset/.test(ch.placed ?? ''), `placed: ${ch.placed}`);
await p.evaluate(({ f, d, c }) => { const e = window.__pairedEditor; e.zoomToBounds(e.getShapesPageBounds([f, d, c]), { inset: 80, immediate: true }); }, { f: frame, d: ds.id, c: ch.id });
await p.waitForTimeout(400);
await p.screenshot({ path: `${out}/frame-clear-data.png` });

// 2. The person looks at empty board beside the frame (its middle outside it) with the frame in view:
// a note made without x/y does not go over the frame.
await p.evaluate((f) => { const e = window.__pairedEditor; const b = e.getShapePageBounds(f); e.selectNone(); e.zoomToBounds({ x: b.x + b.w - 300, y: b.y - 100, w: 900, h: 600 }, { immediate: true }); }, frame);
const filler = [];
for (const [x, y] of [[700, -60], [960, -60], [700, 200], [960, 200], [700, 380], [960, 380]]) filler.push(await command('create', { kind: 'note', x, y, width: 220, text: `Note ${x},${y}` }));
const note = await command('create', { kind: 'note', text: 'A note that belongs to nothing in particular' });
const nb = await bounds(note.id);
check("with the view's middle outside the frame, a note without x/y does not go over the person's frame", !overlaps(nb, fb), `note ${fmt(nb)}, frame ${fmt(fb)}; placed: ${note.placed}`);
await p.screenshot({ path: `${out}/frame-clear-note.png` });

// 3. The person selects their card inside a roomy frame: a note beside it may go inside that frame,
// wholly, never across its edge.
const big = await p.evaluate(() => {
  const P = window.paired, e = window.__pairedEditor;
  const f = P.create({ kind: 'frame', x: 0, y: 2400, width: 1400, height: 700, name: 'Roomy' });
  const c = P.create({ kind: 'note', x: 60, y: 2460, width: 240, text: 'Ask the landlord about the lease' });
  const id = typeof c === 'string' ? c : c.id;
  e.select(id);
  e.zoomToBounds(e.getShapePageBounds(typeof f === 'string' ? f : f.id), { inset: 40, immediate: true });
  return { f: typeof f === 'string' ? f : f.id, c: id };
});
const bigB = await bounds(big.f);
const beside = await command('create', { kind: 'note', text: 'Lease ends in March' });
const bb = await bounds(beside.id);
check('beside the person\'s card in a frame they are working in, the note is wholly inside the frame', within(bb, bigB), `note ${fmt(bb)}, frame ${fmt(bigB)}; placed: ${beside.placed}`);
// It is in that frame, so it moves with it when the person drags the frame, as their card does.
const moved = await p.evaluate(({ f, c, n }) => {
  const e = window.__pairedEditor, before = e.getShapePageBounds(n), card = e.getShapePageBounds(c);
  const parent = e.getShape(n).parentId;
  const fr = e.getShape(f);
  e.updateShape({ id: f, type: 'frame', x: fr.x + 150 });
  const after = e.getShapePageBounds(n), cardAfter = e.getShapePageBounds(c);
  e.updateShape({ id: f, type: 'frame', x: fr.x });
  return { inFrame: parent === f, noteDx: Math.round(after.x - before.x), cardDx: Math.round(cardAfter.x - card.x) };
}, { f: big.f, c: big.c, n: beside.id });
check('that note is in the frame and moves with it, as the person\'s card does', moved.inFrame && moved.noteDx === 150 && moved.cardDx === 150, JSON.stringify(moved));
check('the person\'s frames and cards were not moved', JSON.stringify(await bounds(frame)) === JSON.stringify(fb) && JSON.stringify(await bounds(big.f)) === JSON.stringify(bigB), '');
check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
