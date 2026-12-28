// Browser check: the person's undo takes back only what they did, and the first board's words are
// somewhere to start writing.
//
// Starts its own dev server with a throwaway board store; a stand-in agent answers over HTTP. Then,
// on a desktop and a phone-sized window:
//   1. a double-click beside the title, and one on its words, starts the person's own card and
//      leaves the title alone;
//   2. the person moves their question while it waits, the answer lands, and ⌘Z takes the move
//      back: the answer stays, the question still says answered and is not asked again;
//   3. ⌘Z again takes back their question; the answer stays; ⌘⇧Z brings the question back, answered.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-own-undo.mjs <screenshot dir>
//
// No model is needed. Exits non-zero if any check fails.
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
const { chromium } = createRequire(`${process.cwd()}/`)('playwright');
const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-own-undo.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.OWN_UNDO_PORT ?? 5311), ORIGIN = `http://localhost:${PORT}`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const boards = mkdtempSync(join(tmpdir(), 'own-undo-boards-'));
const server = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], {
  cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: boards }, stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('dev server did not start')), 30000);
  server.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(timer); resolve(); } });
  server.on('exit', (code) => reject(new Error(`dev server exited ${code}`)));
});
const post = (path, body) => fetch(`${ORIGIN}/api/canvas${path}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', Origin: ORIGIN }, body: JSON.stringify(body),
}).then((r) => r.json());

const browser = await chromium.launch();
async function run(label, viewport) {
  const ctx = await browser.newContext({ viewport });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
  await p.goto(`${ORIGIN}/canvas/`);
  await p.waitForFunction(() => window.__pairedEditor?.getCurrentPageShapes().some((s) => s.id.endsWith('-calm-title')), null, { timeout: 30000 });
  await p.waitForTimeout(1200);
  // A card's words, from its rich text.
  await p.evaluate(() => { const words = (n) => n?.text ?? (n?.content ?? []).map(words).join(''); window.__pairedPlain = (s) => words(s.props.richText); });
  const sid = await p.evaluate(() => document.documentElement.dataset.pairedSession);
  const command = async (op, input) => {
    const body = await post('/command', { requestId: randomUUID(), sessionId: sid, actor: 'Check agent', command: { op, input } });
    if (!body.ok) throw new Error(`${op}: ${JSON.stringify(body).slice(0, 300)}`);
    return body.result;
  };
  const title = () => p.evaluate(() => {
    const ed = window.__pairedEditor, s = ed.getCurrentPageShapes().find((s) => s.id.endsWith('-calm-title')), b = ed.getShapePageBounds(s.id);
    const a = ed.pageToScreen({ x: b.x, y: b.y }), z = ed.pageToScreen({ x: b.maxX, y: b.maxY });
    return { left: a.x, right: z.x, y: (a.y + z.y) / 2, text: window.__pairedPlain(s), edited: typeof s.meta.updatedAt === 'number' };
  });
  const mine = () => p.evaluate(() => window.__pairedEditor.getCurrentPageShapes().filter((s) => s.type === 'card' && s.props.tone === 'human').map((s) => ({ id: s.id, x: s.x, y: s.y, state: s.meta.ask?.state, attempt: s.meta.ask?.attempt, text: window.__pairedPlain(s) })));
  const answers = (id) => p.evaluate((id) => window.__pairedEditor.getCurrentPageShapes().filter((s) => s.meta.replyTo === id).length, id);

  // 1. Double-click beside the title, then on its words.
  for (const [where, at] of [['beside the title', (t) => t.right - 8], ['on the title', (t) => t.left + 40]]) {
    const before = await title(), had = (await mine()).length;
    await p.mouse.dblclick(at(before), before.y);
    await p.waitForTimeout(350);
    await p.keyboard.type('mine');
    await p.waitForTimeout(150);
    const after = await title(), cards = await mine();
    check(`${label}: a double-click ${where} starts the person's own card`, cards.length === had + 1 && cards.some((c) => c.text === 'mine'), JSON.stringify(cards));
    check(`${label}: and leaves the title alone`, after.text === before.text && !after.edited, after.text);
    await p.screenshot({ path: `${out}/${label}-${where.replaceAll(' ', '-')}.png` });
    await p.keyboard.press('Escape');
    await p.keyboard.press('Delete');
    await p.waitForTimeout(250);
    check(`${label}: (cleared)`, (await mine()).length === had);
  }

  // 2. Ask, move while it waits, answer, undo the move.
  const t = await title();
  let waiting = post('/asks/wait', { agent: 'Check agent', waitMs: 10000 });
  await p.mouse.dblclick(t.left + 60, t.y);
  await p.waitForTimeout(350);
  await p.keyboard.type('How long should I boil an egg?');
  await p.keyboard.press('Escape');
  const got = await waiting;
  if (!got.ask) throw new Error('no ask arrived');
  const id = got.ask.id;
  const start = (await mine()).find((c) => c.id === id);
  await p.evaluate((id) => { const ed = window.__pairedEditor, s = ed.getShape(id); ed.markHistoryStoppingPoint('move'); ed.updateShape({ id, type: s.type, x: s.x + 30, y: s.y + 20 }); }, id);
  await command('answer', { id, alternatives: ['Six minutes, soft', 'Nine minutes, hard'] });
  await p.waitForTimeout(500);
  await p.keyboard.press('Control+z');
  await p.waitForTimeout(500);
  let q = (await mine()).find((c) => c.id === id);
  check(`${label}: undo takes back the person's move`, q && Math.abs(q.x - start.x) < 1 && Math.abs(q.y - start.y) < 1, JSON.stringify({ start, q }));
  check(`${label}: the answer stays`, (await answers(id)) === 2);
  check(`${label}: the question still says answered`, q?.state === 'answered', q?.state);
  const again = await post('/asks/wait', { agent: 'Check agent', waitMs: 1200 });
  check(`${label}: it is not asked again`, !again.ask, JSON.stringify(again).slice(0, 120));
  await p.screenshot({ path: `${out}/${label}-undone-move.png` });

  // 3. Undo the question itself, then redo it.
  for (let i = 0; i < 4 && (await mine()).some((c) => c.id === id); i++) { await p.keyboard.press('Control+z'); await p.waitForTimeout(250); }
  check(`${label}: undo takes back the question and leaves the answer`, !(await mine()).some((c) => c.id === id) && (await answers(id)) === 2);
  await p.screenshot({ path: `${out}/${label}-undone-question.png` });
  for (let i = 0; i < 4 && (await mine()).find((c) => c.id === id)?.text !== 'How long should I boil an egg?'; i++) { await p.keyboard.press('Control+Shift+z'); await p.waitForTimeout(250); }
  q = (await mine()).find((c) => c.id === id);
  check(`${label}: redo brings the question back, answered`, q?.state === 'answered' && q.text === 'How long should I boil an egg?', JSON.stringify(q));
  const third = await post('/asks/wait', { agent: 'Check agent', waitMs: 1200 });
  check(`${label}: and does not ask it again`, !third.ask, JSON.stringify(third).slice(0, 120));
  check(`${label}: no page errors`, errs.length === 0, errs.join(' | '));
  await ctx.close();
}
try {
  await run('desktop', { width: 1440, height: 900 });
  for (const name of readdirSync(boards)) rmSync(join(boards, name), { recursive: true, force: true });
  await run('phone', { width: 390, height: 844 });
} finally {
  await browser.close();
  server.kill();
  rmSync(boards, { recursive: true, force: true });
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
