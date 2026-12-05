// SPDX-License-Identifier: AGPL-3.0-only
// A paraboloid of revolution from a click on its surface or from a painted
// selection, ready to be an element. As with the torus, fit quality alone is
// not enough: a click on the flat beside a paraboloid finds it in its patch,
// and a paraboloid that leans on the flat's first rows passes on residual —
// the click itself has to lie on it and face the way the surface does there.
// A surface too flat to place a focus on is not taken for a paraboloid.

import type { AxialWindow, FitSettings, MeshGraph, Paraboloid, ParaboloidFitOutput } from '../types'
import { FitError } from './errors'
import { growParaboloidRegion, seededFit } from './regionGrow'
import { guidePatch, type FitGuide } from './guide'
import { requireSelection } from './selection'
import {
  fitParaboloidClipped,
  PARABOLOID_MAX_F_DIAGS,
  paraboloidExtent,
  paraboloidNormalAlign,
  paraboloidResidual,
  ransacParaboloid,
} from './paraboloid'

export { FitError }

/** The fit as an element: the extent read off the used points. */
function output(g: MeshGraph, p: Paraboloid, fin: { sigma: number; span: number; min: number; max: number; used: Uint32Array }, region: Uint32Array): ParaboloidFitOutput {
  const ext = paraboloidExtent(g.positions, fin.used, p)
  return {
    kind: 'paraboloid',
    center: [p.vx, p.vy, p.vz],
    axis: [p.ax, p.ay, p.az],
    focalLength: p.f,
    diameter: ext.diameter,
    depth: ext.depth,
    sigma: fin.sigma,
    usedPoints: fin.used.length,
    regionSize: region.length,
    formError: fin.span,
    residualMin: fin.min,
    residualMax: fin.max,
    region,
  }
}

const round = (x: number) => (Math.abs(x) >= 100 ? Math.round(x) : Math.round(x * 100) / 100)

/** Why a paraboloid is not taken for a scanned paraboloid, or null when it may be:
 *  a focal length many scan diagonals long is a surface too flat to place
 *  a focus on. `size` marks the refusal that names a limit. */
function implausible(p: Paraboloid, g: MeshGraph): { why: string; size: boolean } | null {
  if (![p.vx, p.vy, p.vz, p.ax, p.ay, p.az, p.f].every(Number.isFinite) || !(p.f > 0)) return { why: 'no paraboloid', size: false }
  const maxF = PARABOLOID_MAX_F_DIAGS * g.bboxDiag
  if (!(p.f < maxF)) {
    return { why: `the focal length ${round(p.f)} is past the limit of ${PARABOLOID_MAX_F_DIAGS} × the scan's diagonal (${round(maxF)} mm) — the surface bends too little to place a focus; fit a plane or a sphere`, size: true } // units-ok: built in the worker, which holds no display units
  }
  return null
}

/** The seed's normal may lean this far from the surface's — a scan's normals
 *  scatter, and the grow allows the same. */
const SEED_COS_MAX = Math.cos((32 * Math.PI) / 180)

/** Whether the clicked vertices lie on the paraboloid and face with it. */
function onIt(g: MeshGraph, seeds: number[], p: Paraboloid, sigma: number): boolean {
  const band = Math.max(3 * sigma, 0.004 * Math.min(p.f, g.bboxDiag))
  for (const v of seeds) {
    const j = v * 3
    const x = g.positions[j], y = g.positions[j + 1], z = g.positions[j + 2]
    if (Math.abs(paraboloidResidual(p, x, y, z)) > band) return false
    if (paraboloidNormalAlign(p, x, y, z, g.normals[j], g.normals[j + 1], g.normals[j + 2]) < SEED_COS_MAX) return false
  }
  return true
}

/** Noisier than this share of the used points' own reach and it is not the
 *  paraboloid the click was on — a corner, a cylinder, a rough casting. */
const MAX_SIGMA_OF_REACH = 0.02

/** Full auto-fit pipeline from a click on a paraboloid: a local patch, the robust
 *  paraboloid estimate on it, model-guided growing across the whole surface,
 *  the clipped best fit. The patch grows when the local neighbourhood is too
 *  small or too flat to place the focus. */
export function fitParaboloidFromSeed(g: MeshGraph, seeds: number[], settings: FitSettings, _window?: AxialWindow, guide?: FitGuide): ParaboloidFitOutput {
  // A paraboloid takes a box alone of the guide.
  const within = guide?.within ? { within: guide.within } : undefined
  // The last paraboloid turned down for its size, to name the limit in the
  // refusal.
  let refused = null as string | null
  const plausible = (p: Paraboloid) => {
    const no = implausible(p, g)
    if (no?.size) refused = no.why
    return !no
  }
  const fit = seededFit(g, seeds, {
    estimate: (patch, seed) => {
      const cand = ransacParaboloid(g.positions, g.normals, within ? guidePatch(g, patch, within) : patch, { seed })
      return cand && plausible(cand.paraboloid) ? cand : null
    },
    grow: (cand) => growParaboloidRegion(g, within ? cand.inliers : seeds, cand.paraboloid, cand.sigma, cand.inliers.length, within),
    finish: (grown) => {
      const fin = fitParaboloidClipped(g.positions, g.normals, grown.region, settings.sigma, grown.model)
      if (!fin || !plausible(fin.model)) return null
      const reach = paraboloidExtent(g.positions, fin.used, fin.model).diameter
      if (fin.sigma > MAX_SIGMA_OF_REACH * reach) return null
      if (!onIt(g, seeds, fin.model, fin.sigma)) return null
      return output(g, fin.model, fin, grown.region)
    },
  })
  if (fit) return fit
  if (refused) throw new FitError(`Couldn't fit a paraboloid at this point: the one found was turned down — ${refused}.`)
  throw new FitError("Couldn't fit a paraboloid at this point — try clicking on the middle of the surface.")
}

/** Best-fit paraboloid on a hand-painted selection: the marked points as
 *  given, the robust estimate on them for a start, then the clipped fit. */
export function fitParaboloidOnSelection(g: MeshGraph, selection: Uint32Array, settings: FitSettings): ParaboloidFitOutput {
  requireSelection(selection, 'paraboloid')
  const cand = ransacParaboloid(g.positions, g.normals, selection, { seed: selection[0] ?? 1 })
  const fin = cand ? fitParaboloidClipped(g.positions, g.normals, selection, settings.sigma, cand.paraboloid) : null
  const no = fin ? implausible(fin.model, g) : null
  if (no?.size) throw new FitError(`Couldn't fit a paraboloid to the marked surface: ${no.why}.`)
  if (!fin || no) {
    throw new FitError("Couldn't fit a paraboloid to the marked surface — it has to curve two ways, like a mirror or an antenna reflector. Mark more of it.")
  }
  return output(g, fin.model, fin, selection)
}
