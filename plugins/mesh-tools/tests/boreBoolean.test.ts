// SPDX-License-Identifier: AGPL-3.0-only
// Hole size by a boolean (core/boreBoolean): holes and bosses made another
// diameter by cutting material away or adding it — the polygon CAD made
// kept, a blind hole not deepened, a boss not made taller, the mesh closed.
import { beforeAll, describe, expect, it } from 'vitest'
import Module, { type Manifold, type ManifoldToplevel } from 'manifold-3d'
import { findBores } from '../core/bores'
import { resizeBoreBoolean } from '../core/boreBoolean'
import { closedness } from '../core/boolean'
import { tetraVolume6 } from '../../../src/core/geometry/centroid'
import { MessageError } from '../../../src/i18n'

let wasm: ManifoldToplevel
beforeAll(async () => {
  wasm = await Module()
  wasm.setup()
})

interface TestMesh {
  positions: Float32Array
  indices: Uint32Array
  vertexCount: number
}

function meshOf(solid: Manifold): TestMesh {
  const mesh = solid.getMesh()
  const n = mesh.vertProperties.length / mesh.numProp
  const positions = new Float32Array(n * 3)
  for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) positions[v * 3 + k] = mesh.vertProperties[v * mesh.numProp + k]
  return { positions, indices: Uint32Array.from(mesh.triVerts), vertexCount: n }
}

function plate(w: number, d: number, h: number, holes: { r: number; n: number; depth?: number }[]): TestMesh {
  const { Manifold } = wasm
  let solid = Manifold.cube([w, d, h], true).translate([0, 0, h / 2])
  for (const hole of holes) {
    const depth = hole.depth ?? h + 2
    solid = solid.subtract(Manifold.cylinder(depth, hole.r, hole.r, hole.n).translate([0, 0, hole.depth ? h - depth : -1]))
  }
  return meshOf(solid)
}

function volume(m: { positions: Float32Array; indices: Uint32Array }): number {
  let six = 0
  for (let t = 0; t < m.indices.length; t += 3) six += tetraVolume6(m.positions, m.indices[t] * 3, m.indices[t + 1] * 3, m.indices[t + 2] * 3)
  return six / 6
}

/** A regular n-gon's area, its corners `r` from the middle. */
const ngon = (r: number, n: number) => (n / 2) * r * r * Math.sin((2 * Math.PI) / n)

const resize = (m: TestMesh, center: [number, number, number], diameter: number, current?: number) =>
  resizeBoreBoolean(wasm, m.positions, m.indices, m.vertexCount, { center, ...(current ? { diameter: current } : {}) }, diameter)

describe('resizing a bore by a boolean', () => {
  it('cuts a CAD hole open to the new round, the same 48-gon, through and through', () => {
    const m = plate(40, 30, 8, [{ r: 4, n: 48 }])
    const out = resize(m, [0, 0, 4], 9)
    expect(out.report).toMatchObject({ kind: 'hole', mode: 'boolean', to: 9 })
    expect(out.report.from).toBeCloseTo(8, 4)
    expect(closedness(out.indices, out.positions.length / 3)).toMatchObject({ open: 0, bad: 0 })
    expect(volume(m) - volume(out)).toBeCloseTo((ngon(4.5, 48) - ngon(4, 48)) * 8, 2)
    const again = findBores(out.positions, out.indices, out.positions.length / 3).bores
    expect(again).toHaveLength(1)
    expect(again[0].radius).toBeCloseTo(4.5, 4)
    expect(again[0].length).toBeCloseTo(8, 4)
    expect(again[0].sigma).toBeLessThan(1e-4)
  })

  it('fills a hole down with material added, a heptagon still a heptagon', () => {
    const m = plate(20, 20, 5, [{ r: 1.5, n: 7 }])
    const out = resize(m, [0, 0, 2.5], 2.2)
    expect(volume(out) - volume(m)).toBeCloseTo((ngon(1.5, 7) - ngon(1.1, 7)) * 5, 3)
    const again = findBores(out.positions, out.indices, out.positions.length / 3).bores
    expect(again).toHaveLength(1)
    expect(again[0].radius).toBeCloseTo(1.1, 4)
    expect(closedness(out.indices, out.positions.length / 3)).toMatchObject({ open: 0, bad: 0 })
  })

  it('opens a blind hole wider without deepening it', () => {
    const m = plate(30, 30, 10, [{ r: 3, n: 32, depth: 6 }])
    const out = resize(m, [0, 0, 7], 8)
    expect(volume(m) - volume(out)).toBeCloseTo((ngon(4, 32) - ngon(3, 32)) * 6, 2)
    const again = findBores(out.positions, out.indices, out.positions.length / 3).bores
    expect(again).toHaveLength(1)
    expect(again[0].radius).toBeCloseTo(4, 4)
    expect(again[0].length).toBeCloseTo(6, 4)
  })

  it('grows and shrinks a boss without making it taller, its foot joined', () => {
    const { Manifold } = wasm
    const m = meshOf(Manifold.cube([40, 40, 4], true).translate([0, 0, 2]).add(Manifold.cylinder(8, 5, 5, 64).translate([0, 0, 4])))
    for (const d of [12, 7]) {
      const out = resize(m, [0, 0, 8], d)
      expect(out.report.kind).toBe('boss')
      expect(volume(out) - volume(m)).toBeCloseTo((ngon(d / 2, 64) - ngon(5, 64)) * 8, 2)
      const again = findBores(out.positions, out.indices, out.positions.length / 3).bores
      expect(again).toHaveLength(1)
      expect(again[0].radius).toBeCloseTo(d / 2, 4)
      expect(again[0].length).toBeCloseTo(8, 4)
      expect(closedness(out.indices, out.positions.length / 3)).toMatchObject({ open: 0, bad: 0 })
    }
  })

  it('opens a counterbore’s hole, the counterbore left as it was', () => {
    const m = plate(40, 40, 10, [
      { r: 3, n: 48 },
      { r: 6, n: 64, depth: 4 },
    ])
    const out = resize(m, [0, 0, 3], 7, 6)
    const radii = findBores(out.positions, out.indices, out.positions.length / 3).bores.map((b) => b.radius).sort((p, q) => p - q)
    expect(radii).toEqual([expect.closeTo(3.5, 4), expect.closeTo(6, 4)])
    expect(volume(m) - volume(out)).toBeCloseTo((ngon(3.5, 48) - ngon(3, 48)) * 6, 2)
  })

  it('ends a hole made smaller where it runs out into a slanting face, nothing standing proud of it', () => {
    // A plate whose top falls 0.3 along x: z = 8 − 0.3x.
    const { Manifold } = wasm
    const slope = 0.3
    const l = Math.hypot(slope, 1)
    const n: [number, number, number] = [-slope / l, 0, -1 / l]
    const solid = Manifold.cube([40, 30, 12], true).translate([0, 0, 6]).trimByPlane(n, -8 / l).subtract(Manifold.cylinder(20, 4, 4, 48).translate([0, 0, -5]))
    const m = meshOf(solid)
    const top = (p: Float32Array) => {
      let most = -Infinity
      for (let i = 0; i < p.length; i += 3) most = Math.max(most, slope * p[i] + p[i + 2])
      return most
    }
    const [hole] = findBores(m.positions, m.indices, m.vertexCount).bores
    expect(hole.radius).toBeCloseTo(4, 4)
    // Over a round the slanting top averages its height on the axis: 8.
    const shut = resize(m, hole.center, 6, 8)
    expect(top(shut.positions)).toBeLessThan(8 + 1e-4)
    expect(volume(shut) - volume(m)).toBeCloseTo((ngon(4, 48) - ngon(3, 48)) * 8, 2)
    expect(closedness(shut.indices, shut.positions.length / 3)).toMatchObject({ open: 0, bad: 0 })
    const again = findBores(shut.positions, shut.indices, shut.positions.length / 3).bores
    expect(again.map((b) => b.radius)).toEqual([expect.closeTo(3, 4)])

    const opened = resize(m, hole.center, 9, 8)
    expect(volume(m) - volume(opened)).toBeCloseTo((ngon(4.5, 48) - ngon(4, 48)) * 8, 2)
    expect(closedness(opened.indices, opened.positions.length / 3)).toMatchObject({ open: 0, bad: 0 })
  })

  it('adds material only where a hole’s wall is, not across the slot that cuts it', () => {
    const { Manifold } = wasm
    const solid = Manifold.cube([40, 30, 8], true)
      .translate([0, 0, 4])
      .subtract(Manifold.cylinder(10, 4, 4, 48).translate([0, 0, -1]))
      .subtract(Manifold.cube([18, 3, 10]).translate([2, -1.5, -1]))
    const m = meshOf(solid)
    const [hole] = findBores(m.positions, m.indices, m.vertexCount).bores
    expect(hole.sweep).toBeLessThan(330)
    const out = resize(m, hole.center, 7, 8)
    expect(volume(out)).toBeGreaterThan(volume(m) + 1)
    expect(closedness(out.indices, out.positions.length / 3)).toMatchObject({ open: 0, bad: 0 })
    // The slot where it meets the hole: still open.
    const made = new Manifold(new wasm.Mesh({ numProp: 3, vertProperties: out.positions, triVerts: out.indices }))
    const probe = Manifold.cube([0.3, 1, 6]).translate([3.6, -0.5, 1])
    const inSlot = made.intersect(probe)
    expect(inSlot.volume()).toBeLessThan(1e-6)
    for (const x of [made, probe, inSlot]) x.delete()
  })

  it('says when the mesh is not closed, the size the one it has, or nothing is there', () => {
    const m = plate(20, 20, 5, [{ r: 2, n: 32 }])
    expect(() => resize(m, [0, 0, 2.5], 4)).toThrow(MessageError)
    expect(() => resize(m, [8, 8, 2.5], 5)).toThrow(MessageError)
    const open = { ...m, indices: m.indices.slice(3) }
    expect(() => resizeBoreBoolean(wasm, open.positions, open.indices, open.vertexCount, { center: [0, 0, 2.5] }, 5)).toThrow(/not closed/)
  })
})
