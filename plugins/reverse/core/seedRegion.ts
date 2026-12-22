// SPDX-License-Identifier: AGPL-3.0-only
// A surface's region grown from a seed over one smooth surface of the scan
// — a mesh's vertices or a cloud's points alike, by where they lie and the
// way they face, with no triangles needed.
//
// A box and a facing angle take every surface facing that way in the box:
// on a lamp, the lens and the housing walls behind it that face the same
// way, and a fit through both runs away. Grown from a point on the lens,
// the region walks from point to point while
//   - the next point lies within maxGap (about the distance to a point's
//     16th neighbour, so a scan gap narrower than that is crossed),
//   - its normal turns by under maxDeg from the normal of the path that
//     reached it (each point's own blended into its predecessors', so a
//     crease the smoothing spreads over a few small steps still adds up),
//   - it lies near the tangent plane of that point, not across it — a
//     sheet a millimetre under the surface is reached only square to it,
//     and that step is refused — and
//   - its outward normal does not run into the scan again within reach:
//     a point under another surface (the inside of a thin shell, the part
//     under a clear cover, the housing behind a lens) is not the outermost
//     layer, and is left out; and
//   - it faces within `facing` of a direction (the seed's own normal,
//     within 60°, unless given): a surface fit is a height field, and a
//     region that wraps on round a lens's lower edge into the bezel — one
//     smooth surface, no crease — turns past what one holds.
// The normals are each point's plane through its neighbours, not the
// scan's own: on a cloud merged from several passes the points' own
// normals scatter by 8° between neighbours (20° at the 90th percentile on
// a headlight's lens), and a turn limit read off them either stops at once
// or walks everywhere. A point whose neighbours do not lie on a plane — a
// crease, a sharp edge — is taken but not walked on from, so the region
// stops at the crease even where the smoothing blurs the turn across it.

/** The region's steps reach about this neighbour's distance (maxGap),
 *  and a point's normal is its plane through the neighbours within
 *  NORMAL_REACH times that. */
export const SEED_GAP_NEIGHBOUR = 16
const NORMAL_REACH = 1.5
/** How far the normal may turn from the path's, degrees, unless told. */
export const SEED_MAX_DEG = 15
/** How much of a point's own normal goes into the path's (the rest is its
 *  predecessor's): the path's lags a steady curve by (1 − PATH_SHARE) /
 *  PATH_SHARE steps' turn — two degrees on a lens, 30° and more across a
 *  crease the smoothing spread over three steps. */
const PATH_SHARE = 0.3
/** A step may leave the tangent plane by at most this share of its
 *  length (about 11°): along the surface, not across to a sheet under it
 *  — half a millimetre under, two millimetres away, is across. */
const TANGENT_SHARE = 0.2
/** A point whose neighbours stand off their plane by more than this share
 *  of their spread (the smallest eigenvalue over the sum) is on a crease or
 *  an edge: taken, not walked on from. Measured: a headlight lens's merged
 *  cloud reads 0.0025 at the median and 0.009 at the 90th percentile (its
 *  marker holes' rims above that, which only stops growth at them); a 42°
 *  crease reads 0.010–0.019 within a millimetre of it. */
const CREASE_VARIATION = 0.01
/** A point's outward normal is followed this far, mm, for the scan in
 *  front of it, through cells of OCCUPANCY_REACH times maxGap, starting
 *  past OUTWARD_SKIP cells (its own surface's thickness). */
const OUTWARD_MM = 50
const OCCUPANCY_REACH = 2
const OUTWARD_SKIP = 1.5
/** A seed further than this many maxGaps from the scan (and 5 mm) is
 *  refused: it names no surface. */
const SEED_REACH_GAPS = 10
const SEED_REACH_MIN_MM = 5
/** How far the region's normals may lean from the seed's, degrees, unless
 *  `facing` says otherwise: under the 70° one height field holds
 *  (surfaceFit.ts HEIGHT_FIELD_DEG), with room for the scan's noise. */
export const SEED_FACING_DEG = 60
/** How many points the spacing is read from. */
const SPACING_SAMPLE = 2000

export interface SeedOptions {
  /** Degrees the normal may turn from one point to the next. */
  maxDeg?: number
  /** mm: the widest gap the region crosses. */
  maxGap?: number
  /** Only points inside this box are walked. */
  box?: { min: readonly number[]; max: readonly number[] }
  /** false: points under another surface are taken too. */
  outermost?: boolean
  /** Only points facing within withinDeg of dir; the seed's own normal
   *  within SEED_FACING_DEG when left out. */
  facing?: { dir: readonly number[]; withinDeg?: number }
}

export interface SeedRegion {
  /** The indices of the points taken, in the order reached. */
  vertices: Uint32Array
  /** The point the seed landed on, and how far from the seed it lies. */
  seedVertex: number
  seedOffMm: number
  /** The scan's spacing read here (median nearest neighbour), and the gap,
   *  the normals' reach and the turn walked with. */
  spacing: number
  maxGap: number
  normalReach: number
  maxDeg: number
  /** The way the region was held to face, and how far from it. */
  facing: { dir: [number, number, number]; withinDeg: number }
  /** Points the region reached and left out: under another surface. */
  under: number
}

/** A grid of points by cell, for neighbours within a cell's size. */
class Grid {
  private readonly cells = new Map<number, number[]>()
  constructor(
    p: ArrayLike<number>,
    readonly cell: number,
    take: (i: number) => boolean,
  ) {
    const n = Math.floor(p.length / 3)
    for (let i = 0; i < n; i++) {
      if (!take(i)) continue
      const k = cellKey(Math.floor(p[i * 3] / cell), Math.floor(p[i * 3 + 1] / cell), Math.floor(p[i * 3 + 2] / cell))
      const list = this.cells.get(k)
      if (list) list.push(i)
      else this.cells.set(k, [i])
    }
  }
  /** Calls `f` with every point in the 27 cells about (x, y, z). */
  near(x: number, y: number, z: number, f: (j: number) => void): void {
    const a = Math.floor(x / this.cell), b = Math.floor(y / this.cell), c = Math.floor(z / this.cell)
    for (let da = -1; da <= 1; da++) for (let db = -1; db <= 1; db++) for (let dc = -1; dc <= 1; dc++) {
      const list = this.cells.get(cellKey(a + da, b + db, c + dc))
      if (list) for (const j of list) f(j)
    }
  }
}

/** Cells within ±2^16 of the origin each way, packed under 2^53 so the key
 *  stays exact. */
const cellKey = (a: number, b: number, c: number) => ((a + 65536) * 131072 + (b + 65536)) * 131072 + (c + 65536)

/** The scan's typical spacing — the median distance from a spread of its
 *  points to their nearest neighbour — and to their `k`-th. */
export function scanSpacing(p: ArrayLike<number>, k = SEED_GAP_NEIGHBOUR): { nearest: number; kth: number } {
  const n = Math.floor(p.length / 3)
  if (n < 2) return { nearest: 1, kth: 1 }
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) {
    lo[a] = Math.min(lo[a], p[i * 3 + a])
    hi[a] = Math.max(hi[a], p[i * 3 + a])
  }
  const diag = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1
  // A first guess from the area a surface through n points would have,
  // then the cell grown until most sampled points find k neighbours in it.
  let cell = Math.max(diag / Math.sqrt(n), 1e-6)
  const step = Math.max(1, Math.floor(n / SPACING_SAMPLE))
  const kk = Math.min(k, n - 1)
  for (let tries = 0; tries < 16; tries++, cell *= 1.6) {
    const grid = new Grid(p, cell, () => true)
    const first: number[] = []
    const kth: number[] = []
    for (let i = 0; i < n; i += step) {
      const d: number[] = []
      grid.near(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], (j) => {
        if (j !== i) d.push((p[j * 3] - p[i * 3]) ** 2 + (p[j * 3 + 1] - p[i * 3 + 1]) ** 2 + (p[j * 3 + 2] - p[i * 3 + 2]) ** 2)
      })
      if (d.length < kk) continue
      d.sort((a, b) => a - b)
      if (d[kk - 1] > cell * cell) continue
      first.push(Math.sqrt(d[0]))
      kth.push(Math.sqrt(d[kk - 1]))
    }
    if (kth.length >= 0.8 * Math.ceil(n / step)) {
      first.sort((a, b) => a - b)
      kth.sort((a, b) => a - b)
      return { nearest: first[first.length >> 1] || cell, kth: kth[kth.length >> 1] || cell }
    }
  }
  return { nearest: cell, kth: cell }
}

/** The smallest eigenvector of a symmetric 3 × 3 matrix (row-major, six
 *  numbers xx, xy, xz, yy, yz, zz) and its share of the trace — Jacobi
 *  sweeps, enough for a plane through a point's neighbours. */
function planeOf(c: Float64Array, out: Float64Array): number {
  const a = [
    [c[0], c[1], c[2]],
    [c[1], c[3], c[4]],
    [c[2], c[4], c[5]],
  ]
  const v = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ]
  for (let sweep = 0; sweep < 8; sweep++) {
    let off = 0
    for (let p = 0; p < 3; p++) for (let q = p + 1; q < 3; q++) off += a[p][q] * a[p][q]
    if (off < 1e-30) break
    for (let p = 0; p < 3; p++) for (let q = p + 1; q < 3; q++) {
      if (Math.abs(a[p][q]) < 1e-300) continue
      const theta = (a[q][q] - a[p][p]) / (2 * a[p][q])
      const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1))
      const cs = 1 / Math.sqrt(t * t + 1), sn = t * cs
      for (let k = 0; k < 3; k++) {
        const akp = a[k][p], akq = a[k][q]
        a[k][p] = cs * akp - sn * akq
        a[k][q] = sn * akp + cs * akq
      }
      for (let k = 0; k < 3; k++) {
        const apk = a[p][k], aqk = a[q][k]
        a[p][k] = cs * apk - sn * aqk
        a[q][k] = sn * apk + cs * aqk
      }
      for (let k = 0; k < 3; k++) {
        const vkp = v[k][p], vkq = v[k][q]
        v[k][p] = cs * vkp - sn * vkq
        v[k][q] = sn * vkp + cs * vkq
      }
    }
  }
  let m = 0
  for (let k = 1; k < 3; k++) if (a[k][k] < a[m][m]) m = k
  out[0] = v[0][m]
  out[1] = v[1][m]
  out[2] = v[2][m]
  const trace = a[0][0] + a[1][1] + a[2][2]
  return trace > 0 ? Math.max(0, a[m][m]) / trace : 0
}

/**
 * The points of the one smooth surface `seed` lies on — see the head of
 * this file. `normals` are the points' own, facing out (they orient the
 * fitted ones); a point with no normal (zero) is never taken. Refused,
 * saying why, where the seed is nowhere near the scan.
 */
export function growRegion(
  positions: ArrayLike<number>,
  normals: ArrayLike<number>,
  seed: readonly number[],
  opts: SeedOptions,
): SeedRegion {
  const n = Math.floor(positions.length / 3)
  if (n === 0) throw new Error('region.seed: the scan has no points to grow over.')
  const box = opts.box
  const inBox = (i: number) =>
    !box || (positions[i * 3] >= box.min[0] && positions[i * 3] <= box.max[0] && positions[i * 3 + 1] >= box.min[1] && positions[i * 3 + 1] <= box.max[1] && positions[i * 3 + 2] >= box.min[2] && positions[i * 3 + 2] <= box.max[2])
  const scale = scanSpacing(positions)
  const maxGap = opts.maxGap ?? scale.kth
  const maxDeg = opts.maxDeg ?? SEED_MAX_DEG
  // units-ok: an agent's refusal, its fields in mm
  if (!(maxGap > 0)) throw new Error('region.seed: maxGap must be more than 0 mm.')
  if (!(maxDeg > 0 && maxDeg < 180)) throw new Error('region.seed: maxDeg must be between 0 and 180 degrees.')
  const cosTurn = Math.cos((maxDeg * Math.PI) / 180)
  const normalReach = NORMAL_REACH * scale.kth

  // The point the seed lands on: the nearest, within reach.
  let seedVertex = -1, best = Infinity
  for (let i = 0; i < n; i++) {
    if (!inBox(i)) continue
    const d = (positions[i * 3] - seed[0]) ** 2 + (positions[i * 3 + 1] - seed[1]) ** 2 + (positions[i * 3 + 2] - seed[2]) ** 2
    if (d < best) [best, seedVertex] = [d, i]
  }
  const reach = Math.max(SEED_REACH_GAPS * maxGap, SEED_REACH_MIN_MM)
  const seedOffMm = Math.sqrt(best)
  if (seedVertex < 0) throw new Error('region.seed: no point of the scan lies in the box given.')
  // units-ok: an error's words, read in mm
  if (seedOffMm > reach) throw new Error(`region.seed: the seed lies ${seedOffMm.toFixed(1)} mm from the scan — put it on the surface (scan.nearest gives a point on it), within ${reach.toFixed(1)} mm.`)

  const grid = new Grid(positions, Math.max(maxGap, normalReach), inBox)

  // Each point's plane through its neighbours, read when first wanted:
  // the fitted normal, oriented by the points' own, and how far off a
  // plane the neighbours lie.
  const fitted = new Float32Array(n * 3)
  const variation = new Float32Array(n).fill(-1)
  const cov = new Float64Array(6)
  const ev = new Float64Array(3)
  const r2 = normalReach * normalReach
  const normalOf = (i: number): boolean => {
    if (variation[i] >= 0) return variation[i] < 2
    const px = positions[i * 3], py = positions[i * 3 + 1], pz = positions[i * 3 + 2]
    let cnt = 0, mx = 0, my = 0, mz = 0, ox = 0, oy = 0, oz = 0
    const nb: number[] = []
    grid.near(px, py, pz, (j) => {
      const dx = positions[j * 3] - px, dy = positions[j * 3 + 1] - py, dz = positions[j * 3 + 2] - pz
      if (dx * dx + dy * dy + dz * dz > r2) return
      nb.push(j)
      cnt++
      mx += dx; my += dy; mz += dz
      ox += normals[j * 3]; oy += normals[j * 3 + 1]; oz += normals[j * 3 + 2]
    })
    if (cnt < 4 || !(Math.hypot(ox, oy, oz) > 0)) {
      variation[i] = 2 // no plane: never taken
      return false
    }
    mx /= cnt; my /= cnt; mz /= cnt
    cov.fill(0)
    for (const j of nb) {
      const dx = positions[j * 3] - px - mx, dy = positions[j * 3 + 1] - py - my, dz = positions[j * 3 + 2] - pz - mz
      cov[0] += dx * dx; cov[1] += dx * dy; cov[2] += dx * dz
      cov[3] += dy * dy; cov[4] += dy * dz; cov[5] += dz * dz
    }
    variation[i] = planeOf(cov, ev)
    const s = ev[0] * ox + ev[1] * oy + ev[2] * oz < 0 ? -1 : 1
    fitted[i * 3] = s * ev[0]
    fitted[i * 3 + 1] = s * ev[1]
    fitted[i * 3 + 2] = s * ev[2]
    return true
  }

  // Where the scan stands, in cells, for a point's outward line to meet it.
  const outermost = opts.outermost !== false
  const occ = OCCUPANCY_REACH * maxGap
  const filled = new Set<number>()
  if (outermost) for (let i = 0; i < n; i++) filled.add(cellKey(Math.floor(positions[i * 3] / occ), Math.floor(positions[i * 3 + 1] / occ), Math.floor(positions[i * 3 + 2] / occ)))
  const underAnother = (j: number): boolean => {
    const nx = fitted[j * 3], ny = fitted[j * 3 + 1], nz = fitted[j * 3 + 2]
    const px = positions[j * 3], py = positions[j * 3 + 1], pz = positions[j * 3 + 2]
    let last = NaN
    for (let t = OUTWARD_SKIP * occ; t <= OUTWARD_MM; t += occ / 2) {
      const k = cellKey(Math.floor((px + t * nx) / occ), Math.floor((py + t * ny) / occ), Math.floor((pz + t * nz) / occ))
      if (k === last) continue
      last = k
      if (filled.has(k)) return true
    }
    return false
  }

  const taken = new Uint8Array(n) // 1 taken, 2 reached and left out
  if (!normalOf(seedVertex)) throw new Error('region.seed: the seed’s point has too few neighbours to read the surface’s way there — seed it where the scan is denser.')
  const fd = opts.facing?.dir ?? [fitted[seedVertex * 3], fitted[seedVertex * 3 + 1], fitted[seedVertex * 3 + 2]]
  const fl = Math.hypot(fd[0], fd[1], fd[2])
  if (!(fl > 0)) throw new Error('region.normal.dir: give a direction, not a zero vector.')
  const facing = { dir: [fd[0] / fl, fd[1] / fl, fd[2] / fl] as [number, number, number], withinDeg: opts.facing?.withinDeg ?? SEED_FACING_DEG }
  const cosFacing = Math.cos((facing.withinDeg * Math.PI) / 180)
  // The path's normal at each point taken.
  const path = new Float32Array(n * 3)
  path[seedVertex * 3] = fitted[seedVertex * 3]
  path[seedVertex * 3 + 1] = fitted[seedVertex * 3 + 1]
  path[seedVertex * 3 + 2] = fitted[seedVertex * 3 + 2]
  const order: number[] = [seedVertex]
  taken[seedVertex] = 1
  let under = 0
  const g2 = maxGap * maxGap
  for (let head = 0; head < order.length; head++) {
    const i = order[head]
    // A point on a crease is the region's edge: taken, not walked on from.
    if (head > 0 && variation[i] > CREASE_VARIATION) continue
    const px = positions[i * 3], py = positions[i * 3 + 1], pz = positions[i * 3 + 2]
    const nx = fitted[i * 3], ny = fitted[i * 3 + 1], nz = fitted[i * 3 + 2]
    const qx = path[i * 3], qy = path[i * 3 + 1], qz = path[i * 3 + 2]
    grid.near(px, py, pz, (j) => {
      if (taken[j]) return
      const dx = positions[j * 3] - px, dy = positions[j * 3 + 1] - py, dz = positions[j * 3 + 2] - pz
      const d2 = dx * dx + dy * dy + dz * dz
      if (d2 > g2) return
      if (Math.abs(dx * nx + dy * ny + dz * nz) > TANGENT_SHARE * Math.sqrt(d2)) return
      if (!normalOf(j)) return
      if (qx * fitted[j * 3] + qy * fitted[j * 3 + 1] + qz * fitted[j * 3 + 2] < cosTurn) return
      if (facing.dir[0] * fitted[j * 3] + facing.dir[1] * fitted[j * 3 + 1] + facing.dir[2] * fitted[j * 3 + 2] < cosFacing) return
      if (outermost && underAnother(j)) {
        taken[j] = 2
        under++
        return
      }
      taken[j] = 1
      order.push(j)
      const bx = (1 - PATH_SHARE) * qx + PATH_SHARE * fitted[j * 3], by = (1 - PATH_SHARE) * qy + PATH_SHARE * fitted[j * 3 + 1], bz = (1 - PATH_SHARE) * qz + PATH_SHARE * fitted[j * 3 + 2]
      const bl = Math.hypot(bx, by, bz) || 1
      path[j * 3] = bx / bl
      path[j * 3 + 1] = by / bl
      path[j * 3 + 2] = bz / bl
    })
  }
  return { vertices: Uint32Array.from(order), seedVertex, seedOffMm, spacing: scale.nearest, maxGap, normalReach, maxDeg, facing, under }
}
