// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest'
import { buildMeshGraph } from '../src/core/geometry/buildGraph'
import type { ParsedMesh } from '../src/core/types'

const TETRA_POSITIONS = Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1])
/** Outward winding: every face normal points away from the enclosed volume. */
const TETRA_OUTWARD = Uint32Array.from([0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3])
/** Same faces, each reversed — an inside-out export. */
const TETRA_INWARD = Uint32Array.from([0, 1, 2, 0, 3, 1, 0, 2, 3, 1, 3, 2])

/** Six times the signed volume enclosed by the winding — positive when the
 *  triangles wind outward. */
function signedVolume6(positions: Float32Array, indices: Uint32Array): number {
  let vol6 = 0
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] * 3, b = indices[t + 1] * 3, c = indices[t + 2] * 3
    const ax = positions[a], ay = positions[a + 1], az = positions[a + 2]
    const bx = positions[b], by = positions[b + 1], bz = positions[b + 2]
    const cx = positions[c], cy = positions[c + 1], cz = positions[c + 2]
    vol6 += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)
  }
  return vol6
}

/** A UV sphere of radius 10 about the origin, wound outward: one vertex at
 *  each pole, `rings` bands from the north pole down. With `dome` the bands
 *  stop at the equator and the mesh is open there — a bowl turned over. */
function sphere(rings: number, segments: number, dome = false): { positions: Float32Array; indices: number[] } {
  const r = 10
  const pos: number[] = [0, 0, r]
  const ring = (i: number) => 1 + (i - 1) * segments
  const last = dome ? rings : rings - 1
  for (let i = 1; i <= last; i++) {
    const lat = Math.PI / 2 - (Math.PI * i) / (2 * (dome ? rings : rings / 2))
    for (let j = 0; j < segments; j++) {
      const lon = (2 * Math.PI * j) / segments
      pos.push(r * Math.cos(lat) * Math.cos(lon), r * Math.cos(lat) * Math.sin(lon), r * Math.sin(lat))
    }
  }
  const idx: number[] = []
  for (let j = 0; j < segments; j++) idx.push(0, ring(1) + j, ring(1) + ((j + 1) % segments))
  for (let i = 1; i < last; i++) {
    for (let j = 0; j < segments; j++) {
      const k = (j + 1) % segments
      const a = ring(i) + j, d = ring(i) + k, b = ring(i + 1) + j, c = ring(i + 1) + k
      idx.push(a, b, c, a, c, d)
    }
  }
  if (!dome) {
    const south = pos.length / 3
    pos.push(0, 0, -r)
    for (let j = 0; j < segments; j++) idx.push(south, ring(last) + ((j + 1) % segments), ring(last) + j)
  }
  return { positions: Float32Array.from(pos), indices: idx }
}

/** The triangles of `indices` each turned over. */
function reversed(indices: number[]): Uint32Array {
  const out = Uint32Array.from(indices)
  for (let t = 0; t < out.length; t += 3) [out[t + 1], out[t + 2]] = [out[t + 2], out[t + 1]]
  return out
}

function apexNormalZ(indices: Uint32Array): number {
  const mesh: ParsedMesh = { kind: 'indexed', positions: TETRA_POSITIONS, indices }
  const graph = buildMeshGraph(mesh)
  // Vertex 3 sits at the +z apex, so its outward normal must have positive z.
  return graph.normals[3 * 3 + 2]
}

describe('scan normal orientation', () => {
  it('keeps a correctly wound closed mesh as it is', () => {
    expect(apexNormalZ(TETRA_OUTWARD)).toBeGreaterThan(0)
  })

  it('flips the normals of an inside-out closed mesh', () => {
    expect(apexNormalZ(TETRA_INWARD)).toBeGreaterThan(0)
  })

  it('reverses the winding along with the normals', () => {
    // The viewer renders double-sided, where three.js takes the lit side from
    // the winding (gl_FrontFacing), not from the normal attribute. If only the
    // normals were flipped, an inside-out scan would render unlit everywhere.
    const mesh: ParsedMesh = { kind: 'indexed', positions: TETRA_POSITIONS, indices: TETRA_INWARD }
    const graph = buildMeshGraph(mesh)
    expect(signedVolume6(graph.positions, graph.indices)).toBeGreaterThan(0)
  })

  it('keeps the winding of a mesh whose file says it is settled', () => {
    const mesh: ParsedMesh = { kind: 'indexed', positions: TETRA_POSITIONS, indices: TETRA_INWARD, keepWinding: true }
    const graph = buildMeshGraph(mesh)
    expect(Array.from(graph.indices)).toEqual(Array.from(TETRA_INWARD))
    expect(graph.normals[3 * 3 + 2]).toBeLessThan(0)
  })

  it('leaves an open sheet exactly as wound', () => {
    // A flat quad wound so its normals face -z. There is no enclosed volume,
    // so there is nothing to decide by — the winding stands.
    const mesh: ParsedMesh = {
      kind: 'indexed',
      positions: Float32Array.from([0, 0, 0, 0, 1, 0, 1, 0, 0, 1, 1, 0]),
      indices: Uint32Array.from([0, 1, 2, 2, 1, 3]),
    }
    const graph = buildMeshGraph(mesh)
    for (let v = 0; v < 4; v++) expect(graph.normals[v * 3 + 2]).toBeLessThan(0)
  })

  it('keeps the winding of an open scan, whichever way it faces', () => {
    // The inside of a bowl, scanned: its normals face the bowl's middle, which
    // about its own centroid encloses a volume inside-out — and the guess
    // that went by that once turned a correctly wound scan over. Open, it is
    // left as its file winds it, and so is the same dome wound outward.
    const { positions, indices } = sphere(24, 48, true)
    const inward = reversed(indices)
    const graph = buildMeshGraph({ kind: 'indexed', positions, indices: inward.slice() })
    expect(Array.from(graph.indices)).toEqual(Array.from(inward))
    expect(graph.normals[2]).toBeLessThan(0)
    const outward = buildMeshGraph({ kind: 'indexed', positions, indices: Uint32Array.from(indices) })
    expect(Array.from(outward.indices)).toEqual(indices)
    expect(outward.normals[2]).toBeGreaterThan(0)
  })

  it('turns a closed mesh wound inside-out though a pinhole is missing', () => {
    const { positions, indices } = sphere(32, 64)
    expect(signedVolume6(positions, Uint32Array.from(indices))).toBeGreaterThan(0)
    const holed = reversed(indices).filter((_, i) => i < 600 || i >= 603)
    const graph = buildMeshGraph({ kind: 'indexed', positions, indices: Uint32Array.from(holed) })
    expect(signedVolume6(graph.positions, graph.indices)).toBeGreaterThan(0)
    expect(graph.normals[2]).toBeGreaterThan(0)
  })
})
