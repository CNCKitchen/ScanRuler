// SPDX-License-Identifier: AGPL-3.0-only
// An edge sampled for reading across it (kernelMath.ts finePath): every chord
// within a micron of the curve, more points where it bends, none added where
// it runs straight.
import { describe, expect, it } from 'vitest'
import type { Vec3 } from '../../../src/core/types'
import { finePath, PATH_SAG } from '../core/kernelMath'

/** The most any chord of `path` stands off the curve, by `off` (a point's
 *  distance from the curve), at nine points along each chord. */
function worstSag(path: Float32Array, off: (p: Vec3) => number): number {
  let worst = 0
  for (let i = 3; i < path.length; i += 3) {
    for (let k = 1; k < 10; k++) {
      const p = [0, 1, 2].map((j) => path[i - 3 + j] + ((path[i + j] - path[i - 3 + j]) * k) / 10) as Vec3
      worst = Math.max(worst, off(p))
    }
  }
  return worst
}

/** An arc of radius r over 1.2 rad, climbing 3 mm as it turns, as a
 *  blade's foot on a cone does. */
const arc = (r: number) => (t: number): Vec3 => [r * Math.cos(t * 1.2), r * Math.sin(t * 1.2), 3 * t]

describe('an edge sampled for reading across it', () => {
  it('keeps every chord of an arc within a micron of it, at R40 as at R1.25, from end to end', () => {
    for (const r of [40, 1.25]) {
      const path = finePath(arc(r))
      // Float32 holds a point 40 mm out to a few thousandths of a micron.
      expect(worstSag(path, (p) => Math.abs(Math.hypot(p[0], p[1]) - r))).toBeLessThan(PATH_SAG + 1e-5)
      const ends = [arc(r)(0), arc(r)(1)]
      const last = path.length - 3
      for (let k = 0; k < 3; k++) {
        expect(path[k]).toBeCloseTo(ends[0][k], 5)
        expect(path[last + k]).toBeCloseTo(ends[1][k], 5)
      }
    }
  })

  it('puts more points on each millimetre where the edge bends tighter', () => {
    // A chord of a flat arc of R stands L² / 8R off it: at most 0.57 mm
    // apart at R40, 0.1 mm at R1.25.
    const perMm = (r: number) => finePath((t) => [r * Math.cos(t * 1.2), r * Math.sin(t * 1.2), 0]).length / 3 / (1.2 * r)
    expect(perMm(40)).toBeGreaterThan(1 / 0.57)
    expect(perMm(40)).toBeLessThan(4)
    expect(perMm(1.25)).toBeGreaterThan(3 * perMm(40))
  })

  it('adds nothing to a straight run', () => {
    expect(finePath((t) => [10 * t, 2 * t, -t]).length).toBe(17 * 3)
  })
})
