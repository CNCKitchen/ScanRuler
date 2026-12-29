// SPDX-License-Identifier: AGPL-3.0-only
// The surface patch a triangle lies on, found from that triangle alone: what
// the marking tools' Smart gesture lights under the cursor and takes at a
// click. Where faceGrow.ts asks only how far the surface has turned, this
// asks what the surface is: a plane, a cylinder, a cone, a sphere or a torus
// is fitted round the triangle and grown over every triangle that lies on
// it, so a fillet ends where the flat it runs into begins, though nothing
// turns there. Where none of the five holds, the patch is freeform: the
// smooth surface round the triangle, up to its edges and the flats beside it.
//
// How close a vertex must lie is read off the mesh. An export from CAD has
// its vertices on its surfaces to the last digit of the file, and is held to
// that first; a scan is held to its noise. Where nothing holds that closely,
// the mesh is asked once more within what its own facets stand off a curved
// surface (their sag): no mesh says more of its surface than that.

import { fitConeClipped, coneAxisFromNormals, coneResidual, fitConeOnAxis } from '../fit/cone'
import { axisFromNormals, cylinderResidual, fitCylinderOnAxis, refineCylinderGeometric } from '../fit/cylinder'
import { solveLinear } from '../fit/linalg'
import { fitPlaneTLS, planeResidual } from '../fit/plane'
import { fitSphereClipped } from '../fit/sphere'
import { refineTorusGeometric, torusFromShift, torusResidual } from '../fit/torus'
import type { Cone, Cylinder, Plane, Sphere, Torus, Vec3 } from '../types'
import { computeVertexNormals } from './normals'
import { triangleAdjacency, triangleNormals } from './triangleAdjacency'

export type SmartKind = 'plane' | 'cylinder' | 'cone' | 'sphere' | 'torus' | 'freeform'

type Model =
  | { kind: 'plane'; m: Plane }
  | { kind: 'cylinder'; m: Cylinder }
  | { kind: 'cone'; m: Cone }
  | { kind: 'sphere'; m: Sphere }
  | { kind: 'torus'; m: Torus }

export interface SmartPatch {
  /** The patch's triangles, ascending; the one asked about is among them. */
  triangles: Uint32Array
  kind: SmartKind
  /** How far the worst of its vertices lies off the surface; null for a
   *  freeform patch, which has none. */
  off: number | null
}

/** How close a vertex must lie to its surface, and where a face must end. */
export interface SmartBars {
  /** Every vertex, as a rule. */
  tol: number
  /** One on a sharp or open edge, which a file keeps more loosely. */
  loose: number
  /** Facets of one curved face meet at less than this, radians. */
  smooth: number
}

/** A mesh made ready to be asked, once: see smartMesh. */
export interface SmartMesh {
  positions: Float32Array
  indices: ArrayLike<number>
  across: Int32Array
  normals: Float64Array
  areas: Float64Array
  vertexNormals: Float32Array
  onEdge: Uint8Array
  bars: SmartBars
  /** The mesh is a scan, its vertices off their surfaces by its noise. */
  noisy: boolean
  /** The flat pieces it falls in, on a mesh that is no scan (flatsOf). */
  flats: Flats
  /** Marks for the walks over it, one number a triangle or vertex and a
   *  count that says which walk they are of: nothing is cleared between. */
  mark: Int32Array
  vertexMark: Int32Array
  walk: number
  /** Triangles walked over since it was made: what a patch cost, counted and
   *  not timed, so that the same triangle has the same patch every time. */
  work: number
  /** The same with the fits: points times the rounds they were gone over. */
  spent: number
}

/** Triangles that run on into each other in one plane. */
interface Flats {
  /** Each triangle's piece, and each piece's triangles: `tris` from
   *  `start[p]` to `start[p + 1]`. */
  of: Int32Array
  start: Uint32Array
  tris: Uint32Array
  /** Whether a piece is a plane for sure and not one facet of something
   *  round: 0 not asked yet, 1 it is, 2 it may be either. */
  sure: Uint8Array
}

/** The angle past which two facets are two faces, where nobody says: a hole
 *  in nine steps is still round, a chamfer of 45° is an edge. */
const SMOOTH = (42 * Math.PI) / 180

/**
 * The mesh made ready: `indices` welded, each vertex once (weld.ts), and
 * `across` its triangleAdjacency where the caller has it already.
 */
export function smartMesh(positions: Float32Array, indices: ArrayLike<number>, across?: Int32Array, bars?: SmartBars): SmartMesh {
  const over = across ?? triangleAdjacency(positions, indices).across
  const T = Math.floor(indices.length / 3)
  const normals = triangleNormals(positions, indices)
  const areas = new Float64Array(T)
  for (let t = 0; t < T; t++) {
    const a = 3 * indices[3 * t], b = 3 * indices[3 * t + 1], c = 3 * indices[3 * t + 2]
    const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2]
    const vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2]
    areas[t] = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2
  }
  const V = positions.length / 3
  const mesh: SmartMesh = {
    positions,
    indices,
    across: over,
    normals,
    areas,
    vertexNormals: computeVertexNormals(positions, Uint32Array.from(indices)),
    onEdge: new Uint8Array(V),
    bars: bars ?? { tol: 0, loose: 0, smooth: SMOOTH },
    noisy: false,
    flats: { of: new Int32Array(0), start: new Uint32Array(1), tris: new Uint32Array(0), sure: new Uint8Array(0) },
    mark: new Int32Array(T),
    vertexMark: new Int32Array(V),
    walk: 0,
    work: 0,
    spent: 0,
  }
  if (!bars) {
    const noise = noiseOf(mesh)
    const exact = exactBar(positions)
    mesh.noisy = noise > exact
    mesh.bars.tol = mesh.noisy ? 3.5 * noise : exact
    mesh.bars.loose = mesh.noisy ? 5 * noise : 20 * exact
  }
  const cos = Math.cos(mesh.bars.smooth)
  for (let s = 0; s < over.length; s++) {
    const o = over[s]
    if (o >= 0 && turn(mesh, Math.floor(s / 3), Math.floor(o / 3)) > cos) continue
    const t = Math.floor(s / 3)
    mesh.onEdge[indices[s]] = 1
    mesh.onEdge[indices[3 * t + ((s - 3 * t + 1) % 3)]] = 1
  }
  mesh.flats = flatsOf(mesh)
  return mesh
}

/** Two triangles that turn by less than this lie in one plane (0.03°): what
 *  single precision leaves of it on small ones, and under the step any
 *  round is meshed in. */
const FLAT = Math.cos((0.03 * Math.PI) / 180)

function flatsOf(mesh: SmartMesh): Flats {
  const { across } = mesh
  const T = mesh.areas.length
  const of = new Int32Array(T).fill(-1)
  const tris = new Uint32Array(T)
  const start: number[] = []
  let n = 0
  for (let seed = 0; seed < T; seed++) {
    if (of[seed] >= 0) continue
    const p = start.length
    start.push(n)
    of[seed] = p
    tris[n++] = seed
    if (mesh.noisy) continue
    for (let h = start[p]; h < n; h++) {
      const t = tris[h]
      for (let k = 0; k < 3; k++) {
        const o = across[3 * t + k]
        if (o < 0) continue
        const u = Math.floor(o / 3)
        // Against the first as well, so that no run of small turns adds up.
        if (of[u] >= 0 || turn(mesh, t, u) < FLAT || turn(mesh, seed, u) < FLAT) continue
        of[u] = p
        tris[n++] = u
      }
    }
  }
  start.push(n)
  return { of, start: Uint32Array.from(start), tris, sure: new Uint8Array(start.length) }
}

const pieceOf = (mesh: SmartMesh, p: number): Uint32Array => mesh.flats.tris.subarray(mesh.flats.start[p], mesh.flats.start[p + 1])

/**
 * Whether a flat piece is a plane for sure. A facet of a round has three
 * corners or four, however many triangles it is cut in: one with more, or
 * with a hole in it, is a face of its own.
 */
function surelyFlat(mesh: SmartMesh, p: number): boolean {
  const { sure, of } = mesh.flats
  if (sure[p]) return sure[p] === 1
  const { across, indices: I, positions: P } = mesh
  const tris = pieceOf(mesh, p)
  const next = new Map<number, number>()
  let split = false
  for (const t of tris) {
    for (let k = 0; k < 3; k++) {
      const o = across[3 * t + k]
      if (o >= 0 && of[Math.floor(o / 3)] === p) continue
      const a = I[3 * t + k]
      if (next.has(a)) split = true
      next.set(a, I[3 * t + ((k + 1) % 3)])
    }
  }
  let corners = 0
  if (!split && next.size > 4) {
    const first = next.keys().next().value as number
    let a = first
    let b = next.get(a)!
    let walked = 0
    while (walked < next.size) {
      const c = next.get(b)
      if (c === undefined) break
      const ux = P[3 * b] - P[3 * a], uy = P[3 * b + 1] - P[3 * a + 1], uz = P[3 * b + 2] - P[3 * a + 2]
      const vx = P[3 * c] - P[3 * b], vy = P[3 * c + 1] - P[3 * b + 1], vz = P[3 * c + 2] - P[3 * b + 2]
      const d = (ux * vx + uy * vy + uz * vz) / (Math.hypot(ux, uy, uz) * Math.hypot(vx, vy, vz) || 1)
      if (d < CORNER) corners++
      a = b
      b = c
      walked++
      if (a === first) break
    }
    // The rim closed before all of it was walked: there is another.
    if (walked < next.size) split = true
  }
  const flat = tris.length > 2 && (split || corners > 4)
  sure[p] = flat ? 1 : 2
  return flat
}

/** Whether most of the triangles are of pieces that are planes for sure. */
export function isFlat(mesh: SmartMesh, tris: ArrayLike<number>): boolean {
  let all = 0, sure = 0
  for (let i = 0; i < tris.length; i++) {
    all += mesh.areas[tris[i]]
    if (surelyFlat(mesh, mesh.flats.of[tris[i]])) sure += mesh.areas[tris[i]]
  }
  return sure > all / 2
}

/** A piece's rim turns a corner where it turns more than this (2°). */
const CORNER = Math.cos((2 * Math.PI) / 180)

/** The pieces a flat piece runs smoothly into, with the length of the rim it
 *  shares with each, the longest first; and the length of its whole rim. */
function besidePiece(mesh: SmartMesh, p: number): { beside: [number, number][]; rim: number } {
  const { across, indices: I, positions: P, flats, bars } = mesh
  const cos = Math.cos(bars.smooth)
  const shared = new Map<number, number>()
  let rim = 0
  for (const t of pieceOf(mesh, p)) {
    for (let k = 0; k < 3; k++) {
      const o = across[3 * t + k]
      const u = Math.floor(o / 3)
      if (o >= 0 && flats.of[u] === p) continue
      const a = 3 * I[3 * t + k], b = 3 * I[3 * t + ((k + 1) % 3)]
      const len = Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2])
      rim += len
      if (o < 0 || turn(mesh, t, u) < cos) continue
      shared.set(flats.of[u], (shared.get(flats.of[u]) ?? 0) + len)
    }
  }
  return { beside: [...shared].sort((x, y) => y[1] - x[1]), rim }
}

const pieceArea = (mesh: SmartMesh, p: number): number => pieceOf(mesh, p).reduce((a, t) => a + mesh.areas[t], 0)

/** The strips either side of the seed's piece, each next one across the
 *  longest edge: how a cylinder or a cone is meshed. The seed's own is at
 *  `own`, up to three each way. */
function stripsRound(mesh: SmartMesh, seed: number): { strips: number[]; own: number } {
  const p = mesh.flats.of[seed]
  const seen = new Set([p])
  const ends = besidePiece(mesh, p).beside.filter(([q]) => !surelyFlat(mesh, q)).slice(0, 2)
  for (const [q] of ends) seen.add(q)
  const ways = ends.map(([end]) => {
    const way = [end]
    while (way.length < 3) {
      const on = besidePiece(mesh, way[way.length - 1]).beside.find(([q]) => !seen.has(q) && !surelyFlat(mesh, q))
      if (!on) break
      way.push(on[0])
      seen.add(on[0])
    }
    return way
  })
  const before = (ways[1] ?? []).reverse()
  return { strips: [...before, p, ...(ways[0] ?? [])], own: before.length }
}

/** The cosine of the angle two triangles face apart; 1 where either has no
 *  area to say. */
function turn(mesh: SmartMesh, t: number, u: number): number {
  const N = mesh.normals
  const d = N[3 * t] * N[3 * u] + N[3 * t + 1] * N[3 * u + 1] + N[3 * t + 2] * N[3 * u + 2]
  return mesh.areas[t] > 0 && mesh.areas[u] > 0 ? d : 1
}

/** How far a CAD export's vertex may lie off its surface: what single
 *  precision rounds the coordinates by, with a floor in the part's size. */
function exactBar(positions: Float32Array): number {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
  let reach = 0
  for (let i = 0; i < positions.length; i++) {
    const x = positions[i], k = i % 3
    if (x < lo[k]) lo[k] = x
    if (x > hi[k]) hi[k] = x
    reach = Math.max(reach, Math.abs(x))
  }
  const diagonal = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1
  return Math.max(32 * 2 ** -24 * reach, 3e-6 * diagonal)
}

/** Edges between two coplanar triangles from this share of all on: a mesh
 *  out of CAD, or cut flat by a program. A scan has next to none. */
const FLAT_SHARE = 0.02
const NOISE_SAMPLE = 300
/** The share of the noise over a wide reach that is left over a near one,
 *  at least; a smooth surface leaves under a half (scans measured: 0.67). */
const NOISE_NEARER = 0.5

/**
 * A scan's noise: how far a vertex stands off the smooth surface through
 * those round it, by the median over the mesh. 0 for a mesh out of CAD.
 */
function noiseOf(mesh: SmartMesh): number {
  const { across, positions } = mesh
  const T = mesh.areas.length
  const step = Math.max(1, Math.floor(across.length / 60000))
  const flatCos = Math.cos((0.02 * Math.PI) / 180)
  let flat = 0, all = 0
  for (let s = 0; s < across.length; s += step) {
    if (across[s] < 0) continue
    const t = Math.floor(s / 3), u = Math.floor(across[s] / 3)
    if (!(mesh.areas[t] > 0) || !(mesh.areas[u] > 0)) continue
    all++
    if (turn(mesh, t, u) > flatCos) flat++
  }
  if (all === 0 || flat / all > FLAT_SHARE) return 0
  const found: number[] = []
  const nearer: number[] = []
  const tries = Math.min(NOISE_SAMPLE, T)
  for (let i = 0; i < tries; i++) {
    const seed = Math.floor(((i + 0.5) * T) / tries)
    const tris = ringsFrom(mesh, seed, 40, Math.cos((30 * Math.PI) / 180))
    if (tris.length < 24) continue
    const sigma = offQuadric(positions, verticesOf(mesh, tris), mesh.normals, 3 * seed)
    const near = offQuadric(positions, verticesOf(mesh, tris.slice(0, 22)), mesh.normals, 3 * seed)
    if (sigma === null || near === null) continue
    found.push(sigma)
    nearer.push(near)
  }
  if (found.length < tries / 4) return 0
  found.sort((a, b) => a - b)
  nearer.sort((a, b) => a - b)
  const sigma = found[found.length >> 1]
  // Noise is as large looked at closer; what a smooth surface, meshed
  // coarsely, stands off a quadric by falls with the cube of the reach.
  return nearer[nearer.length >> 1] < NOISE_NEARER * sigma ? 0 : sigma
}

/** How far points stand off the quadric height field fitted to them over
 *  the plane square to a direction: their standard deviation. */
function offQuadric(P: Float32Array, vs: Uint32Array, N: Float64Array, at: number): number | null {
  const n = vs.length
  if (n < 12) return null
  const nx = N[at], ny = N[at + 1], nz = N[at + 2]
  const ux0 = Math.abs(nx) < 0.9 ? 1 : 0, uy0 = ux0 ? 0 : 1
  let ux = uy0 * nz, uy = -ux0 * nz, uz = ux0 * ny - uy0 * nx
  const ul = Math.hypot(ux, uy, uz) || 1
  ux /= ul
  uy /= ul
  uz /= ul
  const wx = ny * uz - nz * uy, wy = nz * ux - nx * uz, wz = nx * uy - ny * ux
  const o = 3 * vs[0]
  let scale = 0
  for (let i = 0; i < n; i++) scale = Math.max(scale, Math.hypot(P[3 * vs[i]] - P[o], P[3 * vs[i] + 1] - P[o + 1], P[3 * vs[i] + 2] - P[o + 2]))
  if (!(scale > 0)) return null
  // Six columns made square to each other one by one (Gram–Schmidt), the
  // heights with them: what is left of the heights is what is off.
  const cols: Float64Array[] = []
  for (let c = 0; c < 7; c++) cols.push(new Float64Array(n))
  for (let i = 0; i < n; i++) {
    const x = (P[3 * vs[i]] - P[o]) / scale, y = (P[3 * vs[i] + 1] - P[o + 1]) / scale, z = (P[3 * vs[i] + 2] - P[o + 2]) / scale
    const a = x * ux + y * uy + z * uz, b = x * wx + y * wy + z * wz
    cols[0][i] = 1
    cols[1][i] = a
    cols[2][i] = b
    cols[3][i] = a * a
    cols[4][i] = a * b
    cols[5][i] = b * b
    cols[6][i] = x * nx + y * ny + z * nz
  }
  for (let c = 0; c < 6; c++) {
    let len = 0
    for (let i = 0; i < n; i++) len += cols[c][i] ** 2
    if (!(len > 1e-12)) continue
    for (let d = c + 1; d < 7; d++) {
      let dot = 0
      for (let i = 0; i < n; i++) dot += cols[c][i] * cols[d][i]
      for (let i = 0; i < n; i++) cols[d][i] -= (dot / len) * cols[c][i]
    }
  }
  let sq = 0
  for (let i = 0; i < n; i++) sq += cols[6][i] ** 2
  return scale * Math.sqrt(sq / (n - 6))
}

/** The triangles round one, ring by ring over edges that turn less than the
 *  angle whose cosine is given, until there are `most`. */
function ringsFrom(mesh: SmartMesh, seed: number, most: number, cos: number, skip?: (t: number) => boolean): number[] {
  const { across, mark } = mesh
  const w = ++mesh.walk
  const out = [seed]
  mark[seed] = w
  for (let h = 0; h < out.length && out.length < most; h++) {
    const t = out[h]
    for (let k = 0; k < 3; k++) {
      const o = across[3 * t + k]
      if (o < 0) continue
      const u = Math.floor(o / 3)
      if (mark[u] === w || turn(mesh, t, u) < cos || skip?.(u)) continue
      mark[u] = w
      out.push(u)
    }
  }
  mesh.work += out.length
  mesh.spent += out.length
  return out
}

function verticesOf(mesh: SmartMesh, tris: ArrayLike<number>): Uint32Array {
  const { indices, vertexMark } = mesh
  const w = ++mesh.walk
  const out: number[] = []
  for (let i = 0; i < tris.length; i++) {
    for (let k = 0; k < 3; k++) {
      const v = indices[3 * tris[i] + k]
      if (vertexMark[v] === w) continue
      vertexMark[v] = w
      out.push(v)
    }
  }
  return Uint32Array.from(out)
}

function residual(f: Model, x: number, y: number, z: number): number {
  switch (f.kind) {
    case 'plane':
      return planeResidual(f.m, x, y, z)
    case 'cylinder':
      return cylinderResidual(f.m, x, y, z)
    case 'cone':
      return coneResidual(f.m, x, y, z)
    case 'sphere':
      return Math.hypot(x - f.m.cx, y - f.m.cy, z - f.m.cz) - f.m.r
    case 'torus':
      return torusResidual(f.m, x, y, z)
  }
}

const facing = new Float64Array(3)
/** The surface's normal near a point, into `facing`, the same way out all
 *  over it. */
function normalOf(f: Model, x: number, y: number, z: number): void {
  let nx = 0, ny = 0, nz = 0
  if (f.kind === 'plane') {
    nx = f.m.nx
    ny = f.m.ny
    nz = f.m.nz
  } else if (f.kind === 'sphere') {
    nx = x - f.m.cx
    ny = y - f.m.cy
    nz = z - f.m.cz
  } else {
    const m = f.m
    const ox = f.kind === 'torus' ? f.m.cx : f.m.px, oy = f.kind === 'torus' ? f.m.cy : f.m.py, oz = f.kind === 'torus' ? f.m.cz : f.m.pz
    const qx = x - ox, qy = y - oy, qz = z - oz
    const h = qx * m.ax + qy * m.ay + qz * m.az
    nx = qx - h * m.ax
    ny = qy - h * m.ay
    nz = qz - h * m.az
    const rho = Math.hypot(nx, ny, nz) || 1
    if (f.kind === 'cone') {
      const c = Math.cos(f.m.phi) / rho, s = Math.sin(f.m.phi)
      nx = c * nx - s * m.ax
      ny = c * ny - s * m.ay
      nz = c * nz - s * m.az
    } else if (f.kind === 'torus') {
      const k = f.m.R / rho
      nx = qx - k * nx
      ny = qy - k * ny
      nz = qz - k * nz
    }
  }
  const l = Math.hypot(nx, ny, nz) || 1
  facing[0] = nx / l
  facing[1] = ny / l
  facing[2] = nz / l
}

/** How far a facet may face from its surface at its middle: half of what
 *  two may turn by on a coarse mesh, and a scan's noise on top. */
const LEAN = Math.cos((20 * Math.PI) / 180)
const LEAN_FLAT = Math.cos((6 * Math.PI) / 180)
const LEAN_NOISY = Math.cos((40 * Math.PI) / 180)

const corner = new Float64Array(18)
/** Whether a facet held only loosely is laid across the surface as a facet of
 *  it is: a flat that runs into a round lies on it to the loose bar for a
 *  step or so, but keeps the way it faces where the round turns on. */
function chord(mesh: SmartMesh, f: Model, t: number): boolean {
  const { positions: P, indices: I, normals: N } = mesh
  for (let k = 0; k < 3; k++) {
    const v = 3 * I[3 * t + k]
    const e = residual(f, P[v], P[v + 1], P[v + 2])
    normalOf(f, P[v], P[v + 1], P[v + 2])
    for (let j = 0; j < 3; j++) {
      corner[3 * k + j] = P[v + j] - e * facing[j]
      corner[9 + 3 * k + j] = facing[j]
    }
  }
  const ux = corner[3] - corner[0], uy = corner[4] - corner[1], uz = corner[5] - corner[2]
  const vx = corner[6] - corner[0], vy = corner[7] - corner[1], vz = corner[8] - corner[2]
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
  const l = Math.hypot(nx, ny, nz)
  if (!(l > 0)) return true
  const tilt = Math.acos(Math.min(1, Math.abs(nx * N[3 * t] + ny * N[3 * t + 1] + nz * N[3 * t + 2]) / l))
  let span = 0
  for (let k = 0; k < 3; k++) {
    const a = 9 + 3 * k, b = 9 + 3 * ((k + 1) % 3)
    span = Math.max(span, Math.acos(Math.min(1, Math.abs(corner[a] * corner[b] + corner[a + 1] * corner[b + 1] + corner[a + 2] * corner[b + 2]))))
  }
  return tilt <= 0.2 * span + 0.004
}

/** Every triangle that lies on the surface and is reached from the seed
 *  over others that do; empty where the seed itself does not. */
function on(mesh: SmartMesh, f: Model, seed: number, bars: SmartBars, skip?: (t: number) => boolean): number[] {
  const { positions: P, indices: I, across, normals: N, areas, onEdge, mark } = mesh
  const cos = Math.cos(bars.smooth)
  const lean = mesh.noisy ? LEAN_NOISY : f.kind === 'plane' ? LEAN_FLAT : LEAN
  let sign = 0
  const lies = (t: number): boolean => {
    let cx = 0, cy = 0, cz = 0, longest = 0, loosely = false
    for (let k = 0; k < 3; k++) {
      const v = I[3 * t + k]
      const x = P[3 * v], y = P[3 * v + 1], z = P[3 * v + 2]
      const off = Math.abs(residual(f, x, y, z))
      if (!(off <= (onEdge[v] ? bars.loose : bars.tol))) return false
      if (off > bars.tol) loosely = true
      const n = I[3 * t + ((k + 1) % 3)]
      longest = Math.max(longest, Math.hypot(P[3 * n] - x, P[3 * n + 1] - y, P[3 * n + 2] - z))
      cx += x / 3
      cy += y / 3
      cz += z / 3
    }
    // One no higher than its vertices may be off faces where that leaves it.
    if (2 * areas[t] < 8 * bars.tol * longest) return true
    normalOf(f, cx, cy, cz)
    const d = N[3 * t] * facing[0] + N[3 * t + 1] * facing[1] + N[3 * t + 2] * facing[2]
    if (sign === 0) sign = d < 0 ? -1 : 1
    return d * sign >= lean && !(loosely && f.kind !== 'plane' && !mesh.noisy && !chord(mesh, f, t))
  }
  if (skip?.(seed) || !lies(seed)) return []
  const w = ++mesh.walk
  const out = [seed]
  mark[seed] = w
  for (let h = 0; h < out.length; h++) {
    const t = out[h]
    for (let k = 0; k < 3; k++) {
      const o = across[3 * t + k]
      if (o < 0) continue
      const u = Math.floor(o / 3)
      if (mark[u] === w || turn(mesh, t, u) < cos || skip?.(u)) continue
      if (!lies(u)) continue
      mark[u] = w
      out.push(u)
    }
  }
  mesh.work += out.length
  mesh.spent += out.length
  return out
}

/** Points a surface is fitted on, of a region that has more. */
const FIT_SAMPLE = 1200

function evenly(vs: Uint32Array, most: number): Uint32Array {
  if (vs.length <= most) return vs
  const out = new Uint32Array(most)
  for (let i = 0; i < most; i++) out[i] = vs[Math.floor((i * vs.length) / most)]
  return out
}

/** The surface of a kind nearest the points, from the normals of the
 *  triangles they are of, or moved on from one already near. */
function fit(mesh: SmartMesh, kind: Model['kind'], vs: Uint32Array, tris: ArrayLike<number>, from?: Model): Model | null {
  const P = mesh.positions
  mesh.spent += kind === 'torus' ? (from ? 25 * vs.length : 5000 + 10 * vs.length) : kind === 'plane' ? vs.length : 30 * vs.length
  const finite = (m: object) => Object.values(m).every((x) => Number.isFinite(x))
  if (kind === 'plane') {
    const m = vs.length >= 3 ? fitPlaneTLS(P, vs) : null
    return m && finite(m) ? { kind, m } : null
  }
  if (kind === 'sphere') {
    const m = vs.length >= 5 ? fitSphereClipped(P, vs, 0)?.sphere : null
    return m && finite(m) ? { kind, m } : null
  }
  if (kind === 'torus') {
    if (vs.length < 9) return null
    if (from?.kind === 'torus') {
      const m = refineTorusGeometric(P, vs, from.m, 25)
      return finite(m) && m.R > 0 && m.r > 0 ? { kind, m } : null
    }
    return torusThrough(mesh, vs)
  }
  let axis: Vec3 | null
  if (from && (from.kind === 'cylinder' || from.kind === 'cone')) axis = [from.m.ax, from.m.ay, from.m.az]
  else {
    // Each facet of a cylinder or a cone faces as the surface does along
    // its middle; a vertex's normal, at the border, leans to the next face.
    const n = Math.min(tris.length, FIT_SAMPLE)
    const N = new Float32Array(3 * n)
    for (let i = 0; i < n; i++) {
      const t = tris[Math.floor((i * tris.length) / n)]
      for (let k = 0; k < 3; k++) N[3 * i + k] = mesh.normals[3 * t + k]
    }
    const seq = Uint32Array.from({ length: n }, (_, i) => i)
    axis = kind === 'cylinder' ? axisFromNormals(N, seq) : coneAxisFromNormals(N, seq)
  }
  if (!axis) return null
  if (kind === 'cylinder') {
    const start = vs.length >= 5 ? fitCylinderOnAxis(P, vs, axis) : null
    const m = start && refineCylinderGeometric(P, vs, start, 30)
    return m && finite(m) && m.r > 0 ? { kind, m } : null
  }
  if (vs.length < 7) return null
  let best: Cone | null = null
  let least = Infinity
  for (const a of from ? [axis] : [coneAxisThrough(mesh, vs, tris), axis]) {
    const start = a && fitConeOnAxis(P, vs, a)
    const m = start && fitConeClipped(P, vs, start, 0)?.cone
    if (!m || !finite(m) || !(m.r > 0)) continue
    let sq = 0
    for (const v of vs) sq += coneResidual(m, P[3 * v], P[3 * v + 1], P[3 * v + 2]) ** 2
    if (sq < least) {
      least = sq
      best = m
    }
  }
  return best && { kind, m: best }
}

/** The axis of the cone the facets are of. The plane of every facet of a cone
 *  runs through its tip: the point nearest all of them; and seen from there
 *  its points lie on a circle about the axis. */
function coneAxisThrough(mesh: SmartMesh, vs: Uint32Array, tris: ArrayLike<number>): Vec3 | null {
  const { positions: P, indices: I, normals: N } = mesh
  const o = 3 * vs[0]
  const m = new Float64Array(9), rhs = new Float64Array(3)
  for (let i = 0; i < tris.length; i++) {
    const n = 3 * tris[i], p = 3 * I[n]
    const d = N[n] * (P[p] - P[o]) + N[n + 1] * (P[p + 1] - P[o + 1]) + N[n + 2] * (P[p + 2] - P[o + 2])
    for (let a = 0; a < 3; a++) {
      rhs[a] += N[n + a] * d
      for (let b = 0; b < 3; b++) m[3 * a + b] += N[n + a] * N[n + b]
    }
  }
  const tip = solveLinear(3, m, rhs)
  if (!tip) return null
  const seen = new Float32Array(3 * vs.length)
  for (let i = 0; i < vs.length; i++) {
    const v = 3 * vs[i]
    const x = P[v] - P[o] - tip[0], y = P[v + 1] - P[o + 1] - tip[1], z = P[v + 2] - P[o + 2] - tip[2]
    const l = Math.hypot(x, y, z) || 1
    seen[3 * i] = x / l
    seen[3 * i + 1] = y / l
    seen[3 * i + 2] = z / l
  }
  const across = fitPlaneTLS(seen, Uint32Array.from(vs, (_, i) => i))
  return across && Number.isFinite(across.nx) ? [across.nx, across.ny, across.nz] : null
}

/** A torus through the points: its spine is where they land moved by the
 *  tube's radius against their normals, tried for radii on a log scale. */
function torusThrough(mesh: SmartMesh, vs: Uint32Array): Model | null {
  const P = mesh.positions
  const few = evenly(vs, 60)
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
  for (const v of few) {
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k], P[3 * v + k])
      hi[k] = Math.max(hi[k], P[3 * v + k])
    }
  }
  const spread = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2])
  if (!(spread > 0)) return null
  const rms = (m: Torus): number => {
    let sq = 0
    for (const v of few) sq += torusResidual(m, P[3 * v], P[3 * v + 1], P[3 * v + 2]) ** 2
    return sq
  }
  const starts: [number, Torus][] = []
  for (let i = 0; i < 16; i++) {
    for (const side of [1, -1]) {
      const m = torusFromShift(P, mesh.vertexNormals, few, side * spread * 0.02 * Math.pow(100, i / 15))
      if (m && m.R > 0 && m.R < 50 * spread) starts.push([rms(m), m])
    }
  }
  starts.sort((a, b) => a[0] - b[0])
  let best: Torus | null = null
  let least = Infinity
  for (const [, start] of starts.slice(0, 2)) {
    const m = refineTorusGeometric(P, few, start, 25)
    const off = rms(m)
    if (!(m.R > 0) || !(m.r > 0) || !(off < least)) continue
    least = off
    best = m
  }
  if (!best) return null
  const m = vs.length > few.length ? refineTorusGeometric(P, vs, best, 10) : best
  return m.R > 0 && m.r > 0 && Number.isFinite(m.cx) ? { kind: 'torus', m } : null
}

/** The surface fitted to a start, without the start's own strangers: the
 *  points off it by far more than most are left out and it is fitted again. */
function fitTrimmed(mesh: SmartMesh, kind: Model['kind'], tris: ArrayLike<number>, bar: number): Model | null {
  const P = mesh.positions
  let vs = evenly(verticesOf(mesh, tris), FIT_SAMPLE)
  let f = fit(mesh, kind, vs, tris)
  for (let round = 0; f && round < 4; round++) {
    const m: Model = f
    const off = Array.from(vs, (v) => Math.abs(residual(m, P[3 * v], P[3 * v + 1], P[3 * v + 2])))
    const sorted = off.slice().sort((a, b) => a - b)
    const cut = Math.max(bar, 2.5 * sorted[Math.floor(0.6 * (sorted.length - 1))])
    if (!(sorted[sorted.length - 1] > cut)) break
    const kept = vs.filter((_, i) => off[i] <= cut)
    if (kept.length < 6 || kept.length === vs.length) break
    vs = kept
    f = fit(mesh, kind, vs, tris, kind === 'torus' ? undefined : f)
  }
  return f
}

interface Candidate {
  model: Model
  tris: number[]
  area: number
}

/** The surface grown from the seed and fitted again to what it grew over,
 *  until it grows no more. */
function settle(mesh: SmartMesh, start: Model, seed: number, bars: SmartBars, skip?: (t: number) => boolean): Candidate | null {
  let f = start
  let best: Candidate | null = null
  for (let round = 0; round < 10; round++) {
    const tris = on(mesh, f, seed, bars, skip)
    if (tris.length === 0) break
    const area = tris.reduce((a, t) => a + mesh.areas[t], 0)
    if (best && tris.length <= best.tris.length) break
    best = { model: f, tris, area }
    const next = fit(mesh, f.kind, evenly(verticesOf(mesh, tris), FIT_SAMPLE), tris, f)
    if (!next) break
    f = next
  }
  return best
}

const RANK: Record<Model['kind'], number> = { plane: 0, cylinder: 1, cone: 2, sphere: 3, torus: 4 }
const FREEDOM: Record<Model['kind'], number> = { plane: 3, cylinder: 5, cone: 6, sphere: 4, torus: 7 }
const CURVED = ['cylinder', 'cone', 'sphere', 'torus'] as const

/** Whether what a curved surface grew over settles that it is that surface:
 *  any three parallel edges lie on a cylinder, and any few points on a
 *  torus. */
function settled(mesh: SmartMesh, c: Candidate, bars: SmartBars): boolean {
  const { model, tris } = c
  if (model.kind === 'plane') return true
  if (model.kind === 'cone' && (Math.abs(model.m.phi) < 0.01 || Math.abs(model.m.phi) > 1.43)) return false
  if (tris.length < 4) return false
  const vs = verticesOf(mesh, tris)
  if (!mesh.noisy && !closely(mesh, model, vs, bars)) return false
  if ((model.kind === 'cylinder' || model.kind === 'cone') && !mesh.noisy && !square(mesh, model, tris)) return false
  if (model.kind === 'cylinder' && !mesh.noisy && tangent(mesh, model, tris)) return true
  if (vs.length < FREEDOM[model.kind] + 3) return false
  // The ways its facets face, told apart to a third of a degree.
  const ways: number[] = []
  const widths: number[] = []
  const N = mesh.normals
  for (const t of tris) {
    let known = -1
    for (let i = 0; i < ways.length && known < 0; i++) {
      const u = ways[i]
      if (N[3 * t] * N[3 * u] + N[3 * t + 1] * N[3 * u + 1] + N[3 * t + 2] * N[3 * u + 2] > 1 - 2e-5) known = i
    }
    if (known < 0) {
      ways.push(t)
      widths.push(mesh.areas[t])
    } else widths[known] += mesh.areas[t]
    if (ways.length > 12) break
  }
  if (ways.length < 3) return false
  if (ways.length > 12) return true
  // A few facets: about as wide as each other, as a mesher steps a round.
  if ((model.kind === 'cylinder' || model.kind === 'cone') && ways.length < 6) {
    const s = widths.slice().sort((a, b) => a - b)
    if (s[s.length - 1] > 3 * s[s.length >> 1]) return false
  }
  return true
}

/** Whether most of the vertices lie as close as those off any edge must. The
 *  wall of a letter has all of its on one edge or the other, and a part of
 *  a spline is a cylinder's to what those are let off by. */
function closely(mesh: SmartMesh, f: Model, vs: Uint32Array, bars: SmartBars): boolean {
  const P = mesh.positions
  let n = 0
  for (const v of vs) if (Math.abs(residual(f, P[3 * v], P[3 * v + 1], P[3 * v + 2])) <= bars.tol) n++
  return n >= CLOSELY * vs.length
}
const CLOSELY = 0.6

/** Whether the facets stand to the axis as a cylinder's or a cone's do. A
 *  cylinder laid aslant through a cone or a ring holds a good few of its
 *  vertices, and its facets lean from it. */
function square(mesh: SmartMesh, f: Model & { kind: 'cylinder' | 'cone' }, tris: number[]): boolean {
  const N = mesh.normals
  const { ax, ay, az } = f.m
  const lean = f.kind === 'cone' ? Math.sin(f.m.phi) : 0
  const off = tris.map((t) => {
    const d = N[3 * t] * ax + N[3 * t + 1] * ay + N[3 * t + 2] * az
    return f.kind === 'cone' ? Math.abs(Math.abs(d) - lean) : Math.abs(d)
  })
  off.sort((a, b) => a - b)
  return off[off.length >> 1] < 0.02
}

/** Whether a cylinder of a few facets runs into a flat at both its sides
 *  without an edge: a round of two steps between two walls has too few
 *  vertices to settle a cylinder, and the walls settle it. */
function tangent(mesh: SmartMesh, f: Model & { kind: 'cylinder' }, tris: number[]): boolean {
  const { across, indices: I, positions: P, normals: N, areas } = mesh
  const own = new Set(tris)
  const a = f.m
  let sides = 0
  for (const t of tris) {
    for (let k = 0; k < 3; k++) {
      const o = across[3 * t + k]
      if (o < 0) continue
      const u = Math.floor(o / 3)
      if (own.has(u) || !(areas[u] > 0)) continue
      const p = 3 * I[3 * t + k], q = 3 * I[3 * t + ((k + 1) % 3)]
      const ex = P[q] - P[p], ey = P[q + 1] - P[p + 1], ez = P[q + 2] - P[p + 2]
      const len = Math.hypot(ex, ey, ez)
      // Along the axis: a side of the round and not its end.
      if (!(len > 0) || Math.abs(ex * a.ax + ey * a.ay + ez * a.az) < 0.999 * len) continue
      normalOf(f, P[p], P[p + 1], P[p + 2])
      const d = Math.abs(N[3 * u] * facing[0] + N[3 * u + 1] * facing[1] + N[3 * u + 2] * facing[2])
      const step = Math.abs(N[3 * t] * facing[0] + N[3 * t + 1] * facing[1] + N[3 * t + 2] * facing[2])
      // The flat faces as the round does there, the facet half a step off.
      if (d > Math.cos((1 * Math.PI) / 180) && step < Math.cos((2.5 * Math.PI) / 180)) sides++
    }
  }
  return sides >= 2
}

/** Whether what a curved surface holds is a slice of something else: let its
 *  vertices lie a few times further off and a slice runs on over what is
 *  beside it, where a surface of its own ends as it did. */
function sliced(mesh: SmartMesh, c: Candidate, seed: number, bars: SmartBars, skip?: (t: number) => boolean): boolean {
  if (c.model.kind === 'plane' || mesh.noisy) return false
  const wide = { ...bars, tol: 6 * bars.tol, loose: Math.max(bars.loose, 6 * bars.tol) }
  let area = 0
  for (const t of on(mesh, c.model, seed, wide, skip)) area += mesh.areas[t]
  return area > 1.35 * c.area
}

/** How many triangles round the seed a surface is first fitted to. */
const STARTS = [6, 16, 48, 150, 450]

/** Of the surfaces round the seed that hold within the bars, the one that
 *  explains the most, the simplest where two explain about as much. */
function simplest(mesh: SmartMesh, seed: number, bars: SmartBars, skip?: (t: number) => boolean): Candidate | null {
  const found: Candidate[] = []
  const cos = Math.cos(bars.smooth)
  const take = (c: Candidate | null) => {
    if (!c || !settled(mesh, c, bars) || sliced(mesh, c, seed, bars, skip)) return
    const had = found.find((f) => f.model.kind === c.model.kind)
    if (!had) found.push(c)
    else if (c.area > had.area) Object.assign(had, c)
  }
  const { of } = mesh.flats
  if (!mesh.noisy) {
    const piece = pieceOf(mesh, of[seed])
    const flat = fit(mesh, 'plane', evenly(verticesOf(mesh, piece), FIT_SAMPLE), piece)
    take(flat && settle(mesh, flat, seed, bars, skip))
    if (surelyFlat(mesh, of[seed])) return found[0] ?? null
  }
  // What is flat for sure is no part of a round: the start leaves it out.
  const round = mesh.noisy ? skip : (t: number) => surelyFlat(mesh, of[t]) || !!skip?.(t)
  const tried = (tris: number[], kinds: readonly Model['kind'][]) => {
    for (const kind of kinds) {
      const f = fitTrimmed(mesh, kind, tris, bars.tol)
      take(f && settle(mesh, f, seed, bars, skip))
    }
  }
  // Enough is known where what was found reaches over all of a start.
  const enough = (tris: number[]): boolean => found.some((c) => c.model.kind !== 'plane' && c.tris.length > tris.length && covers(mesh, c.tris, tris))
  if (!mesh.noisy) {
    // Every run of two strips to four with the seed's among them: one that
    // takes a wall beside the round with it fits nothing, the next one does.
    const { strips, own } = stripsRound(mesh, seed)
    for (let n = 2; n <= 4; n++) {
      for (let i = Math.max(0, own - n + 1); i <= own && i + n <= strips.length; i++) {
        const tris = strips.slice(i, i + n).flatMap((q) => [...pieceOf(mesh, q)])
        if (!enough(tris)) tried(tris, n === 2 ? ['cylinder'] : ['cylinder', 'cone'])
      }
    }
    // And the facets round about of the seed's own size.
    const size = pieceArea(mesh, of[seed])
    const alike = (t: number) => {
      const area = pieceArea(mesh, of[t])
      return area > 4 * size || size > 4 * area || round!(t)
    }
    for (const most of [14, 40]) {
      const tris = ringsFrom(mesh, seed, most, cos, alike)
      if (tris.length >= 8 && !enough(tris)) tried(tris, CURVED)
    }
  }
  let last = 0
  for (const size of STARTS) {
    const tris = ringsFrom(mesh, seed, size, cos, round)
    if (tris.length === last || enough(tris)) break
    last = tris.length
    tried(tris, mesh.noisy ? ['plane', ...CURVED] : CURVED)
  }
  if (found.length === 0) return null
  const most = Math.max(...found.map((c) => c.area))
  return found.filter((c) => c.area >= 0.85 * most).reduce((a, b) => (RANK[b.model.kind] < RANK[a.model.kind] ? b : a))
}

/** Whether nearly all of `some` are among `tris`. */
function covers(mesh: SmartMesh, tris: number[], some: number[]): boolean {
  const { mark } = mesh
  const w = ++mesh.walk
  for (const t of tris) mark[t] = w
  let n = 0
  for (const t of some) if (mark[t] === w) n++
  return n >= 0.9 * some.length
}

/** Whether a flat piece of three corners or four is a plane all the same: it
 *  is no step of a round where most of its rim is an edge, or borders pieces
 *  of quite another size. */
function standsAlone(mesh: SmartMesh, seed: number): boolean {
  const p = mesh.flats.of[seed]
  const { beside, rim } = besidePiece(mesh, p)
  const own = pieceArea(mesh, p)
  let alike = 0
  for (const [q, len] of beside) {
    const area = pieceArea(mesh, q)
    if (!surelyFlat(mesh, q) && area < 4 * own && own < 4 * area) alike += len
  }
  return alike < 0.4 * rim
}

/** What the mesh's facets round the seed stand off a curved surface through
 *  their corners: L·θ/8 for two whose middles are L apart and turn by θ. */
function sagOf(mesh: SmartMesh, tris: readonly number[]): number {
  const { positions: P, indices: I, across } = mesh
  const middle = (t: number): Vec3 => {
    const a = 3 * I[3 * t], b = 3 * I[3 * t + 1], c = 3 * I[3 * t + 2]
    return [(P[a] + P[b] + P[c]) / 3, (P[a + 1] + P[b + 1] + P[c + 1]) / 3, (P[a + 2] + P[b + 2] + P[c + 2]) / 3]
  }
  const cos = Math.cos(mesh.bars.smooth)
  const sags: number[] = []
  for (const t of tris) {
    for (let k = 0; k < 3; k++) {
      const o = across[3 * t + k]
      if (o < 0) continue
      const u = Math.floor(o / 3)
      const c = turn(mesh, t, u)
      if (c < cos) continue
      const p = middle(t), q = middle(u)
      sags.push((Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * Math.acos(Math.min(1, c))) / 8)
    }
  }
  if (sags.length === 0) return 0
  sags.sort((a, b) => a - b)
  return sags[Math.floor(0.75 * (sags.length - 1))]
}

/** The smooth surface round the seed, up to its edges and to the flats it
 *  runs into, in the order it was reached. */
function smoothRound(mesh: SmartMesh, seed: number, skip?: (t: number) => boolean): number[] {
  const { across, flats } = mesh
  const local = ringsFrom(mesh, seed, 40, Math.cos(mesh.bars.smooth), skip)
  // The turn a facet here usually makes: a border turns by far more.
  const turns: number[] = []
  for (const t of local) {
    for (let k = 0; k < 3; k++) {
      const o = across[3 * t + k]
      if (o >= 0) turns.push(Math.acos(Math.min(1, Math.max(-1, turn(mesh, t, Math.floor(o / 3))))))
    }
  }
  turns.sort((a, b) => a - b)
  const usual = turns[Math.floor(0.7 * (turns.length - 1))] ?? 0
  const limit = Math.cos(Math.min(mesh.bars.smooth, Math.max((8 * Math.PI) / 180, 3 * usual)))
  return ringsFrom(mesh, seed, Infinity, limit, mesh.noisy ? skip : (t) => surelyFlat(mesh, flats.of[t]) || !!skip?.(t))
}

/** How many places of a freeform patch are asked what they are. */
const PROBES = 14
/** Triangles walked over past which it is given up: a few tenths of a second,
 *  on a scan of millions whose whole skin runs on smoothly. */
const PROBE_WORK = 1.5e6

/** The freeform patch round the seed: the smooth surface there less every
 *  cylinder, cone, sphere and torus it runs into; null where it finds no end
 *  to it. */
function freeform(mesh: SmartMesh, seed: number, skip?: (t: number) => boolean): number[] | null {
  const other = new Uint8Array(mesh.areas.length)
  const asked = new Set<number>([seed])
  const out = (t: number) => other[t] === 1 || !!skip?.(t)
  let tris = smoothRound(mesh, seed, out)
  const until = mesh.work + PROBE_WORK
  for (let probe = 0; probe < PROBES; probe++) {
    if (mesh.work > until) return null
    // The nearest places first: what is beyond one that goes, goes with it.
    let at = -1
    for (let i = 6 * 2 ** (probe % 7); i < tris.length && at < 0; i++) if (!asked.has(tris[i])) at = tris[i]
    if (at < 0) continue
    asked.add(at)
    const c = simplest(mesh, at, mesh.bars, out)
    if (!c || c.model.kind === 'plane' || c.tris.length < 8 || c.tris.includes(seed)) {
      if (c) for (const t of c.tris) asked.add(t)
      continue
    }
    for (const t of c.tris) other[t] = 1
    tris = smoothRound(mesh, seed, out)
  }
  return tris
}

/** The cylinder, cone, sphere or torus a freeform patch turns out to be, the
 *  simplest that holds all but a little of it; null where none does. */
function named(mesh: SmartMesh, seed: number, round: number[], skip?: (t: number) => boolean): Candidate | null {
  if (mesh.noisy) return null
  const area = round.reduce((a, t) => a + mesh.areas[t], 0)
  for (const kind of CURVED) {
    const f = fitTrimmed(mesh, kind, round, mesh.bars.tol)
    const c = f && settle(mesh, f, seed, mesh.bars, skip)
    if (c && c.area >= 0.9 * area && settled(mesh, c, mesh.bars) && !sliced(mesh, c, seed, mesh.bars, skip)) return c
  }
  return null
}

/** The surface that triangles somebody else put together turn out to lie on,
 *  every one of them, and how far its worst vertex is off it; null where
 *  they lie on none of the five. */
export function surfaceOver(mesh: SmartMesh, tris: number[]): { kind: SmartKind; off: number } | null {
  if (tris.length === 0) return null
  const own = new Set(tris)
  const c = named(mesh, tris[tris.length >> 1], tris, (t) => !own.has(t))
  if (!c || c.tris.length < tris.length) return null
  let off = 0
  for (const v of verticesOf(mesh, tris)) off = Math.max(off, Math.abs(residual(c.model, mesh.positions[3 * v], mesh.positions[3 * v + 1], mesh.positions[3 * v + 2])))
  return { kind: c.model.kind, off }
}

/** The specks a patch goes round, of no more than a few triangles, taken
 *  into it: a scan's spikes, a mesher's slivers. */
function filled(mesh: SmartMesh, tris: number[], most: number, skip?: (t: number) => boolean): number[] {
  const { across } = mesh
  const own = new Set(tris)
  const cos = Math.cos(mesh.bars.smooth)
  const seen = new Set<number>()
  for (const t of tris) {
    for (let k = 0; k < 3; k++) {
      const o = across[3 * t + k]
      if (o < 0) continue
      const first = Math.floor(o / 3)
      if (own.has(first) || seen.has(first)) continue
      const speck = [first]
      seen.add(first)
      let whole = true
      for (let h = 0; h < speck.length && whole; h++) {
        for (let j = 0; j < 3; j++) {
          const p = across[3 * speck[h] + j]
          if (p < 0) {
            whole = false
            break
          }
          const u = Math.floor(p / 3)
          if (own.has(u)) {
            if (!mesh.noisy && turn(mesh, speck[h], u) < cos) whole = false
            continue
          }
          if (speck.includes(u)) continue
          if (speck.length >= most || seen.has(u) || skip?.(u)) {
            whole = false
            break
          }
          seen.add(u)
          speck.push(u)
        }
      }
      if (whole) for (const u of speck) own.add(u)
    }
  }
  return [...own]
}

export interface SmartOptions {
  /** Triangles that are not there: the patch does not pass through them. */
  skip?: (triangle: number) => boolean
}

function patchOf(mesh: SmartMesh, tris: number[], model: Model | null, skip?: (t: number) => boolean): SmartPatch {
  const all = filled(mesh, tris, mesh.noisy ? 60 : 4, skip)
  let off = 0
  if (model) for (const v of verticesOf(mesh, all)) off = Math.max(off, Math.abs(residual(model, mesh.positions[3 * v], mesh.positions[3 * v + 1], mesh.positions[3 * v + 2])))
  return { triangles: Uint32Array.from(all).sort(), kind: model?.kind ?? 'freeform', off: model ? off : null }
}

/** The surface found from the triangle at once; a facet that may be a step of
 *  a round is no plane yet. */
const plain = (mesh: SmartMesh, seed: number, c: Candidate): boolean =>
  c.model.kind !== 'plane' || surelyFlat(mesh, mesh.flats.of[seed]) || standsAlone(mesh, seed)

/** The patch the triangle lies on where that is one of the five surfaces; null
 *  where it is not, and no freeform patch looked for then, which is what takes
 *  the time. */
export function plainAt(mesh: SmartMesh, seed: number, skip?: (t: number) => boolean): SmartPatch | null {
  if (skip?.(seed)) return null
  const c = simplest(mesh, seed, mesh.bars, skip)
  return c && plain(mesh, seed, c) ? patchOf(mesh, c.tris, c.model, skip) : null
}

/** The patch the triangle lies on; null for a triangle that is none. */
export function smartPatch(mesh: SmartMesh, seed: number, options: SmartOptions = {}): SmartPatch | null {
  const { skip } = options
  if (!(seed >= 0 && seed < mesh.areas.length) || skip?.(seed)) return null
  const done = (tris: number[], model: Model | null) => patchOf(mesh, tris, model, skip)
  const exact = simplest(mesh, seed, mesh.bars, skip)
  if (exact && plain(mesh, seed, exact)) return done(exact.tris, exact.model)
  const round = freeform(mesh, seed, skip)
  if (!round) return exact ? done(exact.tris, exact.model) : done(ringsFrom(mesh, seed, STARTS[STARTS.length - 1], Math.cos(mesh.bars.smooth), skip), null)
  if (exact && round.length <= exact.tris.length) return done(exact.tris, exact.model)
  // The whole of it says what a few strips of it were too few to.
  const whole = named(mesh, seed, round, skip)
  if (whole) return done(whole.tris, whole.model)
  const sag = sagOf(mesh, ringsFrom(mesh, seed, 60, Math.cos(mesh.bars.smooth), skip))
  if (sag > mesh.bars.tol) {
    const near = simplest(mesh, seed, { tol: sag, loose: Math.max(sag, mesh.bars.loose), smooth: mesh.bars.smooth }, skip)
    if (near && near.model.kind !== 'plane' && near.tris.length >= 0.5 * round.length) return done(near.tris, near.model)
  }
  return done(round, null)
}
