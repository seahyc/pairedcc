// Browser check for item 229: a card that grows while the person writes in it never slides under
// the card below. The person writes two cards, one under the other, then goes back to the first
// and adds two sentences. At 1440 x 900 and on a phone (390 x 844), the first card must grow,
// the second must be pushed down by exactly that growth (same gap, same x), the two must not
// overlap, every line of the first card must be what the eye meets there (not the second card),
// a card beside it must not move, and the undo that takes back the words must put both back.
// Starts its own dev server per size, each with an empty board store (ports 5283, 5284), unless
// PAIRED_URL is set:
//   node --import tsx tools/verify-grow-push.ts [screenshot dir]
import { launch, ready, startServer } from "../eval/lib";

const out = process.argv[2] ?? ".";
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
const browser = await launch();
type B = { x: number; y: number; w: number; h: number };
const overlap = (a: B, b: B) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const more = " and then a lot more words that keep going so the card has to grow taller than it was, line after line after line, more and more.";

for (const size of [{ name: "1440", width: 1440, height: 900, touch: false, port: 5283 }, { name: "phone", width: 390, height: 844, touch: true, port: 5284 }]) {
  const server = process.env.PAIRED_URL ? undefined : await startServer(size.port, true);
  const base = process.env.PAIRED_URL ?? server!.base;
  const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, isMobile: size.touch, hasTouch: size.touch, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e: Error) => errors.push(e.message));
  await page.goto(`${base}/canvas/`);
  await ready(page);
  await page.waitForTimeout(800);
  // The person's cards (not the first board's hints), top to bottom.
  const known = new Set<string>((await page.evaluate(`window.__pairedEditor.getCurrentPageShapes().map((s) => s.id)`)) as string[]);
  const cards = async () => (await page.evaluate(`(() => { const e = window.__pairedEditor; const known = new Set(${JSON.stringify([...known])}); return e.getCurrentPageShapes()
    .filter((s) => s.type === "card" && s.props.tone === "human" && !known.has(s.id))
    .map((s) => ({ id: s.id, ...JSON.parse(JSON.stringify(e.getShapePageBounds(s))) })).sort((a, b) => a.y - b.y); })()`)) as Array<B & { id: string }>;
  // Write a card where the person clicks: N, then click, then type.
  const write = async (x: number, y: number, text: string) => {
    await page.keyboard.press("n");
    await page.mouse.click(x, y);
    await page.waitForTimeout(300);
    await page.keyboard.type(text);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  };
  // On the phone, below the first board's hint card (where a card lands on it is item 212's).
  const cx = size.width / 2 + (size.touch ? 0 : 150), top = size.height - (size.touch ? 280 : 340);
  await write(cx, top, "First thought");
  await write(cx, top + 120, "Second thought");
  if (!size.touch) await write(cx + 360, top + 60, "Beside");
  const start = await cards();
  const beside = start.find((c) => c.x > start[0].x + 200);
  const [first, second] = start.filter((c) => c !== beside);
  check(`${size.name}: two cards, one under the other, clear of each other`, Boolean(first && second) && !overlap(first, second) && second.y > first.y, start);
  // Back to the first card: the person opens it and adds two sentences at the end.
  const at = await page.evaluate(`(() => { const r = document.querySelector('[data-shape-id="${first.id}"]').getBoundingClientRect(); return { x: r.left + 40, y: r.top + r.height / 2 }; })()`) as { x: number; y: number };
  await page.mouse.click(size.width - 30, 120);
  await page.waitForTimeout(200);
  await page.mouse.dblclick(at.x, at.y);
  await page.waitForTimeout(300);
  check(`${size.name}: a double-click opens the first card for writing`, (await page.evaluate(`window.__pairedEditor.getEditingShapeId()`)) === first.id);
  // A double-click selects a word; go to the end of the card's words and add to them.
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("End");
  await page.waitForTimeout(200); // the editor takes up the moved caret a moment later
  await page.keyboard.type(more);
  await page.waitForTimeout(400);
  const typing = await cards();
  const f1 = typing.find((c) => c.id === first.id)!, s1 = typing.find((c) => c.id === second.id)!;
  check(`${size.name}: while typing, the card under it is never covered`, !overlap(f1, s1), { first: f1, second: s1 });
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.mouse.click(size.width - 30, 120);
  await page.waitForTimeout(500);
  const after = await cards();
  const f2 = after.find((c) => c.id === first.id)!, s2 = after.find((c) => c.id === second.id)!;
  const grow = f2.h - first.h;
  const words = await page.evaluate(`window.__pairedEditor.getShape("${first.id}").props.richText.content.map((p) => (p.content ?? []).map((t) => t.text).join("")).join(" ")`) as string;
  check(`${size.name}: the person's words were added to the card, not put in place of it`, words.startsWith("First thought") && words.endsWith("more and more."), words);
  check(`${size.name}: the first card grew`, grow > 40, { before: first.h, after: f2.h });
  check(`${size.name}: the two cards do not overlap`, !overlap(f2, s2), { first: f2, second: s2 });
  check(`${size.name}: the second card moved down by the growth, keeping its gap and its x`,
    Math.abs(s2.y - second.y - grow) < 1 && s2.x === second.x, { moved: s2.y - second.y, grow, gapBefore: second.y - (first.y + first.h), gapAfter: s2.y - (f2.y + f2.h) });
  if (beside) {
    const b2 = after.find((c) => c.id === beside.id)!;
    check(`${size.name}: the card beside it did not move`, b2.x === beside.x && b2.y === beside.y, { before: beside, after: b2 });
  }
  // What the eye meets on each of the first card's lines is that card, not the one under it.
  const seen = await page.evaluate(`(() => {
    const el = document.querySelector('[data-shape-id="${first.id}"]');
    if (!el) return { lines: 0, hidden: [] };
    const range = document.createRange(); range.selectNodeContents(el.querySelector(".tl-rich-text, .tiptap") ?? el);
    const rects = [...range.getClientRects()].filter((r) => r.width > 4 && r.height > 4 && r.bottom <= innerHeight && r.top >= 0);
    const tops = [...new Set(rects.map((r) => Math.round(r.top)))];
    const hidden = tops.filter((top) => {
      const r = rects.find((x) => Math.round(x.top) === top);
      const hit = document.elementFromPoint(r.left + 6, r.top + r.height / 2);
      return !(hit && hit.closest('[data-shape-id="${first.id}"]'));
    });
    return { lines: tops.length, hidden };
  })()`) as { lines: number; hidden: number[] };
  check(`${size.name}: every line of the first card is seen, none hidden under the second card`, seen.lines >= 4 && seen.hidden.length === 0, seen);
  await page.screenshot({ path: `${out}/grow-push-${size.name}.png` });
  // The undo that takes back the words takes back the push with them (the first ⌘Z after
  // writing ends the edit; tldraw's own history, unchanged here).
  let undone = await cards(), presses = 0;
  while (presses < 4 && (undone.find((c) => c.id === first.id)?.h ?? 0) > first.h + 1) {
    await page.keyboard.press("ControlOrMeta+z");
    await page.waitForTimeout(300);
    presses++;
    undone = await cards();
  }
  const f3 = undone.find((c) => c.id === first.id), s3 = undone.find((c) => c.id === second.id);
  check(`${size.name}: the undo that takes back the words puts the second card back too (${presses} presses)`, Boolean(f3 && s3) && Math.abs(f3!.h - first.h) < 1 && Math.abs(s3!.y - second.y) < 1, { first: f3, second: s3 });
  // Writing in the same card again after that undo is a new edit, measured from where the cards
  // stand now: the second card is pushed down by the new growth, never pulled up by the last one.
  const at2 = await page.evaluate(`(() => { const r = document.querySelector('[data-shape-id="${first.id}"]').getBoundingClientRect(); return { x: r.left + 40, y: r.top + r.height / 2 }; })()`) as { x: number; y: number };
  await page.mouse.click(size.width - 30, 120);
  await page.waitForTimeout(200);
  await page.mouse.dblclick(at2.x, at2.y);
  await page.waitForTimeout(300);
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("End");
  await page.waitForTimeout(200);
  await page.keyboard.type(more);
  await page.waitForTimeout(400);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  const again = await cards();
  const f4 = again.find((c) => c.id === first.id), s4 = again.find((c) => c.id === second.id);
  check(`${size.name}: writing in it again after the undo pushes the second card down by the new growth`,
    Boolean(f4 && s4) && !overlap(f4!, s4!) && Math.abs(s4!.y - second.y - (f4!.h - first.h)) < 1, { first: f4, second: s4, secondBefore: second.y });
  check(`${size.name}: no page errors`, errors.length === 0, errors);
  await ctx.close();
  server?.stop();
}
await browser.close();
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
