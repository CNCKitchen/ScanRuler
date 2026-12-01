// SPDX-License-Identifier: AGPL-3.0-only
// Smart scale: a part scaled down, the walls the scale took under a limit
// thickened back to it and no others — a plate keeps its outline and comes
// out as thick as the limit, a hollow box keeps its outside when its walls
// grow on the hidden side, a wall thin before the scale keeps the thickness
// it had, and two walls with a narrow gap between them grow away from it.

import { beforeAll, describe, expect, it } from 'vitest'
import Module, { type ManifoldToplevel } from 'manifold-3d'
import { closedness } from '../core/boolean'
import { signedVolume } from '../core/hollow'
import { loadSimplifier } from '../core/reduce'
import { limitAcross, smartScaleMesh, wallTarget, type SmartScaleSettings } from '../core/smartScale'

let wasm: ManifoldToplevel
let simplifier: Awaited<ReturnType<typeof loadSimplifier>>
beforeAll(async () => {
  wasm = await Module()
  wasm.setup()
  simplifier = await loadSimplifier()
})

interface Mesh {
  positions: Float32Array
  indices: Uint32Array
}

/** Boxes, each from `lo` to `hi`, wound outward — or inward, a cavity — as
 *  one mesh. */
function boxes(...list: { lo: number[]; hi: number[]; inward?: boolean }[]): Mesh {
  const p: number[] = []
  const t: number[] = []
  for (const { lo, hi, inward } of list) {
    const b = p.length / 3
    for (let k = 0; k < 8; k++) p.push(k & 1 ? hi[0] : lo[0], k & 2 ? hi[1] : lo[1], k & 4 ? hi[2] : lo[2])
    const quads = [
      [0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5],
    ]
    for (const [a, c, d, e] of quads) {
      const tri = [[a, c, d], [a, d, e]]
      for (const [x, y, z] of tri) t.push(...(inward ? [b + x, b + z, b + y] : [b + x, b + y, b + z]))
    }
  }
  return { positions: new Float32Array(p), indices: new Uint32Array(t) }
}

const run = (mesh: Mesh, settings: Partial<SmartScaleSettings>) =>
  smartScaleMesh(
    wasm,
    mesh.positions,
    mesh.indices,
    mesh.positions.length / 3,
    { factor: 0.25, minWall: 0.8, minTopBottom: 0.8, grow: 'both', about: [0, 0, 0], ...settings },
    simplifier,
  )

function extent(positions: Float32Array): { lo: number[]; hi: number[] } {
  const lo = [Infinity, Infinity, Infinity]
  const hi = [-Infinity, -Infinity, -Infinity]
  for (let v = 0; v < positions.length / 3; v++) {
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k], positions[v * 3 + k])
      hi[k] = Math.max(hi[k], positions[v * 3 + k])
    }
  }
  return { lo, hi }
}

/** How many pieces a mesh is in, joined through shared vertices. */
function pieces(indices: Uint32Array, vertexCount: number): number {
  const root = Int32Array.from({ length: vertexCount }, (_, i) => i)
  const find = (v: number): number => (root[v] === v ? v : (root[v] = find(root[v])))
  for (let i = 0; i < indices.length; i += 3) {
    root[find(indices[i + 1])] = find(indices[i])
    root[find(indices[i + 2])] = find(indices[i])
  }
  const used = new Set<number>()
  for (const v of indices) used.add(find(v))
  return used.size
}

describe('the rule a wall is held to', () => {
  it('ends as scaled, at the limit, or as thick as it was', () => {
    // Thick enough after the scale: as it is.
    expect(wallTarget(1, 0.25, 0.8)).toBe(1)
    // Taken under by the scale: the limit.
    expect(wallTarget(0.3, 0.25, 0.8)).toBe(0.8)
    // Under the limit before the scale — 0.6 then — kept at 0.6.
    expect(wallTarget(0.15, 0.25, 0.8)).toBeCloseTo(0.6, 12)
  })

  it('takes the wall limit across a standing wall, the top and bottom one across a lying one', () => {
    expect(limitAcross(0, 0.8, 0.6)).toBe(0.8)
    expect(limitAcross(1, 0.8, 0.6)).toBe(0.6)
    expect(limitAcross(-1, 0.8, 0.6)).toBe(0.6)
    expect(limitAcross(Math.SQRT1_2, 0.8, 0.6)).toBeCloseTo(0.7, 12)
  })
})

describe('smart scale', () => {
  it('scales a plate and thickens it to the limit, half each way, its outline kept', () => {
    // 40 × 40 × 1.2 mm: at a quarter, 10 × 10 × 0.3 — to be 0.8.
    const r = run(boxes({ lo: [0, 0, 0], hi: [40, 40, 1.2] }), {})
    const { lo, hi } = extent(r.positions)
    expect(lo[0]).toBeCloseTo(0, 2)
    expect(lo[1]).toBeCloseTo(0, 2)
    expect(hi[0]).toBeCloseTo(10, 2)
    expect(hi[1]).toBeCloseTo(10, 2)
    expect(hi[2] - lo[2]).toBeCloseTo(0.8, 2)
    expect((lo[2] + hi[2]) / 2).toBeCloseTo(0.15, 2)
    expect(closedness(r.indices, r.positions.length / 3)).toEqual({ open: 0, bad: 0 })
    // 10 × 10 × 0.8 — less the half cell the growth stops short of the rim
    // by.
    expect(signedVolume(r.positions, r.indices)).toBeGreaterThan(78)
    expect(signedVolume(r.positions, r.indices)).toBeLessThan(80.1)
    expect(r.report.thickened).toBe(4)
    expect(r.report.short).toBe(0)
    expect(r.report.thinnestScaled).toBeCloseTo(0.3, 5)
  })

  it('holds a lying sheet to the top and bottom limit', () => {
    const r = run(boxes({ lo: [0, 0, 0], hi: [40, 40, 1.2] }), { minWall: 1.2, minTopBottom: 0.6 })
    const { lo, hi } = extent(r.positions)
    expect(hi[2] - lo[2]).toBeCloseTo(0.6, 2)
  })

  it('keeps a wall that was under the limit before the scale as thick as it was', () => {
    // 0.6 mm thick at the start, under the 0.8 limit: a quarter of it is
    // 0.15, and it ends 0.6 again, not 0.8.
    const r = run(boxes({ lo: [0, 0, 0], hi: [40, 40, 0.6] }), {})
    const { lo, hi } = extent(r.positions)
    expect(hi[2] - lo[2]).toBeCloseTo(0.6, 2)
    expect(r.report.keptThin).toBe(4)
  })

  it('only scales a part scaled up, or one with walls thick enough', () => {
    const up = run(boxes({ lo: [0, 0, 0], hi: [40, 40, 1.2] }), { factor: 2 })
    expect(extent(up.positions).hi).toEqual([80, 80, 2.4].map((x) => expect.closeTo(x, 5)))
    expect(up.report.thickened).toBe(0)
    const thick = run(boxes({ lo: [0, 0, 0], hi: [40, 40, 8] }), {})
    expect(thick.report.thickened).toBe(0)
    expect(thick.indices.length).toBe(36)
  })

  it('grows a hollow box’s walls on the inside, keeping its outside', () => {
    // A 40 mm cube with a 1.2 mm wall all round: 10 mm with a 0.3 mm wall at
    // a quarter, the cavity 9.4 mm — to be 8.4 with the walls at 0.8.
    const box = boxes({ lo: [0, 0, 0], hi: [40, 40, 40] }, { lo: [1.2, 1.2, 1.2], hi: [38.8, 38.8, 38.8], inward: true })
    const r = run(box, { grow: 'hidden' })
    const { lo, hi } = extent(r.positions)
    expect(lo).toEqual([0, 0, 0].map((x) => expect.closeTo(x, 2)))
    expect(hi).toEqual([10, 10, 10].map((x) => expect.closeTo(x, 2)))
    expect(signedVolume(r.positions, r.indices)).toBeCloseTo(1000 - 8.4 ** 3, -1)
    // The same box grown both ways comes out larger.
    const both = run(box, { grow: 'both' })
    expect(extent(both.positions).hi[0]).toBeCloseTo(10.25, 1)
  })

  it('grows two walls a narrow gap apart away from the gap, which stays open', () => {
    // Two 1.2 mm plates 0.8 mm apart: at a quarter, 0.3 mm plates 0.2 mm
    // apart. Each needs 0.5 more; next to the gap there is room for a
    // little, the rest goes on the far side.
    const pair = boxes({ lo: [0, 0, 0], hi: [40, 40, 1.2] }, { lo: [0, 0, 2], hi: [40, 40, 3.2] })
    const r = run(pair, {})
    expect(r.report.short).toBe(0)
    expect(pieces(r.indices, r.positions.length / 3)).toBe(2)
    const v = signedVolume(r.positions, r.indices)
    expect(v).toBeGreaterThan(156)
    expect(v).toBeLessThan(160.1)
    // The gap between them is still there, if narrower.
    const { lo, hi } = extent(r.positions)
    expect(hi[2] - lo[2]).toBeGreaterThan(1.6)
  })

  it('says the mesh must be closed when a wall has to grow', () => {
    const open = boxes({ lo: [0, 0, 0], hi: [40, 40, 1.2] })
    const cut = { positions: open.positions, indices: open.indices.slice(0, open.indices.length - 6) }
    expect(() => run(cut, {})).toThrow(/closed.*Fill holes/)
  })
})
