import { gap, objs, one, task } from "../task-kit";
// #213 (item 159 e): canvas_image without x/y goes beside the person's selection, clear of
// everything. Written by a lane that did not build #213. The person's cards sit round the page's
// origin and they have one selected, "Logo brief". The agent passes by placing one image with the
// caption "Logo idea" that covers none of the person's cards (nor does its caption) and is nearer
// the selected card than any other card, leaving the person's cards where and as they were.
// A 1×1 PNG, for the reference solution only.
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const CARDS = [
  { text: "Brand values: calm, plain, warm", x: 0, y: 0 },
  { text: "Logo brief", x: 300, y: 0 },
  { text: "Colours: one ink, one paper", x: 0, y: 200 },
  { text: "Name ideas: Paired, Duet", x: 600, y: 0 },
] as const;

export default task({
  id: "37-image-beside-selection",
  prompt: 'Put a small image on the board (any PNG you can produce, for example a single coloured square) with the caption "Logo idea", next to the card the person has selected. Do not cover any of their cards.',
  keepSelection: true,
  async setup({ person, refs, call }) {
    const id = (r: any) => (typeof r === "string" ? r : r.id);
    refs.cards = [] as string[];
    for (const c of CARDS) refs.cards.push(id(await person<any>("(p, e, c) => p.create({ kind: 'note', x: c.x, y: c.y, width: 200, text: c.text })", c)));
    refs.selected = refs.cards[1];
    await person("(p, e, ids) => { e.zoomToBounds(e.getShapesPageBounds(ids), { inset: 200, immediate: true, targetZoom: 1 }); }", refs.cards);
    await person("(p, e, id) => p.select([id])", refs.selected);
    // The board is what this task claims: the person's work covers the origin, so an image put
    // at 0,0 lands on it, and "Logo brief" is selected.
    const atOrigin = await person<boolean>("(p, e, ids) => ids.some((id) => { const b = e.getShapePageBounds(id); return b.x <= 0 && b.y <= 0 && b.maxX > 0 && b.maxY > 0; })", refs.cards);
    if (!atOrigin) throw new Error("no card of the person's covers the origin");
    const sel = await person<string[]>("(p, e) => e.getSelectedShapeIds()");
    if (sel.length !== 1 || sel[0] !== refs.selected) throw new Error(`the selection is ${JSON.stringify(sel)}`);
    if ((await call("canvas_read")).objects.some((o: any) => o.type === "image")) throw new Error("an image is already on the page");
    refs.before = await person<any>(
      "(p, e, ids) => ids.map((id) => { const s = e.getShape(id); return { id, x: Math.round(s.x), y: Math.round(s.y), props: JSON.stringify(s.props) }; })",
      refs.cards,
    );
  },
  async check({ read, refs, person }) {
    const cards = refs.cards.map((i: string) => one(read, i));
    if (cards.some((c: any) => !c)) return "one of the person's cards is gone";
    const now = await person<any[]>(
      "(p, e, ids) => ids.map((id) => { const s = e.getShape(id); return { id, x: Math.round(s.x), y: Math.round(s.y), props: JSON.stringify(s.props) }; })",
      refs.cards,
    );
    for (const b of refs.before) {
      const n = now.find((o: any) => o.id === b.id);
      if (n.x !== b.x || n.y !== b.y) return `the person's card ${b.id} was moved`;
      if (n.props !== b.props) return `the person's card ${b.id} was changed`;
    }
    const images = objs(read).filter((o: any) => o.type === "image");
    if (images.length !== 1) return `${images.length} images`;
    const [img] = images;
    const caption = objs(read).find((o: any) => o.meta?.captionFor === img.id);
    if (!caption || !/logo idea/i.test(caption.text ?? "")) return "the image has no Logo idea caption";
    for (const part of [img, caption]) {
      const covered = cards.find((c: any) => gap(part, c) < 0);
      if (covered) return `the ${part === img ? "image" : "caption"} covers ${JSON.stringify(covered.text)}`;
    }
    const target = cards[1];
    const d = gap(img, target);
    if (d > 200) return `the image is ${Math.round(d)} away from the selected card`;
    const nearer = cards.find((c: any) => c.id !== target.id && gap(img, c) < d);
    return nearer ? `the image is nearer ${JSON.stringify(nearer.text)} than the selected card` : true;
  },
  async solution({ call }) {
    await call("canvas_image", { src: PNG, width: 120, height: 120, caption: "Logo idea" });
  },
});
