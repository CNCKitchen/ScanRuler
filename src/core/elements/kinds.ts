// SPDX-License-Identifier: AGPL-3.0-only
// The element kinds as the interface names them: a title-case label for
// buttons and element names, and a noun for the middle of a sentence. Kept
// apart from registry.ts, which imports every fitter, so the panel and the
// store can name a kind without pulling worker-side fitting code into the
// main bundle.

import type { ElementKind } from '../types'

/** Everything the UI needs to know about an element type. Kept apart from the
 *  registry so the panel and the store don't drag the whole fitting
 *  pipeline — worker-side code — into the main bundle. */
export interface ElementKindInfo {
  id: ElementKind
  /** Title case, for buttons and element names. */
  label: string
  /** Lower case, for mid-sentence hints. */
  noun: string
}

export const ELEMENT_KINDS: readonly ElementKindInfo[] = [
  { id: 'point', label: 'Point', noun: 'point' },
  { id: 'line', label: 'Line', noun: 'line' },
  { id: 'plane', label: 'Plane', noun: 'plane' },
  { id: 'sphere', label: 'Sphere', noun: 'sphere' },
  { id: 'cylinder', label: 'Cylinder', noun: 'cylinder' },
  { id: 'cone', label: 'Cone', noun: 'cone' },
  { id: 'circle', label: 'Circle', noun: 'circle' },
  { id: 'torus', label: 'Torus', noun: 'round' },
  { id: 'paraboloid', label: 'Paraboloid', noun: 'paraboloid' },
]

/** Whether a kind can be written to a STEP file at all. STEP has no paraboloid
 *  surface, so those are left out of every file. Here, with the other light
 *  facts about kinds, so the export's caller can count them without loading
 *  the writer. */
export const hasStepForm = (kind: string): boolean => kind !== 'paraboloid'

export function elementKindInfo(id: ElementKind): ElementKindInfo {
  const info = ELEMENT_KINDS.find((k) => k.id === id)
  if (!info) throw new Error(`Unknown element type "${id}".`)
  return info
}
