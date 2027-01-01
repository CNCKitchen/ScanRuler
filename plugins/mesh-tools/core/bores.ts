// SPDX-License-Identifier: AGPL-3.0-only
// Hole size: the round holes and bosses of a mesh found, and one of them made
// larger or smaller across — without a hole torn in the mesh or one stretch
// of surface pushed through another.
//
// Finding. Every normal of a cylinder is square to its axis and points
// straight at it — a hole — or straight away from it — a boss — and every
// point of it lies one radius off the axis. A wall is grown triangle by
// triangle from a seed, the cylinder fitted again as it grows: a triangle
// joins while its normal is square to the axis and radial, and its three
// corners lie within a band of the radius. The axis a seed starts from is
// the direction the normals round it scatter least along — or, on a mesh
// exported from CAD, where one facet's two triangles share a normal, the
// edge it shares with the next facet, which on a faceted cylinder runs along
// the axis. Pieces of one wall grown from different seeds — a scan's wall
// comes in two or three, each seed's fit a hair off the others' — are put
// together and grown again on one fit. A wall that goes at least
// MIN_SWEEP_DEG round its axis is a bore:
// a fillet along a box's edge or a slot's rounded end is not, and resizing
// either alone would tear it from the faces it runs into.
//
// Resizing. Every vertex of the wall moves straight out from the axis — or
// in — by the change of radius: a cylinder stays a cylinder, a polygon stays
// the same polygon on the new circle, and a scan's own scatter rides along.
// The surface the wall meets — the face round a hole, a boss's top, a
// counterbore's floor, a chamfer — follows in the plane square to the axis,
// the move fading to nothing across a band of it, slid along that surface so
// a flat face stays flat. The band stops short of any other wall standing in
// it — the counterbore's, the part's side — which stays where it is. A flat
// face of a CAD export, long slivers from one rim to another that the
// least move turns over, is laid again between its moved rims. No vertex is
// made or taken, so the mesh is exactly as closed as it was; and the result
// is checked: no triangle turned over, no triangle cutting
// through another it did not cut through before (core/crossings). A size
// that fails is refused with the largest — or smallest — that fits.

import type { Vec3 } from '../../../src/core/types'
import { triangleAdjacency } from '../../../src/core/geometry/triangleAdjacency'
import { buildAdjacency } from '../../../src/core/geometry/adjacency'
import { looksTessellated } from '../../../src/core/geometry/crease'
import { computeVertexNormals } from '../../../src/core/geometry/normals'
import { fitCircle2d } from '../../../src/core/fit/circle2d'
import { refineCylinderGeometric } from '../../../src/core/fit/cylinder'
import { orthoBasis, symmetricEigen3 } from '../../../src/core/fit/linalg'
import { MessageError, type Message } from '../../../src/i18n'
import { fmtLen, type DisplayUnits } from '../../../src/core/units'
import type { EditedMesh } from './edit'
import { newCrossings } from './crossings'
import { fillPlanarLoops } from './planar'
import { msg } from '../words'

const DEG = Math.PI / 180

/** A wall goes at least this far round its axis to be a bore. */
export const MIN_SWEEP_DEG = 250
/** A triangle of the wall faces within this of square to the axis — on a
 *  mesh exported from CAD, whose facets are exact, and on a scan, whose
 *  triangles carry its scatter. */
const WALL_DEG_CAD = 12
const WALL_DEG_SCAN = 35
/** …and within this of straight at the axis, or away from it. */
const RADIAL_DEG = 45
/** The patch round a seed whose normals give its axis: triangles across
 *  edges gentler than PATCH_DEG, this many at most. */
const PATCH_MOST = 48
const PATCH_DEG = 40
/** A scan's patch is a disc this many times its seed's size across, over
 *  edges its smoothed normals bend less than PATCH_SCAN_DEG across. */
const PATCH_SIZES = 3.5
const PATCH_SCAN_DEG = 60
/** A scan's patch within this many times its scatter of a plane is a face. */
const FLAT_NOISE = 1.6
/** A wall starts from the triangles round its seed that face square to the
 *  axis, until their normals spread this far round it — or there are this
 *  many — and gives up when they spread less than START_LEAST_DEG. */
const START_SPREAD_DEG = 40
const START_MOST = 240
const START_LEAST_DEG = 6
/** …and on a scan, never from fewer than this: its normals' scatter alone
 *  spreads a handful of them that far. */
const START_SCAN_LEAST = 24
/** A scan's wall starts from this many triangles round its seed — and from
 *  START_SCAN_MORE where they reach less than START_ARC_DEG round. */
const START_SCAN = 150
const START_SCAN_MORE = 600
const START_ARC_DEG = 25
/** A first fit whose radius is more than this many times across the patch
 *  it was read off is a face as good as flat. */
const FLAT_RATIO = 40
/** A wall's scatter off its cylinder, at most, as a share of its radius. */
const SIGMA_MOST = 0.05
/** A wall has this many triangles at least: a pentagon's prism has ten. */
const WALL_LEAST = 10
/** The angular bins a wall's sweep is counted in. */
const SWEEP_BINS = 720

export type BoreKind = 'hole' | 'boss'

/** A round hole or boss: its wall's cylinder and how much of it there is. */
export interface Bore {
  kind: BoreKind
  /** On the axis, halfway along the wall, mm. */
  center: Vec3
  /** Unit; turned so that its largest component is positive. */
  axis: Vec3
  /** The wall's radius, mm: least squares over its vertices — on a mesh
   *  exported from CAD, whose vertices lie on the round, the round's. */
  radius: number
  /** Along the axis, mm. */
  length: number
  /** How far round the axis the wall goes, degrees: 360 for a whole one. */
  sweep: number
  /** RMS of the wall's vertices off the cylinder, mm. */
  sigma: number
  /** The wall's triangles. */
  triangles: number
}

/** The bores of a mesh, the largest first, and each one's wall: its
 *  triangles by number, bore k's from offsets[k] to offsets[k + 1]. */
export interface BoresFound {
  bores: Bore[]
  walls: Uint32Array
  offsets: Uint32Array
}

/** What a bore names to be found again — by the survey that listed it, or an
 *  agent: a point on its axis, the middle of it best, and its diameter as it
 *  stands, mm, to tell two on one axis apart. */
export interface BorePick {
  center: Vec3
  diameter?: number
}

/** How a bore is made another size: its wall moved — see the top of the
 *  file — or material cut away or added (core/boreBoolean). */
export type BoreMode = 'move' | 'boolean'

/** What a resize did. */
export interface BoreReport {
  kind: BoreKind
  /** How it was done; the wall moved where absent. */
  mode?: BoreMode
  /** The diameter it had and has now, mm. */
  from: number
  to: number
  /** The vertices of the wall, and of the surface round it that followed. */
  wall: number
  followed: number
  /** How far out from the wall — and in, for a boss's top or a blind hole's
   *  floor — the surface round it followed, mm. */
  reach: number
}

// ---- The mesh, read once --------------------------------------------------------

interface Mesh {
  p: Float32Array
  idx: Uint32Array
  n: number
  T: number
  /** Unit normals and areas of the triangles. */
  tn: Float64Array
  ta: Float64Array
  /** The normals a wall is fitted and grown by: a CAD export's own, a
   *  scan's each the mean of its corners' — which its scatter shakes less. */
  sn: Float64Array
  /** The triangle across each edge slot, −1 for none (triangleAdjacency). */
  across: Int32Array
  diag: number
  /** Below this, a length is the coordinates' rounding, mm. */
  floor: number
  /** Exported from CAD: exact facets, many triangles to a face. */
  cad: boolean
  /** The scatter of the surface off itself, mm: 0 for a CAD export. */
  noise: number
  /** A scan's vertex normals; null for a CAD export. */
  vn: Float32Array | null
}

function readMesh(positions: Float32Array, indices: Uint32Array, vertexCount: number): Mesh {
  const T = Math.floor(indices.length / 3)
  const p = positions
  const tn = new Float64Array(T * 3)
  const ta = new Float64Array(T)
  for (let t = 0; t < T; t++) {
    const a = indices[t * 3] * 3, b = indices[t * 3 + 1] * 3, c = indices[t * 3 + 2] * 3
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2]
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2]
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz)
    ta[t] = l / 2
    if (l > 0) {
      tn[t * 3] = nx / l
      tn[t * 3 + 1] = ny / l
      tn[t * 3 + 2] = nz / l
    }
  }
  let lo = [Infinity, Infinity, Infinity]
  let hi = [-Infinity, -Infinity, -Infinity]
  for (let v = 0; v < vertexCount; v++) {
    for (let k = 0; k < 3; k++) {
      const x = p[v * 3 + k]
      if (x < lo[k]) lo[k] = x
      if (x > hi[k]) hi[k] = x
    }
  }
  if (vertexCount === 0) lo = hi = [0, 0, 0]
  const diag = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2])
  const reach = Math.max(...lo.map(Math.abs), ...hi.map(Math.abs))
  const mesh: Mesh = {
    p,
    idx: indices,
    n: vertexCount,
    T,
    tn,
    ta,
    sn: tn,
    across: triangleAdjacency(positions.subarray(0, vertexCount * 3), indices).across,
    diag,
    floor: Math.max(2e-6 * diag, 4e-7 * reach, 1e-9),
    cad: T > 0 && looksTessellated(positions.subarray(0, vertexCount * 3), indices),
    noise: 0,
    vn: null,
  }
  // A CAD export's faces are exact; its vertices all lie on edges, where
  // the plane round them is no plane.
  if (!mesh.cad) {
    mesh.noise = noiseOf(positions, indices, vertexCount)
    const vn = computeVertexNormals(positions.subarray(0, vertexCount * 3), indices)
    const sn = new Float64Array(T * 3)
    for (let t = 0; t < T; t++) {
      let x = 0, y = 0, z = 0
      for (let k = 0; k < 3; k++) {
        const v = indices[t * 3 + k] * 3
        x += vn[v]
        y += vn[v + 1]
        z += vn[v + 2]
      }
      const l = Math.hypot(x, y, z)
      if (l > 0) {
        sn[t * 3] = x / l
        sn[t * 3 + 1] = y / l
        sn[t * 3 + 2] = z / l
      }
    }
    mesh.sn = sn
    mesh.vn = vn
  }
  return mesh
}

/** How far a vertex lies off the plane of the ones round it, the median
 *  over a sample of them: the scatter a scanner left, which a wall is grown
 *  within. A CAD export's faces are flat, and it reads 0. */
function noiseOf(p: Float32Array, indices: Uint32Array, n: number): number {
  if (n < 8) return 0
  const adj = buildAdjacency(indices, n)
  const stride = Math.max(1, Math.floor(n / 3000))
  const off: number[] = []
  for (let v = 0; v < n; v += stride) {
    const from = adj.offsets[v], to = adj.offsets[v + 1]
    if (to - from < 6) continue
    let mx = 0, my = 0, mz = 0
    for (let i = from; i < to; i++) {
      const w = adj.list[i] * 3
      mx += p[w]
      my += p[w + 1]
      mz += p[w + 2]
    }
    const k = to - from
    mx /= k
    my /= k
    mz /= k
    let sxx = 0, sxy = 0, sxz = 0, syy = 0, syz = 0, szz = 0
    for (let i = from; i < to; i++) {
      const w = adj.list[i] * 3
      const x = p[w] - mx, y = p[w + 1] - my, z = p[w + 2] - mz
      sxx += x * x
      sxy += x * y
      sxz += x * z
      syy += y * y
      syz += y * z
      szz += z * z
    }
    const e = symmetricEigen3([sxx, sxy, sxz, sxy, syy, syz, sxz, syz, szz])
    const [nx, ny, nz] = e.vectors[0]
    off.push(Math.abs((p[v * 3] - mx) * nx + (p[v * 3 + 1] - my) * ny + (p[v * 3 + 2] - mz) * nz))
  }
  if (off.length === 0) return 0
  off.sort((a, b) => a - b)
  return off[off.length >> 1]
}

// ---- A cylinder fitted to triangles ---------------------------------------------

interface Model {
  /** A point on the axis, the axis, the radius, mm. */
  c: Vec3
  a: Vec3
  r: number
  /** −1 a hole, the normals pointing at the axis; 1 a boss. */
  sign: number
  sigma: number
  /** How far off the radius a corner may lie and join, mm. */
  tol: number
}

function tolOf(m: Mesh, r: number): number {
  return Math.max(m.floor * 4, Math.min(0.1 * r, 6 * m.noise + 0.002 * Math.min(r, 10)))
}

/** Scratch stamps over the vertices, for the unique corners of a set of
 *  triangles. */
class Stamps {
  mark: Int32Array
  gen = 0
  constructor(size: number) {
    this.mark = new Int32Array(size)
  }
  next(): number {
    if (++this.gen === 0x7fffffff) {
      this.mark.fill(0)
      this.gen = 1
    }
    return this.gen
  }
}

function cornersOf(m: Mesh, region: ArrayLike<number>, stamps: Stamps): number[] {
  const gen = stamps.next()
  const out: number[] = []
  for (let i = 0; i < region.length; i++) {
    const t = region[i]
    for (let k = 0; k < 3; k++) {
      const v = m.idx[t * 3 + k]
      if (stamps.mark[v] === gen) continue
      stamps.mark[v] = gen
      out.push(v)
    }
  }
  return out
}

/** How far round the axis the triangles reach, degrees: each covers the arc
 *  between its corners, the short way round. */
function sweepOf(m: Mesh, region: ArrayLike<number>, c: Vec3, a: Vec3): number {
  const [u, w] = orthoBasis(a)
  const bins = new Uint8Array(SWEEP_BINS)
  const ang = [0, 0, 0]
  for (let i = 0; i < region.length; i++) {
    const t = region[i]
    for (let k = 0; k < 3; k++) {
      const v = m.idx[t * 3 + k] * 3
      const dx = m.p[v] - c[0], dy = m.p[v + 1] - c[1], dz = m.p[v + 2] - c[2]
      ang[k] = Math.atan2(dx * w[0] + dy * w[1] + dz * w[2], dx * u[0] + dy * u[1] + dz * u[2])
    }
    ang.sort((x, y) => x - y)
    // The arc is what is left of the round past its largest gap.
    const gaps = [ang[1] - ang[0], ang[2] - ang[1], ang[0] + 2 * Math.PI - ang[2]]
    const g = gaps.indexOf(Math.max(...gaps))
    const from = ang[(g + 1) % 3]
    const span = 2 * Math.PI - gaps[g]
    const b0 = Math.floor(((from + Math.PI) / (2 * Math.PI)) * SWEEP_BINS)
    const nb = Math.max(1, Math.ceil((span / (2 * Math.PI)) * SWEEP_BINS) + 1)
    for (let j = 0; j < nb; j++) bins[(b0 + j) % SWEEP_BINS] = 1
  }
  let covered = 0
  for (let j = 0; j < SWEEP_BINS; j++) covered += bins[j]
  return (covered * 360) / SWEEP_BINS
}

/** The cylinder the triangles lie on: the axis the direction their normals
 *  scatter least along — `hint` where they do not span enough to say — and
 *  across it the circle through their corners, or, over a narrow arc, the
 *  point their normal lines meet at. Null where they say no cylinder. */
function fitRegion(m: Mesh, region: number[], hint: Vec3 | null, stamps: Stamps, quick = false): Model | null {
  const { p, idx, sn: tn, ta } = m
  let sxx = 0, sxy = 0, sxz = 0, syy = 0, syz = 0, szz = 0
  for (const t of region) {
    const w = ta[t]
    const x = tn[t * 3], y = tn[t * 3 + 1], z = tn[t * 3 + 2]
    sxx += w * x * x
    sxy += w * x * y
    sxz += w * x * z
    syy += w * y * y
    syz += w * y * z
    szz += w * z * z
  }
  const tr = sxx + syy + szz
  if (!(tr > 0)) return null
  const eig = symmetricEigen3([sxx, sxy, sxz, sxy, syy, syz, sxz, syz, szz])
  let a: Vec3
  if (eig.values[1] > 2e-3 * tr && eig.values[0] < 0.3 * eig.values[1]) a = eig.vectors[0]
  else if (hint) a = hint
  else return null
  const [u, v] = orthoBasis(a)
  const corners = cornersOf(m, region, stamps)
  if (corners.length < 3) return null
  const o = corners[0] * 3
  const ox = p[o], oy = p[o + 1], oz = p[o + 2]
  const pu = new Float64Array(corners.length)
  const pv = new Float64Array(corners.length)
  for (let i = 0; i < corners.length; i++) {
    const q = corners[i] * 3
    const dx = p[q] - ox, dy = p[q + 1] - oy, dz = p[q + 2] - oz
    pu[i] = dx * u[0] + dy * u[1] + dz * u[2]
    pv[i] = dx * v[0] + dy * v[1] + dz * v[2]
  }
  // Where the normal lines meet, least squares: each triangle's line runs
  // through its middle along its normal, both seen along the axis.
  let a11 = 0, a12 = 0, a22 = 0, b1 = 0, b2 = 0
  const cuArr = [0, 0, 0]
  const cvArr = [0, 0, 0]
  for (const t of region) {
    const nu = tn[t * 3] * u[0] + tn[t * 3 + 1] * u[1] + tn[t * 3 + 2] * u[2]
    const nv = tn[t * 3] * v[0] + tn[t * 3 + 1] * v[1] + tn[t * 3 + 2] * v[2]
    const l = Math.hypot(nu, nv)
    if (l < 0.3) continue
    const du = nu / l, dv = nv / l
    // Seen along the axis a wall's triangle is a chord of the round, and the
    // normal through its middle is the one that runs through the axis — not
    // the one through its centroid, a third of the way across a facet's half.
    for (let k = 0; k < 3; k++) {
      const q = idx[t * 3 + k] * 3
      const dx = p[q] - ox, dy = p[q + 1] - oy, dz = p[q + 2] - oz
      cuArr[k] = dx * u[0] + dy * u[1] + dz * u[2]
      cvArr[k] = dx * v[0] + dy * v[1] + dz * v[2]
    }
    let far = 0, farD = -1
    for (let k = 0; k < 3; k++) {
      const j = (k + 1) % 3
      const d = (cuArr[j] - cuArr[k]) ** 2 + (cvArr[j] - cvArr[k]) ** 2
      if (d > farD) {
        farD = d
        far = k
      }
    }
    const qu = (cuArr[far] + cuArr[(far + 1) % 3]) / 2
    const qv = (cvArr[far] + cvArr[(far + 1) % 3]) / 2
    const w = ta[t]
    const p11 = 1 - du * du, p12 = -du * dv, p22 = 1 - dv * dv
    a11 += w * p11
    a12 += w * p12
    a22 += w * p22
    b1 += w * (p11 * qu + p12 * qv)
    b2 += w * (p12 * qu + p22 * qv)
  }
  const det = a11 * a22 - a12 * a12
  let cu: number, cv: number, r: number
  let lines: [number, number] | null = null
  if (det > 1e-9 * (a11 + a22) * (a11 + a22)) lines = [(a22 * b1 - a12 * b2) / det, (a11 * b2 - a12 * b1) / det]
  // A scan's normals are too scattered to meet where the axis is over a
  // narrow arc — their scatter reads as more bend than there is — so its
  // circle is the one through its corners, fitted exactly.
  const circle = quick && m.cad ? kasa(pu, pv) : fitCircle2d(pu, pv)
  const broad = (cuv: [number, number]) => sweepOf(m, region, [ox + cuv[0] * u[0] + cuv[1] * v[0], oy + cuv[0] * u[1] + cuv[1] * v[1], oz + cuv[0] * u[2] + cuv[1] * v[2]], a) >= 120
  if (circle && (!lines || !m.cad || broad(lines))) {
    cu = circle.cu
    cv = circle.cv
    r = circle.r
  } else if (lines) {
    ;[cu, cv] = lines
    r = 0
    for (let i = 0; i < corners.length; i++) r += Math.hypot(pu[i] - cu, pv[i] - cv)
    r /= corners.length
  } else return null
  if (!(r > m.floor * 10) || !(r < m.diag)) return null
  let ss = 0
  for (let i = 0; i < corners.length; i++) {
    const e = Math.hypot(pu[i] - cu, pv[i] - cv) - r
    ss += e * e
  }
  const sigma = Math.sqrt(ss / corners.length)
  const c: Vec3 = [ox + cu * u[0] + cv * v[0], oy + cu * u[1] + cv * v[1], oz + cu * u[2] + cv * v[2]]
  // Which way the normals point: at the axis, or away from it.
  let side = 0
  for (const t of region) {
    const i0 = idx[t * 3] * 3, i1 = idx[t * 3 + 1] * 3, i2 = idx[t * 3 + 2] * 3
    const dx = (p[i0] + p[i1] + p[i2]) / 3 - c[0], dy = (p[i0 + 1] + p[i1 + 1] + p[i2 + 1]) / 3 - c[1], dz = (p[i0 + 2] + p[i1 + 2] + p[i2 + 2]) / 3 - c[2]
    side += ta[t] * Math.sign(dx * tn[t * 3] + dy * tn[t * 3 + 1] + dz * tn[t * 3 + 2])
  }
  return { c, a, r, sign: side >= 0 ? 1 : -1, sigma, tol: tolOf(m, r) }
}

/** The circle through 2D points by Kåsa's algebraic fit — one pass, no
 *  iteration: what a wall is refitted by while it grows, the exact fit kept
 *  for when it stops. */
function kasa(pu: Float64Array, pv: Float64Array): { cu: number; cv: number; r: number } | null {
  const n = pu.length
  if (n < 3) return null
  let mu = 0, mv = 0
  for (let i = 0; i < n; i++) {
    mu += pu[i]
    mv += pv[i]
  }
  mu /= n
  mv /= n
  let suu = 0, suv = 0, svv = 0, suz = 0, svz = 0
  for (let i = 0; i < n; i++) {
    const u = pu[i] - mu, v = pv[i] - mv
    const z = u * u + v * v
    suu += u * u
    suv += u * v
    svv += v * v
    suz += u * z
    svz += v * z
  }
  const det = suu * svv - suv * suv
  if (!(Math.abs(det) > 1e-18 * (suu + svv) * (suu + svv))) return null
  const cu = (svv * suz - suv * svz) / (2 * det)
  const cv = (suu * svz - suv * suz) / (2 * det)
  let r = 0
  for (let i = 0; i < n; i++) r += Math.hypot(pu[i] - mu - cu, pv[i] - mv - cv)
  return { cu: cu + mu, cv: cv + mv, r: r / n }
}

/** Whether triangle t lies on the model's wall: square to the axis, facing
 *  the way the wall does, its corners within the band of the radius. */
function onWall(m: Mesh, t: number, md: Model, sinWall: number, cosRadial: number): boolean {
  const { p, idx, sn: tn } = m
  const nx = tn[t * 3], ny = tn[t * 3 + 1], nz = tn[t * 3 + 2]
  const [ax, ay, az] = md.a
  if (Math.abs(nx * ax + ny * ay + nz * az) > sinWall) return false
  const [cx, cy, cz] = md.c
  let mx = 0, my = 0, mz = 0
  for (let k = 0; k < 3; k++) {
    const v = idx[t * 3 + k] * 3
    const dx = p[v] - cx, dy = p[v + 1] - cy, dz = p[v + 2] - cz
    const z = dx * ax + dy * ay + dz * az
    const rho = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - z * z))
    if (Math.abs(rho - md.r) > md.tol) return false
    mx += dx
    my += dy
    mz += dz
  }
  const z = (mx * ax + my * ay + mz * az) / 3
  const wx = mx / 3 - z * ax, wy = my / 3 - z * ay, wz = mz / 3 - z * az
  const rho = Math.hypot(wx, wy, wz)
  if (!(rho > 0)) return false
  return (md.sign * (nx * wx + ny * wy + nz * wz)) / rho >= cosRadial
}

function areaOf(m: Mesh, region: number[]): number {
  let a = 0
  for (const t of region) a += m.ta[t]
  return a
}

interface Grown {
  region: number[]
  model: Model
}

/**
 * The wall grown from `start` on `model`: across edges, every triangle that
 * lies on it, the cylinder fitted again each time the wall has grown by half
 * and once it stops — and grown again on that until it holds still. The
 * triangles of `owner` other walls have are left to them.
 */
function growWall(m: Mesh, start: number[], model: Model, owner: Int32Array, mark: Stamps, corners: Stamps, sinWall: number, cosRadial: number): Grown | null {
  let md = model
  let region = start
  let previous = -1
  for (let round = 0; round < 5; round++) {
    const gen = mark.next()
    const kept: number[] = []
    for (const t of region) {
      if (onWall(m, t, md, sinWall, cosRadial)) {
        kept.push(t)
        mark.mark[t] = gen
      }
    }
    if (kept.length === 0) return null
    region = kept
    let fitted = region.length
    for (let q = 0; q < region.length; q++) {
      const t = region[q]
      for (let k = 0; k < 3; k++) {
        const s = m.across[t * 3 + k]
        if (s < 0) continue
        const u = (s / 3) | 0
        if (mark.mark[u] === gen || owner[u] >= 0) continue
        mark.mark[u] = gen
        if (!onWall(m, u, md, sinWall, cosRadial)) continue
        region.push(u)
      }
      if (region.length >= fitted * 1.5 && region.length >= 6) {
        const next = fitRegion(m, region, md.a, corners, true)
        if (next && next.sign === md.sign) md = next
        fitted = region.length
        // Chasing a face as good as flat out to a radius it never reaches.
        if (md.r > FLAT_RATIO * Math.sqrt(areaOf(m, region))) return null
      }
    }
    // A triangle the scatter turned too far, every corner of it on the wall,
    // is wall too: a vertex left behind would stand up off it as a spike.
    const cgen = corners.next()
    for (const t of region) for (let k = 0; k < 3; k++) corners.mark[m.idx[t * 3 + k]] = cgen
    for (let q = 0, end = region.length; q < end; q++) {
      const t = region[q]
      for (let k = 0; k < 3; k++) {
        const s = m.across[t * 3 + k]
        if (s < 0) continue
        const u = (s / 3) | 0
        if (mark.mark[u] === gen || owner[u] >= 0) continue
        const i = u * 3
        const along = Math.abs(m.tn[i] * md.a[0] + m.tn[i + 1] * md.a[1] + m.tn[i + 2] * md.a[2])
        if (along < 0.5 && corners.mark[m.idx[i]] === cgen && corners.mark[m.idx[i + 1]] === cgen && corners.mark[m.idx[i + 2]] === cgen) {
          mark.mark[u] = gen
          region.push(u)
        }
      }
    }
    const next = fitRegion(m, region, md.a, corners, true)
    if (!next || next.sign !== md.sign) return null
    md = next
    if (md.r > FLAT_RATIO * Math.sqrt(areaOf(m, region))) return null
    if (Math.abs(region.length - previous) <= Math.max(0, 0.002 * region.length)) break
    previous = region.length
  }
  return { region, model: md }
}

/** The axes a seed may lie on a wall along: the direction the normals of the
 *  smooth patch round it scatter least along — vertex normals, which a
 *  scan's scatter shakes less than its triangles' — and, on a mesh exported
 *  from CAD, each edge it shares with a facet at an angle to it. */
function seedAxes(m: Mesh, t: number, vn: Float32Array | null, patch: number[], mark: Stamps, corners: Stamps): Vec3[] {
  const out: Vec3[] = []
  const cosPatch = Math.cos(PATCH_DEG * DEG)
  const { tn, across, idx } = m
  patch.length = 0
  if (vn) {
    // A scan's: a disc round the seed, across edges its smoothed normals
    // say are gentle.
    const sn = m.sn
    const cosScan = Math.cos(PATCH_SCAN_DEG * DEG)
    const gentle = (a: number, b: number) => sn[a * 3] * sn[b * 3] + sn[a * 3 + 1] * sn[b * 3 + 1] + sn[a * 3 + 2] * sn[b * 3 + 2] >= cosScan
    patch.push(...discOf(m, t, PATCH_SIZES * sizeOf(m, t), gentle, mark, PATCH_MOST * 4))
  } else patch.push(t)
  // A CAD export's, across gentle edges.
  const gen = mark.next()
  mark.mark[t] = gen
  for (let q = 0; !vn && q < patch.length && patch.length < PATCH_MOST; q++) {
    const s0 = patch[q]
    for (let k = 0; k < 3; k++) {
      const s = across[s0 * 3 + k]
      if (s < 0) continue
      const u = (s / 3) | 0
      if (mark.mark[u] === gen) continue
      if (tn[s0 * 3] * tn[u * 3] + tn[s0 * 3 + 1] * tn[u * 3 + 1] + tn[s0 * 3 + 2] * tn[u * 3 + 2] < cosPatch) continue
      mark.mark[u] = gen
      patch.push(u)
      if (patch.length >= PATCH_MOST) break
    }
  }
  if (vn) {
    const vs = cornersOf(m, patch, corners)
    // A patch that lies in a plane to within the scatter is a face, not a
    // wall: nothing to look along.
    if (planeRms(m.p, vs) < FLAT_NOISE * m.noise) return out
    let sxx = 0, sxy = 0, sxz = 0, syy = 0, syz = 0, szz = 0
    for (const v of vs) {
      const x = vn[v * 3], y = vn[v * 3 + 1], z = vn[v * 3 + 2]
      sxx += x * x
      sxy += x * y
      sxz += x * z
      syy += y * y
      syz += y * z
      szz += z * z
    }
    const tr = sxx + syy + szz
    const eig = symmetricEigen3([sxx, sxy, sxz, sxy, syy, syz, sxz, syz, szz])
    if (tr > 0 && eig.values[1] > 2e-3 * tr && eig.values[0] < 0.2 * eig.values[1]) out.push(eig.vectors[0])
  }
  if (m.cad) {
    for (let k = 0; k < 3; k++) {
      const s = across[t * 3 + k]
      if (s < 0) continue
      const u = (s / 3) | 0
      const c = tn[t * 3] * tn[u * 3] + tn[t * 3 + 1] * tn[u * 3 + 1] + tn[t * 3 + 2] * tn[u * 3 + 2]
      if (c > Math.cos(1 * DEG) || c < Math.cos(80 * DEG)) continue
      // The shared edge itself: on a faceted cylinder it runs along the axis.
      const a = idx[t * 3 + k] * 3
      const b = idx[t * 3 + ((k + 1) % 3)] * 3
      const ex = m.p[b] - m.p[a], ey = m.p[b + 1] - m.p[a + 1], ez = m.p[b + 2] - m.p[a + 2]
      const l = Math.hypot(ex, ey, ez)
      if (l > 0) out.push([ex / l, ey / l, ez / l])
    }
  }
  // One of each.
  const kept: Vec3[] = []
  for (const a of out) if (!kept.some((b) => Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) > Math.cos(3 * DEG))) kept.push(a)
  return kept
}

/** The triangles round seed t whose middles lie within `radius` of its
 *  middle, reached across edges through others that do, and that `accept`
 *  takes — a disc, whatever shape the triangles are, where counting steps
 *  across them would run off along a strip of slivers. */
function discOf(m: Mesh, t: number, radius: number, accept: (from: number, to: number) => boolean, mark: Stamps, most: number): number[] {
  const { p, idx, across } = m
  const mid = (s: number, k: number) => (p[idx[s * 3] * 3 + k] + p[idx[s * 3 + 1] * 3 + k] + p[idx[s * 3 + 2] * 3 + k]) / 3
  const cx = mid(t, 0), cy = mid(t, 1), cz = mid(t, 2)
  const r2 = radius * radius
  const gen = mark.next()
  const out = [t]
  mark.mark[t] = gen
  for (let q = 0; q < out.length && out.length < most; q++) {
    const s0 = out[q]
    for (let k = 0; k < 3; k++) {
      const s = across[s0 * 3 + k]
      if (s < 0) continue
      const u = (s / 3) | 0
      if (mark.mark[u] === gen) continue
      mark.mark[u] = gen
      const dx = mid(u, 0) - cx, dy = mid(u, 1) - cy, dz = mid(u, 2) - cz
      if (dx * dx + dy * dy + dz * dz > r2 || !accept(s0, u)) continue
      out.push(u)
    }
  }
  return out
}

/** The edge of an equilateral triangle as large as triangle t: the scale
 *  of the mesh round it. */
const sizeOf = (m: Mesh, t: number) => Math.sqrt((4 * m.ta[t]) / Math.sqrt(3))

/** RMS of points off the plane that fits them best. */
function planeRms(p: Float32Array, vs: number[]): number {
  const n = vs.length
  if (n < 4) return 0
  let mx = 0, my = 0, mz = 0
  for (const v of vs) {
    mx += p[v * 3]
    my += p[v * 3 + 1]
    mz += p[v * 3 + 2]
  }
  mx /= n
  my /= n
  mz /= n
  let sxx = 0, sxy = 0, sxz = 0, syy = 0, syz = 0, szz = 0
  for (const v of vs) {
    const x = p[v * 3] - mx, y = p[v * 3 + 1] - my, z = p[v * 3 + 2] - mz
    sxx += x * x
    sxy += x * y
    sxz += x * z
    syy += y * y
    syz += y * z
    szz += z * z
  }
  return Math.sqrt(Math.max(0, symmetricEigen3([sxx, sxy, sxz, sxy, syy, syz, sxz, syz, szz]).values[0]) / n)
}

/** The triangles round a seed facing square to `a`, until their normals
 *  spread far enough round it to fit a cylinder to; null where they never
 *  spread past the scatter. */
function startOf(m: Mesh, t: number, a: Vec3, sinWall: number, mark: Stamps, most = START_SCAN): number[] | null {
  const { sn: tn, across } = m
  const [u, v] = orthoBasis(a)
  const angle = (s: number) => Math.atan2(tn[s * 3] * v[0] + tn[s * 3 + 1] * v[1] + tn[s * 3 + 2] * v[2], tn[s * 3] * u[0] + tn[s * 3 + 1] * u[1] + tn[s * 3 + 2] * u[2])
  const a0 = angle(t)
  let lo = 0, hi = 0
  const gen = mark.next()
  const out = [t]
  mark.mark[t] = gen
  const spread = START_SPREAD_DEG * DEG
  // A CAD export's facets say how far round they reach by their normals; a
  // scan's scatter would say it of a handful, so it is taken by size: a disc
  // that holds about `most` triangles the seed's size.
  if (!m.cad) {
    const facing = (_from: number, w: number) => Math.abs(tn[w * 3] * a[0] + tn[w * 3 + 1] * a[1] + tn[w * 3 + 2] * a[2]) <= sinWall
    const disc = discOf(m, t, Math.sqrt((most * m.ta[t]) / Math.PI), facing, mark, most * 4)
    return disc.length >= START_SCAN_LEAST ? disc : null
  }
  for (let q = 0; q < out.length && out.length < START_MOST && hi - lo < spread; q++) {
    const s0 = out[q]
    for (let k = 0; k < 3; k++) {
      const s = across[s0 * 3 + k]
      if (s < 0) continue
      const w = (s / 3) | 0
      if (mark.mark[w] === gen) continue
      mark.mark[w] = gen
      if (Math.abs(tn[w * 3] * a[0] + tn[w * 3 + 1] * a[1] + tn[w * 3 + 2] * a[2]) > sinWall) continue
      let d = angle(w) - a0
      if (d > Math.PI) d -= 2 * Math.PI
      if (d < -Math.PI) d += 2 * Math.PI
      if (Math.abs(d) > Math.PI / 2) continue
      if (d < lo) lo = d
      if (d > hi) hi = d
      out.push(w)
    }
  }
  return hi - lo >= START_LEAST_DEG * DEG ? out : null
}

/** How far round the axis a model's corners reach, degrees — the arc a
 *  first fit was read off. */
function arcOf(m: Mesh, region: number[], md: Model): number {
  return sweepOf(m, region, md.c, md.a)
}

/** A wall's figures as a bore, or null where it is not one: not round far
 *  enough, or too rough for a cylinder. */
function boreOf(m: Mesh, grown: Grown, stamps: Stamps, least = MIN_SWEEP_DEG): Bore | null {
  let md = grown.model
  if (grown.region.length < WALL_LEAST) return null
  const sweep = sweepOf(m, grown.region, md.c, md.a)
  if (sweep < least) return null
  const corners = cornersOf(m, grown.region, stamps)
  // All five degrees of freedom at once, to finish: the axis tilted, as
  // well as moved and the radius.
  const refined = refineCylinderGeometric(m.p, corners, { px: md.c[0], py: md.c[1], pz: md.c[2], ax: md.a[0], ay: md.a[1], az: md.a[2], r: md.r })
  if (Number.isFinite(refined.r) && Math.abs(refined.r - md.r) < 0.05 * md.r) {
    md = { ...md, c: [refined.px, refined.py, refined.pz], a: [refined.ax, refined.ay, refined.az], r: refined.r }
  }
  let lo = Infinity, hi = -Infinity, ss = 0
  for (const v of corners) {
    const dx = m.p[v * 3] - md.c[0], dy = m.p[v * 3 + 1] - md.c[1], dz = m.p[v * 3 + 2] - md.c[2]
    const z = dx * md.a[0] + dy * md.a[1] + dz * md.a[2]
    const e = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - z * z)) - md.r
    ss += e * e
    if (z < lo) lo = z
    if (z > hi) hi = z
  }
  const sigma = Math.sqrt(ss / corners.length)
  if (sigma > SIGMA_MOST * md.r + m.floor) return null
  if (!(hi - lo > m.floor * 10)) return null
  const mid = (lo + hi) / 2
  // The axis turned one fixed way, so a bore reads the same each time.
  let [ax, ay, az] = md.a
  const big = Math.abs(ax) >= Math.abs(ay) && Math.abs(ax) >= Math.abs(az) ? ax : Math.abs(ay) >= Math.abs(az) ? ay : az
  if (big < 0) {
    ax = -ax
    ay = -ay
    az = -az
  }
  return {
    kind: md.sign < 0 ? 'hole' : 'boss',
    center: [md.c[0] + mid * md.a[0], md.c[1] + mid * md.a[1], md.c[2] + mid * md.a[2]],
    axis: [ax, ay, az],
    radius: md.r,
    length: hi - lo,
    sweep: Math.min(360, sweep),
    sigma,
    triangles: grown.region.length,
  }
}

/** Every bore of the mesh — see the top of the file. `progress` hears how far
 *  through the triangles the search is, 0 to 1. */
export function findBores(positions: Float32Array, indices: Uint32Array, vertexCount: number, progress?: (fraction: number) => void): BoresFound {
  return findOn(readMesh(positions, indices, vertexCount), progress)
}

/** How far round its axis a piece of wall must reach to be kept while the
 *  search runs, degrees: a piece another seed's piece may finish. */
const PIECE_DEG = 20
/** How far apart two pieces' axes may turn and still be one wall, degrees. */
const JOIN_DEG = 3

interface Piece {
  bore: Bore
  region: number[]
  model: Model
}

function findOn(m: Mesh, progress?: (fraction: number) => void): BoresFound {
  const { T } = m
  const owner = new Int32Array(T).fill(-1)
  const tried = new Uint8Array(T)
  const mark = new Stamps(T)
  const corners = new Stamps(m.n)
  const sinWall = Math.sin((m.cad ? WALL_DEG_CAD : WALL_DEG_SCAN) * DEG)
  const cosRadial = Math.cos(RADIAL_DEG * DEG)
  const areaFloor = m.floor * m.floor
  const pieces: Piece[] = []
  const patch: number[] = []
  const step = Math.max(1, Math.floor(T / 50))
  for (let t = 0; t < T; t++) {
    if (progress && t % step === 0) progress(t / T)
    if (owner[t] >= 0 || tried[t] || !(m.ta[t] > areaFloor)) continue
    let settled = false
    for (const a of seedAxes(m, t, m.vn, patch, mark, corners)) {
      let start = startOf(m, t, a, sinWall, mark)
      if (!start) continue
      let first = fitRegion(m, start, a, corners, true)
      // A scan's start read off too narrow an arc to trust: read off more.
      if (first && !m.cad && arcOf(m, start, first) < START_ARC_DEG) {
        const wider = startOf(m, t, a, sinWall, mark, START_SCAN_MORE)
        if (wider) {
          start = wider
          first = fitRegion(m, start, a, corners, true)
        }
      }
      if (!first || !onWall(m, t, first, sinWall, cosRadial)) continue
      // A radius far past the patch it was read off: a face as good as flat.
      if (first.r > FLAT_RATIO * Math.sqrt(areaOf(m, start))) continue
      const grown = growWall(m, [t], first, owner, mark, corners, sinWall, cosRadial)
      if (!grown) continue
      const bore = boreOf(m, grown, corners, PIECE_DEG)
      if (bore) {
        const id = pieces.length
        for (const s of grown.region) owner[s] = id
        pieces.push({ bore, region: grown.region, model: grown.model })
        settled = true
        break
      }
      // A surface of some size that is no bore — a fillet, a slot's end —
      // is not looked at from this seed along another axis.
      if (grown.region.length >= 8) break
    }
    if (!settled) {
      tried[t] = 1
      for (const s of patch) tried[s] = 1
    }
  }
  progress?.(1)
  const found = joinPieces(m, pieces, owner, mark, corners, sinWall, cosRadial)
  // The largest first: the wall's area, so a long thin pin and a wide short
  // hole come in the order they are seen.
  const area = (region: number[]) => region.reduce((sum, s) => sum + m.ta[s], 0)
  found.sort((x, y) => area(y.region) - area(x.region))
  const offsets = new Uint32Array(found.length + 1)
  for (let k = 0; k < found.length; k++) offsets[k + 1] = offsets[k] + found[k].region.length
  const walls = new Uint32Array(offsets[found.length])
  for (let k = 0; k < found.length; k++) walls.set(found[k].region, offsets[k])
  return { bores: found.map((f) => f.bore), walls, offsets }
}

/**
 * The pieces that are one wall put together — on one axis, at one radius,
 * side by side — as a scan's wall comes in two or three, each seed's fit a
 * hair off the others' — fitted again as one and grown on that, and the
 * walls that then go far enough round kept.
 */
function joinPieces(m: Mesh, pieces: Piece[], owner: Int32Array, mark: Stamps, corners: Stamps, sinWall: number, cosRadial: number): { bore: Bore; region: number[] }[] {
  const root = pieces.map((_, k) => k)
  const find = (k: number): number => {
    while (root[k] !== k) k = root[k] = root[root[k]]
    return k
  }
  const cosJoin = Math.cos(JOIN_DEG * DEG)
  const offAxis = (p: Vec3, b: Bore) => {
    const dx = p[0] - b.center[0], dy = p[1] - b.center[1], dz = p[2] - b.center[2]
    const z = dx * b.axis[0] + dy * b.axis[1] + dz * b.axis[2]
    return Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - z * z))
  }
  for (let i = 0; i < pieces.length; i++) {
    for (const t of pieces[i].region) {
      for (let k = 0; k < 3; k++) {
        const s = m.across[t * 3 + k]
        if (s < 0) continue
        const j = owner[(s / 3) | 0]
        if (j < 0 || j === i || find(i) === find(j)) continue
        const p = pieces[i], q = pieces[j]
        const tol = Math.max(p.model.tol, q.model.tol)
        if (p.bore.kind !== q.bore.kind) continue
        if (Math.abs(p.bore.axis[0] * q.bore.axis[0] + p.bore.axis[1] * q.bore.axis[1] + p.bore.axis[2] * q.bore.axis[2]) < cosJoin) continue
        if (Math.abs(p.bore.radius - q.bore.radius) > tol) continue
        if (offAxis(p.bore.center, q.bore) > tol || offAxis(q.bore.center, p.bore) > tol) continue
        root[find(j)] = find(i)
      }
    }
  }
  const groups = new Map<number, number[]>()
  for (let k = 0; k < pieces.length; k++) {
    const g = find(k)
    const list = groups.get(g)
    if (list) list.push(k)
    else groups.set(g, [k])
  }
  const out: { bore: Bore; region: number[] }[] = []
  for (const members of groups.values()) {
    if (members.length === 1) {
      const p = pieces[members[0]]
      if (p.bore.sweep >= MIN_SWEEP_DEG) out.push({ bore: p.bore, region: p.region })
      continue
    }
    const region: number[] = []
    for (const k of members) region.push(...pieces[k].region)
    const widest = members.reduce((x, y) => (pieces[y].region.length > pieces[x].region.length ? y : x))
    const fitted = fitRegion(m, region, pieces[widest].model.a, corners)
    if (!fitted || fitted.sign !== pieces[widest].model.sign) continue
    // Grown again on the one fit, across what each piece's own fit left.
    for (const s of region) owner[s] = -1
    const grown = growWall(m, region, fitted, owner, mark, corners, sinWall, cosRadial) ?? { region, model: fitted }
    const id = pieces.length + out.length
    for (const s of grown.region) owner[s] = id
    const bore = boreOf(m, grown, corners)
    if (bore) out.push({ bore, region: grown.region })
  }
  return out
}

/** The bore a pick names: the one whose axis passes nearest the point —
 *  within its radius — and, between two on one axis, whose diameter is
 *  nearest the one given. −1 for none. */
export function pickBore(bores: readonly Bore[], pick: BorePick): number {
  let best = -1
  let bestScore = Infinity
  for (let k = 0; k < bores.length; k++) {
    const b = bores[k]
    const dx = pick.center[0] - b.center[0], dy = pick.center[1] - b.center[1], dz = pick.center[2] - b.center[2]
    const z = dx * b.axis[0] + dy * b.axis[1] + dz * b.axis[2]
    const off = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - z * z))
    // Past the wall's ends, by how far.
    const past = Math.max(0, Math.abs(z) - b.length / 2)
    if (off > b.radius || past > b.radius + b.length / 2) continue
    const score = off + past + (pick.diameter !== undefined ? Math.abs(2 * b.radius - pick.diameter) * 2 : 0)
    if (score < bestScore) {
      bestScore = score
      best = k
    }
  }
  return best
}

// ---- Resizing --------------------------------------------------------------------

/** How many edges out from a wall a face facing its axis may be the rim's
 *  own rounding, and how square to the axis one nearer must face to count
 *  as another wall all the same — the sine of its normal along the axis. */
const OBSTACLE_HOPS = 3
/** How many times a scan's normals are smoothed over the band. */
const NORMAL_PASSES = 4
const SQUARE_SIN = Math.sin(10 * DEG)

/** The band round a wall the surface follows across, as a share of the
 *  space to the nearest other wall standing in it. */
const ROOM_SHARE = 0.85
/** The band is at least this many times the change of radius wide, where
 *  the surface is pushed: narrower, it would fold. */
const BAND_LEAST = 2
/** A surface facing the axis this squarely is a wall, which the band stops
 *  short of. */
const OBSTACLE_DEG = 45

/** The radial move of the surface round a wall, as one size takes it. */
interface Field {
  m: Mesh
  wallTri: Uint8Array
  wallVerts: Uint8Array
  /** The vertices the band reaches, wall first, and each one's distance off
   *  the axis, along it, and the direction straight out from it. */
  zone: number[]
  rho: Float64Array
  /** The axial slide that keeps each one on its own surface, per unit of
   *  radial move. */
  slide: Float64Array
  ex: Float64Array
  ey: Float64Array
  ez: Float64Array
  model: Model
  /** A scan's normals smoothed over the band, wall and all, per vertex:
   *  what a triangle turning over is told by. Null for a CAD export. */
  surface: Float64Array | null
  /** How far out and in the band may reach before another wall. */
  roomOut: number
  roomIn: number
}

/** 1 at the wall, easing to 0 at the edge of the band. */
const fade = (x: number) => (x <= 0 ? 1 : x >= 1 ? 0 : 1 - x * x * (3 - 2 * x))

/** The vertices the surface round the wall follows by, the room it has, and
 *  where each lies — the field a size is then worked out on. */
function fieldOf(m: Mesh, wall: number[], model: Model, reach: number): Field {
  const { p, idx, n, a: _a } = { ...m, a: model.a }
  void _a
  const [ax, ay, az] = model.a
  const [cx, cy, cz] = model.c
  const r = model.r
  const wallTri = new Uint8Array(m.T)
  for (const t of wall) wallTri[t] = 1
  const wallVerts = new Uint8Array(n)
  for (const t of wall) for (let k = 0; k < 3; k++) wallVerts[idx[t * 3 + k]] = 1
  let zlo = Infinity, zhi = -Infinity
  const zone: number[] = []
  const rho = new Float64Array(n)
  const zOf = new Float64Array(n)
  const place = (v: number) => {
    const dx = p[v * 3] - cx, dy = p[v * 3 + 1] - cy, dz = p[v * 3 + 2] - cz
    const z = dx * ax + dy * ay + dz * az
    zOf[v] = z
    rho[v] = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - z * z))
  }
  for (let v = 0; v < n; v++) {
    if (!wallVerts[v]) continue
    place(v)
    zone.push(v)
    if (zOf[v] < zlo) zlo = zOf[v]
    if (zOf[v] > zhi) zhi = zOf[v]
  }
  // The band: out from the wall's corners over the edges, as far as `reach`
  // out from it and to the axis in, and no further along the axis than
  // `reach` past the wall's ends.
  const adj = buildAdjacency(idx, n)
  const inZone = wallVerts.slice()
  // How many edges out from the wall each is.
  const hops = new Uint16Array(n)
  for (let q = 0; q < zone.length; q++) {
    const v = zone[q]
    for (let i = adj.offsets[v]; i < adj.offsets[v + 1]; i++) {
      const w = adj.list[i]
      if (inZone[w]) continue
      place(w)
      const g = rho[w] - r
      if (g > reach * 1.05 || zOf[w] < zlo - reach || zOf[w] > zhi + reach) continue
      inZone[w] = 1
      hops[w] = Math.min(65535, hops[v] + 1)
      zone.push(w)
    }
  }
  // Each one's own surface — its triangles that are not the wall — which a
  // band vertex on a slope slides along.
  const nx = new Float64Array(n), ny = new Float64Array(n), nz = new Float64Array(n)
  for (let t = 0; t < m.T; t++) {
    if (wallTri[t]) continue
    for (let k = 0; k < 3; k++) {
      const v = idx[t * 3 + k]
      if (!inZone[v] || wallVerts[v]) continue
      const w = weightOf(m, t)
      nx[v] += m.tn[t * 3] * w
      ny[v] += m.tn[t * 3 + 1] * w
      nz[v] += m.tn[t * 3 + 2] * w
    }
  }
  // A scan's smoothed over the band again: a needle's normal turns every
  // way with the scatter.
  if (!m.cad) {
    const sx = new Float64Array(n), sy = new Float64Array(n), sz = new Float64Array(n)
    for (let pass = 0; pass < NORMAL_PASSES; pass++) {
      for (const v of zone) {
        if (wallVerts[v]) continue
        let x = nx[v], y = ny[v], z = nz[v]
        for (let i = adj.offsets[v]; i < adj.offsets[v + 1]; i++) {
          const w = adj.list[i]
          if (!inZone[w] || wallVerts[w]) continue
          x += nx[w]
          y += ny[w]
          z += nz[w]
        }
        sx[v] = x
        sy[v] = y
        sz[v] = z
      }
      for (const v of zone) {
        if (wallVerts[v]) continue
        const l = Math.hypot(sx[v], sy[v], sz[v])
        if (!(l > 0)) continue
        nx[v] = sx[v] / l
        ny[v] = sy[v] / l
        nz[v] = sz[v] / l
      }
    }
  }
  // The rim's own rounding, on a scan, is not another wall: nothing nearer
  // the wall than a couple of its edges, or its band of scatter. A CAD
  // export's rim is sharp — and its edges run out from it to the far
  // corners of the face.
  const links: number[] = []
  for (const v of zone) {
    if (!wallVerts[v]) continue
    for (let i = adj.offsets[v]; i < adj.offsets[v + 1]; i++) {
      const w = adj.list[i]
      if (inZone[w] && !wallVerts[w]) links.push(Math.hypot(p[w * 3] - p[v * 3], p[w * 3 + 1] - p[v * 3 + 1], p[w * 3 + 2] - p[v * 3 + 2]))
    }
  }
  links.sort((x, y) => x - y)
  const link = links.length > 0 ? links[links.length >> 1] : 0
  const near = m.cad ? 3 * model.tol : Math.max(3 * model.tol, 1.5 * link)
  const { roomOut, roomIn } = roomOf(m, { wallTri, inZone, hops, rho, zOf, place, model }, near, link)
  const sinObstacle = Math.sin(OBSTACLE_DEG * DEG)
  const ex = new Float64Array(n), ey = new Float64Array(n), ez = new Float64Array(n)
  const slide = new Float64Array(n)
  for (const v of zone) {
    const dx = p[v * 3] - cx, dy = p[v * 3 + 1] - cy, dz = p[v * 3 + 2] - cz
    const z = zOf[v]
    const wx = dx - z * ax, wy = dy - z * ay, wz = dz - z * az
    const l = rho[v]
    if (l > 1e-12) {
      ex[v] = wx / l
      ey[v] = wy / l
      ez[v] = wz / l
    }
    if (wallVerts[v]) continue
    const nl = Math.hypot(nx[v], ny[v], nz[v])
    if (!(nl > 0)) continue
    const mx = nx[v] / nl, my = ny[v] / nl, mz = nz[v] / nl
    const along = mx * ax + my * ay + mz * az
    const out = mx * ex[v] + my * ey[v] + mz * ez[v]
    // A face the axis runs into at an angle — a hole drilled through a
    // slope, or into a shaft's side — is followed along itself, so it stays
    // where it was, only its edge with the wall moved. A scan's rim
    // rounding, though, moves with the wall, and on a scan the slide comes
    // in by degrees: two corners a hair apart slid apart would turn the
    // needle between them over.
    const k = Math.max(-1.7, Math.min(1.7, -out / along))
    if (m.cad) {
      if (Math.abs(along) >= Math.max(0.5, sinObstacle)) slide[v] = k
    } else slide[v] = k * fade(1 - (Math.abs(along) - 0.5) / 0.3) * fade(1 - (Math.abs(l - r) - near) / near)
  }
  return { m, wallTri, wallVerts, zone, rho, slide, ex, ey, ez, model, surface: m.cad ? null : surfaceOf(m, zone, inZone, adj), roomOut, roomIn }
}

/** How much a triangle's normal says of the surface it lies in: its area —
 *  and, on a scan, by how far it is from a needle, squared, as a needle's
 *  normal is the scatter's across its width and nothing of the surface's. */
function weightOf(m: Mesh, t: number): number {
  if (m.cad) return m.ta[t]
  const { p, idx } = m
  const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3
  const e = (i: number, j: number) => (p[i] - p[j]) ** 2 + (p[i + 1] - p[j + 1]) ** 2 + (p[i + 2] - p[j + 2]) ** 2
  const sum = e(a, b) + e(b, c) + e(c, a)
  if (!(sum > 0)) return 0
  const q = (4 * Math.sqrt(3) * m.ta[t]) / sum
  return m.ta[t] * q * q
}

/** A scan's surface normal at each vertex of the band: its triangles'
 *  normals, smoothed out over a few rings — the face a needle the scatter
 *  stood on edge lies in. */
function surfaceOf(m: Mesh, zone: number[], inZone: Uint8Array, adj: { offsets: Uint32Array | Int32Array; list: Uint32Array | Int32Array }): Float64Array {
  const { idx } = m
  let nrm = new Float64Array(m.n * 3)
  for (let t = 0; t < m.T; t++) {
    for (let k = 0; k < 3; k++) {
      const v = idx[t * 3 + k]
      if (!inZone[v]) continue
      const w = weightOf(m, t)
      for (let j = 0; j < 3; j++) nrm[v * 3 + j] += m.tn[t * 3 + j] * w
    }
  }
  let next = new Float64Array(m.n * 3)
  for (let pass = 0; pass < NORMAL_PASSES; pass++) {
    for (const v of zone) {
      let x = nrm[v * 3], y = nrm[v * 3 + 1], z = nrm[v * 3 + 2]
      for (let i = adj.offsets[v]; i < adj.offsets[v + 1]; i++) {
        const w = adj.list[i]
        if (!inZone[w]) continue
        x += nrm[w * 3]
        y += nrm[w * 3 + 1]
        z += nrm[w * 3 + 2]
      }
      const l = Math.hypot(x, y, z)
      if (l > 0) {
        next[v * 3] = x / l
        next[v * 3 + 1] = y / l
        next[v * 3 + 2] = z / l
      }
    }
    ;[nrm, next] = [next, nrm]
  }
  return nrm
}

interface RoomInput {
  wallTri: Uint8Array
  inZone: Uint8Array
  hops: Uint16Array
  rho: Float64Array
  zOf: Float64Array
  place: (v: number) => void
  model: Model
}

/**
 * How far out from the wall, and in from it, the next wall stands: the
 * faces of the band that run along the axis, each as near as it comes to
 * the axis — the foot of the axis on it, where that falls inside it, as a
 * CAD export's side face has vertices only at its corners. Not a face
 * nearer the wall than `near`, its own rim; not, on a scan, a face of
 * hardly any height along the axis — a needle the scatter stood on edge —
 * nor, next to the wall, one not square to the axis: the rim's rounding.
 */
function roomOf(m: Mesh, f: RoomInput, near: number, link: number): { roomOut: number; roomIn: number } {
  const { p, idx } = m
  const { wallTri, inZone, hops, rho, zOf, place, model } = f
  const [ax, ay, az] = model.a
  const [cx, cy, cz] = model.c
  const r = model.r
  const sinObstacle = Math.sin(OBSTACLE_DEG * DEG)
  const tall = m.cad ? 10 * m.floor : Math.max(4 * m.noise, 0.5 * link)
  let roomOut = Infinity
  let roomIn = r
  for (let t = 0; t < m.T; t++) {
    if (wallTri[t]) continue
    const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2]
    if (!inZone[a] && !inZone[b] && !inZone[c]) continue
    let along = m.tn[t * 3] * ax + m.tn[t * 3 + 1] * ay + m.tn[t * 3 + 2] * az
    if (Math.abs(along) >= sinObstacle) continue
    if (!m.cad) {
      along = m.sn[t * 3] * ax + m.sn[t * 3 + 1] * ay + m.sn[t * 3 + 2] * az
      if (Math.abs(along) >= sinObstacle) continue
    }
    for (const v of [a, b, c]) if (!inZone[v]) place(v)
    const zl = Math.min(zOf[a], zOf[b], zOf[c]), zh = Math.max(zOf[a], zOf[b], zOf[c])
    if (zh - zl < tall) continue
    const square = Math.abs(along) < SQUARE_SIN
    const close = Math.min(inZone[a] ? hops[a] : 65535, inZone[b] ? hops[b] : 65535, inZone[c] ? hops[c] : 65535) < OBSTACLE_HOPS
    if (!m.cad && close && !square) continue
    let lo = Math.min(rho[a], rho[b], rho[c])
    const hi = Math.max(rho[a], rho[b], rho[c])
    // The foot of the axis on the face, at the face's middle height.
    const nx = m.tn[t * 3], ny = m.tn[t * 3 + 1], nz = m.tn[t * 3 + 2]
    const zm = (zl + zh) / 2
    const qx = cx + zm * ax, qy = cy + zm * ay, qz = cz + zm * az
    const d = (p[a * 3] - qx) * nx + (p[a * 3 + 1] - qy) * ny + (p[a * 3 + 2] - qz) * nz
    const fx = qx + d * nx, fy = qy + d * ny, fz = qz + d * nz
    if (insideTriangle(p, a, b, c, fx, fy, fz, nx, ny, nz)) {
      const wx = fx - cx, wy = fy - cy, wz = fz - cz
      const z = wx * ax + wy * ay + wz * az
      lo = Math.min(lo, Math.sqrt(Math.max(0, wx * wx + wy * wy + wz * wz - z * z)))
    }
    if (lo - r > near) roomOut = Math.min(roomOut, lo - r)
    else if (r - hi > near) roomIn = Math.min(roomIn, r - hi)
  }
  return { roomOut, roomIn }
}

/** Whether a point in the triangle's plane lies inside it. */
function insideTriangle(p: Float32Array, a: number, b: number, c: number, x: number, y: number, z: number, nx: number, ny: number, nz: number): boolean {
  const side = (i: number, j: number) => {
    const ux = p[j * 3] - p[i * 3], uy = p[j * 3 + 1] - p[i * 3 + 1], uz = p[j * 3 + 2] - p[i * 3 + 2]
    const vx = x - p[i * 3], vy = y - p[i * 3 + 1], vz = z - p[i * 3 + 2]
    return (uy * vz - uz * vy) * nx + (uz * vx - ux * vz) * ny + (ux * vy - uy * vx) * nz
  }
  return side(a, b) >= 0 && side(b, c) >= 0 && side(c, a) >= 0
}

/** The mesh moved to radius `to` — its triangles too, where a flat face had
 *  to be laid again — or null where it cannot be: no band wide enough to
 *  take the move without folding, a face that cannot be laid again over its
 *  moved rim, or surface cut through. */
function moveTo(f: Field, to: number, before: Float32Array): { positions: Float32Array; indices: Uint32Array; followed: number; reach: number } | null {
  const { m, model, zone, rho, ex, ey, ez, slide, wallVerts } = f
  const r = model.r
  const delta = to - r
  const [ax, ay, az] = model.a
  // The band out from the wall and in from it, each as wide as it may be
  // short of the next wall; pushed, at least BAND_LEAST times the move.
  const out = Math.min(bandWanted(model, delta), ROOM_SHARE * f.roomOut)
  const inward = Math.min(r, ROOM_SHARE * f.roomIn)
  if (to <= 0) return null
  if (delta > 0 && out < BAND_LEAST * delta) return null
  if (delta < 0 && inward < BAND_LEAST * -delta) return null
  const positions = before.slice(0, m.n * 3)
  const moved = new Uint8Array(m.n)
  let followed = 0
  for (const v of zone) {
    let s: number
    if (wallVerts[v]) s = 1
    else {
      const g = rho[v] - r
      s = rho[v] <= 1e-12 ? 0 : g >= 0 ? fade(g / out) : fade(-g / inward)
    }
    if (s <= 0) continue
    const d = s * delta
    const k = wallVerts[v] ? 0 : slide[v] * d
    positions[v * 3] += d * ex[v] + k * ax
    positions[v * 3 + 1] += d * ey[v] + k * ay
    positions[v * 3 + 2] += d * ez[v] + k * az
    moved[v] = 1
    if (!wallVerts[v]) followed++
  }
  const indices = layFlats(m, f.surface, positions, moved, f.wallTri)
  if (!indices) return null
  if (turnedOver(m, f.surface, positions, indices, moved)) return null
  if (newCrossings(before, positions, m.idx, moved, indices) > 0) return null
  return { positions, indices, followed, reach: out }
}

/** The normal of triangle t as `positions` and `indices` have it, scaled by
 *  twice its area. */
function normalOf(positions: Float32Array, indices: Uint32Array, t: number): [number, number, number] {
  const a = indices[t * 3] * 3, b = indices[t * 3 + 1] * 3, c = indices[t * 3 + 2] * 3
  const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2]
  const vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2]
  return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
}

/** Whether a triangle the move touched turned over, or shrank to nothing —
 *  against the way its own face faced before. */
function turnedOver(m: Mesh, surface: Float64Array | null, positions: Float32Array, indices: Uint32Array, moved: Uint8Array): boolean {
  for (let t = 0; t < indices.length / 3; t++) {
    const a = indices[t * 3], b = indices[t * 3 + 1], c = indices[t * 3 + 2]
    if (!moved[a] && !moved[b] && !moved[c]) continue
    // Where the move laid a face again, the face's slot holds another
    // triangle of it — of the same plane, facing the same way.
    if (!(m.ta[t] > m.floor * m.floor)) continue
    if (flipped(m, surface, positions, indices, t)) return true
  }
  return false
}

/**
 * Whether triangle t, as `positions` and `indices` have it, turned over or
 * shrank to nothing. A CAD export's against its own face; a scan's against
 * its own and the surface round it both — a needle of a scan stands on edge
 * in the scatter, and turns its own way, and across the surface's, at the
 * least touch without folding anything.
 */
function flipped(m: Mesh, surface: Float64Array | null, positions: Float32Array, indices: Uint32Array, t: number): boolean {
  const [nx, ny, nz] = normalOf(positions, indices, t)
  const l = Math.sqrt(nx * nx + ny * ny + nz * nz)
  if (!(l > m.floor * m.floor)) return true
  const i = t * 3
  if (!surface) return (nx * m.tn[i] + ny * m.tn[i + 1] + nz * m.tn[i + 2]) / l <= 0.05
  let sx = 0, sy = 0, sz = 0
  for (let k = 0; k < 3; k++) {
    const v = m.idx[i + k] * 3
    sx += surface[v]
    sy += surface[v + 1]
    sz += surface[v + 2]
  }
  // Turned past square to the way it faced, and to the way the surface
  // round it faces — one the scatter folded already, by itself alone.
  const own = nx * m.tn[i] + ny * m.tn[i + 1] + nz * m.tn[i + 2] <= 0
  const fair = m.tn[i] * sx + m.tn[i + 1] * sy + m.tn[i + 2] * sz > 0
  return own && (!fair || nx * sx + ny * sy + nz * sz <= 0)
}

/**
 * The triangles with every flat face the move turned a triangle of over laid
 * again over its moved rim — what a CAD export needs: its faces are long
 * slivers from one rim to another, nothing between, and the rim moving turns
 * them over however little it moves. A face is the triangles round the one
 * turned over that lie in its plane; it is laid again between its own
 * boundary loops (core/planar), no vertex added. Null where a face cannot
 * be: a vertex inside it, loops that cross once moved, or no face at all —
 * a scan's triangle turned over has none, and its band was too narrow.
 */
function layFlats(m: Mesh, surface: Float64Array | null, positions: Float32Array, moved: Uint8Array, wallTri: Uint8Array): Uint32Array | null {
  const { idx, tn, across } = m
  let out: Uint32Array | null = null
  const done = new Uint8Array(m.T)
  for (let t = 0; t < m.T; t++) {
    if (done[t] || wallTri[t]) continue
    const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2]
    if (!moved[a] && !moved[b] && !moved[c]) continue
    if (!(m.ta[t] > m.floor * m.floor)) continue
    if (!flipped(m, surface, positions, idx, t)) continue
    // The face it is part of, as it was.
    const face = [t]
    done[t] = 1
    const n0: Vec3 = [tn[t * 3], tn[t * 3 + 1], tn[t * 3 + 2]]
    const p0 = a * 3
    const flat = m.floor * 20
    for (let q = 0; q < face.length; q++) {
      const s0 = face[q]
      for (let k = 0; k < 3; k++) {
        const s = across[s0 * 3 + k]
        if (s < 0) continue
        const u = (s / 3) | 0
        if (done[u] || wallTri[u]) continue
        if (tn[u * 3] * n0[0] + tn[u * 3 + 1] * n0[1] + tn[u * 3 + 2] * n0[2] < 1 - 1e-6) continue
        let inPlane = true
        for (let i = 0; i < 3; i++) {
          const w = idx[u * 3 + i] * 3
          // As it was: the face is a face of the mesh before the move.
          const d = (m.p[w] - m.p[p0]) * n0[0] + (m.p[w + 1] - m.p[p0 + 1]) * n0[1] + (m.p[w + 2] - m.p[p0 + 2]) * n0[2]
          if (Math.abs(d) > flat) inPlane = false
        }
        if (!inPlane) continue
        done[u] = 1
        face.push(u)
      }
    }
    if (face.length < 2) return null
    const laid = layFace(m, positions, face, n0)
    if (!laid) return null
    out ??= idx.slice()
    for (let i = 0; i < face.length; i++) out.set(laid.subarray(i * 3, i * 3 + 3), face[i] * 3)
  }
  return out ?? m.idx
}

/** One flat face laid again between its boundary loops, as many triangles
 *  as it had, each facing the way the face does — or null. */
function layFace(m: Mesh, positions: Float32Array, face: number[], normal: Vec3): Uint32Array | null {
  const { idx, across } = m
  const inFace = new Set(face)
  // Its boundary, edge by edge, from each edge's start: the edges whose
  // triangle across is not of the face.
  const next = new Map<number, number>()
  for (const t of face) {
    for (let k = 0; k < 3; k++) {
      const s = across[t * 3 + k]
      if (s >= 0 && inFace.has((s / 3) | 0)) continue
      const from = idx[t * 3 + k]
      const to = idx[t * 3 + ((k + 1) % 3)]
      // A face that touches itself at a corner: not one this lays again.
      if (next.has(from)) return null
      next.set(from, to)
    }
  }
  // No vertex inside it: laid again between its loops, it would be lost.
  for (const t of face) for (let k = 0; k < 3; k++) if (!next.has(idx[t * 3 + k])) return null
  const loops: number[][] = []
  const walked = new Set<number>()
  for (const start of next.keys()) {
    if (walked.has(start)) continue
    const loop: number[] = []
    let v = start
    while (!walked.has(v)) {
      walked.add(v)
      loop.push(v)
      const w = next.get(v)
      if (w === undefined) return null
      v = w
    }
    if (v !== start) return null
    // Each the way the edges round it run outside the face, as
    // fillPlanarLoops takes a rim.
    loops.push(loop.reverse())
  }
  const [u, v] = orthoBasis(normal)
  if (loopsCross(positions, loops, u, v)) return null
  const fill = fillPlanarLoops(positions, loops, u, v)
  if (fill.triangles.length !== face.length * 3) return null
  const laid = Uint32Array.from(fill.triangles)
  for (let i = 0; i < face.length; i++) {
    const [nx, ny, nz] = normalOf(positions, laid, i)
    if (nx * normal[0] + ny * normal[1] + nz * normal[2] <= 0) return null
  }
  return laid
}

/** Whether the loops, seen square to the plane, cross themselves or each
 *  other. */
function loopsCross(positions: Float32Array, loops: number[][], u: Vec3, v: Vec3): boolean {
  const segs: [number, number, number, number, number, number][] = []
  for (const loop of loops) {
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i] * 3
      const b = loop[(i + 1) % loop.length] * 3
      segs.push([
        positions[a] * u[0] + positions[a + 1] * u[1] + positions[a + 2] * u[2],
        positions[a] * v[0] + positions[a + 1] * v[1] + positions[a + 2] * v[2],
        positions[b] * u[0] + positions[b + 1] * u[1] + positions[b + 2] * u[2],
        positions[b] * v[0] + positions[b + 1] * v[1] + positions[b + 2] * v[2],
        loop[i],
        loop[(i + 1) % loop.length],
      ])
    }
  }
  const orient = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
  for (let i = 0; i < segs.length; i++) {
    const [ax, ay, bx, by, a0, a1] = segs[i]
    for (let j = i + 1; j < segs.length; j++) {
      const [cx, cy, dx, dy, c0, c1] = segs[j]
      if (a0 === c0 || a0 === c1 || a1 === c0 || a1 === c1) continue
      const o1 = orient(ax, ay, bx, by, cx, cy), o2 = orient(ax, ay, bx, by, dx, dy)
      const o3 = orient(cx, cy, dx, dy, ax, ay), o4 = orient(cx, cy, dx, dy, bx, by)
      if (o1 * o2 <= 0 && o3 * o4 <= 0 && (o1 !== 0 || o2 !== 0)) return true
    }
  }
  return false
}

function bandWanted(model: Model, delta: number): number {
  return Math.max(4 * Math.abs(delta), model.r)
}

/** The wall a pick names on this mesh: found afresh, so an agent's pick and
 *  a click on the survey come to the same. */
function wallOf(m: Mesh, pick: BorePick, found?: BoresFound): { region: number[]; model: Model; bore: Bore } {
  const f = found ?? findOn(m)
  const k = pickBore(f.bores, pick)
  if (k < 0) throw new MessageError(msg('mesh.bore.error.none'))
  const region = Array.from(f.walls.subarray(f.offsets[k], f.offsets[k + 1]))
  const b = f.bores[k]
  const stamps = new Stamps(m.n)
  const fitted = fitRegion(m, region, b.axis, stamps)
  const model: Model = {
    c: b.center,
    a: b.axis,
    r: b.radius,
    sign: b.kind === 'hole' ? -1 : 1,
    sigma: b.sigma,
    tol: fitted?.tol ?? tolOf(m, b.radius),
  }
  return { region, model, bore: b }
}

/**
 * The mesh with the bore `pick` names made `diameter` across — see the top of
 * the file. `found` is the survey of this very mesh, when there is one at
 * hand; without it the mesh is searched again. Throws, saying what does fit
 * in `units`, when the size does not.
 */
export function resizeBore(
  positions: Float32Array,
  indices: Uint32Array,
  vertexCount: number,
  pick: BorePick,
  diameter: number,
  found?: BoresFound,
  units: DisplayUnits = 'mm',
): EditedMesh & { report: BoreReport } {
  if (!(diameter > 0) || !Number.isFinite(diameter)) throw new MessageError(msg('mesh.bore.error.size'))
  const m = readMesh(positions, indices, vertexCount)
  const { region, model, bore } = wallOf(m, pick, found)
  const to = diameter / 2
  const delta = to - model.r
  if (Math.abs(delta) <= Math.max(m.floor, 1e-6 * model.r)) throw new MessageError(msg('mesh.bore.error.same'))
  const field = fieldOf(m, region, model, bandWanted(model, delta))
  const before = positions.subarray(0, vertexCount * 3)
  const made = moveTo(field, to, before)
  if (!made) throw new MessageError(refusal(field, bore, to, before, units))
  return {
    positions: made.positions,
    indices: made.indices === indices ? indices.slice() : made.indices,
    vertexMap: Int32Array.from({ length: vertexCount }, (_, i) => i),
    report: {
      kind: bore.kind,
      from: 2 * model.r,
      to: diameter,
      wall: field.zone.length - made.followed,
      followed: made.followed,
      reach: made.reach,
    },
  }
}

/** Why a size does not fit, and the nearest that does: halved towards the
 *  size the bore has until it fits, then closed in on. */
function refusal(f: Field, bore: Bore, to: number, before: Float32Array, units: DisplayUnits): Message {
  const r = f.model.r
  let ok = 0
  let bad = 1
  // A sliver of the move fits, or nothing does.
  const tiny = 1 / 64
  if (!moveTo(f, r + (to - r) * tiny, before)) return msg(bore.kind === 'hole' ? 'mesh.bore.error.stuck.hole' : 'mesh.bore.error.stuck.boss')
  ok = tiny
  for (let i = 0; i < 9; i++) {
    const mid = (ok + bad) / 2
    if (moveTo(f, r + (to - r) * mid, before)) ok = mid
    else bad = mid
  }
  const fits = 2 * (r + (to - r) * ok)
  const values = { diameter: fmtLen(fits, units, 2) }
  if (to > r) return msg(bore.kind === 'hole' ? 'mesh.bore.error.largest.hole' : 'mesh.bore.error.largest.boss', values)
  return msg(bore.kind === 'hole' ? 'mesh.bore.error.smallest.hole' : 'mesh.bore.error.smallest.boss', values)
}
