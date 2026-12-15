// SPDX-License-Identifier: AGPL-3.0-only
// The dense linear algebra behind the fits, borrowed as well by alignment,
// deviation, sections and export: linear systems by elimination or Cholesky,
// symmetric eigenproblems by Jacobi rotation — a plane's normal, a cylinder's
// axis from its normals and a best-fit rotation are each an extreme
// eigenvector of a small matrix — and the point-set helpers the fits share.

import type { Vec3 } from '../types'
import { cross } from '../vec'

// The generic Vec3 helpers live in '../vec'; re-exported here so the fit code
// can take its vectors and its matrices from a single import.
export { cross, dot } from '../vec'

/** Gaussian elimination with partial pivoting; a is n×n row-major, mutated. */
/**
 * Solve a symmetric positive-definite system by Cholesky — half the work
 * of elimination with pivoting, and the inner loops run along rows, which
 * is what makes it fast on a couple of hundred unknowns. `a` is read, not
 * written. Null when a pivot comes out at or below `tiny`, which for a
 * matrix scaled to unit diagonal means it is not positive definite after
 * all; the caller falls back to elimination or damps harder.
 */
export function choleskySolve(n: number, a: Float64Array, b: Float64Array, tiny = 1e-12): Float64Array | null {
  const L = new Float64Array(n * n)
  for (let j = 0; j < n; j++) {
    const rj = j * n
    let d = a[rj + j]
    for (let k = 0; k < j; k++) d -= L[rj + k] * L[rj + k]
    if (!(d > tiny)) return null
    const ljj = Math.sqrt(d)
    L[rj + j] = ljj
    for (let i = j + 1; i < n; i++) {
      const ri = i * n
      let s = a[ri + j]
      for (let k = 0; k < j; k++) s -= L[ri + k] * L[rj + k]
      L[ri + j] = s / ljj
    }
  }
  const y = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    const ri = i * n
    let s = b[i]
    for (let k = 0; k < i; k++) s -= L[ri + k] * y[k]
    y[i] = s / L[ri + i]
  }
  const x = new Float64Array(n)
  for (let i = n - 1; i >= 0; i--) {
    let s = y[i]
    for (let k = i + 1; k < n; k++) s -= L[k * n + i] * x[k]
    x[i] = s / L[i * n + i]
  }
  return x
}

export function solveLinear(n: number, a: Float64Array, b: Float64Array): Float64Array | null {
  let maxAbs = 0
  for (let i = 0; i < n * n; i++) maxAbs = Math.max(maxAbs, Math.abs(a[i]))
  const tiny = Math.max(maxAbs, 1) * 1e-13

  const x = b.slice()
  for (let col = 0; col < n; col++) {
    let pivotRow = col
    let best = Math.abs(a[col * n + col])
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(a[r * n + col])
      if (v > best) {
        best = v
        pivotRow = r
      }
    }
    if (best < tiny) return null
    if (pivotRow !== col) {
      for (let c = col; c < n; c++) {
        const t = a[col * n + c]
        a[col * n + c] = a[pivotRow * n + c]
        a[pivotRow * n + c] = t
      }
      const t = x[col]
      x[col] = x[pivotRow]
      x[pivotRow] = t
    }
    const piv = a[col * n + col]
    for (let r = col + 1; r < n; r++) {
      const f = a[r * n + col] / piv
      if (f === 0) continue
      for (let c = col; c < n; c++) a[r * n + c] -= f * a[col * n + c]
      x[r] -= f * x[col]
    }
  }
  for (let row = n - 1; row >= 0; row--) {
    let s = x[row]
    for (let c = row + 1; c < n; c++) s -= a[row * n + c] * x[c]
    x[row] = s / a[row * n + row]
  }
  return x
}

export interface Eigen3 {
  /** Eigenvalues in ascending order. */
  values: [number, number, number]
  /** Matching unit eigenvectors. */
  vectors: [Vec3, Vec3, Vec3]
}

/** Eigen decomposition of a symmetric 3×3 matrix (row-major, 9 entries) by
 *  cyclic Jacobi rotations. Plane and cylinder fitting both reduce to "which
 *  direction does this cloud of points / normals scatter least along", which
 *  is exactly the smallest eigenvector. */
export function symmetricEigen3(input: ArrayLike<number>): Eigen3 {
  const a = Float64Array.from(input, Number)
  const v = new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1])
  const pairs: [number, number][] = [
    [0, 1],
    [0, 2],
    [1, 2],
  ]

  for (let sweep = 0; sweep < 32; sweep++) {
    const off = Math.abs(a[1]) + Math.abs(a[2]) + Math.abs(a[5])
    const diag = Math.abs(a[0]) + Math.abs(a[4]) + Math.abs(a[8])
    // 1e-14 relative is as converged as float64 rotations get; a tighter gate
    // would never fire and every call would burn all the sweeps.
    if (off <= 1e-14 * diag || off === 0) break
    for (const [p, q] of pairs) {
      const apq = a[p * 3 + q]
      if (apq === 0) continue
      // Rotation angle that zeroes the (p,q) entry.
      const theta = (a[q * 3 + q] - a[p * 3 + p]) / (2 * apq)
      const sign = theta >= 0 ? 1 : -1
      const t = sign / (Math.abs(theta) + Math.sqrt(theta * theta + 1))
      const c = 1 / Math.sqrt(t * t + 1)
      const s = t * c
      for (let k = 0; k < 3; k++) {
        const akp = a[k * 3 + p]
        const akq = a[k * 3 + q]
        a[k * 3 + p] = c * akp - s * akq
        a[k * 3 + q] = s * akp + c * akq
      }
      for (let k = 0; k < 3; k++) {
        const apk = a[p * 3 + k]
        const aqk = a[q * 3 + k]
        a[p * 3 + k] = c * apk - s * aqk
        a[q * 3 + k] = s * apk + c * aqk
      }
      for (let k = 0; k < 3; k++) {
        const vkp = v[k * 3 + p]
        const vkq = v[k * 3 + q]
        v[k * 3 + p] = c * vkp - s * vkq
        v[k * 3 + q] = s * vkp + c * vkq
      }
    }
  }

  const order = [0, 1, 2].sort((i, j) => a[i * 3 + i] - a[j * 3 + j])
  const values = order.map((i) => a[i * 3 + i]) as [number, number, number]
  const vectors = order.map((i) => normalizeOrZ([v[i], v[3 + i], v[6 + i]])) as [Vec3, Vec3, Vec3]
  return { values, vectors }
}

export interface EigenN {
  /** Eigenvalues in ascending order. */
  values: number[]
  /** Matching unit eigenvectors, `vectors[i]` belonging to `values[i]`. */
  vectors: number[][]
}

/** Eigen decomposition of a symmetric n×n matrix (row-major) by cyclic Jacobi
 *  rotations — the same sweep as `symmetricEigen3`, for the sizes that one
 *  cannot serve. Absolute orientation needs the 4×4 case: Horn's closed-form
 *  solution reads the best-fit rotation off the largest eigenvector of a 4×4
 *  built from the point cross-covariance. */
export function symmetricEigenN(n: number, input: ArrayLike<number>): EigenN {
  const a = Float64Array.from(input, Number)
  const v = new Float64Array(n * n)
  for (let i = 0; i < n; i++) v[i * n + i] = 1

  for (let sweep = 0; sweep < 64; sweep++) {
    let off = 0
    let diag = 0
    for (let p = 0; p < n; p++) {
      diag += Math.abs(a[p * n + p])
      for (let q = p + 1; q < n; q++) off += Math.abs(a[p * n + q])
    }
    // Same convergence gate as symmetricEigen3: achievable in float64.
    if (off === 0 || off <= 1e-14 * diag) break
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        const apq = a[p * n + q]
        if (apq === 0) continue
        // Rotation angle that zeroes the (p,q) entry.
        const theta = (a[q * n + q] - a[p * n + p]) / (2 * apq)
        const sign = theta >= 0 ? 1 : -1
        const t = sign / (Math.abs(theta) + Math.sqrt(theta * theta + 1))
        const c = 1 / Math.sqrt(t * t + 1)
        const s = t * c
        for (let k = 0; k < n; k++) {
          const akp = a[k * n + p]
          const akq = a[k * n + q]
          a[k * n + p] = c * akp - s * akq
          a[k * n + q] = s * akp + c * akq
        }
        for (let k = 0; k < n; k++) {
          const apk = a[p * n + k]
          const aqk = a[q * n + k]
          a[p * n + k] = c * apk - s * aqk
          a[q * n + k] = s * apk + c * aqk
        }
        for (let k = 0; k < n; k++) {
          const vkp = v[k * n + p]
          const vkq = v[k * n + q]
          v[k * n + p] = c * vkp - s * vkq
          v[k * n + q] = s * vkp + c * vkq
        }
      }
    }
  }

  const order = Array.from({ length: n }, (_, i) => i).sort(
    (i, j) => a[i * n + i] - a[j * n + j],
  )
  return {
    values: order.map((i) => a[i * n + i]),
    vectors: order.map((i) => {
      const col: number[] = []
      let len = 0
      for (let k = 0; k < n; k++) {
        col.push(v[k * n + i])
        len += v[k * n + i] * v[k * n + i]
      }
      len = Math.sqrt(len)
      return len > 1e-20 ? col.map((x) => x / len) : col
    }),
  }
}

/** Unit vector, falling back to +Z for a zero-length input. Deliberately not
 *  the nullable `normalize` from '../vec': the fitting iterations need a
 *  usable direction even when a degenerate step collapses a vector, and a
 *  null contract would force a failure branch into every numeric loop. */
export function normalizeOrZ(v: Vec3): Vec3 {
  const len = Math.hypot(v[0], v[1], v[2])
  if (!(len > 1e-20)) return [0, 0, 1]
  return [v[0] / len, v[1] / len, v[2] / len]
}

/** Any two unit vectors completing `n` into a right-handed frame. */
export function orthoBasis(n: Vec3): [Vec3, Vec3] {
  const ax = Math.abs(n[0])
  const ay = Math.abs(n[1])
  const az = Math.abs(n[2])
  const helper: Vec3 = ax <= ay && ax <= az ? [1, 0, 0] : ay <= az ? [0, 1, 0] : [0, 0, 1]
  const u = normalizeOrZ(cross(n, helper))
  const v = normalizeOrZ(cross(n, u))
  return [u, v]
}

/** The mean of the points `idx` names. */
export function centroidOf(positions: Float32Array, idx: ArrayLike<number>): Vec3 {
  const n = idx.length
  let mx = 0, my = 0, mz = 0
  for (let i = 0; i < n; i++) {
    const j = idx[i] * 3
    mx += positions[j]
    my += positions[j + 1]
    mz += positions[j + 2]
  }
  return [mx / n, my / n, mz / n]
}

/** The points `idx` names as coordinates in the plane through `centre`
 *  that `u` and `v` span — where a fit across an axis looks for its circle. */
export function projectOntoPlane(positions: Float32Array, idx: ArrayLike<number>, centre: Vec3, u: Vec3, v: Vec3): { pu: Float64Array; pv: Float64Array } {
  const n = idx.length
  const pu = new Float64Array(n)
  const pv = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    const j = idx[i] * 3
    const qx = positions[j] - centre[0]
    const qy = positions[j + 1] - centre[1]
    const qz = positions[j + 2] - centre[2]
    pu[i] = qx * u[0] + qy * u[1] + qz * u[2]
    pv[i] = qx * v[0] + qy * v[1] + qz * v[2]
  }
  return { pu, pv }
}

/** The root mean square of a residual over the points `idx` names, those it
 *  has no finite answer for left out — Infinity when none is left. */
export function rmsOver(positions: Float32Array, idx: ArrayLike<number>, residual: (x: number, y: number, z: number) => number): number {
  let sumSq = 0
  let m = 0
  for (let i = 0; i < idx.length; i++) {
    const j = idx[i] * 3
    const e = residual(positions[j], positions[j + 1], positions[j + 2])
    if (!Number.isFinite(e)) continue
    sumSq += e * e
    m++
  }
  return m === 0 ? Infinity : Math.sqrt(sumSq / m)
}

/**
 * The k-th smallest of the first `n` numbers of `a` (0 for the least): what
 * sorting them and reading a[k] gives, found without putting all of them in
 * order. `a` is moved about in place. None of the numbers may be NaN.
 */
export function kthSmallest(a: Float64Array, k: number, n = a.length): number {
  let lo = 0
  let hi = n - 1
  while (hi > lo) {
    if (hi - lo < 12) {
      for (let i = lo + 1; i <= hi; i++) {
        const x = a[i]
        let j = i - 1
        while (j >= lo && a[j] > x) {
          a[j + 1] = a[j]
          j--
        }
        a[j + 1] = x
      }
      break
    }
    // Split about the middle of the first, the middle and the last.
    const mid = (lo + hi) >> 1
    if (a[mid] < a[lo]) swap(a, lo, mid)
    if (a[hi] < a[lo]) swap(a, lo, hi)
    if (a[hi] < a[mid]) swap(a, mid, hi)
    const p = a[mid]
    let i = lo
    let j = hi
    while (i <= j) {
      while (a[i] < p) i++
      while (a[j] > p) j--
      if (i <= j) {
        swap(a, i, j)
        i++
        j--
      }
    }
    if (k <= j) hi = j
    else if (k >= i) lo = i
    else break
  }
  return a[k]
}

function swap(a: Float64Array, i: number, j: number): void {
  const t = a[i]
  a[i] = a[j]
  a[j] = t
}
