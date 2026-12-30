// SPDX-License-Identifier: AGPL-3.0-only
// A surface's region grown from a seed over one smooth surface of the scan
// (core/seedRegion.ts): a lens over a housing took the housing's walls
// facing the same way when read by a box and a facing angle, and the fit
// then ran away. Grown from a point on the lens, it stops at the crease
// where the lens meets the housing, and never jumps to a sheet lying a
// millimetre or two behind it — the inside of a thin shell, or the part
// under a clear cover.
import { describe, expect, it } from 'vitest'
import { growRegion } from '../core/seedRegion'
import { DEFAULT_SURFACE_FIT, fitSurfaceReported } from '../core/surfaceFit'

/** A deterministic normal noise source, so a failing case fails the same way. */
function noise(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    const u = s / 4294967296
    s = (s * 1664525 + 1013904223) >>> 0
    const v = s / 4294967296
    return Math.sqrt(-2 * Math.log(u + 1e-12)) * Math.cos(2 * Math.PI * v)
  }
}

type Cloud = { positions: Float32Array; normals: Float32Array; tag: string[] }

/** A box 120 × 120 × 40 with a spherical dome of radius R on its top,
 *  meeting the top at a crease; points every `step` mm with outward
 *  normals, each tagged with the surface it lies on. With `inner`, the
 *  dome's thin shell: its inside skin `inner` mm under it, facing in;
 *  with `behind`, a second dome `behind` mm under it facing out — a part
 *  under a clear cover. */
function domeOnBox(step: number, opts: { inner?: number; behind?: number } = {}): Cloud {
  const p: number[] = []
  const n: number[] = []
  const tag: string[] = []
  const add = (x: number, y: number, z: number, nx: number, ny: number, nz: number, t: string) => {
    p.push(x, y, z)
    n.push(nx, ny, nz)
    tag.push(t)
  }
  const R = 60
  const a = 40 // the dome's footprint radius on the top
  const zc = -Math.sqrt(R * R - a * a) // the sphere's centre below the top
  for (let x = -60; x <= 60; x += step) {
    for (let y = -60; y <= 60; y += step) {
      const r = Math.hypot(x, y)
      if (r < a) {
        const z = zc + Math.sqrt(R * R - r * r)
        add(x, y, z, x / R, y / R, (z - zc) / R, 'dome')
        if (opts.inner) {
          const Ri = R - opts.inner
          if (r < Ri) {
            const zi = zc + Math.sqrt(Ri * Ri - r * r)
            if (zi > 0) add(x, y, zi, -x / Ri, -y / Ri, -(zi - zc) / Ri, 'inner')
          }
        }
        if (opts.behind) {
          const Rb = R - opts.behind
          if (r < Rb) {
            const zb = zc + Math.sqrt(Rb * Rb - r * r)
            if (zb > 0) add(x, y, zb, x / Rb, y / Rb, (zb - zc) / Rb, 'behind')
          }
        }
      } else add(x, y, 0, 0, 0, 1, 'top')
    }
  }
  // The four walls, 40 deep.
  for (let s = -60; s <= 60; s += step) {
    for (let z = -40; z < 0; z += step) {
      add(s, -60, z, 0, -1, 0, 'wall')
      add(s, 60, z, 0, 1, 0, 'wall')
      add(-60, s, z, -1, 0, 0, 'wall')
      add(60, s, z, 1, 0, 0, 'wall')
    }
  }
  return { positions: Float32Array.from(p), normals: Float32Array.from(n), tag }
}

const tags = (c: Cloud, found: ArrayLike<number>) => {
  const out: Record<string, number> = {}
  for (const i of Array.from(found)) out[c.tag[i]] = (out[c.tag[i]] ?? 0) + 1
  return out
}
const count = (c: Cloud, t: string) => c.tag.filter((x) => x === t).length

describe('a region grown from a seed', () => {
  it('takes the dome it is seeded on and stops at the crease', () => {
    const c = domeOnBox(1)
    const { vertices, spacing } = growRegion(c.positions, c.normals, [0, 0, 15.28], {})
    const got = tags(c, vertices)
    expect(Object.keys(got)).toEqual(['dome'])
    expect(got.dome).toBeGreaterThan(0.97 * count(c, 'dome'))
    expect(spacing).toBeGreaterThan(0.9)
    expect(spacing).toBeLessThan(1.1)
  })

  it('takes the top round the dome, not the dome or the walls, seeded on the top', () => {
    const c = domeOnBox(1)
    const found = Array.from(growRegion(c.positions, c.normals, [50, 50, 0], {}).vertices)
    const got = tags(c, found)
    expect(got.wall).toBeUndefined()
    // Points within a normal's reach of an edge are taken but not walked
    // on from, so a thin band along the walls and the crease is left.
    expect(got.top).toBeGreaterThan(0.85 * count(c, 'top'))
    // The dome's points it takes lie on the crease itself, where the dome
    // meets the top, none further up.
    for (const i of found) if (c.tag[i] === 'dome') expect(40 - Math.hypot(c.positions[i * 3], c.positions[i * 3 + 1])).toBeLessThan(0.5)
  })

  it('never crosses to a skin a millimetre or two under it', () => {
    for (const opts of [{ inner: 1.5 }, { behind: 1.5 }, { behind: 2.5 }]) {
      const c = domeOnBox(1, opts)
      const got = tags(c, growRegion(c.positions, c.normals, [0, 0, 15.28], {}).vertices)
      expect(Object.keys(got)).toEqual(['dome'])
    }
  })

  it('grows past a gentle bend but not a sharp one, as maxDeg says', () => {
    const c = domeOnBox(1)
    // The dome meets the top at about 42°: a step of 60° walks over it.
    const got = tags(c, growRegion(c.positions, c.normals, [0, 0, 15.28], { maxDeg: 60 }).vertices)
    expect(got.top).toBeGreaterThan(0)
  })

  it('crosses a gap in the scan up to maxGap, and no further', () => {
    const c = domeOnBox(1)
    // A slot 4 mm wide cut through the dome along y = 0.
    const keep = c.tag.map((t, i) => !(t === 'dome' && Math.abs(c.positions[i * 3 + 1]) < 2))
    const idx = keep.flatMap((k, i) => (k ? [i] : []))
    const cut: Cloud = {
      positions: Float32Array.from(idx.flatMap((i) => [c.positions[i * 3], c.positions[i * 3 + 1], c.positions[i * 3 + 2]])),
      normals: Float32Array.from(idx.flatMap((i) => [c.normals[i * 3], c.normals[i * 3 + 1], c.normals[i * 3 + 2]])),
      tag: idx.map((i) => c.tag[i]),
    }
    const side = (found: ArrayLike<number>) => new Set(Array.from(found).filter((i) => cut.tag[i] === 'dome').map((i) => Math.sign(cut.positions[i * 3 + 1])))
    expect(side(growRegion(cut.positions, cut.normals, [0, 20, 11.85], {}).vertices)).toEqual(new Set([1]))
    expect(side(growRegion(cut.positions, cut.normals, [0, 20, 11.85], { maxGap: 6 }).vertices)).toEqual(new Set([1, -1]))
  })

  it('takes the outer skin of a noisy merged-scan shell, not its inside or the part under it', () => {
    // A dome shell scanned in several passes: points 0.4 mm apart, each
    // pass a little off the others (0.03 mm), every point's own normal
    // scattered by about 8°; its inside 1.5 mm under it, facing in; and a
    // part under it — a plate 8 mm below the dome's top, facing up, the
    // way the outer skin does there.
    const rnd = noise(7)
    const p: number[] = []
    const nn: number[] = []
    const tag: string[] = []
    const R = 30, a = 20, zc = -Math.sqrt(R * R - a * a), step = 0.4
    const jitter = (v: number[]) => {
      const m = [v[0] + 0.14 * rnd(), v[1] + 0.14 * rnd(), v[2] + 0.14 * rnd()]
      const l = Math.hypot(m[0], m[1], m[2])
      return [m[0] / l, m[1] / l, m[2] / l]
    }
    const add = (x: number, y: number, z: number, n: number[], t: string) => {
      p.push(x + 0.03 * rnd(), y + 0.03 * rnd(), z + 0.03 * rnd())
      nn.push(...jitter(n))
      tag.push(t)
    }
    for (let x = -30; x <= 30; x += step) {
      for (let y = -30; y <= 30; y += step) {
        const r = Math.hypot(x, y)
        if (r < a) {
          const z = zc + Math.sqrt(R * R - r * r)
          add(x, y, z, [x / R, y / R, (z - zc) / R], 'outer')
          const Ri = R - 1.5
          if (r < Ri) {
            const zi = zc + Math.sqrt(Ri * Ri - r * r)
            if (zi > 0) add(x, y, zi, [-x / Ri, -y / Ri, -(zi - zc) / Ri], 'inner')
          }
          if (r < 10) add(x, y, 10 + zc + R - 8 - 10, [0, 0, 1], 'under')
        } else add(x, y, 0, [0, 0, 1], 'flange')
      }
    }
    const c: Cloud = { positions: Float32Array.from(p), normals: Float32Array.from(nn), tag }
    const found = growRegion(c.positions, c.normals, [0, 0, zc + R], {}).vertices
    const got = tags(c, found)
    expect(got.inner).toBeUndefined()
    expect(got.under).toBeUndefined()
    // The outer skin away from the crease is taken.
    let outer = 0, taken = 0
    const inRegion = new Set(Array.from(found))
    for (let i = 0; i < tag.length; i++) {
      if (tag[i] !== 'outer' || Math.hypot(p[i * 3], p[i * 3 + 1]) > a - 1.5) continue
      outer++
      if (inRegion.has(i)) taken++
    }
    expect(taken / outer).toBeGreaterThan(0.9)
    // A surface through it is the skin's: within the scan's own scatter.
    const xyz = Float64Array.from(Array.from(found).flatMap((i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]))
    expect(fitSurfaceReported(xyz, { ...DEFAULT_SURFACE_FIT, net: { u: 10, v: 10 } }).fit.rms).toBeLessThan(0.1)
  })

  it('refuses a seed nowhere near the scan, saying how far it is', () => {
    const c = domeOnBox(2)
    expect(() => growRegion(c.positions, c.normals, [0, 0, 200], {})).toThrow(/seed.*mm from the scan/)
  })
})
