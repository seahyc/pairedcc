// Browser check for item 181: a short abstract claim written in Chinese or Japanese gets "give me
// a concrete example" in its language (principles row 5, concrete before abstract; row 7). On a
// fresh profile at 1440 x 900 the person writes "简单性最重要" and "信頼と透明性", selects each and
// pauses: the first suggestion asks for a concrete example in that language, shown whole. A
// concrete Chinese thought gets no such cue. No page errors.
// Starts its own dev server (port 5245) unless PAIRED_URL is set:
//   node --import tsx tools/verify-abstract-cjk.ts [screenshot dir]
import { mkdirSync } from "node:fs";
import { launch, openCanvas, startServer } from "../eval/lib";

const out = process.argv[2] ?? ".";
mkdirSync(out, { recursive: true });
const server = process.env.PAIRED_URL ? undefined : await startServer(5245, true);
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

  const zh = await suggestedFor("简单性最重要", origin.x, origin.y);
  await page.screenshot({ path: `${out}/abstract-zh.png` });
  check("a short Chinese abstract claim asks for a concrete example in Chinese", zh.texts[0] === "给我一个具体的例子" && zh.texts[1] === "缺了什么？" && zh.whole, zh);
  const ja = await suggestedFor("信頼と透明性", origin.x + 560, origin.y);
  await page.screenshot({ path: `${out}/abstract-ja.png` });
  check("a short Japanese abstract claim asks for a concrete example in Japanese", ja.texts[0] === "具体例をください" && ja.texts[1] === "何が足りない？" && ja.whole, ja);
  const concrete = await suggestedFor("周一发布演示", origin.x, origin.y + 320);
  check("a concrete Chinese thought gets the usual next steps", concrete.texts[0] === "缺了什么？" && concrete.texts[1] === "给我几个替代方案", concrete.texts);
  check("no page errors", errors.length === 0, errors);
} finally {
  await browser.close();
  server?.stop();
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
