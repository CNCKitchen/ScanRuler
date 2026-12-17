// SPDX-License-Identifier: AGPL-3.0-only
// An outline read the way a designer draws it: a line where it runs
// straight, one smooth piece where it bends, and a corner only where it
// turns sharply. The plain cut (segment.ts) explains a slice piece by
// piece — every stretch of a curve its own arc, a wall that bows a line —
// which is faithful, and faceted to look at: a long gentle side comes back
// as a run of chords or near-arcs, kinked at every join.
//
// So the cut is taken only for where the corners are. Its pieces are
// walked in order and the chain is broken where one piece leaves at an
// angle of cornerDeg or more from the next (or where it dropped a blob in a
// corner); every run between two corners is one stretch of smooth outline.
// In a run, a stretch is a line only where every point lies within the
// tolerance of one line over at least minLine; what lies between the
// straights is a bend, and a bend is one smooth piece: the fewest tangent
// arcs (up to maxArcs) that hold its points within the tolerance, or a
// spline through it where none do. Rule of the piece, not of the noise:
// a bend's arc is fitted to the bend's own points, never to a chord.
//
// Placed on a sketch (placeClean), each piece keeps its slice points
// behind it, as a plain fit's do, and neighbours are joined end to end —
// tangent across every join inside a run, free at the corners — so the
// solver has a handful of pieces and a few relations to hold, not hundreds.

import { FitError } from '../../../src/core/fit/errors'
import { fitArcPoints, fitLinePoints } from '../../../src/core/flat/fit'
import { solveLinear } from '../../../src/core/fit/linalg'
import type { FlatArcFit, FlatLineFit, Vec2 } from '../../../src/core/flat/types'
import { addConstraint, addEntity, entityOf, type Sketch } from './sketch'
import { arcsOfChain, type ChainSegment, detailLevels, type PlacedSegment, placeSegment, segmentChain } from './segment'
import { joinEnds } from './corners'
import { fitPointsAlong } from './sketchSpline'

export interface CleanOptions {
  /** How far a piece may miss its points, mm: a line holds every point
   *  within it, a bend's arcs every one of theirs. The cut's wave tolerance
   *  (what it lets a wall wander and still be one line) by default. */
  tolerance?: number
  /** A join turning at least this far is a corner, degrees; 15 by default. */
  cornerDeg?: number
  /** The shortest straight stretch taken as a line, mm — forty tolerances
   *  and 15 mm at least by default: a smooth bend runs nearly straight for
   *  a few mm through each inflection, and that is still the bend. */
  minLine?: number
  /** The most arcs a bend is read as before it is a spline; 3 by default. */
  maxArcs?: number
  /** The cut's detail, 0 to 1 — see segment.ts. */
  detail?: number
  /** The noise tolerance the corners' cut is made at, mm; the chain's own
   *  scatter says by default — see segment.ts. */
  cutTolerance?: number
}

export interface CleanSpline {
  kind: 'spline'
  points: Vec2[]
  /** The fit points the spline runs through, its ends on the bend's ends. */
  pts: Vec2[]
  closed?: boolean
}

export type CleanPiece = (ChainSegment & { kind: 'line' | 'arc' }) | CleanSpline

export interface CleanChain {
  /** The pieces in order along the chain; each but the last (and the last
   *  on a loop) meets the next — smoothly unless `cornerAfter[i]`. */
  pieces: CleanPiece[]
  cornerAfter: boolean[]
  /** How many corners the outline turns. */
  corners: number
  points: Vec2[]
  closed: boolean
  scatter: number
  spacing: number
  /** The tolerance the pieces were held to, mm. */
  tolerance: number
}

const CORNER_DEG = 15
const MAX_ARCS = 3
const MIN_LINE_TOLERANCES = 40
const MIN_LINE_MM = 15
/** Two straights of one run turning more than this at their join are
 *  chords of a curve, not lines: a design's straight sides meet at a corner
 *  or through a round, never at a shallow kink. */
const CHORD_TURN_DEG = 0.5
/** A stretch that bows off its line by this many of the chain's scatters
 *  (and the cut's noise tolerance at least), where an arc or a cubic
 *  explains it this much better than a line, is a curve however it sits
 *  within the tolerance: an arc for a bow, a cubic for the S of an
 *  inflection, which a smooth bend runs straight through for a few mm. */
const BOW_SCATTERS = 10
const BOW_RMS_RATIO = 0.5
/** A spline is given a fit point for about every this much turn, and at
 *  least one for about every this many mm, three at the fewest. */
const SPLINE_TURN_DEG = 20
const SPLINE_MM = 30
const SPLINE_MAX_POINTS = 24
/** A bend of fewer points is no bend: the straights either side meet. */
const MIN_BEND_POINTS = 6
/** How many points either end a heading is read over on the chain. */
const HEADING_POINTS = 5

type Dir = [number, number]

const unit = (v: Dir): Dir => {
  const l = Math.hypot(v[0], v[1])
  return l > 0 ? [v[0] / l, v[1] / l] : [1, 0]
}

/** The way a run of chain points travels at one of its ends. */
function travel(points: readonly Vec2[], end: 'start' | 'end'): Dir {
  const k = Math.min(HEADING_POINTS, points.length - 1)
  if (k < 1) return [1, 0]
  return end === 'start'
    ? unit([points[k][0] - points[0][0], points[k][1] - points[0][1]])
    : unit([points[points.length - 1][0] - points[points.length - 1 - k][0], points[points.length - 1][1] - points[points.length - 1 - k][1]])
}

/** The direction a fitted piece runs at one of its ends, the way the chain
 *  goes: a line's along it, an arc's along its tangent there. */
function heading(seg: ChainSegment, end: 'start' | 'end'): Dir {
  const t = travel(seg.points, end)
  let d: Dir
  if (seg.kind === 'line') d = [...(seg.fit as FlatLineFit).dir] as Dir
  else {
    const fit = seg.fit as FlatArcFit
    const p = end === 'start' ? seg.points[0] : seg.points[seg.points.length - 1]
    d = unit([-(p[1] - fit.center[1]), p[0] - fit.center[0]])
  }
  return d[0] * t[0] + d[1] * t[1] < 0 ? [-d[0], -d[1]] : d
}

const turnDeg = (a: Dir, b: Dir) => (Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1]))) * 180) / Math.PI

/** The worst miss of points off the line fitted to them, and the line. */
function lineOf(points: readonly Vec2[]): { fit: FlatLineFit; worst: number } | null {
  if (points.length < 2) return null
  try {
    const fit = fitLinePoints(points)
    let worst = 0
    for (const p of points) worst = Math.max(worst, Math.abs((p[0] - fit.center[0]) * -fit.dir[1] + (p[1] - fit.center[1]) * fit.dir[0]))
    return { fit, worst }
  } catch (e) {
    if (e instanceof FitError) return null
    throw e
  }
}

/** Whether a run bows like a curve: an arc, or a cubic across its line,
 *  holds it far closer than the line does, and stands off the line by more
 *  than `bulge` somewhere along it. */
function bows(points: readonly Vec2[], line: FlatLineFit, bulge: number): boolean {
  const n = points.length
  if (n < 8) return false
  const off = (p: Vec2) => (p[0] - line.center[0]) * -line.dir[1] + (p[1] - line.center[1]) * line.dir[0]
  const along = (p: Vec2) => (p[0] - line.center[0]) * line.dir[0] + (p[1] - line.center[1]) * line.dir[1]
  let lineSq = 0
  for (const p of points) lineSq += off(p) ** 2
  const lineRms = Math.sqrt(lineSq / n)
  // An arc.
  try {
    const arc = fitArcPoints(points)
    let arcSq = 0
    let stand = 0
    for (const p of points) {
      arcSq += (Math.hypot(p[0] - arc.center[0], p[1] - arc.center[1]) - arc.radius) ** 2
      // How far the arc stands off the line at this point.
      const q = [p[0] - arc.center[0], p[1] - arc.center[1]]
      const l = Math.hypot(q[0], q[1]) || 1
      stand = Math.max(stand, Math.abs(off([arc.center[0] + (q[0] / l) * arc.radius, arc.center[1] + (q[1] / l) * arc.radius])))
    }
    if (Math.sqrt(arcSq / n) < BOW_RMS_RATIO * lineRms && stand > bulge) return true
  } catch (e) {
    if (!(e instanceof FitError)) throw e
  }
  // A cubic of the offset along the line, on the run scaled to ±1.
  let lo = Infinity
  let hi = -Infinity
  for (const p of points) {
    const t = along(p)
    lo = Math.min(lo, t)
    hi = Math.max(hi, t)
  }
  const half = (hi - lo) / 2
  if (!(half > 0)) return false
  const mid = (hi + lo) / 2
  const a = new Float64Array(16)
  const b = new Float64Array(4)
  for (const p of points) {
    const t = (along(p) - mid) / half
    const row = [1, t, t * t, t * t * t]
    const h = off(p)
    for (let r = 0; r < 4; r++) {
      b[r] += row[r] * h
      for (let c = 0; c < 4; c++) a[r * 4 + c] += row[r] * row[c]
    }
  }
  const k = solveLinear(4, a, b)
  if (!k) return false
  const cubic = (t: number) => k[0] + k[1] * t + k[2] * t * t + k[3] * t * t * t
  let cubicSq = 0
  for (const p of points) cubicSq += (off(p) - cubic((along(p) - mid) / half)) ** 2
  let stand = 0
  for (let i = 0; i <= 20; i++) stand = Math.max(stand, Math.abs(cubic(-1 + i / 10)))
  return Math.sqrt(cubicSq / n) < BOW_RMS_RATIO * lineRms && stand > bulge
}

const runLength = (points: readonly Vec2[]) => {
  let l = 0
  for (let i = 1; i < points.length; i++) l += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])
  return l
}

/** Points end to end, a point shared at a join kept once. */
function joinPoints(runs: readonly (readonly Vec2[])[]): Vec2[] {
  const out: Vec2[] = []
  for (const r of runs) {
    for (const p of r) {
      const q = out[out.length - 1]
      if (q && Math.abs(q[0] - p[0]) < 1e-9 && Math.abs(q[1] - p[1]) < 1e-9) continue
      out.push(p)
    }
  }
  return out
}

/** How far a run of points turns along its length, degrees. */
function turning(points: readonly Vec2[]): number {
  const step = Math.max(1, Math.floor(points.length / 40))
  let total = 0
  let last: Dir | null = null
  for (let i = step; i < points.length; i += step) {
    const d = unit([points[i][0] - points[i - step][0], points[i][1] - points[i - step][1]])
    if (last) total += turnDeg(last, d)
    last = d
  }
  return total
}

/** A bend as the fewest arcs within the tolerance, or one spline. */
function bendPieces(points: Vec2[], tolerance: number, maxArcs: number, closed: boolean): CleanPiece[] {
  for (let k = 1; k <= maxArcs; k++) {
    if (points.length < 5 * k) break
    try {
      const cut = arcsOfChain(points, k, { tolerance })
      const holds = cut.segments.every((s) => {
        const fit = s.fit as FlatArcFit
        return Number.isFinite(fit.radius) && s.points.every((p) => Math.abs(Math.hypot(p[0] - fit.center[0], p[1] - fit.center[1]) - fit.radius) <= tolerance)
      })
      if (holds && !(closed && k > 1)) return cut.segments.map((s) => ({ ...s, kind: 'arc' as const }))
    } catch (e) {
      if (!(e instanceof FitError)) throw e
    }
  }
  const count = Math.min(SPLINE_MAX_POINTS, Math.max(3, Math.ceil(turning(points) / SPLINE_TURN_DEG) + 2, Math.ceil(runLength(points) / SPLINE_MM)), Math.max(closed ? 3 : 2, Math.floor(points.length / 2)))
  const pts = fitPointsAlong(points, count, closed)
  if (!pts) return []
  if (!closed) {
    pts[0] = points[0]
    pts[pts.length - 1] = points[points.length - 1]
  }
  return [{ kind: 'spline', points, pts, ...(closed ? { closed: true } : {}) }]
}

/**
 * A chain read as clean outline — see the head of this file. Throws a
 * FitError when the chain is too short to fit anything to.
 */
export function cleanChain(chain: readonly Vec2[], opts: CleanOptions = {}): CleanChain {
  const base = segmentChain(chain, { ...(opts.detail !== undefined ? { detail: opts.detail } : {}), ...(opts.cutTolerance !== undefined ? { tolerance: opts.cutTolerance } : {}) })
  const tolerance = opts.tolerance ?? detailLevels(base.tolerance, opts.detail).wave
  const cornerDeg = opts.cornerDeg ?? CORNER_DEG
  const minLine = opts.minLine ?? Math.max(MIN_LINE_MM, MIN_LINE_TOLERANCES * tolerance)
  const maxArcs = Math.max(1, Math.floor(opts.maxArcs ?? MAX_ARCS))
  const segs = base.segments
  const m = segs.length
  const closed = base.closed
  const bulge = Math.max(BOW_SCATTERS * base.scatter, base.tolerance)
  const straightLine = (points: readonly Vec2[]) => {
    const l = lineOf(points)
    return l && l.worst <= tolerance && !bows(points, l.fit, bulge) ? l : null
  }

  // ---- where the corners are: joins turning cornerDeg or more ----------------
  const cornerAt = segs.map((s, i) => {
    if (!closed && i === m - 1) return false
    const next = segs[(i + 1) % m]
    return Boolean(s.cornerAfter) || turnDeg(heading(s, 'end'), heading(next, 'start')) >= cornerDeg
  })

  // ---- the runs between corners ----------------------------------------------
  const runs: ChainSegment[][] = []
  let loopRun = false
  if (closed && !cornerAt.some(Boolean)) {
    runs.push(segs.slice())
    loopRun = true
  } else {
    const start = closed ? (cornerAt.findIndex(Boolean) + 1) % m : 0
    let run: ChainSegment[] = []
    for (let k = 0; k < m; k++) {
      const i = (start + k) % m
      run.push(segs[i])
      if (cornerAt[i] || k === m - 1) {
        runs.push(run)
        run = []
      }
    }
  }

  // ---- each run: straights, and one smooth piece between them ---------------
  const pieces: CleanPiece[] = []
  const cornerAfter: boolean[] = []
  for (const run of runs) {
    const points = joinPoints(run.map((s) => s.points))
    const made: CleanPiece[] = []
    const whole = loopRun ? null : straightLine(points)
    if (whole) {
      made.push({ kind: 'line', lo: 0, hi: points.length - 1, points, fit: whole.fit })
    } else {
      // The straights: lines of the cut that hold every point within the
      // tolerance over minLine, neighbours that one line holds merged.
      const straight = run.map((s) => (s.kind === 'line' && runLength(s.points) >= minLine ? straightLine(s.points) : null))
      // Straights meeting at a shallow turn that no one line holds are the
      // chords of a curve: both go to the bend.
      const chord = straight.map(() => false)
      const joins = loopRun ? run.length : run.length - 1
      for (let k = 0; k < joins; k++) {
        const j = (k + 1) % run.length
        if (!straight[k] || !straight[j]) continue
        if (turnDeg(heading(run[k], 'end'), heading(run[j], 'start')) <= CHORD_TURN_DEG) continue
        if (straightLine(joinPoints([run[k].points, run[j].points]))) continue
        // The shorter is the chord; two of a length are both chords.
        const lk = runLength(run[k].points)
        const lj = runLength(run[j].points)
        if (lk <= 1.5 * lj) chord[k] = true
        if (lj <= 1.5 * lk) chord[j] = true
      }
      chord.forEach((c, k) => {
        if (c) straight[k] = null
      })
      // On a loop, start at a straight so no bend wraps round the seam.
      const first = loopRun ? straight.findIndex((x) => x !== null) : 0
      if (loopRun && first < 0) {
        made.push(...bendPieces(points, tolerance, 1, true))
      } else {
        const order = run.map((_, k) => (first + k) % run.length)
        let bend: Vec2[][] = []
        let line: Vec2[][] = []
        const flushLine = () => {
          if (line.length === 0) return
          const pts = joinPoints(line)
          const l = lineOf(pts)!
          made.push({ kind: 'line', lo: 0, hi: pts.length - 1, points: pts, fit: l.fit })
          line = []
        }
        const flushBend = () => {
          if (bend.length === 0) return
          const pts = joinPoints(bend)
          if (pts.length >= MIN_BEND_POINTS) made.push(...bendPieces(pts, tolerance, maxArcs, false))
          bend = []
        }
        for (const k of order) {
          const s = run[k]
          if (straight[k]) {
            flushBend()
            // A straight in line with the one before it is the same line.
            if (line.length > 0 && !straightLine(joinPoints([...line, s.points]))) flushLine()
            line.push(s.points)
          } else {
            flushLine()
            bend.push(s.points)
          }
        }
        flushLine()
        flushBend()
      }
    }
    for (let k = 0; k < made.length; k++) {
      pieces.push(made[k])
      cornerAfter.push(k === made.length - 1 && !loopRun)
    }
  }
  if (!closed && cornerAfter.length > 0) cornerAfter[cornerAfter.length - 1] = false
  if (loopRun && pieces.length > 0) cornerAfter[cornerAfter.length - 1] = false
  const corners = cornerAt.filter(Boolean).length
  return { pieces, cornerAfter, corners, points: base.points, closed, scatter: base.scatter, spacing: base.spacing, tolerance }
}

/** The gap two pieces' ends may be apart and still be joined, mm. */
const JOIN_GAP_MM = 2

/**
 * A clean chain's pieces on the sketch, each with its slice points behind
 * it, joined end to end in order: coincident at every join, tangent across
 * every join that is not a corner. A loop of one arc is a circle.
 */
export function placeClean(sketch: Sketch, cut: CleanChain): PlacedSegment[] {
  const placed = cut.pieces.map((p): PlacedSegment => {
    if (p.kind !== 'spline') return placeSegment(sketch, p, cut.scatter)
    const id = addEntity(sketch, { kind: 'spline', pts: p.pts, ...(p.closed ? { closed: true } : {}), points: p.points, scatter: Math.max(cut.scatter, 1e-3) })
    return p.closed ? { id, from: 'p0', to: 'p0' } : { id, from: 'a', to: 'b' }
  })
  const n = placed.length
  if (n === 1 && cut.closed) {
    const e = entityOf(sketch, placed[0].id)
    if (e?.kind === 'arc') {
      const idx = sketch.entities.findIndex((x) => x.id === e.id)
      sketch.entities[idx] = { id: e.id, kind: 'circle', c: e.c, r: e.r, points: e.points, scatter: e.scatter }
    }
    return placed
  }
  const pairs = cut.closed ? n : n - 1
  for (let i = 0; i < pairs; i++) {
    const a = placed[i]
    const b = placed[(i + 1) % n]
    const p = { entity: a.id, at: a.to }
    const q = { entity: b.id, at: b.from }
    const tangent = joinEnds(sketch, p, q, JOIN_GAP_MM)
    // Smooth joins are tangent: joinEnds makes a line and an arc so where
    // they already meet so; the rest — a spline, a fillet fitted a hair off
    // its side — take the relation, and the solver settles them. Two lines
    // left apart in a run turn a little at a dropped bend: no relation.
    const bothLines = entityOf(sketch, a.id)?.kind === 'line' && entityOf(sketch, b.id)?.kind === 'line'
    if (!cut.cornerAfter[i] && !tangent && !bothLines) addConstraint(sketch, { kind: 'tangent', a: a.id, b: b.id })
  }
  return placed
}
