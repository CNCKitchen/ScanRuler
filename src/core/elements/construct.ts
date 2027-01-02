// SPDX-License-Identifier: AGPL-3.0-only
// Every way an element is created, as the creation UI offers them — fitted to
// the scan, picked on it, or constructed from other elements and typed-in
// numbers — and the geometry of the constructed ones. A construction keeps
// only its references and parameters and is evaluated again whenever a source
// changes; even a number found on the scan, a centroid or a symmetry plane,
// is carried as a parameter, so the element rebuilds, moves and saves exactly
// like one typed in by hand.

import type { CircleFit, ElementKind, FitData, LineFit, PlaneFit, PointFit, Vec3 } from '../types'
import {
  acuteAngle,
  add,
  addScaled,
  cross,
  dot,
  footOnLine,
  len,
  mid,
  normalize,
  scale,
  sub,
} from '../vec'
import { focusOf, paraboloidOfFit } from '../fit/paraboloid'
import { orthoBasis } from '../fit/linalg'
import { fmtLen, type DisplayUnits } from '../units'
import { msg, MessageError, type Message, type Words } from '../../i18n'
import type { RefRole } from './refs'
import { refAxis, refPlane, refPoint, type AxisRef } from './refs'

/** A degenerate construction — the message is written for the user, and
 *  said in the language on screen where it is shown (i18n MessageError). */
export class ConstructionError extends MessageError {}

export interface SlotSpec {
  role: RefRole
  label: Message
  /** Narrows the slot beyond its role to specific element kinds — an
   *  intersection with a cylinder needs the cylinder itself, not any axis. */
  kinds?: readonly ElementKind[]
}

export interface ParamSpec {
  key: string
  /** A name of its own in the languages, or a letter that is the same in
   *  all of them: X. */
  label: Words
  /** A length: held in millimetres, typed and shown in the display units. */
  unit?: 'mm' // units-ok: an id, the field writes unitWord
  /** Not offered for typing: the number is found from the scan and carried
   *  in the params so the element rebuilds, moves and saves like any typed
   *  one — a centroid, a symmetry plane. */
  hidden?: boolean
  /** What the field holds when the method is chosen; empty without. */
  initial?: number
}

const found = (p: ParamSpec): ParamSpec => ({ ...p, hidden: true })

/** One way of creating an element. `fit` and `pick` run the existing
 *  click-on-the-scan flow; `construct` builds geometry from other elements
 *  and/or typed-in numbers, evaluated by evaluateConstruction below. */
export interface CreationMethod {
  id: string
  kind: ElementKind
  mode: 'fit' | 'pick' | 'construct'
  label: Message
  hint: Message
  slots: SlotSpec[]
  params: ParamSpec[]
  /** Picks needed before a pick-mode method has a result — one for a point,
   *  three for a circle. Further picks refine rather than replace. */
  minPicks?: number
  /** A construction that searches the scan and can be confined to a surface
   *  marked by hand — the same brush a fit is confined with. */
  surface?: boolean
}

/** Whether a method's draft can take a hand-marked surface: every fit, and
 *  the constructions that search the scan. */
export function takesSurface(m: CreationMethod): boolean {
  return m.mode === 'fit' || m.surface === true
}

const XYZ: ParamSpec[] = [
  { key: 'x', label: 'X', unit: 'mm' }, // units-ok: an id
  { key: 'y', label: 'Y', unit: 'mm' }, // units-ok: an id
  { key: 'z', label: 'Z', unit: 'mm' }, // units-ok: an id
]

const POINT_XYZ: ParamSpec[] = [
  { key: 'px', label: msg('param.pointX'), unit: 'mm' }, // units-ok: an id
  { key: 'py', label: msg('param.pointY'), unit: 'mm' }, // units-ok: an id
  { key: 'pz', label: msg('param.pointZ'), unit: 'mm' }, // units-ok: an id
]

const CENTER_XYZ: ParamSpec[] = [
  { key: 'cx', label: msg('param.centerX'), unit: 'mm' }, // units-ok: an id
  { key: 'cy', label: msg('param.centerY'), unit: 'mm' }, // units-ok: an id
  { key: 'cz', label: msg('param.centerZ'), unit: 'mm' }, // units-ok: an id
]

export const CREATION_METHODS: readonly CreationMethod[] = [
  // ---- Point ---------------------------------------------------------------
  {
    id: 'pick',
    kind: 'point',
    mode: 'pick',
    label: msg('method.point-pick'),
    hint: msg('method.point-pick.hint'),
    slots: [],
    params: [],
  },
  {
    id: 'point-coords',
    kind: 'point',
    mode: 'construct',
    label: msg('method.point-coords'),
    hint: msg('method.point-coords.hint'),
    slots: [],
    params: XYZ,
  },
  {
    id: 'point-centroid',
    kind: 'point',
    mode: 'construct',
    label: msg('method.point-centroid'),
    hint: msg('method.point-centroid.hint'),
    slots: [],
    params: XYZ.map(found),
    surface: true,
  },
  {
    id: 'point-midpoint',
    kind: 'point',
    mode: 'construct',
    label: msg('method.point-midpoint'),
    hint: msg('method.point-midpoint.hint'),
    slots: [
      { role: 'point', label: msg('slot.pointA') },
      { role: 'point', label: msg('slot.pointB') },
    ],
    params: [],
  },
  {
    id: 'point-line-plane',
    kind: 'point',
    mode: 'construct',
    label: msg('method.point-line-plane'),
    hint: msg('method.point-line-plane.hint'),
    slots: [
      { role: 'axis', label: msg('slot.lineOrCylinder') },
      { role: 'plane', label: msg('slot.plane') },
    ],
    params: [],
  },
  {
    id: 'point-center',
    kind: 'point',
    mode: 'construct',
    label: msg('method.point-center'),
    hint: msg('method.point-center.hint'),
    slots: [{ role: 'point', label: msg('slot.sphereCircleOrTorus'), kinds: ['sphere', 'circle', 'torus'] }],
    params: [],
  },
  {
    id: 'point-focus',
    kind: 'point',
    mode: 'construct',
    label: msg('method.point-focus'),
    hint: msg('method.point-focus.hint'),
    slots: [{ role: 'point', label: msg('slot.paraboloid'), kinds: ['paraboloid'] }],
    params: [],
  },
  {
    id: 'point-three-planes',
    kind: 'point',
    mode: 'construct',
    label: msg('method.point-three-planes'),
    hint: msg('method.point-three-planes.hint'),
    slots: [
      { role: 'plane', label: msg('slot.planeA') },
      { role: 'plane', label: msg('slot.planeB') },
      { role: 'plane', label: msg('slot.planeC') },
    ],
    params: [],
  },
  {
    id: 'point-line-line',
    kind: 'point',
    mode: 'construct',
    label: msg('method.point-line-line'),
    hint: msg('method.point-line-line.hint'),
    slots: [
      { role: 'axis', label: msg('slot.lineOrAxisA') },
      { role: 'axis', label: msg('slot.lineOrAxisB') },
    ],
    params: [{ key: 'gap', label: msg('param.maxGap'), unit: 'mm', initial: 0.1 }], // units-ok: an id
  },
  {
    id: 'point-project',
    kind: 'point',
    mode: 'construct',
    label: msg('method.point-project'),
    hint: msg('method.point-project.hint'),
    slots: [
      { role: 'point', label: msg('slot.point') },
      { role: 'plane', label: msg('slot.ontoPlane') },
    ],
    params: [],
  },
  // ---- Line ----------------------------------------------------------------
  {
    id: 'line-two-points',
    kind: 'line',
    mode: 'construct',
    label: msg('method.line-two-points'),
    hint: msg('method.line-two-points.hint'),
    slots: [
      { role: 'point', label: msg('slot.pointA') },
      { role: 'point', label: msg('slot.pointB') },
    ],
    params: [],
  },
  {
    id: 'line-axis',
    kind: 'line',
    mode: 'construct',
    label: msg('method.line-axis'),
    hint: msg('method.line-axis.hint'),
    slots: [{ role: 'axis', label: msg('slot.cylinderConeTorusParaboloidOrCircle') }],
    params: [],
  },
  {
    id: 'line-plane-plane',
    kind: 'line',
    mode: 'construct',
    label: msg('method.line-plane-plane'),
    hint: msg('method.line-plane-plane.hint'),
    slots: [
      { role: 'plane', label: msg('slot.planeA') },
      { role: 'plane', label: msg('slot.planeB') },
    ],
    params: [],
  },
  {
    id: 'line-plane-point',
    kind: 'line',
    mode: 'construct',
    label: msg('method.line-plane-point'),
    hint: msg('method.line-plane-point.hint'),
    slots: [
      { role: 'plane', label: msg('slot.plane') },
      { role: 'point', label: msg('slot.throughPoint') },
    ],
    params: [],
  },
  {
    id: 'line-project',
    kind: 'line',
    mode: 'construct',
    label: msg('method.line-project'),
    hint: msg('method.line-project.hint'),
    slots: [
      { role: 'axis', label: msg('slot.lineOrAxis') },
      { role: 'plane', label: msg('slot.ontoPlane') },
    ],
    params: [],
  },
  {
    id: 'line-coords',
    kind: 'line',
    mode: 'construct',
    label: msg('method.line-coords'),
    hint: msg('method.line-coords.hint'),
    slots: [],
    params: [
      { key: 'dx', label: msg('param.directionX') },
      { key: 'dy', label: msg('param.directionY') },
      { key: 'dz', label: msg('param.directionZ') },
      ...POINT_XYZ,
      { key: 'length', label: msg('param.length'), unit: 'mm' }, // units-ok: an id
    ],
  },
  // ---- Plane ---------------------------------------------------------------
  {
    id: 'fit',
    kind: 'plane',
    mode: 'fit',
    label: msg('method.plane-fit'),
    hint: msg('method.plane-fit.hint'),
    slots: [],
    params: [],
  },
  {
    id: 'plane-three-points',
    kind: 'plane',
    mode: 'construct',
    label: msg('method.plane-three-points'),
    hint: msg('method.plane-three-points.hint'),
    slots: [
      { role: 'point', label: msg('slot.pointA') },
      { role: 'point', label: msg('slot.pointB') },
      { role: 'point', label: msg('slot.pointC') },
    ],
    params: [],
  },
  {
    id: 'plane-offset',
    kind: 'plane',
    mode: 'construct',
    label: msg('method.plane-offset'),
    hint: msg('method.plane-offset.hint'),
    slots: [{ role: 'plane', label: msg('slot.plane') }],
    params: [{ key: 'offset', label: msg('param.offset'), unit: 'mm' }], // units-ok: an id
  },
  {
    id: 'plane-midplane',
    kind: 'plane',
    mode: 'construct',
    label: msg('method.plane-midplane'),
    hint: msg('method.plane-midplane.hint'),
    slots: [
      { role: 'plane', label: msg('slot.planeA') },
      { role: 'plane', label: msg('slot.planeB') },
    ],
    params: [],
  },
  {
    id: 'plane-offset-point',
    kind: 'plane',
    mode: 'construct',
    label: msg('method.plane-offset-point'),
    hint: msg('method.plane-offset-point.hint'),
    slots: [
      { role: 'plane', label: msg('slot.parallelTo') },
      { role: 'point', label: msg('slot.throughPoint') },
    ],
    params: [],
  },
  {
    id: 'plane-line-point',
    kind: 'plane',
    mode: 'construct',
    label: msg('method.plane-line-point'),
    hint: msg('method.plane-line-point.hint'),
    slots: [
      { role: 'axis', label: msg('slot.lineOrAxis') },
      { role: 'point', label: msg('slot.throughPoint') },
    ],
    params: [],
  },
  {
    id: 'plane-angle',
    kind: 'plane',
    mode: 'construct',
    label: msg('method.plane-angle'),
    hint: msg('method.plane-angle.hint'),
    slots: [
      { role: 'axis', label: msg('slot.rotationAxis') },
      { role: 'plane', label: msg('slot.zeroAnglePlane') },
    ],
    params: [{ key: 'angle', label: msg('param.angle'), initial: 0 }],
  },
  {
    id: 'plane-line-plane',
    kind: 'plane',
    mode: 'construct',
    label: msg('method.plane-line-plane'),
    hint: msg('method.plane-line-plane.hint'),
    slots: [
      { role: 'axis', label: msg('slot.lineItContains') },
      { role: 'plane', label: msg('slot.squareToPlane') },
    ],
    params: [],
  },
  {
    id: 'plane-two-lines',
    kind: 'plane',
    mode: 'construct',
    label: msg('method.plane-two-lines'),
    hint: msg('method.plane-two-lines.hint'),
    slots: [
      { role: 'axis', label: msg('slot.lineOrAxisA') },
      { role: 'axis', label: msg('slot.lineOrAxisB') },
    ],
    params: [{ key: 'gap', label: msg('param.maxGap'), unit: 'mm', initial: 0.1 }], // units-ok: an id
  },
  {
    id: 'plane-tangent-sphere',
    kind: 'plane',
    mode: 'construct',
    label: msg('method.plane-tangent-sphere'),
    hint: msg('method.plane-tangent-sphere.hint'),
    slots: [
      { role: 'point', label: msg('slot.sphere'), kinds: ['sphere'] },
      { role: 'point', label: msg('slot.towardPoint') },
    ],
    params: [],
  },
  {
    id: 'plane-tangent-cylinder',
    kind: 'plane',
    mode: 'construct',
    label: msg('method.plane-tangent-cylinder'),
    hint: msg('method.plane-tangent-cylinder.hint'),
    slots: [
      { role: 'axis', label: msg('slot.cylinder'), kinds: ['cylinder'] },
      { role: 'point', label: msg('slot.towardPoint') },
    ],
    params: [],
  },
  {
    id: 'plane-coords',
    kind: 'plane',
    mode: 'construct',
    label: msg('method.plane-coords'),
    hint: msg('method.plane-coords.hint'),
    slots: [],
    params: [
      { key: 'nx', label: msg('param.normalX') },
      { key: 'ny', label: msg('param.normalY') },
      { key: 'nz', label: msg('param.normalZ') },
      ...POINT_XYZ,
    ],
  },
  {
    id: 'plane-symmetry',
    kind: 'plane',
    mode: 'construct',
    label: msg('method.plane-symmetry'),
    hint: msg('method.plane-symmetry.hint'),
    slots: [],
    params: [
      found({ key: 'nx', label: msg('param.normalX') }),
      found({ key: 'ny', label: msg('param.normalY') }),
      found({ key: 'nz', label: msg('param.normalZ') }),
      ...POINT_XYZ.map(found),
      found({ key: 'rms', label: msg('param.mirrorRMS'), unit: 'mm' }), // units-ok: an id
      found({ key: 'matched', label: msg('param.matchedSamples') }),
      found({ key: 'sampled', label: msg('param.samples') }),
    ],
    surface: true,
  },
  // ---- Sphere / Cylinder / Cone --------------------------------------------
  {
    id: 'fit',
    kind: 'sphere',
    mode: 'fit',
    label: msg('method.sphere-fit'),
    hint: msg('method.sphere-fit.hint'),
    slots: [],
    params: [],
  },
  {
    id: 'fit',
    kind: 'cylinder',
    mode: 'fit',
    label: msg('method.cylinder-fit'),
    hint: msg('method.cylinder-fit.hint'),
    slots: [],
    params: [],
  },
  {
    id: 'fit',
    kind: 'cone',
    mode: 'fit',
    label: msg('method.cone-fit'),
    hint: msg('method.cone-fit.hint'),
    slots: [],
    params: [],
  },
  {
    id: 'fit',
    kind: 'torus',
    mode: 'fit',
    label: msg('method.torus-fit'),
    hint: msg('method.torus-fit.hint'),
    slots: [],
    params: [],
  },
  {
    id: 'fit',
    kind: 'paraboloid',
    mode: 'fit',
    label: msg('method.paraboloid-fit'),
    hint: msg('method.paraboloid-fit.hint'),
    slots: [],
    params: [],
  },
  // ---- Circle ----------------------------------------------------------------
  {
    id: 'circle-points',
    kind: 'circle',
    mode: 'pick',
    label: msg('method.circle-points'),
    hint: msg('method.circle-points.hint'),
    slots: [],
    params: [],
    minPicks: 3,
  },
  {
    id: 'circle-plane-cylinder',
    kind: 'circle',
    mode: 'construct',
    label: msg('method.circle-plane-cylinder'),
    hint: msg('method.circle-plane-cylinder.hint'),
    slots: [
      { role: 'plane', label: msg('slot.plane') },
      { role: 'axis', label: msg('slot.cylinder'), kinds: ['cylinder'] },
    ],
    params: [],
  },
  {
    id: 'circle-plane-sphere',
    kind: 'circle',
    mode: 'construct',
    label: msg('method.circle-plane-sphere'),
    hint: msg('method.circle-plane-sphere.hint'),
    slots: [
      { role: 'plane', label: msg('slot.plane') },
      { role: 'point', label: msg('slot.sphere'), kinds: ['sphere'] },
    ],
    params: [],
  },
  {
    id: 'circle-coords',
    kind: 'circle',
    mode: 'construct',
    label: msg('method.circle-coords'),
    hint: msg('method.circle-coords.hint'),
    slots: [],
    params: [
      { key: 'd', label: msg('param.diameter'), unit: 'mm' }, // units-ok: an id
      { key: 'nx', label: msg('param.normalX') },
      { key: 'ny', label: msg('param.normalY') },
      { key: 'nz', label: msg('param.normalZ') },
      ...CENTER_XYZ,
    ],
  },
]

export function methodsForKind(kind: ElementKind): CreationMethod[] {
  return CREATION_METHODS.filter((m) => m.kind === kind)
}

/** Whether a method works on the scan — a fit, a pick, a search over the
 *  mesh — rather than from other elements and typed numbers alone. */
export function needsScan(m: CreationMethod): boolean {
  return m.mode !== 'construct' || m.surface === true
}

/** The methods a kind can be made by with no scan loaded: its constructions
 *  that stand on elements and numbers alone. None for a kind only a fit
 *  makes. */
export function scanFreeMethods(kind: ElementKind): CreationMethod[] {
  return methodsForKind(kind).filter((m) => !needsScan(m))
}

export function creationMethod(kind: ElementKind, id: string): CreationMethod {
  const m = CREATION_METHODS.find((c) => c.kind === kind && c.id === id)
  if (!m) throw new Error(`Unknown creation method "${id}" for ${kind}.`)
  return m
}

/** Zero residual block for picked/constructed geometry. */
const NO_FIT_STATS = { sigma: 0, usedPoints: 0, regionSize: 0 }

/** A plane through `center` facing `normal`, drawn at a share of the
 *  part's size since nothing was measured to give it extents. */
function planeAt(center: Vec3, normal: Vec3, fallbackSize: number) {
  const [basisU, basisV] = orthoBasis(normal)
  const extent = Math.max(fallbackSize * 0.3, 1)
  return {
    kind: 'plane' as const,
    center,
    normal,
    basisU,
    basisV,
    extentU: extent,
    extentV: extent,
  }
}

/** What a construction can find missing in a reference: each a sentence of
 *  its own in the languages, `construct.missing.<this>`. */
type Missing =
  | 'lineOrAxisA' | 'lineOrAxisB' | 'lineOrCylinderAxis' | 'lineOrAxis' | 'line' | 'axisFromCylinder' | 'rotationAxis'
  | 'plane' | 'planeA' | 'planeB' | 'planeC' | 'sourcePlane' | 'zeroAnglePlane'
  | 'pointFromA' | 'pointFromB' | 'pointFromC' | 'pointFromFeature' | 'pointFromPoint'

const need = <T>(v: T | null, what: Missing): T => {
  if (v === null) throw new ConstructionError(msg(`construct.missing.${what}`))
  return v
}

function pointOf(fit: FitData, from: 'A' | 'B' | 'C' | 'Feature' | 'Point'): Vec3 {
  return need(refPoint(fit), `pointFrom${from}`)
}

/** Two planes are "parallel" for construction purposes below this angle. */
const INTERSECT_MIN_ANGLE = 0.2

/** How far a cylinder may lean against a plane before their intersection stops
 *  being reported as a circle. It is an ellipse the moment there is any tilt at
 *  all, but below this the major axis is within 0.4 % of the radius — inside
 *  the noise of any fit — while past it the "circle" would be a lie. */
const SECTION_MAX_TILT = 5

/** `p` dropped square onto the plane. */
function ontoPlane(p: Vec3, pl: PlaneFit): Vec3 {
  return addScaled(p, pl.normal, -dot(sub(p, pl.center), pl.normal))
}

/** `v` turned by `angle` radians about the unit `axis`, right-handed
 *  (Rodrigues). */
function rotateAbout(v: Vec3, axis: Vec3, angle: number): Vec3 {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  return add(add(scale(v, c), scale(cross(axis, v), s)), scale(axis, dot(axis, v) * (1 - c)))
}

/** A plane containing `axis`, facing `normal`, drawn about the point on the
 *  axis nearest `near` and long enough to show the axis's measured length. */
function planeThroughAxis(axis: AxisRef, normal: Vec3, near: Vec3, fallbackSize: number): PlaneFit {
  const center = footOnLine(near, axis.origin, axis.dir)
  const extent = Math.max(fallbackSize * 0.3, 1)
  return {
    kind: 'plane',
    center,
    normal,
    basisU: axis.dir,
    basisV: cross(normal, axis.dir),
    extentU: Math.max(axis.halfLength, extent),
    extentV: extent,
    ...NO_FIT_STATS,
  }
}

/** Where two lines or axes come nearest: the point on each, and the axes,
 *  or `parallel` when they run side by side. Refused, saying so, when they
 *  pass further apart than `maxGap` — two skew lines have no intersection,
 *  and the middle of their nearest approach is not one to put in its place
 *  unasked. */
function nearestApproach(
  fa: FitData,
  fb: FitData,
  maxGap: number,
): { a: AxisRef; b: AxisRef; onA: Vec3; onB: Vec3 } | { parallel: true; a: AxisRef; b: AxisRef } {
  const a = need(refAxis(fa), 'lineOrAxisA')
  const b = need(refAxis(fb), 'lineOrAxisB')
  if (acuteAngle(a.dir, b.dir) < INTERSECT_MIN_ANGLE) return { parallel: true, a, b }
  if (!(maxGap >= 0)) throw new ConstructionError(msg('construct.error.enterGap'))
  const w = sub(a.origin, b.origin)
  const ab = dot(a.dir, b.dir)
  const d = dot(a.dir, w)
  const e = dot(b.dir, w)
  const denom = 1 - ab * ab
  const onA = addScaled(a.origin, a.dir, (ab * e - d) / denom)
  const onB = addScaled(b.origin, b.dir, (e - ab * d) / denom)
  if (len(sub(onA, onB)) > maxGap)
    throw new ConstructionError(msg('construct.error.skew'))
  return { a, b, onA, onB }
}

/**
 * Build the geometry of a constructed element from its already-resolved
 * source geometries and numeric parameters.
 *
 * `fallbackSize` is a model-scale length (the scan's bounding radius) used to
 * give elements with no inherent extent — coordinate planes and points typed
 * in by hand — something sensible to draw.
 *
 * Throws ConstructionError with a user-facing message on degenerate input.
 */
export function evaluateConstruction(
  method: string,
  refs: FitData[],
  params: number[],
  fallbackSize: number,
): FitData {
  switch (method) {
    case 'point-coords':
    case 'point-centroid': {
      const [x, y, z] = params
      if (![x, y, z].every(Number.isFinite))
        throw new ConstructionError(msg(method === 'point-centroid' ? 'construct.error.centroidNotMeasured' : 'construct.error.enterCoordinates'))
      return { kind: 'point', center: [x, y, z], ...NO_FIT_STATS } satisfies PointFit
    }

    case 'point-midpoint': {
      const a = pointOf(refs[0], 'A')
      const b = pointOf(refs[1], 'B')
      return { kind: 'point', center: mid(a, b), ...NO_FIT_STATS } satisfies PointFit
    }

    case 'point-line-plane': {
      const axis = need(refAxis(refs[0]), 'lineOrCylinderAxis')
      const pl = need(refPlane(refs[1]), 'plane')
      // Both are taken as unbounded, as everywhere else here — the pierce point
      // is allowed to sit beyond the measured section of either.
      if (90 - acuteAngle(axis.dir, pl.normal) < INTERSECT_MIN_ANGLE)
        throw new ConstructionError(msg('construct.error.lineParallelPlane'))
      const t = dot(sub(pl.center, axis.origin), pl.normal) / dot(axis.dir, pl.normal)
      return {
        kind: 'point',
        center: addScaled(axis.origin, axis.dir, t),
        ...NO_FIT_STATS,
      } satisfies PointFit
    }

    case 'line-two-points': {
      const a = pointOf(refs[0], 'A')
      const b = pointOf(refs[1], 'B')
      const dir = normalize(sub(b, a))
      if (!dir) throw new ConstructionError(msg('construct.error.pointsCoincide'))
      return {
        kind: 'line',
        center: mid(a, b),
        dir,
        length: len(sub(b, a)),
        ...NO_FIT_STATS,
      } satisfies LineFit
    }

    case 'line-axis': {
      const axis = need(refAxis(refs[0]), 'axisFromCylinder')
      return {
        kind: 'line',
        center: axis.origin,
        dir: axis.dir,
        length: Math.max(axis.halfLength * 2, fallbackSize * 0.1),
        ...NO_FIT_STATS,
      } satisfies LineFit
    }

    case 'line-plane-plane': {
      const pa = need(refPlane(refs[0]), 'planeA')
      const pb = need(refPlane(refs[1]), 'planeB')
      if (acuteAngle(pa.normal, pb.normal) < INTERSECT_MIN_ANGLE)
        throw new ConstructionError(msg('construct.error.planesParallel'))
      const dirRaw = cross(pa.normal, pb.normal)
      const dir = normalize(dirRaw)!
      // A point on both planes: p = (da·(nb×d) + db·(d×na)) / |d|²
      const da = dot(pa.normal, pa.center)
      const db = dot(pb.normal, pb.center)
      const d2 = dot(dirRaw, dirRaw)
      const p = scale(add(scale(cross(pb.normal, dirRaw), da), scale(cross(dirRaw, pa.normal), db)), 1 / d2)
      // Anchor the drawn segment near the measured patches, not at the
      // algebraic point, which can sit anywhere along the line.
      const anchor = footOnLine(mid(pa.center, pb.center), p, dir)
      const length = Math.max(
        Math.max(pa.extentU, pa.extentV, pb.extentU, pb.extentV) * 2,
        fallbackSize * 0.05,
      )
      return { kind: 'line', center: anchor, dir, length, ...NO_FIT_STATS } satisfies LineFit
    }

    case 'plane-three-points': {
      const a = pointOf(refs[0], 'A')
      const b = pointOf(refs[1], 'B')
      const c = pointOf(refs[2], 'C')
      const ab = sub(b, a)
      const ac = sub(c, a)
      const nRaw = cross(ab, ac)
      const span = Math.max(len(ab), len(ac))
      if (span < 1e-9 || len(nRaw) < 1e-6 * span * span)
        throw new ConstructionError(msg('construct.error.pointsCollinear'))
      const normal = normalize(nRaw)!
      const center: Vec3 = [
        (a[0] + b[0] + c[0]) / 3,
        (a[1] + b[1] + c[1]) / 3,
        (a[2] + b[2] + c[2]) / 3,
      ]
      const basisU = normalize(ab)!
      const basisV = cross(normal, basisU)
      let eu = 0
      let ev = 0
      for (const p of [a, b, c]) {
        const r = sub(p, center)
        eu = Math.max(eu, Math.abs(dot(r, basisU)))
        ev = Math.max(ev, Math.abs(dot(r, basisV)))
      }
      const pad = Math.max(eu, ev) * 0.15
      return {
        kind: 'plane',
        center,
        normal,
        basisU,
        basisV,
        extentU: eu + pad,
        extentV: ev + pad,
        ...NO_FIT_STATS,
      } satisfies PlaneFit
    }

    case 'plane-offset': {
      const p = need(refPlane(refs[0]), 'sourcePlane')
      const [offset] = params
      if (!Number.isFinite(offset)) throw new ConstructionError(msg('construct.error.enterOffset'))
      return {
        ...p,
        ...NO_FIT_STATS,
        center: addScaled(p.center, p.normal, offset),
      } satisfies PlaneFit
    }

    case 'plane-midplane': {
      const pa = need(refPlane(refs[0]), 'planeA')
      const pb = need(refPlane(refs[1]), 'planeB')
      // At a right angle the two bisecting planes are equally valid, and the
      // sign alignment below would pick one of them arbitrarily — refuse.
      if (90 - acuteAngle(pa.normal, pb.normal) < INTERSECT_MIN_ANGLE)
        throw new ConstructionError(msg('construct.error.planesPerpendicular'))
      // Opposing faces have opposing normals; align B to A so the average
      // means something either way.
      const nb: Vec3 = dot(pa.normal, pb.normal) < 0 ? scale(pb.normal, -1) : pb.normal
      // The plane every point of which lies as far from A as from B, on
      // opposite sides: na·(x − ca) + nb·(x − cb) = 0. Its centre is the
      // midpoint of the patch centres brought onto it — that midpoint itself
      // lies on it only when the planes are parallel (issue 34).
      const sum = add(pa.normal, nb)
      const normal = normalize(sum)!
      const m = mid(pa.center, pb.center)
      const off = (dot(sum, m) - dot(pa.normal, pa.center) - dot(nb, pb.center)) / Math.hypot(...sum)
      const center = addScaled(m, normal, -off)
      const u = normalize(addScaled(pa.basisU, normal, -dot(pa.basisU, normal)))
      const basisU = u ?? orthoBasis(normal)[0]
      const basisV = cross(normal, basisU)
      return {
        kind: 'plane',
        center,
        normal,
        basisU,
        basisV,
        extentU: Math.max(pa.extentU, pb.extentU),
        extentV: Math.max(pa.extentV, pb.extentV),
        ...NO_FIT_STATS,
      } satisfies PlaneFit
    }

    case 'point-center': {
      return { kind: 'point', center: pointOf(refs[0], 'Feature'), ...NO_FIT_STATS } satisfies PointFit
    }

    case 'point-focus': {
      const p = refs[0]
      if (p.kind !== 'paraboloid') throw new ConstructionError(msg('construct.error.focusNeedsParaboloid'))
      return { kind: 'point', center: focusOf(paraboloidOfFit(p)), ...NO_FIT_STATS } satisfies PointFit
    }

    case 'point-three-planes': {
      const [a, b, c] = [0, 1, 2].map((i) => need(refPlane(refs[i]), (['planeA', 'planeB', 'planeC'] as const)[i]))
      for (const [x, y, nx, ny] of [[a, b, 'A', 'B'], [a, c, 'A', 'C'], [b, c, 'B', 'C']] as const) {
        if (acuteAngle(x.normal, y.normal) < INTERSECT_MIN_ANGLE)
          throw new ConstructionError(msg('construct.error.twoPlanesParallel', { a: nx, b: ny }))
      }
      const bc = cross(b.normal, c.normal)
      const det = dot(a.normal, bc)
      // Each pair crosses, but all three may share one line: then they meet
      // along it, not at a point.
      if (Math.abs(det) < Math.sin((INTERSECT_MIN_ANGLE * Math.PI) / 180))
        throw new ConstructionError(msg('construct.error.planesShareLine'))
      const [da, db, dc] = [a, b, c].map((q) => dot(q.normal, q.center))
      const center = scale(add(add(scale(bc, da), scale(cross(c.normal, a.normal), db)), scale(cross(a.normal, b.normal), dc)), 1 / det)
      return { kind: 'point', center, ...NO_FIT_STATS } satisfies PointFit
    }

    case 'point-line-line': {
      const near = nearestApproach(refs[0], refs[1], params[0])
      if ('parallel' in near) throw new ConstructionError(msg('construct.error.linesParallel'))
      return { kind: 'point', center: mid(near.onA, near.onB), ...NO_FIT_STATS } satisfies PointFit
    }

    case 'point-project': {
      const point = pointOf(refs[0], 'Point')
      const pl = need(refPlane(refs[1]), 'plane')
      return { kind: 'point', center: ontoPlane(point, pl), ...NO_FIT_STATS } satisfies PointFit
    }

    case 'line-plane-point': {
      const pl = need(refPlane(refs[0]), 'plane')
      const point = pointOf(refs[1], 'Point')
      const foot = ontoPlane(point, pl)
      // Drawn from the point down to the plane, and a little past both.
      const span = len(sub(point, foot))
      return {
        kind: 'line',
        center: mid(point, foot),
        dir: pl.normal,
        length: Math.max(span * 1.2, fallbackSize * 0.1),
        ...NO_FIT_STATS,
      } satisfies LineFit
    }

    case 'line-project': {
      const axis = need(refAxis(refs[0]), 'lineOrAxis')
      const pl = need(refPlane(refs[1]), 'plane')
      const along = sub(axis.dir, scale(pl.normal, dot(axis.dir, pl.normal)))
      if (len(along) < Math.sin((INTERSECT_MIN_ANGLE * Math.PI) / 180))
        throw new ConstructionError(msg('construct.error.lineSquareProjects'))
      return {
        kind: 'line',
        center: ontoPlane(axis.origin, pl),
        dir: normalize(along)!,
        length: Math.max(axis.halfLength * 2 * len(along), fallbackSize * 0.1),
        ...NO_FIT_STATS,
      } satisfies LineFit
    }

    case 'line-coords': {
      const [dx, dy, dz, px, py, pz, length] = params
      if (![dx, dy, dz, px, py, pz].every(Number.isFinite))
        throw new ConstructionError(msg('construct.error.enterLine'))
      const dir = normalize([dx, dy, dz])
      if (!dir) throw new ConstructionError(msg('construct.error.zeroDirection'))
      return {
        kind: 'line',
        center: [px, py, pz],
        dir,
        length: Number.isFinite(length) && length > 0 ? length : fallbackSize * 0.3,
        ...NO_FIT_STATS,
      } satisfies LineFit
    }

    case 'plane-offset-point': {
      const pl = need(refPlane(refs[0]), 'plane')
      const point = pointOf(refs[1], 'Point')
      // The source's patch, slid along its normal to the point.
      return {
        ...pl,
        ...NO_FIT_STATS,
        center: addScaled(pl.center, pl.normal, dot(sub(point, pl.center), pl.normal)),
      } satisfies PlaneFit
    }

    case 'plane-line-point': {
      const axis = need(refAxis(refs[0]), 'lineOrAxis')
      const point = pointOf(refs[1], 'Point')
      return { ...planeAt(point, axis.dir, fallbackSize), ...NO_FIT_STATS } satisfies PlaneFit
    }

    case 'plane-angle': {
      const axis = need(refAxis(refs[0]), 'rotationAxis')
      const pl = need(refPlane(refs[1]), 'zeroAnglePlane')
      const [deg] = params
      if (!Number.isFinite(deg)) throw new ConstructionError(msg('construct.error.enterAngle'))
      // At 0°: the plane through the axis whose normal is the zero plane's,
      // less its part along the axis — the zero plane itself when the axis
      // lies in it. Undefined when the axis stands square to that plane.
      const zero = normalize(sub(pl.normal, scale(axis.dir, dot(pl.normal, axis.dir))))
      if (!zero || acuteAngle(axis.dir, pl.normal) < INTERSECT_MIN_ANGLE)
        throw new ConstructionError(msg('construct.error.axisSquareZeroPlane'))
      return planeThroughAxis(axis, rotateAbout(zero, axis.dir, (deg * Math.PI) / 180), pl.center, fallbackSize)
    }

    case 'plane-line-plane': {
      const axis = need(refAxis(refs[0]), 'line')
      const pl = need(refPlane(refs[1]), 'plane')
      const normal = normalize(cross(axis.dir, pl.normal))
      if (!normal || acuteAngle(axis.dir, pl.normal) < INTERSECT_MIN_ANGLE)
        throw new ConstructionError(msg('construct.error.lineSquarePlane'))
      return planeThroughAxis(axis, normal, pl.center, fallbackSize)
    }

    case 'plane-two-lines': {
      const near = nearestApproach(refs[0], refs[1], params[0])
      if ('parallel' in near) {
        // Parallel lines span the plane between them, unless they are one.
        const across = sub(near.b.origin, near.a.origin)
        const off = sub(across, scale(near.a.dir, dot(across, near.a.dir)))
        const normal = normalize(cross(near.a.dir, off))
        if (!normal || len(off) < 1e-6 * Math.max(1, fallbackSize))
          throw new ConstructionError(msg('construct.error.linesAreOne'))
        return planeThroughAxis(near.a, normal, mid(near.a.origin, near.b.origin), fallbackSize)
      }
      const normal = normalize(cross(near.a.dir, near.b.dir))!
      return planeThroughAxis({ ...near.a, origin: mid(near.onA, near.onB) }, normal, mid(near.onA, near.onB), fallbackSize)
    }

    case 'plane-tangent-sphere': {
      const sphere = refs[0]
      if (sphere.kind !== 'sphere') throw new ConstructionError(msg('construct.error.missingSphere'))
      const toward = normalize(sub(pointOf(refs[1], 'Point'), sphere.center))
      if (!toward) throw new ConstructionError(msg('construct.error.pointAtSphereCentre'))
      return {
        ...planeAt(addScaled(sphere.center, toward, sphere.radius), toward, Math.max(fallbackSize, sphere.radius * 2)),
        ...NO_FIT_STATS,
      } satisfies PlaneFit
    }

    case 'plane-tangent-cylinder': {
      const cyl = refs[0]
      if (cyl.kind !== 'cylinder') throw new ConstructionError(msg('construct.error.missingCylinder'))
      const point = pointOf(refs[1], 'Point')
      const foot = footOnLine(point, cyl.center, cyl.axis)
      const toward = normalize(sub(point, foot))
      if (!toward) throw new ConstructionError(msg('construct.error.pointOnCylinderAxis'))
      const axis = { origin: addScaled(cyl.center, toward, cyl.radius), dir: cyl.axis, halfLength: cyl.length / 2 }
      return planeThroughAxis(axis, toward, addScaled(foot, toward, cyl.radius), fallbackSize)
    }

    case 'plane-coords': {
      const [nx, ny, nz, px, py, pz] = params
      if (![nx, ny, nz, px, py, pz].every(Number.isFinite))
        throw new ConstructionError(msg('construct.error.enterPlane'))
      const normal = normalize([nx, ny, nz])
      if (!normal) throw new ConstructionError(msg('construct.error.zeroNormal'))
      return {
        ...planeAt([px, py, pz], normal, fallbackSize),
        ...NO_FIT_STATS,
      } satisfies PlaneFit
    }

    case 'plane-symmetry': {
      const [nx, ny, nz, px, py, pz, rms, matched, sampled] = params
      if (![nx, ny, nz, px, py, pz].every(Number.isFinite))
        throw new ConstructionError(msg('construct.error.findSymmetryFirst'))
      const normal = normalize([nx, ny, nz])
      if (!normal) throw new ConstructionError(msg('construct.error.symmetryNoDirection'))
      return {
        ...planeAt([px, py, pz], normal, fallbackSize),
        // The mirror registration's residual stands where a fit's sigma
        // does: how far the part is from symmetric about this plane, over
        // the samples that found their mirror image on the scan.
        sigma: Number.isFinite(rms) ? rms : 0,
        usedPoints: Number.isFinite(matched) ? matched : 0,
        regionSize: Number.isFinite(sampled) ? sampled : 0,
      } satisfies PlaneFit
    }

    case 'circle-plane-cylinder': {
      const pl = need(refPlane(refs[0]), 'plane')
      const cyl = refs[1]
      if (cyl.kind !== 'cylinder')
        throw new ConstructionError(msg('construct.error.secondMustBeCylinder'))
      const tilt = acuteAngle(cyl.axis, pl.normal)
      if (90 - tilt < INTERSECT_MIN_ANGLE)
        throw new ConstructionError(msg('construct.error.cylinderParallelPlane'))
      if (tilt > SECTION_MAX_TILT)
        throw new ConstructionError(msg('construct.error.cylinderLeans', { tilt: tilt.toFixed(1) }))
      const t = dot(sub(pl.center, cyl.center), pl.normal) / dot(cyl.axis, pl.normal)
      return {
        kind: 'circle',
        center: addScaled(cyl.center, cyl.axis, t),
        normal: pl.normal,
        radius: cyl.radius,
        ...NO_FIT_STATS,
      } satisfies CircleFit
    }

    case 'circle-plane-sphere': {
      const pl = need(refPlane(refs[0]), 'plane')
      const sph = refs[1]
      if (sph.kind !== 'sphere')
        throw new ConstructionError(msg('construct.error.secondMustBeSphere'))
      const d = dot(sub(sph.center, pl.center), pl.normal)
      if (Math.abs(d) >= sph.radius) {
        throw new ConstructionError(msg(Math.abs(d) - sph.radius < sph.radius * 1e-6 ? 'construct.error.planeTouchesSphere' : 'construct.error.planeMissesSphere'))
      }
      return {
        kind: 'circle',
        center: addScaled(sph.center, pl.normal, -d),
        normal: pl.normal,
        radius: Math.sqrt(sph.radius * sph.radius - d * d),
        ...NO_FIT_STATS,
      } satisfies CircleFit
    }

    case 'circle-coords': {
      const [d, nx, ny, nz, cx, cy, cz] = params
      if (![d, nx, ny, nz, cx, cy, cz].every(Number.isFinite))
        throw new ConstructionError(msg('construct.error.enterCircle'))
      if (!(d > 0)) throw new ConstructionError(msg('construct.error.diameterPositive'))
      const normal = normalize([nx, ny, nz])
      if (!normal) throw new ConstructionError(msg('construct.error.zeroNormal'))
      return {
        kind: 'circle',
        center: [cx, cy, cz],
        normal,
        radius: d / 2,
        ...NO_FIT_STATS,
      } satisfies CircleFit
    }

    default:
      throw new ConstructionError(msg('construct.error.unknown', { method }))
  }
}

/** "Midpoint of Sphere 1 and Point 2" — for the panel and the text report,
 *  its lengths in `units` (a position's coordinates bare). */
export function describeConstruction(
  method: string,
  refNames: readonly Words[],
  params: number[],
  units: DisplayUnits = 'mm',
): Message {
  const [a, b, c] = refNames
  const bare = (v: number): string => fmtLen(v, units, 3, { bare: true })
  const at = (vs: number[]): string => `(${vs.map(bare).join(', ')})`
  const direction = (vs: number[]): string => vs.map((v) => v.toFixed(3)).join(', ')
  switch (method) {
    case 'point-coords':
      return msg('construct.is.point-coords', { at: at(params) })
    case 'point-centroid':
      return msg('construct.is.point-centroid', { at: at(params) })
    case 'point-midpoint':
      return msg('construct.is.point-midpoint', { a, b })
    case 'point-line-plane':
      return msg('construct.is.point-line-plane', { a, b })
    case 'line-two-points':
      return msg('construct.is.line-two-points', { a, b })
    case 'line-axis':
      return msg('construct.is.line-axis', { a })
    case 'line-plane-plane':
      return msg('construct.is.line-plane-plane', { a, b })
    case 'plane-three-points':
      return msg('construct.is.plane-three-points', { a, b, c })
    case 'plane-offset':
      return msg('construct.is.plane-offset', { offset: fmtLen(params[0], units, 3), a })
    case 'plane-midplane':
      return msg('construct.is.plane-midplane', { a, b })
    case 'point-center':
      return msg('construct.is.point-center', { a })
    case 'point-focus':
      return msg('construct.is.point-focus', { a })
    case 'point-three-planes':
      return msg('construct.is.point-three-planes', { a, b, c })
    case 'point-line-line':
      return msg('construct.is.point-line-line', { a, b, gap: fmtLen(params[0], units, 3) })
    case 'point-project':
    case 'line-project':
      return msg('construct.is.project', { a, b })
    case 'line-plane-point':
      return msg('construct.is.line-plane-point', { a, b })
    case 'line-coords':
      return msg('construct.is.line-coords', { dir: direction(params.slice(0, 3)), at: at(params.slice(3, 6)) })
    case 'plane-offset-point':
      return msg('construct.is.plane-offset-point', { a, b })
    case 'plane-line-point':
      return msg('construct.is.plane-line-point', { a, b })
    case 'plane-angle':
      return msg('construct.is.plane-angle', { angle: params[0], a, b })
    case 'plane-line-plane':
      return msg('construct.is.plane-line-plane', { a, b })
    case 'plane-two-lines':
      return msg('construct.is.plane-two-lines', { a, b })
    case 'plane-tangent-sphere':
    case 'plane-tangent-cylinder':
      return msg('construct.is.plane-tangent', { a, b })
    case 'plane-coords':
      return msg('construct.is.plane-coords', { normal: direction(params.slice(0, 3)), at: at(params.slice(3)) })
    case 'plane-symmetry': {
      const [, , , , , , rms, matched, sampled] = params
      return Number.isFinite(rms) && Number.isFinite(matched)
        ? msg('construct.is.plane-symmetry.fit', { rms: fmtLen(rms, units, 4), matched, sampled })
        : msg('construct.is.plane-symmetry')
    }
    case 'circle-plane-cylinder':
    case 'circle-plane-sphere':
      return msg('construct.is.circle-plane', { a, b })
    case 'circle-coords':
      return msg('construct.is.circle-coords', { d: fmtLen(params[0], units, 3), normal: direction(params.slice(1, 4)), at: at(params.slice(4)) })
    default:
      return msg('construct.is.other', { method })
  }
}
