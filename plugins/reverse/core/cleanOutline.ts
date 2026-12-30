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
// A run shorter than minLine is a wiggle of a noisy edge, not a stretch:
// its corners go and it joins its neighbours, so a ragged stretch is read
// as one bend — unless it is a straight step turned sharply at both ends.
// In a run, a stretch is a line only where every point lies within the
// tolerance of one line over at least minLine; what lies between the
// straights is a bend, and a bend is one smooth piece: the fewest tangent
// arcs (up to maxArcs) that hold its points within the tolerance, or a
// spline through it where none do. Rule of the piece, not of the noise:
// a bend's arc is fitted to the bend's own points, never to a chord. Arcs
// the solver could flip (near-straight, or meeting off tangent) and bends
// of a millimetre or two are not taken: the one a spline, the other no
// bend at all.
//
// Placed on a sketch (placeClean), each line and arc keeps its slice points
// behind it, as a plain fit's do; a spline is settled on its points alone
// first and placed without them. Neighbours are joined end to end —
// tangent across smooth joins of lines and arcs, free at the corners, a
// bridge line across a jog — so the solver has a handful of pieces and a
// few relations to hold, not hundreds.

import { FitError } from '../../../src/core/fit/errors'
import { fitArcPoints, fitLinePoints } from '../../../src/core/flat/fit'
import { solveLinear } from '../../../src/core/fit/linalg'
import type { FlatArcFit, FlatLineFit, Vec2 } from '../../../src/core/flat/types'
import { addConstraint, addEntity, anchorPoint, emptySketch, entityOf, type Sketch } from './sketch'
import { solveSketch } from './solver'
import { arcsOfChain, type ChainSegment, detailLevels, type PlacedSegment, placeSegment, segmentChain, type SegmentOptions } from './segment'
import { joinEnds, lineIntersection } from './corners'
import { fitPointsAlong, splineAt, splineCurve } from './sketchSpline'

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
  /** How the plain cut was taken, for a piece placeClean must cut again. */
  cut: Pick<SegmentOptions, 'detail' | 'tolerance'>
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
const SPLINE_MAX_POINTS = 12
/** A spline that crosses the outline is fitted again through up to this
 *  many points before its bend goes back to the plain cut. */
const SPLINE_UNTANGLE_POINTS = 48
/** How many rounds of untangling the loop is given. */
const UNTANGLE_ROUNDS = 3
/** Samples a crossing check takes per spline span and per arc. */
const SAMPLES_PER_SPAN = 32
const SAMPLES_PER_ARC = 32
/** The slice points kept behind a spline, per fit point: enough for the
 *  solver to settle it, few enough that a long bend solves in a moment. */
const SPLINE_POINTS_PER_FIT = 8
/** Arcs read for a bend must be ones the solver keeps: two or more meet
 *  within this many degrees of tangent already (held tangent from further
 *  off, arcs fitted on their own swing off their points), and none is
 *  flatter than this many chords of radius — a near-straight arc can flip
 *  the long way round between its ends and cross the outline. A bend whose
 *  arcs fail either is one spline. */
const ARC_JOIN_DEG = 5
const ARC_MAX_RADIUS_CHORDS = 20
/** A short run between corners is a step of the part, not a wiggle, when
 *  it is straight, at least this many tolerances long, and both its
 *  corners turn this far — see settleCorners. */
const STEP_TOLERANCES = 5
const STEP_CORNER_DEG = 60
/** A bend of fewer points, or shorter than this many mm and tolerances, is
 *  no bend: the straights either side meet. A kink of a millimetre in a
 *  scanned edge read as a spline curls into a loop once it is held tangent
 *  to both its sides, and as an arc it is a round of a fraction of a mm. */
const MIN_BEND_POINTS = 6
const MIN_BEND_MM = 2
const MIN_BEND_TOLERANCES = 4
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

/** How many points either side a spline's seed is averaged over. */
const SEED_SMOOTH_POINTS = 6

/** The points averaged over SEED_SMOOTH_POINTS either side, an open run's
 *  ends kept where they are. */
function smoothed(points: readonly Vec2[], closed: boolean): Vec2[] {
  const n = points.length
  const k = Math.min(SEED_SMOOTH_POINTS, Math.floor((n - 1) / 2))
  if (k < 1) return points.slice()
  return points.map((p, i): Vec2 => {
    if (!closed && (i === 0 || i === n - 1)) return p
    let x = 0
    let y = 0
    let c = 0
    for (let j = i - k; j <= i + k; j++) {
      const q = closed ? points[((j % n) + n) % n] : points[Math.min(n - 1, Math.max(0, j))]
      x += q[0]
      y += q[1]
      c++
    }
    return [x / c, y / c]
  })
}

/** The spline's fit points settled onto its own slice points, alone: the
 *  sketch's solve then finds each spline where its points want it, rather
 *  than walking a dozen of them there together with every other piece
 *  (a 35-piece outline with 15 splines took 45 s that way, 2 s settled). */
function settledSpline(pts: Vec2[], points: readonly Vec2[], closed: boolean): Vec2[] {
  const keep = Math.max(1, Math.ceil(points.length / (SPLINE_POINTS_PER_FIT * pts.length)))
  const behind = points.filter((_, i) => i % keep === 0 || i === points.length - 1)
  const sketch = emptySketch()
  const id = addEntity(sketch, { kind: 'spline', pts, ...(closed ? { closed: true } : {}), points: behind, scatter: 1e-3 })
  if (!closed) {
    // The ends stay on the bend's ends, which its neighbours share: let go,
    // they drift onto the data, and the join drags them back with a kink.
    for (const [at, p] of [['a', pts[0]], ['b', pts[pts.length - 1]]] as const) {
      const pin = addEntity(sketch, { kind: 'point', p: [p[0], p[1]], fixed: true })
      addConstraint(sketch, { kind: 'coincident', p: { entity: id, at }, q: { entity: pin, at: 'center' } })
    }
  }
  solveSketch(sketch)
  const e = entityOf(sketch, id)
  return e?.kind === 'spline' && e.pts.every((p) => Number.isFinite(p[0]) && Number.isFinite(p[1])) ? e.pts.map((p): Vec2 => [p[0], p[1]]) : pts
}

/** A bend as the fewest arcs within the tolerance, or one spline. */
function bendPieces(points: Vec2[], tolerance: number, maxArcs: number, closed: boolean): CleanPiece[] {
  for (let k = 1; k <= maxArcs; k++) {
    if (points.length < 5 * k) break
    try {
      const cut = arcsOfChain(points, k, { tolerance })
      const holds = cut.segments.every((s, j) => {
        const fit = s.fit as FlatArcFit
        const a = s.points[0]
        const b = s.points[s.points.length - 1]
        const chord = Math.hypot(b[0] - a[0], b[1] - a[1])
        if (!(Number.isFinite(fit.radius) && fit.radius <= ARC_MAX_RADIUS_CHORDS * chord)) return false
        if (j > 0 && turnDeg(heading(cut.segments[j - 1], 'end'), heading(s, 'start')) > ARC_JOIN_DEG) return false
        return s.points.every((p) => Math.abs(Math.hypot(p[0] - fit.center[0], p[1] - fit.center[1]) - fit.radius) <= tolerance)
      })
      if (holds && !(closed && k > 1)) return cut.segments.map((s) => ({ ...s, kind: 'arc' as const }))
    } catch (e) {
      if (!(e instanceof FitError)) throw e
    }
  }
  const count = Math.min(SPLINE_MAX_POINTS, Math.max(3, Math.ceil(turning(points) / SPLINE_TURN_DEG) + 2, Math.ceil(runLength(points) / SPLINE_MM)))
  const spline = splinePiece(points, closed, count)
  return spline ? [spline] : []
}

/** One spline along the points through `count` fit points (no more than
 *  half the points), settled on them. */
function splinePiece(points: Vec2[], closed: boolean, count: number): CleanSpline | null {
  const n = Math.min(count, Math.max(closed ? 3 : 2, Math.floor(points.length / 2)))
  // The fit points start on the bend smoothed over a few of its points: on
  // the raw slice each sits on the noise, and the solver spends hundreds of
  // rounds walking them off it.
  const pts = fitPointsAlong(smoothed(points, closed), n, closed)
  if (!pts) return null
  if (!closed) {
    pts[0] = points[0]
    pts[pts.length - 1] = points[points.length - 1]
  }
  return { kind: 'spline', points, pts: settledSpline(pts, points, closed), ...(closed ? { closed: true } : {}) }
}

/**
 * Drop the corners of every run shorter than minLine that is not a step,
 * until each run between corners is minLine long or a step. Runs are
 * walked as the corners leave them; `step` says whether a run's points are
 * straight enough and long enough to be one. Changes cornerAt in place.
 */
function settleCorners(segs: readonly ChainSegment[], cornerAt: boolean[], turnAt: readonly number[], closed: boolean, minLine: number, step: (points: Vec2[]) => boolean): void {
  const m = segs.length
  for (let guard = 0; guard < m; guard++) {
    if (!cornerAt.some(Boolean)) return
    // The runs as [first, last] segment indices, each ending at a corner
    // (an open chain's last run at its end).
    const runs: [number, number][] = []
    const start = closed ? (cornerAt.findIndex(Boolean) + 1) % m : 0
    let first = start
    for (let k = 0; k < m; k++) {
      const i = (start + k) % m
      if (cornerAt[i] || k === m - 1) {
        runs.push([first, i])
        first = (i + 1) % m
      }
    }
    let changed = false
    for (const [a, b] of runs) {
      const idx: number[] = []
      for (let i = a; ; i = (i + 1) % m) {
        idx.push(i)
        if (i === b) break
      }
      const points = joinPoints(idx.map((i) => segs[i].points))
      if (runLength(points) >= minLine) continue
      const before = (a - 1 + m) % m
      const hasBefore = closed || a > 0
      const hasAfter = closed || b < m - 1
      const sharp = (!hasBefore || turnAt[before] >= STEP_CORNER_DEG) && (!hasAfter || turnAt[b] >= STEP_CORNER_DEG)
      if (sharp && step(points)) continue
      if (hasBefore && cornerAt[before]) {
        cornerAt[before] = false
        changed = true
      }
      if (hasAfter && cornerAt[b]) {
        cornerAt[b] = false
        changed = true
      }
      if (changed) break
    }
    if (!changed) return
  }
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
  const turnAt = segs.map((s, i) => {
    if (!closed && i === m - 1) return 0
    return turnDeg(heading(s, 'end'), heading(segs[(i + 1) % m], 'start'))
  })
  const cornerAt = segs.map((s, i) => (!closed && i === m - 1 ? false : Boolean(s.cornerAfter) || turnAt[i] >= cornerDeg))
  // A corner stands only between two stretches of outline: a run shorter
  // than minLine between corners is a wiggle — a noisy edge, a scrap of
  // scan — and its corners go, so it joins the outline either side and a
  // string of wiggles is read as the one bend it is. A short straight run
  // turned sharply at both ends is a step of the part, and stays.
  settleCorners(segs, cornerAt, turnAt, closed, minLine, (points) => straightLine(points) !== null && runLength(points) >= STEP_TOLERANCES * tolerance)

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
          if (pts.length >= MIN_BEND_POINTS && runLength(pts) >= Math.max(MIN_BEND_MM, MIN_BEND_TOLERANCES * tolerance)) made.push(...bendPieces(pts, tolerance, maxArcs, false))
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
  const cut = { ...(opts.detail !== undefined ? { detail: opts.detail } : {}), ...(opts.cutTolerance !== undefined ? { tolerance: opts.cutTolerance } : {}) }
  untangle(pieces, cornerAfter, cut)
  return { pieces, cornerAfter, corners, points: base.points, closed, scatter: base.scatter, spacing: base.spacing, tolerance, cut }
}

/** A piece as a polyline along the way the chain goes, for the crossing
 *  check: a line between its ends' feet, an arc through its points' feet
 *  on the circle, a spline sampled along its curve. */
function polylineOf(p: CleanPiece): Vec2[] {
  if (p.kind === 'spline') {
    const fit = splineCurve({ pts: p.pts, ...(p.closed ? { closed: true } : {}) })
    const spans = p.closed ? p.pts.length : p.pts.length - 1
    const out: Vec2[] = []
    for (let i = 0; i <= spans * SAMPLES_PER_SPAN; i++) out.push(splineAt(fit, i / SAMPLES_PER_SPAN))
    return out
  }
  if (p.kind === 'line') {
    const f = p.fit as FlatLineFit
    const foot = (q: Vec2): Vec2 => {
      const t = (q[0] - f.center[0]) * f.dir[0] + (q[1] - f.center[1]) * f.dir[1]
      return [f.center[0] + f.dir[0] * t, f.center[1] + f.dir[1] * t]
    }
    return [foot(p.points[0]), foot(p.points[p.points.length - 1])]
  }
  const f = p.fit as FlatArcFit
  const step = Math.max(1, Math.floor(p.points.length / SAMPLES_PER_ARC))
  const out: Vec2[] = []
  for (let i = 0; i < p.points.length; i += step) {
    const q = p.points[i]
    const a = Math.atan2(q[1] - f.center[1], q[0] - f.center[0])
    out.push([f.center[0] + f.radius * Math.cos(a), f.center[1] + f.radius * Math.sin(a)])
  }
  const last = p.points[p.points.length - 1]
  const a = Math.atan2(last[1] - f.center[1], last[0] - f.center[0])
  out.push([f.center[0] + f.radius * Math.cos(a), f.center[1] + f.radius * Math.sin(a)])
  return out
}

const crossesAt = (a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean => {
  const side = (p: Vec2, q: Vec2, r: Vec2) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0
}

/** The pieces whose curves cross another's, or their own, anywhere but
 *  where neighbours meet: what makes a loop no profile a body can be made
 *  of. A grid of cells keeps it near linear in the samples. */
export function crossingPieces(pieces: readonly CleanPiece[]): Set<number> {
  return crossingPolylines(pieces.map(polylineOf))
}

/** The polylines, by index, that cross another or themselves anywhere but
 *  where neighbours meet. */
function crossingPolylines(polylines: readonly (readonly Vec2[])[]): Set<number> {
  const segs: { a: Vec2; b: Vec2; piece: number; k: number }[] = []
  polylines.forEach((line, piece) => {
    for (let i = 0; i + 1 < line.length; i++) segs.push({ a: line[i], b: line[i + 1], piece, k: segs.length })
  })
  const n = segs.length
  const out = new Set<number>()
  if (n < 3) return out
  let lo = [Infinity, Infinity]
  let hi = [-Infinity, -Infinity]
  for (const s of segs) for (const q of [s.a, s.b]) {
    lo = [Math.min(lo[0], q[0]), Math.min(lo[1], q[1])]
    hi = [Math.max(hi[0], q[0]), Math.max(hi[1], q[1])]
  }
  const cell = Math.max((hi[0] - lo[0] + hi[1] - lo[1]) / Math.sqrt(n), 1e-6)
  const grid = new Map<string, number[]>()
  segs.forEach((s, k) => {
    const x0 = Math.floor((Math.min(s.a[0], s.b[0]) - lo[0]) / cell)
    const x1 = Math.floor((Math.max(s.a[0], s.b[0]) - lo[0]) / cell)
    const y0 = Math.floor((Math.min(s.a[1], s.b[1]) - lo[1]) / cell)
    const y1 = Math.floor((Math.max(s.a[1], s.b[1]) - lo[1]) / cell)
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      const key = `${x},${y}`
      const list = grid.get(key)
      if (list) {
        for (const j of list) {
          // Neighbours along the loop share an end, which the strict test
          // does not count as a crossing: they meet there. A curve leaving a
          // join back across its neighbour does cross, a hair from the join.
          if (j === k) continue
          if (crossesAt(segs[j].a, segs[j].b, s.a, s.b)) {
            out.add(segs[j].piece)
            out.add(s.piece)
          }
        }
        list.push(k)
      } else grid.set(key, [k])
    }
  })
  return out
}

/**
 * Make the loop simple, piece by piece: a spline that crosses (a thin tab
 * read as one bend, whose two sides a dozen fit points smooth across) is
 * fitted again through twice the points, and where that still crosses —
 * or the piece is an arc — the bend goes back to the plain cut's lines and
 * arcs, which keep to its points. Changes pieces and cornerAfter in place.
 */
function untangle(pieces: CleanPiece[], cornerAfter: boolean[], cut: Pick<SegmentOptions, 'detail' | 'tolerance'>): void {
  for (let round = 0; round < UNTANGLE_ROUNDS; round++) {
    const bad = crossingPieces(pieces)
    if (bad.size === 0) return
    replacePieces(pieces, cornerAfter, bad, round, cut)
  }
}

/** The pieces at `bad` replaced: a spline, on the first round, by one
 *  through twice the points; otherwise by the plain cut of its points. */
function replacePieces(pieces: CleanPiece[], cornerAfter: boolean[], bad: ReadonlySet<number>, round: number, cut: Pick<SegmentOptions, 'detail' | 'tolerance'>): void {
  // From the last, so indices before stay put as pieces are replaced.
  for (const i of [...bad].sort((a, b) => b - a)) {
    const p = pieces[i]
    let made: CleanPiece[] | null = null
    if (p.kind === 'spline' && round === 0) {
      const denser = splinePiece(p.points, Boolean(p.closed), Math.min(SPLINE_UNTANGLE_POINTS, 2 * p.pts.length))
      if (denser) made = [denser]
    }
    if (!made) {
      try {
        const run = p.kind === 'spline' && p.closed ? [...p.points, p.points[0]] : p.points
        made = segmentChain(run, cut).segments.map((s) => ({ ...s, kind: s.kind }))
      } catch (e) {
        if (!(e instanceof FitError)) throw e
      }
    }
    if (!made || made.length === 0) continue
    const after = cornerAfter[i]
    pieces.splice(i, 1, ...made)
    // The plain cut's own joins are corners unless they meet smoothly.
    const list = made
    cornerAfter.splice(i, 1, ...list.map((m, k) => (k === list.length - 1 ? after : (m.kind !== 'spline' && Boolean(m.cornerAfter)) || !smoothJoin(m, list[k + 1]))))
  }
}

/** Whether two pieces of a cut meet within the corner angle. */
function smoothJoin(a: CleanPiece, b: CleanPiece): boolean {
  if (a.kind === 'spline' || b.kind === 'spline') return true
  return turnDeg(heading(a, 'end'), heading(b, 'start')) < CORNER_DEG
}

/** The gap two pieces' ends may be apart and still be joined, mm. */
const JOIN_GAP_MM = 2
/** How far, in gaps, two lines' carriers may cross from their ends and the
 *  lines still be joined there; further, a bridge line joins them. */
const BRIDGE_REACH_GAPS = 4
/** Two fixed splines whose ends are further apart than this are bridged. */
const SPLINE_MEET_MM = 1e-6

/**
 * A clean chain's pieces on the sketch, each with its slice points behind
 * it, joined end to end in order: coincident at every join, tangent across
 * every join that is not a corner. A loop of one arc is a circle.
 */
function placeOnce(sketch: Sketch, cut: CleanChain): { order: PlacedSegment[]; source: number[] } {
  const placed = cut.pieces.map((p): PlacedSegment => {
    if (p.kind !== 'spline') return placeSegment(sketch, p, cut.scatter)
    // Settled on its own slice points already (settledSpline): placed without
    // them, the solve only closes its joins. With them, the solver refits
    // every spline's feet round after round with all the other pieces —
    // 1500 iterations and 45 s on a 35-piece outline, against 66 and 1.3 s,
    // for the same fit.
    // Fixed where it settled, its ends on the bend's ends: free, with no
    // points to hold it, a spline follows wherever the lines and arcs either
    // side are pulled, and a short line between two of them can fold the
    // loop over at a join.
    const id = addEntity(sketch, { kind: 'spline', pts: p.pts, ...(p.closed ? { closed: true } : {}), fixed: true })
    return p.closed ? { id, from: 'p0', to: 'p0' } : { id, from: 'a', to: 'b' }
  })
  const n = placed.length
  if (n === 1 && cut.closed) {
    // A loop of one arc is a circle, and a closed spline closes itself; one
    // open piece round the whole loop (a loop with one corner) is joined to
    // itself below.
    const e = entityOf(sketch, placed[0].id)
    if (e?.kind === 'arc') {
      const idx = sketch.entities.findIndex((x) => x.id === e.id)
      sketch.entities[idx] = { id: e.id, kind: 'circle', c: e.c, r: e.r, points: e.points, scatter: e.scatter }
      return { order: placed, source: [0] }
    }
    if (e?.kind === 'spline' && e.closed) return { order: placed, source: [0] }
  }
  const pairs = cut.closed ? n : n - 1
  const order: PlacedSegment[] = []
  const source: number[] = []
  for (let i = 0; i < n; i++) {
    order.push(placed[i])
    source.push(i)
    if (i >= pairs) continue
    const a = placed[i]
    const b = placed[(i + 1) % n]
    const p = { entity: a.id, at: a.to }
    const q = { entity: b.id, at: b.from }
    // Two lines either side of a jog too short to be a bend: joined end to
    // end they could only meet where their carriers cross, which for lines
    // a few degrees apart lies far back along one of them — the solver
    // slides the joint there and the outline folds over itself. Where that
    // crossing is out of reach, a bridge line between the two ends is the jog.
    const ea = entityOf(sketch, a.id)
    const eb = entityOf(sketch, b.id)
    // Two splines, both fixed where they settled, meet only where their ends
    // already do; across the gap a blob left in a corner, a bridge line.
    if (ea?.kind === 'spline' && eb?.kind === 'spline') {
      const pa = anchorPoint(ea, p.at)
      const pb = anchorPoint(eb, q.at)
      if (Math.hypot(pb[0] - pa[0], pb[1] - pa[1]) > SPLINE_MEET_MM) {
        const bridge = addEntity(sketch, { kind: 'line', a: [pa[0], pa[1]], b: [pb[0], pb[1]] })
        addConstraint(sketch, { kind: 'coincident', p, q: { entity: bridge, at: 'a' } })
        addConstraint(sketch, { kind: 'coincident', p: { entity: bridge, at: 'b' }, q })
        order.push({ id: bridge, from: 'a', to: 'b' })
        source.push(-1)
        continue
      }
    }
    if (ea?.kind === 'line' && eb?.kind === 'line') {
      const pa = anchorPoint(ea, p.at)
      const pb = anchorPoint(eb, q.at)
      const x = lineIntersection(ea, eb)
      const reach = Math.max(BRIDGE_REACH_GAPS * JOIN_GAP_MM, 2 * Math.hypot(pb[0] - pa[0], pb[1] - pa[1]))
      const far = (v: Vec2) => Math.hypot(v[0] - pa[0], v[1] - pa[1]) > reach || Math.hypot(v[0] - pb[0], v[1] - pb[1]) > reach
      if (!x || far(x)) {
        const bridge = addEntity(sketch, { kind: 'line', a: [pa[0], pa[1]], b: [pb[0], pb[1]] })
        addConstraint(sketch, { kind: 'coincident', p, q: { entity: bridge, at: 'a' } })
        addConstraint(sketch, { kind: 'coincident', p: { entity: bridge, at: 'b' }, q })
        order.push({ id: bridge, from: 'a', to: 'b' })
        source.push(-1)
        continue
      }
    }
    const tangent = joinEnds(sketch, p, q, JOIN_GAP_MM)
    // Smooth joins are tangent: joinEnds makes a line and an arc so where
    // they already meet so; a fillet fitted a hair off its side takes the
    // relation and the solver settles it. Two lines left apart in a run turn
    // a little at a dropped bend: no relation. Nor a spline: it is settled
    // on its points already and leaves its neighbour within a degree or two;
    // held tangent with no points behind it, it bows out to meet the
    // relation.
    if (cut.cornerAfter[i] || tangent) continue
    const ka = cut.pieces[i].kind
    const kb = cut.pieces[(i + 1) % n].kind
    if ((ka === 'line' && kb === 'line') || ka === 'spline' || kb === 'spline') continue
    addConstraint(sketch, { kind: 'tangent', a: a.id, b: b.id })
  }
  return { order, source }
}

/**
 * A clean chain's pieces on the sketch — see placeOnce — checked first on a
 * sketch of their own, joined and solved as they will be: where one crosses
 * another there (a spline turning back across its neighbour a hair from a
 * corner, a line the solve slides over an arc), the pieces involved are cut
 * again (untangle's rule) and checked again. The chain's pieces change with
 * it. Returns the placed pieces in order, bridge lines included.
 */
export function placeClean(sketch: Sketch, cut: CleanChain): PlacedSegment[] {
  for (let round = 0; round < UNTANGLE_ROUNDS; round++) {
    const trial = emptySketch()
    const { order, source } = placeOnce(trial, cut)
    const bad = placedCrossings(trial, order, source)
    solveSketch(trial)
    for (const i of placedCrossings(trial, order, source)) bad.add(i)
    if (bad.size === 0) break
    const count = cut.pieces.length
    replacePieces(cut.pieces, cut.cornerAfter, bad, round, cut.cut)
    // Cut again to the same pieces: nothing left to try.
    if (cut.pieces.length === count && round > 0) break
  }
  return placeOnce(sketch, cut).order
}

/** The pieces of a placed chain whose entities cross another's, by their
 *  index in `order` (or, given `source`, the chain piece each came from, a
 *  bridge line counted against the pieces either side of it). Each entity
 *  is sampled along the way the chain goes. A loop with none is simple:
 *  findRegions makes regions of whatever a crossing closes off, slivers a
 *  tenth of a square millimetre at a join, and the region beside one is
 *  pinched there, no profile a closed body can be made of. */
export function placedCrossings(sketch: Sketch, order: readonly PlacedSegment[], source: readonly number[] = order.map((_, k) => k)): Set<number> {
  const polylines: Vec2[][] = []
  const owner: number[][] = []
  order.forEach((o, k) => {
    const e = entityOf(sketch, o.id)
    let pts: Vec2[] = []
    if (e?.kind === 'line') pts = [e.a, e.b]
    else if (e?.kind === 'arc') {
      for (let i = 0; i <= SAMPLES_PER_ARC; i++) {
        const t = e.start + (e.sweep * i) / SAMPLES_PER_ARC
        pts.push([e.c[0] + e.r * Math.cos(t), e.c[1] + e.r * Math.sin(t)])
      }
    } else if (e?.kind === 'spline') {
      const fit = splineCurve(e)
      const spans = e.closed ? e.pts.length : e.pts.length - 1
      for (let i = 0; i <= spans * SAMPLES_PER_SPAN; i++) pts.push(splineAt(fit, i / SAMPLES_PER_SPAN))
    } else return
    polylines.push(o.from === 'b' ? pts.slice().reverse() : pts)
    const n = order.length
    owner.push(source[k] >= 0 ? [source[k]] : [source[(k - 1 + n) % n], source[(k + 1) % n]].filter((x) => x >= 0))
  })
  const out = new Set<number>()
  for (const k of crossingPolylines(polylines)) for (const i of owner[k]) out.add(i)
  return out
}
