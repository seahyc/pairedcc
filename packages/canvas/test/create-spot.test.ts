import { describe, expect, it } from 'vitest'
import { createSpot, CREATE_GAP, createBlockers, homeFrame } from '../src/create-spot'

type Rect = { x: number; y: number; w: number; h: number }
const hits = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
const inside = (a: Rect, v: Rect) => a.x >= v.x && a.y >= v.y && a.x + a.w <= v.x + v.w && a.y + a.h <= v.y + v.h
const view = { x: 0, y: 0, w: 1440, h: 900 }
const size = { w: 420, h: 100 }

describe('createSpot (canvas_create without x/y)', () => {
  it('goes in the middle of the view on an empty board', () => {
    const spot = createSpot(size, { view }, [])
    expect(spot).toEqual({ x: 510, y: 400, w: 420, h: 100 })
  })

  it('moves clear of a card in the middle of the view, staying in view', () => {
    const card = { x: 520, y: 380, w: 400, h: 140 }
    const spot = createSpot(size, { view }, [card])
    expect(hits(spot, card)).toBe(false)
    expect(inside(spot, view)).toBe(true)
    // The nearest clear spot, not a jump across the screen.
    const d = Math.hypot(spot.x + spot.w / 2 - 720, spot.y + spot.h / 2 - 450)
    expect(d).toBeLessThan(260)
  })

  it('goes beside the selection, level with its top', () => {
    const sel = { x: 100, y: 200, w: 300, h: 120 }
    const spot = createSpot(size, { view, selection: sel }, [sel])
    expect(spot).toEqual({ x: 100 + 300 + CREATE_GAP, y: 200, w: 420, h: 100 })
  })

  it('beside the selection, steps past what is in the way', () => {
    const sel = { x: 100, y: 200, w: 300, h: 120 }
    const other = { x: 440, y: 180, w: 400, h: 160 }
    const spot = createSpot(size, { view, selection: sel }, [sel, other])
    expect(hits(spot, sel) || hits(spot, other)).toBe(false)
    expect(inside(spot, view)).toBe(true)
  })

  it('a selection at the right edge puts the object under it rather than off screen', () => {
    const sel = { x: 1100, y: 200, w: 300, h: 120 }
    const spot = createSpot(size, { view, selection: sel }, [sel])
    expect(inside(spot, view)).toBe(true)
    expect(hits(spot, sel)).toBe(false)
  })

  it('never covers anything on a crowded view, even when nothing in view is clear', () => {
    const others: Rect[] = []
    for (let x = 0; x < 1440; x += 300) for (let y = 0; y < 900; y += 150) others.push({ x, y, w: 290, h: 140 })
    const spot = createSpot(size, { view }, others)
    expect(others.some((o) => hits(spot, o))).toBe(false)
  })

  it('a view smaller than the object still gives its middle', () => {
    const small = { x: 0, y: 0, w: 390, h: 700 }
    const spot = createSpot(size, { view: small }, [])
    expect(spot.x + spot.w / 2).toBe(195)
  })
})

describe('createSpot beside a selection with something level with its top', () => {
  it('lines up with the selection\'s bottom before going further away', () => {
    const sel = { x: 80, y: 596, w: 260, h: 120 }
    const other = { x: 510, y: 566, w: 420, h: 60 }
    const blocked = { x: 0, y: 800, w: 600, h: 100 } // the window's controls under the selection
    const spot = createSpot({ w: 420, h: 59 }, { view, selection: sel }, [sel, other, blocked])
    expect(spot).toEqual({ x: 80 + 260 + CREATE_GAP, y: 596 + 120 - 59, w: 420, h: 59 })
  })
})

describe('createSpot finds a clear gap narrower than its search step', () => {
  it('uses the in-view gap between two full-width objects rather than going below the view', () => {
    const small = { x: 0, y: 0, w: 1000, h: 800 }
    const top = { x: 0, y: 0, w: 1000, h: 369 }
    const bottom = { x: 0, y: 450, w: 1000, h: 350 }
    const spot = createSpot({ w: 420, h: 59 }, { view: small }, [top, bottom])
    expect(inside(spot, small)).toBe(true)
    expect(spot.y).toBeGreaterThanOrEqual(377)
    expect(spot.y).toBeLessThanOrEqual(383)
    expect(hits(spot, top) || hits(spot, bottom)).toBe(false)
  })
})

describe('what a new object placed without x/y keeps clear of (createBlockers)', () => {
  const frame = { x: 0, y: 0, w: 640, h: 420 }
  const card = { x: 40, y: 60, w: 240, h: 120 }
  const shapes = [{ type: 'frame', bounds: frame }, { type: 'card', bounds: card }, { type: 'arrow', bounds: { x: 700, y: 0, w: 200, h: 10 } }]
  const covered = (rects: Rect[], spot: Rect) => rects.some((r) => hits(spot, r))

  it('a new frame keeps clear of a whole existing frame; arrows never block', () => {
    const b = createBlockers(shapes, 'frame', { x: 100, y: 100 })
    expect(covered(b, { x: 300, y: 250, w: 100, h: 100 })).toBe(true)
    expect(covered(b, { x: 720, y: -20, w: 100, h: 60 })).toBe(false)
  })

  it("a frame the person is not working in blocks a new object wholly: it never lands over the person's frame", () => {
    // Focus (the selection, or the view's middle) outside the frame.
    const b = createBlockers(shapes, 'dataset', { x: 900, y: 200 })
    expect(covered(b, { x: 320, y: 220, w: 200, h: 150 })).toBe(true)
    expect(covered(b, { x: 700, y: 100, w: 200, h: 150 })).toBe(false)
  })

  it('in a frame the person is working in, a new object may go wholly inside, but never across its edge', () => {
    const b = createBlockers(shapes, 'card', { x: 400, y: 300 })
    expect(covered(b, { x: 320, y: 220, w: 200, h: 150 })).toBe(false)
    expect(covered(b, { x: 500, y: 300, w: 200, h: 200 })).toBe(true)
    expect(covered(b, { x: 700, y: 100, w: 200, h: 150 })).toBe(false)
    // The person's card in the frame still blocks.
    expect(covered(b, { x: 100, y: 100, w: 50, h: 50 })).toBe(true)
  })

  it("on a view filled by a frame the person is not in, the spot is clear of the frame (the #232 dataset over 'Q3 plan')", () => {
    const view = { x: -80, y: -60, w: 920, h: 560 }
    const b = createBlockers(shapes, 'dataset', { x: 1200, y: 600 })
    const spot = createSpot({ w: 420, h: 460 }, { view }, b)
    expect(hits(spot, frame)).toBe(false)
  })

  it('a spot inside a frame the person looks into never straddles its edge', () => {
    const view = { x: -80, y: -60, w: 920, h: 560 }
    const b = createBlockers(shapes, 'dataset', { x: 320, y: 210 })
    const spot = createSpot({ w: 420, h: 460 }, { view }, b)
    const wholly = spot.x >= frame.x && spot.y >= frame.y && spot.x + spot.w <= frame.x + frame.w && spot.y + spot.h <= frame.y + frame.h
    expect(wholly || !hits(spot, frame)).toBe(true)
  })
})

describe('the frame a new object placed wholly inside belongs to (homeFrame)', () => {
  const frames = [
    { id: 'outer', bounds: { x: 0, y: 0, w: 1400, h: 700 } },
    { id: 'inner', bounds: { x: 700, y: 100, w: 600, h: 400 } },
    { id: 'other', bounds: { x: 0, y: 900, w: 600, h: 400 } },
  ]
  it('the smallest frame the person is working in that holds the object wholly', () => {
    expect(homeFrame({ x: 760, y: 160, w: 200, h: 60 }, frames, { x: 900, y: 300 })).toBe('inner')
    expect(homeFrame({ x: 100, y: 160, w: 200, h: 60 }, frames, { x: 200, y: 200 })).toBe('outer')
  })
  it('none when the object is outside it, or the person is not working in it', () => {
    expect(homeFrame({ x: 100, y: 800, w: 200, h: 60 }, frames, { x: 200, y: 200 })).toBeUndefined()
    expect(homeFrame({ x: 100, y: 950, w: 200, h: 60 }, frames, { x: 200, y: 200 })).toBeUndefined()
    expect(homeFrame({ x: 100, y: 160, w: 200, h: 60 }, frames, undefined)).toBeUndefined()
  })
})
