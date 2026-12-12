// SPDX-License-Identifier: AGPL-3.0-only
// Scaling the scan to its true size — the Scale part box of the Alignment
// group and scan.scale both work through this. See core/scanScale for what a
// scale is.
//
// The scan is read again from its file at the new factor, as another version
// of it (scanSwap): the factor goes in before the mesh is welded, as a file's
// units do, so everything built on the mesh sees the true size from the
// start, a project and a restarted worker read it the same way, and a step of
// the undo history crosses it as it crosses an edit. The weld matches
// vertices on their exact values, so the scan read at another size has the
// same vertices in the same order: seeds and marked surfaces stay valid.
//
// What does not scale with it is refused rather than left behind: work of a
// plugin's built on the scan at its old size (a model, notes), items measured
// on a section's 2D sheet, anything open in an editor.

import type { RefObject } from 'react'
import { factorProblem, scaleRigid, type ScaleReference } from '../core/scanScale'
import { useDeviation } from '../state/deviationStore'
import { useFlat } from '../state/flatStore'
import { sheetKeyOf } from '../state/flatModel'
import { historyAsync } from '../state/historyStore'
import { useStore } from '../state/store'
import { useThickness } from '../state/thicknessStore'
import type { SceneManager } from '../viewer/SceneManager'
import type { ImportQueue } from './importQueue'
import { runImport } from './imports'
import { holdsWords, type SourceFiles } from './project'
import { projectSections } from './projectSections'
import type { ScanSource } from './scanSwap'
import type { ElementKind } from '../core/types'
import type { Rigid } from '../core/deviation/rigid'
import { msg, type Words } from '../i18n'

export interface PartScaleDeps {
  sceneRef: RefObject<SceneManager | null>
  sources: RefObject<SourceFiles>
  imports: ImportQueue
  swapScan: (source: ScanSource, transform: Rigid | null) => Promise<void>
  remeasureScan: (refit: boolean) => Promise<void>
  runFit: (id: number, kind: ElementKind, seeds: number[], selection?: Uint32Array, regionsOnly?: boolean) => Promise<unknown>
}

/** A list as a sentence has it: "a, b and c", joined in the language it is
 *  said in. */
const listed = (items: Words[]): Words =>
  items.length > 1
    ? msg('scale.list.and', { head: items.slice(0, -1).reduce((a, b) => msg('scale.list.comma', { a, b })), last: items.at(-1)! })
    : (items[0] ?? '')

/** How many items the 2D sheets of sections hold — measured on a cut at the
 *  old size, they would not fit the cut taken again. */
function sectionSheetItems(): number {
  const f = useFlat.getState()
  let n = 0
  const count = (sheet: { elements: unknown[]; dimensions: unknown[]; counts: unknown[]; notes: unknown[] }) =>
    sheet.elements.length + sheet.dimensions.length + sheet.counts.length + sheet.notes.length
  for (const [key, sheet] of Object.entries(f.sheets)) if (key.startsWith('section:') && key !== sheetKeyOf(f.subject)) n += count(sheet)
  if (f.subject.kind === 'section') n += count(f)
  return n
}

/** Why the scan cannot be scaled now, in a sentence, or null when it can. */
export function scaleRefusal(sources: SourceFiles): Words | null {
  const s = useStore.getState()
  if (!s.fileName || !sources.scan) return msg('scale.refusal.noScan')
  if (s.busy) return msg('scale.refusal.busy')
  if (s.draft || s.dimDraft || s.alignDraft || s.sectionDraft) return msg('scale.refusal.open')
  const open = projectSections().filter((p) => p.hasDraft?.()).map((p) => p.key)
  if (open.length > 0) return msg('scale.refusal.openElsewhere')
  // What the other workspaces hold is named in their own words, which are
  // not in the languages yet.
  const behind: Words[] = []
  for (const p of projectSections()) {
    if (p.scaleHolds) behind.push(...p.scaleHolds())
    else {
      const held = p.holds?.()
      if (held) behind.push(...holdsWords(Object.fromEntries(Object.entries(held).filter(([, n]) => n > 0))))
      else if (p.holdsWork?.()) behind.push(p.key)
    }
  }
  const items = sectionSheetItems()
  if (items > 0) behind.push(msg('scale.refusal.sheetItems', { n: items }))
  if (behind.length === 0) return null
  return msg('scale.refusal.holds', { held: listed(behind) })
}

export function partScale({ sceneRef, sources, imports, swapScan, remeasureScan, runFit }: PartScaleDeps) {
  /**
   * Scale the scan by `factor` about the zero point of the frame it stands
   * in, with everything measured on it; `references` are what the factor was
   * read from, kept as the record. One step of the undo history. True when it
   * went through; otherwise the store's error says why.
   */
  const applyScale = async (factor: number, references: ScaleReference[] = []): Promise<boolean> => {
    const problem = factorProblem(factor) ?? scaleRefusal(sources.current)
    if (problem) {
      useStore.getState().setError(problem)
      return false
    }
    let done = false
    // i18n-ok: the step's name in the undo history, which is kept in English
    const step = `Scale part ×${+factor.toPrecision(6)}`
    await runImport(imports, msg('scale.status.scaling'), () => historyAsync(step, async () => {
      const source = sources.current.scan!
      const before = useStore.getState()
      const pose = before.appliedAlignment ? scaleRigid(before.appliedAlignment, factor) : null
      const read = (source.scale ?? 1) * factor
      // Read at the new size, in the pose that size puts it in.
      await swapScan({ ...source, scale: read }, pose)
      useStore.getState().applyScale(factor, { factor: (before.scanScale?.factor ?? 1) * factor, references })
      // A wall is `factor` times as thick, and its pins sit `factor` times as
      // far out; the map itself is measured again below.
      useThickness.setState((t) => ({
        probes: t.probes.map((p) => ({ ...p, point: [p.point[0] * factor, p.point[1] * factor, p.point[2] * factor], value: p.value * factor })),
      }))
      // The fit to the reference part was made at the old size and no longer
      // holds: the scan is a different size against the same reference.
      useDeviation.getState().clearAlign()
      await remeasureScan(false)
      // A sphere held at a known diameter is fitted again: scaled, its
      // radius is no longer the one it holds.
      await Promise.all(useStore.getState().elements.map((el) =>
        el.source.type === 'fitted' && el.source.settings.knownDiameter !== undefined
          ? runFit(el.id, el.kind, el.source.seeds, el.source.selection)
          : Promise.resolve()))
      sceneRef.current?.frameAll()
      done = true
    }))
    if (done) useStore.getState().setStatus(msg('scale.status.scaled', { factor: +factor.toPrecision(6) }))
    return done
  }

  return { applyScale, refusal: () => scaleRefusal(sources.current) }
}
