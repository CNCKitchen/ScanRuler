// SPDX-License-Identifier: AGPL-3.0-only
// A cut averaged over the cuts on planes beside it: the sample planes lie
// evenly across the band, a noisy extrusion's cut comes out nearer the true
// outline than any one cut, an exact one is left alone, a sample plane that
// misses the part is left out, and the section keeps the settings only while
// the averaging is on.
import { describe, expect, it } from 'vitest'
import { buildMeshGraph } from '../src/core/geometry/buildGraph'
import { rigidFromAxisAngle } from '../src/core/deviation/rigid'
import { AVERAGE_SAMPLES_MAX, averageCuts, BAND_WIDTH_DEFAULT, bandSnapStep, migrateAveraging, planeCount, sampleOffsets, snapBand } from '../src/core/section/average'
import type { SectionFrame } from '../src/core/section/frame'
import { frameKey } from '../src/core/section/frame'
import { sliceMesh, transformCut, type SectionCut } from '../src/core/section/slice'
import { averageParams, isAveraged, sectionKeyOf, specFields } from '../src/state/sectionModel'
import { boxMesh } from './helpers'

const quiet = () => {}

function welded(soup: Float32Array) {
  const g = buildMeshGraph({ kind: 'soup', positions: soup }, quiet)
  return { positions: g.positions, indices: g.indices }
}

/** The plane z = h seen from +Z: u = X, v = Y. */
const atZ = (h: number): SectionFrame => ({ origin: [0, 0, h], normal: [0, 0, 1], basisU: [1, 0, 0], basisV: [0, 1, 0] })

/** Cuts of a mesh on the frame's plane and on the sample planes beside it,
 *  as the worker takes them. */
function cutsOf(mesh: { positions: Float32Array; indices: Uint32Array }, frame: SectionFrame, width: number, count: number) {
  const offsets = sampleOffsets(width, count)
  const template = sliceMesh(mesh.positions, mesh.indices, frame.origin, frame.normal)
  const samples = offsets.map((d) =>
    d === 0 ? template : sliceMesh(mesh.positions, mesh.indices, [frame.origin[0], frame.origin[1], frame.origin[2] + d], frame.normal),
  )
  return { template, samples, offsets }
}

/** Root mean square of how far a cut's points lie off the outline of a box
 *  `size` across, centred on the Z axis, seen in XY. */
function rmsOffSquare(cut: SectionCut, size: number): number {
  const h = size / 2
  let sq = 0
  const n = cut.points.length / 3
  for (let i = 0; i < n; i++) {
    const d = Math.max(Math.abs(cut.points[i * 3]), Math.abs(cut.points[i * 3 + 1])) - h
    sq += d * d
  }
  return Math.sqrt(sq / n)
}

describe('the sample planes', () => {
  it('lie evenly from one side of the band to the other, both ends included', () => {
    expect(sampleOffsets(1, 5)).toEqual([-1, -0.5, 0, 0.5, 1])
    expect(sampleOffsets(2, 2)).toEqual([-2, 2])
    expect(sampleOffsets(1.5, 4)).toEqual([-1.5, -0.5, 0.5, 1.5])
  })

  it('are the plane itself without a width', () => {
    expect(sampleOffsets(0, 5)).toEqual([0])
    expect(sampleOffsets(1, 1)).toEqual([0])
  })

  it('put the middle of an odd count exactly on the plane', () => {
    expect(sampleOffsets(0.7, 7)[3]).toBe(0)
  })
})

describe('averaging a cut over the planes beside it', () => {
  it('brings a noisy extrusion nearer its true outline than one cut', () => {
    // A box with a tenth of a millimetre of noise on its faces: every cut
    // across it wobbles about the 20 mm square. The samples are spaced
    // further apart than the face grid, so their noise is independent.
    const mesh = welded(boxMesh(20, 40, 0.1))
    const frame = atZ(0.1)
    const { template, samples, offsets } = cutsOf(mesh, frame, 3, 9)
    const averaged = averageCuts(template, frame, samples, 3, offsets)
    const before = rmsOffSquare(template, 20)
    const after = rmsOffSquare(averaged, 20)
    expect(before).toBeGreaterThan(0.03)
    expect(after).toBeLessThan(before * 0.6)
    // The template's chains, in the template's plane, with its directions.
    expect(averaged.offsets).toEqual(template.offsets)
    expect(averaged.points.length).toBe(template.points.length)
    expect(averaged.normals).toEqual(template.normals)
    for (let i = 2; i < averaged.points.length; i += 3) expect(averaged.points[i]).toBeCloseTo(0.1, 5)
    const a = averaged.average!
    expect(a.width).toBe(3)
    expect(a.offsets).toEqual(offsets)
    expect(a.samples).toHaveLength(9)
    expect(a.matched).toBeGreaterThan(0.95)
    // The scatter is the scan's noise, about.
    expect(a.spread).toBeGreaterThan(0.03)
    expect(a.spread).toBeLessThan(0.3)
  })

  it('leaves an exact extrusion where it is', () => {
    const mesh = welded(boxMesh(20, 8))
    const frame = atZ(1.3)
    const { template, samples, offsets } = cutsOf(mesh, frame, 2, 5)
    const averaged = averageCuts(template, frame, samples, 2, offsets)
    for (let i = 0; i < template.points.length; i++) expect(averaged.points[i]).toBeCloseTo(template.points[i], 5)
    expect(averaged.average!.spread).toBeLessThan(1e-5)
    expect(averaged.average!.matched).toBe(1)
  })

  it('leaves out a sample plane that misses the part, and says so', () => {
    // The box ends at z = 10: of five planes from 7 to 13, two cut nothing.
    const mesh = welded(boxMesh(20, 8))
    const frame = atZ(10 - 0.5)
    const { template, samples, offsets } = cutsOf(mesh, frame, 3, 5)
    expect(samples.filter((s) => s.offsets.length <= 1)).toHaveLength(2)
    const averaged = averageCuts(template, frame, samples, 3, offsets)
    expect(rmsOffSquare(averaged, 20)).toBeLessThan(1e-5)
    expect(averaged.average!.matched).toBe(0)
  })

  it('tells the two skins of a wall apart by the way they face', () => {
    // A hollow box: a 20 mm box with a 16 mm one inside it, wound inward.
    // A point on the outer skin has the inner skin 2 mm away, inside reach,
    // but facing the other way; the average must not pull it inward.
    const outer = boxMesh(20, 8)
    const inner = boxMesh(16, 8)
    for (let t = 0; t < inner.length; t += 9) {
      // Swap two corners of every triangle to turn it inside out.
      for (let k = 0; k < 3; k++) {
        const tmp = inner[t + 3 + k]
        inner[t + 3 + k] = inner[t + 6 + k]
        inner[t + 6 + k] = tmp
      }
    }
    const soup = new Float32Array(outer.length + inner.length)
    soup.set(outer)
    soup.set(inner, outer.length)
    const mesh = welded(soup)
    const frame = atZ(0.4)
    const { template, samples, offsets } = cutsOf(mesh, frame, 2, 3)
    const averaged = averageCuts(template, frame, samples, 2, offsets, 3)
    for (let i = 0; i < template.points.length; i++) expect(averaged.points[i]).toBeCloseTo(template.points[i], 5)
    expect(averaged.average!.matched).toBe(1)
  })

  it('moves with the part, samples and all', () => {
    const mesh = welded(boxMesh(20, 8))
    const frame = atZ(2)
    const { template, samples, offsets } = cutsOf(mesh, frame, 1, 3)
    const averaged = averageCuts(template, frame, samples, 1, offsets)
    // A quarter turn about X lays the sample planes along Y.
    const m = rigidFromAxisAngle([1, 0, 0], Math.PI / 2)
    const moved = transformCut(averaged, m)
    expect(moved.average!.samples).toHaveLength(3)
    const first = moved.average!.samples[0]
    expect(first.points[1]).toBeCloseTo(-1, 5)
    expect(first.points).not.toEqual(samples[0].points)
  })
})

describe('a band section', () => {
  const frame = atZ(0)

  it('is a kind of its own, its width and density defaulted until set', () => {
    expect(isAveraged({})).toBe(false)
    expect(isAveraged({ bandWidth: 2 })).toBe(false)
    expect(isAveraged({ kind: 'band' })).toBe(true)
    expect(isAveraged({ kind: 'shadow' })).toBe(false)
    expect(specFields({ kind: 'band' })).toEqual({ kind: 'band' })
    expect(specFields({ kind: 'band', bandWidth: 3, samplesPerCm: 10 })).toEqual({ kind: 'band', bandWidth: 3, samplesPerCm: 10 })
    expect(specFields({ bandWidth: 3 })).toEqual({})
  })

  it('cuts a 4 mm band a plane every half millimetre by default, an odd count with the section plane among them', () => {
    expect(BAND_WIDTH_DEFAULT).toBe(4)
    expect(averageParams({ kind: 'band' })).toEqual({ band: 4, perCm: 20, samples: 9, half: 2, spacing: 0.5 })
    expect(averageParams({ kind: 'band', bandWidth: 6 })).toEqual({ band: 6, perCm: 20, samples: 13, half: 3, spacing: 0.5 })
    expect(averageParams({ kind: 'band', bandWidth: 10 }).samples).toBe(21)
    expect(averageParams({ kind: 'band', bandWidth: 0 }).band).toBe(4)
    expect(planeCount(6, 15)).toBe(11)
    expect(planeCount(0.2, 20)).toBe(3)
    expect(planeCount(1, 30)).toBe(5)
    expect(sampleOffsets(3, planeCount(6, 20))).toContain(0)
    expect(planeCount(80, 100)).toBe(AVERAGE_SAMPLES_MAX)
    expect(averageParams({ bandWidth: 6 })).toMatchObject({ band: 0, samples: 1 })
  })

  it('cuts again when the width or the density changes; a cut as before', () => {
    expect(sectionKeyOf(frame, {})).toBe(frameKey(frame))
    const a = sectionKeyOf(frame, { kind: 'band' })
    expect(a).not.toBe(frameKey(frame))
    expect(sectionKeyOf(frame, { kind: 'band', bandWidth: 4 })).toBe(a)
    expect(sectionKeyOf(frame, { kind: 'band', bandWidth: 6 })).not.toBe(a)
    expect(sectionKeyOf(frame, { kind: 'band', samplesPerCm: 40 })).not.toBe(a)
  })

  it('reads a cut saved with an averaging band as a band', () => {
    // ±3 mm in 25 planes: a 6 mm band, 24 gaps in it, 40 a centimetre.
    expect(migrateAveraging({ id: 1, sampleWidth: 3, sampleCount: 25 })).toEqual({ id: 1, kind: 'band', bandWidth: 6, samplesPerCm: 40 })
    expect(migrateAveraging({ id: 1, sampleWidth: 0, sampleCount: 25 })).toEqual({ id: 1 })
    expect(migrateAveraging({ id: 1, bandWidth: 4 })).toEqual({ id: 1, kind: 'band', bandWidth: 4 })
    expect(migrateAveraging({ id: 1, kind: 'band', bandWidth: 4 })).toEqual({ id: 1, kind: 'band', bandWidth: 4 })
    expect(migrateAveraging({ id: 1, kind: 'shadow' })).toEqual({ id: 1, kind: 'shadow' })
  })
})

describe('the band’s grips', () => {
  it('snap to a round step in the units shown, coarser zoomed out', () => {
    // 0.1 mm a pixel: eight pixels is 0.8 mm, the nearest round step 1 mm.
    expect(bandSnapStep(0.1, 'mm')).toBeCloseTo(1, 9)
    expect(bandSnapStep(0.03, 'mm')).toBeCloseTo(0.2, 9)
    expect(bandSnapStep(1, 'mm')).toBeCloseTo(10, 9)
    // Never finer than a tenth of a millimetre, or 0.005 in.
    expect(bandSnapStep(0.0001, 'mm')).toBeCloseTo(0.1, 9)
    expect(bandSnapStep(0.0001, 'in')).toBeCloseTo(0.005 * 25.4, 9)
    // In inches the step is a round inch figure: 0.8 mm is 0.0315 in, so 0.02 in.
    expect(bandSnapStep(0.1, 'in') / 25.4).toBeCloseTo(0.02, 9)
    expect(snapBand(3.26, 0.5)).toBeCloseTo(3.5, 9)
    // A band keeps a width of one step at least.
    expect(snapBand(-2, 1)).toBe(1)
    expect(snapBand(0.2, 0.5)).toBe(0.5)
  })
})
