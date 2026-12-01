// SPDX-License-Identifier: AGPL-3.0-only
// The part scaled, its walls kept printable: a model drawn at 1:10 printed at
// 1:40 is a quarter the size, and so is every wall of it — a 1.2 mm sheet
// comes out 0.3 mm, which no nozzle lays down. Smart scale scales the part
// and then thickens what the scale took under a limit back to the limit,
// and nothing else.
//
// Each wall is measured on the part as scaled, across each triangle: a ray
// from points on it straight into the material, to the far side where it
// faces back (thickness/thickness's ray). What the wall is to be:
//
//   - as the scale left it, if that is thick enough;
//   - the limit, if the scale took it under;
//   - as it was before the scale, if it was under the limit already — a
//     detail drawn thinner than the limit is not made thicker than it was,
//     and a wall a hair over the limit and one a hair under end alike.
//
// Which limit: the wall's, across a wall that stands, the top and bottom's
// across one that lies — a slicer lays walls down as perimeters and a lying
// sheet as layers, and the two limits are set apart for it. In between, the
// limit is between the two, by the square of the slope's sine and cosine.
//
// The growth is taken by the two faces of the wall, each moving out along
// its normal: half each — or, keeping the outside, by the face that is the
// more hidden of the two: how much of the sky each sees, over the whole
// smooth patch it is part of, the faces of a hollow's inside less than the
// outside's. A face moves no further than nearly half the gap in front of
// it, so two walls growing towards each other never meet; what it cannot
// take, the far face takes. A patch of one smooth surface whose walls read
// alike grows alike — a sheet's thickness reads a few hundredths apart from
// triangle to triangle, and would come out stepped.
//
// The growth itself is a solid of its own — each face that grows pushed out
// as a prism, made one on a grid (core/growthField) — joined to the scaled
// part with one boolean. The part keeps every triangle the growth does not
// cover exactly as the scale left it; what grows is as flat as the face it
// grew from, its edges within a fraction of the grid's cell of where they
// belong.

import * as THREE from 'three'
import { MeshBVH, SAH } from 'three-mesh-bvh'
import type { Vec3 } from '../../../src/core/types'
import type { ManifoldToplevel } from 'manifold-3d'
import type { MeshoptSimplifier as Simplifier } from 'meshoptimizer/simplifier'
import { booleanMesh, closedness } from './boolean'
import { growthSurface } from './growthField'
import { compactEdit, type EditedMesh } from './edit'
import { compactMesh } from './reduce'
import { across as acrossEdge, cornersOf } from './meshCorners'

/** Which face of a wall grows: both, half each, or the more hidden one — the
 *  outside keeps its shape. */
export type GrowSide = 'both' | 'hidden'

export interface SmartScaleSettings {
  /** The scale, a factor: 0.25 from 1:10 to 1:40. */
  factor: number
  /** The thinnest a standing wall ends, mm, as printed. */
  minWall: number
  /** The thinnest a lying one — a top or a bottom — ends, mm. */
  minTopBottom: number
  grow: GrowSide
  /** The point the part is scaled about; the middle of the bottom of its
   *  box when absent — it stays standing where it stood. */
  about?: Vec3
}

export interface SmartScaleReport {
  factor: number
  minWall: number
  minTopBottom: number
  grow: GrowSide
  /** Triangles of the part, and those thickened. */
  triangles: number
  thickened: number
  /** Triangles of walls under their limit before the scale, kept as thick as
   *  they were rather than brought to the limit. */
  keptThin: number
  /** Triangles of walls a narrow gap kept from reaching their limit, and the
   *  thinnest such a wall came out, mm — null when none. */
  short: number
  thinnest: number | null
  /** The thinnest wall the scale alone left, mm — null when nothing was
   *  thinner than the limits. */
  thinnestScaled: number | null
  /** How far the furthest face moved after the scale, mm. */
  maxMove: number
  /** The grid the growth was read on, mm — null when nothing grew. */
  cell: number | null
}

/** Rays from a face go no nearer than this share of the part's size — off
 *  the face they start on. */
const NEAR_SHARE = 1e-6

/** A far face must face back within 60° to be the other side of the wall
 *  — thickness's default. */
const FACING = Math.cos((60 * Math.PI) / 180)

/** What of the gap in front of a face stays open — this share of it, or
 *  two of the growth's grid cells, whichever is more: a gap narrower than
 *  the grid would close up on it. Each face of the gap may take half of the
 *  rest — the wall across may be growing too. */
const GAP_KEPT = 0.1
const GAP_CELLS = 2

/** Rays a face's sky is read by. */
const SKY_RAYS = 32

/** How sharply the more hidden face takes the growth: a share of the sky
 *  this much smaller than the far face's takes all of it, less a share in
 *  proportion. */
const HIDDEN_SPREAD = 0.2

/** Walls within this share of their limit are at it. */
const AT_LIMIT = 1e-3

/** Points on a triangle the wall is read at, in barycentric thirds: the
 *  middle, and halfway from it to each corner. */
const SAMPLES: readonly (readonly [number, number, number])[] = [
  [1 / 3, 1 / 3, 1 / 3],
  [2 / 3, 1 / 6, 1 / 6],
  [1 / 6, 2 / 3, 1 / 6],
  [1 / 6, 1 / 6, 2 / 3],
]

/** The limit a wall across this normal is held to: a standing wall's, a
 *  lying one's, and between them by the slope. */
export function limitAcross(nz: number, minWall: number, minTopBottom: number): number {
  const lying = nz * nz
  return minWall * (1 - lying) + minTopBottom * lying
}

/** How thick a wall the scale leaves `scaled` thick is to end, under the
 *  limit `limit`, scaled by `factor`: as it is, the limit, or as it was. */
export function wallTarget(scaled: number, factor: number, limit: number): number {
  return Math.max(scaled, Math.min(scaled / factor, limit))
}

/**
 * The part scaled by `settings.factor`, each wall it took under its limit
 * thickened back to it as the top of this file says. Every vertex and
 * triangle is kept.
 */
export function smartScaleMesh(
  wasm: ManifoldToplevel,
  positions: Float32Array,
  indices: Uint32Array,
  vertexCount: number,
  settings: SmartScaleSettings,
  simplifier: typeof Simplifier | null,
  onProgress?: (text: string) => void,
): EditedMesh & { report: SmartScaleReport } {
  const { factor, minWall, minTopBottom, grow } = settings
  if (!(factor > 0) || !Number.isFinite(factor)) throw new Error('The scale must be more than zero.')
  if (!(minWall >= 0) || !(minTopBottom >= 0)) throw new Error('The thinnest wall must not be less than zero.')
  const about = settings.about ?? footOf(positions, vertexCount)
  const triangles = indices.length / 3

  onProgress?.('Scaling the part…')
  const scaled = new Float32Array(vertexCount * 3)
  let lo = Infinity, hi = -Infinity
  for (let v = 0; v < vertexCount; v++) {
    for (let k = 0; k < 3; k++) {
      const x = about[k] + (positions[v * 3 + k] - about[k]) * factor
      scaled[v * 3 + k] = x
      if (x < lo) lo = x
      if (x > hi) hi = x
    }
  }
  const size = Math.max(hi - lo, 1e-9)
  const near = size * NEAR_SHARE
  const reach = Math.max(minWall, minTopBottom)

  const normals = unitNormals(scaled, indices)
  const report: SmartScaleReport = {
    factor, minWall, minTopBottom, grow, triangles,
    thickened: 0, keptThin: 0, short: 0, thinnest: null, thinnestScaled: null, maxMove: 0, cell: null,
  }
  // Scaled up, or with no limit, every wall is as thick as it was or more.
  if (factor >= 1 || reach <= 0) return { ...compactEdit(scaled, indices.slice(), vertexCount), report }

  onProgress?.('Measuring the walls…')
  const bvh = faceIndex(scaled, indices)
  const ray = new THREE.Ray()
  const point = new THREE.Vector3()

  // Each face's wall, and how much it is to grow by.
  const need = new Float32Array(triangles)
  /** Where the ray from the face's middle comes out of the wall, and the
   *  face it comes out through — where the far face's side of the wall is
   *  read from. The wall itself is the thinnest of the face's samples, and
   *  that far in from the middle can stop short of the far face: a ray on
   *  from there would find the far face itself, and read the gap behind the
   *  wall as none. */
  const exit = new Float32Array(triangles)
  const farFace = new Int32Array(triangles).fill(-1)
  const across = new Float32Array(triangles).fill(NaN)
  for (let t = 0; t < triangles; t++) {
    const nx = normals[t * 3], ny = normals[t * 3 + 1], nz = normals[t * 3 + 2]
    if (nx === 0 && ny === 0 && nz === 0) continue
    let wall = Infinity
    let firstFace = -1
    for (const w of SAMPLES) {
      samplePoint(scaled, indices, t, w, point)
      ray.origin.copy(point)
      ray.direction.set(-nx, -ny, -nz)
      const d = shoot(bvh, ray, near, reach, FACING)
      if (w === SAMPLES[0] && d < Infinity) {
        exit[t] = d
        farFace[t] = lastFace
      }
      if (d < wall) {
        wall = d
        firstFace = lastFace
      }
    }
    if (wall === Infinity) continue
    if (farFace[t] < 0) {
      exit[t] = wall
      farFace[t] = firstFace
    }
    const limit = limitAcross(nz, minWall, minTopBottom)
    if (wall >= limit * (1 - AT_LIMIT)) continue
    across[t] = wall
    if (report.thinnestScaled === null || wall < report.thinnestScaled) report.thinnestScaled = wall
    const target = wallTarget(wall, factor, limit)
    if (wall / factor < limit) report.keptThin++
    if (target - wall > limit * AT_LIMIT) need[t] = target - wall
  }

  // The faces that grow, in patches of one smooth surface: a patch grows
  // as one, so it stays as smooth as it was.
  const patch = smoothPatches(indices, vertexCount, normals, need)

  // Which face of each wall takes how much: half each, or by how hidden
  // each is — how much of the sky it sees, over its whole patch, against
  // the patch across the wall, so the two faces of a wall share out the
  // whole of its growth between them.
  onProgress?.('Sharing the growth between the faces of each wall…')
  const own = new Float32Array(triangles).fill(0.5)
  const centre = new THREE.Vector3()
  const far = new THREE.Vector3()
  if (grow === 'hidden') {
    const sky = skyRays()
    const seen = new Float32Array(triangles)
    const sum = new Float64Array(triangles)
    const weight = new Float64Array(triangles)
    for (let t = 0; t < triangles; t++) {
      if (!(need[t] > 0)) continue
      samplePoint(scaled, indices, t, SAMPLES[0], centre)
      seen[t] = skyShare(bvh, ray, centre, normals[t * 3], normals[t * 3 + 1], normals[t * 3 + 2], sky, near, size)
      const area = faceArea(scaled, indices, t)
      sum[patch[t]] += area * seen[t]
      weight[patch[t]] += area
    }
    const patchSky = (t: number) => (weight[patch[t]] > 0 ? sum[patch[t]] / weight[patch[t]] : seen[t])
    for (let t = 0; t < triangles; t++) {
      if (!(need[t] > 0)) continue
      const u = farFace[t]
      let theirs: number
      if (u >= 0 && need[u] > 0) theirs = patchSky(u)
      else {
        // The far face does not grow — it is thick from its side: read
        // where the wall comes out.
        const nx = normals[t * 3], ny = normals[t * 3 + 1], nz = normals[t * 3 + 2]
        samplePoint(scaled, indices, t, SAMPLES[0], centre)
        far.set(centre.x - nx * exit[t], centre.y - ny * exit[t], centre.z - nz * exit[t])
        theirs = skyShare(bvh, ray, far, -nx, -ny, -nz, sky, near, size)
      }
      own[t] = Math.min(1, Math.max(0, 0.5 + (theirs - patchSky(t)) / (2 * HIDDEN_SPREAD)))
    }
  }

  // How far each face moves: its share, less what the gap in front of it
  // leaves no room for — which the far face takes, if it has the room.
  const thinnest = Math.min(...[minWall, minTopBottom].filter((x) => x > 0))
  const keep = GAP_CELLS * thinnest * CELL_SHARE
  const move = new Float32Array(triangles)
  const held = new Uint8Array(triangles)
  const room = new Float32Array(triangles)
  for (let t = 0; t < triangles; t++) {
    const n = need[t]
    if (!(n > 0)) continue
    const nx = normals[t * 3], ny = normals[t * 3 + 1], nz = normals[t * 3 + 2]
    samplePoint(scaled, indices, t, SAMPLES[0], centre)
    const wall = across[t]
    far.set(centre.x - nx * exit[t], centre.y - ny * exit[t], centre.z - nz * exit[t])
    const search = 2 * n + keep
    ray.origin.copy(centre)
    ray.direction.set(nx, ny, nz)
    const front = shoot(bvh, ray, near, search, FACING)
    ray.origin.copy(far)
    ray.direction.set(-nx, -ny, -nz)
    const behind = shoot(bvh, ray, near, search, FACING)
    // Read the same from both faces of the wall, so the two agree.
    const roomIn = (gap: number) => (gap === Infinity ? Infinity : Math.max(0, (gap - Math.max(GAP_KEPT * gap, keep)) / 2))
    const roomHere = roomIn(front)
    const roomThere = roomIn(behind)
    const wantHere = n * own[t]
    const wantThere = n - wantHere
    const here = Math.min(wantHere + Math.max(0, wantThere - roomThere), roomHere)
    const there = Math.min(wantThere + Math.max(0, wantHere - roomHere), roomThere)
    move[t] = here
    room[t] = roomHere
    if (here < wantHere * (1 - AT_LIMIT)) held[t] = 1
    report.thickened++
    if (here + there < n * (1 - AT_LIMIT)) {
      report.short++
      const got = wall + here + there
      if (report.thinnest === null || got < report.thinnest) report.thinnest = got
    }
  }
  evenOut(move, held, room, patch)

  if (report.thickened === 0) return { ...compactEdit(scaled, indices.slice(), vertexCount), report }

  // The growth is joined to the part with a boolean, which needs the part
  // closed: said before the growth is worked out, not after.
  const shut = closedness(indices, vertexCount)
  if (shut.open > 0 || shut.bad > 0) {
    const what = [
      shut.open > 0 ? `${shut.open.toLocaleString('en-US')} open edge${shut.open === 1 ? '' : 's'}` : '',
      shut.bad > 0 ? `${shut.bad.toLocaleString('en-US')} edge${shut.bad === 1 ? '' : 's'} shared by more than two triangles` : '',
    ].filter(Boolean)
    throw new Error(
      `${report.thickened.toLocaleString('en-US')} triangles' walls need thickening, and that needs the mesh closed — it has ${what.join(' and ')}. Close its holes with Fill holes first, or Wrap it.`,
    )
  }
  onProgress?.('Thickening the walls…')
  const sink = new Float32Array(triangles)
  for (let t = 0; t < triangles; t++) if (move[t] > 0) sink[t] = SINK_SHARE * across[t]
  const cell = growthCell(scaled, indices, move, sink, thinnest)
  const marched = growthSurface(scaled, indices, vertexCount, normals, move, sink, cell)
  report.cell = cell
  // Reduced to within a fraction of a cell of where the grid put it: a
  // slab's face is flat, and comes down to a few triangles.
  let growth: { positions: Float32Array; indices: Uint32Array } = marched
  if (simplifier && marched.indices.length > 0) {
    onProgress?.('Reducing the growth…')
    const [reduced] = simplifier.simplify(marched.indices, marched.positions, 3, 0, cell * REDUCE_SHARE, ['ErrorAbsolute'])
    if (reduced.length > 0) growth = compactMesh(marched.positions, reduced)
  }
  onProgress?.('Joining the growth to the part…')
  const subject = { positions: scaled, indices, vertexCount }
  let joined: ReturnType<typeof booleanMesh>
  try {
    joined = booleanMesh(wasm, subject, [{ ...growth, name: 'The growth' }], 'add', 'drop')
  } catch (e) {
    // A reduction that left the growth other than closed: the growth as
    // marched.
    if (growth === marched) throw e
    joined = booleanMesh(wasm, subject, [{ ...marched, name: 'The growth' }], 'add', 'drop')
  }
  for (let t = 0; t < triangles; t++) if (move[t] > report.maxMove) report.maxMove = move[t]
  const { report: _, ...edited } = joined
  return { ...edited, report }
}

/** A grown face's slab starts this share of its wall in under the face —
 *  into the part, so the join meets no face edge to edge. */
const SINK_SHARE = 0.25

/** The grid the growth is read on: this share of the thinnest limit — and
 *  coarser where the growth would take more points than MAX_POINTS. */
const CELL_SHARE = 1 / 10

/** The growth is reduced to within this share of a cell of the grid's
 *  surface — as Shell's inner wall is. */
const REDUCE_SHARE = 1 / 16
const MAX_POINTS = 40_000_000

/** The cell the growth is read on, for these faces growing this far. */
function growthCell(positions: Float32Array, indices: Uint32Array, move: Float32Array, sink: Float32Array, thinnest: number): number {
  let volume = 0
  const cell = thinnest * CELL_SHARE
  for (let t = 0; t < move.length; t++) {
    if (!(move[t] > 0)) continue
    const a = indices[t * 3] * 3, b = indices[t * 3 + 1] * 3, c = indices[t * 3 + 2] * 3
    const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2]
    const vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2]
    const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2
    volume += (area + move[t] * move[t]) * (move[t] + sink[t] + 6 * cell)
  }
  return Math.max(cell, Math.cbrt(volume / MAX_POINTS))
}

/** Faces of one smooth surface — turned less than this from the one beside
 *  them — grow as one patch. */
const PATCH_COS = Math.cos((30 * Math.PI) / 180)

/** A patch whose faces' moves differ by no more than this share of the
 *  largest moves all of them by the largest: the walls' readings scatter
 *  by a few hundredths across a sheet that is one thickness, and a step
 *  between each two triangles would show. */
const EVEN_SHARE = 0.25

/** Each growing face's patch — a number shared by every face it reaches
 *  across an edge without turning more than 30°, and no further — or −1. */
function smoothPatches(indices: Uint32Array, vertexCount: number, normals: Float32Array, need: Float32Array): Int32Array {
  const triangles = indices.length / 3
  const { offsets, corners } = cornersOf(indices, vertexCount)
  const patch = new Int32Array(triangles).fill(-1)
  const stack: number[] = []
  for (let seed = 0; seed < triangles; seed++) {
    if (!(need[seed] > 0) || patch[seed] >= 0) continue
    patch[seed] = seed
    stack.push(seed)
    while (stack.length > 0) {
      const t = stack.pop()!
      for (let k = 0; k < 3; k++) {
        const u = acrossEdge(indices[t * 3 + k], indices[t * 3 + ((k + 1) % 3)], indices, offsets, corners)
        if (u < 0 || patch[u] >= 0 || !(need[u] > 0)) continue
        const cos = normals[t * 3] * normals[u * 3] + normals[t * 3 + 1] * normals[u * 3 + 1] + normals[t * 3 + 2] * normals[u * 3 + 2]
        if (cos < PATCH_COS) continue
        patch[u] = seed
        stack.push(u)
      }
    }
  }
  return patch
}

/** Each patch's moves made its largest, where they differ by little — as
 *  far as the gap in front of each face leaves room; not a face a gap
 *  holds back already, which keeps its own. */
function evenOut(move: Float32Array, held: Uint8Array, room: Float32Array, patch: Int32Array): void {
  const most = new Map<number, number>()
  const least = new Map<number, number>()
  for (let t = 0; t < move.length; t++) {
    if (!(move[t] > 0) || held[t]) continue
    const p = patch[t]
    most.set(p, Math.max(most.get(p) ?? 0, move[t]))
    least.set(p, Math.min(least.get(p) ?? Infinity, move[t]))
  }
  for (let t = 0; t < move.length; t++) {
    if (!(move[t] > 0) || held[t]) continue
    const hi = most.get(patch[t])!
    if (hi - least.get(patch[t])! <= EVEN_SHARE * hi) move[t] = Math.min(hi, room[t])
  }
}

/** Each triangle's unit normal — a long thin one's too, which offset's
 *  geometry leaves without: a CAD face's fan is full of them, and each left
 *  out of the growth would be a slot in it. None for one with no area. */
function unitNormals(positions: Float32Array, indices: Uint32Array): Float32Array {
  const triangles = indices.length / 3
  const out = new Float32Array(triangles * 3)
  for (let t = 0; t < triangles; t++) {
    const a = indices[t * 3] * 3, b = indices[t * 3 + 1] * 3, c = indices[t * 3 + 2] * 3
    const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2]
    const vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2]
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    const len = Math.hypot(nx, ny, nz)
    const longest = Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz)
    if (!(len > NO_AREA * longest)) continue
    out[t * 3] = nx / len
    out[t * 3 + 1] = ny / len
    out[t * 3 + 2] = nz / len
  }
  return out
}

/** Twice a triangle's area under this share of its longest side squared:
 *  no area to speak of, nor a normal to trust. */
const NO_AREA = 1e-7

/** Triangle `t`'s area. */
function faceArea(positions: Float32Array, indices: Uint32Array, t: number): number {
  const a = indices[t * 3] * 3, b = indices[t * 3 + 1] * 3, c = indices[t * 3 + 2] * 3
  const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2]
  const vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2]
  return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2
}

/** The middle of the bottom of the part's box. */
function footOf(positions: Float32Array, vertexCount: number): Vec3 {
  const lo = [Infinity, Infinity, Infinity]
  const hi = [-Infinity, -Infinity, -Infinity]
  for (let v = 0; v < vertexCount; v++) {
    for (let k = 0; k < 3; k++) {
      const x = positions[v * 3 + k]
      if (x < lo[k]) lo[k] = x
      if (x > hi[k]) hi[k] = x
    }
  }
  return vertexCount > 0 ? [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]] : [0, 0, 0]
}

/** The point at barycentric `w` on triangle `t`, into `out`. */
function samplePoint(positions: Float32Array, indices: Uint32Array, t: number, w: readonly [number, number, number], out: THREE.Vector3): void {
  const a = indices[t * 3] * 3, b = indices[t * 3 + 1] * 3, c = indices[t * 3 + 2] * 3
  out.set(
    w[0] * positions[a] + w[1] * positions[b] + w[2] * positions[c],
    w[0] * positions[a + 1] + w[1] * positions[b + 1] + w[2] * positions[c + 1],
    w[0] * positions[a + 2] + w[1] * positions[b + 2] + w[2] * positions[c + 2],
  )
}

/** How many surfaces a ray passes edge-on before it gives up: thickness's
 *  own count. */
const FACING_ATTEMPTS = 4

/** A BVH over the mesh that leaves its triangles in their order — a hit's
 *  face is the mesh's own triangle number. */
function faceIndex(positions: Float32Array, indices: Uint32Array): MeshBVH {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setIndex(new THREE.BufferAttribute(indices, 1))
  // `indirect` keeps the index as it is; three-mesh-bvh 0.8's types leave
  // it out.
  const options = { strategy: SAH, maxLeafTris: 8, indirect: true }
  return new MeshBVH(geometry, options)
}

/** The face the last hit `shoot` found was on. */
let lastFace = -1

/** The distance to the first surface ahead within `far` — one facing the
 *  ray within `facing` (a cosine) unless that is negative — or Infinity;
 *  the face it is on into `lastFace`. */
function shoot(bvh: MeshBVH, ray: THREE.Ray, near: number, far: number, facing: number): number {
  let start = near
  lastFace = -1
  for (let attempt = 0; attempt < FACING_ATTEMPTS; attempt++) {
    const hit = bvh.raycastFirst(ray, THREE.DoubleSide, start, far)
    if (!hit) return Infinity
    lastFace = hit.faceIndex ?? -1
    if (facing < 0) return hit.distance
    const n = hit.face!.normal
    const square = Math.abs(n.x * ray.direction.x + n.y * ray.direction.y + n.z * ray.direction.z)
    if (square >= facing) return hit.distance
    start = hit.distance + near
  }
  return Infinity
}

/** The sky's rays about +Z, spread by the cosine — as a face lit evenly
 *  from all round would weigh them: three numbers each. */
function skyRays(): Float64Array {
  const out = new Float64Array(SKY_RAYS * 3)
  const golden = Math.PI * (3 - Math.sqrt(5))
  for (let k = 0; k < SKY_RAYS; k++) {
    const r = Math.sqrt((k + 0.5) / SKY_RAYS)
    const phi = k * golden
    out[k * 3] = r * Math.cos(phi)
    out[k * 3 + 1] = r * Math.sin(phi)
    out[k * 3 + 2] = Math.sqrt(Math.max(0, 1 - r * r))
  }
  return out
}

/** The share of the sky a point on a face facing (nx, ny, nz) sees: of the
 *  rays out of it, those that leave the part. */
function skyShare(
  bvh: MeshBVH,
  ray: THREE.Ray,
  from: THREE.Vector3,
  nx: number,
  ny: number,
  nz: number,
  sky: Float64Array,
  near: number,
  far: number,
): number {
  // Two directions square to the normal, and the rays turned onto it.
  const ux0 = Math.abs(nx) < 0.9 ? 1 : 0
  const uy0 = ux0 ? 0 : 1
  let ux = ny * 0 - nz * uy0
  let uy = nz * ux0 - nx * 0
  let uz = nx * uy0 - ny * ux0
  const ul = Math.hypot(ux, uy, uz)
  ux /= ul
  uy /= ul
  uz /= ul
  const wx = ny * uz - nz * uy, wy = nz * ux - nx * uz, wz = nx * uy - ny * ux
  ray.origin.copy(from)
  let open = 0
  for (let k = 0; k < SKY_RAYS; k++) {
    const a = sky[k * 3], b = sky[k * 3 + 1], c = sky[k * 3 + 2]
    ray.direction.set(a * ux + b * wx + c * nx, a * uy + b * wy + c * ny, a * uz + b * wz + c * nz)
    if (!bvh.raycastFirst(ray, THREE.DoubleSide, near, 2 * far)) open++
  }
  return open / SKY_RAYS
}
