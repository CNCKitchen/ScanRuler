// SPDX-License-Identifier: AGPL-3.0-only
// A paraboloid of revolution from a click on its surface or from a painted
// selection, ready to be an element. A paraboloid also fits a plane, a
// cylinder or a saddle to within the noise, with a vertex and focal length
// that mean nothing, so beyond fit quality the result has to make sense for
// the region it stands on (see `implausible`) and, from a click, the click
// itself has to lie on it facing the way the surface does there: a click on
// the flat beside a paraboloid finds it in its patch, and one that leans on
// the flat's first rows passes on residual alone.

import type { AxialWindow, FitSettings, MeshGraph, Paraboloid, ParaboloidFitOutput } from '../types'
import { msg, type Message } from '../../i18n'
import { FitError } from './errors'
import { growParaboloidRegion, seededFit } from './regionGrow'
import { guidePatch, type FitGuide } from './guide'
import { extentOfIndexed } from '../geometry/bounds'
import { requireSelection } from './selection'
import {
  fitParaboloidClipped,
  PARABOLOID_MAX_DEPTH_PER_DIAMETER,
  PARABOLOID_MAX_F_DIAGS,
  PARABOLOID_MAX_SIGMA_OF_REGION,
  PARABOLOID_MAX_VERTEX_DIAGS,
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

/** Why a paraboloid is not taken for the surface scanned, or null when it
 *  may be. A paraboloid fits a plane, a cylinder or a saddle too, with a
 *  vertex and focal length far off the part that mean nothing, so the fit
 *  is judged on what it says about the region it stands on: where its
 *  vertex lies, how deep it is, how much of the scatter it leaves, and,
 *  as the torus is, how big a size the scan can place. `used` are the
 *  points the fit stands on, `sigma` its scatter. */
function implausible(p: Paraboloid, g: MeshGraph, used: ArrayLike<number>, sigma: number): Message | null {
  const none = msg('fit.paraboloid.why.none')
  if (![p.vx, p.vy, p.vz, p.ax, p.ay, p.az, p.f].every(Number.isFinite) || !(p.f > 0)) return none
  const { min, max } = extentOfIndexed(g.positions, used)
  const diag = Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2])
  if (!(diag > 0)) return none
  const mm = (v: number) => `${round(v)} mm` // i18n-ok: a figure and its unit · units-ok: built in the worker, which holds no display units
  const off = Math.hypot(p.vx - (min[0] + max[0]) / 2, p.vy - (min[1] + max[1]) / 2, p.vz - (min[2] + max[2]) / 2)
  if (!(off <= PARABOLOID_MAX_VERTEX_DIAGS * diag)) {
    return msg('fit.paraboloid.why.vertex', { times: round(off / diag), off: mm(off), max: PARABOLOID_MAX_VERTEX_DIAGS })
  }
  const ext = paraboloidExtent(g.positions, used, p)
  if (ext.depth > PARABOLOID_MAX_DEPTH_PER_DIAMETER * ext.diameter) {
    return msg('fit.paraboloid.why.deep', { times: round(ext.depth / ext.diameter), max: PARABOLOID_MAX_DEPTH_PER_DIAMETER })
  }
  const maxF = PARABOLOID_MAX_F_DIAGS * g.bboxDiag
  if (!(p.f < maxF)) {
    return msg('fit.paraboloid.why.focal', { f: mm(p.f), times: PARABOLOID_MAX_F_DIAGS, limit: mm(maxF) })
  }
  if (sigma > PARABOLOID_MAX_SIGMA_OF_REGION * diag) {
    return msg('fit.paraboloid.why.scatter', { sigma: mm(sigma), percent: PARABOLOID_MAX_SIGMA_OF_REGION * 100, diagonal: mm(diag) })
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

/** Full auto-fit pipeline from a click on a paraboloid: a local patch, the robust
 *  paraboloid estimate on it, model-guided growing across the whole surface,
 *  the clipped best fit. The patch grows when the local neighbourhood is too
 *  small or too flat to place the focus. */
export function fitParaboloidFromSeed(g: MeshGraph, seeds: number[], settings: FitSettings, _window?: AxialWindow, guide?: FitGuide): ParaboloidFitOutput {
  // A paraboloid takes a box alone of the guide.
  const within = guide?.within ? { within: guide.within } : undefined
  // The last paraboloid turned down, and why, to say so in the refusal.
  let refused = null as Message | null
  const plausible = (p: Paraboloid, used: ArrayLike<number>, sigma: number) => {
    const why = implausible(p, g, used, sigma)
    if (why) refused = why
    return !why
  }
  const fit = seededFit(g, seeds, {
    estimate: (patch, seed) => {
      const cand = ransacParaboloid(g.positions, g.normals, within ? guidePatch(g, patch, within) : patch, { seed })
      return cand && plausible(cand.paraboloid, cand.inliers, cand.sigma) ? cand : null
    },
    grow: (cand) => growParaboloidRegion(g, within ? cand.inliers : seeds, cand.paraboloid, cand.sigma, cand.inliers.length, within),
    finish: (grown) => {
      const fin = fitParaboloidClipped(g.positions, g.normals, grown.region, settings.sigma, grown.model)
      if (!fin || !plausible(fin.model, fin.used, fin.sigma)) return null
      if (!onIt(g, seeds, fin.model, fin.sigma)) return null
      return output(g, fin.model, fin, grown.region)
    },
  })
  if (fit) return fit
  if (refused) throw new FitError(msg('fit.paraboloid.atPoint.refused', { why: refused }))
  throw new FitError(msg('fit.paraboloid.atPoint'))
}

/** Best-fit paraboloid on a hand-painted selection: the marked points as
 *  given, the robust estimate on them for a start, then the clipped fit. */
export function fitParaboloidOnSelection(g: MeshGraph, selection: Uint32Array, settings: FitSettings): ParaboloidFitOutput {
  requireSelection(selection, 'paraboloid')
  const cand = ransacParaboloid(g.positions, g.normals, selection, { seed: selection[0] ?? 1 })
  const fin = cand ? fitParaboloidClipped(g.positions, g.normals, selection, settings.sigma, cand.paraboloid) : null
  const why = fin ? implausible(fin.model, g, fin.used, fin.sigma) : null
  if (why) throw new FitError(msg('fit.paraboloid.marked.refused', { why }))
  if (!fin) throw new FitError(msg('fit.paraboloid.marked'))
  return output(g, fin.model, fin, selection)
}
