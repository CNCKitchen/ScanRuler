// SPDX-License-Identifier: AGPL-3.0-only
// A plane from a click or from a painted selection, ready to be an element.
// A bare plane has no side and no size, so both are added: the normal is
// turned by a vote of the surface normals to point out of the part, and the
// element is drawn as the smallest-area rectangle round the region in the
// plane — the principal axes would box a square patch in diagonally, well
// past its edges.

import type { FitSettings, MeshGraph, Plane, PlaneFit, Vec3 } from '../types'
import { msg } from '../../i18n'
import { FitError } from './errors'
import { orthoBasis } from './linalg'
import { fitPlaneClipped, ransacPlane } from './plane'
import { growPlaneRegion, seededFit } from './regionGrow'
import { guidePatch, type FitGuide } from './guide'
import type { AxialWindow } from '../types'
import { requireSelection } from './selection'

/** In-plane rotations tried when boxing the patch in, over a quarter turn —
 *  past that the box repeats. */
const FRAME_STEPS = 45
const FRAME_SAMPLES = 4096

/** The tightest rectangle around the measured patch, in the plane itself, so
 *  the element is drawn as the piece of surface it was fitted to. The obvious
 *  choice — the patch's principal axes — is arbitrary for a square patch and
 *  then boxes it in diagonally, sticking well out past its real edges; the
 *  smallest-area frame is stable whatever the shape. */
function patchExtents(
  positions: Float32Array,
  region: Uint32Array,
  p: Plane,
): { center: Vec3; basisU: Vec3; basisV: Vec3; extentU: number; extentV: number } | null {
  const n = region.length
  let mx = 0, my = 0, mz = 0
  for (let i = 0; i < n; i++) {
    const j = region[i] * 3
    mx += positions[j]
    my += positions[j + 1]
    mz += positions[j + 2]
  }
  mx /= n
  my /= n
  mz /= n

  const [u0, v0] = orthoBasis([p.nx, p.ny, p.nz])
  const step = Math.max(1, Math.ceil(n / FRAME_SAMPLES))
  const sa: number[] = []
  const sb: number[] = []
  for (let i = 0; i < n; i += step) {
    const j = region[i] * 3
    const x = positions[j] - mx
    const y = positions[j + 1] - my
    const z = positions[j + 2] - mz
    sa.push(x * u0[0] + y * u0[1] + z * u0[2])
    sb.push(x * v0[0] + y * v0[1] + z * v0[2])
  }
  if (sa.length < 3) return null

  let bestArea = Infinity
  let bestAngle = 0
  for (let t = 0; t < FRAME_STEPS; t++) {
    const angle = (t / FRAME_STEPS) * (Math.PI / 2)
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    let lo1 = Infinity, hi1 = -Infinity, lo2 = Infinity, hi2 = -Infinity
    for (let i = 0; i < sa.length; i++) {
      const q1 = sa[i] * c + sb[i] * s
      const q2 = -sa[i] * s + sb[i] * c
      if (q1 < lo1) lo1 = q1
      if (q1 > hi1) hi1 = q1
      if (q2 < lo2) lo2 = q2
      if (q2 > hi2) hi2 = q2
    }
    const area = (hi1 - lo1) * (hi2 - lo2)
    if (area < bestArea) {
      bestArea = area
      bestAngle = angle
    }
  }

  const ca = Math.cos(bestAngle)
  const sn = Math.sin(bestAngle)
  const basisU: Vec3 = [
    u0[0] * ca + v0[0] * sn,
    u0[1] * ca + v0[1] * sn,
    u0[2] * ca + v0[2] * sn,
  ]
  const basisV: Vec3 = [
    -u0[0] * sn + v0[0] * ca,
    -u0[1] * sn + v0[1] * ca,
    -u0[2] * sn + v0[2] * ca,
  ]

  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity
  for (let i = 0; i < n; i++) {
    const j = region[i] * 3
    const x = positions[j] - mx
    const y = positions[j + 1] - my
    const z = positions[j + 2] - mz
    const pu = x * basisU[0] + y * basisU[1] + z * basisU[2]
    const pv = x * basisV[0] + y * basisV[1] + z * basisV[2]
    if (pu < minU) minU = pu
    if (pu > maxU) maxU = pu
    if (pv < minV) minV = pv
    if (pv > maxV) maxV = pv
  }
  if (!Number.isFinite(minU) || !Number.isFinite(minV)) return null

  const cu = (minU + maxU) / 2
  const cv = (minV + maxV) / 2
  const cx = mx + cu * basisU[0] + cv * basisV[0]
  const cy = my + cu * basisU[1] + cv * basisV[1]
  const cz = mz + cu * basisU[2] + cv * basisV[2]
  // Pull the middle of the patch onto the fitted plane itself.
  const off = p.nx * cx + p.ny * cy + p.nz * cz - p.d
  return {
    center: [cx - off * p.nx, cy - off * p.ny, cz - off * p.nz],
    basisU,
    basisV,
    extentU: (maxU - minU) / 2,
    extentV: (maxV - minV) / 2,
  }
}

/** Orient the plane normal the way the surface faces, so the reported normal
 *  points out of the part rather than into it. */
function orientToSurface(p: Plane, normals: Float32Array, region: Uint32Array): Plane {
  let vote = 0
  for (let i = 0; i < region.length; i++) {
    const j = region[i] * 3
    vote += p.nx * normals[j] + p.ny * normals[j + 1] + p.nz * normals[j + 2]
  }
  if (vote >= 0) return p
  return { nx: -p.nx, ny: -p.ny, nz: -p.nz, d: -p.d }
}

/** The residual extremes as they read against the reported normal. Turning
 *  the plane to face the surface turns every residual with it, so the point
 *  furthest below the fit becomes the one furthest above. */
function orientedExtremes(
  fin: { plane: Plane; min: number; max: number },
  plane: Plane,
): { residualMin: number; residualMax: number } {
  const same = fin.plane.nx * plane.nx + fin.plane.ny * plane.ny + fin.plane.nz * plane.nz > 0
  return same
    ? { residualMin: fin.min, residualMax: fin.max }
    : { residualMin: -fin.max, residualMax: -fin.min }
}

/** Full auto-fit pipeline from a single user click:
 *  1. BFS a local patch around the seed,
 *  2. robust RANSAC/LMedS plane estimate on the patch,
 *  3. model-guided region growing across the whole flat surface,
 *  4. final Gaussian best-fit with the user's "used points" sigma preset.
 *  Retried with a larger patch when the local neighborhood is too small to
 *  separate the surface from its neighbours. */
export function fitPlaneFromSeed(
  g: MeshGraph,
  seeds: number[],
  settings: FitSettings,
  _window?: AxialWindow,
  guide?: FitGuide,
): PlaneFit & { region: Uint32Array } {
  // A plane takes a box alone of the guide: it has no side, size or axis.
  const within = guide?.within ? { within: guide.within } : undefined
  const fit = seededFit(g, seeds, {
    estimate: (patch, seed) => ransacPlane(g.positions, within ? guidePatch(g, patch, within) : patch, { seed }),
    grow: (cand) => growPlaneRegion(g, within ? cand.inliers : seeds, cand.plane, cand.sigma, cand.inliers.length, within),
    finish: (grown): (PlaneFit & { region: Uint32Array }) | null => {
      const fin = fitPlaneClipped(g.positions, grown.region, settings.sigma)
      if (!fin) return null
      const plane = orientToSurface(fin.plane, g.normals, grown.region)
      const ext = patchExtents(g.positions, grown.region, plane)
      if (!ext) return null
      // A "plane" rougher than a tenth of its own size is a curved or broken
      // surface, not a flat one.
      if (!(fin.sigma < 0.1 * Math.max(ext.extentU, ext.extentV))) return null

      return {
        kind: 'plane',
        center: ext.center,
        normal: [plane.nx, plane.ny, plane.nz],
        basisU: ext.basisU,
        basisV: ext.basisV,
        extentU: ext.extentU,
        extentV: ext.extentV,
        sigma: fin.sigma,
        usedPoints: fin.used.length,
        regionSize: grown.region.length,
        formError: fin.span,
        ...orientedExtremes(fin, plane),
        region: grown.region,
      }
    },
  })
  if (fit) return fit
  throw new FitError(msg('fit.plane.atPoint'))
}

/** Best-fit plane on a hand-painted selection: steps 4 and 5 of the pipeline
 *  above, on exactly the marked points. The roughness check the seeded path
 *  applies is left out on purpose — there it guards against a region that grew
 *  onto the wrong surface, and here the surface is the user's own choice. */
export function fitPlaneOnSelection(
  g: MeshGraph,
  selection: Uint32Array,
  settings: FitSettings,
): PlaneFit & { region: Uint32Array } {
  requireSelection(selection, 'surface')
  const fin = fitPlaneClipped(g.positions, selection, settings.sigma)
  if (!fin) {
    throw new FitError(msg('fit.plane.marked.line'))
  }
  const plane = orientToSurface(fin.plane, g.normals, selection)
  const ext = patchExtents(g.positions, selection, plane)
  if (!ext) {
    throw new FitError(msg('fit.plane.marked.extent'))
  }
  return {
    kind: 'plane',
    center: ext.center,
    normal: [plane.nx, plane.ny, plane.nz],
    basisU: ext.basisU,
    basisV: ext.basisV,
    extentU: ext.extentU,
    extentV: ext.extentV,
    sigma: fin.sigma,
    usedPoints: fin.used.length,
    regionSize: selection.length,
    formError: fin.span,
    ...orientedExtremes(fin, plane),
    region: selection,
  }
}
