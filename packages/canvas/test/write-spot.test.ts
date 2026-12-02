import { describe, expect, it } from 'vitest'
import { writeSpot, WRITE_OFFSET } from '../src/write-spot'

type Rect = { x: number; y: number; w: number; h: number }
const hits = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
const card = { w: 300, h: 72 }
const box = (p: { x: number; y: number }) => ({ ...p, ...card })

describe('writeSpot (where a double-click writes a card)', () => {
  it('in open space, exactly where it always went', () => {
    expect(writeSpot({ x: 500, y: 400 }, card, [])).toEqual({ x: 500 - WRITE_OFFSET.x, y: 400 - WRITE_OFFSET.y })
    const far = { x: 0, y: 0, w: 200, h: 100 }
    expect(writeSpot({ x: 500, y: 400 }, card, [far])).toEqual({ x: 476, y: 372 })
  })

  it('just under a card, the new card goes clear under it, not over its last line', () => {
    const hint = { x: 40, y: 100, w: 340, h: 150 }
    const spot = writeSpot({ x: 125, y: 263 }, card, [hint])
    expect(hits(box(spot), hint)).toBe(false)
    expect(spot.y).toBeGreaterThanOrEqual(hint.y + hint.h)
    expect(spot.y - (263 - WRITE_OFFSET.y)).toBeLessThan(40)
  })

  it('left of a card, the new card ends before it rather than covering it', () => {
    const other = { x: 400, y: 300, w: 300, h: 80 }
    const spot = writeSpot({ x: 250, y: 330 }, card, [other])
    expect(hits(box(spot), other)).toBe(false)
  })

  it('stays as near the tap as it can, keeping the tap point on or close to the card', () => {
    const other = { x: 400, y: 300, w: 300, h: 80 }
    const spot = writeSpot({ x: 250, y: 330 }, card, [other])
    const d = Math.hypot(spot.x - (250 - WRITE_OFFSET.x), spot.y - (330 - WRITE_OFFSET.y))
    expect(d).toBeLessThan(140)
  })

  it('keeps a little air from what it clears', () => {
    const hint = { x: 40, y: 100, w: 340, h: 150 }
    const spot = writeSpot({ x: 125, y: 263 }, card, [hint])
    expect(spot.y).toBeGreaterThanOrEqual(hint.y + hint.h + 8)
  })

  it('between two cards with no room, still never on top of either', () => {
    const above = { x: 0, y: 0, w: 600, h: 100 }, below = { x: 0, y: 130, w: 600, h: 100 }
    const spot = writeSpot({ x: 200, y: 115 }, card, [above, below])
    expect(hits(box(spot), above) || hits(box(spot), below)).toBe(false)
  })
})

describe('writeSpot with a comment pinned by C (offset 12, 12)', () => {
  const offset = { x: 12, y: 12 }
  it('in open space, exactly at the pointer less 12, as always', () => {
    expect(writeSpot({ x: 500, y: 400 }, card, [], offset)).toEqual({ x: 488, y: 388 })
  })
  it('just under a card, clear under it', () => {
    const hint = { x: 40, y: 100, w: 340, h: 150 }
    const spot = writeSpot({ x: 125, y: 256 }, card, [hint], offset)
    expect(hits(box(spot), hint)).toBe(false)
    expect(spot.y).toBeGreaterThanOrEqual(hint.y + hint.h + 8)
  })
})
