// Browser check for item 210 (a): a note an agent attaches with `canvas_annotate` can record what it
// was derived from (`inputs`), as `canvas_create` can, and then reads as stale when that changes.
// Before, annotate dropped `inputs`, so a note stating a chart's values stayed fresh after the
// person filtered the chart.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-annotate-inputs.mjs <screenshot dir>
//
// Needs the dev server on :5183 (`pnpm dev:canvas`; another port through CANVAS_BASE) with an empty
// board store (PAIRED_BOARDS_DIR set to a new folder). Opens its own tab with ?prototype=data.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(`${process.cwd()}/`)('playwright');
const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-annotate-inputs.mjs <screenshot dir>');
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
  const res = await fetch(`${BASE}/api/canvas/command`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requestId: `annotate-inputs-${Date.now()}-${++n}`, sessionId, actor: 'Verifier', command: { op, input } }) });
  const body = await res.json();
  if (!body.ok) throw new Error(`${op}: ${JSON.stringify(body).slice(0, 300)}`);
  return body.result;
}
const readOne = async (id) => (await command('read', { ids: [id] })).objects.find((o) => o.id === id);

await command('page', { name: 'Annotate inputs' });
const dataset = await command('dataset', { x: 0, y: 0, synthetic: 'orders' });
const chart = await command('chart', { datasetId: dataset.id, state: { x: 'region', y: 'orders' } });
const c0 = await readOne(chart.id);
const top = [...(c0.widget?.bars ?? [])].sort((a, b) => b.value - a.value)[0];
const note = await command('annotate', { targetId: chart.id, text: `${top?.key ?? 'One region'} leads`, inputs: [chart.id] });
const n0 = await readOne(note.id);
// Item 241 (c): the result says what was recorded, so checking needs no read.
check('the annotate result echoes the recorded inputs, with their versions', Array.isArray(note.inputs) && note.inputs.length === 1 && note.inputs[0].id === chart.id && note.inputs[0].version === c0.widget?.version, JSON.stringify(note.inputs ?? null));
const made = await command('create', { kind: 'note', x: 1400, y: 0, text: `${top?.key ?? 'One region'} again`, inputs: [chart.id] });
check('so does the create result', Array.isArray(made.inputs) && made.inputs[0]?.id === chart.id && made.inputs[0]?.version === c0.widget?.version, JSON.stringify(made.inputs ?? null));
check('the note records the chart as its input', Array.isArray(n0.meta?.inputs) && n0.meta.inputs.some((i) => i.id === chart.id), JSON.stringify(n0.meta?.inputs ?? null));
check('the note is not stale while the chart is unchanged', !n0.stale, JSON.stringify(n0.stale ?? null));
await command('chart_state', { id: chart.id, expectedRevision: c0.revision, state: { aggregate: 'count' } });
const n1 = await readOne(note.id);
check('after the chart changes, the note reads as stale and names the chart', Array.isArray(n1.stale) && n1.stale.some((s) => s.id === chart.id), JSON.stringify(n1.stale ?? null));
const plain = await command('annotate', { targetId: chart.id, text: 'Why is the north low?' });
const p1 = await readOne(plain.id);
check('a note without inputs records none and is never stale', !p1.meta?.inputs && !p1.stale);
check('and its result has no inputs field', plain.inputs === undefined, JSON.stringify(plain.inputs ?? null));

await p.waitForTimeout(500);
await p.screenshot({ path: `${out}/annotate-inputs.png` });
check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
