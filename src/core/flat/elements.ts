// SPDX-License-Identifier: AGPL-3.0-only
// The flat element itself: how one is recorded, named and re-evaluated. The
// recorded source is always image pixels or references to other elements —
// never millimetres — so a recalibration re-derives every fit from what was
// actually picked, and nothing measured is ever baked to a stale scale.

import { msg, type Message, type Words } from '../../i18n'
import { FitError } from '../fit/errors'
import { evaluateFlatConstruction, evaluateFlatPicks, flatMethod } from './construct'
import type { PixelsPerMm } from './image'
import type { FlatElementKind, FlatFit, Vec2 } from './types'

export type FlatSource =
  /** Picked points (by hand, snapped or not) or collected off edge chains —
   *  either way, image-pixel coordinates through a pick-mode method. A
   *  spline's picks are its fit points, and it records beside them the
   *  tangent handle set at each (an offset in image pixels, null where the
   *  tangent is automatic) and whether the curve closes. */
  | { type: 'picks'; method: string; picks: Vec2[]; tangents?: (Vec2 | null)[]; closed?: boolean }
  | { type: 'construct'; method: string; refs: number[] }

export interface FlatElement {
  id: number
  kind: FlatElementKind
  name: string
  color: string
  source: FlatSource
  /** The fit in document units (mm — or px while nothing sets a scale),
   *  null when the source has gone degenerate. */
  fit: FlatFit | null
  /** Why the fit is null, user-facing. */
  error: Words | null
  visible: boolean
}

export const FLAT_KIND_LABELS: Record<FlatElementKind, Message> = {
  point: msg('kind.point'),
  line: msg('kind.line'),
  circle: msg('kind.circle'),
  arc: msg('flat.kind.arc'),
  spline: msg('flat.kind.spline'),
}

/** px → document units. With no scale in force the document IS pixels. */
function picksToDocument(picks: readonly Vec2[], pxPerMm: PixelsPerMm | null): Vec2[] {
  if (!pxPerMm) return picks.map((p) => [p[0], p[1]])
  return picks.map((p) => [p[0] / pxPerMm.x, p[1] / pxPerMm.y])
}

/** The tangent handles the same way — offsets scale like the picks do, so a
 *  handle end lands where its pick plus the offset lands. */
function tangentsToDocument(
  tangents: readonly (Vec2 | null)[] | undefined,
  pxPerMm: PixelsPerMm | null,
): (Vec2 | null)[] {
  if (!tangents) return []
  return tangents.map((t) => (t ? picksToDocument([t], pxPerMm)[0] : null))
}

/**
 * Evaluate one source against the scale in force. Constructions resolve their
 * references through `fitOf` — the sources' evaluated fits (see
 * evaluateFlatElements, which evaluates each source first).
 */
export function evaluateFlatSource(
  source: FlatSource,
  pxPerMm: PixelsPerMm | null,
  fitOf: (id: number) => FlatFit | null,
): FlatFit {
  if (source.type === 'picks') {
    return evaluateFlatPicks(source.method, picksToDocument(source.picks, pxPerMm), {
      tangents: tangentsToDocument(source.tangents, pxPerMm),
      closed: source.closed,
      pixel: pxPerMm ? 2 / (pxPerMm.x + pxPerMm.y) : 1,
    })
  }
  const refs = source.refs.map((id) => {
    const fit = fitOf(id)
    if (!fit) throw new FitError(msg('dim.invalid.unavailable'))
    return fit
  })
  return evaluateFlatConstruction(source.method, refs)
}

/** Re-evaluate a whole element list, each element after the ones it is
 *  built from, so constructions see their sources fresh — whatever their
 *  ids: a construction re-pointed at an element made after it broke when
 *  the list ran in id order (issue 34). Listed in id order. Elements whose
 *  evaluation refuses keep their identity and carry the reason instead of
 *  a fit; one caught in a loop of references reads its sources as
 *  unavailable. */
export function evaluateFlatElements(
  elements: readonly FlatElement[],
  pxPerMm: PixelsPerMm | null,
): FlatElement[] {
  const byId = new Map(elements.map((el) => [el.id, el]))
  const done = new Map<number, FlatElement>()
  const busy = new Set<number>()
  const evaluate = (el: FlatElement): FlatElement => {
    const finished = done.get(el.id)
    if (finished) return finished
    busy.add(el.id)
    let out: FlatElement
    try {
      const fit = evaluateFlatSource(el.source, pxPerMm, (id) => {
        const source = byId.get(id)
        return source && !busy.has(id) ? evaluate(source).fit : null
      })
      out = { ...el, fit, error: null }
    } catch (e) {
      if (!(e instanceof FitError)) throw e
      out = { ...el, fit: null, error: e.words }
    } finally {
      busy.delete(el.id)
    }
    done.set(el.id, out)
    return out
  }
  return [...elements].sort((a, b) => a.id - b.id).map(evaluate)
}

/** How many picks a pick-mode method needs before it fits. A closed spline
 *  needs a third point: two points closed on themselves is a line traced
 *  there and back. */
export function flatPicksNeeded(method: string, closed = false): number {
  const m = flatMethod(method)
  const min = m.minPicks ?? 1
  return m.kind === 'spline' && closed ? Math.max(min, 3) : min
}

/** Whether a pick-mode draft has enough points to fit. */
export function flatPicksReady(method: string, picks: readonly Vec2[], closed = false): boolean {
  return picks.length >= flatPicksNeeded(method, closed)
}

/** An element and everything constructed on it, transitively — what a
 *  deletion takes down with it, and what an edit must not be built on. */
export function flatDependentsOf(id: number, elements: readonly FlatElement[]): Set<number> {
  const doomed = new Set<number>([id])
  let grew = true
  while (grew) {
    grew = false
    for (const el of elements) {
      if (doomed.has(el.id) || el.source.type !== 'construct') continue
      if (el.source.refs.some((r) => doomed.has(r))) {
        doomed.add(el.id)
        grew = true
      }
    }
  }
  return doomed
}
