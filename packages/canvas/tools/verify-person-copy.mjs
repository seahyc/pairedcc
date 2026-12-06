// Browser check (item 217): a copy the person makes is a fresh card, not a second answered thread.
//
// Starts its own dev server with a throwaway board store, opens the canvas at 1440 x 900, has a
// stand-in agent answer a question with two options over HTTP, picks A, and then:
//   1. ⌘D on the answered question: the copy keeps its words but was never asked (no "answered"
//      line under it, no ask state), and the original is still answered;
//   2. ⌘D on the picked option: the copy is not a pick and answers nothing; once the person moves
//      on, the folded line names one pick, not "(+1)";
//   3. Alt-drag of the question: the copy is fresh, the original stays where it was, answered;
//   4. copy and paste of the option: fresh;
//   5. deleting the question and undoing puts it back answered (undo keeps everything);
//   6. the agent's `duplicate` operation still copies an exploration as it stands;
//   7. an agent's read reports one ask and one pick.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-person-copy.mjs <screenshot dir>
//
// No model is needed. Exits non-zero if any check fails.
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
const { chromium } = createRequire(`${process.cwd()}/`)('playwright');
const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-person-copy.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PERSON_COPY_PORT ?? 5297), ORIGIN = `http://localhost:${PORT}`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const boards = mkdtempSync(join(tmpdir(), 'person-copy-boards-'));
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
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, permissions: ['clipboard-read', 'clipboard-write'] });
try {
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
  await p.goto(`${ORIGIN}/canvas/`);
  await p.waitForFunction(() => window.paired?.read().objects.length >= 1, null, { timeout: 30000 });
  await p.waitForTimeout(1200);
  await p.screenshot({ path: `${out}/first-screen.png` });
  await p.evaluate(() => { const ed = window.__pairedEditor; ed.deleteShapes([...ed.getCurrentPageShapeIds()]); ed.setCamera({ x: 0, y: 0, z: 1 }); });
  const sid = await p.evaluate(() => document.documentElement.dataset.pairedSession);
  const command = async (op, input) => {
    const body = await post('/command', { requestId: randomUUID(), sessionId: sid, actor: 'Check agent', command: { op, input } });
    if (!body.ok) throw new Error(`${op}: ${JSON.stringify(body).slice(0, 300)}`);
    return body.result;
  };
  const select = async (ids) => { await p.evaluate((ids) => window.paired.select(ids), ids); await p.waitForTimeout(150); };
  const selected = () => p.evaluate(() => window.__pairedEditor.getSelectedShapeIds());
  const meta = (id) => p.evaluate((id) => window.__pairedEditor.getShape(id)?.meta ?? null, id);
  const text = (id) => p.evaluate((id) => window.paired.read().objects.find((o) => o.id === id)?.text ?? null, id);
  const answeredLines = () => p.evaluate(() => document.querySelectorAll('.ask-status').length);
  const moveOn = async () => { await p.mouse.click(1300, 820); await p.waitForTimeout(500); };

  // A question, answered with two options; the person picks A.
  const ask = await p.evaluate(() => {
    const made = window.paired.create({ kind: 'note', x: 160, y: 140, width: 300, text: 'What colour should the door be?' });
    return typeof made === 'string' ? made : made.id;
  });
  await select([ask]);
  const waiting = post('/asks/wait', { agent: 'Check agent', waitMs: 10000 });
  await p.keyboard.press('Control+Enter');
  const got = await waiting;
  if (!got.ask) throw new Error('no ask arrived');
  const answered = await command('answer', { id: got.ask.id, alternatives: ['Red, like the post box', 'Green, like the hedge'] });
  const [optA, optB] = answered.answers.map((a) => a.id);
  await p.waitForTimeout(300);
  await select([optA]);
  await p.keyboard.press('p');
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${out}/0-answered-and-picked.png` });
  check('one answered line before any copy', (await answeredLines()) === 1);

  // 1. ⌘D on the answered question.
  await select([ask]);
  await p.keyboard.press('Control+d');
  await p.waitForTimeout(500);
  const [askCopy] = await selected();
  const am = await meta(askCopy);
  check('⌘D on the question makes a copy with its words', askCopy !== ask && (await text(askCopy)) === 'What colour should the door be?');
  check('the copy was never asked: no ask state, no resolution', am && am.ask === undefined && am.resolvedBy === undefined && am.status === undefined, JSON.stringify(am).slice(0, 200));
  const under = await p.evaluate((id) => {
    const ed = window.__pairedEditor, b = ed.getShapePageBounds(id);
    const a = ed.pageToScreen({ x: b.x, y: b.maxY }), z = ed.pageToScreen({ x: b.maxX, y: b.maxY });
    return [...document.querySelectorAll('.ask-status')].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.top >= a.y - 4 && r.top <= a.y + 40 && r.left < z.x && r.right > a.x && Math.abs(r.left - a.x) < 30;
    }).map((el) => el.textContent);
  }, askCopy);
  check('no state line under the copy', under.length === 0, JSON.stringify(under));
  check('the original is still answered', (await meta(ask)).ask?.state === 'answered');
  await p.screenshot({ path: `${out}/1-question-copied.png` });

  // 2. ⌘D on the picked option, then move on: the thread folds to one pick.
  await select([optA]);
  await p.keyboard.press('Control+d');
  await p.waitForTimeout(500);
  const [optCopy] = await selected();
  const om = await meta(optCopy);
  check('⌘D on the picked option: the copy is not a pick and answers nothing', om && om.mark === undefined && om.replyTo === undefined && om.targetId === undefined && om.option === undefined, JSON.stringify(om).slice(0, 200));
  check('the copy keeps whose words they are', om?.author === 'Check agent' || om?.createdBy === 'Check agent');
  check('the original option is still picked', (await meta(optA)).mark === 'picked');
  await moveOn();
  const lines = await p.evaluate(() => [...document.querySelectorAll('.fold-line')].map((e) => e.textContent));
  check('the folded line names one pick', lines.length === 1 && lines[0].includes('Red, like the post box') && !/\(\+\d+\)/.test(lines[0]), JSON.stringify(lines));
  await p.screenshot({ path: `${out}/2-option-copied-folded.png` });

  // 3. Alt-drag the question copy's source: unfold first so the question is on screen.
  await p.evaluate((id) => { window.__pairedEditor.deleteShapes([id]); }, optCopy);
  await p.evaluate((id) => { window.__pairedEditor.deleteShapes([id]); }, askCopy);
  const unfold = p.locator('.fold-line').first();
  if (await unfold.count()) { await unfold.click(); await p.waitForTimeout(400); }
  const box = await p.evaluate((id) => { const ed = window.__pairedEditor; const b = ed.getShapePageBounds(id); const a = ed.pageToScreen({ x: b.x, y: b.y }); return { x: a.x, y: a.y }; }, ask);
  const before = await p.evaluate(() => window.__pairedEditor.getCurrentPageShapeIds().size);
  await select([]);
  await p.mouse.move(box.x + 40, box.y + 20);
  await p.mouse.down();
  await p.keyboard.down('Alt');
  await p.mouse.move(box.x + 300, box.y + 20, { steps: 8 });
  await p.mouse.move(box.x + 760, box.y + 30, { steps: 8 });
  await p.mouse.up();
  await p.keyboard.up('Alt');
  await p.waitForTimeout(500);
  const after = await p.evaluate(() => window.__pairedEditor.getCurrentPageShapeIds().size);
  const [dragged] = await selected();
  const dm = await meta(dragged);
  check('Alt-drag made a copy of the question', after === before + 1 && dragged !== ask, `${before} → ${after}`);
  check('the Alt-dragged copy was never asked', dm && dm.ask === undefined, JSON.stringify(dm).slice(0, 200));
  check('the original question is still answered after Alt-drag', (await meta(ask)).ask?.state === 'answered');
  await p.screenshot({ path: `${out}/3-alt-drag.png` });
  await p.evaluate((id) => { window.__pairedEditor.deleteShapes([id]); }, dragged);

  // 4. Copy and paste the picked option.
  await select([optA]);
  await p.keyboard.press('Control+c');
  await p.waitForTimeout(300);
  await p.mouse.move(1000, 600);
  await p.keyboard.press('Control+v');
  await p.waitForTimeout(800);
  const [pasted] = await selected();
  const pm = await meta(pasted);
  check('paste made a copy of the option', pasted && pasted !== optA && (await text(pasted))?.includes('Red, like the post box'), `${pasted}`);
  check('the pasted copy is not a pick and answers nothing', pm && pm.mark === undefined && pm.replyTo === undefined, JSON.stringify(pm).slice(0, 200));
  await p.screenshot({ path: `${out}/4-pasted.png` });
  if (pasted && pasted !== optA) await p.evaluate((id) => { window.__pairedEditor.deleteShapes([id]); }, pasted);

  // 5. Delete the question and undo: it comes back answered.
  await select([ask]);
  await p.keyboard.press('Delete');
  await p.waitForTimeout(300);
  await p.keyboard.press('Control+z');
  await p.waitForTimeout(400);
  const back = await meta(ask);
  check('undo of a delete puts the question back answered', back?.ask?.state === 'answered', JSON.stringify(back?.ask ?? null).slice(0, 120));

  // 6. The agent's duplicate copies an exploration as it stands.
  const rev = (await command('get', { id: optB })).revision ?? (await meta(optB)).revision;
  const dup = await command('duplicate', { objects: [{ id: optB, expectedRevision: rev }], offsetX: 0, offsetY: 400 });
  const agentCopy = dup.objects[0]?.id;
  const acm = agentCopy && await meta(agentCopy);
  check("the agent's duplicate keeps what it answers", acm && acm.replyTo === ask && acm.duplicated === true && acm.createdBy === 'Check agent', JSON.stringify(acm).slice(0, 200));
  await p.evaluate((id) => { window.__pairedEditor.deleteShapes([id]); }, agentCopy);

  // 7. What the board holds (what an agent's read and the feedback queue are made from).
  const held = await p.evaluate(() => {
    const shapes = window.__pairedEditor.getCurrentPageShapes();
    return { asks: shapes.filter((s) => s.meta.ask).length, picks: shapes.filter((s) => s.meta.mark === 'picked').length };
  });
  check('the board holds one ask and one pick', held.asks === 1 && held.picks === 1, `${held.asks} asks, ${held.picks} picks`);
  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await browser.close();
  server.kill();
  rmSync(boards, { recursive: true, force: true });
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
