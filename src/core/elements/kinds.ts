// SPDX-License-Identifier: AGPL-3.0-only
// The element kinds as the interface names them: a title-case label for
// buttons and element names, and a noun for the middle of a sentence. Kept
// apart from registry.ts, which imports every fitter, so the panel and the
// store can name a kind without pulling worker-side fitting code into the
// main bundle.

import type { ElementKind } from '../types'
import { english, msg } from '../../i18n'

/** Everything the UI needs to know about an element type. Kept apart from the
 *  registry so the panel and the store don't drag the whole fitting
 *  pipeline — worker-side code — into the main bundle. */
export interface ElementKindInfo {
  id: ElementKind
  /** Title case, as on its key and in an element's name — in English. */
  label: string
  /** Lower case, as in the middle of a sentence — in English. */
  noun: string
}

// The words themselves are the languages' (src/locales, kind.<id> and
// kind.<id>.noun): on screen a kind is named with t(`kind.${id}`). `label`
// and `noun` here are the English of those — what an agent is told.
const KIND_IDS = ['point', 'line', 'plane', 'sphere', 'cylinder', 'cone', 'circle', 'torus', 'paraboloid'] as const

export const ELEMENT_KINDS: readonly ElementKindInfo[] = KIND_IDS.map((id) => ({
  id,
  label: english(msg(`kind.${id}`)),
  noun: english(msg(`kind.${id}.noun`)),
}))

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
