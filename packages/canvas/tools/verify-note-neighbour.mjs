// Browser check for item 208: an agent's note (`canvas_annotate` without x/y) never lands under the
// next card down, where it reads as that card's. On task 36's tight grid (two rows of three cards,
// 24 px apart) the gap under the target is too small, and the note went under the card below it
// with `placed: "under"`.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-note-neighbour.mjs <screenshot dir>
//
// Needs the dev server on :5183 (`pnpm dev:canvas`; another port through CANVAS_BASE) with an empty
// board store (PAIRED_BOARDS_DIR set to a new folder). Opens its own tab.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(`${process.cwd()}/`)('playwright');
const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-note-neighbour.mjs <screenshot dir>');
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
  const res = await fetch(`${BASE}/api/canvas/command`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requestId: `note-neighbour-${Date.now()}-${++n}`, sessionId, actor: 'Verifier', command: { op, input } }) });
  const body = await res.json();
  if (!body.ok) throw new Error(`${op}: ${JSON.stringify(body).slice(0, 300)}`);
  return body.result;
}
const bounds = (id) => p.evaluate((id) => { const b = window.__pairedEditor.getShapePageBounds(id); return b && { x: b.x, y: b.y, w: b.w, h: b.h }; }, id);
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const apart = (a, b) => Math.hypot(Math.max(0, b.x - (a.x + a.w), a.x - (b.x + b.w)), Math.max(0, b.y - (a.y + a.h), a.y - (b.y + b.h)));
const fmt = (b) => b && `${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.w)}×${Math.round(b.h)}`;

await command('page', { name: 'Note neighbour' });
// Task 36's board: the person's six findings in two rows of three, 24 px apart.
const GRID = ['Signups doubled in April', 'Churn rose in May', 'Support tickets flat', 'Pricing page visits up', 'Trial length cut to 7 days', 'Onboarding email paused'];
const ids = await p.evaluate((texts) => {
  const P = window.paired, e = window.__pairedEditor;
  const made = texts.map((text) => { const r = P.create({ kind: 'note', x: 0, y: 0, width: 200, text }); return typeof r === 'string' ? r : r.id; });
  const size = made.reduce((m, id) => { const b = e.getShapePageBounds(id); return { w: Math.max(m.w, b.w), h: Math.max(m.h, b.h) }; }, { w: 0, h: 0 });
  made.forEach((id, i) => { const s = e.getShape(id); e.updateShape({ id, type: s.type, x: (i % 3) * (size.w + 24), y: Math.floor(i / 3) * (size.h + 24) }); });
  e.selectNone();
  e.zoomToBounds({ x: -200, y: -200, w: 1100, h: 700 }, { immediate: true });
  return made;
}, GRID);
const cards = await Promise.all(ids.map(bounds));
const target = cards[1];

const note = await command('annotate', { targetId: ids[1], text: 'which cohort?' });
const nb = await bounds(note.id);
const others = cards.filter((_, i) => i !== 1);
check('the note covers none of the cards', !cards.some((c) => overlaps(nb, c)), `note ${fmt(nb)}`);
const nearest = others.reduce((m, c, i) => (apart(nb, c) < m.d ? { d: apart(nb, c), text: GRID[i >= 1 ? i + 1 : i] } : m), { d: Infinity, text: '' });
check('the note is nearer its card than any other card', apart(nb, target) < nearest.d, `${Math.round(apart(nb, target))} px from "Churn rose in May", ${Math.round(nearest.d)} px from "${nearest.text}"`);
check('the note is close to its card', apart(nb, target) <= 60, `${Math.round(apart(nb, target))} px`);
const below = cards[4];
check('the note is not under the card below its target', !(nb.y >= below.y + below.h && nb.x < below.x + below.w && nb.x + nb.w > below.x), `note ${fmt(nb)}, card below ${fmt(below)}`);
check('placed says where it went', typeof note.placed === 'string' && (note.placed !== 'under' || nb.y < below.y), `placed: ${note.placed}`);

await p.waitForTimeout(400);
await p.screenshot({ path: `${out}/note-neighbour.png` });
check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
