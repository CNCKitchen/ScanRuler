// SPDX-License-Identifier: AGPL-3.0-only
// A shell that fails names first what a wall's offset is likeliest to fail
// at, read off the body before any shell is tried: faces meeting at a few
// degrees where they would run on tangent, edges under a tenth of the
// wall, faces under a tenth of it wide. A housing's shell failed six times
// while its diagnosis blamed thin spots; the cause was a 0.09 mm edge
// where a round met an arc joined but not tangent (33_underRider). A body
// with none of them is diagnosed as before.

import { describe, expect, it, vi } from 'vitest'
import { Builder } from '../core/build'
import type { Body } from '../core/buildTypes'
import { diagonalOf, meshDeflection } from '../core/buildTypes'
import { diagnoseShell } from '../core/diagnose'
import type { BuildStep, Feature } from '../core/features'
import { ReKernel } from '../core/kernel'
import { offsetSuspects } from '../core/offsetSuspects'
import { findRegions } from '../core/regions'
import { resolveFeatures } from '../core/resolve'
import { addEntity } from '../core/sketch'
import { build, ctx, extrudeAll, rectangleSketch, sketchOf } from './reKit'

vi.setConfig({ testTimeout: 180_000 })

const kernelPromise = ReKernel.load()

type ShellStep = Extract<BuildStep, { kind: 'shell' }>

/** A 40 × 10 outline, 10 tall: its top two flats meeting 4° off straight
 *  at (20, 10.7), and a 0.07 mm bevel at its corner (40, 0). */
const KINKED: [number, number][] = [[0, 0], [39.95, 0], [40, 0.05], [40, 10], [20, 10.7], [0, 10]]

async function shelled(builder: Builder, outline: Feature, thickness: number) {
  const base: Feature[] = [outline, extrudeAll(2, outline as never, 0, 10)]
  const first = await build(builder, base)
  const bottom = first.bodies[0].topology.faces.find((f) => f.fingerprint.dir[2] < -0.9)!.fingerprint
  const features: Feature[] = [...base, { id: 3, kind: 'shell', name: 'Shell', body: 2, faces: [bottom], thickness, visible: true }]
  const step = resolveFeatures(features, ctx, (f) => findRegions(f.sketch)).find((x): x is ShellStep => x.kind === 'shell')!
  return { features, step }
}

const kinked = () =>
  sketchOf(1, (s) => {
    for (let i = 0; i < KINKED.length; i++) addEntity(s, { kind: 'line', a: KINKED[i], b: KINKED[(i + 1) % KINKED.length] })
  })

const bodyFor = (builder: Builder, step: ShellStep) => (builder as unknown as { bodyFor(s: ShellStep): Body }).bodyFor(step)

describe('what a wall’s offset is likeliest to fail at', () => {
  it('reads the kink, the short edges and the narrow face off the body', async () => {
    const k = await kernelPromise
    const builder = new Builder(k)
    const out = await build(builder, [kinked(), extrudeAll(2, kinked() as never, 0, 10)])
    const shape = (builder as unknown as { bodies: Map<number, Body> }).bodies.get(out.bodies[0].id)!.shape
    const edges = k.edges(shape, meshDeflection(diagonalOf(k, shape)))
    const found = offsetSuspects(k, shape, edges, 3)
    const kinks = found.filter((s) => s.kind === 'kink')
    expect(kinks).toHaveLength(1)
    expect(kinks[0].off).toBeCloseTo(4.01, 1)
    expect(kinks[0].at[0]).toBeCloseTo(20, 3)
    const short = found.filter((s) => s.kind === 'shortEdge')
    expect(short).toHaveLength(2)
    expect(short[0].off).toBeCloseTo(Math.hypot(0.05, 0.05), 4)
    expect(found.filter((s) => s.kind === 'narrowFace')).toHaveLength(1)
    // A wall of 0.5 takes edges under 0.05 for short: the bevel's are not.
    expect(offsetSuspects(k, shape, edges, 0.5).filter((s) => s.kind === 'shortEdge')).toHaveLength(0)
    builder.dispose()
  })

  it('leads a failed shell’s diagnosis with them, and what the tries found after', async () => {
    const builder = new Builder(await kernelPromise)
    const { features } = await shelled(builder, kinked(), 6)
    const out = await build(builder, features)
    const r = out.results.find((x) => x.id === 3)!
    expect(r.status).toBe('failed')
    expect(r.message).toMatch(/^Read off the body before any shell was tried — outlined red on the part — where a wall of 6 mm is likeliest to fail: two faces meet at a few degrees where they would run on tangent — face \d+ \(.+\) and face \d+ \(.+\) at 4\.01° at \(20, /)
    expect(r.message).toMatch(/2 edges are under a tenth of the wall — 0\.071 mm at/)
    expect(r.message).toMatch(/a face is under a tenth of the wall wide/)
    expect(r.message).toMatch(/What the shell's tries found: A wall of 6 mm does not fit the body/)
    expect(r.where!.length).toBeGreaterThan(3)
    builder.dispose()
  })

  it('says nothing of them on a body that has none', async () => {
    const k = await kernelPromise
    const builder = new Builder(k)
    const { features, step } = await shelled(builder, rectangleSketch(1, 40, 10), 6)
    await build(builder, features)
    const d = diagnoseShell(k, builder, step, bodyFor(builder, step))!
    expect(d.message).toMatch(/^A wall of 6 mm does not fit the body/)
    builder.dispose()
  })
})
