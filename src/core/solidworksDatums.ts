// SPDX-License-Identifier: AGPL-3.0-only
// The measured elements as SolidWorks reference geometry: a macro that, run
// in a part, lays a reference plane on every measured plane, a reference axis
// on every line and on the axis of every cylinder, cone, circle and torus,
// and a sketch point on every point and on the centre of every sphere,
// circle and torus — each named after its element.
//
// STEP cannot carry a datum: a plane arrives as a face, a cylinder as a body,
// and neither can be sketched on or mated to the way a reference plane or
// axis can. Only the SolidWorks API makes those, hence the macro beside the
// STEP file rather than anything in it. The geometry itself stays in the STEP.
//
// No coordinate system is made: the frame the elements are written in is
// the one the part was aligned to, and its origin is the part's origin in
// SolidWorks already.

import type { FitData, Vec3 } from './types'
import { orthoBasis } from './fit/linalg'
import { addScaled, cross, dot, normalize } from './vec'
import { refAxisThrough, refPlaneThrough, sketchPoint, SolidWorksMacro } from './solidworks'

export interface DatumElement {
  name: string
  fit: FitData
}

export interface DatumsMacro {
  /** The .swb text. */
  text: string
  /** How many datums it makes: planes, axes and points together. */
  datums: number
  /** Elements that gave none, by name: a direction of zero length, which no
   *  axis or plane can be laid along. */
  skipped: string[]
}

/** The least a helper sketch spans, in millimetres: a plane through three
 *  points closer than this, or an axis along a line shorter, is one
 *  SolidWorks may take to be a single point. */
const MIN_SPAN = 1

/** A plane's three points: three corners of the measured patch, so the
 *  plane SolidWorks draws covers what was measured. Ordered so that
 *  (b − a) × (c − a) is the element's normal. */
function planePoints(center: Vec3, normal: Vec3, basisU: Vec3, extentU: number, extentV: number): [Vec3, Vec3, Vec3] | null {
  const n = normalize(normal)
  if (!n) return null
  // The patch's U, made square to the normal; V then follows from the two,
  // which is what puts the normal on the right side of the three points.
  const u = normalize(addScaled(basisU, n, -dot(basisU, n))) ?? orthoBasis(n)[0]
  const v = cross(n, u)
  const eu = Math.max(extentU, MIN_SPAN)
  const ev = Math.max(extentV, MIN_SPAN)
  const corner = (su: number, sv: number) => addScaled(addScaled(center, u, su * eu), v, sv * ev)
  return [corner(-1, -1), corner(1, -1), corner(-1, 1)]
}

/** An axis's two ends: `center` ± half of `length` along `dir`. */
function axisEnds(center: Vec3, dir: Vec3, length: number): [Vec3, Vec3] | null {
  const d = normalize(dir)
  if (!d) return null
  const h = Math.max(length, MIN_SPAN) / 2
  return [addScaled(center, d, -h), addScaled(center, d, h)]
}

/** The macro's steps for one element; empty when it gives nothing. */
function stepsFor(macro: SolidWorksMacro, name: string, fit: FitData, upY: boolean): { label: string; lines: string[] }[] {
  const axis = (ends: [Vec3, Vec3] | null, label = name) =>
    ends ? [{ label: `${label} (axis)`, lines: [refAxisThrough(macro, label, ends[0], ends[1], upY)] }] : []
  const point = (p: Vec3, label = name) => [{ label: `${label} (point)`, lines: [sketchPoint(macro, label, p, upY)] }]
  switch (fit.kind) {
    case 'plane': {
      const pts = planePoints(fit.center, fit.normal, fit.basisU, fit.extentU, fit.extentV)
      return pts ? [{ label: `${name} (reference plane)`, lines: [refPlaneThrough(macro, name, ...pts, upY)] }] : []
    }
    case 'line':
      return axis(axisEnds(fit.center, fit.dir, fit.length))
    // As long as the measured surface, so the axis is drawn where the bore
    // or the shaft is.
    case 'cylinder':
    case 'cone':
      return axis(axisEnds(fit.center, fit.axis, fit.length))
    // A circle's axis as long as its diameter; its centre is a datum in its
    // own right, the one a hole is dimensioned to.
    case 'circle': {
      const a = axis(axisEnds(fit.center, fit.normal, 2 * fit.radius))
      return a.length ? [...a, ...point(fit.center, `${name} centre`)] : []
    }
    case 'torus': {
      const a = axis(axisEnds(fit.center, fit.axis, 2 * fit.majorRadius))
      return a.length ? [...a, ...point(fit.center, `${name} centre`)] : []
    }
    case 'sphere':
    case 'point':
      return point(fit.center)
  }
}

/**
 * The datums macro for the given elements, coordinates in metres in
 * SolidWorks' frame when `upY` (see core/solidworks) — the same turn the
 * STEP file written beside it takes, so every datum lies on its element.
 * `source` names the scan for the macro's title.
 */
export function buildDatumsMacro(elements: DatumElement[], upY: boolean, source: string): DatumsMacro {
  const macro = new SolidWorksMacro(`ScanRuler datums - ${source}`)
  macro.note(
    upY
      ? 'Coordinates in metres, turned Y up: the frame the STEP file beside it is written in.'
      : 'Coordinates in metres, Z up as in ScanRuler: the frame the STEP file beside it is written in.',
  )
  macro.note('Best run on the part the STEP file opened as, so the datums lie on its geometry; an empty part takes them as well.')
  macro.note('Each plane and axis stands on a hidden 3D sketch named after it; delete the sketch with the datum.')
  const skipped: string[] = []
  for (const el of elements) {
    const steps = stepsFor(macro, el.name, el.fit, upY)
    if (steps.length === 0) skipped.push(el.name)
    for (const s of steps) macro.step(s.label, s.lines)
  }
  return { text: macro.text(), datums: macro.stepCount, skipped }
}
