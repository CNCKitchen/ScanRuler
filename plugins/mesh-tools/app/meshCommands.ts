// SPDX-License-Identifier: AGPL-3.0-only
// The Mesh Tools workspace's commands — what an agent cleans a scan up,
// edits it and reduces it through (src/commands), registered from the
// plugin's install() under `mesh`, the workspace's id: mesh.cut,
// mesh.mirror, mesh.stretch, mesh.magic_extend, mesh.fill_holes, mesh.resize_bore, mesh.wrap and the rest. Each is the panel's own code path: the
// tool put in hand, its settings set through the store as the panel's
// fields set them, and the verb the panel's button runs
// (meshToolsSession.ts) run inside one step of the undo history
// ("Agent: …"), awaited, and what came of it handed back. A command that
// fails leaves the settings as they were, and no step.
// i18n-ok-file: an agent's commands — their descriptions and answers are English.

import { english, type Message } from '../../../src/i18n'
import { msg } from '../words'
import { useShell } from '../../../src/state/shellStore'
import { useStore } from '../../../src/state/store'
import { useMark } from '../../../src/state/markStore'
import { historyAsync, historyBlocked, pick } from '../../../src/state/historyStore'
import { CommandError, type Command } from '../../../src/plugins/api'
import { arr, bool, enumOf, int, num, obj, oneOf, str, vec3, type JsonSchema } from '../../../src/commands/schema'
import { findElement, parsePlaneName, requireScan } from '../../../src/commands/refs'
import { requireScene, sceneOf } from '../../../src/commands/host'
import { invalid, lastError, nextFrame, requireFlatFree, requireMeasureFree } from '../../../src/commands/core/common'
import { cutAxisOf, type SectionRef } from '../../../src/core/section/frame'
import type { Vec3 } from '../../../src/core/types'
import { offeredSolids, type OfferedSolid } from '../../../src/app/solids'
import type { BuiltFile } from '../../../src/app/exports'
import { meshToolsOf } from '../core/meshClient'
import { cutPlaneOf } from '../core/cutPlane'
import { summarizeCopyDeviation } from '../core/edit'
import type { BooleanOp } from '../core/boolean'
import type { FillMode } from '../core/fillHoles'
import type { BoreMode } from '../core/bores'
import type { ThickenSide } from '../core/offset'
import type { GrowSide } from '../core/smartScale'
import type { WrapEdges } from '../core/wrap'
import { DEFAULT_FACING_DEG } from '../core/select'
import {
  DELETE_MARK_COLOR,
  FLIP_MARK_COLOR,
  MESH_SETTINGS,
  OFFSET_MARK_COLOR,
  SCALE_LEAST,
  SCALE_MOST,
  SMOOTH_MARK_COLOR,
  factorText,
  shellModeOf,
  useMeshTools,
  type CutKeep,
  type MeshTool,
  type MirrorMode,
  type OffsetDirection,
} from '../state/meshStore'
import { featuresCut, stretchSetupOf } from './stretchSetup'
import { patternAxes } from './patternSetup'
import { cutValid, snapCut, type PatternFound, type PatternSurvey } from '../core/pattern'
import { editedCopy } from '../state/editedCopy'
import { booleanSolids } from './booleanSolids'
import { buildEditedMesh } from './exportEdited'
import { buildReducedMesh } from './exportReduced'
import { buildTrimmedMesh } from './exportTrimmed'
import { MESH_FORMATS, type MeshFormat } from '../../../src/core/exportMesh'
import { editOut, partsOut, pieceOut, pointOut, reductionOut, wrapOut } from './meshReadout'
import { meshToolsSession, type EditLanded, type Marking, type MeshToolsSession } from './meshToolsSession'
import { errorMessage } from '../../../src/commands/types'

type Ref = number | string
type Json = Record<string, unknown>

const m = () => useMeshTools.getState()

// ---- the session ---------------------------------------------------------------------

function session(): MeshToolsSession {
  const s = meshToolsSession()
  if (!s) throw new CommandError('unavailable', 'The Mesh Tools workspace is not set up in this session.')
  return s
}

const client = () => {
  const c = session().clientRef.current
  if (!c) throw new CommandError('unavailable', 'The mesh worker is not running.')
  return meshToolsOf(c)
}

/** The workspace on screen with `tool` in hand, as its key puts it there. */
function inHand(tool: MeshTool | null): void {
  if (useShell.getState().workspace !== 'mesh') useShell.getState().setWorkspace('mesh')
  if (m().tool !== tool) m().setTool(tool)
}

/** A frame or two for the screen to follow the stores — a tool put in hand
 *  clears the marking of the one before it once it is drawn. */
const frames = async (n = 2): Promise<void> => {
  // The browser's frames — or, in a hidden tab that draws none, frames
  // drawn by hand (nextFrame).
  for (let i = 0; i < n; i++) await nextFrame(sceneOf())
}

/**
 * Run `job` as one step of the undo history, "Agent: `label`". With
 * `guard`, refused first wherever the panel's own button would be: while a
 * panel has work open that the mesh cannot change under. A job that comes
 * back null failed — the session said why — and the settings go back to
 * what they were, which leaves no step.
 */
async function step<T>(label: string, what: string, job: () => Promise<T | null>, guard: boolean): Promise<T> {
  requireScan()
  if (guard) {
    requireMeasureFree()
    requireFlatFree()
    if (historyBlocked()) {
      throw new CommandError(
        'invalid_state',
        'A panel has work open that the mesh cannot change under — finish or cancel it there first, or ask the person at the screen to.',
      )
    }
  }
  const before = pick(m(), [...MESH_SETTINGS])
  useStore.setState({ errorText: null })
  let out: T | null = null
  await historyAsync(`Agent: ${label}`, async () => {
    try {
      out = await job()
    } finally {
      if (out === null) useMeshTools.setState(before)
    }
  })
  if (out === null) throw new CommandError('failed', lastError(`${what} did not go through.`))
  return out
}

// ---- regions -------------------------------------------------------------------------

type RegionIn =
  | 'marked'
  | { box?: { min: Vec3; max: Vec3 }; sphere?: { center: Vec3; radius: number }; vertices?: number[]; facing?: Vec3; angleDeg?: number }

const regionSchema = (what: string): JsonSchema =>
  oneOf(
    [
      enumOf(['marked'], '"marked": the surface marked on the part now — by the person at the screen with the window, brush or lasso, or by mesh.mark. Needs the viewport.'),
      obj(
        {
          box: obj({ min: vec3('The low corner, mm.'), max: vec3('The high corner, mm.') }, ['min', 'max'], 'The vertices inside an axis-aligned box, its sides included.'),
          sphere: obj({ center: vec3('The centre, mm.'), radius: num('mm.', { exclusiveMinimum: 0 }) }, ['center', 'radius'], 'The vertices within a radius of a point.'),
          vertices: arr(int(undefined, { minimum: 0, maximum: 0xffffffff }), 'The vertices by number — the edited copy’s while there is one, else the scan’s.', { minItems: 1 }),
          facing: vec3('Of those, only the vertices whose normal points within angleDeg of this direction — [0, 0, 1] for the faces looking up. Narrows a box to one face of the part.'),
          angleDeg: num(`How far a normal may turn from facing and still face it, degrees — ${DEFAULT_FACING_DEG} to start.`, { exclusiveMinimum: 0, maximum: 180 }),
        },
        [],
        'Exactly one of box, sphere or vertices, with facing and angleDeg to narrow it. Coordinates are mm in the frame the part is measured in now (session.state gives the scan’s bounds).',
      ),
    ],
    what,
  )

/** The vertices a region holds, of the mesh the workspace works on. */
async function regionVertices(region: RegionIn): Promise<Uint32Array> {
  if (region === 'marked') {
    const scene = requireScene('A region marked on the part')
    // The marking is numbered by the mesh on screen in the scan's place:
    // the edited copy only while Mesh Tools is on screen, the scan in use
    // under every other workspace. Taken off the other one, its numbers
    // would name different vertices of the copy.
    if (scene.showingEdited() !== (m().copyTriangles !== null)) {
      throw new CommandError(
        'invalid_state',
        m().copyTriangles !== null
          ? 'The marking on screen is on the scan in use, not on the edited copy the tools work on — put Mesh Tools on screen (workspace.set { workspace: "mesh" }) and mark again, or name the region with a box, a sphere or vertices.'
          : 'The marking on screen is on an edited copy that is gone — mark again, or name the region with a box, a sphere or vertices.',
      )
    }
    const vertices = scene.paintedVertices()
    if (vertices.length === 0) {
      throw new CommandError('invalid_state', 'Nothing is marked on the part — mark it with mesh.mark, or name the region with a box, a sphere or vertices.')
    }
    return vertices
  }
  const shapes = (['box', 'sphere', 'vertices'] as const).filter((k) => region[k] !== undefined)
  if (shapes.length !== 1) invalid('Name the region one way: a box, a sphere or vertices — with facing and angleDeg to narrow it.')
  // A number past 32 bits would wrap round to another vertex when made a
  // Uint32Array, out of reach of the worker's own check that it is one.
  const tooBig = region.vertices?.find((v) => !(v >= 0 && v <= 0xffffffff))
  if (tooBig !== undefined) invalid(`The mesh has no vertex ${tooBig}.`)
  let found: { vertices: Uint32Array; vertexCount: number }
  try {
    found = await client().select({
      ...(region.box ? { box: region.box } : {}),
      ...(region.sphere ? { sphere: region.sphere } : {}),
      ...(region.vertices ? { vertices: Uint32Array.from(region.vertices) } : {}),
      ...(region.facing ? { facing: region.facing } : {}),
      ...(region.angleDeg !== undefined ? { angleDeg: region.angleDeg } : {}),
    })
  } catch (e) {
    return invalid(errorMessage(e))
  }
  if (found.vertices.length === 0) {
    invalid(`The region holds no vertex of the ${m().copyTriangles !== null ? 'edited copy' : 'scan'}${region.facing ? ' facing that way' : ''} — session.state gives the scan’s bounds.`)
  }
  return found.vertices
}

// ---- references ------------------------------------------------------------------------

/** A solid on offer by its key or its name — whole, case aside. */
function solidNamed(ref: string, among: readonly OfferedSolid[] = booleanSolids()): OfferedSolid {
  const byKey = among.find((s) => s.key === ref)
  if (byKey) return byKey
  const want = ref.trim().toLowerCase()
  const hits = among.filter((s) => s.name.trim().toLowerCase() === want)
  if (hits.length === 1) return hits[0]
  if (hits.length > 1) invalid(`${hits.length} solids are named "${ref}" — name it by its key: ${hits.map((h) => h.key).join(', ')}.`)
  throw new CommandError(
    'not_found',
    among.length > 0
      ? `No solid on offer is named "${ref}". On offer: ${among.map((s) => `${s.name} (${s.key})`).join(', ')}.`
      : `No solid is on offer — fit a cylinder, cone or sphere in 3D Measure, or model a body in the Reverse engineer workspace.`,
  )
}

/** A plane to cut across: a coordinate plane by name, or an element with a
 *  direction by id or name. */
function cutRefOf(plane: Ref): SectionRef {
  const axis = typeof plane === 'string' ? parsePlaneName(plane) : null
  if (axis) return axis
  const el = findElement(plane)
  if (!el.fit || !cutAxisOf(el.fit)) invalid(`${el.name} has no direction to cut across — take a plane, a cylinder, a cone, a line or a circle.`)
  return el.id
}

const planeSchema = oneOf(
  [
    str('A coordinate plane — "XY", "YZ" or "XZ" — or an element’s name.', { minLength: 1 }),
    int('An element’s id.', { minimum: 1 }),
  ],
  'What to cut across: a coordinate plane — after a datum alignment, the datum’s — or an element with a direction (a plane’s normal, a cylinder’s, cone’s or line’s axis, a circle’s normal).',
)
const offsetSchema = num(
  'Where the plane lies, mm: for a coordinate plane its coordinate along the axis square to it (Z for XY — 0.5 is half a millimetre above the face a datum alignment set the part on); for an element, how far along its direction from it.',
)
const keepSchema = enumOf(
  ['plus', 'minus'] as CutKeep[],
  'Which side stays: plus the side the plane’s direction points to — above XY (Z past the offset), +X of YZ, +Y of XZ, along an element’s direction — minus the other.',
)

/** The plane a cut would be taken at, or a refusal. */
function planeAt(ref: SectionRef, offset: number, keep: CutKeep) {
  const s = useStore.getState()
  const plane = cutPlaneOf(ref, offset, false, keep, s.elements, s.modelCenter)
  if (!plane) invalid('That plane cannot be placed — its element has no direction.')
  return plane!
}

// ---- answers ----------------------------------------------------------------------------

/** What the worker said of an edit, without its tag. */
function reportOut(report: EditLanded['report']): Json {
  const { kind: _kind, ...rest } = report as Json & { kind: string }
  void _kind
  return ('report' in rest ? rest.report : 'survey' in rest ? rest.survey : rest) as Json
}

/** The mesh the workspace works on in figures — its triangles, bounds,
 *  closedness and volume — and the edits on it. */
async function meshOut(): Promise<Json> {
  const copy = m().copyTriangles !== null
  const figures = await client().describe()
  return {
    working: copy ? 'edited copy' : 'scan',
    ...figures,
    edits: (copy ? m().pending : m().edits).map((e) => editOut(e).text),
  }
}

/** An edit that landed, as a command answers it. */
async function editAnswer(landed: EditLanded): Promise<Json> {
  return { edit: editOut(landed.edit), status: english(landed.status), report: reportOut(landed.report), mesh: await meshOut() }
}

const sizeIn = (what: string) => num(what, { exclusiveMinimum: 0 })
const round6 = (v: number) => Math.round(v * 1e6) / 1e6
const noInput = obj({})

// ---- reading the mesh -----------------------------------------------------------------

const parts: Command = {
  name: 'parts',
  title: 'List the parts',
  description:
    'What is in the Mesh Tools workspace: the scan (its edits taken into use), the edited copy the tools work on and the edits waiting on it, the reduced mesh and the piece Trim to scan made with their figures, the solids on offer to mesh.boolean and mesh.trim by key and name, and what the parts list shows. Changes nothing.',
  input: noInput,
  readOnly: true,
  run: async () => partsOut(),
}

const show: Command<{ scan?: boolean; reduced?: boolean; piece?: boolean; bodies?: string[]; deviation?: boolean }> = {
  name: 'show',
  title: 'Show or hide parts',
  description:
    'Say what the viewport shows, as the parts list’s eyes do — for a view.render picture of it. Puts Mesh Tools on screen (from whatever workspace was) and the tool in hand away, so the list says what is shown: view.render then pictures these parts — the scan or its edited copy, the reduced mesh, the piece, the lent bodies see-through — and not another workspace’s view, until workspace.set puts that one back (the answer’s back says which). The scan and the reduced mesh lie on one surface and are shown one at a time: showing one hides the other. bodies are the bodies other workspaces lend, by key or name, drawn see-through — the list given is all that is shown. deviation colours the edited copy by its signed distance from the scan in use. Not a step of the history. Returns what is shown, workspace (mesh), and when it changed the screen, back: the workspace it took the place of.',
  input: obj({
    scan: bool('The scan — the edited copy in its place, while there is one.'),
    reduced: bool('The reduced mesh.'),
    piece: bool('The piece Trim to scan made.'),
    bodies: arr(str(undefined, { minLength: 1 }), 'The bodies to show, by key or name; [] for none.'),
    deviation: bool('Colour the edited copy by how far it is from the scan in use, grey where an edit made surface the scan never had.'),
  }),
  readOnly: true,
  run: async ({ scan, reduced, piece, bodies, deviation }) => {
    const lent = offeredSolids()
    const keys = bodies?.map((b) => solidNamed(b, lent).key)
    if (deviation && m().copyTriangles === null) throw new CommandError('invalid_state', 'There is no edited copy to colour — the first edit makes one.')
    const was = useShell.getState().workspace
    inHand(null)
    const st = m()
    if (scan !== undefined) st.setPartShown('scan', scan)
    if (reduced !== undefined) st.setPartShown('reduced', reduced)
    if (piece !== undefined) st.setPartShown('piece', piece)
    if (keys) useMeshTools.setState({ shownBodies: keys })
    if (deviation !== undefined) st.setCopyDeviation(deviation)
    return {
      shown: partsOut().shown,
      deviation: m().copyDeviation,
      workspace: 'mesh',
      ...(was !== 'mesh' ? { back: was, note: `Mesh Tools is on screen in place of ${was}: view.render now pictures these parts, not that workspace's view; workspace.set { workspace: "${was}" } puts it back.` } : {}),
    }
  },
}

const inspect: Command<{ pieceSize?: number; holeSize?: number; deviation?: boolean }> = {
  name: 'inspect',
  title: 'Inspect the mesh',
  description:
    'What the tools would find on the mesh the workspace works on — the edited copy, or the scan while there is none — without changing it: its vertices, triangles and bounds; whether it is closed (open edges, and edges more than two triangles share — mesh.boolean and a hollow need none) and the volume it then encloses, mm³; its connected pieces and the islands among them smaller than pieceSize across (the middle of each), its open rims and the holes among them smaller than holeSize across (the middle of each, for mesh.fill_holes { at }). Sizes default to the panel’s, which start sized to the part. deviation: true also measures the edited copy against the scan in use — the furthest, the RMS, and the share of it an edit made.',
  input: obj({
    pieceSize: sizeIn('A piece smaller than this across is an island, mm.'),
    holeSize: sizeIn('A rim whose longest span is less than this is a hole, mm.'),
    deviation: bool('Measure the edited copy against the scan in use.'),
  }),
  readOnly: true,
  run: async ({ pieceSize, holeSize, deviation }) => {
    requireScan()
    const t = client()
    const islandSize = pieceSize ?? m().pieceSize
    const rimSize = holeSize ?? m().holeSize
    const LIST = 40
    const listed = (centres: Float32Array) => Array.from({ length: Math.min(LIST, centres.length / 3) }, (_, i) => pointOut(centres, i))
    const figures = await t.describe()
    const islands = await t.surveyIslands(islandSize)
    const holes = await t.surveyHoles(rimSize)
    let copyDeviation: Json | null = null
    if (deviation) {
      const copy = editedCopy.current
      if (!copy) throw new CommandError('invalid_state', 'There is no edited copy to measure — the first edit makes one.')
      const stats = summarizeCopyDeviation(await t.editedDeviation(copy.map))
      copyDeviation = { max: stats.maxAbs, rms: stats.rms, added: stats.measured + stats.added > 0 ? stats.added / (stats.measured + stats.added) : 0 }
    }
    return {
      working: m().copyTriangles !== null ? 'edited copy' : 'scan',
      ...figures,
      islands: { size: islandSize, ...islands.survey, centres: listed(islands.centres) },
      holes: { size: rimSize, ...holes.survey, centres: listed(holes.centres) },
      ...(copyDeviation ? { deviation: copyDeviation } : {}),
    }
  },
}

const cutPreview: Command<{ plane: Ref; offset: number; keep?: CutKeep }> = {
  name: 'cut_preview',
  title: 'Preview a cut',
  description:
    'What mesh.cut at this plane would do, without cutting: whether the plane has mesh on both sides of it, how many faces it would close flat, how many holes at the cut it would bridge, and how many stretches of the cut would stay open (where the scan is open across the plane). Changes nothing.',
  input: obj({ plane: planeSchema, offset: offsetSchema, keep: keepSchema }, ['plane', 'offset']),
  readOnly: true,
  run: async ({ plane, offset, keep }) => {
    requireScan()
    const at = planeAt(cutRefOf(plane), offset, keep ?? 'plus')
    const p = await client().cutPreview(at.frame.origin, at.frame.normal)
    return { plane: at.label, cuts: p.cuts, capped: p.capped, bridged: p.bridged, open: p.openStretches }
  },
}

const MARK_COLORS = { delete: DELETE_MARK_COLOR, flip: FLIP_MARK_COLOR, smooth: SMOOTH_MARK_COLOR, offset: OFFSET_MARK_COLOR } as const

const mark: Command<{ region: RegionIn; for?: keyof typeof MARK_COLORS }> = {
  name: 'mark',
  title: 'Mark surface on the part',
  description:
    'Mark a region on the part, as the window, brush and lasso do — in place of whatever is marked — with the tool that is to work on it in hand: delete (orange, the default), flip (amber), smooth or offset (a marked region, blue or violet). Then look at it (view.render) and run that tool with region: "marked", or let the person at the screen put the marking right first. Not a step of the history. Needs the viewport. Returns how many vertices are marked.',
  input: obj({ region: regionSchema('The surface to mark.'), for: enumOf(['delete', 'flip', 'smooth', 'offset'], 'The tool the marking is for.') }, ['region']),
  readOnly: true,
  run: async ({ region, for: tool }) => {
    requireScan()
    if (region === 'marked') invalid('Name the region to mark with a box, a sphere or vertices.')
    const scene = requireScene('Marking the part')
    const vertices = await regionVertices(region)
    const use = tool ?? 'delete'
    // Smooth and Shrink / expand work on a marking only while set to: set
    // here as a way of looking, not as a step of the history.
    if (use === 'smooth') useMeshTools.setState({ smoothScope: 'marked' })
    if (use === 'offset') useMeshTools.setState({ offsetScope: 'marked' })
    inHand(use)
    // The tool before it lets its marking go once the panel is drawn.
    await frames()
    scene.setPaintedVertices(vertices, MARK_COLORS[use])
    useMark.getState().setCount(vertices.length)
    return { marked: vertices.length, for: use }
  },
}

// ---- the edits ---------------------------------------------------------------------------

const removeIslands: Command<{ size?: number }> = {
  name: 'remove_islands',
  title: 'Remove islands',
  description:
    'Delete every connected piece of the mesh smaller across than size — the specks floating off a scan, a patch of the turntable — keeping every larger piece (a ball bar’s two balls and its rod all stay). size defaults to the panel’s, which starts at a hundredth of the part’s size; mesh.inspect counts the islands at a size first. Edits the copy (made by the first edit; every other workspace measures the scan until mesh.use_edited). One undo step. Returns the edit, the worker’s report and the mesh after it.',
  input: obj({ size: sizeIn('A piece smaller than this across — its bounding box — is an island, mm.') }),
  history: false,
  run: async ({ size }) =>
    editAnswer(
      await step('remove islands', 'Removing the islands', async () => {
        inHand('islands')
        if (size !== undefined) m().setPieceSize(size)
        return session().removeIslands({ inStep: true })
      }, true),
    ),
}

/** A region for what takes triangles — Delete, Flip. The marking on screen
 *  goes with the triangles that show marked: it tells the two sides of a
 *  sharp edge apart, which its vertices alone do not. A region named by a
 *  box, a sphere or vertices is its vertices. */
function withTriangles(region: RegionIn, vertices: Uint32Array): Uint32Array | Marking {
  if (region !== 'marked') return vertices
  return { vertices, triangles: requireScene('A region marked on the part').paintedTriangles() }
}

const deleteMarked: Command<{ region: RegionIn }> = {
  name: 'delete_marked',
  title: 'Delete surface',
  description:
    'Delete the surface a region holds — what is not the part: the clamp that held it, the fixture it sat in, a patch of the table. A triangle goes when all three of its corners are in the region; the hole it leaves stays open (mesh.fill_holes closes it). To take off everything past a plane, mesh.cut is the better tool. Edits the copy. One undo step. Returns the edit and the mesh after it.',
  input: obj({ region: regionSchema('The surface to delete.') }, ['region']),
  history: false,
  run: async ({ region }) => {
    requireScan()
    const vertices = await regionVertices(region)
    return editAnswer(
      await step('delete surface', 'Deleting the surface', async () => {
        inHand('delete')
        return session().deleteMarked(withTriangles(region, vertices), { inStep: true })
      }, true),
    )
  },
}

const flipNormals: Command<{ region?: RegionIn }> = {
  name: 'flip_normals',
  title: 'Flip normals',
  description:
    'Turn triangles over so they face the other way — every one, or with region those with all three corners in it. For a part exported inside-out (a closed one is turned outward when opened; an open scan or a sheet is left as wound), or patches of a scan that face in. A closed mesh flipped whole encloses a negative volume (mesh.inspect). Nothing moves. Edits the copy. One undo step. Returns the edit and the mesh after it.',
  input: obj({ region: regionSchema('Flip only this surface; absent, the whole mesh.') }),
  history: false,
  run: async ({ region }) => {
    requireScan()
    const vertices = region !== undefined ? await regionVertices(region) : null
    return editAnswer(
      await step(vertices ? 'flip the normals of a region' : 'flip the normals', 'Flipping', async () => {
        inHand('flip')
        return session().flipScan(vertices && region !== undefined ? withTriangles(region, vertices) : null, { inStep: true })
      }, true),
    )
  },
}

const cut: Command<{ plane: Ref; offset: number; keep: CutKeep; cap?: boolean }> = {
  name: 'cut',
  title: 'Cut the mesh',
  description:
    'Cut the mesh with a plane and take one side off — the base or table the part stood on, a flat bottom for a print, one half of a part. cap closes the part flat wherever the plane goes all the way round it (on to start), bridging a hole in the wall that sits right at the cut, so a closed part stays closed; where the scan is open across the plane the cut stays open. mesh.cut_preview says what it would do. Edits the copy. One undo step. Returns the edit and the mesh after it.',
  input: obj(
    { plane: planeSchema, offset: offsetSchema, keep: keepSchema, cap: bool('Close the part flat where the plane crosses it.') },
    ['plane', 'offset', 'keep'],
  ),
  history: false,
  run: async ({ plane, offset, keep, cap }) => {
    requireScan()
    const ref = cutRefOf(plane)
    const at = planeAt(ref, offset, keep)
    return editAnswer(
      await step(`cut at ${at.label}`, 'The cut', async () => {
        inHand('cut')
        m().setCutRef(ref)
        m().setCutOffset(offset)
        m().setCutKeep(keep)
        if (cap !== undefined) m().setCutCap(cap)
        return session().cutScan({ inStep: true })
      }, true),
    )
  },
}

const mirror: Command<{ plane: Ref; offset?: number; mode?: MirrorMode; keep?: CutKeep }> = {
  name: 'mirror',
  title: 'Mirror the mesh',
  description:
    'Reflect the mesh across a plane. mode whole (to start) reflects all of it — the left-hand version of a right-hand part. symmetric keeps the side keep names (plus to start) and reflects it onto the other side, which it replaces — a symmetric part scanned well on one side only, or damaged on one side; the halves join along the plane, so a closed part stays closed, and faces lying in the plane (the cap of an earlier cut there) are dropped. A part wholly on the kept side gets its mirror image beside it. offset left out puts the plane through the middle of the part. Edits the copy. One undo step. Returns the edit and the mesh after it.',
  input: obj(
    {
      plane: oneOf(
        [
          str('A coordinate plane — "XY", "YZ" or "XZ" — or an element’s name.', { minLength: 1 }),
          int('An element’s id.', { minimum: 1 }),
        ],
        'What to mirror across: a coordinate plane — after a datum alignment, the datum’s — or an element with a direction (a plane’s normal, a cylinder’s, cone’s or line’s axis, a circle’s normal).',
      ),
      offset: num(
        'Where the plane lies, mm: for a coordinate plane its coordinate along the axis square to it (X for YZ); for an element, how far along its direction from it. Left out: through the middle of the part.',
      ),
      mode: enumOf(['whole', 'symmetric'] as MirrorMode[], 'whole (to start): the whole part reflected. symmetric: the side kept reflected onto the other.'),
      keep: enumOf(
        ['plus', 'minus'] as CutKeep[],
        'For symmetric, the side kept: plus the side the plane’s direction points to — +X of YZ, +Y of XZ, above XY, along an element’s direction — minus the other.',
      ),
    },
    ['plane'],
  ),
  history: false,
  run: async ({ plane, offset, mode, keep }) => {
    requireScan()
    const ref = cutRefOf(plane)
    const s = useStore.getState()
    const at = cutPlaneOf(ref, offset ?? 0, offset === undefined, keep ?? m().mirrorKeep, s.elements, s.modelCenter, undefined, 2 * s.modelSize)
    if (!at) invalid('That plane cannot be placed — its element has no direction.')
    const symmetric = (mode ?? m().mirrorMode) === 'symmetric'
    return editAnswer(
      await step(`${symmetric ? 'make symmetric about' : 'mirror across'} ${at!.label}`, 'The mirror', async () => {
        inHand('mirror')
        m().setMirrorRef(ref)
        if (offset !== undefined) m().setMirrorOffset(offset)
        if (mode !== undefined) m().setMirrorMode(mode)
        if (keep !== undefined) m().setMirrorKeep(keep)
        return session().mirrorScan({ inStep: true })
      }, true),
    )
  },
}

/** A direction to stretch along: a coordinate axis by name, or an element
 *  with a direction by id or name. */
function stretchRefOf(along: Ref): SectionRef {
  if (typeof along === 'string' && /^[xyz]$/i.test(along.trim())) return along.trim().toLowerCase() as 'x' | 'y' | 'z'
  const el = findElement(along)
  if (!el.fit || !cutAxisOf(el.fit)) invalid(`${el.name} has no direction to stretch along — take a plane, a cylinder, a cone, a line or a circle.`)
  return el.id
}

const stretch: Command<{ along: Ref; at?: number; amount: number; piece?: Vec3; preview?: boolean }> = {
  name: 'stretch',
  title: 'Stretch the mesh at a cut',
  description:
    'Cut the mesh across a direction at one place and move everything past the cut out by amount, the cut’s own cross-section extruded across the gap — a spacer lengthened without widening its ends, two holes moved apart without changing their size. A negative amount takes a slab that thick out past the cut instead and closes the part up again: where the cross-section is the same at both ends of the slab the rims meet, where it is not a flat step is left between them. Either way a closed part stays closed. Put the cut where the cross-section does not change, clear of features that must keep their size: a hole the cut goes through becomes a slot (the answer names the measured ones under outOfRound). at left out puts the cut through the middle of the part. piece moves only the piece of the part past the cut that point is on — one leg of a U — and leaves the others. preview answers what it would do — where it cuts, how far the part reaches along the direction before and after — without editing. Edits the copy. One undo step. Returns the edit and the mesh after it.',
  input: obj(
    {
      along: oneOf(
        [str('A coordinate axis — "X", "Y" or "Z" — or an element’s name.', { minLength: 1 }), int('An element’s id.', { minimum: 1 })],
        'What to stretch along: a coordinate axis — after a datum alignment, the datum’s — or an element with a direction (a plane’s normal, a cylinder’s, cone’s or line’s axis, a circle’s normal).',
      ),
      at: num('Where the part is cut, mm along the direction: for an axis its coordinate; for an element, from its centre. Left out: through the middle of the part.'),
      amount: num('How far the part past the cut moves out, mm — the length of the section put in; negative takes a slab that thick out past the cut.'),
      piece: vec3('A point on the piece past the cut to stretch alone, in the scan’s frame, mm.'),
      preview: bool('Answer what the stretch would do without making it.'),
    },
    ['along', 'amount'],
  ),
  history: false,
  run: async ({ along, at, amount, piece, preview }) => {
    requireScan()
    const ref = stretchRefOf(along)
    const elements = useStore.getState().elements
    const setup = stretchSetupOf(
      { stretchRef: ref, stretchAt: at ?? 0, stretchAtAuto: at === undefined, stretchAmount: amount, stretchScope: piece ? 'piece' : 'all', stretchPiece: piece ?? null },
      elements,
    )
    if (!setup) invalid('That direction cannot be taken — its element has no direction.')
    const { settings, axisName } = setup!
    // Where the cut is — through the middle of the part, worked out on the
    // mesh, when none is given — for the features it goes through to be
    // named.
    let seen
    try {
      seen = await client().stretchPreview(settings)
    } catch (e) {
      throw new CommandError('invalid_input', errorMessage(e))
    }
    const cut = seen.report.at
    const outOfRound = featuresCut(elements, settings.origin, settings.dir, cut, amount < 0 ? cut - amount : cut)
    if (preview) return { report: seen.report, outOfRound }
    const landed = await step(`stretch along ${axisName}`, 'The stretch', async () => {
      inHand('stretch')
      m().setStretchRef(ref)
      if (at !== undefined) m().setStretchAt(at)
      m().setStretchScope(piece ? 'piece' : 'all')
      if (piece) m().setStretchPiece(piece)
      m().setStretchAmount(amount)
      return session().stretchScan({ inStep: true })
    }, true)
    return { ...(await editAnswer(landed)), outOfRound }
  },
}

// ---- Magic extend ---------------------------------------------------------------------

/** The repeat the mesh is made of, as the panel's search finds it — and put
 *  in the store, where the panel and its verb read it. */
async function patternSurvey(): Promise<PatternSurvey> {
  try {
    return await client().patternSurvey(patternAxes())
  } catch (e) {
    throw new CommandError('invalid_input', errorMessage(e))
  }
}

/** A repeat found, as a command answers it — mm along its direction. */
const patternOut = (f: PatternFound) => ({
  along: f.name,
  direction: f.dir,
  pitch: f.pitch,
  extent: f.extent,
  repeat: f.repeat,
  units: f.units,
  cut: f.cut,
  validCuts: f.valid,
  mostRemovable: f.maxRemove,
  mostAddable: f.maxAdd,
})

const findPatterns: Command = {
  name: 'find_patterns',
  title: 'Find the repeating unit',
  description:
    'Look for a unit the mesh repeats in a straight line — a row of holders, a rack of fins — along X, Y and Z (after a datum alignment, the datum’s) and the part’s own axes where they lie at an angle. Answers each direction found, the longest repeating stretch first: its pitch, the stretch that repeats and about how many units it holds (mm along the direction), where the cut goes to start, the places a cut may go (validCuts), and the most units that can be taken out or put in. Only clean repeats are given — the same section a pitch on over a band of places, not a single plane. The mesh must be closed. Changes nothing. Feeds mesh.magic_extend.',
  input: noInput,
  readOnly: true,
  run: async () => {
    requireScan()
    const survey = await patternSurvey()
    return { searched: survey.searched, found: survey.found.map(patternOut), volume: survey.volume }
  },
}

const magicExtend: Command<{ along?: string; count: number; at?: number; preview?: boolean }> = {
  name: 'magic_extend',
  title: 'Put units of a repeating part in or take them out',
  description:
    'Put count whole units of the mesh’s repeating unit in — negative, take them out — the ends kept as they are: a row of nine holders made eleven. along names a direction mesh.find_patterns found ("X", or one of the part’s own axes as it names them); left out, the first found. at is where the cut goes, mm along the direction — the unit copied runs from there a pitch on; it must be one of the places a cut may go (validCuts), and is refused with the nearest one otherwise. Left out, where the search put it. preview answers what it would do — the length along the direction and the volume, before and after — without editing. The mesh must be closed. Edits the copy. One undo step. Returns the edit and the mesh after it.',
  input: obj(
    {
      along: str('The direction, as mesh.find_patterns names it.', { minLength: 1 }),
      count: int('Units to put in; negative takes them out.'),
      at: num('Where the cut goes, mm along the direction.'),
      preview: bool('Answer what it would do without making it.'),
    },
    ['count'],
  ),
  history: false,
  run: async ({ along, count, at, preview }) => {
    requireScan()
    if (count === 0) invalid('count must not be 0 — put units in, or (negative) take them out.')
    const survey = await patternSurvey()
    if (survey.found.length === 0) throw new CommandError('invalid_state', `No repeating unit found along ${survey.searched.join(', ')} — the part has no unit repeated in a straight line, the same in every copy.`)
    const found = along === undefined ? survey.found[0] : survey.found.find((f) => f.name.toLowerCase() === along.trim().toLowerCase())
    if (!found) invalid(`Nothing repeats along ${along} — found along ${survey.found.map((f) => f.name).join(', ')}.`)
    const f = found!
    if (at !== undefined && !cutValid(f, at, 1e-6)) invalid(`The cut cannot go at ${at} mm along ${f.name}: the part is not the same a pitch further on there. The nearest place it can go is ${Math.round(snapCut(f, at) * 1000) / 1000} mm.`)
    if (count > f.maxAdd) invalid(`At most ${f.maxAdd} units can be put in along ${f.name}.`)
    if (count < -f.maxRemove) invalid(`At most ${f.maxRemove} unit${f.maxRemove === 1 ? '' : 's'} can be taken out along ${f.name}.`)
    const settings = { name: f.name, origin: f.origin, dir: f.dir, pitch: f.pitch, cut: at ?? f.cut, count }
    if (preview) {
      let seen
      try {
        seen = await client().patternPreview(settings)
      } catch (e) {
        throw new CommandError('invalid_input', errorMessage(e))
      }
      return { report: seen.report, found: patternOut(f) }
    }
    const landed = await step(`magic extend along ${f.name}`, 'Magic extend', async () => {
      inHand('pattern')
      // The panel searches the part as the tool comes into hand: that
      // search first, then this one's answer — the same — in the store.
      await frames()
      m().setPatternSurvey(await patternSurvey(), 'ready')
      m().setPatternAlong(f.name)
      if (at !== undefined) m().setPatternAt(at)
      m().setPatternCount(count)
      return session().patternScan({ inStep: true })
    }, true)
    return editAnswer(landed)
  },
}

const fillHoles: Command<{ size?: number; patch?: FillMode; at?: Vec3 }> = {
  name: 'fill_holes',
  title: 'Fill holes',
  description:
    'Close the holes in the mesh smaller across than size — where the scanner could not see — or, with at, only the one of them whose middle is nearest that point (mesh.inspect lists them). A patch is triangulated to bend least, refined to the density around it and faired: curved continues the surface’s bending across the hole, flat lays the tightest patch across it. The scan’s own vertices do not move. size defaults to the panel’s, a twentieth of the part’s size to start — well short of the opening a part scanned standing on its base leaves. Edits the copy. One undo step. Returns the edit and the mesh after it — closed tells whether it is now closed.',
  input: obj({
    size: sizeIn('A rim whose longest span is less than this is a hole, mm.'),
    patch: enumOf(['curved', 'flat'] as FillMode[], 'curved (to start) or flat.'),
    at: vec3('Fill only the hole whose middle is nearest this point, mm.'),
  }),
  history: false,
  run: async ({ size, patch, at }) =>
    editAnswer(
      await step(at ? 'fill a hole' : 'fill holes', 'Filling', async () => {
        inHand('holes')
        if (size !== undefined) m().setHoleSize(size)
        if (patch !== undefined) m().setFillMode(patch)
        return session().fillScanHoles(at, { inStep: true })
      }, true),
    ),
}

const findBores: Command = {
  name: 'find_bores',
  title: 'Find the round holes and bosses',
  description:
    'List the round holes and bosses of the mesh the workspace works on: every cylinder wall that goes at least 250° round its axis — a fillet along an edge or a slot’s rounded end does not. Each: kind (hole or boss), at (the middle of its axis, mm — what mesh.resize_bore takes), axis, diameter and length (mm), sweep (degrees round), rms (how far its points scatter off the cylinder, mm) and its wall’s triangles; the largest wall first. Finds faceted CAD holes by the round their corners lie on, a heptagon as well as a 96-gon. Changes nothing. Feeds mesh.resize_bore.',
  input: noInput,
  readOnly: true,
  run: async () => {
    requireScan()
    const { bores } = await client().surveyBores()
    return {
      bores: bores.map((b) => ({
        kind: b.kind,
        at: b.center.map(round6),
        axis: b.axis.map(round6),
        diameter: round6(2 * b.radius),
        length: round6(b.length),
        sweep: Math.round(b.sweep * 10) / 10,
        rms: round6(b.sigma),
        triangles: b.triangles,
      })),
    }
  },
}

const resizeBore: Command<{ at: Vec3; diameter: number; current?: number; mode?: BoreMode }> = {
  name: 'resize_bore',
  title: 'Resize a hole or boss',
  description:
    'Make a round hole or boss another diameter: a hole printed too tight opened up, a pin made to fit. at names it — a point on its axis, its middle as mesh.find_bores gives it; current, its diameter now, tells two on one axis apart (a counterbore and its hole). Its wall moves straight out from the axis, or in, so a faceted hole stays the same polygon on the new circle and a scan keeps its scatter; the surface round it (the face it opens in, a chamfer, a counterbore’s floor) follows across a band that stops short of any other wall. No vertex is added or taken and the result is checked: no triangle turned over and none cut through another. A size that does not fit is refused, the error naming the largest or smallest that does. mode: "boolean" instead cuts a cylinder (or tube) of the new diameter out of the part, or adds one, the surface round it not moved — a chamfer cut back to the new wall, a blind hole not deepened, a boss not made taller; a CAD polygon keeps its sides. It needs the mesh closed. mode defaults to the panel’s, move to start. Edits the copy. One undo step. Returns the edit (the diameter before and after) and the mesh after it.',
  input: obj(
    {
      at: vec3('A point on the bore’s axis — its middle from mesh.find_bores, mm.'),
      diameter: sizeIn('The diameter it is to have, mm.'),
      current: sizeIn('Its diameter now, mm, to tell two bores on one axis apart.'),
      mode: enumOf(['move', 'boolean'] as BoreMode[], 'move moves the wall; boolean cuts or adds material.'),
    },
    ['at', 'diameter'],
  ),
  history: false,
  run: async ({ at, diameter, current, mode }) =>
    editAnswer(
      await step('resize a hole', 'Resizing', async () => {
        inHand('bore')
        if (mode !== undefined) m().setBoreMode(mode)
        return session().resizeBore({ center: at, ...(current !== undefined ? { diameter: current } : {}) }, diameter, { inStep: true })
      }, true),
    ),
}

const smooth: Command<{ size?: number; limit?: number; keepEdges?: boolean; region?: RegionIn }> = {
  name: 'smooth',
  title: 'Smooth the mesh',
  description:
    'Smooth a scan’s scatter out: each point moved along its normal onto a surface fitted to the scan around it over a patch size across — bumps smaller than size go, the shape larger than it (faces, bores, fillets) stays. No point moves further than limit. keepEdges fits each side of an edge sharper than 30° on its own and leaves the edge as scanned (on to start). With region only that surface moves, fading out to its edge. Sizes default to the panel’s, sized to the part. Edits the copy. One undo step. Returns the edit (how far it moved the surface) and the mesh after it.',
  input: obj({
    size: sizeIn('Bumps smaller than this across are smoothed out, mm.'),
    limit: sizeIn('No point moves further than this, mm.'),
    keepEdges: bool('Keep sharp edges as scanned.'),
    region: regionSchema('Smooth only this surface; absent, the whole mesh.'),
  }),
  history: false,
  run: async ({ size, limit, keepEdges, region }) => {
    requireScan()
    const vertices = region !== undefined ? await regionVertices(region) : null
    return editAnswer(
      await step(vertices ? 'smooth a region' : 'smooth', 'Smoothing', async () => {
        m().setSmoothScope(vertices ? 'marked' : 'all')
        inHand('smooth')
        if (size !== undefined) m().setSmoothSize(size)
        if (limit !== undefined) m().setSmoothLimit(limit)
        if (keepEdges !== undefined) m().setSmoothEdges(keepEdges)
        return session().smoothScan(vertices, { inStep: true })
      }, true),
    )
  },
}

const densify: Command<{ maxEdge?: number }> = {
  name: 'densify',
  title: 'Densify the mesh',
  description:
    'Cut the triangles until no edge is longer than maxEdge, the surface unchanged: every new vertex is an edge’s middle, on the facet it was cut from, and the mesh stays as closed as it was. For an STL exported from CAD, whose vertices lie only on its edges and rims (scan.qa’s tessellation.sparse): a segmentation, a seeded fit or a section fit finds points inside its faces only after it — scan.qa’s densifyTo is the length to give. A scan needs none. maxEdge defaults to the panel’s, a hundredth of the part to start. Edits the copy. One undo step. Returns the edit (maxEdge, the vertices added, the triangles now) and the mesh after it.',
  input: obj({ maxEdge: sizeIn('No edge longer than this, mm.') }),
  history: false,
  run: async ({ maxEdge }) =>
    editAnswer(
      await step('densify', 'Densifying', async () => {
        inHand('densify')
        if (maxEdge !== undefined) m().setDensifyEdge(maxEdge)
        return session().densifyScan({ inStep: true })
      }, true),
    ),
}

const offset: Command<{ direction: OffsetDirection; distance: number; region?: RegionIn }> = {
  name: 'offset',
  title: 'Shrink or expand',
  description:
    'Move the surface along its normal by distance: expand (the part grows) or shrink. Not a scale — a 20 mm ball expanded 0.5 mm is 21 mm across and a bore comes out a millimetre narrower; for the thickness a scanning spray laid on, a clearance, a print that came out fat. Faces end the distance from where they were and edges stay sharp. With region only that surface moves, as a step: its rim slides along a face that runs along the move, or a wall joins it to the surface. Edits the copy. One undo step. Returns the edit and the mesh after it.',
  input: obj(
    {
      direction: enumOf(['expand', 'shrink'] as OffsetDirection[], 'expand or shrink.'),
      distance: sizeIn('How far, mm.'),
      region: regionSchema('Move only this surface; absent, the whole mesh.'),
    },
    ['direction', 'distance'],
  ),
  history: false,
  run: async ({ direction, distance, region }) => {
    requireScan()
    const vertices = region !== undefined ? await regionVertices(region) : null
    return editAnswer(
      await step(`${direction}${vertices ? ' a region' : ''} by ${distance} mm`, direction === 'expand' ? 'Expanding' : 'Shrinking', async () => {
        m().setOffsetScope(vertices ? 'marked' : 'all')
        inHand('offset')
        m().setOffsetDirection(direction)
        m().setOffsetDistance(distance)
        return session().offsetScan(vertices, { inStep: true })
      }, true),
    )
  },
}

const boolean: Command<{ op: BooleanOp; solids: string[] }> = {
  name: 'boolean',
  title: 'Boolean with solids',
  description:
    'Make the mesh and solids one: subtract them from it, add them to it, or intersect (keep what both hold). The solids are those on offer (mesh.parts lists them by key and name): the cylinders, cones and spheres measured in 3D Measure as drawn there — at their assumed Ø and as far as they were extended — and the bodies modelled in the Reverse engineer workspace. Several go as one, their union. The mesh must be closed (mesh.inspect; mesh.fill_holes first). For a bore the scanner could not see to the bottom of: fit a cylinder to its wall in 3D Measure, extend it past the bottom and out through the surface, and subtract it. Edits the copy. One undo step. Returns the edit (the volume change) and the mesh after it.',
  input: obj(
    {
      op: enumOf(['subtract', 'add', 'intersect'] as BooleanOp[], 'subtract, add or intersect.'),
      solids: arr(str(undefined, { minLength: 1 }), 'The solids, by key or name.', { minItems: 1 }),
    },
    ['op', 'solids'],
  ),
  history: false,
  run: async ({ op, solids }) => {
    requireScan()
    const keys = [...new Set(solids.map((s) => solidNamed(s).key))]
    const closed = await client().closedness()
    if (closed.open > 0 || closed.bad > 0) {
      throw new CommandError(
        'invalid_state',
        `The mesh is not closed — ${closed.open} open edges, ${closed.bad} shared by more than two triangles. A boolean needs it closed: close it with mesh.fill_holes first.`,
      )
    }
    const names = keys.map((k) => booleanSolids().find((s) => s.key === k)!.name).join(', ')
    return editAnswer(
      await step(`${op} ${names}`, 'The boolean', async () => {
        inHand('boolean')
        m().setBoolOp(op)
        m().setBoolSolids(keys)
        return session().booleanScan({ inStep: true })
      }, true),
    )
  },
}

const shell: Command<{ thickness?: number; side?: ThickenSide; mode?: 'hollow' | 'thicken' }> = {
  name: 'shell',
  title: 'Hollow or thicken',
  description:
    'A closed part is hollowed: its outside stays as scanned and an inner wall thickness in from it seals a cavity (where the part is thinner than twice the wall it stays solid). An open surface — one side of a part, a sheet — is thickened into a solid: a second skin thickness from it, side in (the scanned surface stays the outside), out or both, and a wall round every rim. A part closed but for holes smaller than the Fill holes size is refused: fill them (mesh.fill_holes) to hollow it, or pass mode: "thicken" to thicken it as it is. thickness defaults to the panel’s, a 125th of the part’s diagonal to start. Edits the copy. One undo step. Returns the edit and the mesh after it.',
  input: obj({
    thickness: sizeIn('The wall a hollow leaves, or the thickness a surface is given, mm.'),
    side: enumOf(['in', 'out', 'both'] as ThickenSide[], 'For a surface: which way the wall grows from it — in to start.'),
    mode: enumOf(['hollow', 'thicken'], 'What to do; absent, what the mesh calls for.'),
  }),
  history: false,
  run: async ({ thickness, side, mode }) => {
    requireScan()
    const t = client()
    const closed = await t.closedness()
    let calls: 'hollow' | 'thicken' | 'holes' = 'hollow'
    let holes = 0
    if (closed.open > 0) {
      const { survey } = await t.surveyHoles(m().holeSize)
      holes = survey.holes
      calls = shellModeOf({ open: closed.open, rims: survey.rims, holes: survey.holes })
    }
    if (mode === 'hollow' && calls !== 'hollow') {
      throw new CommandError('invalid_state', `The mesh is open — ${closed.open} open edges — and only a closed part can be hollowed${calls === 'holes' ? `: fill its ${holes} hole${holes === 1 ? '' : 's'} with mesh.fill_holes first` : ''}.`)
    }
    if (mode === 'thicken' && calls === 'hollow') throw new CommandError('invalid_state', 'The mesh is closed — hollow it; only an open surface is thickened.')
    if (!mode && calls === 'holes') {
      throw new CommandError(
        'invalid_state',
        `The part is closed but for ${holes} hole${holes === 1 ? '' : 's'} smaller than ${m().holeSize} mm — fill ${holes === 1 ? 'it' : 'them'} with mesh.fill_holes to hollow it, or pass mode: "thicken" to thicken it as it is, with a wall round every hole.`,
      )
    }
    const doing = mode ?? (calls === 'hollow' ? 'hollow' : 'thicken')
    return editAnswer(
      await step(doing, doing === 'hollow' ? 'Hollowing' : 'Thickening', async () => {
        inHand('shell')
        if (thickness !== undefined) m().setShellThickness(thickness)
        if (side !== undefined) m().setShellSide(side)
        return session().shellScan(doing, { inStep: true })
      }, true),
    )
  },
}

const smartScale: Command<{ factor?: number; axis?: 'x' | 'y' | 'z'; length?: number; minWall?: number; minTopBottom?: number; grow?: GrowSide }> = {
  name: 'smart_scale',
  title: 'Scale, walls kept printable',
  description:
    'Scales the part the same in every direction — by factor (0.25 for a 1:10 model printed at 1:40), or so that its size along axis comes out length mm, the other two in proportion — about the middle of the bottom of its box, then thickens every wall the scale took under a limit back to the limit: minWall (mm) across a wall that stands, minTopBottom (mm) across one that lies, between the two across a slope; 0.8 and 0.6 to start. A wall already under its limit before the scale keeps the thickness it had rather than being brought to the limit; one the scale left thick enough is left as it is. Walls are measured across each triangle. grow: hidden (to start) thickens each wall on its more hidden face — the inside of a hollow body — so the outside keeps its look, half each where both faces are as much in view; both always grows half each way. A wall grows into no more than about half the gap in front of it, so walls do not run together. Scaled up (factor ≥ 1) only scales. Walls to thicken need the mesh closed (mesh.fill_holes or mesh.wrap first). Edits the copy. One undo step. Returns the edit — thickened (triangles whose wall grew) and short (those a narrow gap kept under the limit) — and the mesh after it.',
  input: obj({
    factor: sizeIn('The scale, a factor: 0.25 makes the part a quarter the size. Or give axis and length.'),
    axis: enumOf(['x', 'y', 'z'], 'With length, in place of factor: the axis the size is given along.'),
    length: sizeIn('With axis: the part’s size along it after the scale, mm.'),
    minWall: num('The thinnest a standing wall ends, mm; 0 thickens none.', { minimum: 0 }),
    minTopBottom: num('The thinnest a top or a bottom ends, mm; 0 thickens none.', { minimum: 0 }),
    grow: enumOf(['hidden', 'both'] as GrowSide[], 'Which face of a wall grows — the more hidden one (to start), or both, half each.'),
  }),
  history: false,
  run: async ({ factor, axis, length, minWall, minTopBottom, grow }) => {
    requireScan()
    if (factor !== undefined && (axis !== undefined || length !== undefined)) invalid('Give factor, or axis and length — not both.')
    if ((axis === undefined) !== (length === undefined)) invalid('Give axis and length together — the size along the axis after the scale.')
    let f = factor
    if (axis !== undefined && length !== undefined) {
      const { bounds } = await client().describe()
      const k = axis === 'x' ? 0 : axis === 'y' ? 1 : 2
      const now = bounds.max[k] - bounds.min[k]
      if (!(now > 0)) invalid(`The part has no size along ${axis.toUpperCase()} to scale.`)
      f = length / now
    }
    if (f !== undefined && (f < SCALE_LEAST || f > SCALE_MOST)) invalid(`The scale must be between ${SCALE_LEAST} and ${SCALE_MOST}.`)
    return editAnswer(
      await step(`smart scale${f !== undefined ? ` ${factorText(f)}` : ''}`, 'Smart scale', async () => {
        inHand('scale')
        if (f !== undefined) m().setScaleFactor(f)
        if (minWall !== undefined) m().setScaleMinWall(minWall)
        if (minTopBottom !== undefined) m().setScaleMinTopBottom(minTopBottom)
        if (grow !== undefined) m().setScaleGrow(grow)
        return session().smartScaleScan({ inStep: true })
      }, true),
    )
  },
}

const wrapCommand: Command<{ gap: number; grow?: number; edges?: WrapEdges; tolerance?: number; preview?: boolean }> = {
  name: 'wrap',
  title: 'Wrap the mesh',
  description:
    'One closed skin round the mesh the workspace works on — the edited copy, or the scan — for a mesh that is a mess inside: an assembly exported as one file, channels and bosses inside a casting, overlapping or flipped shells, a scan with cracks. Any triangles do: only the distance to them is used. A ball of diameter gap is rolled round the mesh from outside; the wrap lies on the part where the ball touched it (its vertices moved onto the part’s triangles) and bridges every opening narrower than gap — a groove narrower than it is closed over too, so keep it small. Everything inside is dropped, internal shells and cavities made solid. grow (0 to start, at most gap) stands the wrap off the part all round: an open sheet wraps to nothing at 0, and to a slab 2 × grow thick. edges: sharp (to start) rebuilds the part’s sharp edges and corners where the wrap lies on the part (sharpEdges and sharpCorners say how many points it put back; a grown wrap’s edges are rounds), smooth leaves them rounded by the grid, a sixth of the gap. tolerance: how far the wrap’s reduction may stray, mm — a sixteenth of the grid’s cell to start. Made beside the mesh, not an edit — a preview: mesh.apply_wrap makes it the edited copy, or preview: false applies it at once, one undo step. Returns the wrap: shells, triangles (and fromTriangles), dropped (input triangles inside it), bridgedArea (mm², where it bridges rather than lies on the part), volumeBefore (null when the mesh is open) and volume (mm³), cell (the grid, mm; coarsened when the part’s size made it coarser than a sixth of the gap, and fullGap the smallest gap it closes as exactly then), and stages (ms each).',
  input: obj(
    {
      gap: sizeIn('Openings narrower than this are bridged, mm.'),
      grow: num('How far the wrap stands off the part, mm: 0 to start, at most gap.', { minimum: 0 }),
      edges: enumOf(['sharp', 'smooth'] as WrapEdges[], 'sharp (to start) or smooth.'),
      tolerance: sizeIn('How far the wrap’s reduction may stray from it, mm.'),
      preview: bool('false applies the wrap at once as the edited copy; true (to start) leaves it a preview for mesh.apply_wrap.'),
    },
    ['gap'],
  ),
  history: false,
  run: async ({ gap, grow, edges, tolerance, preview }) => {
    requireScan()
    await step('wrap the mesh', 'The wrap', async () => {
      inHand('wrap')
      m().setWrapView('wrap')
      m().setWrapGap(gap)
      if (grow !== undefined) m().setWrapGrow(grow)
      if (edges !== undefined) m().setWrapEdges(edges)
      const report = await session().wrap('mm', tolerance)
      if (!report) useStore.setState({ errorText: m().wrapMessage ?? useStore.getState().errorText })
      return report
    }, false)
    if (preview === false) {
      const applied = await editAnswer(await step('apply the wrap', 'Applying the wrap', () => session().applyWrap({ inStep: true }), true))
      return { wrap: wrapOut(), ...applied }
    }
    return { wrap: wrapOut(), status: english(useStore.getState().statusText) }
  },
}

const applyWrap: Command = {
  name: 'apply_wrap',
  title: 'Apply the wrap',
  description:
    'Make the wrap on hand the edited copy, the panel’s Apply: the tools work on it from here, and mesh.use_edited takes it into every workspace. None of the mesh’s vertices is kept, so the copy’s deviation reads nothing of the scan and a marking made before it goes. One undo step, which puts the mesh it was made of back. Returns the edit and the mesh.',
  input: noInput,
  history: false,
  run: async () => {
    requireScan()
    if (!m().wrapMade) throw new CommandError('invalid_state', 'There is no wrap — mesh.wrap makes one.')
    inHand('wrap')
    return editAnswer(await step('apply the wrap', 'Applying the wrap', () => session().applyWrap({ inStep: true }), true))
  },
}

// ---- beside the scan ------------------------------------------------------------------------

const reduce: Command<{ tolerance?: number; maxTriangles?: number }> = {
  name: 'reduce',
  title: 'Reduce the mesh',
  description:
    'Reduce the mesh the workspace works on to a light one for CAD, held within tolerance of it — 99.9 % of each side within it, measured both ways, not trusted — and never more than maxTriangles (when the tolerance needs more, it is reduced to the limit and says how far it then strays). Made where the part stands: align it first if it should land in CAD on its datums, and take islands off first. Defaults are the panel’s: a tolerance sized to the part (0.05 mm a hand’s width across), 50,000 triangles. The reduced mesh is made beside the scan, not an edit of it — a preview: reduce again with other figures and it starts over from the mesh as it stands. mesh.export { part: "reduced" } writes it; mesh.apply_reduced makes it the edited copy. Returns its figures.',
  input: obj({
    tolerance: sizeIn('How far the reduced mesh may stray from the scan, either side, mm.'),
    maxTriangles: int('Never more triangles than this — what the CAD system takes.', { minimum: 4 }),
  }),
  history: false,
  run: async ({ tolerance, maxTriangles }) => {
    await step('reduce the mesh', 'The reduction', async () => {
      inHand('reduce')
      m().setView('reduced')
      if (tolerance !== undefined) m().setTolerance(tolerance)
      if (maxTriangles !== undefined) m().setMaxTriangles(maxTriangles)
      const report = await session().reduce()
      if (!report) useStore.setState({ errorText: m().message ?? useStore.getState().errorText })
      return report
    }, false)
    return { reduced: reductionOut(), status: english(useStore.getState().statusText) }
  },
}

const applyReduced: Command = {
  name: 'apply_reduced',
  title: 'Apply the reduced mesh',
  description:
    'Make the reduced mesh on hand the edited copy, the panel’s Apply: the tools work on it from here, mesh.use_edited takes it into every workspace, and mesh.inspect { deviation: true } measures it against the scan in use, at its own vertices only — the triangles between them can stray further, as the figures of mesh.reduce say. Fitted elements have only the vertices the reduction left to go on once it is in use. One undo step, which puts the mesh it was made of back; reduce again from there if it came out too coarse. Returns the edit and the mesh.',
  input: noInput,
  history: false,
  run: async () => {
    requireScan()
    if (!m().report) throw new CommandError('invalid_state', 'There is no reduced mesh — mesh.reduce makes one.')
    inHand('reduce')
    return editAnswer(await step('apply the reduction', 'Applying the reduction', () => session().applyReduction({ inStep: true }), true))
  },
}

const trim: Command<{ body: string; offset?: number; depth?: number; flip?: boolean; region?: RegionIn }> = {
  name: 'trim',
  title: 'Trim a body to the scan',
  description:
    'Mend a broken part: cut a body — the missing piece modelled in the Reverse engineer workspace to the part’s nominal shape and a few millimetres too long at the break — with the scanned fracture, to print and glue in. The break is where the scan lies deeper in the body than depth (0.3 mm to start; the part’s own skins dip in only by the scatter and the difference in size); region names it instead (or "marked", as the person put it right on screen). offset sets the mating face back from the break (0 cuts on it, a tenth or two leaves room for glue); flip keeps the other side. The piece is made beside the scan, not an edit of it; mesh.export { part: "piece" } writes it. Returns the piece: its volume, mating face, and how far that face is from the part.',
  input: obj(
    {
      body: str('The body, by key or name (mesh.parts lists them).', { minLength: 1 }),
      offset: num('How far the mating face sits back from the break, mm.', { minimum: 0 }),
      depth: sizeIn('How much deeper in the body than its surface the scan must lie to be break, mm.'),
      flip: bool('Keep what is on the other side of the break.'),
      region: regionSchema('The break; absent, the break as found.'),
    },
    ['body'],
  ),
  history: false,
  run: async ({ body, offset: off, depth, flip, region }) => {
    requireScan()
    const solid = solidNamed(body)
    const marked = region !== undefined ? await regionVertices(region) : null
    const made = await step(`trim ${solid.name} to the break`, 'The trim', async () => {
      inHand('trim')
      m().setTrimSolid(solid.key)
      if (off !== undefined) m().setTrimOffset(off)
      if (depth !== undefined) m().setTrimDepth(depth)
      if (flip !== undefined) m().setTrimFlip(flip)
      const landed = await session().trimScan(marked)
      if (!landed) useStore.setState({ errorText: m().trimMessage ?? useStore.getState().errorText })
      return landed
    }, false)
    return { piece: pieceOut(), status: english(made.status) }
  },
}

// ---- the copy -----------------------------------------------------------------------------

const requireCopy = () => {
  if (!editedCopy.current) throw new CommandError('invalid_state', 'There is no edited copy — the first edit makes one.')
}

const useEdited: Command = {
  name: 'use_edited',
  title: 'Use the edited mesh for analysis',
  description:
    'Take the edited copy into use: it becomes the scan every workspace measures, loaded in place of it under everything measured on it — the elements fitted again on it, the sections cut again, the maps and a reduction measured again. The edits move to the scan’s list; the next edit makes a new copy. One undo step, which goes back to the scan before. Returns the scan in use.',
  input: noInput,
  history: false,
  run: async () => {
    requireScan()
    requireCopy()
    await step('use the edited mesh for analysis', 'Taking the copy into use', async () => ((await session().adoptEditedCopy({ inStep: true })) ? true : null), true)
    const s = useStore.getState()
    return { scan: { name: s.fileName, triangles: s.triangleCount, edits: m().edits.map(editOut) }, status: english(s.statusText) }
  },
}

const discardEdited: Command = {
  name: 'discard_edited',
  title: 'Discard the edits',
  description:
    'Throw the edited copy and the edits waiting on it away: the tools work on the scan in use again. One undo step, which brings them back. Returns the mesh the workspace works on.',
  input: noInput,
  history: false,
  run: async () => {
    requireScan()
    requireCopy()
    await step('discard the edits', 'Discarding the edits', async () => ((await session().discardEditedCopy({ inStep: true })) ? true : null), true)
    return { mesh: await meshOut(), status: english(useStore.getState().statusText) }
  },
}

const exportPart: Command<{ part: 'edited' | 'reduced' | 'piece'; format?: MeshFormat }> = {
  name: 'export',
  title: 'Export a part as a mesh',
  description:
    'A part of the workspace as a binary STL in millimetres — or, format 3mf, a 3MF, which says its units — in the pose the part is shown in — an alignment, and a best fit onto the reference, included: edited (the edited copy as it stands), reduced (the reduced mesh on screen) or piece (the piece Trim to scan made). The reduced mesh and the piece need the viewport. Returns the file’s bytes and the name the panel would save it under.',
  input: obj({ part: enumOf(['edited', 'reduced', 'piece'], 'Which part.'), format: enumOf([...MESH_FORMATS], 'stl (the default) or 3mf.') }, ['part']),
  readOnly: true,
  returnsFile: true,
  run: async ({ part, format = 'stl' }) => {
    requireScan()
    let built: BuiltFile | null
    try {
      built =
        part === 'edited'
          ? buildEditedMesh(format)
          : part === 'reduced'
            ? buildReducedMesh(requireScene('The reduced mesh’s export'), format)
            : buildTrimmedMesh(requireScene('The piece’s export'), format)
    } catch (e) {
      if (e instanceof CommandError) throw e
      throw new CommandError('failed', errorMessage(e))
    }
    if (!built) {
      throw new CommandError(
        'invalid_state',
        part === 'edited' ? 'There is no edited copy — the first edit makes one.' : part === 'reduced' ? 'There is no reduced mesh — mesh.reduce makes one.' : 'There is no piece — mesh.trim makes one.',
      )
    }
    return { file: { name: built.name, mimeType: built.mimeType, bytes: built.bytes }, status: english(built.status) }
  },
}

const meshCloudCommand: Command<{ cell?: number }> = {
  name: 'mesh_cloud',
  title: 'Mesh this cloud',
  description:
    'Make a point-cloud scan a mesh, in place: the surface its points and their normals lie on, marched on a grid of cell mm and trimmed to the points — an open scan stays open, a hole stays a hole. The mesh becomes the scan every workspace measures; the elements are fitted again on it, and the marks and selections made on the cloud go. For what needs a surface — reverse.volume_compare, reverse.network.*, a shadow section, the Mesh Tools edits. cell defaults to two of the cloud’s spacings, widened as far as the grid needs to fit the worker (the cell used comes back); a cell given that would not fit is refused, naming one that does. Refused on a mesh. One undo step, which brings the cloud back. Returns triangles, vertices, cell (mm), trimmed (triangles cut away from the points), pieces and the status.',
  input: obj({ cell: num('The grid’s cell, mm. Default two of the cloud’s point spacings.', { exclusiveMinimum: 0 }) }),
  history: false,
  run: async ({ cell }) => {
    requireScan()
    if (!useStore.getState().scanIsCloud) throw new CommandError('invalid_state', 'The scan is a mesh already.')
    const report = await step('mesh this cloud', 'Meshing the cloud', () => session().meshThisCloud(cell !== undefined ? { cell } : {}, { inStep: true }), true)
    return { triangles: report.triangles, vertices: report.vertices, cell: report.cell, trimmed: report.trimmed, pieces: report.pieces, status: english(useStore.getState().statusText) }
  },
}

/** The workspace's commands, in the order a cleanup goes: what is there,
 *  islands and marked surface off, the normals the right way, the cut, a
 *  mirror, a stretch, units of a repeating part, the holes, smoothing, densifying, a shrink
 *  or an expansion, a boolean, the shell, a smart scale, a wrap, and the reduction last. */
export const meshCommands = [
  meshCloudCommand,
  parts,
  show,
  inspect,
  cutPreview,
  mark,
  removeIslands,
  deleteMarked,
  flipNormals,
  cut,
  mirror,
  stretch,
  findPatterns,
  magicExtend,
  fillHoles,
  findBores,
  resizeBore,
  smooth,
  densify,
  offset,
  boolean,
  shell,
  smartScale,
  wrapCommand,
  applyWrap,
  reduce,
  applyReduced,
  trim,
  useEdited,
  discardEdited,
  exportPart,
] as Command<never>[]

/** What the workspace is busy with that a command must not run over. */
export function meshBusy(): Message | null {
  const s = useMeshTools.getState()
  if (s.editing) return msg('mesh.status.busy.editing')
  if (s.status === 'running') return msg('mesh.status.busy.reducing')
  if (s.trimStatus === 'running') return msg('mesh.status.busy.trimming')
  if (s.wrapStatus === 'running') return msg('mesh.status.busy.wrapping')
  return null
}

/** Before a change that throws the session's work away: a wrap being worked
 *  out is stopped — the other work runs to its end. */
export async function stopMeshWork(): Promise<void> {
  meshToolsSession()?.cancelWrap()
}

