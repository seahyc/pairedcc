// Browser check for item 159 (e), from tasks 02, 08, 09 and 19 in #210's attempt: `canvas_image`,
// `canvas_scene` and `canvas_arrange` can leave out x/y, as `canvas_create` can. An image (with
// its caption) goes beside the person's selection, in view and covering nothing; a scene with
// `place: true` goes into the person's view as one block, clear of everything, its layout kept;
// an arrange without x/y lays the objects out from where they already are. Starts its own dev
// server (port 5235) unless PAIRED_URL is set:
//   node --import tsx tools/verify-place-without-xy.ts [screenshot dir]
import { launch, mcpAgent, openCanvas, startServer } from "../eval/lib";

const out = process.argv[2] ?? ".";
const server = process.env.PAIRED_URL ? undefined : await startServer(5235, true);
const base = process.env.PAIRED_URL ?? server!.base;
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
type B = { x: number; y: number; w: number; h: number };
const hits = (a: B, b: B) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const within = (a: B, v: B) => a.x >= v.x - 1 && a.y >= v.y - 1 && a.x + a.w <= v.x + v.w + 1 && a.y + a.h <= v.y + v.h + 1;
// An 8x8 PNG (synthetic: one flat colour).
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8CAFWEXHbQSACj/P8Fu7N9hAAAAAElFTkSuQmCC";
const browser = await launch();
try {
  const { page, session, errors } = await openCanvas(browser, base);
  const agent = await mcpAgent(base, session, "Verifier");
  const ev = (fn: string, arg?: unknown) => page.evaluate(`(${fn})(window.paired, window.__pairedEditor, ${JSON.stringify(arg ?? null)})`);
  await agent.call("canvas_page", { name: "Placing" });
  const idOf = (r: any) => (typeof r === "string" ? r : r.id);
  // The person's three cards, side by side; they select the middle one.
  const mine: string[] = [];
  for (const [i, t] of ["Plan A", "Plan B", "Plan C"].entries()) mine.push(idOf(await ev("(p, e, a) => p.create({ kind: 'note', x: a.x, y: 0, width: 200, text: a.t })", { x: i * 260, t })));
  await ev("(p, e, ids) => { e.zoomToBounds(e.getShapesPageBounds(ids), { inset: 300, immediate: true }); p.select([ids[1]]); }", mine);
  await page.waitForTimeout(300);
  const boundsOf = async () => new Map<string, B>(((await agent.call("canvas_read", {})).objects ?? []).map((o: any) => [o.id, o.bounds]));
  const view = async () => (await ev("(p, e) => { const v = e.getViewportPageBounds(); return { x: v.x, y: v.y, w: v.w, h: v.h }; }")) as B;

  // An image without x/y.
  let before = await boundsOf();
  let img: any;
  try { img = await agent.call("canvas_image", { src: PNG, width: 160, height: 120, caption: "Sketch" }); } catch (e) { img = { error: String(e).slice(0, 160) }; }
  check("canvas_image takes no x/y", Boolean(img?.id), img?.error ?? "");
  if (img?.id) {
    const b = await boundsOf(), v = await view();
    const ib = b.get(img.id)!, cb = b.get(img.captionId)!;
    const sel = b.get(mine[1])!;
    const covered = [...before.entries()].filter(([, o]) => hits(ib, o) || (cb && hits(cb, o))).map(([id]) => id);
    check("the image and its caption cover nothing and are in view", covered.length === 0 && within(ib, v) && (!cb || within(cb, v)), { image: ib, caption: cb, covered, view: v });
    const gap = Math.max(ib.x - (sel.x + sel.w), sel.x - (ib.x + ib.w), ib.y - (sel.y + sel.h), sel.y - (ib.y + ib.h));
    check("it sits beside the person's selected card", gap >= 0 && gap <= 120, { gap, sel, image: ib });
    check("its caption stays under it", Boolean(cb) && Math.round(cb.x) === Math.round(ib.x) && cb.y >= ib.y + ib.h, { caption: cb });
  }

  // A scene with place: true, laid out at the origin by its own x/y.
  // Zoomed out, so the view has room for the whole scene beside what is there.
  await ev("(p, e, ids) => { e.selectNone(); e.zoomToBounds(e.getShapesPageBounds(ids), { inset: 700, immediate: true }); }", mine);
  await page.waitForTimeout(300);
  before = await boundsOf();
  let scene: any;
  try {
    scene = await agent.call("canvas_scene", { name: "Options", place: true, nodes: [
      { key: "f", shape: { kind: "frame", x: 0, y: 0, width: 520, height: 260, name: "Options" } },
      { key: "a", parentKey: "f", shape: { kind: "note", x: 20, y: 40, width: 200, text: "Option one" } },
      { key: "b", parentKey: "f", shape: { kind: "note", x: 280, y: 40, width: 200, text: "Option two" } },
    ], connections: [{ fromKey: "a", toKey: "b", relation: "alternative", label: "or" }] });
  } catch (e) { scene = { error: String(e).slice(0, 200) }; }
  check("canvas_scene takes place: true", Boolean(scene?.objects?.f), scene?.error ?? "");
  if (scene?.objects?.f) {
    const b = await boundsOf(), v = await view();
    const fb = b.get(scene.objects.f.id)!, ab = b.get(scene.objects.a.id)!, bb = b.get(scene.objects.b.id)!;
    const covered = [...before.entries()].filter(([, o]) => hits(fb, o)).map(([id]) => id);
    check("the scene's frame covers nothing and is in view", covered.length === 0 && within(fb, v), { frame: fb, covered, view: v });
    check("the scene keeps its layout: the notes sit where its x/y put them inside the frame", Math.round(ab.x - fb.x) === 20 && Math.round(bb.x - ab.x) === 260 && Math.round(ab.y - fb.y) === 40, { frame: fb, a: ab, b: bb });
    check("it was moved off the origin it was laid out at", !(Math.round(fb.x) === 0 && Math.round(fb.y) === 0), fb);
  }
  // A scene without place keeps page coordinates, as before.
  const fixed = await agent.call("canvas_scene", { name: "Fixed", nodes: [{ key: "n", shape: { kind: "note", x: 3000, y: 3000, width: 200, text: "Here" } }] });
  const nb = (await boundsOf()).get(fixed.objects.n.id)!;
  check("without place, scene x/y are page coordinates as before", Math.round(nb.x) === 3000 && Math.round(nb.y) === 3000, nb);

  // An arrange without x/y lays them out where they are.
  const r = await agent.call("canvas_read", { ids: mine });
  const revs = (r.objects ?? []).map((o: any) => ({ id: o.id, expectedRevision: o.revision }));
  const b0 = await boundsOf();
  const top = Math.min(...mine.map((id) => b0.get(id)!.y)), left = Math.min(...mine.map((id) => b0.get(id)!.x));
  let arr: any;
  try { arr = await agent.call("canvas_arrange", { objects: revs, layout: "column", gap: 30 }); } catch (e) { arr = { error: String(e).slice(0, 160) }; }
  check("canvas_arrange takes no x/y", !arr?.error, arr?.error ?? "");
  const b1 = await boundsOf();
  const col = mine.map((id) => b1.get(id)!);
  check("it arranges them in place, from their top-left corner", Math.round(col[0].x) === Math.round(left) && Math.round(col[0].y) === Math.round(top) && col.every((c) => Math.round(c.x) === Math.round(left)) && Math.round(col[1].y - (col[0].y + col[0].h)) === 30, col);
  let one: any;
  const fresh = ((await agent.call("canvas_read", { ids: mine })).objects ?? []).map((o: any) => ({ id: o.id, expectedRevision: o.revision }));
  try { await agent.call("canvas_arrange", { objects: fresh, layout: "row", x: 10 }); one = "accepted"; } catch (e) { one = String(e); }
  check("x without y is refused", /both x and y/.test(one), one.slice(0, 120));

  const shown = [...mine, ...(img?.id ? [img.id, img.captionId] : []), ...(scene?.objects?.f ? [scene.objects.f.id] : [])].filter(Boolean);
  await ev("(p, e, ids) => { e.selectNone(); e.zoomToBounds(e.getShapesPageBounds(ids), { inset: 120, immediate: true }); }", shown);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/place-without-xy.png` });
  check("no page errors", errors.length === 0, errors.slice(0, 3));
} finally {
  await browser.close();
  server?.stop();
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
