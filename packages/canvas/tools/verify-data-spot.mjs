// Browser check for item 175 (a): `canvas_dataset` and `canvas_chart` without x/y are placed as
// `canvas_create` places an object (in the person's view, beside their selection, clear of
// everything), and a chart without x/y goes beside its own dataset; with x/y nothing changes.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-data-spot.mjs <screenshot dir>
//
// Needs the dev server on :5183 (`pnpm dev:canvas`; another port through CANVAS_BASE) with an empty board store (PAIRED_BOARDS_DIR
// set to a new folder). Opens its own tab with ?prototype=data.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(`${process.cwd()}/`)('playwright');
const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-data-spot.mjs <screenshot dir>');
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
async function send(op, input) {
  const res = await fetch(`${BASE}/api/canvas/command`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requestId: `data-spot-${Date.now()}-${++n}`, sessionId, actor: 'Verifier', command: { op, input } }) });
  return res.json();
}
async function command(op, input) {
  const body = await send(op, input);
  if (!body.ok) throw new Error(`${op}: ${JSON.stringify(body).slice(0, 300)}`);
  return body.result;
}
const bounds = (id) => p.evaluate((id) => { const b = window.__pairedEditor.getShapePageBounds(id); return b && { x: b.x, y: b.y, w: b.w, h: b.h }; }, id);
const view = () => p.evaluate(() => { const v = window.__pairedEditor.getViewportPageBounds(); return { x: v.x, y: v.y, w: v.w, h: v.h }; });
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const inside = (a, v) => a.x >= v.x - 0.5 && a.y >= v.y - 0.5 && a.x + a.w <= v.x + v.w + 0.5 && a.y + a.h <= v.y + v.h + 0.5;
const gap = (a, b) => Math.hypot(Math.max(0, b.x - (a.x + a.w), a.x - (b.x + b.w)), Math.max(0, b.y - (a.y + a.h), a.y - (b.y + b.h)));
const covered = async (id) => {
  const nb = await bounds(id);
  const others = await p.evaluate((me) => window.paired.read().objects.filter((o) => o.id !== me && o.type !== 'arrow' && o.type !== 'frame' && o.bounds).map((o) => ({ id: o.id, text: (o.text ?? '').slice(0, 30), ...o.bounds })), id);
  return others.filter((o) => overlaps(nb, o));
};

// Zoom out so a 420x460 dataset and a 560x420 chart fit in the view beside each other.
await p.evaluate(() => { const e = window.__pairedEditor; e.selectNone(); e.setCamera({ ...e.getCamera(), z: 0.6 }); });

// 1. A dataset without x/y: in view, over nothing, and the result says where it went.
const d = await send('dataset', { synthetic: 'orders' });
check('a dataset without x/y is accepted', d.ok === true, JSON.stringify(d).slice(0, 200));
const db = d.ok ? await bounds(d.result.id) : undefined;
check('it is wholly in the person\'s view', !!db && inside(db, await view()), `${JSON.stringify(db)} in ${JSON.stringify(await view())}`);
const dc = d.ok ? await covered(d.result.id) : ['not made'];
check('it covers nothing', dc.length === 0, dc.map((o) => o.text || o.id || o).join(' | '));
check('the result says where it went', d.ok && /view|selection/.test(d.result.placed ?? ''), d.ok ? `placed: ${d.result.placed}` : '');

// 2. A chart without x/y goes beside its own dataset, covering nothing, and says so.
const c = d.ok ? await send('chart', { datasetId: d.result.id, state: { x: 'region', y: 'orders' } }) : { ok: false };
check('a chart without x/y is accepted', c.ok === true, JSON.stringify(c).slice(0, 200));
const cb = c.ok ? await bounds(c.result.id) : undefined;
check('it sits beside its dataset', !!cb && !!db && gap(cb, db) <= 120, cb && db ? `gap ${Math.round(gap(cb, db))} px` : '');
const cc = c.ok ? await covered(c.result.id) : ['not made'];
check('it covers nothing, not even its dataset', cc.length === 0, cc.map((o) => o.text || o.id || o).join(' | '));
check('the result names its dataset', c.ok && /dataset/.test(c.result.placed ?? ''), c.ok ? `placed: ${c.result.placed}` : '');

// 3. With x/y nothing changes, and no placed word is given.
const e = await command('dataset', { synthetic: 'orders', x: 7000, y: 8000 });
const eb = await bounds(e.id);
check('a dataset with x and y is exactly there', Math.round(eb.x) === 7000 && Math.round(eb.y) === 8000 && e.placed === undefined, JSON.stringify(eb));
const f = await command('chart', { datasetId: e.id, x: 7600, y: 8000, state: { x: 'region', y: 'orders' } });
const fb = await bounds(f.id);
check('a chart with x and y is exactly there', Math.round(fb.x) === 7600 && Math.round(fb.y) === 8000 && f.placed === undefined, JSON.stringify(fb));

// 4. Only one of x and y is refused, saying why.
const half = await send('dataset', { synthetic: 'orders', x: 10 });
check('only x is refused with a reason', half.ok === false && /both x and y/i.test(JSON.stringify(half)), JSON.stringify(half).slice(0, 160));

// 5. One undo takes a placed chart away.
const u = d.ok ? await command('chart', { datasetId: d.result.id, state: { x: 'product', y: 'orders' } }) : undefined;
await p.evaluate(() => { window.__pairedEditor.undo(); });
const gone = u ? await p.evaluate((id) => !window.__pairedEditor.getShape(id), u.id) : false;
check('one undo removes a placed chart', gone, '');

// 6. An unlocked frame over the page origin, the view elsewhere: a dataset or chart made without x/y is
// not taken into that frame (it would be clipped by it once moved into the person's view).
const originFrame = await p.evaluate(() => {
  const id = window.paired.create({ kind: 'frame', name: 'Over the origin', x: -300, y: -300, width: 900, height: 900 });
  const e = window.__pairedEditor;
  e.selectNone();
  e.setCamera({ x: -20000, y: -15000, z: 0.6 });
  return id;
});
const far = await command('dataset', { synthetic: 'orders' });
const farChart = await command('chart', { datasetId: far.id, state: { x: 'region', y: 'orders' } });
for (const [what, id] of [['dataset', far.id], ['chart', farChart.id]]) {
  const st = await p.evaluate(({ id, frame }) => {
    const e = window.__pairedEditor, s = e.getShape(id), v = e.getViewportPageBounds(), b = e.getShapePageBounds(id);
    return { pageChild: s.parentId === e.getCurrentPageId(), inFrame: s.parentId === frame, masked: !!e.getShapeMask(id), inView: v.contains(b) };
  }, { id, frame: originFrame });
  check(`a ${what} without x/y with a frame over the origin is a page child, visible in view`, st.pageChild && !st.masked && st.inView, JSON.stringify(st));
}

// 7. Item 187 (a): a chart that cannot go beside its dataset in view (the dataset fills the view)
// still says where it went relative to its dataset, not only "below the person's view".
const big = await command('dataset', { synthetic: 'orders', x: 30000, y: 30000 });
await p.evaluate((id) => { const e = window.__pairedEditor; e.selectNone(); e.zoomToBounds(e.getShapePageBounds(id), { inset: 0, animation: { duration: 0 } }); }, big.id);
await p.waitForTimeout(300);
const bigChart = await command('chart', { datasetId: big.id, state: { x: 'region', y: 'orders' } });
const [bb, bc] = [await bounds(big.id), await bounds(bigChart.id)];
const side = (a, r) => {
  const dx = Math.max(r.x - (a.x + a.w), a.x - (r.x + r.w)), dy = Math.max(r.y - (a.y + a.h), a.y - (r.y + r.h));
  if (dx < 0 && dy < 0) return 'overlapping';
  if (dx > dy) return a.x + a.w <= r.x ? 'left of' : 'right of';
  return a.y + a.h <= r.y ? 'above' : 'under';
};
check('a chart with no room beside its dataset in view says which side of its dataset it went', (bigChart.placed ?? '').endsWith(`${side(bc, bb)} its dataset`) && !(bigChart.placed ?? '').startsWith(`${side(bc, bb)} its dataset`), `placed: ${bigChart.placed}`);

await p.evaluate(() => { window.__pairedEditor.selectNone(); });
if (d.ok) await p.evaluate((id) => { const e = window.__pairedEditor; e.zoomToBounds(e.getShapePageBounds(id).clone().expandBy(700), { animation: { duration: 0 } }); }, d.result.id);
await p.waitForTimeout(400);
await p.screenshot({ path: `${out}/data-spot.png` });
check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
