// Browser check for item 264: a double-click (or double-tap) into a card with words never wipes
// them on the first key.
//
// tldraw opened a card on a double-click with all its text selected, so typing one letter
// replaced the whole thought: "My own careful thought about pricing" became "X". At 1440 x 900 and
// on a phone, for one of the person's cards and one of the agent's, it double-clicks (taps) on the
// card, types a word, leaves, and checks the card kept its words with the new word added. It also
// checks a double-click on empty board still writes a new card from nothing, and that Enter on a
// selected card adds at the end.
//
// Starts its own dev server with a throwaway board store.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-dblclick-caret.mjs <screenshot dir>
//
// No model is needed. Exits non-zero if any check fails.
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium, devices } = createRequire(`${process.cwd()}/`)('playwright');

const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-dblclick-caret.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.DBLCLICK_CARET_PORT ?? 5257), ORIGIN = `http://localhost:${PORT}`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const boards = mkdtempSync(join(tmpdir(), 'dblclick-caret-boards-'));
const server = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], {
  cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: boards }, stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('dev server did not start')), 30000);
  server.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(timer); resolve(); } });
  server.on('exit', (code) => reject(new Error(`dev server exited ${code}`)));
});

const words = { human: 'My own careful thought about pricing', agent: 'An agent answer with several words in it' };
const browser = await chromium.launch();
try {
  for (const [name, options, touch] of [
    ['1440', { viewport: { width: 1440, height: 900 } }, false],
    ['phone', { ...devices['iPhone 13'] }, true],
  ]) {
    const ctx = await browser.newContext(options);
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
    await p.goto(`${ORIGIN}/canvas/`);
    await p.waitForFunction(() => window.paired?.read().objects.length >= 1, null, { timeout: 30000 });
    await p.waitForTimeout(1200);
    const ids = await p.evaluate((words) => {
      const ed = window.__pairedEditor;
      ed.deleteShapes([...ed.getCurrentPageShapeIds()]);
      ed.setCamera({ x: 0, y: 0, z: 1 });
      const v = ed.getViewportPageBounds();
      const make = (tone, text, y) => {
        ed.createShape({ type: 'card', x: v.x + 90, y: v.y + y, props: { w: Math.min(280, v.w - 110), tone, richText: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] } } });
        return ed.getCurrentPageShapes().at(-1).id;
      };
      const ids = { human: make('human', words.human, 60), agent: make('agent', words.agent, 260) };
      ed.selectNone();
      return ids;
    }, words);
    await p.waitForTimeout(400);
    const textOf = (id) => p.evaluate((id) => {
      const s = window.__pairedEditor.getShape(id);
      return s ? (s.props.richText.content ?? []).flatMap((n) => n.content ?? []).map((t) => t.text ?? '').join('') : null;
    }, id);
    const centre = (id) => p.evaluate((id) => {
      const ed = window.__pairedEditor, b = ed.getShapePageBounds(id), c = ed.pageToScreen({ x: b.x + b.w * 0.6, y: b.midY });
      const r = document.querySelector('.tl-container').getBoundingClientRect();
      return { x: c.x + r.left - ed.getViewportScreenBounds().x, y: c.y + r.top - ed.getViewportScreenBounds().y };
    }, id);
    const leave = async () => {
      await p.keyboard.press('Escape');
      await p.waitForTimeout(250);
      await p.evaluate(() => { const ed = window.__pairedEditor; ed.complete(); ed.selectNone(); });
      await p.waitForTimeout(200);
    };
    const open = async (at) => {
      if (touch) { await p.touchscreen.tap(at.x, at.y); await p.waitForTimeout(90); await p.touchscreen.tap(at.x, at.y); }
      else await p.mouse.dblclick(at.x, at.y);
      await p.waitForTimeout(500);
    };
    for (const who of ['human', 'agent']) {
      await open(await centre(ids[who]));
      await p.keyboard.type(' maybe', { delay: 10 });
      await p.waitForTimeout(200);
      if (who === 'human') await p.screenshot({ path: `${out}/dblclick-caret-${name}-${who}.png` });
      await leave();
      const after = await textOf(ids[who]);
      const kept = words[who].split(' ').every((w) => after?.includes(w));
      check(`${name}: ${touch ? 'double-tap' : 'double-click'} into the ${who === 'human' ? "person's" : "agent's"} card keeps its words and adds the new one`, kept && after?.includes('maybe') && after.length > words[who].length, JSON.stringify(after));
    }
    // Enter on a selected card adds at the end.
    await p.evaluate((id) => window.paired.select([id]), ids.human);
    await p.waitForTimeout(150);
    const before = await textOf(ids.human);
    await p.keyboard.press('Enter');
    await p.waitForTimeout(500);
    await p.keyboard.type(' too', { delay: 10 });
    await leave();
    const entered = await textOf(ids.human);
    check(`${name}: Enter on a selected card adds at the end`, entered === `${before} too`, JSON.stringify({ before, entered }));
    // Item 275: Enter puts the caret at the end even while the mouse rests on the card's words.
    if (!touch) {
      const at = await centre(ids.human);
      await p.mouse.move(at.x, at.y);
      await p.evaluate((id) => window.paired.select([id]), ids.human);
      await p.waitForTimeout(150);
      const resting = await textOf(ids.human);
      await p.keyboard.press('Enter');
      await p.waitForTimeout(500);
      await p.keyboard.type(' again', { delay: 10 });
      await p.screenshot({ path: `${out}/dblclick-caret-${name}-enter-pointer-resting.png` });
      await leave();
      const appended = await textOf(ids.human);
      check(`${name}: Enter with the pointer resting on the card still adds at the end`, appended === `${resting} again`, JSON.stringify({ resting, appended }));
    }
    // A double-click on empty board still writes a new card from nothing.
    const empty = await p.evaluate(() => {
      const ed = window.__pairedEditor, v = ed.getViewportPageBounds(), pt = ed.pageToScreen({ x: v.x + 120, y: v.y + v.h - 160 });
      const r = document.querySelector('.tl-container').getBoundingClientRect();
      return { x: pt.x + r.left - ed.getViewportScreenBounds().x, y: pt.y + r.top - ed.getViewportScreenBounds().y };
    });
    const count = await p.evaluate(() => window.__pairedEditor.getCurrentPageShapes().length);
    await open(empty);
    await p.keyboard.type('A new thought', { delay: 10 });
    const fresh = await p.evaluate(() => {
      const ed = window.__pairedEditor, id = ed.getEditingShapeId(), s = id && ed.getShape(id);
      return s ? (s.props.richText.content ?? []).flatMap((n) => n.content ?? []).map((t) => t.text ?? '').join('') : null;
    });
    await leave();
    const now = await p.evaluate(() => window.__pairedEditor.getCurrentPageShapes().length);
    check(`${name}: a ${touch ? 'double-tap' : 'double-click'} on empty board still writes a new card`, now === count + 1 && fresh === 'A new thought', JSON.stringify({ fresh, before: count, after: now }));
    check(`${name}: no page errors`, errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
} finally {
  await browser.close();
  server.kill();
  rmSync(boards, { recursive: true, force: true });
}
const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
