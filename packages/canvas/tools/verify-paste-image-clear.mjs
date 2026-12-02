// Browser check (item 255): a pasted image lands clear of the person's cards, as pasted text does.
//
// Starts its own dev server of this checkout with an empty board store. On the first board, at
// 1440 x 900 and on a 390 x 844 phone, the person pastes an image from the clipboard (an 800 x 500
// PNG made in the page): it must cover nothing and be wholly in the window, and one undo must take
// the whole paste back, leaving each of the person's objects where it was (item 276). Pasted on an empty part of the board, it lands where it always did.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-paste-image-clear.mjs <screenshot dir>
//
// Exits non-zero if any check fails.
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(`${process.cwd()}/`)('playwright');

const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-paste-image-clear.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const port = 5255;
const boards = mkdtempSync(join(tmpdir(), 'paste-image-boards-'));
const child = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(port), '--strictPort'], {
  cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: boards }, stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('dev server did not start')), 30000);
  child.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(timer); resolve(); } });
  child.on('exit', (code) => reject(new Error(`dev server exited ${code}`)));
});
const base = `http://localhost:${port}`;


const phone = {
  viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36',
};
const desktop = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };

// An 800 x 500 PNG drawn in the page and pasted as a file, as a screenshot on the clipboard is.
const paste = (p) => p.evaluate(async () => {
  const c = document.createElement('canvas');
  c.width = 800; c.height = 500;
  const g = c.getContext('2d');
  g.fillStyle = '#7aa6c2'; g.fillRect(0, 0, 800, 500);
  g.fillStyle = '#f4d35e'; g.fillRect(80, 80, 300, 200);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  const dt = new DataTransfer();
  dt.items.add(new File([blob], 'pasted.png', { type: 'image/png' }));
  (document.activeElement ?? document.body).dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
});
const ids = (p) => p.evaluate(() => window.__pairedEditor.getCurrentPageShapes().map((s) => s.id));
// Where each of the given objects sits on the page, rounded to a hundredth.
const where = (p, list) => p.evaluate((list) => {
  const ed = window.__pairedEditor, r = (n) => Math.round(n * 100) / 100;
  return Object.fromEntries(list.flatMap((id) => {
    const b = ed.getShape(id) && ed.getShapePageBounds(id);
    return b ? [[id, { x: r(b.x), y: r(b.y) }]] : [];
  }));
}, list);
// What the paste made: on screen, what it covers, and whether it is wholly in the window.
const pasted = (p, before) => p.evaluate((before) => {
  const ed = window.__pairedEditor;
  const fresh = ed.getCurrentPageShapes().filter((s) => !before.includes(s.id) && s.type !== 'arrow');
  const v = ed.getViewportPageBounds();
  return fresh.map((f) => {
    const b = ed.getShapePageBounds(f.id);
    const over = ed.getCurrentPageShapes().filter((s) => before.includes(s.id) && s.type !== 'arrow' && !ed.isShapeHidden(s)).filter((s) => {
      const o = ed.getShapePageBounds(s.id);
      return o.x < b.maxX && o.maxX > b.x && o.y < b.maxY && o.maxY > b.y;
    }).length;
    const a = ed.pageToScreen({ x: b.x, y: b.y }), z = ed.pageToScreen({ x: b.maxX, y: b.maxY });
    const box = [a.x, a.y, z.x, z.y].map(Math.round);
    return { z: Math.round(ed.getCamera().z * 100) / 100, type: f.type, box, over, inWindow: box[0] >= 0 && box[1] >= 0 && box[2] <= innerWidth && box[3] <= innerHeight, fromMiddle: Math.round(Math.abs(b.center.x - v.center.x)) };
  });
}, before);
const open = async (browser, options) => {
  const ctx = await browser.newContext(options);
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
  await p.goto(`${base}/canvas/`);
  await p.waitForFunction(() => window.paired?.read().objects.length >= 3, null, { timeout: 30000 });
  await p.waitForTimeout(1200);
  await p.evaluate(() => { window.__pairedEditor.selectNone(); });
  return { ctx, p, errs };
};
const show = (r) => r.length === 1 ? `${r[0].type} at ${JSON.stringify(r[0].box)} (zoom ${r[0].z}), over ${r[0].over} object(s)` : `${r.length} objects made`;

const browser = await chromium.launch();
try {
  for (const [label, options] of [['1440', desktop], ['phone', phone]]) {
    const { ctx, p, errs } = await open(browser, options);
    const before = await ids(p);
    const placed = await where(p, before);
    await paste(p);
    await p.waitForTimeout(1500);
    const r = await pasted(p, before);
    check(`${label}: a pasted image on the first board covers nothing`, r.length === 1 && r[0].over === 0, show(r));
    check(`${label}: ... and is wholly in the window`, r.length === 1 && r[0].inWindow, show(r));
    await p.screenshot({ path: `${out}/${label}-pasted.png` });
    await p.evaluate(() => { window.__pairedEditor.undo(); });
    await p.waitForTimeout(300);
    const left = (await ids(p)).filter((id) => !before.includes(id));
    // Each of the person's objects is back where it was before the paste (item 276).
    const now = await where(p, before);
    const moved = before.filter((id) => !now[id] || now[id].x !== placed[id].x || now[id].y !== placed[id].y);
    check(`${label}: one undo takes the whole paste back`, left.length === 0 && moved.length === 0, `${left.length} pasted object(s) left, ${moved.length} of the person's ${before.length} object(s) not where they were`);
    if (label === '1440') {
      // Open space: far below the first board, the text lands in the middle of the view as before.
      await p.evaluate(() => { const ed = window.__pairedEditor, c = ed.getCamera(); ed.setCamera({ x: c.x, y: c.y - 3000, z: c.z }); });
      await p.waitForTimeout(300);
      const before2 = await ids(p);
      await paste(p);
      await p.waitForTimeout(1500);
      const r2 = await pasted(p, before2);
      // tldraw centres a pasted image in the view: in open space it stays there (within a pixel).
      check('1440: pasted in open space, the image lands in the middle of the view, as before', r2.length === 1 && r2[0].over === 0 && r2[0].fromMiddle <= 1, show(r2) + `, ${r2[0]?.fromMiddle} px from the middle`);
      await p.screenshot({ path: `${out}/1440-open-space.png` });
    }
    check(`${label}: no page errors`, errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
} finally {
  await browser.close();
  child.kill();
  rmSync(boards, { recursive: true, force: true });
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
