// Moving things is thinking (docs/canvas/principles.md, finding 2): what the person put next
// to what carries meaning. Clusters are objects at one level whose edges are within `gap`
// of a neighbour, linked in chains, so an agent can see the piles without screenshots.
// A loop the person draws round some of them (item 151) makes those a group of their own.

export type Point = { x: number; y: number };
/**
 * `loop`: the page outline of a closed pen loop the person drew (see `closedOutline`). `names`: a
 * short card of the person's that names the loop whose line it is written on (item 157, `canName`).
 */
export type Placed = { id: string; x: number; y: number; w: number; h: number; loop?: readonly Point[]; names?: boolean };
/**
 * `ids` lists at most `maxIds` members; `count` is how many the cluster holds. `loop` is the id
 * of the pen loop that made the group, when a loop did (the loop is one of its members). `name` is the
 * id of the card written on that loop's line, which names the group (item 157; also a member).
 */
export type Cluster = { ids: string[]; count: number; bounds: { x: number; y: number; w: number; h: number }; loop?: string; name?: string };

/** How many objects a loop must hold to make a group: a loop round one is a mark (circling it), as before. */
export const LOOP_HOLDS = 2;
/** How many outline points a loop keeps: enough to follow a hand loop, few enough to stay quick. */
const LOOP_POINTS = 64;

/**
 * The outline of a pen stroke when it is a closed loop: its ends come back within 40 px, or a
 * fifth of the stroke's longer side, of each other (a hand loop rarely meets itself exactly), or
 * the canvas already closed it. An open scribble, an arc or a line is not a loop.
 */
export function closedOutline(points: readonly Point[], closed = false): Point[] | undefined {
  if (points.length < 3) return undefined;
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
  const first = points[0], last = points[points.length - 1];
  const reach = Math.max(40, 0.2 * Math.max(w, h));
  if (!closed && Math.hypot(first.x - last.x, first.y - last.y) > reach) return undefined;
  const step = Math.max(1, Math.ceil(points.length / LOOP_POINTS));
  const kept = points.filter((_, i) => i % step === 0);
  return Math.abs(area(kept)) > 0 ? kept : undefined;
}

function area(poly: readonly Point[]) {
  let a = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) a += (poly[j].x + poly[i].x) * (poly[j].y - poly[i].y);
  return a / 2;
}

/** How far `p` is from a closed outline's line. */
function fromLine(p: Point, poly: readonly Point[]) {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j], b = poly[i];
    const dx = b.x - a.x, dy = b.y - a.y, len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len)) : 0;
    best = Math.min(best, Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy)));
  }
  return best;
}

/**
 * Whether a loop's line runs through a card's middle, as a name written on a circle's line sits
 * astride it: within a third of the card's shorter side (at least 16 px) of its middle. A loop that
 * only clips a card's edge does not.
 */
function onLine(it: Placed, poly: readonly Point[], b: Placed) {
  const m = { x: it.x + it.w / 2, y: it.y + it.h / 2 }, reach = Math.max(16, Math.min(it.w, it.h) / 3);
  if (m.x < b.x - reach || m.x > b.x + b.w + reach || m.y < b.y - reach || m.y > b.y + b.h + reach) return false;
  return fromLine(m, poly) <= reach;
}

function inside(p: Point, poly: readonly Point[]) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

/**
 * Which loop each object belongs to: the smallest loop holding its middle among the loops that hold
 * at least LOOP_HOLDS objects. A loop inside a bigger one belongs to the bigger one, so nested loops
 * are nested groups. `groupOf[i]` is the index of the loop item `i` belongs to, `loops` the loops that
 * make groups. A card that can name (`names`) written on a group-making loop's line names that loop
 * (`nameOf`) and belongs to it: the smallest such loop, and of several on one line the highest.
 */
function loopMembership(items: readonly Placed[]) {
  const groupOf = new Map<number, number>();
  const nameOf = new Map<number, number>();
  const candidates = items.flatMap((it, i) => (it.loop && it.loop.length >= 3 ? [i] : []));
  if (!candidates.length) return { groupOf, loops: new Set<number>(), nameOf };
  const mid = (it: Placed) => ({ x: it.x + it.w / 2, y: it.y + it.h / 2 });
  const holds = (l: number, i: number) => {
    const b = items[l], m = mid(items[i]);
    return i !== l && m.x >= b.x && m.x <= b.x + b.w && m.y >= b.y && m.y <= b.y + b.h && inside(m, items[l].loop!);
  };
  const size = new Map(candidates.map((l) => [l, Math.abs(area(items[l].loop!))]));
  const loops = candidates.filter((l) => {
    let n = 0;
    for (let i = 0; i < items.length && n < LOOP_HOLDS; i++) if (!items[i].loop && holds(l, i)) n++;
    return n >= LOOP_HOLDS;
  });
  const smallestFirst = [...loops].sort((a, b) => size.get(a)! - size.get(b)!);
  items.forEach((it, i) => {
    const own = it.loop ? size.get(i) ?? 0 : -1;
    const home = smallestFirst.find((l) => size.get(l)! > own && holds(l, i));
    if (home !== undefined) groupOf.set(i, home);
  });
  // Names: the highest card on each loop's line (then the leftmost), on the smallest loop it is on.
  const namers = items.flatMap((it, i) => (it.names && !it.loop ? [i] : [])).sort((a, b) => items[a].y - items[b].y || items[a].x - items[b].x);
  for (const i of namers) {
    const home = smallestFirst.find((l) => !nameOf.has(l) && onLine(items[i], items[l].loop!, items[l]));
    if (home === undefined) continue;
    nameOf.set(home, i);
    groupOf.set(i, home);
  }
  return { groupOf, loops: new Set(loops), nameOf };
}

export function clusters(items: readonly Placed[], gap = 60, max = 50, maxIds = 50): Cluster[] {
  // What a loop holds is grouped by the loop and never chained to what lies outside it.
  const { groupOf, loops, nameOf } = loopMembership(items);
  const looped = (i: number) => groupOf.has(i) || loops.has(i);
  // Union-find, iterative with path compression and union by size: a long chain of
  // neighbours (a row of thousands) must not grow the call stack.
  const parent = items.map((_, i) => i), size = items.map(() => 1);
  const root = (i: number) => {
    let r = i;
    while (parent[r] !== r) r = parent[r];
    while (parent[i] !== r) {
      const next = parent[i];
      parent[i] = r;
      i = next;
    }
    return r;
  };
  const join = (a: number, b: number) => {
    let ra = root(a), rb = root(b);
    if (ra === rb) return;
    if (size[ra] < size[rb]) [ra, rb] = [rb, ra];
    parent[rb] = ra;
    size[ra] += size[rb];
  };
  // Sweep by left edge: only objects starting within reach of this one's right edge can touch it.
  const order = items.map((_, i) => i).filter((i) => !looped(i)).sort((a, b) => items[a].x - items[b].x);
  for (let k = 0; k < order.length; k++) {
    const a = items[order[k]];
    for (let m = k + 1; m < order.length; m++) {
      const b = items[order[m]];
      if (b.x > a.x + a.w + gap) break;
      const dy = Math.max(0, b.y - (a.y + a.h), a.y - (b.y + b.h));
      if (dy <= gap) join(order[k], order[m]);
    }
  }
  const groups = new Map<number, number[]>();
  items.forEach((_, i) => {
    // A loop's group is keyed by the loop (union-find roots are item indexes, so the loop's index
    // is offset past them).
    const add = (r: number) => {
      const group = groups.get(r);
      if (group) group.push(i);
      else groups.set(r, [i]);
    };
    add(loops.has(i) ? items.length + i : groupOf.has(i) ? items.length + groupOf.get(i)! : root(i));
    // A loop inside a bigger loop is also a member of the bigger one's group: nested groups.
    if (loops.has(i) && groupOf.has(i)) add(items.length + groupOf.get(i)!);
  });
  const loopFields = (l: number) => ({ loop: items[l].id, ...(nameOf.has(l) ? { name: items[nameOf.get(l)!].id } : {}) });
  return [...groups.entries()]
    .filter(([, g]) => g.length > 1)
    .map(([key, g]) => {
      const x = Math.min(...g.map((i) => items[i].x)), y = Math.min(...g.map((i) => items[i].y));
      const right = Math.max(...g.map((i) => items[i].x + items[i].w)), bottom = Math.max(...g.map((i) => items[i].y + items[i].h));
      // A pile of thousands must not turn the overview into a full-board dump.
      return { ids: g.slice(0, maxIds).map((i) => items[i].id), count: g.length, bounds: { x: Math.round(x), y: Math.round(y), w: Math.round(right - x), h: Math.round(bottom - y) }, ...(key >= items.length ? loopFields(key - items.length) : {}) };
    })
    .sort((p, q) => q.count - p.count || p.bounds.x - q.bounds.x)
    .slice(0, max);
}
