// SPDX-License-Identifier: AGPL-3.0-only
// A surface's region grown from a seed over one smooth surface of the scan
// — a mesh's vertices or a cloud's points alike, by where they lie and the
// way they face, with no triangles needed.
//
// A box and a facing angle take every surface facing that way in the box:
// on a lamp, the lens and the housing walls behind it that face the same
// way, and a fit through both runs away. Grown from a point on the lens,
// the region walks from point to point while
//   - the next point lies within maxGap (a few of the scan's spacings — a
//     marker hole or a scan gap narrower than that is crossed),
//   - its normal turns by under maxDeg from the point it is reached from
//     (a crease stops it: the lens meeting the housing, a dome meeting the
//     face it sits on), and
//   - it lies near the tangent plane of that point, not across it: a sheet
//     a millimetre or two under the surface — the inside of a thin shell,
//     the part under a clear cover — is reached only across its gap,
//     square to the surface, and that step is refused. So the region keeps
//     to the outermost layer it was seeded on.

/** Neighbours further than this many of the scan's spacings apart are not
 *  joined, unless maxGap says otherwise. */
export const SEED_GAP_SPACINGS = 3
/** How far the normal may turn in one step, degrees, unless told. */
export const SEED_MAX_DEG = 15
/** A step may leave the tangent plane by at most this share of its
 *  length (about 20°): along the surface, not across to a sheet under it. */
const TANGENT_SHARE = 0.35
/** A seed further than this many spacings from the scan (and 5 mm) is
 *  refused: it names no surface. */
const SEED_REACH_SPACINGS = 10
const SEED_REACH_MIN_MM = 5
/** How many points the spacing is read from. */
const SPACING_SAMPLE = 2000

export interface SeedOptions {
  /** Degrees the normal may turn from one point to the next. */
  maxDeg?: number
  /** mm: the widest gap the region crosses. */
  maxGap?: number
  /** Only points inside this box are walked. */
  box?: { min: readonly number[]; max: readonly number[] }
}

export interface SeedRegion {
  /** The indices of the points taken, in the order reached. */
  vertices: Uint32Array
  /** The point the seed landed on, and how far from the seed it lies. */
  seedVertex: number
  seedOffMm: number
  /** The scan's spacing read here, and the gap and turn walked with. */
  spacing: number
  maxGap: number
  maxDeg: number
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
      const k = this.key(this.c(p[i * 3]), this.c(p[i * 3 + 1]), this.c(p[i * 3 + 2]))
      const list = this.cells.get(k)
      if (list) list.push(i)
      else this.cells.set(k, [i])
    }
  }
  private c(x: number): number {
    return Math.floor(x / this.cell)
  }
  private key(a: number, b: number, c: number): number {
    // Cells within ±2^16 of the origin each way (a 0.3 mm cell spans 39 m),
    // packed under 2^53 so the key stays exact.
    return ((a + 65536) * 131072 + (b + 65536)) * 131072 + (c + 65536)
  }
  /** Calls `f` with every point in the 27 cells about (x, y, z). */
  near(x: number, y: number, z: number, f: (j: number) => void): void {
    const a = this.c(x), b = this.c(y), c = this.c(z)
    for (let da = -1; da <= 1; da++) for (let db = -1; db <= 1; db++) for (let dc = -1; dc <= 1; dc++) {
      const list = this.cells.get(this.key(a + da, b + db, c + dc))
      if (list) for (const j of list) f(j)
    }
  }
}

/** The scan's typical spacing: the median distance from a spread of its
 *  points to their nearest neighbour. */
export function scanSpacing(p: ArrayLike<number>): number {
  const n = Math.floor(p.length / 3)
  if (n < 2) return 1
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
    lo[k] = Math.min(lo[k], p[i * 3 + k])
    hi[k] = Math.max(hi[k], p[i * 3 + k])
  }
  const diag = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1
  // A first guess from the area a surface through n points would have,
  // then the cell grown until most sampled points find a neighbour in it.
  let cell = Math.max(diag / Math.sqrt(n), 1e-6)
  const step = Math.max(1, Math.floor(n / SPACING_SAMPLE))
  for (let tries = 0; tries < 12; tries++, cell *= 2) {
    const grid = new Grid(p, cell, () => true)
    const d: number[] = []
    for (let i = 0; i < n; i += step) {
      let best = Infinity
      grid.near(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], (j) => {
        if (j === i) return
        const dd = (p[j * 3] - p[i * 3]) ** 2 + (p[j * 3 + 1] - p[i * 3 + 1]) ** 2 + (p[j * 3 + 2] - p[i * 3 + 2]) ** 2
        if (dd < best) best = dd
      })
      if (best <= cell * cell) d.push(Math.sqrt(best))
    }
    if (d.length >= 0.8 * Math.ceil(n / step)) {
      d.sort((a, b) => a - b)
      return d[d.length >> 1] || cell
    }
  }
  return cell
}

/**
 * The points of the one smooth surface `seed` lies on — see the head of
 * this file. `normals` are the points' own, facing out; a point with no
 * normal (zero) is never taken. Refused, saying why, where the seed is
 * nowhere near the scan.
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
  const spacing = scanSpacing(positions)
  const maxGap = opts.maxGap ?? SEED_GAP_SPACINGS * spacing
  const maxDeg = opts.maxDeg ?? SEED_MAX_DEG
  // units-ok: an agent's refusal, its fields in mm
  if (!(maxGap > 0)) throw new Error('region.seed: maxGap must be more than 0 mm.')
  if (!(maxDeg > 0 && maxDeg < 180)) throw new Error('region.seed: maxDeg must be between 0 and 180 degrees.')
  const cosTurn = Math.cos((maxDeg * Math.PI) / 180)

  // The point the seed lands on: the nearest, within reach.
  let seedVertex = -1, best = Infinity
  for (let i = 0; i < n; i++) {
    if (!inBox(i)) continue
    const d = (positions[i * 3] - seed[0]) ** 2 + (positions[i * 3 + 1] - seed[1]) ** 2 + (positions[i * 3 + 2] - seed[2]) ** 2
    if (d < best) [best, seedVertex] = [d, i]
  }
  const reach = Math.max(SEED_REACH_SPACINGS * spacing, SEED_REACH_MIN_MM)
  const seedOffMm = Math.sqrt(best)
  if (seedVertex < 0) throw new Error('region.seed: no point of the scan lies in the box given.')
  // units-ok: an error's words, read in mm
  if (seedOffMm > reach) throw new Error(`region.seed: the seed lies ${seedOffMm.toFixed(1)} mm from the scan — put it on the surface (scan.nearest gives a point on it), within ${reach.toFixed(1)} mm.`)

  const grid = new Grid(positions, maxGap, inBox)
  const taken = new Uint8Array(n)
  const order: number[] = [seedVertex]
  taken[seedVertex] = 1
  const g2 = maxGap * maxGap
  for (let head = 0; head < order.length; head++) {
    const i = order[head]
    const px = positions[i * 3], py = positions[i * 3 + 1], pz = positions[i * 3 + 2]
    let nx = normals[i * 3], ny = normals[i * 3 + 1], nz = normals[i * 3 + 2]
    const nl = Math.hypot(nx, ny, nz)
    if (!(nl > 0)) continue
    nx /= nl; ny /= nl; nz /= nl
    grid.near(px, py, pz, (j) => {
      if (taken[j]) return
      const dx = positions[j * 3] - px, dy = positions[j * 3 + 1] - py, dz = positions[j * 3 + 2] - pz
      const d2 = dx * dx + dy * dy + dz * dz
      if (d2 > g2) return
      const mx = normals[j * 3], my = normals[j * 3 + 1], mz = normals[j * 3 + 2]
      const ml = Math.hypot(mx, my, mz)
      if (!(ml > 0)) return
      if ((nx * mx + ny * my + nz * mz) / ml < cosTurn) return
      if (Math.abs(dx * nx + dy * ny + dz * nz) > TANGENT_SHARE * Math.sqrt(d2)) return
      taken[j] = 1
      order.push(j)
    })
  }
  return { vertices: Uint32Array.from(order), seedVertex, seedOffMm, spacing, maxGap, maxDeg }
}
