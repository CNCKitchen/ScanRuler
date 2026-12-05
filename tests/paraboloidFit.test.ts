// SPDX-License-Identifier: AGPL-3.0-only
// The paraboloid fit: the residual as a true distance, the fit against
// synthetic paraboloids with known vertex, axis and focal length (noise, an offset
// patch, outliers, no normals), the analytic Jacobian against differences, and
// the seed-to-paraboloid pipeline on a paraboloid mesh with a flat skirt round it.
import { describe, expect, it } from 'vitest'
import { buildMeshGraph } from '../src/core/geometry/buildGraph'
import { fitParaboloidFromSeed, fitParaboloidOnSelection } from '../src/core/fit/fitParaboloidFromSeed'
import { orthoBasis } from '../src/core/fit/linalg'
import {
  fitParaboloidClipped,
  focusOf,
  jacobian,
  jacobianNumeric,
  paraboloidExtent,
  paraboloidFoot,
  paraboloidNormalAlign,
  paraboloidResidual,
  ransacParaboloid,
} from '../src/core/fit/paraboloid'
import { mulberry32 } from '../src/core/fit/ransac'
import type { Paraboloid, Vec3 } from '../src/core/types'
import { allIndices, gaussian } from './helpers'

const SETTINGS = { method: 'gaussian', sigma: 3 } as const

// Off every world axis and off the origin, so an axis-aligned bug cannot pass.
const VERTEX: Vec3 = [12, -7, 31]
const AXIS: Vec3 = (() => {
  const a: Vec3 = [0.3, -0.5, 0.812]
  const l = Math.hypot(...a)
  return [a[0] / l, a[1] / l, a[2] / l]
})()
const truth = (f: number): Paraboloid => ({ vx: VERTEX[0], vy: VERTEX[1], vz: VERTEX[2], ax: AXIS[0], ay: AXIS[1], az: AXIS[2], f })
const dist = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const angleDeg = (a: Vec3, b: Vec3) => (Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) * 180) / Math.PI

interface ParaboloidSpec {
  f: number
  /** The sampled disk of the aperture plane: its centre off the axis and its
   *  radius. Past the radius it is an offset patch with no vertex in it. */
  offset: number
  radius: number
  count: number
  noise?: number
  outliers?: number
  seed?: number
  /** Normals face the focus when true (scanned from the focus side). */
  normalsIn?: boolean
}

/** Points on a paraboloid with exact normals, noisy along the normal. */
function sampleParaboloid(s: ParaboloidSpec): { positions: Float32Array; normals: Float32Array } {
  const [u, v] = orthoBasis(AXIS)
  const rand = mulberry32(s.seed ?? 7)
  const positions = new Float32Array(s.count * 3)
  const normals = new Float32Array(s.count * 3)
  const flip = s.normalsIn === false ? -1 : 1
  for (let i = 0; i < s.count; i++) {
    const r = s.radius * Math.sqrt(rand())
    const th = 2 * Math.PI * rand()
    const U = s.offset + r * Math.cos(th)
    const V = r * Math.sin(th)
    const H = (U * U + V * V) / (4 * s.f)
    // The normal towards the focus: a − (U·u + V·v)/2f.
    const n = [0, 1, 2].map((k) => AXIS[k] - (U * u[k] + V * v[k]) / (2 * s.f))
    const nl = Math.hypot(n[0], n[1], n[2])
    let e = (s.noise ?? 0) * gaussian(rand)
    if (s.outliers && rand() < s.outliers) e += (rand() < 0.5 ? -1 : 1) * (5 + 10 * rand())
    for (let k = 0; k < 3; k++) {
      positions[i * 3 + k] = VERTEX[k] + U * u[k] + V * v[k] + H * AXIS[k] + (e * n[k]) / nl
      normals[i * 3 + k] = (flip * n[k]) / nl
    }
  }
  return { positions, normals }
}

function fit(spec: ParaboloidSpec, k = 3) {
  const { positions, normals } = sampleParaboloid(spec)
  const r = fitParaboloidClipped(positions, normals, allIndices(spec.count), k)
  expect(r).not.toBeNull()
  return { r: r!, positions, normals }
}

describe('the paraboloid residual', () => {
  const p = truth(40)

  it('is zero on the surface and the true distance off it, positive away from the focus', () => {
    for (const d of [0.5, 3, 20]) {
      expect(paraboloidResidual(p, VERTEX[0] - d * AXIS[0], VERTEX[1] - d * AXIS[1], VERTEX[2] - d * AXIS[2])).toBeCloseTo(d, 9)
    }
    // From the focus the nearest point is the vertex, f away, on the concave side.
    expect(paraboloidResidual(p, ...focusOf(p))).toBeCloseTo(-40, 6)
    const { positions } = sampleParaboloid({ f: 40, offset: 0, radius: 50, count: 50 })
    for (let i = 0; i < 50; i++) expect(Math.abs(paraboloidResidual(p, positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]))).toBeLessThan(1e-4)
  })

  it('matches a brute-force nearest point on deep and shallow parts', () => {
    const q: Paraboloid = { vx: 0, vy: 0, vz: 0, ax: 0, ay: 0, az: 1, f: 10 }
    for (const [x, z] of [[30, 5], [30, 40], [5, 15], [0.01, 25], [60, 120]]) {
      let best = Infinity
      for (let t = 0; t <= 200; t += 0.0005) best = Math.min(best, Math.hypot(t - x, (t * t) / 40 - z))
      expect(Math.abs(paraboloidResidual(q, x, 0, z))).toBeCloseTo(best, 4)
    }
  })

  it('aligns with the exact normals, and says which side a foot normal faces', () => {
    const { positions, normals } = sampleParaboloid({ f: 40, offset: 0, radius: 50, count: 200 })
    for (let i = 0; i < 200; i++) {
      const j = i * 3
      expect(paraboloidNormalAlign(p, positions[j], positions[j + 1], positions[j + 2], normals[j], normals[j + 1], normals[j + 2])).toBeGreaterThan(1 - 1e-6)
    }
    // The foot's normal is the one away from the focus: the sampled (focus-facing) one reversed.
    const foot = paraboloidFoot(p, positions[0], positions[1], positions[2])
    expect(foot.normal![0] * normals[0] + foot.normal![1] * normals[1] + foot.normal![2] * normals[2]).toBeCloseTo(-1, 5)
    // Above the focus on the axis two feet are as near: no one normal.
    expect(paraboloidFoot(p, VERTEX[0] + 100 * AXIS[0], VERTEX[1] + 100 * AXIS[1], VERTEX[2] + 100 * AXIS[2]).normal).toBeNull()
  })
})

describe('the paraboloid fit', () => {
  it('recovers a prime-focus paraboloid exactly without noise', () => {
    const { r } = fit({ f: 45, offset: 0, radius: 60, count: 3000 })
    expect(dist([r.model.vx, r.model.vy, r.model.vz], VERTEX)).toBeLessThan(1e-4)
    expect(dist(focusOf(r.model), focusOf(truth(45)))).toBeLessThan(1e-4)
    expect(r.model.f).toBeCloseTo(45, 4)
    expect(r.sigma).toBeLessThan(1e-4)
  })

  it('places vertex, axis and focus within the noise on a noisy deep paraboloid', () => {
    // f/D 0.25: a deep paraboloid, the focus in the aperture plane.
    const { r, positions } = fit({ f: 30, offset: 0, radius: 60, count: 8000, noise: 0.05 })
    expect(dist([r.model.vx, r.model.vy, r.model.vz], VERTEX)).toBeLessThan(0.02)
    expect(dist(focusOf(r.model), focusOf(truth(30)))).toBeLessThan(0.02)
    expect(angleDeg([r.model.ax, r.model.ay, r.model.az], AXIS)).toBeLessThan(0.05)
    // The axis points the way the paraboloid opens, towards the focus.
    expect(r.model.ax * AXIS[0] + r.model.ay * AXIS[1] + r.model.az * AXIS[2]).toBeGreaterThan(0.999)
    expect(r.sigma).toBeGreaterThan(0.04)
    expect(r.sigma).toBeLessThan(0.06)
    const ext = paraboloidExtent(positions, r.used, r.model)
    expect(ext.diameter).toBeGreaterThan(119.5)
    expect(ext.diameter).toBeLessThan(120.5)
    expect(ext.depth).toBeCloseTo(60 ** 2 / (4 * 30), 0)
  })

  it('finds an offset paraboloid whose patch holds no vertex', () => {
    // An offset patch: the patch centred 1.4 radii off the axis.
    const { r } = fit({ f: 50, offset: 56, radius: 40, count: 6000, noise: 0.03 })
    expect(dist(focusOf(r.model), focusOf(truth(50)))).toBeLessThan(0.1)
    expect(dist([r.model.vx, r.model.vy, r.model.vz], VERTEX)).toBeLessThan(0.2)
    expect(r.model.f).toBeCloseTo(50, 1)
  })

  it('is not taken by outliers', () => {
    const { r } = fit({ f: 40, offset: 0, radius: 50, count: 6000, noise: 0.03, outliers: 0.03 })
    expect(dist(focusOf(r.model), focusOf(truth(40)))).toBeLessThan(0.05)
    expect(r.used.length).toBeLessThan(6000 * 0.98)
  })

  it('does not care which way the normals point, and fits a shallow paraboloid without any', () => {
    const spec = { f: 40, offset: 0, radius: 50, count: 3000, noise: 0.02 }
    const a = sampleParaboloid(spec)
    const b = sampleParaboloid({ ...spec, normalsIn: false })
    const fa = fitParaboloidClipped(a.positions, a.normals, allIndices(3000), 3)!
    const fb = fitParaboloidClipped(b.positions, b.normals, allIndices(3000), 3)!
    expect(dist(focusOf(fa.model), focusOf(fb.model))).toBeLessThan(1e-6)
    // f/D 0.6, and no normals to lean on.
    const { positions } = sampleParaboloid({ f: 72, offset: 0, radius: 60, count: 4000, noise: 0.02 })
    const bare = fitParaboloidClipped(positions, null, allIndices(4000), 3)!
    expect(dist(focusOf(bare.model), focusOf(truth(72)))).toBeLessThan(0.1)
  })

  it('has an analytic Jacobian that matches central differences', () => {
    const { positions } = sampleParaboloid({ f: 40, offset: 20, radius: 60, count: 300, noise: 2, seed: 9 })
    // Off the truth a little, so the residuals are not all zero.
    const p = { ...truth(40), vx: VERTEX[0] + 0.7, f: 41.3 }
    const [e1, e2] = orthoBasis([p.ax, p.ay, p.az])
    const idx = allIndices(300)
    const A = jacobian(positions, idx, p, e1, e2)
    const N = jacobianNumeric(positions, idx, p, e1, e2)
    let worst = 0
    for (let i = 0; i < A.length; i++) worst = Math.max(worst, Math.abs(A[i] - N[i]) / (1 + Math.abs(N[i])))
    expect(worst).toBeLessThan(1e-4)
  })

  it('needs no start: the robust estimate on a patch, with a flat beside it', () => {
    const para = sampleParaboloid({ f: 40, offset: 0, radius: 50, count: 3000, noise: 0.03 })
    // A third as many points on a plane at the rim's height, thrown in.
    const flat = 1000
    const positions = new Float32Array((3000 + flat) * 3)
    const normals = new Float32Array((3000 + flat) * 3)
    positions.set(para.positions)
    normals.set(para.normals)
    const [u, v] = orthoBasis(AXIS)
    const rand = mulberry32(4)
    for (let i = 0; i < flat; i++) {
      const U = (rand() - 0.5) * 300, V = (rand() - 0.5) * 300
      const H = 50 ** 2 / 160
      for (let k = 0; k < 3; k++) {
        positions[(3000 + i) * 3 + k] = VERTEX[k] + U * u[k] + V * v[k] + H * AXIS[k]
        normals[(3000 + i) * 3 + k] = AXIS[k]
      }
    }
    const robust = ransacParaboloid(positions, normals, allIndices(3000 + flat), { seed: 3 })!
    expect(dist(focusOf(robust.paraboloid), focusOf(truth(40)))).toBeLessThan(0.3)
  })
})

/** A paraboloid as a triangle grid (z = ρ²/4f, the vertex at the origin, opening
 *  along +Z) with a flat skirt round its rim at the rim's height. */
function paraboloidWithSkirt(f: number, radius: number, skirt: number, rings = 40, segments = 96): Float32Array {
  const rimZ = (radius * radius) / (4 * f)
  const at = (rho: number, th: number): [number, number, number] => [rho * Math.cos(th), rho * Math.sin(th), rho <= radius ? (rho * rho) / (4 * f) : rimZ]
  const rhos: number[] = []
  for (let i = 0; i <= rings; i++) rhos.push((radius * i) / rings)
  for (let i = 1; i <= 6; i++) rhos.push(radius + (skirt * i) / 6)
  const tris: number[] = []
  for (let i = 0; i + 1 < rhos.length; i++) {
    for (let k = 0; k < segments; k++) {
      const t0 = (2 * Math.PI * k) / segments, t1 = (2 * Math.PI * (k + 1)) / segments
      const a = at(rhos[i], t0), b = at(rhos[i], t1), c = at(rhos[i + 1], t1), d = at(rhos[i + 1], t0)
      tris.push(...a, ...b, ...c, ...a, ...c, ...d)
    }
  }
  return Float32Array.from(tris)
}

describe('the seed-to-paraboloid pipeline on a paraboloid mesh', () => {
  const f = 30, radius = 40
  const graph = buildMeshGraph({ kind: 'soup', positions: paraboloidWithSkirt(f, radius, 15) })
  const seedAt = (x: number, y: number) => {
    let best = 0, bestD = Infinity
    for (let v = 0; v < graph.vertexCount; v++) {
      const d = (graph.positions[v * 3] - x) ** 2 + (graph.positions[v * 3 + 1] - y) ** 2
      if (d < bestD) {
        bestD = d
        best = v
      }
    }
    return best
  }

  it('grows over the whole surface from a click on it, and stops at the skirt', () => {
    const out = fitParaboloidFromSeed(graph, [seedAt(15, 9)], SETTINGS)
    expect(out.kind).toBe('paraboloid')
    expect(out.focalLength).toBeCloseTo(f, 1)
    expect(dist(out.center, [0, 0, 0])).toBeLessThan(0.05)
    expect(out.axis[2]).toBeGreaterThan(0.9999)
    expect(out.sigma).toBeLessThan(0.01)
    // The growing peels the creased rim's outermost rings (1 mm apart here),
    // as it does on every kind: a ring or two short of the rim, not past it.
    expect(out.diameter).toBeGreaterThan(2 * radius - 3)
    expect(out.diameter).toBeLessThan(2 * radius + 0.5)
    expect(out.depth).toBeCloseTo((out.diameter / 2) ** 2 / (4 * f), 3)
    for (const v of out.region) expect(Math.hypot(graph.positions[v * 3], graph.positions[v * 3 + 1])).toBeLessThanOrEqual(radius + 0.5)
    // A marked selection of the same surface gives the same paraboloid.
    const sel = fitParaboloidOnSelection(graph, out.region, SETTINGS)
    expect(sel.focalLength).toBeCloseTo(f, 1)
  })

  it('fails on the skirt instead of inventing a paraboloid', () => {
    expect(() => fitParaboloidFromSeed(graph, [seedAt(50, 0)], SETTINGS)).toThrow(/paraboloid/i)
  })

  it('names the limit on a surface too flat to place a focus', () => {
    // A patch of a very long-focus paraboloid across a few millimetres.
    const flat = buildMeshGraph({ kind: 'soup', positions: paraboloidWithSkirt(1e6, 5, 5, 8, 24) })
    const all = allIndices(flat.vertexCount)
    expect(() => fitParaboloidOnSelection(flat, all, SETTINGS)).toThrow(/paraboloid/i)
  })
})
