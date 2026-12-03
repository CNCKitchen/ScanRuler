// SPDX-License-Identifier: AGPL-3.0-only
// A cylinder fitted with its known diameter held: on a wall scanned over part
// of its round, a surface reading a little off towards the edges of the arc
// drags the free fit's axis across it several times as far, and holding the
// diameter keeps it where it belongs — the cylinder's counterpart of
// sphereKnownDiameter.test.ts.
import { describe, expect, it } from 'vitest'
import { fitCylinderClipped } from '../src/core/fit/cylinder'
import { FitError } from '../src/core/fit/errors'
import { fitCylinderFromSeed, fitCylinderOnSelection } from '../src/core/fit/fitCylinderFromSeed'
import { buildMeshGraph } from '../src/core/geometry/buildGraph'
import type { Cylinder, FitSettings, MeshGraph } from '../src/core/types'
import { allIndices, cylinderMesh } from './helpers'

const R = 3

/** An arc of `arcDeg` round +X on a cylinder of radius R about Z through the
 *  origin, 20 mm long, reading `edgeMm` outside the wall at the arc's edges
 *  and rising to it quadratically from the middle. */
function arc(arcDeg: number, edgeMm: number): Float32Array {
  const across = 81
  const along = 40
  const out = new Float32Array(across * along * 3)
  let w = 0
  for (let i = 0; i < across; i++) {
    const s = (i / (across - 1)) * 2 - 1
    const a = ((arcDeg / 2) * Math.PI * s) / 180
    const r = R + edgeMm * s * s
    for (let j = 0; j < along; j++) {
      out[w++] = r * Math.cos(a)
      out[w++] = r * Math.sin(a)
      out[w++] = -10 + (20 * j) / (along - 1)
    }
  }
  return out
}

/** How far the axis passes from the true one (Z through the origin), at z = 0. */
function axisOff(c: Cylinder): number {
  const t = -c.pz / c.az
  return Math.hypot(c.px + t * c.ax, c.py + t * c.ay)
}

describe('cylinder fit with a known diameter', () => {
  it('keeps the axis of a 70° arc where the free fit lets it run', () => {
    const pts = arc(70, 0.01)
    const idx = allIndices(pts.length / 3)
    const start: Cylinder = { px: 0.2, py: 0, pz: 0, ax: 0, ay: 0, az: 1, r: R }
    const free = fitCylinderClipped(pts, idx, start, 0)!
    const held = fitCylinderClipped(pts, idx, start, 0, R)!
    expect(axisOff(free.cylinder)).toBeGreaterThan(0.05)
    expect(held.cylinder.r).toBe(R)
    expect(axisOff(held.cylinder)).toBeLessThan(0.01)
    // And it says what the points give free: the same fit as above.
    expect(held.free!.r).toBeCloseTo(free.cylinder.r, 5)
    expect(free.free).toBeUndefined()
  })

  const SETTINGS: FitSettings = { method: 'gaussian', sigma: 3 }
  const pin = (): MeshGraph => buildMeshGraph({ kind: 'soup', positions: cylinderMesh(5, 30, 64, 24).positions })
  const wall = (g: MeshGraph) => {
    const out: number[] = []
    for (let v = 0; v < g.vertexCount; v++) {
      const x = g.positions[v * 3], y = g.positions[v * 3 + 1], z = g.positions[v * 3 + 2]
      if (Math.abs(z) < 14 && x > 1 && Math.abs(Math.hypot(x, y) - 5) < 0.01) out.push(v)
    }
    return Uint32Array.from(out)
  }

  it('holds it from a click and from a marked surface, and reports the free diameter and the shift', () => {
    const g = pin()
    const side = wall(g)
    const marked = fitCylinderOnSelection(g, side, { ...SETTINGS, knownDiameter: 10.1 })
    expect(marked.radius).toBe(5.05)
    expect(marked.held!.freeDiameter).toBeGreaterThan(9.9)
    expect(marked.held!.freeDiameter).toBeLessThan(10.01)
    expect(marked.held!.shift).toBeGreaterThan(0)
    // The wider pin held on the same side sits further back from it.
    expect(marked.center[0]).toBeLessThan(0)

    const clicked = fitCylinderFromSeed(g, [side[0]], { ...SETTINGS, knownDiameter: 10 })
    expect(clicked.radius).toBe(5)
    expect(clicked.held).toBeDefined()
    expect(fitCylinderFromSeed(g, [side[0]], SETTINGS).held).toBeUndefined()
  })

  it('refuses a diameter the surface plainly is not', () => {
    const g = pin()
    const side = wall(g)
    expect(() => fitCylinderOnSelection(g, side, { ...SETTINGS, knownDiameter: 14 })).toThrow(FitError)
    expect(() => fitCylinderOnSelection(g, side, { ...SETTINGS, knownDiameter: 14 })).toThrow(/known Ø 14\.000/)
    expect(() => fitCylinderFromSeed(g, [side[0]], { ...SETTINGS, knownDiameter: 14 })).toThrow(/known Ø 14\.000/)
  })
})
