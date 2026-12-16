// SPDX-License-Identifier: AGPL-3.0-only
// Mesh Tools' part of the mesh worker: the operations core/protocol.ts names,
// on the mesh the workspace works on — the edited copy when there is one,
// else the scan. The copy is held here, beside the scan the worker holds, in
// the scan's frame: moved with it by every alignment, and gone with it when
// another scan takes its place.

import type { MeshGraph } from '../../src/core/types'
import type { WorkerContext, WorkerPlugin, WorkerReply } from '../../src/core/workerPluginApi'
import { emptyHit } from '../../src/core/deviation/surface'
import { rigidApplyToPoints, rigidRotateVectors } from '../../src/core/deviation/rigid'
import { buildAdjacency } from '../../src/core/geometry/adjacency'
import { wireSlots } from '../../src/core/geometry/wireSlots'
import { scanRender } from '../../src/core/geometry/crease'
import { loadSimplifier, reduceMesh } from './core/reduce'
import { maskedTriangles, surveyPieces, withoutTriangles } from './core/pieces'
import { markedTriangles, namedTriangles, type EditedMesh } from './core/edit'
import { flipTriangles } from './core/flip'
import { cutMesh, cutPreview } from './core/cut'
import { mirrorMesh } from './core/mirror'
import { stretchMesh } from './core/stretch'
import { extendPattern, solidOf, surveyPattern, type PatternResult, type PatternSettings, type PatternSurvey } from './core/pattern'
import { fillHoles, surveyHoles } from './core/fillHoles'
import { smoothMesh } from './core/smooth'
import { densifyMesh } from './core/densify'
import { findBores, resizeBore, type BoresFound } from './core/bores'
import { resizeBoreBoolean } from './core/boreBoolean'
import { booleanMesh, closedness } from './core/boolean'
import { offsetMesh, thickenMesh } from './core/offset'
import { hollowMesh } from './core/hollow'
import { smartScaleMesh } from './core/smartScale'
import { loadManifold } from './core/manifold'
import type { Manifold } from 'manifold-3d'
import { defaultBreakSpeck, findBreak } from './core/breakSurface'
import { prepareBody, trimToScan, type PreparedBody } from './core/trimToScan'
import { selectVertices } from './core/select'
import { meshCloud } from './core/meshCloud'
import { isCloud } from '../../src/core/geometry/cloud'
import { MESH_TOOLS, type MeshEditReport, type MeshToolsOps, type TrimBody } from './core/protocol'
import { extentOf } from '../../src/core/geometry/bounds'
import { tetraVolume6 } from '../../src/core/geometry/centroid'
import { MessageError } from '../../src/i18n'
import { msg } from './words'

/** The copy of the scan the workspace edits — null until its first edit,
 *  and again once the copy is taken into use or thrown away. */
let edited: MeshGraph | null = null

/** The body Trim to scan last cut, prepared — welded, its surface built —
 *  under its key: finding the break and making the piece ask for the same
 *  body one after the other. */
let trimBody: { key: string; body: PreparedBody } | null = null

/** The bores of the mesh last looked over, and the mesh: what a resize
 *  picks from — the wall a click chose — rather than look again. Dropped
 *  when that mesh moves or another is worked on. */
let boreFind: { mesh: MeshGraph; found: BoresFound } | null = null

function boresOf(g: MeshGraph, ctx: WorkerContext): BoresFound {
  if (boreFind?.mesh === g) return boreFind.found
  ctx.progress(msg('mesh.bore.progress'), 0)
  const found = findBores(g.positions, g.indices, g.vertexCount, (f) => ctx.progress(msg('mesh.bore.progress'), f))
  boreFind = { mesh: g, found }
  return found
}

/** Magic extend's work on the mesh it was made of: the mesh made one
 *  solid, the survey of it, and the last few previews — stepping +1, +2, +1
 *  asks for the same ones again. Dropped, the solid freed, when another mesh
 *  is worked on or this one moves. */
let pattern: {
  mesh: MeshGraph
  solid: Manifold
  survey: { key: string; result: PatternSurvey } | null
  previews: { key: string; result: PatternResult }[]
} | null = null

const PREVIEWS_KEPT = 4

function dropPattern(): void {
  pattern?.solid.delete()
  pattern = null
}

async function patternOf(g: MeshGraph, ctx: WorkerContext): Promise<NonNullable<typeof pattern>> {
  if (pattern?.mesh === g) return pattern
  dropPattern()
  ctx.progress(msg('mesh.worker.loadBoolean'), 0)
  const wasm = await loadManifold()
  ctx.progress(msg('mesh.worker.pattern.solid'), 0.02)
  pattern = { mesh: g, solid: solidOf(wasm, g.positions, g.indices, g.vertexCount), survey: null, previews: [] }
  return pattern
}

/** The part with units put in or taken out, worked out once for each
 *  setting while the mesh stands. */
async function patternMade(g: MeshGraph, settings: PatternSettings, ctx: WorkerContext, say: boolean): Promise<PatternResult> {
  const p = await patternOf(g, ctx)
  const key = JSON.stringify(settings)
  const known = p.previews.find((x) => x.key === key)
  if (known) return known.result
  const wasm = await loadManifold()
  // A preview says nothing: the panel shows it is being worked out, and a
  // line in the status strip would stand after it.
  if (say) ctx.progress(msg(settings.count > 0 ? 'mesh.worker.pattern.in' : 'mesh.worker.pattern.out'))
  const result = extendPattern(wasm, p.solid, g, settings)
  p.previews.push({ key, result })
  if (p.previews.length > PREVIEWS_KEPT) p.previews.shift()
  return result
}

type Payload<K extends keyof MeshToolsOps> = MeshToolsOps[K]['payload']

function subjectOf(ctx: WorkerContext): MeshGraph {
  const g = edited ?? ctx.scan()
  if (!g) throw new MessageError(msg('worker.noModel'))
  return g
}

async function preparedBody(tool: TrimBody, ctx: WorkerContext): Promise<PreparedBody> {
  if (trimBody?.key === tool.key) return trimBody.body
  ctx.progress(msg('mesh.worker.loadBoolean'))
  const wasm = await loadManifold()
  ctx.progress(tool.name ? msg('mesh.trim.progress.body.named', { name: tool.name }) : msg('mesh.trim.progress.body'))
  const body = prepareBody(wasm, tool, tool.name)
  trimBody = { key: tool.key, body }
  return body
}

const ops: { [K in keyof MeshToolsOps]: (payload: Payload<K>, ctx: WorkerContext) => WorkerReply | Promise<WorkerReply> } = {
  'mesh-cloud'({ settings }, ctx) {
    const g = ctx.scan()
    if (!g || !isCloud(g)) throw new Error('The scan is not a point cloud.')
    const made = meshCloud(g.positions, g.normals, g.spacing ?? 0, settings, ctx.progress)
    return { result: made, transfer: [made.positions.buffer, made.indices.buffer] }
  },

  async reduce({ settings }, ctx) {
    // The mesh the request came for: a copy put in place meanwhile waits
    // behind this, as every other request does.
    const g = subjectOf(ctx)
    ctx.progress(msg('mesh.reduce.progress.load'))
    const simplifier = await loadSimplifier()
    const result = reduceMesh(simplifier, g, settings, () => ctx.surfaceOf(g, msg('mesh.reduce.progress.scan')), ctx.progress)
    ctx.progress(msg('mesh.reduce.progress.display'))
    const vertexCount = result.positions.length / 3
    const adjacency = buildAdjacency(result.indices, vertexCount)
    const slots = wireSlots(adjacency.offsets, adjacency.list, vertexCount)
    return {
      result: { positions: result.positions, indices: result.indices, wireSlots: slots, vertexMap: result.vertexMap, deviation: result.deviation, report: result.report },
      transfer: [result.positions.buffer, result.indices.buffer, slots.buffer, result.vertexMap.buffer, result.deviation.buffer],
    }
  },

  islands({ minSize }, ctx) {
    const g = subjectOf(ctx)
    if (!(minSize > 0)) throw new Error('The size must be more than zero.')
    const { islandMask, islandCentres: centres, ...survey } = surveyPieces(g.positions, g.indices, g.vertexCount, minSize)
    const triangles = maskedTriangles(g.positions, g.indices, islandMask)
    return { result: { survey, triangles, centres }, transfer: [triangles.buffer, centres.buffer] }
  },

  'remove-islands'({ minSize }, ctx) {
    const g = subjectOf(ctx)
    if (!(minSize > 0)) throw new Error('The size must be more than zero.')
    const { islandMask, islandCentres: _centres, ...survey } = surveyPieces(g.positions, g.indices, g.vertexCount, minSize)
    void _centres
    if (survey.islands === 0) throw new MessageError(msg('mesh.worker.error.noSmaller'))
    if (survey.islands === survey.pieces) throw new MessageError(msg('mesh.worker.error.allSmaller'))
    const kept = withoutTriangles(g.positions, g.indices, g.vertexCount, islandMask)
    return { result: { survey, ...kept }, transfer: [kept.positions.buffer, kept.indices.buffer, kept.vertexMap.buffer] }
  },

  holes({ maxSize }, ctx) {
    const g = subjectOf(ctx)
    if (!(maxSize > 0)) throw new Error('The size must be more than zero.')
    const { survey, marks } = surveyHoles(g.positions, g.indices, g.vertexCount, maxSize)
    return {
      result: { survey, holes: marks.holes, centres: marks.centres, open: marks.open },
      transfer: [marks.holes.buffer, marks.centres.buffer, marks.open.buffer],
    }
  },

  bores(_payload, ctx) {
    const g = subjectOf(ctx)
    const found = boresOf(g, ctx)
    const walls = new Float32Array(found.walls.length * 9)
    for (let i = 0; i < found.walls.length; i++) {
      const t = found.walls[i]
      for (let k = 0; k < 3; k++) {
        const v = g.indices[t * 3 + k]
        walls[i * 9 + k * 3] = g.positions[v * 3]
        walls[i * 9 + k * 3 + 1] = g.positions[v * 3 + 1]
        walls[i * 9 + k * 3 + 2] = g.positions[v * 3 + 2]
      }
    }
    const offsets = found.offsets.slice()
    return { result: { bores: found.bores, walls, offsets }, transfer: [walls.buffer, offsets.buffer] }
  },

  'cut-preview'({ origin, normal }, ctx) {
    const g = subjectOf(ctx)
    const preview = cutPreview(g.positions, g.indices, g.vertexCount, origin, normal)
    return { result: preview, transfer: [preview.cap.buffer, preview.open.buffer] }
  },

  'stretch-preview'({ settings }, ctx) {
    const g = subjectOf(ctx)
    const r = stretchMesh(g.positions, g.indices, g.vertexCount, settings)
    return {
      result: { positions: r.positions, indices: r.indices, slab: r.slab, rim: r.rim, report: r.report },
      transfer: [r.positions.buffer, r.indices.buffer, r.slab.buffer, r.rim.buffer],
    }
  },

  async 'pattern-survey'({ axes }, ctx) {
    const g = subjectOf(ctx)
    const p = await patternOf(g, ctx)
    const key = JSON.stringify(axes)
    if (p.survey?.key !== key) p.survey = { key, result: surveyPattern(p.solid, axes, (text, fraction) => ctx.progress(text, fraction)) }
    return { result: p.survey.result }
  },

  async 'pattern-preview'({ settings }, ctx) {
    const g = subjectOf(ctx)
    const r = await patternMade(g, settings, ctx, false)
    // Copies: the result is kept for the next ask, and a buffer handed over
    // is gone from this side.
    const positions = r.positions.slice()
    const indices = r.indices.slice()
    const rim = r.rim.slice()
    return { result: { positions, indices, rim, report: r.report }, transfer: [positions.buffer, indices.buffer, rim.buffer] }
  },

  closedness(_payload, ctx) {
    const g = subjectOf(ctx)
    return { result: closedness(g.indices, g.vertexCount) }
  },

  'edited-deviation'({ fromScan }, ctx) {
    const g = ctx.scan()
    const e = edited
    if (!g || !e) throw new Error('There is no edited copy to measure.')
    // The copy's vertices that were the scan's: every other one is surface an
    // edit made — a fill, a cut's cap — with nothing of the scan under it to
    // be measured against, and is left unmeasured.
    const kept = new Uint8Array(e.vertexCount)
    for (let v = 0; v < fromScan.length; v++) {
      const to = fromScan[v]
      if (to >= 0 && to < e.vertexCount) kept[to] = 1
    }
    const surface = ctx.surfaceOf(g, msg('mesh.worker.edited.scan'))
    ctx.progress(msg('mesh.worker.edited.measure'))
    const values = new Float32Array(e.vertexCount).fill(NaN)
    const hit = emptyHit()
    for (let v = 0; v < e.vertexCount; v++) {
      if (!kept[v]) continue
      surface.closest(e.positions[v * 3], e.positions[v * 3 + 1], e.positions[v * 3 + 2], hit)
      values[v] = hit.signed
    }
    return { result: values, transfer: [values.buffer] }
  },

  // The edits: each hands back the edited copy as it is to be, the way Remove
  // islands does, and leaves the worker's own alone — the session keeps it as
  // a file and loads it back as the copy.
  async edit({ edit }, ctx) {
    const g = subjectOf(ctx)
    let result: EditedMesh
    let report: MeshEditReport
    if (edit.type === 'delete-marked') {
      const { mask, count } = edit.triangles
        ? namedTriangles(g.indices, edit.triangles, g.vertexCount)
        : markedTriangles(g.indices, edit.vertices, g.vertexCount)
      if (count === 0) throw new MessageError(msg('mesh.worker.error.noMark.delete'))
      if (count === g.triangleCount) throw new MessageError(msg('mesh.worker.error.allMarked'))
      result = withoutTriangles(g.positions, g.indices, g.vertexCount, mask)
      report = { kind: 'delete', triangles: count }
    } else if (edit.type === 'flip') {
      let mask: Uint8Array | undefined
      if (edit.vertices) {
        const marked = edit.triangles
          ? namedTriangles(g.indices, edit.triangles, g.vertexCount)
          : markedTriangles(g.indices, edit.vertices, g.vertexCount)
        if (marked.count === 0) throw new MessageError(msg('mesh.worker.error.noTriangle.flip'))
        mask = marked.mask
      }
      const flipped = flipTriangles(g.positions, g.indices, g.vertexCount, mask)
      result = flipped
      report = { kind: 'flip', triangles: flipped.flipped }
    } else if (edit.type === 'cut') {
      ctx.progress(msg('mesh.worker.cut'))
      const cut = cutMesh(g.positions, g.indices, g.vertexCount, edit.origin, edit.normal, edit.cap)
      result = cut
      report = { kind: 'cut', report: cut.report }
    } else if (edit.type === 'mirror') {
      ctx.progress(msg('mesh.worker.mirror'))
      const mirrored = mirrorMesh(g.positions, g.indices, g.vertexCount, edit.origin, edit.normal, edit.mode)
      result = mirrored
      report = { kind: 'mirror', report: mirrored.report }
    } else if (edit.type === 'stretch') {
      ctx.progress(msg('mesh.stretch.progress'))
      const stretched = stretchMesh(g.positions, g.indices, g.vertexCount, edit.settings)
      result = stretched
      report = { kind: 'stretch', report: stretched.report }
    } else if (edit.type === 'pattern') {
      const made = await patternMade(g, edit.settings, ctx, true)
      result = { positions: made.positions.slice(), indices: made.indices.slice(), vertexMap: made.vertexMap.slice() }
      report = { kind: 'pattern', report: made.report }
    } else if (edit.type === 'fill-holes') {
      ctx.progress(msg('mesh.worker.fill'))
      const filled = fillHoles(g.positions, g.indices, g.vertexCount, edit.maxSize, edit.mode, ctx.progress, edit.at)
      result = filled
      report = { kind: 'fill', report: filled.report }
    } else if (edit.type === 'smooth') {
      ctx.progress(msg('mesh.smooth.running'))
      const smoothed = smoothMesh(g.positions, g.indices, g.vertexCount, edit.settings, ctx.progress)
      result = smoothed
      report = { kind: 'smooth', report: smoothed.report }
    } else if (edit.type === 'densify') {
      ctx.progress(msg('mesh.worker.densify'))
      const dense = densifyMesh(g.positions, g.indices, g.vertexCount, edit.maxEdge, ctx.progress)
      result = dense
      report = { kind: 'densify', report: dense.report }
    } else if (edit.type === 'resize-bore') {
      const found = boresOf(g, ctx)
      if (edit.mode === 'boolean') {
        ctx.progress(msg('mesh.worker.loadBoolean'))
        const wasm = await loadManifold()
        ctx.progress(msg('mesh.bore.resizing'))
        const resized = resizeBoreBoolean(wasm, g.positions, g.indices, g.vertexCount, edit.pick, edit.diameter, found)
        result = resized
        report = { kind: 'bore', report: resized.report }
      } else {
        ctx.progress(msg('mesh.bore.resizing'))
        const resized = resizeBore(g.positions, g.indices, g.vertexCount, edit.pick, edit.diameter, found, edit.units)
        result = resized
        report = { kind: 'bore', report: resized.report }
      }
    } else if (edit.type === 'offset') {
      const surface = () => ctx.surfaceOf(g, msg('mesh.offset.progress.clear'))
      const moved = offsetMesh(g.positions, g.indices, g.vertexCount, edit.settings, ctx.progress, surface)
      result = moved
      report = { kind: 'offset', report: moved.report }
    } else if (edit.type === 'hollow') {
      const surface = ctx.surfaceOf(g, msg('mesh.shell.progress.part'))
      ctx.progress(msg('mesh.reduce.progress.load'))
      const simplifier = await loadSimplifier()
      const hollowed = hollowMesh(g.positions, g.indices, g.vertexCount, edit.thickness, surface, simplifier, ctx.progress)
      result = hollowed
      report = { kind: 'hollow', report: hollowed.report }
    } else if (edit.type === 'thicken') {
      const surface = () => ctx.surfaceOf(g, msg('mesh.shell.progress.skin'))
      const thick = thickenMesh(g.positions, g.indices, g.vertexCount, edit.thickness, edit.side, ctx.progress, surface)
      result = thick
      report = { kind: 'thicken', report: thick.report }
    } else if (edit.type === 'smart-scale') {
      ctx.progress(msg('mesh.worker.loadBoolean'))
      const wasm = await loadManifold()
      ctx.progress(msg('mesh.reduce.progress.load'))
      const simplifier = await loadSimplifier()
      const scaled = smartScaleMesh(wasm, g.positions, g.indices, g.vertexCount, edit.settings, simplifier, ctx.progress)
      result = scaled
      report = { kind: 'scale', report: scaled.report }
    } else {
      ctx.progress(msg('mesh.worker.loadBoolean'))
      const wasm = await loadManifold()
      const n = edit.tools.length
      ctx.progress(msg(edit.op === 'subtract' ? 'mesh.worker.boolean.subtract' : edit.op === 'add' ? 'mesh.worker.boolean.add' : 'mesh.worker.boolean.intersect', { n }))
      const made = booleanMesh(wasm, g, edit.tools, edit.op)
      result = made
      report = { kind: 'boolean', report: made.report }
    }
    const { positions, indices, vertexMap } = result
    return { result: { positions, indices, vertexMap, report }, transfer: [positions.buffer, indices.buffer, vertexMap.buffer] }
  },

  describe(_payload, ctx) {
    const g = subjectOf(ctx)
    const { positions: p, indices } = g
    const { min, max } = extentOf(p, g.vertexCount)
    const shut = closedness(indices, g.vertexCount)
    // The enclosed volume by the divergence theorem: a tetrahedron from the
    // origin to each triangle, signed by its winding.
    let six = 0
    if (shut.open === 0 && shut.bad === 0) {
      for (let t = 0; t < indices.length; t += 3) six += tetraVolume6(p, indices[t] * 3, indices[t + 1] * 3, indices[t + 2] * 3)
    }
    return {
      result: {
        vertices: g.vertexCount,
        triangles: g.triangleCount,
        bounds: { min, max },
        ...shut,
        volume: shut.open === 0 && shut.bad === 0 ? six / 6 : null,
      },
    }
  },

  triangles(_payload, ctx) {
    const g = subjectOf(ctx)
    const positions = g.positions.slice(0, g.vertexCount * 3)
    const indices = g.indices.slice()
    return { result: { positions, indices }, transfer: [positions.buffer, indices.buffer] }
  },

  select({ region }, ctx) {
    const g = subjectOf(ctx)
    const vertices = selectVertices(g.positions, g.normals, g.vertexCount, region)
    return { result: { vertices, vertexCount: g.vertexCount }, transfer: [vertices.buffer] }
  },

  'set-edited'({ staged }, ctx) {
    // Magic extend's solid was made of the mesh going, and the bores found.
    dropPattern()
    boreFind = null
    if (staged === null) edited = null
    else {
      const g = ctx.takeStaged(staged)
      if (!g) throw new MessageError(msg('worker.importGone'))
      edited = g
    }
    return { result: null }
  },

  async 'find-break'({ body, depth }, ctx) {
    const g = subjectOf(ctx)
    const prepared = await preparedBody(body, ctx)
    ctx.progress(msg('mesh.trim.progress.find'))
    const found = findBreak(g.positions, g.indices, g.vertexCount, prepared.surface, {
      depth,
      minPiece: defaultBreakSpeck(prepared.surface.bboxDiagonal),
    })
    return { result: { vertices: found.vertices, report: found.report }, transfer: [found.vertices.buffer] }
  },

  async 'trim-to-scan'({ body, settings }, ctx) {
    const g = subjectOf(ctx)
    const prepared = await preparedBody(body, ctx)
    const wasm = await loadManifold()
    const piece = trimToScan(wasm, g, prepared, settings, ctx.progress, () => ctx.surfaceOf(g, msg('mesh.trim.progress.scan')))
    const vertexCount = piece.positions.length / 3
    const adjacency = buildAdjacency(piece.indices, vertexCount)
    const slots = wireSlots(adjacency.offsets, adjacency.list, vertexCount)
    return {
      result: { positions: piece.positions, indices: piece.indices, wireSlots: slots, mating: piece.mating, gap: piece.gap, report: piece.report },
      transfer: [piece.positions.buffer, piece.indices.buffer, slots.buffer, piece.mating.buffer, piece.gap.buffer],
    }
  },

  'recrease-edited'({ crease }) {
    if (!edited) return { result: null }
    const r = scanRender(edited, crease)
    return { result: r, transfer: [r.positions.buffer, r.indices.buffer, r.normals.buffer, r.wireSlots.buffer, r.copyOf.buffer] }
  },
}

const plugin: WorkerPlugin = {
  id: MESH_TOOLS,
  // Only meshing works on a cloud; every other tool here needs triangles.
  acceptsClouds: (op) => op === 'mesh-cloud',
  handle(op, payload, ctx) {
    const run = ops[op as keyof MeshToolsOps] as ((p: unknown, c: WorkerContext) => WorkerReply | Promise<WorkerReply>) | undefined
    if (!run) throw new Error(`Mesh Tools has no operation "${op}".`)
    return run(payload, ctx)
  },
  // A copy of another scan has nothing to do with this one, nor a body
  // prepared in its frame.
  scanReplaced() {
    edited = null
    trimBody = null
    boreFind = null
    dropPattern()
  },
  // The copy is in the scan's frame, and stays in it; a body prepared before
  // the move is sent again as it now stands.
  transformed(transform) {
    trimBody = null
    boreFind = null
    dropPattern()
    if (!edited) return
    rigidApplyToPoints(transform, edited.positions)
    rigidRotateVectors(transform, edited.normals)
  },
}

export default plugin
