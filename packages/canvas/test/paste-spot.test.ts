import { describe, expect, it } from 'vitest'
import { pasteSpot } from '../src/paste-spot'

type Rect = { x: number; y: number; w: number; h: number }
const hits = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
const inside = (a: Rect, v: Rect) => a.x >= v.x && a.y >= v.y && a.x + a.w <= v.x + v.w && a.y + a.h <= v.y + v.h
const view = { x: 80, y: 104, w: 1336, h: 706 }

describe('pasteSpot (where pasted text goes)', () => {
  it('keeps the spot it was pasted at when that covers nothing', () => {
    const pasted = { x: 500, y: 400, w: 460, h: 96 }
    expect(pasteSpot(pasted, view, [{ x: 0, y: 0, w: 100, h: 50 }])).toEqual({ x: 500, y: 400 })
  })

  it('moves off a card it would cover, to a clear spot in view', () => {
    const hint = { x: 470, y: 380, w: 380, h: 120 }
    const pasted = { x: 380, y: 440, w: 460, h: 96 }
    const spot = pasteSpot(pasted, view, [hint])
    const box = { ...spot, w: 460, h: 96 }
    expect(hits(box, hint)).toBe(false)
    expect(inside(box, view)).toBe(true)
  })

  it('stays near the middle of the view, not across the screen', () => {
    const hint = { x: 470, y: 380, w: 380, h: 120 }
    const pasted = { x: 380, y: 440, w: 460, h: 96 }
    const spot = pasteSpot(pasted, view, [hint])
    const d = Math.hypot(spot.x + 230 - (view.x + view.w / 2), spot.y + 48 - (view.y + view.h / 2))
    expect(d).toBeLessThan(320)
  })
})
