// Browser check for item 158: suggestions are written in the thought's language (principles
// row 7, recognising beats recalling). On a fresh profile at 1440 x 900 the person writes a
// Spanish thought with a reason in it, selects it and pauses: the two faint suggestions under it
// are in Spanish (the strongest objection, then what is missing). A German proposal gets German
// suggestions and a Japanese one Japanese, shown whole (not cut short). An English thought still
// gets English ones. Clicking the Spanish suggestion writes exactly that question as the
// person's card, sent as an ask. No page errors.
// Starts its own dev server (port 5241) unless PAIRED_URL is set:
//   node --import tsx tools/verify-suggest-languages.ts [screenshot dir]
import { mkdirSync } from "node:fs";
import { launch, openCanvas, startServer } from "../eval/lib";

const out = process.argv[2] ?? ".";
mkdirSync(out, { recursive: true });
const server = process.env.PAIRED_URL ? undefined : await startServer(5241, true);
const base = process.env.PAIRED_URL ?? server!.base;
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
const browser = await launch();
try {
  const { page, errors } = await openCanvas(browser, base);
  await page.waitForFunction(() => (window as any).paired?.read().objects.length >= 3, null, { timeout: 30000 });
  await page.waitForTimeout(1500);

  /** Write a thought as the person does (N, type, Escape), move it to a clear spot, select it and pause. */
  const suggestedFor = async (text: string, x: number, y: number) => {
    await page.evaluate(() => (window as any).paired.select([]));
    await page.keyboard.press("n");
    await page.waitForTimeout(300);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(500);
    await page.keyboard.insertText(text);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    const id: string = await page.evaluate(() => (window as any).__pairedEditor.getOnlySelectedShapeId());
    await page.evaluate(([id, x, y]: [string, number, number]) => {
      const ed = (window as any).__pairedEditor;
      ed.updateShape({ id, type: "card", x, y });
      ed.selectNone();
    }, [id, x, y]);
    await page.waitForTimeout(200);
    await page.evaluate((id: string) => { (window as any).paired.select([id]); (window as any).__pairedEditor.focus(); }, id);
    await page.waitForTimeout(1900);
    const shown: { text: string; whole: boolean }[] = await page.evaluate(() =>
      [...document.querySelectorAll(".suggestions button")].map((b) => ({ text: b.textContent ?? "", whole: (b as HTMLElement).scrollWidth <= (b as HTMLElement).clientWidth + 1 })),
    );
    return { id, texts: shown.map((s) => s.text), whole: shown.every((s) => s.whole) };
  };

  const origin: { x: number; y: number } = await page.evaluate(() => {
    const ed = (window as any).__pairedEditor, all = ed.getCurrentPageShapes().map((s: any) => ed.getShapePageBounds(s));
    return { x: Math.min(...all.map((b: any) => b.x)), y: Math.max(...all.map((b: any) => b.maxY)) + 120 };
  });
  await page.evaluate((o: { x: number; y: number }) => void (window as any).__pairedEditor.centerOnPoint({ x: o.x + 500, y: o.y + 250 }, { animation: { duration: 0 } }), origin);

  const spanish = await suggestedFor("Deberíamos lanzar en marzo porque empieza la temporada", origin.x, origin.y);
  await page.screenshot({ path: `${out}/spanish.png` });
  check("a Spanish thought's suggestions are in Spanish", spanish.texts[0] === "¿Cuál es la objeción más fuerte?" && spanish.texts[1] === "¿Qué falta?", spanish.texts);
  const english = await suggestedFor("We should launch in March because the season starts", origin.x + 560, origin.y);
  await page.screenshot({ path: `${out}/english.png` });
  check("an English thought's suggestions are still in English", english.texts[0] === "What's the strongest objection?" && english.texts[1] === "What's missing?", english.texts);
  const german = await suggestedFor("Wir sollten den kostenlosen Plan streichen", origin.x, origin.y + 320);
  check("a German proposal's suggestions are in German", german.texts[0] === "Was würde das widerlegen?" && german.texts[1] === "Was fehlt?", german.texts);
  const japanese = await suggestedFor("無料プランはやめるべきだ", origin.x + 560, origin.y + 320);
  await page.screenshot({ path: `${out}/japanese.png` });
  check("a Japanese proposal's suggestions are in Japanese, shown whole", japanese.texts[0] === "どうなればこれは間違いになる？" && japanese.texts[1] === "何が足りない？" && japanese.whole, japanese);

  // Clicking the Spanish suggestion writes exactly that question as the person's own card.
  await page.evaluate(() => (window as any).paired.select([]));
  await page.waitForTimeout(200);
  await page.evaluate((id: string) => { (window as any).paired.select([id]); (window as any).__pairedEditor.focus(); }, spanish.id);
  await page.waitForTimeout(1900);
  const first = page.locator(".suggestions button").first();
  const label = await first.textContent().catch(() => null);
  if (label) await first.click();
  await page.waitForTimeout(600);
  const made = await page.evaluate((cardId: string) => {
    const ed = (window as any).__pairedEditor, shape = ed.getCurrentPageShapes().find((s: any) => s.meta.ask && (s.meta.targetIds ?? []).includes(cardId));
    const text = shape ? shape.props.richText.content.map((b: any) => (b.content ?? []).map((t: any) => t.text).join("")).join("\n") : "";
    return shape ? { text, author: shape.meta.author, state: shape.meta.ask.state } : null;
  }, spanish.id);
  check("clicking it writes that Spanish question as the person's card, sent as an ask", made?.text === "¿Cuál es la objeción más fuerte?" && made.author === "Human" && made.state === "waiting", made);
  await page.screenshot({ path: `${out}/spanish-chosen.png` });
  check("no page errors", errors.length === 0, errors);
} finally {
  await browser.close();
  server?.stop();
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
