// SPDX-License-Identifier: AGPL-3.0-only
// The Mesh Tools workspace's verbs, outside React — what the panel's buttons
// and the workspace's commands (meshCommands.ts) both run.
//
// Reduce mesh makes something beside the scan: the scan reduced for CAD, which
// lives in the scene where it moves with the scan through every alignment,
// its deviation field in refs kept here because the hover reading reads it
// too. It is a preview until applied, which makes it the edited copy. So is
// Wrap's skin round the part, worked out in a worker of its own that Cancel
// stops. Trim to
// scan makes something beside the scan too: a body cut to fit the scan's break,
// the break found and marked on the part to be put right by hand first. Remove islands,
// Delete marked, Flip normals, Cut, Mirror, Stretch, Magic extend, Fill holes, Smooth, Shrink / expand,
// Boolean and Shell edit a copy of the scan: the first edit makes it, the worker hands back the
// copy as it is to be, it is kept as a file and loaded beside the scan — the
// worker's and the viewport's, which shows it in the scan's place while Mesh
// Tools is open. Every other workspace goes on measuring the scan as it was.
// Use for analysis takes the copy into use: it is loaded in place of the scan
// under everything measured on it. Each edit, and taking the copy into use, is
// one step of the undo history; a step back loads the file from before it the
// same way, which is why the swaps are here for the history to call as well.
//
// useMeshPlugin makes one session and draws from it; under a test it stands
// without a viewport — every scene call in it is optional.

import type { RefObject } from 'react'
import { meshSceneOf } from '../viewer/meshScene'
import type { MeshWorkerClient } from '../../../src/core/workerClient'
import type { Vec3 } from '../../../src/core/types'
import { meshToolsOf } from '../core/meshClient'
import { MESH_TOOLS, type ScanEditRequest, type ScanEdited, type TrimBody } from '../core/protocol'
import { rigidApplyToPoints, rigidInvert, type Rigid } from '../../../src/core/deviation/rigid'
import { composeVertexMaps, summarizeCopyDeviation } from '../core/edit'
import type { BooleanTool } from '../core/boolean'
import type { BorePick } from '../core/bores'
import type { TrimReport } from '../core/trimToScan'
import { buildBinaryPly } from '../core/plyWriter'
import { cutPlaneOf } from '../core/cutPlane'
import { pickingPiece, stretchSetupOf } from './stretchSetup'
import { patternSetupOf } from './patternSetup'
import type { SceneManager } from '../../../src/viewer/SceneManager'
import { useStore } from '../../../src/state/store'
import { useShell } from '../../../src/state/shellStore'
import { useMark } from '../../../src/state/markStore'
import { historyAsync, historyBlocked, registerHistory } from '../../../src/state/historyStore'
import { factorText, reduceSettingsOf, useMeshTools, type ScanEdit } from '../state/meshStore'
import type { ImportQueue } from '../../../src/app/importQueue'
import { runImport } from '../../../src/app/imports'
import type { SourceFiles } from '../../../src/app/project'
import { editedCopy, editedCopyBytes, type EditedCopy } from '../state/editedCopy'
import type { ScanSource } from '../../../src/app/scanSwap'
import { onScan } from '../../../src/app/scanEvents'
import { meanEdgeLength } from '../core/smooth'
import type { OfferedSolid, SolidMesh } from '../../../src/app/solids'
import { booleanSolids, namesOf } from './booleanSolids'
import { creaseSetting } from '../../../src/core/geometry/crease'
import type { ReduceReport } from '../core/reduce'
import type { MeshCloudReport, MeshCloudSettings } from '../core/meshCloud'
import { WrapCancelled, WrapClient } from '../core/wrapClient'
import type { WrapReport } from '../core/wrap'
import { boundLength } from '../../../src/app/useUnits'
import type { DisplayUnits } from '../../../src/core/units'
import { typedLen } from '../ui/meshFormat'
import { sentences, t as onScreen, wordsOf, type Words } from '../../../src/i18n'
import { msg } from '../words'
import { MemoryFile } from '../../../src/core/sourceFile'

/** A count as a sentence takes it: written with the language's separator
 *  between thousands where it is said. */
const num = (n: number) => msg('number.count', { n })

/** A step of the undo history made in this workspace: "Mesh Tools: cut". */
const step = (action: Words) => msg('history.step', { area: msg('mesh.tab.label'), action })

/** What mending a moved surface did, for the status line: the points
 *  merged where it closed up on itself — a strip beside an edge, a fold —
 *  and those eased where it would have folded. A sentence each. */
function mended(merged: number, eased: number, what: 'surface' | 'skin'): Words[] {
  return [
    ...(merged > 0 ? [msg(what === 'surface' ? 'mesh.status.mended.surface.merged' : 'mesh.status.mended.skin.merged', { n: merged })] : []),
    ...(eased > 0 ? [msg('mesh.status.mended.eased', { n: eased })] : []),
  ]
}

const UNDO_IT = msg('mesh.status.undo.it')

/** The chord a solid is meshed to for a boolean, mm: the one Compare in
 *  Deviation meshes bodies to, a bore's wall within a hundredth of its
 *  round. */
const BOOLEAN_CHORD_MM = 0.01

/** How an edit is run: by the panel — a step of the undo history of its
 *  own, refused while anything is open that the copy would change under —
 *  or inside a step a command opened, which checked that before it did. */
export interface EditRun {
  inStep?: boolean
  /** The units the status line gives its lengths in: the panel passes the
   *  ones on screen; a command leaves them, and its answer is in mm. What is
   *  kept of the edit is in mm either way. */
  units?: DisplayUnits
}

/** The lengths of a status line, in the units a run asked for: mm unless
 *  asked. */
const lengthsOf = (units: DisplayUnits = 'mm') => boundLength(units)

/** A marking taken off the part: the mesh's own vertices it covers, and the
 *  triangles that show marked — three of those vertices each. */
export interface Marking {
  vertices: Uint32Array
  triangles: Uint32Array
}

/** What an edit that landed did: the line in the list of edits, the status
 *  line, and the worker's report. */
export interface EditLanded {
  edit: ScanEdit
  status: Words
  report:
    | ScanEdited['report']
    | { kind: 'pieces'; survey: { pieces: number; islands: number; islandTriangles: number } }
    | { kind: 'reduce'; report: ReduceReport }
    | { kind: 'wrap'; report: WrapReport }
}

/** A piece Trim to scan made: its report, and the body it was cut of. */
export interface TrimLanded {
  report: TrimReport
  name: string
  status: Words
}

export type MeshToolsSession = ReturnType<typeof createMeshToolsSession>

export function createMeshToolsSession({
  clientRef,
  sceneRef,
  sources,
  imports,
  swapScan,
  remapScan,
  remeasureScan,
}: {
  clientRef: RefObject<MeshWorkerClient | null>
  sceneRef: RefObject<SceneManager | null>
  sources: RefObject<SourceFiles>
  imports: ImportQueue
  swapScan: (source: ScanSource, transform: Rigid | null) => Promise<void>
  remapScan: (vertexMap: Int32Array) => void
  remeasureScan: (refit: boolean) => Promise<void>
}) {
  // How far the reduced mesh strays from each scan vertex, and how far the
  // edited copy is from the scan in use at each of the copy's vertices, with
  // their paint. The reduced mesh itself lives in the scene, where it moves
  // with the scan.
  const reduceField: { current: Float32Array | null } = { current: null }
  const reduceRgb: { current: Uint8Array | null } = { current: null }
  // The reduced mesh as Apply takes it, in the frame the scan was opened in:
  // the scene's own moves with every alignment, and there is none without a
  // viewport.
  const reducedMesh: { current: { positions: Float32Array; indices: Uint32Array; vertexMap: Int32Array } | null } = { current: null }
  const copyField: { current: Float32Array | null } = { current: null }
  const copyRgb: { current: Uint8Array | null } = { current: null }
  // The wrap on hand as Apply takes it — in the frame the scan was opened
  // in, as the reduced mesh is kept — with the vertex count of the mesh it
  // was made of, whose vertices it keeps none of.
  const wrapped: { current: { positions: Float32Array; indices: Uint32Array; from: number } | null } = { current: null }
  const wrapClient = new WrapClient()
  /** Bumped by every cancel: a wrap still waiting for its triangles sees it
   *  moved and never starts. */
  let wrapStops = 0

  const tools = () => meshToolsOf(clientRef.current!)

  // ---- Reduce mesh ------------------------------------------------------------

  /** Reduce the scan as the panel says. The report when a result landed;
   *  null when it failed — the store says why — or the mesh changed under
   *  it. */
  const reduce = async (units: DisplayUnits = 'mm'): Promise<ReduceReport | null> => {
    const client = tools()
    const scanVersion = client.scanVersion
    const editedVersion = client.editedVersion
    const m = useMeshTools.getState()
    // The frame the worker reduces in: an alignment applied after this waits
    // behind the reduction there.
    const alignment = useStore.getState().appliedAlignment
    m.begin()
    useStore.getState().setStatus(msg('mesh.status.reducing'))
    try {
      // The worker reduces the mesh Mesh Tools works on — the edited copy, or
      // the scan — as it stands, every alignment baked in.
      // One applied while this runs waits behind it there, and reaches the
      // reduced mesh through the scene like it reaches the scan.
      const result = await client.reduce(reduceSettingsOf(m))
      if (scanVersion !== client.scanVersion || editedVersion !== client.editedVersion) return null
      const positions = result.positions.slice()
      if (alignment) rigidApplyToPoints(rigidInvert(alignment), positions)
      reducedMesh.current = { positions, indices: result.indices, vertexMap: result.vertexMap }
      meshSceneOf(sceneRef.current)?.setReducedMesh(result)
      reduceField.current = result.deviation
      reduceRgb.current = null
      useMeshTools.getState().resolve(result.report)
      const r = result.report
      const tol = typedLen(r.settings.tolerance, units)
      useStore.getState().setStatus(
        r.held
          ? msg('mesh.status.reduced.held', { triangles: num(r.triangles), from: num(r.inputTriangles), tolerance: tol })
          : msg('mesh.status.reduced.past', { triangles: num(r.triangles), from: num(r.inputTriangles), reached: boundLength(units).fmt(r.p999, 3), tolerance: tol }),
      )
      return r
    } catch (e) {
      if (scanVersion !== client.scanVersion || editedVersion !== client.editedVersion) return null
      useMeshTools.getState().fail(wordsOf(e))
      useStore.getState().setStatus('')
      return null
    }
  }

  /** Reduce the scan as the panel says. True when a result landed. */
  const runReduce = async (units: DisplayUnits = 'mm'): Promise<boolean> => (await reduce(units)) !== null

  /** Put the reduction on hand away: the mesh it was made of is shown again,
   *  as it always stood. */
  const discardReduction = () => {
    meshSceneOf(sceneRef.current)?.setReducedMesh(null)
    reducedMesh.current = null
    reduceField.current = null
    reduceRgb.current = null
    useMeshTools.getState().dropResult()
  }

  // ---- Wrap ---------------------------------------------------------------------

  /** Wrap the mesh as the panel says: a preview beside it, shown over it,
   *  until it is applied. The report when one landed; null when it failed —
   *  the store says why — was cancelled, or the mesh changed under it.
   *  `tolerance` is how far the wrap's reduction may stray, mm — a command's;
   *  the panel's is a sixteenth of the grid's cell. */
  const wrap = async (units: DisplayUnits = 'mm', tolerance?: number): Promise<WrapReport | null> => {
    const client = tools()
    const scanVersion = client.scanVersion
    const editedVersion = client.editedVersion
    const m = useMeshTools.getState()
    const settings = { gap: m.wrapGap, grow: m.wrapGrow, edges: m.wrapEdges, ...(tolerance !== undefined ? { tolerance } : {}) }
    const alignment = useStore.getState().appliedAlignment
    const changed = () => scanVersion !== client.scanVersion || editedVersion !== client.editedVersion
    m.wrapBegin()
    useStore.getState().setStatus(msg('mesh.status.wrapping'))
    // The triangles first — the mesh worker answers in turn — then the
    // volume before, measured there while the wrap is worked out in its own.
    const triangles = client.triangles()
    const before = client.describe().catch(() => null)
    const stops = wrapStops
    try {
      const { positions, indices } = await triangles
      // Cancelled while the triangles were still on their way: no wrap starts.
      if (stops !== wrapStops) throw new WrapCancelled()
      const from = positions.length / 3
      const result = await wrapClient.run(positions, indices, settings, (text) => {
        useMeshTools.getState().wrapProgress(text)
        useStore.getState().setStatus(text)
      })
      if (changed()) return null
      const kept = result.positions.slice()
      if (alignment) rigidApplyToPoints(rigidInvert(alignment), kept)
      wrapped.current = { positions: kept, indices: result.indices, from }
      meshSceneOf(sceneRef.current)?.setWrapMesh(result)
      const figures = await before
      useMeshTools.getState().wrapResolve({ report: result.report, volumeBefore: figures?.volume ?? null })
      const r = result.report
      const len = boundLength(units)
      const made = { n: r.shells, triangles: num(r.triangles), dropped: num(r.dropped), inside: num(r.inputTriangles) }
      useStore.getState().setStatus(
        sentences([
          r.bridgedArea > 0 ? msg('mesh.status.wrapped.bridging', { ...made, area: len.area(r.bridgedArea, 1) }) : msg('mesh.status.wrapped', made),
          ...(r.warning ? [r.warning] : []),
          msg('mesh.status.wrapped.preview'),
        ]),
      )
      return r
    } catch (e) {
      if (changed()) return null
      useMeshTools.getState().wrapFail(e instanceof WrapCancelled ? null : wordsOf(e))
      useStore.getState().setStatus(e instanceof WrapCancelled ? msg('mesh.status.wrap.cancelled') : '')
      return null
    }
  }

  /** Stop the wrap being worked out; the one on hand, if any, stays. */
  const cancelWrap = () => {
    if (useMeshTools.getState().wrapStatus !== 'running') return
    wrapStops++
    wrapClient.cancel()
  }

  /** Put the wrap on hand away: the mesh it was made of is shown again. */
  const discardWrap = () => {
    meshSceneOf(sceneRef.current)?.setWrapMesh(null)
    wrapped.current = null
    useMeshTools.getState().dropWrap()
  }

  /** Make the wrap on hand the edited copy, as one step of the undo history:
   *  Ctrl+Z puts the mesh it was made of back. */
  const applyWrap = (run?: EditRun) => {
    const made = wrapped.current
    const w = useMeshTools.getState().wrapMade
    if (!made || !w) {
      useStore.getState().setError(msg('mesh.session.noWrap'))
      return Promise.resolve(null)
    }
    const r = w.report
    const len = lengthsOf(run?.units)
    return editCopy(
      step(msg('mesh.history.applyWrap')),
      msg('mesh.status.wrap.applying'),
      async () => {
        // In the frame the scan now stands in, as an edit is handed over.
        const positions = made.positions.slice()
        const alignment = useStore.getState().appliedAlignment
        if (alignment) rigidApplyToPoints(alignment, positions)
        return {
          positions,
          indices: made.indices,
          // None of the vertices before it is kept.
          vertexMap: new Int32Array(made.from).fill(-1),
          edit: {
            kind: 'wrap',
            gap: r.settings.gap,
            grow: r.settings.grow,
            edges: r.settings.edges,
            shells: r.shells,
            triangles: r.triangles,
            dropped: r.dropped,
            bridged: r.bridgedArea,
          },
          status: sentences([
            msg('mesh.status.wrap.applied', { n: r.shells, triangles: num(r.triangles), gap: typedLen(r.settings.gap, len.units) }),
            msg('mesh.status.applied.next'),
          ]),
          report: { kind: 'wrap', report: r },
        }
      },
      run,
    )
  }

  // ---- The edited copy --------------------------------------------------------

  /**
   * Put a version of the edited copy in place beside the scan — in the
   * worker and in the viewport — or none. It is read in the pose the scan
   * stands in; a reduction made of the mesh before it goes.
   */
  const setEditedCopy = async (copy: EditedCopy | null): Promise<void> => {
    const client = tools()
    const scene = sceneRef.current
    if (copy) {
      const s = useStore.getState()
      const mesh = await client.setEdited(
        copy.source.name,
        copy.source.bytes.slice().buffer,
        creaseSetting(s),
        s.appliedAlignment ?? undefined,
        copy.source.units ?? 'mm', // units-ok: the file's own unit, an id
      )
      scene?.setEditedMesh(mesh)
      // On screen at once in Mesh Tools — the effect that shows it runs after
      // the next render, and a marking laid down before then must land on it.
      if (useShell.getState().workspace === 'mesh') scene?.showEdited(true)
      useMeshTools.getState().setCopy(mesh.triangleCount)
    } else {
      await client.clearEdited()
      scene?.setEditedMesh(null)
      useMeshTools.getState().setCopy(null)
    }
    editedCopy.current = copy
    copyField.current = null
    copyRgb.current = null
    // A marking was on the mesh that has gone.
    useMark.getState().reset()
    if (useMeshTools.getState().report) discardReduction()
    // So was a wrap made of it, or being made.
    cancelWrap()
    if (useMeshTools.getState().wrapMade) discardWrap()
    // So was the break a piece was cut to.
    if (useMeshTools.getState().trimMade) {
      meshSceneOf(scene)?.setTrimmedPiece(null)
      useMeshTools.getState().dropTrim()
    }
  }

  /** Refused while something is open that the scan would change under —
   *  unless the edit runs inside a step a command opened, which asked. */
  const refused = (run: EditRun | undefined, text: Words): boolean => {
    if (run?.inStep || !historyBlocked()) return false
    useStore.getState().setError(text)
    return true
  }

  /**
   * Edit the copy of the scan Mesh Tools works on — the first edit makes it
   * — as one step of the undo history. `produce` asks the worker for the
   * copy as it is to be, in the frame it now stands in, with every old
   * vertex's new number, and says what was done. The scan every other
   * workspace measures is not touched. Refused while anything is open that
   * the copy would change under. What it did when it landed; null when it
   * did not — the error is the store's.
   */
  const editCopy = async (
    label: Words,
    busyText: Words,
    produce: () => Promise<{
      positions: Float32Array
      indices: Uint32Array
      vertexMap: Int32Array
      edit: ScanEdit
      status: Words
      report: EditLanded['report']
    }>,
    run?: EditRun,
  ): Promise<EditLanded | null> => {
    if (refused(run, msg('mesh.session.blocked.scan'))) return null
    // What the edit did, once it landed: a failure is said by runImport, and
    // the copy stays as it was.
    let landed: EditLanded | null = null
    useMeshTools.getState().setEditing(true)
    try {
      await runImport(imports, busyText, async () => {
        const result = await produce()
        const s = useStore.getState()
        // Kept in the frame the scan was opened in, so the alignment goes on
        // it as it goes on the scan: when it is read, from a project or by a
        // restarted worker.
        const alignment = s.appliedAlignment
        if (alignment) rigidApplyToPoints(rigidInvert(alignment), result.positions)
        const name = s.fileName ?? 'scan'
        const source: EditedCopy['source'] = {
          name: `${name.replace(/\.[^.]+$/, '')}.ply`,
          // i18n-ok: a comment written into the PLY file
          bytes: buildBinaryPly(result.positions, result.indices, `${name}, edited in ScanRuler`),
          // units-ok: the file's own unit, an id — the copy is written in mm.
          units: 'mm',
        }
        const before = editedCopy.current
        const map = before ? composeVertexMaps(before.map, result.vertexMap) : result.vertexMap
        await historyAsync(label, async () => {
          await setEditedCopy({ source, map })
          useMeshTools.getState().addPending(result.edit)
        })
        useStore.getState().setStatus(result.status)
        landed = { edit: result.edit, status: result.status, report: result.report }
      })
    } finally {
      useMeshTools.getState().setEditing(false)
    }
    return landed
  }

  /**
   * Mesh this cloud: the point-cloud scan made a mesh (core/meshCloud) and
   * loaded in its place under everything measured on it, as one step of the
   * undo history. The marks and selections made on the cloud's points go —
   * a mesh has other vertices — and the elements are fitted again on it.
   * Undone, the cloud is back. The report, or null when it did not go
   * through (the error line says why).
   */
  const meshThisCloud = async (settings: MeshCloudSettings = {}, run?: EditRun): Promise<MeshCloudReport | null> => {
    const c = clientRef.current
    if (!c || !useStore.getState().scanIsCloud) return null
    if (refused(run, msg('mesh.session.blocked.scan'))) return null
    let report: MeshCloudReport | null = null
    useMeshTools.getState().setEditing(true)
    try {
      await runImport(imports, msg('mesh.status.meshingCloud'), async () => {
        const made = await meshToolsOf(c).meshCloud(settings)
        const s = useStore.getState()
        const before = s.vertexCount
        // Kept in the frame the scan was opened in, as an edited copy is, so
        // the alignment goes on it as it goes on the scan.
        const alignment = s.appliedAlignment
        if (alignment) rigidApplyToPoints(rigidInvert(alignment), made.positions)
        const name = s.fileName ?? 'scan'
        // i18n-ok: the PLY header's own comment, a file format's words
        const bytes = buildBinaryPly(made.positions, made.indices, `${name}, meshed in ScanRuler`)
        await historyAsync(step(msg('mesh.history.meshCloud')), async () => {
          // units-ok: the file's own unit, an id — the mesh is written in mm.
          await swapScan({ name: `${name.replace(/\.[^.]+$/, '')}.ply`, file: new MemoryFile(bytes, `${name.replace(/\.[^.]+$/, '')}.ply`), units: 'mm' }, alignment)
          // No vertex of the mesh is a point of the cloud.
          remapScan(new Int32Array(before).fill(-1))
          await remeasureScan(true)
        })
        const len = lengthsOf(run?.units)
        useStore.getState().setStatus(msg('mesh.status.meshedCloud', { triangles: num(made.report.triangles), cell: len.fmt(made.report.cell) }))
        report = made.report
      })
    } finally {
      useMeshTools.getState().setEditing(false)
    }
    return report
  }

  /**
   * Take the edited copy into use: it becomes the scan every workspace
   * measures, loaded in place of it under everything measured on it — the
   * elements fitted again on it, the maps measured again — as one step of
   * the undo history. True when it was.
   */
  const adoptEditedCopy = async (run?: EditRun): Promise<boolean> => {
    const copy = editedCopy.current
    if (!copy) return false
    if (refused(run, msg('mesh.session.blocked.scan'))) return false
    const n = useMeshTools.getState().pending.length
    let taken = false
    useMeshTools.getState().setEditing(true)
    try {
      await runImport(imports, msg('mesh.status.adopting'), async () => {
        await historyAsync(step(msg('mesh.history.adopt')), async () => {
          // The session keeps a scan as a file: the edited bytes become one —
          // shared with the copy, not copied. Neither writes to them, every
          // read of a MemoryFile is a copy (nothing hands their buffer to a
          // worker), and the history weighs them with the scan.
          const { name, bytes, units } = copy.source
          await swapScan({ name, file: new MemoryFile(bytes, name), units }, useStore.getState().appliedAlignment)
          remapScan(copy.map)
          useMeshTools.getState().takePending()
          await remeasureScan(true)
        })
        useStore.getState().setStatus(msg('mesh.status.adopted', { n }))
        taken = true
      })
    } finally {
      useMeshTools.getState().setEditing(false)
    }
    return taken
  }

  /** Throw the edited copy away, as one step of the undo history: Mesh Tools
   *  works on the scan in use again. True when it was. */
  const discardEditedCopy = async (run?: EditRun): Promise<boolean> => {
    if (!editedCopy.current) return false
    if (refused(run, msg('mesh.session.blocked'))) return false
    const n = useMeshTools.getState().pending.length
    let gone = false
    await runImport(imports, msg('mesh.status.discarding'), async () => {
      await historyAsync(step(msg('mesh.history.discard')), async () => {
        await setEditedCopy(null)
        useMeshTools.getState().clearPending()
      })
      useStore.getState().setStatus(msg('mesh.status.discarded', { n }))
      gone = true
    })
    return gone
  }

  // ---- A reduction applied ----------------------------------------------------------

  /** Make the reduced mesh on hand the edited copy, as one step of the undo
   *  history: from there it goes for analysis like any other edit, and Ctrl+Z
   *  puts the mesh it was made of back. */
  const applyReduction = (run?: EditRun) => {
    const reduced = reducedMesh.current
    const r = useMeshTools.getState().report
    if (!reduced || !r) {
      useStore.getState().setError(msg('mesh.session.noReduction'))
      return Promise.resolve(null)
    }
    const len = lengthsOf(run?.units)
    return editCopy(
      step(msg('mesh.history.applyReduction')),
      msg('mesh.status.reduce.applying'),
      async () => {
        // In the frame the scan now stands in, as an edit is handed over.
        const positions = reduced.positions.slice()
        const alignment = useStore.getState().appliedAlignment
        if (alignment) rigidApplyToPoints(alignment, positions)
        return {
          positions,
          indices: reduced.indices,
          vertexMap: reduced.vertexMap,
          edit: { kind: 'reduce', tolerance: r.settings.tolerance, held: r.held, p999: r.p999, triangles: r.inputTriangles - r.triangles },
          status: sentences([
            msg('mesh.status.reduce.applied', {
              triangles: num(r.triangles),
              from: num(r.inputTriangles),
              tolerance: r.held ? typedLen(r.settings.tolerance, len.units) : len.fmt(r.p999, 3),
            }),
            msg('mesh.status.applied.next'),
          ]),
          report: { kind: 'reduce', report: r },
        }
      },
      run,
    )
  }

  // ---- Remove islands ---------------------------------------------------------------

  /** Delete the islands smaller than the panel's size — called once the
   *  panel has had its yes. */
  const removeIslands = (run?: EditRun) => {
    const minSize = useMeshTools.getState().pieceSize
    useMeshTools.getState().setConfirming(false)
    return editCopy(
      step(msg('mesh.history.islands')),
      msg('mesh.status.islands.removing'),
      async () => {
        const { survey, positions, indices, vertexMap } = await tools().removeIslands(minSize)
        const n = survey.islands
        return {
          positions,
          indices,
          vertexMap,
          edit: { kind: 'pieces', minSize, pieces: n, triangles: survey.islandTriangles },
          status: msg('mesh.status.islands.removed', { n, triangles: num(survey.islandTriangles) }),
          report: { kind: 'pieces', survey: { pieces: survey.pieces, islands: n, islandTriangles: survey.islandTriangles } },
        }
      },
      run,
    )
  }

  // ---- The other edits --------------------------------------------------------------

  /** One edit the worker makes, as one step of the history: `describe`
   *  turns what it did into the line in the list and the status. */
  const workerEdit = (
    label: Words,
    busyText: Words,
    request: () => ScanEditRequest,
    describe: (report: ScanEdited['report']) => { edit: ScanEdit; status: Words },
    run?: EditRun,
  ) =>
    editCopy(
      label,
      busyText,
      async () => {
        const { positions, indices, vertexMap, report } = await tools().editScan(request())
        return { positions, indices, vertexMap, report, ...describe(report) }
      },
      run,
    )

  /** The surface marked on the part, by the mesh's own vertices — none
   *  without a viewport. */
  const marked = (): Uint32Array => sceneRef.current?.paintedVertices() ?? new Uint32Array(0)

  /** The marking on the part with the triangles that show marked, three of
   *  the mesh's own vertices each: what Delete and Flip take of a marking
   *  made by hand, so that what goes is what was coloured — the wall of a
   *  pocket without the triangles of the face around it whose corners all
   *  lie on its rim. */
  const marking = (): Marking => ({ vertices: marked(), triangles: sceneRef.current?.paintedTriangles() ?? new Uint32Array(0) })

  /** Delete a region — its vertices, or a marking with its triangles: the
   *  surface marked on the part, unless given — called once the panel has
   *  had its yes. */
  const deleteMarked = (region: Uint32Array | Marking = marking(), run?: EditRun) => {
    useMeshTools.getState().setConfirming(false)
    const request: ScanEditRequest = region instanceof Uint32Array ? { type: 'delete-marked', vertices: region } : { type: 'delete-marked', ...region }
    return workerEdit(
      step(msg('mesh.history.delete')),
      msg('mesh.status.deleting'),
      () => request,
      (r) => {
        const n = r.kind === 'delete' ? r.triangles : 0
        return {
          edit: { kind: 'delete', triangles: n },
          status: msg('mesh.status.deleted', { n }),
        }
      },
      run,
    )
  }

  /** Turn the copy's triangles over — every one, or those of the surface
   *  marked on the part (or `region`, given) — so they face the other way.
   *  The marking goes with the mesh it was on, so the surface turned is in
   *  plain view. */
  const flipScan = async (region: Uint32Array | Marking | 'marked' | null = null, run?: EditRun): Promise<EditLanded | null> => {
    const given = region === 'marked' ? marking() : region
    const r = given instanceof Uint32Array || given === null ? given : given.vertices
    const triangles = given instanceof Uint32Array || given === null ? null : given.triangles
    if (r && r.length === 0) {
      useStore.getState().setError(msg('mesh.session.mark.flip'))
      return null
    }
    return workerEdit(
      step(msg(r ? 'mesh.history.flip.region' : 'mesh.history.flip')),
      msg('mesh.status.flipping'),
      () => ({ type: 'flip', ...(r ? { vertices: r } : {}), ...(triangles ? { triangles } : {}) }),
      (rep) => {
        const n = rep.kind === 'flip' ? rep.triangles : 0
        return {
          edit: { kind: 'flip', triangles: n, ...(r ? { region: r.length } : {}) },
          status: msg(r ? 'mesh.status.flipped.region' : 'mesh.status.flipped', { n }),
        }
      },
      run,
    )
  }

  /** Cut the scan at the plane the panel shows. */
  const cutScan = async (run?: EditRun): Promise<EditLanded | null> => {
    const m = useMeshTools.getState()
    const s = useStore.getState()
    const plane = cutPlaneOf(m.cutRef, m.cutOffset, m.cutOffsetAuto, m.cutKeep, s.elements, s.modelCenter, undefined, 2 * s.modelSize)
    // The list keeps the plane as it was named in mm; the status names it in
    // the units the run asked for.
    const shown = run?.units ? cutPlaneOf(m.cutRef, m.cutOffset, m.cutOffsetAuto, m.cutKeep, s.elements, s.modelCenter, run.units, 2 * s.modelSize) : plane
    if (!plane || !shown) {
      s.setError(msg('mesh.session.choose.cut'))
      return null
    }
    const cap = m.cutCap
    return workerEdit(
      step(msg('mesh.history.cut')),
      msg('mesh.status.cutting'),
      () => ({ type: 'cut', origin: plane.frame.origin, normal: plane.frame.normal, cap }),
      (r) => {
        const c = r.kind === 'cut' ? r.report : { removed: 0, split: 0, capped: 0, capTriangles: 0, open: 0, bridged: 0 }
        return {
          edit: { kind: 'cut', plane: plane.label, removed: c.removed, capped: c.capped, open: c.open },
          status: sentences([
            msg(cap && c.capped > 0 ? 'mesh.status.cut.capped' : 'mesh.status.cut', { plane: shown.label, n: c.removed }),
            ...(c.bridged > 0 ? [msg('mesh.status.cut.bridged', { n: c.bridged })] : []),
            ...(c.open > 0 ? [msg('mesh.status.cut.open', { n: c.open })] : []),
            msg('mesh.status.undo.them'),
          ]),
        }
      },
      run,
    )
  }

  /** Mirror the scan across the plane the panel shows — the whole of it, or
   *  the side kept reflected onto the other. */
  const mirrorScan = async (run?: EditRun): Promise<EditLanded | null> => {
    const m = useMeshTools.getState()
    const s = useStore.getState()
    const { mirrorMode: mode } = m
    const planeIn = (units?: EditRun['units']) =>
      cutPlaneOf(m.mirrorRef, m.mirrorOffset, m.mirrorOffsetAuto, m.mirrorKeep, s.elements, s.modelCenter, units, 2 * s.modelSize)
    // The list keeps the plane as it was named in mm; the status names it in
    // the units the run asked for.
    const plane = planeIn()
    const shown = run?.units ? planeIn(run.units) : plane
    if (!plane || !shown) {
      s.setError(msg('mesh.session.choose.mirror'))
      return null
    }
    return workerEdit(
      step(msg(mode === 'whole' ? 'mesh.history.mirror' : 'mesh.history.symmetric')),
      msg(mode === 'whole' ? 'mesh.status.mirroring' : 'mesh.status.symmetric.making'),
      () => ({ type: 'mirror', origin: plane.frame.origin, normal: plane.frame.normal, mode }),
      (r) => {
        const x = r.kind === 'mirror' ? r.report : { mode, mirrored: 0, removed: 0, split: 0, inPlane: 0 }
        return {
          edit: { kind: 'mirror', mode, plane: plane.label, triangles: x.mirrored },
          status: sentences([
            msg(mode === 'whole' ? 'mesh.status.mirrored' : 'mesh.status.symmetric', { plane: shown.label, n: x.mirrored }),
            ...(mode !== 'whole' && x.inPlane > 0 ? [msg('mesh.status.symmetric.dropped', { n: x.inPlane })] : []),
            UNDO_IT,
          ]),
        }
      },
      run,
    )
  }

  /** Stretch the part as the panel shows it: cut across the direction, the
   *  side past the cut moved out and the section put in — or a slab taken
   *  out — the whole part, or the piece clicked. */
  const stretchScan = async (run?: EditRun): Promise<EditLanded | null> => {
    const m = useMeshTools.getState()
    const s = useStore.getState()
    const setup = stretchSetupOf(m, s.elements)
    if (!setup) {
      s.setError(msg('mesh.session.choose.stretch'))
      return null
    }
    if (m.stretchAmount === 0) {
      s.setError(msg('mesh.session.stretch.amount'))
      return null
    }
    if (pickingPiece(m) && !m.stretchPiece) {
      s.setError(msg('mesh.session.stretch.piece'))
      return null
    }
    const { settings, axisName } = setup
    const len = lengthsOf(run?.units)
    return workerEdit(
      step(msg('mesh.history.stretch')),
      msg(settings.amount > 0 ? 'mesh.status.stretching' : 'mesh.status.shortening'),
      () => ({ type: 'stretch', settings }),
      (r) => {
        const x = r.kind === 'stretch' ? r.report : null
        const at = x?.at ?? settings.at ?? 0
        const reach = x ? x.newExtent.max - x.newExtent.min : 0
        const values = { amount: typedLen(Math.abs(settings.amount), len.units), axis: axisName, at: typedLen(at, len.units), reach: len.fmt(reach, 3) }
        return {
          edit: { kind: 'stretch', axis: axisName, at, amount: settings.amount, ...(x?.piece ? { piece: true } : {}) },
          status: sentences([
            settings.amount > 0
              ? msg(x?.piece ? 'mesh.status.stretched.in.piece' : 'mesh.status.stretched.in', values)
              : msg(x?.piece ? 'mesh.status.stretched.out.piece' : 'mesh.status.stretched.out', values),
            UNDO_IT,
          ]),
        }
      },
      run,
    )
  }

  /** Put the units the panel counts in at its cut — or take them out — on
   *  the repeat it shows. */
  const patternScan = async (run?: EditRun): Promise<EditLanded | null> => {
    const m = useMeshTools.getState()
    const s = useStore.getState()
    if (m.patternStatus !== 'ready') {
      s.setError(msg(m.patternStatus === 'running' ? 'mesh.session.pattern.searching' : 'mesh.session.pattern.none'))
      return null
    }
    if (m.patternCount === 0) {
      s.setError(msg('mesh.session.pattern.count'))
      return null
    }
    const setup = patternSetupOf(m)
    if (!setup) {
      s.setError(msg('mesh.session.pattern.none'))
      return null
    }
    if ('error' in setup) {
      s.setError(setup.error)
      return null
    }
    const { settings } = setup
    const len = lengthsOf(run?.units)
    const n = Math.abs(settings.count)
    const landed = await workerEdit(
      step(msg('mesh.history.pattern')),
      msg(settings.count > 0 ? 'mesh.status.pattern.adding' : 'mesh.status.pattern.removing'),
      () => ({ type: 'pattern', settings }),
      (r) => {
        const x = r.kind === 'pattern' ? r.report : null
        const reach = x ? x.newExtent.max - x.newExtent.min : 0
        return {
          edit: { kind: 'pattern', axis: settings.name, pitch: settings.pitch, count: settings.count, at: settings.cut },
          status: sentences([
            msg(settings.count > 0 ? 'mesh.status.pattern.added' : 'mesh.status.pattern.removed', {
              n,
              axis: settings.name,
              pitch: len.fmt(settings.pitch, 2),
              reach: len.fmt(reach, 2),
            }),
            UNDO_IT,
          ]),
        }
      },
      run,
    )
    // The units in, the tool is put down: the part is shown as it is.
    if (landed && useMeshTools.getState().tool === 'pattern') useMeshTools.getState().setTool(null)
    return landed
  }

  /** Close every hole under the size in the panel — or, given a point, the
   *  one of them nearest it alone. */
  const fillScanHoles = (at?: Vec3, run?: EditRun) => {
    const { holeSize, fillMode } = useMeshTools.getState()
    return workerEdit(
      step(msg(at ? 'mesh.history.fill.one' : 'mesh.history.fill')),
      msg(at ? 'mesh.status.filling.one' : 'mesh.status.filling'),
      () => ({ type: 'fill-holes', maxSize: holeSize, mode: fillMode, ...(at ? { at } : {}) }),
      (r) => {
        const f = r.kind === 'fill' ? r.report : { filled: 0, triangles: 0, vertices: 0, failed: 0, left: 0 }
        return {
          edit: { kind: 'fill', maxSize: holeSize, mode: fillMode, holes: f.filled, triangles: f.triangles },
          status: sentences([
            at ? msg('mesh.status.filled.one', { triangles: num(f.triangles) }) : msg('mesh.status.filled', { n: f.filled, triangles: num(f.triangles) }),
            ...(f.failed > 0 ? [msg('mesh.status.filled.failed', { n: f.failed })] : []),
            msg(at ? 'mesh.status.filled.undo.one' : 'mesh.status.filled.undo'),
          ]),
        }
      },
      run,
    )
  }

  /** The region a tool works on alone: `region` when given — null for the
   *  whole mesh — else, while the panel says Marked region, the surface
   *  marked on the part. Null too when that is empty, with the error said. */
  const regionOf = (scope: 'all' | 'marked', region: Uint32Array | null | undefined, ask: Words): Uint32Array | null | false => {
    const r = region !== undefined ? region : scope === 'marked' ? marked() : null
    if (r && r.length === 0) {
      useStore.getState().setError(ask)
      return false
    }
    return r
  }

  /** Smooth the copy as the panel says — all of it, or the region marked on
   *  it (or `region`, given). The marking goes with the mesh it was on, so
   *  what smoothing did is in plain view — and its deviation, which the
   *  marking would cover. */
  const smoothScan = async (region?: Uint32Array | null, run?: EditRun): Promise<EditLanded | null> => {
    const { smoothScope, smoothSize: size, smoothLimit: limit, smoothEdges: keepEdges } = useMeshTools.getState()
    const len = lengthsOf(run?.units)
    const r = regionOf(smoothScope, region, msg('mesh.session.mark.smooth'))
    if (r === false) return null
    return workerEdit(
      step(msg(r ? 'mesh.history.smooth.region' : 'mesh.history.smooth')),
      msg('mesh.status.smoothing'),
      () => ({ type: 'smooth', settings: { size, limit, keepEdges, ...(r ? { region: r } : {}) } }),
      (rep) => {
        const s = rep.kind === 'smooth' ? rep.report : null
        const maxMove = s?.maxMove ?? 0
        return {
          edit: { kind: 'smooth', size, limit, maxMove, ...(r ? { region: r.length } : {}) },
          status: sentences([
            msg(r ? 'mesh.status.smoothed.region' : 'mesh.status.smoothed', { n: s?.moved ?? 0, max: len.fmt(maxMove, 3), rms: len.fmt(s?.rmsMove ?? 0, 3) }),
            ...(s && s.held > 0 ? [msg(keepEdges ? 'mesh.status.smoothed.held.edges' : 'mesh.status.smoothed.held', { n: s.held })] : []),
            ...(s && s.atLimit > 0 ? [msg('mesh.status.smoothed.limited', { n: s.atLimit, limit: typedLen(limit, len.units) })] : []),
            UNDO_IT,
          ]),
        }
      },
      run,
    )
  }

  // ---- Densify -----------------------------------------------------------------------

  /** Cut the copy's triangles until no edge is longer than the panel's
   *  length — every new vertex an edge's middle, so the surface stays as it
   *  was: what an STL exported from CAD, with vertices only on its edges,
   *  needs before a fit finds points inside its faces (issue 42). */
  const densifyScan = async (run?: EditRun): Promise<EditLanded | null> => {
    const { densifyEdge: maxEdge } = useMeshTools.getState()
    const len = lengthsOf(run?.units)
    return workerEdit(
      step(msg('mesh.history.densify')),
      msg('mesh.status.densifying'),
      () => ({ type: 'densify', maxEdge }),
      (rep) => {
        const d = rep.kind === 'densify' ? rep.report : null
        const added = d?.added ?? 0
        return {
          edit: { kind: 'densify', maxEdge, added, triangles: d?.triangles ?? 0 },
          status:
            added === 0
              ? msg('mesh.status.densified.none', { edge: len.fmt(maxEdge, 3) })
              : sentences([
                  msg('mesh.status.densified', { from: num(d?.trianglesBefore ?? 0), triangles: num(d?.triangles ?? 0), edge: len.fmt(maxEdge, 3) }),
                  UNDO_IT,
                ]),
        }
      },
      run,
    )
  }

  // ---- Hole size ----------------------------------------------------------------------

  /** Make a round hole or boss another size: the one `pick` names — the
   *  panel's choice unless given — `diameter` across, mm — the size typed in
   *  the panel unless given — its wall moved or by a boolean, as the panel's
   *  mode says. The choice follows the bore to its new size. */
  const resizeBore = async (pick?: BorePick, diameter?: number, run?: EditRun): Promise<EditLanded | null> => {
    const m = useMeshTools.getState()
    const at = pick ?? m.boreAt
    const to = diameter ?? m.boreDiameter
    if (!at || to === null) {
      useStore.getState().setError(msg('mesh.session.bore.pick'))
      return null
    }
    const len = lengthsOf(run?.units)
    const mode = m.boreMode
    const landed = await workerEdit(
      step(msg('mesh.history.bore')),
      msg('mesh.status.resizing'),
      () => ({ type: 'resize-bore', pick: at, diameter: to, mode, units: len.units }),
      (rep) => {
        const b = rep.kind === 'bore' ? rep.report : null
        const kind = b?.kind ?? 'hole'
        const from = b?.from ?? 0
        return {
          edit: { kind: 'bore', bore: kind, from, to, ...(mode === 'boolean' ? { mode } : {}) },
          status: sentences([
            mode === 'boolean'
              ? msg(kind === 'hole' ? 'mesh.status.resized.hole.boolean' : 'mesh.status.resized.boss.boolean', { from: len.fmt(from, 3), to: len.fmt(to, 3) })
              : msg(kind === 'hole' ? 'mesh.status.resized.hole' : 'mesh.status.resized.boss', { from: len.fmt(from, 3), to: len.fmt(to, 3), n: num(b?.followed ?? 0) }),
            UNDO_IT,
          ]),
        }
      },
      run,
    )
    // The bore's middle is where it was: its wall moved straight out from
    // the axis, its ends no further along it.
    if (landed && useMeshTools.getState().boreAt === m.boreAt) useMeshTools.getState().chooseBore({ center: at.center, diameter: to })
    return landed
  }

  // ---- Shrink / expand -----------------------------------------------------------------

  /** Move the copy's surface along its normal as the panel says — all of it,
   *  or the region marked on it (or `region`, given), as a step. The marking
   *  goes with the mesh it was on, so what moved is in plain view, and its
   *  deviation. */
  const offsetScan = async (region?: Uint32Array | null, run?: EditRun): Promise<EditLanded | null> => {
    const { offsetScope, offsetDirection, offsetDistance } = useMeshTools.getState()
    const len = lengthsOf(run?.units)
    const r = regionOf(offsetScope, region, msg('mesh.session.mark.offset'))
    if (r === false) return null
    const distance = offsetDirection === 'expand' ? offsetDistance : -offsetDistance
    return workerEdit(
      step(
        distance > 0
          ? msg(r ? 'mesh.history.expand.region' : 'mesh.history.expand')
          : msg(r ? 'mesh.history.shrink.region' : 'mesh.history.shrink'),
      ),
      msg(distance > 0 ? 'mesh.status.expanding' : 'mesh.status.shrinking'),
      () => ({ type: 'offset', settings: { distance, ...(r ? { region: r } : {}) } }),
      (rep) => {
        const o = rep.kind === 'offset' ? rep.report : null
        const maxMove = o?.maxMove ?? Math.abs(distance)
        const moved = { distance: typedLen(Math.abs(distance), len.units), points: num(o?.moved ?? 0) }
        const further = { ...moved, max: len.fmt(maxMove, 3) }
        // The furthest point is named when an edge or a corner took it past
        // the distance asked for.
        const past = maxMove > Math.abs(distance) * 1.001
        const did =
          distance > 0
            ? r
              ? past ? msg('mesh.status.expanded.region.further', further) : msg('mesh.status.expanded.region', moved)
              : past ? msg('mesh.status.expanded.further', further) : msg('mesh.status.expanded', moved)
            : r
              ? past ? msg('mesh.status.shrunk.region.further', further) : msg('mesh.status.shrunk.region', moved)
              : past ? msg('mesh.status.shrunk.further', further) : msg('mesh.status.shrunk', moved)
        const rim: Words[] =
          o && r
            ? o.stepped > 0
              ? [
                  o.slid > 0
                    ? msg('mesh.status.offset.stepped.slid', { points: num(o.stepped), triangles: num(o.wall), slid: num(o.slid) })
                    : msg('mesh.status.offset.stepped', { points: num(o.stepped), triangles: num(o.wall) }),
                ]
              : o.slid > 0
                ? [msg(distance > 0 ? 'mesh.status.offset.slid.stretched' : 'mesh.status.offset.slid.shortened')]
                : []
            : []
        return {
          edit: { kind: 'offset', distance, maxMove, ...(r ? { region: r.length } : {}) },
          status: sentences([did, ...rim, ...(o ? mended(o.merged, o.relaxed, 'surface') : []), UNDO_IT]),
        }
      },
      run,
    )
  }

  // ---- Shell ---------------------------------------------------------------------------

  /** Hollow the copy, closed, or thicken it into a solid, open — as the
   *  panel says, `mode` being what the panel offers for the mesh as it is. */
  const shellScan = (mode: 'hollow' | 'thicken', run?: EditRun) => {
    const { shellThickness: thickness, shellSide: side } = useMeshTools.getState()
    const len = lengthsOf(run?.units)
    const wall = typedLen(thickness, len.units)
    if (mode === 'hollow') {
      return workerEdit(
        step(msg('mesh.history.hollow')),
        msg('mesh.status.hollowing'),
        () => ({ type: 'hollow', thickness }),
        (r) => {
          const h = r.kind === 'hollow' ? r.report : null
          const cavities = h?.cavities ?? 0
          const removed = h?.removed ?? 0
          return {
            edit: { kind: 'shell', mode, thickness, triangles: h?.triangles ?? 0, cavities, volume: removed },
            status: sentences([
              msg('mesh.status.hollowed', {
                wall,
                n: cavities,
                volume: len.vol(removed, 1),
                percent: h ? ((100 * removed) / h.volumeBefore).toFixed(0) : '0',
                triangles: num(h?.triangles ?? 0),
              }),
              msg('mesh.status.hollowed.thin', { twice: typedLen(2 * thickness, len.units) }),
            ]),
          }
        },
        run,
      )
    }
    return workerEdit(
      step(msg('mesh.history.thicken')),
      msg('mesh.status.thickening'),
      () => ({ type: 'thicken', thickness, side }),
      (r) => {
        const t = r.kind === 'thicken' ? r.report : null
        return {
          edit: { kind: 'shell', mode, thickness, side, triangles: t?.triangles ?? 0 },
          status: sentences([
            msg('mesh.status.thickened', { side, wall, edges: num(t?.rimEdges ?? 0), triangles: num(t?.triangles ?? 0) }),
            ...(t ? mended(t.merged, t.relaxed, 'skin') : []),
            UNDO_IT,
          ]),
        }
      },
      run,
    )
  }

  // ---- Smart scale ---------------------------------------------------------------------

  /** Scale the copy as the panel says, every wall the scale takes under
   *  its limit thickened back to it. */
  const smartScaleScan = (run?: EditRun) => {
    const { scaleFactor: factor, scaleMinWall: minWall, scaleMinTopBottom: minTopBottom, scaleGrow: grow } = useMeshTools.getState()
    const len = lengthsOf(run?.units)
    const by = factorText(factor)
    return workerEdit(
      step(msg('mesh.history.scale', { factor: by })),
      msg('mesh.status.scaling', { factor: by }),
      () => ({ type: 'smart-scale', settings: { factor, minWall, minTopBottom, grow } }),
      (r) => {
        const x = r.kind === 'scale' ? r.report : null
        const thickened = x?.thickened ?? 0
        const limits = { wall: typedLen(minWall, len.units), topBottom: typedLen(minTopBottom, len.units) }
        const walls =
          factor >= 1
            ? msg('mesh.status.scaled.up')
            : thickened === 0
              ? msg('mesh.status.scaled.none', limits)
              : msg(grow === 'hidden' ? 'mesh.status.scaled.thickened.hidden' : 'mesh.status.scaled.thickened.both', { n: thickened, ...limits })
        return {
          edit: { kind: 'scale', factor, minWall, minTopBottom, grow, thickened, short: x?.short ?? 0 },
          status: sentences([
            msg('mesh.status.scaled', { factor: by }),
            walls,
            ...(x && x.keptThin > 0 ? [msg('mesh.status.scaled.keptThin', { n: x.keptThin })] : []),
            ...(x && x.short > 0 && x.thinnest !== null ? [msg('mesh.status.scaled.short', { n: x.short, thinnest: len.fmt(x.thinnest, 3) })] : []),
            UNDO_IT,
          ]),
        }
      },
      run,
    )
  }

  // ---- Boolean ------------------------------------------------------------------------

  // Each solid on offer, meshed once for each shape it has: what is drawn on
  // the part while the tool is in hand, and what the boolean is made with.
  const solidMeshes = new Map<string, { version: number; mesh: SolidMesh }>()
  const meshOfSolid = async (solid: OfferedSolid): Promise<SolidMesh> => {
    const have = solidMeshes.get(solid.key)
    if (have && have.version === solid.version) return have.mesh
    const mesh = await solid.mesh(BOOLEAN_CHORD_MM)
    solidMeshes.set(solid.key, { version: solid.version, mesh })
    return mesh
  }

  /** Make the mesh and the solids in hand one, as the panel says — several
   *  as their union, in one edit — and put the tool away once it is done. */
  const booleanScan = async (run?: EditRun): Promise<EditLanded | null> => {
    const { boolOp: op, boolSolids: keys } = useMeshTools.getState()
    const len = lengthsOf(run?.units)
    const onOffer = booleanSolids()
    const solids = keys.flatMap((key) => onOffer.filter((s) => s.key === key))
    if (solids.length === 0) {
      useStore.getState().setError(msg('mesh.session.boolean.pick'))
      return null
    }
    const tools: BooleanTool[] = []
    for (const solid of solids) {
      try {
        const mesh = await meshOfSolid(solid)
        tools.push({ name: solid.name, positions: mesh.positions, indices: mesh.indices })
      } catch (e) {
        useStore.getState().setError(msg('mesh.session.solid.failed', { name: solid.name, why: wordsOf(e) }))
        return null
      }
    }
    const names = namesOf(solids.map((s) => s.name))
    // The list keeps the solids by the names they had then, as they were
    // said when the edit was made.
    const named = onScreen.words(names)
    const n = solids.length
    const landed = await workerEdit(
      step(msg(`mesh.history.boolean.${op}`, { names })),
      op === 'subtract'
        ? msg('mesh.status.boolean.subtracting', { names })
        : op === 'add'
          ? msg('mesh.status.boolean.adding', { names })
          : msg('mesh.status.boolean.intersecting', { n, names }),
      () => ({ type: 'boolean', op, tools }),
      (r) => {
        const b = r.kind === 'boolean' ? r.report : { removed: 0, added: 0, volumeBefore: 0, volumeAfter: 0 }
        const change = b.volumeAfter - b.volumeBefore
        return {
          edit: { kind: 'boolean', op, solid: named, removed: b.removed, added: b.added, volume: change },
          status: sentences([
            msg(op === 'subtract' ? 'mesh.status.boolean.subtracted' : op === 'add' ? 'mesh.status.boolean.added' : 'mesh.status.boolean.intersected', {
              n,
              names,
              change: `${change >= 0 ? '+' : '−'}${len.vol(Math.abs(change), 1)}`,
              triangles: num(b.added),
            }),
            UNDO_IT,
          ]),
        }
      },
      run,
    )
    if (landed && useMeshTools.getState().tool === 'boolean') useMeshTools.getState().setTool(null)
    return landed
  }

  // ---- Trim to scan ---------------------------------------------------------------

  /** The body as the worker is sent it: its triangles, and a key that
   *  changes with its shape, under which the worker keeps it prepared. */
  const trimBodyOf = async (solid: OfferedSolid): Promise<TrimBody> => {
    const mesh = await meshOfSolid(solid)
    return { key: `${solid.key}@${solid.version}`, name: solid.name, positions: mesh.positions, indices: mesh.indices }
  }

  /** Cut the body in hand to the break as it is marked on the part — or to
   *  `break_`, given: those vertices, or null for the break as the worker
   *  finds it — as the panel says: a piece beside the scan, shown over it
   *  ghosted — not an edit of the scan, and not a step of the undo
   *  history. What came of it; null when it failed — the store says why. */
  const trimScan = async (break_?: Uint32Array | null, units: DisplayUnits = 'mm'): Promise<TrimLanded | null> => {
    const m = useMeshTools.getState()
    const solid = m.trimSolid === null ? undefined : booleanSolids().find((s) => s.key === m.trimSolid)
    if (!solid) {
      useStore.getState().setError(msg('mesh.session.trim.pick'))
      return null
    }
    const marking = break_ !== undefined ? break_ : marked()
    if (marking && marking.length === 0) {
      useStore.getState().setError(msg('mesh.session.trim.mark'))
      return null
    }
    const { trimOffset: offset, trimDepth: depth, trimFlip: flip } = m
    const client = tools()
    const scanVersion = client.scanVersion
    const editedVersion = client.editedVersion
    m.trimBegin()
    useStore.getState().setStatus(msg('mesh.status.trimming', { name: solid.name }))
    try {
      const body = await trimBodyOf(solid)
      const piece = await client.trimToScan(body, { depth, offset, flip, ...(marking ? { marked: marking } : {}) })
      if (scanVersion !== client.scanVersion || editedVersion !== client.editedVersion) return null
      meshSceneOf(sceneRef.current)?.setTrimmedPiece(piece)
      const gapRange = summarizeCopyDeviation(piece.gap).range
      useMeshTools.getState().trimResolve({ report: piece.report, solid: solid.key, name: solid.name, depth, flip, gapRange })
      const r = piece.report
      const len = boundLength(units)
      const cut = { name: solid.name, volume: len.vol(r.volume, 1), area: len.area(r.matingArea, 1) }
      const status = sentences([
        offset > 0 ? msg('mesh.status.trimmed.off', { ...cut, offset: typedLen(offset, units) }) : msg('mesh.status.trimmed.on', cut),
        ...(r.dropped > 0 ? [msg('mesh.status.trimmed.dropped', { n: r.dropped })] : []),
      ])
      useStore.getState().setStatus(status)
      return { report: r, name: solid.name, status }
    } catch (e) {
      if (scanVersion !== client.scanVersion || editedVersion !== client.editedVersion) return null
      useMeshTools.getState().trimFail(wordsOf(e))
      useStore.getState().setStatus('')
      return null
    }
  }

  // ---- Keeping in step ---------------------------------------------------------------

  /**
   * Start what keeps the workspace in step with the session — what it read
   * off the scan going with it, the copy back beside the scan after a
   * restart of the worker, the copy as a step of the undo history. The
   * returned function stops it.
   */
  const watch = (): (() => void) => {
    const stops = [
      // What Mesh Tools read off the scan goes with it: a new part clears the
      // workspace and sizes its settings to the part; another version of the
      // same scan — an edit taken into use, or undone — takes the copy and the
      // reduction made of the one before, and a remeasure makes the reduction
      // again, or lets it go when it cannot be.
      onScan({
        loaded: (scan) => {
          reducedMesh.current = null
          reduceField.current = null
          reduceRgb.current = null
          wrapped.current = null
          cancelWrap()
          useMeshTools.getState().clear()
          // The worker and the viewport let a copy of the last scan go with it.
          editedCopy.current = null
          if (scan) useMeshTools.getState().suggestForPart(2 * scan.modelSize, meanEdgeLength(scan.positions, scan.indices))
        },
        swapped: () => {
          // A copy of the scan that went is not a copy of this one: the worker
          // and the viewport have both let it go with the scan.
          editedCopy.current = null
          copyField.current = null
          copyRgb.current = null
          useMeshTools.getState().setCopy(null)
          reducedMesh.current = null
          reduceField.current = null
          reduceRgb.current = null
          useMeshTools.getState().setSurvey(null)
          // The scene let a wrap of it go with it.
          wrapped.current = null
          cancelWrap()
          if (useMeshTools.getState().wrapMade) useMeshTools.getState().dropWrap()
          // The scene let a piece cut to it go with it.
          if (useMeshTools.getState().trimMade) useMeshTools.getState().dropTrim()
        },
        remeasure: async () => {
          // A reduction that cannot be made again goes: the mesh it described
          // went with the old scan.
          if (useMeshTools.getState().report && !(await runReduce())) useMeshTools.getState().dropResult()
        },
      }),
      // After a restart of the worker the copy goes back beside the scan, the
      // way it came in: read in the pose the scan stands in.
      clientRef.current!.onRestore(async (channel) => {
        const copy = editedCopy.current
        if (!copy || !sources.current.scan) return
        const s = useStore.getState()
        const id = await channel.loadStaged(copy.source.name, copy.source.bytes, creaseSetting(s), s.appliedAlignment, copy.source.units)
        await channel.call(MESH_TOOLS, 'set-edited', { staged: id })
      }),
      // The copy is a step of the undo history by identity, with the vertex
      // numbering that carries the scan's onto it: a step across an edit puts
      // the copy from the other side of it in place — after the app has put
      // the scan from that side in place, which takes the copy away.
      registerHistory({
        // Weighed, so the history keeps no more versions of a large copy
        // than fit its byte budget.
        sections: [{ key: 'edited', compare: 'identity', capture: () => editedCopy.current ?? null, apply: () => {}, bytes: (copy) => editedCopyBytes(copy as EditedCopy) }],
        beforeRestore: async (patch) => {
          if ('edited' in patch && (patch.edited ?? null) !== (editedCopy.current ?? null)) {
            await setEditedCopy((patch.edited as EditedCopy | null) ?? null)
          }
        },
      }),
    ]
    return () => {
      stops.forEach((stop) => stop())
      wrapClient.dispose()
    }
  }

  return {
    clientRef,
    sceneRef,
    reduceField,
    reduceRgb,
    copyField,
    copyRgb,
    reduce,
    runReduce,
    discardReduction,
    applyReduction,
    wrap,
    cancelWrap,
    discardWrap,
    applyWrap,
    setEditedCopy,
    adoptEditedCopy,
    meshThisCloud,
    discardEditedCopy,
    removeIslands,
    deleteMarked,
    flipScan,
    cutScan,
    mirrorScan,
    stretchScan,
    patternScan,
    fillScanHoles,
    resizeBore,
    smoothScan,
    densifyScan,
    offsetScan,
    shellScan,
    smartScaleScan,
    meshOfSolid,
    booleanScan,
    trimBodyOf,
    trimScan,
    watch,
  }
}

let installed: MeshToolsSession | null = null

/** Make `session` the one the workspace's commands and its part of a
 *  project work through. The returned function takes it away again. */
export function installMeshToolsSession(session: MeshToolsSession): () => void {
  installed = session
  return () => {
    if (installed === session) installed = null
  }
}

/** The session installed, or null with none — the workspace not set up. */
export const meshToolsSession = (): MeshToolsSession | null => installed
