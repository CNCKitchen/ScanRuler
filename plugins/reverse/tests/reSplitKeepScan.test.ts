// SPDX-License-Identifier: AGPL-3.0-only
// keep: "scan" on a split by a fitted skin: the side kept is the one the
// skin's scan faces away from — the material behind a lens — read off the
// cut face against the scan, not off every face of each fragment. A block
// cut by a dome fitted over its middle only: the dome is carried on to the
// block's sides, and its scan covers a small share of either fragment, so
// judged whole neither fragment was "on the scan" and the split failed.

import { describe, expect, it } from 'vitest'
import { NominalSurface } from '../../../src/core/deviation/surface'
import { Builder } from '../core/build'
import type { Feature } from '../core/features'
import { ReKernel } from '../core/kernel'
import { build, extrudeAll, rectangleSketch } from './reKit'

const kernelPromise = ReKernel.load()

/** A scan of z = height(x, y) over x, y in ±half; `down` winds its
 *  triangles so their normals face −z instead of +z. */
function patchScan(half: number, height: (x: number, y: number) => number, down = false) {
  const n = 25
  const positions: number[] = []
  const indices: number[] = []
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = -half + (2 * half * i) / (n - 1), y = -half + (2 * half * j) / (n - 1)
    positions.push(x, y, height(x, y))
  }
  for (let i = 0; i + 1 < n; i++) for (let j = 0; j + 1 < n; j++) {
    const a = i * n + j
    if (down) indices.push(a, a + n + 1, a + n, a, a + 1, a + n + 1)
    else indices.push(a, a + n, a + n + 1, a, a + n + 1, a + 1)
  }
  return { positions: Float32Array.from(positions), indices: Uint32Array.from(indices), region: Uint32Array.from({ length: n * n }, (_, i) => i) }
}

const dome = (x: number, y: number) => 6 - 0.02 * (x * x + y * y)

/** The block 40 × 40 × 10 about the z axis, split by surface 3, keep scan. */
function blockSplit(region: Uint32Array): Feature[] {
  const s = rectangleSketch(1, 40, 40, [-20, -20])
  return [
    s,
    extrudeAll(2, s, 0, 10),
    { id: 3, kind: 'surface', name: 'Lens', region, fit: { net: { u: 4, v: 4 }, degree: 3, expandPct: 10, smoothness: 0.01 }, visible: true },
    { id: 4, kind: 'split', name: 'Split 1', body: 2, tools: [3], keep: 'scan', tolerance: 0.3, overlap: 0.5, visible: true },
  ]
}

/** The lowest and highest z of a body's mesh, over all of it or within
 *  `r` of the z axis. */
function zRange(mesh: { positions: Float32Array }, r = Infinity): { lo: number; hi: number } {
  const p = mesh.positions
  let lo = Infinity, hi = -Infinity
  for (let i = 0; i < p.length; i += 3) {
    if (Math.hypot(p[i], p[i + 1]) > r) continue
    lo = Math.min(lo, p[i + 2])
    hi = Math.max(hi, p[i + 2])
  }
  return { lo, hi }
}

describe('keep "scan" on a split by a skin that covers part of the body', () => {
  it('keeps the side behind the skin — under a dome whose scan faces up', async () => {
    const builder = new Builder(await kernelPromise)
    const scan = patchScan(5, dome)
    builder.setScan(new NominalSurface(scan.positions, scan.indices), scan.positions)
    const out = await build(builder, blockSplit(scan.region))
    expect(out.results.map((r) => r.status), JSON.stringify(out.results)).toEqual(['ok', 'ok', 'ok'])
    const block = out.bodies.find((b) => b.id === 2)!
    expect(block.closed).toBe(true)
    // Under the dome: from the floor up to the dome's crown, 6 at the axis
    // and the highest point of the part.
    const z = zRange(block.mesh)
    expect(z.lo).toBeCloseTo(0, 3)
    expect(Math.abs(z.hi - 6)).toBeLessThan(0.01)
    expect(block.volume).toBeGreaterThan(2000)
    expect(block.volume).toBeLessThan(40 * 40 * 6)
    builder.dispose()
  })

  it('keeps the other side where the scan faces down', async () => {
    const builder = new Builder(await kernelPromise)
    const scan = patchScan(5, dome, true)
    builder.setScan(new NominalSurface(scan.positions, scan.indices), scan.positions)
    const out = await build(builder, blockSplit(scan.region))
    expect(out.results.map((r) => r.status), JSON.stringify(out.results)).toEqual(['ok', 'ok', 'ok'])
    const block = out.bodies.find((b) => b.id === 2)!
    // Over the dome: from its crown, 6 at the axis, up to the block's top.
    expect(Math.abs(zRange(block.mesh, 1).lo - 6)).toBeLessThan(0.01)
    expect(zRange(block.mesh).hi).toBeCloseTo(10, 3)
    expect(block.volume).toBeGreaterThan(40 * 40 * 4)
    builder.dispose()
  })
})
