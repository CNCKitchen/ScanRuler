// SPDX-License-Identifier: AGPL-3.0-only
// Measurements made between elements. The types follow the standard
// metrology reduction (see elements/refs.ts): every element acts as a point,
// an axis or a plane, and each dimension type says which of those roles its
// slots take. A dimension stores only element ids, so its value is worked out
// again from the elements' current geometry, and a reference gone degenerate
// reads as invalid instead of vanishing.
//
// Two families share the machinery. A *dimension* reads a number off the
// part — a distance, an angle, a diameter. A *tolerance* checks a GD&T
// characteristic — how flat a face is, how parallel it lies to a datum — and
// is evaluated in core/tolerances. Both are drafted, listed, drawn, saved and
// reported the same way; the family only decides which editor a type is
// offered in, and keeps a viewport click from carrying a draft across.

import type { ElementKind, FitBase, FitData, PlaneFit, Vec3 } from './types'
import {
  EXTENT_MARGIN,
  refAxis,
  refPlane,
  refPoint,
  roleOf,
  slotTakes,
  type SlotRoles,
} from './elements/refs'
import { hasDiameter } from './elements/assumed'
import { TOLERANCE_TYPES, evaluateTolerance, sentences, type ToleranceOptions } from './tolerances'
import { english, msg, type Message, type Words } from '../i18n'
import { fmtLen, fromDisplay, lengthDecimals, unitWord, type DisplayUnits } from './units'
import {
  acuteAngle,
  add,
  addScaled,
  angleBetween,
  closestBetweenLines,
  cross,
  dot,
  footOnLine,
  len,
  mid,
  normalize,
  paramOnLine,
  scale,
  sub,
} from './vec'

export type DimensionFamily = 'dimension' | 'tolerance'

export type DimensionGroup =
  | 'distance'
  | 'angle'
  | 'size'
  | 'form'
  | 'orientation'
  | 'location'

/** How a point–point distance between two spheres is anchored. */
export type SphereAnchor = 'center' | 'gap' | 'span'

/** The unit a type's value is in, which is also how a limit on it reads: a
 *  length, held in millimetres and shown in the display units, or degrees. */
export type DimensionUnit = 'mm' | '°'

export interface DimensionTypeInfo {
  id: string
  family: DimensionFamily
  group: DimensionGroup
  label: Message
  /** What a new one is called: "Distance 3", "Flatness 1" — said in the
   *  language on screen as the name is made, and the person's own from then. */
  stem: Message
  unit: DimensionUnit
  /** What the value means, for the creation UI. */
  hint: Message
  slots: (SlotRoles & { label: Message })[]
}

/** The name-counter key of a type: one counter per stem, so a renamed type
 *  still numbers on from where its kind left off. The stem's English,
 *  whatever the names are made in — projects keep their counters under it —
 *  and lower-cased because the first two were saved under the group names. */
export const stemKey = (info: DimensionTypeInfo): string => english(info.stem).toLowerCase()

const DIMENSIONS: readonly DimensionTypeInfo[] = [
  {
    id: 'dist-point-point',
    family: 'dimension',
    group: 'distance',
    label: msg('dim.type.dist-point-point'),
    stem: msg('dim.stem.distance'),
    unit: 'mm', // units-ok: the value's kind, an id — printed through unitWord
    hint: msg('dim.type.dist-point-point.hint'),
    slots: [
      { roles: ['point'], label: msg('dim.slot.from') },
      { roles: ['point'], label: msg('dim.slot.to') },
    ],
  },
  {
    id: 'dist-point-axis',
    family: 'dimension',
    group: 'distance',
    label: msg('dim.type.dist-point-axis'),
    stem: msg('dim.stem.distance'),
    unit: 'mm', // units-ok: the value's kind, an id — printed through unitWord
    hint: msg('dim.type.dist-point-axis.hint'),
    slots: [
      { roles: ['point'], label: msg('kind.point') },
      { roles: ['axis'], label: msg('dim.slot.axis') },
    ],
  },
  {
    id: 'dist-point-plane',
    family: 'dimension',
    group: 'distance',
    label: msg('dim.type.dist-point-plane'),
    stem: msg('dim.stem.distance'),
    unit: 'mm', // units-ok: the value's kind, an id — printed through unitWord
    hint: msg('dim.type.dist-point-plane.hint'),
    slots: [
      { roles: ['point'], label: msg('kind.point') },
      { roles: ['plane'], label: msg('kind.plane') },
    ],
  },
  {
    id: 'dist-axis-axis',
    family: 'dimension',
    group: 'distance',
    label: msg('dim.type.dist-axis-axis'),
    stem: msg('dim.stem.distance'),
    unit: 'mm', // units-ok: the value's kind, an id — printed through unitWord
    hint: msg('dim.type.dist-axis-axis.hint'),
    slots: [
      { roles: ['axis'], label: msg('dim.slot.axisA') },
      { roles: ['axis'], label: msg('dim.slot.axisB') },
    ],
  },
  {
    id: 'dist-axis-plane',
    family: 'dimension',
    group: 'distance',
    label: msg('dim.type.dist-axis-plane'),
    stem: msg('dim.stem.distance'),
    unit: 'mm', // units-ok: the value's kind, an id — printed through unitWord
    hint: msg('dim.type.dist-axis-plane.hint'),
    slots: [
      { roles: ['axis'], label: msg('dim.slot.axis') },
      { roles: ['plane'], label: msg('kind.plane') },
    ],
  },
  {
    id: 'dist-plane-plane',
    family: 'dimension',
    group: 'distance',
    label: msg('dim.type.dist-plane-plane'),
    stem: msg('dim.stem.distance'),
    unit: 'mm', // units-ok: the value's kind, an id — printed through unitWord
    hint: msg('dim.type.dist-plane-plane.hint'),
    slots: [
      { roles: ['plane'], label: msg('dim.slot.from') },
      { roles: ['plane'], label: msg('dim.slot.to') },
    ],
  },
  {
    id: 'angle-axis-axis',
    family: 'dimension',
    group: 'angle',
    label: msg('dim.type.angle-axis-axis'),
    stem: msg('dim.stem.angle'),
    unit: '°',
    hint: msg('dim.type.angle-axis-axis.hint'),
    slots: [
      { roles: ['axis'], label: msg('dim.slot.axisA') },
      { roles: ['axis'], label: msg('dim.slot.axisB') },
    ],
  },
  {
    id: 'angle-axis-plane',
    family: 'dimension',
    group: 'angle',
    label: msg('dim.type.angle-axis-plane'),
    stem: msg('dim.stem.angle'),
    unit: '°',
    hint: msg('dim.type.angle-axis-plane.hint'),
    slots: [
      { roles: ['axis'], label: msg('dim.slot.axis') },
      { roles: ['plane'], label: msg('kind.plane') },
    ],
  },
  {
    id: 'angle-plane-plane',
    family: 'dimension',
    group: 'angle',
    label: msg('dim.type.angle-plane-plane'),
    stem: msg('dim.stem.angle'),
    unit: '°',
    hint: msg('dim.type.angle-plane-plane.hint'),
    slots: [
      { roles: ['plane'], label: msg('dim.slot.planeA') },
      { roles: ['plane'], label: msg('dim.slot.planeB') },
    ],
  },
  {
    id: 'size-diameter',
    family: 'dimension',
    group: 'size',
    label: msg('dim.type.size-diameter'),
    stem: msg('dim.stem.diameter'),
    unit: 'mm', // units-ok: the value's kind, an id — printed through unitWord
    hint: msg('dim.type.size-diameter.hint'),
    slots: [{ roles: ['point', 'axis'], kinds: ['sphere', 'cylinder', 'circle'], label: msg('dim.slot.feature') }],
  },
]

/** Every type of both families, dimensions first. The tolerance family
 *  lives in core/tolerances, which imports only types from here. */
export function dimensionTypes(): readonly DimensionTypeInfo[] {
  return [...DIMENSIONS, ...TOLERANCE_TYPES]
}

/** The dimension family's types alone — what the dimension editor offers. */
export const DIMENSION_TYPES: readonly DimensionTypeInfo[] = DIMENSIONS

export function dimensionTypeInfo(id: string): DimensionTypeInfo {
  const info = dimensionTypes().find((t) => t.id === id)
  if (!info) throw new Error(`Unknown dimension type "${id}".`)
  return info
}

/**
 * Fit a selection (element kinds, in pick order) into a type's slots: the
 * slot index each selection lands in, or null when there is no way to seat
 * them all. A sub-assignment test, since a half-built draft holds one.
 *
 * A kind can play more than one role — a circle is a point and an axis — so
 * this is a small matching rather than a multiset test. Each selection tries
 * the slots that take the role it plays by default first, so a circle clicked
 * into a Point – Axis draft is the point unless only the axis slot is open.
 */
function seatSelection(info: DimensionTypeInfo, kinds: readonly ElementKind[]): number[] | null {
  if (kinds.length > info.slots.length) return null
  const taken = new Array<boolean>(info.slots.length).fill(false)
  const seats: number[] = []
  const place = (i: number): boolean => {
    if (i === kinds.length) return true
    const kind = kinds[i]
    const preferred = roleOf(kind)
    const order = info.slots
      .map((slot, s) => ({ slot, s }))
      .filter(({ slot, s }) => !taken[s] && slotTakes(slot, kind))
      .sort((a, b) => Number(b.slot.roles.includes(preferred)) - Number(a.slot.roles.includes(preferred)))
    for (const { s } of order) {
      taken[s] = true
      seats[i] = s
      if (place(i + 1)) return true
      taken[s] = false
    }
    return false
  }
  return place(0) ? seats : null
}

/**
 * The type a draft should be on, given what the user has actually selected.
 * Keeps the current type whenever the selection still fits it; otherwise
 * switches to one that takes the selection, never leaving the current family
 * and staying in the current group where possible. A single off-role pick
 * lands on the type of the group whose every slot takes it ("first select a
 * plane" → Plane – Plane) as the least committed guess — the second pick
 * re-resolves against both, so the guess never traps the user.
 */
export function resolveDimensionType(currentType: string, kinds: readonly ElementKind[]): string {
  const current = dimensionTypeInfo(currentType)
  if (seatSelection(current, kinds)) return currentType
  const candidates = dimensionTypes().filter(
    (t) => t.family === current.family && seatSelection(t, kinds) !== null,
  )
  if (candidates.length === 0) return currentType
  const pool = candidates.some((t) => t.group === current.group)
    ? candidates.filter((t) => t.group === current.group)
    : candidates
  const homogeneous =
    kinds.length === 1 && pool.find((t) => t.slots.every((s) => slotTakes(s, kinds[0])))
  return (homogeneous || pool[0]).id
}

/** Whether some type of the family could seat the whole selection — what
 *  decides if one more pick joins the selection or replaces the last. */
export function selectionFits(family: DimensionFamily, kinds: readonly ElementKind[]): boolean {
  return dimensionTypes().some((t) => t.family === family && seatSelection(t, kinds) !== null)
}

/** Place the selected elements (in pick order) into the type's slots — the
 *  seating resolveDimensionType found room for. When the type cannot seat
 *  them all, each in turn takes the first open slot that takes it, and the
 *  rest are left out: a pick that fits nothing never unseats the others. */
export function assignDimensionRefs(
  type: string,
  selected: readonly { id: number; kind: ElementKind }[],
): (number | null)[] {
  const info = dimensionTypeInfo(type)
  const refs: (number | null)[] = info.slots.map(() => null)
  const seats = seatSelection(
    info,
    selected.map((s) => s.kind),
  )
  if (seats) {
    seats.forEach((s, i) => (refs[s] = selected[i].id))
    return refs
  }
  for (const sel of selected) {
    const s = info.slots.findIndex((slot, i) => refs[i] === null && slotTakes(slot, sel.kind))
    if (s >= 0) refs[s] = sel.id
  }
  return refs
}

/**
 * What a value is checked against, when the user typed one. A tolerance has
 * a ceiling: the zone may be this wide and no wider. A dimension has a
 * nominal with an allowance either side of it.
 */
export type Limit =
  | { kind: 'max'; max: number }
  | {
      kind: 'band'
      nominal: number
      plus: number
      minus: number
      /** The minus was typed, not left blank to follow the plus — so a band
       *  typed +0.1/−0.1 keeps its −0.1 when the plus changes. Absent on a
       *  band from an older project or an agent: equal sides then read as
       *  symmetric. */
      minusTyped?: true
    }

export type BandLimit = Extract<Limit, { kind: 'band' }>

/** Whether a band's minus follows its plus: left blank, the usual symmetric
 *  tolerance. */
export function bandFollows(band: BandLimit): boolean {
  return !band.minusTyped && band.minus === band.plus
}

/** A band after one of its fields was typed. The nominal emptied takes the
 *  limit off; the minus emptied follows the plus; a band whose minus
 *  follows keeps following when the plus changes, and one typed keeps its
 *  own, even when it equals the plus. */
export function editBand(
  band: BandLimit | undefined,
  patch: { nominal?: number | undefined; plus?: number; minus?: number | undefined },
): BandLimit | undefined {
  const nominal = 'nominal' in patch ? patch.nominal : band?.nominal
  if (nominal === undefined) return undefined
  const plus = patch.plus ?? band?.plus ?? 0
  if ('minus' in patch) {
    return patch.minus === undefined
      ? { kind: 'band', nominal, plus, minus: plus }
      : { kind: 'band', nominal, plus, minus: patch.minus, minusTyped: true }
  }
  if (!band || bandFollows(band)) return { kind: 'band', nominal, plus, minus: plus }
  return { kind: 'band', nominal, plus, minus: band.minus, minusTyped: true }
}

/** How a value stands to its limit — the numbers the row, the pin and the
 *  report all print. */
export interface Verdict {
  /** Signed: the value less the nominal, or less the ceiling. */
  deviation: number
  /** How far outside the allowed range, signed; zero while within. */
  over: number
  pass: boolean
  /** The allowance restated: "limit 0.050 mm", "nominal 12.000 mm +0.020 / −0.020". */
  allowance: Message
  /** The deviation, signed: "Δ −0.019 mm". */
  delta: string
  /** Why it fails: "0.012 mm over the limit". Absent while it passes. */
  alarm?: Message
}

const inUnit = (v: number, unit: DimensionUnit, units: DisplayUnits): string =>
  unit === '°' ? `${v.toFixed(2)}°` : fmtLen(v, units, 3)
const signedInUnit = (v: number, unit: DimensionUnit, units: DisplayUnits): string =>
  `${v >= 0 ? '+' : ''}${inUnit(v, unit, units)}`

/** The last digit a value is shown to, in its own unit (mm or degrees). */
const shownStep = (unit: DimensionUnit, units: DisplayUnits): number =>
  unit === '°' ? 0.01 : fromDisplay(10 ** -lengthDecimals(3, units), units)

/** How a value stands to its limit, the figures written in `units`. An
 *  excess that rounds away at the digits shown is no excess: a reading
 *  printed equal to its limit passes, rather than failing by "0.000 mm". */
export function judgeLimit(raw: number, limit: Limit, unit: DimensionUnit, units: DisplayUnits = 'mm'): Verdict {
  const shown = (v: number): string => inUnit(v, unit, units)
  const signed = (v: number): string => signedInUnit(v, unit, units)
  const half = shownStep(unit, units) / 2
  const past = (excess: number): number => (Math.abs(excess) < half ? 0 : excess)
  if (limit.kind === 'max') {
    const deviation = raw - limit.max
    const over = past(Math.max(0, deviation))
    return {
      deviation,
      over,
      pass: over === 0,
      allowance: msg('limit.allowance.max', { max: shown(limit.max) }),
      delta: `Δ ${signed(deviation)}`,
      alarm: over > 0 ? msg('limit.alarm.over', { over: shown(over) }) : undefined,
    }
  }
  const hi = limit.nominal + limit.plus
  const lo = limit.nominal - limit.minus
  const deviation = raw - limit.nominal
  const over = past(raw > hi ? raw - hi : raw < lo ? raw - lo : 0)
  return {
    deviation,
    over,
    pass: over === 0,
    allowance: msg('limit.allowance.band', { nominal: shown(limit.nominal), plus: shown(limit.plus), minus: shown(limit.minus) }),
    delta: `Δ ${signed(deviation)}`,
    alarm:
      over > 0
        ? msg('limit.alarm.overUpper', { over: shown(over) })
        : over < 0
          ? msg('limit.alarm.underLower', { under: shown(-over) })
          : undefined,
  }
}

/** A stored dimension: references elements by id, values are recomputed. */
export interface Dimension {
  id: number
  type: string
  name: string
  refs: number[]
  /** Only meaningful on point–point between two spheres. */
  anchor?: SphereAnchor
  /** Drawn in the viewport unless explicitly hidden (undefined = shown). */
  visible?: boolean
  /** What the value is checked against, if the user typed one. */
  limit?: Limit
  /** The basic angle of an angularity, in degrees. */
  basic?: number
}

export interface DimensionValue {
  /** 'Center distance', 'Plane angle', … */
  label: Message
  /** Formatted, e.g. "12.345 mm" — undefined when the dimension is invalid. */
  value?: string
  raw?: number
  /** Distance line to draw in the viewport; angles carry an arc instead. */
  segment?: [Vec3, Vec3]
  /** How to draw an angle: two rays from a vertex, with the reported angle
   *  between exactly these directions. */
  arc?: { vertex: Vec3; dirA: Vec3; dirB: Vec3 }
  /** Where a pin goes when there is no line or arc to hang it on: the feature
   *  the value is about. */
  anchor?: Vec3
  /** The value is shown but deserves a caveat. */
  warning?: Message
  /** No value can be given, and this is why. */
  invalid?: Message
  /** Supporting numbers: ΔX/ΔY/ΔZ for point–point (figures only, the same
   *  in every language), the fold angle for near-parallel pairs. */
  detail?: Words
  /** Where the measured surfaces themselves put the value: the lowest and
   *  the highest it reads once each face's form deviation is counted in —
   *  the min and the max a caliper would find over the faces, or the
   *  smallest and the largest diameter a bore reaches. Absent where nothing
   *  in the dimension has a measured surface. */
  range?: [number, number]
}

/** The signed residual extremes of a fitted surface, null when it carries
 *  none — a constructed or picked element has no surface to stray. */
function spread(fit: FitBase): [number, number] | null {
  return fit.residualMin !== undefined && fit.residualMax !== undefined
    ? [fit.residualMin, fit.residualMax]
    : null
}

/** The smallest and the largest diameter a fitted sphere, cylinder or
 *  circle reaches: the Gaussian radius moved in to the lowest and out to
 *  the highest radial residual, doubled. A conservative bracket on the
 *  two-point diameters a caliper finds — the tightest spot can be no
 *  tighter, the widest no wider. Null for a kind without a diameter or a
 *  fit without residuals. */
export function diameterRange(fit: FitData): [number, number] | null {
  if (!hasDiameter(fit)) return null
  const s = spread(fit)
  return s && [2 * (fit.radius + s[0]), 2 * (fit.radius + s[1])]
}

const bare = (v: number, units: DisplayUnits): string => fmtLen(v, units, 3, { bare: true })
const signedBare = (v: number, units: DisplayUnits): string => `${v >= 0 ? '+' : ''}${bare(v, units)}`

const rangeText = (r: [number, number], units: DisplayUnits): string =>
  // i18n-ok: two figures and their unit, no words
  `${bare(r[0], units)} – ${bare(r[1], units)} ${unitWord(units)}`
const signedRangeText = (r: [number, number], units: DisplayUnits): Message =>
  msg('dim.range.signed', { lo: signedBare(r[0], units), hi: signedBare(r[1], units), unit: unitWord(units) })

/** A signed distance read to a plane, moved to the plane's measured surface:
 *  a point of the face at residual e sits e further out along the normal, so
 *  the distance to the surface itself runs from d − max to d − min. */
function toSurfaceRange(d: number, plane: PlaneFit): [number, number] | null {
  const s = spread(plane)
  return s && [d - s[1], d - s[0]]
}

/** Beyond this fold angle, "parallel" distances stop being reported. */
const PARALLEL_MAX_DEG = 3
/** Beyond this fold angle, a parallel distance carries a warning. */
const PARALLEL_WARN_DEG = 0.5

const deg = (v: number): string => `${v.toFixed(2)}°`

const invalid = (label: Message, why: Message): DimensionValue => ({ label, invalid: why })

function footOnPlane(plane: PlaneFit, p: Vec3): Vec3 {
  return addScaled(p, plane.normal, -dot(sub(p, plane.center), plane.normal))
}

/** Whether a point (already on/near the plane) lies over the measured patch,
 *  with some margin — the check that keeps a fitted plane finite. */
function overPatch(plane: PlaneFit, p: Vec3): boolean {
  const r = sub(p, plane.center)
  const margin = EXTENT_MARGIN
  return (
    Math.abs(dot(r, plane.basisU)) <= plane.extentU * margin &&
    Math.abs(dot(r, plane.basisV)) <= plane.extentV * margin
  )
}

function deltaDetail(a: Vec3, b: Vec3, units: DisplayUnits): string {
  const d = sub(b, a)
  const f = (v: number) => signedBare(v, units)
  // i18n-ok: figures under the axes' letters and their unit, no words
  return `ΔX ${f(d[0])} · ΔY ${f(d[1])} · ΔZ ${f(d[2])} ${unitWord(units)}`
}

export interface EvaluateOptions extends ToleranceOptions {
  /** How a point–point distance between two spheres is anchored. */
  anchor?: SphereAnchor
}

/**
 * Compute a dimension's value from the already-resolved geometries of its
 * references, in slot order. Pure — returns invalid results rather than
 * throwing, so a broken reference never takes the panel down. A tolerance
 * type is handed on to its own evaluator.
 */
export function evaluateDimension(
  type: string,
  fits: FitData[],
  opts: EvaluateOptions = {},
): DimensionValue {
  if (TOLERANCE_TYPES.some((t) => t.id === type)) return evaluateTolerance(type, fits, opts)
  const anchor = opts.anchor
  // The value and its supporting figures, in the units shown.
  const units = opts.units ?? 'mm' // units-ok: the default units, an id
  const mm = (v: number): string => fmtLen(v, units, 3)
  const signedMm = (v: number): string => `${v >= 0 ? '+' : ''}${mm(v)}`
  switch (type) {
    case 'dist-point-point': {
      const a = refPoint(fits[0])
      const b = refPoint(fits[1])
      if (!a || !b) return invalid(msg('dim.stem.distance'), msg('dim.invalid.notPoint'))
      const centerDist = len(sub(b, a))
      const detail = deltaDetail(a, b, units)

      const bothSpheres = fits[0].kind === 'sphere' && fits[1].kind === 'sphere'
      if (bothSpheres && anchor && anchor !== 'center') {
        const rA = (fits[0] as { radius: number }).radius
        const rB = (fits[1] as { radius: number }).radius
        const u = normalize(sub(b, a))
        if (!u) return invalid(msg('dim.stem.distance'), msg('dim.invalid.coincide'))
        if (anchor === 'gap') {
          return {
            label: msg('dim.label.surfaceGap'),
            value: mm(centerDist - rA - rB),
            raw: centerDist - rA - rB,
            segment: [addScaled(a, u, rA), addScaled(b, u, -rB)],
            detail,
            warning:
              centerDist - rA - rB < 0 ? msg('dim.warn.overlap') : undefined,
          }
        }
        return {
          label: msg('dim.label.outerSpan'),
          value: mm(centerDist + rA + rB),
          raw: centerDist + rA + rB,
          segment: [addScaled(a, u, -rA), addScaled(b, u, rB)],
          detail,
        }
      }
      return {
        label: msg('dim.label.centerDistance'),
        value: mm(centerDist),
        raw: centerDist,
        segment: [a, b],
        detail,
      }
    }

    case 'dist-point-axis': {
      const p = refPoint(fits[0])
      const axis = refAxis(fits[1])
      if (!p || !axis) return invalid(msg('dim.label.toAxis'), msg('dim.invalid.missing'))
      const foot = footOnLine(p, axis.origin, axis.dir)
      const t = paramOnLine(p, axis.origin, axis.dir)
      return {
        label: msg('dim.label.toAxis'),
        value: mm(len(sub(p, foot))),
        raw: len(sub(p, foot)),
        segment: [p, foot],
        warning:
          Math.abs(t) > axis.halfLength * EXTENT_MARGIN
            ? msg('dim.warn.footBeyond')
            : undefined,
      }
    }

    case 'dist-point-plane': {
      const p = refPoint(fits[0])
      const plane = refPlane(fits[1])
      if (!p || !plane) return invalid(msg('dim.label.toPlane'), msg('dim.invalid.missing'))
      const d = dot(sub(p, plane.center), plane.normal)
      const foot = footOnPlane(plane, p)
      const range = toSurfaceRange(d, plane) ?? undefined
      return {
        label: msg('dim.label.toPlane'),
        value: signedMm(d),
        raw: d,
        segment: [p, foot],
        detail: range ? msg('dim.detail.signed.surface', { range: signedRangeText(range, units) }) : msg('dim.detail.signed'),
        range,
        warning: overPatch(plane, foot)
          ? undefined
          : msg('dim.warn.outsidePatch'),
      }
    }

    case 'dist-axis-axis': {
      const a = refAxis(fits[0])
      const b = refAxis(fits[1])
      if (!a || !b) return invalid(msg('dim.label.axisDistance'), msg('dim.invalid.missing'))
      const fold = acuteAngle(a.dir, b.dir)
      const detail = msg('dim.detail.axesApart', { angle: deg(fold) })

      if (fold <= PARALLEL_MAX_DEG) {
        // Near-parallel: measured from the middle of axis A, which is stable
        // however slight the residual skew is.
        const foot = footOnLine(a.origin, b.origin, b.dir)
        const t = paramOnLine(a.origin, b.origin, b.dir)
        const warnings: Message[] = []
        if (fold > PARALLEL_WARN_DEG)
          warnings.push(msg('dim.warn.axesOffParallel', { angle: deg(fold) }))
        if (Math.abs(t) > b.halfLength * EXTENT_MARGIN)
          warnings.push(msg('dim.warn.beyondSecond'))
        return {
          label: msg('dim.label.axisDistance'),
          value: mm(len(sub(a.origin, foot))),
          raw: len(sub(a.origin, foot)),
          segment: [a.origin, foot],
          detail,
          warning: sentences(warnings),
        }
      }

      // Clearly skew: the shortest distance between the lines — but only
      // while the closest approach happens on the measured sections, so an
      // extrapolated crossing far off the part is not reported as real.
      const c = closestBetweenLines(a.origin, a.dir, b.origin, b.dir)
      if (
        Math.abs(c.t1) > a.halfLength * EXTENT_MARGIN ||
        Math.abs(c.t2) > b.halfLength * EXTENT_MARGIN
      ) {
        return invalid(msg('dim.label.axisDistance'), msg('dim.invalid.skewOutside', { angle: deg(fold) }))
      }
      return {
        label: msg('dim.label.axisDistance'),
        value: mm(len(sub(c.a, c.b))),
        raw: len(sub(c.a, c.b)),
        segment: [c.a, c.b],
        detail,
        warning: msg('dim.warn.closestApproach', { angle: deg(fold) }),
      }
    }

    case 'dist-axis-plane': {
      const axis = refAxis(fits[0])
      const plane = refPlane(fits[1])
      if (!axis || !plane) return invalid(msg('dim.label.axisToPlane'), msg('dim.invalid.missing'))
      const tilt = 90 - acuteAngle(axis.dir, plane.normal)
      if (tilt > PARALLEL_MAX_DEG) {
        return invalid(msg('dim.label.axisToPlane'), msg('dim.invalid.axisNotParallel', { angle: deg(tilt) }))
      }
      const d = dot(sub(axis.origin, plane.center), plane.normal)
      const foot = footOnPlane(plane, axis.origin)
      const warnings: Message[] = []
      if (tilt > PARALLEL_WARN_DEG) warnings.push(msg('dim.warn.axisOffParallel', { angle: deg(tilt) }))
      if (!overPatch(plane, foot)) warnings.push(msg('dim.warn.outsidePatch'))
      // The axis is an averaged feature with no surface of its own to
      // stray, so only the plane's form widens the reading.
      const range = toSurfaceRange(d, plane) ?? undefined
      return {
        label: msg('dim.label.axisToPlane'),
        value: signedMm(d),
        raw: d,
        segment: [axis.origin, foot],
        detail: range ? msg('dim.detail.toSurface', { range: signedRangeText(range, units) }) : undefined,
        range,
        warning: sentences(warnings),
      }
    }

    case 'dist-plane-plane': {
      const a = refPlane(fits[0])
      const b = refPlane(fits[1])
      if (!a || !b) return invalid(msg('dim.label.planeDistance'), msg('dim.invalid.missing'))
      const fold = acuteAngle(a.normal, b.normal)
      if (fold > PARALLEL_MAX_DEG) {
        return invalid(msg('dim.label.planeDistance'), msg('dim.invalid.planesNotParallel', { angle: deg(fold) }))
      }
      const s = dot(sub(a.center, b.center), b.normal)
      const d = Math.abs(s)
      const foot = footOnPlane(b, a.center)
      const warnings: Message[] = []
      if (fold > PARALLEL_WARN_DEG) warnings.push(msg('dim.warn.planesOffParallel', { angle: deg(fold) }))
      if (!overPatch(b, foot)) warnings.push(msg('dim.warn.noOverlap'))
      // Surface to surface: a point of A at residual eA sits eA out along
      // A's normal, one of B at eB out along B's, so the separation along
      // B's normal is s + eA·(nA·nB) − eB — linear in both, so its extremes
      // over the faces are at the corners of the two residual spans.
      const sa = spread(a)
      const sb = spread(b)
      let range: [number, number] | undefined
      if (sa && sb) {
        const c = dot(a.normal, b.normal)
        const sign = s < 0 ? -1 : 1
        const corners = [
          sign * (s + sa[0] * c - sb[0]),
          sign * (s + sa[0] * c - sb[1]),
          sign * (s + sa[1] * c - sb[0]),
          sign * (s + sa[1] * c - sb[1]),
        ]
        range = [Math.min(...corners), Math.max(...corners)]
      }
      return {
        label: msg('dim.label.planeDistance'),
        value: mm(d),
        raw: d,
        segment: [a.center, foot],
        detail: range
          ? msg('dim.detail.planesOffParallel.surface', { angle: deg(fold), range: rangeText(range, units) })
          : msg('dim.detail.planesOffParallel', { angle: deg(fold) }),
        range,
        warning: sentences(warnings),
      }
    }

    case 'angle-axis-axis': {
      const a = refAxis(fits[0])
      const b = refAxis(fits[1])
      if (!a || !b) return invalid(msg('dim.label.axisAngle'), msg('dim.invalid.missing'))
      const v = acuteAngle(a.dir, b.dir)
      // Hinge the arc at the closest approach, with B's direction flipped
      // onto A's side so the drawn opening is the reported acute angle.
      const c = closestBetweenLines(a.origin, a.dir, b.origin, b.dir)
      const dirB = dot(a.dir, b.dir) < 0 ? scale(b.dir, -1) : b.dir
      return {
        label: msg('dim.label.axisAngle'),
        value: deg(v),
        raw: v,
        arc: { vertex: mid(c.a, c.b), dirA: a.dir, dirB },
      }
    }

    case 'angle-axis-plane': {
      const axis = refAxis(fits[0])
      const plane = refPlane(fits[1])
      if (!axis || !plane) return invalid(msg('dim.label.axisPlaneAngle'), msg('dim.invalid.missing'))
      const v = 90 - acuteAngle(axis.dir, plane.normal)
      // Vertex where the axis pierces the plane (or under the axis middle
      // when it runs parallel); the second ray is the axis laid into the
      // plane, so the arc opens by exactly the surface angle.
      const denom = dot(axis.dir, plane.normal)
      const vertex =
        Math.abs(denom) > 0.1
          ? addScaled(axis.origin, axis.dir, dot(sub(plane.center, axis.origin), plane.normal) / denom)
          : addScaled(
              axis.origin,
              plane.normal,
              -dot(sub(axis.origin, plane.center), plane.normal),
            )
      const dirA = denom < 0 ? scale(axis.dir, -1) : axis.dir
      const inPlane = normalize(addScaled(dirA, plane.normal, -dot(dirA, plane.normal)))
      return {
        label: msg('dim.label.axisPlaneAngle'),
        value: deg(v),
        raw: v,
        arc: { vertex, dirA, dirB: inPlane ?? plane.basisU },
      }
    }

    case 'angle-plane-plane': {
      const a = refPlane(fits[0])
      const b = refPlane(fits[1])
      if (!a || !b) return invalid(msg('dim.label.planeAngle'), msg('dim.invalid.missing'))
      // Fitted normals point out of the material, so the full 0–180° angle
      // is meaningful: opposing faces read 180°, a square corner 90°.
      const v = angleBetween(a.normal, b.normal)
      // Hinge the arc on the planes' intersection line, drawing the two
      // outward normals from it — the angle between them is the value. For
      // (anti-)parallel planes there is no hinge; use the midpoint instead.
      const hinge = cross(a.normal, b.normal)
      let vertex = mid(a.center, b.center)
      if (len(hinge) > 1e-6) {
        const da = dot(a.normal, a.center)
        const db = dot(b.normal, b.center)
        const h2 = dot(hinge, hinge)
        const p = scale(
          add(scale(cross(b.normal, hinge), da), scale(cross(hinge, a.normal), db)),
          1 / h2,
        )
        vertex = footOnLine(vertex, p, normalize(hinge)!)
      }
      return {
        label: msg('dim.label.planeAngle'),
        value: deg(v),
        raw: v,
        detail: v > 90 ? msg('dim.detail.supplement', { angle: deg(180 - v) }) : undefined,
        arc: { vertex, dirA: a.normal, dirB: b.normal },
      }
    }

    case 'size-diameter': {
      const f = fits[0]
      if (!hasDiameter(f)) return invalid(msg('dim.stem.diameter'), msg('dim.invalid.noDiameter'))
      const range = diameterRange(f) ?? undefined
      return {
        label: msg('dim.stem.diameter'),
        value: mm(2 * f.radius),
        raw: 2 * f.radius,
        anchor: f.center,
        detail: range
          ? msg('dim.detail.diameterRange', { min: bare(range[0], units), max: bare(range[1], units), unit: unitWord(units) })
          : undefined,
        range,
      }
    }

    default:
      return invalid(msg('dim.label.dimension'), msg('dim.invalid.unknownType', { type }))
  }
}

/** The verdict written out, in one line or two: the allowance with the
 *  deviation, and the alarm under it when it fails. Past a ceiling the
 *  deviation *is* the excess, so the alarm takes the deviation's place
 *  rather than repeating it; a band keeps both, since the deviation from
 *  the nominal and the excess past the band are different numbers. */
export function verdictLines(v: Verdict): Message[] {
  if (v.alarm && v.deviation === v.over) return [msg('dim.join.dot', { a: v.allowance, b: v.alarm })]
  const first = msg('dim.join.dot', { a: v.allowance, b: v.delta })
  return v.alarm ? [first, v.alarm] : [first]
}

/** The small lines a measurement's pin carries under its value. A tolerance
 *  names the elements it is about — read live, so a renamed plane renames
 *  the pin — and anything with a limit says how the value stands to it.
 *  Undefined when there is nothing to add. */
export function pinNotes(row: EvaluatedDimension): Words[] | undefined {
  const notes: Words[] = []
  if (dimensionTypeInfo(row.dim.type).family === 'tolerance') notes.push(row.title)
  if (row.verdict) notes.push(...verdictLines(row.verdict))
  return notes.length ? notes : undefined
}

/** The slice of an element a dimension needs to resolve and label itself. */
export interface NamedGeometry {
  id: number
  name: string
  fit?: FitData
}

export interface EvaluatedDimension {
  dim: Dimension
  /** "Sphere 1 → Plane 2" */
  title: string
  value: DimensionValue
  /** How the value stands to its limit — when one was typed and there is a
   *  value to hold against it. */
  verdict?: Verdict
}

/** Where the scan points an element's fit rests on come from, packed x y z
 *  in the frame the elements are in — null for an element that has none.
 *  Tolerances read them: a form tolerance's minimum zone, a plane's spread
 *  across an orientation zone. */
export type SurfaceSource = (elementId: number) => Float32Array | null

/** Resolve every dimension against the current elements. A dimension whose
 *  reference lost its geometry (a construction gone degenerate) reads as
 *  invalid rather than disappearing. */
export function evaluateDimensions(
  dims: readonly Dimension[],
  elements: readonly NamedGeometry[],
  surfaces?: SurfaceSource,
  /** What the values and verdicts are written in; the agent's are in
   *  millimetres. */
  units: DisplayUnits = 'mm',
): EvaluatedDimension[] {
  return dims.map((dim) => {
    const info = dimensionTypeInfo(dim.type)
    const els = dim.refs.map((id) => elements.find((e) => e.id === id))
    const title = els.map((e) => e?.name ?? '?').join(' → ')
    const fits = els.map((e) => e?.fit)
    const value = fits.every((f): f is FitData => f !== undefined)
      ? evaluateDimension(dim.type, fits, {
          anchor: dim.anchor,
          basic: dim.basic,
          units,
          surfaces:
            info.family === 'tolerance' && surfaces ? dim.refs.map((id) => surfaces(id)) : undefined,
        })
      : {
          label: info.label,
          invalid: msg('dim.invalid.unavailable'),
        }
    const verdict =
      dim.limit && value.raw !== undefined && !value.invalid
        ? judgeLimit(value.raw, dim.limit, info.unit, units)
        : undefined
    return { dim, title, value, verdict }
  })
}
