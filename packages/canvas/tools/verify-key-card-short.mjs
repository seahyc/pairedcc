// Browser check for item 280: N then Enter under the last thought goes under it in a short window.
//
// At 1024 x 768 the person wrote three cards with N then Enter; the third went to the top of the
// view, above the two it follows, because the spot under the second, though clear, was not wholly
// inside the visible board (the zoom bar's room). Now the card goes straight under the last one
// when that spot is clear and starts in view, and the view brings it in.
//
// Starts its own dev server with a throwaway board store. At 1024 x 768, 1440 x 900 and on a
// 390 x 664 phone, the person writes four cards with N then Enter. Each must go under the one
// before it (same left edge, lower) or beside it in a new column (right of it, not higher), never
// above it; none may meet another, and the card just written must be
// wholly in the window, clear of the tool strip and the zoom bar.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-key-card-short.mjs <screenshot dir>
//
// No model is needed. Exits non-zero if any check fails.
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(`${process.cwd()}/`)('playwright');

const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-key-card-short.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.KEY_CARD_SHORT_PORT ?? 5311), ORIGIN = `http://localhost:${PORT}`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const boards = mkdtempSync(join(tmpdir(), 'key-card-short-boards-'));
const server = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], {
  cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: boards }, stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('dev server did not start')), 30000);
  server.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(timer); resolve(); } });
  server.on('exit', (code) => reject(new Error(`dev server exited ${code}`)));
});


const WORDS = ['Our onboarding takes two weeks and new hires feel lost', 'Pairing new hires with a buddy helped last year', 'Most questions are about accounts and laptops', 'The handbook is two years out of date'];
const browser = await chromium.launch();
try {
  for (const [name, options] of [
    ['1024', { viewport: { width: 1024, height: 768 } }],
    ['1440', { viewport: { width: 1440, height: 900 } }],
    ['phone', { viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true }],
  ]) {
    const ctx = await browser.newContext(options);
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
    await p.goto(`${ORIGIN}/canvas/`);
    await p.waitForFunction(() => window.paired?.read().objects.length >= 1, null, { timeout: 30000 });
    await p.waitForTimeout(1200);
    await p.evaluate(() => { const ed = window.__pairedEditor; ed.deleteShapes([...ed.getCurrentPageShapeIds()]); });
    const boxes = [];
    for (const [i, words] of WORDS.entries()) {
      await p.keyboard.press('n');
      await p.waitForTimeout(300);
      await p.keyboard.type(words, { delay: 8 });
      await p.keyboard.press('Escape');
      await p.waitForTimeout(500);
      const got = await p.evaluate((w) => {
        const ed = window.__pairedEditor;
        const s = ed.getCurrentPageShapes().find((s) => JSON.stringify(s.props.richText ?? '').includes(w.slice(0, 20)));
        if (!s) return undefined;
        const b = ed.getShapePageBounds(s.id);
        const a = ed.pageToScreen({ x: b.x, y: b.y }), z = ed.pageToScreen({ x: b.x + b.w, y: b.y + b.h });
        const rect = (sel) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r && [r.left, r.top, r.right, r.bottom]; };
        return { page: { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h) }, screen: [a.x, a.y, z.x, z.y].map(Math.round), strip: rect('.tool-strip'), zoom: rect('.zoom-controls'), win: [innerWidth, innerHeight] };
      }, words);
      boxes.push(got);
      if (!got) { check(`${name}: card ${i + 1} was written`, false); continue; }
      const [l, t, r, b] = got.screen;
      const meets = (q) => q && l < q[2] && r > q[0] && t < q[3] && b > q[1];
      check(`${name}: card ${i + 1} is wholly in the window, clear of the tool strip and zoom bar`, l >= 0 && t >= 44 && r <= got.win[0] && b <= got.win[1] && !meets(got.strip) && !meets(got.zoom), JSON.stringify({ screen: got.screen, strip: got.strip?.map(Math.round), zoom: got.zoom?.map(Math.round) }));
      if (i > 0 && boxes[i - 1]) {
        const prev = boxes[i - 1].page, cur = got.page;
        // Under it, or beside it when there is no room under in view (a new column); never above.
        const under = cur.x === prev.x && cur.y >= prev.y + prev.h;
        const beside = cur.x >= prev.x + prev.w && cur.y >= prev.y - 1;
        check(`${name}: card ${i + 1} goes under card ${i} or beside it, never above`, under || beside, JSON.stringify({ prev, cur }));
      }
    }
    const all = boxes.filter(Boolean).map((b) => b.page);
    const overlap = all.some((a, i) => all.some((b, j) => i < j && a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y));
    check(`${name}: no card meets another`, !overlap, JSON.stringify(all));
    await p.screenshot({ path: `${out}/${name}-four-cards.png` });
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
