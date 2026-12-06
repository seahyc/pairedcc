// Arrangement carries meaning (docs/canvas/principles.md, findings 2 and 3): what the person
// put next to what is part of what they mean. An ask is given the group (cluster) its card sits
// in, each member with where it sits in words, so an agent with no picture of the board can
// still read "these three belong together, and the question is under them".
import { clusters, type Placed } from "./clusters";

/**
 * How many members of the ask's group are given; the rest are counted. Twelve, as a frame gives
 * twelve of the objects it holds, so a "which is cheapest?" about a ring of ten needs nothing more (item 150 a).
 */
export const CLUSTER_GIVE = 12;
/** Edges within this distance chain objects into one group (as the overview's clusters). */
export const CLUSTER_GAP = 60;

/**
 * How far above or left of a question on its own the group it is about may sit (item 187 b): a
 * question written a little under the cards it is about, past the group gap, is still about them.
 */
export const ASK_REACH = 160;

export type Relation = "left of" | "right of" | "above" | "under" | "overlapping";

/** Where `a` sits relative to `ref`: the side with the larger gap, vertical on a tie. */
export function relation(a: Placed, ref: Placed): Relation {
  const dx = Math.max(ref.x - (a.x + a.w), a.x - (ref.x + ref.w));
  const dy = Math.max(ref.y - (a.y + a.h), a.y - (ref.y + ref.h));
  if (dx < 0 && dy < 0) return "overlapping";
  if (dx > dy) return a.x + a.w <= ref.x ? "left of" : "right of";
  return a.y + a.h <= ref.y ? "above" : "under";
}

const distance = (a: Placed, b: Placed) => {
  const dx = Math.max(0, b.x - (a.x + a.w), a.x - (b.x + b.w));
  const dy = Math.max(0, b.y - (a.y + a.h), a.y - (b.y + b.h));
  return Math.hypot(dx, dy);
};

/**
 * The other members of the group `hostId` sits in, nearest first, each with its relation to
 * the host, leaving out `skip` (what the ask already gives). An ask written on empty space
 * inside a pile joins that pile, so it is about the pile: beside a member (within the group gap),
 * or anywhere inside the pile's bounds when it is in no group of its own. `keep` takes the
 * candidates nearest first and returns those that may be given (what the person left out is not),
 * before the cap, so a withheld member neither takes a slot nor is counted as more.
 */
export function clusterAround(
  items: readonly Placed[],
  hostId: string,
  skip: ReadonlySet<string> = new Set(),
  limit = CLUSTER_GIVE,
  keep: (ids: readonly string[]) => readonly string[] = (ids) => ids,
) {
  const host = items.find((i) => i.id === hostId);
  if (!host) return { members: [], more: 0 } as { members: { id: string; relation: Relation }[]; more: number; loop?: string; name?: string; nearest?: true };
  const all = clusters(items, CLUSTER_GAP, Infinity, Infinity);
  const own = all.find((c) => c.ids.includes(hostId)) ?? enclosing(all, host);
  // A question on its own is about the group just above it or left of it, if one is near (item 187 b).
  const nearest = own ? undefined : before(all, host);
  const mine = own ?? nearest;
  if (!mine) return { members: [], more: 0 };
  const byId = new Map(items.map((i) => [i.id, i]));
  const strokes = new Set(all.flatMap((c) => (c.loop ? [c.loop] : [])));
  const sorted = mine.ids
    // A loop the person drew is what made the group, not something in it to be given.
    .filter((id) => id !== hostId && !skip.has(id) && !strokes.has(id))
    .map((id) => byId.get(id)!)
    .sort((a, b) => distance(a, host) - distance(b, host) || a.x - b.x || a.y - b.y);
  const allowed = new Set(keep(sorted.map((o) => o.id)));
  const others = sorted.filter((o) => allowed.has(o.id));
  return {
    members: others.slice(0, limit).map((o) => ({ id: o.id, relation: relation(o, host) })),
    more: Math.max(0, others.length - limit),
    // The loop the person drew that made this group, so the ask can say so (item 155).
    ...(mine.loop ? { loop: mine.loop } : {}),
    // `name`: the card on the loop's line that names the group (item 157), when one does.
    ...(mine.name ? { name: mine.name } : {}),
    // The card is in no group of its own: this is the group just above it or left of it.
    ...(nearest ? { nearest: true as const } : {}),
  };
}

/**
 * The group a question on its own comes after (item 187 b): the nearest one whose bounds end
 * above it (sharing some of its width) or left of it (sharing some of its height), within ASK_REACH.
 * Not one under it or right of it: a question is written after what it is about.
 */
function before<G extends { ids: string[]; bounds: { x: number; y: number; w: number; h: number } }>(groups: readonly G[], host: Placed) {
  let best: G | undefined, bestGap = Infinity;
  for (const g of groups) {
    if (g.ids.includes(host.id)) continue;
    const b = g.bounds;
    const sharesX = b.x < host.x + host.w && host.x < b.x + b.w, sharesY = b.y < host.y + host.h && host.y < b.y + b.h;
    const gap = sharesX && b.y + b.h <= host.y ? host.y - (b.y + b.h) : sharesY && b.x + b.w <= host.x ? host.x - (b.x + b.w) : Infinity;
    if (gap <= ASK_REACH && gap < bestGap) {
      best = g;
      bestGap = gap;
    }
  }
  return best;
}

/**
 * "About everything over here": the group whose bounds hold the middle of a question that is in no
 * group of its own (written on the empty space inside a ring of cards, say). Inside more than one
 * (a pile within a wider ring), the smallest, which is the one it is most inside.
 */
function enclosing<G extends { bounds: { x: number; y: number; w: number; h: number } }>(groups: readonly G[], host: Placed) {
  const cx = host.x + host.w / 2, cy = host.y + host.h / 2;
  return groups
    .filter(({ bounds: b }) => cx > b.x && cx < b.x + b.w && cy > b.y && cy < b.y + b.h)
    .sort((a, b) => a.bounds.w * a.bounds.h - b.bounds.w * b.bounds.h)[0];
}
