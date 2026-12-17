// SPDX-License-Identifier: AGPL-3.0-only
// Undo and redo, across every workspace. A step is one thing the user did —
// a store action named here or by a plugin, or a command wrapped whole —
// and holds the part of each store it changed, as it was before and after:
// one click can move several stores, and a step puts them all back
// together, in the workspace it was taken in. Files and maps are not copied:
// the scan is held by identity, and what was read off it is measured again
// after a step (see useProjectHistory). Nothing steps while something runs
// or an editor holds work, and a new scan, reference or image starts afresh.

import { msg, wordsOf, type Words } from '../i18n'
import en from '../locales/en'
import { create } from 'zustand'
import { draftHolds, useStore } from './store'
import { flatDraftHolds, useFlat } from './flatStore'
import { useDeviation } from './deviationStore'
import { useThickness } from './thicknessStore'
import { useShell, type Workspace } from './shellStore'
import { MemoryFile } from '../core/sourceFile'

/** The fields of a store's state named in `keys`, as a snapshot. */
export const pick = <T, K extends keyof T>(state: T, keys: readonly K[]): Pick<T, K> =>
  Object.fromEntries(keys.map((key) => [key, state[key]])) as Pick<T, K>

function captureCore() {
  return {
    measure: pick(useStore.getState(), ['elements', 'dimensions', 'sections', 'nextId', 'nextNumber', 'nextOfKind', 'nextDimensionId', 'nextOfDimGroup', 'nextSectionNumber', 'appliedAlignment', 'scanScale', 'modelCenter']),
    flat: pick(useFlat.getState(), ['subject', 'sheets', 'pxPerMm', 'calSource', 'elements', 'nextId', 'nameCounts', 'dimensions', 'nextDimId', 'dimCounts', 'datum', 'counts', 'nextCountId', 'notes', 'nextNoteId', 'turns', 'mirror', 'splitAxes', 'edgeSensitivity', 'showEdges', 'snapToEdge', 'showGrid']),
    deviation: pick(useDeviation.getState(), ['source', 'align', 'globalAlign', 'pairs', 'localMaxDistance', 'targetId', 'targetSide', 'targetFacingDeg', 'mapFacingDeg', 'targetScope', 'scopeCount', 'showElement', 'range', 'rangeLow', 'rangeAuto', 'maxDistance', 'maxDistanceAuto', 'bands', 'tolerance', 'showHistogram', 'showNominal', 'showScan', 'showMap', 'mapOn', 'split', 'probes', 'nextProbeId']),
    thickness: pick(useThickness.getState(), ['method', 'maxThickness', 'maxThicknessAuto', 'coneRays', 'coneAngleDeg', 'normalDeviationDeg', 'low', 'high', 'scaleAuto', 'bands', 'limit', 'showHistogram', 'probes', 'nextProbeId']),
    scope: hooks.getScope(),
    // The scan's file as the session holds it, by identity: an edit taken
    // into use puts another in its place, and a step back puts the one
    // before back — see beforeRestore.
    scan: hooks.getScan(),
  }
}

/** The app's own part of a snapshot; a plugin's sections sit beside it
 *  under their keys. */
export type CoreHistorySnapshot = ReturnType<typeof captureCore>
export type HistorySnapshot = CoreHistorySnapshot & { [key: string]: unknown }
export type HistoryPatch = Partial<CoreHistorySnapshot> & { [key: string]: unknown }

// ---- What plugins add ----------------------------------------------------------

/** One store's part in the history, kept under `key` beside the app's. */
export interface HistorySection<T = unknown> {
  key: string
  capture(): T
  /** Put a captured value back. */
  apply(value: T): void
  /** How a change is told: field by field — arrays element by element — the
   *  default; or by the captured value's identity, for a value that is
   *  replaced whole and never edited in place. */
  compare?: 'fields' | 'identity'
  /** The memory a captured value holds, for a section whose values are big
   *  buffers: the history is then bounded by HISTORY_BYTE_BUDGET as well as
   *  by its count of steps. */
  bytes?(value: T): number
}

/** A store's actions that are each one step of the history, labelled
 *  "`label`: action" — the action's own words from `labels`, or its name
 *  split into words. */
export interface HistoryActions {
  store: { getState: () => object; setState: (patch: object) => void }
  names: readonly string[]
  label: Words
  labels?: Readonly<Record<string, Words>>
}

/** A history of an editor's own, which undo and redo walk instead of the
 *  app's while it is active — and which opens the editor's workspace. */
export interface LocalHistory {
  workspace: Workspace
  /** How a step of it is named on the undo keys. */
  label: Words
  active(): boolean
  canUndo(): boolean
  canRedo(): boolean
  undo(): void
  redo(): void
}

/** Everything one participant — a plugin, or a part of one — adds. */
export interface HistoryParticipant {
  sections?: readonly HistorySection[]
  actions?: readonly HistoryActions[]
  /** Something is open or running that a step must not move under. */
  blocked?(): boolean
  local?: LocalHistory
  /** A React hook the undo keys call, so they are drawn again when
   *  `blocked` or `local` may have changed. Read from the participants
   *  registered before the keys are first drawn. */
  useWatch?(): unknown
  /** Around a step: after the app has put the scan and the alignment of the
   *  other side in place, before the stores are; and after the app has
   *  measured again what the step changed. */
  beforeRestore?(patch: HistoryPatch): Promise<void>
  afterRestore?(patch: HistoryPatch, previous: HistorySnapshot): Promise<void>
  /** Around the whole of a step, `restore` being all of it — the app putting
   *  the scan of the other side in place included: for a plugin whose
   *  machinery has to know beforehand that a scan swap is the history's
   *  (Merge keeps its layers across its own). Runs `restore` exactly once. */
  aroundRestore?(patch: HistoryPatch, restore: () => Promise<void>): Promise<void>
}

const participants: HistoryParticipant[] = []

function captureHistory(): HistorySnapshot {
  const snapshot: HistorySnapshot = captureCore()
  for (const p of participants) for (const s of p.sections ?? []) snapshot[s.key] = s.capture()
  return snapshot
}

/** How each key of a snapshot is compared: the app's identity keys, and the
 *  sections that asked for it. */
function comparedByIdentity(key: string): boolean {
  if (key === 'scope' || key === 'scan') return true
  for (const p of participants) for (const s of p.sections ?? []) if (s.key === key) return s.compare === 'identity'
  return false
}

interface Entry { before: HistoryPatch; after: HistoryPatch; label: Words; workspace: Workspace; group: number }
interface HistoryState { past: Entry[]; future: Entry[]; restoring: boolean; importing: boolean; revision: number }
export const useHistory = create<HistoryState>(() => ({ past: [], future: [], restoring: false, importing: false, revision: 0 }))
const LIMIT = 64
/** The most the steps kept may hold of the values sections weigh (see
 *  HistorySection.bytes) and of the scans held in memory: a few copies of a
 *  large mesh, not 64 of them. */
export const HISTORY_BYTE_BUDGET = 1024 ** 3
/** The app's own store actions that are each one step of the history, by
 *  the workspace they are made in. Each has its words under
 *  `history.action.<name>` in src/locales (tests/historyWords.test.ts holds
 *  that), so that no step reads as a function's name. */
export const CORE_STEPS = {
  measure: ['commitDraft', 'pickDraftPoint', 'removeElement', 'unlinkElement', 'toggleElementVisible', 'setAllElementsVisible', 'commitDimension', 'removeDimension', 'toggleDimensionVisible', 'setAllDimensionsVisible', 'commitSection', 'removeSection', 'toggleSectionVisible', 'setAllSectionsVisible'],
  flat: ['commitDraft', 'deleteElement', 'toggleElementVisible', 'setAllElementsVisible', 'commitDim', 'deleteDimension', 'toggleDimensionVisible', 'setAllDimensionsVisible', 'finishCount', 'deleteCount', 'toggleCountVisible', 'addNote', 'setNoteText', 'moveNote', 'finishNote', 'deleteNote', 'toggleNoteVisible', 'addDatumPick', 'clearDatum', 'turnSheet', 'mirrorSheet', 'applyCalibration', 'applyProfile', 'setSplitAxes', 'setEdgeSensitivity', 'setShowEdges', 'setSnapToEdge', 'setShowGrid'],
  deviation: ['setSource', 'setTarget', 'flipTargetSide', 'setTargetFacing', 'setMapFacing', 'setShowElement', 'setTargetScope', 'markScope', 'clearScope', 'resolveAlign', 'revertToGlobal', 'clearAlign', 'setLocalMaxDistance', 'setRange', 'setRangeEnds', 'setRangeLinked', 'setMaxDistance', 'setBands', 'setTolerance', 'setShowHistogram', 'setShowNominal', 'setShowScan', 'setShowMap', 'setMapOn', 'setSplit', 'addProbe', 'removeProbe', 'clearProbes', 'addPickPoint', 'undoPair', 'clearPairs'],
  thickness: ['setMethod', 'setMaxThickness', 'setConeRays', 'setConeAngle', 'setNormalDeviation', 'setLow', 'setHigh', 'setBands', 'setLimit', 'setShowHistogram', 'addProbe', 'removeProbe', 'clearProbes'],
} as const

/** What an action is called in a step's name: its own words where it was
 *  given any, the app's for an action of that name, and failing both the
 *  name itself split into words — which reads in English, and says a key
 *  is missing. */
function actionWords(name: string, labels: Readonly<Record<string, Words>> | undefined): Words {
  const own = labels?.[name]
  if (own !== undefined) return own
  const key = `history.action.${name}`
  return key in en ? { key } : name.replace(/([A-Z])/g, ' $1').toLowerCase()
}
let depth = 0
let group = 0
let nextGroup = 0
let paused = 0
let epoch = 0

interface Hooks {
  getScope: () => Uint32Array | null
  setScope: (scope: Uint32Array | null) => void
  getScan: () => object | null
  beforeRestore: (patch: HistoryPatch) => Promise<void>
  afterRestore: (patch: HistoryPatch, previous: HistorySnapshot) => Promise<void>
  runRestore: (job: () => Promise<void>) => Promise<void>
  blocked: () => boolean
}
const defaults: Hooks = { getScope: () => null, setScope: () => {}, getScan: () => null, beforeRestore: async () => {}, afterRestore: async () => {}, runRestore: (job) => job(), blocked: () => false }
let hooks = defaults
export function configureHistory(next: Partial<Hooks>): () => void {
  hooks = { ...defaults, ...next }
  return () => { hooks = defaults }
}
export const beginHistoryGroup = () => { group = ++nextGroup }
export const endHistoryGroup = () => { group = 0 }
export function clearHistory(): void {
  epoch++
  group = 0
  useHistory.setState((s) => ({ past: [], future: [], revision: s.revision + 1 }))
}

const sameValue = (a: unknown, b: unknown) => a === b ||
  (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((value, index) => value === b[index]))
const same = (a: object, b: object) => Object.keys(a).every((k) => sameValue((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
function record(before: HistorySnapshot, after: HistorySnapshot, label: Words, workspace: Workspace, generation: number, stepGroup = group) {
  if (generation !== epoch) return // A source replacement starts another document.
  const keys = Object.keys(before).filter((key) =>
    comparedByIdentity(key) ? before[key] !== after[key] : !same(before[key] as object, after[key] as object))
  if (!keys.length) return
  const previous = pick(before, keys), next = pick(after, keys)
  useHistory.setState((state) => {
    const last = state.past.at(-1)
    const entry = { before: previous, after: next, label, workspace, group: stepGroup }
    if (stepGroup && !state.future.length && last?.group === stepGroup && last.workspace === workspace) {
      return { past: [...state.past.slice(0, -1), { ...last, before: { ...previous, ...last.before }, after: { ...last.after, ...next } }], future: [] }
    }
    return { past: withinBudget([...state.past.slice(-(LIMIT - 1)), entry]), future: [] }
  })
}

/** What a scan a step holds keeps in memory: an edit's bytes (a MemoryFile)
 *  do — a cloud cleaned again and again would pin a copy a step — a file on
 *  disk does not. */
export function scanBytes(scan: unknown): number {
  const file = (scan as { file?: unknown } | null)?.file
  return file instanceof MemoryFile ? file.size : 0
}

const SCAN_WEIGHT: Pick<HistorySection, 'key' | 'bytes'> = { key: 'scan', bytes: scanBytes }

/** The newest of `past` whose weighed values stay within the byte budget —
 *  each value counted once, as neighbouring steps share it by identity —
 *  and always the newest step itself. */
function withinBudget(past: Entry[]): Entry[] {
  const weighed = [SCAN_WEIGHT, ...participants.flatMap((p) => p.sections ?? []).filter((s) => s.bytes)]
  const seen = new Set<unknown>()
  let total = 0
  for (let i = past.length - 1; i >= 0; i--) {
    for (const side of [past[i].before, past[i].after]) {
      for (const s of weighed) {
        const value = side[s.key]
        if (value === undefined || value === null || seen.has(value)) continue
        seen.add(value)
        total += s.bytes!(value)
      }
    }
    if (total > HISTORY_BYTE_BUDGET && i < past.length - 1) return past.slice(i + 1)
  }
  return past
}

/** Wrap a user command, including nested store actions, as a single step. */
export function historyAction<T>(label: Words, job: () => T): T {
  if (depth || paused || useHistory.getState().restoring || useStore.getState().busy || hooks.blocked()) return job()
  const before = captureHistory(), workspace = useShell.getState().workspace, generation = epoch
  depth++
  try { return job() }
  finally { depth--; record(before, captureHistory(), label, workspace, generation) }
}

/** Run `job` with nothing it changes recorded as a step: a read-only
 *  command that has to switch what is shown — a picture with the scan put
 *  away, a reading that needs the reference's map on — goes through the
 *  same store actions a person's click does, and each of those is a step
 *  that would clear the redo stack (issue 34). */
export function withoutHistory<T>(job: () => T): T {
  paused++
  try { return job() }
  finally { paused-- }
}

/** Async geometry commands must complete before their after-state is recorded. */
export async function historyAsync(label: Words, job: () => Promise<void>): Promise<void> {
  if (paused || useHistory.getState().restoring) return job()
  const before = captureHistory(), workspace = useShell.getState().workspace, generation = epoch
  paused++
  try { await job() }
  // An async step is a command of its own: it never joins the edit group a
  // focused field or a held pointer happens to have open while it runs.
  finally { paused--; record(before, captureHistory(), label, workspace, generation, 0) }
}

/** A dimension box with something in it — a slot filled, or an edit. The
 *  empty one Add dimension leaves open for the next is not in the way —
 *  not of undo, and not of the leave-page warning (see useRecovery). */
export const dimHolds = (d: { refs: readonly (number | null)[]; editId?: number } | null) =>
  d !== null && (d.editId !== undefined || d.refs.some((r) => r !== null))

export function historyBlocked(): boolean {
  const s = useStore.getState(), f = useFlat.getState(), d = useDeviation.getState(), t = useThickness.getState()
  // A kind merely in hand — the empty draft Create leaves behind — blocks
  // nothing; a box with work in it does.
  return useHistory.getState().restoring || paused > 0 || hooks.blocked() || s.busy || f.imageBusy ||
    d.nominalBusy || d.alignStatus === 'running' || d.mapStatus === 'running' || t.status === 'running' ||
    !!(draftHolds(s.draft) || dimHolds(s.dimDraft) || s.alignDraft || s.scaleDraft || s.sectionDraft || flatDraftHolds(f.draft) || dimHolds(f.dimDraft) || f.tool.kind !== 'none') ||
    participants.some((p) => p.blocked?.())
}

/** The editor's history undo and redo walk instead of the app's, if one is
 *  active. */
export function activeLocalHistory(): LocalHistory | null {
  for (const p of participants) if (p.local?.active()) return p.local
  return null
}

function apply(patch: HistoryPatch) {
  if (patch.measure) useStore.setState(patch.measure)
  // An empty box in hand stays in hand across the step; one with work in it
  // (never, while undo is not blocked) would point at what the step moves.
  if (patch.flat) useFlat.setState((s) => ({ ...patch.flat, draft: flatDraftHolds(s.draft) ? null : s.draft, dimDraft: dimHolds(s.dimDraft) ? null : s.dimDraft, tool: { kind: 'none' }, subjectVersion: s.subjectVersion + 1 }))
  if (patch.deviation) useDeviation.setState({ ...patch.deviation, picking: false, pendingScan: null, marking: false })
  if (patch.thickness) useThickness.setState(patch.thickness)
  for (const p of participants) for (const s of p.sections ?? []) if (s.key in patch) s.apply(patch[s.key])
  if ('scope' in patch) {
    hooks.setScope(patch.scope ?? null)
    useDeviation.setState((s) => ({ scopeVersion: s.scopeVersion + 1 }))
  }
}

async function travel(redo: boolean): Promise<void> {
  if (historyBlocked()) return
  const local = activeLocalHistory()
  if (local) {
    useShell.getState().setWorkspace(local.workspace)
    if (redo) local.redo(); else local.undo()
    return
  }
  const entry = (redo ? useHistory.getState().future : useHistory.getState().past).at(-1)
  if (!entry) return
  const patch = redo ? entry.after : entry.before
  const previous = captureHistory()
  useHistory.setState({ restoring: true })
  epoch++
  try {
    const step = async () => {
      await hooks.beforeRestore(patch)
      const done: HistoryParticipant[] = []
      try {
        for (const p of participants) { await p.beforeRestore?.(patch); done.push(p) }
      } catch (error) {
        // The app's part has already swapped the scan or moved it: a
        // participant that fails puts it back, and those before it, so the
        // scan stays on the same side of the step as the stores.
        const back = pick(previous, Object.keys(patch))
        await hooks.beforeRestore(back)
        for (const p of done) await p.beforeRestore?.(back)
        throw error
      }
      apply(patch)
      useShell.getState().setWorkspace(entry.workspace)
      useHistory.setState((s) => redo
        ? { future: s.future.slice(0, -1), past: [...s.past, entry], revision: s.revision + 1 }
        : { past: s.past.slice(0, -1), future: [...s.future, entry], revision: s.revision + 1 })
      await hooks.afterRestore(patch, previous)
      for (const p of participants) await p.afterRestore?.(patch, previous)
      useStore.getState().setStatus(msg(redo ? 'history.redone' : 'history.undone', { step: entry.label }))
    }
    // The participants that wrap a step, the first registered outermost.
    const wrapped = participants.reduceRight<() => Promise<void>>(
      (inner, p) => (p.aroundRestore ? () => p.aroundRestore!(patch, inner) : inner),
      step,
    )
    await hooks.runRestore(wrapped)
  } catch (error) {
    // A participant that failed after the app's own part may have left the
    // app busy: nothing is running any more.
    useStore.setState({ busy: false })
    useStore.getState().setError(msg('history.restoreFailed', { reason: wordsOf(error) }))
  } finally { useHistory.setState({ restoring: false }) }
}
export const undo = () => travel(false)
export const redo = () => travel(true)

/** Explicit action lists exclude worker results, pointer hover and camera
 *  navigation. Immutable store data is shared; files and map buffers are absent. */
let wrapActions: ((a: HistoryActions) => () => void) | null = null

/** Take part in the history — see HistoryParticipant. The returned function
 *  ends it. */
export function registerHistory(participant: HistoryParticipant): () => void {
  // A section shares the snapshot with the app's parts and every other
  // participant's: a key taken twice would silently overwrite one of them.
  const taken = new Set([...Object.keys(captureCore()), ...participants.flatMap((p) => (p.sections ?? []).map((s) => s.key))])
  for (const s of participant.sections ?? []) {
    if (taken.has(s.key)) throw new Error(`Two history sections share the key "${s.key}".`)
    taken.add(s.key)
  }
  participants.push(participant)
  const unwrap = wrapActions ? (participant.actions ?? []).map((a) => wrapActions!(a)) : []
  return () => {
    unwrap.forEach((u) => u())
    const i = participants.indexOf(participant)
    if (i >= 0) participants.splice(i, 1)
  }
}

/** The participants' watch hooks, as the undo keys call them. */
export const historyWatchers = (): (() => unknown)[] => participants.flatMap((p) => (p.useWatch ? [p.useWatch] : []))

export function installHistory(): () => void {
  const cleanups: (() => void)[] = []
  function wrap<T extends object>(store: { getState: () => T; setState: (patch: Partial<T>) => void }, names: readonly (keyof T)[], workspace: Words, labels?: Readonly<Record<string, Words>>) {
    const original = store.getState()
    const patch: Partial<T> = {}
    for (const name of names) {
      const fn = original[name]
      if (typeof fn !== 'function') throw new Error(`Missing history action: ${String(name)}`)
      const label = msg('history.step', { area: workspace, action: actionWords(String(name), labels) })
      const replacement = (...args: unknown[]) => historyAction(label, () => {
        const deviation = useDeviation.getState()
        const targetId = useDeviation.getState().targetId
        const oldTarget = useStore.getState().elements.find((el) => el.id === targetId)
        const result = fn(...args)
        if ((store as unknown) === useStore) {
          const target = useStore.getState().elements.find((el) => el.id === targetId)
          if (oldTarget && !target) useDeviation.getState().clearElementMap()
          else if (oldTarget && (oldTarget.fit !== target?.fit || oldTarget.extend !== target?.extend) && useDeviation.getState().source === 'element') {
            useDeviation.getState().clearProbes()
          }
        }
        const nextDeviation = useDeviation.getState()
        if (nextDeviation.source === 'element' && (deviation.targetSide !== nextDeviation.targetSide ||
          deviation.targetFacingDeg !== nextDeviation.targetFacingDeg || deviation.targetScope !== nextDeviation.targetScope ||
          deviation.scopeVersion !== nextDeviation.scopeVersion)) nextDeviation.clearProbes()
        // Capture section sheets in the same step as deletion, before the UI
        // effect that normally removes orphaned sheets has a chance to run.
        if (name === 'removeSection') useFlat.getState().dropSections(useStore.getState().sections.map((s) => s.id))
        return result
      })
      patch[name] = replacement as T[keyof T]
      cleanups.push(() => { if (store.getState()[name] === replacement) store.setState({ [name]: fn } as Partial<T>) })
    }
    store.setState(patch)
    return () => {
      for (const name of names) {
        const fn = original[name]
        if (store.getState()[name] === patch[name]) store.setState({ [name]: fn } as Partial<T>)
      }
    }
  }
  wrap(useStore, CORE_STEPS.measure, msg('history.area.measure'))
  wrap(useFlat, CORE_STEPS.flat, msg('history.area.flat'))
  wrap(useDeviation, CORE_STEPS.deviation, msg('history.area.deviation'))
  wrap(useThickness, CORE_STEPS.thickness, msg('history.area.thickness'))
  // The participants' actions: those registered already, and those that
  // register while the history stands.
  const wrapOf = (a: HistoryActions) =>
    wrap(a.store as { getState: () => Record<string, unknown>; setState: (p: Record<string, unknown>) => void }, [...a.names], a.label, a.labels)
  const unwrapParticipants = participants.flatMap((p) => (p.actions ?? []).map(wrapOf))
  wrapActions = wrapOf
  return () => {
    wrapActions = null
    unwrapParticipants.reverse().forEach((u) => u())
    cleanups.reverse().forEach((cleanup) => cleanup())
    clearHistory()
  }
}
