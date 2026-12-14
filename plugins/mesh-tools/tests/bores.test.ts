// SPDX-License-Identifier: AGPL-3.0-only
// Hole size: the round holes and bosses of a part found — as a CAD export
// meshes them, a heptagon as OpenSCAD makes a small hole, and as a scanner
// sees them — and one made larger or smaller across, the mesh as closed as it
// was, nothing pushed through anything, and the size that does not fit
// refused with the one that does.

import { beforeAll, describe, expect, it } from 'vitest'
import Module, { type Manifold, type ManifoldToplevel } from 'manifold-3d'
import { findBores, pickBore, resizeBore, type Bore } from '../core/bores'
import { closedness } from '../core/boolean'
import { densifyMesh } from '../core/densify'
import { newCrossings, trianglesCross } from '../core/crossings'
import { resizeBoreBoolean } from '../core/boreBoolean'
import { computeVertexNormals } from '../../../src/core/geometry/normals'
import { tetraVolume6 } from '../../../src/core/geometry/centroid'
import { english, MessageError } from '../../../src/i18n'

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

/** A plate `w` × `d` × `h`, its top face at z = h, with holes through it. */
function plate(w: number, d: number, h: number, holes: { x: number; y: number; r: number; n: number; depth?: number }[]): TestMesh {
  const { Manifold } = wasm
  let solid = Manifold.cube([w, d, h], true).translate([0, 0, h / 2])
  for (const hole of holes) {
    const depth = hole.depth ?? h + 2
    const cut = Manifold.cylinder(depth, hole.r, hole.r, hole.n).translate([hole.x, hole.y, hole.depth ? h - depth : -1])
    solid = solid.subtract(cut)
  }
  return meshOf(solid)
}

function volume(m: TestMesh): number {
  let six = 0
  for (let t = 0; t < m.indices.length; t += 3) six += tetraVolume6(m.positions, m.indices[t] * 3, m.indices[t + 1] * 3, m.indices[t + 2] * 3)
  return six / 6
}

/** The mesh as a scanner might see it: cut down to `edge` and every vertex
 *  scattered along its normal by up to `noise` — a CAD export's slivers
 *  cut down, needles every one, as a scanner never makes them. */
function scanned(m: TestMesh, edge: number, noise: number, seed = 7): TestMesh {
  const dense = densifyMesh(m.positions, m.indices, m.vertexCount, edge)
  return scatter({ positions: dense.positions.slice(), indices: dense.indices, vertexCount: dense.positions.length / 3 }, noise, seed)
}

/** A round plate `h` thick from `inner` out to `outer`, a hole through its
 *  middle, meshed as a scanner's software does — triangles near even, about
 *  `edge` across at the hole — and scattered by `noise`. */
function scannedRing(inner: number, outer: number, h: number, edge: number, noise: number, seed = 7): TestMesh {
  const around = Math.round((2 * Math.PI * inner) / edge)
  const grow = 1 + (2 * Math.PI) / around
  // The profile, (r, z), round once: up the hole, out over the top, down
  // the outside, in under the bottom.
  const profile: [number, number][] = []
  const rise = (r: number, from: number, to: number) => {
    const steps = Math.max(1, Math.round(Math.abs(to - from) / ((2 * Math.PI * r) / around)))
    for (let i = 0; i < steps; i++) profile.push([r, from + ((to - from) * i) / steps])
  }
  const radii: number[] = []
  for (let r = inner; r < outer; r *= grow) radii.push(r)
  const scale = (outer - inner) / (radii[radii.length - 1] * grow - inner)
  const rings = radii.map((r) => inner + (r - inner) * scale)
  rise(inner, 0, h)
  for (const r of rings) profile.push([r, h])
  rise(outer, h, 0)
  for (let i = rings.length - 1; i >= 0; i--) profile.push([i === 0 ? inner : rings[i], 0])
  profile.pop()
  const P = profile.length
  const positions = new Float32Array(P * around * 3)
  for (let i = 0; i < P; i++) {
    for (let j = 0; j < around; j++) {
      const a = (2 * Math.PI * (j + (i % 2) * 0.5)) / around
      const v = (i * around + j) * 3
      positions[v] = profile[i][0] * Math.cos(a)
      positions[v + 1] = profile[i][0] * Math.sin(a)
      positions[v + 2] = profile[i][1]
    }
  }
  const indices: number[] = []
  for (let i = 0; i < P; i++) {
    const n = (i + 1) % P
    for (let j = 0; j < around; j++) {
      const a = i * around + j, b = i * around + ((j + 1) % around)
      const c = n * around + j, d = n * around + ((j + 1) % around)
      // Staggered rings: odd ones turned half a step.
      if (i % 2 === 0) indices.push(a, b, c, b, d, c)
      else indices.push(a, b, d, a, d, c)
    }
  }
  const m = { positions, indices: Uint32Array.from(indices), vertexCount: P * around }
  if (volume(m) < 0) for (let t = 0; t < m.indices.length; t += 3) [m.indices[t + 1], m.indices[t + 2]] = [m.indices[t + 2], m.indices[t + 1]]
  return scatter(m, noise, seed)
}

function scatter(m: TestMesh, noise: number, seed: number): TestMesh {
  const positions = m.positions
  const normals = computeVertexNormals(positions, m.indices)
  let s = seed
  const rand = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 0x100000000
  }
  for (let v = 0; v < positions.length / 3; v++) {
    const d = (rand() + rand() + rand() - 1.5) * noise
    for (let k = 0; k < 3; k++) positions[v * 3 + k] += normals[v * 3 + k] * d
  }
  return { positions, indices: m.indices, vertexCount: positions.length / 3 }
}

const holes = (b: Bore[]) => b.filter((x) => x.kind === 'hole')

describe('finding the bores', () => {
  it('finds a hole through a plate as CAD meshes it, at its size and position', () => {
    const m = plate(40, 30, 8, [{ x: 5, y: -3, r: 4, n: 48 }])
    const { bores, walls, offsets } = findBores(m.positions, m.indices, m.vertexCount)
    expect(bores).toHaveLength(1)
    const b = bores[0]
    expect(b.kind).toBe('hole')
    expect(b.radius).toBeCloseTo(4, 4)
    expect(b.length).toBeCloseTo(8, 4)
    expect(b.sweep).toBeGreaterThan(355)
    expect(b.center[0]).toBeCloseTo(5, 4)
    expect(b.center[1]).toBeCloseTo(-3, 4)
    expect(b.center[2]).toBeCloseTo(4, 4)
    expect(Math.abs(b.axis[2])).toBeCloseTo(1, 6)
    // The wall: its 48 facets, two triangles each.
    expect(offsets[1] - offsets[0]).toBe(96)
    expect(walls.length).toBe(96)
  })

  it('finds a heptagon, the way OpenSCAD makes a small hole, by the round its corners lie on', () => {
    const m = plate(20, 20, 5, [{ x: 0, y: 0, r: 1.5, n: 7 }])
    const { bores } = findBores(m.positions, m.indices, m.vertexCount)
    expect(bores).toHaveLength(1)
    expect(bores[0].radius).toBeCloseTo(1.5, 4)
  })

  it('tells a boss from a hole, and finds several of each', () => {
    const { Manifold } = wasm
    const solid = Manifold.cube([60, 40, 6], true)
      .translate([0, 0, 3])
      .add(Manifold.cylinder(10, 5, 5, 64).translate([-15, 0, 6]))
      .subtract(Manifold.cylinder(10, 2, 2, 32).translate([15, 10, -1]))
      .subtract(Manifold.cylinder(10, 3, 3, 40).translate([15, -10, -1]))
    const m = meshOf(solid)
    const { bores } = findBores(m.positions, m.indices, m.vertexCount)
    expect(bores).toHaveLength(3)
    const boss = bores.find((b) => b.kind === 'boss')!
    expect(boss.radius).toBeCloseTo(5, 4)
    expect(boss.length).toBeCloseTo(10, 4)
    expect(holes(bores).map((b) => b.radius).sort()).toEqual([expect.closeTo(2, 4), expect.closeTo(3, 4)])
  })

  it('takes a fillet along a box’s edge for no bore', () => {
    const { Manifold } = wasm
    // A box with its four upright edges rounded: four quarter cylinders.
    const corners = [-1, 1].flatMap((x) => [-1, 1].map((y) => Manifold.cylinder(8, 3, 3, 48).translate([x * 12, y * 7, 0])))
    const box = Manifold.hull(corners)
    const m = meshOf(box)
    expect(findBores(m.positions, m.indices, m.vertexCount).bores).toEqual([])
  })

  it('finds the hole in a scan of the plate, its scatter and all', () => {
    const m = scanned(plate(30, 30, 6, [{ x: 0, y: 0, r: 4, n: 96 }]), 0.5, 0.03)
    const { bores } = findBores(m.positions, m.indices, m.vertexCount)
    const found = holes(bores)
    expect(found).toHaveLength(1)
    expect(found[0].radius).toBeGreaterThan(3.97)
    expect(found[0].radius).toBeLessThan(4.03)
    expect(found[0].sigma).toBeLessThan(0.03)
    expect(found[0].sweep).toBeGreaterThan(355)
  })

  it('picks a bore by a point on its axis, and between two on one axis by its diameter', () => {
    const m = plate(40, 40, 10, [
      { x: 0, y: 0, r: 3, n: 48 },
      { x: 0, y: 0, r: 6, n: 64, depth: 4 },
    ])
    const { bores } = findBores(m.positions, m.indices, m.vertexCount)
    expect(bores).toHaveLength(2)
    const small = pickBore(bores, { center: [0, 0, 5], diameter: 6 })
    const large = pickBore(bores, { center: [0, 0, 8], diameter: 12 })
    expect(bores[small].radius).toBeCloseTo(3, 4)
    expect(bores[large].radius).toBeCloseTo(6, 4)
    expect(pickBore(bores, { center: [15, 15, 5] })).toBe(-1)
  })
})

describe('resizing a bore', () => {
  const resize = (m: TestMesh, center: [number, number, number], diameter: number, current?: number) =>
    resizeBore(m.positions, m.indices, m.vertexCount, { center, ...(current ? { diameter: current } : {}) }, diameter)

  it('opens a CAD hole up to the new round exactly, closed as it was and lighter by the ring taken', () => {
    const m = plate(40, 30, 8, [{ x: 0, y: 0, r: 4, n: 48 }])
    const out = resize(m, [0, 0, 4], 9)
    expect(out.report.from).toBeCloseTo(8, 4)
    expect(out.report.to).toBe(9)
    expect(out.indices).toEqual(m.indices)
    expect(Array.from(out.vertexMap.slice(0, 5))).toEqual([0, 1, 2, 3, 4])
    const after = { ...m, positions: out.positions }
    expect(closedness(out.indices, m.vertexCount)).toEqual(closedness(m.indices, m.vertexCount))
    // The 48-gon's area grows by its own share of π(R² − r²).
    const ngon = (r: number) => 24 * r * r * Math.sin((2 * Math.PI) / 48)
    expect(volume(m) - volume(after)).toBeCloseTo((ngon(4.5) - ngon(4)) * 8, 2)
    const again = holes(findBores(out.positions, out.indices, m.vertexCount).bores)
    expect(again).toHaveLength(1)
    expect(again[0].radius).toBeCloseTo(4.5, 4)
    const moved = new Uint8Array(m.vertexCount).fill(1)
    expect(newCrossings(m.positions, out.positions, m.indices, moved, out.indices)).toBe(0)
  })

  it('closes a hole down, and a heptagon stays a heptagon on the smaller round', () => {
    const m = plate(20, 20, 5, [{ x: 0, y: 0, r: 1.5, n: 7 }])
    const out = resize(m, [0, 0, 2.5], 2.2)
    const again = findBores(out.positions, out.indices, m.vertexCount).bores
    expect(again).toHaveLength(1)
    expect(again[0].radius).toBeCloseTo(1.1, 4)
    expect(again[0].sigma).toBeLessThan(1e-4)
  })

  it('grows and shrinks a boss, its top following', () => {
    const { Manifold } = wasm
    const m = meshOf(Manifold.cube([40, 40, 4], true).translate([0, 0, 2]).add(Manifold.cylinder(8, 5, 5, 64).translate([0, 0, 4])))
    for (const d of [12, 7]) {
      const out = resize(m, [0, 0, 8], d)
      expect(out.report.kind).toBe('boss')
      const again = findBores(out.positions, out.indices, m.vertexCount).bores
      expect(again).toHaveLength(1)
      expect(again[0].radius).toBeCloseTo(d / 2, 4)
      expect(closedness(out.indices, m.vertexCount).open).toBe(0)
    }
  })

  it('opens a scanned hole by the change, its scatter kept, nothing crossing', () => {
    const m = scannedRing(4, 15, 6, 0.3, 0.03)
    expect(closedness(m.indices, m.vertexCount).open).toBe(0)
    const before = holes(findBores(m.positions, m.indices, m.vertexCount).bores)[0]
    expect(before.radius).toBeCloseTo(4, 1)
    const out = resize(m, before.center as [number, number, number], 2 * before.radius + 0.6)
    expect(out.report.followed).toBeGreaterThan(0)
    const after = holes(findBores(out.positions, out.indices, m.vertexCount).bores)
    expect(after).toHaveLength(1)
    expect(after[0].radius - before.radius).toBeCloseTo(0.3, 2)
    expect(after[0].sigma).toBeLessThan(before.sigma * 1.5 + 0.005)
    const moved = new Uint8Array(m.vertexCount).fill(1)
    expect(newCrossings(m.positions, out.positions, m.indices, moved, out.indices)).toBe(0)
    expect(closedness(out.indices, m.vertexCount)).toEqual(closedness(m.indices, m.vertexCount))
    // The top face stays flat: every vertex on it where it was along Z.
    for (let v = 0; v < m.vertexCount; v++) {
      if (Math.abs(m.positions[v * 3 + 2] - 6) < 0.1) expect(Math.abs(out.positions[v * 3 + 2] - m.positions[v * 3 + 2])).toBeLessThan(0.02)
    }
  })

  it('opens a scanned hole by a boolean, the scan round it untouched and the mesh closed', () => {
    const m = scannedRing(4, 15, 6, 0.3, 0.03)
    const before = holes(findBores(m.positions, m.indices, m.vertexCount).bores)[0]
    const out = resizeBoreBoolean(wasm, m.positions, m.indices, m.vertexCount, { center: before.center as [number, number, number] }, 2 * before.radius + 0.6)
    expect(closedness(out.indices, out.positions.length / 3)).toMatchObject({ open: 0, bad: 0 })
    const after = holes(findBores(out.positions, out.indices, out.positions.length / 3).bores)
    expect(after).toHaveLength(1)
    expect(after[0].radius).toBeCloseTo(before.radius + 0.3, 2)
    // Every scan vertex the cut did not take is where it was.
    for (let v = 0; v < m.vertexCount; v++) {
      const to = out.vertexMap[v]
      if (to >= 0) for (let k = 0; k < 3; k++) expect(out.positions[to * 3 + k]).toBe(m.positions[v * 3 + k])
    }
  })

  it('refuses a hole grown through the plate’s side, with the largest that fits', () => {
    // 6 mm of wall to the nearest side.
    const m = plate(20, 40, 6, [{ x: 0, y: 0, r: 4, n: 48 }])
    let error: unknown = null
    try {
      resize(m, [0, 0, 3], 22)
    } catch (e) {
      error = e
    }
    expect(error).toBeInstanceOf(MessageError)
    const text = english((error as MessageError).words)
    expect(text).toMatch(/largest/)
    const fits = Number(/([\d.]+) mm/.exec(text)![1])
    expect(fits).toBeGreaterThan(8)
    expect(fits).toBeLessThan(20)
    // …and that size does fit.
    expect(() => resize(m, [0, 0, 3], fits)).not.toThrow()
  })

  it('stops a counterbore’s floor short of the counterbore’s wall', () => {
    const m = plate(40, 40, 10, [
      { x: 0, y: 0, r: 3, n: 48 },
      { x: 0, y: 0, r: 6, n: 64, depth: 4 },
    ])
    const out = resize(m, [0, 0, 3], 7, 6)
    const after = findBores(out.positions, out.indices, m.vertexCount).bores
    expect(after.map((b) => b.radius).sort((a, b) => a - b)).toEqual([expect.closeTo(3.5, 4), expect.closeTo(6, 4)])
    expect(() => resize(m, [0, 0, 3], 12.5, 6)).toThrow(/largest/)
  })

  it('says when the size is the one it has, or none at all', () => {
    const m = plate(20, 20, 5, [{ x: 0, y: 0, r: 2, n: 32 }])
    expect(() => resize(m, [0, 0, 2.5], 4)).toThrow(MessageError)
    expect(() => resize(m, [0, 0, 2.5], 0)).toThrow(MessageError)
    expect(() => resize(m, [8, 8, 2.5], 5)).toThrow(MessageError)
  })
})

describe('triangles crossing', () => {
  it('counts a triangle through another, not one touching it along an edge or in its plane beside it', () => {
    const a: [number, number, number][] = [[0, 0, 0], [2, 0, 0], [0, 2, 0]]
    expect(trianglesCross(a, [[0.5, 0.5, -1], [0.5, 0.5, 1], [1.5, 0.2, 0]])).toBe(true)
    expect(trianglesCross(a, [[0, 0, 0], [2, 0, 0], [1, -1, 1]])).toBe(false)
    expect(trianglesCross(a, [[2, 0, 0], [0, 2, 0], [2, 2, 0]])).toBe(false)
    expect(trianglesCross(a, [[0.2, 0.2, 0], [1, 0.2, 0], [0.2, 1, 0]])).toBe(true)
    expect(trianglesCross(a, [[3, 3, -1], [4, 3, 1], [3, 4, 0]])).toBe(false)
  })
})
