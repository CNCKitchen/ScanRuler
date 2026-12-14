// SPDX-License-Identifier: AGPL-3.0-only
// Hole size by a boolean: the bore made another diameter by taking material
// away or adding it, rather than by moving its wall (core/bores). A hole
// opened up, or a boss shrunk, has a tube cut out of the part between its
// old round and the new one; a hole closed down, or a boss grown, has one
// added. The surface round the bore is not moved at all: what the cut or the
// added material meets, it meets as a solid would — a chamfer round the hole
// is cut back to the new wall, a fillet at a boss's foot left standing where
// the boss was.
//
// A bore exported from CAD as a polygon gets a polygon again: as many sides,
// turned the same way, its corners on the new circle — so a hole opened up
// leaves no slivers of the old facets behind, and a boss shrunk none of its
// old corners. A scan's — or a CAD hole another solid was cut through, with
// vertices on its flats — a round of a hundredth of a millimetre's chord at
// the least, its triangles about as large as the wall's round it, so the
// wall reads as the mesh's own and is found again.
//
// Along its axis the tube ends where the wall does, all the way round: a
// hole running out into a slanting or curved face ends further along on one
// side than the other, and the tube's end follows the wall's rim, carried in
// from it to the new round along the face it meets. At an end where the part
// is open past the wall — a through hole's face, a boss's top — a cut runs on
// past it, so it cuts clean through; at an end where the part goes on — a
// blind hole's floor, the face a boss stands on — material added runs a
// little into it, so it joins. The other way round each stops at the rim: a
// blind hole is not deepened, a boss not made taller, and a hole made
// smaller does not stick out of the face it opens in. A wall that goes only
// part of the way round has the tube only where the wall is.
//
// The boolean itself is core/boolean's (Manifold): the mesh must be closed.

import type { Manifold, ManifoldToplevel } from 'manifold-3d'
import type { Vec3 } from '../../../src/core/types'
import { orthoBasis } from '../../../src/core/fit/linalg'
import { MessageError } from '../../../src/i18n'
import { msg } from '../words'
import { booleanMesh, type BooleanReport } from './boolean'
import { findBores, pickBore, type Bore, type BorePick, type BoreReport, type BoresFound } from './bores'
import { compactEdit, type EditedMesh } from './edit'

/** The chord a scan's bore is rounded to, mm. */
const CHORD_MM = 0.01
/** The most sides a round is given, and the fewest. */
const SIDES_MOST = 720
const SIDES_LEAST = 48
/** The steepest a face met at a wall's rim is carried in at: along the
 *  axis, per mm out from it. A face steeper still is taken as level. */
const SLOPE_MOST = 3
/** A gap in a wall's rim no wider than this, degrees, is taken as wall: a
 *  scan's own holes, a needle missing from its rim. */
const GAP_DEG = 12

/** A bore's frame: its axis, two directions square to it, and — a CAD
 *  polygon's — how many sides it has and the angle of a corner. */
interface Frame {
  k: number
  bore: Bore
  u: Vec3
  v: Vec3
  sides: number | null
  phase: number
  /** The wall's mean edge, mm: what a scan's new wall is meshed at. */
  edge: number
}

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** An angle brought into (−π, π]. */
const wrap = (t: number) => t - 2 * Math.PI * Math.ceil((t - Math.PI) / (2 * Math.PI))

/** A point's place in a bore's frame: angle round the axis, distance from
 *  it, and how far along it from the bore's middle. */
function polar(positions: Float32Array, w: number, bore: Bore, u: Vec3, v: Vec3) {
  const dx = positions[w * 3] - bore.center[0], dy = positions[w * 3 + 1] - bore.center[1], dz = positions[w * 3 + 2] - bore.center[2]
  const x = dx * u[0] + dy * u[1] + dz * u[2]
  const y = dx * v[0] + dy * v[1] + dz * v[2]
  return { t: Math.atan2(y, x), rho: Math.hypot(x, y), z: dx * bore.axis[0] + dy * bore.axis[1] + dz * bore.axis[2] }
}

/** The bore `pick` names on this mesh, in its frame. */
function frameOf(positions: Float32Array, indices: Uint32Array, found: BoresFound, pick: BorePick): Frame {
  const k = pickBore(found.bores, pick)
  if (k < 0) throw new MessageError(msg('mesh.bore.error.none'))
  const bore = found.bores[k]
  const a = bore.axis
  const [u0] = orthoBasis(a)
  const u: Vec3 = [u0[0], u0[1], u0[2]]
  const v = cross(a, u)
  const seen = new Set<number>()
  const pts: { t: number; rho: number }[] = []
  let edges = 0
  let rhoMax = 0
  for (let i = found.offsets[k]; i < found.offsets[k + 1]; i++) {
    for (let c = 0; c < 3; c++) {
      const p = indices[found.walls[i] * 3 + c] * 3, q = indices[found.walls[i] * 3 + ((c + 1) % 3)] * 3
      edges += Math.hypot(positions[q] - positions[p], positions[q + 1] - positions[p + 1], positions[q + 2] - positions[p + 2])
      const w = indices[found.walls[i] * 3 + c]
      if (seen.has(w)) continue
      seen.add(w)
      const { t, rho } = polar(positions, w, bore, u, v)
      pts.push({ t, rho })
      rhoMax = Math.max(rhoMax, rho)
    }
  }
  const edge = edges / Math.max(1, 3 * (found.offsets[k + 1] - found.offsets[k]))
  const polygon = bore.sweep >= 359 ? polygonOf(pts, rhoMax) : null
  return { k, bore, u, v, sides: polygon?.sides ?? null, phase: polygon?.phase ?? 0, edge }
}

/** The polygon CAD exported, from its wall's vertices round the axis: every
 *  one a corner, on one round and evenly spaced. Null for a wall that is not
 *  one — a scan's, or a hole another solid was cut through, with vertices on
 *  its flats where that solid met it: kept as that polygon, its new wall
 *  would be crossed between corners by the faces round it, and the next
 *  survey reads such a wall as no round at all. Given a round, it is. */
function polygonOf(pts: { t: number; rho: number }[], rhoMax: number): { sides: number; phase: number } | null {
  // A mesh written in six figures holds a corner to about a ten-thousandth.
  const tol = Math.max(2e-4, 1e-4 * rhoMax)
  if (pts.some((p) => p.rho < rhoMax - tol)) return null
  const corners: number[] = []
  for (const t of pts.map((p) => p.t).sort((p, q) => p - q)) if (corners.length === 0 || t - corners[corners.length - 1] > 1e-4) corners.push(t)
  if (corners.length > 1 && corners[0] + 2 * Math.PI - corners[corners.length - 1] <= 1e-4) corners.pop()
  const n = corners.length
  if (n < 3 || n > SIDES_MOST) return null
  const step = (2 * Math.PI) / n
  for (let i = 0; i < n; i++) {
    const next = i + 1 < n ? corners[i + 1] : corners[0] + 2 * Math.PI
    if (Math.abs(next - corners[i] - step) > 0.02 * step) return null
  }
  return { sides: n, phase: corners[0] }
}

/** Where a wall ends at an angle round its axis: how far along the axis
 *  from the bore's middle, at what distance from it, and the face met there
 *  — its slope out from the axis, along it. */
interface RimAt {
  z: number
  rho: number
  slope: number
}

/** The face met at a rim, carried in or out to `R` from the axis. */
const along = (rim: RimAt, R: number) => rim.z + rim.slope * (R - rim.rho)

/**
 * A wall's rims, at each of `columns` angles round its axis: [the end
 * against the axis, the end along it][column], null where the wall is not.
 * A rim is the wall's edges that only one of its triangles has; at an angle
 * the wall runs from the lowest of them there to the highest — not each end
 * by its side of the bore's middle: a hole running out into a steep slant
 * has its mouth's rim come down past the middle on one side.
 */
function rimsOf(positions: Float32Array, indices: Uint32Array, found: BoresFound, f: Frame, columns: number[]): (RimAt | null)[][] {
  const { bore, u, v } = f
  const a = bore.axis
  const vertexCount = positions.length / 3
  const key = (p: number, q: number) => (p < q ? p * vertexCount + q : q * vertexCount + p)
  const wall = new Set<number>()
  const uses = new Map<number, number>()
  for (let i = found.offsets[f.k]; i < found.offsets[f.k + 1]; i++) {
    const t = found.walls[i]
    wall.add(t)
    for (let c = 0; c < 3; c++) {
      const e = key(indices[t * 3 + c], indices[t * 3 + ((c + 1) % 3)])
      uses.set(e, (uses.get(e) ?? 0) + 1)
    }
  }
  // The face across each of the rim's edges, by its normal.
  const across = new Map<number, Vec3 | null>()
  for (const [e, n] of uses) if (n === 1) across.set(e, null)
  for (let t = 0; t < indices.length / 3; t++) {
    if (wall.has(t)) continue
    for (let c = 0; c < 3; c++) {
      const e = key(indices[t * 3 + c], indices[t * 3 + ((c + 1) % 3)])
      if (across.get(e) !== null) continue
      const p = indices[t * 3] * 3, q = indices[t * 3 + 1] * 3, r = indices[t * 3 + 2] * 3
      const n = cross(
        [positions[q] - positions[p], positions[q + 1] - positions[p + 1], positions[q + 2] - positions[p + 2]],
        [positions[r] - positions[p], positions[r + 1] - positions[p + 1], positions[r + 2] - positions[p + 2]],
      )
      const l = Math.hypot(n[0], n[1], n[2])
      if (l > 0) across.set(e, [n[0] / l, n[1] / l, n[2] / l])
    }
  }
  interface Edge {
    t0: number
    span: number
    z0: number
    z1: number
    rho0: number
    rho1: number
    n: Vec3 | null
  }
  const edges: Edge[] = []
  for (let i = found.offsets[f.k]; i < found.offsets[f.k + 1]; i++) {
    const t = found.walls[i]
    for (let c = 0; c < 3; c++) {
      const p = indices[t * 3 + c], q = indices[t * 3 + ((c + 1) % 3)]
      const e = key(p, q)
      if (uses.get(e) !== 1) continue
      const P = polar(positions, p, bore, u, v), Q = polar(positions, q, bore, u, v)
      const span = wrap(Q.t - P.t)
      // An edge along the axis — where a wall that is not whole stops — is
      // no rim.
      if (Math.abs(span) < 1e-9 || Math.abs(Q.z - P.z) > SLOPE_MOST * Math.max(P.rho, Q.rho) * Math.abs(span)) continue
      edges.push({ t0: P.t, span, z0: P.z, z1: Q.z, rho0: P.rho, rho1: Q.rho, n: across.get(e) ?? null })
    }
  }
  const lows: (RimAt | null)[] = []
  const highs: (RimAt | null)[] = []
  for (const theta of columns) {
    let low: RimAt | null = null
    let high: RimAt | null = null
    let crossings = 0
    for (const e of edges) {
      const l = wrap(theta - e.t0) / e.span
      if (!(l >= -1e-9 && l <= 1 + 1e-9)) continue
      const z = e.z0 + l * (e.z1 - e.z0)
      crossings++
      if (low && high && z > low.z && z < high.z) continue
      let slope = 0
      if (e.n) {
        const dir: Vec3 = [0, 1, 2].map((c) => Math.cos(theta) * u[c] + Math.sin(theta) * v[c]) as Vec3
        const na = dot(e.n, a)
        if (Math.abs(na) > 1e-6) slope = -dot(e.n, dir) / na
        if (!(Math.abs(slope) <= SLOPE_MOST)) slope = 0
      }
      const at = { z, rho: e.rho0 + l * (e.rho1 - e.rho0), slope }
      if (!low || z < low.z) low = at
      if (!high || z > high.z) high = at
    }
    // A rim crossed once is the wall's edge, not a span of it.
    const span = crossings >= 2 && low && high && high.z > low.z
    lows.push(span ? low : null)
    highs.push(span ? high : null)
  }
  return [lows, highs]
}

/** Ray parity: whether a point is inside the closed mesh. */
function inside(positions: Float32Array, indices: Uint32Array, p: Vec3): boolean {
  // A direction no face of a part is likely to run along.
  const d: Vec3 = [0.5773, 0.5774, 0.5773]
  let hits = 0
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] * 3, b = indices[t + 1] * 3, c = indices[t + 2] * 3
    const e1x = positions[b] - positions[a], e1y = positions[b + 1] - positions[a + 1], e1z = positions[b + 2] - positions[a + 2]
    const e2x = positions[c] - positions[a], e2y = positions[c + 1] - positions[a + 1], e2z = positions[c + 2] - positions[a + 2]
    const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x
    const det = e1x * px + e1y * py + e1z * pz
    if (Math.abs(det) < 1e-15) continue
    const sx = p[0] - positions[a], sy = p[1] - positions[a + 1], sz = p[2] - positions[a + 2]
    const uu = (sx * px + sy * py + sz * pz) / det
    if (uu < 0 || uu > 1) continue
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x
    const vv = (d[0] * qx + d[1] * qy + d[2] * qz) / det
    if (vv < 0 || uu + vv > 1) continue
    if ((e2x * qx + e2y * qy + e2z * qz) / det > 0) hits++
  }
  return hits % 2 === 1
}

/**
 * A tube round the z axis, from `inner` out to `outer`, its corners at
 * `columns` angles, ending at each angle where `ends(column, end, R)` says
 * at distance R out — inner, `mid` and outer — and cut along its length
 * into `levels` spans. Closed and turned outward; as vertices and triangles.
 */
function tube(columns: number[], inner: number, mid: number, outer: number, levels: number, ends: (j: number, end: 0 | 1, R: number) => number) {
  const n = columns.length
  const L = levels
  const positions = new Float32Array((2 * n * (L + 1) + 2 * n) * 3)
  const put = (i: number, R: number, t: number, z: number) => {
    positions[i * 3] = R * Math.cos(t)
    positions[i * 3 + 1] = R * Math.sin(t)
    positions[i * 3 + 2] = z
  }
  const vIn = (j: number, k: number) => j * (L + 1) + k
  const vOut = (j: number, k: number) => n * (L + 1) + j * (L + 1) + k
  const vMid = (j: number, end: 0 | 1) => 2 * n * (L + 1) + end * n + j
  const gap = 1e-4
  for (let j = 0; j < n; j++) {
    const t = columns[j]
    for (const [R, at] of [
      [inner, vIn],
      [outer, vOut],
    ] as const) {
      const lo = ends(j, 0, R)
      const hi = Math.max(ends(j, 1, R), lo + gap)
      for (let k = 0; k <= L; k++) put(at(j, k), R, t, lo + ((hi - lo) * k) / L)
    }
    const lo = ends(j, 0, mid)
    put(vMid(j, 0), mid, t, lo)
    put(vMid(j, 1), mid, t, Math.max(ends(j, 1, mid), lo + gap))
  }
  const tris: number[] = []
  for (let j = 0; j < n; j++) {
    const j1 = (j + 1) % n
    for (let k = 0; k < L; k++) {
      tris.push(vOut(j, k), vOut(j1, k), vOut(j1, k + 1), vOut(j, k), vOut(j1, k + 1), vOut(j, k + 1))
      tris.push(vIn(j, k), vIn(j1, k + 1), vIn(j1, k), vIn(j, k), vIn(j, k + 1), vIn(j1, k + 1))
    }
    const iH = vIn(j, L), iH1 = vIn(j1, L), mH = vMid(j, 1), mH1 = vMid(j1, 1), oH = vOut(j, L), oH1 = vOut(j1, L)
    tris.push(iH, mH, mH1, iH, mH1, iH1, mH, oH, oH1, mH, oH1, mH1)
    const iL = vIn(j, 0), iL1 = vIn(j1, 0), mL = vMid(j, 0), mL1 = vMid(j1, 0), oL = vOut(j, 0), oL1 = vOut(j1, 0)
    tris.push(iL, mL1, mL, iL, iL1, mL1, mL, oL1, oL, mL, mL1, oL1)
  }
  return { positions, indices: Uint32Array.from(tris) }
}

/**
 * `mesh` with every edge shorter than `tidy` that has a vertex the boolean
 * made at one end collapsed onto the other: where the new wall crosses the
 * part along one of its edges — a countersink faceted as the hole is, its
 * corners at the same angles — the crossing comes once from each face
 * either side, a few hundred-thousandths of a millimetre apart in a mesh
 * written to six figures, and the needles between the two are no shape
 * anyone made; they would read to the next survey as no wall at all. A
 * vertex the mesh had is never moved. An edge whose ends share more
 * neighbours than its two triangles' corners is let be: collapsing it would
 * pinch the surface.
 */
function collapseNeedles(mesh: EditedMesh, tidy: number): EditedMesh {
  const { positions, indices, vertexMap } = mesh
  const total = positions.length / 3
  const old = new Uint8Array(total)
  for (const w of vertexMap) if (w >= 0) old[w] = 1
  const tris = Array.from(indices)
  const alive = new Uint8Array(tris.length / 3).fill(1)
  const fans: Set<number>[] = Array.from({ length: total }, () => new Set<number>())
  for (let t = 0; t < alive.length; t++) for (let c = 0; c < 3; c++) fans[tris[t * 3 + c]].add(t)
  const neighbours = (w: number) => {
    const out = new Set<number>()
    for (const t of fans[w]) for (let c = 0; c < 3; c++) if (tris[t * 3 + c] !== w) out.add(tris[t * 3 + c])
    return out
  }
  const length = (p: number, q: number) => Math.hypot(positions[p * 3] - positions[q * 3], positions[p * 3 + 1] - positions[q * 3 + 1], positions[p * 3 + 2] - positions[q * 3 + 2])
  let collapsed = 0
  for (let pass = 0, changed = true; changed && pass < 8; pass++) {
    changed = false
    for (let t = 0; t < alive.length; t++) {
      if (!alive[t]) continue
      for (let c = 0; c < 3; c++) {
        let keep = tris[t * 3 + c]
        let gone = tris[t * 3 + ((c + 1) % 3)]
        if (old[gone]) [keep, gone] = [gone, keep]
        if (old[gone] || length(keep, gone) >= tidy) continue
        const both = [...fans[gone]].filter((s) => fans[keep].has(s))
        const corners = new Set<number>()
        for (const s of both) for (let k = 0; k < 3; k++) if (tris[s * 3 + k] !== keep && tris[s * 3 + k] !== gone) corners.add(tris[s * 3 + k])
        const a = neighbours(keep)
        let shared = 0
        for (const w of neighbours(gone)) if (w !== keep && a.has(w)) shared++
        if (shared !== corners.size) continue
        for (const s of both) {
          alive[s] = 0
          for (let k = 0; k < 3; k++) fans[tris[s * 3 + k]].delete(s)
        }
        for (const s of fans[gone]) {
          for (let k = 0; k < 3; k++) if (tris[s * 3 + k] === gone) tris[s * 3 + k] = keep
          fans[keep].add(s)
        }
        fans[gone].clear()
        collapsed++
        changed = true
        break
      }
    }
  }
  if (collapsed === 0) return mesh
  const kept: number[] = []
  for (let t = 0; t < alive.length; t++) if (alive[t]) kept.push(tris[t * 3], tris[t * 3 + 1], tris[t * 3 + 2])
  const again = compactEdit(positions, Uint32Array.from(kept), total)
  return { positions: again.positions, indices: again.indices, vertexMap: vertexMap.map((w) => (w >= 0 ? again.vertexMap[w] : -1)) }
}

/**
 * `mesh`'s triangles in the order the mesh had them, the ones the boolean
 * made first, and of those the new wall's (`onWall`, by its corners) first
 * of all. Manifold hands its result back in an order of its own, and the
 * next survey's seeds go in triangle order: taken in another, a hole the
 * edit never touched can read differently. And the new wall is seeded
 * before the faces round it: a countersink's seeds, failing, rule out the
 * wall they run on into.
 */
function inOrder(mesh: EditedMesh, before: Uint32Array, onWall: (p: Float32Array, a: number, b: number, c: number) => boolean): EditedMesh {
  const { indices, vertexMap } = mesh
  const n = mesh.positions.length / 3
  // The mesh's triangles by their corners, in the result's numbering.
  const was = new Map<number, [number, number][]>()
  for (let t = 0; t < before.length / 3; t++) {
    const c = [vertexMap[before[t * 3]], vertexMap[before[t * 3 + 1]], vertexMap[before[t * 3 + 2]]].sort((p, q) => p - q)
    if (c[0] < 0) continue
    const k = c[0] * n + c[1]
    const list = was.get(k)
    if (list) list.push([c[2], t])
    else was.set(k, [[c[2], t]])
  }
  const T = indices.length / 3
  const at = new Float64Array(T)
  const kept = new Uint8Array(before.length / 3)
  const made: number[] = []
  for (let t = 0; t < T; t++) {
    const c = [indices[t * 3], indices[t * 3 + 1], indices[t * 3 + 2]].sort((p, q) => p - q)
    const hit = was.get(c[0] * n + c[1])?.find(([third]) => third === c[2])
    if (hit) {
      at[t] = hit[1]
      kept[hit[1]] = 1
    } else made.push(t)
  }
  for (const t of made) at[t] = onWall(mesh.positions, indices[t * 3], indices[t * 3 + 1], indices[t * 3 + 2]) ? -2 : -1
  const order = Array.from({ length: T }, (_, t) => t).sort((p, q) => at[p] - at[q] || p - q)
  const sorted = new Uint32Array(indices.length)
  order.forEach((t, i) => sorted.set(indices.subarray(t * 3, t * 3 + 3), i * 3))
  return { ...mesh, indices: sorted }
}

/**
 * The mesh with the bore `pick` names made `diameter` across by a boolean —
 * see the top of the file. `found` is the survey of this very mesh, when
 * there is one at hand. Throws where the mesh is not closed, or the boolean
 * fails.
 */
export function resizeBoreBoolean(
  wasm: ManifoldToplevel,
  positions: Float32Array,
  indices: Uint32Array,
  vertexCount: number,
  pick: BorePick,
  diameter: number,
  found?: BoresFound,
): EditedMesh & { report: BoreReport & { boolean: BooleanReport } } {
  if (!(diameter > 0) || !Number.isFinite(diameter)) throw new MessageError(msg('mesh.bore.error.size'))
  const survey = found ?? findBores(positions, indices, vertexCount)
  const f = frameOf(positions, indices, survey, pick)
  const { bore, u, v } = f
  const a = bore.axis
  const r = bore.radius
  const to = diameter / 2
  if (Math.abs(to - r) <= 1e-6 * Math.max(1, r)) throw new MessageError(msg('mesh.bore.error.same'))
  const hole = bore.kind === 'hole'
  const grow = to > r
  // Cut for a hole opened up or a boss shrunk; added for the others.
  const cut = hole === grow
  const round = Math.max(to, r)
  const sides = f.sides ?? Math.min(SIDES_MOST, Math.max(SIDES_LEAST, Math.ceil(Math.PI / Math.acos(Math.max(-1, 1 - CHORD_MM / round))), Math.ceil((2 * Math.PI * round) / f.edge)))
  const columns = Array.from({ length: sides }, (_, i) => f.phase + (2 * Math.PI * i) / sides)
  // Past the old round far enough to take it in, faceted or rough: in from
  // it for a tube out to the new round, out from it for one in to it.
  const reach = Math.max(0.02 * r, 1e-3) + (f.sides ? r * (1 / Math.cos(Math.PI / f.sides) - 1) : 0.05 * r)
  const inner = grow ? r - Math.min(2 * reach, 0.5 * r) : to
  const outer = grow ? to : r + reach

  // The rims; a gap a scan left in one filled from its neighbours.
  const rims = rimsOf(positions, indices, survey, f, columns)
  const has = columns.map((_, j) => rims[0][j] !== null && rims[1][j] !== null)
  const stepDeg = 360 / sides
  const there = has.slice()
  for (let j = 0; j < sides; j++) {
    if (has[j]) continue
    let ahead = 0
    while (ahead < sides && !has[(j + ahead) % sides]) ahead++
    let back = 0
    while (back < sides && !has[(j - back - 1 + 2 * sides) % sides]) back++
    if (ahead < sides && (ahead + back) * stepDeg <= GAP_DEG) there[j] = true
  }
  const rim = (j: number, end: 0 | 1): RimAt => {
    for (let d = 0; d < sides; d++) {
      for (const jj of [(j + d) % sides, (j - d + sides) % sides]) {
        const x = rims[end][jj]
        if (x && has[jj]) return x
      }
    }
    return { z: (end ? 1 : -1) * (bore.length / 2), rho: r, slope: 0 }
  }
  const whole = there.every(Boolean) || !there.some(Boolean)

  // Each end: open past the wall, or the part goes on there — looked at
  // just past its rim, between the old round and the new.
  const past = Math.max(0.05 * r, 1e-3 * bore.length, 1e-3)
  const mid = (r + to) / 2
  const at = (t: number, R: number, z: number): Vec3 => [0, 1, 2].map((c) => bore.center[c] + R * Math.cos(t) * u[c] + R * Math.sin(t) * v[c] + z * a[c]) as Vec3
  const probes = has.map((x, j) => (x ? j : -1)).filter((j) => j >= 0)
  const looks = probes.length > 0 ? [1, 3, 5].map((i) => probes[Math.floor((i * probes.length) / 6)]) : [0, Math.floor(sides / 3), Math.floor((2 * sides) / 3)]
  const open = ([0, 1] as const).map((end) => {
    const s = end ? 1 : -1
    let out = 0
    for (const j of looks) if (!inside(positions, indices, at(columns[j], mid, along(rim(j, end), mid) + s * past))) out++
    return out >= 2
  })

  // A cut runs on through an open end, past the furthest of its rim. One
  // stopped follows the rim, carried in along the face met there to the new
  // round; out the other side of the old round it leans back from the face
  // — into the part where material is added, clear of it where it is cut.
  // Material added runs a little into the part where it goes on.
  const run = Math.max(0.25 * Math.max(r, to), 0.5)
  const sink = Math.max(1e-3, Math.min(0.05 * round, 0.1))
  const passive = grow ? inner : outer
  const furthest = ([0, 1] as const).map((end) => {
    const s = end ? 1 : -1
    let most = -Infinity
    for (let j = 0; j < sides; j++) for (const R of [inner, r, outer]) most = Math.max(most, s * along(rim(j, end), R))
    return s * (most + run)
  })
  const ends = (j: number, end: 0 | 1, R: number) => {
    const s = end ? 1 : -1
    if (cut && open[end]) return furthest[end]
    const z = along(rim(j, end), R)
    if (!cut && !open[end]) return z + s * sink
    return R === passive ? z - s * 0.5 * Math.abs(R - r) : z
  }
  // A CAD polygon's wall in one span, as CAD makes it; a scan's cut along
  // the axis too.
  let span = 0
  for (let j = 0; j < sides; j++) span += ends(j, 1, to) - ends(j, 0, to)
  const levels = f.sides ? 1 : Math.min(2000, Math.max(1, Math.round(span / sides / f.edge)))
  const shape = tube(columns, inner, r, outer, levels, ends)

  const made: Manifold[] = []
  let toolPositions: Float32Array
  let toolIndices: Uint32Array
  try {
    let solid = new wasm.Manifold(new wasm.Mesh({ numProp: 3, vertProperties: shape.positions, triVerts: shape.indices }))
    made.push(solid)
    if (!whole) {
      // Only where the wall is: the longest stretch of it round the axis.
      let best = 0
      let from = 0
      for (let j = 0; j < sides; j++) {
        if (!there[j] || there[(j - 1 + sides) % sides]) continue
        let n = 0
        while (n < sides && there[(j + n) % sides]) n++
        if (n > best) [best, from] = [n, j]
      }
      const t0 = columns[from] - Math.PI / sides
      const t1 = t0 + (2 * Math.PI * best) / sides
      const far = 2 * outer
      const fan: [number, number][] = [[0, 0]]
      const steps = Math.max(2, Math.ceil(((t1 - t0) * 180) / Math.PI / 5))
      for (let i = 0; i <= steps; i++) {
        const t = t0 + ((t1 - t0) * i) / steps
        fan.push([far * Math.cos(t), far * Math.sin(t)])
      }
      let lo = Infinity
      let hi = -Infinity
      for (let i = 2; i < shape.positions.length; i += 3) {
        lo = Math.min(lo, shape.positions[i])
        hi = Math.max(hi, shape.positions[i])
      }
      const prism = wasm.Manifold.extrude([fan], hi - lo + 2)
      made.push(prism)
      const wedge = prism.translate([0, 0, lo - 1])
      made.push(wedge)
      solid = solid.intersect(wedge)
      made.push(solid)
    }
    if (solid.status() !== 'NoError' || solid.isEmpty()) throw new MessageError(msg('mesh.boolean.error.failed', { why: solid.status() }))
    const mesh = solid.getMesh()
    const np = mesh.numProp
    const n = mesh.vertProperties.length / np
    toolPositions = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      const x = mesh.vertProperties[i * np], y = mesh.vertProperties[i * np + 1], z = mesh.vertProperties[i * np + 2]
      for (let c = 0; c < 3; c++) toolPositions[i * 3 + c] = bore.center[c] + x * u[c] + y * v[c] + z * a[c]
    }
    toolIndices = Uint32Array.from(mesh.triVerts)
  } finally {
    for (const m of made) m.delete()
  }

  // The needles a crossing leaves collapsed — see collapseNeedles — up to a
  // hundred-thousandth of the part's size.
  let size = 0
  for (let c = 0; c < 3; c++) {
    let lo = Infinity
    let hi = -Infinity
    for (let i = c; i < vertexCount * 3; i += 3) {
      lo = Math.min(lo, positions[i])
      hi = Math.max(hi, positions[i])
    }
    size = Math.max(size, hi - lo)
  }
  const joined = booleanMesh(wasm, { positions: positions.subarray(0, vertexCount * 3), indices, vertexCount }, [{ positions: toolPositions, indices: toolIndices }], cut ? 'subtract' : 'add')
  const tidy = Math.max(1e-4, 1e-5 * size)
  const offRound = (p: Float32Array, w: number) => {
    const dx = p[w * 3] - bore.center[0], dy = p[w * 3 + 1] - bore.center[1], dz = p[w * 3 + 2] - bore.center[2]
    const z = dx * a[0] + dy * a[1] + dz * a[2]
    const R = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - z * z))
    // On the new round, or a CAD polygon's edge between two corners on it.
    return f.sides ? R < to * Math.cos(Math.PI / f.sides) - 100 * tidy || R > to + 100 * tidy : Math.abs(R - to) > Math.max(100 * tidy, 0.02 * to)
  }
  const result = inOrder(collapseNeedles(joined, tidy), indices, (p, x, y, z) => !offRound(p, x) && !offRound(p, y) && !offRound(p, z))
  return {
    positions: result.positions,
    indices: result.indices,
    vertexMap: result.vertexMap,
    report: { kind: bore.kind, from: 2 * r, to: diameter, wall: 0, followed: 0, reach: 0, mode: 'boolean', boolean: joined.report },
  }
}
