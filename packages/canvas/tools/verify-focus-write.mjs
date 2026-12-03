// Browser check for item 281: a card the person writes while a thread is in focus (F) is in the
// focus, not behind its veil.
//
// The person writes a question, a stand-in agent answers, the person selects the question and
// presses F, then N and types a follow-up question. Before the fix the new card landed outside the
// focus hole, under the veil, so the person's own words came out washed out. At 1440 x 900 and on a
// phone it checks: the card being written is inside the hole; after finishing it, focus is still
// on and the card is still inside; the agent's answer to it joins too; an agent's card created
// elsewhere during focus stays dimmed; and after Esc, a new focus on the first thread starts
// fresh, without the follow-up.
//
// Starts its own dev server with a throwaway board store.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-focus-write.mjs <screenshot dir>
//
// No model is needed. Exits non-zero if any check fails.
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium, devices } = createRequire(`${process.cwd()}/`)('playwright');

const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-focus-write.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.FOCUS_WRITE_PORT ?? 5311), ORIGIN = `http://localhost:${PORT}`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const boards = mkdtempSync(join(tmpdir(), 'focus-write-boards-'));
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
const AGENT = 'Check agent';
/** Wait for the next ask and answer it with one card. Returns the ask's id. */
async function answerNext(p, finish, text) {
  const waiting = post('/asks/wait', { agent: AGENT, waitMs: 15000 });
  await finish();
  const got = await waiting;
  if (!got?.ask) throw new Error(`no ask arrived: ${JSON.stringify(got).slice(0, 200)}`);
  const done = await post('/command', { requestId: randomUUID(), sessionId: got.sessionId, actor: AGENT, command: { op: 'answer', input: { id: got.ask.id, text } } });
  await p.waitForTimeout(900);
  return { id: got.ask.id, sessionId: got.sessionId, done };
}
/** Screen rectangle of a shape, and of the focus hole (or null). */
const measure = (p, id) => p.evaluate((id) => {
  const ed = window.__pairedEditor, b = ed.getShapePageBounds(id);
  const a = ed.pageToScreen({ x: b.x, y: b.y }), z = ed.pageToScreen({ x: b.maxX, y: b.maxY });
  const h = document.querySelector('[data-focus-hole]')?.getBoundingClientRect();
  return { card: [a.x, a.y, z.x, z.y].map(Math.round), hole: h ? [h.left, h.top, h.right, h.bottom].map(Math.round) : null };
}, id);
const inside = (m) => Boolean(m.hole) && m.card[0] >= m.hole[0] && m.card[1] >= m.hole[1] && m.card[2] <= m.hole[2] && m.card[3] <= m.hole[3];
const show = (m) => `card [${m.card}] hole ${m.hole ? `[${m.hole}]` : 'none'}`;
const answerTo = (p, askId) => p.evaluate((askId) => window.__pairedEditor.getCurrentPageShapes().find((s) => s.meta.replyTo === askId)?.id, askId);
async function clickCard(p, id) {
  const c = await p.evaluate((id) => { const ed = window.__pairedEditor, b = ed.getShapePageBounds(id), s = ed.pageToScreen({ x: b.midX, y: b.midY }); return s; }, id);
  await p.mouse.click(c.x, c.y);
  await p.waitForTimeout(300);
}

const browser = await chromium.launch();
try {
  for (const [name, options] of [
    ['1440', { viewport: { width: 1440, height: 900 } }],
    ['phone', { ...devices['iPhone 13'] }],
  ]) {
    const ctx = await browser.newContext(options);
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
    await p.goto(`${ORIGIN}/canvas/`);
    await p.waitForFunction(() => window.paired?.read().objects.length >= 1, null, { timeout: 30000 });
    await p.waitForTimeout(1200);
    await p.evaluate(() => {
      const ed = window.__pairedEditor;
      ed.deleteShapes([...ed.getCurrentPageShapeIds()]);
      ed.setCamera({ x: 0, y: 0, z: 1 });
    });
    await p.waitForTimeout(300);

    // A question, answered.
    await p.keyboard.press('n'); await p.waitForTimeout(300);
    await p.keyboard.type('Should we charge per seat or per workspace?'); await p.waitForTimeout(200);
    const first = await answerNext(p, () => p.keyboard.press('Escape'), 'Per workspace, because finance can budget for one flat number.');

    // Focus on its thread, then write a follow-up question.
    await clickCard(p, first.id);
    await p.keyboard.press('f'); await p.waitForTimeout(500);
    const focused = await p.evaluate(() => Boolean(document.querySelector('[data-focus-hole]')));
    check(`${name}: F on the question starts focus`, focused);
    await p.keyboard.press('n'); await p.waitForTimeout(300);
    await p.keyboard.type('What would a team of three pay?'); await p.waitForTimeout(400);
    const writing = await p.evaluate(() => window.__pairedEditor.getEditingShapeId());
    const m1 = await measure(p, writing);
    check(`${name}: the card being written is inside the focus, not behind the veil`, inside(m1), show(m1));

    // Finishing it asks; focus stays on, the card stays in it, and so does the agent's answer.
    const second = await answerNext(p, () => p.keyboard.press('Escape'), 'About the same as one workspace: a flat price.');
    const m2 = await measure(p, writing);
    check(`${name}: after finishing, focus is still on and the card is inside it`, inside(m2), show(m2));
    const reply = await answerTo(p, second.id);
    const m3 = reply ? await measure(p, reply) : null;
    check(`${name}: the agent's answer to it is inside the focus too`, Boolean(m3 && inside(m3)), m3 ? show(m3) : 'no answer card');
    await p.screenshot({ path: join(out, `focus-write-${name}.png`) });

    // An agent's card made elsewhere during focus stays dimmed.
    const far = await p.evaluate((id) => { const b = window.__pairedEditor.getShapePageBounds(id); return { x: b.maxX + 900, y: b.maxY + 900 }; }, first.id);
    const made = await post('/command', { requestId: randomUUID(), sessionId: second.sessionId, actor: AGENT, command: { op: 'create', input: { kind: 'note', text: 'An unrelated agent note', x: far.x, y: far.y } } });
    await p.waitForTimeout(600);
    const madeId = made?.result?.id;
    if (!madeId) console.log('create gave', JSON.stringify(made).slice(0, 300));
    const m4 = madeId ? await measure(p, madeId) : null;
    check(`${name}: an agent's card made elsewhere during focus is not in it`, Boolean(m4 && m4.hole && !inside(m4)), m4 ? show(m4) : `create gave ${JSON.stringify(made).slice(0, 160)}`);

    // Esc ends focus; a new focus on the first thread does not carry the follow-up.
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    const ended = await p.evaluate(() => !document.querySelector('[data-focus-hole]'));
    check(`${name}: Esc ends focus`, ended);
    await clickCard(p, first.id);
    await p.keyboard.press('f'); await p.waitForTimeout(500);
    const m5 = await measure(p, writing);
    check(`${name}: a new focus starts fresh, without what was written in the last one`, Boolean(m5.hole) && !inside(m5), show(m5));
    check(`${name}: no page errors`, errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
} finally {
  await browser.close();
  server.kill();
  rmSync(boards, { recursive: true, force: true });
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks pass`);
process.exit(failed ? 1 : 0);
