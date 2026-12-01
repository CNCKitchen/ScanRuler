// SPDX-License-Identifier: AGPL-3.0-only
// An extrude from a body: a tube sketched on a plane beside a cylinder (a
// drain tube on a combustion chamber, sketched on an oriented plane) runs
// from the chamber's skin to the end typed — the start found on the body at
// every build, buried just deep enough that the whole profile lies in it, so
// the join holds when the chamber under it grows or shrinks, where a typed
// distance stops meeting it. A cut runs from the skin down to its end. And
// To a body works from such a plane too. (The welded rocket engine: each
// fitting re-sized by hand after the chamber moved.)
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { refused, run, startHeadless, type Headless } from '../../../tests/commandKit'
import type { SectionFrame } from '../../../src/core/section/frame'
import type { Vec3 } from '../../../src/core/types'
import { cross, normalize } from '../../../src/core/vec'
import { Builder } from '../core/build'
import type { BodyOp, ExtrudeExtent, ExtrudeFeature, Feature, SketchFeature } from '../core/features'
import { createReverseSession, installReverseSession } from '../app/reSession'
import { ReKernel } from '../core/kernel'
import { ReClient } from '../core/reClient'
import { findRegions } from '../core/regions'
import { addEntity, emptySketch } from '../core/sketch'
import plugin from '../plugin'
import { useReverse } from '../state/reStore'
import { build, XY } from './reKit'
import { localKernel } from './reLocal'
import { resetReverse } from './reReset'

/** The chamber: a cylinder of radius `r` about the z axis, 40 tall. */
function chamber(r: number): Feature[] {
  const ring = emptySketch()
  addEntity(ring, { kind: 'circle', c: [0, 0], r })
  const s: SketchFeature = { id: 1, kind: 'sketch', name: 'Chamber outline', plane: { kind: 'world', axis: 'z', offset: 0 }, frame: XY, sketch: ring, visible: true }
  const e: ExtrudeFeature = { id: 2, kind: 'extrude', name: 'Chamber', sketchId: 1, regions: findRegions(ring).map((x) => x.key), extent: { kind: 'distance', from: 0, to: 40 }, op: 'new', visible: true }
  return [s, e]
}

/** The plane y = 36 at z = 20, facing out along +y, as an oriented plane
 *  is stored: fitted, with its frame. */
const SIDE: SectionFrame = { origin: [0, 36, 20], normal: [0, 1, 0], basisU: [-1, 0, 0], basisV: [0, 0, 1] }

/** A plane leaning off the chamber's side, its normal not square to any
 *  axis. */
function leaning(): SectionFrame {
  const n = normalize([0.3, 1, 0.25] as Vec3)!
  const u = normalize(cross(n, [0, 0, 1]))!
  return { origin: [n[0] * 36, n[1] * 36, 20 + n[2] * 36], normal: n, basisU: u, basisV: cross(n, u) }
}

/** The tube's sketch on `frame`, a Ø7 circle about (`u`, 0), and its
 *  extrude. */
function tube(frame: SectionFrame, extent: ExtrudeExtent, op: BodyOp = 'join', u = 0, draftDeg?: number): Feature[] {
  const c = emptySketch()
  addEntity(c, { kind: 'circle', c: [u, 0], r: 3.5 })
  const s: SketchFeature = { id: 3, kind: 'sketch', name: 'Tube outline', plane: { kind: 'fitted', frame }, frame, sketch: c, visible: true }
  const e: ExtrudeFeature = { id: 4, kind: 'extrude', name: 'Drain tube', sketchId: 3, regions: findRegions(c).map((x) => x.key), extent, op, visible: true, ...(draftDeg ? { draftDeg } : {}) }
  return [s, e]
}

/** Over the Ø7 disk about x = 0 on the plane y = 36: the integral of
 *  `height(skin)` across it, where skin is the chamber's y over each x. */
function overDisk(r: number, height: (skin: number) => number): number {
  let v = 0
  const n = 20_000
  for (let i = 0; i < n; i++) {
    const x = -3.5 + ((i + 0.5) * 7) / n
    v += height(Math.sqrt(r * r - x * x)) * 2 * Math.sqrt(3.5 * 3.5 - x * x) * (7 / n)
  }
  return v
}

const cylinder = (r: number) => Math.PI * r * r * 40

let k: ReKernel
beforeAll(async () => {
  k = await ReKernel.load()
})

async function built(features: Feature[]) {
  const builder = new Builder(k)
  try {
    const out = await build(builder, features)
    return { results: out.results, bodies: out.bodies.map((b) => ({ id: b.id, volume: b.volume })) }
  } finally {
    builder.dispose()
  }
}

describe('an extrude from a body', () => {
  it('joins a tube from the chamber’s skin to To: one body, the tube’s volume outside the chamber added', async () => {
    const out = await built([...chamber(30), ...tube(SIDE, { kind: 'fromBody', to: 10, body: 2 })])
    expect(out.results.find((r) => r.id === 4)).toMatchObject({ status: 'ok' })
    expect(out.bodies).toHaveLength(1)
    // From the skin to y = 46: what lies inside the chamber adds nothing.
    expect(out.bodies[0].volume).toBeCloseTo(cylinder(30) + overDisk(30, (skin) => 46 - skin), 0)
  }, 120_000)

  it('stays on the chamber when it grows or shrinks — where a typed distance stops meeting it', async () => {
    for (const r of [25, 33]) {
      const out = await built([...chamber(r), ...tube(SIDE, { kind: 'fromBody', to: 10, body: 2 })])
      expect(out.results.find((x) => x.id === 4)).toMatchObject({ status: 'ok' })
      expect(out.bodies).toHaveLength(1)
      expect(out.bodies[0].volume).toBeCloseTo(cylinder(r) + overDisk(r, (skin) => 46 - skin), 0)
    }
    // The same tube as a distance set for the chamber at R30, joined to it,
    // misses it at R25; joined to whatever it meets, it stands apart.
    const [sketch, extrude] = tube(SIDE, { kind: 'distance', from: -7, to: 10 })
    const typed = await built([...chamber(25), sketch, { ...(extrude as ExtrudeFeature), target: 2 }])
    expect(typed.results.find((x) => x.id === 4)?.message).toMatch(/meets nothing of Chamber/)
    expect((await built([...chamber(25), sketch, extrude])).bodies).toHaveLength(2)
  }, 120_000)

  it('joins from a plane leaning off the chamber, as it shrinks; To a body joins from there too', async () => {
    for (const r of [30, 25]) {
      const from = await built([...chamber(r), ...tube(leaning(), { kind: 'fromBody', to: 10, body: 2 })])
      expect(from.results.find((x) => x.id === 4)).toMatchObject({ status: 'ok' })
      expect(from.bodies).toHaveLength(1)
      expect(from.bodies[0].volume).toBeGreaterThan(cylinder(r) + Math.PI * 3.5 * 3.5 * 10)
      const to = await built([...chamber(r), ...tube(leaning(), { kind: 'toBody', from: 10, body: 2 })])
      expect(to.results.find((x) => x.id === 4)).toMatchObject({ status: 'ok' })
      expect(to.bodies).toHaveLength(1)
      // Ending on the skin, To a body makes the same tube outside it.
      expect(to.bodies[0].volume).toBeCloseTo(from.bodies[0].volume, 0)
    }
  }, 120_000)

  it('finishes a bent tube into the chamber: the route ends short, its last straight extruded from the body', async () => {
    // The route bends round from x = 20 and ends at y = 42, square above the
    // chamber; the leg into it is an extrude on a plane at the route's end.
    const ring = emptySketch()
    addEntity(ring, { kind: 'circle', c: [0, 0], r: 3.5 })
    const startFrame: SectionFrame = { origin: [20, 60, 20], normal: [-1, 0, 0], basisU: [0, 0, 1], basisV: [0, 1, 0] }
    const profile: SketchFeature = { id: 5, kind: 'sketch', name: 'Tube section', plane: { kind: 'fitted', frame: startFrame }, frame: startFrame, sketch: ring, visible: true }
    const sweep: Feature = { id: 6, kind: 'sweep', name: 'Tube', profile: 5, route: { points: [[20, 60, 20], [0, 60, 20], [0, 42, 20]], bendRadius: 8 }, op: 'new', visible: true }
    const endFrame: SectionFrame = { origin: [0, 42, 20], normal: [0, 1, 0], basisU: [-1, 0, 0], basisV: [0, 0, 1] }
    const [leg, extrude] = tube(endFrame, { kind: 'fromBody', to: 0, body: 2 })
    for (const r of [30, 24]) {
      const out = await built([...chamber(r), profile, sweep, { ...leg, id: 7 }, { ...(extrude as ExtrudeFeature), id: 8, sketchId: 7 }])
      expect(out.results.filter((x) => x.status !== 'ok')).toEqual([])
      expect(out.bodies).toHaveLength(1)
    }
  }, 120_000)

  it('cuts from the skin down to To', async () => {
    // To 10 behind the plane, y = 26: the cut takes the chamber between
    // there and its skin, and the body is looked for back towards the sketch.
    const out = await built([...chamber(30), ...tube(SIDE, { kind: 'fromBody', to: -10, body: 2 }, 'cut')])
    expect(out.results.find((x) => x.id === 4)).toMatchObject({ status: 'ok' })
    expect(out.bodies[0].volume).toBeCloseTo(cylinder(30) - overDisk(30, (skin) => skin - 26), 0)
  }, 120_000)

  it('refuses a To already in the body, a profile beside it or off its edge, and a taper — saying so', async () => {
    const inside = await built([...chamber(50), ...tube(SIDE, { kind: 'fromBody', to: 10, body: 2 })])
    expect(inside.results.find((x) => x.id === 4)?.message).toMatch(/lies in Chamber already at To/)
    const beside = await built([...chamber(30), ...tube(SIDE, { kind: 'fromBody', to: 10, body: 2 }, 'join', 60)])
    expect(beside.results.find((x) => x.id === 4)?.message).toMatch(/never meets Chamber that way/)
    const edge = await built([...chamber(30), ...tube(SIDE, { kind: 'fromBody', to: 10, body: 2 }, 'join', 28)])
    expect(edge.results.find((x) => x.id === 4)?.message).toMatch(/Chamber does not cover the whole profile/)
    const tapered = await built([...chamber(30), ...tube(SIDE, { kind: 'fromBody', to: 10, body: 2 }, 'join', 0, 2)])
    expect(tapered.results.find((x) => x.id === 4)?.message).toMatch(/takes no taper/)
    // The chamber is left as it was each time.
    expect(edge.bodies.find((b) => b.id === 2)!.volume).toBeCloseTo(cylinder(30), 3)
  }, 120_000)
})

describe('an extrude from a body through the commands', () => {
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

  it('keeps a fitting on an oriented plane joined to the chamber as the chamber’s radius changes', async () => {
    await run('reverse.parameter.add', { name: 'chamber_r', expression: '30' })
    await run('reverse.feature.add', { feature: { kind: 'sketch', name: 'Chamber outline', plane: 'XY', sketch: { shapes: [{ kind: 'circle', center: [0, 0], exprs: { radius: 'chamber_r' } }] } } })
    // Standing about z = 0, where the oriented plane puts its sheet's origin.
    await run('reverse.feature.add', { feature: { kind: 'extrude', name: 'Chamber', sketchId: 'Chamber outline', regions: 'all', extent: { kind: 'distance', from: -20, to: 20 }, op: 'new' } })
    await run('reverse.feature.add', { feature: { kind: 'sketch', name: 'Valve seat', plane: { kind: 'oriented', point: [0, 36, 0], normal: [0, 1, 0] }, sketch: { entities: [{ kind: 'circle', c: [0, 0], r: 3.5 }] } } })
    const made = await run<{ result: { status: string; message?: string } }>('reverse.feature.add', { feature: { kind: 'extrude', name: 'Valve', sketchId: 'Valve seat', regions: 'all', extent: { kind: 'fromBody', to: 10, body: 'Chamber' }, op: 'join' } })
    expect(made.result.status, made.result.message).toBe('ok')
    const valve = useReverse.getState().features.find((f) => f.name === 'Valve')!
    expect(valve.kind === 'extrude' && valve.extent).toMatchObject({ kind: 'fromBody', to: 10 })
    for (const r of [30, 24]) {
      await run('reverse.parameter.set', { parameter: 'chamber_r', expression: String(r) })
      const { bodies, results } = useReverse.getState()
      expect(Object.values(results).filter((x) => x.status !== 'ok')).toEqual([])
      expect(bodies).toHaveLength(1)
      expect(bodies[0].volume).toBeCloseTo(cylinder(r) + overDisk(r, (skin) => 46 - skin), 0)
    }
    // It needs the body it starts from.
    const e = await refused('reverse.feature.add', { feature: { kind: 'extrude', sketchId: 'Valve seat', regions: 'all', extent: { kind: 'fromBody', to: 10 }, op: 'join' } })
    expect(e.message).toMatch(/body/)
  }, 180_000)
})
