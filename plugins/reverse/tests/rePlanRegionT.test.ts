// SPDX-License-Identifier: AGPL-3.0-only
// A region of the plan with a T of its own (regions[].tolerance): one
// tolerance a run hid the lugs and nuts of a welded sheet form, read at
// ±1 for its dents, and the share of the whole barely moved when they were
// fixed. Given with a box, kept across plan.set by name, changed or taken
// back by plan.update, saved with the project; the verdict holds the region
// to the target's share at its T, judging the patches in its box there; and
// reverse.body.review reads it in its box at that T — on the 40 mm box scan,
// a block built 0.8 mm short is within the part's ±1 and a feature patch at
// the top's ±0.3; 0.5 mm short, off by less than a feature all over the
// box, a section across it; built to height, the top region is met.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { boxMesh } from '../../../tests/helpers'
import { refused, run, startHeadless, stlBytes, type Headless } from '../../../tests/commandKit'
import { ownToleranceAt, planSection, planVerdict, usePlan } from '../app/rePlan'
import { createReverseSession, installReverseSession, type ReverseSession } from '../app/reSession'
import { ReClient } from '../core/reClient'
import { localKernel } from './reLocal'
import plugin from '../plugin'
import { resetReverse } from './reReset'

vi.setConfig({ testTimeout: 240_000 })

type Vec3 = [number, number, number]

let headless: Headless
let session: ReverseSession
const stops: (() => void)[] = []

beforeAll(async () => {
  plugin.install?.()
  headless = await startHeadless()
  session = createReverseSession({ sceneRef: { current: null }, kernel: () => new ReClient(localKernel()) })
  stops.push(installReverseSession(session), session.watch())
  await run('scan.open', { bytes: stlBytes(boxMesh(40, 40)), name: 'box-region-t.stl', discard: true })
  await resetReverse()
}, 120_000)
afterAll(() => {
  for (const stop of stops) stop()
  headless?.stop()
})

const collect = () => JSON.parse(JSON.stringify(planSection.collect({ sources: {} as never, scanSaved: true, addMember: () => {} }) ?? null))
const open = (part: unknown) => planSection.prepare(part ?? undefined, { manifest: {} as never, members: new Map() })()

const whole = { min: [-21, -21, -21] as Vec3, max: [21, 21, 21] as Vec3 }
const top = { min: [-15, -15, 19] as Vec3, max: [15, 15, 21] as Vec3 }

describe('a region with a T of its own', () => {
  it('is set with a box, kept across plan.set by name, changed by plan.update and saved with the project', async () => {
    expect((await refused('reverse.plan.set', { archetype: 'sheetMetal', regions: [{ name: 'Lug', at: [20, 0, 0], tolerance: 0.3 }] })).message).toMatch(/Lug: tolerance needs at as a box/)
    expect((await refused('reverse.plan.set', { archetype: 'sheetMetal', regions: [{ name: 'Lug', at: top, tolerance: 0 }] })).code).toBe('invalid_input')

    const set = await run<{ plan: { regions: { name: string; tolerance?: number }[] } }>('reverse.plan.set', {
      archetype: 'machined',
      regions: [{ name: 'Block', at: whole }, { name: 'Top', at: top, tolerance: 0.3 }],
      target: { withinT: 90, tolerance: 1 },
    })
    expect(set.plan.regions).toEqual([{ name: 'Block', at: whole }, { name: 'Top', at: top, tolerance: 0.3 }])
    expect(ownToleranceAt(session, [0, 0, 20])).toBe(0.3)
    // Near the box is not in it: the part's T there.
    expect(ownToleranceAt(session, [0, 0, 17])).toBeUndefined()

    // Set again with a region more and the Ts not repeated: Top keeps its T.
    const again = await run<{ plan: { regions: { name: string; tolerance?: number }[] }; kept?: string[] }>('reverse.plan.set', {
      archetype: 'machined',
      regions: [{ name: 'Block', at: whole }, { name: 'Top', at: top }, { name: 'Nut', at: { min: [-2, -2, -21], max: [2, 2, -19] }, tolerance: 0.2 }],
      target: { withinT: 90, tolerance: 1 },
    })
    expect(again.kept).toEqual(['Top'])
    expect(again.plan.regions.map((r) => r.tolerance)).toEqual([undefined, 0.3, 0.2])

    // plan.update changes it, refuses it on a point, and 0 takes it back.
    expect((await run<{ region: { tolerance: number } }>('reverse.plan.update', { region: 'Nut', set: { tolerance: 0.25 } })).region.tolerance).toBe(0.25)
    expect((await refused('reverse.plan.update', { region: 'Nut', set: { at: [0, 0, -20] } })).message).toMatch(/tolerance needs at as a box/)
    expect((await run<{ region: Record<string, unknown> }>('reverse.plan.update', { region: 'Nut', set: { tolerance: 0 } })).region.tolerance).toBeUndefined()

    // The readout carries it.
    const state = await run<{ plugins: { reverse: { plan?: { regions: { name: string; tolerance?: number }[] } } } }>('session.state')
    expect(state.plugins.reverse.plan?.regions.find((r) => r.name === 'Top')?.tolerance).toBe(0.3)

    // Saved and opened again; a T that is not one is refused.
    const saved = collect()
    open(undefined)
    open(saved)
    expect(usePlan.getState().plan?.regions.find((r) => r.name === 'Top')?.tolerance).toBe(0.3)
    const bad = JSON.parse(JSON.stringify(saved))
    bad.plan.regions[1].tolerance = -1
    expect(() => planSection.prepare(bad, { manifest: {} as never, members: new Map() })).toThrow(/Malformed project: plan.regions.tolerance/)
  })

  it('is held to the target’s share at its T by the verdict, the patches in its box judged there', async () => {
    await run('reverse.plan.set', { archetype: 'machined', regions: [{ name: 'Block', at: whole }, { name: 'Top', at: top, tolerance: 0.3 }], target: { withinT: 90, tolerance: 1 } })
    usePlan.setState((s) => ({ plan: s.plan && { ...s.plan, regions: s.plan.regions.map((r) => ({ ...r, done: 'now' })) } }))
    const short = planVerdict(session, { withinT: 98, tolerance: 1, regions: [{ name: 'Top', tolerance: 0.3, withinT: 61.24, featurePatches: [] }] })!
    expect(short).toMatchObject({ met: false, regions: { ownT: [{ name: 'Top', tolerance: 0.3, got: 61.2, met: false }] } })
    expect(short.next).toBe('not done: 1 region short of its share at its own T (Top 61.2 % of 90 at ±0.3) — reverse.body.review reads each in its box — say so in the chat; the person signs off on less')
    // Not read at its T, it is not met either.
    expect(planVerdict(session, { withinT: 98, tolerance: 1 })).toMatchObject({ met: false, next: expect.stringMatching(/Top not read at its ±0\.3/) })

    // A patch over the part's T in the box is the region's to judge: at its
    // own T it is within, so only the region's patches stand.
    const inBox = { at: [0, 0, 20] as Vec3, depth: 1.2 }
    expect(planVerdict(session, { withinT: 98, tolerance: 1, featurePatches: [inBox], regions: [{ name: 'Top', tolerance: 0.3, withinT: 95, featurePatches: [] }] })).toMatchObject({ met: true, regions: { ownT: [{ met: true }] } })
    const own = planVerdict(session, { withinT: 98, tolerance: 1, regions: [{ name: 'Top', tolerance: 0.3, withinT: 95, featurePatches: [{ at: [3, 3, 20], depth: 0.45, madeBy: 'Block' }] }] })!
    expect(own).toMatchObject({ met: false, featurePatches: { overT: 1, worst: [{ region: 'Top', depth: 0.45 }] }, regions: { ownT: [{ met: false }] } })
    // A box with no scan in it is said, and not met.
    expect(planVerdict(session, { withinT: 98, tolerance: 1, regions: [{ name: 'Top', tolerance: 0.3, withinT: null, featurePatches: [] }] })).toMatchObject({ met: false, next: expect.stringMatching(/Top: no scan in its box at ±0\.3 — check its at/) })

  })

  it('is read in its box at its T by reverse.body.review, and the next review says how it went', async () => {
    type Review = {
      tolerance: number
      score: { withinT: number }
      regions?: { name: string; tolerance: number; withinT: number | null; read: number; featurePatches: number; places: number; vsLast?: number; next?: string }[]
      places: { region?: string; tolerance?: number }[]
      target: { met: boolean; regions: { ownT?: { name: string; got: number | null; met: boolean }[] }; next?: string }
      next: string
    }
    await run('reverse.feature.add', { feature: { kind: 'sketch', name: 'Plate', plane: { kind: 'world', axis: 'z', offset: -20 }, sketch: { shapes: [{ kind: 'rectangle', id: 1, center: [0, 0], size: [40, 40], fixed: true }] } } })
    await run('reverse.feature.add', { feature: { kind: 'extrude', name: 'Block', sketchId: 'Plate', regions: 'all', extent: { kind: 'distance', from: 0, to: 39.2 }, op: 'new' } })
    const first = await run<Review>('reverse.body.review', { cell: 1, picture: false })
    // Within the part's ±1 nearly all over; the top, 0.8 mm off, a feature
    // patch at ±0.3, its first step read at that T.
    expect(first.tolerance).toBe(1)
    expect(first.score.withinT).toBeGreaterThan(95)
    const region = first.regions?.[0]
    expect(region).toMatchObject({ name: 'Top', tolerance: 0.3, featurePatches: 1 })
    expect(region!.read).toBeGreaterThan(500)
    expect(region!.withinT).toBeLessThan(10)
    expect(region!.next).toMatch(/^Top at ±0\.3, place 1: off \d+ mm³ at \(0, 0, 20\), .*the face lies 0\.8 mm inside the scan: reverse\.body\.compare \{ feature: "Block", range: 0\.3 \}/)
    expect(first.target.met).toBe(false)
    expect(first.target.regions.ownT).toEqual([expect.objectContaining({ name: 'Top', met: false })])
    expect(first.target.next).toMatch(/Top \d+(\.\d)? % of 90 at ±0\.3/)
    // With no place over the part's T, the review's next is the region's.
    if (first.places.length === 0) expect(first.next).toBe(`no place over T; ${region!.next}`)
    // The places in its box are judged at it.
    for (const p of first.places.filter((x) => x.region === 'Top')) expect(p.tolerance).toBe(0.3)

    // Off by less than a feature all over the box: no place, a section across it.
    await run('reverse.feature.update', { feature: 'Block', set: { extent: { kind: 'distance', from: 0, to: 39.5 } } })
    const shallow = (await run<Review>('reverse.body.review', { cell: 1, picture: false })).regions![0]
    expect(shallow).toMatchObject({ featurePatches: 0, places: 0 })
    expect(shallow.vsLast).toBeDefined()
    expect(shallow.next).toMatch(/^Top at ±0\.3: \d+ % within, no place of its own — read a section across its box — section\.render \{ plane: \{ origin: \[0, 0, 20\], normal: \[1, 0, 0\] \}.*tolerance: 0\.3 \}/)

    await run('reverse.feature.update', { feature: 'Block', set: { extent: { kind: 'distance', from: 0, to: 40 } } })
    const second = await run<Review>('reverse.body.review', { cell: 1, picture: false })
    const done = second.regions![0]
    expect(done.withinT).toBeGreaterThan(95)
    expect(done.vsLast).toBeGreaterThan(80)
    expect(done.next).toBeUndefined()
    expect(second.target.regions.ownT).toEqual([expect.objectContaining({ name: 'Top', met: true })])

    // Taken back to the part's T, the review reads no region apart.
    await run('reverse.plan.update', { region: 'Top', set: { tolerance: 0 } })
    const plain = await run<Review & { target: { regions: Record<string, unknown> } }>('reverse.body.review', { cell: 1, picture: false })
    expect(plain.regions).toBeUndefined()
    expect(plain.target.regions.ownT).toBeUndefined()
  })
  it('takes a share of its own, held with its T and let go with it', async () => {
    expect((await refused('reverse.plan.set', { archetype: 'sheetMetal', regions: [{ name: 'Top', at: top, withinT: 70 }] })).message).toMatch(/Top: withinT is the share held at a tolerance of its own — give tolerance too/)
    const set = await run<{ plan: { regions: { name: string; withinT?: number }[] } }>('reverse.plan.set', { archetype: 'machined', regions: [{ name: 'Block', at: whole }, { name: 'Top', at: top, tolerance: 0.3, withinT: 60 }], target: { withinT: 90, tolerance: 1 } })
    expect(set.plan.regions[1]).toMatchObject({ tolerance: 0.3, withinT: 60 })
    // Set again without it: kept, as its T is.
    await run('reverse.plan.set', { archetype: 'machined', regions: [{ name: 'Block', at: whole }, { name: 'Top', at: top }], target: { withinT: 90, tolerance: 1 } })
    expect(usePlan.getState().plan?.regions[1]).toMatchObject({ tolerance: 0.3, withinT: 60 })
    usePlan.setState((s) => ({ plan: s.plan && { ...s.plan, regions: s.plan.regions.map((r) => ({ ...r, done: 'now' })) } }))
    // 61.2 % meets its 60 where the target's 90 would not.
    const own = planVerdict(session, { withinT: 98, tolerance: 1, regions: [{ name: 'Top', tolerance: 0.3, withinT: 61.24, featurePatches: [] }] })!
    expect(own).toMatchObject({ met: true, regions: { ownT: [{ name: 'Top', target: 60, got: 61.2, met: true }] } })
    const under = planVerdict(session, { withinT: 98, tolerance: 1, regions: [{ name: 'Top', tolerance: 0.3, withinT: 55, featurePatches: [] }] })!
    expect(under.next).toMatch(/Top 55 % of 60 at ±0\.3/)
    // Saved with the project, and refused out of range there.
    const saved = collect()
    expect(saved.plan.regions[1].withinT).toBe(60)
    saved.plan.regions[1].withinT = 120
    expect(() => planSection.prepare(saved, { manifest: {} as never, members: new Map() })).toThrow(/Malformed project: plan.regions.withinT/)
    // 0 lets it go; its T let go takes it along.
    expect((await run<{ region: Record<string, unknown> }>('reverse.plan.update', { region: 'Top', set: { withinT: 0 } })).region.withinT).toBeUndefined()
    await run('reverse.plan.update', { region: 'Top', set: { withinT: 75 } })
    const gone = await run<{ region: Record<string, unknown> }>('reverse.plan.update', { region: 'Top', set: { tolerance: 0 } })
    expect(gone.region.tolerance).toBeUndefined()
    expect(gone.region.withinT).toBeUndefined()
  })
})
