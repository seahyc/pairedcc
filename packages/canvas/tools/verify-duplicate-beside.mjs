// Browser check (item 218): a copy made with ⌘D lands beside what it copies, not on top of it.
//
// Starts its own dev server with a throwaway board store. At 1440 x 900 and in a 390 x 844
// window, the person writes cards and presses ⌘D (Ctrl+D):
//   1. a lone card: the copy covers nothing (no card, no window control) and is in view;
//   2. a card with another card right of it: the copy covers neither;
//   3. a card in a frame: the copy stays inside the frame, covering nothing;
//   4. a card in a crowded view: the copy covers nothing and is brought into view;
//   5. one undo removes the copy;
//   6. Alt-drag still puts the copy where the person drops it (1440 only).
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-duplicate-beside.mjs <screenshot dir>
//
// Exits non-zero if any check fails.
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
const { chromium } = createRequire(`${process.cwd()}/`)('playwright');
const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-duplicate-beside.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.DUPLICATE_PORT ?? 5293), ORIGIN = `http://localhost:${PORT}`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const boards = mkdtempSync(join(tmpdir(), 'duplicate-boards-'));
const server = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], {
  cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: boards }, stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('dev server did not start')), 30000);
  server.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(timer); resolve(); } });
  server.on('exit', (code) => reject(new Error(`dev server exited ${code}`)));
});

const browser = await chromium.launch();
try {
  for (const [label, viewport] of [['desktop', { width: 1440, height: 900 }], ['narrow', { width: 390, height: 844 }]]) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 });
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
    await p.goto(`${ORIGIN}/canvas/`);
    await p.waitForFunction(() => window.paired?.read().objects.length >= 1, null, { timeout: 30000 });
    await p.waitForTimeout(1200);
    const reset = () => p.evaluate(() => { const ed = window.__pairedEditor; ed.deleteShapes([...ed.getCurrentPageShapeIds()]); ed.setCamera({ x: 0, y: 0, z: 1 }); });
    const card = (x, y, text, w = 300) => p.evaluate(([x, y, text, w]) => { const m = window.paired.create({ kind: 'note', x, y, width: w, text }); return typeof m === 'string' ? m : m.id; }, [x, y, text, w]);
    const shapesCount = () => p.evaluate(() => window.__pairedEditor.getCurrentPageShapeIds().size);
    /** ⌘D on `id`: the copy, what it covers on the page and on screen, and whether it is in view. */
    const duplicate = async (id) => {
      await p.evaluate((id) => window.paired.select([id]), id);
      await p.waitForTimeout(150);
      await p.keyboard.press('Control+d');
      await p.waitForTimeout(600);
      return p.evaluate((original) => {
        const ed = window.__pairedEditor;
        const [copy] = ed.getSelectedShapeIds();
        const b = ed.getShapePageBounds(copy);
        const hit = (a, o) => a.x < o.maxX && a.maxX > o.x && a.y < o.maxY && a.maxY > o.y;
        const covers = ed.getCurrentPageShapes()
          .filter((s) => s.id !== copy && s.type !== 'frame' && s.type !== 'arrow' && ed.getShape(copy).parentId !== s.id)
          .filter((s) => hit(b, ed.getShapePageBounds(s))).map((s) => s.id === original ? 'the original' : s.id);
        const a = ed.pageToScreen({ x: b.x, y: b.y }), z = ed.pageToScreen({ x: b.maxX, y: b.maxY });
        const controls = [];
        for (const el of document.querySelectorAll('.topbar, .tool-strip, .bottom-left, .zoom-controls')) {
          const r = el.getBoundingClientRect();
          if (r.width && r.height && r.left < z.x && r.right > a.x && r.top < z.y && r.bottom > a.y) controls.push(el.className.split(' ')[0]);
        }
        const inView = a.x >= 0 && a.y >= 0 && z.x <= innerWidth && z.y <= innerHeight;
        const parent = ed.getShape(ed.getShape(copy).parentId);
        const f = parent?.type === 'frame' ? ed.getShapePageBounds(parent) : null;
        const inFrame = !f || (b.x >= f.x && b.y >= f.y && b.maxX <= f.maxX && b.maxY <= f.maxY);
        return { copy, covers, controls, inView, inFrame, box: [b.x, b.y, b.w, b.h].map(Math.round) };
      }, id);
    };
    const show = (d) => `copy at ${JSON.stringify(d.box)}${d.covers.length ? `, over ${d.covers.join(', ')}` : ''}${d.controls.length ? `, under ${d.controls.join(', ')}` : ''}`;
    const x0 = label === 'narrow' ? 70 : 160;

    // 1. A lone card.
    await reset();
    const lone = await card(x0, 140, 'Ask the neighbours about the fence', label === 'narrow' ? 240 : 300);
    const before = await shapesCount();
    let d = await duplicate(lone);
    check(`${label}: a lone card's copy covers nothing`, d.covers.length === 0 && d.controls.length === 0, show(d));
    check(`${label}: and is in view`, d.inView, show(d));
    await p.screenshot({ path: `${out}/${label}-1-lone.png` });

    // 5. One undo removes it.
    await p.keyboard.press('Control+z');
    await p.waitForTimeout(300);
    check(`${label}: one undo removes the copy`, (await shapesCount()) === before && !(await p.evaluate((id) => Boolean(window.__pairedEditor.getShape(id)), d.copy)));

    // 2. A card with another right of it (desktop) or under it (narrow).
    await reset();
    const a = await card(x0, 140, 'Plan A: build it ourselves', label === 'narrow' ? 240 : 300);
    if (label === 'desktop') await card(x0 + 340, 120, 'Plan B: ask the builder down the road');
    else await card(x0, 300, 'Plan B: ask the builder', 240);
    d = await duplicate(a);
    check(`${label}: with a neighbour, the copy covers neither`, d.covers.length === 0 && d.controls.length === 0, show(d));
    await p.screenshot({ path: `${out}/${label}-2-neighbour.png` });

    // 3. A card in a frame.
    await reset();
    const frame = await p.evaluate(([x0, w]) => {
      const ed = window.__pairedEditor;
      const id = 'shape:dupframe';
      ed.createShape({ id, type: 'frame', x: x0 - 20, y: 100, props: { w, h: 420, name: 'Garden' } });
      return id;
    }, [x0, label === 'narrow' ? 290 : 760]);
    const inner = await card(x0, 150, 'Beans by the wall', 240);
    await p.evaluate(([id, frame]) => { window.__pairedEditor.reparentShapes([id], frame); }, [inner, frame]);
    d = await duplicate(inner);
    check(`${label}: a card in a frame: the copy stays inside the frame`, d.inFrame, show(d));
    check(`${label}: and covers nothing`, d.covers.length === 0, show(d));
    await p.screenshot({ path: `${out}/${label}-3-frame.png` });

    // 4. A crowded view: cards all round.
    await reset();
    const crowd = await p.evaluate(() => {
      const ed = window.__pairedEditor, v = ed.getViewportPageBounds();
      const ids = [];
      for (let y = v.y + 60; y < v.maxY; y += 130)
        for (let x = v.x + 70; x < v.maxX; x += 320) {
          const m = window.paired.create({ kind: 'note', x, y, width: 260, text: `Note ${ids.length + 1}` });
          ids.push(typeof m === 'string' ? m : m.id);
        }
      return ids;
    });
    d = await duplicate(crowd[0]);
    check(`${label}: in a crowded view the copy covers nothing`, d.covers.length === 0, show(d));
    check(`${label}: and is brought into view`, d.inView && d.controls.length === 0, show(d));
    await p.screenshot({ path: `${out}/${label}-4-crowded.png` });

    // 6. Alt-drag still drops where the person lets go.
    if (label === 'desktop') {
      await reset();
      const c = await card(160, 140, 'Paint the shed');
      const s = await p.evaluate((id) => { const ed = window.__pairedEditor; const b = ed.getShapePageBounds(id); return ed.pageToScreen({ x: b.x, y: b.y }); }, c);
      await p.evaluate(() => window.paired.select([]));
      await p.mouse.move(s.x + 40, s.y + 20);
      await p.mouse.down();
      await p.keyboard.down('Alt');
      await p.mouse.move(s.x + 300, s.y + 220, { steps: 8 });
      await p.mouse.move(s.x + 540, s.y + 420, { steps: 8 });
      await p.mouse.up();
      await p.keyboard.up('Alt');
      await p.waitForTimeout(400);
      const moved = await p.evaluate(([c]) => { const ed = window.__pairedEditor; const [id] = ed.getSelectedShapeIds(); const b = ed.getShapePageBounds(id); const o = ed.getShapePageBounds(c); return id !== c ? [Math.round(b.x - o.x), Math.round(b.y - o.y)] : null; }, [c]);
      check('desktop: Alt-drag still puts the copy where it is dropped', moved && moved[0] === 500 && moved[1] === 400, JSON.stringify(moved));
    }
    check(`${label}: no page errors`, errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
} finally {
  await browser.close();
  server.kill();
  rmSync(boards, { recursive: true, force: true });
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
