// SPDX-License-Identifier: AGPL-3.0-only
// The scan and the reference, held off the main thread from the moment
// their files are parsed: every fit, alignment, deviation map, thickness
// reading, section and search runs here on the worker's copy, and only the
// answers travel back. One request is answered at a time, in the order they
// came. A best fit runs in slices so that a stop can reach it between them,
// and a plugin's request that awaits holds the rest back until it settles —
// nothing may run on a scan swapped out in the gap. An import can be staged:
// prepared beside the models in use, put in their place when committed.

import type { MeshGraph, ParsedMesh, TextureNote, Vec3 } from './types'
import type { SerializedTree, WorkerRequest, WorkerResponse } from './workerProtocol'
import { english, MessageError, msg as words, type Message, type Words } from '../i18n'
import { parseSTL } from './parsers/stl'
import { parseXYZ } from './parsers/xyz'
import { parsePLY } from './parsers/ply'
import { blobSource } from './parsers/byteSource'
import { parseOBJ } from './parsers/obj'
import { parse3MF } from './parsers/threemf'
import { glbNeedsMeshopt, parseGLB, type MeshoptDecoderLike } from './parsers/glb'
import type { ObjCompanions } from './parsers/objTexture'
import { parseSTEP, type StepInfo } from './parsers/step'
import { extensionOf, isCloudTextFile, REFERENCE_CLOUD_REFUSAL } from './formats'
import { CLOUD_HEAD_BYTES, cloudSizeOf } from './parsers/cloudSize'
import { buildMeshGraph } from './geometry/buildGraph'
import { buildPointGraph } from './geometry/buildPointGraph'
import { buildPointCloudPly } from './exportPointCloud'
import { isCloud } from './geometry/cloud'
import { forgetCloudGrid } from './geometry/cloudGrid'
import { CLOUD_REFUSAL, refusesOnCloud } from './capabilities'
import { wireSlots } from './geometry/wireSlots'
import { scanRender, splitCreases, type CreaseSetting } from './geometry/crease'
import { getFitter, getSelectionFitter } from './elements/registry'
import { NominalSurface } from './deviation/surface'
import {
  alignFromPairsSteps,
  alignLocalSteps,
  autoAlignSteps,
  type AlignResult,
} from './deviation/align'
import type { Steps } from './deviation/steps'
import { computeDeviation, defaultMaxDistance, suggestRange } from './deviation/deviation'
import { deflectionVectors } from './deviation/deflection'
import { preDeform, refineMesh, type RefinedMesh } from './deviation/preDeform'
import { computeElementDeviation } from './deviation/elementField'
import { GPU_MIN_VERTICES, gpuNearestFaces } from './deviation/gpuNearest'
import { icpPoolFor } from './deviation/icpPool'
import { computeDeviationAuto } from './deviation/parallel'
import { rigidApplyToPoints, rigidInvert, rigidRotateVectors, type Rigid } from './deviation/rigid'
import { meshArea, meshLongEdges, readReference, sampleSpacing, subdivideForMap } from './deviation/onReference'
import { buildSolidIndex, computeThickness, suggestThicknessScale } from './thickness/thickness'
import { computeThicknessParallel, helpersFor } from './thickness/parallel'
import { sliceMesh } from './section/slice'
import { sliceCloud } from './section/sliceCloud'
import { shadowCloud, shadowMesh } from './section/shadow'
import { meshCentroid } from './geometry/centroid'
import { trianglesWithin } from './geometry/region'
import { floodByNormal } from './fit/regionGrow'
import { planeRegionReport, segmentPlanes } from './fit/segment'
import { meanCurvature } from './geometry/curvature'
import { scanSpot } from './geometry/nearest'
import { boundsOf } from './geometry/bounds'
import { closedVertices } from './geometry/closedShells'
import { gatherVertices, queryVertices } from './geometry/query'
import { findSymmetryPlane } from './symmetry'
import { autoAlign } from './autoAlign'
import { workerPlugins } from './workerPlugins'
import type { WorkerContext } from './workerPluginApi'
import * as THREE from 'three'
import { MeshBVH, type MeshBVHOptions } from 'three-mesh-bvh'
import { reply } from './workerRpc'
import { cloudFirstHits, insideRays } from './geometry/insideRays'
import { firstHits, firstHitsAt, localNoise, NO_CORNER, scanRim, scanRims, tessellationOf } from './geometry/scanQa'
import { sheetReading, type SheetReading } from './geometry/sheet'
import { rimLoops, type RimLoop } from './geometry/openEdges'
import { DEFAULT_VOLUME_BETA, volumeDeviation } from './deviation/volume'
import { WindingTree } from './deviation/winding'

let graph: MeshGraph | null = null
/** How far from the reference the scan is looked for, as a fraction of the
 *  scan's diagonal: past every search distance worth a map; the display's
 *  own search distance cuts it closer. */
const REFERENCE_REACH = 0.1
/** The share of the volume error's progress bar preparing the scan for it
 *  takes, when it has to. */
const PREPARE_SHARE = 0.3
/** The reference geometry, prepared for signed closest-point queries. Held
 *  across requests so an alignment and the deviation map that follows it do
 *  not each pay for the tree. */
let nominal: NominalSurface | null = null
/** The reference cut to the last edge length asked for, for the pre-deformed
 *  export (deviation/preDeform.ts); it goes when the reference does, since it
 *  is keyed by it. */
let refinedCache: { of: NominalSurface; edge: number; cut: RefinedMesh & { capped: boolean; longest: number } } | null = null
/** A tree over the scan itself, for the wall thickness rays. Built on first
 *  use — most sessions never ask for it — and dropped whenever the scan's
 *  vertices change under it. */
let scanSolid: MeshBVH | null = null
/** The scan prepared for closest-point queries, for the symmetry search —
 *  the same structure a reference gets. Built on first use, and remembered
 *  with the graph it describes so a new scan or moved vertices drop it. */
let scanSurfaces = new WeakMap<MeshGraph, NominalSurface>()
/** The scan's winding-number tree, for the deviation as volumes: built on
 *  first use and kept, like the surface, with the graph it describes. */
let scanTrees = new WeakMap<MeshGraph, WindingTree>()
/** The scan's open rims walked round, by the index buffer they were walked
 *  on: topology alone, so an alignment that moves the vertices keeps them. */
const rimsOf = new WeakMap<Uint32Array, RimLoop[]>()
function scanLoops(g: MeshGraph): RimLoop[] {
  let loops = rimsOf.get(g.indices)
  if (!loops) {
    loops = rimLoops(g.indices)
    rimsOf.set(g.indices, loops)
  }
  return loops
}
/** The copies the render thread's layout of each model last posted was
 *  split into for shading (see geometry/crease.ts) — the scan's by its
 *  graph, the reference's by its surface — what lays a vertex-by-vertex
 *  answer over that layout (see 'closed-shells'). */
const renderCopies = new WeakMap<object, Uint32Array>()
const stagedScans = new Map<number, MeshGraph>()
const stagedNominals = new Map<number, NominalSurface>()

function post(msg: WorkerResponse, transfer: Transferable[] = []): void {
  reply(msg, transfer)
}

/** Hand the render thread the scan's geometry: its own copies of positions,
 *  normals and indices, with the sharp edges split for shading as `crease`
 *  asks. The worker keeps its index buffer — the fitting pipeline has no use
 *  for it, but a wall thickness ray does, and re-deriving it from the file
 *  would mean parsing and welding the whole scan again. The mesh mode's
 *  corner slots ride along: they come off the adjacency the graph already
 *  holds, and the render thread has no adjacency. */
function postScan(
  requestId: number,
  g: MeshGraph,
  crease: CreaseSetting,
  progress: (t: Words) => void,
  file?: ScanFileFacts,
): void {
  if (isCloud(g)) {
    // Points: nothing to split, no corners to slot, no triangles for a tree.
    const positions = g.positions.slice()
    const normals = g.normals.slice()
    const indices = new Uint32Array(0)
    const slots = new Uint8Array(g.vertexCount)
    const copyOf = new Uint32Array(0)
    renderCopies.set(g, copyOf)
    const colors = file?.colors && file.colors.length === g.vertexCount * 3 ? file.colors : undefined
    post(
      {
        type: 'loaded',
        requestId,
        kind: 'cloud',
        ...(g.spacing !== undefined ? { spacing: g.spacing } : {}),
        positions,
        indices,
        normals,
        wireSlots: slots,
        copyOf,
        crease: { added: 0, skipped: 'off' },
        vertexCount: g.vertexCount,
        triangleCount: 0,
        ...(colors ? { colors } : {}),
        ...(file?.vertexMap ? { vertexMap: file.vertexMap.slice() } : {}),
      },
      [positions.buffer, normals.buffer, slots.buffer, ...(colors ? [colors.buffer] : [])],
    )
    return
  }
  if (crease.mode !== 'off') progress(words('worker.sharpEdges'))
  const { positions, indices, normals, wireSlots: slots, copyOf, crease: report } = scanRender(g, crease)
  // Kept: the posted one goes over with the rest.
  renderCopies.set(g, copyOf.slice())
  // The file's own colours are the render thread's alone: nothing measured
  // here reads them, and a worker restart reads the geometry back without.
  const colors = file?.colors && file.colors.length === g.vertexCount * 3 ? file.colors : undefined
  post(
    {
      type: 'loaded',
      requestId,
      kind: 'mesh',
      positions,
      indices,
      normals,
      wireSlots: slots,
      copyOf,
      crease: report,
      vertexCount: g.vertexCount,
      triangleCount: indices.length / 3,
      ...(colors ? { colors } : {}),
      ...(file?.texture ? { texture: file.texture } : {}),
      ...(file?.step ? { step: file.step } : {}),
    },
    [positions.buffer, indices.buffer, normals.buffer, slots.buffer, copyOf.buffer, ...(colors ? [colors.buffer] : [])],
  )
}

/** What the scan's file said besides its geometry, for the render thread. */
interface ScanFileFacts {
  colors?: Uint8Array
  /** Buffers handed over: which vertex each input point became. */
  vertexMap?: Int32Array
  texture?: TextureNote
  step?: StepInfo
}

/** A file in other units brought to millimetres, before anything is built on
 *  it — the welded graph, the normals, the fits all see millimetres only. */
function scaleToMm(parsed: ParsedMesh, scale: number | undefined): void {
  if (scale === undefined || scale === 1) return
  if (!Number.isFinite(scale) || scale <= 0) throw new Error('Invalid unit scale.')
  const p = parsed.positions
  for (let i = 0; i < p.length; i++) p[i] *= scale
}

function parseByName(name: string, buffer: ArrayBuffer, onProgress: (t: Words) => void, companions?: ObjCompanions): ParsedMesh {
  const ext = extensionOf(name)
  if (ext === 'stl') return parseSTL(buffer, onProgress)
  if (ext === 'ply') return parsePLY(buffer, onProgress)
  if (ext === 'obj') return parseOBJ(buffer, onProgress, companions)
  if (ext === '3mf') return parse3MF(buffer, onProgress, companions)
  if (ext === 'glb') return parseGLB(buffer, onProgress, companions, meshopt ?? undefined)
  if (ext === 'xyz' || ext === 'asc' || ext === 'pts') return parseXYZ(buffer, onProgress)
  throw new Error(`Unsupported file type ".${ext}" — use STL, PLY, OBJ, 3MF, GLB, STEP, XYZ, ASC or PTS.`)
}

/** The scan: a mesh, or a CAD part opened in a scan's place — cut finer
 *  than a reference is (see parsers/step), since it is worked on rather
 *  than measured against. */
function parseScan(name: string, input: ArrayBuffer | Blob, onProgress: (t: Words) => void, companions?: ObjCompanions, maxPoints?: number): { parsed: ParsedMesh; step?: StepInfo } {
  const ext = extensionOf(name)
  // A cloud is read a piece at a time, from the file itself when it came as
  // one, and thinned as it is read when asked.
  if (ext === 'ply' || ext === 'xyz' || ext === 'asc' || ext === 'pts') {
    const src = input instanceof Blob ? blobSource(input, name) : input
    return { parsed: ext === 'ply' ? parsePLY(src, onProgress, { maxPoints }) : parseXYZ(src, onProgress, { maxPoints }) }
  }
  if (input instanceof Blob) throw new Error(`${name} is read whole, not from disk a piece at a time.`)
  const buffer = input
  if (ext === 'step' || ext === 'stp') {
    const imported = parseSTEP(buffer, onProgress, true)
    return { parsed: imported.mesh, step: imported.info }
  }
  return { parsed: parseByName(name, buffer, onProgress, companions) }
}

/** The reference takes CAD as well as meshes: it is the nominal part, and the
 *  nominal part is what came out of the CAD system in the first place. */
function parseNominal(
  name: string,
  buffer: ArrayBuffer,
  onProgress: (t: Words) => void,
): { parsed: ParsedMesh; step?: StepInfo } {
  const ext = extensionOf(name)
  // A cloud is refused before it is read: a text cloud by its name, a PLY one
  // by the counts in its header.
  if (isCloudTextFile(name)) throw new MessageError(REFERENCE_CLOUD_REFUSAL)
  if (ext === 'ply' && cloudSizeOf(name, new Uint8Array(buffer, 0, Math.min(buffer.byteLength, CLOUD_HEAD_BYTES)), buffer.byteLength)) {
    throw new MessageError(REFERENCE_CLOUD_REFUSAL)
  }
  if (ext === 'step' || ext === 'stp') {
    const imported = parseSTEP(buffer, onProgress)
    return { parsed: imported.mesh, step: imported.info }
  }
  if (ext === 'stl' || ext === 'ply' || ext === 'obj' || ext === '3mf' || ext === 'glb') {
    return { parsed: parseByName(name, buffer, onProgress) }
  }
  throw new Error(`Unsupported file type ".${ext}" — use STL, PLY, OBJ, 3MF, GLB or STEP.`)
}

/**
 * The best fit in flight, and whether the user has asked for it to stop.
 *
 * It is the one request that does not run to completion inside its own message:
 * a fit can take a minute, and a worker in the middle of a minute of arithmetic
 * cannot hear anything, so "stop aligning" would have no way in. Instead the
 * fit is a generator (see deviation/steps.ts) driven a slice at a time, and
 * between slices the inbox is read — which is where the abort arrives.
 */
let alignRun: { steps: Steps<AlignResult>; requestId: number; pool: { close(): void } | null } | null = null
let alignAborted = false
/** A plugin's request that awaits — a library loading, say. Nothing may run
 *  inside the wait: a scan committed in the gap would be worked on as the
 *  scan it replaced. */
let holding = false
/** Requests that arrived while a fit or a held request was in flight. The
 *  worker's contract is that it answers one thing at a time, and slicing the
 *  fit must not quietly break it: everything but the abort waits its turn. */
const queued: Exclude<WorkerRequest, { type: 'align-abort' }>[] = []
/** Plugin requests Stop came for before their computation started: still
 *  waiting in the queue, or held before they drove one. Each still has its
 *  turn — what it does besides may be what the page counts on, a layer
 *  removed, say — but what it drives (ctx.drive) is stopped before its first
 *  slice, so it answers as one stopped part-way does. */
const stoppedPlugin = new Set<number>()
/** The plugin request holding the queue, and whether it is driving. */
let heldPlugin: number | null = null
let driving = false
/** How long a slice of the fit may hold the worker before it goes back to the
 *  inbox. Long enough that the slicing costs nothing measurable, short enough
 *  that a stop lands within a frame or two. */
const ALIGN_SLICE_MS = 25

self.onmessage = (ev: MessageEvent<WorkerRequest>) => {
  const msg = ev.data
  // The abort jumps the queue by definition — it is aimed at the very thing
  // holding the queue up.
  if (msg.type === 'align-abort') {
    alignAborted = true
    // A fit still waiting its turn is stopped where it waits: starting
    // clears the flag, so it would otherwise run and apply as if never stopped.
    for (let i = queued.length - 1; i >= 0; i--) {
      const waiting = queued[i]
      if (waiting.type === 'plugin') stoppedPlugin.add(waiting.requestId)
      if (waiting.type !== 'align') continue
      queued.splice(i, 1)
      post({ type: 'align-stopped', requestId: waiting.requestId })
    }
    // A plugin's request in its wait before the computation it drives — a
    // library loading, say — is stopped too: driving clears the flag.
    if (heldPlugin !== null && !driving) stoppedPlugin.add(heldPlugin)
    return
  }
  if (alignRun || holding) {
    queued.push(msg)
    return
  }
  answer(msg)
}

/** Whatever came in while the fit had the floor, now that it does not. Requests
 *  are taken one at a time, and a fit or a held request among them takes the
 *  floor again — the rest keep waiting, in the order they arrived. */
function drainQueue(): void {
  while (queued.length > 0 && !alignRun && !holding) answer(queued.shift()!)
}

/** A request handled, and one that throws answered with its error. Drained
 *  from the queue, a throw would otherwise land in a promise's callback —
 *  no error the page hears of — and leave this request and every one queued
 *  behind it waiting forever. */
function answer(msg: Exclude<WorkerRequest, { type: 'align-abort' }>): void {
  if (needsMeshopt(msg)) {
    // The decoder is fetched the first time a file needs it, the queue held
    // meanwhile so nothing sent after the file overtakes it.
    holding = true
    meshoptTried = true
    import('meshoptimizer/decoder')
      .then(async ({ MeshoptDecoder }) => {
        await MeshoptDecoder.ready
        meshopt = MeshoptDecoder
      })
      .catch(() => {}) // the parser says the decoder could not be loaded
      .finally(() => {
        holding = false
        answer(msg)
        drainQueue()
      })
    return
  }
  try {
    handle(msg)
  } catch (e) {
    post({ type: 'error', requestId: msg.requestId, ...errorOf(e) })
  }
}

/** The meshopt decoder a compressed GLB is read with, once loaded; and
 *  whether loading it was tried, so a failure is reported, not retried
 *  for ever. */
let meshopt: MeshoptDecoderLike | null = null
let meshoptTried = false

function needsMeshopt(msg: Exclude<WorkerRequest, { type: 'align-abort' }>): boolean {
  if (meshoptTried || (msg.type !== 'load' && msg.type !== 'load-nominal')) return false
  return extensionOf(msg.name) === 'glb' && msg.buffer instanceof ArrayBuffer && glbNeedsMeshopt(msg.buffer)
}

/** The scan prepared for closest-point queries — the same structure a
 *  reference gets — built on first use and kept until the scan or its
 *  vertices change. */
function scanSurfaceOf(g: MeshGraph, progress: (t: Words) => void, why: Words): NominalSurface {
  if (isCloud(g)) throw new Error(CLOUD_REFUSAL)
  let surface = scanSurfaces.get(g)
  if (!surface) {
    progress(why)
    surface = new NominalSurface(g.positions, g.indices)
    scanSurfaces.set(g, surface)
  }
  return surface
}

/** The scan was replaced or taken away: the plugins let go of what they made
 *  of the one before. */
const scanReplaced = () => {
  for (const p of workerPlugins) p.scanReplaced?.()
}

/** What the worker lends a plugin's request. */
const contextOf = (progress: (t: Words, fraction?: number) => void, requestId: number): WorkerContext => ({
  scan: () => graph,
  takeStaged: (id) => {
    const g = stagedScans.get(id)
    stagedScans.delete(id)
    return g
  },
  progress,
  surfaceOf: (g, why) => scanSurfaceOf(g, progress, why),
  drive: <T>(steps: Steps<T>) => (stoppedPlugin.has(requestId) ? Promise.resolve(null) : driveSteps(steps)),
})

/** A plugin's long computation, driven the way pumpAlign drives a fit: a
 *  slice at a time, the inbox read between slices for the abort. Nothing
 *  else runs meanwhile — the plugin hands the promise back from `handle`,
 *  which holds the queue — so the abort flag is this run's alone. */
function driveSteps<T>(steps: Steps<T>): Promise<T | null> {
  alignAborted = false
  driving = true
  return new Promise<T | null>((resolve, reject) => {
    const pump = (): void => {
      try {
        const until = performance.now() + ALIGN_SLICE_MS
        for (;;) {
          if (alignAborted) {
            resolve(null)
            return
          }
          const step = steps.next()
          if (step.done) {
            resolve(step.value)
            return
          }
          if (step.value instanceof Promise) {
            // A pass that fails ends the run with its error: left waiting,
            // the run would hold the queue, and every request behind it, for good.
            step.value.then(pump, reject)
            return
          }
          if (performance.now() >= until) {
            setTimeout(pump, 0)
            return
          }
        }
      } catch (e) {
        reject(e)
      }
    }
    pump()
  }).finally(() => {
    driving = false
  })
}

function handle(msg: Exclude<WorkerRequest, { type: 'align-abort' }>): void {
  const progress = (text: Words, fraction?: number) => post({ type: 'progress', requestId: msg.requestId, text, ...(fraction !== undefined ? { fraction } : {}) })

  // The closed shells of the reference are the reference's own: a cloud scan
  // has no say in them.
  const refusal = msg.type === 'closed-shells' && msg.which === 'nominal' ? null : refusesOnCloud(msg.type, graph)
  if (refusal) {
    post({ type: 'error', requestId: msg.requestId, message: refusal })
    return
  }

  if (msg.type === 'discard-import') {
    for (const id of msg.ids) { stagedScans.delete(id); stagedNominals.delete(id) }
    post({ type: 'import-ok', requestId: msg.requestId })
    return
  }
  if (msg.type === 'commit-import') {
    const nextScan = typeof msg.scan === 'number' ? stagedScans.get(msg.scan) : null
    const nextNominal = typeof msg.nominal === 'number' ? stagedNominals.get(msg.nominal) : null
    if (
      (typeof msg.scan === 'number' && !nextScan) ||
      (typeof msg.nominal === 'number' && !nextNominal)
    ) {
      post({ type: 'error', requestId: msg.requestId, ...said(words('worker.importGone')) })
      return
    }
    if (msg.scan !== undefined) {
      graph = nextScan ?? null
      scanSolid = null
      if (typeof msg.scan === 'number') stagedScans.delete(msg.scan)
      scanReplaced()
    }
    if (msg.nominal !== undefined) {
      nominal = nextNominal ?? null
      if (typeof msg.nominal === 'number') stagedNominals.delete(msg.nominal)
    }
    post({ type: 'import-ok', requestId: msg.requestId })
    return
  }

  if (msg.type === 'load' || msg.type === 'load-buffers') {
    try {
      let parsed: ParsedMesh
      let step: ReturnType<typeof parseScan>['step']
      if (msg.type === 'load') {
        ;({ parsed, step } = parseScan(msg.name, msg.buffer, progress, msg.companions, msg.maxPoints))
        scaleToMm(parsed, msg.scale)
      } else {
        // A cloud already in memory, in millimetres: the same path as a
        // parsed one from here on.
        parsed = { kind: 'cloud', positions: msg.positions, normals: msg.normals }
        step = undefined
      }
      let candidate: MeshGraph
      let colors = parsed.colors
      let vertexMap: Int32Array | undefined
      if (parsed.kind === 'cloud') {
        const built = buildPointGraph(parsed, progress)
        candidate = built
        // Whoever handed the points over numbers them its own way.
        if (msg.type === 'load-buffers') vertexMap = built.vertexMap
        // The file's colours are per input point; the graph keeps fewer.
        if (colors && colors.length === built.vertexMap.length * 3) {
          const kept = new Uint8Array(built.vertexCount * 3)
          for (let i = 0; i < built.vertexMap.length; i++) {
            const k = built.vertexMap[i]
            if (k >= 0) kept.set(colors.subarray(3 * i, 3 * i + 3), 3 * k)
          }
          colors = kept
        } else colors = undefined
      } else candidate = buildMeshGraph(parsed, progress)
      if (msg.transform) {
        rigidApplyToPoints(msg.transform, candidate.positions)
        rigidRotateVectors(msg.transform, candidate.normals)
      }
      postScan(msg.requestId, candidate, msg.crease, progress, { colors, texture: parsed.texture, step, vertexMap })
      if (msg.staged) stagedScans.set(msg.requestId, candidate)
      else { graph = candidate; scanSolid = null; scanReplaced() }
    } catch (e) {
      post({ type: 'error', requestId: msg.requestId, ...errorOf(e) })
    }
    return
  }

  if (msg.type === 'recrease') {
    if (!graph) {
      post({ type: 'error', requestId: msg.requestId, ...said(words('worker.noModel')) })
      return
    }
    try {
      postScan(msg.requestId, graph, msg.crease, progress)
    } catch (e) {
      post({ type: 'error', requestId: msg.requestId, ...errorOf(e) })
    }
    return
  }

  if (msg.type === 'fit') {
    if (!graph) {
      post({ type: 'error', requestId: msg.requestId, ...said(words('worker.noModel')) })
      return
    }
    try {
      const result = getFitter(msg.elementType)(graph, msg.seeds, msg.settings, msg.window, msg.guide)
      post({ type: 'fit-ok', requestId: msg.requestId, result }, [result.region.buffer])
    } catch (e) {
      post({ type: 'error', requestId: msg.requestId, ...errorOf(e) })
    }
    return
  }

  if (msg.type === 'fit-selection') {
    if (!graph) {
      post({ type: 'error', requestId: msg.requestId, ...said(words('worker.noModel')) })
      return
    }
    try {
      // A vertex index out of range would read past the end of the position
      // buffer and quietly produce a fit of nonsense; the selection comes from
      // the render thread's copy of the mesh, so it can only disagree if the
      // two have drifted apart.
      for (let i = 0; i < msg.vertices.length; i++) {
        if (msg.vertices[i] >= graph.vertexCount) {
          throw new Error('The marked surface does not belong to the loaded scan.')
        }
      }
      const result = getSelectionFitter(msg.elementType)(
        graph,
        msg.vertices,
        msg.settings,
        msg.window,
      )
      post({ type: 'fit-ok', requestId: msg.requestId, result }, [result.region.buffer])
    } catch (e) {
      post({ type: 'error', requestId: msg.requestId, ...errorOf(e) })
    }
    return
  }

  if (msg.type === 'load-nominal') {
    try {
      const { parsed, step } = parseNominal(msg.name, msg.buffer, progress)
      if (parsed.kind === 'cloud') throw new MessageError(REFERENCE_CLOUD_REFUSAL)
      scaleToMm(parsed, msg.scale)
      // The nominal goes through the same welding as a scan: the pseudonormals
      // that give a signed distance its sign are sums over the faces meeting at
      // a vertex or an edge, and an unwelded triangle soup has no such thing.
      // A STEP import is welded already, so this only pays for a pass over it.
      const g = buildMeshGraph(parsed, progress)
      progress(words('worker.indexingReference'))
      const candidate = new NominalSurface(g.positions, g.indices)
      // The reference is CAD, so its sharp edges are always drawn sharp —
      // see geometry/crease.ts. Only the picture is split: the surface the
      // distances are measured to is the welded one above.
      const slotsOwn = wireSlots(g.adjOffsets, g.adjList, g.vertexCount)
      const split = splitCreases(g.positions, g.indices, slotsOwn)
      const positions = split ? split.positions : g.positions.slice()
      const indices = split ? split.indices : g.indices.slice()
      const normals = split ? split.normals : g.normals.slice()
      const slots = split ? split.wireSlots : slotsOwn
      renderCopies.set(candidate, split ? split.copyOf : new Uint32Array(0))
      post(
        {
          type: 'nominal-loaded',
          requestId: msg.requestId,
          positions,
          indices,
          normals,
          wireSlots: slots,
          vertexCount: g.vertexCount,
          triangleCount: g.triangleCount,
          bboxDiagonal: candidate.bboxDiagonal,
          step,
        },
        [positions.buffer, indices.buffer, normals.buffer, slots.buffer],
      )
      if (msg.staged) stagedNominals.set(msg.requestId, candidate)
      else nominal = candidate
    } catch (e) {
      post({ type: 'error', requestId: msg.requestId, ...errorOf(e) })
    }
    return
  }

  if (msg.type === 'align') {
    if (!graph || !nominal) {
      post({
        type: 'error',
        requestId: msg.requestId,
        ...said(words('worker.needBoth')),
      })
      return
    }
    let pool: ReturnType<typeof icpPoolFor> = null
    try {
      const options = {
        onProgress: progress,
        // One small message per refinement pass — a pass costs tens of
        // milliseconds of closest-point queries, so the post is noise beside it
        // and the viewport gets to show the part settling into place.
        onTransform: (transform: Rigid, iteration: number, meanDistance: number) =>
          post({
            type: 'align-progress',
            requestId: msg.requestId,
            transform: { r: transform.r.slice(), t: transform.t.slice() },
            iteration,
            meanDistance,
          }),
      }
      let steps
      if (msg.mode === 'auto') {
        // Helpers for the closest-point passes, started now so they build their copy of
        // the reference while the first passes run here.
        pool = icpPoolFor(nominal, graph.vertexCount)
        steps = autoAlignSteps(nominal, graph.positions, graph.normals, { ...options, pool: pool ?? undefined })
      } else if (msg.mode === 'points') {
        checkVertices(msg.vertices, graph.vertexCount)
        steps = alignFromPairsSteps(
          nominal,
          graph.positions,
          graph.normals,
          msg.pairs,
          options,
          msg.vertices,
        )
      } else {
        checkVertices(msg.vertices, graph.vertexCount)
        steps = alignLocalSteps(nominal, graph.positions, graph.normals, msg.vertices, msg.start, {
          ...options,
          maxDistance: msg.maxDistance,
        })
      }
      alignRun = { steps, requestId: msg.requestId, pool }
      alignAborted = false
      pumpAlign()
    } catch (e) {
      pool?.close()
      post({ type: 'error', requestId: msg.requestId, ...errorOf(e) })
    }
    return
  }

  if (msg.type === 'transform') {
    if (!graph) {
      post({ type: 'error', requestId: msg.requestId, ...said(words('worker.noModel')) })
      return
    }
    // Bake the alignment into the vertices so every later fit measures in the
    // new frame. Rigid, so the adjacency graph and bbox diagonal still hold.
    rigidApplyToPoints(msg.transform, graph.positions)
    rigidRotateVectors(msg.transform, graph.normals)
    // What the plugins keep in the scan's frame stays in it.
    for (const p of workerPlugins) p.transformed?.(msg.transform)
    // The vertices moved, so the tree built over them no longer describes
    // them. Thickness itself is unaffected — it is a property of the part, not
    // of where the part sits.
    scanSolid = null
    scanSurfaces = new WeakMap()
    scanTrees = new WeakMap()
    forgetCloudGrid(graph)
    post({ type: 'transform-ok', requestId: msg.requestId })
    return
  }

  if (msg.type === 'flood') {
    if (!graph) {
      post({ type: 'error', requestId: msg.requestId, ...said(words('worker.noModel')) })
      return
    }
    const vertices = floodByNormal(graph, msg.seed, msg.maxAngleDeg, msg.limit)
    post({ type: 'flood-ok', requestId: msg.requestId, vertices }, [vertices.buffer])
    return
  }

  if (msg.type === 'plane-region' || msg.type === 'segment') {
    if (!graph) {
      post({ type: 'error', requestId: msg.requestId, ...said(words('worker.noModel')) })
      return
    }
    try {
      if (msg.type === 'plane-region') {
        checkVertices(msg.vertices, graph.vertexCount)
        const result = planeRegionReport(graph, msg.vertices, msg.normal ? { normal: msg.normal, seed: msg.seed } : undefined, msg.cylinder ? { ...msg.cylinder, seed: msg.seed } : undefined)
        post({ type: 'plane-region-ok', requestId: msg.requestId, result })
      } else {
        const result = segmentPlanes(graph, msg.options)
        post({ type: 'segment-ok', requestId: msg.requestId, result }, [result.vertices.buffer, result.offsets.buffer])
      }
    } catch (e) {
      post({ type: 'error', requestId: msg.requestId, ...errorOf(e) })
    }
    return
  }

  if (msg.type === 'nearest') {
    if (!graph) {
      post({ type: 'error', requestId: msg.requestId, ...said(words('worker.noModel')) })
      return
    }
    try {
      const at = msg.vertex !== undefined ? { vertex: msg.vertex } : msg.point ? { point: msg.point } : null
      if (!at) throw new Error('Name a vertex or a point.')
      post({ type: 'nearest-ok', requestId: msg.requestId, result: scanSpot(graph, at) })
    } catch (e) {
      post({ type: 'error', requestId: msg.requestId, ...errorOf(e) })
    }
    return
  }

  if (msg.type === 'closed-shells') {
    // On the welded copy held here, laid over the render thread's split
    // copy by the copies it was split into: the same vertices, then copies
    // of some of them bit for bit — the same shells. A vertex at a time, as
    // nothing here or there keeps the triangles in one order: a bounds tree
    // (the reference's, a thickness ray's, the render thread's) reorders an
    // index in place, and never a vertex.
    const mesh =
      msg.which === 'scan'
        ? graph && { held: graph, positions: graph.positions, indices: graph.indices }
        : nominal && { held: nominal, positions: nominal.positions, indices: nominal.index }
    if (!mesh) {
      post({ type: 'error', requestId: msg.requestId, ...said(words('worker.noModel')) })
      return
    }
    const closed = closedVertices(mesh.positions, mesh.indices, renderCopies.get(mesh.held) ?? [])
    post({ type: 'closed-shells-ok', requestId: msg.requestId, closed }, [closed.buffer])
    return
  }

  if (msg.type === 'bounds-tree') {
    // Indirect, so that the tree sorts a list of triangle numbers of its own
    // and leaves the index alone: the render thread lays the tree over a
    // geometry whose index is already drawn, and read by triangle by the
    // section caps and the picks, as it was sent. The positions and index
    // sent are this request's own; the tree takes them over and only its
    // nodes and its triangle order go back.
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(msg.positions, 3))
    geometry.setIndex(new THREE.BufferAttribute(msg.indices, 1))
    const { roots, indirectBuffer } = MeshBVH.serialize(new MeshBVH(geometry, { indirect: true } as MeshBVHOptions), { cloneBuffers: false }) as unknown as SerializedTree
    post({ type: 'bounds-tree-ok', requestId: msg.requestId, tree: { roots, indirectBuffer } }, [...roots, indirectBuffer.buffer as ArrayBuffer])
    return
  }

  if (msg.type === 'deflection') {
    // Smoothed over the scan's vertices as held here: the render thread's
    // own, bit for bit — the first `vertexCount` of what it was posted,
    // moved since by the same transforms — so the motion is the one it
    // would have worked out itself, without the pass over the whole scan
    // landing on the thread that answers the user.
    if (!graph) {
      post({ type: 'error', requestId: msg.requestId, ...said(words('worker.noModel')) })
      return
    }
    const vectors = deflectionVectors(msg.values, msg.directions, {
      limit: msg.limit,
      maxDistance: msg.maxDistance,
      positions: msg.positions ?? graph.positions,
      smoothing: msg.smoothing,
    })
    post({ type: 'deflection-ok', requestId: msg.requestId, vectors }, [vectors.buffer])
    return
  }

  if (msg.type === 'pre-deform-plan' || msg.type === 'pre-deform') {
    if (!nominal) {
      post({ type: 'error', requestId: msg.requestId, ...said(words('worker.needReference')) })
      return
    }
    try {
      // The reference cut once per edge length: the count beside the slider
      // and the file written from it come of the same cut.
      let cut = refinedCache && refinedCache.of === nominal && refinedCache.edge === msg.maxEdge ? refinedCache.cut : null
      if (!cut) {
        progress(words('worker.cuttingReference'))
        cut = refineMesh(nominal.positions, nominal.index, msg.maxEdge)
        refinedCache = { of: nominal, edge: msg.maxEdge, cut }
      }
      if (msg.type === 'pre-deform-plan') {
        post({ type: 'pre-deform-plan-ok', requestId: msg.requestId, triangles: cut.indices.length / 3, capped: cut.capped, longest: cut.longest })
        return
      }
      if (!graph) {
        post({ type: 'error', requestId: msg.requestId, ...said(words('worker.noScan')) })
        return
      }
      progress(words('worker.movingReference'))
      const out = preDeform(msg.values, msg.directions, {
        model: { positions: nominal.positions, indices: nominal.index },
        refined: cut,
        scanPositions: msg.positions ?? graph.positions,
        transform: msg.transform,
        scale: msg.scale,
        maxEdge: msg.maxEdge,
        maxDistance: msg.maxDistance,
        smoothing: msg.smoothing,
      })
      // The cut stays here for the next ask, so what is sent is a copy of its
      // triangles: transferred, the cached ones would be detached under it.
      const indices = out.indices.slice()
      post({ type: 'pre-deform-ok', requestId: msg.requestId, ...out, indices }, [out.positions.buffer, indices.buffer])
    } catch (e) {
      post({ type: 'error', requestId: msg.requestId, ...errorOf(e) })
    }
    return
  }

  if (msg.type === 'element-deviation') {
    // Over the scan's vertices as held here, which are the render thread's
    // own bit for bit (see `deflection`), and the normals it sent, which are
    // not the ones held here — so that the map is the one it would have
    // measured itself, without the pass over the whole scan landing on the
    // thread that answers the user.
    if (!graph) {
      post({ type: 'error', requestId: msg.requestId, ...said(words('worker.noModel')) })
      return
    }
    const positions = msg.positions ?? graph.positions
    if (msg.normals.length !== positions.length) {
      post({ type: 'error', requestId: msg.requestId, ...said(words('worker.normalsNotScans')) })
      return
    }
    try {
      const directions = new Int8Array(positions.length)
      const values = computeElementDeviation(msg.target, positions, msg.normals, {
        side: msg.side,
        maxNormalDeviation: msg.maxNormalDeviation,
        subset: msg.subset,
        directions,
      })
      post(
        { type: 'element-deviation-ok', requestId: msg.requestId, values, directions, suggestedRange: suggestRange(values, msg.maxDistance) },
        [values.buffer, directions.buffer],
      )
    } catch (e) {
      post({ type: 'error', requestId: msg.requestId, ...errorOf(e) })
    }
    return
  }

  if (msg.type === 'bounds') {
    if (!graph) {
      post({ type: 'error', requestId: msg.requestId, ...said(words('worker.noModel')) })
      return
    }
    const { min, max } = boundsOf(graph.positions, graph.vertexCount)
    post({ type: 'bounds-ok', requestId: msg.requestId, min, max })
    return
  }

  if (msg.type === 'held-cloud') {
    if (!graph || !isCloud(graph)) {
      post({ type: 'error', requestId: msg.requestId, ...said(words('worker.noCloud')) })
      return
    }
    const n = graph.vertexCount
    const ply = buildPointCloudPly(graph.positions.subarray(0, 3 * n), graph.normals.subarray(0, 3 * n), msg.toFile, msg.comment, msg.colors ?? null)
    post({ type: 'held-cloud-ok', requestId: msg.requestId, bytes: new Uint8Array(ply), points: n }, [ply])
    return
  }

  if (msg.type === 'query') {
    if (!graph) {
      post({ type: 'error', requestId: msg.requestId, ...said(words('worker.noModel')) })
      return
    }
    const found = queryVertices(graph, { min: msg.min, max: msg.max, normal: msg.normal, limit: msg.limit })
    const { positions, normals } = gatherVertices(graph, found.vertices)
    post(
      { type: 'query-ok', requestId: msg.requestId, vertices: found.vertices, positions, normals, matched: found.matched, step: found.step },
      [found.vertices.buffer, positions.buffer, normals.buffer],
    )
    return
  }

  if (msg.type === 'inside-rays') {
    if (!graph) {
      post({ type: 'error', requestId: msg.requestId, ...said(words('worker.noModel')) })
      return
    }
    const values = insideRays(graph, msg.grid)
    post({ type: 'inside-rays-ok', requestId: msg.requestId, values }, [values.buffer])
    return
  }

  if (msg.type === 'heights' || msg.type === 'scan-qa' || msg.type === 'scan-rim') {
    if (!graph) {
      post({ type: 'error', requestId: msg.requestId, ...said(words('worker.noModel')) })
      return
    }
    try {
      if (msg.type === 'heights' && isCloud(graph)) {
        // Rays against the points that face them: the surface a height map
        // looks at, with no triangles to meet.
        const { values, points } = cloudFirstHits(graph, msg.grid)
        if (msg.corners) {
          const corners = new Uint32Array(3 * points.length).fill(NO_CORNER)
          const weights = new Float32Array(3 * points.length)
          for (let i = 0; i < points.length; i++) {
            if (points[i] < 0) continue
            corners[3 * i] = points[i]
            weights[3 * i] = 1
          }
          post({ type: 'heights-ok', requestId: msg.requestId, values, corners, weights }, [values.buffer, corners.buffer, weights.buffer])
        } else {
          post({ type: 'heights-ok', requestId: msg.requestId, values }, [values.buffer])
        }
      } else if (msg.type === 'heights') {
        if (!scanSolid) scanSolid = buildSolidIndex(graph.positions, graph.indices)
        if (msg.corners) {
          const { values, corners, weights } = firstHitsAt(scanSolid, graph.positions, msg.grid)
          post({ type: 'heights-ok', requestId: msg.requestId, values, corners, weights }, [values.buffer, corners.buffer, weights.buffer])
        } else {
          const values = firstHits(scanSolid, msg.grid)
          post({ type: 'heights-ok', requestId: msg.requestId, values }, [values.buffer])
        }
      } else if (msg.type === 'scan-rim') {
        const rim = scanRim(graph.positions, graph.indices, scanLoops(graph), msg.index)
        post({ type: 'scan-rim-ok', requestId: msg.requestId, rim }, rim ? [rim.vertices.buffer, rim.positions.buffer, rim.corners.buffer] : [])
      } else {
        const rims = scanRims(graph.positions, scanLoops(graph), msg.rims)
        const noise = localNoise(graph, msg.sample)
        const tessellation = tessellationOf(graph, msg.sample)
        let sheet: SheetReading | undefined
        if (msg.sheet) {
          if (!scanSolid) scanSolid = buildSolidIndex(graph.positions, graph.indices)
          sheet = sheetReading(graph, scanSolid, { ...msg.sheet, noise: noise.median })
        }
        post({ type: 'scan-qa-ok', requestId: msg.requestId, rims, noise, tessellation, ...(sheet ? { sheet } : {}) })
      }
    } catch (e) {
      post({ type: 'error', requestId: msg.requestId, ...errorOf(e) })
    }
    return
  }

  if (msg.type === 'curvature') {
    if (!graph) {
      post({ type: 'error', requestId: msg.requestId, ...said(words('worker.noModel')) })
      return
    }
    const values = meanCurvature(graph)
    post({ type: 'curvature-ok', requestId: msg.requestId, values }, [values.buffer])
    return
  }

  if (msg.type === 'centroid') {
    if (!graph) {
      post({ type: 'error', requestId: msg.requestId, ...said(words('worker.noModel')) })
      return
    }
    try {
      // A marked surface is its whole triangles — the ones the tint colours.
      let indices = graph.indices
      if (msg.vertices) {
        checkVertices(msg.vertices, graph.vertexCount)
        indices = trianglesWithin(graph.indices, msg.vertices, graph.vertexCount)
        if (indices.length === 0) throw new Error('The marked surface holds no whole triangle — mark a wider patch.')
      }
      post({ type: 'centroid-ok', requestId: msg.requestId, result: meshCentroid(graph.positions, indices) })
    } catch (e) {
      post({ type: 'error', requestId: msg.requestId, ...errorOf(e) })
    }
    return
  }

  if (msg.type === 'symmetry') {
    if (!graph) {
      post({ type: 'error', requestId: msg.requestId, ...said(words('worker.noModel')) })
      return
    }
    try {
      let surface: NominalSurface
      if (msg.vertices) {
        // Only the marked triangles are surface the mirror images may land
        // on — a fixture left out of the marking is invisible to the search
        // on both sides. Built per request: a marking is smaller than the
        // scan, and the next one is a different surface.
        checkVertices(msg.vertices, graph.vertexCount)
        const marked = trianglesWithin(graph.indices, msg.vertices, graph.vertexCount)
        if (marked.length < 3 * 10)
          throw new Error('The marked surface holds too few whole triangles to search — mark a wider patch.')
        progress(words('worker.symmetry.marked'))
        surface = new NominalSurface(graph.positions, marked)
      } else {
        surface = scanSurfaceOf(graph, progress, words('worker.symmetry.scan'))
      }
      // Without a seed the part's own face directions stand beside the
      // principal planes as candidates: a lug or a patch the scanner missed
      // turns the principal axes, not the faces. A part that names none
      // simply adds none.
      let directions: Vec3[] | undefined
      if (!msg.seed) {
        progress(words('worker.directions'))
        try {
          directions = autoAlign(graph).axes
        } catch {
          directions = undefined
        }
      }
      const result = findSymmetryPlane(surface, graph.positions, graph.normals, msg.seed, {
        onProgress: progress,
        vertices: msg.vertices,
        directions,
      })
      post({ type: 'symmetry-ok', requestId: msg.requestId, result })
    } catch (e) {
      post({ type: 'error', requestId: msg.requestId, ...errorOf(e) })
    }
    return
  }

  if (msg.type === 'plugin') {
    const plugin = workerPlugins.find((p) => p.id === msg.plugin)
    const fail = (e: unknown) => post({ type: 'error', requestId: msg.requestId, ...errorOf(e) })
    if (!plugin) {
      fail(new Error(`No worker part for the plugin "${msg.plugin}".`))
      return
    }
    const takesCloud = typeof plugin.acceptsClouds === 'function' ? plugin.acceptsClouds(msg.op) : plugin.acceptsClouds === true
    if (graph && isCloud(graph) && !takesCloud) {
      fail(new Error(CLOUD_REFUSAL))
      return
    }
    let held = false
    try {
      const reply = plugin.handle(msg.op, msg.payload, contextOf(progress, msg.requestId))
      if (!(reply instanceof Promise)) {
        post({ type: 'plugin-ok', requestId: msg.requestId, result: reply.result }, reply.transfer ?? [])
        return
      }
      // An answer that awaits holds the queue until it settles.
      holding = true
      held = true
      heldPlugin = msg.requestId
      reply
        .then((r) => post({ type: 'plugin-ok', requestId: msg.requestId, result: r.result }, r.transfer ?? []))
        .catch(fail)
        .finally(() => {
          holding = false
          heldPlugin = null
          stoppedPlugin.delete(msg.requestId)
          drainQueue()
        })
    } catch (e) {
      fail(e)
    } finally {
      if (!held) stoppedPlugin.delete(msg.requestId)
    }
    return
  }

  if (msg.type === 'auto-align') {
    if (!graph) {
      post({ type: 'error', requestId: msg.requestId, ...said(words('worker.noModel')) })
      return
    }
    try {
      progress(words('worker.directions'))
      post({ type: 'auto-align-ok', requestId: msg.requestId, result: autoAlign(graph) })
    } catch (e) {
      post({ type: 'error', requestId: msg.requestId, ...errorOf(e) })
    }
    return
  }

  if (msg.type === 'section') {
    if (!graph) {
      post({ type: 'error', requestId: msg.requestId, ...said(words('worker.noModel')) })
      return
    }
    try {
      // The vertices here carry every alignment baked so far, so the cut
      // lands in the same frame the elements are measured in.
      // A cloud has no triangles to cut: the cut is read off its points.
      const cut = isCloud(graph)
        ? sliceCloud(graph.positions, graph.normals, graph.spacing ?? 0, msg.origin, msg.normal, { minLength: msg.minLength })
        : sliceMesh(graph.positions, graph.indices, msg.origin, msg.normal, { minLength: msg.minLength })
      post(
        { type: 'section-ok', requestId: msg.requestId, points: cut.points, offsets: cut.offsets, normals: cut.normals },
        cut.normals ? [cut.points.buffer, cut.offsets.buffer, cut.normals.buffer] : [cut.points.buffer, cut.offsets.buffer],
      )
    } catch (e) {
      post({ type: 'error', requestId: msg.requestId, ...errorOf(e) })
    }
    return
  }

  if (msg.type === 'shadow') {
    if (!graph) {
      post({ type: 'error', requestId: msg.requestId, ...said(words('worker.noModel')) })
      return
    }
    try {
      // On the aligned vertices, as a cut is.
      const opts = { tolerance: msg.tolerance, play: msg.play, smoothDeg: msg.smoothDeg, ...(msg.gap !== undefined ? { gap: msg.gap } : {}) }
      // A cloud's shadow is the shadow of the surface its points sample.
      const cut = isCloud(graph) ? shadowCloud(graph.positions, graph.spacing ?? 0, msg.frame, opts) : shadowMesh(graph.positions, graph.indices, msg.frame, opts)
      post(
        { type: 'section-ok', requestId: msg.requestId, points: cut.points, offsets: cut.offsets, normals: cut.normals, shadow: cut.shadow },
        cut.normals ? [cut.points.buffer, cut.offsets.buffer, cut.normals.buffer] : [cut.points.buffer, cut.offsets.buffer],
      )
    } catch (e) {
      post({ type: 'error', requestId: msg.requestId, ...errorOf(e) })
    }
    return
  }

  if (msg.type === 'thickness') {
    if (!graph) {
      post({ type: 'error', requestId: msg.requestId, ...said(words('worker.noModel')) })
      return
    }
    try {
      if (!scanSolid) {
        progress(words('worker.thickness.indexing'))
        scanSolid = buildSolidIndex(graph.positions, graph.indices)
      }
      let lastPercent = -1
      const options = {
        method: msg.method,
        coneRays: msg.coneRays,
        coneAngle: (msg.coneAngleDeg * Math.PI) / 180,
        maxNormalDeviation:
          msg.normalDeviationDeg === null ? null : (msg.normalDeviationDeg * Math.PI) / 180,
        maxThickness: msg.maxThickness,
        // A hair off the surface, scaled to the part: enough that a ray
        // never scores a hit on the triangle it left from, small enough
        // never to reach across a real wall.
        epsilon: Math.max(1e-6, graph.bboxDiag * 1e-5),
      }
      const onFraction = (f: number) => {
        const percent = Math.round(f * 100)
        if (percent === lastPercent) return
        lastPercent = percent
        progress(words('worker.thickness.measuring', { percent }))
      }
      const finish = (values: Float32Array) => {
        const { low, high } = suggestThicknessScale(values)
        post({ type: 'thickness-ok', requestId: msg.requestId, values, suggestedLow: low, suggestedHigh: high }, [values.buffer])
      }
      const solid = scanSolid
      const { positions, normals } = graph
      const helpers = helpersFor(positions.length / 3, options.method === 'sphere' ? 8 : 1 + options.coneRays)
      if (helpers > 0) {
        // On every core. The queue is held meanwhile, as for any request that awaits.
        holding = true
        computeThicknessParallel(solid, positions, normals, options, helpers, onFraction)
          // Helpers that would not start, or died: measure the ordinary way.
          .catch(() => computeThickness(solid, positions, normals, options, onFraction))
          .then(finish)
          .catch((e) => post({ type: 'error', requestId: msg.requestId, ...errorOf(e) }))
          .finally(() => {
            holding = false
            drainQueue()
          })
        return
      }
      finish(computeThickness(solid, positions, normals, options, onFraction))
    } catch (e) {
      post({ type: 'error', requestId: msg.requestId, ...errorOf(e) })
    }
    return
  }

  if (msg.type === 'deviate-reference') {
    const mesh = msg.mesh ?? (nominal ? { positions: nominal.positions, indices: nominal.index } : null)
    if (!graph || !mesh) {
      post({ type: 'error', requestId: msg.requestId, ...said(words('worker.needBoth')) })
      return
    }
    try {
      const scan = scanSurfaceOf(graph, progress, words('worker.reference.preparing'))
      const spacing = sampleSpacing(meshArea(mesh.positions, mesh.indices), msg.spacing, meshLongEdges(mesh.positions, mesh.indices))
      progress(words('worker.reference.cutting', { spacing }))
      const samples = subdivideForMap(mesh.positions, mesh.indices, null, spacing)
      let lastPercent = -1
      const values = readReference(scan, samples, {
        toScan: rigidInvert(msg.transform),
        reach: graph.bboxDiag * REFERENCE_REACH,
        facingDeg: msg.facingDeg,
        onProgress: (f) => {
          const percent = Math.round(f * 100)
          if (percent === lastPercent) return
          lastPercent = percent
          progress(words('worker.reference.measuring', { percent }))
        },
      })
      post(
        { type: 'reference-deviation-ok', requestId: msg.requestId, ...samples, wanted: msg.spacing, values },
        [samples.positions.buffer, samples.normals.buffer, samples.indices.buffer, samples.parent.buffer, values.buffer],
      )
    } catch (e) {
      post({ type: 'error', requestId: msg.requestId, ...errorOf(e) })
    }
    return
  }

  if (msg.type === 'deviate-volume') {
    const mesh = msg.mesh ?? (nominal ? { positions: nominal.positions, indices: nominal.index } : null)
    if (!graph || !mesh) {
      post({ type: 'error', requestId: msg.requestId, ...said(words('worker.needBoth')) })
      return
    }
    try {
      const g = graph
      // Preparing the scan, the first time, takes about a third of the
      // whole: the bar gives it that share.
      const fresh = !scanTrees.has(g)
      const share = fresh ? PREPARE_SHARE : 0
      const scanSurface = scanSurfaceOf(g, (t) => progress(t, 0), words('worker.volume.preparing'))
      let scanTree = scanTrees.get(g)
      if (!scanTree) {
        progress(words('worker.volume.preparing'), share / 2)
        scanTree = new WindingTree(g.positions, g.indices, { beta: DEFAULT_VOLUME_BETA })
        scanTrees.set(g, scanTree)
      }
      const volume = volumeDeviation({
        reference: mesh,
        scan: { positions: g.positions, indices: g.indices },
        toReference: msg.transform,
        tolerance: msg.tolerance,
        ...(msg.cell !== undefined ? { cell: msg.cell } : {}),
        ...(msg.within ? { within: msg.within } : {}),
        scanSurface,
        scanTree,
        scanRims: scanLoops(g),
        meshes: true,
        onProgress: (text, fraction) => progress(text, share + (1 - share) * fraction),
      })
      const shells = volume.meshes ? Object.values(volume.meshes) : []
      post({ type: 'volume-deviation-ok', requestId: msg.requestId, volume }, shells.flatMap((m) => [m.positions.buffer, m.indices.buffer, m.region.buffer]))
    } catch (e) {
      post({ type: 'error', requestId: msg.requestId, ...errorOf(e) })
    }
    return
  }

  if (msg.type === 'deviate') {
    if (!graph || !nominal) {
      post({
        type: 'error',
        requestId: msg.requestId,
        ...said(words('worker.needBoth')),
      })
      return
    }
    const scan = graph, reference = nominal, transform = msg.transform, requestId = msg.requestId
    let lastPercent = -1
    const report = (f: number) => {
      const percent = Math.round(f * 100)
      if (percent === lastPercent) return
      lastPercent = percent
      progress(words('worker.deviation.measuring', { percent }))
    }
    const fail = (e: unknown) => post({ type: 'error', requestId, ...errorOf(e) })
    // Returns the helpers' work when the map went out to them, for whoever
    // holds the queue to hold it until that is done.
    const deviate = (nearestFaces: Int32Array | null): Promise<void> | undefined => {
      const directions = new Int8Array(scan.positions.length)
      const options = {
        // With the faces in hand the GPU had the first half of the bar.
        onProgress: (f: number) => report(nearestFaces ? 0.5 + f * 0.5 : f),
        nearestFaces,
        directions,
        // Rotated along with the positions whenever an alignment is baked in,
        // so they stand in the same frame the transform starts from.
        normals: scan.normals,
        maxNormalDeviation: msg.facingDeg === null ? null : (msg.facingDeg * Math.PI) / 180,
      }
      const finish = (values: Float32Array) => {
        const suggestedMaxDistance = defaultMaxDistance(scan.bboxDiag)
        post(
          {
            type: 'deviation-ok',
            requestId,
            values,
            directions,
            suggestedRange: suggestRange(values, suggestedMaxDistance),
            suggestedMaxDistance,
          },
          [values.buffer, directions.buffer],
        )
      }

      try {
        // Faces from the GPU leave only the readings, quick on one thread; a
        // CPU search is sliced across helpers (parallel.ts) when big enough.
        const map = nearestFaces ? computeDeviation(reference, scan.positions, transform, options) : computeDeviationAuto(reference, scan.positions, transform, options)
        if (!(map instanceof Promise)) { finish(map); return }
        return map.then(finish).catch(fail)
      } catch (e) {
        fail(e)
      }
    }
    // Gone out to helpers or the GPU: held meanwhile, as for any request
    // that awaits — once, until all of it is done.
    const hold = (work: Promise<unknown>) => {
      holding = true
      work.finally(() => {
        holding = false
        drainQueue()
      })
    }
    // A big scan's nearest faces are looked up on the GPU first, where there
    // is one, and the CPU tree searched as ever where there is not. The wait
    // holds the queue, as an awaiting plugin's does.
    if (scan.positions.length / 3 < GPU_MIN_VERTICES) {
      const work = deviate(null)
      if (work) hold(work)
      return
    }
    hold(gpuNearestFaces(reference, scan.positions, transform, (f) => report(f * 0.5)).then(deviate).catch(fail))
    return
  }
}

/** An index past the end of the scan would read whatever follows the position
 *  buffer and fit to it. The selection comes from the render thread's copy of
 *  the mesh, so it can only disagree if the two have drifted apart. */
function checkVertices(vertices: Uint32Array | undefined, vertexCount: number): void {
  if (!vertices) return
  for (let i = 0; i < vertices.length; i++) {
    if (vertices[i] >= vertexCount) {
      throw new Error('The marked surface does not belong to the loaded scan.')
    }
  }
}

/**
 * Run the fit for a slice, then either finish it or come back for another.
 *
 * The slice is what makes stopping possible at all: control has to return to
 * the event loop for the abort to be delivered, and a `setTimeout` is the only
 * yield a worker has that lets a queued message through first. Whatever pose
 * the fit had reached is thrown away with it — a half-converged alignment is
 * not a measurement, and the one that was in hand before is still good.
 */
function pumpAlign(): void {
  const run = alignRun
  if (!run) return
  const end = () => {
    alignRun = null
    run.pool?.close()
  }
  try {
    const until = performance.now() + ALIGN_SLICE_MS
    for (;;) {
      if (alignAborted) {
        end()
        post({ type: 'align-stopped', requestId: run.requestId })
        break
      }
      const step = run.steps.next()
      if (step.done) {
        end()
        post({ type: 'align-ok', requestId: run.requestId, result: step.value })
        break
      }
      if (step.value instanceof Promise) {
        // A pass is out with the helpers; an abort is read when it is back.
        // Should it fail, the fit ends with its error rather than waiting on
        // with the queue held.
        step.value.then(pumpAlign, (e) => {
          if (alignRun !== run) return
          end()
          post(alignAborted ? { type: 'align-stopped', requestId: run.requestId } : { type: 'error', requestId: run.requestId, ...errorOf(e) })
          drainQueue()
        })
        return
      }
      if (performance.now() >= until) {
        setTimeout(pumpAlign, 0)
        return
      }
    }
  } catch (e) {
    end()
    post({ type: 'error', requestId: run.requestId, ...errorOf(e) })
  }
  drainQueue()
}

/** Why a request failed, as it crosses to the page: the English, and the
 *  error's own words where it has them, to be shown in the language there. */
/** A refusal in the worker's own words, as it crosses to the page. */
const said = (m: Message): { message: string; words: Message } => ({ message: english(m), words: m })

function errorOf(e: unknown): { message: string; words?: Message } {
  return { message: e instanceof Error ? e.message : String(e), ...(e instanceof MessageError ? { words: e.words } : {}) }
}
