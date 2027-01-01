// SPDX-License-Identifier: AGPL-3.0-only
// A diameter the fit holds (FitSettings.knownDiameter) — a gauge ball's, a
// gauge pin's, a reamed bore's — shared by the sphere and the cylinder: the
// radius it holds, and how far off the diameter the surface fits freely it
// may be before it is taken for the wrong feature or a typo.

import { msg, type Message } from '../../i18n'
import type { FitSettings } from '../types'

/** The radius the settings hold, if they hold one. */
export function heldRadius(settings: FitSettings): number | undefined {
  const d = settings.knownDiameter
  return d !== undefined && Number.isFinite(d) && d > 0 ? d / 2 : undefined
}

/** A known diameter further off the one the surface fits freely than this —
 *  a millimetre, or a tenth of it on a large feature — is the wrong feature
 *  or a typo, not a scan reading a little off. */
export function heldLimit(diameter: number): number {
  return Math.max(1, 0.1 * diameter)
}

/** Whether a held radius is too far off the free one to stand. */
export function heldTooFar(held: number, free: number | undefined): boolean {
  return free !== undefined && Math.abs(2 * free - 2 * held) > heldLimit(2 * held)
}

/** Why a held diameter was turned down, for the shape it was held on. */
export function heldRefusal(kind: 'sphere' | 'cylinder', held: number, free: number): Message {
  const diameter = (r: number) => `${(2 * r).toFixed(3)} mm` // i18n-ok: a figure and its unit · units-ok: built in the worker, which holds no display units
  return msg('fit.held', { kind, free: diameter(free), held: diameter(held) })
}
