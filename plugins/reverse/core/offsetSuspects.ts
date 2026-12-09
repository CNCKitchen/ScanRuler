// SPDX-License-Identifier: AGPL-3.0-only
// What an inward offset of a body — a shell's wall — is likeliest to fail
// at, read off the body before any offset is tried: two faces meeting at a
// few degrees where they were meant to run on tangent, an edge far shorter
// than the wall, a face far narrower than it. None of them fails the
// kernel's check, and each leaves the offset faces a knot to join that
// they cannot. A housing's shell failed six times so, its diagnosis
// blaming thin spots and the faces where they met, while the cause was a
// 0.09 mm edge the edge rounds left where a round met a profile arc
// coincident but not tangent after a refit (33_underRider). These are
// cheap — a look at the edges and a normal per edge end, no offset — and
// the diagnosis says them first.

import type { Vec3 } from '../../../src/core/types'
import type { RawEdge, ReKernel, Shape } from './kernel'

/** What share of the wall an edge or a face's width is under to be
 *  suspect. */
export const SUSPECT_SHARE = 0.1
/** Two faces meeting at more than this, degrees, and up to KINK_MAX_DEG,
 *  meet at a kink: under it they run on tangent, as a round's do to a
 *  micro-degree. */
const KINK_MIN_DEG = 0.02
/** Past this, degrees, a corner someone meant — as the sketch's kinks
 *  have it (sketchNearMiss.ts). */
const KINK_MAX_DEG = 5

export type SuspectKind = 'kink' | 'shortEdge' | 'narrowFace'

export interface Suspect {
  kind: SuspectKind
  /** The figure: degrees for a kink, mm for an edge's length or a face's
   *  width. */
  off: number
  at: Vec3
  /** The faces concerned, by hash. */
  faces: number[]
  /** Where to draw it: the edge, or the face's edges. */
  where: Float32Array[]
}

/**
 * The suspects of a body for an inward offset of `wall`, read off its
 * edges (as kernel.edges gives them) and faces: kinks — the faces either
 * side of an edge meeting at between KINK_MIN_DEG and KINK_MAX_DEG, read
 * off the faces' own surfaces at its middle; edges under SUSPECT_SHARE of
 * the wall; faces whose width (twice their area over the length round
 * them) is under that share. The kinks first, then the shortest edges and
 * the narrowest faces.
 */
export function offsetSuspects(kernel: ReKernel, shape: Shape, edges: readonly RawEdge[], wall: number): Suspect[] {
  const under = SUSPECT_SHARE * wall
  const kinks: Suspect[] = []
  const short: Suspect[] = []
  const narrow: Suspect[] = []
  // Each face's normals read once, at the middles of all its edges.
  const asked = new Map<number, Vec3[]>()
  const between = edges.filter((e) => e.faceHashes.length === 2 && e.faceHashes[0] !== e.faceHashes[1])
  for (const e of between) for (const h of e.faceHashes) (asked.get(h) ?? asked.set(h, []).get(h)!).push(e.mid)
  const normals = new Map<number, Vec3[]>()
  for (const [h, points] of asked) normals.set(h, kernel.faceNormals(shape, h, points))
  const taken = new Map<number, number>()
  const next = (h: number) => {
    const i = taken.get(h) ?? 0
    taken.set(h, i + 1)
    return normals.get(h)![i]
  }
  for (const e of between) {
    const [a, b] = e.faceHashes
    const na = next(a)
    const nb = next(b)
    // A face's normal may come reversed: the sign does not count.
    const deg = (Math.acos(Math.min(1, Math.abs(na[0] * nb[0] + na[1] * nb[1] + na[2] * nb[2]))) * 180) / Math.PI
    if (deg > KINK_MIN_DEG && deg <= KINK_MAX_DEG) kinks.push({ kind: 'kink', off: deg, at: e.mid, faces: [a, b], where: [e.polyline] })
  }
  for (const e of edges) {
    if (e.length > 0 && e.length < under) short.push({ kind: 'shortEdge', off: e.length, at: e.mid, faces: [...new Set(e.faceHashes)], where: [e.polyline] })
  }
  const round = new Map<number, { length: number; lines: Float32Array[] }>()
  for (const e of edges) {
    for (const h of new Set(e.faceHashes)) {
      const r = round.get(h) ?? round.set(h, { length: 0, lines: [] }).get(h)!
      r.length += e.length
      r.lines.push(e.polyline)
    }
  }
  for (const f of kernel.faces(shape)) {
    const r = round.get(f.hash)
    if (!r || !(r.length > 0) || !(f.area > 0)) continue
    const width = (2 * f.area) / r.length
    if (width < under) narrow.push({ kind: 'narrowFace', off: width, at: f.centroid, faces: [f.hash], where: r.lines })
  }
  const bySize = (x: Suspect, y: Suspect) => x.off - y.off
  return [...kinks.sort(bySize), ...short.sort(bySize), ...narrow.sort(bySize)]
}
