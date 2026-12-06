import { describe, it, expect } from "vitest";
import { firstTabStop, keepThreadsTogether, keyboardAnchor, keyboardCardSpot, KEY_CARD_BELOW, selectionAnnouncement, stopAnnouncement, type Box } from "../src/keyboard-nav";

const view: Box = { x: 0, y: 0, w: 1200, h: 800 };
const size = { w: 300, h: 72 };
const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const within = (a: Box, v: Box) => a.x >= v.x && a.y >= v.y && a.x + a.w <= v.x + v.w && a.y + a.h <= v.y + v.h;

describe("keyboard card spot", () => {
  it("goes in the middle of an empty view", () => {
    expect(keyboardCardSpot(view, [], size)).toEqual({ x: 450, y: 364 });
  });
  it("goes just under the object last selected", () => {
    const near = { x: 100, y: 100, w: 300, h: 120 };
    expect(keyboardCardSpot(view, [near], size, near)).toEqual({ x: 100, y: 244 });
  });
  it("never covers what is already there and stays in view", () => {
    const others: Box[] = [
      { x: 400, y: 300, w: 400, h: 200 },
      { x: 100, y: 100, w: 300, h: 600 },
      { x: 820, y: 360, w: 300, h: 80 },
    ];
    const spot = keyboardCardSpot(view, others, size);
    const box = { ...spot, ...size };
    expect(within(box, view)).toBe(true);
    for (const o of others) expect(overlaps(box, o)).toBe(false);
  });
  it("keeps a gap from its neighbours", () => {
    const near = { x: 100, y: 100, w: 300, h: 120 };
    const below = { x: 100, y: 244, w: 300, h: 72 };
    const spot = keyboardCardSpot(view, [near, below], size, near);
    const box = { ...spot, ...size };
    for (const o of [near, below]) expect(overlaps(box, { x: o.x - 23, y: o.y - 23, w: o.w + 46, h: o.h + 46 })).toBe(false);
  });
  it("with no room in view, never falls back to the middle of the view on top of what is there (item 212)", () => {
    const spot = keyboardCardSpot(view, [{ x: -10, y: -10, w: 1300, h: 900 }], size);
    expect(overlaps({ x: spot.x, y: spot.y, ...size }, { x: -10, y: -10, w: 1300, h: 900 })).toBe(false);
  });
  it("works in page coordinates away from the origin", () => {
    const far = { x: -5000, y: 2000, w: 1000, h: 600 };
    const box = { ...keyboardCardSpot(far, [], size), ...size };
    expect(within(box, far)).toBe(true);
  });
});

describe("first tab stop", () => {
  const at = (id: string, x: number, y: number) => ({ id, box: { x, y, w: 100, h: 50 } });
  it("is the first object in reading order that is wholly on screen", () => {
    expect(firstTabStop([at("off", -500, 0), at("half", -50, 0), at("a", 10, 10), at("b", 200, 10)], view)).toBe("a");
  });
  it("is one partly on screen when none is wholly", () => {
    expect(firstTabStop([at("off", -500, 0), at("half", -50, 0)], view)).toBe("half");
  });
  it("is the first of all when nothing is on screen, and none on an empty page", () => {
    expect(firstTabStop([at("x", 5000, 0), at("y", 6000, 0)], view)).toBe("x");
    expect(firstTabStop([], view)).toBeUndefined();
  });
});

describe("what a screen reader hears at a stop", () => {
  const you = { author: "Human", human: true };
  it("says the person's own thought, and where it is in the order", () => {
    expect(stopAnnouncement({ kind: "card", ...you, text: "How should we price the team plan?", index: 4, total: 9 })).toBe(
      "You wrote: How should we price the team plan? 4 of 9.",
    );
  });
  it("says an answer to an ask, a question back, and the answer's mark", () => {
    expect(stopAnnouncement({ kind: "answer", author: "Claude", human: false, text: "A · Per seat", mark: "picked", index: 6, total: 9 })).toBe(
      "Claude answered: A · Per seat. Picked. 6 of 9.",
    );
    expect(stopAnnouncement({ kind: "answer", author: "Claude", human: false, text: "Which team size?", question: true })).toBe("Claude asks back: Which team size?");
  });
  it("names the agent that wrote a card, and its mark", () => {
    expect(stopAnnouncement({ kind: "card", author: "Claude", human: false, text: "A · Per seat", mark: "picked" })).toBe("Claude wrote: A · Per seat. Picked.");
    expect(stopAnnouncement({ kind: "card", author: "Claude", human: false, text: "B · Per post", mark: "rejected", index: 7, total: 9 })).toBe(
      "Claude wrote: B · Per post. Crossed out. 7 of 9.",
    );
  });
  it("says an ask and its state", () => {
    expect(stopAnnouncement({ kind: "ask", ...you, text: "Give me options", ask: { state: "waiting" } })).toBe("Your ask: Give me options. Waiting for an agent.");
    expect(stopAnnouncement({ kind: "ask", ...you, text: "Give me options", ask: { state: "working", agent: "Claude" } })).toBe("Your ask: Give me options. Claude is working on it.");
    expect(stopAnnouncement({ kind: "ask", ...you, text: "Give me options", ask: { state: "answered", agent: "Claude" } })).toBe("Your ask: Give me options. Answered by Claude.");
    expect(stopAnnouncement({ kind: "ask", ...you, text: "Give me options", ask: { state: "failed" } })).toBe("Your ask: Give me options. It failed; Retry is under it.");
  });
  it("says comments and agent notes with who left them", () => {
    expect(stopAnnouncement({ kind: "comment", ...you, text: "Too unpredictable" })).toBe("Your comment: Too unpredictable.");
    expect(stopAnnouncement({ kind: "comment", author: "Claude", human: false, text: "Check the date" })).toBe("Note from Claude: Check the date.");
  });
  it("names other objects by their name, and says when there is no text", () => {
    expect(stopAnnouncement({ kind: "other", ...you, text: "", name: "Frame: Pricing" })).toBe("Frame: Pricing.");
    expect(stopAnnouncement({ kind: "card", ...you, text: "  " })).toBe("You wrote: (empty).");
  });
  it("cuts long text short at a word, and keeps the sentence end", () => {
    const said = stopAnnouncement({ kind: "card", ...you, text: "word ".repeat(80) });
    expect(said.length).toBeLessThan(200);
    expect(said).toMatch(/word…$/);
  });
  it("says how many are selected when there are several", () => {
    expect(selectionAnnouncement([])).toBe("");
    expect(selectionAnnouncement(["a", "b", "c"])).toBe("3 objects selected.");
  });
});

describe("keepThreadsTogether: a folded thread's answers follow its question", () => {
  const stops = [{ id: "ask" }, { id: "note" }, { id: "a1", replyTo: "ask" }, { id: "a2", replyTo: "ask" }, { id: "other", replyTo: "open-ask" }];
  it("moves a folded thread's answers to just after its question", () => {
    expect(keepThreadsTogether(stops, (id) => id === "ask").map((s) => s.id)).toEqual(["ask", "a1", "a2", "note", "other"]);
  });
  it("leaves reading order alone for threads that are not folded", () => {
    expect(keepThreadsTogether(stops, () => false).map((s) => s.id)).toEqual(["ask", "note", "a1", "a2", "other"]);
  });
});

describe("keyboard card spot in a narrow or full view (item 212)", () => {
  // The first board at 390 x 844 (iPhone 13): the board left of the chrome, in page units.
  const phone: Box = { x: 80, y: -30, w: 286, h: 650 };
  const firstBoard: Box[] = [
    { x: 110, y: 140, w: 264, h: 40 },
    { x: 110, y: 218, w: 264, h: 40 },
    { x: 110, y: 270, w: 264, h: 197 },
  ];
  it("narrows the card to a view narrower than it, and puts it in view on nothing", () => {
    const spot = keyboardCardSpot(phone, firstBoard, size);
    const box = { x: spot.x, y: spot.y, w: spot.w ?? size.w, h: size.h };
    expect(box.w).toBeLessThanOrEqual(phone.w);
    expect(within(box, phone)).toBe(true);
    for (const o of firstBoard) expect(overlaps(box, o)).toBe(false);
  });
  it("in a view with no clear room, goes to the nearest clear spot outside it rather than over something", () => {
    const full: Box[] = [{ x: -50, y: -50, w: 1300, h: 900 }];
    const spot = keyboardCardSpot(view, full, size);
    const box = { x: spot.x, y: spot.y, w: spot.w ?? size.w, h: size.h };
    expect(overlaps(box, full[0])).toBe(false);
    // Nearest: just under or beside the covering object, not far away.
    expect(Math.min(Math.abs(box.y - 850), Math.abs(box.x - 1250), Math.abs(box.y + box.h + 50), Math.abs(box.x + box.w + 50))).toBeLessThanOrEqual(64);
  });
  it("keeps room under the card for its words to wrap and its state line (narrow window)", () => {
    // The first board at 390 x 844 without touch: the title sits where the card's state line would go.
    const narrow: Box = { x: 38, y: 160, w: 286, h: 650 };
    const title = { x: 38, y: 367, w: 336, h: 40 };
    const rest = [title, { x: 38, y: 445, w: 336, h: 40 }, { x: 38, y: 497, w: 336, h: 151 }];
    const spot = keyboardCardSpot(narrow, rest, size, undefined, KEY_CARD_BELOW);
    const reserved = { x: spot.x, y: spot.y, w: spot.w ?? size.w, h: size.h + KEY_CARD_BELOW };
    for (const o of rest) expect(overlaps(reserved, o)).toBe(false);
    expect(within({ x: spot.x, y: spot.y, w: spot.w ?? size.w, h: size.h }, narrow)).toBe(true);
  });
  it("leaves a wide view as it was: the full 300 px card", () => {
    expect(keyboardCardSpot(view, [], size).w).toBeUndefined();
  });
});

describe("keyboardAnchor (item 242)", () => {
  const view: Box = { x: 72, y: 104, w: 294, h: 470 };
  it("keeps the last card while any of it is in view, though its bottom is below the view", () => {
    const near: Box = { x: 80, y: 482, w: 286, h: 106 };
    expect(keyboardAnchor(near, view)).toEqual(near);
  });
  it("keeps a card wholly in view", () => {
    const near: Box = { x: 100, y: 200, w: 286, h: 100 };
    expect(keyboardAnchor(near, view)).toEqual(near);
  });
  it("drops a card wholly off screen, below, above or beside the view", () => {
    expect(keyboardAnchor({ x: 80, y: 600, w: 286, h: 106 }, view)).toBeUndefined();
    expect(keyboardAnchor({ x: 80, y: -200, w: 286, h: 100 }, view)).toBeUndefined();
    expect(keyboardAnchor({ x: 500, y: 200, w: 286, h: 100 }, view)).toBeUndefined();
    expect(keyboardAnchor(undefined, view)).toBeUndefined();
  });
  it("on a phone's full first board, the next thought goes just under the last one", () => {
    // The first board's cards and the first thought fill the visible board, as at 390 x 664.
    const others: Box[] = [
      { x: 110, y: 184, w: 264, h: 40 },
      { x: 110, y: 262, w: 264, h: 40 },
      { x: 110, y: 314, w: 264, h: 197 },
      { x: 80, y: 482 + 61, w: 286, h: 106 },
    ];
    const phoneView: Box = { x: 72, y: 165, w: 294, h: 470 };
    const near = others[3];
    const spot = keyboardCardSpot(phoneView, others, { w: 300, h: 72 }, keyboardAnchor(near, phoneView), KEY_CARD_BELOW);
    expect(spot.y).toBeGreaterThanOrEqual(near.y + near.h);
    expect(Math.abs(spot.x - near.x)).toBeLessThanOrEqual(40);
  });
});

// Item 260: at 1440 x 900, a thought written with a double-click low on the first board, then N:
// the question went left of the thought, level with it, because the room kept under the card had
// to fit in view too. The card must be in view; the room under it must only be clear.
describe("keyboard card spot under a thought near the view's bottom (item 260)", () => {
  const view: Box = { x: 80, y: 60, w: 1336, h: 706 };
  const firstBoard: Box[] = [
    { x: 490, y: 258, w: 460, h: 40 },
    { x: 490, y: 301, w: 460, h: 21 },
    { x: 490, y: 353, w: 400, h: 128 },
  ];
  const thought: Box = { x: 768, y: 558, w: 300, h: 106 };
  it("goes under the thought, the card wholly in view", () => {
    const spot = keyboardCardSpot(view, [...firstBoard, thought], { w: 300, h: 72 }, thought, KEY_CARD_BELOW);
    expect(spot.x).toBe(thought.x);
    expect(spot.y).toBeGreaterThanOrEqual(thought.y + thought.h);
    expect(spot.y + 72).toBeLessThanOrEqual(view.y + view.h);
  });
  it("still keeps the room under it clear of anything there", () => {
    const below: Box = { x: 700, y: 800, w: 400, h: 60 };
    const spot = keyboardCardSpot(view, [...firstBoard, thought, below], { w: 300, h: 72 }, thought, KEY_CARD_BELOW);
    const reserved = { x: spot.x, y: spot.y, w: 300, h: 72 + KEY_CARD_BELOW };
    expect(overlaps(reserved, below)).toBe(false);
    expect(overlaps(reserved, thought)).toBe(false);
  });
});
