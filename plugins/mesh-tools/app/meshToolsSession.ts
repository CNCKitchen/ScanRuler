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
import { WrapCancelled, WrapClient } from '../core/wrapClient'
import type { WrapReport } from '../core/wrap'
import { boundLength } from '../../../src/app/useUnits'
import type { DisplayUnits } from '../../../src/core/units'
import { typedLen } from '../ui/meshFormat'

const count = (n: number) => n.toLocaleString('en-US')
const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** What mending a moved surface did, for the status line: the points
 *  merged where it closed up on itself — a strip beside an edge, a fold —
 *  and those eased where it would have folded. */
function mended(merged: number, eased: number, what: string): string {
  const parts = [
    merged > 0 ? `${count(merged)} point${merged === 1 ? '' : 's'} merged where ${what} closed up on itself` : '',
    eased > 0 ? `${count(eased)} eased where it would have folded` : '',
  ].filter(Boolean)
  return parts.length ? ` ${parts.join(', ')}.` : ''
}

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
  status: string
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
  status: string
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
    useStore.getState().setStatus('Reducing the scan…')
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
        `Reduced to ${count(r.triangles)} triangles from ${count(r.inputTriangles)} — ` +
          (r.held
            ? `99.9 % of the scan within ±${tol} of it.`
            : `99.9 % of the scan within ±${boundLength(units).fmt(r.p999, 3)} of it, past the ±${tol} asked for.`),
      )
      return r
    } catch (e) {
      if (scanVersion !== client.scanVersion || editedVersion !== client.editedVersion) return null
      useMeshTools.getState().fail(message(e))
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
    useStore.getState().setStatus('Wrapping…')
    // The triangles first — the mesh worker answers in turn — then the
    // volume before, measured there while the wrap is worked out in its own.
    const triangles = client.triangles()
    const before = client.describe().catch(() => null)
    try {
      const { positions, indices } = await triangles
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
      useStore.getState().setStatus(
        `Wrapped — ${count(r.shells)} shell${r.shells === 1 ? '' : 's'}, ${count(r.triangles)} triangles, ` +
          `${count(r.dropped)} of the ${count(r.inputTriangles)} triangles inside dropped` +
          `${r.bridgedArea > 0 ? `, ${len.area(r.bridgedArea, 1)} bridging openings` : ''}. ${r.warning ? `${r.warning} ` : ''}A preview: Apply makes it the edited copy.`,
      )
      return r
    } catch (e) {
      if (changed()) return null
      useMeshTools.getState().wrapFail(e instanceof WrapCancelled ? null : message(e))
      useStore.getState().setStatus(e instanceof WrapCancelled ? 'Wrap cancelled.' : '')
      return null
    }
  }

  /** Stop the wrap being worked out; the one on hand, if any, stays. */
  const cancelWrap = () => {
    if (useMeshTools.getState().wrapStatus === 'running') wrapClient.cancel()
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
      useStore.getState().setError('There is no wrap to apply — wrap the mesh first.')
      return Promise.resolve(null)
    }
    const r = w.report
    const len = lengthsOf(run?.units)
    return editCopy(
      'Mesh Tools: apply the wrap',
      'Applying the wrap…',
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
          status:
            `Applied the wrap — ${count(r.shells)} shell${r.shells === 1 ? '' : 's'}, ${count(r.triangles)} triangles, gaps under ${typedLen(r.settings.gap, len.units)} closed. ` +
            'Use for analysis takes it into every workspace. Ctrl+Z puts the mesh back.',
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
  const refused = (run: EditRun | undefined, text: string): boolean => {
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
    label: string,
    busyText: string,
    produce: () => Promise<{
      positions: Float32Array
      indices: Uint32Array
      vertexMap: Int32Array
      edit: ScanEdit
      status: string
      report: EditLanded['report']
    }>,
    run?: EditRun,
  ): Promise<EditLanded | null> => {
    if (refused(run, 'Finish or cancel what is open first — the scan cannot change under it.')) return null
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
   * Take the edited copy into use: it becomes the scan every workspace
   * measures, loaded in place of it under everything measured on it — the
   * elements fitted again on it, the maps measured again — as one step of
   * the undo history. True when it was.
   */
  const adoptEditedCopy = async (run?: EditRun): Promise<boolean> => {
    const copy = editedCopy.current
    if (!copy) return false
    if (refused(run, 'Finish or cancel what is open first — the scan cannot change under it.')) return false
    const n = useMeshTools.getState().pending.length
    let taken = false
    useMeshTools.getState().setEditing(true)
    try {
      await runImport(imports, 'Taking the edited mesh into use…', async () => {
        await historyAsync('Mesh Tools: use the edited mesh for analysis', async () => {
          // The session keeps a scan as a file: the edited bytes become one.
          const { name, bytes, units } = copy.source
          await swapScan({ name, file: new Blob([bytes as BlobPart]), units }, useStore.getState().appliedAlignment)
          remapScan(copy.map)
          useMeshTools.getState().takePending()
          await remeasureScan(true)
        })
        useStore
          .getState()
          .setStatus(
            `Every workspace measures the edited mesh now — ${count(n)} edit${n === 1 ? '' : 's'} taken into use, the elements fitted again on it. Ctrl+Z goes back to the scan before.`,
          )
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
    if (refused(run, 'Finish or cancel what is open first.')) return false
    const n = useMeshTools.getState().pending.length
    let gone = false
    await runImport(imports, 'Discarding the edits…', async () => {
      await historyAsync('Mesh Tools: discard edits', async () => {
        await setEditedCopy(null)
        useMeshTools.getState().clearPending()
      })
      useStore
        .getState()
        .setStatus(`Discarded ${count(n)} edit${n === 1 ? '' : 's'} — Mesh Tools works on the scan in use again. Ctrl+Z brings them back.`)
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
      useStore.getState().setError('There is no reduced mesh to apply — reduce the mesh first.')
      return Promise.resolve(null)
    }
    const len = lengthsOf(run?.units)
    return editCopy(
      'Mesh Tools: apply the reduction',
      'Applying the reduction…',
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
          status:
            `Applied the reduction — ${count(r.triangles)} triangles from ${count(r.inputTriangles)}, 99.9 % within ±${r.held ? typedLen(r.settings.tolerance, len.units) : len.fmt(r.p999, 3)}. ` +
            'Use for analysis takes it into every workspace. Ctrl+Z puts the mesh back.',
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
      'Mesh Tools: remove islands',
      'Removing islands…',
      async () => {
        const { survey, positions, indices, vertexMap } = await tools().removeIslands(minSize)
        const n = survey.islands
        return {
          positions,
          indices,
          vertexMap,
          edit: { kind: 'pieces', minSize, pieces: n, triangles: survey.islandTriangles },
          status: `Removed ${count(n)} island${n === 1 ? '' : 's'} — ${count(survey.islandTriangles)} triangles. Ctrl+Z puts them back.`,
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
    label: string,
    busyText: string,
    request: () => ScanEditRequest,
    describe: (report: ScanEdited['report']) => { edit: ScanEdit; status: string },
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
      'Mesh Tools: delete marked surface',
      'Deleting the marked surface…',
      () => request,
      (r) => {
        const n = r.kind === 'delete' ? r.triangles : 0
        return {
          edit: { kind: 'delete', triangles: n },
          status: `Deleted ${count(n)} triangles of marked surface. Ctrl+Z puts them back.`,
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
      useStore.getState().setError('Mark the surface to flip on the part first — with a window, the brush or a lasso.')
      return null
    }
    return workerEdit(
      r ? 'Mesh Tools: flip the normals of a marked region' : 'Mesh Tools: flip the normals',
      'Flipping the normals…',
      () => ({ type: 'flip', ...(r ? { vertices: r } : {}), ...(triangles ? { triangles } : {}) }),
      (rep) => {
        const n = rep.kind === 'flip' ? rep.triangles : 0
        return {
          edit: { kind: 'flip', triangles: n, ...(r ? { region: r.length } : {}) },
          status: r
            ? `Flipped the ${count(n)} triangles of the marked region — they face the other way. Ctrl+Z turns them back.`
            : `Flipped every triangle — ${count(n)} — the part faces the other way. Ctrl+Z turns it back.`,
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
      s.setError('Choose what to cut across — a coordinate plane, or an element with a direction.')
      return null
    }
    const cap = m.cutCap
    return workerEdit(
      'Mesh Tools: cut',
      'Cutting the scan…',
      () => ({ type: 'cut', origin: plane.frame.origin, normal: plane.frame.normal, cap }),
      (r) => {
        const c = r.kind === 'cut' ? r.report : { removed: 0, split: 0, capped: 0, capTriangles: 0, open: 0, bridged: 0 }
        const closed = cap && c.capped > 0 ? `, closed flat` : ''
        const bridged =
          c.bridged > 0
            ? ` — the cap bridges ${count(c.bridged)} hole${c.bridged === 1 ? '' : 's'} in the scan at the cut; Fill holes closes what is left of ${c.bridged === 1 ? 'it' : 'them'}`
            : ''
        const open =
          c.open > 0
            ? ` — ${count(c.open)} stretch${c.open === 1 ? '' : 'es'} of the cut left open, where the scan is open across the plane`
            : ''
        return {
          edit: { kind: 'cut', plane: plane.label, removed: c.removed, capped: c.capped, open: c.open },
          status: `Cut at ${shown.label} — ${count(c.removed)} triangles off${closed}${bridged}${open}. Ctrl+Z puts them back.`,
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
      s.setError('Choose what to mirror across — a coordinate plane, or an element with a direction.')
      return null
    }
    return workerEdit(
      mode === 'whole' ? 'Mesh Tools: mirror' : 'Mesh Tools: make symmetric',
      mode === 'whole' ? 'Mirroring the scan…' : 'Making the scan symmetric…',
      () => ({ type: 'mirror', origin: plane.frame.origin, normal: plane.frame.normal, mode }),
      (r) => {
        const x = r.kind === 'mirror' ? r.report : { mode, mirrored: 0, removed: 0, split: 0, inPlane: 0 }
        const flat = x.inPlane > 0 ? `, dropping ${count(x.inPlane)} triangle${x.inPlane === 1 ? '' : 's'} that lay in the plane` : ''
        return {
          edit: { kind: 'mirror', mode, plane: plane.label, triangles: x.mirrored },
          status:
            mode === 'whole'
              ? `Mirrored the part across ${shown.label} — ${count(x.mirrored)} triangles. Ctrl+Z puts it back.`
              : `Made the part symmetric about ${shown.label} — the side kept mirrored onto the other, ${count(x.mirrored)} triangles each side${flat}. Ctrl+Z puts it back.`,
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
      s.setError('Choose what to stretch along — a coordinate axis, or an element with a direction.')
      return null
    }
    if (m.stretchAmount === 0) {
      s.setError('Set how much to put in at the cut first — or, negative, to take out.')
      return null
    }
    if (pickingPiece(m) && !m.stretchPiece) {
      s.setError('Click the piece to stretch on the part first, where it is to be cut.')
      return null
    }
    const { settings, axisName } = setup
    const len = lengthsOf(run?.units)
    return workerEdit(
      'Mesh Tools: stretch',
      settings.amount > 0 ? 'Stretching the scan…' : 'Shortening the scan…',
      () => ({ type: 'stretch', settings }),
      (r) => {
        const x = r.kind === 'stretch' ? r.report : null
        const at = x?.at ?? settings.at ?? 0
        const reach = x ? x.newExtent.max - x.newExtent.min : 0
        const what = settings.amount > 0 ? `Put ${typedLen(settings.amount, len.units)} in` : `Took ${typedLen(-settings.amount, len.units)} out`
        return {
          edit: { kind: 'stretch', axis: axisName, at, amount: settings.amount, ...(x?.piece ? { piece: true } : {}) },
          status: `${what} at ${axisName} ${typedLen(at, len.units)}${x?.piece ? ', the piece picked alone' : ''} — the part now reaches ${len.fmt(reach, 3)} along ${axisName}. Ctrl+Z puts it back.`,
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
      s.setError(m.patternStatus === 'running' ? 'The part is still being searched for its repeat.' : 'No repeating unit has been found to extend.')
      return null
    }
    if (m.patternCount === 0) {
      s.setError('Choose how many units to put in — or, negative, to take out.')
      return null
    }
    const setup = patternSetupOf(m)
    if (!setup) {
      s.setError('No repeating unit has been found to extend.')
      return null
    }
    if ('error' in setup) {
      s.setError(setup.error)
      return null
    }
    const { settings } = setup
    const len = lengthsOf(run?.units)
    const n = Math.abs(settings.count)
    const units = `${n} unit${n === 1 ? '' : 's'}`
    const landed = await workerEdit(
      'Mesh Tools: magic extend',
      settings.count > 0 ? 'Putting the units in…' : 'Taking the units out…',
      () => ({ type: 'pattern', settings }),
      (r) => {
        const x = r.kind === 'pattern' ? r.report : null
        const reach = x ? x.newExtent.max - x.newExtent.min : 0
        return {
          edit: { kind: 'pattern', axis: settings.name, pitch: settings.pitch, count: settings.count, at: settings.cut },
          status: `${settings.count > 0 ? `Put ${units} in` : `Took ${units} out`} along ${settings.name}, ${len.fmt(settings.pitch, 2)} apart — the part now reaches ${len.fmt(reach, 2)} along ${settings.name}. Ctrl+Z puts it back.`,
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
      at ? 'Mesh Tools: fill a hole' : 'Mesh Tools: fill holes',
      at ? 'Filling the hole…' : 'Filling holes…',
      () => ({ type: 'fill-holes', maxSize: holeSize, mode: fillMode, ...(at ? { at } : {}) }),
      (r) => {
        const f = r.kind === 'fill' ? r.report : { filled: 0, triangles: 0, vertices: 0, failed: 0, left: 0 }
        const failed = f.failed > 0 ? ` — ${count(f.failed)} could not be closed, the rim crossing itself too much` : ''
        const what = at ? 'the hole' : `${count(f.filled)} hole${f.filled === 1 ? '' : 's'}`
        return {
          edit: { kind: 'fill', maxSize: holeSize, mode: fillMode, holes: f.filled, triangles: f.triangles },
          status: `Filled ${what} with ${count(f.triangles)} triangles${failed}. Ctrl+Z opens ${at ? 'it' : 'them'} again.`,
        }
      },
      run,
    )
  }

  /** The region a tool works on alone: `region` when given — null for the
   *  whole mesh — else, while the panel says Marked region, the surface
   *  marked on the part. Null too when that is empty, with the error said. */
  const regionOf = (scope: 'all' | 'marked', region: Uint32Array | null | undefined, ask: string): Uint32Array | null | false => {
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
    const r = regionOf(smoothScope, region, 'Mark the surface to smooth on the part first — with a window, the brush or a lasso.')
    if (r === false) return null
    return workerEdit(
      r ? 'Mesh Tools: smooth a marked region' : 'Mesh Tools: smooth',
      'Smoothing…',
      () => ({ type: 'smooth', settings: { size, limit, keepEdges, ...(r ? { region: r } : {}) } }),
      (rep) => {
        const s = rep.kind === 'smooth' ? rep.report : null
        const maxMove = s?.maxMove ?? 0
        const held =
          s && s.held > 0
            ? ` ${count(s.held)} left as they were${keepEdges ? ', on sharp edges or' : ''} with too little scan around them to fit.`
            : ''
        const limited = s && s.atLimit > 0 ? ` ${count(s.atLimit)} stopped at the ${typedLen(limit, len.units)} limit.` : ''
        const what = r ? `the marked region — ${count(s?.moved ?? 0)} points` : `${count(s?.moved ?? 0)} points`
        return {
          edit: { kind: 'smooth', size, limit, maxMove, ...(r ? { region: r.length } : {}) },
          status:
            `Smoothed ${what} — moved at most ${len.fmt(maxMove, 3)}, RMS ${len.fmt(s?.rmsMove ?? 0, 3)}.` +
            `${held}${limited} Ctrl+Z puts it back.`,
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
      'Mesh Tools: densify',
      'Densifying…',
      () => ({ type: 'densify', maxEdge }),
      (rep) => {
        const d = rep.kind === 'densify' ? rep.report : null
        const added = d?.added ?? 0
        return {
          edit: { kind: 'densify', maxEdge, added, triangles: d?.triangles ?? 0 },
          status:
            added === 0
              ? `No edge was longer than ${len.fmt(maxEdge, 3)} — nothing to cut. Ctrl+Z takes the step back.`
              : `Densified: ${count(d?.trianglesBefore ?? 0)} triangles cut into ${count(d?.triangles ?? 0)}, none with an edge over ${len.fmt(maxEdge, 3)} — the surface where it was. Ctrl+Z puts it back.`,
        }
      },
      run,
    )
  }

  // ---- Shrink / expand -----------------------------------------------------------------

  /** Move the copy's surface along its normal as the panel says — all of it,
   *  or the region marked on it (or `region`, given), as a step. The marking
   *  goes with the mesh it was on, so what moved is in plain view, and its
   *  deviation. */
  const offsetScan = async (region?: Uint32Array | null, run?: EditRun): Promise<EditLanded | null> => {
    const { offsetScope, offsetDirection, offsetDistance } = useMeshTools.getState()
    const len = lengthsOf(run?.units)
    const r = regionOf(offsetScope, region, 'Mark the surface to move on the part first — with a window, the brush or a lasso.')
    if (r === false) return null
    const distance = offsetDirection === 'expand' ? offsetDistance : -offsetDistance
    const verb = distance > 0 ? 'Expanded' : 'Shrank'
    return workerEdit(
      `Mesh Tools: ${distance > 0 ? 'expand' : 'shrink'}${r ? ' a marked region' : ''}`,
      distance > 0 ? 'Expanding…' : 'Shrinking…',
      () => ({ type: 'offset', settings: { distance, ...(r ? { region: r } : {}) } }),
      (rep) => {
        const o = rep.kind === 'offset' ? rep.report : null
        const maxMove = o?.maxMove ?? Math.abs(distance)
        const further = maxMove > Math.abs(distance) * 1.001 ? `, the furthest ${len.fmt(maxMove, 3)} at an edge or a corner` : ''
        const rim =
          o && r
            ? o.stepped > 0
              ? ` Its rim stepped off the surface at ${count(o.stepped)} points, joined to it by a wall of ${count(o.wall)} triangles${o.slid > 0 ? `, and slid along the face beside it at ${count(o.slid)}` : ''}.`
              : o.slid > 0
                ? ` Its rim slid along the face beside it, which is ${distance > 0 ? 'stretched' : 'shortened'} with it.`
                : ''
            : ''
        const eased = o ? mended(o.merged, o.relaxed, 'the surface') : ''
        return {
          edit: { kind: 'offset', distance, maxMove, ...(r ? { region: r.length } : {}) },
          status:
            `${verb} ${r ? 'the marked region' : 'the part'} by ${typedLen(Math.abs(distance), len.units)} — ${count(o?.moved ?? 0)} points moved${further}.` +
            `${rim}${eased} Ctrl+Z puts it back.`,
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
        'Mesh Tools: hollow',
        'Hollowing…',
        () => ({ type: 'hollow', thickness }),
        (r) => {
          const h = r.kind === 'hollow' ? r.report : null
          const cavities = h?.cavities ?? 0
          const removed = h?.removed ?? 0
          return {
            edit: { kind: 'shell', mode, thickness, triangles: h?.triangles ?? 0, cavities, volume: removed },
            status:
              `Hollowed with a ${wall} wall — ${count(cavities)} ${cavities === 1 ? 'cavity' : 'cavities'}, ${len.vol(removed, 1)} of material out` +
              `${h ? ` (${((100 * removed) / h.volumeBefore).toFixed(0)} %)` : ''}, an inner wall of ${count(h?.triangles ?? 0)} triangles. ` +
              `Where the part is thinner than ${typedLen(2 * thickness, len.units)} it stays solid. Cut shows the inside without cutting. Ctrl+Z fills it again.`,
          }
        },
        run,
      )
    }
    return workerEdit(
      'Mesh Tools: thicken',
      'Thickening…',
      () => ({ type: 'thicken', thickness, side }),
      (r) => {
        const t = r.kind === 'thicken' ? r.report : null
        const way = side === 'out' ? 'outward' : side === 'both' ? 'to both sides' : 'inward'
        const eased = t ? mended(t.merged, t.relaxed, 'the second skin') : ''
        return {
          edit: { kind: 'shell', mode, thickness, side, triangles: t?.triangles ?? 0 },
          status:
            `Thickened ${wall} ${way} — a second skin and a wall round ${count(t?.rimEdges ?? 0)} open edges, ${count(t?.triangles ?? 0)} triangles.` +
            `${eased} Ctrl+Z puts it back.`,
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
      `Mesh Tools: smart scale ${by}`,
      `Scaling ${by}…`,
      () => ({ type: 'smart-scale', settings: { factor, minWall, minTopBottom, grow } }),
      (r) => {
        const x = r.kind === 'scale' ? r.report : null
        const thickened = x?.thickened ?? 0
        const limits = `${typedLen(minWall, len.units)} (tops and bottoms ${typedLen(minTopBottom, len.units)})`
        const what =
          factor >= 1
            ? ' Scaled up, no wall gets thinner — none was thickened.'
            : thickened === 0
              ? ` No wall came out under ${limits} — none was thickened.`
              : ` The walls of ${count(thickened)} triangles thickened back to at least ${limits}` +
                `${grow === 'hidden' ? ', grown on their hidden side where they have one' : ', half on each side'}.`
        const kept = x && x.keptThin > 0 ? ` ${count(x.keptThin)} were under it before the scale too, and keep the thickness they had.` : ''
        const short =
          x && x.short > 0 && x.thinnest !== null
            ? ` ${count(x.short)} sit too close to the next wall to reach it — the thinnest ends ${len.fmt(x.thinnest, 3)}.`
            : ''
        return {
          edit: { kind: 'scale', factor, minWall, minTopBottom, grow, thickened, short: x?.short ?? 0 },
          status: `Scaled the part ${by}.${what}${kept}${short} Ctrl+Z puts it back.`,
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
      useStore.getState().setError('Click the solids to make one with the mesh on the part.')
      return null
    }
    const tools: BooleanTool[] = []
    for (const solid of solids) {
      try {
        const mesh = await meshOfSolid(solid)
        tools.push({ name: solid.name, positions: mesh.positions, indices: mesh.indices })
      } catch (e) {
        useStore.getState().setError(`${solid.name} could not be meshed: ${message(e)}`)
        return null
      }
    }
    const names = namesOf(solids.map((s) => s.name))
    const one = solids.length === 1
    const did = op === 'subtract' ? `Took ${names} out of the mesh` : op === 'add' ? `Added ${names} to the mesh` : `Kept what the mesh and ${names} share`
    const landed = await workerEdit(
      `Mesh Tools: ${op} ${names}`,
      op === 'subtract' ? `Taking ${names} out…` : op === 'add' ? `Adding ${names}…` : `Keeping what ${names} ${one ? 'shares' : 'share'}…`,
      () => ({ type: 'boolean', op, tools }),
      (r) => {
        const b = r.kind === 'boolean' ? r.report : { removed: 0, added: 0, volumeBefore: 0, volumeAfter: 0 }
        const change = b.volumeAfter - b.volumeBefore
        return {
          edit: { kind: 'boolean', op, solid: names, removed: b.removed, added: b.added, volume: change },
          status: `${did} — ${change >= 0 ? '+' : '−'}${len.vol(Math.abs(change), 1)}, ${count(b.added)} triangles of surface ${one ? 'it' : 'they'} made, grey in the Deviation view. Ctrl+Z puts it back.`,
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
      useStore.getState().setError('Click the body to trim on the part.')
      return null
    }
    const marking = break_ !== undefined ? break_ : marked()
    if (marking && marking.length === 0) {
      useStore.getState().setError('Mark the break on the part first — Find again marks it where the body reaches into the part.')
      return null
    }
    const { trimOffset: offset, trimDepth: depth, trimFlip: flip } = m
    const client = tools()
    const scanVersion = client.scanVersion
    const editedVersion = client.editedVersion
    m.trimBegin()
    useStore.getState().setStatus(`Trimming ${solid.name} to the break…`)
    try {
      const body = await trimBodyOf(solid)
      const piece = await client.trimToScan(body, { depth, offset, flip, ...(marking ? { marked: marking } : {}) })
      if (scanVersion !== client.scanVersion || editedVersion !== client.editedVersion) return null
      meshSceneOf(sceneRef.current)?.setTrimmedPiece(piece)
      const gapRange = summarizeCopyDeviation(piece.gap).range
      useMeshTools.getState().trimResolve({ report: piece.report, solid: solid.key, name: solid.name, depth, flip, gapRange })
      const r = piece.report
      const dropped = r.dropped > 0 ? `, ${count(r.dropped)} piece${r.dropped === 1 ? '' : 's'} on the other side of the break dropped` : ''
      const len = boundLength(units)
      const status =
        `Trimmed ${solid.name} to the break — ${len.vol(r.volume, 1)}, its mating face ${len.area(r.matingArea, 1)}` +
        `${offset > 0 ? `, ${typedLen(offset, units)} off the break` : ', on the break'}${dropped}.`
      useStore.getState().setStatus(status)
      return { report: r, name: solid.name, status }
    } catch (e) {
      if (scanVersion !== client.scanVersion || editedVersion !== client.editedVersion) return null
      useMeshTools.getState().trimFail(message(e))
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
    discardEditedCopy,
    removeIslands,
    deleteMarked,
    flipScan,
    cutScan,
    mirrorScan,
    stretchScan,
    patternScan,
    fillScanHoles,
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
