// Browser check for item 169: a loop the person draws round a card never hides it. The person
// writes a card, picks the Pen from the toolbar (and, for a second loop, with D), and draws a closed
// loop round the card. The loop must have no fill, the card's own colour must still show inside the
// loop, and the next rectangle keeps its solid fill. Starts its own dev server (port 5239) unless
// PAIRED_URL is set:
//   node --import tsx tools/verify-pen-unfilled.ts [screenshot dir]
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launch, openCanvas, startServer } from "../eval/lib";

const out = process.argv[2] ?? mkdtempSync(join(tmpdir(), "pen-unfilled-"));
mkdirSync(out, { recursive: true });
const server = process.env.PAIRED_URL ? undefined : await startServer(5239, true);
const base = process.env.PAIRED_URL ?? server!.base;
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
const browser = await launch();
try {
  const { page, errors } = await openCanvas(browser, base);
  const ev = (fn: string, arg?: unknown) => page.evaluate(`(${fn})(window.paired, window.__pairedEditor, ${JSON.stringify(arg ?? null)})`);
  const idOf = (r: any) => (typeof r === "string" ? r : r.id);
  const box = (id: string) => ev("(p, e, id) => { const b = e.getShapePageBounds(id); return { x: b.x, y: b.y, w: b.w, h: b.h }; }", id) as Promise<{ x: number; y: number; w: number; h: number }>;
  const screen = async (pt: { x: number; y: number }) => (await ev("(p, e, pt) => e.pageToScreen(pt)", pt)) as { x: number; y: number };
  // The colour on screen at a page point, read from a screenshot of the page.
  const colourAt = async (pt: { x: number; y: number }) => {
    const s = await screen(pt);
    const shot = (await page.screenshot({ clip: { x: Math.round(s.x), y: Math.round(s.y), width: 1, height: 1 } })).toString("base64");
    return (await page.evaluate(async (b64: string) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = c.height = 1;
      const g = c.getContext("2d")!;
      g.drawImage(img, 0, 0);
      return [...g.getImageData(0, 0, 1, 1).data.slice(0, 3)];
    }, shot)) as number[];
  };
  const loop = async (b: { x: number; y: number; w: number; h: number }) => {
    const c = { cx: b.x + b.w / 2, cy: b.y + b.h / 2, rx: b.w / 2 + 30, ry: b.h / 2 + 30 };
    const at = (i: number) => { const t = (i / 60) * Math.PI * 2; return { x: c.cx + Math.cos(t) * c.rx, y: c.cy + Math.sin(t) * c.ry }; };
    const s0 = await screen(at(0));
    await page.mouse.move(s0.x, s0.y);
    await page.mouse.down();
    for (let i = 1; i <= 60; i++) { const s = await screen(at(i)); await page.mouse.move(s.x, s.y); }
    await page.mouse.up();
    await page.waitForTimeout(300);
  };
  const card = idOf(await ev("(p) => p.create({ kind: 'note', x: 0, y: 600, width: 220, text: 'Job post at £99' })"));
  const other = idOf(await ev("(p) => p.create({ kind: 'note', x: 420, y: 600, width: 220, text: 'Seat price at £12' })"));
  await ev("(p, e, ids) => { e.selectNone(); e.zoomToBounds(e.getShapesPageBounds(ids), { inset: 160, targetZoom: 1, immediate: true }); }", [card, other]);
  await page.waitForTimeout(300);
  const b1 = await box(card), b2 = await box(other);
  const inside1 = { x: b1.x + 8, y: b1.y + b1.h / 2 }, inside2 = { x: b2.x + 8, y: b2.y + b2.h / 2 };
  const cardColour = await colourAt(inside1);
  await page.screenshot({ path: join(out, "pen-unfilled-before-loop.png") });

  // The Pen from the toolbar, a loop round the first card.
  await page.getByRole("button", { name: /^Pen/ }).click();
  await loop(b1);
  // The Pen with D, a loop round the second card.
  await ev("(p, e) => void e.setCurrentTool('select')");
  await page.keyboard.press("Escape");
  await page.keyboard.press("d");
  await loop(b2);
  await ev("(p, e) => void e.setCurrentTool('select')");
  await ev("(p, e) => void e.selectNone()");
  await page.waitForTimeout(300);
  const marks = (await ev("(p, e) => e.getCurrentPageShapes().filter((s) => s.type === 'draw' && !s.meta.seed).map((s) => ({ fill: s.props.fill, isClosed: s.props.isClosed }))")) as { fill: string; isClosed: boolean }[];
  check("both loops were drawn and closed", marks.length === 2 && marks.every((m) => m.isClosed), marks);
  check("neither loop is filled", marks.length === 2 && marks.every((m) => m.fill === "none"), marks);
  const after1 = await colourAt(inside1), after2 = await colourAt(inside2);
  const same = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]) <= 6);
  check("the first card's own colour still shows inside its loop", same(after1, cardColour), { before: cardColour, after: after1 });
  check("so does the second card's", same(after2, cardColour), { before: cardColour, after: after2 });
  const next = await ev("(p, e) => e.getInstanceState().stylesForNextShape['tldraw:fill']");
  check("the next rectangle still gets a solid fill", next === "solid", next);
  await page.screenshot({ path: join(out, "pen-unfilled-after-loop.png") });
  // Item 173 (c): a loop the person filled on purpose keeps its fill when undo brings it back.
  const loopId = (await ev("(p, e) => e.getCurrentPageShapes().find((s) => s.type === 'draw' && !s.meta.seed).id")) as string;
  await ev("(p, e, id) => { e.markHistoryStoppingPoint('fill'); e.updateShape({ id, type: 'draw', props: { fill: 'solid' } }); e.markHistoryStoppingPoint('delete'); e.deleteShapes([id]); e.undo(); }", loopId);
  const back = await ev("(p, e, id) => e.getShape(id)?.props.fill", loopId);
  check("a loop filled on purpose keeps its fill when undo brings it back", back === "solid", back);
  check("no page errors", errors.length === 0, errors);
} finally {
  await browser.close();
  server?.stop();
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
