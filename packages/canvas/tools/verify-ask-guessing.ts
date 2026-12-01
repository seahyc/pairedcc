// Browser check for item 204: an ask says when the person is guessing first. The person writes a
// question next to one of their cards and sends it, then presses E (Check me) to guess what the
// answer will be. Over a real MCP connection `canvas_asks` must say `guessing: true` and must not
// give the person's guess prompt as context (it is their private guess), while their card still is;
// once they commit, `guessing` is gone. Starts its own dev server (port 5255) unless PAIRED_URL is set:
//   node --import tsx tools/verify-ask-guessing.ts
import { launch, mcpAgent, openCanvas, startServer, until } from "../eval/lib";

const server = process.env.PAIRED_URL ? undefined : await startServer(5255, true);
const base = process.env.PAIRED_URL ?? server!.base;
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
const browser = await launch();
try {
  const { context, page, session, errors } = await openCanvas(browser, base);
  const agent = await mcpAgent(base, session, "Verifier");
  const ev = (fn: string, arg?: unknown) => page.evaluate(`(${fn})(window.paired, window.__pairedEditor, ${JSON.stringify(arg ?? null)})`);
  const idOf = (r: any) => (typeof r === "string" ? r : r.id);
  const note = async (x: number, y: number, width: number, text: string) => idOf(await ev("(p, e, a) => p.create({ kind: 'note', x: a.x, y: a.y, width: a.width, text: a.text })", { x, y, width, text }));
  const askOf = async (id: string) => (await agent.call("canvas_asks", { state: "all" })).asks.find((a: any) => a.id === id);
  await agent.call("canvas_page", { name: "Pricing" });
  const card = await note(0, 0, 280, "Small teams are price sensitive");
  const q = await note(0, 110, 300, "Will a per-seat price put off small teams?");
  await ev("(p, e, id) => void p.select([id])", q);
  await page.waitForTimeout(200);
  await page.keyboard.press("ControlOrMeta+Enter");
  const sent = (await until(() => askOf(q), "the ask")) as any;
  check("the question is sent and waiting, not guessing yet", sent.state === "waiting" && sent.guessing === undefined, { state: sent.state, guessing: sent.guessing });
  await ev("(p, e, id) => void p.select([id])", q);
  await page.waitForTimeout(200);
  await page.keyboard.press("e");
  await page.waitForTimeout(600);
  const prompt = (await ev("(p, e, q) => e.getCurrentPageShapes().find((s) => s.type === 'prompt' && s.meta.check === q && s.meta.predict === true)?.id ?? null", q)) as string | null;
  check("E opens a guess-first prompt on the question", Boolean(prompt), prompt);
  await page.keyboard.type("Probably yes for teams of two or three");
  const guessing = await askOf(q);
  const given = JSON.stringify([...(guessing.targets ?? []), ...(guessing.cluster ?? []), ...(guessing.history ?? []), ...(guessing.frame?.objects ?? [])]);
  check("canvas_asks says the person is guessing first", guessing.guessing === true, { guessing: guessing.guessing });
  check("the person's guess prompt is not given as the ask's context", Boolean(prompt) && !given.includes(String(prompt)) && !/guess first/i.test(given), { cluster: guessing.cluster, targets: guessing.targets });
  check("the person's card beside it is still given", given.includes(card), { cluster: (guessing.cluster ?? []).map((m: any) => m.text) });
  // The person commits their guess: the ask no longer says guessing.
  await page.keyboard.press("ControlOrMeta+Enter");
  await page.waitForTimeout(500);
  const status = await ev("(p, e, id) => e.getShape(id)?.props.status ?? null", prompt);
  const after = await askOf(q);
  check("after the guess is committed, the ask no longer says guessing", status === "committed" && after.guessing === undefined, { status, guessing: after.guessing });
  check("no page errors", errors.length === 0, errors.slice(0, 3));
  await agent.close();
  await context.close();
} finally {
  await browser.close();
  server?.stop();
}
const passed = results.filter(Boolean).length;
console.log(`${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
