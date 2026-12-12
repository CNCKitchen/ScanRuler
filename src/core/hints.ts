// SPDX-License-Identifier: AGPL-3.0-only
// Which control a new user should press next, read off the work itself.
//
// Deliberately not a scripted tour: nothing here counts clicks or remembers
// how far through a sequence anyone is. Each workspace is a short ladder of
// "what is still missing", answered from the same state the panels are drawn
// from. That is what lets it survive doing the steps out of order, undoing
// one, or dropping a different part in halfway through — and it is what makes
// it impossible for the ring to sit on a step that is already done.
//
// The ladder is optimistic about whether a control can be pressed: it names
// the step, and the ring is suppressed in CSS on anything disabled. So while a
// fit is still being collected, "Create element" is the named step but wears
// nothing, and the ring appears the moment the fit is ready.

import { msg, type Words } from '../i18n'

/** One workspace's worth of guidance. The workspace ids are the tracks — the
 *  app's own, and those of the plugins' workspaces. */
export type HintTrack = string

export interface HintStep {
  /** data-test of the control to ring — one control, in one place on screen. */
  target: string
  /** One line for the chip over the model, used only where nothing else on the
   *  stage is already saying it: a message, said in the language on screen
   *  where it is shown (a plugin whose words are not in the languages yet
   *  gives its line as text). */
  text: Words
}

/** What the ladder has to say: the step to press next, `'done'` once the
 *  workflow has been carried through to a result of its own, or null while the
 *  user is inside a step that narrates itself. */
export type HintResult = HintStep | 'done' | null

export interface HintInput {
  workspace: HintTrack
  /** Anything loading, fitting, aligning or measuring. Nothing is worth
   *  pointing at while the tool is mid-computation. */
  busy: boolean
  scanLoaded: boolean

  // Measure workspace.
  /** Elements that actually have geometry — a failed or pending fit is not a
   *  step the user has finished. */
  fittedElements: number
  dimensions: number
  draftOpen: boolean
  dimDraftOpen: boolean
  alignDraftOpen: boolean
  /** A section being made — its box narrates itself, like the alignment's. */
  sectionDraftOpen?: boolean

  // Deviation workspace.
  onElement: boolean
  referenceLoaded: boolean
  aligned: boolean
  mapReady: boolean
  /** A plane, cylinder or sphere exists to measure against. */
  targetAvailable: boolean
  targetChosen: boolean

  // Wall thickness workspace.
  thicknessReady: boolean

  /** A plugin's workspace: its step once the scan is open — see
   *  WorkspaceTab.useHintStep. */
  pluginStep?: HintResult

  // 2D Measure workspace. Its first step is an image, not the scan mesh.
  imageLoaded: boolean
}

/** The scan is the first step of every workspace. While it is missing there are
 *  two ways to open one on screen at once — the stage prompt's tile and the
 *  panel's slot — and they are the same action, so both wear the ring. Singling
 *  one out would imply a difference between them that does not exist. */
const OPEN_SCAN: HintStep = { target: 'open-scan', text: msg('hint.openScan') }

// The steps are made once: a step handed out again is the same object, so
// whoever keeps the answer sees it change only when the step does.
const OPEN_IMAGE: HintStep = { target: 'open-image', text: msg('hint.openImage') }
const MEASURE_THICKNESS: HintStep = { target: 'measure-thickness', text: msg('hint.thickness') }
const CREATE_ELEMENT: HintStep = { target: 'create-element', text: msg('hint.createElement') }
const ADD_DIMENSION: HintStep = { target: 'add-dimension', text: msg('hint.addDimension') }
const PICK_SHAPE: HintStep = { target: 'kindrow', text: msg('hint.pickShape') }
const FIT_SECOND: HintStep = { target: 'kindrow', text: msg('hint.fitSecond') }
const MEASURE_BETWEEN: HintStep = { target: 'new-dimension', text: msg('hint.measureBetween') }
const NO_TARGET: HintStep = { target: 'target-goto-measure', text: msg('hint.deviation.noTarget') }
const CHOOSE_TARGET: HintStep = { target: 'target-select', text: msg('hint.deviation.chooseTarget') }
const OPEN_REFERENCE: HintStep = { target: 'open-reference', text: msg('hint.deviation.openReference') }
const ALIGN: HintStep = { target: 'align-auto', text: msg('hint.deviation.align') }
const MEASURE_DEVIATION: HintStep = { target: 'measure-deviation', text: msg('hint.deviation.measure') }

export function nextHint(m: HintInput): HintResult {
  if (m.busy) return null
  // The flat workspace measures an image, not the scan mesh — its ladder
  // grows with the workspace, and for now only the front door is on it.
  if (m.workspace === 'flat') {
    return m.imageLoaded ? null : OPEN_IMAGE
  }
  if (!m.scanLoaded) return OPEN_SCAN
  if (m.workspace === 'deviation') return deviationLadder(m)
  if (m.workspace === 'thickness') {
    return m.thicknessReady ? 'done' : MEASURE_THICKNESS
  }
  if (m.workspace !== 'elements') return m.pluginStep ?? null
  return elementsLadder(m)
}

/** Open the scan, fit two elements, measure between them. A dimension is the
 *  result the workspace exists for, so one of those finishes the track — even
 *  a single-element one, which is why it is asked before the element count. */
function elementsLadder(m: HintInput): HintResult {
  // The alignment editor collects points and elements with a running
  // instruction of its own; a second voice over it would only compete. The
  // section editor is the same kind of box.
  if (m.alignDraftOpen || m.sectionDraftOpen) return null
  if (m.dimensions > 0) return 'done'
  if (m.draftOpen) return CREATE_ELEMENT
  if (m.dimDraftOpen) return ADD_DIMENSION
  if (m.fittedElements === 0) return PICK_SHAPE
  if (m.fittedElements === 1) return FIT_SECOND
  return MEASURE_BETWEEN
}

/** Two setups behind the same map, and they share only the scan: a reference
 *  part has to be loaded and best-fitted, an element only chosen. */
function deviationLadder(m: HintInput): HintResult {
  if (m.onElement) {
    if (!m.targetAvailable) return NO_TARGET
    if (!m.targetChosen) return CHOOSE_TARGET
    return 'done'
  }
  if (!m.referenceLoaded) return OPEN_REFERENCE
  if (!m.aligned) return ALIGN
  if (!m.mapReady) return MEASURE_DEVIATION
  return 'done'
}
