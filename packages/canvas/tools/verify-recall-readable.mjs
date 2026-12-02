// Browser check for item 243: the recall line says its whole question, at 1440 and on a phone.
//
// When a settled thought comes back (#149) the one quiet line at the board's edge was cut to one
// line with an ellipsis: at 1440 "Recall “…” (checked yesterday): ca…", on a phone only
// "Recall “Charge per seat, with …". The person never saw what was asked or when they last checked.
//
// Starts its own dev server with a throwaway board store. At 1440 x 900, 1024 x 768 and on a 390 x 664 phone,
// with a settled thought of the person's due for recall (the longest the line quotes, 60
// characters), it checks that the line's whole sentence shows (nothing cut off or scrolled out of
// the line), that the line, its text and both buttons are inside the window, and that it is clear
// of the tool strip, the zoom bar and the undo buttons.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-recall-readable.mjs <screenshot dir>
//
// No model is needed. Exits non-zero if any check fails.
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(`${process.cwd()}/`)('playwright');

const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-recall-readable.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.RECALL_READABLE_PORT ?? 5247), ORIGIN = `http://localhost:${PORT}`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const boards = mkdtempSync(join(tmpdir(), 'recall-readable-boards-'));
const server = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(PORT), '--strictPort'], {
  cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: boards }, stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('dev server did not start')), 30000);
  server.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(timer); resolve(); } });
  server.on('exit', (code) => reject(new Error(`dev server exited ${code}`)));
});

// 68 characters: the line quotes the first 60 and an ellipsis, the longest it ever quotes.
const thought = 'We should charge per seat, with a floor of five seats for small teams';
const browser = await chromium.launch();
try {
  for (const [name, options] of [
    ['1440', { viewport: { width: 1440, height: 900 } }],
    ['1024', { viewport: { width: 1024, height: 768 } }],
    ['phone', { viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
  ]) {
    const ctx = await browser.newContext(options);
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
    await p.goto(`${ORIGIN}/canvas/`);
    await p.waitForFunction(() => window.paired?.read().objects.length >= 1, null, { timeout: 30000 });
    await p.waitForTimeout(1200);
    // A settled thought of the person's, checked yesterday and due now (as Check me leaves it).
    await p.evaluate((text) => {
      const ed = window.__pairedEditor;
      ed.deleteShapes([...ed.getCurrentPageShapeIds()]);
      ed.setCamera({ x: 0, y: 0, z: 1 });
      ed.createShape({
        type: 'card', x: 100, y: 120,
        props: { w: 260, tone: 'human', richText: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] } },
        meta: { settled: true, recall: { step: 0, due: Date.now() - 1000 } },
      });
      ed.selectNone();
    }, thought);
    await p.waitForTimeout(600);
    const m = await p.evaluate(() => {
      const line = document.querySelector('.recall-line');
      if (!line) return null;
      const text = line.querySelector('.recall-text');
      const box = (el) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
      // Where the sentence's last character is drawn: inside the line when nothing is cut off.
      const range = document.createRange();
      const node = [...text.childNodes].reverse().find((n) => n.nodeType === 3) ?? text.firstChild;
      range.setStart(node, Math.max(0, node.textContent.length - 1));
      range.setEnd(node, node.textContent.length);
      const lastRects = [...range.getClientRects()];
      const last = lastRects.length ? lastRects[lastRects.length - 1] : null;
      const cs = getComputedStyle(text);
      const chrome = [];
      for (const el of document.querySelectorAll('.tool-strip, .zoom-controls, .bottom-left, .topbar')) {
        const r = el.getBoundingClientRect();
        if (r.width && r.height) chrome.push({ name: String(el.className).split(' ')[0], ...box(el) });
      }
      return {
        words: text.textContent,
        line: box(line), text: box(text),
        buttons: [...line.querySelectorAll('button')].map((b) => ({ name: b.textContent.trim(), ...box(b) })),
        last: last && { l: last.left, t: last.top, r: last.right, b: last.bottom },
        overflow: { x: text.scrollWidth - text.clientWidth, y: text.scrollHeight - text.clientHeight },
        ellipsis: cs.textOverflow === 'ellipsis' && cs.whiteSpace === 'nowrap',
        chrome, win: { w: innerWidth, h: innerHeight },
      };
    });
    await p.screenshot({ path: `${out}/recall-line-${name}.png` });
    check(`${name}: the recall line is shown`, Boolean(m), m?.words ?? 'no line');
    if (!m) { await ctx.close(); continue; }
    const inside = (a, b, slack = 0.5) => a.l >= b.l - slack && a.t >= b.t - slack && a.r <= b.r + slack && a.b <= b.b + slack;
    const win = { l: 0, t: 0, r: m.win.w, b: m.win.h };
    const r = (b) => [b.l, b.t, b.r, b.b].map(Math.round);
    check(`${name}: it quotes the thought and asks the question`, m.words.includes('We should charge per seat') && m.words.endsWith('can you still say why?'), m.words);
    check(`${name}: the whole sentence shows, nothing cut off`, !m.ellipsis && m.overflow.x <= 1 && m.overflow.y <= 1 && Boolean(m.last) && inside(m.last, m.text) && inside(m.last, m.line),
      JSON.stringify({ ellipsis: m.ellipsis, overflow: m.overflow, last: m.last && r(m.last), text: r(m.text) }));
    check(`${name}: the line and both buttons are inside the window`, inside(m.line, win) && m.buttons.length === 2 && m.buttons.every((b) => inside(b, win) && inside(b, m.line)),
      JSON.stringify({ line: r(m.line), buttons: m.buttons.map((b) => [b.name, ...r(b)]) }));
    const hits = m.chrome.filter((c) => c.l < m.line.r && c.r > m.line.l && c.t < m.line.b && c.b > m.line.t).map((c) => c.name);
    check(`${name}: it is clear of the tool strip, zoom bar, undo buttons and top bar`, hits.length === 0, hits.join(', ') || 'clear');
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
