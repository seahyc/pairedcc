// Browser check for item 186: an agent's note (`canvas_annotate` without x/y) is never drawn across
// the edge of the person's frame, and a note for a card outside a frame does not land over it.
// note-place.ts ignored frames, so a note under a card near a frame's bottom edge sat half in it.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-annotate-frame.mjs <screenshot dir>
//
// Needs the dev server on :5183 (`pnpm dev:canvas`; another port through CANVAS_BASE) with an empty
// board store (PAIRED_BOARDS_DIR set to a new folder). Opens its own tab.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(`${process.cwd()}/`)('playwright');
const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-annotate-frame.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const BASE = process.env.CANVAS_BASE ?? 'http://localhost:5183';
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };

const browser = await chromium.launch();
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
p.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
await p.goto(`${BASE}/canvas/`);
await p.waitForFunction(() => window.paired?.read().objects.length >= 3, null, { timeout: 30000 });
await p.waitForTimeout(800);
const sessions = await (await fetch(`${BASE}/api/canvas/sessions`)).json();
const list = sessions.sessions ?? sessions;
const sessionId = list[list.length - 1].id ?? list[list.length - 1].sessionId;
let n = 0;
async function command(op, input) {
  const res = await fetch(`${BASE}/api/canvas/command`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requestId: `annotate-frame-${Date.now()}-${++n}`, sessionId, actor: 'Verifier', command: { op, input } }) });
  const body = await res.json();
  if (!body.ok) throw new Error(`${op}: ${JSON.stringify(body).slice(0, 300)}`);
  return body.result;
}
const bounds = (id) => p.evaluate((id) => { const b = window.__pairedEditor.getShapePageBounds(id); return b && { x: b.x, y: b.y, w: b.w, h: b.h }; }, id);
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const within = (a, f) => a.x >= f.x && a.y >= f.y && a.x + a.w <= f.x + f.w && a.y + a.h <= f.y + f.h;
const fmt = (b) => b && `${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.w)}×${Math.round(b.h)}`;

await command('page', { name: 'Annotate frame' });
const made = await p.evaluate(() => {
  const P = window.paired, e = window.__pairedEditor;
  const id = (r) => (typeof r === 'string' ? r : r.id);
  const frame = id(P.create({ kind: 'frame', x: 0, y: 0, width: 640, height: 330, name: 'Kitchen' }));
  const low = id(P.create({ kind: 'note', x: 40, y: 160, width: 240, text: 'Quote from Fitwell: £8,400' }));
  const below = id(P.create({ kind: 'frame', x: 0, y: 700, width: 640, height: 300, name: 'Bathroom' }));
  const above = id(P.create({ kind: 'note', x: 40, y: 520, width: 240, text: 'Budget for both rooms: £15k' }));
  e.selectNone();
  e.zoomToBounds({ x: -100, y: -100, w: 1000, h: 1200 }, { immediate: true });
  return { frame, low, below, above };
});
const fb = await bounds(made.frame), bb = await bounds(made.below);

// 1. A card near the bottom edge of the frame it is in: its note is wholly inside the frame or wholly out.
const n1 = await command('annotate', { targetId: made.low, text: 'This is the cheapest of the three quotes so far' });
const b1 = await bounds(n1.id);
check("a note for a card near its frame's bottom edge is not drawn across that edge", within(b1, fb) || !overlaps(b1, fb), `note ${fmt(b1)}, frame ${fmt(fb)}; placed: ${n1.placed}`);

// 2. A card outside any frame with a frame close under it: its note does not land over that frame.
const n2 = await command('annotate', { targetId: made.above, text: 'Check this covers fitting as well as parts' });
const b2 = await bounds(n2.id);
check("a note for a card outside a frame does not go over the frame under it", !overlaps(b2, bb), `note ${fmt(b2)}, frame ${fmt(bb)}; placed: ${n2.placed}`);
const t2 = await bounds(made.above);
const g2 = Math.hypot(Math.max(0, b2.x - (t2.x + t2.w), t2.x - (b2.x + b2.w)), Math.max(0, b2.y - (t2.y + t2.h), t2.y - (b2.y + b2.h)));
check('that note still sits close to its card', g2 <= 220, `${Math.round(g2)} px`);

// 3. A note on the frame itself goes outside it, not across its edge.
const n3 = await command('annotate', { targetId: made.frame, text: 'All three quotes are in this frame' });
const b3 = await bounds(n3.id);
check('a note on a frame is not drawn across its edge', within(b3, fb) || !overlaps(b3, fb), `note ${fmt(b3)}; placed: ${n3.placed}`);

await p.waitForTimeout(400);
await p.screenshot({ path: `${out}/annotate-frame.png` });
check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
