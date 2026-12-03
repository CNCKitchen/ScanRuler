// SPDX-License-Identifier: AGPL-3.0-only
// Where a pinned reading's callout stands around its spot: clear of the spot
// itself, of the other callouts and of the other pins' spots, on the stage,
// and where it stood before for as long as that stays free.
import { describe, expect, it } from 'vitest'
import { calloutPath, layoutCallouts, pointerSide, type Box } from '../src/viewer/pinCallout'

const covers = (b: Box, x: number, y: number) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1
const meet = (a: Box, b: Box) => Math.min(a.x1, b.x1) > Math.max(a.x0, b.x0) && Math.min(a.y1, b.y1) > Math.max(a.y0, b.y0)

describe('pin callouts', () => {
  it('stand off the spot, above and to the right by preference', () => {
    const [{ box }] = layoutCallouts([{ x: 400, y: 300, w: 80, h: 20 }], [], 1000, 800)
    expect(covers(box, 400, 300)).toBe(false)
    expect(box.x0).toBeGreaterThan(400)
    expect(box.y1).toBeLessThan(300)
  })

  it('keep clear of each other and of every spot when the pins crowd', () => {
    const spots = [
      { x: 400, y: 300, w: 80, h: 20 },
      { x: 410, y: 305, w: 80, h: 20 },
      { x: 395, y: 312, w: 80, h: 20 },
      { x: 420, y: 290, w: 80, h: 20 },
    ]
    const out = layoutCallouts(spots, [], 1000, 800)
    for (let i = 0; i < out.length; i++) {
      for (const s of spots) expect(covers(out[i].box, s.x, s.y)).toBe(false)
      for (let j = i + 1; j < out.length; j++) expect(meet(out[i].box, out[j].box)).toBe(false)
    }
  })

  it('turn inward at the edge of the stage', () => {
    const [{ box }] = layoutCallouts([{ x: 995, y: 5, w: 80, h: 20 }], [], 1000, 800)
    expect(box.x0).toBeGreaterThanOrEqual(0)
    expect(box.x1).toBeLessThanOrEqual(1000)
    expect(box.y0).toBeGreaterThanOrEqual(0)
  })

  it('stay where they stood while that place is free', () => {
    const [first] = layoutCallouts([{ x: 400, y: 300, w: 80, h: 20 }], [{ x0: 405, y0: 250, x1: 520, y1: 299 }], 1000, 800)
    const [again] = layoutCallouts([{ x: 401, y: 300, w: 80, h: 20, before: first.place }], [], 1000, 800)
    expect(again.place).toBe(first.place)
  })

  it('draw the box and its pointer as one closed outline, ending on the spot', () => {
    for (const [x, y] of [[-10, -15], [90, 10], [40, 40], [-20, 10]]) {
      const d = calloutPath(x, y, 80, 20)
      expect(d.match(/M/g)).toHaveLength(1)
      expect(d.endsWith('Z')).toBe(true)
      expect(d).toContain(`L${x},${y}`)
    }
  })

  it('keep the pointer on one side while the spot slides past a corner', () => {
    // Place 5 is below and to the right of the spot: the pointer leaves the
    // top for every spot off the box's top-left corner, however far to the
    // side of it the spot has turned.
    const place = 5
    expect(pointerSide(place)).toBe('top')
    for (const [x, y] of [[-14, -14], [-20, -10], [-10, -20], [-30, -2]]) {
      const d = calloutPath(x, y, 80, 20, pointerSide(place))
      // Both ends of the pointer lie on the top edge, y = 0.5.
      expect(d).toMatch(new RegExp(`L[\\d.]+,0\\.5L${x},${y}L[\\d.]+,0\\.5`))
    }
  })
})
