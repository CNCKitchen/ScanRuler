// SPDX-License-Identifier: AGPL-3.0-only
// Round 27's rocket-engine scan: rounds that run into rounds made before
// them. A round's edges are told before the kernel is asked, with the earlier
// rounds whose faces they meet — at an end or either side — and where those
// faces are too small for the size asked. A round that fails beside an
// earlier round's small faces names that round as what caps it and says to
// suppress it or move it below; and fillet_try says the same of the sizes
// that failed. On a plate whose top edges are rounded before its uprights.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { run, startHeadless, type Headless } from '../../../tests/commandKit'
import { createReverseSession, installReverseSession } from '../app/reSession'
import { Builder } from '../core/build'
import type { Feature, FilletFeature, SketchFeature } from '../core/features'
import { ReKernel } from '../core/kernel'
import { ReClient } from '../core/reClient'
import { findRegions } from '../core/regions'
import { resolveFeatures } from '../core/resolve'
import { addRectangle, type Sketch } from '../core/sketch'
import { roundsMetText, type TrapEdges } from '../core/trapEdges'
import plugin from '../plugin'
import { build, ctx, extrudeAll, sketchOf } from './reKit'
import { localKernel } from './reLocal'
import { resetReverse } from './reReset'

vi.setConfig({ testTimeout: 120_000 })

function buildKept(builder: Builder, features: Feature[]) {
  const steps = resolveFeatures(features, ctx, (f) => findRegions(f.sketch))
  const sketches = new Map<number, Sketch>(features.filter((f): f is SketchFeature => f.kind === 'sketch').map((f) => [f.id, f.sketch]))
  return builder.build(steps, (id) => sketches.get(id), true)
}

const isTop = (e: { fingerprint: { kind: string; mid: number[] } }) => e.fingerprint.kind === 'line' && Math.abs(e.fingerprint.mid[2] - 5) < 1e-6
const isUpright = (e: { fingerprint: { kind: string; dir: number[] } }) => e.fingerprint.kind === 'line' && Math.abs(e.fingerprint.dir[2]) > 0.99

/** A plate 30 × 20 × 5, its four top edges rounded at `top` first (feature
 *  3), then its four uprights at `upright` (feature 4). */
async function topFirst(top: number, upright: number) {
  const builder = new Builder(await ReKernel.load())
  const outline = sketchOf(1, (s) => addRectangle(s, [0, 0], [30, 20]))
  const base: Feature[] = [outline, extrudeAll(2, outline, 0, 5, 'new')]
  await build(builder, base)
  const first: FilletFeature = { id: 3, kind: 'fillet', name: 'Top round', body: 2, edges: builder.topologyOf(2)!.edges.filter(isTop).map((e) => e.fingerprint), radius: top, chain: false, visible: true }
  buildKept(builder, [...base, first])
  const second: FilletFeature = { id: 4, kind: 'fillet', name: 'Upright round', body: 2, edges: builder.topologyOf(2)!.edges.filter(isUpright).map((e) => e.fingerprint), radius: upright, chain: false, visible: true }
  const told: TrapEdges[] = []
  builder.onEdges = (e) => told.push(e)
  const out = buildKept(builder, [...base, first, second])
  return { builder, base, out, told }
}

describe('a round’s edges, told with the earlier rounds they run into', () => {
  it('names the earlier round whose faces the edges end on, and where its faces are too small for the size', async () => {
    const { builder, told } = await topFirst(1, 3)
    const edges = told.at(-1)!
    expect(edges).toMatchObject({ verb: 'round', count: 4, size: 3 })
    // The uprights end on the top round's faces: none lies either side.
    expect(edges.rounds?.edges).toBe(4)
    expect(edges.rounds?.by).toHaveLength(1)
    expect(edges.rounds?.by[0]).toMatchObject({ madeBy: 3, edges: 4 })
    // A quarter round of 1 along a side of 20, less its ends: under 4 × 3².
    expect(edges.rounds!.by[0].least).toBeGreaterThan(25)
    expect(edges.rounds!.by[0].least).toBeLessThan(36)
    const said = roundsMetText(edges, (id) => (id === 3 ? 'Top round' : undefined))
    expect(said).toMatch(/^All 4 of its edges meet the faces of a round made before it: Top round \(4 edges; its faces there as small as [\d.]+ mm², too small for a round of 3 mm\)/)
    expect(said).toContain('or move Top round below this round (reverse.feature.move), so that this one is made first.')
    // Smaller than the faces allow: met, and not said too small.
    expect(roundsMetText({ ...edges, size: 0.5 }, () => 'Top round')).not.toMatch(/too small/)
    builder.dispose()
  })

  it('says nothing of rounds where the edges meet none', async () => {
    const builder = new Builder(await ReKernel.load())
    const outline = sketchOf(1, (s) => addRectangle(s, [0, 0], [30, 20]))
    const base: Feature[] = [outline, extrudeAll(2, outline, 0, 5, 'new')]
    await build(builder, base)
    const told: TrapEdges[] = []
    builder.onEdges = (e) => told.push(e)
    const round: FilletFeature = { id: 3, kind: 'fillet', name: 'Upright round', body: 2, edges: builder.topologyOf(2)!.edges.filter(isUpright).map((e) => e.fingerprint), radius: 3, chain: false, visible: true }
    buildKept(builder, [...base, round])
    expect(told).toHaveLength(1)
    expect(told[0].rounds).toBeUndefined()
    expect(roundsMetText(told[0], () => undefined)).toBe('')
    builder.dispose()
  })
})

describe('a round capped by an earlier round’s faces', () => {
  it('names that round, the faces it made and the cap, and says to suppress it or move it below', async () => {
    const { builder, base, out } = await topFirst(1, 3)
    const failed = out.results.find((r) => r.id === 4)!
    expect(failed.status).toBe('failed')
    expect(failed.message).toMatch(/They round at up to 0\.9\d mm\./)
    expect(failed.message).toMatch(/Faces \d+ and \d+ beside them were made by Top round \(feature 3\), a round of 1 mm before this one: it caps this round at 0\.9\d mm\. To reach 3 mm, suppress it, or move it below this round \(reverse\.feature\.move\)/)
    // As it says: the uprights first, the top round after, both build.
    const uprights: FilletFeature = { id: 3, kind: 'fillet', name: 'Upright round', body: 2, edges: builder.topologyOf(2)!.edges.filter(isUpright).map((e) => e.fingerprint), radius: 3, chain: false, visible: true }
    const fresh = new Builder(await ReKernel.load())
    await build(fresh, base)
    const plainUprights = { ...uprights, edges: fresh.topologyOf(2)!.edges.filter(isUpright).map((e) => e.fingerprint) }
    buildKept(fresh, [...base, plainUprights])
    const top: FilletFeature = { id: 4, kind: 'fillet', name: 'Top round', body: 2, edges: [fresh.topologyOf(2)!.edges.find(isTop)!.fingerprint], radius: 1, chain: true, visible: true }
    const moved = buildKept(fresh, [...base, plainUprights, top])
    expect(moved.results.find((r) => r.id === 4)?.status).toBe('ok')
    expect(moved.results.every((r) => r.status === 'ok')).toBe(true)
    fresh.dispose()
    builder.dispose()
  })

  it('fillet_try returns the rounds met with its tries', async () => {
    const { builder } = await topFirst(1, 3)
    const tried = builder.filletTry(4, [0.5, 3])
    expect(tried.tries.map((t) => t.builds)).toEqual([true, false])
    expect(tried.rounds).toMatchObject({ edges: 4, count: 4, by: [{ madeBy: 3, edges: 4 }] })
    builder.dispose()
  })
})

describe('reverse.body.fillet_try on a round capped by an earlier one', () => {
  let headless: Headless
  const stops: (() => void)[] = []
  beforeAll(async () => {
    plugin.install?.()
    headless = await startHeadless()
    const session = createReverseSession({ sceneRef: { current: null }, kernel: () => new ReClient(localKernel()) })
    stops.push(installReverseSession(session), session.watch())
  }, 120_000)
  afterAll(() => {
    for (const stop of stops) stop()
    headless.stop()
  })
  beforeEach(resetReverse)

  it('says which earlier round holds the size back, and the way round it', async () => {
    await run('reverse.feature.add', { feature: { kind: 'sketch', name: 'Outline', plane: { kind: 'world', axis: 'z' }, sketch: { shapes: [{ kind: 'rectangle', id: 1, center: [15, 10], size: [30, 20], fixed: true }] } } })
    await run('reverse.feature.add', { feature: { kind: 'extrude', name: 'Block', sketchId: 'Outline', regions: 'all', extent: { kind: 'distance', from: 0, to: 5 }, op: 'new' } })
    const tops = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]].map((n) => ({ between: [[0, 0, 1], n] }))
    await run('reverse.feature.add', { feature: { kind: 'fillet', name: 'Top round', body: 'Block', edges: tops, radius: 1 } })
    const uprights = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, y]) => ({ between: [[x, 0, 0], [0, y, 0]] }))
    const added = await run<{ result: { status: string; message: string } }>('reverse.feature.add', { feature: { kind: 'fillet', name: 'Upright round', body: 'Block', edges: uprights, radius: 3 } })
    expect(added.result.status).toBe('failed')
    expect(added.result.message).toMatch(/made by Top round \(feature \d+\), a round of 1 mm before this one: it caps this round at/)
    const t = await run<{ largest: number; roundsMet: { feature: { name: string }; edges: number; leastFaceMm2: number }[]; status: string }>('reverse.body.fillet_try', { feature: 'Upright round', radii: [0.5, 3] })
    expect(t.largest).toBe(0.5)
    // The queries take the uprights' tangent runs on with them: 12 edges.
    expect(t.roundsMet).toEqual([{ feature: { id: expect.any(Number), name: 'Top round' }, edges: 12, leastFaceMm2: expect.any(Number) }])
    expect(t.status).toMatch(/All 12 of its edges meet faces of earlier rounds: Top round \(12 edges, faces there as small as [\d.]+ mm²\)\. Top round's faces are too small for a size of 3, and likely what holds it back: suppress it, or move it below this round \(reverse\.feature\.move\), and try again\./)
  })
})
