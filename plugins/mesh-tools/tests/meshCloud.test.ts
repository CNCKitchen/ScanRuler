// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest'
import { meshCloud } from '../core/meshCloud'
import { planeCloud, sphereCloud, type Cloud } from '../../../tests/cloudFixtures'

/** How many triangles share each edge, keyed by its two vertices. */
const edgeUses = (indices: Uint32Array): Map<string, number> => {
  const uses = new Map<string, number>()
  for (let t = 0; t < indices.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = indices[t + k]
      const b = indices[t + ((k + 1) % 3)]
      const key = a < b ? `${a},${b}` : `${b},${a}`
      uses.set(key, (uses.get(key) ?? 0) + 1)
    }
  }
  return uses
}

const signedVolume = (p: Float32Array, idx: Uint32Array): number => {
  let v = 0
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3
    v += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])
  }
  return v / 6
}

const filter = (c: Cloud, keep: (x: number, y: number, z: number) => boolean): Cloud => {
  const p: number[] = []
  const n: number[] = []
  for (let i = 0; i < c.positions.length; i += 3) {
    if (!keep(c.positions[i], c.positions[i + 1], c.positions[i + 2])) continue
    p.push(c.positions[i], c.positions[i + 1], c.positions[i + 2])
    n.push(c.normals[i], c.normals[i + 1], c.normals[i + 2])
  }
  return { positions: Float32Array.from(p), normals: Float32Array.from(n) }
}

describe('meshCloud', () => {
  it('meshes a sphere cloud into a closed skin on its radius, facing out', () => {
    const c = sphereCloud({ radius: 10, step: 0.3 })
    const m = meshCloud(c.positions, c.normals, 0.3)
    expect(m.indices.length).toBeGreaterThan(0)
    for (const uses of edgeUses(m.indices).values()) expect(uses).toBe(2)
    let sum = 0
    let worst = 0
    const n = m.positions.length / 3
    for (let i = 0; i < n; i++) {
      const off = Math.hypot(m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2]) - 10
      sum += off
      worst = Math.max(worst, Math.abs(off))
    }
    expect(Math.abs(sum / n)).toBeLessThan(0.05)
    expect(worst).toBeLessThan(0.2)
    expect(signedVolume(m.positions, m.indices)).toBeGreaterThan(0)
    expect(m.report.triangles).toBe(m.indices.length / 3)
  })

  it('keeps an open scan open: a hemisphere gets no cap', () => {
    const c = filter(sphereCloud({ radius: 10, step: 0.3 }), (_x, _y, z) => z > 0)
    const m = meshCloud(c.positions, c.normals, 0.3)
    expect([...edgeUses(m.indices).values()].some((u) => u === 1)).toBe(true)
    // No cap across the opening: nothing lies inside the rim near its plane,
    // and the rim runs on past the last points by no more than the trim.
    for (let i = 0; i < m.positions.length; i += 3) {
      const x = m.positions[i], y = m.positions[i + 1], z = m.positions[i + 2]
      if (z < 2) expect(Math.hypot(x, y)).toBeGreaterThan(9.5)
      expect(z).toBeGreaterThan(-1.5 * m.report.cell - 1e-3)
    }
  })

  it('meshes a flat patch into one open sheet on its plane', () => {
    const c = planeCloud({ size: 20, step: 0.3 })
    const m = meshCloud(c.positions, c.normals, 0.3)
    expect(m.indices.length).toBeGreaterThan(0)
    expect(m.report.pieces).toBe(1)
    for (let i = 2; i < m.positions.length; i += 3) expect(Math.abs(m.positions[i])).toBeLessThan(0.05)
  })

  it('refuses a cell asked for past its budget, naming one that fits — and that one does', () => {
    const c = sphereCloud({ radius: 10, step: 0.3 })
    let message = ''
    try {
      meshCloud(c.positions, c.normals, 0.3, { cell: 0.6, maxCells: 20_000 })
    } catch (e) {
      message = (e as Error).message
    }
    const m = /give a cell of at least ([\d.]+) mm/.exec(message)
    expect(m, message).not.toBeNull()
    const fits = Number(m![1])
    expect(meshCloud(c.positions, c.normals, 0.3, { cell: fits, maxCells: 20_000 }).report.cell).toBe(fits)
  })

  it('widens its own default cell until a wide cloud fits, never refusing it', () => {
    // A plate 300 mm across at 0.3 mm: the default 0.6 mm cell would take
    // some 2.25 M cells against a 300 k budget — as a 4.2 M-point head did
    // against the worker's, every suggested cell refused in turn.
    const c = planeCloud({ size: 300, step: 0.3 })
    const m = meshCloud(c.positions, c.normals, 0.3, { maxCells: 300_000 })
    expect(m.report.cell).toBeGreaterThan(0.6)
    expect(m.report.triangles).toBeGreaterThan(0)
    expect(m.report.pieces).toBe(1)
  })

  it('takes no cell finer than a two-thousandth of the part', () => {
    const c = sphereCloud({ radius: 10, step: 0.3 })
    const m = meshCloud(c.positions, c.normals, 0.3, { cell: 1e-6, maxCells: 2_000_000 })
    // The box of the points, a little under the sphere's, sets the floor.
    expect(m.report.cell).toBeGreaterThan(0.99 * (Math.hypot(20, 20, 20) / 2000))
  })

  it('marches in tiles that meet without a seam: the same welded skin as one block', () => {
    const c = sphereCloud({ radius: 10, step: 0.3 })
    const whole = meshCloud(c.positions, c.normals, 0.3, { cell: 0.6, tileSide: 4096 })
    // Tiles of 8 cells: the sphere's 40-odd cells a side cut by many seams.
    const tiled = meshCloud(c.positions, c.normals, 0.3, { cell: 0.6, tileSide: 8 })
    expect(tiled.report.triangles).toBe(whole.report.triangles)
    expect(tiled.report.vertices).toBe(whole.report.vertices)
    expect(tiled.report.pieces).toBe(1)
    for (const uses of edgeUses(tiled.indices).values()) expect(uses).toBe(2)
    const key = (p: Float32Array, i: number) => `${p[i].toFixed(4)},${p[i + 1].toFixed(4)},${p[i + 2].toFixed(4)}`
    const a = new Set<string>()
    for (let i = 0; i < whole.positions.length; i += 3) a.add(key(whole.positions, i))
    for (let i = 0; i < tiled.positions.length; i += 3) expect(a.has(key(tiled.positions, i))).toBe(true)
    expect(signedVolume(tiled.positions, tiled.indices)).toBeCloseTo(signedVolume(whole.positions, whole.indices), 3)
  })

  it('faces every triangle of a closed cloud outward, on and off the tile seams', () => {
    const c = sphereCloud({ radius: 10, step: 0.3 })
    const m = meshCloud(c.positions, c.normals, 0.3, { cell: 0.6, tileSide: 8 })
    const p = m.positions
    let inward = 0
    for (let t = 0; t < m.indices.length; t += 3) {
      const a = m.indices[t] * 3, b = m.indices[t + 1] * 3, k = m.indices[t + 2] * 3
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2]
      const vx = p[k] - p[a], vy = p[k + 1] - p[a + 1], vz = p[k + 2] - p[a + 2]
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
      // Out is away from the centre: the middle's direction.
      if (nx * (p[a] + p[b] + p[k]) + ny * (p[a + 1] + p[b + 1] + p[k + 1]) + nz * (p[a + 2] + p[b + 2] + p[k + 2]) <= 0) inward++
    }
    expect(inward).toBe(0)
  })

  it('meshes a part past the six million cells one map once held, at the cell asked', () => {
    // 850 mm square at a 1 mm cell: some 720 k cells hold a point, about
    // 6.5 M with their neighbours — refused before tiling, by the default
    // budget.
    const c = planeCloud({ size: 850, step: 1 })
    const m = meshCloud(c.positions, c.normals, 1, { cell: 1 })
    expect(m.report.cell).toBe(1)
    expect(m.report.pieces).toBe(1)
    expect(m.report.triangles).toBeGreaterThan(1_000_000)
  }, 120_000)
})
