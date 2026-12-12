// SPDX-License-Identifier: AGPL-3.0-only
// A face grown from one triangle: up to the edges the surface turns at.
import { describe, expect, it } from 'vitest'
import { growFace } from '../src/core/geometry/faceGrow'
import { triangleAdjacency } from '../src/core/geometry/triangleAdjacency'

const cos = (deg: number) => Math.cos((deg * Math.PI) / 180)

/** A unit cube, eight corners and twelve triangles wound outward: two
 *  triangles a side, in the order z = 0, z = 1, y = 0, y = 1, x = 0, x = 1. */
function cube(): { positions: number[]; indices: number[] } {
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
  return { positions, indices: quads.flatMap(([a, b, c, d]) => [a, b, c, a, c, d]) }
}

/** A strip of `n` quads along x, each tilted `stepDeg` further about x's
 *  cross direction than the last — the wall of a bore, unrolled. Two
 *  triangles a quad, in order along the strip. */
function arc(n: number, stepDeg: number): { positions: number[]; indices: number[] } {
  const positions: number[] = []
  for (let i = 0; i <= n; i++) {
    const a = (i * stepDeg * Math.PI) / 180
    positions.push(Math.sin(a), 0, Math.cos(a), Math.sin(a), 1, Math.cos(a))
  }
  const indices: number[] = []
  for (let i = 0; i < n; i++) {
    const a = 2 * i, b = a + 1, c = a + 2, d = a + 3
    indices.push(a, c, b, b, c, d)
  }
  return { positions, indices }
}

/** A strip of quads along x, each tipped about y by its angle, in degrees:
 *  a flat with its roughness in it. Two triangles a quad, in order. */
function strip(angles: number[]): { positions: number[]; indices: number[] } {
  const positions = [0, 0, 0, 0, 1, 0]
  let x = 0
  let z = 0
  for (const deg of angles) {
    const a = (deg * Math.PI) / 180
    x += Math.cos(a)
    z -= Math.sin(a)
    positions.push(x, 0, z, x, 1, z)
  }
  const indices: number[] = []
  for (let i = 0; i < angles.length; i++) {
    const a = 2 * i, b = a + 1, c = a + 2, d = a + 3
    indices.push(a, c, b, b, c, d)
  }
  return { positions, indices }
}

const grown = (m: { positions: number[]; indices: number[] }, seed: number, deg: number, options: { follow?: boolean; skip?: (t: number) => boolean } = {}) =>
  Array.from(growFace(m.positions, m.indices, triangleAdjacency(m.positions, m.indices).across, seed, cos(deg), options)).sort((a, b) => a - b)

describe('growFace', () => {
  for (const follow of [false, true]) {
    const how = follow ? 'following' : 'against the spot'
    it(`takes one side of a cube, and stops at its edges (${how})`, () => {
      const c = cube()
      expect(grown(c, 0, 30, { follow })).toEqual([0, 1])
      expect(grown(c, 7, 30, { follow })).toEqual([6, 7])
    })

    it(`reads two triangles wound against each other as one surface (${how})`, () => {
      const c = cube()
      // The second triangle of the first side, turned over.
      const [a, b, d] = c.indices.slice(3, 6)
      c.indices.splice(3, 3, a, d, b)
      expect(grown(c, 0, 30, { follow })).toEqual([0, 1])
      // And the turned one is still stopped at the cube's edges.
      expect(grown(c, 1, 30, { follow })).toEqual([0, 1])
    })

    it(`carries a face across a triangle with no area (${how})`, () => {
      // Two triangles of one plane, a sliver of no area between them: 1 lies
      // on the edge 0–2.
      const positions = [0, 0, 0, 1, 0, 0, 2, 0, 0, 1, 1, 0, 1, -1, 0]
      const indices = [0, 2, 3, 0, 1, 2, 0, 4, 1, 1, 4, 2]
      expect(grown({ positions, indices }, 0, 10, { follow })).toEqual([0, 1, 2, 3])
      // Bent down across the sliver by a right angle, the far side is another
      // face: the sliver goes with the side it was reached from.
      const bent = [0, 0, 0, 1, 0, 0, 2, 0, 0, 1, 1, 0, 1, 0, -1]
      expect(grown({ positions: bent, indices }, 0, 10, { follow })).toEqual([0, 1])
    })

    it(`does not pass through what is left out (${how})`, () => {
      const wall = arc(4, 1)
      const skip = (t: number) => t === 2 || t === 3
      // The second quad left out: the first cannot reach the rest.
      expect(grown(wall, 0, 30, { follow, skip })).toEqual([0, 1])
      expect(grown(wall, 2, 30, { follow, skip })).toEqual([])
    })
  }

  it('takes the whole cube once the angle passes a right angle, following', () => {
    expect(grown(cube(), 0, 91, { follow: true })).toHaveLength(12)
  })

  it('takes all of a cube but the far side at such an angle against the spot', () => {
    // The side across faces the other way: 180° from the spot.
    expect(grown(cube(), 0, 91)).toEqual([0, 1, 4, 5, 6, 7, 8, 9, 10, 11])
  })

  it('following, measures from one triangle to the next', () => {
    // Eight quads turning 10° each: 80° from end to end, one face at 15°.
    const wall = arc(8, 10)
    expect(grown(wall, 0, 15, { follow: true })).toHaveLength(16)
    // And none of it past the first quad at 5°.
    expect(grown(wall, 0, 5, { follow: true })).toEqual([0, 1])
  })

  it('against the spot, ends where the surface has turned away by the angle', () => {
    // The same wall: the quads within 25° of the first are it and the two
    // after — 0°, 10° and 20° round.
    const wall = arc(8, 10)
    expect(grown(wall, 0, 25)).toEqual([0, 1, 2, 3, 4, 5])
    // Clicked in the middle it runs as far both ways.
    expect(grown(wall, 8, 25)).toEqual([4, 5, 6, 7, 8, 9, 10, 11, 12, 13])
  })

  it('takes the spot to face the way the surface round it does, not the one triangle', () => {
    // A rough flat: the quad clicked tipped 6° one way, one further along
    // 6° the other. That one is 12° from the triangle clicked — but 10°
    // from the spot, which the flat quad beside the click is part of.
    const rough = strip([6, 0, 0, -6, 0])
    expect(grown(rough, 0, 11)).toHaveLength(10)
    expect(grown(rough, 0, 9)).toEqual([0, 1, 2, 3, 4, 5])
  })

  it('puts the triangle clicked first', () => {
    const c = cube()
    const face = growFace(c.positions, c.indices, triangleAdjacency(c.positions, c.indices).across, 5, cos(30))
    expect(face[0]).toBe(5)
  })

  it('has nothing for a triangle the mesh does not hold', () => {
    expect(grown(cube(), 12, 30)).toEqual([])
    expect(grown(cube(), -1, 30)).toEqual([])
  })
})
