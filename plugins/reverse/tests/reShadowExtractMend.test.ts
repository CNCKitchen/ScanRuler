// SPDX-License-Identifier: AGPL-3.0-only
// A shadow's outline as a scan gives it, not as a drawing would: pinholes
// where markers let the light through, a hair's gap between two pieces, a
// piece of nothing, a spike out and back, a loop pinched to a point, holes
// that touch each other or the outline. Extract leaves out the holes under
// minHole, and the rest still stands as one closed block — mended, and the
// step saying what was mended.

import { describe, expect, it } from 'vitest'
import type { ShadowLoop, ShadowShape } from '../../../src/core/section/shadow'
import { Builder } from '../core/build'
import type { Feature } from '../core/features'
import { ReKernel } from '../core/kernel'
import { findRegions } from '../core/regions'
import { resolveFeatures } from '../core/resolve'
import { XY } from './reKit'

const kernelPromise = ReKernel.load()

type P = [number, number]
/** A loop of lines through the points, counter-clockwise for an outer. */
const poly = (pts: P[], hole = false): ShadowLoop => ({ hole, pieces: pts.map((p, i) => ({ kind: 'line' as const, from: p, to: pts[(i + 1) % pts.length] })) })
/** A square, run clockwise when it is a hole. */
const square = (x: number, y: number, s: number, hole = false) =>
  poly(hole ? [[x, y], [x, y + s], [x + s, y + s], [x + s, y]] : [[x, y], [x + s, y], [x + s, y + s], [x, y + s]], hole)
const THICK = 5
const shape = (loops: ShadowLoop[]): ShadowShape => ({
  loops,
  area: 0,
  play: 0,
  tolerance: 0.1,
  smoothDeg: 0,
  margin: { min: 0, max: 0.1 },
  cell: 0.05,
  widened: false,
  extent: { min: 0, max: THICK },
  frame: XY,
})

async function extract(sh: ShadowShape, minHole?: number) {
  const sections = [{ id: 7, name: 'Shadow', kind: 'shadow' as const, frame: XY, cut: { shadow: sh } }]
  const features: Feature[] = [{ id: 1, kind: 'extract', name: 'Block', section: 7, thickness: 2, op: 'new', visible: true, ...(minHole !== undefined ? { minHole } : {}) }]
  const steps = resolveFeatures(features, { sections, elements: [], modelCenter: [0, 0, 0] }, (f) => findRegions(f.sketch))
  const builder = new Builder(await kernelPromise)
  try {
    const built = await builder.build(steps, () => undefined)
    const r = built.results[0] as { status: string; message?: string; warning?: string }
    const volume = built.bodies.reduce((s, b) => s + b.volume, 0)
    return { status: r.status, message: r.message, warning: r.warning ?? '', closed: built.bodies.every((b) => b.closed), bodies: built.bodies.length, volume }
  } finally {
    builder.dispose()
  }
}

describe('a shadow with the pinholes a scan leaves', () => {
  // A 40 × 20 outline round a Ø8 hole that is the part's, and three 1 × 1
  // see-throughs where scanning markers were.
  const loops = (): ShadowLoop[] => [
    square(0, 0, 40),
    { hole: true, pieces: [{ kind: 'circle', center: [20, 20], radius: 4 }] },
    square(5, 5, 1, true),
    square(30, 8, 1, true),
    square(10, 33, 1, true),
  ]
  const big = Math.PI * 16

  it('stands every hole through by default', async () => {
    const r = await extract(shape(loops()))
    expect(r.status, r.message).toBe('ok')
    expect(r.volume).toBeCloseTo((1600 - big - 3) * THICK, 1)
  })

  it('leaves out the holes smaller than a circle minHole across, and says how many', async () => {
    const r = await extract(shape(loops()), 3)
    expect(r.status, r.message).toBe('ok')
    expect(r.volume).toBeCloseTo((1600 - big) * THICK, 1)
    expect(r.warning).toMatch(/3 holes smaller than a Ø3 mm circle/)
  })
})

describe('a shadow whose loops a single face cannot hold', () => {
  const cases: [string, ShadowLoop[], number, RegExp][] = [
    // A hair's gap where two pieces should meet.
    ['a gap between two pieces', [{ hole: false, pieces: square(0, 0, 20).pieces.map((p, i) => (i === 3 ? { ...p, from: [0, 20.002] as P } : p)) }], 400, /gap/],
    // A piece a thousandth of a millimetre long.
    ['a piece of nothing', [poly([[0, 0], [20, 0], [20, 20], [10, 20], [10.0001, 20], [0, 20]])], 400, /piece/],
    // Out along a line and straight back.
    ['a spike out and back', [poly([[0, 0], [20, 0], [20, 20], [10, 20], [10, 25], [10, 20], [0, 20]])], 400, /spike/],
    // Two lobes meeting at one corner.
    ['a loop pinched to a point', [poly([[0, 0], [10, 0], [10, 10], [20, 10], [20, 20], [10, 20], [10, 10], [0, 10]])], 200, /pinched/],
    ['a hole touching the outline', [square(0, 0, 20), square(0, 5, 5, true)], 375, /hole/],
    ['two holes touching', [square(0, 0, 20), square(2, 2, 5, true), square(7, 2, 5, true)], 350, /hole/],
    ['two holes overlapping', [square(0, 0, 20), square(2, 2, 5, true), square(6, 2, 5, true)], 355, /hole/],
  ]
  for (const [name, loops, area, said] of cases) {
    it(`builds closed with ${name}, and says what was mended`, async () => {
      const r = await extract(shape(loops))
      expect(r.status, r.message).toBe('ok')
      expect(r.closed).toBe(true)
      expect(r.volume).toBeCloseTo(area * THICK, 1)
      expect(r.warning).toMatch(said)
    })
  }
})
