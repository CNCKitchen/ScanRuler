// SPDX-License-Identifier: AGPL-3.0-only
// A shadow's loops made fit to stand as a block. A shadow is read off a
// scan, not drawn, and its loops carry what a scan leaves: a hair's gap
// where two pieces should meet, a piece of almost nothing, a spike out
// along a line and straight back, a loop pinched to a point where two lobes
// of the silhouette touch, and see-through pinholes where scanning markers
// let the light through. A face the kernel makes from such a loop is not
// closed, and the Extract that stands it up fails. Here, on the sheet:
//
//   - pieces shorter than TINY_MM are dropped and every gap is closed — a
//     gap within the shadow's tolerance by moving the next piece's start
//     onto the last one's end, a wider one by a line across it;
//   - a line that runs straight back along the one before (a spike) is
//     taken out with it;
//   - a loop that comes back to a corner it passed is split there into the
//     loops either side;
//   - holes of less area than a circle `minHole` mm across are left out,
//     and so is a hole no outer loop holds;
//
// and what was done is said, for the step's warning. Holes that touch each
// other or the outline are left as they are: the build stands their blocks
// apart and cuts them (primitives.ts), which a single face cannot hold.

import type { Vec2 } from '../../../src/core/flat/types'
import type { ShadowPiece, ShadowShape } from '../../../src/core/section/shadow'

/** A piece shorter than this, mm, is a piece of nothing. */
const TINY_MM = 1e-3
/** Two corners nearer than this, mm, are one — where a loop is pinched. */
const PINCH_MM = 1e-3
/** A gap this wide or narrower, mm, is closed by moving an end — or the
 *  shadow's tolerance, where that is wider. */
const SNAP_MM = 0.01
/** Two lines meeting this close to straight back (the cosine) are a spike. */
const SPIKE_COS = -0.9999

/** A piece on the sheet as the kernel takes it: an arc by its two ends and
 *  a point between, so that moving an end keeps it on a circle. */
export type SheetPiece = { kind: 'line'; a: Vec2; b: Vec2 } | { kind: 'arc'; a: Vec2; m: Vec2; b: Vec2 } | { kind: 'circle'; c: Vec2; r: number }

export interface SheetLoop {
  hole: boolean
  pieces: SheetPiece[]
}

/** What the mending did, counted. */
export interface Mended {
  gaps: number
  widestGap: number
  bridged: number
  tiny: number
  spikes: number
  pinched: number
  degenerate: number
  smallHoles: number
  strayHoles: number
}

const dist = (p: Vec2, q: Vec2) => Math.hypot(p[0] - q[0], p[1] - q[1])

/** The middle of an arc piece, on its circle. */
function midOf(p: Extract<ShadowPiece, { kind: 'arc' }>): Vec2 {
  const a = Math.atan2(p.from[1] - p.center[1], p.from[0] - p.center[0]) + p.sweep / 2
  return [p.center[0] + p.radius * Math.cos(a), p.center[1] + p.radius * Math.sin(a)]
}

export function sheetPiece(p: ShadowPiece): SheetPiece {
  if (p.kind === 'circle') return { kind: 'circle', c: p.center, r: p.radius }
  if (p.kind === 'line') return { kind: 'line', a: p.from, b: p.to }
  return { kind: 'arc', a: p.from, m: midOf(p), b: p.to }
}

/** The loop as a polygon: a line's start, an arc's start and middle. */
function polygonOf(pieces: readonly SheetPiece[]): Vec2[] {
  const out: Vec2[] = []
  for (const p of pieces) {
    if (p.kind === 'circle') {
      for (let k = 0; k < 24; k++) out.push([p.c[0] + p.r * Math.cos((k * Math.PI) / 12), p.c[1] + p.r * Math.sin((k * Math.PI) / 12)])
      continue
    }
    out.push(p.a)
    if (p.kind === 'arc') out.push(p.m)
  }
  return out
}

/** Signed area, positive counter-clockwise — a circle's taken as positive. */
export function sheetArea(pieces: readonly SheetPiece[]): number {
  if (pieces.length === 1 && pieces[0].kind === 'circle') return Math.PI * pieces[0].r ** 2
  const pts = polygonOf(pieces)
  let s = 0
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]
    const q = pts[(i + 1) % pts.length]
    s += p[0] * q[1] - q[0] * p[1]
  }
  return s / 2
}

function inPolygon(q: Vec2, poly: readonly Vec2[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > q[1] !== yj > q[1] && q[0] < ((xj - xi) * (q[1] - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

const startOf = (p: SheetPiece): Vec2 => (p.kind === 'circle' ? p.c : p.a)
const endOf = (p: SheetPiece): Vec2 => (p.kind === 'circle' ? p.c : p.b)
const withStart = (p: SheetPiece, a: Vec2): SheetPiece => (p.kind === 'circle' ? p : { ...p, a })

function tiny(p: SheetPiece): boolean {
  if (p.kind === 'circle') return !(p.r > TINY_MM)
  if (p.kind === 'line') return dist(p.a, p.b) < TINY_MM
  return dist(p.a, p.b) < TINY_MM && dist(p.a, p.m) < TINY_MM
}

/** One loop's pieces joined end to start, the pieces of nothing and the
 *  spikes taken out, then split at every corner it comes back to. */
function mendLoop(pieces: SheetPiece[], snap: number, m: Mended): SheetPiece[][] {
  if (pieces.length === 1 && pieces[0].kind === 'circle') return tiny(pieces[0]) ? [] : [pieces]
  let ps: SheetPiece[] = pieces.filter((p) => p.kind !== 'circle')
  const kept = ps.filter((p) => !tiny(p))
  m.tiny += ps.length - kept.length
  ps = kept
  if (ps.length < 2) return []

  // Every end met by the next piece's start.
  const joined: SheetPiece[] = [ps[0]]
  const meet = (prev: SheetPiece, next: SheetPiece): SheetPiece[] => {
    const gap = dist(endOf(prev), startOf(next))
    if (!(gap > 0)) return [next]
    if (gap <= snap) {
      m.gaps++
      m.widestGap = Math.max(m.widestGap, gap)
      return [withStart(next, endOf(prev))]
    }
    m.bridged++
    return [{ kind: 'line', a: endOf(prev), b: startOf(next) }, next]
  }
  for (let i = 1; i < ps.length; i++) joined.push(...meet(joined[joined.length - 1], ps[i]))
  // The last piece meets the first: the first piece's start moves.
  const closing = meet(joined[joined.length - 1], joined[0])
  if (closing.length === 2) joined.push(closing[0])
  else joined[0] = closing[0]
  ps = joined

  // A line straight back along the line before it goes with it.
  for (let changed = true; changed && ps.length >= 2; ) {
    changed = false
    for (let i = 0; i < ps.length && ps.length >= 2; i++) {
      const p = ps[i]
      const q = ps[(i + 1) % ps.length]
      if (p.kind !== 'line' || q.kind !== 'line') continue
      const d1: Vec2 = [p.b[0] - p.a[0], p.b[1] - p.a[1]]
      const d2: Vec2 = [q.b[0] - q.a[0], q.b[1] - q.a[1]]
      const l1 = Math.hypot(d1[0], d1[1])
      const l2 = Math.hypot(d2[0], d2[1])
      if ((d1[0] * d2[0] + d1[1] * d2[1]) / (l1 * l2) > SPIKE_COS) continue
      const j = (i + 1) % ps.length
      const merged: SheetPiece[] = dist(p.a, q.b) >= TINY_MM ? [{ kind: 'line', a: p.a, b: q.b }] : []
      if (j === 0) ps = [...merged, ...ps.slice(1, i)]
      else ps.splice(i, 2, ...merged)
      m.spikes++
      changed = true
      break
    }
  }
  if (ps.length < 2) return []

  // A corner the loop comes back to splits it into the loops either side.
  for (let i = 0; i < ps.length; i++) {
    for (let j = i + 2; j < ps.length; j++) {
      if (i === 0 && j === ps.length - 1) continue
      if (dist(startOf(ps[i]), startOf(ps[j])) >= PINCH_MM) continue
      m.pinched++
      const one = ps.slice(i, j)
      const other = [...ps.slice(j), ...ps.slice(0, i)]
      // The corner made one point in both.
      one[0] = withStart(one[0], startOf(ps[j]))
      return [...mendLoop(one, snap, m), ...mendLoop(other, snap, m)]
    }
  }
  return [ps]
}

export interface MendedRegions {
  regions: { outer: SheetPiece[]; holes: SheetPiece[][] }[]
  mended: Mended
}

/** The shadow's loops mended and gathered into regions — each outer loop
 *  with the holes it holds, the smallest outer round a hole taking it —
 *  the holes of less area than a circle `minHole` mm across left out. */
export function mendShadow(sh: ShadowShape, minHole = 0): MendedRegions {
  const m: Mended = { gaps: 0, widestGap: 0, bridged: 0, tiny: 0, spikes: 0, pinched: 0, degenerate: 0, smallHoles: 0, strayHoles: 0 }
  const snap = Math.max(SNAP_MM, sh.tolerance)
  const smallest = minHole > 0 ? (Math.PI * minHole * minHole) / 4 : 0
  const loops: SheetLoop[] = []
  for (const l of sh.loops) {
    for (const pieces of mendLoop(l.pieces.map(sheetPiece), snap, m)) {
      const area = Math.abs(sheetArea(pieces))
      if (!(area > TINY_MM * TINY_MM)) {
        m.degenerate++
        continue
      }
      if (l.hole && area < smallest) {
        m.smallHoles++
        continue
      }
      loops.push({ hole: l.hole, pieces })
    }
  }
  const outers = loops.filter((l) => !l.hole)
  const polys = outers.map((l) => polygonOf(l.pieces))
  const areas = outers.map((l) => Math.abs(sheetArea(l.pieces)))
  const regions = outers.map((l) => ({ outer: l.pieces, holes: [] as SheetPiece[][] }))
  for (const hole of loops.filter((l) => l.hole)) {
    // A hole is held by the outer most of its corners lie in — a hole that
    // touches the outline has corners on it.
    const pts = polygonOf(hole.pieces)
    let best = -1
    for (let i = 0; i < outers.length; i++) {
      const inside = pts.filter((p) => inPolygon(p, polys[i])).length
      if (inside * 2 >= pts.length && (best < 0 || areas[i] < areas[best])) best = i
    }
    if (best >= 0) regions[best].holes.push(hole.pieces)
    else m.strayHoles++
  }
  return { regions, mended: m }
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** What the mending did, in a sentence for the step's warning — or null. */
export function mendedWords(name: string, m: Mended, minHole: number): string | null {
  const said: string[] = []
  // units-ok: build message, also the agent's answer
  if (m.smallHoles > 0) said.push(`left out ${plural(m.smallHoles, 'hole')} smaller than a Ø${minHole} mm circle (minHole)`)
  // units-ok: build message, also the agent's answer
  if (m.gaps > 0) said.push(`closed ${plural(m.gaps, 'gap')} between pieces (the widest ${m.widestGap.toPrecision(2)} mm)`)
  if (m.bridged > 0) said.push(`bridged ${plural(m.bridged, 'wider gap')} with a line`)
  // units-ok: build message, also the agent's answer
  if (m.tiny > 0) said.push(`dropped ${plural(m.tiny, 'piece')} shorter than ${TINY_MM} mm`)
  if (m.spikes > 0) said.push(`took out ${plural(m.spikes, 'spike')} that ran out and straight back`)
  if (m.pinched > 0) said.push(`split ${plural(m.pinched, 'loop')} pinched to a point`)
  if (m.degenerate > 0) said.push(`dropped ${plural(m.degenerate, 'loop')} with no area`)
  if (m.strayHoles > 0) said.push(`left out ${plural(m.strayHoles, 'hole')} no outline holds`)
  if (said.length === 0) return null
  return `${name}'s outline was mended before it stood: ${said.join('; ')}.`
}
