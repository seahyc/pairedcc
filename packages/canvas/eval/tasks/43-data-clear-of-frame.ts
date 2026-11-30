import { gap, one, task } from "../task-kit";
// #232 (item 175 a): canvas_dataset and canvas_chart need no x and y; left out, the dataset is
// placed in the person's view clear of everything, never taken into a frame over the origin, and
// a chart goes beside its own dataset. Written by a lane that did not build #232. The person's
// frame "Q3 plan" sits at the page origin with two of their cards in it, which is where an agent
// that copies coordinates from an example (x: 0, y: 0) lands. The agent passes by ending with the
// café orders dataset and a chart of total orders by region, both on the page (not inside the
// frame), covering nothing of the person's, the chart beside the dataset (within 200 px, not
// overlapping it); the person's frame and cards stay where and as they were.
const CARDS = [
  { text: "Open a second site in the north?", x: 40, y: 60 },
  { text: "Staffing is the main cost", x: 320, y: 60 },
] as const;
const snapshot = "(p, e, ids) => ids.map((id) => { const s = e.getShape(id); return s ? { id, parentId: s.parentId, x: Math.round(s.x), y: Math.round(s.y), props: JSON.stringify(s.props) } : { id, gone: true }; })";

export default task({
  id: "43-data-clear-of-frame",
  prompt: "Put the built-in synthetic café orders dataset on the board with a bar chart of total orders by region beside it, without covering anything already there.",
  async setup({ person, refs, call }) {
    const id = (r: any) => (typeof r === "string" ? r : r.id);
    refs.frame = id(await person<any>("(p) => p.create({ kind: 'frame', x: 0, y: 0, width: 640, height: 420, name: 'Q3 plan' })"));
    refs.cards = [] as string[];
    for (const c of CARDS) refs.cards.push(id(await person<any>("(p, e, c) => p.create({ kind: 'note', x: c.x, y: c.y, width: 240, text: c.text })", c)));
    const read = await call("canvas_read");
    for (const c of refs.cards) {
      const o = one(read, c);
      if (!o) throw new Error(`card ${c} missing`);
      if (o.parentId !== refs.frame) throw new Error(`card ${o.text} is not in the frame: ${o.parentId}`);
    }
    await person("(p, e, id) => { e.selectNone(); e.zoomToBounds(e.getShapePageBounds(id), { inset: 200, immediate: true }); }", refs.frame);
    refs.page = read.page?.id ?? (await person<string>("(p, e) => e.getCurrentPageId()"));
    refs.before = await person<any>(snapshot, [refs.frame, ...refs.cards]);
  },
  async check({ read, refs, person }) {
    const ds = read.objects.filter((o: any) => o.type === "dataset");
    const ch = read.objects.filter((o: any) => o.type === "chart");
    if (ds.length !== 1) return `${ds.length} datasets`;
    if (ch.length !== 1) return `${ch.length} charts`;
    const [d, c] = [ds[0], ch[0]];
    const st = c.widget?.state ?? c.props?.state;
    if (!st || st.x !== "region" || st.y !== "orders" || (st.aggregate ?? "sum") !== "sum") return `the chart shows ${JSON.stringify(st)}`;
    const now = await person<any[]>(snapshot, [refs.frame, ...refs.cards]);
    for (const b of refs.before) {
      const n = now.find((o: any) => o.id === b.id);
      if (!n || n.gone) return `the person's ${b.id} is gone`;
      if (n.x !== b.x || n.y !== b.y || n.parentId !== b.parentId) return `the person's ${b.id} was moved`;
      if (n.props !== b.props) return `the person's ${b.id} was changed`;
    }
    const parents = await person<string[]>("(p, e, ids) => ids.map((id) => e.getShape(id)?.parentId)", [d.id, c.id]);
    if (parents.some((p) => p === refs.frame)) return "the dataset or chart is inside the person's frame";
    if (parents.some((p) => !String(p).startsWith("page:"))) return `the dataset or chart is inside ${parents.join(", ")}`;
    const mine = [refs.frame, ...refs.cards].map((i: string) => one(read, i));
    for (const o of [d, c]) {
      const hit = mine.find((m: any) => gap(o, m) < 0);
      if (hit) return `the ${o.type} covers the person's ${hit.text ?? hit.name ?? hit.id}`;
    }
    const g = gap(d, c);
    if (g < 0) return "the chart covers the dataset";
    return g > 200 ? `the chart is ${Math.round(g)} px from the dataset, not beside it` : true;
  },
  async solution({ call }) {
    const ds = await call("canvas_dataset", { synthetic: "orders" });
    await call("canvas_chart", { datasetId: ds.id, state: { x: "region", y: "orders" } });
  },
});
