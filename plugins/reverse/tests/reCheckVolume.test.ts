// SPDX-License-Identifier: AGPL-3.0-only
// The volume a check reads off a shape made to be tried and let go
// (kernelMesh checkVolume): the kernel's own where no face lies on an offset
// surface, a mesh's where one does — within half a per cent of the kernel's,
// which takes the kernel half a second a face there from occt-wasm 5.17.2
// on. And an offset smaller than the mesh runs short of the surface still
// reads as larger than the body, both read the same way.

import { describe, expect, it } from 'vitest'
import { Builder } from '../core/build'
import type { Feature, SketchFeature } from '../core/features'
import { ReKernel } from '../core/kernel'
import { checkVolume, hasOffsetFace, volumeOffMesh } from '../core/kernelMesh'
import { offsetFault } from '../core/kernelShell'
import type { OcctLike } from '../core/occtTypes'
import { addEntity, emptySketch } from '../core/sketch'
import { build, XY } from './reKit'

const kernelPromise = ReKernel.load()
const occtOf = (k: ReKernel) => (k as unknown as { occt: OcctLike }).occt

/** An ellipse a by b at height z as a closed spline through sixteen of its
 *  points. */
function station(id: number, a: number, b: number, z: number): SketchFeature {
  const sketch = emptySketch()
  const pts: [number, number][] = []
  for (let i = 0; i < 16; i++) pts.push([a * Math.cos((i / 16) * 2 * Math.PI), b * Math.sin((i / 16) * 2 * Math.PI)])
  addEntity(sketch, { kind: 'spline', pts, closed: true })
  return { id, kind: 'sketch', name: `Sketch ${id}`, plane: { kind: 'world', axis: 'z', offset: z }, frame: { ...XY, origin: [0, 0, z] }, sketch, visible: true }
}

/** A hump lofted smooth through three ellipses: one B-spline face and two
 *  flat ends. */
const hump = (): Feature[] => [station(1, 15, 8, 0), station(2, 13, 8, 30), station(3, 12, 6, 60), { id: 4, kind: 'loft', name: 'Hump', sketches: [1, 2, 3], ruled: false, op: 'new', visible: true }]

describe('the volume a check reads', () => {
  it('is the kernel’s own on a body with no offset face', async () => {
    const kernel = await kernelPromise
    const o = occtOf(kernel)
    const builder = new Builder(kernel)
    await build(builder, hump())
    const solid = builder.body(4)!
    expect(hasOffsetFace(o, solid)).toBe(false)
    expect(checkVolume(o, solid)).toBe(o.getVolume(solid))
    builder.dispose()
  })

  it('is a mesh’s on an offset of a freeform body, within half a per cent of the kernel’s', async () => {
    const kernel = await kernelPromise
    const o = occtOf(kernel)
    const builder = new Builder(kernel)
    await build(builder, hump())
    const solid = builder.body(4)!
    for (const distance of [-1, 1]) {
      const made = o.offset(solid, distance, 1e-3)
      expect(hasOffsetFace(o, made)).toBe(true)
      const exact = o.getVolume(made)
      const read = checkVolume(o, made)
      expect(read).not.toBe(exact)
      expect(Math.abs(read - exact) / exact, `${read} against ${exact}`).toBeLessThan(5e-3)
      expect(offsetFault(o, solid, made, distance)).toBeNull()
      o.release(made)
    }
    builder.dispose()
  })

  it('tells an offset outward by 0.05 mm from the body, where its mesh alone holds less than the body does', async () => {
    const kernel = await kernelPromise
    const o = occtOf(kernel)
    const builder = new Builder(kernel)
    await build(builder, hump())
    const solid = builder.body(4)!
    const made = o.offset(solid, 0.05, 1e-3)
    // Read each its own way the offset would come out the smaller …
    expect(volumeOffMesh(o, made)).toBeLessThan(o.getVolume(made))
    // … and read the same way it is the larger, as it is.
    expect(volumeOffMesh(o, made)).toBeGreaterThan(volumeOffMesh(o, solid))
    expect(offsetFault(o, solid, made, 0.05)).toBeNull()
    o.release(made)
    builder.dispose()
  })
})
