// Browser check for item 167: the resident agent sees the images an ask is about (principles row 4,
// "we think with our eyes"). The person drops a photo and asks about it; the resident agent runs
// with a stand-in for the model (a script that records its arguments and what it was sent on
// stdin, and replies with a fixed answer; no model is called). The picture's bytes must reach the
// stand-in, the prompt must say which picture is which, and the answer must land beside the ask.
// An ask about an SVG drawing (a format the model does not read) and one about words alone keep
// the text-only call. Starts its own dev server (port 5237) unless PAIRED_URL is set:
//   node --import tsx tools/verify-resident-images.ts [screenshot dir]
import { spawn } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, mcpAgent, openCanvas, startServer, until } from "../eval/lib";

const out = process.argv[2] ?? mkdtempSync(join(tmpdir(), "resident-images-"));
mkdirSync(out, { recursive: true });
const server = process.env.PAIRED_URL ? undefined : await startServer(5237, true);
const base = process.env.PAIRED_URL ?? server!.base;
const pkg = join(dirname(fileURLToPath(import.meta.url)), "..");
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail).slice(0, 300)}`); };

// A synthetic 240×160 PNG (four coloured blocks) and a tiny SVG drawing.
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAPAAAACgCAIAAAC9uXYyAAAB4UlEQVR42u3SMQ0AIAwAMITtRgQiUIIcRCACEUjAxY6lSSW03REkiHVJ0FQTWmiEFlpohBYaoYUWGqGFRmihhUZooRFaaKERWmiEFlpohBYaoYUWGqGFRmihhUZooRFaaKERWmiEFlpohBYaoYUWGqGFRmihhUZooRFaaKERWmiEFlpohBYaoYUWGqGFRjWhhUZooYVGaKERWmihEVpohBZaaIQWGqGFFhqhhUZooYVGaKERWmihEVpohBZaaIQWGqGFFhqhhUZooYVGaKERWmihEVpohBZaaIQWGqGFFhqhhUZooYVGaKERWmihEVpohBZaaIQWWmiEFhqhhRYaoYuEHnuS4J1OAqGFFhqhhRYaoYVGaKGFRmihEVpooRFaaIQWWmiEFhqhhRYaoYVGaKGFRmihEVpooRFaaIQWWmiEFhqhhRYaoYVGaKGFRmihEVpooRFaaIQWWmiEFhqhhRYaoYVGaKGFRmihEVpooRFaaKFtE1pohBZaaIQWGqGFFhqhhUZooYVGaKERWmihEVpohBZaaIQWGqGFFhqhhUZooYVGaKERWmihEVpohBZaaIQWGqGFFhqhhUZooYVGaKERWmihEVpohBZaaIQWGqGFFhqhhRbaNqGFRmihhUboIj4OACZraFdVWgAAAABJRU5ErkJggg==";
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><circle cx="20" cy="20" r="18" fill="teal"/></svg>').toString("base64");
const REPLY = "The photo has four colours; the top left is the warmest.";

// The stand-in model: one file of arguments and one of stdin per call, numbered.
const calls = mkdtempSync(join(tmpdir(), "stand-in-calls-"));
const stub = join(calls, "..", `stand-in-${Date.now()}.mjs`);
writeFileSync(stub, `#!/usr/bin/env node
import { readdirSync, writeFileSync } from "node:fs";
const dir = ${JSON.stringify(calls)};
const n = readdirSync(dir).filter((f) => f.endsWith(".args")).length;
const args = process.argv.slice(2);
writeFileSync(dir + "/" + n + ".args", JSON.stringify(args));
const reply = JSON.stringify({ kind: "answer", read: "your picture", text: ${JSON.stringify(REPLY)} });
if (args.includes("stream-json")) {
  let input = "";
  process.stdin.on("data", (c) => (input += c));
  process.stdin.on("end", () => {
    writeFileSync(dir + "/" + n + ".stdin", input);
    process.stdout.write(JSON.stringify({ type: "system", subtype: "init" }) + "\\n" + JSON.stringify({ type: "result", subtype: "success", is_error: false, result: reply }) + "\\n");
  });
} else {
  process.stdout.write(JSON.stringify({ result: reply, is_error: false }));
}
`);
chmodSync(stub, 0o755);
const callFiles = () => readdirSync(calls).filter((f) => f.endsWith(".args")).length;
const argsOf = (n: number) => JSON.parse(readFileSync(join(calls, `${n}.args`), "utf8")) as string[];
const stdinOf = (n: number) => { try { return readFileSync(join(calls, `${n}.stdin`), "utf8"); } catch { return ""; } };

const resident = spawn(join(pkg, "node_modules/.bin/tsx"), [join(pkg, "tools/resident-agent.ts")], {
  cwd: pkg, env: { ...process.env, PAIRED_CLAUDE_BIN: stub, PAIRED_URL: base }, stdio: ["ignore", "pipe", "pipe"],
});
let residentLog = "";
resident.stdout.on("data", (c) => (residentLog += c));
resident.stderr.on("data", (c) => (residentLog += c));

const browser = await launch();
try {
  const { page, session, errors } = await openCanvas(browser, base);
  const agent = await mcpAgent(base, session, "Verifier");
  const answered = (text: string) => until(async () => {
    const objects = await page.evaluate(() => (window as any).paired.read().objects as { text?: string }[]);
    return objects.some((o: { text?: string }) => (o.text ?? "").includes(text)) || undefined;
  }, `an answer containing "${text}"`, 30000).then(() => true, () => false);
  // Asking about something the person did not write opens a pink card beside it in typing mode.
  async function ask(ids: string[], question: string) {
    await page.evaluate((i: string[]) => (window as any).paired.select(i), ids);
    await page.waitForTimeout(250);
    await page.locator(".selection-bar button.primary").click();
    await page.waitForFunction(() => Boolean((window as any).__pairedEditor.getEditingShapeId()), null, { timeout: 5000 });
    await page.keyboard.type(question, { delay: 0 });
    await page.keyboard.press("Escape");
  }

  // 1. The person drops a photo of their own and asks about it.
  await page.evaluate(async (b64: string) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], "whiteboard-photo.png", { type: "image/png" }));
    const target = document.querySelector(".tl-canvas") ?? document.body;
    for (const type of ["dragenter", "dragover", "drop"]) target.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, clientX: 760, clientY: 660, dataTransfer: dt }));
  }, PNG);
  await page.waitForTimeout(1500);
  const photo = await page.evaluate(() => ((window as any).paired.read().objects as { id: string; type: string }[]).find((o) => o.type === "image")?.id);
  check("the dropped photo is on the board", Boolean(photo));
  const before = callFiles();
  await ask([photo!], "What does this photo show?");
  check("the answer lands beside the ask", await answered(REPLY));
  const first = before;
  const args1 = callFiles() > first ? argsOf(first) : [];
  const sent = stdinOf(first);
  check("the model is called with the picture as a stream-json message", args1.includes("--input-format") && args1[args1.indexOf("--input-format") + 1] === "stream-json", args1.filter((a) => a.startsWith("--")));
  let message: any;
  try { message = JSON.parse(sent.trim()); } catch { message = undefined; }
  const content = (message?.message?.content ?? []) as any[];
  const picture = content.find((c) => c.type === "image");
  check("the picture's bytes reach the model, exactly", picture?.source?.media_type === "image/png" && picture?.source?.data === PNG, picture?.source ? { ...picture.source, data: `${String(picture.source.data).slice(0, 16)}…` } : sent.slice(0, 120));
  const text = content.find((c) => c.type === "text")?.text ?? "";
  check("the prompt says which picture is which", /whiteboard-photo\.png[^\n]*\(attached as picture 1\)/.test(text) && text.includes("1 picture is attached"), text.split("\n").filter((l: string) => l.includes("picture")));
  check("the resident agent answered, with no failure", residentLog.includes("answered") && !residentLog.includes("failed"), residentLog.trim().split("\n").slice(-2));
  await page.evaluate(() => (window as any).paired.select([]));
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(out, "resident-images-answered.png") });

  // 2. An SVG drawing: a format the model does not read, so the call stays text-only.
  const drawing = (await agent.call("canvas_image", { x: -600, y: 200, width: 160, height: 160, name: "circle-sketch.svg", src: `data:image/svg+xml;base64,${SVG}` })) as { id: string };
  const second = callFiles();
  await ask([drawing.id], "Is this circle centred?");
  await until(() => (callFiles() > second ? true : undefined), "a second model call", 30000).catch(() => undefined);
  const args2 = callFiles() > second ? argsOf(second) : [];
  check("an SVG drawing keeps the text-only call, with its description", args2.includes("-p") && !args2.includes("stream-json") && args2.some((a) => a.includes("circle-sketch.svg")), args2.filter((a) => a.startsWith("--")));

  // 3. Words alone: the call is as it always was.
  const card = (await agent.call("canvas_create", { kind: "note", x: -600, y: -200, text: "Ten a seat" })) as { id: string };
  const third = callFiles();
  await ask([card.id], "Too cheap?");
  await until(() => (callFiles() > third ? true : undefined), "a third model call", 30000).catch(() => undefined);
  const args3 = callFiles() > third ? argsOf(third) : [];
  check("an ask about words alone keeps the text-only call", args3.includes("-p") && args3.includes("json") && !args3.includes("stream-json"), args3.filter((a) => a.startsWith("--")));
  check("no page errors", errors.length === 0, errors);
} finally {
  resident.kill();
  await browser.close();
  await server?.stop();
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
