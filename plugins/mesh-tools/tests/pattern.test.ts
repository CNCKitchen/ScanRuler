// SPDX-License-Identifier: AGPL-3.0-only
// Magic extend's search and edit on parts built here with Manifold, read in
// as an STL would be — a triangle soup welded by position: a block with a
// grid of bores, a row of tubes standing on a base as separate bodies, a
// rack of fins, the block as two overlapping shells, a pocket as a shell
// turned inside out, a crate whose wall windows break the grid one way, rows
// fanned on a block, a sphere and a plain box, a row lying at an angle, and
// an open mesh.

import { beforeAll, describe, expect, it } from 'vitest'
import Module, { type Manifold, type ManifoldToplevel } from 'manifold-3d'
import { buildMeshGraph } from '../../../src/core/geometry/buildGraph'
import { meshCentroid } from '../../../src/core/geometry/centroid'
import type { MeshGraph, Vec3 } from '../../../src/core/types'
import { english } from '../../../src/i18n'
import { closedness } from '../core/boolean'
import { cutValid, extendPattern, PATTERN_NOT_CLOSED, snapCut, solidOf, surveyPattern, type PatternAxis, type PatternFound, type PatternProgress, type PatternSurvey } from '../core/pattern'

let wasm: ManifoldToplevel
beforeAll(async () => {
  wasm = await Module()
  wasm.setup()
})

const AXES: PatternAxis[] = [
  { name: 'X', origin: [0, 0, 0], dir: [1, 0, 0] },
  { name: 'Y', origin: [0, 0, 0], dir: [0, 1, 0] },
  { name: 'Z', origin: [0, 0, 0], dir: [0, 0, 1] },
]

/** Manifolds made by a fixture, let go after each. */
const made: Manifold[] = []
const keep = (m: Manifold): Manifold => {
  made.push(m)
  return m
}
const free = () => {
  for (const m of made.splice(0)) m.delete()
}

/** The triangles of solids as a soup, as an STL holds them — `turn` winds
 *  them the other way. */
function soupOf(solids: Manifold[], turn = false): number[] {
  const out: number[] = []
  for (const s of solids) {
    const mesh = s.getMesh()
    const p = mesh.vertProperties
    const np = mesh.numProp
    const tri = mesh.triVerts
    for (let t = 0; t < tri.length; t += 3) {
      const corners = turn ? [tri[t], tri[t + 2], tri[t + 1]] : [tri[t], tri[t + 1], tri[t + 2]]
      for (const v of corners) out.push(p[v * np], p[v * np + 1], p[v * np + 2])
    }
  }
  return out
}

function graphOf(solids: Manifold[], inside: Manifold[] = []): MeshGraph {
  const g = buildMeshGraph({ kind: 'soup', positions: new Float32Array([...soupOf(solids), ...soupOf(inside, true)]) })
  free()
  return g
}

const cube = (min: Vec3, max: Vec3) => keep(wasm.Manifold.cube([max[0] - min[0], max[1] - min[1], max[2] - min[2]]).translate(min))
const cylinderZ = (r: number, z0: number, z1: number, x: number, y: number, n = 32) => keep(wasm.Manifold.cylinder(z1 - z0, r, r, n).translate([x, y, z0]))
const minus = (a: Manifold, ...b: Manifold[]) => keep(a.subtract(b.length === 1 ? b[0] : keep(wasm.Manifold.union(b))))
const plus = (...a: Manifold[]) => keep(wasm.Manifold.union(a))

/** The area of the n-gon a cylinder of radius r is made of. */
const ngon = (r: number, n = 32) => (n / 2) * r * r * Math.sin((2 * Math.PI) / n)

/** A block 104 × 74 × 40 with 4 × 3 blind bores, pitch 24 in X and 22 in Y,
 *  the end walls thicker than the walls between. */
function boredBlock(columns = 4): Manifold {
  const bores: Manifold[] = []
  for (let i = 0; i < columns; i++) for (let j = 0; j < 3; j++) bores.push(cylinderZ(9, 5, 41, 16 + 24 * i, 15 + 22 * j))
  return minus(cube([0, 0, 0], [32 + 24 * (columns - 1), 74, 40]), ...bores)
}
const BORE_UNIT = 24 * 74 * 40 - 3 * ngon(9) * 35

function survey(g: MeshGraph, axes = AXES, progress?: PatternProgress): PatternSurvey {
  const solid = solidOf(wasm, g.positions, g.indices, g.vertexCount)
  try {
    return surveyPattern(solid, axes, progress)
  } finally {
    solid.delete()
  }
}

function extend(g: MeshGraph, found: PatternFound, count: number, cut = found.cut) {
  const solid = solidOf(wasm, g.positions, g.indices, g.vertexCount)
  try {
    return extendPattern(wasm, solid, g, { name: found.name, origin: found.origin, dir: found.dir, pitch: found.pitch, cut, count })
  } finally {
    solid.delete()
  }
}

const along = (s: PatternSurvey, name: string) => s.found.find((f) => f.name === name)

/** The area of the section of a mesh across X at `x`, by a fresh solid. */
function areaAcrossX(positions: Float32Array, indices: Uint32Array, x: number): number {
  const solid = solidOf(wasm, positions, indices, positions.length / 3)
  const turned = solid.transform([0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1])
  const cs = turned.slice(x)
  const area = cs.area()
  cs.delete()
  turned.delete()
  solid.delete()
  return area
}

describe('finding the repeat', () => {
  it('finds the bores’ pitch in X and in Y, cuts in a wall between two, and adds and removes whole units', () => {
    const g = graphOf([boredBlock()])
    const steps: number[] = []
    const s = survey(g, AXES, (_, f) => steps.push(f))
    // The fraction only rises, and ends at 1.
    for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeGreaterThanOrEqual(steps[i - 1])
    expect(steps[steps.length - 1]).toBe(1)

    expect(s.searched).toEqual(['X', 'Y', 'Z'])
    const x = along(s, 'X')!
    expect(x.pitch).toBeCloseTo(24, 2)
    expect(x.units).toBe(4)
    // In the wall between two bores: 7 + 24k to 25 + 24k... the walls are
    // 6 thick, from 25 to 31 past each bore's middle.
    const inUnit = (((x.cut - 16) % 24) + 24) % 24
    expect(inUnit).toBeGreaterThan(9)
    expect(inUnit).toBeLessThan(15)
    expect(x.maxRemove).toBe(3)
    expect(along(s, 'Y')!.pitch).toBeCloseTo(22, 2)
    // Along Z the section is the same from the floor of the bores up.
    expect(along(s, 'Z')).toBeUndefined()

    const volume = meshCentroid(g.positions, g.indices).volumeMm3
    const two = extend(g, x, 2)
    expect(closedness(two.indices, two.positions.length / 3)).toEqual({ open: 0, bad: 0 })
    expect(two.report.pieces).toBe(1)
    expect(meshCentroid(two.positions, two.indices).volumeMm3).toBeCloseTo(volume + 2 * BORE_UNIT, 0)
    expect(two.report.newExtent.max - two.report.newExtent.min).toBeCloseTo(104 + 48, 3)
    expect(two.report.added).toEqual({ from: x.cut, to: x.cut + 2 * x.pitch })
    // An outline at each of the three joints.
    expect(two.rim.length).toBeGreaterThan(0)

    const one = extend(g, x, -1)
    expect(closedness(one.indices, one.positions.length / 3)).toEqual({ open: 0, bad: 0 })
    expect(meshCentroid(one.positions, one.indices).volumeMm3).toBeCloseTo(volume - BORE_UNIT, 0)
    expect(one.report.newExtent.max - one.report.newExtent.min).toBeCloseTo(104 - 24, 3)

    // The block's vertices short of the cut are where they were, under
    // their own numbers; those past it moved with the far end.
    let kept = 0
    for (let v = 0; v < g.vertexCount; v++) {
      const w = two.vertexMap[v]
      if (w < 0) continue
      kept++
      const shift = g.positions[v * 3] > x.cut + x.pitch ? 48 : 0
      expect(two.positions[w * 3]).toBeCloseTo(g.positions[v * 3] + shift, 3)
      expect(two.positions[w * 3 + 1]).toBe(g.positions[v * 3 + 1])
    }
    expect(kept).toBeGreaterThan(g.vertexCount * 0.8)

    // Put in and taken out again: the volume it had.
    const back = buildMeshGraph({ kind: 'indexed', positions: two.positions, indices: two.indices })
    const again = survey(back, [AXES[0]])
    const x2 = along(again, 'X')!
    expect(x2.units).toBe(6)
    const round = extend(back, x2, -2)
    expect(meshCentroid(round.positions, round.indices).volumeMm3).toBeCloseTo(volume, 0)
  })

  it('finds a row of tubes standing on a base as separate bodies, and keeps the ends as they were', () => {
    const tubes: Manifold[] = []
    for (let i = 0; i < 9; i++) tubes.push(minus(cylinderZ(6, 0.5, 45, 8 + 26.5 * i, 0), cylinderZ(4.5, 5, 46, 8 + 26.5 * i, 0)))
    const base = cube([0, -10, 0], [228, 10, 5])
    const g = graphOf([base, ...tubes])
    const s = survey(g)
    const x = along(s, 'X')!
    expect(x.pitch).toBeCloseTo(26.5, 2)
    expect(x.units).toBeGreaterThanOrEqual(8)
    expect(x.units).toBeLessThanOrEqual(9)
    // On the base between two tubes.
    const inUnit = (((x.cut - 8) % 26.5) + 26.5) % 26.5
    expect(inUnit).toBeGreaterThan(6)
    expect(inUnit).toBeLessThan(20.5)
    const two = extend(g, x, 2)
    expect(two.report.pieces).toBe(1)
    expect(two.report.newExtent.max).toBeCloseTo(228 + 53, 3)
    // Each end's section as it was.
    expect(areaAcrossX(two.positions, two.indices, 1)).toBeCloseTo(areaAcrossX(g.positions, g.indices, 1), 3)
    expect(areaAcrossX(two.positions, two.indices, 228 + 53 - 5)).toBeCloseTo(areaAcrossX(g.positions, g.indices, 228 - 5), 3)
  })

  it('finds a rack of fins repeating over the whole part, and cuts in a gap between two', () => {
    const fins: Manifold[] = []
    for (let i = 0; i < 10; i++) fins.push(cube([-16, 5.4 + 19 * i, 3], [16, 13.6 + 19 * i, 30]))
    const g = graphOf([plus(cube([-20, 0, 0], [20, 190, 4]), cube([-20, 0, 0], [-16, 190, 15]), cube([16, 0, 0], [20, 190, 15]), ...fins)])
    const y = along(survey(g), 'Y')!
    expect(y.pitch).toBeCloseTo(19, 2)
    expect(y.repeat.from).toBeCloseTo(0, 0)
    expect(y.repeat.to).toBeCloseTo(190, 0)
    expect(y.units).toBe(10)
    const inUnit = (((y.cut - 9.5) % 19) + 19) % 19
    expect(Math.abs(inUnit - 9.5)).toBeLessThan(5.4 - 4.1 + 1e-6)
  })

  it('makes the block of two overlapping shells one, with the answers of the clean block', () => {
    // Three columns of bores each, one copy a pitch along the other, welded
    // where they coincide: the bores of the middle two columns are each
    // other's to the last triangle.
    const third = () => {
      const bores: Manifold[] = []
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) bores.push(cylinderZ(7, 5, 41, 16 + 24 * i, 15 + 22 * j))
      return minus(cube([0, 0, 0], [76, 74, 40]), ...bores)
    }
    const g = graphOf([third(), keep(third().translate([24, 0, 0]))])
    const solid = solidOf(wasm, g.positions, g.indices, g.vertexCount)
    expect(solid.volume()).toBeCloseTo(100 * 74 * 40 - 12 * ngon(7) * 35, 0)
    expect(solid.decompose().map((p) => (p.delete(), 1)).length).toBe(1)
    solid.delete()
    const s = survey(g)
    const x = along(s, 'X')!
    expect(x.pitch).toBeCloseTo(24, 2)
    expect(x.units).toBe(4)
    expect(along(s, 'Y')!.pitch).toBeCloseTo(22, 2)
  })

  it('keeps a pocket made as a shell turned inside out a void, through the search and the edit', () => {
    const pocket = cube([2, 20, 10], [5, 50, 30])
    const g = graphOf([boredBlock()], [pocket])
    const solid = solidOf(wasm, g.positions, g.indices, g.vertexCount)
    const volume = solid.volume()
    solid.delete()
    expect(volume).toBeCloseTo(104 * 74 * 40 - 12 * ngon(9) * 35 - 3 * 30 * 20, 0)
    const x = along(survey(g), 'X')!
    expect(x.pitch).toBeCloseTo(24, 2)
    const one = extend(g, x, 1)
    expect(one.report.volumeAfter).toBeCloseTo(volume + BORE_UNIT, 0)
  })

  it('leaves out a grid whose wall windows break it one way, and finds it the other', () => {
    const cells: Manifold[] = []
    for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) cells.push(cube([2 + 13 * i, 2 + 13 * j, 2], [13 + 13 * i, 13 + 13 * j, 31]))
    const windows = [1, 25, 49].map((x) => cube([x, -1, 10], [x + 12, 3, 22]))
    const g = graphOf([minus(cube([0, 0, 0], [67, 54, 30]), ...cells, ...windows)])
    const s = survey(g)
    expect(along(s, 'X')).toBeUndefined()
    expect(along(s, 'Y')!.pitch).toBeCloseTo(13, 2)
  })

  it('leaves out rows of bores fanned about an axis under the block', () => {
    const bores: Manifold[] = []
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 3; j++) {
        bores.push(keep(keep(wasm.Manifold.cylinder(70, 3, 3, 24)).rotate([(j - 1) * 7, 0, 0]).translate([16 + 24 * i, 37, -20])))
      }
    }
    const g = graphOf([minus(cube([0, 10, 0], [104, 64, 40]), ...bores)])
    expect(along(survey(g), 'Y')).toBeUndefined()
  })

  it('offers nothing on a sphere or a plain box', () => {
    expect(survey(graphOf([keep(wasm.Manifold.sphere(20, 64))])).found).toEqual([])
    expect(survey(graphOf([cube([0, 0, 0], [80, 30, 20])])).found).toEqual([])
  })

  it('finds a row lying 30° off X along the part’s own axis', () => {
    const g = graphOf([keep(boredBlock().rotate([0, 0, 30]))])
    const s = survey(g)
    const row = s.found.find((f) => f.name.startsWith('axis'))!
    expect(row).toBeDefined()
    expect(row.name).toBe('axis 30° to X')
    expect(row.pitch).toBeCloseTo(24, 2)
    expect(row.units).toBe(4)
  })

  // Every Manifold and section the search and the edit make is let go of —
  // and none of the calls that leak in the bindings is used (see
  // core/pattern outlineOf).
  it('lets go of what it made: a second search does not grow the heap', () => {
    const g = graphOf([boredBlock()])
    const heap = () => (wasm as unknown as { HEAPU8: Uint8Array }).HEAPU8.length
    survey(g)
    extend(g, along(survey(g), 'X')!, 2)
    const after = heap()
    for (let i = 0; i < 3; i++) {
      const s = survey(g)
      extend(g, along(s, 'X')!, 2)
      extend(g, along(s, 'X')!, -1)
    }
    expect(heap()).toBe(after)
  })

  it('refuses an open mesh, saying how to close it', () => {
    const g = graphOf([cube([0, 0, 0], [10, 10, 10])])
    expect(() => solidOf(wasm, g.positions, g.indices.slice(3), g.vertexCount)).toThrow(english(PATTERN_NOT_CLOSED))
  })
})

describe('where a cut may go', () => {
  const found = { valid: [[0, 4], [10, 16]] as [number, number][], plain: [[11, 15]] as [number, number][] }
  it('snaps to the nearest place a cut may go, and to a plain stretch’s middle near it', () => {
    expect(snapCut(found, 2)).toBe(2)
    expect(snapCut(found, 6)).toBe(4)
    expect(snapCut(found, 8)).toBe(10)
    expect(snapCut(found, 14, 0.5)).toBe(14)
    expect(snapCut(found, 13.4, 0.5)).toBe(13)
    expect(cutValid(found, 12)).toBe(true)
    expect(cutValid(found, 7)).toBe(false)
  })
})
