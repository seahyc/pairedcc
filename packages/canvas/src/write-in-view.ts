/** A box on screen, in pixels. */
export type ScreenBox = { x: number; y: number; maxX: number; maxY: number };

/** Room kept clear under a card being written, for the zoom bar and the next line. */
export const WRITING_BOTTOM_ROOM = 60;

/**
 * Whether the card the person is writing has left the part of the window they can see (item 202):
 * past the window's left or right edge, under the top bar, or into the room the zoom bar takes at
 * the bottom. `room` is that part of the window, in screen pixels: `top` is where the top bar ends.
 * A card's edge under the tool strip is left alone: the strip is short and the card's padding keeps
 * its words clear, and on a phone a card moved off the strip leaves no room for its suggestions.
 */
export function writingOutOfView(box: ScreenBox, room: { left: number; top: number; right: number; bottom: number }): boolean {
  return box.x < room.left || box.y < room.top || box.maxX > room.right || box.maxY > room.bottom - WRITING_BOTTOM_ROOM;
}

/** Screen px kept between the card being written and the edge it is brought in from. */
export const WRITING_MARGIN = 16;

/**
 * How far to move the view (screen px; positive moves it right or down) to bring the card being
 * written back into the part of the window the person can see, just enough, with a margin. Along an
 * axis where the card cannot fit (a long card being edited, or one wider than the window when zoomed
 * in), the view stays where the person put it, so it never jumps away from where they are typing.
 */
export function writingPan(box: ScreenBox, room: { left: number; top: number; right: number; bottom: number }) {
  const axis = (start: number, end: number, from: number, to: number) => {
    if (end - start + 2 * WRITING_MARGIN > to - from) return 0;
    if (end + WRITING_MARGIN > to) return end + WRITING_MARGIN - to;
    if (start - WRITING_MARGIN < from) return start - WRITING_MARGIN - from;
    return 0;
  };
  return { dx: axis(box.x, box.maxX, room.left, room.right), dy: axis(box.y, box.maxY, room.top, room.bottom - WRITING_BOTTOM_ROOM) };
}
