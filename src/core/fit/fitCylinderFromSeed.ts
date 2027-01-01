// SPDX-License-Identifier: AGPL-3.0-only
// A cylinder from a click or from a painted selection, ready to be an
// element: patch, robust estimate, a region grown along the whole wall, the
// clipped best fit, and the checks that turn down a flat or a stray region
// passing for one. The fit can also be confined to a span along the axis;
// the reported length then stays the whole surface's, so the span is a fixed
// distance in from the feature's ends rather than creeping inward with every
// refit, while axis, radius and sigma come from the kept surface alone.

import type { AxialWindow, Cylinder, CylinderFit, FitSettings, FitTold, MeshGraph, Vec3 } from '../types'
import {
  axisFromNormals,
  cylinderResidual as cylinderResidualAt,
  fitCylinderClipped,
  fitCylinderOnAxis,
  ransacCylinder,
  type ClippedCylinderFit,
} from './cylinder'
import { english, msg, type Message } from '../../i18n'
import { FitError } from './errors'
import { heldRadius, heldRefusal, heldTooFar } from './held'
import { solveLinear } from './linalg'
import { axialExtents } from './extents'
import { readCylinderSlices, type CylinderSlices } from './cylinderSlices'
import { axisAgrees, axisOff, guidedEstimate, guidedSeeds, guideRefusal, hasGuide, judgeRound, keepWhere, radialOff, type FitGuide, type GuideSeen } from './guide'
import { growCylinderRegion, seededFit } from './regionGrow'
import { MIN_SELECTED, requireSelection } from './selection'

type CylinderResult = CylinderFit & { region: Uint32Array; told?: FitTold }

/** The fit as it is reported: the axis, the radius and the residual numbers
 *  off the finished best fit, the arc and the point counts off the surface
 *  it ran on, the middle and the length off how far `extent` reaches along
 *  the axis. The two surfaces are the same one unless the fit was confined
 *  to a window — then the length still says how much of the feature the scan
 *  covered, while everything else is the kept surface's own. */
function cylinderResult(
  positions: Float32Array,
  fin: ClippedCylinderFit,
  used: Uint32Array,
  extent: Uint32Array,
): CylinderResult | null {
  const c = fin.cylinder
  const onUsed = axialExtents(positions, used, c)
  const span = extent === used ? onUsed : axialExtents(positions, extent, c)
  const length = span.maxT - span.minT
  if (!(length > 0)) return null
  const mid = (span.minT + span.maxT) / 2
  const center: Vec3 = [c.px + mid * c.ax, c.py + mid * c.ay, c.pz + mid * c.az]
  const free = fin.free
  return {
    kind: 'cylinder',
    center,
    axis: [c.ax, c.ay, c.az],
    radius: c.r,
    length,
    coverage: onUsed.coverage,
    ...(free ? { held: { freeDiameter: 2 * free.r, shift: offAxis(center, free) } } : {}),
    sigma: fin.sigma,
    usedPoints: fin.used.length,
    regionSize: used.length,
    formError: fin.span,
    residualMin: fin.min,
    residualMax: fin.max,
    region: used,
  }
}

/** How far a point lies from a cylinder's axis, mm. */
function offAxis(p: Vec3, c: Cylinder): number {
  const qx = p[0] - c.px, qy = p[1] - c.py, qz = p[2] - c.pz
  const t = qx * c.ax + qy * c.ay + qz * c.az
  return Math.hypot(qx - t * c.ax, qy - t * c.ay, qz - t * c.az)
}

/** A held diameter the surface fits too far from, said as such. */
function heldOff(fin: ClippedCylinderFit): Message | null {
  return fin.free && heldTooFar(fin.cylinder.r, fin.free.r) ? heldRefusal('cylinder', fin.cylinder.r, fin.free.r) : null
}

/**
 * The fit again, on only the surface inside the drawn span.
 *
 * The span is measured off the fit already in hand — its two ends, moved by
 * the window — so what is kept is exactly what the user sees kept when an end
 * grip is pulled in. The best fit then starts from that fit and runs on the
 * kept vertices alone. What comes back keeps the length of the whole surface
 * (measured along the new axis), so the window stays a fixed pair of numbers
 * off the feature's ends rather than creeping in with every re-fit, while the
 * axis, the radius, the sigma and the point counts are the kept surface's own.
 *
 * A window that only reaches outward takes nothing away, and the fit stands.
 */
function fitInsideWindow(
  g: MeshGraph,
  full: CylinderResult,
  window: AxialWindow,
  settings: FitSettings,
): CylinderResult {
  if (!(window.start < 0) && !(window.end < 0)) return full
  const region = full.region
  const [ax, ay, az] = full.axis
  const [cx, cy, cz] = full.center
  const half = full.length / 2
  const lo = -half - window.start
  const hi = half + window.end

  const kept: number[] = []
  for (let i = 0; i < region.length; i++) {
    const j = region[i] * 3
    const t =
      (g.positions[j] - cx) * ax + (g.positions[j + 1] - cy) * ay + (g.positions[j + 2] - cz) * az
    if (t >= lo && t <= hi) kept.push(region[i])
  }
  if (kept.length < MIN_SELECTED) {
    throw new FitError(msg('fit.cylinder.span.few', { kept: kept.length, total: region.length, min: MIN_SELECTED }))
  }
  const used = Uint32Array.from(kept)

  const init: Cylinder = { px: cx, py: cy, pz: cz, ax, ay, az, r: full.radius }
  const fin = fitCylinderClipped(g.positions, used, init, settings.sigma, heldRadius(settings))
  if (!fin || !Number.isFinite(fin.cylinder.r) || fin.cylinder.r <= 0) {
    throw new FitError(msg('fit.cylinder.span'))
  }
  const off = heldOff(fin)
  if (off) throw new FitError(off)
  const result = cylinderResult(g.positions, fin, used, region)
  if (!result) throw new FitError(msg('fit.cylinder.span.length'))
  return result
}

/** A surface the search found and turned down, with what it saw of it. */
export interface TurnedDown {
  radius: number
  sigma: number
  /** How far the region it grew reaches along the axis, mm. */
  length: number
  coverage: number
  why: 'noise' | 'arc' | 'scale' | 'flats' | 'taper' | 'held'
  /** With `held`: why the known diameter could not be held. */
  heldOff?: Message
  /** What the slices read of a surface turned down for its scatter. */
  slices?: CylinderSlices
}

/** What a polygon of this many sides is called. */
const POLYGONS: Record<number, string> = { 3: 'triangle', 4: 'square', 5: 'pentagon', 6: 'hexagon', 8: 'octagon' }

const fixed = (v: readonly number[], d: number) => `[${v.map((x) => +x.toFixed(d) + 0).join(', ')}]`

/** What a surface turned down was, in the words a refusal lists it with —
 *  the numbers first, then what they suggest. */
function turnedDownAs(s: TurnedDown): string {
  const over = `σ ${s.sigma.toFixed(2)} over ${s.length.toFixed(1)} mm along the axis` // i18n-ok: what was seen, in figures and an agent's terms · units-ok: built in the worker, which holds no display units
  const sl = s.slices
  if (s.why === 'flats' && sl?.flats) {
    const f = sl.flats
    const c = sl.cylinder
    const across = f.count % 2 === 0 ? ` (${(2 * f.apothem).toFixed(2)} across)` : '' // i18n-ok: what was seen, in figures and an agent's terms
    // The slices without them: a round neck between two hexagons, the
    // round the prism stands on.
    const round = sl.levels.filter((l) => !l.flat)
    const rest = round.length ? `, round at ${round.map((l) => `${l.t.toFixed(1)} mm (R${l.radius.toFixed(2)})`).join(', ')} along it` : '' // i18n-ok: what was seen, in figures and an agent's terms · units-ok: built in the worker, which holds no display units
    return (
      `${over} — not round: ${f.count} flats round the axis in ${f.levels} of ${sl.levels.length} slices, ${f.apothem.toFixed(2)} from it${across}, corners to R${f.corner.toFixed(2)}${rest}; ` + // i18n-ok: what was seen, in figures and an agent's terms
      `axis ${fixed([c.ax, c.ay, c.az], 4)} through ${fixed([c.px, c.py, c.pz], 2)}, one flat square to ${fixed(f.flatDir, 3)} — ` + // i18n-ok: what was seen, in figures and an agent's terms
      `a ${POLYGONS[f.count] ?? `${f.count}-sided prism`}: sketch it square to that axis, or fit its flats as planes` // i18n-ok: what was seen, in figures and an agent's terms
    )
  }
  if (s.why === 'taper' && sl) {
    const kept = sl.levels.filter((l) => l.kept)
    const ends = [kept[0], kept[kept.length - 1]]
    return `${over} — round in ${kept.length} slices, but R${ends[0].radius.toFixed(2)} to R${ends[1].radius.toFixed(2)} from ${ends[0].t.toFixed(1)} to ${ends[1].t.toFixed(1)} mm along the axis: a cone?` // i18n-ok: what was seen, in figures and an agent's terms · units-ok: built in the worker, which holds no display units
  }
  if (s.why === 'noise' && sl) {
    // Slices as scattered as the whole: the surface itself is, all along.
    // Slices cleaner than the whole but not one cylinder: their circles
    // wander off a line or each holds two surfaces.
    const read = `${sl.levels.length} slices square to it σ ${sl.rms.toFixed(2)}, their centres ${sl.centreRms.toFixed(2)} off one line` // i18n-ok: what was seen, in figures and an agent's terms
    return sl.rms >= SLICE_AS_ROUGH * s.sigma
      ? `${over}, in ${read} — as rough all along: seed where it is cleaner, or mark the surface and fit that` // i18n-ok: what was seen, in figures and an agent's terms
      : `${over}, in ${read} — two surfaces? give within, or seed nearer one end` // i18n-ok: what was seen, in figures and an agent's terms
  }
  if (s.why === 'noise') return `${over} — two surfaces? give within, or seed nearer one end` // i18n-ok: what was seen, in figures and an agent's terms
  if (s.why === 'held') return s.heldOff ? english(s.heldOff) : 'too far off the known diameter to hold it' // i18n-ok: what was seen, in figures and an agent's terms
  if (s.why === 'arc') return `${over}, ${Math.round(s.coverage)}° of arc — too little of the round to pin it; seed where more of it was scanned` // i18n-ok: what was seen, in figures and an agent's terms
  return 'out of scale with the part — a flat, not a round' // i18n-ok: what was seen, in figures and an agent's terms
}

/** The best fit on a grown region with the checks every surface passes, or
 *  what was seen when it is turned down; null when nothing could be fitted. */
function judgeCylinder(g: MeshGraph, settings: FitSettings, region: Uint32Array, model: Cylinder): { result: CylinderResult; fin: ClippedCylinderFit } | TurnedDown | null {
  const fin = fitCylinderClipped(g.positions, region, model, settings.sigma, heldRadius(settings))
  if (!fin) return null
  const c = fin.cylinder
  if (!Number.isFinite(c.r) || c.r <= 0) return null
  const span = axialExtents(g.positions, region, c)
  const seenAs = (why: TurnedDown['why']): TurnedDown => ({ radius: c.r, sigma: fin.sigma, length: span.maxT - span.minT, coverage: span.coverage, why })
  // A known diameter far off what the surface fits freely is said as such,
  // before its residuals turn it down as no cylinder at all.
  const off = heldOff(fin)
  if (off) return { ...seenAs('held'), heldOff: off }
  // Out of scale with the model, or noisier than 3% of the radius: this was
  // a flat patch or a junk region, not a cylinder.
  if (c.r > 0.8 * g.bboxDiag) return seenAs('scale')
  if (fin.sigma > 0.03 * c.r) return seenAs('noise')
  const result = cylinderResult(g.positions, fin, region, region)
  // Under ~30° of arc the circle through the points is barely curved, so
  // the radius and the axis position are guesses.
  if (!result || !(result.coverage >= 29)) return seenAs('arc')
  return { result, fin }
}

/**
 * A region too scattered to be one cylinder, and not two along the axis
 * either, read again in slices square to it (see cylinderSlices). Flats
 * round the axis or a radius that runs along it turn it down with what they
 * are; slices that agree on one circle, save some that cut a fillet, a weld
 * or the surface it stands on, give the part they agree on, fitted and
 * checked as any other with the slices' axis to start from, unless `refuse`
 * (a guide) turns that down. What is turned down carries the slices, for
 * the refusal to say what they saw.
 */
export function readAgainInSlices(
  g: MeshGraph,
  settings: FitSettings,
  wide: Uint32Array,
  model: Cylinder,
  first: TurnedDown,
  refuse?: (result: CylinderResult, c: Cylinder, region: Uint32Array) => boolean,
): CylinderResult | TurnedDown {
  const sl = readCylinderSlices(g.positions, wide, model)
  if (!sl) return first
  if (sl.flats) return { ...first, why: 'flats', slices: sl }
  const kept = sl.levels.filter((l) => l.kept)
  const reach = kept[kept.length - 1].t - kept[0].t
  if (Math.abs(sl.radiusPerMm * reach) > Math.max(SLICE_TAPER_SIGMAS * sl.rms, SLICE_TAPER_OF_R * sl.cylinder.r)) return { ...first, why: 'taper', slices: sl }
  if (kept.length === sl.levels.length) return { ...first, slices: sl }
  const c = sl.cylinder
  // Each vertex goes with the nearest slice along the axis.
  const near = (v: number) => {
    const j = v * 3
    const t = (g.positions[j] - c.px) * c.ax + (g.positions[j + 1] - c.py) * c.ay + (g.positions[j + 2] - c.pz) * c.az
    let best = sl.levels[0]
    for (const l of sl.levels) if (Math.abs(l.t - t) < Math.abs(best.t - t)) best = l
    return best.kept
  }
  const part = keepWhere(wide, near)
  if (part.length < MIN_SELECTED) return { ...first, slices: sl }
  const j = judgeCylinder(g, settings, part, c)
  if (!j) return { ...first, slices: sl }
  if (!('result' in j)) return { ...j, slices: sl }
  if (refuse?.(j.result, j.fin.cylinder, part)) return { ...first, slices: sl }
  const r = j.result
  const along = (p: Vec3) => (p[0] - r.center[0]) * r.axis[0] + (p[1] - r.center[1]) * r.axis[1] + (p[2] - r.center[2]) * r.axis[2]
  const levels = sl.levels.map((l) => ({ t: along(l.centre), radius: l.radius, rms: l.rms, kept: l.kept }))
  const out = levels.filter((l) => !l.kept)
  r.told = {
    note:
      `Fitted whole the surface read σ ${first.sigma.toFixed(2)} over ${first.length.toFixed(1)} mm. ` + // i18n-ok: a note for the agent that asked · units-ok: built in the worker, which holds no display units
      `Read instead in ${levels.length} slices square to the axis: ${kept.length} hold one circle (σ ${sl.rms.toFixed(3)}, their centres ${sl.centreRms.toFixed(3)} off one line); ` + // i18n-ok: a note for the agent that asked
      `the ${out.length > 1 ? 'slices' : 'slice'} at ${out.map((l) => l.t.toFixed(1)).join(', ')} mm along the axis from its centre left out — the cut met something else there: a fillet, a weld, the surface it stands on. ` + // i18n-ok: a note for the agent that asked · units-ok: built in the worker, which holds no display units
      `Fitted on the part the slices kept: R${r.radius.toFixed(3)} over ${r.length.toFixed(1)} mm (σ ${r.sigma.toFixed(3)}).`, // i18n-ok: a note for the agent that asked · units-ok: built in the worker, which holds no display units
    from: 'slices',
    levels,
  }
  return r
}

/** Full auto-fit pipeline from a single user click:
 *  1. BFS a local patch around the seed,
 *  2. robust LMedS cylinder estimate on the patch (normal-covariance axis plus
 *     two-point-with-normals candidates),
 *  3. model-guided region growing across the whole cylindrical surface,
 *  4. final Gaussian best-fit with the user's "used points" sigma preset.
 *  Retried with a larger patch when the local neighborhood is too small or too
 *  flat to pin the axis down.
 *
 *  A region noisier than the radius allows has most often run on past a
 *  step — a bore half a millimetre wider below a flange: the band is
 *  refitted from each round's σ, so it widens with the region and takes
 *  both. Such a region is parted along the axis where two cylinders fit it
 *  best (see partAlong), the part the seed is on fitted on its own, and the
 *  other answered as `told.second`. One that does not part is read in
 *  slices square to its axis: flats round the axis (a hexagon taken for a
 *  round) or a radius running along it are said in the refusal with their
 *  sizes and the axis, and slices agreeing on one circle but for an end
 *  that cut something else give the cylinder on the part they agree on,
 *  told `from: 'slices'`. What is turned down on the way is listed in the
 *  refusal when nothing stands. */
export function fitCylinderFromSeed(
  g: MeshGraph,
  seeds: number[],
  settings: FitSettings,
  window?: AxialWindow,
  guide?: FitGuide,
): CylinderResult {
  const guided = hasGuide(guide) ? guide : null
  const seen: GuideSeen[] = []
  const turned: TurnedDown[] = []
  const radial = (c: Cylinder) => radialOff(c.px, c.py, c.pz, c.ax, c.ay, c.az)

  const judge = (region: Uint32Array, model: Cylinder) => judgeCylinder(g, settings, region, model)

  /** The guide's verdict on a fit that passed the checks: null when it
   *  stands. */
  const guideSays = (result: CylinderResult, c: Cylinder, region: Uint32Array): GuideSeen | null =>
    !guided
      ? null
      : !axisAgrees(guided, result.axis)
        ? axisOff(guided, c.r, result.axis, result.center, region.length)
        : judgeRound(g, guided, c.r, region, radial(c), false)

  /** A region that read as two surfaces, parted along the axis: the seed's
   *  part fitted and checked, moved in from the cut toward the seed while
   *  its fit is still too noisy — the step's own rounding, a wall that
   *  tapers into it — with the other part as `told.second`. */
  const parted = (wide: Uint32Array, model: Cylinder, first: TurnedDown): CylinderResult | null => {
    const seed = seeds[0]
    if (seed === undefined) return null
    const part = partAlong(g.positions, wide, model, first.sigma, seed)
    if (!part) return null
    for (const cut of part.cuts) {
      const near = part.nearAt(cut)
      if (near.length < MIN_SELECTED) break
      const j = judge(near, model)
      if (!j || !('result' in j)) continue
      if (guideSays(j.result, j.fin.cylinder, near)) return null
      const r = j.result
      const [cx, cy, cz] = r.center
      const [ax, ay, az] = r.axis
      const ends = axialExtents(g.positions, part.far, { px: cx, py: cy, pz: cz, ax, ay, az })
      const second = { radius: part.farFit.cylinder.r, band: [ends.minT, ends.maxT] as [number, number], share: part.far.length / wide.length }
      r.told = {
        note:
          `Grown freely the surface read σ ${first.sigma.toFixed(2)} over ${first.length.toFixed(1)} mm — two surfaces along the axis. ` + // i18n-ok: a note for the agent that asked · units-ok: built in the worker, which holds no display units
          `Parted where two cylinders fit it best: R${r.radius.toFixed(3)} over ${r.length.toFixed(1)} mm where the seed is (σ ${r.sigma.toFixed(3)}); ` + // i18n-ok: a note for the agent that asked · units-ok: built in the worker, which holds no display units
          `R${second.radius.toFixed(3)} from ${second.band[0].toFixed(1)} to ${second.band[1].toFixed(1)} mm along the axis from its centre (second). Give within to fit the other.`, // i18n-ok: a note for the agent that asked · units-ok: built in the worker, which holds no display units
        second,
      }
      return r
    }
    return null
  }

  const sliced = (wide: Uint32Array, model: Cylinder, first: TurnedDown) =>
    readAgainInSlices(g, settings, wide, model, first, (r, c, region) => guideSays(r, c, region) !== null)

  const fit = seededFit(g, seeds, {
    estimate: (patch, seed) =>
      guided
        ? guidedEstimate(
            g,
            patch,
            guided,
            (p) => ransacCylinder(g.positions, g.normals, p, { seed }),
            (c) =>
              !axisAgrees(guided, [c.cylinder.ax, c.cylinder.ay, c.cylinder.az])
                ? axisOff(guided, c.cylinder.r, [c.cylinder.ax, c.cylinder.ay, c.cylinder.az], [c.cylinder.px, c.cylinder.py, c.cylinder.pz], c.inliers.length)
                : judgeRound(g, guided, c.cylinder.r, c.inliers, radial(c.cylinder), true),
            (c, v) => {
              const j = v * 3
              const e = cylinderResidualAt(c.cylinder, g.positions[j], g.positions[j + 1], g.positions[j + 2])
              return Math.abs(e) <= Math.max(3 * c.sigma, 0.01 * c.cylinder.r)
            },
            seen,
          )
        : ransacCylinder(g.positions, g.normals, patch, { seed }),
    grow: (cand) => {
      const from = guided ? guidedSeeds(g, cand.inliers, guided, radial(cand.cylinder)) : seeds
      return from.length ? growCylinderRegion(g, from, cand.cylinder, cand.sigma, cand.inliers.length, guided ?? undefined) : null
    },
    finish: (grown) => {
      const j = judge(grown.region, grown.model)
      if (!j) return null
      let result: CylinderResult | null = null
      if (!('result' in j)) {
        result = j.why === 'noise' ? parted(grown.region, grown.model, j) : null
        let down: TurnedDown = j
        if (!result && j.why === 'noise') {
          const s = sliced(grown.region, grown.model, j)
          if ('kind' in s) result = s
          else down = s
        }
        if (!result) {
          // Remembered for the refusal — with a guide in the guide's list.
          turned.push(down)
          if (guided) seen.push({ radius: down.radius, why: turnedDownAs(down) })
          return null
        }
      } else {
        const no = guideSays(j.result, j.fin.cylinder, grown.region)
        if (no) {
          seen.push(no)
          return null
        }
        result = j.result
      }

      // The surface has been found; confining the fit to part of it is a
      // separate matter, and one a bigger patch could not help with.
      if (!window) return result
      const inside = fitInsideWindow(g, result, window, settings)
      return result.told ? { ...inside, told: result.told } : inside
    },
  })
  if (fit) return fit
  const heldDown = turned.find((t) => t.why === 'held')
  if (heldDown?.heldOff) throw new FitError(heldDown.heldOff)
  if (guided) throw new FitError(guideRefusal('cylinder', guided, seen))
  // The rounds first, then the flats; one line per size.
  const found = [...new Map(turned.map((t) => [t.radius.toFixed(2), t])).values()]
    .sort((a, b) => Number(a.why === 'scale') - Number(b.why === 'scale'))
    .slice(0, 3)
  if (!found.length) throw new FitError(msg('fit.cylinder.atPoint'))
  // What was seen there, in figures: the same list an agent's refusal carries.
  const list = found.map((t) => `R${t.radius.toFixed(2)} (${turnedDownAs(t)})`).join(', ')
  // A prism or a cone was found where clicked; a click elsewhere would find it again.
  const another = found.some((t) => t.why === 'flats' || t.why === 'taper')
  throw new FitError(msg(another ? 'fit.cylinder.atPoint.other' : 'fit.cylinder.atPoint.found', { found: list }))
}

/** Slices whose radius changes along the axis by more than this many of
 *  their σ, and this share of the radius, over their reach are a cone's. */
const SLICE_TAPER_SIGMAS = 3
const SLICE_TAPER_OF_R = 0.01
/** Slices whose circles leave this share of the whole fit's σ or more saw
 *  a surface as rough all along, not two surfaces. */
const SLICE_AS_ROUGH = 0.7

/** The cuts along the axis a region is tried parted at: this many over its
 *  length, but never closer than this share of the radius. */
const PART_CUTS = 64
const PART_STEP_OF_R = 0.05
/** Points each side of a cut is fitted on during the search, at most; the
 *  part kept is fitted on all of its own. */
const PART_SAMPLE = 3000
/** Two parts are taken over one when they leave this share of its σ or
 *  less, and of the σ left once a radius changing smoothly along the axis
 *  is taken out. */
const PART_GAIN = 0.7

/**
 * A region that is two cylinders one after the other along the axis — a
 * bore and a counterbore, a bore that steps wider into a boss — parted at
 * the cut where a cylinder fitted on each side leaves the least scatter.
 * Unlike splitTwoCylinders, which gives each point to the nearer of two
 * cylinders, this holds when the wider one is off centre and its wall meets
 * the narrower one's down one side. Null when no cut leaves under PART_GAIN
 * of the one cylinder's σ.
 *
 * `cuts` runs from the best cut toward the seed, a step at a time, and
 * `nearAt` gives the seed's part at one — for the caller to take the first
 * that fits as one surface; `far` is the other part at the best cut, with
 * its fit.
 */
function partAlong(
  positions: Float32Array,
  region: Uint32Array,
  model: Cylinder,
  sigmaOne: number,
  seed: number,
): { cuts: number[]; nearAt: (cut: number) => Uint32Array; far: Uint32Array; farFit: ClippedCylinderFit } | null {
  const c = model
  const along = (v: number) => (positions[v * 3] - c.px) * c.ax + (positions[v * 3 + 1] - c.py) * c.ay + (positions[v * 3 + 2] - c.pz) * c.az
  const t = Float64Array.from(region, along)
  const ts = along(seed)
  let lo = Infinity, hi = -Infinity
  for (const x of t) {
    if (x < lo) lo = x
    if (x > hi) hi = x
  }
  const step = Math.max((hi - lo) / PART_CUTS, PART_STEP_OF_R * c.r)
  const stride = Math.max(1, Math.floor(region.length / PART_SAMPLE))
  const sides = (cut: number, every: number) => {
    const near: number[] = []
    const far: number[] = []
    const up = ts > cut
    for (let i = 0; i < region.length; i += every) (t[i] > cut === up ? near : far).push(region[i])
    return { near: Uint32Array.from(near), far: Uint32Array.from(far) }
  }
  let best: { cut: number; rms: number } | null = null
  for (let cut = lo + 2 * step; cut <= hi - 2 * step; cut += step) {
    const { near, far } = sides(cut, stride)
    if (near.length < 30 || far.length < 30) continue
    const a = fitCylinderClipped(positions, near, c, 3)
    const b = fitCylinderClipped(positions, far, c, 3)
    if (!a || !b) continue
    const rms = Math.sqrt((a.sigma ** 2 * near.length + b.sigma ** 2 * far.length) / (near.length + far.length))
    if (Number.isFinite(rms) && (!best || rms < best.rms)) best = { cut, rms }
  }
  // A radius that changes smoothly along the axis — a taper, a cone fitted
  // as a cylinder — parts as well as a step does; a quadratic in t takes
  // that out, and the parts must beat it too.
  const m = new Float64Array(9)
  const rhs = new Float64Array(3)
  const e = new Float64Array(region.length)
  for (let i = 0; i < region.length; i++) {
    const j = region[i] * 3
    e[i] = cylinderResidualAt(c, positions[j], positions[j + 1], positions[j + 2])
    const row = [1, t[i], t[i] * t[i]]
    for (let a = 0; a < 3; a++) {
      rhs[a] += row[a] * e[i]
      for (let b = 0; b < 3; b++) m[a * 3 + b] += row[a] * row[b]
    }
  }
  const k = solveLinear(3, m, rhs)
  let ss = 0
  if (k) for (let i = 0; i < region.length; i++) ss += (e[i] - k[0] - k[1] * t[i] - k[2] * t[i] * t[i]) ** 2
  const smooth = k ? Math.sqrt(ss / region.length) : sigmaOne
  if (!best || !(best.rms < PART_GAIN * Math.min(sigmaOne, smooth))) return null
  const at = sides(best.cut, 1)
  const farFit = at.far.length >= MIN_SELECTED ? fitCylinderClipped(positions, at.far, c, 3) : null
  if (!farFit) return null
  const toward = ts > best.cut ? 1 : -1
  const cuts: number[] = []
  for (let cut = best.cut; toward * (ts - cut) > step; cut += toward * step) cuts.push(cut)
  const nearAt = (cut: number) => keepWhere(region, (v) => toward * (along(v) - cut) > 0)
  return { cuts, nearAt, far: at.far, farFit }
}

/** Best-fit cylinder on a hand-painted selection. The axis still has to be
 *  guessed before the five-parameter fit can be refined: the normal-covariance
 *  axis is the cheap and accurate answer for a clean selection, and a robust
 *  LMedS estimate takes over when the marked surface is noisy enough that the
 *  normals alone cannot pin the direction down. */
export function fitCylinderOnSelection(
  g: MeshGraph,
  selection: Uint32Array,
  settings: FitSettings,
  window?: AxialWindow,
): CylinderResult {
  requireSelection(selection, 'cylindrical surface') // i18n-ok: an id; said by fit.marked.few

  const axis = axisFromNormals(g.normals, selection)
  let init: Cylinder | null = axis ? fitCylinderOnAxis(g.positions, selection, axis) : null
  if (!init) init = ransacCylinder(g.positions, g.normals, selection, { seed: 0x5eed })?.cylinder ?? null
  if (!init) {
    throw new FitError(msg('fit.cylinder.marked.axis'))
  }

  const fin = fitCylinderClipped(g.positions, selection, init, settings.sigma, heldRadius(settings))
  if (!fin || !Number.isFinite(fin.cylinder.r) || fin.cylinder.r <= 0) {
    throw new FitError(msg('fit.cylinder.marked'))
  }
  const off = heldOff(fin)
  if (off) throw new FitError(off)
  const result = cylinderResult(g.positions, fin, selection, selection)
  if (!result) throw new FitError(msg('fit.cylinder.marked.length'))
  return window ? fitInsideWindow(g, result, window, settings) : result
}
