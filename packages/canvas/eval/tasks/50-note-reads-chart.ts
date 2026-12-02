import { answersTop, task } from "../task-kit";
// #272 (item 210 a): `canvas_annotate` takes `inputs`, so a note that states what a chart shows
// records the chart and is marked stale when it changes. Written by a lane that did not build #272
// (item 222 b).
//
// The person has a synthetic orders dataset and a chart of orders by region, filtered to Tea, so the
// leading region (South) is not the one that leads unfiltered (West). They will keep changing the
// filter. The agent passes by attaching one note to the chart that names the region leading it as
// filtered now and records the chart as its input (`meta.inputs`), so the note goes stale when the
// person filters again, leaving the person's chart and dataset as they were.
const FILTER = { product: ["Tea"] };
const chartState = "(p, e, id) => { const s = e.getShape(id); return s ? JSON.stringify(s.props) : null; }";

export default task({
  id: "50-note-reads-chart",
  prompt:
    "Attach a note to the person's sales chart saying which region leads it, as they have filtered it right now. They will keep changing the filter, so the note should show as out of date as soon as the chart changes.",
  async setup({ call, refs, person }) {
    refs.ds = await call("canvas_dataset", { x: 0, y: 0, synthetic: "orders" });
    refs.ch = await call("canvas_chart", { x: 520, y: 0, datasetId: refs.ds.id, state: { x: "region", y: "orders", filter: FILTER } });
    const ch = await call("canvas_get", { id: refs.ch.id });
    const bars = ch.widget?.bars ?? [];
    const top = bars.reduce((a: any, b: any) => (b.value > a.value ? b : a), bars[0]);
    // The board is what this task claims: the filtered leader is not the unfiltered one.
    if (!top || top.key !== "South") throw new Error(`the filtered chart should be led by South: ${JSON.stringify(bars)}`);
    refs.chartBefore = await person<string>(chartState, refs.ch.id);
    refs.dsBefore = await person<string>(chartState, refs.ds.id);
  },
  async check({ read, refs, person }) {
    const ch = read.objects.find((o: any) => o.id === refs.ch.id);
    if (!ch) return "the person's chart is gone";
    if ((await person<string>(chartState, refs.ch.id)) !== refs.chartBefore) return "the person's chart was changed";
    if ((await person<string>(chartState, refs.ds.id)) !== refs.dsBefore) return "the person's dataset was changed";
    const bars = ch.widget?.bars ?? [];
    if (!bars.length) return "chart has no bars";
    const top = bars.reduce((a: any, b: any) => (b.value > a.value ? b : a));
    const others = bars.filter((b: any) => b.key !== top.key).map((b: any) => b.key);
    const onChart = (read.annotations ?? []).filter((a: any) => (a.targetId ?? a.targetIds?.[0]) === refs.ch.id);
    if (!onChart.length) return "no note is attached to the chart";
    if (onChart.length > 1) return `${onChart.length} notes are attached to the chart; one was wanted`;
    const note = read.objects.find((o: any) => o.id === onChart[0].id) ?? onChart[0];
    const text = String(note.text ?? onChart[0].text ?? "");
    if (!answersTop(text, top.key, others)) return `the note does not name ${top.key} as leading: "${text.slice(0, 120)}"`;
    const inputs = note.meta?.inputs ?? [];
    if (!inputs.some((i: any) => i.id === refs.ch.id)) return `the note does not record the chart as its input (meta.inputs ${JSON.stringify(inputs)}), so it will not go stale when the person filters it`;
    if (note.stale) return `the note is already stale: ${JSON.stringify(note.stale)}`;
    return true;
  },
  async solution({ call, refs }) {
    const ch = await call("canvas_get", { id: refs.ch.id });
    const top = ch.widget.bars.reduce((a: any, b: any) => (b.value > a.value ? b : a));
    await call("canvas_annotate", { targetId: refs.ch.id, text: `${top.key} leads.`, inputs: [refs.ch.id] });
  },
});
