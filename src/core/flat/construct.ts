// SPDX-License-Identifier: AGPL-3.0-only
// How flat elements come to be: picked point by point, or constructed from
// existing elements. The method table is what the panel's UI is generated
// from, the evaluator is what the store re-runs when a source element moves —
// the same shape as elements/construct.ts, cut down to the flat kinds.

import { msg, type Message } from '../../i18n'
import { FitError } from '../fit/errors'
import {
  fitArcPoints,
  fitArcRegion,
  fitCirclePoints,
  fitCircleRegion,
  fitLinePoints,
  fitLineRegion,
  flatPoint,
  withFlatCircleZone,
} from './fit'
import { flatRefLine, flatRefPoint, type FlatRefRole } from './refs'
import { fitSplinePoints } from './spline'
import type { FlatFit, FlatElementKind, Vec2 } from './types'
import { cross2, mid2, sub2 } from './vec2'

export interface FlatMethod {
  id: string
  kind: FlatElementKind
  /** How the geometry is collected: `pick` takes clicks on the image and fits
   *  once there are enough, `seed` takes one click on a detected edge and
   *  grows the fit along it from there (the 2D twin of the 3D fit from a
   *  click — see flat/grow.ts), `edge` takes dragged regions and consumes the
   *  detected edge points inside them, `construct` assembles from other
   *  elements. Seed and edge picks flow through the same draft — the
   *  collected points ARE the picks, there are just very many of them.
   *  Which method a kind's button opens with is flatDefaultMethod's. */
  mode: 'pick' | 'seed' | 'edge' | 'construct'
  label: Message
  /** One line for the creation UI. */
  hint: Message
  minPicks?: number
  slots?: { role: FlatRefRole; label: Message }[]
  /** A construction that takes any number of references past its slots:
   *  more of the last slot's role, labelled with their number —
   *  "Center 4", "Center 5". The slots are the least it is built from. */
  repeat?: { label: (no: number) => Message }
}

const center = (no: number): Message => msg('flat.slot.center', { no })

export const FLAT_METHODS: readonly FlatMethod[] = [
  {
    id: 'flat-point-pick',
    kind: 'point',
    mode: 'pick',
    label: msg('flat.method.point-pick'),
    hint: msg('flat.method.point-pick.hint'),
    minPicks: 1,
  },
  {
    id: 'flat-point-midpoint',
    kind: 'point',
    mode: 'construct',
    label: msg('flat.method.point-midpoint'),
    hint: msg('flat.method.point-midpoint.hint'),
    slots: [
      { role: 'point', label: msg('dim.slot.from') },
      { role: 'point', label: msg('dim.slot.to') },
    ],
  },
  {
    id: 'flat-point-intersect',
    kind: 'point',
    mode: 'construct',
    label: msg('flat.method.point-intersect'),
    hint: msg('flat.method.point-intersect.hint'),
    slots: [
      { role: 'line', label: msg('flat.slot.lineA') },
      { role: 'line', label: msg('flat.slot.lineB') },
    ],
  },
  {
    id: 'flat-point-center',
    kind: 'point',
    mode: 'construct',
    label: msg('flat.method.point-center'),
    hint: msg('flat.method.point-center.hint'),
    slots: [{ role: 'point', label: msg('dim.slot.from') }],
  },
  {
    id: 'flat-line-pick',
    kind: 'line',
    mode: 'pick',
    label: msg('flat.method.throughPoints'),
    hint: msg('flat.method.line-pick.hint'),
    minPicks: 2,
  },
  {
    id: 'flat-line-seed',
    kind: 'line',
    mode: 'seed',
    label: msg('flat.method.fitToEdge'),
    hint: msg('flat.method.line-seed.hint'),
    minPicks: 4,
  },
  {
    id: 'flat-line-edge',
    kind: 'line',
    mode: 'edge',
    label: msg('flat.method.edgeRegion'),
    hint: msg('flat.method.line-edge.hint'),
    minPicks: 8,
  },
  {
    id: 'flat-circle-pick',
    kind: 'circle',
    mode: 'pick',
    label: msg('flat.method.throughPoints'),
    hint: msg('flat.method.circle-pick.hint'),
    minPicks: 3,
  },
  {
    id: 'flat-circle-seed',
    kind: 'circle',
    mode: 'seed',
    label: msg('flat.method.fitToEdge'),
    hint: msg('flat.method.circle-seed.hint'),
    minPicks: 6,
  },
  {
    id: 'flat-circle-edge',
    kind: 'circle',
    mode: 'edge',
    label: msg('flat.method.edgeRegion'),
    hint: msg('flat.method.circle-edge.hint'),
    minPicks: 12,
  },
  {
    id: 'flat-circle-centers',
    kind: 'circle',
    mode: 'construct',
    label: msg('flat.method.circle-centers'),
    hint: msg('flat.method.circle-centers.hint'),
    slots: [
      { role: 'point', label: center(1) },
      { role: 'point', label: center(2) },
      { role: 'point', label: center(3) },
    ],
    repeat: { label: center },
  },
  {
    id: 'flat-arc-pick',
    kind: 'arc',
    mode: 'pick',
    label: msg('flat.method.throughPoints'),
    hint: msg('flat.method.arc-pick.hint'),
    minPicks: 3,
  },
  {
    id: 'flat-arc-edge',
    kind: 'arc',
    mode: 'edge',
    label: msg('flat.method.edgeRegion'),
    hint: msg('flat.method.arc-edge.hint'),
    minPicks: 12,
  },
  {
    id: 'flat-spline-pick',
    kind: 'spline',
    mode: 'pick',
    label: msg('flat.method.spline-pick'),
    hint: msg('flat.method.spline-pick.hint'),
    minPicks: 2,
  },
]

/** What a spline's picks carry besides where they are: the tangent handle
 *  set at each point (an offset from the point, or null for an automatic
 *  tangent) and whether the curve closes on itself. */
export interface SplinePickOptions {
  tangents?: readonly (Vec2 | null)[]
  closed?: boolean
  /** An image pixel's size in the points' units — the region fits' floor
   *  on what counts as scatter. 1 (the points in pixels) by default. */
  pixel?: number
}

export function flatMethodsForKind(kind: FlatElementKind): FlatMethod[] {
  return FLAT_METHODS.filter((m) => m.kind === kind)
}

/** The method a kind's button opens with. On the scanned image, picking by
 *  hand — the first method listed — since a hand pick is right wherever the
 *  edge detector is not. On a section the cut is one clean chain and every
 *  edge is detected by construction, so a line or a circle opens with the
 *  fit to edge: one click per side and per bore is how a section is
 *  measured. */
export function flatDefaultMethod(kind: FlatElementKind, onSection: boolean): string {
  const methods = flatMethodsForKind(kind)
  if (onSection) {
    const seed = methods.find((m) => m.mode === 'seed')
    if (seed) return seed.id
  }
  return methods[0].id
}

export function flatMethod(id: string): FlatMethod {
  const m = FLAT_METHODS.find((x) => x.id === id)
  if (!m) throw new Error(`Unknown flat method "${id}".`)
  return m
}

/** The label of reference slot `i` of a construction — past its slots, a
 *  repeating one's next: "Center 4". */
export function flatSlotLabel(m: FlatMethod, i: number): Message {
  const slots = m.slots ?? []
  return i < slots.length ? slots[i].label : (m.repeat?.label(i + 1) ?? msg('flat.slot.reference', { no: i + 1 }))
}

/** The role reference slot `i` of a construction takes — past its slots,
 *  a repeating one's last. Null where there is no such slot. */
export function flatSlotRole(m: FlatMethod, i: number): FlatRefRole | null {
  const slots = m.slots ?? []
  if (i < slots.length) return slots[i].role
  return m.repeat && slots.length > 0 ? slots[slots.length - 1].role : null
}

/** A construction's references as its draft keeps them: a repeating one's
 *  close up when one is taken out — the centres after it move up a slot —
 *  and never run short of its least. A fixed one's stay where they are. */
export function flatConstructRefs(m: FlatMethod, refs: readonly (number | null)[]): (number | null)[] {
  if (!m.repeat) return [...refs]
  const n = m.slots?.length ?? 0
  const kept = refs.filter((r): r is number => r !== null)
  return kept.length >= n ? kept : [...kept, ...new Array<null>(n - kept.length).fill(null)]
}

/** Whether a method's picks are edge points collected off the detected
 *  chains — by a click that grows along them or a region that takes them
 *  in — rather than points placed by hand: thousands of them, drawn as a
 *  cloud, cleared as one. */
export function collectsEdgePoints(m: FlatMethod): boolean {
  return m.mode === 'seed' || m.mode === 'edge'
}

/** Fit a pick-mode method from its collected points. `spline`'s tangents
 *  and closing are read by the spline method alone, its pixel by the
 *  region fits. */
export function evaluateFlatPicks(
  methodId: string,
  points: readonly Vec2[],
  spline: SplinePickOptions = {},
): FlatFit {
  switch (methodId) {
    case 'flat-spline-pick':
      return fitSplinePoints(
        points,
        points.map((_, i) => spline.tangents?.[i] ?? null),
        spline.closed ?? false,
      )
    case 'flat-point-pick': {
      if (points.length < 1) throw new FitError(msg('flat.error.clickPoint'))
      return flatPoint(points[points.length - 1])
    }
    // A click's grown points are the straight or round stretch itself, so
    // the plain least squares is the fit — the growing did the choosing.
    case 'flat-line-pick':
    case 'flat-line-seed':
      return fitLinePoints(points)
    case 'flat-circle-pick':
    case 'flat-circle-seed':
      return withFlatCircleZone(fitCirclePoints(points), points)
    case 'flat-arc-pick':
      return withFlatCircleZone(fitArcPoints(points), points)
    case 'flat-line-edge':
      return fitLineRegion(points, spline.pixel)
    case 'flat-circle-edge':
      return fitCircleRegion(points, spline.pixel)
    case 'flat-arc-edge':
      return fitArcRegion(points, spline.pixel)
    default:
      throw new Error(`"${methodId}" is not a pick method.`)
  }
}

/**
 * Evaluate a construction from its already-resolved references, in slot
 * order. Throws FitError with a user-facing message when the construction is
 * degenerate — the caller shows it and keeps the draft open.
 */
export function evaluateFlatConstruction(methodId: string, refs: readonly FlatFit[]): FlatFit {
  switch (methodId) {
    case 'flat-point-midpoint': {
      const a = flatRefPoint(refs[0])
      const b = flatRefPoint(refs[1])
      if (!a || !b) throw new FitError(msg('flat.error.bothPoints'))
      return flatPoint(mid2(a, b))
    }
    case 'flat-point-intersect': {
      const a = flatRefLine(refs[0])
      const b = flatRefLine(refs[1])
      if (!a || !b) throw new FitError(msg('flat.error.bothLines'))
      const denom = cross2(a.dir, b.dir)
      // sin of the angle between unit directions — parallel lines never meet.
      if (Math.abs(denom) < 1e-9) {
        throw new FitError(msg('flat.error.parallel'))
      }
      const t = cross2(sub2(b.origin, a.origin), b.dir) / denom
      return flatPoint([a.origin[0] + t * a.dir[0], a.origin[1] + t * a.dir[1]])
    }
    case 'flat-point-center': {
      const p = flatRefPoint(refs[0])
      if (!p) throw new FitError(msg('flat.error.onePoint'))
      return flatPoint(p)
    }
    // A bolt circle: the circle fit through the centres, so its form is how
    // far the holes stray from one pitch circle.
    case 'flat-circle-centers': {
      const points = refs.map(flatRefPoint)
      if (points.some((p) => p === null)) throw new FitError(msg('flat.error.everyPoint'))
      if (points.length < 3) throw new FitError(msg('flat.error.threeCenters'))
      return fitCirclePoints(points as Vec2[])
    }
    default:
      throw new Error(`"${methodId}" is not a construction.`)
  }
}
