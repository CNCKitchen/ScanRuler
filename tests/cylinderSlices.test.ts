// SPDX-License-Identifier: AGPL-3.0-only
// A boss read in slices: a round one tilted 13° on a dome, cut square to a
// guess 13° off, comes back on its own axis; a hexagon read as a round says
// so, from a click as well as from the slices themselves.

import { describe, expect, it } from 'vitest'
import { buildMeshGraph } from '../src/core/geometry/buildGraph'
import { readCylinderSlices } from '../src/core/fit/cylinderSlices'
import { fitCylinderClipped } from '../src/core/fit/cylinder'
import { fitCylinderFromSeed, readAgainInSlices } from '../src/core/fit/fitCylinderFromSeed'
import type { Cylinder, MeshGraph } from '../src/core/types'
import { domeBoss } from './guideMeshes'

const SETTINGS = { method: 'gaussian', sigma: 3 } as const
type P3 = [number, number, number]

const graphOf = (soup: Float32Array) => buildMeshGraph({ kind: 'soup', positions: soup })
const degOff = (a: readonly number[], b: readonly number[]) =>
  (Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / Math.hypot(a[0], a[1], a[2]) / Math.hypot(b[0], b[1], b[2]))) * 180) / Math.PI

function seedNear(g: MeshGraph, p: P3): number {
  let best = 0
  let bestD = Infinity
  for (let v = 0; v < g.vertexCount; v++) {
    const d = (g.positions[v * 3] - p[0]) ** 2 + (g.positions[v * 3 + 1] - p[1]) ** 2 + (g.positions[v * 3 + 2] - p[2]) ** 2
    if (d < bestD) {
      bestD = d
      best = v
    }
  }
  return best
}

/** A point on the boss's wall `t` up its axis from the foot, toward +y. */
function onWall(axis: P3, foot: P3, r: number, t: number): P3 {
  const side = [-axis[1] * axis[0], 1 - axis[1] * axis[1], -axis[1] * axis[2]]
  const l = Math.hypot(side[0], side[1], side[2])
  return [0, 1, 2].map((k) => foot[k] + t * axis[k] + (r * side[k]) / l) as P3
}

/** The boss's wall and the dome round its foot, out to `skirt` past the
 *  wall: what a region grown on it that ran onto the dome holds. Without a
 *  skirt, the wall alone: the vertices below the cap whose normals stand
 *  square to the axis. */
function wallAndSkirt(g: MeshGraph, axis: P3, foot: P3, r: number, skirt?: number): Uint32Array {
  const out: number[] = []
  for (let v = 0; v < g.vertexCount; v++) {
    const q = [0, 1, 2].map((k) => g.positions[v * 3 + k] - foot[k])
    const t = q[0] * axis[0] + q[1] * axis[1] + q[2] * axis[2]
    const rho = Math.hypot(q[0] - t * axis[0], q[1] - t * axis[1], q[2] - t * axis[2])
    const square = Math.abs(g.normals[v * 3] * axis[0] + g.normals[v * 3 + 1] * axis[1] + g.normals[v * 3 + 2] * axis[2]) < 0.5
    if (t < 9.9 && rho > r - 1.5 && (skirt === undefined ? square : rho < r + skirt)) out.push(v)
  }
  return Uint32Array.from(out)
}

describe('a boss on a dome, read in slices', () => {
  const boss = { r: 8, tiltDeg: 13, footDeg: 20, domeR: 60, height: 10, noise: 0.02 }
  const hex = { ...boss, r: 7.85, flats: 6, cornerR: 1.5, tiltDeg: 12 }

  it('finds a round boss tilted 13° from a guess square to the world, the dome round its foot taken in', () => {
    const { soup, axis, foot } = domeBoss(boss)
    const g = graphOf(soup)
    const region = wallAndSkirt(g, axis, foot, boss.r, 1.5)
    const guess: Cylinder = { px: foot[0], py: foot[1], pz: foot[2] + 4, ax: 0, ay: 0, az: 1, r: boss.r }
    const sl = readCylinderSlices(g.positions, region, guess)!
    expect(sl).not.toBeNull()
    const c = sl.cylinder
    expect(degOff([c.ax, c.ay, c.az], axis)).toBeLessThan(0.5)
    expect(Math.abs(c.r - boss.r)).toBeLessThan(0.05)
    expect(sl.flats).toBeNull()
    expect(sl.levels.filter((l) => l.kept).length).toBeGreaterThanOrEqual(5)
    // The axis passes through the foot.
    const q = [foot[0] - c.px, foot[1] - c.py, foot[2] - c.pz]
    const t = q[0] * c.ax + q[1] * c.ay + q[2] * c.az
    expect(Math.hypot(q[0] - t * c.ax, q[1] - t * c.ay, q[2] - t * c.az)).toBeLessThan(0.05)
  })

  it('answers from the slices a region that ran onto the dome, leaving out the slices that cut it', () => {
    const { soup, axis, foot } = domeBoss(boss)
    const g = graphOf(soup)
    const region = wallAndSkirt(g, axis, foot, boss.r, 6)
    const guess: Cylinder = { px: foot[0], py: foot[1], pz: foot[2] + 4, ax: 0, ay: 0, az: 1, r: boss.r }
    // Fitted whole, the region is too scattered to stand as a cylinder.
    const whole = fitCylinderClipped(g.positions, region, guess, SETTINGS.sigma)!
    expect(whole.sigma).toBeGreaterThan(0.03 * whole.cylinder.r)
    const out = readAgainInSlices(g, SETTINGS, region, guess, { radius: whole.cylinder.r, sigma: whole.sigma, length: 11, coverage: 360, why: 'noise' })
    expect('kind' in out).toBe(true)
    if (!('kind' in out)) return
    expect(degOff(out.axis, axis)).toBeLessThan(0.5)
    expect(Math.abs(out.radius - boss.r)).toBeLessThan(0.05)
    expect(out.sigma).toBeLessThan(0.03)
    expect(out.told?.from).toBe('slices')
    expect(out.told!.levels!.some((l) => !l.kept)).toBe(true)
    expect(out.told!.note).toMatch(/^Fitted whole the surface read σ \d+\.\d\d over 11\.0 mm\. Read instead in 7 slices square to the axis: \d hold one circle/)
  })

  it('fits the round boss from a click as it always has', () => {
    const { soup, axis, foot } = domeBoss(boss)
    const g = graphOf(soup)
    const out = fitCylinderFromSeed(g, [seedNear(g, onWall(axis, foot, boss.r, 5))], SETTINGS)
    expect(degOff(out.axis, axis)).toBeLessThan(0.5)
    expect(Math.abs(out.radius - boss.r)).toBeLessThan(0.05)
    expect(out.told).toBeUndefined()
  })

  it('reads a hexagon taken for a round as six flats, its size across them and its axis', () => {
    const { soup, axis, foot } = domeBoss(hex)
    const g = graphOf(soup)
    const region = wallAndSkirt(g, axis, foot, hex.r)
    const sl = readCylinderSlices(g.positions, region, { px: foot[0], py: foot[1], pz: foot[2] + 4, ax: 0, ay: 0, az: 1, r: 8 })!
    expect(sl.flats?.count).toBe(6)
    expect(Math.abs(sl.flats!.apothem - hex.r)).toBeLessThan(0.05)
    expect(degOff([sl.cylinder.ax, sl.cylinder.ay, sl.cylinder.az], axis)).toBeLessThan(0.5)
  })

  it('says so from a click on the hexagon, in place of two surfaces', () => {
    const { soup, axis, foot } = domeBoss(hex)
    const g = graphOf(soup)
    expect(() => fitCylinderFromSeed(g, [seedNear(g, onWall(axis, foot, hex.r, 5))], SETTINGS)).toThrow(
      /not round: 6 flats round the axis in \d of \d slices, 7\.8\d from it \(15\.\d\d across\), corners to R8\.\d\d.*; axis \[.*\] through \[.*\], one flat square to \[.*\] — a hexagon/,
    )
  })
})
