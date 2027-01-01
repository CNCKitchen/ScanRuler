// SPDX-License-Identifier: AGPL-3.0-only
// Which triangle lies across each edge, at what angle, and the shells they
// make up — two bodies that touch at an edge or a face kept two.
import { describe, expect, it } from 'vitest'
import { dihedralAngles, triangleAdjacency, triangleShells } from '../src/core/geometry/triangleAdjacency'

interface Mesh {
  positions: number[]
  indices: number[]
}

/** A unit cube at `at`, eight corners and twelve triangles wound outward. */
function cube(at: [number, number, number] = [0, 0, 0]): Mesh {
  const positions: number[] = []
  for (let i = 0; i < 8; i++) positions.push(at[0] + (i & 1), at[1] + ((i >> 1) & 1), at[2] + ((i >> 2) & 1))
  const quads = [
    [0, 2, 3, 1], // z = 0
    [4, 5, 7, 6], // z = 1
    [0, 1, 5, 4], // y = 0
    [2, 6, 7, 3], // y = 1
    [0, 4, 6, 2], // x = 0
    [1, 3, 7, 5], // x = 1
  ]
  return { positions, indices: quads.flatMap(([a, b, c, d]) => [a, b, c, a, c, d]) }
}

/** Two meshes as one, corners at the same place made one vertex. */
function welded(...meshes: Mesh[]): Mesh {
  const ids = new Map<string, number>()
  const positions: number[] = []
  const indices: number[] = []
  for (const m of meshes) {
    for (const i of m.indices) {
      const p = m.positions.slice(3 * i, 3 * i + 3)
      const key = p.join(',')
      let id = ids.get(key)
      if (id === undefined) {
        id = positions.length / 3
        ids.set(key, id)
        positions.push(...p)
      }
      indices.push(id)
    }
  }
  return { positions, indices }
}

const adjacency = (m: Mesh) => triangleAdjacency(new Float32Array(m.positions), new Uint32Array(m.indices))
const edge = (m: Mesh, s: number) => {
  const t = Math.floor(s / 3)
  return [m.indices[s], m.indices[3 * t + ((s % 3) + 1) % 3]]
}

describe('triangleAdjacency', () => {
  it('pairs every edge of a closed cube with its own edge, reversed', () => {
    const m = cube()
    const { across, fan } = adjacency(m)
    for (let s = 0; s < 36; s++) {
      expect(fan[s]).toBe(2)
      const o = across[s]
      expect(o).toBeGreaterThanOrEqual(0)
      expect(across[o]).toBe(s)
      expect(Math.floor(o / 3)).not.toBe(Math.floor(s / 3))
      expect(edge(m, o)).toEqual(edge(m, s).reverse())
    }
  })

  it('leaves the edges round a missing triangle open', () => {
    const m = cube()
    m.indices.splice(0, 3)
    const { across, fan } = adjacency(m)
    const open = [...across.keys()].filter((s) => across[s] < 0)
    expect(open).toHaveLength(3)
    for (const s of open) expect(fan[s]).toBe(1)
  })

  it('takes an edge from a vertex to itself as joining nothing', () => {
    const m = cube()
    m.indices.push(0, 0, 1)
    const { across, fan } = adjacency(m)
    expect(across[36]).toBe(-1)
    expect(fan[36]).toBe(0)
    // Its other two edges both lie on the cube's edge from 0 to 1, which
    // the cube's own two triangles still close.
    expect(fan[37]).toBe(4)
    for (let s = 0; s < 36; s++) expect(Math.floor(across[s] / 3)).toBeLessThan(12)
  })

  it('keeps two cubes that touch at an edge apart', () => {
    const m = welded(cube(), cube([1, 1, 0]))
    const { across, fan } = adjacency(m)
    expect(Math.max(...fan)).toBe(4)
    for (let s = 0; s < across.length; s++) {
      expect(across[s]).toBeGreaterThanOrEqual(0)
      expect(Math.floor(across[s] / 36)).toBe(Math.floor(s / 36))
    }
    expect(triangleShells(across).count).toBe(2)
  })

  it('keeps two cubes that share a face apart', () => {
    // The face between them is there twice, wound both ways, its triangles
    // on top of each other.
    const m = welded(cube(), cube([1, 0, 0]))
    const { across } = adjacency(m)
    for (let s = 0; s < across.length; s++) expect(Math.floor(across[s] / 36)).toBe(Math.floor(s / 36))
    const shells = triangleShells(across)
    expect(shells.count).toBe(2)
    expect([...shells.shell.slice(0, 12)].every((k) => k === 0)).toBe(true)
    expect([...shells.shell.slice(12)].every((k) => k === 1)).toBe(true)
  })

  it('keeps two cubes apart whose shared face each meshes its own way', () => {
    // The second cube's face against the first split on the other
    // diagonal: on each edge of it, one triangle of each cube lies in the
    // face, on one side of the edge, at the same angle round it but for
    // rounding once the two are turned to an odd angle.
    const b = cube([1, 0, 0])
    b.indices.splice(24, 6, 4, 6, 2, 4, 2, 0)
    const m = welded(cube(), b)
    const [kx, ky, kz] = [1 / Math.sqrt(14), 2 / Math.sqrt(14), 3 / Math.sqrt(14)]
    const c = Math.cos(0.7), sn = Math.sin(0.7)
    for (let i = 0; i < m.positions.length; i += 3) {
      const [x, y, z] = m.positions.slice(i, i + 3)
      const d = kx * x + ky * y + kz * z
      m.positions[i] = x * c + (ky * z - kz * y) * sn + kx * d * (1 - c)
      m.positions[i + 1] = y * c + (kz * x - kx * z) * sn + ky * d * (1 - c)
      m.positions[i + 2] = z * c + (kx * y - ky * x) * sn + kz * d * (1 - c)
    }
    const { across } = adjacency(m)
    for (let s = 0; s < across.length; s++) {
      expect(across[s]).toBeGreaterThanOrEqual(0)
      expect(Math.floor(across[s] / 36)).toBe(Math.floor(s / 36))
    }
    expect(triangleShells(across).count).toBe(2)
  })

  it('leaves a fin on an edge of the cube unpaired', () => {
    const m = cube()
    m.positions.push(0.5, 1, 2)
    m.indices.push(6, 7, 8)
    const { across, fan } = adjacency(m)
    expect(fan[36]).toBe(3)
    expect(across[36]).toBe(-1)
    // The cube's two faces at that edge still close it.
    for (let s = 0; s < 36; s++) expect(across[s]).toBeGreaterThanOrEqual(0)
    expect(triangleShells(across).count).toBe(2)
  })

  it('joins triangles wound against each other', () => {
    const m = cube()
    const [a, b, c] = m.indices.slice(0, 3)
    m.indices.splice(0, 3, a, c, b)
    const { across } = adjacency(m)
    expect([...across].every((o) => o >= 0)).toBe(true)
    expect(triangleShells(across).count).toBe(1)
  })
})

describe('dihedralAngles', () => {
  it('is a quarter turn, convex, at a cube edge and flat across a face', () => {
    const m = cube()
    const { across } = adjacency(m)
    const angles = dihedralAngles(m.positions, m.indices, across)
    let edges = 0
    for (let s = 0; s < 36; s++) {
      const a = angles[s]
      expect(a).toBe(angles[across[s]])
      if (Math.abs(a) < 1e-6) continue
      expect(a).toBeCloseTo(Math.PI / 2, 6)
      edges++
    }
    expect(edges).toBe(24) // 12 edges, two slots each
  })

  it('is negative where the surface turns towards the side it faces', () => {
    const m = cube()
    for (let t = 0; t < m.indices.length; t += 3) [m.indices[t + 1], m.indices[t + 2]] = [m.indices[t + 2], m.indices[t + 1]]
    const { across } = adjacency(m)
    const angles = dihedralAngles(m.positions, m.indices, across)
    expect(Math.min(...angles)).toBeCloseTo(-Math.PI / 2, 6)
    expect(Math.max(...angles)).toBeLessThan(1e-6)
  })

  it('reads a fold of a hundredth of a degree', () => {
    // Two triangles meeting at 0.01° along the x axis.
    const tilt = (0.01 * Math.PI) / 180
    const m: Mesh = {
      positions: [0, 0, 0, 1, 0, 0, 0.5, 1, 0, 0.5, -Math.cos(tilt), -Math.sin(tilt)],
      indices: [0, 1, 2, 1, 0, 3],
    }
    const { across } = adjacency(m)
    const angles = dihedralAngles(m.positions, m.indices, across)
    expect(Math.abs(angles[0] / tilt - 1)).toBeLessThan(1e-6)
    expect(angles[1]).toBeNaN() // open
  })
})
