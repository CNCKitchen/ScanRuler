// SPDX-License-Identifier: AGPL-3.0-only
// A shadow and a height map taken straight off a point cloud, with no mesh:
// the cloud's points stand for the surface, their spacing for how far apart
// they may lie and still be one surface.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { WorkerRequest, WorkerResponse } from '../src/core/workerProtocol'
import { shadowCloud } from '../src/core/section/shadow'
import { buildPointGraph } from '../src/core/geometry/buildPointGraph'
import { cloudFirstHits } from '../src/core/geometry/insideRays'
import { OP_CAPS } from '../src/core/capabilities'
import { blockWithBoreCloud, writePlyCloud } from './cloudFixtures'

const STEP = 1
const BORE = 6
const block = () => blockWithBoreCloud({ size: [60, 40, 20], boreRadius: BORE, step: STEP })
const alongZ = { origin: [0, 0, 0], normal: [0, 0, 1], basisU: [1, 0, 0], basisV: [0, 1, 0] } as never
const alongX = { origin: [0, 0, 0], normal: [1, 0, 0], basisU: [0, 1, 0], basisV: [0, 0, 1] } as never

describe('shadowCloud', () => {
  const g = buildPointGraph({ kind: 'cloud', positions: block().positions, normals: block().normals })

  it('is the block’s outline seen down Z, the through-bore a hole in it', () => {
    const { shadow } = shadowCloud(g.positions, g.spacing!, alongZ, { tolerance: 0.2, play: 0 })
    const outer = shadow.loops.filter((l) => !l.hole)
    const holes = shadow.loops.filter((l) => l.hole)
    expect(outer).toHaveLength(1)
    expect(holes).toHaveLength(1)
    // The contour lies outside the part by the play to play + 2 tolerances
    // (as a mesh's does), and the points stand for the surface to within a
    // spacing: the area lies between the part's and the part's grown so.
    const b = 0 + 2 * 0.2 + STEP / 2
    expect(shadow.area).toBeGreaterThan(60 * 40 - Math.PI * BORE * BORE - 2 * Math.PI * BORE * (STEP / 2))
    expect(shadow.area).toBeLessThan((60 + 2 * b) * (40 + 2 * b) - Math.PI * (BORE - b) ** 2)
    expect(shadow.extent.min).toBeCloseTo(-10, 0)
    expect(shadow.extent.max).toBeCloseTo(10, 0)
  })

  it('is a plain rectangle seen along X: the bore does not show through the side', () => {
    const { shadow } = shadowCloud(g.positions, g.spacing!, alongX, { tolerance: 0.2, play: 0 })
    expect(shadow.loops).toHaveLength(1)
    const b = 2 * 0.2 + STEP / 2
    expect(shadow.area).toBeGreaterThan(40 * 20 - 1)
    expect(shadow.area).toBeLessThan((40 + 2 * b) * (20 + 2 * b))
  })

  it('closes the gaps between points a few spacings wide, not wider', () => {
    // Every other row of the top and bottom dropped: rows 2 mm apart on a
    // 1 mm cloud still read as one face.
    const c = block()
    const keep: number[] = []
    for (let i = 0; i < c.positions.length / 3; i++) {
      const z = c.positions[3 * i + 2]
      const y = c.positions[3 * i + 1]
      if (Math.abs(Math.abs(z) - 10) < 1e-6 && Math.round(y + 20) % 2 === 1) continue
      keep.push(i)
    }
    const pos = new Float32Array(keep.length * 3)
    const nor = new Float32Array(keep.length * 3)
    keep.forEach((k, j) => { pos.set(c.positions.subarray(3 * k, 3 * k + 3), 3 * j); nor.set(c.normals.subarray(3 * k, 3 * k + 3), 3 * j) })
    const thin = buildPointGraph({ kind: 'cloud', positions: pos, normals: nor })
    const { shadow } = shadowCloud(thin.positions, thin.spacing!, alongZ, { tolerance: 0.2, play: 0 })
    expect(shadow.loops.filter((l) => !l.hole)).toHaveLength(1)
    expect(shadow.loops.filter((l) => l.hole)).toHaveLength(1)
  })
})

describe('the gap a cloud shadow closes', () => {
  it('keeps a slot wider than the gap open, and closes it when the gap is wider', () => {
    // A slot through the top and bottom, away from the bore: the block seen
    // down Z shows daylight there, 4 mm from point to point. Its side walls
    // stand edge-on and cast no shadow (as a mesh's do not), so the slot
    // parts the outline in two.
    const c = block()
    const keep: number[] = []
    for (let i = 0; i < c.positions.length / 3; i++) {
      const x = c.positions[3 * i], z = c.positions[3 * i + 2]
      if (Math.abs(Math.abs(z) - 10) < 1e-6 && Math.abs(x - 20) < 1.5) continue
      keep.push(i)
    }
    const pos = new Float32Array(keep.length * 3)
    const nor = new Float32Array(keep.length * 3)
    keep.forEach((k, j) => { pos.set(c.positions.subarray(3 * k, 3 * k + 3), 3 * j); nor.set(c.normals.subarray(3 * k, 3 * k + 3), 3 * j) })
    const g = buildPointGraph({ kind: 'cloud', positions: pos, normals: nor })
    const open = shadowCloud(g.positions, g.spacing!, alongZ, { tolerance: 0.2, play: 0, gap: 2 }).shadow
    expect(open.loops.filter((l) => !l.hole)).toHaveLength(2)
    expect(open.gap).toEqual({ asked: 2, used: 2 })
    const closed = shadowCloud(g.positions, g.spacing!, alongZ, { tolerance: 0.2, play: 0, gap: 8 }).shadow
    expect(closed.loops.filter((l) => !l.hole)).toHaveLength(1)
    expect(closed.loops.filter((l) => l.hole)).toHaveLength(1)
    // Left to itself, it closes CLOUD_GAP_SPACINGS of the cloud's spacings.
    expect(shadowCloud(g.positions, g.spacing!, alongZ, { tolerance: 0.2 }).shadow.gap!.asked).toBeNull()
  })
})

describe('cloudFirstHits', () => {
  it('meets the top face looking down, and nothing down the bore', () => {
    const c = block()
    const g = buildPointGraph({ kind: 'cloud', positions: c.positions, normals: c.normals })
    // Rays from z = 50 looking down, a 2 mm grid over the block's middle.
    const grid = { origin: [-10, -10, 50] as [number, number, number], dir: [0, 0, -1] as [number, number, number], u: [1, 0, 0] as [number, number, number], v: [0, 1, 0] as [number, number, number], cell: 2, cols: 10, rows: 10, far: 200 }
    const { values, points } = cloudFirstHits(g, grid)
    // Corner cells, well clear of the bore: 50 - 10 = 40 to the top face.
    expect(values[0]).toBeCloseTo(40, 0)
    expect(values[99]).toBeCloseTo(40, 0)
    expect(points[0]).toBeGreaterThanOrEqual(0)
    // The two cells either side of the centre look straight down the bore.
    expect(Number.isNaN(values[5 * 10 + 5])).toBe(true)
    expect(points[5 * 10 + 5]).toBe(-1)
  })
})

describe('the worker, on a cloud', () => {
  let replies: WorkerResponse[]
  let scope: { onmessage: ((e: { data: WorkerRequest }) => void) | null; postMessage: (m: WorkerResponse) => void }
  const send = (m: Record<string, unknown>, id: number): WorkerResponse => {
    replies.length = 0
    scope.onmessage!({ data: { ...m, requestId: id } as WorkerRequest })
    return replies.filter((r) => 'requestId' in r && r.requestId === id && r.type !== 'progress').at(-1)!
  }
  beforeEach(async () => {
    replies = []
    scope = { onmessage: null, postMessage: (msg) => replies.push(msg) }
    vi.stubGlobal('self', scope)
    vi.resetModules()
    await import('../src/core/meshWorker')
  })
  afterEach(() => vi.unstubAllGlobals())

  it('takes shadow and heights on a cloud — no mesh asked for', () => {
    expect(OP_CAPS.shadow.needsTriangles).toBe(false)
    expect(OP_CAPS.heights.needsTriangles).toBe(false)
    const loaded = send({ type: 'load', name: 'block.ply', buffer: writePlyCloud(block(), 'binary_little_endian'), crease: { mode: 'off', angleDeg: 30 } }, 1)
    expect(loaded.type).toBe('loaded')
    const sh = send({ type: 'shadow', frame: alongZ, tolerance: 0.2, play: 0, smoothDeg: 30 }, 2)
    expect(sh.type, JSON.stringify(sh).slice(0, 200)).toBe('section-ok')
    expect((sh as Extract<WorkerResponse, { type: 'section-ok' }>).shadow!.loops.length).toBe(2)
    const grid = { origin: [-10, -10, 50], dir: [0, 0, -1], u: [1, 0, 0], v: [0, 1, 0], cell: 2, cols: 10, rows: 10, far: 200 }
    const h = send({ type: 'heights', grid }, 3) as Extract<WorkerResponse, { type: 'heights-ok' }>
    expect(h.type).toBe('heights-ok')
    expect(h.values[0]).toBeCloseTo(40, 0)
    const hc = send({ type: 'heights', grid, corners: true }, 4) as Extract<WorkerResponse, { type: 'heights-ok' }>
    expect(hc.type).toBe('heights-ok')
    expect(hc.corners!.length).toBe(300)
    expect(hc.weights![0]).toBe(1)
  })
})
