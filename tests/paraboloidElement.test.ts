// SPDX-License-Identifier: AGPL-3.0-only
// The paraboloid as an element rather than a fit: how it is read out, moved,
// scaled, referenced from, and what a click's seed reads against it.
import { describe, expect, it } from 'vitest'
import { computeDatumAlignment, transformFit } from '../src/core/alignment'
import { rigidFromAxisAngle } from '../src/core/deviation/rigid'
import { providesRole, refAxis, refPoint, roleOf } from '../src/core/elements/refs'
import { isOrientable, orientFit } from '../src/core/elements/orient'
import { focusOf, paraboloidOfFit } from '../src/core/fit/paraboloid'
import { seedOff } from '../src/core/fit/seedOff'
import { scaleFit } from '../src/core/scanScale'
import { buildSummary, formatDetail, formatPrimary } from '../src/core/summary'
import type { ParaboloidFit } from '../src/core/types'

const para: ParaboloidFit = {
  kind: 'paraboloid', center: [1, 2, 3], axis: [0, 0, 1], focalLength: 10, diameter: 40, depth: 10,
  sigma: 0.02, usedPoints: 900, regionSize: 1000, formError: 0.2,
}

describe('a paraboloid element', () => {
  it('reads out its focal length and the size of the region fitted, in the display units', () => {
    expect(formatPrimary(para)).toBe('f 10.000 mm')
    expect(formatDetail(para)).toMatch(/vertex R 20\.000 mm · over the fitted region Ø 40\.000 mm × 10\.000 mm deep · 900 of 1,000 points/)
    expect(formatDetail(para, 'in')).toMatch(/vertex R 0\.7874 in/)
    expect(formatPrimary(para, 'in')).toBe('f 0.3937 in')
  })

  it('is summarised with f, the vertex radius R = 2f and the extent over the fitted region', () => {
    const text = buildSummary('scan.stl', [{ id: 1, name: 'Paraboloid 1', kind: 'paraboloid', source: { type: 'fitted', seeds: [], settings: { method: 'gaussian', sigma: 3 } }, fit: para }], [])
    expect(text).toContain('focal length (vertex → focus): 10.0000 mm')
    expect(text).toContain('vertex radius of curvature, R = 2f: 20.0000 mm')
    expect(text).toContain('focus: (1.0000, 2.0000, 13.0000)')
    expect(text).toContain('over the fitted region: diameter 40.0000 mm, depth 10.0000 mm')
  })

  it('is its vertex as a point and its axis as an axis, and can be aligned by it', () => {
    expect(providesRole('paraboloid', 'point')).toBe(true)
    expect(providesRole('paraboloid', 'axis')).toBe(true)
    expect(roleOf('paraboloid')).toBe('axis')
    expect(refPoint(para)).toEqual([1, 2, 3])
    expect(refAxis(para)).toEqual({ origin: [1, 2, 3], dir: [0, 0, 1], halfLength: 10 })
    expect(isOrientable(para)).toBe(true)
  })

  it('turns with a rigid motion and grows with the scan, its focus with it', () => {
    const turned = transformFit(para, rigidFromAxisAngle([1, 0, 0], Math.PI / 2)) as ParaboloidFit
    expect(turned.focalLength).toBe(10)
    expect(turned.axis[1]).toBeCloseTo(-1, 9)
    expect(focusOf(paraboloidOfFit(turned))[1]).toBeCloseTo(-3 - 10 + 0, 9) // vertex y = −3, then f along −Y
    const big = scaleFit(para, 2) as ParaboloidFit
    expect([big.focalLength, big.diameter, big.depth, big.sigma]).toEqual([20, 80, 20, 0.04])
    expect(big.center).toEqual([2, 4, 6])
  })

  it('reads a seed off the paraboloid: how far, and how far its normal turns', () => {
    // On the surface at ρ = 15, z = 5.625 above the vertex: off by nothing,
    // with the surface's own normal there (0.6, 0, −0.8) turned by nothing.
    const on = seedOff(para, [16, 2, 3 + 5.625], [0.6, 0, -0.8])!
    expect(on.offMm).toBeCloseTo(0, 6)
    expect(on.deg).toBeCloseTo(0, 3)
    // The same point with a normal square to the axis.
    expect(seedOff(para, [16, 2, 3 + 5.625], [1, 0, 0])!.deg).toBeCloseTo(53.13, 1)
  })
})

describe('a paraboloid as a datum and as something to orient', () => {
  const tilted: ParaboloidFit = { ...para, axis: [0, 0.6, -0.8] }

  it('gives its opening axis as a datum direction, whichever way it points', () => {
    for (const axis of [[0, 0, 1], [0, 0, -1], [0.6, 0, 0.8], [1, 0, 0]] as const) {
      const rigid = computeDatumAlignment({ fit: { ...para, axis: [...axis] }, axis: 'z+' }, null, null)
      const m = rigid.r
      // The rigid carries the axis onto +Z.
      const z = m[6] * axis[0] + m[7] * axis[1] + m[8] * axis[2]
      expect(z).toBeCloseTo(1, 9)
    }
  })

  it('is turned onto a reference direction about its vertex, nothing measured changing', () => {
    const out = orientFit(tilted, { normal: [0, 0, 1] }, 'normal')
    expect(out.deviationDeg).toBeCloseTo(36.87, 1)
    const f = out.fit as ParaboloidFit
    expect(f.center).toEqual(tilted.center)
    expect(Math.abs(f.axis[2])).toBeCloseTo(1, 9)
    expect(f.focalLength).toBe(tilted.focalLength)
    expect(f.sigma).toBe(tilted.sigma)
  })
})
