// SPDX-License-Identifier: AGPL-3.0-only
// The fitter behind each kind of element measured by fitting it to the scan —
// sphere, cylinder, cone, plane, torus, paraboloid — one started from a clicked seed, one
// run on a surface marked by hand. Only the mesh worker reads it; points,
// lines and circles are picked or constructed on the main thread, and the
// names the interface shows live apart, in kinds.ts.

import type { AxialWindow, FittedElementKind, FitOutput, FitSettings, MeshGraph } from '../types'
import { fitConeFromSeed, fitConeOnSelection } from '../fit/fitConeFromSeed'
import { fitCylinderFromSeed, fitCylinderOnSelection } from '../fit/fitCylinderFromSeed'
import { fitPlaneFromSeed, fitPlaneOnSelection } from '../fit/fitPlaneFromSeed'
import { fitSphereFromSeed, fitSphereOnSelection } from '../fit/fitSphereFromSeed'
import { fitParaboloidFromSeed, fitParaboloidOnSelection } from '../fit/fitParaboloidFromSeed'
import { fitTorusFromSeed, fitTorusOnSelection } from '../fit/fitTorusFromSeed'
import type { FitGuide } from '../fit/guide'

/** The extension seam for measurement primitives: each fitted element type
 *  provides a click-seeded auto-fit and inherits the whole pick → fit →
 *  display pipeline. Cones, slots and circles slot in here the same way.
 *  Points and lines never reach the worker — they are picked or constructed
 *  on the main thread. */
export type FitFromSeed = (
  graph: MeshGraph,
  seeds: number[],
  settings: FitSettings,
  /** The span to confine the fit to, for the kinds that can be — a cylinder
   *  with its ends pulled in. The others take the whole surface regardless. */
  window?: AxialWindow,
  /** What the surface sought is known to be — side, size, axis, a box — so
   *  the search passes over the wrong one nearby. See fit/guide. */
  guide?: FitGuide,
) => FitOutput

/** The same fit on a surface the user marked by hand, which skips the search
 *  for the right region entirely. */
export type FitOnSelection = (
  graph: MeshGraph,
  selection: Uint32Array,
  settings: FitSettings,
  window?: AxialWindow,
) => FitOutput

const FITTERS: Record<FittedElementKind, FitFromSeed> = {
  sphere: fitSphereFromSeed,
  cylinder: fitCylinderFromSeed,
  cone: fitConeFromSeed,
  plane: fitPlaneFromSeed,
  torus: fitTorusFromSeed,
  paraboloid: fitParaboloidFromSeed,
}

const SELECTION_FITTERS: Record<FittedElementKind, FitOnSelection> = {
  sphere: fitSphereOnSelection,
  cylinder: fitCylinderOnSelection,
  cone: fitConeOnSelection,
  plane: fitPlaneOnSelection,
  torus: fitTorusOnSelection,
  paraboloid: fitParaboloidOnSelection,
}

export function getFitter(id: string): FitFromSeed {
  const fit = Object.prototype.hasOwnProperty.call(FITTERS, id)
    ? FITTERS[id as FittedElementKind]
    : undefined
  if (!fit) throw new Error(`Unknown element type "${id}".`)
  return fit
}

export function getSelectionFitter(id: string): FitOnSelection {
  const fit = Object.prototype.hasOwnProperty.call(SELECTION_FITTERS, id)
    ? SELECTION_FITTERS[id as FittedElementKind]
    : undefined
  if (!fit) throw new Error(`Element type "${id}" cannot be fitted to a marked surface.`)
  return fit
}
