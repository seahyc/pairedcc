// Browser check (item 195): the first board's hints speak the device it is opened on.
//
// Starts its own dev server of this checkout with an empty board store. A desktop browser lays out
// the first board and saves it to the store; then an Android phone opens the same board. On the
// phone both hint cards must read in a phone's words (tap, no key names) while the stored text
// stays the desktop's (so devices never fight over it). The phone then edits the ask hint, and the
// desktop, reloaded, shows the person's words as written while its untouched write hint keeps the
// desktop's words. Starting to edit a hint on the phone starts from the phone's words.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-hint-device.mjs <screenshot dir>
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
if (!out) throw new Error('Usage: node verify-hint-device.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const port = 5221;
const boards = mkdtempSync(join(tmpdir(), 'hint-boards-'));
const child = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(port), '--strictPort'], {
  cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: boards }, stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('dev server did not start')), 30000);
  child.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(timer); resolve(); } });
  child.on('exit', (code) => reject(new Error(`dev server exited ${code}`)));
});
const base = `http://localhost:${port}`;
const keyNames = /[⌘⇧⌫]|Ctrl\+?\s?↵|press N|\([PXC]\)/;
const flat = (t) => (t ?? '').replace(/\s+/g, ' ').trim();
const textOf = (rt) => flat((rt?.content ?? []).map((p) => (p.content ?? []).map((n) => n.text ?? '').join('')).join(' '));
// The hint cards as the server store holds them, polled from Node (an async predicate in
// waitForFunction returns at once).
const stored = async () => {
  const r = await fetch(`${base}/api/canvas/boards/main`).catch(() => null);
  if (!r?.ok) return null;
  const store = (await r.json()).board?.snapshot?.store ?? {};
  const hints = {};
  for (const rec of Object.values(store)) if (rec.meta?.seed && /^How to (write|ask)$/.test(rec.meta?.name ?? '')) hints[rec.meta.name] = textOf(rec.props?.richText);
  return hints;
};
const until = async (fn, ms = 20000) => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v || Date.now() > end) return v;
    await sleep(300);
  }
};
// What the person sees on each hint card: the drawn text, not the stored one.
const shown = (p) => p.evaluate(() => {
  const ed = window.__pairedEditor, out = {};
  for (const s of ed.getCurrentPageShapes()) {
    if (!s.meta?.seed || !/^How to (write|ask)$/.test(s.meta.name ?? '')) continue;
    const el = document.querySelector(`[data-shape-id="${s.id}"] .tl-rich-text`);
    out[s.meta.name] = { id: s.id, text: (el?.textContent ?? '').replace(/\s+/g, ' ').trim() };
  }
  return out;
});
const open = async (browser, options) => {
  const ctx = await browser.newContext(options);
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
  await p.goto(`${base}/canvas/`);
  await p.waitForFunction(() => window.paired?.read().objects.length >= 3, null, { timeout: 30000 });
  await p.waitForTimeout(1200);
  return { ctx, p, errs };
};

const phone = {
  viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36',
};
const desktop = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
const browser = await chromium.launch();
try {
  // 1. A desktop lays out the first board and saves it.
  const D = await open(browser, desktop);
  const made = await until(async () => { const h = await stored(); return h?.['How to ask'] && h['How to write'] ? h : null; });
  check('desktop: the first board is saved with the desktop hints', Boolean(made) && /press Ctrl\+↵/.test(made['How to ask']) && /Double-click/.test(made['How to write']), JSON.stringify(made));
  const onDesktop = await shown(D.p);
  check('desktop: it shows its own words', /press Ctrl\+↵/.test(onDesktop['How to ask']?.text ?? '') && /Double-click/.test(onDesktop['How to write']?.text ?? ''));
  await D.p.screenshot({ path: `${out}/desktop-1-first-board.png` });
  await D.ctx.close();

  // 2. The same board opened on a phone.
  const P = await open(browser, phone);
  const onPhone = await shown(P.p);
  const ask = onPhone['How to ask']?.text ?? '', write = onPhone['How to write']?.text ?? '';
  check('phone: both hints are on the board it opened', Boolean(onPhone['How to ask'] && onPhone['How to write']), JSON.stringify(Object.keys(onPhone)));
  check('phone: the ask hint says tap ✦ Ask and names no key', /tap ✦ Ask/.test(ask) && !keyNames.test(ask), ask.slice(0, 140));
  check('phone: the write hint says double-tap and names no key', /Double-tap/.test(write) && !keyNames.test(write), write);
  await P.p.screenshot({ path: `${out}/phone-1-opened.png` });
  const stillRead = await P.p.evaluate((id) => window.paired.read().objects.find((o) => o.id === id)?.text ?? '', onPhone['How to ask']?.id);
  check('phone: the stored hint is unchanged (an agent reads what was saved)', /press Ctrl\+↵/.test(stillRead), flat(stillRead).slice(0, 100));
  await sleep(2500);
  const after = await stored();
  check('store: opening on the phone did not rewrite the hints', after?.['How to ask'] === made?.['How to ask'] && after?.['How to write'] === made?.['How to write']);

  // 3. Starting to edit the write hint on the phone puts the phone's words in the editor, not
  // the desktop's (RichTextLabel edits the text it is given); undo keeps them.
  await P.p.evaluate((id) => { const ed = window.__pairedEditor; ed.select(id); ed.setEditingShape(id); }, onPhone['How to write']?.id);
  await P.p.waitForTimeout(400);
  const inEditor = await P.p.evaluate((id) => (document.querySelector(`[data-shape-id="${id}"] [contenteditable="true"]`)?.textContent ?? '').replace(/\s+/g, ' ').trim(), onPhone['How to write']?.id);
  check('phone: editing the write hint starts from the phone\'s words', /Double-tap/.test(inEditor) && !keyNames.test(inEditor), inEditor);
  await P.p.screenshot({ path: `${out}/phone-2-editing.png` });
  await P.p.evaluate(() => { const ed = window.__pairedEditor; ed.complete(); ed.setCurrentTool('select'); ed.selectNone(); });
  await P.p.waitForTimeout(300);
  check('phone: undo does not bring the desktop\'s words back into the hint', await P.p.evaluate((id) => { window.__pairedEditor.undo(); const el = document.querySelector(`[data-shape-id="${id}"] .tl-rich-text`); return /Double-tap/.test(el?.textContent ?? ''); }, onPhone['How to write']?.id));

  // 4. The person edits the ask hint on the phone: from then on it is theirs, shown as written.
  const mine = 'Ask me with a question mark; Ctrl+↵ on the laptop.';
  await P.p.evaluate(({ id, text }) => {
    window.__pairedEditor.updateShape({ id, type: 'card', props: { richText: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] } } });
  }, { id: onPhone['How to ask']?.id, text: mine });
  const saved = await until(async () => ((await stored())?.['How to ask'] === mine ? true : null));
  check('phone: the edited hint is saved', Boolean(saved));
  check('phone: the edited hint is shown as written', (await shown(P.p))['How to ask']?.text === mine);
  check('phone: no page errors', P.errs.length === 0, P.errs.join(' | '));
  await P.ctx.close();

  // 5. Back on the desktop: the person's words as written, the untouched hint in desktop words.
  const D2 = await open(browser, desktop);
  const back = await shown(D2.p);
  check('desktop: the hint the person edited shows their words', back['How to ask']?.text === mine, back['How to ask']?.text);
  check('desktop: the untouched hint is in desktop words', /Double-click anywhere, or press N/.test(back['How to write']?.text ?? ''), back['How to write']?.text);
  check('desktop: no page errors', D.errs.length === 0 && D2.errs.length === 0, [...D.errs, ...D2.errs].join(' | '));
  await D2.ctx.close();
} finally {
  await browser.close();
  child.kill();
  rmSync(boards, { recursive: true, force: true });
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks pass`);
process.exit(failed ? 1 : 0);
