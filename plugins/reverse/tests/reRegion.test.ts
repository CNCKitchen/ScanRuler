// SPDX-License-Identifier: AGPL-3.0-only
// A flat region of the scan taken up as CAD: a stepped block — a 60 × 40
// slab 10 high with a 30 × 40 step standing 10 more on its left half —
// meshed fine, its faces found by scan.segment, then the low deck's region
// as a sketch plane ({ kind: "region" }) with its outline fitted from its
// own points (fit: { region }): four lines, 30 and 40 long, on the plane
// at z 10. The step's outline drawn on the floor is extruded up to the
// high deck's region plane (toPlane), and stands 20 high. A region asked
// for with no segmentation of the scan as it stands is refused. The scan
// in the in-process worker, the kernel in this thread — as
// reFitThrough.test.ts runs it.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { refused, run, startHeadless, stlBytes, type Headless } from '../../../tests/commandKit'
import { createReverseSession, installReverseSession, type ReverseSession } from '../app/reSession'
import { ReClient } from '../core/reClient'
import type { SketchFeature } from '../core/features'
import { useReverse } from '../state/reStore'
import { localKernel } from './reLocal'
import plugin from '../plugin'
import { resetReverse } from './reReset'

vi.setConfig({ testTimeout: 180_000 })

type Vec3 = [number, number, number]

/** A rectangle from `o` along `du` and `dv` (du × dv out of the part) as
 *  triangles on a grid of about `step` mm. */
function rect(o: Vec3, du: Vec3, dv: Vec3, step = 1): number[] {
  const nu = Math.max(1, Math.round(Math.hypot(...du) / step))
  const nv = Math.max(1, Math.round(Math.hypot(...dv) / step))
  const at = (i: number, k: number): Vec3 => [0, 1, 2].map((j) => o[j] + (du[j] * i) / nu + (dv[j] * k) / nv) as Vec3
  const out: number[] = []
  for (let i = 0; i < nu; i++)
    for (let k = 0; k < nv; k++) {
      const a = at(i, k), b = at(i + 1, k), c = at(i + 1, k + 1), d = at(i, k + 1)
      out.push(...a, ...b, ...c, ...a, ...c, ...d)
    }
  return out
}

/** The stepped block: x 0…60, y 0…40; 20 high for x under 30, 10 past it. */
function steppedBlock(): Float32Array {
  return Float32Array.from([
    ...rect([0, 0, 0], [0, 40, 0], [60, 0, 0]), // floor, out −z
    ...rect([0, 0, 20], [30, 0, 0], [0, 40, 0]), // high deck, out +z
    ...rect([30, 0, 10], [30, 0, 0], [0, 40, 0]), // low deck, out +z
    ...rect([30, 0, 10], [0, 40, 0], [0, 0, 10]), // riser, out +x
    ...rect([0, 0, 0], [0, 0, 20], [0, 40, 0]), // left wall, out −x
    ...rect([60, 0, 0], [0, 40, 0], [0, 0, 10]), // right wall, out +x
    ...rect([0, 0, 0], [30, 0, 0], [0, 0, 20]), // front, out −y
    ...rect([30, 0, 0], [30, 0, 0], [0, 0, 10]),
    ...rect([0, 40, 0], [0, 0, 20], [30, 0, 0]), // back, out +y
    ...rect([30, 40, 0], [0, 0, 10], [30, 0, 0]),
  ])
}

interface Region { id: number; normal: Vec3; point: Vec3; area: number }

let headless: Headless
let session: ReverseSession
const stops: (() => void)[] = []
let low = 0
let high = 0

describe('a flat region of the scan as a sketch plane, an outline and a height', () => {
  beforeAll(async () => {
    plugin.install?.()
    headless = await startHeadless()
    session = createReverseSession({ sceneRef: { current: null }, kernel: () => new ReClient(localKernel()) })
    stops.push(installReverseSession(session), session.watch())
    await run('scan.open', { bytes: stlBytes(steppedBlock()), name: 'stepped.stl', discard: true })
    const seg = await run<{ regions: Region[] }>('scan.segment', { limit: 20 })
    const deck = (z: number) => seg.regions.find((r) => r.normal[2] > 0.99 && Math.abs(r.point[2] - z) < 0.01)
    low = deck(10)?.id ?? 0
    high = deck(20)?.id ?? 0
    expect(low).toBeGreaterThan(0)
    expect(high).toBeGreaterThan(0)
  }, 120_000)
  afterAll(() => {
    for (const stop of stops) stop()
    headless.stop()
  })
  beforeEach(resetReverse)

  it('lays a sketch on a region’s plane and fits its outline as four lines', async () => {
    const a = await run<{ feature: { id: number }; region?: { id: number; loops: number; holes: number; off: [number, number] }; fitted?: { closed?: boolean; pieces?: { id: number; kind: string }[] }[] }>(
      'reverse.feature.add',
      { feature: { kind: 'sketch', name: 'Low deck', plane: { kind: 'region', id: low }, sketch: { fit: { region: low, accept: { sigmas: 2, kinds: ['horizontal', 'vertical'] } } } } },
    )
    expect(a.region).toMatchObject({ id: low, loops: 1, holes: 0 })
    // Its own points lie on its own plane.
    expect(Math.abs(a.region!.off[0])).toBeLessThan(0.01)
    expect(Math.abs(a.region!.off[1])).toBeLessThan(0.01)
    expect(a.fitted).toHaveLength(1)
    expect(a.fitted![0].closed).toBe(true)
    const f = useReverse.getState().features.find((x) => x.id === a.feature.id) as SketchFeature
    expect(f.plane.kind).toBe('fitted')
    const frame = (f.plane as Extract<typeof f.plane, { kind: 'fitted' }>).frame
    expect(frame.normal[2]).toBeCloseTo(1, 4)
    expect(frame.origin[2]).toBeCloseTo(10, 3)
    const lines = a.fitted![0].pieces!.map((p) => f.sketch.entities.find((e) => e.id === p.id)!)
    expect(lines.map((e) => e.kind)).toEqual(['line', 'line', 'line', 'line'])
    const lengths = lines.map((e) => (e.kind === 'line' ? Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) : 0)).sort((p, q) => p - q)
    expect(lengths[0]).toBeCloseTo(30, 0)
    expect(lengths[1]).toBeCloseTo(30, 0)
    expect(lengths[2]).toBeCloseTo(40, 0)
    expect(lengths[3]).toBeCloseTo(40, 0)
  })

  it('extrudes the step up to the high deck’s region plane', async () => {
    await run('reverse.feature.add', { feature: { kind: 'sketch', name: 'Step', plane: { kind: 'world', axis: 'z', offset: 0 }, sketch: { shapes: [{ kind: 'rectangle', from: [0, 0], to: [30, 40] }] } } })
    const e = await run<{ bodies: { changed: { bounds: { min: Vec3; max: Vec3 } }[] } }>('reverse.feature.add', {
      feature: { kind: 'extrude', name: 'Step block', sketchId: 'Step', regions: 'all', extent: { kind: 'toPlane', from: 0, plane: { kind: 'region', id: high } }, op: 'new' },
    })
    const b = e.bodies.changed[0].bounds
    expect(b.min[2]).toBeCloseTo(0, 3)
    expect(b.max[2]).toBeCloseTo(20, 3)
  })

  it('refuses a region that is not there, or a fit that also reads a cut', async () => {
    expect((await refused('reverse.feature.add', { feature: { kind: 'sketch', plane: { kind: 'region', id: 999 }, sketch: { entities: [] } } })).message).toMatch(/There is no region 999/)
    expect((await refused('reverse.feature.add', { feature: { kind: 'sketch', plane: { kind: 'region', id: low }, sketch: { fit: { region: low, level: 1 } } } })).message).toMatch(/leave skin, facing, level and through out/)
    // A scan opened again: the regions found on the old one are gone.
    await run('scan.open', { bytes: stlBytes(steppedBlock()), name: 'stepped-again.stl', discard: true })
    expect((await refused('reverse.feature.add', { feature: { kind: 'sketch', plane: { kind: 'region', id: low }, sketch: { entities: [] } } })).message).toMatch(/run scan.segment first/)
  })
})
