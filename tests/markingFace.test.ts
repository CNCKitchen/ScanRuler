// SPDX-License-Identifier: AGPL-3.0-only
// The Face and Smart gestures and a row of triangles more or less, on a cube.
import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SurfaceMarking, type MarkingContext, type PaintBrush } from '../src/viewer/marking'
import { RegionColors } from '../src/viewer/regionColors'

/** A unit cube, twelve triangles wound outward, two a side: z = 0, z = 1,
 *  y = 0, y = 1, x = 0, x = 1. */
function cube(): THREE.BufferGeometry {
  const positions: number[] = []
  for (let i = 0; i < 8; i++) positions.push(i & 1, (i >> 1) & 1, (i >> 2) & 1)
  const quads = [
    [0, 2, 3, 1],
    [4, 5, 7, 6],
    [0, 1, 5, 4],
    [2, 6, 7, 3],
    [0, 4, 6, 2],
    [1, 3, 7, 5],
  ]
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(positions), 3))
  geometry.setIndex(quads.flatMap(([a, b, c, d]) => [a, b, c, a, c, d]))
  return geometry
}

/** A marking over the cube, with the triangle a click lands on said outright
 *  — which surface a ray meets is not on trial. */
function rig(brush: Partial<PaintBrush> = {}, navigates = false) {
  const listeners: Record<string, (e: PointerEvent) => void> = {}
  const element = () => ({ setAttribute: vi.fn(), append: vi.fn(), remove: vi.fn(), style: { display: '', setProperty: vi.fn() } })
  vi.stubGlobal('document', {
    createElementNS: vi.fn(element),
    addEventListener: (type: string, fn: (e: PointerEvent) => void) => {
      listeners[type] = fn
    },
    removeEventListener: vi.fn(),
  })
  const geometry = cube()
  const paint = new Uint8Array(8)
  const regions = new RegionColors([200, 200, 200])
  regions.attach(new Uint8Array(24), paint, new Uint8Array(8))
  const attr = { needsUpdate: false, array: paint }
  let under: number | null = null
  const ctx = {
    container: { appendChild: vi.fn(), clientWidth: 100, clientHeight: 100, getBoundingClientRect: () => ({ left: 0, top: 0 }) },
    camera: () => ({ top: 50, bottom: -50, zoom: 1 }),
    worldPerPixel: () => 1,
    partGroup: new THREE.Group(),
    raycaster: { intersectObject: () => (under === null ? [] : [{ faceIndex: under, point: new THREE.Vector3() }]) },
    regions,
    setPickRay: vi.fn(),
    mesh: () => ({ visible: true, geometry, material: {} }),
    paintAttr: () => attr,
    graphVertex: (v: number) => v,
    setPaintColor: vi.fn(),
    invalidate: vi.fn(),
    wake: vi.fn(),
    claimDrag: vi.fn(),
    navigates: () => navigates,
    requestHover: vi.fn(),
    onPaintChange: vi.fn(),
  } as unknown as MarkingContext
  const marking = new SurfaceMarking(ctx)
  marking.setPaintBrush({ color: '#fff', diameter: 1, erase: false, gesture: 'face', faceAngle: 30, ...brush })
  const event = (more: Partial<PointerEvent> = {}) => ({ button: 0, buttons: 1, clientX: 5, clientY: 5, pointerType: 'mouse', altKey: false, ...more }) as PointerEvent
  return {
    marking,
    regions,
    onPaintChange: ctx.onPaintChange as ReturnType<typeof vi.fn>,
    /** A click on triangle `t` of the cube, or off it with null. */
    click: (t: number | null, more?: Partial<PointerEvent>) => {
      under = t
      const taken = marking.handlePointerDown(event(more))
      listeners.pointerup(event({ buttons: 0, ...more }))
      return taken
    },
    /** A press on triangle `t` that goes `by` pixels and comes back. */
    dragRight: (t: number, by: number) => {
      under = t
      const taken = marking.handlePointerDown(event({ button: 2, buttons: 2 }))
      listeners.pointermove(event({ button: -1, buttons: 2, clientX: 5 + by }))
      listeners.pointerup(event({ button: 2, buttons: 0 }))
      return taken
    },
    marked: () => Array.from(regions.paintedVertices()),
  }
}

afterEach(() => vi.unstubAllGlobals())

describe('the Smart gesture', () => {
  it('marks the plane under a click, adds the next, and rubs one out with the right button', () => {
    const r = rig({ gesture: 'smart' })
    expect(r.click(0)).toBe(true)
    expect(r.marked()).toEqual([0, 1, 2, 3])
    // With the modifier held as well, which the other clicks leave alone.
    expect(r.click(2, { ctrlKey: true, metaKey: true })).toBe(true)
    expect(r.marked()).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    r.click(2, { button: 2, buttons: 2 })
    expect(r.marked()).toEqual([0, 1, 2, 3])
    expect(r.onPaintChange).toHaveBeenCalledTimes(3)
  })

  it('marks nothing off the part, and leaves Shift to the camera', () => {
    const r = rig({ gesture: 'smart' })
    r.click(null)
    expect(r.click(0, { shiftKey: true })).toBe(false)
    expect(r.marked()).toEqual([])
  })
})

describe('the Face gesture', () => {
  it('marks the side of the cube under a click, and reports it once', () => {
    const r = rig()
    expect(r.click(0)).toBe(true)
    // The four corners of z = 0.
    expect(r.marked()).toEqual([0, 1, 2, 3])
    expect(r.onPaintChange).toHaveBeenCalledTimes(1)
    expect(r.onPaintChange).toHaveBeenCalledWith(4)
  })

  it('takes the face from a triangle that is marked already', () => {
    const r = rig()
    // One triangle of the side, as a dab of the brush leaves it.
    for (const v of [0, 1, 2]) r.regions.markVertex(v, false)
    r.click(0)
    expect(r.marked()).toEqual([0, 1, 2, 3])
  })

  it('adds a second side to the first', () => {
    const r = rig()
    r.click(0)
    r.click(4)
    // z = 0 and y = 0 share an edge: six corners between them.
    expect(r.marked()).toEqual([0, 1, 2, 3, 4, 5])
  })

  it('takes the whole cube at an angle past its edges', () => {
    const r = rig({ faceAngle: 95 })
    r.click(0)
    expect(r.marked()).toHaveLength(8)
  })

  it('rubs a side out with the right button', () => {
    const r = rig({ faceAngle: 95 })
    r.click(0)
    r.marking.setPaintBrush({ color: '#fff', diameter: 1, erase: false, gesture: 'face', faceAngle: 30 })
    r.click(6, { button: 2 })
    // y = 1 is gone: what is left is the side across from it.
    expect(r.marked()).toEqual([0, 1, 4, 5])
  })

  it('shares the right button with the camera: a click rubs out, a drag does not', () => {
    const r = rig({}, true)
    r.click(0)
    expect(r.dragRight(0, 40)).toBe(false)
    expect(r.marked()).toEqual([0, 1, 2, 3])
    // Within a click's wobble; the press is still the camera's as well.
    expect(r.dragRight(0, 3)).toBe(false)
    expect(r.marked()).toEqual([])
    expect(r.onPaintChange).toHaveBeenCalledTimes(2)
  })

  it('marks nothing off the part', () => {
    const r = rig()
    expect(r.click(null)).toBe(true)
    expect(r.marked()).toEqual([])
  })
})

describe('a row of triangles more or less', () => {
  it('grows the marking from a side to every triangle at its corners', () => {
    const r = rig()
    r.click(0)
    r.onPaintChange.mockClear()
    r.marking.growPaint(1)
    // The four sides round it, each of which has two of its corners — and
    // with them every corner of this cube, which is drawn without a copy at
    // its edges (regionColors.test has the edges that are).
    expect(r.marked()).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    expect(r.onPaintChange).toHaveBeenCalledWith(8)
  })

  it('takes a marked side back to nothing', () => {
    const r = rig()
    r.click(0)
    r.marking.growPaint(-1)
    // Every corner of the side is on its border.
    expect(r.marked()).toEqual([])
  })

  it('says nothing when there is nothing to move', () => {
    const r = rig()
    r.marking.growPaint(1)
    r.marking.growPaint(-1)
    expect(r.onPaintChange).not.toHaveBeenCalled()
  })
})
