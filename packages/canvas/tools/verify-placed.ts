// Browser check for item 163, friction from #216's attempt on tasks 36 to 38: an agent's change
// says where its object went and what it now covers, so the agent need not read coordinates or
// spend a read to check. canvas_annotate gives `placed` relative to its target (a crowded grid
// sends a note "beside" to another side, and the result says which); canvas_image and canvas_create
// without x/y and canvas_scene with place: true give `placed` relative to the person's selection
// (or "in the person's view"); canvas_arrange gives `covers` when the arranged objects lie over
// something, and nothing when they are clear. Starts its own dev server (port 5236) unless
// PAIRED_URL is set:
//   node --import tsx tools/verify-placed.ts
import { launch, mcpAgent, openCanvas, startServer } from "../eval/lib";

const server = process.env.PAIRED_URL ? undefined : await startServer(5236, true);
const base = process.env.PAIRED_URL ?? server!.base;
const results: boolean[] = [];
const check = (name: string, ok: boolean, detail: unknown = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail === "" ? "" : "  — " + JSON.stringify(detail)}`); };
type B = { x: number; y: number; w: number; h: number };
const side = (a: B, r: B) => {
  const dx = Math.max(r.x - (a.x + a.w), a.x - (r.x + r.w)), dy = Math.max(r.y - (a.y + a.h), a.y - (r.y + r.h));
  if (dx < 0 && dy < 0) return "overlapping";
  if (dx > dy) return a.x + a.w <= r.x ? "left of" : "right of";
  return a.y + a.h <= r.y ? "above" : "under";
};
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const browser = await launch();
try {
  const { page, session, errors } = await openCanvas(browser, base);
  const agent = await mcpAgent(base, session, "Verifier");
  const ev = (fn: string, arg?: unknown) => page.evaluate(`(${fn})(window.paired, window.__pairedEditor, ${JSON.stringify(arg ?? null)})`);
  const idOf = (r: any) => (typeof r === "string" ? r : r.id);
  const boundsOf = async (id: string) => ((await agent.call("canvas_get", { id })).bounds) as B;
  await agent.call("canvas_page", { name: "Placed" });

  // The person's findings in a tight grid, 24 px apart: beside the middle top card is taken.
  const grid: string[] = [];
  for (let i = 0; i < 6; i++) grid.push(idOf(await ev("(p, e, a) => p.create({ kind: 'note', x: a.x, y: a.y, width: 200, text: a.t })", { x: (i % 3) * 224, y: Math.floor(i / 3) * 124, t: `Finding ${i + 1}` })));
  await ev("(p, e, ids) => { e.zoomToBounds(e.getShapesPageBounds(ids), { inset: 300, immediate: true, targetZoom: 1 }); }", grid);
  const note = await agent.call("canvas_annotate", { targetId: grid[1], text: "which cohort?", side: "beside" });
  const nb = await boundsOf(note.id), tb = await boundsOf(grid[1]);
  check("canvas_annotate says where the note went relative to its card, and it is true", typeof note.placed === "string" && note.placed === side(nb, tb), { placed: note.placed, actual: side(nb, tb) });
  check("on the crowded grid that is not right of it (the right was taken)", note.placed !== "right of", note.placed);

  // An image without x/y while the person has a card selected.
  await ev("(p, e, id) => p.select([id])", grid[5]);
  const img = await agent.call("canvas_image", { src: PNG, width: 120, height: 120, caption: "Logo idea" });
  const ib = await boundsOf(img.id), sb = await boundsOf(grid[5]);
  check("canvas_image without x/y says where it went relative to the person's selection, and it is true", img.placed === `${side(ib, sb)} the person's selection`, { placed: img.placed, actual: side(ib, sb) });
  const made = await agent.call("canvas_create", { kind: "note", text: "Next step" });
  const mb = await boundsOf(made.id);
  check("canvas_create without x/y says so too", made.placed === `${side(mb, sb)} the person's selection`, { placed: made.placed, actual: side(mb, sb) });
  await ev("(p, e) => p.select([])");
  const scene = await agent.call("canvas_scene", { name: "Next", place: true, nodes: [
    { key: "f", shape: { kind: "frame", x: 0, y: 0, width: 520, height: 200, name: "Next" } },
    { key: "p", parentKey: "f", shape: { kind: "note", x: 30, y: 60, text: "Pilot" } },
  ] });
  check("canvas_scene with place: true and nothing selected says it went into the person's view", scene.placed === "in the person's view", scene.placed);
  const pb = await boundsOf(scene.objects.p.id), fb = await boundsOf(scene.objects.f.id);
  check("a scene child's x/y are measured from its frame's top-left, as AGENT_API says", Math.round(pb.x - fb.x) === 30 && Math.round(pb.y - fb.y) === 60, { child: pb, frame: fb });
  check("a scene node's revision is what AGENT_API says (2)", scene.objects.p.revision === 2, scene.objects.p.revision);
  const plain = await agent.call("canvas_create", { kind: "note", x: 3000, y: 3000, text: "At a spot" });
  check("with x/y there is no placed", plain.placed === undefined, plain.placed);

  // Arrange three agent cards in a row onto the person's grid: the result says what it covers.
  const steps: any[] = [];
  for (const [i, t] of ["Step 1", "Step 2", "Step 3"].entries()) steps.push(await agent.call("canvas_create", { kind: "note", x: 2000 + i * 50, y: 1500 + i * 90, width: 200, text: t }));
  const rev = async (id: string) => (await agent.call("canvas_get", { id })).revision;
  const objs = async () => Promise.all(steps.map(async (s) => ({ id: s.id, expectedRevision: await rev(s.id) })));
  const onto = await agent.call("canvas_arrange", { objects: await objs(), layout: "row", x: 0, y: 40 });
  check("arranging onto the person's grid lists the cards it now covers", Array.isArray(onto.covers) && onto.covers.some((c: string) => grid.includes(c)) && !onto.covers.some((c: string) => steps.some((s) => s.id === c)), onto.covers);
  const clear = await agent.call("canvas_arrange", { objects: await objs(), layout: "row", x: 2000, y: 1500 });
  check("arranging into clear space says nothing about covering", clear.covers === undefined, clear.covers);
  // Item 173 (a): with the person's card selected but panned out of view, the object goes in the
  // view, and placed says so, not "right of the person's selection".
  const away = await ev("(p) => p.create({ kind: 'note', x: 9000, y: 9000, width: 200, text: 'Far off' })");
  await ev("(p, e, id) => { p.select([typeof id === 'string' ? id : id.id]); e.setCamera({ x: 0, y: 0, z: 1 }, { immediate: true }); }", away);
  const off = await agent.call("canvas_create", { kind: "note", text: "While it is off screen" });
  check("with the selection off screen, placed says it went in the person's view", typeof off.placed === "string" && off.placed.startsWith("in the person's view"), off.placed);
  // Item 187 (a): and which side of the selection, so the agent knows where it is from it.
  check("and which side of the selection it is", /^in the person's view, (above|under|left of|right of) the person's selection$/.test(off.placed ?? ""), off.placed);
  check("no page errors", errors.length === 0, errors.slice(0, 3));
} finally {
  await browser.close();
  server?.stop();
}
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
