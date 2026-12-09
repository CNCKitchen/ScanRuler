// SPDX-License-Identifier: AGPL-3.0-only
// A shell whose faces were asked for by an optional query that names none
// on the body as it is built now fails, saying so: shelled with no face
// opened, the body came out closed and hollow and the next cut took it
// whole (33_underRider). A shell given no faces at all is still a closed
// hollow body, as asked.

import { describe, expect, it } from 'vitest'
import { Builder } from '../core/build'
import type { Feature } from '../core/features'
import { ReKernel } from '../core/kernel'
import { build, extrudeAll, rectangleSketch } from './reKit'

const kernelPromise = ReKernel.load()

const block = () => {
  const s = rectangleSketch(1, 20, 20)
  return [s, extrudeAll(2, s, 0, 10)]
}

describe('a shell that opens nothing', () => {
  it('fails when its optional query names no face now', async () => {
    const builder = new Builder(await kernelPromise)
    const shell: Feature = {
      id: 3, kind: 'shell', name: 'Hollow', body: 2, thickness: 1, visible: true, faces: [],
      facesWhere: [{ where: { box: { min: [50, 50, 50], max: [60, 60, 60] }, optional: true }, found: [] }],
    }
    const result = await build(builder, [...block(), shell])
    const row = result.results.find((r) => r.id === 3)!
    expect(row.status).toBe('failed')
    expect(row.message).toMatch(/None of the faces this shell opens is found on .+ closed and hollow/)
    builder.dispose()
  })

  it('stays closed and hollow when given no faces', async () => {
    const builder = new Builder(await kernelPromise)
    const shell: Feature = { id: 3, kind: 'shell', name: 'Hollow', body: 2, thickness: 1, visible: true, faces: [] }
    const result = await build(builder, [...block(), shell])
    expect(result.results.find((r) => r.id === 3)!.status).toBe('ok')
    expect(result.bodies[0].volume).toBeCloseTo(20 * 20 * 10 - 18 * 18 * 8, 1)
    builder.dispose()
  })
})
