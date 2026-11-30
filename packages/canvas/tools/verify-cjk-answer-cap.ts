// Browser check for item 188: an answer in Chinese is held to the same length as one in English
// (principles row 9; Solveit, short replies). On a fresh profile the person writes a Chinese
// question on a card; an agent over MCP answers it with a 560-character Chinese text. The answer
// card holds at most 180 Chinese characters and ends with "…"; an English answer of 120 words is
// still cut at 90. No page errors.
// Starts its own dev server (port 5253) unless PAIRED_URL is set:
//   node --import tsx tools/verify-cjk-answer-cap.ts [screenshot dir]
import { mkdirSync } from "node:fs";
import { launch, mcpAgent, openCanvas, startServer } from "../eval/lib";

const out = process.argv[2] ?? ".";
mkdirSync(out, { recursive: true });
const server = process.env.PAIRED_URL ? undefined : await startServer(5253, true);
const base = process.env.PAIRED_URL ?? server!.base;
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
const browser = await launch();
try {
  const { page, session, errors } = await openCanvas(browser, base);
  const agent = await mcpAgent(base, session, "Verifier");
  await page.waitForTimeout(1200);

  const ask = async (text: string, x: number) => {
    await page.evaluate(() => (window as any).paired.select([]));
    await page.keyboard.press("n");
    await page.waitForTimeout(300);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(400);
    await page.keyboard.insertText(text);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(800);
    const id: string = await page.evaluate(() => (window as any).__pairedEditor.getOnlySelectedShapeId());
    await page.evaluate(([id, x]: [string, number]) => void (window as any).__pairedEditor.updateShape({ id, type: "card", x, y: 1400 }), [id, x] as [string, number]);
    const asks: any = await agent.call("canvas_asks", {});
    return (asks.asks ?? asks.items ?? []).find((a: any) => a.text === text || a.question === text)?.id ?? id;
  };
  const answerText = (r: any) => {
    const ids: string[] = (r.answers ?? []).map((a: any) => a.id ?? a);
    return page.evaluate((ids: string[]) => ids.map((id) => (window as any).paired.read().objects.find((o: any) => o.id === id)?.text ?? "").join("\n"), ids);
  };

  const zhAsk = await ask("我们应该按席位收费吗？", 0);
  const zh = "我们可以先在一个城市试行按席位收费，看看团队规模和续约率有什么变化，然后再决定是否推广。".repeat(13).slice(0, 560);
  const zhAnswer: any = await agent.call("canvas_answer", { id: zhAsk, text: zh });
  const zhText = await answerText(zhAnswer);
  const han = (zhText.match(/\p{Script=Han}/gu) ?? []).length;
  const shown = [zhAsk, ...(zhAnswer.answers ?? []).map((a: any) => a.id ?? a)];
  await page.evaluate((ids: string[]) => { const ed = (window as any).__pairedEditor; ed.select(...ids); ed.zoomToSelection(); ed.setCamera({ ...ed.getCamera(), z: Math.min(ed.getZoomLevel(), 1) }); ed.select(...ids); ed.zoomToSelection({ animation: { duration: 0 } }); ed.selectNone(); }, shown);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/zh-answer.png` });
  check("a 560-character Chinese answer is cut to at most 180 characters, ending with …", han > 0 && han <= 180 && zhText.trim().endsWith("…"), { han, end: zhText.trim().slice(-6) });

  const enAsk = await ask("Should we charge per seat?", 700);
  const en = Array.from({ length: 120 }, (_, i) => `w${i}`).join(" ");
  const enText = await answerText(await agent.call("canvas_answer", { id: enAsk, text: en }));
  check("an English answer of 120 words is still cut at 90", enText.trim().split(/\s+/).length === 90 && enText.trim().endsWith("…"), enText.trim().split(/\s+/).length);
  check("no page errors", errors.length === 0, errors);
} finally {
  await browser.close();
  server?.stop();
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
