// SPDX-License-Identifier: AGPL-3.0-only
// Vertex normals for a freshly read mesh, and the one correction a file's
// winding may need: a closed part exported inside-out is turned the right way
// out, normals and triangles together, because alignment and wall thickness
// both go by which way the surface faces. An open mesh faces the way its file
// says.

import { meshCentroid, tetraVolume6 } from './centroid'

/** Area-weighted per-vertex normals (unnormalized cross products summed,
 *  then normalized). Orientation follows the triangle winding — see
 *  `orientNormalsOutward` for how an inside-out mesh is put right. */
export function computeVertexNormals(positions: Float32Array, indices: Uint32Array): Float32Array {
  const normals = new Float32Array(positions.length)
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] * 3
    const b = indices[t + 1] * 3
    const c = indices[t + 2] * 3
    const abx = positions[b] - positions[a]
    const aby = positions[b + 1] - positions[a + 1]
    const abz = positions[b + 2] - positions[a + 2]
    const acx = positions[c] - positions[a]
    const acy = positions[c + 1] - positions[a + 1]
    const acz = positions[c + 2] - positions[a + 2]
    const nx = aby * acz - abz * acy
    const ny = abz * acx - abx * acz
    const nz = abx * acy - aby * acx
    normals[a] += nx
    normals[a + 1] += ny
    normals[a + 2] += nz
    normals[b] += nx
    normals[b + 1] += ny
    normals[b + 2] += nz
    normals[c] += nx
    normals[c + 1] += ny
    normals[c + 2] += nz
  }
  for (let v = 0; v < normals.length; v += 3) {
    const len = Math.sqrt(normals[v] ** 2 + normals[v + 1] ** 2 + normals[v + 2] ** 2)
    if (len > 1e-20) {
      normals[v] /= len
      normals[v + 1] /= len
      normals[v + 2] /= len
    } else {
      normals[v + 2] = 1
    }
  }
  return normals
}

/**
 * Put an inside-out mesh right, in place: flip every normal and reverse every
 * triangle's winding when the mesh is closed and encloses its volume
 * inside-out. The alignment code matches surfaces by the *signed* dot of scan
 * and nominal normals, and wall thickness casts into the material along them,
 * so an STL exported with reversed winding would silently fail both.
 *
 * The winding must turn with the normals: the viewer draws the scan
 * double-sided, and for double-sided materials three.js takes the lit side
 * from gl_FrontFacing — the winding — negating the vertex normal on back
 * faces. Corrected normals over uncorrected winding would therefore be
 * negated right back on every visible fragment, leaving the whole part lit
 * from behind (uniformly dark, ambient only).
 *
 * Only a closed mesh is judged (meshCentroid's `closed`: the same signed
 * volume from any origin, and no open rim big enough to matter). For it the
 * sign of the volume is a fact, not a guess. An open mesh — most scans: the
 * side the scanner never saw, the underside on the turntable — keeps the
 * way its file faces it. Its signed volume depends on where it is taken
 * from and says nothing: a scan of a plate with two balls on it, open at
 * the back and wound correctly, came out "inside-out" about its own centroid
 * by two and a half times the margin this once went by, and was turned.
 * Mesh Tools' Flip normals is there for an open scan that really is wound
 * the wrong way.
 */
export function orientNormalsOutward(
  positions: Float32Array,
  indices: Uint32Array,
  normals: Float32Array,
): boolean {
  const vcount = positions.length / 3
  if (vcount === 0 || indices.length === 0) return false
  let cx = 0, cy = 0, cz = 0
  for (let v = 0; v < positions.length; v += 3) {
    cx += positions[v]; cy += positions[v + 1]; cz += positions[v + 2]
  }
  cx /= vcount; cy /= vcount; cz /= vcount

  // A closed mesh encloses the same volume about any point, so one taken
  // about the centroid that is not negative settles it cheaply: nothing to
  // turn. Only a negative one is worth the closedness test.
  let vol6 = 0
  const centre: [number, number, number] = [cx, cy, cz]
  for (let t = 0; t < indices.length; t += 3) vol6 += tetraVolume6(positions, indices[t] * 3, indices[t + 1] * 3, indices[t + 2] * 3, centre)
  if (!(vol6 < 0) || !meshCentroid(positions, indices).closed) return false

  for (let v = 0; v < normals.length; v++) normals[v] = -normals[v]
  for (let t = 0; t < indices.length; t += 3) {
    const tmp = indices[t + 1]
    indices[t + 1] = indices[t + 2]
    indices[t + 2] = tmp
  }
  return true
}
