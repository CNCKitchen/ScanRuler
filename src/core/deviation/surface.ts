// SPDX-License-Identifier: AGPL-3.0-only
// A triangle mesh prepared for signed closest-point queries: the reference a
// scan is aligned to and measured against, and any other mesh a nearest point
// is wanted on. The distance comes from a BVH; the sign is the part that has
// to be right. It is read off the pseudonormal of whichever vertex, edge or
// face the closest point lands on — exact on a closed mesh, where the nearest
// face's normal would speckle every sharp edge with false flips. A second
// query finds the nearest surface that faces a given way, for a point whose
// nearest one faces back at it.

import * as THREE from 'three'
import { INTERSECTED, MeshBVH, NOT_INTERSECTED, SAH } from 'three-mesh-bvh'

/** Where on a triangle the closest point landed. Which normal is the correct
 *  one to sign a distance with depends on this: a point that projects into the
 *  interior of a face is signed by that face, but one that lands on a shared
 *  edge or a corner has to be signed by a normal representing *every* face
 *  meeting there, or the sign flips arbitrarily along the seam. */
const enum Feature {
  VertexA = 0,
  VertexB = 1,
  VertexC = 2,
  EdgeAB = 3,
  EdgeAC = 4,
  EdgeBC = 5,
  Face = 6,
}

export interface ClosestHit {
  /** Unsigned distance to the surface. */
  distance: number
  /** Negative when the query point lies inside the solid. */
  signed: number
  /** The closest point itself. */
  px: number
  py: number
  pz: number
  /** Outward pseudonormal at the closest point — the plane for point-to-plane
   *  ICP, and the direction that defines the sign. */
  nx: number
  ny: number
  nz: number
  faceIndex: number
}

export function emptyHit(): ClosestHit {
  return { distance: 0, signed: 0, px: 0, py: 0, pz: 0, nx: 0, ny: 0, nz: 1, faceIndex: -1 }
}

/** Closest point on a triangle, in barycentric form, plus which feature of the
 *  triangle it belongs to (Ericson, *Real-Time Collision Detection*, §5.1.5 —
 *  the branch that fires *is* the classification, so no epsilon-comparison of
 *  barycentric coordinates is needed and the seam is exact). */
export function closestOnTriangle(
  px: number, py: number, pz: number,
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
  cx: number, cy: number, cz: number,
  out: Float64Array, // [x, y, z, feature]
): void {
  const abx = bx - ax, aby = by - ay, abz = bz - az
  const acx = cx - ax, acy = cy - ay, acz = cz - az
  const apx = px - ax, apy = py - ay, apz = pz - az

  const d1 = abx * apx + aby * apy + abz * apz
  const d2 = acx * apx + acy * apy + acz * apz
  if (d1 <= 0 && d2 <= 0) {
    out[0] = ax; out[1] = ay; out[2] = az; out[3] = Feature.VertexA
    return
  }

  const bpx = px - bx, bpy = py - by, bpz = pz - bz
  const d3 = abx * bpx + aby * bpy + abz * bpz
  const d4 = acx * bpx + acy * bpy + acz * bpz
  if (d3 >= 0 && d4 <= d3) {
    out[0] = bx; out[1] = by; out[2] = bz; out[3] = Feature.VertexB
    return
  }

  const vc = d1 * d4 - d3 * d2
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3)
    out[0] = ax + abx * v; out[1] = ay + aby * v; out[2] = az + abz * v
    out[3] = Feature.EdgeAB
    return
  }

  const cpx = px - cx, cpy = py - cy, cpz = pz - cz
  const d5 = abx * cpx + aby * cpy + abz * cpz
  const d6 = acx * cpx + acy * cpy + acz * cpz
  if (d6 >= 0 && d5 <= d6) {
    out[0] = cx; out[1] = cy; out[2] = cz; out[3] = Feature.VertexC
    return
  }

  const vb = d5 * d2 - d1 * d6
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6)
    out[0] = ax + acx * w; out[1] = ay + acy * w; out[2] = az + acz * w
    out[3] = Feature.EdgeAC
    return
  }

  const va = d3 * d6 - d5 * d4
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6))
    out[0] = bx + (cx - bx) * w; out[1] = by + (cy - by) * w; out[2] = bz + (cz - bz) * w
    out[3] = Feature.EdgeBC
    return
  }

  const denom = 1 / (va + vb + vc)
  const v = vb * denom
  const w = vc * denom
  out[0] = ax + abx * v + acx * w
  out[1] = ay + aby * v + acy * w
  out[2] = az + abz * v + acz * w
  out[3] = Feature.Face
}

/** What ICP and the alignments pair a scan with: a triangle mesh
 *  (NominalSurface) or a point cloud (CloudSurface). Only a NominalSurface
 *  can go to the helper workers, which rebuild it from its triangles. */
export interface ClosestSurface {
  readonly positions: Float32Array
  readonly bboxDiagonal: number
  /** Signed distance from a point to the surface; false when nothing lies
   *  within `maxDistance`. On a cloud `maxDistance` bounds the distance to
   *  the nearest point, not to its tangent plane. */
  closest(x: number, y: number, z: number, out: ClosestHit, maxDistance?: number): boolean
  /** The nearest surface whose normal n satisfies `n · (nx, ny, nz) >= minDot`. */
  closestFacing(
    x: number, y: number, z: number,
    nx: number, ny: number, nz: number,
    minDot: number,
    out: ClosestHit,
    maxDistance?: number,
  ): boolean
}

/**
 * The nominal geometry, prepared for signed closest-point queries.
 *
 * The distance itself is easy; the *sign* is the part that has to be right.
 * Taking it from the normal of the nearest face is wrong wherever the nearest
 * point lies on an edge or a corner — and against a CAD part full of sharp
 * pockets and bores, a scanned surface projects onto those seams constantly,
 * which would speckle every edge of the map with false inside/outside flips.
 *
 * So each edge and vertex carries a pseudonormal instead: the angle-weighted
 * sum of the normals of the faces meeting there. Bærentzen & Aanæs showed
 * that signing by the pseudonormal of whichever feature the closest point
 * actually belongs to gives the exact sign for any closed mesh, which is why
 * the nominal has to be watertight (and why the scan, which is not, is never
 * the thing being queried).
 */
export class NominalSurface implements ClosestSurface {
  readonly positions: Float32Array
  readonly index: Uint32Array
  readonly triangleCount: number
  readonly vertexCount: number
  readonly bboxMin: [number, number, number]
  readonly bboxMax: [number, number, number]
  readonly bboxDiagonal: number

  private bvh: MeshBVH
  private faceNormal: Float32Array
  /** 1 for a face of no area, left out of the pseudonormals. */
  private degenerate: Uint8Array
  private vertexNormal: Float32Array
  private edgeNormal: Float32Array
  /** Unique edges in CSR form, bucketed by the smaller vertex index: bucket v
   *  holds the larger endpoints of every edge (v, >v), and an edge's position
   *  in `edgeOther` is its id into `edgeNormal`. A JS Map cannot hold this
   *  table — V8 caps a Map at 2^24 entries, and a scan-sized reference mesh
   *  (~11M+ triangles) has more edges than that. */
  private edgeOffsets: Uint32Array
  private edgeOther: Uint32Array
  private probe = new THREE.Vector3()
  private target = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 }
  private scratch = new Float64Array(4)
  private normalRay = new THREE.Ray()
  /** Closest point on the triangle currently under test by closestFacing. */
  private facingNear = new THREE.Vector3()

  constructor(positions: Float32Array, indices: Uint32Array) {
    this.positions = positions
    this.vertexCount = positions.length / 3

    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geometry.setIndex(new THREE.BufferAttribute(indices.slice(), 1))
    // SAH costs a little more to build than the median split and pays it back
    // many times over: every scan vertex is one descent of this tree.
    this.bvh = new MeshBVH(geometry, { strategy: SAH, maxLeafTris: 8 })
    // MeshBVH reorders the index buffer in place, so the normals below — which
    // are looked up by the face index the BVH reports — must be built from the
    // buffer as it stands *after* the tree.
    this.index = geometry.getIndex()!.array as Uint32Array
    this.triangleCount = this.index.length / 3

    const box = new THREE.Box3().setFromBufferAttribute(
      geometry.getAttribute('position') as THREE.BufferAttribute,
    )
    this.bboxMin = [box.min.x, box.min.y, box.min.z]
    this.bboxMax = [box.max.x, box.max.y, box.max.z]
    this.bboxDiagonal = box.min.distanceTo(box.max)

    this.faceNormal = new Float32Array(this.triangleCount * 3)
    this.degenerate = new Uint8Array(this.triangleCount)
    this.vertexNormal = new Float32Array(this.vertexCount * 3)
    this.buildFaceAndVertexNormals()
    const edges = this.buildEdgeTable()
    this.edgeOffsets = edges.offsets
    this.edgeOther = edges.other
    this.edgeNormal = edges.normals
    normalizeTriples(this.vertexNormal)
    normalizeTriples(this.edgeNormal)
  }

  /** Id of the undirected edge (a, b), or -1 if no face uses it. */
  private edgeIndex(a: number, b: number): number {
    const m = a < b ? a : b
    const other = a < b ? b : a
    const end = this.edgeOffsets[m + 1]
    for (let i = this.edgeOffsets[m]; i < end; i++) {
      if (this.edgeOther[i] === other) return i
    }
    return -1
  }

  private buildFaceAndVertexNormals(): void {
    const p = this.positions
    const idx = this.index
    for (let f = 0; f < this.triangleCount; f++) {
      const ia = idx[f * 3], ib = idx[f * 3 + 1], ic = idx[f * 3 + 2]
      const ax = p[ia * 3], ay = p[ia * 3 + 1], az = p[ia * 3 + 2]
      const bx = p[ib * 3], by = p[ib * 3 + 1], bz = p[ib * 3 + 2]
      const cx = p[ic * 3], cy = p[ic * 3 + 1], cz = p[ic * 3 + 2]
      const ux = bx - ax, uy = by - ay, uz = bz - az
      const vx = cx - ax, vy = cy - ay, vz = cz - az
      let nx = uy * vz - uz * vy
      let ny = uz * vx - ux * vz
      let nz = ux * vy - uy * vx
      const len = Math.hypot(nx, ny, nz)
      // A triangle of no area — three corners on a line, as tessellators
      // leave along seams — has no normal of its own. Its stand-in (+Z) must
      // not reach its corners' and edges' pseudonormals: at the middle corner
      // it subtends 180° and would outweigh the real faces, turning the sign
      // next to it (issue 34). Its sides are still sides of real faces.
      const degenerate = !(len > 1e-20 && len > 1e-6 * Math.hypot(ux, uy, uz) * Math.hypot(vx, vy, vz))
      if (!degenerate) {
        nx /= len; ny /= len; nz /= len
      } else {
        nx = 0; ny = 0; nz = 1
        this.degenerate[f] = 1
      }
      this.faceNormal[f * 3] = nx
      this.faceNormal[f * 3 + 1] = ny
      this.faceNormal[f * 3 + 2] = nz
      if (degenerate) continue

      // Vertex pseudonormal: weighted by the angle the face subtends there, so
      // the result is independent of how finely the surface is triangulated.
      // Spelled out per corner: this loop runs once per face of a scan-sized
      // mesh, where even a small tuple array per corner would swamp the GC.
      this.accumulateVertexNormal(ia, bx - ax, by - ay, bz - az, cx - ax, cy - ay, cz - az, nx, ny, nz)
      this.accumulateVertexNormal(ib, ax - bx, ay - by, az - bz, cx - bx, cy - by, cz - bz, nx, ny, nz)
      this.accumulateVertexNormal(ic, ax - cx, ay - cy, az - cz, bx - cx, by - cy, bz - cz, nx, ny, nz)
    }
  }

  private accumulateVertexNormal(
    vi: number,
    e1x: number, e1y: number, e1z: number,
    e2x: number, e2y: number, e2z: number,
    nx: number, ny: number, nz: number,
  ): void {
    const l1 = Math.hypot(e1x, e1y, e1z)
    const l2 = Math.hypot(e2x, e2y, e2z)
    if (!(l1 > 1e-20 && l2 > 1e-20)) return
    const cos = Math.min(1, Math.max(-1, (e1x * e2x + e1y * e2y + e1z * e2z) / (l1 * l2)))
    const w = Math.acos(cos)
    this.vertexNormal[vi * 3] += nx * w
    this.vertexNormal[vi * 3 + 1] += ny * w
    this.vertexNormal[vi * 3 + 2] += nz * w
  }

  /** Edge pseudonormals: for each unique edge, the plain sum of the (usually
   *  two) adjacent face normals. Three passes over the faces — count, dedup,
   *  accumulate — all into flat typed arrays sized by the incidence count, so
   *  the only per-edge cost is a short scan of one vertex's bucket. */
  private buildEdgeTable(): { offsets: Uint32Array; other: Uint32Array; normals: Float32Array } {
    const idx = this.index
    const vcount = this.vertexCount

    // Count edge incidences per smaller endpoint; prefix-sum into bucket
    // bounds. Each bucket is sized for its incidences (3 per face), an upper
    // bound on its unique edges.
    const dupOffsets = new Uint32Array(vcount + 1)
    for (let f = 0; f < this.triangleCount; f++) {
      const ia = idx[f * 3], ib = idx[f * 3 + 1], ic = idx[f * 3 + 2]
      dupOffsets[(ia < ib ? ia : ib) + 1]++
      dupOffsets[(ia < ic ? ia : ic) + 1]++
      dupOffsets[(ib < ic ? ib : ic) + 1]++
    }
    for (let v = 0; v < vcount; v++) dupOffsets[v + 1] += dupOffsets[v]

    // Dedup within each bucket: append the larger endpoint unless present.
    const dupOther = new Uint32Array(dupOffsets[vcount])
    const cursor = dupOffsets.slice(0, vcount)
    for (let f = 0; f < this.triangleCount; f++) {
      const ia = idx[f * 3], ib = idx[f * 3 + 1], ic = idx[f * 3 + 2]
      insertEdge(dupOffsets, dupOther, cursor, ia, ib)
      insertEdge(dupOffsets, dupOther, cursor, ia, ic)
      insertEdge(dupOffsets, dupOther, cursor, ib, ic)
    }

    // Compact the partly-filled buckets into exact-size CSR arrays.
    const offsets = new Uint32Array(vcount + 1)
    for (let v = 0; v < vcount; v++) {
      offsets[v + 1] = offsets[v] + (cursor[v] - dupOffsets[v])
    }
    const other = new Uint32Array(offsets[vcount])
    for (let v = 0; v < vcount; v++) {
      let w = offsets[v]
      for (let i = dupOffsets[v]; i < cursor[v]; i++) other[w++] = dupOther[i]
    }
    this.edgeOffsets = offsets
    this.edgeOther = other

    const normals = new Float32Array(offsets[vcount] * 3)
    for (let f = 0; f < this.triangleCount; f++) {
      if (this.degenerate[f]) continue
      const ia = idx[f * 3], ib = idx[f * 3 + 1], ic = idx[f * 3 + 2]
      const nx = this.faceNormal[f * 3]
      const ny = this.faceNormal[f * 3 + 1]
      const nz = this.faceNormal[f * 3 + 2]
      accumulate3(normals, this.edgeIndex(ia, ib), nx, ny, nz)
      accumulate3(normals, this.edgeIndex(ia, ic), nx, ny, nz)
      accumulate3(normals, this.edgeIndex(ib, ic), nx, ny, nz)
    }
    return { offsets, other, normals }
  }

  /** Signed distance from a point to the surface. Returns false only when the
   *  BVH finds nothing within `maxDistance`, which lets a caller cap the search
   *  and skip the tail of the tree. */
  closest(x: number, y: number, z: number, out: ClosestHit, maxDistance = Infinity): boolean {
    this.probe.set(x, y, z)
    const hit = this.bvh.closestPointToPoint(this.probe, this.target, 0, maxDistance)
    if (!hit) return false
    this.fillHit(x, y, z, hit.faceIndex, out)
    return true
  }

  /** Scan support for an unoriented surface. If the nearest triangle faces
   *  across the query normal, look along that normal for the actual wall.
   *  Searching on the normal avoids borrowing support around its edge. */
  hasAlignedSurface(x: number, y: number, z: number, nx: number, ny: number, nz: number, minDot: number, out: ClosestHit, tolerance: number): boolean {
    if (!this.closest(x, y, z, out, tolerance)) return false
    const faces = this.faceNormal
    const aligned = (face: number) => {
      const f = face * 3
      return Math.abs(faces[f] * nx + faces[f + 1] * ny + faces[f + 2] * nz) >= minDot
    }
    // An interior closest point projects onto an actual triangle. A hit
    // clamped to its rim may lie just beyond the extent of the scan.
    if (this.scratch[3] === Feature.Face && aligned(out.faceIndex)) return true
    this.normalRay.origin.set(x - nx * tolerance, y - ny * tolerance, z - nz * tolerance)
    this.normalRay.direction.set(nx, ny, nz)
    return this.bvh.raycast(this.normalRay, THREE.DoubleSide, 0, 2 * tolerance).some((hit) => hit.faceIndex != null && aligned(hit.faceIndex))
  }

  /** The signed reading off one triangle already known to be the nearest —
   *  the face a GPU search found (see gpuNearest.ts) — resolved here in
   *  doubles, with the same pseudonormal sign `closest` gives. */
  closestOnFace(x: number, y: number, z: number, face: number, out: ClosestHit): void {
    this.fillHit(x, y, z, face, out)
  }

  /** The tree flattened for a GPU search: three-mesh-bvh's own node buffer,
   *  32 bytes a node — six float bounds, then for a leaf the first triangle
   *  and a 16-bit count flagged 0xFFFF, and for an inner node the word offset
   *  of its right child, the left following directly. Its triangle order is
   *  the reordered `index`, so a leaf's triangles are the face ids `closest`
   *  reports. Null for a tree built in more than one root. */
  flatTree(): Uint32Array | null {
    const roots = (this.bvh as unknown as { _roots: ArrayBuffer[] })._roots
    return roots.length === 1 ? new Uint32Array(roots[0]) : null
  }

  /**
   * The same query, restricted to surface that faces roughly the way the query
   * point does: the nearest triangle whose outward normal satisfies
   * `n · (nx, ny, nz) >= minDot`, within `maxDistance`.
   *
   * Plain `closest` takes the nearest surface whatever it is facing, which is
   * right for nearly every point — the map wants the distance to the part, and
   * the sign says which side of it the point fell on. It goes wrong across a
   * thin wall, inside a bore, or in the gap between a boss and its pocket,
   * where the nearest reference surface can be the one facing back at the
   * point. For *fitting* that is worst of all: a caller that only rejects such
   * a pair afterwards throws the point away entirely — so surface the user
   * explicitly marked as being the part ends up contributing nothing, and the
   * pose is decided by whatever subset happened to land on same-facing
   * surface. For the map it is a reading taken off the wrong wall. Searching
   * with the facing test *inside* it pairs the point with the surface it
   * actually came off.
   *
   * Bounded and best-first: the traversal order is by box distance and a node
   * further away than the best triangle so far is not opened, so on the small
   * gate a fine fit runs under this touches a handful of triangles.
   */
  closestFacing(
    x: number, y: number, z: number,
    nx: number, ny: number, nz: number,
    minDot: number,
    out: ClosestHit,
    maxDistance = Infinity,
  ): boolean {
    const point = this.probe.set(x, y, z)
    const near = this.facingNear
    const fn = this.faceNormal
    let bestFace = -1
    let bestSq = maxDistance * maxDistance
    this.bvh.shapecast({
      boundsTraverseOrder: (box) => box.distanceToPoint(point),
      intersectsBounds: (_box, _isLeaf, score) =>
        score! * score! < bestSq ? INTERSECTED : NOT_INTERSECTED,
      intersectsTriangle: (tri, triIndex) => {
        // The winding's own normal, not the pseudonormal: this is a question
        // about the face, and the pseudonormal of whichever feature the point
        // lands on is only resolved once, for the triangle that wins.
        const f = triIndex * 3
        if (fn[f] * nx + fn[f + 1] * ny + fn[f + 2] * nz < minDot) return false
        tri.closestPointToPoint(point, near)
        const d2 = near.distanceToSquared(point)
        if (d2 < bestSq) {
          bestSq = d2
          bestFace = triIndex
        }
        return false
      },
    })
    if (bestFace < 0) return false
    this.fillHit(x, y, z, bestFace, out)
    return true
  }

  /** Resolve the closest point on one known triangle, and the pseudonormal of
   *  whichever feature of it that point belongs to. */
  private fillHit(x: number, y: number, z: number, f: number, out: ClosestHit): void {
    const p = this.positions
    const idx = this.index
    const ia = idx[f * 3], ib = idx[f * 3 + 1], ic = idx[f * 3 + 2]
    const s = this.scratch
    closestOnTriangle(
      x, y, z,
      p[ia * 3], p[ia * 3 + 1], p[ia * 3 + 2],
      p[ib * 3], p[ib * 3 + 1], p[ib * 3 + 2],
      p[ic * 3], p[ic * 3 + 1], p[ic * 3 + 2],
      s,
    )

    let nx: number, ny: number, nz: number
    switch (s[3] as Feature) {
      case Feature.VertexA:
      case Feature.VertexB:
      case Feature.VertexC: {
        const vi = idx[f * 3 + (s[3] as number)]
        nx = this.vertexNormal[vi * 3]
        ny = this.vertexNormal[vi * 3 + 1]
        nz = this.vertexNormal[vi * 3 + 2]
        break
      }
      case Feature.EdgeAB:
      case Feature.EdgeAC:
      case Feature.EdgeBC: {
        // Plain locals: this runs millions of times per map, so even a
        // two-element array here would dominate the allocator.
        const e0 = s[3] === Feature.EdgeBC ? ib : ia
        const e1 = s[3] === Feature.EdgeAB ? ib : ic
        const id = this.edgeIndex(e0, e1)
        if (id < 0) {
          nx = this.faceNormal[f * 3]
          ny = this.faceNormal[f * 3 + 1]
          nz = this.faceNormal[f * 3 + 2]
        } else {
          nx = this.edgeNormal[id * 3]
          ny = this.edgeNormal[id * 3 + 1]
          nz = this.edgeNormal[id * 3 + 2]
        }
        break
      }
      default:
        nx = this.faceNormal[f * 3]
        ny = this.faceNormal[f * 3 + 1]
        nz = this.faceNormal[f * 3 + 2]
    }

    const dx = x - s[0], dy = y - s[1], dz = z - s[2]
    const distance = Math.hypot(dx, dy, dz)
    const side = dx * nx + dy * ny + dz * nz

    out.distance = distance
    out.signed = side < 0 ? -distance : distance
    out.px = s[0]; out.py = s[1]; out.pz = s[2]
    out.nx = nx; out.ny = ny; out.nz = nz
    out.faceIndex = f
  }
}

/** Append edge (a, b) to the smaller endpoint's bucket unless already there. */
function insertEdge(
  offsets: Uint32Array,
  other: Uint32Array,
  cursor: Uint32Array,
  a: number,
  b: number,
): void {
  const m = a < b ? a : b
  const o = a < b ? b : a
  const end = cursor[m]
  for (let i = offsets[m]; i < end; i++) {
    if (other[i] === o) return
  }
  other[end] = o
  cursor[m] = end + 1
}

function accumulate3(a: Float32Array, id: number, x: number, y: number, z: number): void {
  a[id * 3] += x
  a[id * 3 + 1] += y
  a[id * 3 + 2] += z
}

function normalizeTriples(a: Float32Array): void {
  for (let i = 0; i < a.length; i += 3) {
    const len = Math.hypot(a[i], a[i + 1], a[i + 2])
    if (len > 1e-20) {
      a[i] /= len
      a[i + 1] /= len
      a[i + 2] /= len
    } else {
      a[i] = 0
      a[i + 1] = 0
      a[i + 2] = 1
    }
  }
}
