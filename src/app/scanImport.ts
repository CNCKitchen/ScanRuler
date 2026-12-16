// SPDX-License-Identifier: AGPL-3.0-only
// Opening a scan: read the file in the worker, put it on the viewport, and
// start the session over on it — everything measured on the scan before goes
// with it. The panels' Open buttons, a dropped file and the scan.open command
// all come through here.

import type { RefObject } from 'react'
import { boundsOf } from '../core/geometry/bounds'
import { creaseSetting, type CreaseReport, type CreaseSetting } from '../core/geometry/crease'
import type { MeshUnits } from '../core/meshUnits'
import type { LoadedScan, MeshWorkerClient } from '../core/workerClient'
import { isStepFile } from '../core/formats'
import { useDeviation } from '../state/deviationStore'
import { clearHistory } from '../state/historyStore'
import { useMark } from '../state/markStore'
import { NO_SCAN_SIZE, useStore } from '../state/store'
import { useThickness } from '../state/thicknessStore'
import { meshUnitsFor } from '../state/unitsPromptStore'
import type { ScanMaps } from '../plugins/api'
import type { SceneManager } from '../viewer/SceneManager'
import type { ImportQueue } from './importQueue'
import { prepareScan, runImport, type PreparedScan } from './imports'
import type { SourceFiles } from './project'
import { scanLoaded } from './scanEvents'
import { forgetAllSurfaces } from './surfaces'
import { usePrefs } from '../state/prefsStore'
import { pluginBusy } from '../commands/activity'
import { fmtLen, lengthInputText, unitWord } from '../core/units'
import { noTrueSize } from '../core/scanScale'
import { msg, sentences, type Message } from '../i18n'
import { cloudSizeOfFile } from '../core/parsers/cloudSize'
import { CLOUD_POINT_BUDGET, thinQuestion } from '../core/parsers/thin'

const LARGE_TRIANGLE_WARNING = 5_000_000
/** The same work on a cloud: a mesh has about half as many vertices as
 *  triangles, and a cloud's fits go by its points. */
const LARGE_POINT_WARNING = LARGE_TRIANGLE_WARNING / 2

/** What became of the sharp-edge split, for the status line. Null when it
 *  went as asked and there is nothing to add. */
export function creaseNote(report: CreaseReport, crease: CreaseSetting): Message | null {
  const deg = crease.angleDeg
  if (report.skipped === 'budget') return msg('status.crease.budget', { deg })
  if (report.skipped === 'scan') return msg('status.crease.scan')
  if (report.skipped === 'off') return msg('status.crease.off')
  if (report.added === 0) return crease.mode === 'on' ? msg('status.crease.none', { deg }) : msg('status.crease.sharp')
  return msg('status.crease.split', { deg, n: report.added })
}

/** What the scan's file said besides its geometry, for the status line:
 *  the texture it wears or still wants, how a STEP part was cut. Sentences,
 *  none for a plain mesh. */
export function scanFileNote(mesh: LoadedScan): Message[] {
  const parts: Message[] = []
  const t = mesh.texture
  if (t?.kind === 'applied') parts.push(msg('status.loaded.coloured', { files: t.images.join(', ') }))
  else if (t?.kind === 'missing') parts.push(msg('status.loaded.textureMissing', { files: t.files.join(', ') }))
  if (mesh.step) {
    const { surfaceDeviation, unsound, faces, gaps } = mesh.step
    const units = usePrefs.getState().units
    parts.push(msg('status.loaded.step', { tolerance: `${lengthInputText(surfaceDeviation, units)} ${unitWord(units)}` }))
    if (unsound) {
      const places = gaps?.length ? msg('status.loaded.step.places', { n: gaps.length }) : null
      if (faces?.length) {
        parts.push(places ? msg('status.loaded.step.faces.open', { n: faces.length, places }) : msg('status.loaded.step.faces', { n: faces.length }))
      } else {
        parts.push(places ? msg('status.loaded.step.incomplete.open', { places }) : msg('status.loaded.step.incomplete'))
      }
    }
  }
  return parts
}

export interface ScanImportDeps {
  clientRef: RefObject<MeshWorkerClient | null>
  sceneRef: RefObject<SceneManager | null>
  sources: RefObject<SourceFiles>
  imports: ImportQueue
  maps: ScanMaps
  clearPreview: () => void
}

/** A workspace's own machinery at work on the scan — an alignment running
 *  in the worker, say (registerBusy): a new scan is refused rather than put
 *  under it, said on the error line. Asked when the open is asked for and
 *  again at the head of the import queue. */
function pluginRefuses(): boolean {
  const busy = pluginBusy()
  if (busy) useStore.getState().setError(msg('status.import.pluginBusy', { busy }))
  return busy !== null
}

export function scanImport({ clientRef, sceneRef, sources, imports, maps, clearPreview }: ScanImportDeps) {
  /** Put a prepared scan in place of the one there was — or none, for a
   *  project without one. */
  const commitScan = (prepared: PreparedScan | null) => {
    const store = useStore.getState()
    clearPreview()
    // A different scan invalidates the alignment and the map measured under
    // it, and its wall thickness along with them; the reference geometry
    // itself is still perfectly good — but for one the app made from the
    // session's own work, which goes with the work it was made from (the
    // worker was told so with the scan, by whoever opened it). The elements
    // go with the scan they were measured on, so the map against one of them
    // goes too.
    if (useDeviation.getState().nominalFromSession) {
      sceneRef.current?.clearNominal()
      sources.current.reference = null
      useDeviation.getState().clearNominal()
    }
    maps.deviation.current = null
    maps.deviationRgb.current = null
    maps.referenceMap.current = null
    maps.referenceRgb.current = null
    useDeviation.getState().clearReferenceMap()
    maps.elementField.current = null
    maps.elementRgb.current = null
    // The marked region is vertex indices into the scan being replaced — and
    // so is every surface an element rested on.
    maps.elementScope.current = null
    forgetAllSurfaces()
    maps.thickness.current = null
    maps.thicknessRgb.current = null
    useDeviation.getState().clearAlign()
    useDeviation.getState().clearElementMap()
    useDeviation.getState().clearScope()
    useThickness.getState().clear()
    // Nothing is marked on a part that is being replaced, and no gesture should
    // survive the swap.
    useMark.getState().reset()
    sources.current.scan = prepared?.source ?? null
    store.beginLoad(prepared?.source.name ?? '')
    useStore.setState({ scanColors: Boolean(prepared?.mesh.colors) })
    if (prepared) {
      prepared.view.commit()
      const { mesh } = prepared
      // The viewport measures the part as it lays it out; without one, the
      // same box is read off the vertices.
      const scene = sceneRef.current
      const bounds = scene ? null : boundsOf(mesh.positions, mesh.vertexCount)
      const modelSize = scene?.modelSize() ?? bounds!.radius
      store.finishLoad(mesh.vertexCount, mesh.triangleCount, modelSize, scene?.modelCenter() ?? bounds!.center)
      useStore.setState({ scanIsCloud: mesh.kind === 'cloud' })
      useMark.getState().sizeToModel(modelSize)
      useThickness.getState().suggestMaxThickness(2 * modelSize)
      scanLoaded({ positions: mesh.positions, indices: mesh.indices, modelSize })
    } else {
      sceneRef.current?.clearScan()
      useStore.setState({ fileName: null, modelSize: NO_SCAN_SIZE, modelCenter: [0, 0, 0] })
      scanLoaded(null)
    }
    // Project restoration still has work to do; the import owns this flag.
    useStore.setState({ busy: true })
    clearHistory()
  }

  /** An STL is asked about first — what units it is in — unless `units` is
   *  given: a file the instrument wrote itself, in millimetres like
   *  everything it holds. A question dismissed leaves the file unopened.
   *  `shouldStart`, asked at the head of the import queue — so it sees work
   *  made while the file waited — leaves it unopened when it says no. A
   *  point cloud of more than CLOUD_POINT_BUDGET points is offered thinned
   *  evenly to that many, unless `maxPoints` settles it: a count to thin to,
   *  or 0 for every point. */
  const openScan = async (file: File, units?: MeshUnits, shouldStart?: () => boolean, maxPoints?: number): Promise<void> => {
    if (pluginRefuses()) return
    const read = units ?? (await meshUnitsFor(file.name))
    if (!read) return
    const size = await cloudSizeOfFile(file)
    let keep = maxPoints !== undefined && maxPoints > 0 ? maxPoints : undefined
    if (maxPoints === undefined && size && size.points > CLOUD_POINT_BUDGET && typeof globalThis.confirm === 'function') {
      keep = globalThis.confirm(thinQuestion(file.name, size.points, size.exact)) ? CLOUD_POINT_BUDGET : undefined
    }
    const thinned = keep !== undefined && size && size.points > keep
      ? [msg(size.exact ? 'status.loaded.thinned' : 'status.loaded.thinnedAbout', { from: msg('number.count', { n: size.points }), n: keep })]
      : []
    await runImport(imports, msg(isStepFile(file.name) ? 'status.reading.step' : 'status.reading'), async () => {
      const client = clientRef.current!
      const crease = creaseSetting(useStore.getState())
      const prepared = await prepareScan(client, sceneRef.current, file, crease, undefined, read, 1, keep)
      try {
        // A reference made from the session's work goes with the scan.
        await client.commitImport({ scan: prepared.id, ...(useDeviation.getState().nominalFromSession ? { nominal: null } : {}) })
        commitScan(prepared)
        const mesh = prepared.mesh
        // A photogrammetry scan has no true size: said at once, since
        // everything measured before it is scaled is measured in no unit.
        const across = 2 * useStore.getState().modelSize
        const none = noTrueSize(useStore.getState().fileName, across, false)
        const budget = mesh.crease.skipped === 'budget' ? creaseNote(mesh.crease, crease) : null
        useStore.getState().setStatus(sentences([
          ...(read !== 'mm' ? [msg('status.loaded.units', { units: read })] : []),
          ...thinned,
          ...scanFileNote(mesh),
          mesh.kind === 'cloud' && mesh.vertexCount > LARGE_POINT_WARNING
            ? msg('status.loaded.largeCloud', { n: mesh.vertexCount })
            : mesh.kind !== 'cloud' && mesh.triangleCount > LARGE_TRIANGLE_WARNING
              ? msg('status.loaded.large', { n: mesh.triangleCount })
              : msg('status.loaded.ready'),
          ...(budget ? [budget] : []),
          ...(none
            ? [none.why === 'meshroom'
              ? msg('status.loaded.noSize.meshroom')
              : msg('status.loaded.noSize.off', { across: fmtLen(across, usePrefs.getState().units, 3) })]
            : []),
        ]))
      } finally {
        prepared.view.dispose()
        await client.discardImport([prepared.id])
      }
    }, () => !pluginRefuses() && (shouldStart?.() ?? true))
  }

  return { commitScan, openScan }
}
