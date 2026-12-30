// SPDX-License-Identifier: AGPL-3.0-only
// Solids made from a description alone: a cylinder about an axis, and the
// solid an extracted element becomes — a slab, a cylinder, a cone, a sphere
// or a torus — and a shadow section's block. The builder hands its kernel in.

import { addScaled, cross, normalize } from '../../../src/core/vec'
import type { Vec3 } from '../../../src/core/types'
import type { Primitive } from './features'
import type { ReKernel } from './kernel'
import type { LoopPiece, Profile, Shape } from './kernelTypes'
import { arcPiece, rectangleLoop } from './loops'

/** A solid cylinder about the axis through `origin`, from `from` to `to`
 *  millimetres along it. */
export function cylinderSolid(k: ReKernel, origin: Vec3, axis: Vec3, radius: number, from: number, to: number): Shape {
  const n = normalize(axis)
  if (!n) throw new Error('The axis has no direction.')
  const disc = k.face({ outer: [{ kind: 'circle', center: origin, normal: n, radius }], holes: [] })
  try {
    return k.extrude(disc, n, from, to)
  } finally {
    k.release(disc)
  }
}

/** How far past the block's ends a hole's own block reaches, mm, so its
 *  cut takes the ends clean. */
const HOLE_REACH_MM = 1

/** One region of a prism stood up: the face of its outline and holes,
 *  extruded — or, where that face does not make a closed solid (holes that
 *  touch each other or the outline, which one face cannot hold), the
 *  outline's block with every hole's block cut from it, which the kernel's
 *  booleans can. `mended` is told when the second way was taken. */
function prismRegion(k: ReKernel, profile: Profile, n: Vec3, from: number, to: number, mended: () => void): Shape {
  try {
    const face = k.face(profile)
    try {
      const block = k.extrude(face, n, from, to)
      if (k.isClosedSolid(block)) return block
      k.release(block)
    } finally {
      k.release(face)
    }
  } catch {
    // Taken the other way below.
  }
  if (profile.holes.length === 0) throw new Error('The outline does not close into a face.')
  mended()
  const stand = (loop: LoopPiece[], a: number, b: number): Shape => {
    const face = k.face({ outer: loop, holes: [] })
    try {
      return k.extrude(face, n, a, b)
    } finally {
      k.release(face)
    }
  }
  const outer = stand(profile.outer, from, to)
  const holes = profile.holes.map((h) => stand(h, from - HOLE_REACH_MM, to + HOLE_REACH_MM))
  try {
    const tool = holes.length === 1 ? holes[0] : k.fuseAll(holes)
    try {
      return k.cut(outer, tool)
    } finally {
      if (tool !== holes[0]) k.release(tool)
    }
  } finally {
    k.release(outer)
    for (const h of holes) k.release(h)
  }
}

/** The solid an extracted element becomes. `note` hears what was done to
 *  make a shadow's block stand, for the step's warning. */
export function primitiveSolid(k: ReKernel, p: Primitive, note: (said: string) => void = () => {}): Shape {
  switch (p.kind) {
    case 'slab': {
      const u = normalize(p.basisU) ?? [1, 0, 0]
      const v = normalize(p.basisV) ?? [0, 1, 0]
      const corner = addScaled(addScaled(p.origin, u, -p.extentU), v, -p.extentV)
      const face = k.face({ outer: rectangleLoop(corner, u, v, 2 * p.extentU, 2 * p.extentV), holes: [] })
      try {
        return k.extrude(face, p.normal, -p.thickness / 2, p.thickness / 2)
      } finally {
        k.release(face)
      }
    }
    case 'cylinder':
      return cylinderSolid(k, p.origin, p.axis, p.radius, -p.length / 2, p.length / 2)
    case 'cone': {
      // A trapezoid in a plane through the axis, turned about it: the
      // small radius at one end, the large at the other.
      const n = normalize(p.axis) ?? [0, 0, 1]
      const u = normalize(cross(n, Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])) ?? [1, 0, 0]
      const a = addScaled(p.origin, n, -p.length / 2)
      const b = addScaled(p.origin, n, p.length / 2)
      const pts: Vec3[] = [a, addScaled(a, u, Math.max(p.radius1, 1e-6)), addScaled(b, u, Math.max(p.radius2, 1e-6)), b]
      const loop: LoopPiece[] = pts.map((q, i) => ({ kind: 'line', a: q, b: pts[(i + 1) % 4] }))
      const face = k.face({ outer: loop, holes: [] })
      try {
        return k.revolve(face, p.origin, n, 2 * Math.PI)
      } finally {
        k.release(face)
      }
    }
    case 'sphere': {
      // A half disc turned about its diameter.
      const n: Vec3 = [0, 0, 1]
      const top = addScaled(p.center, n, p.radius)
      const bottom = addScaled(p.center, n, -p.radius)
      const face = k.face({ outer: [{ kind: 'line', a: top, b: bottom }, arcPiece(p.center, [0, 1, 0], bottom, top, Math.PI)], holes: [] })
      try {
        return k.revolve(face, p.center, n, 2 * Math.PI)
      } finally {
        k.release(face)
      }
    }
    case 'prism': {
      // Each region stood up on its own, the blocks joined into one body.
      const n = normalize(p.dir) ?? [0, 0, 1]
      for (const said of p.notes ?? []) note(said)
      const blocks: Shape[] = []
      let cutApart = 0
      try {
        for (const profile of p.profiles) blocks.push(prismRegion(k, profile, n, p.from, p.to, () => cutApart++))
        if (cutApart > 0) note(`${cutApart === 1 ? 'A region' : `${cutApart} regions`} of the shadow had holes touching each other or the outline, which one face cannot hold: each was built as its outline's block with the holes' blocks cut from it.`)
        if (blocks.length === 1) return blocks.pop()!
        return k.fuseAll(blocks)
      } finally {
        for (const b of blocks) k.release(b)
      }
    }
    case 'torus': {
      // The tube's circle in a plane through the axis, turned about it.
      const n = normalize(p.axis) ?? [0, 0, 1]
      const u = normalize(cross(n, Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])) ?? [1, 0, 0]
      const meridian = normalize(cross(n, u)) ?? [0, 1, 0]
      const face = k.face({ outer: [{ kind: 'circle', center: addScaled(p.center, u, p.majorRadius), normal: meridian, radius: Math.max(p.minorRadius, 1e-6) }], holes: [] })
      try {
        return k.revolve(face, p.center, n, 2 * Math.PI)
      } finally {
        k.release(face)
      }
    }
  }
}
