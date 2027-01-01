// SPDX-License-Identifier: AGPL-3.0-only
// The coordinate planes, offered beside the plane elements wherever a plane is
// asked for as a reference — the seed of a symmetry search, the plane an
// element is aligned to, the plane a construction stands on. After a datum
// alignment or Auto-align they are the part's own; before one, wherever the
// scanner left them.
//
// They go by negative ids so they never meet an element's, and the ids are
// saved in projects, so they never change.

import type { PlaneFit, Vec3 } from './types'

export interface BasePlane {
  id: number
  name: string
  /** Its name's key in the languages: t(plane.key). */
  key: 'plane.x' | 'plane.y' | 'plane.z'
  normal: Vec3
  /** The plane's in-plane axes, u × v = normal: its own two coordinate axes
   *  in X, Y, Z order. */
  basisU: Vec3
  basisV: Vec3
  /** The colour of the axis it zeroes, as the corner gizmo has it. */
  color: string
}

export const BASE_PLANES: readonly BasePlane[] = [
  { id: -1, name: 'XY plane', key: 'plane.z', normal: [0, 0, 1], basisU: [1, 0, 0], basisV: [0, 1, 0], color: '#1877c0' }, // i18n-ok: the name an agent and a report read; the screen says `key`
  { id: -2, name: 'YZ plane', key: 'plane.x', normal: [1, 0, 0], basisU: [0, 1, 0], basisV: [0, 0, 1], color: '#e5534b' }, // i18n-ok: the name an agent and a report read; the screen says `key`
  { id: -3, name: 'XZ plane', key: 'plane.y', normal: [0, 1, 0], basisU: [0, 0, 1], basisV: [1, 0, 0], color: '#2e7d46' }, // i18n-ok: the name an agent and a report read; the screen says `key`
]

/** A coordinate plane as the geometry a construction stands on: through the
 *  origin, drawn — and so passed on to what is built on it — across `size`,
 *  the part's size. */
export function basePlaneFit(base: BasePlane, size: number): PlaneFit {
  const half = Math.max(size, 0) / 2
  return {
    kind: 'plane',
    center: [0, 0, 0],
    normal: base.normal,
    basisU: base.basisU,
    basisV: base.basisV,
    extentU: half,
    extentV: half,
    sigma: 0,
    usedPoints: 0,
    regionSize: 0,
  }
}

export function basePlaneOf(id: number): BasePlane | undefined {
  return BASE_PLANES.find((p) => p.id === id)
}
