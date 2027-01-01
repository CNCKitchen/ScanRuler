// SPDX-License-Identifier: AGPL-3.0-only
// The orthogonal-distance fit of a circle or a sphere — the centre and
// radius that make Σ(|pᵢ − c| − r)² least — by Levenberg–Marquardt, from an
// algebraic start. The fixed-point iteration c ← x̄ − r̄·ū it replaces
// creeps on a partial arc or cap: capped at 100 steps (150 for a sphere)
// it stopped far short, and a 30° arc of R10 read 9.84 (issue 34). This
// converges in a handful of steps, and stops when the step has.

import { choleskySolve, solveLinear } from './linalg'

/** A step under this share of the radius (or of 1, for a radius under 1)
 *  has converged. */
const STEP_TOLERANCE = 1e-12
/** Past this damping no step lowers the sum any more: where it stands is
 *  the least, to rounding. */
const MAX_DAMPING = 1e16
/** A guard against data no step settles on; convergence ends the fit long
 *  before it — a few steps, tens on the shortest arcs. */
const MAX_STEPS = 500

/**
 * The best ball in `dim` dimensions (2 for a circle, 3 for a sphere) through
 * `n` points packed in `coords` (x, y[, z] each), from `centre` and `r`. The
 * points are best given about their centroid. `centre` is the start and is
 * not written. Null when the fit runs off to no ball (no finite, positive
 * radius).
 */
export function refineBall(dim: 2 | 3, coords: Float64Array, centre: ArrayLike<number>, r: number): { centre: number[]; r: number } | null {
  if (dim === 2) return refineCircle(coords, centre[0], centre[1], r)
  const n = coords.length / dim
  const m = dim + 1
  const c = Array.from({ length: dim }, (_, k) => centre[k])
  const cost = (cc: ArrayLike<number>, rr: number) => {
    let s = 0
    for (let i = 0; i < n; i++) {
      let d2 = 0
      for (let k = 0; k < dim; k++) {
        const d = coords[i * dim + k] - cc[k]
        d2 += d * d
      }
      const e = Math.sqrt(d2) - rr
      s += e * e
    }
    return s
  }
  let sum = cost(c, r)
  let damping = 1e-3
  const jtj = new Float64Array(m * m)
  const g = new Float64Array(m)
  const u = new Float64Array(dim)
  for (let step = 0; step < MAX_STEPS; step++) {
    // Each residual eᵢ = |pᵢ − c| − r; its gradient (−uᵢ, −1), uᵢ the unit
    // vector from the centre to the point.
    jtj.fill(0)
    g.fill(0)
    for (let i = 0; i < n; i++) {
      let d2 = 0
      for (let k = 0; k < dim; k++) {
        u[k] = coords[i * dim + k] - c[k]
        d2 += u[k] * u[k]
      }
      const d = Math.sqrt(d2)
      if (d < 1e-12) continue
      for (let k = 0; k < dim; k++) u[k] /= d
      const e = d - r
      for (let a = 0; a < m; a++) {
        const ja = a < dim ? -u[a] : -1
        g[a] += ja * e
        for (let b = a; b < m; b++) jtj[a * m + b] += ja * (b < dim ? -u[b] : -1)
      }
    }
    for (let a = 0; a < m; a++) for (let b = 0; b < a; b++) jtj[a * m + b] = jtj[b * m + a]
    let moved = false
    while (damping <= MAX_DAMPING) {
      const a = jtj.slice()
      for (let k = 0; k < m; k++) a[k * m + k] += damping * Math.max(jtj[k * m + k], 1e-300)
      const rhs = g.map((x) => -x)
      const delta = choleskySolve(m, a, rhs, 0) ?? solveLinear(m, a.slice(), rhs.slice())
      if (!delta) {
        damping *= 10
        continue
      }
      const c2 = c.map((x, k) => x + delta[k])
      const r2 = r + delta[dim]
      const sum2 = cost(c2, r2)
      if (sum2 <= sum) {
        let size = 0
        for (let k = 0; k < m; k++) size += delta[k] * delta[k]
        for (let k = 0; k < dim; k++) c[k] = c2[k]
        r = r2
        sum = sum2
        damping = Math.max(damping / 10, 1e-12)
        moved = Math.sqrt(size) >= STEP_TOLERANCE * Math.max(1, Math.abs(r))
        break
      }
      damping *= 10
    }
    if (!moved) break
  }
  if (!c.every(Number.isFinite) || !Number.isFinite(r) || !(r > 0)) return null
  return { centre: c, r }
}

/**
 * refineBall() for a circle, which is most of what is asked of it: every
 * cylinder is fitted as a circle across its axis, start after start. The
 * same sums in the same order as the general form above, term for term, so
 * that it comes to the same circle to the last digit — written out for two
 * dimensions, with the three equations of a step solved in place where the
 * general form sets up arrays for each try.
 */
function refineCircle(coords: Float64Array, c0: number, c1: number, r: number): { centre: number[]; r: number } | null {
  const n2 = coords.length
  let sum = 0
  for (let i = 0; i < n2; i += 2) {
    const d0 = coords[i] - c0, d1 = coords[i + 1] - c1
    const e = Math.sqrt(d0 * d0 + d1 * d1) - r
    sum += e * e
  }
  let damping = 1e-3
  for (let step = 0; step < MAX_STEPS; step++) {
    // JᵀJ (its upper half) and Jᵀe: −u·−u is u·u, −u·−1 is u, −1·−1 is 1.
    let g0 = 0, g1 = 0, g2 = 0
    let j00 = 0, j01 = 0, j02 = 0, j11 = 0, j12 = 0, j22 = 0
    for (let i = 0; i < n2; i += 2) {
      let u0 = coords[i] - c0, u1 = coords[i + 1] - c1
      const d = Math.sqrt(u0 * u0 + u1 * u1)
      if (d < 1e-12) continue
      u0 /= d
      u1 /= d
      const e = d - r
      g0 += -u0 * e
      j00 += u0 * u0
      j01 += u0 * u1
      j02 += u0
      g1 += -u1 * e
      j11 += u1 * u1
      j12 += u1
      g2 += -e
      j22 += 1
    }
    let moved = false
    while (damping <= MAX_DAMPING) {
      const a00 = j00 + damping * Math.max(j00, 1e-300)
      const a11 = j11 + damping * Math.max(j11, 1e-300)
      const a22 = j22 + damping * Math.max(j22, 1e-300)
      let x0 = 0, x1 = 0, x2 = 0
      let solved = false
      // Cholesky, as choleskySolve() does it with nothing counted as too
      // small.
      if (a00 > 0) {
        const l00 = Math.sqrt(a00)
        const l10 = j01 / l00
        const l20 = j02 / l00
        const d1 = a11 - l10 * l10
        if (d1 > 0) {
          const l11 = Math.sqrt(d1)
          const l21 = (j12 - l20 * l10) / l11
          const d2 = a22 - l20 * l20 - l21 * l21
          if (d2 > 0) {
            const l22 = Math.sqrt(d2)
            const y0 = -g0 / l00
            const y1 = (-g1 - l10 * y0) / l11
            const y2 = (-g2 - l20 * y0 - l21 * y1) / l22
            x2 = y2 / l22
            x1 = (y1 - l21 * x2) / l11
            x0 = (y0 - l10 * x1 - l20 * x2) / l00
            solved = true
          }
        }
      }
      if (!solved) {
        const delta = solveLinear(3, new Float64Array([a00, j01, j02, j01, a11, j12, j02, j12, a22]), new Float64Array([-g0, -g1, -g2]))
        if (!delta) {
          damping *= 10
          continue
        }
        x0 = delta[0]
        x1 = delta[1]
        x2 = delta[2]
      }
      const n0 = c0 + x0, n1 = c1 + x1
      const r2 = r + x2
      let sum2 = 0
      for (let i = 0; i < n2; i += 2) {
        const d0 = coords[i] - n0, d1 = coords[i + 1] - n1
        const e = Math.sqrt(d0 * d0 + d1 * d1) - r2
        sum2 += e * e
      }
      if (sum2 <= sum) {
        const size = x0 * x0 + x1 * x1 + x2 * x2
        c0 = n0
        c1 = n1
        r = r2
        sum = sum2
        damping = Math.max(damping / 10, 1e-12)
        moved = Math.sqrt(size) >= STEP_TOLERANCE * Math.max(1, Math.abs(r))
        break
      }
      damping *= 10
    }
    if (!moved) break
  }
  if (!Number.isFinite(c0) || !Number.isFinite(c1) || !Number.isFinite(r) || !(r > 0)) return null
  return { centre: [c0, c1], r }
}
