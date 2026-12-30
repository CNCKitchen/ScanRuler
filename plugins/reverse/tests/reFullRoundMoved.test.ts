// SPDX-License-Identifier: AGPL-3.0-only
// A bar rounded at half its width on both edges, then patterned, mirrored or
// moved: the full round must be a body the kernel can carry — a copy of it
// moved is still a closed solid.
import { expect, it } from 'vitest'
import { Builder } from '../core/build'
import type { Feature } from '../core/features'
import { ReKernel } from '../core/kernel'
import { build, extrudeAll, rectangleSketch } from './reKit'

const x = { kind: 'world', axis: 'x' }
const ops: [string, object][] = [
  ['pattern', { kind: 'pattern', mode: 'linear', axis: x, count: 2, step: 50 }],
  ['mirror', { kind: 'mirror', plane: { ...x, offset: -10 }, join: false }],
  ['move', { kind: 'moveBody', bodies: [2], translate: [10, 0, 0], rotate: [0, 0, 0], pivot: [0, 0, 0] }],
]

it.each(ops.flatMap(([name, op]) => [1.75, 1.7499999].map((r) => [name, r, op] as const)))('%s after a round of %d', async (_name, radius, op) => {
  const builder = new Builder(await ReKernel.load())
  const s = rectangleSketch(1, 3.5, 20)
  const bar: Feature[] = [s, extrudeAll(2, s, 0, 10)]
  await build(builder, bar)
  const edges = builder
    .topologyOf(2)!
    .edges.map((e) => e.fingerprint)
    .filter((e) => Math.abs(e.mid[2] - 10) < 1e-6 && Math.abs(e.dir[1]) > 0.999)
  expect(edges).toHaveLength(2)
  const round = { id: 3, kind: 'fillet', name: 'Round', body: 2, edges, radius, chain: true, visible: true } as Feature
  const { results } = await build(builder, [...bar, round, { id: 4, name: 'Op', body: 2, visible: true, ...op } as unknown as Feature])
  expect(results.filter((r) => r.status !== 'ok')).toEqual([])
})
