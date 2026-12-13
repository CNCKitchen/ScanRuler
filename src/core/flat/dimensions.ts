// SPDX-License-Identifier: AGPL-3.0-only
// Measurements between flat elements — the 2D counterpart of
// core/dimensions.ts, and the same shape throughout: a type table the
// creation UI is generated from, and a pure evaluator that returns invalid
// results rather than throwing, so a broken reference never takes the panel
// down. Every element acts as a point or a line (see flat/refs.ts).

import { msg, sentences, type Message, type Words } from '../../i18n'
import type { FlatFrame } from './datum'
import { flatRefLine, flatRefPoint, type FlatRefRole } from './refs'
import type { FlatFit, Vec2 } from './types'
import { acuteAngle2, dot2, footOnLine2, len2, scale2, sub2 } from './vec2'
import { sheetLength, sheetWord, type SheetUnits } from './summary'

export type FlatDimensionGroup = 'distance' | 'angle'

export interface FlatDimensionTypeInfo {
  id: string
  group: FlatDimensionGroup
  label: Message
  /** What the value means, for the creation UI. */
  hint: Message
  slots: { role: FlatRefRole; label: Message }[]
}

export const FLAT_DIMENSION_TYPES: readonly FlatDimensionTypeInfo[] = [
  {
    id: 'flat-dist-point-point',
    group: 'distance',
    label: msg('dim.type.dist-point-point'),
    hint: msg('flat.dim.type.point-point.hint'),
    slots: [
      { role: 'point', label: msg('dim.slot.from') },
      { role: 'point', label: msg('dim.slot.to') },
    ],
  },
  {
    id: 'flat-dist-point-line',
    group: 'distance',
    label: msg('flat.dim.type.point-line'),
    hint: msg('flat.dim.type.point-line.hint'),
    slots: [
      { role: 'point', label: msg('kind.point') },
      { role: 'line', label: msg('kind.line') },
    ],
  },
  {
    id: 'flat-dist-line-line',
    group: 'distance',
    label: msg('flat.dim.type.line-line'),
    hint: msg('flat.dim.type.dist-line-line.hint'),
    slots: [
      { role: 'line', label: msg('dim.slot.from') },
      { role: 'line', label: msg('dim.slot.to') },
    ],
  },
  {
    id: 'flat-angle-line-line',
    group: 'angle',
    label: msg('flat.dim.type.line-line'),
    hint: msg('flat.dim.type.angle-line-line.hint'),
    slots: [
      { role: 'line', label: msg('flat.slot.lineA') },
      { role: 'line', label: msg('flat.slot.lineB') },
    ],
  },
]

export function flatDimensionTypeInfo(id: string): FlatDimensionTypeInfo {
  const info = FLAT_DIMENSION_TYPES.find((t) => t.id === id)
  if (!info) throw new Error(`Unknown flat dimension type "${id}".`)
  return info
}

/** A stored dimension: references elements by id, values are recomputed.
 *  Named like the 3D ones — "Distance 2", "Angle 1" — and hideable in the
 *  viewport without losing the row. */
export interface FlatDimension {
  id: number
  type: string
  name: string
  refs: number[]
  visible: boolean
}

export interface FlatDimensionValue {
  /** 'Center distance', 'Line angle', … */
  label: Message
  /** Formatted, e.g. "12.345 mm" — undefined when the dimension is invalid. */
  value?: string
  raw?: number
  /** Distance line to draw in the viewport; angles carry an arc instead. */
  segment?: [Vec2, Vec2]
  /** How to draw an angle: two rays from a vertex, with the reported angle
   *  between exactly these directions. */
  arc?: { vertex: Vec2; dirA: Vec2; dirB: Vec2 }
  /** The value is shown but deserves a caveat. */
  warning?: Words
  /** No value can be given, and this is why. */
  invalid?: Message
  /** Supporting numbers: ΔX/ΔY for point–point, the fold angle for
   *  near-parallel pairs. */
  detail?: Words
}

/** Beyond this fold angle, "parallel" distances stop being reported. */
const FLAT_PARALLEL_MAX_DEG = 3
/** Beyond this fold angle, a parallel distance carries a warning. */
const FLAT_PARALLEL_WARN_DEG = 0.5
/** How far past the measured segment a perpendicular foot may land before
 *  the dimension warns that it left the measured edge. */
const EXTENT_MARGIN = 1.3

const deg = (v: number): string => `${v.toFixed(2)}°`

const invalid = (label: Message, why: Message): FlatDimensionValue => ({ label, invalid: why })

/** ΔX and ΔY from `a` to `b`, along the axes the sheet reads in: the
 *  datum's when it is aligned — as every coordinate on it is — and the
 *  document's otherwise. Read off the image axes they disagreed with the
 *  aligned coordinates beside them, and ΔY ran the wrong way on a mirrored
 *  sheet (issue 34). */
function deltaDetail(a: Vec2, b: Vec2, su: SheetUnits, frame: FlatFrame | null): string {
  const d = sub2(b, a)
  const dx = frame ? d[0] * frame.xDir[0] + d[1] * frame.xDir[1] : d[0]
  const dy = frame ? d[0] * frame.yDir[0] + d[1] * frame.yDir[1] : d[1]
  const f = (v: number) => {
    const s = sheetLength(v, su, 3, { bare: true })
    // A delta a hair under zero must not print as "-0.000".
    return Number(s) === 0 ? `+${s.replace('-', '')}` : v >= 0 ? `+${s}` : s
  }
  // i18n-ok: figures and symbols, no words
  return `ΔX ${f(dx)} · ΔY ${f(dy)} ${sheetWord(su)}`
}

/**
 * Compute a flat dimension's value from the already-resolved geometries of
 * its references, in slot order. Lengths are written in `units`: the
 * display units on a sheet in millimetres, 'px' on one with no scale.
 */
export function evaluateFlatDimension(
  type: string,
  fits: readonly FlatFit[],
  units: SheetUnits = 'mm',
  /** The sheet's alignment, which ΔX and ΔY read along; see sheetFrame. */
  frame: FlatFrame | null = null,
): FlatDimensionValue {
  const mm = (v: number): string => sheetLength(v, units)
  switch (type) {
    case 'flat-dist-point-point': {
      const a = flatRefPoint(fits[0])
      const b = flatRefPoint(fits[1])
      if (!a || !b) return invalid(msg('dim.stem.distance'), msg('dim.invalid.notPoint'))
      const d = len2(sub2(b, a))
      return {
        label: msg('dim.label.centerDistance'),
        value: mm(d),
        raw: d,
        segment: [a, b],
        detail: deltaDetail(a, b, units, frame),
      }
    }

    case 'flat-dist-point-line': {
      const p = flatRefPoint(fits[0])
      const line = flatRefLine(fits[1])
      if (!p || !line) return invalid(msg('flat.dim.label.toLine'), msg('dim.invalid.missing'))
      const { foot, t } = footOnLine2(p, line.origin, line.dir)
      const d = len2(sub2(p, foot))
      return {
        label: msg('flat.dim.label.toLine'),
        value: mm(d),
        raw: d,
        segment: [p, foot],
        warning:
          Math.abs(t) > line.halfLength * EXTENT_MARGIN
            ? msg('flat.dim.warn.footBeyond')
            : undefined,
      }
    }

    case 'flat-dist-line-line': {
      const a = flatRefLine(fits[0])
      const b = flatRefLine(fits[1])
      if (!a || !b) return invalid(msg('flat.dim.label.lineDistance'), msg('dim.invalid.missing'))
      const fold = acuteAngle2(a.dir, b.dir)
      if (fold > FLAT_PARALLEL_MAX_DEG) {
        return invalid(msg('flat.dim.label.lineDistance'), msg('flat.dim.invalid.notParallel', { angle: deg(fold) }))
      }
      // Near-parallel: measured from the middle of line A, which is stable
      // however slight the residual skew is.
      const { foot, t } = footOnLine2(a.origin, b.origin, b.dir)
      const warnings: Message[] = []
      if (fold > FLAT_PARALLEL_WARN_DEG)
        warnings.push(msg('flat.dim.warn.offParallel', { angle: deg(fold) }))
      if (Math.abs(t) > b.halfLength * EXTENT_MARGIN)
        warnings.push(msg('flat.dim.warn.beyondSecond'))
      const d = len2(sub2(a.origin, foot))
      return {
        label: msg('flat.dim.label.lineDistance'),
        value: mm(d),
        raw: d,
        segment: [a.origin, foot],
        detail: msg('flat.dim.detail.linesApart', { angle: deg(fold) }),
        warning: warnings.length ? sentences(warnings) : undefined,
      }
    }

    case 'flat-angle-line-line': {
      const a = flatRefLine(fits[0])
      const b = flatRefLine(fits[1])
      if (!a || !b) return invalid(msg('flat.dim.label.lineAngle'), msg('dim.invalid.missing'))
      const v = acuteAngle2(a.dir, b.dir)
      // Hinge the arc where the lines cross, with B's direction flipped onto
      // A's side so the drawn opening is the reported acute angle. Parallel
      // lines never cross — hinge halfway between the segments instead.
      const denom = a.dir[0] * b.dir[1] - a.dir[1] * b.dir[0]
      let vertex: Vec2
      if (Math.abs(denom) > 1e-9) {
        const r = sub2(b.origin, a.origin)
        const t = (r[0] * b.dir[1] - r[1] * b.dir[0]) / denom
        vertex = [a.origin[0] + t * a.dir[0], a.origin[1] + t * a.dir[1]]
      } else {
        vertex = [(a.origin[0] + b.origin[0]) / 2, (a.origin[1] + b.origin[1]) / 2]
      }
      const dirB = dot2(a.dir, b.dir) < 0 ? scale2(b.dir, -1) : b.dir
      return {
        label: msg('flat.dim.label.lineAngle'),
        value: deg(v),
        raw: v,
        detail: v < 90 ? msg('dim.detail.supplement', { angle: deg(180 - v) }) : undefined,
        arc: { vertex, dirA: a.dir, dirB },
      }
    }

    default:
      return invalid(msg('dim.label.dimension'), msg('dim.invalid.unknownType', { type }))
  }
}

/** The slice of an element a dimension needs to resolve and title itself. */
export interface FlatNamedGeometry {
  id: number
  name: string
  fit: FlatFit | null
}

export interface EvaluatedFlat {
  dim: FlatDimension
  /** "Circle 1 → Line 2" */
  title: string
  value: FlatDimensionValue
}

/** Resolve every dimension against the current elements. A dimension whose
 *  reference lost its geometry reads as invalid rather than disappearing. */
export function evaluateFlatDimensions(
  dims: readonly FlatDimension[],
  elements: readonly FlatNamedGeometry[],
  /** What lengths are written in — see evaluateFlatDimension. */
  units: SheetUnits = 'mm',
  frame: FlatFrame | null = null,
): EvaluatedFlat[] {
  return dims.map((dim) => {
    const els = dim.refs.map((id) => elements.find((e) => e.id === id))
    const title = els.map((e) => e?.name ?? '?').join(' → ')
    const fits = els.map((e) => e?.fit)
    const value = fits.every((f): f is FlatFit => f !== undefined && f !== null)
      ? evaluateFlatDimension(dim.type, fits, units, frame)
      : {
          label: flatDimensionTypeInfo(dim.type).label,
          invalid: msg('dim.invalid.unavailable'),
        }
    return { dim, title, value }
  })
}
