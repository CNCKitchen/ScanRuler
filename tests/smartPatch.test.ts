// SPDX-License-Identifier: AGPL-3.0-only
// The surface patch round a triangle: a turned part whose every band is known
// — flat, cone, torus, cylinder — exactly found from any triangle of it, on
// a fine mesh and a coarse one; a round running into two walls ends where they
// begin; the same with a scan's noise on it, near enough; a triangle skipped is
// not passed through; and a surface that is none of the five is freeform.
import { describe, expect, it } from 'vitest'
import { smartMesh, smartPatch, type SmartKind, type SmartMesh } from '../src/core/geometry/smartPatch'
import { SmartPatches } from '../src/core/geometry/smartPatches'

type V = [number, number, number]

/** Triangles as a welded mesh, each with the band it is of. */
function welded(tris: { band: string; at: [V, V, V] }[]) {
  const ids = new Map<string, number>()
  const positions: number[] = []
  const indices: number[] = []
  for (const { at } of tris) {
    for (const p of at) {
      const f = p.map(Math.fround)
      const key = f.map((x) => Math.round(x * 1e4)).join()
      let i = ids.get(key)
      if (i === undefined) {
        ids.set(key, (i = positions.length / 3))
        positions.push(...f)
      }
      indices.push(i)
    }
  }
  return { positions: Float32Array.from(positions), indices: Uint32Array.from(indices), bands: tris.map((t) => t.band) }
}

/** A plate with a cone up from it, and on the cone's flat a boss rounded into
 *  it, turned about z in n steps, the round in `tube`. */
function boss(n: number, tube: number) {
  const profile: { r: number; z: number; band: string }[] = [
    { r: 15, z: -3, band: 'rim' },
    { r: 15, z: 0, band: 'cone' },
    { r: 11, z: 3, band: 'flat' },
  ]
  for (let k = 0; k <= tube; k++) {
    const a = (k / tube) * (Math.PI / 2)
    profile.push({ r: 8 - 2 * Math.sin(a), z: 5 - 2 * Math.cos(a), band: k < tube ? 'round' : 'wall' })
  }
  profile.push({ r: 6, z: 9, band: '' })
  const p = (q: { r: number; z: number }, i: number): V => {
    const a = (2 * Math.PI * (i % n)) / n
    return [q.r * Math.cos(a), q.r * Math.sin(a), q.z]
  }
  const tris: { band: string; at: [V, V, V] }[] = []
  for (let i = 0; i < n; i++) {
    for (let k = 0; k + 1 < profile.length; k++) {
      const a = profile[k], b = profile[k + 1]
      tris.push({ band: a.band, at: [p(a, i), p(a, i + 1), p(b, i + 1)] }, { band: a.band, at: [p(a, i), p(b, i + 1), p(b, i)] })
    }
    tris.push({ band: 'under', at: [[0, 0, -3], p(profile[0], i + 1), p(profile[0], i)] })
    tris.push({ band: 'top', at: [[0, 0, 9], p(profile[profile.length - 1], i), p(profile[profile.length - 1], i + 1)] })
  }
  return welded(tris)
}

const KIND_OF: Record<string, SmartKind> = { rim: 'cylinder', cone: 'cone', flat: 'plane', round: 'torus', wall: 'cylinder', under: 'plane', top: 'plane' }

/** The share of the band the patch covers, by triangles, and of the patch
 *  that is the band. */
function against(patch: ArrayLike<number>, bands: string[], band: string) {
  const own = Array.from(patch).filter((t) => bands[t] === band).length
  return { covers: own / bands.filter((b) => b === band).length, is: own / patch.length }
}

/** A grid over a height field, w × h steps of 1, in two bands by x. */
function field(w: number, h: number, z: (x: number, y: number) => number, band: (x: number) => string) {
  const tris: { band: string; at: [V, V, V] }[] = []
  const p = (x: number, y: number): V => [x, y, z(x, y)]
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      tris.push({ band: band(x), at: [p(x, y), p(x + 1, y), p(x + 1, y + 1)] }, { band: band(x), at: [p(x, y), p(x + 1, y + 1), p(x, y + 1)] })
    }
  }
  return welded(tris)
}

/** Repeatable noise, about normal, of standard deviation 1. */
function noise(seed: number) {
  let s = seed
  const next = () => (s = (s * 48271) % 2147483647) / 2147483647
  return () => next() + next() + next() + next() + next() + next() + next() + next() + next() + next() + next() + next() - 6
}

describe('the surface patch round a triangle', () => {
  for (const [name, n, tube] of [['fine', 96, 8], ['coarse', 24, 3]] as const) {
    const part = boss(n, tube)
    const mesh = smartMesh(part.positions, part.indices)
    it(`is the band of a turned part it lies on, no more and no less (${name})`, () => {
      expect(mesh.noisy).toBe(false)
      for (const band of Object.keys(KIND_OF)) {
        const all = part.bands.flatMap((b, t) => (b === band ? [t] : []))
        for (const at of [0, 0.37, 0.71]) {
          const patch = smartPatch(mesh, all[Math.floor(at * all.length)])!
          expect([band, patch.kind]).toEqual([band, KIND_OF[band]])
          expect(Array.from(patch.triangles)).toEqual(all)
          expect(patch.off!).toBeLessThan(1e-3)
        }
      }
    })
  }

  it('is the same every time, whatever was asked before', () => {
    const part = boss(96, 8)
    const once = smartPatch(smartMesh(part.positions, part.indices), 40)!
    const mesh = smartMesh(part.positions, part.indices)
    for (let t = 0; t < 200; t += 7) smartPatch(mesh, t)
    expect(smartPatch(mesh, 40)).toEqual(once)
  })

  it('does not pass through triangles that are skipped', () => {
    const part = boss(96, 8)
    const mesh = smartMesh(part.positions, part.indices)
    const behind = (t: number) => part.positions[3 * part.indices[3 * t] + 1] < 0
    const seed = part.bands.findIndex((b, t) => b === 'wall' && !behind(t))
    const patch = smartPatch(mesh, seed, { skip: behind })!
    expect(patch.kind).toBe('cylinder')
    expect(Array.from(patch.triangles).some(behind)).toBe(false)
    expect(smartPatch(mesh, part.bands.findIndex((_, t) => behind(t)), { skip: behind })).toBeNull()
    expect(smartPatch(mesh, -1)).toBeNull()
    expect(smartPatch(mesh, mesh.areas.length)).toBeNull()
  })

  describe('with a scan’s noise', () => {
    // A flat that runs without an edge into a cylinder of radius 30.
    const make = (sigma: number): { mesh: SmartMesh; bands: string[] } => {
      const next = noise(11)
      const f = field(60, 40, (x) => (x <= 30 ? 0 : Math.sqrt(40 * 40 - (x - 30) ** 2) - 40), (x) => (x < 30 ? 'flat' : 'round'))
      for (let i = 0; i < f.positions.length; i++) f.positions[i] += sigma * next()
      return { mesh: smartMesh(f.positions, f.indices), bands: f.bands }
    }
    it('reads the noise off the mesh and finds the flat and the round', () => {
      const { mesh, bands } = make(0.01)
      expect(mesh.noisy).toBe(true)
      for (const [band, kind, x] of [['flat', 'plane', 10], ['round', 'cylinder', 48]] as const) {
        const patch = smartPatch(mesh, 2 * (20 * 60 + x))!
        expect(patch.kind).toBe(kind)
        const { covers, is } = against(patch.triangles, bands, band)
        expect(covers).toBeGreaterThan(0.9)
        expect(is).toBeGreaterThan(0.85)
      }
    })
  })

  it('is freeform where no plain surface holds it', () => {
    const wave = field(40, 40, (x, y) => 2 * Math.sin(x / 6) * Math.cos(y / 9), () => 'wave')
    const patch = smartPatch(smartMesh(wave.positions, wave.indices), 1700)!
    expect(patch.kind).toBe('freeform')
    expect(patch.off).toBeNull()
    expect(patch.triangles.length).toBeGreaterThan(0.9 * wave.bands.length)
  })
})

describe('the smart patches of a mesh', () => {
  it('are the same from every triangle of each, in whatever order', () => {
    const part = boss(24, 3)
    const patches = new SmartPatches(smartMesh(part.positions, part.indices))
    const T = part.bands.length
    for (let i = 0; i < T; i++) {
      const t = (i * 131) % T
      const patch = patches.at(t)!
      const band = part.bands[t]
      expect([band, patch.kind]).toEqual([band, KIND_OF[band]])
      expect(against(patch.triangles, part.bands, band)).toEqual({ covers: 1, is: 1 })
    }
  })

  it('do not change under a cursor that moves over a freeform surface', () => {
    const part = field(24, 24, (x, y) => 1.5 * Math.sin(x / 5) * Math.cos(y / 6) + 0.004 * x * y, () => 'free')
    const mesh = smartMesh(part.positions, part.indices)
    const patches = new SmartPatches(mesh)
    const T = part.bands.length
    const at = Array.from({ length: 40 }, (_, i) => Math.floor(((i + 0.5) * T) / 40))
    for (const t of at) patches.at(t)
    // Once the cursor has been over it, nothing about it moves any more.
    for (const t of at) {
      const patch = patches.at(t)!
      expect(patch.triangles).toContain(t)
      for (const u of at) if (patch.triangles.includes(u)) expect(patches.at(u)).toBe(patch)
    }
  })

  it('do not pass through triangles that are skipped', () => {
    const part = boss(24, 3)
    const out = (t: number) => part.bands[t] === 'cone'
    const patches = new SmartPatches(smartMesh(part.positions, part.indices), { skip: out })
    expect(patches.at(part.bands.indexOf('cone'))).toBeNull()
    expect([...patches.at(part.bands.indexOf('flat'))!.triangles].some(out)).toBe(false)
  })
})
