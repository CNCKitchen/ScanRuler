// SPDX-License-Identifier: AGPL-3.0-only
// A paraboloid through the commands, as an agent drives it: element.fit on a
// paraboloid scan, its answer with the focus, the focus made a point, fit_marked on
// the same paraboloid, and the STEP export that leaves it out. In the in-process
// worker (commandKit.ts).
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildElementsStep } from '../src/app/exports'
import { run, startHeadless, stlBytes, type Headless } from './commandKit'

type Vec3 = [number, number, number]
interface El { id: number; name: string; kind: string; fit: { center: Vec3; axis: Vec3; focalLength: number; diameter: number; depth: number; focus: Vec3; vertexRadius: number; sigma: number } }

let headless: Headless
beforeAll(async () => {
  headless = await startHeadless()
})
afterAll(() => headless.stop())

/** A paraboloid z = ρ²/4f as a polar grid of triangles, 40 mm out. */
function paraboloidMesh(f: number, radius: number, rings = 40, segments = 120): Float32Array {
  const at = (rho: number, th: number): Vec3 => [rho * Math.cos(th), rho * Math.sin(th), (rho * rho) / (4 * f)]
  const tris: number[] = []
  for (let i = 0; i < rings; i++) {
    for (let k = 0; k < segments; k++) {
      const r0 = (radius * i) / rings, r1 = (radius * (i + 1)) / rings
      const t0 = (2 * Math.PI * k) / segments, t1 = (2 * Math.PI * (k + 1)) / segments
      const a = at(r0, t0), b = at(r0, t1), c = at(r1, t1), d = at(r1, t0)
      tris.push(...a, ...b, ...c, ...a, ...c, ...d)
    }
  }
  return Float32Array.from(tris)
}

describe('element.fit on a paraboloid', () => {
  it('fits a paraboloid, answers its focus, and makes the focus a point', async () => {
    await run('scan.open', { bytes: stlBytes(paraboloidMesh(25, 40)), name: 'paraboloid.stl', discard: true })
    const out = await run<{ element: El }>('element.fit', { kind: 'paraboloid', at: { point: [14, 8, 3] } })
    const fit = out.element.fit
    expect(out.element.kind).toBe('paraboloid')
    expect(out.element.name).toBe('Paraboloid 1')
    expect(fit.focalLength).toBeCloseTo(25, 1)
    expect(Math.hypot(...fit.center)).toBeLessThan(0.05)
    expect(fit.axis[2]).toBeGreaterThan(0.9999)
    expect(fit.focus[2]).toBeCloseTo(25, 1)
    // R = 2f, at the vertex.
    expect(fit.vertexRadius).toBeCloseTo(2 * fit.focalLength, 9)
    expect(fit.vertexRadius).toBeCloseTo(50, 1)
    expect(fit.diameter).toBeGreaterThan(75)
    expect(fit.sigma).toBeLessThan(0.01)

    const focus = (await run<{ element: El }>('element.construct', { kind: 'point', method: 'point-focus', refs: [out.element.id] })).element
    expect(focus.fit.center[2]).toBeCloseTo(25, 1)
    // Its vertex stands for it where a point is asked for, its axis as an axis.
    const axis = (await run<{ element: El }>('element.construct', { kind: 'line', method: 'line-axis', refs: [out.element.id] })).element
    expect((axis.fit as unknown as { dir: Vec3 }).dir[2]).toBeGreaterThan(0.9999)

    // The same paraboloid painted: every vertex marked.
    const vertices = Array.from({ length: 200 }, (_, i) => i * 9)
    const marked = await run<{ element: El }>('element.fit_marked', { kind: 'paraboloid', vertices })
    expect(marked.element.fit.focalLength).toBeCloseTo(25, 0)

    // STEP has no paraboloid: the file holds its focus and axis, not the paraboloid itself.
    const step = new TextDecoder().decode((await buildElementsStep())!.bytes)
    expect(step).not.toMatch(/Paraboloid/)
    expect(step).toContain(`'${focus.name}'`)
  })
})
