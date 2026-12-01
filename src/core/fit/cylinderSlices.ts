// SPDX-License-Identifier: AGPL-3.0-only
// A round read in slices: the surface cut square to an axis guess at a few
// levels, a circle fitted at each, a line through the circles' centres for
// the axis, and the cuts made again square to that line — a cut at 13° to a
// boss makes ellipses, so the radius is read on the last pass. It is what a
// fit from a click falls back on when the whole surface fitted at once is
// too scattered to be a cylinder: the levels are fitted each on its own, so
// one that ran onto a weld or a fillet at an end is told apart from the
// rest and left out, and what the scatter is made of can be said. A scatter
// that goes round the axis in k equal lobes is a k-sided prism — a hexagon
// read as a round — and is said to be one.

import type { Cylinder, Vec3 } from '../types'
import { fitCircle2d } from './circle2d'
import { orthoBasis, symmetricEigen3 } from './linalg'

/** Levels the surface is cut at. */
const SLICE_LEVELS = 7
/** Times the levels are cut, each square to the axis the last gave: the
 *  first from the guess, the second most of the way, the third to well
 *  under a tenth of a degree. */
const SLICE_PASSES = 3
/** Share of the region's reach along the axis left off each end, where an
 *  edge's rounding or the surface it stands on starts. */
const END_MARGIN = 0.06
/** Half-width of a slice's band as a share of the step between levels; the
 *  rest of the step is left between bands so no point is in two. */
const BAND_SHARE = 0.35
/** Fewest points a level's circle is fitted on. */
const MIN_LEVEL_POINTS = 12
/** A level is left out when its radius is this many of the levels' typical
 *  circle σ off their median radius (and a hundredth of it), or its own σ is
 *  this many times theirs: the surface it cut was another. */
const LEVEL_OFF_SIGMAS = 4
const LEVEL_SIGMA_FACTOR = 2.5
/** A level is left out when the widest gap round it is this much wider
 *  than the levels' typical one, radians. */
const LEVEL_GAP_SLACK = (10 * Math.PI) / 180
/** Fewest levels a reading stands on. */
const MIN_SLICE_LEVELS = 3
/** Lobes round the axis tried: 3 (a triangle) to 12. Two is an oval, which
 *  a cut not square to the axis makes too, and is not read as flats. */
const LOBES_MIN = 3
const LOBES_MAX = 12
/** A level shows lobes when they carry this share of the scatter about its
 *  circle, and stand this many times above what is left — a hexagon's
 *  rounded corners leave some in the higher harmonics. */
const LOBE_SHARE = 0.5
const LOBE_OVER_REST = 2

export interface SliceLevel {
  /** Along the axis from `cylinder`'s point, mm. */
  t: number
  centre: Vec3
  radius: number
  /** RMS of the points about the level's circle. */
  rms: number
  points: number
  /** False for a level left out of the axis and the radius. */
  kept: boolean
  /** True for a level the flats show at, when there are flats. */
  flat?: boolean
}

/** A scatter round the axis in k lobes: the flats of a k-sided prism. */
export interface SliceFlats {
  count: number
  /** How many of the kept levels show them. */
  levels: number
  /** Half the peak-to-peak of the lobes, mm. */
  amplitude: number
  /** Share of the scatter about the circles the lobes carry. */
  share: number
  /** From the axis to the middle of a flat, mm — half the size across flats
   *  where the count is even. */
  apothem: number
  /** From the axis to the corners as scanned (rounded or not), mm. */
  corner: number
  /** Square to one flat, from the axis out. */
  flatDir: Vec3
}

export interface CylinderSlices {
  /** The axis through the levels' centres, its point at the middle of the
   *  kept levels, the radius their mean. */
  cylinder: Cylinder
  /** RMS of the points about their own level's circle, the kept levels
   *  pooled. */
  rms: number
  /** RMS of the kept levels' centres off the axis. */
  centreRms: number
  /** How much the kept levels' radius changes per mm along the axis. */
  radiusPerMm: number
  levels: SliceLevel[]
  flats: SliceFlats | null
}

interface LevelRead extends SliceLevel {
  /** Angle round the centre and distance from the circle, per point. */
  angle: Float64Array
  off: Float64Array
}

function quantile(sorted: ArrayLike<number>, q: number): number {
  const n = sorted.length
  if (!n) return NaN
  const x = q * (n - 1)
  const i = Math.floor(x)
  const f = x - i
  return i + 1 < n ? sorted[i] * (1 - f) + sorted[i + 1] * f : sorted[i]
}

function median(xs: number[]): number {
  return quantile(Float64Array.from(xs).sort(), 0.5)
}

/** One pass: the region cut square to `axis` at the levels, a circle at
 *  each, trimmed twice at three of its σ. */
function cutLevels(positions: Float32Array, region: Uint32Array, point: Vec3, axis: Vec3, levelCount: number): { levels: LevelRead[]; u: Vec3; v: Vec3 } {
  const [u, v] = orthoBasis(axis)
  const n = region.length
  const t = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    const j = region[i] * 3
    t[i] = (positions[j] - point[0]) * axis[0] + (positions[j + 1] - point[1]) * axis[1] + (positions[j + 2] - point[2]) * axis[2]
  }
  // The reach along the axis off the 1st and 99th percentiles, so a few
  // stray vertices do not stretch it.
  const sorted = Float64Array.from(t).sort()
  const lo0 = quantile(sorted, 0.01)
  const hi0 = quantile(sorted, 0.99)
  const reach = hi0 - lo0
  if (!(reach > 0)) return { levels: [], u, v }
  const lo = lo0 + END_MARGIN * reach
  const step = ((1 - 2 * END_MARGIN) * reach) / levelCount
  const half = BAND_SHARE * step

  const levels: LevelRead[] = []
  for (let k = 0; k < levelCount; k++) {
    const tk = lo + (k + 0.5) * step
    let ids: number[] = []
    for (let i = 0; i < n; i++) if (Math.abs(t[i] - tk) <= half) ids.push(region[i])
    let fit: { cu: number; cv: number; r: number } | null = null
    let rms = Infinity
    let pu = new Float64Array(0)
    let pv = new Float64Array(0)
    for (let round = 0; round < 3 && ids.length >= MIN_LEVEL_POINTS; round++) {
      pu = new Float64Array(ids.length)
      pv = new Float64Array(ids.length)
      for (let i = 0; i < ids.length; i++) {
        const j = ids[i] * 3
        const qx = positions[j] - point[0], qy = positions[j + 1] - point[1], qz = positions[j + 2] - point[2]
        pu[i] = qx * u[0] + qy * u[1] + qz * u[2]
        pv[i] = qx * v[0] + qy * v[1] + qz * v[2]
      }
      fit = fitCircle2d(pu, pv)
      if (!fit || !(fit.r > 0) || !Number.isFinite(fit.r)) {
        fit = null
        break
      }
      let ss = 0
      for (let i = 0; i < ids.length; i++) ss += (Math.hypot(pu[i] - fit.cu, pv[i] - fit.cv) - fit.r) ** 2
      rms = Math.sqrt(ss / ids.length)
      if (round === 2) break
      const kept = ids.filter((_, i) => Math.abs(Math.hypot(pu[i] - fit!.cu, pv[i] - fit!.cv) - fit!.r) <= 3 * rms)
      if (kept.length === ids.length || kept.length < MIN_LEVEL_POINTS) break
      ids = kept
    }
    if (!fit || pu.length !== ids.length) continue
    const angle = new Float64Array(ids.length)
    const off = new Float64Array(ids.length)
    for (let i = 0; i < ids.length; i++) {
      const du = pu[i] - fit.cu, dv = pv[i] - fit.cv
      angle[i] = Math.atan2(dv, du)
      off[i] = Math.hypot(du, dv) - fit.r
    }
    const centre: Vec3 = [0, 1, 2].map((a) => point[a] + tk * axis[a] + fit!.cu * u[a] + fit!.cv * v[a]) as Vec3
    levels.push({ t: tk, centre, radius: fit.r, rms, points: ids.length, kept: true, angle, off })
  }
  return { levels, u, v }
}

/** The widest gap between a level's points round its centre, radians. */
function widestGap(angle: Float64Array): number {
  if (angle.length < 2) return 2 * Math.PI
  const a = Float64Array.from(angle).sort()
  let gap = a[0] + 2 * Math.PI - a[a.length - 1]
  for (let i = 1; i < a.length; i++) gap = Math.max(gap, a[i] - a[i - 1])
  return gap
}

/** Leave out the levels that cut another surface — a radius off the rest,
 *  or a circle far noisier than theirs — and those that saw less of the way
 *  round than the rest: a cut through the foot of a boss standing at a
 *  slant on a dome holds an arc, and the centre of an arc of anything not
 *  quite round is pulled to one side. */
function judgeLevels(levels: LevelRead[]): void {
  if (levels.length < MIN_SLICE_LEVELS) return
  const r0 = median(levels.map((l) => l.radius))
  const s0 = median(levels.map((l) => l.rms))
  const gaps = levels.map((l) => widestGap(l.angle))
  const g0 = median(gaps)
  levels.forEach((l, i) => {
    l.kept = Math.abs(l.radius - r0) <= Math.max(LEVEL_OFF_SIGMAS * s0, 0.01 * r0) && l.rms <= LEVEL_SIGMA_FACTOR * s0 + 1e-9 && gaps[i] <= g0 + LEVEL_GAP_SLACK
  })
}

/** The line through the kept levels' centres: its point, direction (turned
 *  the guess's way) and the centres' RMS off it. */
function lineThroughCentres(levels: LevelRead[], guess: Vec3): { point: Vec3; dir: Vec3; rms: number } | null {
  const kept = levels.filter((l) => l.kept)
  if (kept.length < MIN_SLICE_LEVELS) return null
  const m: Vec3 = [0, 0, 0]
  for (const l of kept) for (let a = 0; a < 3; a++) m[a] += l.centre[a] / kept.length
  const s = new Array(9).fill(0)
  for (const l of kept) {
    const d = [l.centre[0] - m[0], l.centre[1] - m[1], l.centre[2] - m[2]]
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) s[a * 3 + b] += d[a] * d[b]
  }
  const { vectors } = symmetricEigen3(s)
  let dir = vectors[2]
  if (dir[0] * guess[0] + dir[1] * guess[1] + dir[2] * guess[2] < 0) dir = [-dir[0], -dir[1], -dir[2]]
  let ss = 0
  for (const l of kept) {
    const d: Vec3 = [l.centre[0] - m[0], l.centre[1] - m[1], l.centre[2] - m[2]]
    const along = d[0] * dir[0] + d[1] * dir[1] + d[2] * dir[2]
    ss += d[0] ** 2 + d[1] ** 2 + d[2] ** 2 - along * along
  }
  return { point: m, dir, rms: Math.sqrt(Math.max(0, ss) / kept.length) }
}

/** The k lobes of one level's offsets round its circle: the share of their
 *  scatter they carry, and their cos and sin terms. */
function lobesAt(l: LevelRead, k: number): { a: number; b: number; explained: number; total: number } | null {
  let cc = 0, cs = 0, sn = 0, ec = 0, es = 0, total = 0
  for (let i = 0; i < l.off.length; i++) {
    const c = Math.cos(k * l.angle[i]), s = Math.sin(k * l.angle[i])
    cc += c * c
    cs += c * s
    sn += s * s
    ec += l.off[i] * c
    es += l.off[i] * s
    total += l.off[i] ** 2
  }
  const det = cc * sn - cs * cs
  if (!(Math.abs(det) > 1e-12)) return null
  const a = (ec * sn - es * cs) / det
  const b = (es * cc - ec * cs) / det
  return { a, b, explained: a * ec + b * es, total }
}

/** The k lobes round the axis that carry the most of the scatter about the
 *  levels' circles, each level taken with its own phase — a hexagon above a
 *  round neck and another hexagon below, turned a few degrees from the
 *  first, still reads as six flats — when at least half the kept levels
 *  show them. The flats' size is read on those levels alone. */
function flatsOf(levels: LevelRead[], u: Vec3, v: Vec3): SliceFlats | null {
  const kept = levels.filter((l) => l.kept)
  if (kept.length < MIN_SLICE_LEVELS) return null
  let best: { k: number; explained: number } | null = null
  for (let k = LOBES_MIN; k <= LOBES_MAX; k++) {
    let explained = 0
    for (const l of kept) explained += lobesAt(l, k)?.explained ?? 0
    if (!best || explained > best.explained) best = { k, explained }
  }
  if (!best) return null
  const k = best.k
  const showing = kept.flatMap((l) => {
    const h = lobesAt(l, k)
    if (!h || !(h.total > 0)) return []
    const amplitude = Math.hypot(h.a, h.b)
    const rest = Math.sqrt(Math.max(0, h.total - h.explained) / l.off.length)
    return h.explained >= LOBE_SHARE * h.total && amplitude >= LOBE_OVER_REST * rest ? [{ l, h, amplitude }] : []
  })
  if (showing.length < Math.max(2, Math.ceil(kept.length / 2))) return null
  for (const { l } of showing) l.flat = true

  // The lobes' troughs are the flats' middles: A cos(kθ − φ) is least at
  // kθ = φ + π.
  const sector = Math.PI / k
  const onFlat: number[] = []
  const radii: number[] = []
  let explained = 0, total = 0, amplitude = 0, a = 0, b = 0
  for (const { l, h, amplitude: amp } of showing) {
    explained += h.explained
    total += h.total
    amplitude += amp / showing.length
    a += h.a
    b += h.b
    const trough = (Math.atan2(h.b, h.a) + Math.PI) / k
    for (let i = 0; i < l.off.length; i++) {
      const rho = l.radius + l.off[i]
      radii.push(rho)
      // Angle from the nearest flat's middle, in −sector … sector.
      let d = (l.angle[i] - trough) % (2 * sector)
      if (d > sector) d -= 2 * sector
      if (d < -sector) d += 2 * sector
      if (Math.abs(d) <= 0.5 * sector) onFlat.push(rho * Math.cos(d))
    }
  }
  if (!onFlat.length) return null
  const trough = (Math.atan2(b, a) + Math.PI) / k
  const sortedRadii = Float64Array.from(radii).sort()
  const flatDir: Vec3 = [0, 1, 2].map((c) => Math.cos(trough) * u[c] + Math.sin(trough) * v[c]) as Vec3
  return { count: k, levels: showing.length, amplitude, share: explained / total, apothem: median(onFlat), corner: quantile(sortedRadii, 0.98), flatDir }
}

/**
 * The surface in `region` read in slices square to an axis: `guess` gives
 * the first axis, the circles' centres the next, and the levels are cut
 * again square to that. Null when fewer than three levels hold a
 * circle that agrees with the others.
 */
export function readCylinderSlices(positions: Float32Array, region: Uint32Array, guess: Cylinder, levelCount = SLICE_LEVELS): CylinderSlices | null {
  let point: Vec3 = [guess.px, guess.py, guess.pz]
  let axis: Vec3 = [guess.ax, guess.ay, guess.az]
  let levels: LevelRead[] = []
  let basis: [Vec3, Vec3] = orthoBasis(axis)
  let line: { point: Vec3; dir: Vec3; rms: number } | null = null
  for (let pass = 0; pass < SLICE_PASSES; pass++) {
    const cut = cutLevels(positions, region, point, axis, levelCount)
    levels = cut.levels
    basis = [cut.u, cut.v]
    judgeLevels(levels)
    line = lineThroughCentres(levels, axis)
    if (!line) return null
    point = line.point
    axis = line.dir
  }
  // The last pass's levels were cut square to the axis before it; by then
  // the two differ by far less than the line's own uncertainty.
  const kept = levels.filter((l) => l.kept)
  if (!line || kept.length < MIN_SLICE_LEVELS) return null
  const flats = flatsOf(levels, basis[0], basis[1])
  const along = (p: Vec3) => (p[0] - point[0]) * axis[0] + (p[1] - point[1]) * axis[1] + (p[2] - point[2]) * axis[2]
  const ts = kept.map((l) => along(l.centre))
  const tm = ts.reduce((a, b) => a + b, 0) / ts.length
  const rm = kept.reduce((a, l) => a + l.radius, 0) / kept.length
  let stt = 0, str = 0
  for (let i = 0; i < kept.length; i++) {
    stt += (ts[i] - tm) ** 2
    str += (ts[i] - tm) * (kept[i].radius - rm)
  }
  let ss = 0
  let n = 0
  for (const l of kept) {
    ss += l.rms ** 2 * l.points
    n += l.points
  }
  const mid: Vec3 = [point[0] + tm * axis[0], point[1] + tm * axis[1], point[2] + tm * axis[2]]
  return {
    cylinder: { px: mid[0], py: mid[1], pz: mid[2], ax: axis[0], ay: axis[1], az: axis[2], r: rm },
    rms: Math.sqrt(ss / n),
    centreRms: line.rms,
    radiusPerMm: stt > 0 ? str / stt : 0,
    levels: levels.map(({ centre, radius, rms, points, kept, flat }) => ({ t: along(centre) - tm, centre, radius, rms, points, kept, ...(flat ? { flat } : {}) })),
    flats,
  }
}
