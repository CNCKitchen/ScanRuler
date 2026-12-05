// SPDX-License-Identifier: AGPL-3.0-only
import { mulberry32 } from '../src/core/fit/ransac'
import { rigidApply, type Rigid } from '../src/core/deviation/rigid'
import type { Vec3 } from '../src/core/types'

export function gaussian(rand: () => number): number {
  // Box-Muller
  let u = 0
  while (u === 0) u = rand()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand())
}

/** Random points on a sphere surface with radial Gaussian noise. When
 *  capAngle (radians, half-angle around +Z) is given, only that cap is
 *  sampled — mimicking a partially visible sphere. */
export function sampleSphere(
  n: number,
  center: [number, number, number],
  radius: number,
  noise: number,
  seed = 42,
  capAngle?: number,
): Float32Array {
  const rand = mulberry32(seed)
  const out = new Float32Array(n * 3)
  const cosCap = capAngle === undefined ? -1 : Math.cos(capAngle)
  for (let i = 0; i < n; i++) {
    const z = cosCap + rand() * (1 - cosCap)
    const phi = rand() * 2 * Math.PI
    const s = Math.sqrt(Math.max(0, 1 - z * z))
    const r = radius + gaussian(rand) * noise
    out[i * 3] = center[0] + r * s * Math.cos(phi)
    out[i * 3 + 1] = center[1] + r * s * Math.sin(phi)
    out[i * 3 + 2] = center[2] + r * z
  }
  return out
}

/** Random points on a cylinder wall about the given axis point/direction, with
 *  radial Gaussian noise. `arc` (radians) limits how far around the axis the
 *  points wrap — a partially visible cylinder. */
export function sampleCylinder(
  n: number,
  point: [number, number, number],
  axis: [number, number, number],
  radius: number,
  length: number,
  noise: number,
  seed = 42,
  arc = 2 * Math.PI,
): Float32Array {
  const rand = mulberry32(seed)
  const d = normalize([axis[0], axis[1], axis[2]])
  const helper = Math.abs(d[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]
  const u = normalize(cross(d, helper))
  const v = normalize(cross(d, u))
  const out = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    const ang = (rand() - 0.5) * arc
    const t = (rand() - 0.5) * length
    const r = radius + gaussian(rand) * noise
    const cu = Math.cos(ang) * r
    const cv = Math.sin(ang) * r
    out[i * 3] = point[0] + cu * u[0] + cv * v[0] + t * d[0]
    out[i * 3 + 1] = point[1] + cu * u[1] + cv * v[1] + t * d[1]
    out[i * 3 + 2] = point[2] + cu * u[2] + cv * v[2] + t * d[2]
  }
  return out
}

/** Random points on a cone wall about the given axis point/direction, with
 *  Gaussian noise along the exact surface normal — so the expected orthogonal
 *  residual of a perfect fit is the noise itself. `radius` is the surface
 *  radius at `point`; the radius grows along +axis by tan(halfAngle). `arc`
 *  (radians) limits how far around the axis the points wrap. */
export function sampleCone(
  n: number,
  point: [number, number, number],
  axis: [number, number, number],
  radius: number,
  halfAngle: number,
  length: number,
  noise: number,
  seed = 42,
  arc = 2 * Math.PI,
): Float32Array {
  const rand = mulberry32(seed)
  const d = normalize([axis[0], axis[1], axis[2]])
  const helper = Math.abs(d[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]
  const u = normalize(cross(d, helper))
  const v = normalize(cross(d, u))
  const cos = Math.cos(halfAngle)
  const sin = Math.sin(halfAngle)
  const tan = Math.tan(halfAngle)
  const out = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    const ang = (rand() - 0.5) * arc
    const t = (rand() - 0.5) * length
    const r = radius + t * tan
    const wu = Math.cos(ang)
    const wv = Math.sin(ang)
    const h = gaussian(rand) * noise
    // Surface point plus offset along the outward normal cos·ŵ − sin·â.
    const cu = wu * (r + h * cos)
    const cv = wv * (r + h * cos)
    const ct = t - h * sin
    out[i * 3] = point[0] + cu * u[0] + cv * v[0] + ct * d[0]
    out[i * 3 + 1] = point[1] + cu * u[1] + cv * v[1] + ct * d[1]
    out[i * 3 + 2] = point[2] + cu * u[2] + cv * v[2] + ct * d[2]
  }
  return out
}

/** Random points on a plane patch with Gaussian noise along the normal. */
export function samplePlane(
  n: number,
  point: [number, number, number],
  normal: [number, number, number],
  size: number,
  noise: number,
  seed = 42,
): Float32Array {
  const rand = mulberry32(seed)
  const nrm = normalize([normal[0], normal[1], normal[2]])
  const helper = Math.abs(nrm[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]
  const u = normalize(cross(nrm, helper))
  const v = normalize(cross(nrm, u))
  const out = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    const a = (rand() - 0.5) * size
    const b = (rand() - 0.5) * size
    const h = gaussian(rand) * noise
    out[i * 3] = point[0] + a * u[0] + b * v[0] + h * nrm[0]
    out[i * 3 + 1] = point[1] + a * u[1] + b * v[1] + h * nrm[1]
    out[i * 3 + 2] = point[2] + a * u[2] + b * v[2] + h * nrm[2]
  }
  return out
}

type P3 = [number, number, number]

/** Emit a quad as two triangles into a soup. Corner coordinates are shared
 *  between neighbouring quads bit-for-bit, so welding rebuilds the topology. */
function quad(tris: number[], a: P3, b: P3, c: P3, d: P3): void {
  tris.push(...a, ...b, ...c, ...a, ...c, ...d)
}

/** Triangle soup of a closed cylinder about +Z — wall plus flat end caps, so
 *  a fit of the wall has neighbouring surfaces it must not leak onto. Wall
 *  vertices carry radial noise, except on the rims, which stay exact so they
 *  weld to the caps. Returns the soup and the share of it that is wall. */
export function cylinderMesh(
  radius: number,
  length: number,
  radial = 64,
  axial = 24,
  noise = 0,
  seed = 11,
): { positions: Float32Array; wallFraction: number } {
  const rand = mulberry32(seed)
  const z0 = -length / 2

  // Precompute the vertex grid: every triangle then references these exact
  // values rather than re-rolling the noise per triangle.
  const grid: P3[][] = []
  for (let j = 0; j <= axial; j++) {
    const row: P3[] = []
    const z = z0 + (length * j) / axial
    for (let k = 0; k < radial; k++) {
      const a = (k / radial) * 2 * Math.PI
      const rim = j === 0 || j === axial
      const r = radius + (noise > 0 && !rim ? gaussian(rand) * noise : 0)
      row.push([Math.cos(a) * r, Math.sin(a) * r, z])
    }
    grid.push(row)
  }

  const tris: number[] = []
  for (let j = 0; j < axial; j++) {
    for (let k = 0; k < radial; k++) {
      const k2 = (k + 1) % radial
      quad(tris, grid[j][k], grid[j][k2], grid[j + 1][k2], grid[j + 1][k])
    }
  }
  const wallTriangles = tris.length / 9

  for (const j of [0, axial]) {
    const z = grid[j][0][2]
    const hub: P3 = [0, 0, z]
    for (let k = 0; k < radial; k++) {
      const k2 = (k + 1) % radial
      if (j === 0) tris.push(...hub, ...grid[j][k2], ...grid[j][k])
      else tris.push(...hub, ...grid[j][k], ...grid[j][k2])
    }
  }

  return {
    positions: Float32Array.from(tris),
    wallFraction: wallTriangles / (tris.length / 9),
  }
}

/** Triangle soup of a closed frustum about +Z — the cone tool's counterpart
 *  of cylinderMesh: tapered wall from radius1 at −length/2 up to radius2 at
 *  +length/2, plus flat end caps, with the rims kept exact so they weld. */
export function coneMesh(
  radius1: number,
  radius2: number,
  length: number,
  radial = 64,
  axial = 24,
  noise = 0,
  seed = 11,
): { positions: Float32Array; wallFraction: number } {
  const rand = mulberry32(seed)
  const z0 = -length / 2

  const grid: P3[][] = []
  for (let j = 0; j <= axial; j++) {
    const row: P3[] = []
    const z = z0 + (length * j) / axial
    const rz = radius1 + ((radius2 - radius1) * j) / axial
    for (let k = 0; k < radial; k++) {
      const a = (k / radial) * 2 * Math.PI
      const rim = j === 0 || j === axial
      const r = rz + (noise > 0 && !rim ? gaussian(rand) * noise : 0)
      row.push([Math.cos(a) * r, Math.sin(a) * r, z])
    }
    grid.push(row)
  }

  const tris: number[] = []
  for (let j = 0; j < axial; j++) {
    for (let k = 0; k < radial; k++) {
      const k2 = (k + 1) % radial
      quad(tris, grid[j][k], grid[j][k2], grid[j + 1][k2], grid[j + 1][k])
    }
  }
  const wallTriangles = tris.length / 9

  for (const j of [0, axial]) {
    const z = grid[j][0][2]
    const hub: P3 = [0, 0, z]
    for (let k = 0; k < radial; k++) {
      const k2 = (k + 1) % radial
      if (j === 0) tris.push(...hub, ...grid[j][k2], ...grid[j][k])
      else tris.push(...hub, ...grid[j][k], ...grid[j][k2])
    }
  }

  return {
    positions: Float32Array.from(tris),
    wallFraction: wallTriangles / (tris.length / 9),
  }
}

/** Triangle soup of an axis-aligned box, each face a grid so region growing
 *  has somewhere to grow. Noise is applied along each face's own normal, but
 *  not on the face borders — those stay exact so the six faces weld into one
 *  closed mesh and a plane fit has edges it must stop at. */
export function boxMesh(size: number, grid = 20, noise = 0, seed = 13): Float32Array {
  const rand = mulberry32(seed)
  const h = size / 2
  const tris: number[] = []
  // Each face as (origin, edge u, edge v), wound outward — the face normal is
  // cross(u, v), so the order of the two edges is what points a face out of
  // the solid rather than into it.
  const faces: [P3, P3, P3][] = [
    [[-h, -h, h], [1, 0, 0], [0, 1, 0]],
    [[-h, -h, -h], [0, 1, 0], [1, 0, 0]],
    [[h, -h, -h], [0, 1, 0], [0, 0, 1]],
    [[-h, -h, -h], [0, 0, 1], [0, 1, 0]],
    [[-h, h, -h], [0, 0, 1], [1, 0, 0]],
    [[-h, -h, -h], [1, 0, 0], [0, 0, 1]],
  ]
  for (const [o, eu, ev] of faces) {
    const nrm = normalize(cross(eu, ev))
    const verts: P3[][] = []
    for (let i = 0; i <= grid; i++) {
      const row: P3[] = []
      for (let j = 0; j <= grid; j++) {
        const a = (i / grid) * size
        const b = (j / grid) * size
        const border = i === 0 || j === 0 || i === grid || j === grid
        const d = noise > 0 && !border ? gaussian(rand) * noise : 0
        row.push([
          o[0] + a * eu[0] + b * ev[0] + d * nrm[0],
          o[1] + a * eu[1] + b * ev[1] + d * nrm[1],
          o[2] + a * eu[2] + b * ev[2] + d * nrm[2],
        ])
      }
      verts.push(row)
    }
    for (let i = 0; i < grid; i++) {
      for (let j = 0; j < grid; j++) {
        quad(tris, verts[i][j], verts[i + 1][j], verts[i + 1][j + 1], verts[i][j + 1])
      }
    }
  }
  return Float32Array.from(tris)
}

export function allIndices(n: number): Uint32Array {
  const idx = new Uint32Array(n)
  for (let i = 0; i < n; i++) idx[i] = i
  return idx
}

/** Subdivided icosahedron on a sphere of the given radius, with optional
 *  radial noise — a small synthetic scan of a ball. */
export function icosphere(
  subdivisions: number,
  radius: number,
  noise = 0,
  seed = 7,
): { positions: Float32Array; indices: Uint32Array } {
  const t = (1 + Math.sqrt(5)) / 2
  let verts: number[][] = [
    [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
    [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
    [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
  ].map((v) => normalize(v))
  let faces: number[][] = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ]

  for (let s = 0; s < subdivisions; s++) {
    const midCache = new Map<string, number>()
    const midpoint = (a: number, b: number): number => {
      const key = a < b ? `${a}_${b}` : `${b}_${a}`
      const hit = midCache.get(key)
      if (hit !== undefined) return hit
      const m = normalize([
        (verts[a][0] + verts[b][0]) / 2,
        (verts[a][1] + verts[b][1]) / 2,
        (verts[a][2] + verts[b][2]) / 2,
      ])
      verts.push(m)
      midCache.set(key, verts.length - 1)
      return verts.length - 1
    }
    const next: number[][] = []
    for (const [a, b, c] of faces) {
      const ab = midpoint(a, b)
      const bc = midpoint(b, c)
      const ca = midpoint(c, a)
      next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca])
    }
    faces = next
  }

  const rand = mulberry32(seed)
  const positions = new Float32Array(verts.length * 3)
  for (let i = 0; i < verts.length; i++) {
    const r = radius + (noise > 0 ? gaussian(rand) * noise : 0)
    positions[i * 3] = verts[i][0] * r
    positions[i * 3 + 1] = verts[i][1] * r
    positions[i * 3 + 2] = verts[i][2] * r
  }
  const indices = new Uint32Array(faces.length * 3)
  for (let i = 0; i < faces.length; i++) {
    indices[i * 3] = faces[i][0]
    indices[i * 3 + 1] = faces[i][1]
    indices[i * 3 + 2] = faces[i][2]
  }
  return { positions, indices }
}

function normalize(v: number[]): [number, number, number] {
  const l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2])
  return [v[0] / l, v[1] / l, v[2] / l]
}

function cross(a: number[], b: number[]): [number, number, number] {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ]
}

/** One turn of the event loop. */
export const tick = () => new Promise((resolve) => setTimeout(resolve, 0))

/** Edges bounding exactly two triangles, counted on the welded index buffer —
 *  a hole or a crack shows up as a count of one. */
/** How many edges of a triangle mesh do not have exactly two triangles. */
export function openEdgeCount(indices: Uint32Array): number {
  const seen = new Map<string, number>()
  for (let t = 0; t < indices.length; t += 3) {
    for (let e = 0; e < 3; e++) {
      const a = indices[t + e]
      const b = indices[t + ((e + 1) % 3)]
      const key = a < b ? `${a}_${b}` : `${b}_${a}`
      seen.set(key, (seen.get(key) ?? 0) + 1)
    }
  }
  let open = 0
  for (const n of seen.values()) if (n !== 2) open++
  return open
}

/** Directions turned by a pose's rotation, into a new array. */
export function rotated(normals: Float32Array, pose: Rigid): Float32Array {
  const out = new Float32Array(normals.length)
  const r = pose.r
  for (let v = 0; v < normals.length; v += 3) {
    const x = normals[v], y = normals[v + 1], z = normals[v + 2]
    out[v] = r[0] * x + r[1] * y + r[2] * z
    out[v + 1] = r[3] * x + r[4] * y + r[5] * z
    out[v + 2] = r[6] * x + r[7] * y + r[8] * z
  }
  return out
}

/** The furthest any point of the part ends up from where the other transform
 *  would have put it, in mm. */
/** How far apart two poses put any of the points, at the worst. */
export function poseError(a: Rigid, b: Rigid, positions: Float32Array): number {
  const pa = new Float64Array(3)
  const pb = new Float64Array(3)
  let worst = 0
  for (let v = 0; v < positions.length; v += 3) {
    rigidApply(a, positions[v], positions[v + 1], positions[v + 2], pa)
    rigidApply(b, positions[v], positions[v + 1], positions[v + 2], pb)
    worst = Math.max(worst, Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]))
  }
  return worst
}

/** A vector scaled to unit length. */
export function unit(v: Vec3): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2])
  return [v[0] / l, v[1] / l, v[2] / l]
}

/** A paraboloid z = ρ²/4f out to `radius` about Z, opening along +Z, as a
 *  triangle soup on a polar grid; with `skirt` a flat annulus that wide
 *  round its rim, at the rim's height — what a fit must stop at. */
export function paraboloidSoup(f: number, radius: number, { skirt = 0, rings = 40, segments = 96 } = {}): Float32Array {
  const rimZ = (radius * radius) / (4 * f)
  const at = (rho: number, th: number): [number, number, number] => [rho * Math.cos(th), rho * Math.sin(th), rho <= radius ? (rho * rho) / (4 * f) : rimZ]
  const rhos: number[] = []
  for (let i = 0; i <= rings; i++) rhos.push((radius * i) / rings)
  if (skirt > 0) for (let i = 1; i <= 6; i++) rhos.push(radius + (skirt * i) / 6)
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

/** A height field z = fn(x, y) over [−R, R]² as a triangle soup on an n × n
 *  grid, a deterministic ripple of amplitude `noise` added to z. */
export function heightFieldSoup(fn: (x: number, y: number) => number, R: number, n = 60, noise = 0): Float32Array {
  const P = (i: number, j: number): [number, number, number] => {
    const x = -R + (2 * R * i) / n, y = -R + (2 * R * j) / n
    return [x, y, fn(x, y) + noise * Math.sin(i * 12.9 + j * 78.2) * 0.5]
  }
  const tris: number[] = []
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1)
      tris.push(...a, ...b, ...c, ...a, ...c, ...d)
    }
  }
  return Float32Array.from(tris)
}
