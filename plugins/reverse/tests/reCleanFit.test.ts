// SPDX-License-Identifier: AGPL-3.0-only
// fit.clean through the commands: a prism whose outline is a rounded
// rectangle under one long arc of R400, scanned, cut across and read by
// reverse.section.fit { clean } as three lines, two fillets, the big arc
// and two corners — and the same outline fitted into a sketch with
// fit: { clean }, joined into one closed region that extrudes. In the
// in-process worker, the kernel in this thread, as reCommandsScan runs it.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { refused, run, startHeadless, stlBytes, type Headless } from '../../../tests/commandKit'
import { createReverseSession, installReverseSession, type ReverseSession } from '../app/reSession'
import { ReClient } from '../core/reClient'
import { localKernel } from './reLocal'
import plugin from '../plugin'
import { resetReverse } from './reReset'

vi.setConfig({ testTimeout: 180_000 })

type Vec2 = [number, number]

const R = 6
const W = 120
const H = 60
const BIG = 400

/** The outline, counter-clockwise from the bottom-left fillet's end. */
function profile(step = 0.5): Vec2[] {
  const pts: Vec2[] = []
  const line = (a: Vec2, b: Vec2) => {
    const k = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step))
    for (let i = 0; i < k; i++) pts.push([a[0] + ((b[0] - a[0]) * i) / k, a[1] + ((b[1] - a[1]) * i) / k])
  }
  const arc = (c: Vec2, r: number, t0: number, t1: number) => {
    const k = Math.max(2, Math.round((Math.abs(t1 - t0) * r) / step))
    for (let i = 0; i < k; i++) {
      const t = t0 + ((t1 - t0) * i) / k
      pts.push([c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)])
    }
  }
  const sag = BIG - Math.sqrt(BIG * BIG - (W / 2) ** 2)
  const c: Vec2 = [W / 2, H + sag - BIG]
  line([R, 0], [W - R, 0])
  arc([W - R, R], R, -Math.PI / 2, 0)
  line([W, R], [W, H])
  arc(c, BIG, Math.atan2(H - c[1], W - c[0]), Math.atan2(H - c[1], -c[0]))
  line([0, H], [0, R])
  arc([R, R], R, Math.PI, 1.5 * Math.PI)
  return pts.map(([x, y]) => [x - W / 2, y - H / 2])
}

/** The outline stood up 20 mm about z = 0, closed by its two caps. */
function prism(): Float32Array {
  const p = profile()
  const n = p.length
  const tris: number[] = []
  const z0 = -10
  const z1 = 10
  for (let i = 0; i < n; i++) {
    const a = p[i]
    const b = p[(i + 1) % n]
    tris.push(a[0], a[1], z0, b[0], b[1], z0, b[0], b[1], z1)
    tris.push(a[0], a[1], z0, b[0], b[1], z1, a[0], a[1], z1)
    tris.push(0, 0, z1, a[0], a[1], z1, b[0], b[1], z1)
    tris.push(0, 0, z0, b[0], b[1], z0, a[0], a[1], z0)
  }
  return new Float32Array(tris)
}

let headless: Headless
let session: ReverseSession
const stops: (() => void)[] = []

beforeAll(async () => {
  plugin.install?.()
  headless = await startHeadless()
  session = createReverseSession({ sceneRef: { current: null }, kernel: () => new ReClient(localKernel()) })
  stops.push(installReverseSession(session), session.watch())
  await run('scan.open', { bytes: stlBytes(prism()), name: 'bar.stl', discard: true })
}, 120_000)
afterAll(() => {
  for (const stop of stops) stop()
  headless.stop()
})
beforeEach(resetReverse)

interface Piece { id: number; kind: string; radius?: number; pts?: Vec2[] }

describe('fit.clean', () => {
  it('reverse.section.fit { clean } reads the outline as three lines, two fillets, one big arc and two corners', async () => {
    await run('section.cut', { across: 'XY', offset: 0, name: 'Mid' })
    const fit = await run<{ chains: { closed: boolean; corners: number; pieces: Piece[] }[] }>('reverse.section.fit', { section: 'Mid', clean: {} })
    expect(fit.chains).toHaveLength(1)
    const chain = fit.chains[0]
    expect(chain.closed).toBe(true)
    expect(chain.corners).toBe(2)
    expect(chain.pieces.filter((p) => p.kind === 'line')).toHaveLength(3)
    const arcs = chain.pieces.filter((p) => p.kind === 'arc').map((p) => p.radius!)
    expect(arcs).toHaveLength(3)
    expect(arcs.filter((r) => Math.abs(r - R) < 0.5)).toHaveLength(2)
    expect(arcs.filter((r) => Math.abs(r - BIG) < 20)).toHaveLength(1)
    // The plain cut, for comparison, makes more of it.
    const plain = await run<{ chains: { pieces: Piece[] }[] }>('reverse.section.fit', { section: 'Mid' })
    expect(plain.chains[0].pieces.length).toBeGreaterThanOrEqual(chain.pieces.length)
    expect((await refused('reverse.section.fit', { section: 'Mid', clean: {}, arcs: 2 })).code).toBe('invalid_input')
  })

  it('a sketch with fit: { clean } is one closed region, tangent at its fillets, and extrudes', async () => {
    const sec = (await run<{ section: { id: number } }>('section.cut', { across: 'XY', offset: 1, name: 'Upper' })).section.id
    const sk = await run<{ fitted: { closed: boolean; pieces: Piece[] }[]; regions?: unknown[] }>('reverse.feature.add', {
      feature: { kind: 'sketch', name: 'Outline', plane: { kind: 'section', id: sec }, sketch: { fit: { clean: {} } } },
    })
    expect(sk.fitted).toHaveLength(1)
    expect(sk.fitted[0].pieces.map((p) => p.kind).sort()).toEqual(['arc', 'arc', 'arc', 'line', 'line', 'line'])
    expect(sk.regions).toHaveLength(1)
    const listed = await run<{ sketch: { constraints: { kind: string }[] } }>('reverse.feature.list', { feature: 'Outline' })
    expect(listed.sketch.constraints.filter((c) => c.kind === 'coincident')).toHaveLength(6)
    expect(listed.sketch.constraints.filter((c) => c.kind === 'tangent').length).toBeGreaterThanOrEqual(4)
    const ex = await run<{ bodies: { changed?: { closed: boolean; volume: number }[] } }>('reverse.feature.add', {
      feature: { kind: 'extrude', sketchId: 'Outline', regions: 'all', extent: { kind: 'distance', from: 0, to: 5 }, op: 'new' },
    })
    expect(ex.bodies.changed![0].closed).toBe(true)
    expect(ex.bodies.changed![0].volume).toBeGreaterThan(5 * W * H * 0.9)
    expect((await refused('reverse.feature.add', { feature: { kind: 'sketch', name: 'Both', plane: { kind: 'section', id: sec }, sketch: { fit: { clean: {}, spline: 8 } } } })).code).toBe('invalid_input')
  })
})
