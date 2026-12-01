import { describe, expect, it } from 'vitest'
import { commentSpot, underStart } from '../src/comment-spot'

const view = { x: 0, y: 0, w: 1200, h: 800 }
const card = { w: 300, h: 72 }

describe('commentSpot (a comment or question about cards opens where it can be seen)', () => {
  it('keeps the card right of its targets while that spot is in view', () => {
    const right = { x: 500, y: 100, ...card }, under = { x: 200, y: 300, ...card }
    expect(commentSpot(right, under, view)).toBe(right)
  })

  it('goes under the targets when the right spot is past the window edge and under is in view', () => {
    const right = { x: 1100, y: 100, ...card }, under = { x: 850, y: 300, ...card }
    expect(commentSpot(right, under, view)).toBe(under)
  })

  it('takes whichever spot needs the smaller pan when neither is in view', () => {
    const right = { x: 1100, y: 100, ...card }, under = { x: 850, y: 760, ...card }
    expect(commentSpot(right, under, view)).toBe(under)
    const farUnder = { x: 850, y: 2000, ...card }
    expect(commentSpot(right, farUnder, view)).toBe(right)
  })

  it('on a phone, whose visible board is narrower than the card, goes under rather than far right', () => {
    const phone = { x: 80, y: 104, w: 286, h: 650 }
    const right = { x: 600, y: 300, ...card }, under = { x: 80, y: 420, ...card }
    expect(commentSpot(right, under, phone)).toBe(under)
  })

  it('keeps right on a tie', () => {
    const right = { x: 1000, y: 100, ...card }, under = { x: 100, y: 828, ...card }
    expect(commentSpot(right, under, view)).toBe(right)
  })

  it('stays right when there is no view (agents, tests)', () => {
    const right = { x: 5000, y: 100, ...card }, under = { x: 0, y: 300, ...card }
    expect(commentSpot(right, under)).toBe(right)
  })

  it('counts a spot cut by the window edge as out of view', () => {
    const right = { x: 950, y: 100, ...card }, under = { x: 600, y: 300, ...card }
    expect(commentSpot(right, under, view)).toBe(under)
  })
})

describe('underStart (where the card under the targets starts)', () => {
  it('starts at the targets left edge', () => {
    expect(underStart({ x: 300, maxX: 560, maxY: 400 }, card.w, view)).toEqual({ x: 300, y: 440 })
  })

  it('is pulled left so it ends inside the view right edge', () => {
    expect(underStart({ x: 1000, maxX: 1180, maxY: 400 }, card.w, view)).toEqual({ x: 900, y: 440 })
  })

  it('is never pulled left of the targets without a view', () => {
    expect(underStart({ x: 1000, maxX: 1180, maxY: 400 }, card.w)).toEqual({ x: 1000, y: 440 })
  })
})
