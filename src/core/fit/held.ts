// SPDX-License-Identifier: AGPL-3.0-only
// A diameter the fit holds (FitSettings.knownDiameter) — a gauge ball's, a
// gauge pin's, a reamed bore's — shared by the sphere and the cylinder: the
// radius it holds, and how far off the diameter the surface fits freely it
// may be before it is taken for the wrong feature or a typo.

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

/** Why a held diameter was turned down: `what` the shape, `feature` what
 *  it is on the part — a sphere, a ball. */
export function heldRefusal(what: string, held: number, free: number, feature = what): string {
  return `The surface here fits a ${what} of Ø ${(2 * free).toFixed(3)} mm, too far from the known Ø ${(2 * held).toFixed(3)} mm to hold it — check the diameter, or that this is the ${feature} meant.` // units-ok: built in the worker, which holds no display units
}
