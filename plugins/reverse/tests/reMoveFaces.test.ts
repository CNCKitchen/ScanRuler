// SPDX-License-Identifier: AGPL-3.0-only
// Several faces of a body moved by one offset, in the kernel: a cylinder
// made longer and wider at once — what a cylinder fitted into a bore that
// the scanner could not see the bottom of is made into before it is cut
// out of the scan — and a box grown and shrunk on every side, the edges as
// sharp as they were. The kernel's offset runs a drafted wall on up to a
// raised top and moves a cone; where it would carry a round beside the
// face along, a flat face moves alone, and a face that cannot is refused
// with the faces that would have gone.

import { describe, expect, it } from 'vitest'
import { ReKernel, rectangleLoop, type Shape } from '../core/kernel'
import { DraggedFaces } from '../core/kernelFaces'

const kernelPromise = ReKernel.load()

async function cylinder(r: number, length: number): Promise<{ k: ReKernel; body: Shape }> {
  const k = await kernelPromise
  const disc = k.face({ outer: [{ kind: 'circle', center: [0, 0, 0], normal: [0, 0, 1], radius: r }], holes: [] })
  const body = k.extrude(disc, [0, 0, 1], 0, length)
  k.release(disc)
  return { k, body }
}

async function box(w: number, d: number, h: number): Promise<{ k: ReKernel; body: Shape }> {
  const k = await kernelPromise
  const face = k.face({ outer: rectangleLoop([0, 0, 0], [1, 0, 0], [0, 1, 0], w, d), holes: [] })
  const body = k.extrude(face, [0, 0, 1], 0, h)
  k.release(face)
  return { k, body }
}

describe('moving several faces of a body', () => {
  it('makes a cylinder longer and wider at once, wall and both ends together', async () => {
    const { k, body } = await cylinder(4, 10)
    const all = k.faces(body).map((f) => f.hash)
    expect(all.length).toBe(3)
    const grown = k.offsetFacesTracked(body, all, 0.5)
    expect(k.isClosedSolid(grown.shape)).toBe(true)
    expect(k.volume(grown.shape)).toBeCloseTo(Math.PI * 4.5 ** 2 * 11, 3)
    expect(k.faceCount(grown.shape)).toBe(3)
    const b = k.bounds(grown.shape)
    expect(b.min[2]).toBeCloseTo(-0.5, 6)
    expect(b.max[2]).toBeCloseTo(10.5, 6)
    const shrunk = k.offsetFacesTracked(body, all, -1)
    expect(k.volume(shrunk.shape)).toBeCloseTo(Math.PI * 3 ** 2 * 8, 3)
    expect(k.faceCount(shrunk.shape)).toBe(3)
    k.release(body, grown.shape, shrunk.shape)
  })

  it('takes the faces in any order — the ends first, the wall last', async () => {
    const { k, body } = await cylinder(4, 10)
    const faces = k.faces(body)
    const order = [...faces.filter((f) => f.kind === 'plane'), ...faces.filter((f) => f.kind === 'cylinder')].map((f) => f.hash)
    const grown = k.offsetFacesTracked(body, order, 0.5)
    expect(k.volume(grown.shape)).toBeCloseTo(Math.PI * 4.5 ** 2 * 11, 3)
    expect(k.faceCount(grown.shape)).toBe(3)
    k.release(body, grown.shape)
  })

  it('lengthens a cylinder by one end alone, and grows a box on every side', async () => {
    const { k, body } = await cylinder(4, 10)
    const top = k.faces(body).find((f) => f.kind === 'plane' && f.dir[2] > 0.9)!
    const longer = k.offsetFacesTracked(body, [top.hash], 15)
    expect(k.volume(longer.shape)).toBeCloseTo(Math.PI * 16 * 25, 3)
    k.release(body, longer.shape)

    const cube = await box(40, 20, 10)
    const sides = cube.k.faces(cube.body).map((f) => f.hash)
    const big = cube.k.offsetFacesTracked(cube.body, sides, 1)
    expect(cube.k.volume(big.shape)).toBeCloseTo(42 * 22 * 12, 3)
    expect(cube.k.faceCount(big.shape)).toBe(6)
    const small = cube.k.offsetFacesTracked(cube.body, sides, -2)
    expect(cube.k.volume(small.shape)).toBeCloseTo(36 * 16 * 6, 3)
    expect(cube.k.faceCount(small.shape)).toBe(6)
    cube.k.release(cube.body, big.shape, small.shape)
  })

  it('bores out two holes of a plate together, and refuses a round face that is not a whole cylinder', async () => {
    const { k, body: plate } = await box(40, 20, 10)
    let body = plate
    for (const x of [10, 30]) {
      const disc = k.face({ outer: [{ kind: 'circle', center: [x, 10, 0], normal: [0, 0, 1], radius: 3 }], holes: [] })
      const pin = k.extrude(disc, [0, 0, 1], -1, 11)
      const cut = k.cut(body, pin)
      k.release(disc, pin, body)
      body = cut
    }
    const holed = 40 * 20 * 10 - 2 * Math.PI * 9 * 10
    expect(k.volume(body)).toBeCloseTo(holed, 3)
    const bores = k.faces(body).filter((f) => f.kind === 'cylinder').map((f) => f.hash)
    expect(bores.length).toBe(2)
    const bored = k.offsetFacesTracked(body, bores, 0.5)
    expect(k.volume(bored.shape)).toBeCloseTo(holed - 2 * Math.PI * (3.5 ** 2 - 9) * 10, 3)
    k.release(bored.shape)

    // A bore asked to shrink past nothing is refused: the kernel would turn
    // it inside out.
    expect(() => k.offsetFacesTracked(body, [bores[0]], -3.5)).toThrow(/radius would not be positive/)
    k.release(body)
  })

  it('moves a top beside a round alone, the round left where it was; moves the round with what it is tangent to; refuses the round alone', async () => {
    const { k, body } = await box(40, 20, 10)
    const edge = k.edges(body, 1).find((e) => e.kind === 'line' && Math.abs(e.dir[0]) > 0.9 && e.mid[2] > 9 && e.mid[1] < 1)!
    const rounded = k.filletTracked(body, [edge.hash], 2)
    const faces = k.faces(rounded.shape)
    const quarter = faces.find((f) => f.kind === 'cylinder')!
    const top = faces.find((f) => f.kind === 'plane' && f.dir[2] > 0.9)!
    const front = faces.find((f) => f.kind === 'plane' && f.dir[1] < -0.9)!
    const corner = (r: number) => (1 - Math.PI / 4) * r * r * 40
    // The kernel would take the round and the front wall up with the top:
    // the top is raised alone instead, over its own 18 mm, a step left
    // between it and the round.
    const raised = k.offsetFacesTracked(rounded.shape, [top.hash], 2)
    expect(k.volume(raised.shape)).toBeCloseTo(40 * 20 * 10 - corner(2) + 40 * 18 * 2, 3)
    expect(k.faceCount(raised.shape)).toBe(8)
    // The round with the faces either side of it: all three move, the
    // round 2.5 in radius now.
    const all = k.offsetFacesTracked(rounded.shape, [top.hash, quarter.hash, front.hash], 0.5)
    expect(k.volume(all.shape)).toBeCloseTo(40 * 20.5 * 10.5 - corner(2.5), 3)
    expect(k.faceCount(all.shape)).toBe(7)
    // The round alone, or with the top only, takes a face not picked along.
    for (const picked of [[quarter.hash], [top.hash, quarter.hash]]) {
      let refused: unknown = null
      try {
        k.offsetFacesTracked(rounded.shape, picked, 0.5)
      } catch (e) {
        refused = e
      }
      expect(refused).toBeInstanceOf(DraggedFaces)
      expect((refused as DraggedFaces).hashes).toContain(front.hash)
      for (const h of picked) expect((refused as DraggedFaces).hashes).not.toContain(h)
    }
    k.release(body, rounded.shape, raised.shape, all.shape)
  })

  it('runs a drafted wall on up to a raised top, and moves a chamfer’s cone', async () => {
    const { k, body } = await box(40, 20, 10)
    const wall = k.faces(body).find((f) => f.kind === 'plane' && f.dir[0] > 0.9)!
    const lean = (5 * Math.PI) / 180
    const drafted = k.draftFaces(body, [wall.hash], [0, 0, 0], [0, 0, 1], lean)
    const top = k.faces(drafted).find((f) => f.kind === 'plane' && f.dir[2] > 0.9)!
    const raised = k.offsetFacesTracked(drafted, [top.hash], 5)
    // A wall leaning in by 5° over 15 mm, one face from bottom to top.
    expect(k.volume(raised.shape)).toBeCloseTo(40 * 20 * 15 - 20 * 0.5 * 15 * 15 * Math.tan(lean), 3)
    expect(k.faceCount(raised.shape)).toBe(6)
    k.release(body, drafted, raised.shape)

    // A cylinder r 5 with its top rim chamfered 1 mm: the chamfer, a cone,
    // moved 0.2 out along its normal leaves a corner of legs 1 − 0.2·√2.
    const { body: round } = await cylinder(5, 10)
    const rim = k.edges(round, 1).find((e) => e.kind === 'circle' && e.mid[2] > 9)!
    const chamfered = k.chamferTracked(round, [rim.hash], 1)
    const cone = k.faces(chamfered.shape).find((f) => f.kind === 'cone')!
    const cut = (a: number) => 0.5 * a * a * 2 * Math.PI * (5 - a / 3)
    expect(k.volume(chamfered.shape)).toBeCloseTo(Math.PI * 25 * 10 - cut(1), 3)
    const out = k.offsetFacesTracked(chamfered.shape, [cone.hash], 0.2)
    expect(k.volume(out.shape)).toBeCloseTo(Math.PI * 25 * 10 - cut(1 - 0.2 * Math.SQRT2), 3)
    expect(k.faceCount(out.shape)).toBe(4)
    k.release(round, chamfered.shape, out.shape)
  })

  it('refuses a move that leaves nothing, in the kernel’s words', async () => {
    const { k, body } = await box(40, 20, 10)
    const top = k.faces(body).find((f) => f.kind === 'plane' && f.dir[2] > 0.9)!
    expect(() => k.offsetFacesTracked(body, [top.hash], -12)).toThrow(/nothing is left/)
    k.release(body)
  })

  it('keeps a tilted cylinder three faces through move after move — no ring left on an end, no seam round the wall', async () => {
    // A fitted cylinder's axis is never a coordinate axis. Its wall pushed
    // out twice used to leave a sliver of the old wall and a circle on the
    // end; an end pushed out, a seam round the wall where the end had been.
    const k = await kernelPromise
    const n: [number, number, number] = [0.3007679386167831, 0.20051195907785532, 0.9323806097120273]
    const disc = k.face({ outer: [{ kind: 'circle', center: [1, 2, 3], normal: n, radius: 5.7 }], holes: [] })
    let body = k.extrude(disc, n, -2, 9)
    k.release(disc)
    let r = 5.7
    let length = 11
    const along = (f: { dir: readonly number[] }) => f.dir[0] * n[0] + f.dir[1] * n[1] + f.dir[2] * n[2]
    const moves: ['wall' | 'top' | 'bottom', number][] = [['wall', 1.3], ['wall', 0.7], ['top', 0.6], ['bottom', 0.9], ['wall', -0.4], ['bottom', -0.3]]
    for (const [which, offset] of moves) {
      const faces = k.faces(body)
      const face = which === 'wall' ? faces.find((f) => f.kind === 'cylinder')! : faces.find((f) => f.kind === 'plane' && (which === 'top' ? along(f) > 0 : along(f) < 0))!
      const moved = k.offsetFacesTracked(body, [face.hash], offset)
      k.release(body)
      body = moved.shape
      if (which === 'wall') r += offset
      else length += offset
      expect(k.faceCount(body), `${which} ${offset}`).toBe(3)
      expect(k.volume(body)).toBeCloseTo(Math.PI * r * r * length, 4)
    }
    k.release(body)
  })
})
