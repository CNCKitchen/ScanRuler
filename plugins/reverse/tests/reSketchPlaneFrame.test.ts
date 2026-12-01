// SPDX-License-Identifier: AGPL-3.0-only
// Round 27, report 30: a sketch moved to another plane by
// reverse.feature.update kept the old in-plane u, so circles typed in the
// new plane's [u, v] as reverse.plane.describe gave them landed elsewhere —
// the rocket's drain fittings then "met nothing". A plane handed with its
// pieces now takes the plane's own frame; a plane alone keeps the pieces'
// [u, v] and says how far its u is turned, with the frame in numbers; the
// plane's frame and the sketch's are one.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { boxMesh } from '../../../tests/helpers'
import { run, startHeadless, stlBytes, type Headless } from '../../../tests/commandKit'
import { createReverseSession, installReverseSession, type ReverseSession } from '../app/reSession'
import { ReClient } from '../core/reClient'
import plugin from '../plugin'
import { localKernel } from './reLocal'
import { resetReverse } from './reReset'

vi.setConfig({ testTimeout: 120_000 })

type Frame = { origin: number[]; normal: number[]; basisU: number[]; basisV: number[] }
type Listed = { plane: { kind: string; frame?: Frame }; frame: Frame }
type Updated = { plane?: string; frame?: Frame; note?: string }

let headless: Headless
let session: ReverseSession
const stops: (() => void)[] = []

beforeAll(async () => {
  plugin.install?.()
  headless = await startHeadless()
  session = createReverseSession({ sceneRef: { current: null }, kernel: () => new ReClient(localKernel()) })
  stops.push(installReverseSession(session), session.watch())
  await run('scan.open', { bytes: stlBytes(boxMesh(40, 20)), name: 'cube.stl', discard: true })
}, 120_000)
afterAll(() => {
  for (const stop of stops) stop()
  headless.stop()
})
beforeEach(resetReverse)

const listed = (feature: string) => run<Listed>('reverse.feature.list', { feature })
const describePlane = (plane: unknown) => run<Frame>('reverse.plane.describe', { plane })
const near = (a: number[], b: number[], tol = 1e-3) => a.every((x, k) => Math.abs(x - b[k]) <= tol)

// Two planes square to each other's neighbours: the first tilted off Z
// toward +X, the second off Z toward +Y — a sketch's u flattened from the
// one onto the other is not the second's own u.
const first = { kind: 'oriented', point: [0, 0, 30], normal: [0.4, 0, 1] }
const second = { kind: 'oriented', point: [5, 5, 30], normal: [0.2, -0.9, 0.4] }
const circle = (c: [number, number]) => ({ entities: [{ id: 1, kind: 'circle', c, r: 3.5 }] })

describe('a sketch moved to another plane', () => {
  it('keeps its pieces’ [u, v] and says how far its u is turned, the plane’s frame and its own one', async () => {
    await run('reverse.feature.add', { feature: { kind: 'sketch', name: 'Drain', plane: first, sketch: circle([2, 1]) } })
    const out = await run<Updated & { feature?: unknown }>('reverse.feature.update', { feature: 'Drain', set: { plane: second }, detail: 'full' })
    const own = await describePlane(second)
    const answered = out as Updated
    expect(answered.frame).toBeDefined()
    expect(near(answered.frame!.normal, own.normal)).toBe(true)
    expect(near(answered.frame!.basisU, own.basisU)).toBe(false)
    expect(answered.note).toMatch(/turned [\d.]+° from the plane’s own/)
    const l = await listed('Drain')
    expect(near(l.plane.frame!.basisU, l.frame.basisU, 1e-9)).toBe(true)
  })

  it('handed its pieces with the plane, takes the plane’s own frame — a point read off describe lies where it says', async () => {
    await run('reverse.feature.add', { feature: { kind: 'sketch', name: 'Drain', plane: first, sketch: circle([2, 1]) } })
    const at: [number, number, number] = [8, 2, 31]
    const read = await run<{ point: { at: [number, number] } }>('reverse.plane.describe', { plane: second, point: at })
    const out = (await run('reverse.feature.update', { feature: 'Drain', set: { plane: second, sketch: circle(read.point.at) }, detail: 'full' })) as Updated
    expect(out.note ?? '').not.toMatch(/turned/)
    const own = await describePlane(second)
    const l = await listed('Drain')
    expect(near(l.frame.basisU, own.basisU)).toBe(true)
    expect(near(l.frame.basisV, own.basisV)).toBe(true)
    // The circle's centre in the world: the point read, put on the plane.
    const c = read.point.at
    const world = [0, 1, 2].map((k) => l.frame.origin[k] + c[0] * l.frame.basisU[k] + c[1] * l.frame.basisV[k])
    const n = own.normal
    const above = [0, 1, 2].reduce((sum, k) => sum + (at[k] - own.origin[k]) * n[k], 0)
    const foot = at.map((x, k) => x - above * n[k])
    expect(near(world, foot)).toBe(true)
  })

  it('with up, lays out as the plane’s up asks', async () => {
    await run('reverse.feature.add', { feature: { kind: 'sketch', name: 'Drain', plane: first, sketch: circle([2, 1]) } })
    const withUp = { kind: 'world', axis: 'x', offset: 5, up: 'y' }
    await run('reverse.feature.update', { feature: 'Drain', set: { plane: withUp } })
    const own = await describePlane(withUp)
    expect(near((await listed('Drain')).frame.basisU, own.basisU)).toBe(true)
  })
})
