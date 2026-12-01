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
