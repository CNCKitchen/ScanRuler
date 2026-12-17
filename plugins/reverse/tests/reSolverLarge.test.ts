// SPDX-License-Identifier: AGPL-3.0-only
// A sketch of hundreds of pieces must solve in a moment, not hold the page
// for minutes: the shadow of a 650 mm headlight (one outline of 736 pieces
// round 78 hole loops) and a fitted outline of 200 pieces were each a dense
// solve over thousands of unknowns and froze the tab. The sparse solve must
// land where the dense one does, report the same, and a sketch past what it
// can take must be refused with a reason rather than left to run.
import { describe, expect, it } from 'vitest'
import type { ShadowShape } from '../../../src/core/section/shadow'
import { shadowSketch } from '../core/shadowPieces'
import { addConstraint, addEntity, emptySketch, type Sketch, type SketchEntity } from '../core/sketch'
import { solveSketch } from '../core/solver'
import { XY } from './reKit'

type V2 = [number, number]

/** An outline of `nOuter` lines round a wavy ellipse, with `nHoles` small
 *  polygon holes inside it, as a shadow section reads one. */
function bigShadow(nOuter: number, nHoles: number): ShadowShape {
  const loops: ShadowShape['loops'] = []
  const r = (t: number) => 250 + 20 * Math.sin(7 * t)
  const at = (t: number): V2 => [r(t) * Math.cos(t), 0.6 * r(t) * Math.sin(t)]
  loops.push({
    hole: false,
    pieces: Array.from({ length: nOuter }, (_, i) => ({ kind: 'line' as const, from: at((i / nOuter) * 2 * Math.PI), to: at(((i + 1) / nOuter) * 2 * Math.PI) })),
  })
  for (let h = 0; h < nHoles; h++) {
    const cx = -180 + (h % 13) * 28
    const cy = -60 + Math.floor(h / 13) * 22
    const n = 6 + (h % 15)
    const p = (i: number): V2 => [cx + 4 * Math.cos((-i / n) * 2 * Math.PI), cy + 4 * Math.sin((-i / n) * 2 * Math.PI)]
    loops.push({ hole: true, pieces: Array.from({ length: n }, (_, i) => ({ kind: 'line' as const, from: p(i), to: p(i + 1) })) })
  }
  return { loops, area: 1, play: 0, tolerance: 0.3, smoothDeg: 30, margin: { min: 0, max: 0.6 }, cell: 0.16, widened: false, extent: { min: -100, max: 100 }, frame: XY }
}

/** A closed outline of `n` fitted lines, each with its slice points a
 *  little off it and its ends a little apart from its neighbours', held
 *  together end to end — a fit's chain before the solve closes it. */
function fittedLoop(n: number): Sketch {
  const sketch = emptySketch()
  let seed = 7
  const noise = () => {
    seed = (seed * 16807) % 2147483647
    return (seed / 2147483647 - 0.5) * 0.04
  }
  const corner = (i: number): V2 => {
    const t = (i / n) * 2 * Math.PI
    return [120 * Math.cos(t) + 8 * Math.cos(5 * t), 70 * Math.sin(t)]
  }
  const ids: number[] = []
  for (let i = 0; i < n; i++) {
    const a = corner(i)
    const b = corner(i + 1)
    const points: V2[] = Array.from({ length: 24 }, (_, k) => {
      const s = (k + 0.5) / 24
      return [a[0] + (b[0] - a[0]) * s + noise(), a[1] + (b[1] - a[1]) * s + noise()]
    })
    ids.push(addEntity(sketch, { kind: 'line', a: [a[0] + noise(), a[1] + noise()], b: [b[0] + noise(), b[1] + noise()], points, scatter: 0.01 } as SketchEntity))
  }
  for (let i = 0; i < n; i++) addConstraint(sketch, { kind: 'coincident', p: { entity: ids[i], at: 'b' }, q: { entity: ids[(i + 1) % n], at: 'a' } })
  return sketch
}

const clone = (s: Sketch): Sketch => JSON.parse(JSON.stringify(s)) as Sketch

function maxMove(a: Sketch, b: Sketch): number {
  let worst = 0
  a.entities.forEach((e, i) => {
    const f = b.entities[i] as unknown as Record<string, unknown>
    for (const [key, v] of Object.entries(e)) {
      if (key === 'points') continue
      const w = f[key]
      if (Array.isArray(v) && typeof v[0] === 'number') v.forEach((x: number, k) => (worst = Math.max(worst, Math.abs(x - (w as number[])[k]))))
      else if (typeof v === 'number' && key !== 'id' && key !== 'scatter') worst = Math.max(worst, Math.abs(v - (w as number)))
    }
  })
  return worst
}

describe('a large sketch', () => {
  it('solves the shadow of a headlight — 1732 pieces — in a moment, as it stands', () => {
    const sketch = shadowSketch(bigShadow(736, 78), XY)
    expect(sketch.entities.length).toBe(1732)
    const before = clone(sketch)
    const t = performance.now()
    const report = solveSketch(sketch)
    const ms = performance.now() - t
    expect(report.ok).toBe(true)
    expect(report.redundant).toBe(0)
    expect(maxMove(sketch, before)).toBeLessThan(1e-6)
    expect(ms).toBeLessThan(5000)
  })

  it('closes a fitted outline of 200 pieces in a moment', () => {
    const sketch = fittedLoop(200)
    const t = performance.now()
    const report = solveSketch(sketch)
    const ms = performance.now() - t
    expect(report.ok).toBe(true)
    expect(report.softRms).toBeLessThan(0.05)
    expect(ms).toBeLessThan(8000)
  })

  it('lands where the dense solve does, and reports the same, on a sketch both can take', () => {
    for (const make of [() => shadowSketch(bigShadow(120, 12), XY), () => fittedLoop(90)]) {
      const dense = make()
      const sparse = clone(dense)
      const rd = solveSketch(dense, { linear: 'dense' })
      const rs = solveSketch(sparse, { linear: 'sparse' })
      expect(rs.ok).toBe(rd.ok)
      expect(rs.redundant).toBe(rd.redundant)
      expect(rs.equations).toBe(rd.equations)
      expect([...rs.underConstrained].sort()).toEqual([...rd.underConstrained].sort())
      expect(maxMove(sparse, dense)).toBeLessThan(1e-5)
      expect(Math.abs(rs.softRms - rd.softRms)).toBeLessThan(1e-6)
    }
  })

  it('counts a relation put twice as redundant on the sparse path too', () => {
    const sketch = fittedLoop(150)
    addConstraint(sketch, { kind: 'coincident', p: { entity: sketch.entities[0].id, at: 'b' }, q: { entity: sketch.entities[1].id, at: 'a' } })
    expect(solveSketch(sketch, { linear: 'sparse' }).redundant).toBe(2)
  })
})

describe('the sparse factor', () => {
  it('solves a banded system as the dense Cholesky does, and refuses a pattern past its limit', async () => {
    const { skylineCholesky, skylineOf, skylineSolve, skylineZeroPivots, slot } = await import('../core/sparseSym')
    // A ring of 60 unknowns, each coupled to its two neighbours: a loop's
    // normal equations, diagonally dominant.
    const n = 60
    const adj = Array.from({ length: n }, (_, i) => [(i + 1) % n, (i + n - 1) % n])
    const sky = skylineOf(n, adj, 10_000)!
    const dense = new Float64Array(n * n)
    for (let i = 0; i < n; i++) {
      dense[i * n + i] = 4 + (i % 3)
      for (const j of adj[i]) dense[i * n + j] = -1
    }
    for (let pi = 0; pi < n; pi++) for (let pj = sky.first[pi]; pj <= pi; pj++) sky.val[slot(sky, pi, pj)] = dense[sky.perm[pi] * n + sky.perm[pj]]
    const b = Array.from({ length: n }, (_, i) => Math.sin(i))
    expect(skylineCholesky(sky)).toBe(true)
    const x = skylineSolve(sky, b)
    for (let i = 0; i < n; i++) {
      let r = -b[i]
      for (let j = 0; j < n; j++) r += dense[i * n + j] * x[j]
      expect(Math.abs(r)).toBeLessThan(1e-12)
    }
    // A ring bands narrowly: far under n² entries.
    expect(sky.val.length).toBeLessThan(6 * n)
    expect(skylineOf(n, adj, 10)).toBeNull()
    // Two equal rows of a Gram matrix: one dependency.
    const g = skylineOf(2, [[1], [0]], 10)!
    g.val.set([1, 1, 1])
    expect(skylineZeroPivots(g, 1e-6)).toBe(1)
  })
})

describe('a solve that runs too long', () => {
  it('is refused with the reason, the sketch left as it was', async () => {
    const { SketchTooLargeError } = await import('../core/solver')
    const sketch = fittedLoop(120)
    const before = clone(sketch)
    expect(() => solveSketch(sketch, { linear: 'dense', budgetMs: 0 })).toThrow(SketchTooLargeError)
    expect(() => solveSketch(sketch, { linear: 'dense', budgetMs: 0 })).toThrow(/did not settle within .* stopped rather than left to hold the page/)
    expect(maxMove(sketch, before)).toBe(0)
  })
})
