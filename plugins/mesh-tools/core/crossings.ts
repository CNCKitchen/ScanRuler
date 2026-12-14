// SPDX-License-Identifier: AGPL-3.0-only
// Whether moving some of a mesh's vertices made it cross itself: the pairs of
// triangles that cut through each other after the move and did not before.
// An edit that only moves vertices keeps the mesh as closed as it was; what
// it can still do is push one stretch of surface through another — a hole
// grown into the part's side, a face folded over its neighbour — and this is
// the check that it did not. A scan may cross itself somewhere already;
// only crossings the move made count.
//
// The triangles touched by the move are tested against every triangle whose
// box meets theirs, through a grid over the moved region, by Möller's test:
// each triangle's corners against the other's plane, and where both straddle
// the other's plane, the two stretches of the line the planes meet in
// overlapping. Two triangles that share a corner are neighbours, never a
// crossing. Triangles in one plane are tested in it: a corner of one inside
// the other, or an edge across an edge.

/** At most this many cells along the grid's longest side. */
const GRID_MOST = 96

/** How many more pairs of triangles cut through each other after the move
 *  than before it, near what moved. `moved` flags each vertex that moved;
 *  `before` and `after` are the positions either side of it, and the
 *  triangles may differ too — a flat face laid again over its moved rim. */
export function newCrossings(
  before: Float32Array,
  after: Float32Array,
  indicesBefore: Uint32Array,
  moved: Uint8Array,
  indicesAfter: Uint32Array = indicesBefore,
): number {
  const was = touchedBy(indicesBefore, moved)
  const now = touchedBy(indicesAfter, moved)
  if (now.length === 0) return 0
  // One region for both counts: round what moved, as it was and as it is.
  const lo = [Infinity, Infinity, Infinity]
  const hi = [-Infinity, -Infinity, -Infinity]
  let edgeSum = 0
  for (const [p, idx, list] of [[before, indicesBefore, was], [after, indicesAfter, now]] as const) {
    for (const t of list) {
      for (let i = 0; i < 3; i++) {
        const v = idx[t * 3 + i] * 3
        for (let k = 0; k < 3; k++) {
          const x = p[v + k]
          if (x < lo[k]) lo[k] = x
          if (x > hi[k]) hi[k] = x
        }
      }
      const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3
      edgeSum += Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2])
    }
  }
  const span = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 1e-9)
  for (let k = 0; k < 3; k++) {
    lo[k] -= 1e-6 * span
    hi[k] += 1e-6 * span
  }
  const cell = Math.max(span / GRID_MOST, edgeSum / (was.length + now.length), 1e-9)
  const box = { lo, hi, cell }
  return Math.max(0, crossingsIn(after, indicesAfter, now, moved, box) - crossingsIn(before, indicesBefore, was, moved, box))
}

function touchedBy(indices: Uint32Array, moved: Uint8Array): number[] {
  const out: number[] = []
  for (let t = 0; t < indices.length / 3; t++) if (touchedFlag(indices, moved, t)) out.push(t)
  return out
}

/** The pairs of triangles that cut through each other with one of them in
 *  `touched`, each pair once, among the triangles in the box. */
function crossingsIn(p: Float32Array, indices: Uint32Array, touched: number[], moved: Uint8Array, region: { lo: number[]; hi: number[]; cell: number }): number {
  const triangleCount = indices.length / 3
  const { lo, hi, cell } = region
  const dims = [0, 1, 2].map((k) => Math.max(1, Math.ceil((hi[k] - lo[k]) / cell)))
  const cellOf = (x: number, k: number) => Math.min(dims[k] - 1, Math.max(0, Math.floor((x - lo[k]) / cell)))
  const bins = new Map<number, number[]>()
  const box = new Float64Array(6)
  const boxOf = (t: number): boolean => {
    box[0] = box[1] = box[2] = Infinity
    box[3] = box[4] = box[5] = -Infinity
    for (let i = 0; i < 3; i++) {
      const v = indices[t * 3 + i] * 3
      for (let k = 0; k < 3; k++) {
        const x = p[v + k]
        if (x < box[k]) box[k] = x
        if (x > box[k + 3]) box[k + 3] = x
      }
    }
    return box[0] <= hi[0] && box[3] >= lo[0] && box[1] <= hi[1] && box[4] >= lo[1] && box[2] <= hi[2] && box[5] >= lo[2]
  }
  const keyOf = (i: number, j: number, k: number) => (k * dims[1] + j) * dims[0] + i
  const cellsOf = (t: number, visit: (key: number) => void) => {
    const i0 = cellOf(box[0], 0), i1 = cellOf(box[3], 0)
    const j0 = cellOf(box[1], 1), j1 = cellOf(box[4], 1)
    const k0 = cellOf(box[2], 2), k1 = cellOf(box[5], 2)
    void t
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) visit(keyOf(i, j, k))
  }
  for (let t = 0; t < triangleCount; t++) {
    if (!boxOf(t)) continue
    cellsOf(t, (key) => {
      let bin = bins.get(key)
      if (!bin) bins.set(key, (bin = []))
      bin.push(t)
    })
  }
  const seen = new Int32Array(triangleCount).fill(-1)
  let count = 0
  for (const t of touched) {
    boxOf(t)
    cellsOf(t, (key) => {
      for (const u of bins.get(key) ?? []) {
        if (u === t || seen[u] === t) continue
        seen[u] = t
        // A pair of two touched triangles is met from both: counted once.
        if (u < t && touchedFlag(indices, moved, u)) continue
        if (sharesCorner(indices, t, u)) continue
        if (crosses(p, indices, t, u)) count++
      }
    })
  }
  return count
}

function touchedFlag(indices: Uint32Array, moved: Uint8Array, t: number): boolean {
  return moved[indices[t * 3]] === 1 || moved[indices[t * 3 + 1]] === 1 || moved[indices[t * 3 + 2]] === 1
}

function sharesCorner(indices: Uint32Array, t: number, u: number): boolean {
  for (let i = 0; i < 3; i++) {
    const a = indices[t * 3 + i]
    if (a === indices[u * 3] || a === indices[u * 3 + 1] || a === indices[u * 3 + 2]) return true
  }
  return false
}

type P3 = [number, number, number]

const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

function corner(p: Float32Array, indices: Uint32Array, t: number, i: number): P3 {
  const v = indices[t * 3 + i] * 3
  return [p[v], p[v + 1], p[v + 2]]
}

/** Whether triangles t and u cut through each other — a touch along an edge
 *  or at a point, to within the rounding of their coordinates, does not. */
export function crosses(p: Float32Array, indices: Uint32Array, t: number, u: number): boolean {
  const a = [corner(p, indices, t, 0), corner(p, indices, t, 1), corner(p, indices, t, 2)]
  const b = [corner(p, indices, u, 0), corner(p, indices, u, 1), corner(p, indices, u, 2)]
  return trianglesCross(a, b)
}

export function trianglesCross(a: P3[], b: P3[]): boolean {
  // The scale the rounding is measured against.
  let size = 0
  for (const q of [...a, ...b]) size = Math.max(size, Math.abs(q[0]), Math.abs(q[1]), Math.abs(q[2]))
  const na = cross(sub(a[1], a[0]), sub(a[2], a[0]))
  const nb = cross(sub(b[1], b[0]), sub(b[2], b[0]))
  const la = Math.hypot(...na)
  const lb = Math.hypot(...nb)
  // A triangle with no area crosses nothing.
  if (!(la > 0) || !(lb > 0)) return false
  const eps = 4e-7 * Math.max(size, 1e-9)
  // b's corners against a's plane, and a's against b's: signed distances.
  const db = b.map((q) => dot(na, sub(q, a[0])) / la)
  const da = a.map((q) => dot(nb, sub(q, b[0])) / lb)
  const snap = (d: number) => (Math.abs(d) <= eps ? 0 : d)
  const sb = db.map(snap)
  const sa = da.map(snap)
  if (sb.every((d) => d === 0) || sa.every((d) => d === 0)) return coplanarCross(a, b, na, eps)
  if (sb.every((d) => d > 0) || sb.every((d) => d < 0)) return false
  if (sa.every((d) => d > 0) || sa.every((d) => d < 0)) return false
  // Neither through the other's plane, only touching it: they meet at most
  // along their edges.
  const straddles = (d: number[]) => d.some((x) => x > 0) && d.some((x) => x < 0)
  if (!straddles(sa) && !straddles(sb)) return false
  // The line the planes meet along, and each triangle's stretch of it.
  const dir = cross(na, nb)
  const ia = interval(a, sa, dir)
  const ib = interval(b, sb, dir)
  if (!ia || !ib) return false
  const tol = eps * Math.hypot(...dir) * 4
  return Math.min(ia[1], ib[1]) - Math.max(ia[0], ib[0]) > tol
}

/** Where the triangle crosses the other's plane, as a stretch along `dir`;
 *  null where it only touches it at a corner. */
function interval(t: P3[], d: number[], dir: P3): [number, number] | null {
  const proj = t.map((q) => dot(q, dir))
  const out: number[] = []
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3
    if (d[i] === 0) out.push(proj[i])
    if ((d[i] > 0 && d[j] < 0) || (d[i] < 0 && d[j] > 0)) out.push(proj[i] + ((proj[j] - proj[i]) * d[i]) / (d[i] - d[j]))
  }
  if (out.length < 2) return null
  return [Math.min(...out), Math.max(...out)]
}

/** Two triangles in one plane overlap: a corner of one strictly inside the
 *  other, or an edge of one strictly across an edge of the other. */
function coplanarCross(a: P3[], b: P3[], n: P3, eps: number): boolean {
  // Drop the axis the plane faces most along.
  const k = Math.abs(n[0]) >= Math.abs(n[1]) && Math.abs(n[0]) >= Math.abs(n[2]) ? 0 : Math.abs(n[1]) >= Math.abs(n[2]) ? 1 : 2
  const i = (k + 1) % 3
  const j = (k + 2) % 3
  const A = a.map((q) => [q[i], q[j]] as [number, number])
  const B = b.map((q) => [q[i], q[j]] as [number, number])
  const orient = (p: [number, number], q: [number, number], r: [number, number]) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
  const area = Math.max(Math.abs(orient(A[0], A[1], A[2])), Math.abs(orient(B[0], B[1], B[2])))
  const tiny = eps * Math.sqrt(area) * 2
  const inside = (p: [number, number], T: [number, number][]) => {
    const s = Math.sign(orient(T[0], T[1], T[2]))
    for (let e = 0; e < 3; e++) {
      const len = Math.hypot(T[(e + 1) % 3][0] - T[e][0], T[(e + 1) % 3][1] - T[e][1])
      if (s * orient(T[e], T[(e + 1) % 3], p) <= tiny * len) return false
    }
    return true
  }
  for (const p of A) if (inside(p, B)) return true
  for (const p of B) if (inside(p, A)) return true
  // An edge across an edge, strictly.
  for (let e = 0; e < 3; e++) {
    const p1 = A[e], p2 = A[(e + 1) % 3]
    for (let f = 0; f < 3; f++) {
      const q1 = B[f], q2 = B[(f + 1) % 3]
      const lp = Math.hypot(p2[0] - p1[0], p2[1] - p1[1])
      const lq = Math.hypot(q2[0] - q1[0], q2[1] - q1[1])
      const d1 = orient(p1, p2, q1) / lp, d2 = orient(p1, p2, q2) / lp
      const d3 = orient(q1, q2, p1) / lq, d4 = orient(q1, q2, p2) / lq
      if (((d1 > eps && d2 < -eps) || (d1 < -eps && d2 > eps)) && ((d3 > eps && d4 < -eps) || (d3 < -eps && d4 > eps))) return true
    }
  }
  return false
}
