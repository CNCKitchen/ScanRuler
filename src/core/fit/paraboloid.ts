// SPDX-License-Identifier: AGPL-3.0-only
// The paraboloid of revolution: an antenna reflector, a mirror. Six
// parameters — the vertex, the axis it opens along, the focal length.
//
// The residual is the true distance to the surface, not the height along
// the axis: a deep paraboloid's rim is steep, and a height residual there both
// overstates the misfit and pulls the fit. In the meridian half-plane the
// foot of a point (ρ, h) on h = t²/4f solves a cubic in t, taken in closed
// form and polished by Newton.
//
// The estimate tries more than one axis, because no single guess is good
// everywhere: the axis every normal line meets (any surface of revolution's
// normals cross its axis — Plücker coordinates make that a linear problem),
// the points' least-spread direction and their mean normal. On each a
// paraboloid is a linear fit, h = k(u² + v²) + b·u + c·v + e, which places
// the vertex and f at once; the one leaving the smallest median miss is
// polished. A patch well off the vertex — an offset paraboloid — is the case
// the normal-line axis is there for: its patch normal is not the axis at all.
//
// The polish is damped Gauss–Newton over all six parameters, the axis
// stepped by two tilt angles so it never leaves the unit sphere and f by its
// logarithm so it never turns negative, as the cone's and torus's are.

import type { Paraboloid, ParaboloidFit, Vec3 } from '../types'
import { clippedRefit, type ClippedRefit } from './clip'
import { centroidOf, orthoBasis, solveLinear, symmetricEigen3, symmetricEigenN } from './linalg'
import { ransacConsensus } from './ransac'

/** The focus: the point a paraboloid concentrates what comes in along its axis. */
export const focusOf = (p: Paraboloid): Vec3 => [p.vx + p.f * p.ax, p.vy + p.f * p.ay, p.vz + p.f * p.az]

/** The radius of curvature at the vertex, R = 2f: how the surface reads
 *  against a sphere's or a cylinder's radius, and with the conic constant −1
 *  the optics convention for a conic. */
export const vertexRadiusOf = (focalLength: number): number => 2 * focalLength

/** The model of an element's fit — what the fit's own functions take. */
export const paraboloidOfFit = (fit: ParaboloidFit): Paraboloid => ({
  vx: fit.center[0], vy: fit.center[1], vz: fit.center[2],
  ax: fit.axis[0], ay: fit.axis[1], az: fit.axis[2],
  f: fit.focalLength,
})

/** The largest real root of t³ + P·t + Q = 0, Q ≤ 0: the foot of a point
 *  on its own side of the axis. Closed form, then Newton, since the closed
 *  form cancels badly near the axis. */
function largestRoot(P: number, Q: number): number {
  let t: number
  const disc = (Q / 2) ** 2 + (P / 3) ** 3
  if (disc >= 0) {
    const s = Math.sqrt(disc)
    t = Math.cbrt(-Q / 2 + s) + Math.cbrt(-Q / 2 - s)
  } else {
    const r = Math.sqrt(-P / 3)
    const c = Math.max(-1, Math.min(1, (3 * Q) / (2 * P) / r))
    t = 2 * r * Math.cos(Math.acos(c) / 3)
  }
  for (let i = 0; i < 3; i++) {
    const g = t * t * t + P * t + Q
    const d = 3 * t * t + P
    if (Math.abs(d) < 1e-300) break
    t -= g / d
  }
  return t
}

/** The point's meridian coordinates and its foot on the curve: ρ off the
 *  axis, h along it, t the foot's ρ. */
function meridian(p: Paraboloid, x: number, y: number, z: number) {
  const dx = x - p.vx, dy = y - p.vy, dz = z - p.vz
  const h = dx * p.ax + dy * p.ay + dz * p.az
  const rx = dx - h * p.ax, ry = dy - h * p.ay, rz = dz - h * p.az
  const rho = Math.sqrt(rx * rx + ry * ry + rz * rz)
  const f = p.f
  // d/dt of (t − ρ)² + (t²/4f − h)², times 4f²: t³ + (8f² − 4fh)·t − 8f²ρ.
  const t = rho < 1e-15 && h <= 2 * f ? 0 : largestRoot(8 * f * f - 4 * f * h, -8 * f * f * rho)
  return { h, rho, rx, ry, rz, t }
}

/** Signed distance to the surface: positive on its convex side, away from
 *  the focus — behind its reflecting face. */
export function paraboloidResidual(p: Paraboloid, x: number, y: number, z: number): number {
  const { h, rho, t } = meridian(p, x, y, z)
  const d = Math.hypot(t - rho, (t * t) / (4 * p.f) - h)
  return h < (rho * rho) / (4 * p.f) ? d : -d
}

/** |cos| between a vertex normal and the surface's normal at its foot. */
export function paraboloidNormalAlign(p: Paraboloid, x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
  const { rho, rx, ry, rz, t } = meridian(p, x, y, z)
  // Gradient of ρ²/4f − h at the foot: (t/2f)·ê − a.
  const s = rho > 1e-15 ? t / (2 * p.f) / rho : 0
  const gx = s * rx - p.ax, gy = s * ry - p.ay, gz = s * rz - p.az
  const g = Math.hypot(gx, gy, gz)
  const n = Math.hypot(nx, ny, nz)
  if (g < 1e-15 || n < 1e-15) return 0
  return Math.abs((gx * nx + gy * ny + gz * nz) / (g * n))
}

/** Where a point stands against the surface: its signed distance (as
 *  paraboloidResidual), the unit normal at the foot on the positive side —
 *  away from the focus — and how far off the axis the foot lies. `normal`
 *  is null on the axis above the focus's side, where two feet are as near
 *  and the surface has no one normal to say. */
export function paraboloidFoot(p: Paraboloid, x: number, y: number, z: number): { offset: number; normal: Vec3 | null; footRho: number } {
  const { h, rho, rx, ry, rz, t } = meridian(p, x, y, z)
  const d = Math.hypot(t - rho, (t * t) / (4 * p.f) - h)
  const offset = h < (rho * rho) / (4 * p.f) ? d : -d
  if (rho < 1e-12 && h > 2 * p.f) return { offset, normal: null, footRho: t }
  const s = rho > 1e-15 ? t / (2 * p.f) / rho : 0
  const gx = s * rx - p.ax, gy = s * ry - p.ay, gz = s * rz - p.az
  const g = Math.hypot(gx, gy, gz)
  return { offset, normal: g > 1e-15 ? [gx / g, gy / g, gz / g] : null, footRho: t }
}

/** Every `step`th index, for the estimates that need no more. */
function thin(idx: ArrayLike<number>, most: number): Uint32Array {
  const step = Math.max(1, Math.ceil(idx.length / most))
  const out = new Uint32Array(Math.ceil(idx.length / step))
  for (let i = 0, w = 0; i < idx.length; i += step) out[w++] = idx[i]
  return out
}

/** A paraboloid on a given axis direction, by linear least squares on the
 *  heights along it. Null when the points do not curve along it. */
export function paraboloidOnAxis(positions: Float32Array, idx: ArrayLike<number>, axis: Vec3): Paraboloid | null {
  const n = idx.length
  if (n < 6) return null
  const len = Math.hypot(...axis)
  if (!(len > 0)) return null
  const a: Vec3 = [axis[0] / len, axis[1] / len, axis[2] / len]
  const [u, v] = orthoBasis(a)
  const o = centroidOf(positions, idx)
  // h = k·(U² + V²) + b·U + c·V + e — normal equations, 4×4.
  const ata = new Float64Array(16)
  const atb = new Float64Array(4)
  const row = new Float64Array(4)
  for (let i = 0; i < n; i++) {
    const j = idx[i] * 3
    const dx = positions[j] - o[0], dy = positions[j + 1] - o[1], dz = positions[j + 2] - o[2]
    const U = dx * u[0] + dy * u[1] + dz * u[2]
    const V = dx * v[0] + dy * v[1] + dz * v[2]
    const H = dx * a[0] + dy * a[1] + dz * a[2]
    row[0] = U * U + V * V
    row[1] = U
    row[2] = V
    row[3] = 1
    for (let r = 0; r < 4; r++) {
      atb[r] += row[r] * H
      for (let c = 0; c < 4; c++) ata[r * 4 + c] += row[r] * row[c]
    }
  }
  const s = solveLinear(4, ata, atb)
  if (!s) return null
  const [k, b, c, e] = s
  if (!(Math.abs(k) > 1e-12) || !Number.isFinite(k)) return null
  const U0 = -b / (2 * k), V0 = -c / (2 * k)
  const H0 = e - k * (U0 * U0 + V0 * V0)
  const sign = k > 0 ? 1 : -1
  return {
    vx: o[0] + U0 * u[0] + V0 * v[0] + H0 * a[0],
    vy: o[1] + U0 * u[1] + V0 * v[1] + H0 * a[1],
    vz: o[2] + U0 * u[2] + V0 * v[2] + H0 * a[2],
    ax: sign * a[0],
    ay: sign * a[1],
    az: sign * a[2],
    f: 1 / (4 * Math.abs(k)),
  }
}

/** The line every normal line meets, best in the least-squares sense on its
 *  Plücker coordinates (d, m): each normal line (nᵢ, mᵢ) meets it when
 *  d·mᵢ + m·nᵢ = 0, so (d, m) is the smallest eigenvector of Σ wᵢwᵢᵀ.
 *  Centred and scaled first, so the two halves weigh alike. Returns the
 *  axis direction; its position comes from the linear fit after. */
export function normalLineAxis(positions: Float32Array, normals: Float32Array, idx: ArrayLike<number>): Vec3 | null {
  const n = idx.length
  if (n < 6) return null
  const o = centroidOf(positions, idx)
  let spread = 0
  for (let i = 0; i < n; i++) {
    const j = idx[i] * 3
    spread += (positions[j] - o[0]) ** 2 + (positions[j + 1] - o[1]) ** 2 + (positions[j + 2] - o[2]) ** 2
  }
  const sc = Math.sqrt(spread / n) || 1
  const M = new Float64Array(36)
  const w = new Float64Array(6)
  for (let i = 0; i < n; i++) {
    const j = idx[i] * 3
    let nx = normals[j], ny = normals[j + 1], nz = normals[j + 2]
    const nl = Math.hypot(nx, ny, nz)
    if (!(nl > 0)) continue
    nx /= nl
    ny /= nl
    nz /= nl
    const px = (positions[j] - o[0]) / sc, py = (positions[j + 1] - o[1]) / sc, pz = (positions[j + 2] - o[2]) / sc
    // mᵢ = pᵢ × nᵢ pairs with d; nᵢ pairs with m.
    w[0] = py * nz - pz * ny
    w[1] = pz * nx - px * nz
    w[2] = px * ny - py * nx
    w[3] = nx
    w[4] = ny
    w[5] = nz
    for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) M[r * 6 + c] += w[r] * w[c]
  }
  const { vectors } = symmetricEigenN(6, M)
  const x = vectors[0]
  const d: Vec3 = [x[0], x[1], x[2]]
  const l = Math.hypot(...d)
  return l > 1e-9 ? [d[0] / l, d[1] / l, d[2] / l] : null
}

function medianAbsResidual(positions: Float32Array, idx: ArrayLike<number>, p: Paraboloid): number {
  const r = new Float64Array(idx.length)
  for (let i = 0; i < idx.length; i++) {
    const j = idx[i] * 3
    r[i] = Math.abs(paraboloidResidual(p, positions[j], positions[j + 1], positions[j + 2]))
  }
  r.sort()
  return r.length ? r[r.length >> 1] : Infinity
}

/** The candidate axes, each fitted linearly, best by median miss. */
export function estimateParaboloid(positions: Float32Array, normals: Float32Array | null, idx: ArrayLike<number>): Paraboloid | null {
  const sample = thin(idx, 4000)
  const axes: Vec3[] = []
  if (normals) {
    const nl = normalLineAxis(positions, normals, sample)
    if (nl) axes.push(nl)
    let mx = 0, my = 0, mz = 0
    for (let i = 0; i < sample.length; i++) {
      const j = sample[i] * 3
      mx += normals[j]
      my += normals[j + 1]
      mz += normals[j + 2]
    }
    if (Math.hypot(mx, my, mz) > 0) axes.push([mx, my, mz])
  }
  const o = centroidOf(positions, sample)
  const cov = new Float64Array(9)
  for (let i = 0; i < sample.length; i++) {
    const j = sample[i] * 3
    const d = [positions[j] - o[0], positions[j + 1] - o[1], positions[j + 2] - o[2]]
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) cov[r * 3 + c] += d[r] * d[c]
  }
  const eig = symmetricEigen3(cov)
  axes.push(eig.vectors[0] as Vec3)

  let best: Paraboloid | null = null
  let bestScore = Infinity
  for (const axis of axes) {
    const p = paraboloidOnAxis(positions, sample, axis)
    if (!p) continue
    // One polish before judging: a linear fit on a tilted axis can be far
    // off and still be the right basin.
    const q = polish(positions, sample, p, 8) ?? p
    const score = medianAbsResidual(positions, sample, q)
    if (score < bestScore) {
      bestScore = score
      best = q
    }
  }
  return best
}

/** The model moved by a parameter step: vertex by δ, axis tilted by (α, β)
 *  about the current one's basis, f scaled by e^γ. */
function stepped(p: Paraboloid, e1: Vec3, e2: Vec3, s: ArrayLike<number>): Paraboloid {
  let ax = p.ax + s[3] * e1[0] + s[4] * e2[0]
  let ay = p.ay + s[3] * e1[1] + s[4] * e2[1]
  let az = p.az + s[3] * e1[2] + s[4] * e2[2]
  const l = Math.hypot(ax, ay, az)
  ax /= l
  ay /= l
  az /= l
  return { vx: p.vx + s[0], vy: p.vy + s[1], vz: p.vz + s[2], ax, ay, az, f: p.f * Math.exp(s[5]) }
}

/** The residuals' Jacobian in the step's six parameters at `p`, by central
 *  differences — kept to check the analytic one against. */
export function jacobianNumeric(positions: Float32Array, idx: ArrayLike<number>, p: Paraboloid, e1: Vec3, e2: Vec3): Float64Array {
  const n = idx.length
  const J = new Float64Array(n * 6)
  const hLen = Math.max(1e-6, 1e-6 * p.f)
  const H = [hLen, hLen, hLen, 1e-6, 1e-6, 1e-6]
  const s = new Float64Array(6)
  for (let k = 0; k < 6; k++) {
    s.fill(0)
    s[k] = H[k]
    const plus = stepped(p, e1, e2, s)
    s[k] = -H[k]
    const minus = stepped(p, e1, e2, s)
    for (let i = 0; i < n; i++) {
      const j = idx[i] * 3
      const x = positions[j], y = positions[j + 1], z = positions[j + 2]
      J[i * 6 + k] = (paraboloidResidual(plus, x, y, z) - paraboloidResidual(minus, x, y, z)) / (2 * H[k])
    }
  }
  return J
}

/** The same Jacobian in closed form. A distance to a surface moves, to first
 *  order, by minus the foot's normal dotted with how the foot moves:
 *  ∂d/∂θ = −n̂·∂S/∂θ, n̂ the unit normal at the foot on the residual's
 *  positive side. With the foot at (U, V) in the frame e1, e2 and h = ρ²/4f
 *  along a: the vertex moves it as itself; a tilt by α towards e1 turns a
 *  to a + α·e1 and e1 to e1 − α·a, so ∂S/∂α = h·e1 − U·a (β likewise with
 *  e2, V); f·e^γ moves it by −h·a. One residual's worth of work a point,
 *  where the differences take twelve. */
export function jacobian(positions: Float32Array, idx: ArrayLike<number>, p: Paraboloid, e1: Vec3, e2: Vec3): Float64Array {
  const n = idx.length
  const J = new Float64Array(n * 6)
  const { ax, ay, az, f } = p
  for (let i = 0; i < n; i++) {
    const j = idx[i] * 3
    const { rho, rx, ry, rz, t } = meridian(p, positions[j], positions[j + 1], positions[j + 2])
    // ê, the radial direction; on the axis the tilt terms vanish anyway.
    const inv = rho > 1e-15 ? 1 / rho : 0
    const ex = rx * inv, ey = ry * inv, ez = rz * inv
    const k = t / (2 * f)
    let nx = k * ex - ax, ny = k * ey - ay, nz = k * ez - az
    const nl = Math.hypot(nx, ny, nz)
    nx /= nl
    ny /= nl
    nz /= nl
    const U = t * (ex * e1[0] + ey * e1[1] + ez * e1[2])
    const V = t * (ex * e2[0] + ey * e2[1] + ez * e2[2])
    const h = (t * t) / (4 * f)
    const na = nx * ax + ny * ay + nz * az
    const ne1 = nx * e1[0] + ny * e1[1] + nz * e1[2]
    const ne2 = nx * e2[0] + ny * e2[1] + nz * e2[2]
    const o = i * 6
    J[o] = -nx
    J[o + 1] = -ny
    J[o + 2] = -nz
    J[o + 3] = -(h * ne1 - U * na)
    J[o + 4] = -(h * ne2 - V * na)
    J[o + 5] = h * na
  }
  return J
}

function residuals(positions: Float32Array, idx: ArrayLike<number>, p: Paraboloid): Float64Array {
  const r = new Float64Array(idx.length)
  for (let i = 0; i < idx.length; i++) {
    const j = idx[i] * 3
    r[i] = paraboloidResidual(p, positions[j], positions[j + 1], positions[j + 2])
  }
  return r
}

const sumSq = (r: Float64Array) => r.reduce((s, x) => s + x * x, 0)

/** Levenberg–Marquardt over the six parameters. Null when it cannot even
 *  take a step — a degenerate start. */
export function polish(positions: Float32Array, idx: ArrayLike<number>, start: Paraboloid, maxIter = 40): Paraboloid | null {
  if (idx.length < 7 || !(start.f > 0)) return null
  let p = start
  let r = residuals(positions, idx, p)
  let cost = sumSq(r)
  let lambda = 1e-3
  for (let iter = 0; iter < maxIter; iter++) {
    const [e1, e2] = orthoBasis([p.ax, p.ay, p.az])
    const J = jacobian(positions, idx, p, e1, e2)
    const jtj = new Float64Array(36)
    const jtr = new Float64Array(6)
    for (let i = 0; i < idx.length; i++) {
      for (let a = 0; a < 6; a++) {
        const ja = J[i * 6 + a]
        jtr[a] += ja * r[i]
        for (let b = a; b < 6; b++) jtj[a * 6 + b] += ja * J[i * 6 + b]
      }
    }
    for (let a = 0; a < 6; a++) for (let b = 0; b < a; b++) jtj[a * 6 + b] = jtj[b * 6 + a]
    let improved = false
    for (let tries = 0; tries < 8; tries++) {
      const A = Float64Array.from(jtj)
      for (let a = 0; a < 6; a++) A[a * 6 + a] += lambda * (jtj[a * 6 + a] || 1e-12)
      const step = solveLinear(6, A, Float64Array.from(jtr, (x) => -x))
      if (!step || !step.every(Number.isFinite)) {
        lambda *= 10
        continue
      }
      const q = stepped(p, e1, e2, step)
      const rq = residuals(positions, idx, q)
      const cq = sumSq(rq)
      if (Number.isFinite(cq) && cq < cost) {
        const gain = (cost - cq) / Math.max(cost, 1e-300)
        p = q
        r = rq
        cost = cq
        lambda = Math.max(lambda / 3, 1e-9)
        improved = true
        if (gain < 1e-12) return p
        break
      }
      lambda *= 10
    }
    if (!improved) break
  }
  return p
}

export type ParaboloidClipped = ClippedRefit<Paraboloid>

/** The Gaussian best fit with the app's k·σ clipping (fit/clip). Each round
 *  starts from the last one's model; the first from `from` when given,
 *  else from the estimate. */
export function fitParaboloidClipped(positions: Float32Array, normals: Float32Array | null, idx: ArrayLike<number>, k: number, from?: Paraboloid): ParaboloidClipped | null {
  let start = from ?? estimateParaboloid(positions, normals, idx)
  if (!start) return null
  return clippedRefit(
    positions,
    idx instanceof Uint32Array ? idx : Uint32Array.from(idx),
    k,
    (used) => {
      const p = polish(positions, used, start!)
      if (p) start = p
      return p
    },
    paraboloidResidual,
  )
}

/** How wide the points reach off the axis, and what the paraboloid's depth
 *  is out to there: the diameter of the circle round the axis through the
 *  region's farthest point, and the height of that circle above the vertex
 *  (ρ²/4f). Of the whole paraboloid when the vertex was scanned; a patch off the
 *  vertex reads the paraboloid it would belong to. */
export function paraboloidExtent(positions: Float32Array, idx: ArrayLike<number>, p: Paraboloid): { diameter: number; depth: number } {
  let hi = 0
  for (let i = 0; i < idx.length; i++) {
    const j = idx[i] * 3
    const { rho } = meridian(p, positions[j], positions[j + 1], positions[j + 2])
    if (rho > hi) hi = rho
  }
  return { diameter: 2 * hi, depth: (hi * hi) / (4 * p.f) }
}

/** The largest focal length, and the farthest vertex, in scan diagonals,
 *  that a fit may have and still say anything: past them the patch is too
 *  flat for either to be more than the noise. */
export const PARABOLOID_MAX_F_DIAGS = 10

export interface ParaboloidRansac {
  paraboloid: Paraboloid
  inliers: Uint32Array
  sigma: number
}

/** Robust paraboloid estimate on a local patch: the estimate on the whole
 *  patch, and on random subsets of its first vertices — the surface the
 *  click was on — each scored by median residual; the winner refined on its
 *  consensus set. The whole-patch estimate is the one a clean paraboloid wins
 *  with, the subsets the ones that find it when a neighbouring face has
 *  been taken into the patch. */
export function ransacParaboloid(positions: Float32Array, normals: Float32Array, patch: Uint32Array, opts: { iterations?: number; seed?: number } = {}): ParaboloidRansac | null {
  const core = ransacConsensus<Paraboloid>(positions, patch, { iterations: opts.iterations ?? 60, seed: opts.seed }, (diag, rand) => {
    const n = patch.length
    const subset = Math.min(n, 64)
    // The patch comes in breadth-first order from the click, so its first
    // vertices are the surface the click was on; a stride across the whole
    // patch would take whatever lies beside it along.
    const local = Math.min(n, Math.max(subset * 2, 300))
    const sane = (p: Paraboloid | null): Paraboloid | null =>
      p && p.f > 1e-9 * diag && p.f < PARABOLOID_MAX_F_DIAGS * diag && Number.isFinite(p.vx + p.vy + p.vz) ? p : null
    return {
      initial: sane(estimateParaboloid(positions, normals, patch)),
      generate: () => {
        const idx = new Uint32Array(subset)
        for (let i = 0; i < subset; i++) idx[i] = patch[(rand() * local) | 0]
        return sane(estimateParaboloid(positions, normals, idx))
      },
      residual: paraboloidResidual,
    }
  })
  if (!core) return null
  const refined = fitParaboloidClipped(positions, normals, core.inliers, 3, core.model)
  if (!refined) return null
  return { paraboloid: refined.model, inliers: refined.used, sigma: Math.max(refined.sigma, core.sigmaEst, 1e-9) }
}
