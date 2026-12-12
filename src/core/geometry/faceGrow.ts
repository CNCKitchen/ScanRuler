// SPDX-License-Identifier: AGPL-3.0-only
// A face of a triangle mesh, grown from one triangle: every triangle that
// can be reached from it over surface that has not turned away by more than
// a given angle. What a click takes with the marking tools' Face gesture —
// the flat of a part up to its edges, a bore up to its rim — read off the
// mesh alone, with nothing fitted.
//
// The angle is measured one of two ways. Against the spot clicked: the face
// is the surface round it that faces the same way, and ends where the part
// has turned further, at an edge or part of the way round a rounded one.
// That holds on a scan, whose edges are rounded more finely than its noise
// is rough. Or from one triangle to the next (`follow`): the face goes on
// round a bore or a fillet however far, and ends only at an edge sharper
// than the angle — for a mesh with crisp edges, an STL out of CAD.

export interface FaceGrowOptions {
  /** Measure the angle from each triangle to the next and not against the
   *  spot clicked. */
  follow?: boolean
  /** Triangles to leave out: the face does not pass through them. */
  skip?: (triangle: number) => boolean
}

/** How many edges out from the triangle clicked its neighbours count
 *  towards the direction the spot faces, and the most any of them may face
 *  away from it: the spot is the surface at the click, however wide the
 *  angle the face is then grown to. */
const SPOT_RINGS = 2
const SPOT_COS = Math.cos(Math.PI / 6)

/**
 * The triangles of the face `seed` lies on, `seed` first, in the order they
 * were reached.
 *
 * `across` is the mesh's triangleAdjacency (the slot across each edge, −1
 * for none) and `indices` its welded triangles; `cosLimit` is the cosine of
 * the angle. Against the spot, a triangle is of the face while its normal
 * is within the angle of the spot's: the mean, by area, of the normals of
 * the triangle clicked and of those within two edges of it that are
 * themselves within the angle of it, or 30° if that is less — one triangle
 * of a scan faces where
 * its noise left it, and a triangle beside an edge has neighbours on the
 * far side of it that are no part of the spot. Following, two neighbours
 * are one face where their normals are within the angle.
 *
 * Two triangles wound against each other — an edge both run along the same
 * way — are compared as if one were turned over: a mesh wound
 * inconsistently is still one surface. A triangle with no area has no
 * normal: it is taken with the face that reaches it and, following, stands
 * for the triangle it was reached from.
 */
export function growFace(
  positions: ArrayLike<number>,
  indices: ArrayLike<number>,
  across: Int32Array,
  seed: number,
  cosLimit: number,
  options: FaceGrowOptions = {},
): Uint32Array {
  const { skip } = options
  const triangles = Math.floor(indices.length / 3)
  if (!(seed >= 0 && seed < triangles) || skip?.(seed)) return new Uint32Array(0)

  // A triangle's normal into `n` at `at`, as long as twice its area; its
  // length, 0 for one with no area.
  const n = new Float64Array(9)
  const normal = (t: number, at: number): number => {
    const a = 3 * indices[3 * t], b = 3 * indices[3 * t + 1], c = 3 * indices[3 * t + 2]
    const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2]
    const vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2]
    n[at] = uy * vz - uz * vy
    n[at + 1] = uz * vx - ux * vz
    n[at + 2] = ux * vy - uy * vx
    return Math.hypot(n[at], n[at + 1], n[at + 2])
  }
  /** The cosine between the normals at 0 and at 3, of lengths `la`, `lb`. */
  const cosine = (la: number, lb: number) => (n[0] * n[3] + n[1] * n[4] + n[2] * n[5]) / (la * lb)

  const taken = new Uint8Array(triangles)
  const queue = new Uint32Array(triangles)
  // Whether each taken triangle is wound against the one clicked, by the
  // way it was reached.
  const against = new Uint8Array(triangles)
  // Wound alike, two triangles run along their shared edge in opposite
  // directions.
  const woundAgainst = (s: number, o: number) => indices[s] === indices[o]

  // The direction the spot faces, at 6 — not when following, or when the
  // triangle clicked has no area to say.
  let spot = false
  if (!options.follow) {
    const spotCos = Math.max(cosLimit, SPOT_COS)
    const seedLength = normal(seed, 0)
    if (seedLength > 0) {
      let sx = n[0], sy = n[1], sz = n[2]
      let head = 0
      let tail = 0
      queue[tail++] = seed
      taken[seed] = 1
      for (let ring = 0; ring < SPOT_RINGS; ring++) {
        const end = tail
        for (; head < end; head++) {
          const t = queue[head]
          for (let k = 0; k < 3; k++) {
            const s = 3 * t + k
            const o = across[s]
            if (o < 0) continue
            const u = Math.floor(o / 3)
            if (taken[u] || skip?.(u)) continue
            const length = normal(u, 3)
            if (!(length > 0)) continue
            const turned = against[t] !== (woundAgainst(s, o) ? 1 : 0)
            const sign = turned ? -1 : 1
            if (sign * cosine(seedLength, length) < spotCos) continue
            taken[u] = 1
            against[u] = turned ? 1 : 0
            queue[tail++] = u
            sx += sign * n[3]
            sy += sign * n[4]
            sz += sign * n[5]
          }
        }
      }
      for (let i = 0; i < tail; i++) taken[queue[i]] = 0
      const length = Math.hypot(sx, sy, sz)
      if (length > 0) {
        n[6] = sx / length
        n[7] = sy / length
        n[8] = sz / length
        spot = true
      }
    }
  }

  // Following: the triangle whose normal stands for each queued one, and
  // whether it is to be read turned over — itself and no, unless it has no
  // area.
  const stand = new Int32Array(spot ? 0 : triangles)
  const turnedOver = new Uint8Array(spot ? 0 : triangles)
  let head = 0
  let tail = 0
  queue[tail++] = seed
  taken[seed] = 1
  against[seed] = 0
  if (!spot) stand[seed] = normal(seed, 0) > 0 ? seed : -1

  while (head < tail) {
    const t = queue[head++]
    const from = spot ? -1 : stand[t]
    const fromLength = from >= 0 ? normal(from, 0) : 0
    for (let k = 0; k < 3; k++) {
      const s = 3 * t + k
      const o = across[s]
      if (o < 0) continue
      const u = Math.floor(o / 3)
      if (taken[u] || skip?.(u)) continue
      const opposed = woundAgainst(s, o)
      const length = normal(u, 3)
      if (spot) {
        const turned = against[t] !== (opposed ? 1 : 0)
        if (length > 0) {
          const dot = (n[6] * n[3] + n[7] * n[4] + n[8] * n[5]) / length
          if ((turned ? -dot : dot) < cosLimit) continue
        }
        against[u] = turned ? 1 : 0
      } else {
        const flip = (turnedOver[t] === 1) !== opposed
        if (fromLength > 0 && length > 0) {
          const dot = cosine(fromLength, length)
          if ((flip ? -dot : dot) < cosLimit) continue
        }
        // One with no area passes on the normal it was reached with, as
        // that one would be read from its side of the edge.
        stand[u] = length > 0 ? u : from
        turnedOver[u] = length > 0 ? 0 : flip ? 1 : 0
      }
      taken[u] = 1
      queue[tail++] = u
    }
  }
  return queue.slice(0, tail)
}
