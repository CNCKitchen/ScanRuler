// SPDX-License-Identifier: AGPL-3.0-only
// Which triangle lies across each edge of a triangle mesh, and at what angle
// the two meet: the neighbourhood a surface is read from when it is grown
// region by region, rather than the vertex rings of adjacency.ts.
//
// An edge is two vertex ids, so the mesh is taken as welded (weld.ts). Most
// edges have two triangles. One alone is open — a hole, a sheet's rim. More
// than two is where surfaces meet along a line: two bodies of one file
// touching at an edge, a fin. There the triangles are paired by their order
// round the edge, each with the one that closes the material on its inner
// side, so two closed bodies that touch stay two.

/** Each triangle edge by its slot: 3t + k is triangle t's edge from its
 *  corner k to corner k + 1 (corner 2's runs back to corner 0). */
export interface TriangleAdjacency {
  /** The slot of the same edge in the triangle across it, or −1 where there
   *  is none: an open edge, an edge from a vertex to itself, or an edge of
   *  more than two triangles that the order round it leaves unpaired. The
   *  triangle across is `Math.floor(across[s] / 3)`. */
  across: Int32Array
  /** How many triangles share each slot's edge (up to 255): 1 open, 2 the
   *  usual, more where surfaces meet along it. 0 for an edge from a vertex
   *  to itself. */
  fan: Uint8Array
}

/**
 * The triangle across each edge of a welded mesh.
 *
 * Two triangles on an edge are paired whichever way they are wound: a mesh
 * wound inconsistently is still connected there. On an edge of more than
 * two, each triangle's outward side is taken from its winding, and a
 * triangle is paired with its neighbour round the edge on its inner side
 * when that one is wound the other way: the two bound the same material. A
 * triangle exactly on top of another goes before it on its outer side, so a
 * face where two bodies touch keeps each body's triangle with its own body.
 */
export function triangleAdjacency(positions: ArrayLike<number>, indices: ArrayLike<number>): TriangleAdjacency {
  const slots = Math.floor(indices.length / 3) * 3
  let n = 0
  for (let i = 0; i < slots; i++) if (indices[i] >= n) n = indices[i] + 1

  // Each edge's lower and higher vertex; −1 for an edge from a vertex to
  // itself, which joins nothing.
  const lo = new Int32Array(slots)
  const hi = new Int32Array(slots)
  for (let s = 0; s < slots; s++) {
    const a = indices[s]
    const b = indices[next(s)]
    if (a === b) {
      lo[s] = -1
      continue
    }
    lo[s] = a < b ? a : b
    hi[s] = a < b ? b : a
  }

  // The slots sorted by (lo, hi), two passes of a counting sort, so the
  // slots of one edge come together in linear time.
  const byHi = countingSort(hi, lo, n, null)
  const order = countingSort(lo, lo, n, byHi)

  const across = new Int32Array(slots).fill(-1)
  const fan = new Uint8Array(slots)
  for (let i = 0; i < order.length; ) {
    let j = i + 1
    while (j < order.length && lo[order[j]] === lo[order[i]] && hi[order[j]] === hi[order[i]]) j++
    const m = j - i
    for (let g = i; g < j; g++) fan[order[g]] = m < 255 ? m : 255
    if (m === 2) {
      across[order[i]] = order[i + 1]
      across[order[i + 1]] = order[i]
    } else if (m > 2) {
      pairRound(positions, indices, order.subarray(i, j), lo[order[i]], hi[order[i]], across)
    }
    i = j
  }
  return { across, fan }
}

/**
 * The angle two triangles meet at across each edge, in radians: the angle
 * between their normals, positive where the surface turns away from the side
 * it faces (a convex edge of a part wound outward), negative where it turns
 * towards it. NaN where there is no triangle across, or either is
 * degenerate. Both slots of an edge get the same value.
 */
export function dihedralAngles(positions: ArrayLike<number>, indices: ArrayLike<number>, across: Int32Array): Float32Array {
  const normals = triangleNormals(positions, indices)
  const out = new Float32Array(across.length).fill(NaN)
  for (let s = 0; s < across.length; s++) {
    const o = across[s]
    if (o < s) continue // done from the other side, or nothing across
    const t = Math.floor(s / 3)
    const u = Math.floor(o / 3)
    const ax = normals[3 * t], ay = normals[3 * t + 1], az = normals[3 * t + 2]
    const bx = normals[3 * u], by = normals[3 * u + 1], bz = normals[3 * u + 2]
    if (!(ax * ax + ay * ay + az * az > 0) || !(bx * bx + by * by + bz * bz > 0)) continue
    // The angle from both the sine and the cosine, which stays exact near 0
    // and π where acos alone loses half its digits.
    const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx
    const angle = Math.atan2(Math.hypot(cx, cy, cz), ax * bx + ay * by + az * bz)
    // Convex where the far corner of the triangle across lies behind this
    // one's plane.
    const p = 3 * indices[s]
    const q = 3 * indices[3 * u + ((o % 3) + 2) % 3]
    const side = ax * (positions[q] - positions[p]) + ay * (positions[q + 1] - positions[p + 1]) + az * (positions[q + 2] - positions[p + 2])
    out[s] = out[o] = side > 0 ? -angle : angle
  }
  return out
}

export interface TriangleShells {
  /** Each triangle's shell, 0 … count − 1, numbered in the order of their
   *  first triangles. */
  shell: Int32Array
  count: number
}

/** The shells of a mesh: the triangles that reach each other across
 *  paired edges. Two bodies touching at an edge or a corner are two. */
export function triangleShells(across: Int32Array): TriangleShells {
  const triangles = Math.floor(across.length / 3)
  const parent = new Int32Array(triangles)
  for (let t = 0; t < triangles; t++) parent[t] = t
  const find = (i: number) => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]]
      i = parent[i]
    }
    return i
  }
  for (let s = 0; s < across.length; s++) {
    const o = across[s]
    if (o < s) continue
    const a = find(Math.floor(s / 3))
    const b = find(Math.floor(o / 3))
    if (a !== b) parent[a < b ? b : a] = a < b ? a : b
  }
  // The lower triangle is always the root, so a root comes before every
  // member and the numbering follows first triangles.
  const shell = new Int32Array(triangles)
  let count = 0
  for (let t = 0; t < triangles; t++) {
    const r = find(t)
    shell[t] = r === t ? count++ : shell[r]
  }
  return { shell, count }
}

/** Each triangle's unit normal by its winding (zero for a degenerate one),
 *  three numbers a triangle, in doubles. */
export function triangleNormals(positions: ArrayLike<number>, indices: ArrayLike<number>): Float64Array {
  const triangles = Math.floor(indices.length / 3)
  const out = new Float64Array(3 * triangles)
  for (let t = 0; t < triangles; t++) {
    const a = 3 * indices[3 * t], b = 3 * indices[3 * t + 1], c = 3 * indices[3 * t + 2]
    const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2]
    const vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2]
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    const len = Math.hypot(nx, ny, nz)
    if (len > 0) {
      out[3 * t] = nx / len
      out[3 * t + 1] = ny / len
      out[3 * t + 2] = nz / len
    }
  }
  return out
}

/** The slot of the next edge round the same triangle. */
const next = (s: number) => (s % 3 === 2 ? s - 2 : s + 1)

/** The slots ordered by `key` (0 … n − 1), stably, starting from `from`
 *  (or 0, 1, 2 … ). Slots whose `skip` is −1 are left out. */
function countingSort(key: Int32Array, skip: Int32Array, n: number, from: Int32Array | null): Int32Array {
  const start = new Int32Array(n + 1)
  const total = from ? from.length : key.length
  let kept = 0
  for (let i = 0; i < total; i++) {
    const s = from ? from[i] : i
    if (skip[s] < 0) continue
    start[key[s] + 1]++
    kept++
  }
  for (let v = 0; v < n; v++) start[v + 1] += start[v]
  const out = new Int32Array(kept)
  for (let i = 0; i < total; i++) {
    const s = from ? from[i] : i
    if (skip[s] < 0) continue
    out[start[key[s]]++] = s
  }
  return out
}

/**
 * Pairs the slots of one edge shared by more than two triangles. Round the
 * edge (from vertex `lo` to `hi`), each triangle is a wing at an angle; one
 * wound from lo to hi faces a quarter turn ahead of its wing, so its material
 * lies behind it, and one wound the other way has its material ahead. Two
 * wings next to each other round the edge, the first with its material
 * ahead and the second with its material behind, bound one wedge of
 * material: they are paired.
 */
/** Two wings round an edge whose angles differ by no more than this,
 *  radians, are at the same angle: 0.06°, far under any wedge of material
 *  a part is drawn with. Two halves of a part meshed by meshStep at a
 *  scan's density lay in their shared face to 5e-5 of each other, their
 *  triangles there 2e-4 apart round the edges of it. */
const SAME = 1e-3

function pairRound(positions: ArrayLike<number>, indices: ArrayLike<number>, group: Int32Array, lo: number, hi: number, across: Int32Array) {
  const ox = positions[3 * lo], oy = positions[3 * lo + 1], oz = positions[3 * lo + 2]
  let dx = positions[3 * hi] - ox, dy = positions[3 * hi + 1] - oy, dz = positions[3 * hi + 2] - oz
  const dl = Math.hypot(dx, dy, dz)
  if (!(dl > 0)) return
  dx /= dl
  dy /= dl
  dz /= dl

  // Each wing: the triangle's third corner, made square to the edge.
  const m = group.length
  const wx = new Float64Array(m), wy = new Float64Array(m), wz = new Float64Array(m)
  for (let g = 0; g < m; g++) {
    const s = group[g]
    const c = 3 * indices[next(next(s))]
    let x = positions[c] - ox, y = positions[c + 1] - oy, z = positions[c + 2] - oz
    const along = x * dx + y * dy + z * dz
    x -= along * dx
    y -= along * dy
    z -= along * dz
    wx[g] = x
    wy[g] = y
    wz[g] = z
  }
  // Angles measured from the longest wing, the quarter turn ahead being the
  // edge's direction crossed with it. A wing far shorter than that, a
  // degenerate triangle's, has no direction and takes no part.
  let ref = 0
  const length2 = (g: number) => wx[g] * wx[g] + wy[g] * wy[g] + wz[g] * wz[g]
  for (let g = 1; g < m; g++) if (length2(g) > length2(ref)) ref = g
  const least = length2(ref) * 1e-24
  if (!(least > 0)) return
  const ux = wx[ref], uy = wy[ref], uz = wz[ref]
  const vx = dy * uz - dz * uy, vy = dz * ux - dx * uz, vz = dx * uy - dy * ux
  const wings: { s: number; angle: number; behind: number }[] = []
  for (let g = 0; g < m; g++) {
    if (!(length2(g) > least)) continue
    wings.push({
      s: group[g],
      angle: Math.atan2(wx[g] * vx + wy[g] * vy + wz[g] * vz, wx[g] * ux + wy[g] * uy + wz[g] * uz),
      // 1: wound from lo to hi, its material behind it.
      behind: indices[group[g]] === lo ? 1 : 0,
    })
  }
  // Round the edge; of two wings at the same angle, the one with its
  // material behind goes first, so a zero-width wedge is never taken. The
  // same angle to within SAME: where two bodies touch, each meshes its
  // face apart, and two of their triangles on an edge of it lie in one
  // plane, on one side, their third corners a thousandth apart; their
  // angles differ by rounding and the bodies' tolerance alone, and taken as they came they bounded
  // a wedge of no width, leaving both bodies' walls on that edge unpaired
  // and the two bodies one open shell (a part's two halves, meshed by
  // meshStep). An angle just short of −π is the same as π.
  for (const w of wings) if (w.angle < SAME - Math.PI) w.angle += 2 * Math.PI
  wings.sort((a, b) => a.angle - b.angle)
  const order: typeof wings = []
  for (let g = 0; g < wings.length; ) {
    let h = g + 1
    while (h < wings.length && wings[h].angle - wings[h - 1].angle <= SAME) h++
    order.push(...wings.slice(g, h).sort((a, b) => b.behind - a.behind))
    g = h
  }
  wings.splice(0, wings.length, ...order)
  for (let g = 0; g < wings.length; g++) {
    const a = wings[g]
    const b = wings[(g + 1) % wings.length]
    if (!a.behind && b.behind && across[a.s] < 0 && across[b.s] < 0) {
      across[a.s] = b.s
      across[b.s] = a.s
    }
  }
}
