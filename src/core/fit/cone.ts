// SPDX-License-Identifier: AGPL-3.0-only
// The cone: a surface of revolution whose radius changes steadily along the
// axis. It is described by a point on the axis and the radius there, not by
// the apex, so nothing blows up as the half-angle goes to zero and the cone
// becomes a cylinder. The fit follows the cylinder's — an axis from the
// normals (a cone's all meet the axis at one angle, so their tips lie in a
// plane), then the centre, radius and taper across it in one linear solve —
// with three-point-and-normal candidates scored by median residual (LMedS)
// and damped Gauss–Newton over all six parameters to finish.

import type { Cone, Vec3 } from '../types'
import { clippedRefit } from './clip'
import { centroidOf, cross, normalizeOrZ, orthoBasis, rmsOver, solveLinear, symmetricEigen3 } from './linalg'
import { ransacConsensus } from './ransac'

/** Orthogonal distance of a point from the cone surface (positive outside),
 *  plus the unit radial direction, axial position and radial distance there.
 *  The cone is anchored at a point ON the axis — not at the apex — so nothing
 *  blows up as the half-angle approaches zero and the shape becomes a
 *  cylinder. In the (t, rho) half-plane the surface is the line
 *  rho = r + t·tan(phi), and the point-to-line distance is
 *  cos(phi)·(rho − r) − sin(phi)·t. NaN on the axis, where the radial
 *  direction is undefined. */
function slant(
  c: Cone,
  x: number,
  y: number,
  z: number,
): { e: number; wx: number; wy: number; wz: number; t: number; rho: number } {
  const qx = x - c.px
  const qy = y - c.py
  const qz = z - c.pz
  const t = qx * c.ax + qy * c.ay + qz * c.az
  const wx = qx - t * c.ax
  const wy = qy - t * c.ay
  const wz = qz - t * c.az
  const rho = Math.sqrt(wx * wx + wy * wy + wz * wz)
  if (!(rho > 1e-12)) return { e: NaN, wx: 0, wy: 0, wz: 0, t, rho }
  if (c.phi !== trigOf) trig(c.phi)
  const e = cosOf * (rho - c.r) - sinOf * t
  return { e, wx: wx / rho, wy: wy / rho, wz: wz / rho, t, rho }
}

/** The cosine and sine of the half-angle last asked about: a fit asks for
 *  one cone's at point after point, thousands of times over. */
let trigOf = NaN
let cosOf = 1
let sinOf = 0
function trig(phi: number): void {
  trigOf = phi
  cosOf = Math.cos(phi)
  sinOf = Math.sin(phi)
}

/** slant()'s distance alone, by the same sums. */
export function coneResidual(c: Cone, x: number, y: number, z: number): number {
  const qx = x - c.px
  const qy = y - c.py
  const qz = z - c.pz
  const t = qx * c.ax + qy * c.ay + qz * c.az
  const wx = qx - t * c.ax
  const wy = qy - t * c.ay
  const wz = qz - t * c.az
  const rho = Math.sqrt(wx * wx + wy * wy + wz * wz)
  if (!(rho > 1e-12)) return NaN
  if (c.phi !== trigOf) trig(c.phi)
  return cosOf * (rho - c.r) - sinOf * t
}

/** |cos| between a vertex normal and the cone's surface normal at that point
 *  — the membership test region growing uses to stay on the conical face. */
export function coneNormalAlign(
  c: Cone,
  x: number,
  y: number,
  z: number,
  nx: number,
  ny: number,
  nz: number,
): number {
  const { wx, wy, wz } = slant(c, x, y, z)
  if (wx === 0 && wy === 0 && wz === 0) return 0
  const cos = Math.cos(c.phi)
  const sin = Math.sin(c.phi)
  // Surface normal: the radial direction tilted back by the half-angle.
  const sx = cos * wx - sin * c.ax
  const sy = cos * wy - sin * c.ay
  const sz = cos * wz - sin * c.az
  return Math.abs(sx * nx + sy * ny + sz * nz)
}

/** The same cosine signed: positive where the vertex normal points away from
 *  the axis (a pin's tip), negative toward it (a countersink). */
export function coneNormalSigned(c: Cone, x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
  const { wx, wy, wz } = slant(c, x, y, z)
  if (wx === 0 && wy === 0 && wz === 0) return 0
  const cos = Math.cos(c.phi)
  const sin = Math.sin(c.phi)
  return (cos * wx - sin * c.ax) * nx + (cos * wy - sin * c.ay) * ny + (cos * wz - sin * c.az) * nz
}

function rms(positions: Float32Array, idx: ArrayLike<number>, c: Cone): number {
  return rmsOver(positions, idx, (x, y, z) => coneResidual(c, x, y, z))
}

/** Radius grows along the +axis by convention; a fit that walked the
 *  half-angle negative is the same cone with the axis reversed. */
function canonical(c: Cone): Cone {
  if (c.phi >= 0) return c
  return { ...c, ax: -c.ax, ay: -c.ay, az: -c.az, phi: -c.phi }
}

/** Axis direction from surface normals. A cone's normals all make the same
 *  angle with its axis, so their tips lie in one plane — the plane's normal
 *  is the axis. (For a cylinder that plane passes through the origin: the
 *  same estimate, so this degrades gracefully toward zero half-angle.) */
export function coneAxisFromNormals(normals: Float32Array, idx: ArrayLike<number>): Vec3 | null {
  const n = idx.length
  if (n < 3) return null
  let mx = 0, my = 0, mz = 0
  for (let i = 0; i < n; i++) {
    const j = idx[i] * 3
    mx += normals[j]
    my += normals[j + 1]
    mz += normals[j + 2]
  }
  mx /= n
  my /= n
  mz /= n
  let cxx = 0, cxy = 0, cxz = 0, cyy = 0, cyz = 0, czz = 0
  for (let i = 0; i < n; i++) {
    const j = idx[i] * 3
    const x = normals[j] - mx
    const y = normals[j + 1] - my
    const z = normals[j + 2] - mz
    cxx += x * x
    cxy += x * y
    cxz += x * z
    cyy += y * y
    cyz += y * z
    czz += z * z
  }
  const { values, vectors } = symmetricEigen3([cxx, cxy, cxz, cxy, cyy, cyz, cxz, cyz, czz])
  // A patch that curves too little (an almost-flat sliver) leaves the plane
  // through the normal tips undetermined — the axis would be a coin toss.
  if (!(values[1] > 1e-6 * n)) return null
  return vectors[0]
}

/** Best cone for a fixed axis direction: the centre of its circles across
 *  the axis, its radius and its taper, solved together. A point at height t
 *  along the axis lies at the radius r + t·tan(phi) from it, and
 *  |p − c|² = (r + k·t)² is linear in (cu, cv, r² − |c|², 2rk, k²). Fitting
 *  the circle first and the taper after, as this did, put one circle through
 *  rings of different radii: on a short arc of a chamfer its centre went far
 *  off, and the fit with it.
 *
 *  Points at two heights only — a chamfer meshed as one strip between its
 *  edges — leave t² a mix of 1 and t: the radius at each height is read off
 *  |p − c|² = α + β·t, and the cone is the line through them. At one height
 *  the points say nothing of the taper; it is taken as straight and left to
 *  refinement. `step` is how far apart two heights must be to count as two;
 *  by default sixteen times what single precision rounds the coordinates
 *  by, which a ring of a CAD export stays within and the heights of a scan
 *  are not held to. */
export function fitConeOnAxis(
  positions: Float32Array,
  idx: ArrayLike<number>,
  axis: Vec3,
  step = 0,
): Cone | null {
  const n = idx.length
  if (n < 6) return null
  const d = normalizeOrZ(axis)
  const [u, v] = orthoBasis(d)
  const [mx, my, mz] = centroidOf(positions, idx)

  // Coordinates about the centroid, scaled to about one: the normal
  // equations carry fourth powers.
  let scale = 0
  let reach = 0
  for (let i = 0; i < n; i++) {
    const j = idx[i] * 3
    scale = Math.max(scale, Math.hypot(positions[j] - mx, positions[j + 1] - my, positions[j + 2] - mz))
    reach = Math.max(reach, Math.abs(positions[j]), Math.abs(positions[j + 1]), Math.abs(positions[j + 2]))
  }
  if (!(scale > 0)) return null
  const pu = new Float64Array(n)
  const pv = new Float64Array(n)
  const pt = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    const j = idx[i] * 3
    const qx = (positions[j] - mx) / scale
    const qy = (positions[j + 1] - my) / scale
    const qz = (positions[j + 2] - mz) / scale
    pu[i] = qx * u[0] + qy * u[1] + qz * u[2]
    pv[i] = qx * v[0] + qy * v[1] + qz * v[2]
    pt[i] = qx * d[0] + qy * d[1] + qz * d[2]
  }

  // The heights the points stand at: one, two, or more.
  const sorted = pt.slice().sort()
  const apart = Math.max((step > 0 ? step : 16 * 2 ** -24 * reach) / scale, 1e-9)
  let lo = sorted[0]
  let hi = sorted[0]
  let heights = 1
  for (let i = 1; i < n; i++) {
    if (sorted[i] - sorted[i - 1] > apart) {
      heights++
      if (heights === 2) hi = sorted[i]
    }
  }
  const cols = heights >= 3 ? 5 : heights === 2 ? 4 : 3

  const ata = new Float64Array(cols * cols)
  const atb = new Float64Array(cols)
  const row = new Float64Array(5)
  for (let i = 0; i < n; i++) {
    row[0] = 2 * pu[i]
    row[1] = 2 * pv[i]
    row[2] = 1
    row[3] = pt[i]
    row[4] = pt[i] * pt[i]
    const b = pu[i] * pu[i] + pv[i] * pv[i]
    for (let a = 0; a < cols; a++) {
      atb[a] += row[a] * b
      for (let c = 0; c < cols; c++) ata[a * cols + c] += row[a] * row[c]
    }
  }
  const sol = solveLinear(cols, ata, atb)
  if (!sol) return null
  const cu = sol[0]
  const cv = sol[1]
  const c2 = cu * cu + cv * cv
  let r: number
  let tan: number
  if (cols === 5) {
    const r2 = sol[2] + c2
    if (!(r2 > 0)) return null
    r = Math.sqrt(r2)
    tan = sol[3] / (2 * r)
  } else if (cols === 4) {
    // The two heights as their points' means, the radius at each, and the
    // line through them.
    const mid = (lo + hi) / 2
    let sa = 0, na = 0, sb = 0, nb = 0
    for (let i = 0; i < n; i++) {
      if (pt[i] < mid) {
        sa += pt[i]
        na++
      } else {
        sb += pt[i]
        nb++
      }
    }
    const ta = sa / na
    const tb = sb / nb
    const ra2 = sol[2] + c2 + sol[3] * ta
    const rb2 = sol[2] + c2 + sol[3] * tb
    if (!(ra2 > 0) || !(rb2 > 0)) return null
    tan = (Math.sqrt(rb2) - Math.sqrt(ra2)) / (tb - ta)
    r = Math.sqrt(ra2) - tan * ta
  } else {
    const r2 = sol[2] + c2
    if (!(r2 > 0)) return null
    r = Math.sqrt(r2)
    tan = 0
  }
  r *= scale
  if (!Number.isFinite(r) || !(r > 0) || !Number.isFinite(tan)) return null

  return canonical({
    px: mx + scale * (cu * u[0] + cv * v[0]),
    py: my + scale * (cu * u[1] + cv * v[1]),
    pz: mz + scale * (cu * u[2] + cv * v[2]),
    ax: d[0],
    ay: d[1],
    az: d[2],
    r,
    phi: Math.atan(tan),
  })
}

/** Geometric (orthogonal-distance) refinement of all six cone degrees of
 *  freedom by damped Gauss-Newton — the cylinder's five parameters plus the
 *  half-angle. The axis point slides in the plane it is normal to and the
 *  direction is perturbed by two angles in that same plane, exactly as for
 *  the cylinder, so the parametrisation never leaves the unit sphere and the
 *  slide-along-the-axis degeneracy is simply not present. */
function refineConeGeometric(
  positions: Float32Array,
  idx: ArrayLike<number>,
  init: Cone,
  maxIter = 60,
): Cone {
  const n = idx.length
  if (n < 7) return init

  let c = { ...init }
  let cost = rms(positions, idx, c)
  if (!Number.isFinite(cost)) return init
  let lambda = 1e-6

  const jtj = new Float64Array(36)
  const jtf = new Float64Array(6)
  const mat = new Float64Array(jtj.length)
  const rhs = new Float64Array(6)
  for (let iter = 0; iter < maxIter; iter++) {
    const [u, v] = orthoBasis([c.ax, c.ay, c.az])
    const cos = Math.cos(c.phi)
    const sin = Math.sin(c.phi)
    let f0 = 0, f1 = 0, f2 = 0, f3 = 0, f4 = 0, f5 = 0
    let j00 = 0, j01 = 0, j02 = 0, j03 = 0, j04 = 0, j05 = 0, j11 = 0, j12 = 0, j13 = 0, j14 = 0, j15 = 0, j22 = 0, j23 = 0, j24 = 0, j25 = 0, j33 = 0, j34 = 0, j35 = 0, j44 = 0, j45 = 0, j55 = 0
    let m = 0

    for (let i = 0; i < n; i++) {
      const j = idx[i] * 3
      // slant(), in place, with the cosine and sine this step has already.
      const qx = positions[j] - c.px
      const qy = positions[j + 1] - c.py
      const qz = positions[j + 2] - c.pz
      const t = qx * c.ax + qy * c.ay + qz * c.az
      let wx = qx - t * c.ax
      let wy = qy - t * c.ay
      let wz = qz - t * c.az
      const rho = Math.sqrt(wx * wx + wy * wy + wz * wz)
      if (!(rho > 1e-12)) continue
      const e = cos * (rho - c.r) - sin * t
      if (!Number.isFinite(e)) continue
      wx /= rho
      wy /= rho
      wz /= rho
      const su = wx * u[0] + wy * u[1] + wz * u[2]
      const sv = wx * v[0] + wy * v[1] + wz * v[2]
      const tilt = t * cos + rho * sin
      const r0 = -cos * su
      const r1 = -cos * sv
      const r2 = -tilt * su
      const r3 = -tilt * sv
      const r4 = -cos
      const r5 = -(sin * (rho - c.r) + cos * t)
      // JᵀJ's upper half and Jᵀe, a sum each: the six by six of them, for
      // every point at every step.
      f0 += r0 * e
      f1 += r1 * e
      f2 += r2 * e
      f3 += r3 * e
      f4 += r4 * e
      f5 += r5 * e
      j00 += r0 * r0
      j01 += r0 * r1
      j02 += r0 * r2
      j03 += r0 * r3
      j04 += r0 * r4
      j05 += r0 * r5
      j11 += r1 * r1
      j12 += r1 * r2
      j13 += r1 * r3
      j14 += r1 * r4
      j15 += r1 * r5
      j22 += r2 * r2
      j23 += r2 * r3
      j24 += r2 * r4
      j25 += r2 * r5
      j33 += r3 * r3
      j34 += r3 * r4
      j35 += r3 * r5
      j44 += r4 * r4
      j45 += r4 * r5
      j55 += r5 * r5
      m++
    }
    jtf[0] = f0
    jtf[1] = f1
    jtf[2] = f2
    jtf[3] = f3
    jtf[4] = f4
    jtf[5] = f5
    jtj[0] = j00
    jtj[1] = j01
    jtj[2] = j02
    jtj[3] = j03
    jtj[4] = j04
    jtj[5] = j05
    jtj[7] = j11
    jtj[8] = j12
    jtj[9] = j13
    jtj[10] = j14
    jtj[11] = j15
    jtj[14] = j22
    jtj[15] = j23
    jtj[16] = j24
    jtj[17] = j25
    jtj[21] = j33
    jtj[22] = j34
    jtj[23] = j35
    jtj[28] = j44
    jtj[29] = j45
    jtj[35] = j55
    if (m < 7) break
    for (let a = 0; a < 6; a++) for (let b = 0; b < a; b++) jtj[a * 6 + b] = jtj[b * 6 + a]

    let applied = false
    let converged = false
    for (let attempt = 0; attempt < 6; attempt++) {
      mat.set(jtj)
      for (let a = 0; a < 6; a++) mat[a * 6 + a] *= 1 + lambda
      for (let a = 0; a < 6; a++) rhs[a] = -jtf[a]
      const step = solveLinear(6, mat, rhs)
      if (!step) {
        lambda *= 10
        continue
      }
      const axis = normalizeOrZ([
        c.ax + step[2] * u[0] + step[3] * v[0],
        c.ay + step[2] * u[1] + step[3] * v[1],
        c.az + step[2] * u[2] + step[3] * v[2],
      ])
      const cand: Cone = {
        px: c.px + step[0] * u[0] + step[1] * v[0],
        py: c.py + step[0] * u[1] + step[1] * v[1],
        pz: c.pz + step[0] * u[2] + step[1] * v[2],
        ax: axis[0],
        ay: axis[1],
        az: axis[2],
        r: c.r + step[4],
        phi: c.phi + step[5],
      }
      // Past ~85° the shape is a flat face and the parametrisation loses its
      // meaning; a negative radius means the step overshot the apex.
      if (!(cand.r > 0) || !Number.isFinite(cand.px) || !(Math.abs(cand.phi) < 1.48)) {
        lambda *= 10
        continue
      }
      const candCost = rms(positions, idx, cand)
      if (Number.isFinite(candCost) && candCost <= cost) {
        converged = cost - candCost < 1e-12 * Math.max(cost, cand.r)
        c = cand
        cost = candCost
        lambda = Math.max(lambda * 0.3, 1e-9)
        applied = true
        break
      }
      lambda *= 10
    }
    if (!applied || converged) break
  }
  return canonical(c)
}

export interface ClippedConeFit {
  cone: Cone
  /** RMS of the slant-normal residuals over the used points. */
  sigma: number
  /** Peak-to-peak residual — the surface's conicity. */
  span: number
  /** The signed extremes `span` is the difference of: how far inside and
   *  outside the fitted wall the kept points reach, along the slant normal. */
  min: number
  max: number
  used: Uint32Array
}

/** Gaussian best-fit with GOM-style "used points" clipping (see
 *  `clippedRefit`). Each round re-seeds on the previous round's axis and then
 *  refines geometrically, so the axis carries over between clipping rounds
 *  instead of restarting from `init`. */
export function fitConeClipped(
  positions: Float32Array,
  idx: Uint32Array | ArrayLike<number>,
  init: Cone,
  k: number,
): ClippedConeFit | null {
  let start = init
  const r = clippedRefit<Cone>(
    positions,
    idx,
    k,
    (used) => {
      const seeded = fitConeOnAxis(positions, used, [start.ax, start.ay, start.az]) ?? start
      const c = refineConeGeometric(positions, used, seeded)
      if (!(c.r > 0) || !Number.isFinite(c.r) || !Number.isFinite(c.phi)) return null
      start = c
      return c
    },
    coneResidual,
  )
  return r && { cone: r.model, sigma: r.sigma, span: r.span, min: r.min, max: r.max, used: r.used }
}

export interface RansacConeResult {
  cone: Cone
  inliers: Uint32Array
  /** Robust noise estimate (1.4826 · median absolute residual). */
  sigma: number
}

/** Cone through three points with known surface normals: the apex is where
 *  the three tangent planes meet, the axis is normal to the plane through the
 *  three unit apex-to-point directions (they all make the half-angle with the
 *  axis, so they lie on one circle of directions), and the half-angle is the
 *  mean of those three angles. */
function coneFrom3(
  positions: Float32Array,
  normals: Float32Array,
  i0: number,
  i1: number,
  i2: number,
): Cone | null {
  const ids = [i0, i1, i2]
  const a = new Float64Array(9)
  const b = new Float64Array(3)
  for (let r = 0; r < 3; r++) {
    const j = ids[r] * 3
    a[r * 3] = normals[j]
    a[r * 3 + 1] = normals[j + 1]
    a[r * 3 + 2] = normals[j + 2]
    b[r] =
      normals[j] * positions[j] +
      normals[j + 1] * positions[j + 1] +
      normals[j + 2] * positions[j + 2]
  }
  const apex = solveLinear(3, a, b)
  if (!apex) return null

  const dirs: Vec3[] = []
  for (const id of ids) {
    const j = id * 3
    const dx = positions[j] - apex[0]
    const dy = positions[j + 1] - apex[1]
    const dz = positions[j + 2] - apex[2]
    const len = Math.hypot(dx, dy, dz)
    if (!(len > 1e-9)) return null
    dirs.push([dx / len, dy / len, dz / len])
  }
  const axisRaw = cross(
    [dirs[1][0] - dirs[0][0], dirs[1][1] - dirs[0][1], dirs[1][2] - dirs[0][2]],
    [dirs[2][0] - dirs[0][0], dirs[2][1] - dirs[0][1], dirs[2][2] - dirs[0][2]],
  )
  // Directions too alike leave the circle through them — the axis — anywhere.
  if (!(Math.hypot(axisRaw[0], axisRaw[1], axisRaw[2]) > 0.02)) return null
  let d = normalizeOrZ(axisRaw)
  let dotSum = dirs[0][0] * d[0] + dirs[0][1] * d[1] + dirs[0][2] * d[2]
  dotSum += dirs[1][0] * d[0] + dirs[1][1] * d[1] + dirs[1][2] * d[2]
  dotSum += dirs[2][0] * d[0] + dirs[2][1] * d[1] + dirs[2][2] * d[2]
  if (dotSum < 0) d = [-d[0], -d[1], -d[2]]
  const phi = Math.acos(Math.min(1, Math.abs(dotSum) / 3))
  if (!(phi > 0.005) || !(phi < 1.48)) return null

  // Anchor the axis at the samples' mean axial position, where the region is.
  let tMean = 0
  for (const id of ids) {
    const j = id * 3
    tMean +=
      (positions[j] - apex[0]) * d[0] +
      (positions[j + 1] - apex[1]) * d[1] +
      (positions[j + 2] - apex[2]) * d[2]
  }
  tMean /= 3
  const r = tMean * Math.tan(phi)
  if (!(r > 0) || !Number.isFinite(r)) return null
  return {
    px: apex[0] + tMean * d[0],
    py: apex[1] + tMean * d[1],
    pz: apex[2] + tMean * d[2],
    ax: d[0],
    ay: d[1],
    az: d[2],
    r,
    phi,
  }
}

/** Robust cone estimate on a local patch: score the normal-plane axis plus a
 *  batch of three-point-with-normals candidates by median absolute residual
 *  (LMedS), then refine on the consensus set. */
export function ransacCone(
  positions: Float32Array,
  normals: Float32Array,
  patch: Uint32Array,
  opts: { iterations?: number; seed?: number } = {},
): RansacConeResult | null {
  const core = ransacConsensus<Cone>(positions, patch, opts, (diag, rand) => {
    const n = patch.length
    // A radius wildly out of scale with the local patch is really a plane,
    // never the cone the user clicked.
    const plausible = (c: Cone) => c.r > diag * 0.005 && c.r <= diag * 60 && Math.abs(c.phi) < 1.48
    const normalAxis = coneAxisFromNormals(normals, patch)
    const fromNormals = normalAxis && fitConeOnAxis(positions, patch, normalAxis)
    return {
      initial: fromNormals && plausible(fromNormals) ? fromNormals : null,
      generate: () => {
        const i0 = patch[(rand() * n) | 0]
        const i1 = patch[(rand() * n) | 0]
        const i2 = patch[(rand() * n) | 0]
        if (i0 === i1 || i0 === i2 || i1 === i2) return null
        const c = coneFrom3(positions, normals, i0, i1, i2)
        return c && plausible(c) ? c : null
      },
      residual: coneResidual,
    }
  })
  if (!core) return null

  const refined = fitConeClipped(positions, core.inliers, core.model, 3)
  if (!refined) return null
  return {
    cone: refined.cone,
    inliers: refined.used,
    sigma: Math.max(refined.sigma, core.sigmaEst, 1e-9),
  }
}
