// SPDX-License-Identifier: AGPL-3.0-only
// A cut averaged over the cuts on planes beside it.
//
// One cut reads the scan's noise along one line of triangles. Where the part
// is a straight extrusion about the plane — a wall, a boss, a slot running
// through — every parallel plane a little way along cuts the same outline,
// and the mean of several of them is that outline with the noise averaged
// down, the way a fit over a patch of surface beats one over a line of it.
//
// The section's own cut is the template: it keeps its chains, its points and
// its outward directions, and only moves each point. The samples are cut on
// planes evenly spaced across the band, from half its width on one side to
// half on the other, and
// laid onto the section's plane along the normal. For each point of the
// template, the nearest place on each sample's polylines is sought — within
// reach, and on a surface facing the same way, so the two skins of a thin
// wall are told apart — and the point moves to the mean of what was found.
// A point nothing was found for stays where it was. How far the samples
// scatter about the mean, and how much of the template every sample was
// found at, are kept with the cut: a spread far above the scan's noise, or a
// poor match, says the region is no extrusion — a fillet, a taper, a feature
// that ends — and the average is not to be trusted there.
//
// Pure typed-array code, no DOM: the worker runs it on the cuts it took.

import { MM_PER_INCH, type DisplayUnits } from '../units'
import type { SectionFrame } from './frame'
import { projectCut, projectCutNormals, type SectionCut } from './slice'

/** How densely the band is sampled unless told otherwise, planes per
 *  centimetre: one every half millimetre. On two scans measured for it, the
 *  noise of planes closer than that was largely the same noise — 95 %
 *  alike at 0.1 mm apart, under 40 % by 0.5 mm — and the average stopped
 *  improving there, from a 6 mm band to a 10 mm one. */
export const AVERAGE_DENSITY_DEFAULT = 20
/** A band's width unless told otherwise, mm, both sides of the plane
 *  together: 4 mm, nine planes at the default density — wide enough to
 *  beat a scan's noise down by about three, narrow enough to stay on a
 *  wall or a face where a wider band would run onto the next feature. */
export const BAND_WIDTH_DEFAULT = 4
export const AVERAGE_DENSITY_MIN = 1
export const AVERAGE_DENSITY_MAX = 100
/** Never more planes than this, however wide or dense the band: each is a
 *  cut of the whole scan, taken again on every move of a grip. */
export const AVERAGE_SAMPLES_MAX = 51

/** How many planes a band `width` mm wide (both sides together) is cut
 *  with at `perCm` planes a centimetre: its ends included, and always odd,
 *  so the section's own plane is one of them; three at least, so there is
 *  something to average, and AVERAGE_SAMPLES_MAX at most. */
export function planeCount(width: number, perCm: number): number {
  if (!(width > 0) || !(perCm > 0)) return 1
  const gaps = Math.max(2, Math.round((width * perCm) / 10))
  const even = gaps % 2 === 0 ? gaps : gaps + 1
  return Math.min(AVERAGE_SAMPLES_MAX, even + 1)
}

/** The step a band's width snaps to while its grips are dragged, mm: a
 *  round figure in the units shown — 1, 2 or 5 of a power of ten — near
 *  `pixels` of the screen at the zoom in force, so the width moves in
 *  steps a hand can place, never finer than 0.1 mm or 0.005 in. */
export function bandSnapStep(mmPerPixel: number, units: DisplayUnits, pixels = 8): number {
  const unit = units === 'in' ? MM_PER_INCH : 1
  const floor = units === 'in' ? 0.005 : 0.1
  const raw = Math.max((pixels * mmPerPixel) / unit, floor)
  const p = Math.pow(10, Math.floor(Math.log10(raw)))
  const f = raw / p
  const nice = (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p
  return Math.max(nice, floor) * unit
}

/** A section's averaging as a project saved before the band was a kind of
 *  section wrote it — a cut with `sampleWidth` each side and a plane count,
 *  `sampleCount`, or a cut with a `bandWidth` — turned into a band: its full
 *  width and its density. Anything else is returned as it was. */
export function migrateAveraging<T extends object>(s: T & { kind?: string; sampleWidth?: number; sampleCount?: number; bandWidth?: number; samplesPerCm?: number }): T {
  const { sampleWidth, sampleCount, ...rest } = s
  // A cut that carried a band was a band before the band was a kind of its own.
  if (rest.kind === undefined && rest.bandWidth !== undefined && rest.bandWidth > 0) return { ...rest, kind: 'band' } as T
  if (sampleWidth === undefined || rest.bandWidth !== undefined || !(sampleWidth > 0)) return rest as T
  const band = 2 * sampleWidth
  const count = sampleCount !== undefined && sampleCount >= 2 ? sampleCount : 5
  return { ...rest, kind: 'band', bandWidth: band, samplesPerCm: Math.round(((count - 1) / band) * 10 * 100) / 100 } as T
}

/** A band width snapped to `step` mm, never narrower than one step: a band
 *  has a width, or it would be a plain cut. */
export function snapBand(width: number, step: number): number {
  if (!(step > 0)) return Math.max(0, width)
  return Math.max(step, Math.round(width / step) * step)
}

/** How far from a template point a sample's polyline is sought, mm. A
 *  scan's noise and a hair of taper lie well inside it; a feature a sample
 *  plane meets that the section's does not lies outside, or faces another
 *  way, and is left out. */
export const AVERAGE_REACH_MM = 1

/** What a cut was averaged with — kept with the cut so the samples can be
 *  drawn beside it and the figures read. */
export interface CutAverage {
  /** How far each side of the section's plane the outermost samples lie, mm. */
  width: number
  /** Where each sample's plane lies along the normal from the section's,
   *  mm, in order from one side to the other. */
  offsets: number[]
  /** The cuts on those planes, in scan coordinates, in the same order. */
  samples: SectionCut[]
  /** How far the samples' points lie off the averaged ones, root mean
   *  square, mm, over every match. The scan's noise on an extrusion; more
   *  where the outline changes along the normal. */
  spread: number
  /** The share of the template's points every sample was found at, 0 to 1. */
  matched: number
}

/** Where the sample planes lie along the normal: `count` of them evenly
 *  spaced from -width to +width, both ends included. One sample is the
 *  section's own plane. */
export function sampleOffsets(width: number, count: number): number[] {
  const n = Math.max(1, Math.round(count))
  if (n === 1 || !(width > 0)) return [0]
  const out: number[] = []
  // Scaled before it is divided, so the ends land on ±width and the middle
  // of an odd count on the plane itself, exactly.
  for (let i = 0; i < n; i++) out.push(((2 * i - (n - 1)) * width) / (n - 1))
  return out
}

/** The polylines of one sample on the sheet, with a grid over their
 *  segments so the nearest to a point is found among a few. */
interface SheetSample {
  pts: Float32Array
  nrm: Float32Array | null
  /** Segment s runs from point segs[2s] to segs[2s+1]. */
  segs: Uint32Array
  cell: number
  grid: Map<number, number[]>
}

function sheetSample(cut: SectionCut, frame: SectionFrame, cell: number): SheetSample {
  const flat = projectCut(cut, frame)
  const pts = flat.points
  const nrm = projectCutNormals(cut, frame)
  const segList: number[] = []
  for (let c = 0; c + 1 < flat.offsets.length; c++) {
    for (let i = flat.offsets[c]; i + 1 < flat.offsets[c + 1]; i++) segList.push(i, i + 1)
  }
  const segs = Uint32Array.from(segList)
  const grid = new Map<number, number[]>()
  for (let s = 0; s < segs.length / 2; s++) {
    const a = segs[s * 2] * 2
    const b = segs[s * 2 + 1] * 2
    const i0 = Math.floor(Math.min(pts[a], pts[b]) / cell)
    const i1 = Math.floor(Math.max(pts[a], pts[b]) / cell)
    const j0 = Math.floor(Math.min(pts[a + 1], pts[b + 1]) / cell)
    const j1 = Math.floor(Math.max(pts[a + 1], pts[b + 1]) / cell)
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const key = cellKey(i, j)
        const list = grid.get(key)
        if (list) list.push(s)
        else grid.set(key, [s])
      }
    }
  }
  return { pts, nrm, segs, cell, grid }
}

/** One key per grid cell; the offset keeps a negative index from meeting a
 *  positive one. */
const cellKey = (i: number, j: number): number => (i + 0x40000) * 0x80000 + (j + 0x40000)

/**
 * The nearest point of a sample's polylines to (u, v) within `reach`, facing
 * the way (nu, nv) does — or null. A segment whose ends both carry a
 * direction faces their mean; one without faces every way.
 */
function nearestOn(s: SheetSample, u: number, v: number, nu: number, nv: number, reach: number): [number, number] | null {
  const { pts, nrm, segs, cell, grid } = s
  const i0 = Math.floor((u - reach) / cell)
  const i1 = Math.floor((u + reach) / cell)
  const j0 = Math.floor((v - reach) / cell)
  const j1 = Math.floor((v + reach) / cell)
  const facing = nu !== 0 || nv !== 0
  let bestSq = reach * reach
  let bu = 0
  let bv = 0
  let found = false
  const seen = new Set<number>()
  for (let i = i0; i <= i1; i++) {
    for (let j = j0; j <= j1; j++) {
      const list = grid.get(cellKey(i, j))
      if (!list) continue
      for (const sIdx of list) {
        if (seen.has(sIdx)) continue
        seen.add(sIdx)
        const a = segs[sIdx * 2]
        const b = segs[sIdx * 2 + 1]
        const ax = pts[a * 2]
        const ay = pts[a * 2 + 1]
        const bx = pts[b * 2]
        const by = pts[b * 2 + 1]
        const dx = bx - ax
        const dy = by - ay
        const l2 = dx * dx + dy * dy
        let t = l2 > 0 ? ((u - ax) * dx + (v - ay) * dy) / l2 : 0
        t = t < 0 ? 0 : t > 1 ? 1 : t
        const qx = ax + t * dx
        const qy = ay + t * dy
        const sq = (qx - u) * (qx - u) + (qy - v) * (qy - v)
        if (sq > bestSq) continue
        if (facing && nrm) {
          const mx = nrm[a * 2] + nrm[b * 2]
          const my = nrm[a * 2 + 1] + nrm[b * 2 + 1]
          // A segment facing the other way is the far skin of a wall, or
          // the back of a feature: not this surface.
          if ((mx !== 0 || my !== 0) && mx * nu + my * nv < 0) continue
        }
        bestSq = sq
        bu = qx
        bv = qy
        found = true
      }
    }
  }
  return found ? [bu, bv] : null
}

/**
 * The template cut with every point moved to the mean of where the samples
 * cross the sheet beside it — see the head of the file. The result lies in
 * the plane of `frame`, which the template was cut on, and keeps the
 * template's chains and outward directions. `offsets` says where each
 * sample's plane lies along the normal, for the record.
 */
export function averageCuts(
  template: SectionCut,
  frame: SectionFrame,
  samples: readonly SectionCut[],
  width: number,
  offsets: readonly number[],
  reach = AVERAGE_REACH_MM,
): SectionCut {
  const n = template.points.length / 3
  const flat = projectCut(template, frame)
  const nrm = projectCutNormals(template, frame)
  const sheets = samples.map((s) => sheetSample(s, frame, reach))
  const points = new Float32Array(n * 3)
  const [ox, oy, oz] = frame.origin
  const [ux, uy, uz] = frame.basisU
  const [vx, vy, vz] = frame.basisV
  let sqSum = 0
  let matches = 0
  let full = 0
  const found: [number, number][] = []
  for (let i = 0; i < n; i++) {
    const u = flat.points[i * 2]
    const v = flat.points[i * 2 + 1]
    const nu = nrm ? nrm[i * 2] : 0
    const nv = nrm ? nrm[i * 2 + 1] : 0
    found.length = 0
    for (const s of sheets) {
      const q = nearestOn(s, u, v, nu, nv, reach)
      if (q) found.push(q)
    }
    let mu = u
    let mv = v
    if (found.length > 0) {
      let su = 0
      let sv = 0
      for (const [a, b] of found) {
        su += a
        sv += b
      }
      mu = su / found.length
      mv = sv / found.length
      for (const [a, b] of found) sqSum += (a - mu) * (a - mu) + (b - mv) * (b - mv)
      matches += found.length
      if (found.length === sheets.length) full++
    }
    points[i * 3] = ox + mu * ux + mv * vx
    points[i * 3 + 1] = oy + mu * uy + mv * vy
    points[i * 3 + 2] = oz + mu * uz + mv * vz
  }
  const average: CutAverage = {
    width,
    offsets: [...offsets],
    samples: [...samples],
    spread: matches > 0 ? Math.sqrt(sqSum / matches) : 0,
    matched: n > 0 ? full / n : 0,
  }
  return {
    points,
    offsets: template.offsets.slice(),
    ...(template.normals ? { normals: template.normals.slice() } : {}),
    average,
  }
}
