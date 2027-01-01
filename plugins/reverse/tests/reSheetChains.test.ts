// SPDX-License-Identifier: AGPL-3.0-only
// A sheet is made of every drawn piece of its sketch, whatever order the
// sketch stores them in. The kernel builds a wire edge by edge as given and
// left out, unsaid, an edge that did not meet the run so far: a side
// profile whose arcs had been refitted — stored after the rest — came out
// with four faces of nine and the status ok (33_underRider). The pieces are
// run end to end chain by chain now, and a wire built short is refused.

import { describe, expect, it } from 'vitest'
import { Builder } from '../core/build'
import type { Feature, SketchFeature } from '../core/features'
import { ReKernel } from '../core/kernel'
import { sketchChains } from '../core/profiles'
import { addEntity, emptySketch, type Sketch } from '../core/sketch'
import { build, XY } from './reKit'

const kernelPromise = ReKernel.load()

const sketchFeature = (sketch: Sketch): SketchFeature => ({ id: 1, kind: 'sketch', name: 'Side profile', plane: { kind: 'world', axis: 'z', offset: 0 }, frame: XY, sketch, visible: true })
const sheet: Feature = { id: 2, kind: 'sheet', name: 'Sheet 1', sketchId: 1, from: 0, to: 10, visible: true }

/** A 40 × 20 outline with its two right-hand corners rounded R5, stored
 *  as a refit leaves it: the lines first, one of them drawn backwards, the
 *  arcs after them, the lower one before the upper. */
function scrambledOutline(): Sketch {
  const s = emptySketch()
  addEntity(s, { kind: 'line', a: [0, 0], b: [35, 0] })
  addEntity(s, { kind: 'line', a: [0, 20], b: [0, 0] })
  addEntity(s, { kind: 'line', a: [35, 20], b: [0, 20] })
  addEntity(s, { kind: 'line', a: [40, 5], b: [40, 15] })
  addEntity(s, { kind: 'arc', c: [35, 5], r: 5, start: -Math.PI / 2, sweep: Math.PI / 2 })
  addEntity(s, { kind: 'arc', c: [35, 15], r: 5, start: 0, sweep: Math.PI / 2 })
  return s
}

const meets = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-6
const start = (p: ReturnType<typeof sketchChains>[number][number]) => (p.kind === 'line' || p.kind === 'arc' ? p.a : null)
const end = (p: ReturnType<typeof sketchChains>[number][number]) => (p.kind === 'line' || p.kind === 'arc' ? p.b : null)

describe('sketchChains', () => {
  it('runs a closed outline stored out of order end to end, every piece once', () => {
    const chains = sketchChains(sketchFeature(scrambledOutline()))
    expect(chains).toHaveLength(1)
    const [chain] = chains
    expect(chain.map((p) => p.entity).sort()).toEqual([1, 2, 3, 4, 5, 6])
    for (let i = 0; i < chain.length; i++) expect(meets(end(chain[i])!, start(chain[(i + 1) % chain.length])!)).toBe(true)
  })

  it('makes pieces apart, and the arms of a branch, chains of their own', () => {
    const s = emptySketch()
    addEntity(s, { kind: 'line', a: [0, 0], b: [10, 0] })
    addEntity(s, { kind: 'line', a: [20, 0], b: [30, 0] })
    addEntity(s, { kind: 'line', a: [10, 0], b: [10, 10] })
    addEntity(s, { kind: 'line', a: [10, 0], b: [20, 0] })
    addEntity(s, { kind: 'circle', c: [50, 50], r: 3 })
    addEntity(s, { kind: 'line', a: [0, 40], b: [5, 40], construction: true })
    const chains = sketchChains(sketchFeature(s))
    // The circle; then the three arms meeting at (10, 0), each from its
    // loose end — the one from (30, 0) running on through (20, 0).
    expect(chains.map((c) => c.map((p) => p.entity))).toEqual([[5], [1], [2, 4], [3]])
  })
})

describe('a sheet of a sketch stored out of order', () => {
  it('has a face for every piece', async () => {
    const builder = new Builder(await kernelPromise)
    const result = await build(builder, [sketchFeature(scrambledOutline()), sheet])
    expect(result.results.map((r) => r.status)).toEqual(['ok'])
    expect(result.bodies.find((b) => b.id === 2)!.faces).toBe(6)
    builder.dispose()
  })

  it('makes chains apart one sheet of all their faces', async () => {
    const builder = new Builder(await kernelPromise)
    const s = emptySketch()
    addEntity(s, { kind: 'line', a: [0, 0], b: [10, 0] })
    addEntity(s, { kind: 'line', a: [0, 20], b: [10, 20] })
    addEntity(s, { kind: 'line', a: [10, 0], b: [10, 8] })
    const result = await build(builder, [sketchFeature(s), sheet])
    expect(result.results.map((r) => r.status)).toEqual(['ok'])
    const body = result.bodies.find((b) => b.id === 2)!
    expect(body.surface).toBe(true)
    expect(body.faces).toBe(3)
    builder.dispose()
  })

  it('refuses a chain whose pieces the kernel would leave out, naming them', async () => {
    const k = await kernelPromise
    const P = [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0]] as [number, number, number][]
    const line = (i: number, j: number, entity: number) => ({ kind: 'line' as const, a: P[i], b: P[j], entity })
    expect(() => k.sheet([[line(0, 1, 1), line(2, 3, 3), line(1, 2, 2), line(3, 0, 4)]], [0, 0, 1], 0, 5)).toThrow(/1 of the 4 pieces of a chain \(the pieces 1, 3, 2, 4 in that order\) do not meet/)
  })
})
