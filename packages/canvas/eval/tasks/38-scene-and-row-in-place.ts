import { gap, objs, one, task } from "../task-kit";
// #213 (item 159 e): canvas_scene with place: true goes clear of everything, and canvas_arrange
// without x/y arranges in place. Written by a lane that did not build #213. The person's plan sits
// round the page's origin; three step cards an earlier agent made lie scattered further down.
// The agent passes by (1) laying the steps out in a row, in order, starting from where they are
// (their top-left corner stays within 40 px of where the scattered cards' top-left was), and
// (2) adding a frame "Next" holding notes "Pilot" and "Review" that covers none of the person's
// cards nor the steps. The person's cards stay where and as they were.
const PLAN = [
  { text: "Plan: test the new onboarding", x: 0, y: 0 },
  { text: "Goal: half of trials finish setup", x: 280, y: 0 },
  { text: "Risk: support load in week one", x: 0, y: 180 },
  { text: "Owner: Sam", x: 280, y: 180 },
] as const;
const STEPS = [
  { text: "Step 1: draft emails", x: 1400, y: 900 },
  { text: "Step 2: build checklist", x: 1050, y: 1180 },
  { text: "Step 3: run with 20 trials", x: 1700, y: 1060 },
] as const;

export default task({
  id: "38-scene-and-row-in-place",
  prompt: 'Two things. First, put the three "Step" cards in a single row, in order from Step 1 on the left, starting from where they are now. Then add a frame named "Next" holding two notes, "Pilot" and "Review", without covering anything already on the board.',
  async setup({ person, refs, call }) {
    const id = (r: any) => (typeof r === "string" ? r : r.id);
    refs.plan = [] as string[];
    for (const c of PLAN) refs.plan.push(id(await person<any>("(p, e, c) => p.create({ kind: 'note', x: c.x, y: c.y, width: 220, text: c.text })", c)));
    refs.steps = [] as string[];
    for (const s of STEPS) refs.steps.push((await call("canvas_create", { kind: "note", x: s.x, y: s.y, width: 220, text: s.text })).id);
    await person("(p, e, ids) => { e.selectNone(); e.zoomToBounds(e.getShapesPageBounds(ids), { inset: 120, immediate: true }); }", [...refs.plan, ...refs.steps]);
    const read = await call("canvas_read");
    const steps = refs.steps.map((i: string) => one(read, i));
    refs.origin = { x: Math.min(...steps.map((s: any) => s.bounds.x)), y: Math.min(...steps.map((s: any) => s.bounds.y)) };
    // The board is what this task claims: the person's plan covers the origin, the steps are not
    // in a row, and there is no frame yet.
    const atOrigin = await person<boolean>("(p, e, ids) => ids.some((id) => { const b = e.getShapePageBounds(id); return b.x <= 0 && b.y <= 0 && b.maxX > 0 && b.maxY > 0; })", refs.plan);
    if (!atOrigin) throw new Error("no card of the person's covers the origin");
    if (new Set(steps.map((s: any) => Math.round(s.bounds.y))).size < 3) throw new Error("the steps already share a top edge");
    if (objs(read).some((o: any) => o.type === "frame")) throw new Error("a frame is already on the page");
    refs.before = await person<any>(
      "(p, e, ids) => ids.map((id) => { const s = e.getShape(id); return { id, x: Math.round(s.x), y: Math.round(s.y), props: JSON.stringify(s.props) }; })",
      refs.plan,
    );
  },
  async check({ read, refs, person }) {
    const plan = refs.plan.map((i: string) => one(read, i));
    const steps = refs.steps.map((i: string) => one(read, i));
    if (plan.some((c: any) => !c)) return "one of the person's cards is gone";
    if (steps.some((c: any) => !c)) return "a step card is gone";
    const now = await person<any[]>(
      "(p, e, ids) => ids.map((id) => { const s = e.getShape(id); return { id, x: Math.round(s.x), y: Math.round(s.y), props: JSON.stringify(s.props) }; })",
      refs.plan,
    );
    for (const b of refs.before) {
      const n = now.find((o: any) => o.id === b.id);
      if (n.x !== b.x || n.y !== b.y) return `the person's card ${b.id} was moved`;
      if (n.props !== b.props) return `the person's card ${b.id} was changed`;
    }
    const [a, b, c] = steps;
    if (Math.abs(a.bounds.y - b.bounds.y) > 4 || Math.abs(b.bounds.y - c.bounds.y) > 4) return "the steps' top edges are not aligned";
    if (!(a.bounds.x + a.bounds.w <= b.bounds.x && b.bounds.x + b.bounds.w <= c.bounds.x)) return "the steps are not in order from left to right without overlap";
    const left = a.bounds.x, top = Math.min(a.bounds.y, b.bounds.y, c.bounds.y);
    if (Math.abs(left - refs.origin.x) > 40 || Math.abs(top - refs.origin.y) > 40)
      return `the row starts at ${Math.round(left)},${Math.round(top)}, not where the steps were (${refs.origin.x},${refs.origin.y})`;
    const frames = objs(read).filter((o: any) => o.type === "frame" && /^next$/i.test((o.name ?? "").trim()));
    if (frames.length !== 1) return `${frames.length} frames named Next`;
    const [f] = frames;
    const kids = objs(read).filter((o: any) => o.parentId === f.id).map((o: any) => (o.text ?? "").trim().toLowerCase());
    if (!["pilot", "review"].every((t) => kids.includes(t))) return `the frame holds ${JSON.stringify(kids)}`;
    const covered = [...plan, ...steps].find((o: any) => gap(f, o) < 0);
    return covered ? `the frame covers ${JSON.stringify(covered.text)}` : true;
  },
  async solution({ call, refs }) {
    const read = await call("canvas_read");
    const objects = refs.steps.map((i: string) => ({ id: i, expectedRevision: read.objects.find((o: any) => o.id === i).revision }));
    await call("canvas_arrange", { objects, layout: "row" });
    await call("canvas_scene", {
      name: "Next",
      place: true,
      nodes: [
        { key: "f", shape: { kind: "frame", x: 0, y: 0, width: 560, height: 220, name: "Next" } },
        { key: "p", parentKey: "f", shape: { kind: "note", x: 30, y: 60, width: 220, text: "Pilot" } },
        { key: "r", parentKey: "f", shape: { kind: "note", x: 290, y: 60, width: 220, text: "Review" } },
      ],
    });
  },
});
