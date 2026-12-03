// Browser check (item 296): Ask with nothing selected starts the question as a card.
//
// Starts its own dev server of this checkout with an empty board store, at 1024 x 768 and on a
// 390 x 664 phone. On a fresh first board the person presses the tool strip's Ask (and, at 1024,
// ⌘↵) with nothing selected. It must start an empty pink card being written, in the window, with
// the hint under it saying how it is asked, and no "Select what you mean first" dead end; the
// question typed next lands in that card and finishing it leaves an ask waiting, with or without
// a question mark, since the person pressed Ask; left empty, the card goes away. Ask with one of
// the person's cards selected still sends that card.
//
//   cd <a directory where playwright is installed> && node <repo>/packages/canvas/tools/verify-ask-nothing.mjs <screenshot dir>
//
// Exits non-zero if any check fails.
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium, devices } = createRequire(`${process.cwd()}/`)('playwright');

const out = process.argv[2];
if (!out) throw new Error('Usage: node verify-ask-nothing.mjs <screenshot dir>');
mkdirSync(out, { recursive: true });
const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const browser = await chromium.launch();
const run = async ({ label, context, port, keyboardAsk }) => {
  const child = spawn(process.execPath, [join(pkg, 'node_modules/vite/bin/vite.js'), '--port', String(port), '--strictPort'], {
    cwd: pkg, env: { ...process.env, PAIRED_BOARDS_DIR: mkdtempSync(join(tmpdir(), 'ask-nothing-boards-')) }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('dev server did not start')), 30000);
      child.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(timer); resolve(); } });
      child.on('exit', (code) => reject(new Error(`dev server exited ${code}`)));
    });
    const base = `http://localhost:${port}`;
    let n = 0;
    const command = async (op, input) => {
      const sessions = await (await fetch(`${base}/api/canvas/sessions`)).json();
      const list = sessions.sessions ?? sessions;
      const sessionId = list[list.length - 1]?.id ?? list[list.length - 1]?.sessionId;
      const res = await fetch(`${base}/api/canvas/command`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId: `ask-nothing-${Date.now()}-${++n}`, sessionId, actor: 'Verifier', command: { op, input } }),
      });
      const body = await res.json();
      if (!body.ok) throw new Error(`${op}: ${JSON.stringify(body)}`);
      return body.result;
    };
    const ctx = await browser.newContext(context);
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
    const state = () => p.evaluate(() => {
      const ed = window.__pairedEditor;
      const editing = ed.getEditingShapeId();
      const shape = editing && ed.getShape(editing);
      const box = editing && ed.getShapePageBounds(editing);
      const screen = box && { ...ed.pageToViewport({ x: box.x, y: box.y }), w: box.w * ed.getZoomLevel(), h: box.h * ed.getZoomLevel() };
      const view = ed.getViewportScreenBounds();
      return {
        editing,
        type: shape?.type ?? null,
        tone: shape?.props?.tone ?? null,
        text: editing ? window.paired.read().objects.find((o) => o.id === editing)?.text ?? '' : null,
        inView: Boolean(screen) && screen.x >= 0 && screen.y >= 0 && screen.x + screen.w <= view.w + 1 && screen.y + screen.h <= view.h + 1,
        count: ed.getCurrentPageShapes().length,
        toast: document.querySelector('.toast')?.textContent ?? '',
        hint: document.querySelector('.selection-bar.hint')?.textContent ?? '',
      };
    });
    const askButton = p.locator('.tool-button.ask').first();
    const press = async () => {
      if (context.hasTouch) await askButton.tap();
      else await askButton.click();
    };

    await p.goto(`${base}/canvas/`);
    await p.waitForFunction(() => window.paired?.read().objects.length >= 3, null, { timeout: 30000 });
    await p.waitForTimeout(1500);
    await p.evaluate(() => void window.__pairedEditor.selectNone());
    const start = await state();

    // 1. The tool strip's Ask, with nothing selected.
    await press();
    await p.waitForTimeout(600);
    const opened = await state();
    await p.screenshot({ path: `${out}/${label}-1-ask-nothing.png` });
    check(`${label}: Ask with nothing selected starts an empty pink card being written`,
      opened.type === 'card' && opened.tone === 'human' && opened.text === '' && opened.count === start.count + 1, JSON.stringify(opened));
    check(`${label}: no "Select what you mean first" dead end`, !/Select what you mean/.test(opened.toast), opened.toast);
    check(`${label}: the card is in the window`, opened.inView);
    check(`${label}: the hint under it says how it is asked`, /Goes to your agent when you finish|asked when you finish/.test(opened.hint), opened.hint);
    if (context.hasTouch) check(`${label}: on a touch screen the hint names no key`, !/Esc|⌘|Ctrl|click/.test(opened.hint), opened.hint);

    // 2. The question typed next lands in that card; finishing it asks.
    const question = `Which of these three should we try first (${label})?`;
    await p.keyboard.type(question, { delay: 5 });
    await p.waitForTimeout(400);
    const typed = await state();
    check(`${label}: what is typed next lands in that card`, typed.editing === opened.editing && typed.text === question, JSON.stringify(typed.text));
    await p.screenshot({ path: `${out}/${label}-2-typed.png` });
    await p.keyboard.press('Escape');
    await p.waitForTimeout(1500);
    const asks = (await command('asks', {})).asks;
    check(`${label}: finishing it leaves an ask waiting with the question`, asks.some((a) => a.question === question), JSON.stringify(asks.map((a) => [a.question, a.status])));
    await p.screenshot({ path: `${out}/${label}-3-asked.png` });

    // 3. ⌘↵ with nothing selected does the same.
    if (keyboardAsk) {
      await p.evaluate(() => void window.__pairedEditor.selectNone());
      await p.mouse.click(5, Math.round(context.viewport.height / 2));
      await p.evaluate(() => { window.__pairedEditor.selectNone(); window.__pairedEditor.focus(); });
      const before = await state();
      await p.keyboard.press('ControlOrMeta+Enter');
      await p.waitForTimeout(600);
      const viaKey = await state();
      check(`${label}: ⌘↵ with nothing selected starts a card too`, viaKey.type === 'card' && viaKey.text === '' && viaKey.count === before.count + 1, JSON.stringify(viaKey));
      await p.keyboard.press('Escape');
      await p.waitForTimeout(400);
      await p.keyboard.press('ControlOrMeta+z');
      await p.waitForTimeout(400);
    }

    // 4. Pressed Ask, so it is asked even without "?"; left empty, it goes away.
    await p.evaluate(() => void window.__pairedEditor.selectNone());
    const plain = `Weekly bread subscription for the ${label} shop`;
    await press();
    await p.waitForTimeout(600);
    await p.keyboard.type(plain, { delay: 5 });
    await p.keyboard.press('Escape');
    await p.waitForTimeout(1500);
    const asks3 = (await command('asks', {})).asks;
    check(`${label}: a card started by Ask is asked when finished, even without "?"`, asks3.some((a) => a.question === plain), JSON.stringify(asks3.map((a) => a.question)));
    await p.evaluate(() => void window.__pairedEditor.selectNone());
    const beforeEmpty = await state();
    await press();
    await p.waitForTimeout(600);
    await p.keyboard.press('Escape');
    await p.waitForTimeout(800);
    const afterEmpty = await state();
    check(`${label}: Ask then Esc with nothing written leaves nothing behind`, afterEmpty.count === beforeEmpty.count, `${beforeEmpty.count} → ${afterEmpty.count}`);

    // 5. With one of the person's cards selected, Ask still sends that card.
    const note = `Is a weekly delivery worth it (${label})`;
    const id = await p.evaluate((text) => window.paired.create({ kind: 'note', x: 40, y: 140, width: 260, text }), note).then((r) => (typeof r === 'string' ? r : r.id));
    await p.evaluate((nid) => window.paired.select([nid]), id);
    await p.waitForTimeout(300);
    await press();
    await p.waitForTimeout(1200);
    const afterSel = await state();
    const asks2 = (await command('asks', {})).asks;
    check(`${label}: Ask with a card selected still sends that card, and starts no new one`,
      asks2.some((a) => a.question === note) && !afterSel.editing,
      JSON.stringify({ asks: asks2.map((a) => a.question), editing: afterSel.editing }));
    check(`${label}: no page errors`, errs.length === 0, errs.join(' | '));
    await ctx.close();
  } finally {
    child.kill();
  }
};

await run({ label: '1024', context: { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2 }, port: 5291, keyboardAsk: true });
const { defaultBrowserType, ...phone } = devices['iPhone 12'];
await run({ label: 'phone', context: { ...phone, viewport: { width: 390, height: 664 } }, port: 5292, keyboardAsk: false });
await browser.close();
const passed = results.filter((r) => r.ok).length;
console.log(`${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
