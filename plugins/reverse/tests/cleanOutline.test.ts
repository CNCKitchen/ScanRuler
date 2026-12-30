// SPDX-License-Identifier: AGPL-3.0-only
// An outline read as a designer draws it (core/cleanOutline.ts): lines
// where it runs straight, one smooth piece where it bends — tangent arcs,
// or a spline where a few arcs do not hold — and corners only where it
// turns sharply. A gentle curve of large radius is one curve, never a run
// of chords; a rounded corner is an arc tangent to both sides; a ragged
// stretch of scanned edge is one piece, not dozens; and the solved sketch
// is one region, with no sliver where a bend meets a straight, and one
// simple loop: no piece crosses another, even round the tip of a thin tab
// whose edges are torn.
import { describe, expect, it } from 'vitest'
import { mulberry32 } from '../../../src/core/fit/ransac'
import type { Vec2 } from '../../../src/core/flat/types'
import { cleanChain, placeClean, placedCrossings } from '../core/cleanOutline'
import { findRegions } from '../core/regions'
import { emptySketch, entityOf } from '../core/sketch'
import { solveSketch } from '../core/solver'

const SPACING = 0.2
const SIGMA = 0.02

function noisy(pts: Vec2[], seed: number, sigma = SIGMA): Vec2[] {
  const rand = mulberry32(seed)
  const gauss = () => Math.sqrt(-2 * Math.log(Math.max(rand(), 1e-12))) * Math.cos(2 * Math.PI * rand())
  return pts.map((p, i) => {
    const q = pts[Math.min(i + 1, pts.length - 1)]
    const r = pts[Math.max(i - 1, 0)]
    const t = [q[0] - r[0], q[1] - r[1]]
    const l = Math.hypot(t[0], t[1]) || 1
    const d = gauss() * sigma
    return [p[0] - (t[1] / l) * d, p[1] + (t[0] / l) * d]
  })
}

const line = (a: Vec2, b: Vec2): Vec2[] => {
  const k = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / SPACING))
  return Array.from({ length: k }, (_, i): Vec2 => [a[0] + ((b[0] - a[0]) * i) / k, a[1] + ((b[1] - a[1]) * i) / k])
}

/** An arc about c of radius r from angle t0 to t1 (radians), the end left off. */
const arc = (c: Vec2, r: number, t0: number, t1: number): Vec2[] => {
  const k = Math.max(2, Math.round((Math.abs(t1 - t0) * r) / SPACING))
  return Array.from({ length: k }, (_, i): Vec2 => {
    const t = t0 + ((t1 - t0) * i) / k
    return [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)]
  })
}

const kinds = (pieces: { kind: string }[]) => pieces.map((p) => p.kind)

describe('clean outlines', () => {
  it('reads a rounded rectangle with a big-arc top as three lines, two fillets, the big arc and two corners', () => {
    // Bottom straight, its two corners rounded R6; the right and left sides
    // straight; the top one arc of R400 bowing up 4.5 mm over 120 mm, met by
    // the sides at sharp corners.
    const R = 6
    const W = 120
    const H = 60
    const big = 400
    const sag = big - Math.sqrt(big * big - (W / 2) ** 2)
    const cBig: Vec2 = [W / 2, H + sag - big]
    const tR = Math.atan2(H - cBig[1], W - cBig[0])
    const tL = Math.atan2(H - cBig[1], 0 - cBig[0])
    const pts = noisy(
      [
        ...line([R, 0], [W - R, 0]),
        ...arc([W - R, R], R, -Math.PI / 2, 0),
        ...line([W, R], [W, H]),
        ...arc(cBig, big, tR, tL),
        ...line([0, H], [0, R]),
        ...arc([R, R], R, Math.PI, 1.5 * Math.PI),
      ],
      1,
    )
    const cut = cleanChain([...pts, pts[0]])
    expect(cut.closed).toBe(true)
    expect(cut.corners).toBe(2)
    const k = kinds(cut.pieces)
    expect(k.filter((x) => x === 'line')).toHaveLength(3)
    expect(k.filter((x) => x === 'arc')).toHaveLength(3)
    expect(k).not.toContain('spline')
    const radii = cut.pieces.filter((p) => p.kind === 'arc').map((p) => Math.round((p as { fit: { radius: number } }).fit.radius))
    expect(radii.filter((r) => Math.abs(r - R) <= 1)).toHaveLength(2)
    expect(radii.filter((r) => Math.abs(r - big) <= 40)).toHaveLength(1)
  })

  it('reads a gentle curve of large radius as one arc, not chords', () => {
    for (const [radius, seed] of [[600, 2], [2000, 3]] as const) {
      const half = Math.asin(100 / radius)
      const pts = noisy(arc([0, -radius], radius, Math.PI / 2 + half, Math.PI / 2 - half), seed, 0.03)
      const cut = cleanChain(pts)
      expect(cut.closed).toBe(false)
      expect(kinds(cut.pieces)).toEqual(['arc'])
      expect(cut.corners).toBe(0)
    }
  })

  it('reads a freeform bend between two straights as line, spline, line, smooth at both joins', () => {
    // A wave no three arcs hold, run in and out along the straights.
    const wave: Vec2[] = []
    for (let x = 0; x < 120; x += SPACING) wave.push([50 + x, 6 * Math.sin((x / 120) * 3 * Math.PI) * Math.sin((x / 120) * Math.PI)])
    const pts = noisy([...line([0, 0], [50, 0]), ...wave, ...line([170, 0], [220, 0]), [220, 0]], 4)
    const cut = cleanChain(pts)
    expect(kinds(cut.pieces)).toEqual(['line', 'spline', 'line'])
    expect(cut.corners).toBe(0)
  })

  it('reads a noisy straight run as one line', () => {
    const cut = cleanChain(noisy([...line([0, 0], [80, 30]), [80, 30]], 5, 0.04))
    expect(kinds(cut.pieces)).toEqual(['line'])
  })

  it('keeps a corner a corner however gentle the sides round it are', () => {
    // Two R1000 sides meeting at 40°: two arcs and one corner, no fillet.
    const a = arc([0, -1000], 1000, Math.PI / 2 + 0.06, Math.PI / 2)
    const end = a[a.length - 1]
    const turn = (40 * Math.PI) / 180
    const c2: Vec2 = [end[0] + 1000 * Math.sin(turn), end[1] - 1000 * Math.cos(turn)]
    const t0 = Math.atan2(end[1] - c2[1], end[0] - c2[0])
    const b = arc(c2, 1000, t0, t0 - 0.06)
    const cut = cleanChain(noisy([...a, ...b], 6))
    expect(kinds(cut.pieces)).toEqual(['arc', 'arc'])
    expect(cut.corners).toBe(1)
  })

  it('reads a ragged stretch of edge as one piece between its straights, with no short lines', () => {
    // A 200 × 80 plate whose bottom edge is torn over 50 mm: bumps of up to
    // 0.8 mm every 1 to 3 mm, as a scan's edge reads where it lost the part.
    const rand = mulberry32(11)
    const torn: Vec2[] = []
    let x = 70
    while (x < 120) {
      const next = Math.min(120, x + 1 + 2 * rand())
      const y = (rand() - 0.5) * 1.6
      torn.push(...line([x, x === 70 ? 0 : torn[torn.length - 1][1]], [next, next === 120 ? 0 : y]))
      x = next
    }
    const pts = noisy([...line([0, 0], [70, 0]), ...torn, ...line([120, 0], [200, 0]), ...line([200, 0], [200, 80]), ...line([200, 80], [0, 80]), ...line([0, 80], [0, 0])], 12)
    const cut = cleanChain([...pts, pts[0]])
    const len = (p: { points: Vec2[] }) => Math.hypot(p.points[p.points.length - 1][0] - p.points[0][0], p.points[p.points.length - 1][1] - p.points[0][1])
    expect(cut.pieces.filter((p) => p.kind === 'line' && len(p) < 5)).toHaveLength(0)
    expect(cut.corners).toBe(4)
    // The four sides, the bottom in two around one piece for the tear.
    expect(cut.pieces.length).toBeLessThanOrEqual(6)
  })

  it('solves to one region: no sliver or loop where a bend meets a straight, nor at a kink', () => {
    // A plate with a freeform wave along its top, between straights, and a
    // 1 mm kink in its bottom edge that turns a few degrees.
    const wave: Vec2[] = []
    for (let x = 0; x < 120; x += SPACING) wave.push([150 - x, 60 + 6 * Math.sin((x / 120) * 3 * Math.PI) * Math.sin((x / 120) * Math.PI)])
    const pts = noisy(
      [
        ...line([0, 0], [80, 0]),
        ...line([80, 0], [81, 0.6]),
        ...line([81, 0.6], [180, 1.2]),
        ...line([180, 1.2], [180, 60]),
        ...line([180, 60], [150, 60]),
        ...wave,
        ...line([30, 60], [0, 60]),
        ...line([0, 60], [0, 0]),
      ],
      13,
    )
    // minLine past the wave's straightest stretch, so the wave is one spline
    // meeting the straights either side.
    const cut = cleanChain([...pts, pts[0]], { minLine: 25 })
    expect(cut.pieces.some((p) => p.kind === 'spline')).toBe(true)
    const sketch = emptySketch()
    placeClean(sketch, cut)
    expect(solveSketch(sketch).ok).toBe(true)
    const regions = findRegions(sketch)
    expect(regions).toHaveLength(1)
    expect(regions[0].holes).toHaveLength(0)
  })

  it('puts the pieces on a sketch joined end to end, tangent where smooth and free at corners', () => {
    const R = 6
    const pts = noisy([...line([R, 0], [80 - R, 0]), ...arc([80 - R, R], R, -Math.PI / 2, 0), ...line([80, R], [80, 40]), ...line([80, 40], [0, 40]), ...line([0, 40], [0, R]), ...arc([R, R], R, Math.PI, 1.5 * Math.PI)], 7)
    const cut = cleanChain([...pts, pts[0]])
    const sketch = emptySketch()
    const placed = placeClean(sketch, cut)
    expect(placed).toHaveLength(cut.pieces.length)
    const coincident = sketch.constraints.filter((c) => c.kind === 'coincident')
    const tangent = sketch.constraints.filter((c) => c.kind === 'tangent')
    expect(coincident).toHaveLength(cut.pieces.length)
    // Each fillet tangent to both its sides; the two sharp corners not.
    expect(tangent).toHaveLength(4)
    for (const p of placed) expect(entityOf(sketch, p.id)).toBeTruthy()
  })

  it('keeps a plate with a torn thin tab one simple loop at any tolerance: no piece crosses another once solved', () => {
    // A 100 × 60 plate with a tab 45 mm long and 3 mm wide off its left
    // side, the tab's two long edges torn by up to ±1 mm every 0.8 to 1.6 mm.
    // Fitted as it was, a spline round the tab's tip crossed the straight
    // beside it — one region still, but no closed body extrudes from it.
    const rand = mulberry32(22)
    const pts: Vec2[] = []
    const line = (a: Vec2, b: Vec2) => {
      const k = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.3))
      for (let i = 0; i < k; i++) pts.push([a[0] + ((b[0] - a[0]) * i) / k, a[1] + ((b[1] - a[1]) * i) / k])
    }
    const torn = (x0: number, x1: number, y0: number) => {
      const dir = Math.sign(x1 - x0)
      let x = x0
      let y = y0
      while ((x1 - x) * dir > 0) {
        const next = (x1 - x) * dir < 2 ? x1 : x + dir * (0.8 + 0.8 * rand())
        const ny = next === x1 ? y0 : y0 + (rand() - 0.5) * 2
        line([x, y], [next, ny])
        x = next
        y = ny
      }
    }
    line([-50, -30], [50, -30])
    line([50, -30], [50, 30])
    line([50, 30], [-50, 30])
    line([-50, 30], [-50, 11.5])
    torn(-50, -95, 11.5)
    line([-95, 11.5], [-95, 8.5])
    torn(-95, -50, 8.5)
    line([-50, 8.5], [-50, -30])
    for (const tolerance of [undefined, 0.5, 1.5, 3]) {
      const sketch = emptySketch()
      const order = placeClean(sketch, cleanChain([...pts, pts[0]], tolerance === undefined ? {} : { tolerance }))
      expect(solveSketch(sketch).ok, `tolerance ${tolerance}`).toBe(true)
      expect([...placedCrossings(sketch, order)], `tolerance ${tolerance}`).toEqual([])
      expect(findRegions(sketch), `tolerance ${tolerance}`).toHaveLength(1)
    }
  })
})
