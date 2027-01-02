// SPDX-License-Identifier: AGPL-3.0-only
// The hand-painted counterpart of the seed-and-grow pipeline: the user has
// already marked which surface belongs to the element, so these fits take the
// selection exactly as given — no local patch, no RANSAC hunt for the right
// surface, no region growing that could leak somewhere else or stop short.
// Everything downstream (the clipped Gaussian best fit, the reported sigma)
// stays the same, so a painted element and an auto-fitted one are the same
// measurement.

import { msg } from '../../i18n'
import { FitError } from './errors'

/** Below this a fit has nothing to work with — a handful of points can be
 *  matched exactly by almost any surface. */
export const MIN_SELECTED = 20

/** What is being marked, as the refusal names it. A language that declines
 *  writes the sentence out for each (fit.marked.few). */
export type MarkedSurface = 'surface' | 'cylindrical surface' | 'conical surface' | 'sphere' | 'round' | 'paraboloid'

export function requireSelection(selection: Uint32Array, what: MarkedSurface): void {
  if (selection.length < MIN_SELECTED) {
    throw new FitError(msg('fit.marked.few', { what, min: MIN_SELECTED, have: selection.length }))
  }
}
