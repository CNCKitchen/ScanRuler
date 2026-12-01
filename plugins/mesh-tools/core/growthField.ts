// SPDX-License-Identifier: AGPL-3.0-only
// What a part's faces grow by, as one closed solid: each face that grows
// pushed out along its normal as a slab, the slabs made one. Smart scale
// (core/smartScale) joins it to the part with one boolean.
//
// Made one on a grid rather than slab by slab in Manifold: thousands of
// slabs meeting face to face are the slowest case a boolean has, and its
// answer comes back cut into slivers along every face two of them share. On
// a grid the union of the pieces is the least of their distances, read
// point by point, and the surface where that crosses zero is marched once.
//
// The pieces, each bounded on every side, so none reaches where its face
// does not:
//
//   - A prism on each face that grows, as far out as it grows and sunk a
//     little into the part behind it, so its surface never lies on the
//     part's. Its sides stand square to the face on its edges. Over an edge
//     to a face that grows too it runs on a couple of cells: a side standing
//     inside the growth would pull the marched surface in along the seam —
//     the distances there are to the side, not to the growth's surface. A
//     little short of an edge to a face that does not grow, across a convex
//     edge — the rim of a sheet, which comes out thicker, not longer, and
//     whose rim face the prism does not lie on — and of any such face round
//     its corners, which a side run on would otherwise carry it past. A
//     little past an edge into a concave corner, into the part.
//   - A wedge along each convex edge between two faces that grow: the notch
//     their prisms leave, filled — round, as an offset rounds an edge, and
//     out to the line between the two prisms' tops where they grow by
//     different amounts. Cut square at the edge's ends.
//   - A ball at each corner every face round which grows, turned from each
//     other: the pit the wedges leave there.
//
// The grid is sparse: blocks of it are made where a piece reaches, so its
// size goes with the area that grows, not with the part's.

import { across, cornersOf } from './meshCorners'
import { emitter, Grow, TETS, tetSurface } from './marching'

/** Points along each side of one block of the sparse grid. */
const BLOCK = 8

/** A prism's side stops this share of a cell short of an edge to a face
 *  that does not grow, or goes this far past one into a concave corner. */
const INSET_SHARE = 0.5

/** How far, in cells, a prism runs on over a face beside it that grows
 *  too. */
const OVER = 2

/** Within this share of a cell of a plane is on it. */
const FLAT = 1e-3

/** The most planes a piece stops at round its corners. */
const MAX_STOPS = 24

/** Faces turned from each other by less than this leave no notch worth a
 *  wedge between their prisms. */
const NOTCH_COS = Math.cos((0.5 * Math.PI) / 180)

/** The grid points' distances, block by block; a point no piece reached is
 *  `far`. */
class SparseField {
  readonly blocks = new Map<number, Float32Array>()
  readonly bx: number
  readonly by: number
  constructor(
    readonly nx: number,
    readonly ny: number,
    readonly nz: number,
    readonly far: number,
  ) {
    this.bx = Math.ceil(nx / BLOCK)
    this.by = Math.ceil(ny / BLOCK)
  }
  get(i: number, j: number, k: number): number {
    const b = this.blocks.get(((i / BLOCK) | 0) + this.bx * (((j / BLOCK) | 0) + this.by * ((k / BLOCK) | 0)))
    return b ? b[(i % BLOCK) + BLOCK * ((j % BLOCK) + BLOCK * (k % BLOCK))] : this.far
  }
  lower(i: number, j: number, k: number, value: number): void {
    if (i < 0 || j < 0 || k < 0 || i >= this.nx || j >= this.ny || k >= this.nz) return
    const key = ((i / BLOCK) | 0) + this.bx * (((j / BLOCK) | 0) + this.by * ((k / BLOCK) | 0))
    let b = this.blocks.get(key)
    if (!b) {
      b = new Float32Array(BLOCK * BLOCK * BLOCK).fill(this.far)
      this.blocks.set(key, b)
    }
    const l = (i % BLOCK) + BLOCK * ((j % BLOCK) + BLOCK * (k % BLOCK))
    if (value < b[l]) b[l] = value
  }
}

/** The grid the growth was read on. */
export interface GrowthGrid {
  /** Cell, mm. */
  cell: number
  /** Its points a piece reached. */
  points: number
}

/**
 * The growth's surface, closed and facing out of it, marched on a grid of
 * `cell`: each face `t` with `out[t] > 0` grown that far along its unit
 * normal (`normals`), its prism sunk `sink[t]` behind it. `positions` and
 * `indices` are the part's mesh.
 */
export function growthSurface(
  positions: Float32Array,
  indices: Uint32Array,
  vertexCount: number,
  normals: Float32Array,
  out: Float32Array,
  sink: Float32Array,
  cell: number,
): { positions: Float32Array; indices: Uint32Array; grid: GrowthGrid } {
  const h = cell
  const triangles = indices.length / 3
  const inset = INSET_SHARE * h
  const { offsets, corners } = cornersOf(indices, vertexCount)
  const grows = (t: number) => t >= 0 && out[t] > 0
  const dot = (t: number, u: number) => normals[t * 3] * normals[u * 3] + normals[t * 3 + 1] * normals[u * 3 + 1] + normals[t * 3 + 2] * normals[u * 3 + 2]
  /** Whether the edge from `a` of face `t` to the face `u` across it turns
   *  away — convex: `u`'s corner off the edge lies behind `t`. */
  const convex = (t: number, u: number, a: number, b: number): boolean => {
    let o = indices[u * 3]
    for (let k = 0; k < 3; k++) if (indices[u * 3 + k] !== a && indices[u * 3 + k] !== b) o = indices[u * 3 + k]
    // Flat counts as convex: a face beside that does not grow, flush with
    // this one, is not to be grown over.
    return (
      (positions[o * 3] - positions[a * 3]) * normals[t * 3] +
        (positions[o * 3 + 1] - positions[a * 3 + 1]) * normals[t * 3 + 1] +
        (positions[o * 3 + 2] - positions[a * 3 + 2]) * normals[t * 3 + 2] <=
      FLAT * h
    )
  }
  /** The planes a piece on face `t` (and `u`, when one) stops at round its
   *  corner `v`: for each face there that does not grow and turns away from
   *  the piece's faces — the part's surface carries on there, the growth
   *  does not — the plane through `v` square to face `t` along it, a little
   *  short of `v`; one with the piece's own corners not behind it is not
   *  turned away, and none is taken. Into `planes`, four numbers each from
   *  `count`; how many there are after. */
  const cornerStops = (t: number, u: number, v: number, own: Float64Array, planes: Float64Array, count: number): number => {
    const vx = positions[v * 3], vy = positions[v * 3 + 1], vz = positions[v * 3 + 2]
    const n0 = normals[t * 3], n1 = normals[t * 3 + 1], n2 = normals[t * 3 + 2]
    for (let q = offsets[v]; q < offsets[v + 1] && count < MAX_STOPS; q++) {
      const f = (corners[q] / 3) | 0
      if (f === t || f === u || grows(f)) continue
      const g0 = normals[f * 3], g1 = normals[f * 3 + 1], g2 = normals[f * 3 + 2]
      if (g0 === 0 && g1 === 0 && g2 === 0) continue
      const along = g0 * n0 + g1 * n1 + g2 * n2
      let mx = g0 - along * n0, my = g1 - along * n1, mz = g2 - along * n2
      const len = Math.hypot(mx, my, mz)
      if (len < 1e-3) continue
      mx /= len
      my /= len
      mz /= len
      let behind = true
      for (let k = 0; k < own.length / 3 && behind; k++) {
        if ((own[k * 3] - vx) * g0 + (own[k * 3 + 1] - vy) * g1 + (own[k * 3 + 2] - vz) * g2 > FLAT * h) behind = false
        if ((own[k * 3] - vx) * mx + (own[k * 3 + 1] - vy) * my + (own[k * 3 + 2] - vz) * mz > FLAT * h) behind = false
      }
      if (!behind) continue
      planes[count * 4] = mx
      planes[count * 4 + 1] = my
      planes[count * 4 + 2] = mz
      planes[count * 4 + 3] = mx * vx + my * vy + mz * vz - inset
      count++
    }
    return count
  }

  // The grid's box: every growing face's reach, three cells round.
  const lo = [Infinity, Infinity, Infinity]
  const hi = [-Infinity, -Infinity, -Infinity]
  for (let t = 0; t < triangles; t++) {
    if (!grows(t)) continue
    const r = Math.max(out[t], sink[t]) + 3 * h
    for (let k = 0; k < 3; k++) {
      const v = indices[t * 3 + k] * 3
      for (let a = 0; a < 3; a++) {
        lo[a] = Math.min(lo[a], positions[v + a] - r)
        hi[a] = Math.max(hi[a], positions[v + a] + r)
      }
    }
  }
  // A grid point is never exactly on a plane drawn on round numbers.
  const o3 = [lo[0] - 0.381966 * h, lo[1] - 0.2763932 * h, lo[2] - 0.145898 * h]
  const counts = [0, 1, 2].map((a) => Math.ceil((hi[a] - o3[a]) / h) + 2)
  const [nx, ny, nz] = counts
  const far = 2 * h
  const field = new SparseField(nx, ny, nz, far)
  const at = (axis: number, g: number) => o3[axis] + g * h

  // ---- the prisms -----------------------------------------------------------------------
  const p = new Float64Array(9)
  const sideN = new Float64Array(9)
  const sideD = new Float64Array(3)
  const stop = new Float64Array(MAX_STOPS * 4)
  const poly = new Float64Array(16)
  const clip = new Float64Array(16)
  const g = [0, 0, 0]
  for (let t = 0; t < triangles; t++) {
    if (!grows(t)) continue
    for (let k = 0; k < 3; k++) {
      const v = indices[t * 3 + k] * 3
      p[k * 3] = positions[v]
      p[k * 3 + 1] = positions[v + 1]
      p[k * 3 + 2] = positions[v + 2]
    }
    const n0 = normals[t * 3], n1 = normals[t * 3 + 1], n2 = normals[t * 3 + 2]
    const planeD = n0 * p[0] + n1 * p[1] + n2 * p[2]
    const d = out[t]
    const s = Math.min(sink[t], d)
    // Each side's plane, square to the face through its edge, facing out
    // of the face — and where it stands off the edge. A side moved out
    // also takes the corners at its ends out, the further the sharper the
    // corner; how far the face is run on over its neighbours bounds that.
    let over = 0
    for (let k = 0; k < 3; k++) {
      const a = k * 3, b = ((k + 1) % 3) * 3
      const ex = p[b] - p[a], ey = p[b + 1] - p[a + 1], ez = p[b + 2] - p[a + 2]
      let mx = ey * n2 - ez * n1, my = ez * n0 - ex * n2, mz = ex * n1 - ey * n0
      const len = Math.hypot(mx, my, mz) || 1
      mx /= len
      my /= len
      mz /= len
      sideN[k * 3] = mx
      sideN[k * 3 + 1] = my
      sideN[k * 3 + 2] = mz
      const va = indices[t * 3 + k], vb = indices[t * 3 + ((k + 1) % 3)]
      const u = across(va, vb, indices, offsets, corners)
      const bent = u >= 0 && convex(t, u, va, vb)
      let shift: number
      if (grows(u)) {
        // Over the face beside, which grows too: past the edge, so no side
        // stands inside the growth to pull its surface in at the seam — as
        // far as it can go across a convex edge without standing proud of
        // the face beside's own prism by more than an eighth of a cell.
        const sin = Math.sqrt(Math.max(0, 1 - dot(t, u) ** 2))
        shift = bent && sin > 1e-6 ? Math.min(OVER * h, d * Math.tan(Math.asin(Math.min(1, sin)) / 2) + h / (8 * sin)) : OVER * h
      } else shift = bent || u < 0 ? -inset : inset
      sideD[k] = mx * p[a] + my * p[a + 1] + mz * p[a + 2] + shift
      if (shift > over) over = shift
    }
    let stops = 0
    if (over > 0) for (let k = 0; k < 3; k++) stops = cornerStops(t, -1, indices[t * 3 + k], p, stop, stops)
    // Walked along the axis the face is most square to: its columns over
    // the face's outline, each only as long as the prism is deep there.
    const an = [Math.abs(n0), Math.abs(n1), Math.abs(n2)]
    const az = an[0] >= an[1] && an[0] >= an[2] ? 0 : an[1] >= an[2] ? 1 : 2
    const ax = (az + 1) % 3, ay = (az + 2) % 3
    const nzA = [n0, n1, n2][az], nxA = [n0, n1, n2][ax], nyA = [n0, n1, n2][ay]
    const r = (OVER + 2) * h
    let ylo = Infinity, yhi = -Infinity
    for (let k = 0; k < 3; k++) {
      ylo = Math.min(ylo, p[k * 3 + ay])
      yhi = Math.max(yhi, p[k * 3 + ay])
    }
    const j0 = Math.max(0, Math.floor((ylo - r - o3[ay]) / h))
    const j1 = Math.min(counts[ay] - 1, Math.ceil((yhi + r - o3[ay]) / h))
    for (let jj = j0; jj <= j1; jj++) {
      const y = at(ay, jj)
      let m = 0
      for (let k = 0; k < 3; k++) {
        poly[m++] = p[k * 3 + ax]
        poly[m++] = p[k * 3 + ay]
      }
      let c = clipBand(poly, 3, y - r, 1, clip)
      c = clipBand(clip, c, -(y + r), -1, poly)
      if (c === 0) continue
      let xlo = Infinity, xhi = -Infinity
      for (let q = 0; q < c; q++) {
        xlo = Math.min(xlo, poly[q * 2])
        xhi = Math.max(xhi, poly[q * 2])
      }
      const i0 = Math.max(0, Math.floor((xlo - r - o3[ax]) / h))
      const i1 = Math.min(counts[ax] - 1, Math.ceil((xhi + r - o3[ax]) / h))
      for (let ii = i0; ii <= i1; ii++) {
        const x = at(ax, ii)
        // Along the column: from the prism's foot to its top, two cells
        // past either.
        const zPlane = (planeD - nxA * x - nyA * y) / nzA
        const z0 = zPlane + (nzA > 0 ? -s - 2 * h : -d - 2 * h) / Math.abs(nzA)
        const z1 = zPlane + (nzA > 0 ? d + 2 * h : s + 2 * h) / Math.abs(nzA)
        const k0 = Math.max(0, Math.floor((z0 - o3[az]) / h))
        const k1 = Math.min(counts[az] - 1, Math.ceil((z1 - o3[az]) / h))
        for (let kk = k0; kk <= k1; kk++) {
          g[ax] = ii
          g[ay] = jj
          g[az] = kk
          const px = at(0, g[0]), py = at(1, g[1]), pz = at(2, g[2])
          const off = n0 * px + n1 * py + n2 * pz - planeD
          let dist = Math.max(off - d, -off - s)
          for (let k = 0; k < 3; k++) {
            const e = sideN[k * 3] * px + sideN[k * 3 + 1] * py + sideN[k * 3 + 2] * pz - sideD[k]
            if (e > dist) dist = e
          }
          if (over > 0) {
            const e = triangleDistance(p, px - off * n0, py - off * n1, pz - off * n2) - over
            if (e > dist) dist = e
            for (let q = 0; q < stops; q++) {
              const f = stop[q * 4] * px + stop[q * 4 + 1] * py + stop[q * 4 + 2] * pz - stop[q * 4 + 3]
              if (f > dist) dist = f
            }
          }
          field.lower(g[0], g[1], g[2], dist)
        }
      }
    }
  }

  // ---- the wedges -----------------------------------------------------------------------
  for (let t = 0; t < triangles; t++) {
    if (!grows(t)) continue
    for (let k = 0; k < 3; k++) {
      const a = indices[t * 3 + k], b = indices[t * 3 + ((k + 1) % 3)]
      const u = across(a, b, indices, offsets, corners)
      // Each edge once, from its lower face.
      if (!grows(u) || u < t || dot(t, u) > NOTCH_COS || !convex(t, u, a, b)) continue
      wedge(field, positions, normals, a, b, t, u, out, sink, h, at, counts)
    }
  }

  // ---- the balls ------------------------------------------------------------------------
  for (let v = 0; v < vertexCount; v++) {
    let all = offsets[v + 1] > offsets[v]
    let turned = false
    let first = -1
    let radius = Infinity
    let s = Infinity
    for (let k = offsets[v]; k < offsets[v + 1] && all; k++) {
      const t = (corners[k] / 3) | 0
      if (!grows(t)) all = false
      else {
        if (first < 0) first = t
        else if (dot(t, first) <= NOTCH_COS) turned = true
        radius = Math.min(radius, out[t])
        s = Math.min(s, sink[t])
      }
    }
    if (!all || !turned) continue
    const cx = positions[v * 3], cy = positions[v * 3 + 1], cz = positions[v * 3 + 2]
    const reach = radius + 2 * h
    const i0 = Math.floor((cx - reach - o3[0]) / h), i1 = Math.ceil((cx + reach - o3[0]) / h)
    const j0 = Math.floor((cy - reach - o3[1]) / h), j1 = Math.ceil((cy + reach - o3[1]) / h)
    const k0 = Math.floor((cz - reach - o3[2]) / h), k1 = Math.ceil((cz + reach - o3[2]) / h)
    for (let kk = k0; kk <= k1; kk++) {
      for (let jj = j0; jj <= j1; jj++) {
        for (let ii = i0; ii <= i1; ii++) {
          const px = at(0, ii) - cx, py = at(1, jj) - cy, pz = at(2, kk) - cz
          let dist = Math.hypot(px, py, pz) - radius
          // Not deeper into the part than the shallowest prism round it.
          for (let q = offsets[v]; q < offsets[v + 1]; q++) {
            const t = (corners[q] / 3) | 0
            const behind = -(normals[t * 3] * px + normals[t * 3 + 1] * py + normals[t * 3 + 2] * pz) - s
            if (behind > dist) dist = behind
          }
          field.lower(ii, jj, kk, dist)
        }
      }
    }
  }

  // ---- the surface where the least distance crosses zero ------------------------------
  return { ...march(field, o3, h), grid: { cell: h, points: countPoints(field) } }
}

/** The wedge along the edge `a`–`b` between faces `t` and `u`, both
 *  growing, the edge convex: round to the smaller growth, out to the line
 *  between the two prisms' tops, square at the edge's ends, and no deeper
 *  into the part than the prisms. */
function wedge(
  field: SparseField,
  positions: Float32Array,
  normals: Float32Array,
  a: number,
  b: number,
  t: number,
  u: number,
  out: Float32Array,
  sink: Float32Array,
  h: number,
  at: (axis: number, g: number) => number,
  counts: number[],
): void {
  const ax = positions[a * 3], ay = positions[a * 3 + 1], az = positions[a * 3 + 2]
  let ex = positions[b * 3] - ax, ey = positions[b * 3 + 1] - ay, ez = positions[b * 3 + 2] - az
  const length = Math.hypot(ex, ey, ez)
  if (!(length > 0)) return
  ex /= length
  ey /= length
  ez /= length
  const ft = [normals[t * 3], normals[t * 3 + 1], normals[t * 3 + 2]]
  const fu = [normals[u * 3], normals[u * 3 + 1], normals[u * 3 + 2]]
  const dt = out[t], du = out[u]
  const radius = Math.min(dt, du)
  const s = Math.min(sink[t], sink[u], radius)
  // Each face's side plane through the edge: square to it, facing back over
  // the face — the wedge lies beyond both.
  const side = (f: number[], other: number[]): number[] => {
    let mx = ey * f[2] - ez * f[1], my = ez * f[0] - ex * f[2], mz = ex * f[1] - ey * f[0]
    // Turned to face away from the other face's normal: over this face.
    if (mx * other[0] + my * other[1] + mz * other[2] > 0) {
      mx = -mx
      my = -my
      mz = -mz
    }
    return [mx, my, mz]
  }
  const mt = side(ft, fu)
  const mu = side(fu, ft)
  // The line between the prisms' tops, as a plane along the edge facing
  // away from it.
  const pt = [ft[0] * dt, ft[1] * dt, ft[2] * dt]
  const pu = [fu[0] * du, fu[1] * du, fu[2] * du]
  const cx0 = pu[0] - pt[0], cy0 = pu[1] - pt[1], cz0 = pu[2] - pt[2]
  let qx = cy0 * ez - cz0 * ey, qy = cz0 * ex - cx0 * ez, qz = cx0 * ey - cy0 * ex
  const ql = Math.hypot(qx, qy, qz) || 1
  qx /= ql
  qy /= ql
  qz /= ql
  if (qx * pt[0] + qy * pt[1] + qz * pt[2] < 0) {
    qx = -qx
    qy = -qy
    qz = -qz
  }
  const chord = qx * pt[0] + qy * pt[1] + qz * pt[2]
  const reach = Math.max(dt, du) + 2 * h
  // Walked along the axis the edge runs most along: at each step the
  // cross-section round the edge.
  const ae = [Math.abs(ex), Math.abs(ey), Math.abs(ez)]
  const main = ae[0] >= ae[1] && ae[0] >= ae[2] ? 0 : ae[1] >= ae[2] ? 1 : 2
  const o = [ax, ay, az]
  const e = [ex, ey, ez]
  const span = reach / Math.max(ae[main], 1e-6)
  const m0 = Math.min(o[main], o[main] + e[main] * length) - span
  const m1 = Math.max(o[main], o[main] + e[main] * length) + span
  const origin = at(main, 0)
  const s0 = Math.max(0, Math.floor((m0 - origin) / h))
  const s1 = Math.min(counts[main] - 1, Math.ceil((m1 - origin) / h))
  const other1 = (main + 1) % 3, other2 = (main + 2) % 3
  const g = [0, 0, 0]
  for (let sm = s0; sm <= s1; sm++) {
    // Where the edge's line is at this step — clamped to the edge.
    const w = Math.min(length, Math.max(0, (at(main, sm) - o[main]) / (e[main] || 1e-9)))
    const c1 = o[other1] + e[other1] * w, c2 = o[other2] + e[other2] * w
    const i0 = Math.max(0, Math.floor((c1 - reach - at(other1, 0)) / h)), i1 = Math.min(counts[other1] - 1, Math.ceil((c1 + reach - at(other1, 0)) / h))
    const j0 = Math.max(0, Math.floor((c2 - reach - at(other2, 0)) / h)), j1 = Math.min(counts[other2] - 1, Math.ceil((c2 + reach - at(other2, 0)) / h))
    for (let jj = j0; jj <= j1; jj++) {
      for (let ii = i0; ii <= i1; ii++) {
        g[main] = sm
        g[other1] = ii
        g[other2] = jj
        const px = at(0, g[0]) - ax, py = at(1, g[1]) - ay, pz = at(2, g[2]) - az
        const along = px * ex + py * ey + pz * ez
        const rx = px - along * ex, ry = py - along * ey, rz = pz - along * ez
        // The ends, and no deeper into the part than the prisms.
        const ends = Math.max(-along, along - length)
        const depth = Math.max(-(ft[0] * px + ft[1] * py + ft[2] * pz) - s, -(fu[0] * px + fu[1] * py + fu[2] * pz) - s)
        const round = Math.hypot(rx, ry, rz) - radius
        const between = Math.max(mt[0] * px + mt[1] * py + mt[2] * pz, mu[0] * px + mu[1] * py + mu[2] * pz, qx * px + qy * py + qz * pz - chord)
        field.lower(g[0], g[1], g[2], Math.max(ends, depth, Math.min(round, between)))
      }
    }
  }
}

/** The surface where the field crosses zero, facing where it is positive —
 *  marching tetrahedra over the blocks made, one vertex on each grid edge
 *  it crosses. */
function march(field: SparseField, o3: number[], h: number): { positions: Float32Array; indices: Uint32Array } {
  const { nx, ny, nz } = field
  const plane = nx * ny
  const corner = [0, 1, nx, nx + 1, plane, plane + 1, plane + nx, plane + nx + 1]
  const out = new Grow(new Float32Array(1 << 16))
  const middles = new Grow(new Float32Array(1 << 16))
  const tris = new Grow(new Uint32Array(1 << 16))
  const onEdge = new Map<number, number>()
  const emit = emitter(() => middles.data, tris)
  const value = new Float64Array(8)
  const xyz = new Float64Array(24)
  let origin = 0
  const vertexOn = (a: number, b: number): number => {
    // Every edge of a cube's tetrahedra runs from a corner to one with more
    // bits set: keyed by the lower one and the bits it adds.
    const low = (a & b) === a ? a : b
    const key = (origin + corner[low]) * 8 + (a ^ b)
    let id = onEdge.get(key)
    if (id !== undefined) return id
    const s = value[a] / (value[a] - value[b])
    id = out.length / 3
    for (let q = 0; q < 3; q++) {
      out.push(xyz[a * 3 + q] + s * (xyz[b * 3 + q] - xyz[a * 3 + q]))
      middles.push((xyz[a * 3 + q] + xyz[b * 3 + q]) / 2)
    }
    onEdge.set(key, id)
    return id
  }
  const pos: number[] = []
  const neg: number[] = []
  for (const key of field.blocks.keys()) {
    const bi = key % field.bx
    const bj = ((key / field.bx) | 0) % field.by
    const bk = (key / (field.bx * field.by)) | 0
    for (let lk = 0; lk < BLOCK; lk++) {
      const k = bk * BLOCK + lk
      if (k >= nz - 1) break
      for (let lj = 0; lj < BLOCK; lj++) {
        const j = bj * BLOCK + lj
        if (j >= ny - 1) break
        for (let li = 0; li < BLOCK; li++) {
          const i = bi * BLOCK + li
          if (i >= nx - 1) break
          let above = 0
          for (let c = 0; c < 8; c++) {
            const v = field.get(i + (c & 1), j + ((c >> 1) & 1), k + ((c >> 2) & 1))
            value[c] = v
            if (v > 0) above++
          }
          if (above === 0 || above === 8) continue
          origin = i + nx * j + plane * k
          for (let c = 0; c < 8; c++) {
            xyz[c * 3] = o3[0] + (i + (c & 1)) * h
            xyz[c * 3 + 1] = o3[1] + (j + ((c >> 1) & 1)) * h
            xyz[c * 3 + 2] = o3[2] + (k + ((c >> 2) & 1)) * h
          }
          for (const tet of TETS) {
            pos.length = 0
            neg.length = 0
            for (const c of tet) (value[c] > 0 ? pos : neg).push(c)
            if (pos.length === 0 || neg.length === 0) continue
            let dx = 0, dy = 0, dz = 0
            for (const c of pos) {
              dx += xyz[c * 3] / pos.length
              dy += xyz[c * 3 + 1] / pos.length
              dz += xyz[c * 3 + 2] / pos.length
            }
            for (const c of neg) {
              dx -= xyz[c * 3] / neg.length
              dy -= xyz[c * 3 + 1] / neg.length
              dz -= xyz[c * 3 + 2] / neg.length
            }
            tetSurface(pos, neg, vertexOn, emit, dx, dy, dz)
          }
        }
      }
    }
  }
  return { positions: out.done(), indices: tris.done() }
}

/** The grid points a piece reached. */
function countPoints(field: SparseField): number {
  let n = 0
  for (const b of field.blocks.values()) for (let l = 0; l < b.length; l++) if (b[l] < field.far) n++
  return n
}

/** The polygon `src` (`count` points, x and y each) cut to where
 *  `sign · y ≥ at` — into `dst`; how many points are left. */
function clipBand(src: Float64Array, count: number, at: number, sign: number, dst: Float64Array): number {
  let m = 0
  for (let q = 0; q < count; q++) {
    const ax = src[q * 2], ay = src[q * 2 + 1]
    const b = (q + 1) % count
    const bx = src[b * 2], by = src[b * 2 + 1]
    const ina = sign * ay >= at
    const inb = sign * by >= at
    if (ina) {
      dst[m++] = ax
      dst[m++] = ay
    }
    if (ina !== inb) {
      const s = (at - sign * ay) / (sign * by - sign * ay)
      dst[m++] = ax + s * (bx - ax)
      dst[m++] = ay + s * (by - ay)
    }
  }
  return m / 2
}

/** The distance from a point to the triangle `p` (nine numbers) — Ericson's
 *  closest point, by the region of the triangle the point is nearest. */
function triangleDistance(p: Float64Array, x: number, y: number, z: number): number {
  const ax = p[0], ay = p[1], az = p[2]
  const abx = p[3] - ax, aby = p[4] - ay, abz = p[5] - az
  const acx = p[6] - ax, acy = p[7] - ay, acz = p[8] - az
  const apx = x - ax, apy = y - ay, apz = z - az
  const d1 = abx * apx + aby * apy + abz * apz
  const d2 = acx * apx + acy * apy + acz * apz
  if (d1 <= 0 && d2 <= 0) return Math.hypot(apx, apy, apz)
  const bpx = x - p[3], bpy = y - p[4], bpz = z - p[5]
  const d3 = abx * bpx + aby * bpy + abz * bpz
  const d4 = acx * bpx + acy * bpy + acz * bpz
  if (d3 >= 0 && d4 <= d3) return Math.hypot(bpx, bpy, bpz)
  const vc = d1 * d4 - d3 * d2
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3)
    return Math.hypot(apx - v * abx, apy - v * aby, apz - v * abz)
  }
  const cpx = x - p[6], cpy = y - p[7], cpz = z - p[8]
  const d5 = abx * cpx + aby * cpy + abz * cpz
  const d6 = acx * cpx + acy * cpy + acz * cpz
  if (d6 >= 0 && d5 <= d6) return Math.hypot(cpx, cpy, cpz)
  const vb = d5 * d2 - d1 * d6
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6)
    return Math.hypot(apx - w * acx, apy - w * acy, apz - w * acz)
  }
  const va = d3 * d6 - d5 * d4
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6))
    return Math.hypot(bpx - w * (p[6] - p[3]), bpy - w * (p[7] - p[4]), bpz - w * (p[8] - p[5]))
  }
  const denom = 1 / (va + vb + vc)
  const v = vb * denom
  const w = vc * denom
  return Math.hypot(apx - v * abx - w * acx, apy - v * aby - w * acy, apz - v * abz - w * acz)
}
