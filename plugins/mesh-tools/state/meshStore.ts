// SPDX-License-Identifier: AGPL-3.0-only
// Everything the Mesh Tools workspace knows. Its tools come in two kinds.
// Some edit the scan itself — Remove islands, Delete marked, Flip normals,
// Cut, Mirror, Stretch, Magic extend, Fill holes, Smooth, Shrink / expand, Boolean, Shell — and every
// workspace measures the scan as they leave it; each edit
// is one step of the undo history, and the list of them says what has been
// done to the file that was opened. Others make something beside the scan and
// leave it alone — Reduce mesh, the scan as a light mesh for CAD, measured
// against the scan, until Apply makes it an edit like the rest; Wrap, one
// closed skin round the part with everything inside dropped, a preview until
// it is applied the same way; Trim to scan, a body cut to fit the scan's
// break.
//
// The reduction's settings split the way the thickness workspace's do: what
// shapes the reduction, which only takes effect when the scan is reduced
// again, and how the result is looked at, which takes effect at once.

import { create } from 'zustand'
import { defaultTolerance, type ReduceReport, type ReduceSettings } from '../core/reduce'
import { defaultMinPiece } from '../core/pieces'
import { defaultHoleSize, type FillMode, type HoleSurvey } from '../core/fillHoles'
import { defaultSmoothLimit, defaultSmoothSize } from '../core/smooth'
import { densifyEdgeFor } from '../../../src/core/geometry/scanQa'
import type { CopyDeviationStats } from '../core/edit'
import type { BooleanOp } from '../core/boolean'
import { defaultWallThickness } from '../core/hollow'
import type { ThickenSide } from '../core/offset'
import type { GrowSide } from '../core/smartScale'
import { DEFAULT_BREAK_DEPTH, type BreakReport } from '../core/breakSurface'
import type { TrimReport } from '../core/trimToScan'
import type { MirrorMode } from '../core/mirror'
import type { StretchReport } from '../core/stretch'
import type { PatternReport, PatternSurvey } from '../core/pattern'
import type { Vec3 } from '../../../src/core/types'
import { defaultWrapGap, type WrapEdges, type WrapReport } from '../core/wrap'

export type { CopyDeviationStats, MirrorMode }
import type { SectionRef } from '../../../src/core/section/frame'
import type { PieceCount } from '../core/protocol'
import { fmtLen, fmtVol, type DisplayUnits } from '../../../src/core/units'
import { typedLen } from '../ui/meshFormat'
import type { Words } from '../../../src/i18n'
import { msg } from '../words'
import { pickBore, type Bore, type BoreKind, type BoreMode, type BorePick } from '../core/bores'

/** The tool in hand. */
export type MeshTool = 'reduce' | 'islands' | 'delete' | 'flip' | 'cut' | 'mirror' | 'stretch' | 'pattern' | 'holes' | 'smooth' | 'densify' | 'offset' | 'boolean' | 'trim' | 'shell' | 'scale' | 'wrap' | 'bore'

/** What the viewport shows of a reduction: the reduced mesh with its
 *  triangles drawn, the scan painted with how far the reduced mesh strays
 *  from it, or the scan as it is. */
export type MeshView = 'reduced' | 'deviation' | 'scan'

export type MeshStatus = 'idle' | 'running' | 'ready'

/** Which side of a cut stays: the one its direction points to — above the
 *  XY plane, outside a face — or the other. */
export type CutKeep = 'plus' | 'minus'

/** A change made to the scan, as the list of them tells it. The kinds are
 *  the names a saved project knows them by: `pieces` is Remove islands,
 *  `delete` Delete marked, `flip` Flip normals, `cut`, `mirror`, `stretch`, `pattern` Magic
 *  extend, `fill` Fill holes,
 *  `smooth`, `offset` Shrink / expand, `boolean`, `shell`, `scale` Smart
 *  scale, `reduce` a reduction applied, `wrap` a wrap applied. */
export type ScanEdit =
  | {
      kind: 'pieces'
      /** The size the islands were smaller than, mm. */
      minSize: number
      /** How many islands went, and how many triangles with them. */
      pieces: number
      triangles: number
    }
  | { kind: 'delete'; triangles: number }
  | {
      kind: 'flip'
      /** The triangles turned over. */
      triangles: number
      /** The points of the region marked to flip — absent for the whole
       *  mesh. */
      region?: number
    }
  | {
      kind: 'cut'
      /** Where, as the list says it: "XY plane, Z 1.5 mm". */
      plane: string
      /** Triangles taken off whole and cut across; faces closed; stretches
       *  of rim left open. */
      removed: number
      capped: number
      open: number
    }
  | {
      kind: 'mirror'
      /** The whole part reflected, or one side reflected onto the other. */
      mode: MirrorMode
      /** Where, as the list says it: "XY plane, Z 1.5 mm". */
      plane: string
      /** The triangles the mirror image brought — for whole, every one. */
      triangles: number
    }
  | {
      kind: 'stretch'
      /** What it was stretched along, as the panel names it: "X", or an
       *  element's name. */
      axis: string
      /** Where it was cut, mm along that direction, and the length put in
       *  there — or, negative, taken out. */
      at: number
      amount: number
      /** One piece of the part stretched alone. */
      piece?: boolean
    }
  | {
      kind: 'pattern'
      /** What the units were put in along, as the panel names it: "X", or
       *  one of the part's own axes. */
      axis: string
      /** The pitch, and the units put in — negative, taken out — at the
       *  cut, mm along the direction. */
      pitch: number
      count: number
      at: number
    }
  | { kind: 'fill'; maxSize: number; mode: FillMode; holes: number; triangles: number }
  | {
      kind: 'smooth'
      /** Bumps smaller than this across smoothed out, mm, and no point moved
       *  further than the limit; the furthest any went. */
      size: number
      limit: number
      maxMove: number
      /** The points of the region marked to smooth — absent for the whole
       *  mesh. */
      region?: number
    }
  /** The triangles cut until no edge was longer than maxEdge, mm; the
   *  vertices it added and the triangles there are now. */
  | { kind: 'densify'; maxEdge: number; added: number; triangles: number }
  /** A bore made another size: a hole or a boss, its diameter before and
   *  after, mm. */
  | { kind: 'bore'; bore: BoreKind; from: number; to: number; mode?: BoreMode }
  | {
      kind: 'boolean'
      op: BooleanOp
      /** The solid, by the name it had then. */
      solid: string
      /** The scan's triangles taken or cut across, and the triangles the
       *  solid's surface brought; how much the enclosed volume changed, mm³. */
      removed: number
      added: number
      volume: number
    }
  | {
      kind: 'offset'
      /** How far the surface moved along its normal, mm — out when
       *  positive — and the furthest any point went, at an edge or a
       *  corner. */
      distance: number
      maxMove: number
      /** The points of the region marked to move — absent for the whole
       *  mesh. */
      region?: number
    }
  | {
      kind: 'shell'
      /** A closed part hollowed, or an open surface thickened into a solid —
       *  and which way, for that. */
      mode: 'hollow' | 'thicken'
      thickness: number
      side?: ThickenSide
      /** The triangles the inner wall, or the second skin and its rim wall,
       *  brought; for a hollow, the cavities and the material they took
       *  out, mm³. */
      triangles: number
      cavities?: number
      volume?: number
    }
  | {
      kind: 'scale'
      /** The scale, a factor, and the thinnest a standing wall and a top or
       *  bottom were to end, mm; which faces of a wall grew. */
      factor: number
      minWall: number
      minTopBottom: number
      grow: GrowSide
      /** Triangles whose wall was thickened, and those a narrow gap kept
       *  short of the limit. */
      thickened: number
      short: number
    }
  | {
      kind: 'reduce'
      /** The tolerance asked for, and whether it held; how far 99.9 % of the
       *  mesh then lay from the result either way, mm. */
      tolerance: number
      held: boolean
      p999: number
      /** The triangles collapsed away. */
      triangles: number
    }
  | {
      kind: 'wrap'
      /** Openings narrower than this bridged, and how far the wrap stands off
       *  the part, mm; its edges. */
      gap: number
      grow: number
      edges: WrapEdges
      /** Its skins and triangles, the triangles of the mesh before it that
       *  lay inside it, and the area bridging openings, mm². */
      shells: number
      triangles: number
      dropped: number
      bridged: number
    }

/** Every tool's settings: what a command sets and puts back when it
 *  fails, and what an undo step keeps — a setting added to the store goes
 *  here, or the two part ways. */
export const MESH_SETTINGS = [
  'tolerance', 'toleranceAuto', 'maxTriangles', 'pieceSize', 'pieceSizeAuto', 'cutRef', 'cutOffset', 'cutOffsetAuto', 'cutKeep',
  'cutCap', 'mirrorRef', 'mirrorOffset', 'mirrorOffsetAuto', 'mirrorKeep', 'mirrorMode', 'stretchRef', 'stretchAt', 'stretchAtAuto',
  'stretchAmount', 'stretchScope', 'stretchPiece', 'patternAlong', 'patternAt', 'patternAtAuto', 'patternCount', 'holeSize', 'holeSizeAuto', 'fillMode', 'smoothScope', 'smoothSize', 'smoothSizeAuto', 'smoothLimit', 'smoothLimitAuto',
  'smoothEdges', 'densifyEdge', 'densifyEdgeAuto', 'offsetScope', 'offsetDirection', 'offsetDistance', 'boolOp', 'boolSolids', 'trimSolid', 'trimOffset', 'trimDepth',
  'trimFlip', 'shellThickness', 'shellThicknessAuto', 'shellSide', 'scaleFactor', 'scaleMinWall', 'scaleMinTopBottom', 'scaleGrow',
  'wrapGap', 'wrapGapAuto', 'wrapGrow', 'wrapEdges', 'boreMode',
] as const

/** The smallest and largest scale Smart scale takes: past these it is a
 *  typing slip. */
export const SCALE_LEAST = 1e-3
export const SCALE_MOST = 1e3

/** The triangle limit a reduction starts with: a mesh CAD takes in without
 *  a fuss, and fine enough to model a hand-sized part over. */
export const DEFAULT_TRIANGLE_LIMIT = 50_000

/** Surface marked for Delete marked: the orange the islands a removal would
 *  take are marked in — on this workspace, orange is what goes. */
export const DELETE_MARK_COLOR = '#ff5a1f'

/** Surface marked for Flip normals to turn over: an amber, none of the
 *  other markings' colours nor the mauve the far side of a triangle is
 *  tinted when the view bar's Backfaces is on — which is what a region
 *  facing the wrong way looks like, and what is marked. */
export const FLIP_MARK_COLOR = '#e8a317'

/** Surface marked for Smooth to smooth alone: a blue, nothing like the
 *  orange of what goes. */
export const SMOOTH_MARK_COLOR = '#3b8cff'

/** What Smooth smooths: the whole mesh, or a region marked on it. */
export type SmoothScope = 'all' | 'marked'

/** Surface marked for Shrink / expand to move alone: a violet, neither the
 *  orange of what goes nor the blue of what is smoothed. */
export const OFFSET_MARK_COLOR = '#9b5cf0'

/** What Stretch stretches: the whole part past the cut, or the one piece of
 *  it picked. */
export type StretchScope = 'all' | 'piece'

/** Where Magic extend's search of the part stands: not asked, under way,
 *  done, or failed — `patternError` says why. */
export type PatternStatus = 'idle' | 'running' | 'ready' | 'failed'

/** Which way Shrink / expand moves the surface: out, the part growing, or
 *  in. */
export type OffsetDirection = 'expand' | 'shrink'

/** The break Trim to scan found, marked on the part: a teal, none of the
 *  other markings' colours — it is not surface to go, to smooth or to move,
 *  but where the piece is to meet the part. The piece's mating face wears
 *  it too. */
export const TRIM_MARK_COLOR = '#12a594'

/** What the viewport shows while Trim to scan is in hand: the piece made,
 *  over the scan ghosted — as it is, or its mating face coloured by its gap
 *  to the part — or the scan with the break marked on it and the bodies on
 *  offer drawn over it. */
export type TrimView = 'piece' | 'gap' | 'break'

/** The piece on hand, as it was made: what came of it, the body — by key,
 *  and by the name it had then — and the settings it was made with. The
 *  piece itself lives in the scene. */
export interface TrimMade {
  report: TrimReport
  solid: string
  name: string
  depth: number
  flip: boolean
  /** Either end of the gap's colour scale, mm: the 99th percentile of how
   *  far it strays from the offset, on the 1-2-5 steps. */
  gapRange: number
}

/** What Shell has to work on: how far the mesh is from closed and, when it
 *  is open, its rims and the holes among them — those smaller than Fill
 *  holes' size, `holeSize`. */
export interface ShellSurvey {
  open: number
  bad: number
  rims: number
  holes: number
  holeSize: number
}

/** What Shell will do with the mesh: hollow it, closed; thicken it, an open
 *  surface; or ask for its holes to be filled first — closed but for holes
 *  no larger than Fill holes would fill. */
export type ShellMode = 'hollow' | 'thicken' | 'holes'

export function shellModeOf(s: Pick<ShellSurvey, 'open' | 'rims' | 'holes'>): ShellMode {
  if (s.open === 0) return 'hollow'
  return s.rims > 0 && s.holes === s.rims ? 'holes' : 'thicken'
}

/** What the viewport shows while Wrap is in hand: the wrap, its bridges
 *  tinted; the wrap see-through over the part, to see what of it is inside
 *  and dropped; or the part as it is. */
export type WrapView = 'wrap' | 'inside' | 'scan'

/** The wrap on hand, as it was made: the worker's report, and the volume of
 *  the mesh it was made of where that is closed. The wrap itself lives in
 *  the scene and the session. */
export interface WrapMade {
  report: WrapReport
  volumeBefore: number | null
}

/** What a cut would do, before it is made: whether the plane has scan on
 *  both sides of it, the faces it would close flat, the holes in the scan at
 *  the plane it would bridge, and the stretches of it left open. */
export interface CutOutcome {
  cuts: boolean
  capped: number
  bridged: number
  open: number
}

interface MeshState {
  /** The tool in hand — null with every tool put away (Escape, or a
   *  boolean done), the panel showing the keys alone. */
  tool: MeshTool | null

  // ---- Reduce mesh --------------------------------------------------------
  status: MeshStatus
  message: Words | null
  /** The result on hand, measured — null until the scan is reduced. The
   *  mesh itself and the deviation field are too large for a store, and
   *  live with the scene and in App. */
  report: ReduceReport | null
  /** Bumped whenever a fresh result lands, so the view repaints. */
  resultVersion: number
  tolerance: number
  toleranceAuto: boolean
  maxTriangles: number
  view: MeshView

  // ---- Remove islands -------------------------------------------------------
  /** Pieces smaller than this across are islands, mm. */
  pieceSize: number
  pieceSizeAuto: boolean
  /** The scan's pieces counted at `survey.minSize` — null while being
   *  counted, or with no scan. */
  survey: (PieceCount & { minSize: number }) | null
  /** Bumped when a survey lands, so the viewport marks its islands. */
  surveyVersion: number
  /** Why the survey of the tool in hand — its islands, holes or what Shell
   *  will do — failed, or null. Kept apart from a survey of null, which is
   *  one still being made, so a panel does not wait on it for ever. */
  surveyFailed: Words | null
  /** Bumped by Retry, to make the failed survey again. */
  surveyAttempt: number
  /** The islands marked on the part — or the surface marked by hand, for
   *  Delete marked — have been asked to go, and wait on a yes. Nothing is
   *  deleted before it; any change to what is marked — another size,
   *  another scan, another tool — takes the question back. */
  confirming: boolean
  /** An edit in flight. */
  editing: boolean
  /** What the edit in flight is doing — "Smoothing…" — for the card in the
   *  middle of the viewport; null when it does not say. */
  editingText: Words | null

  // ---- Cut ------------------------------------------------------------------
  /** What the plane is taken across — a coordinate axis, or an element with
   *  a direction — and how far along it, mm. While `cutOffsetAuto`, the
   *  plane goes through the part's middle and the offset is worked out from
   *  it (see cutPlaneOf). */
  cutRef: SectionRef
  cutOffset: number
  cutOffsetAuto: boolean
  cutKeep: CutKeep
  /** What the cut at the panel's plane would do, worked out while Cut is in
   *  hand and shown on the part — null while being worked out. */
  cutPreview: CutOutcome | null
  /** Close the part flat where the plane crosses it. */
  cutCap: boolean

  // ---- Mirror ----------------------------------------------------------------
  /** The plane mirrored across, taken as Cut's is: across a coordinate axis
   *  or an element with a direction, through the part's middle while
   *  `mirrorOffsetAuto`. */
  mirrorRef: SectionRef
  mirrorOffset: number
  mirrorOffsetAuto: boolean
  /** The whole part reflected, or one side made the mirror image of the
   *  other — `mirrorKeep` the side kept, as Cut's keep says it. */
  mirrorMode: MirrorMode
  mirrorKeep: CutKeep

  // ---- Stretch ---------------------------------------------------------------
  /** What the part is stretched along — a coordinate axis, or an element
   *  with a direction — and where it is cut across it, mm: for an axis, the
   *  coordinate. While `stretchAtAuto`, through the middle of the part,
   *  which the preview's report says. */
  stretchRef: SectionRef
  stretchAt: number
  stretchAtAuto: boolean
  /** The length put in at the cut, mm — or, negative, taken out past it. */
  stretchAmount: number
  stretchScope: StretchScope
  /** The point last clicked on the part, in the frame of the mesh: the
   *  piece One piece stretches — null for none clicked yet. */
  stretchPiece: Vec3 | null
  /** What the stretch the panel shows would do, worked out while Stretch is
   *  in hand — null while being worked out; or why it cannot be made. */
  stretchPreview: StretchReport | null
  stretchError: Words | null
  /** An arrow on the cut is being dragged: the part is shown as it is with
   *  the cut outlined, and the stretch worked out again once it lets go. */
  stretchDragging: boolean

  // ---- Magic extend ------------------------------------------------------------
  /** The direction whose repeat is shown, by name — null for the first the
   *  survey found. */
  patternAlong: string | null
  /** Where the cut is, mm along the direction: the unit copied is from
   *  there to a pitch on. While `patternAtAuto`, where the survey put it. */
  patternAt: number
  patternAtAuto: boolean
  /** Units to put in — negative, to take out. */
  patternCount: number
  /** What the search of the mesh in hand found — null until it is done. */
  patternSurvey: PatternSurvey | null
  patternStatus: PatternStatus
  /** What the edit the panel shows would do, worked out while there is a
   *  count — null at rest or while being worked out; or why it cannot be
   *  made, or the search failed. */
  patternPreview: PatternReport | null
  patternError: Words | null
  /** A preview being worked out: the last one stands meanwhile. */
  patternPending: boolean
  /** An arrow on the cut is being dragged: the cut is outlined on the part
   *  as it is, and the preview worked out again once it lets go. */
  patternDragging: boolean

  // ---- Fill holes -------------------------------------------------------------
  /** Rims smaller than this across are holes to fill, mm. */
  holeSize: number
  holeSizeAuto: boolean
  fillMode: FillMode
  /** The scan's rims sorted at `holeSurvey.maxSize` — null while being
   *  sorted, or with no scan. */
  holeSurvey: (HoleSurvey & { maxSize: number }) | null
  holeSurveyVersion: number

  // ---- Smooth -------------------------------------------------------------------
  smoothScope: SmoothScope
  /** Bumps smaller than this across are smoothed out, mm. */
  smoothSize: number
  smoothSizeAuto: boolean
  /** How far any point may move, mm. */
  smoothLimit: number
  smoothLimitAuto: boolean
  smoothEdges: boolean

  // ---- Densify -----------------------------------------------------------------------
  /** No edge longer than this, mm — to start, a hundredth of the part. */
  densifyEdge: number
  densifyEdgeAuto: boolean

  // ---- Hole size -----------------------------------------------------------------------
  /** The mesh's round holes and bosses — null while being looked for, or
   *  with no scan. */
  boreSurvey: Bore[] | null
  boreSurveyVersion: number
  /** The bore chosen, by its middle and its size: found again in each
   *  survey of the mesh, the one it was made into after a resize. */
  boreAt: BorePick | null
  /** The diameter typed for it, mm — null until one is. */
  boreDiameter: number | null
  /** Its wall moved, or material cut away or added. */
  boreMode: BoreMode

  // ---- Shrink / expand -------------------------------------------------------------
  offsetScope: SmoothScope
  offsetDirection: OffsetDirection
  /** How far the surface moves, mm — always positive; the direction says
   *  which way. */
  offsetDistance: number

  // ---- Boolean -------------------------------------------------------------------
  boolOp: BooleanOp
  /** The solids to make one with the mesh, by their keys among the solids
   *  on offer (src/app/solids) and in the order they were chosen — empty
   *  for none yet. Several go as their union. */
  boolSolids: string[]
  /** The mesh the tool works on, closed or not — null while being looked
   *  at. A boolean needs it closed. */
  boolClosed: { open: number; bad: number } | null

  // ---- Trim to scan -------------------------------------------------------------
  /** The body to cut, by its key among the solids on offer — null for none
   *  in hand. One at a time. */
  trimSolid: string | null
  /** How far the piece's mating face sits off the break, mm: 0 cuts on it,
   *  a tenth or two leaves room for glue. */
  trimOffset: number
  /** How much deeper in the body than its surface the scan must lie to be
   *  break, mm. */
  trimDepth: number
  /** Keep what is on the other side of the break. */
  trimFlip: boolean
  trimView: TrimView
  /** The break found for the body in hand, marked on the part — null while
   *  it is being found, or with no body in hand; or why there is none. */
  trimBreak: BreakReport | null
  trimBreakError: Words | null
  /** Bumped by Find again: the break found afresh, the marking with it. */
  trimFinds: number
  trimStatus: MeshStatus
  trimMessage: Words | null
  trimMade: TrimMade | null
  /** Bumped whenever a piece lands or goes. */
  trimVersion: number

  // ---- The parts list -------------------------------------------------------------
  /** What the viewport shows with no tool in hand, row by row of the panel's
   *  Parts list: the scan — or the edited copy in its place — the reduced
   *  mesh, the piece Trim to scan made, and the bodies other workspaces lend,
   *  by key. A tool in hand shows what it works on instead. Not steps of the
   *  undo history: a way of looking, like the view keys. */
  shownScan: boolean
  shownReduced: boolean
  shownPiece: boolean
  shownBodies: string[]

  // ---- Shell ------------------------------------------------------------------------
  /** The wall a hollow leaves, or the sheet's thickness, mm. */
  shellThickness: number
  shellThicknessAuto: boolean
  shellSide: ThickenSide
  /** The mesh looked at for what Shell will do — null while being looked
   *  at. */
  shellSurvey: ShellSurvey | null

  // ---- Smart scale ------------------------------------------------------------------
  /** The scale, a factor — 0.25 from 1:10 to 1:40. */
  scaleFactor: number
  /** The thinnest a standing wall, and a top or a bottom, is to end, mm. */
  scaleMinWall: number
  scaleMinTopBottom: number
  /** Which face of a wall grows: the more hidden one, the outside kept — or
   *  both, half each. */
  scaleGrow: GrowSide
  /** The size of the mesh Smart scale works on, along X, Y and Z, mm —
   *  what the sizes it offers are a scale of; null while being looked at. */
  scaleSize: Vec3 | null

  // ---- Wrap ------------------------------------------------------------------------
  /** Openings narrower than this are bridged, mm. */
  wrapGap: number
  wrapGapAuto: boolean
  /** How far the wrap stands off the part, mm. */
  wrapGrow: number
  wrapEdges: WrapEdges
  wrapStatus: MeshStatus
  /** The step the wrap is at while it runs. */
  wrapStage: Words | null
  wrapMessage: Words | null
  wrapMade: WrapMade | null
  /** Bumped whenever a wrap lands or goes. */
  wrapVersion: number
  wrapView: WrapView
  /** The open edges of the mesh the wrap is made of — null while being
   *  looked at: a hint that it needs growing. */
  wrapOpen: number | null

  /** What has been done to the scan in use since it was opened, oldest
   *  first — edits taken into use with Use for analysis. */
  edits: ScanEdit[]

  // ---- The edited copy --------------------------------------------------------
  /** The edits made on the copy of the scan Mesh Tools works on, not yet
   *  taken into use — the scan every other workspace measures has none of
   *  them. Empty with no copy. */
  pending: ScanEdit[]
  /** The copy's triangles — null while there is no copy. Set as the copy
   *  is put in place; bumped `copyVersion` says it changed. */
  copyTriangles: number | null
  copyVersion: number
  /** Colour the copy by how far it is from the scan in use. */
  copyDeviation: boolean
  /** That map's figures, once measured on the copy on show — null while it
   *  is being measured, or off. */
  copyDeviationStats: CopyDeviationStats | null
  copyDeviationVersion: number

  setTool: (tool: MeshTool | null) => void
  begin: () => void
  resolve: (report: ReduceReport) => void
  fail: (message: Words) => void
  /** The reduction on hand belonged to a scan that has just changed. */
  dropResult: () => void
  setTolerance: (v: number) => void
  setMaxTriangles: (v: number) => void
  setView: (view: MeshView) => void
  setPieceSize: (v: number) => void
  setSurvey: (survey: (PieceCount & { minSize: number }) | null) => void
  setSurveyFailed: (why: Words | null) => void
  retrySurvey: () => void
  setConfirming: (on: boolean) => void
  setEditing: (on: boolean, text?: Words) => void
  addEdit: (edit: ScanEdit) => void
  addPending: (edit: ScanEdit) => void
  /** The copy has been taken into use: its edits are the scan's now. */
  takePending: () => void
  clearPending: () => void
  /** The copy put in place, with its triangle count — or taken away. */
  setCopy: (triangles: number | null) => void
  setCopyDeviation: (on: boolean) => void
  setCopyDeviationStats: (stats: CopyDeviationStats | null) => void
  /** Another plane to cut across; its offset starts through the part's
   *  middle again. */
  setCutRef: (ref: SectionRef) => void
  setCutOffset: (v: number) => void
  setCutKeep: (keep: CutKeep) => void
  setCutCap: (on: boolean) => void
  setCutPreview: (preview: CutOutcome | null) => void
  /** Another plane to mirror across; its offset starts through the part's
   *  middle again. */
  setMirrorRef: (ref: SectionRef) => void
  setMirrorOffset: (v: number) => void
  setMirrorKeep: (keep: CutKeep) => void
  setMirrorMode: (mode: MirrorMode) => void
  /** Another direction to stretch along: the cut goes through the middle of
   *  the part again, and no piece is picked. */
  setStretchRef: (ref: SectionRef) => void
  /** Where the part is cut, mm along the direction. */
  setStretchAt: (v: number) => void
  setStretchAmount: (v: number) => void
  setStretchScope: (scope: StretchScope) => void
  /** A click on the part: the cut there, and the piece clicked. */
  setStretchPiece: (at: Vec3 | null) => void
  setStretchPreview: (report: StretchReport | null, error: Words | null) => void
  /** Another direction's repeat shown: the cut goes where the survey put
   *  it, and the count back to none. */
  setPatternAlong: (name: string | null) => void
  /** Where the cut is, mm along the direction. */
  setPatternAt: (v: number) => void
  /** The cut back where the survey put it. */
  resetPatternAt: () => void
  setPatternCount: (n: number) => void
  /** The search under way, done, or failed. */
  setPatternSurvey: (survey: PatternSurvey | null, status: PatternStatus, error?: Words | null) => void
  setPatternPreview: (report: PatternReport | null, error: Words | null) => void
  setHoleSize: (v: number) => void
  setFillMode: (mode: FillMode) => void
  setHoleSurvey: (survey: (HoleSurvey & { maxSize: number }) | null) => void
  setSmoothScope: (scope: SmoothScope) => void
  setSmoothSize: (v: number) => void
  setSmoothLimit: (v: number) => void
  setSmoothEdges: (on: boolean) => void
  setDensifyEdge: (v: number) => void
  setBoreSurvey: (bores: Bore[] | null) => void
  /** Choose a bore — or none — the diameter typed for the last one let go. */
  chooseBore: (pick: BorePick | null) => void
  setBoreDiameter: (v: number | null) => void
  setBoreMode: (mode: BoreMode) => void
  setOffsetScope: (scope: SmoothScope) => void
  setOffsetDirection: (direction: OffsetDirection) => void
  setOffsetDistance: (v: number) => void
  setBoolOp: (op: BooleanOp) => void
  /** Put a solid in hand, or take it out again if it is. */
  toggleBoolSolid: (key: string) => void
  setBoolSolids: (keys: string[]) => void
  setBoolClosed: (closed: { open: number; bad: number } | null) => void
  setTrimSolid: (key: string | null) => void
  /** A click on a body: it is put in hand, or put down if it is the one in
   *  hand. */
  toggleTrimSolid: (key: string) => void
  setTrimOffset: (v: number) => void
  setTrimDepth: (v: number) => void
  setTrimFlip: (on: boolean) => void
  setTrimView: (view: TrimView) => void
  setTrimBreak: (report: BreakReport | null, error: Words | null) => void
  findTrimBreakAgain: () => void
  trimBegin: () => void
  trimResolve: (made: TrimMade) => void
  trimFail: (message: Words) => void
  /** The piece on hand was made of a mesh that has just changed. */
  dropTrim: () => void
  /** Show or hide a row of the parts list. The scan and the reduced mesh
   *  lie on one surface, and drawn together each shows through the other in
   *  patches: showing one hides the other. */
  setPartShown: (part: 'scan' | 'reduced' | 'piece', shown: boolean) => void
  toggleBodyShown: (key: string) => void
  setShellThickness: (v: number) => void
  setShellSide: (side: ThickenSide) => void
  setShellSurvey: (survey: ShellSurvey | null) => void
  setScaleFactor: (v: number) => void
  setScaleMinWall: (v: number) => void
  setScaleMinTopBottom: (v: number) => void
  setScaleGrow: (grow: GrowSide) => void
  setScaleSize: (size: Vec3 | null) => void
  setWrapGap: (v: number) => void
  setWrapGrow: (v: number) => void
  setWrapEdges: (edges: WrapEdges) => void
  setWrapView: (view: WrapView) => void
  wrapBegin: () => void
  wrapProgress: (text: Words) => void
  wrapResolve: (made: WrapMade) => void
  wrapFail: (message: Words | null) => void
  /** The wrap on hand was made of a mesh that has just changed, or put
   *  away. */
  dropWrap: () => void
  setWrapOpen: (open: number | null) => void
  /** Size the settings to a part just loaded, where the user has not said
   *  what they should be — by its size, and how fine its mesh is. */
  suggestForPart: (bboxDiagonal: number, edgeLength?: number) => void
  /** A different scan has nothing to do with the last one's reduction, or
   *  its edits. */
  clear: () => void
}

const CLEARED = {
  status: 'idle' as MeshStatus,
  message: null,
  report: null,
  survey: null,
  surveyFailed: null,
  surveyAttempt: 0,
  holeSurvey: null,
  boreSurvey: null,
  boreAt: null,
  boreDiameter: null,
  cutPreview: null,
  boolClosed: null,
  shellSurvey: null,
  scaleSize: null,
  wrapStatus: 'idle' as MeshStatus,
  wrapStage: null,
  wrapMessage: null,
  wrapMade: null,
  wrapOpen: null,
  trimBreak: null,
  trimBreakError: null,
  trimStatus: 'idle' as MeshStatus,
  trimMessage: null,
  trimMade: null,
  shownScan: true,
  shownReduced: false,
  shownPiece: true,
  shownBodies: [] as string[],
  confirming: false,
  editing: false,
  editingText: null as Words | null,
  edits: [] as ScanEdit[],
  pending: [] as ScanEdit[],
  copyTriangles: null,
  copyDeviationStats: null,
  // A plane through the middle of whatever comes next.
  cutOffsetAuto: true,
  mirrorOffsetAuto: true,
  stretchAtAuto: true,
  stretchPiece: null,
  stretchPreview: null,
  stretchError: null,
  stretchDragging: false,
  patternAtAuto: true,
  patternCount: 0,
  patternSurvey: null,
  patternStatus: 'idle' as PatternStatus,
  patternPreview: null,
  patternError: null,
  patternPending: false,
  patternDragging: false,
}

export const useMeshTools = create<MeshState>()((set) => ({
  ...CLEARED,
  tool: 'reduce',
  resultVersion: 0,
  surveyVersion: 0,
  holeSurveyVersion: 0,
  boreSurveyVersion: 0,
  copyVersion: 0,
  copyDeviation: false,
  copyDeviationVersion: 0,

  tolerance: 0.05,
  toleranceAuto: true,
  maxTriangles: DEFAULT_TRIANGLE_LIMIT,
  view: 'reduced',

  pieceSize: 2,
  pieceSizeAuto: true,

  cutRef: 'z',
  cutOffset: 0,
  cutKeep: 'plus',
  cutCap: true,

  mirrorRef: 'x',
  mirrorOffset: 0,
  mirrorMode: 'whole',
  mirrorKeep: 'plus',

  stretchRef: 'x',
  stretchAt: 0,
  stretchAmount: 0,
  stretchScope: 'all',

  patternAlong: null,
  patternAt: 0,

  holeSize: 5,
  holeSizeAuto: true,
  fillMode: 'curved',

  smoothScope: 'all',
  smoothSize: 2,
  smoothSizeAuto: true,
  smoothLimit: 0.2,
  smoothLimitAuto: true,
  smoothEdges: true,

  densifyEdge: 1,
  densifyEdgeAuto: true,
  boreMode: 'move',

  offsetScope: 'all',
  offsetDirection: 'expand',
  offsetDistance: 0.1,

  shellThickness: 2,
  shellThicknessAuto: true,
  shellSide: 'in',

  // Two perimeters of a 0.4 mm nozzle, three layers of 0.2 mm.
  scaleFactor: 0.5,
  scaleMinWall: 0.8,
  scaleMinTopBottom: 0.6,
  scaleGrow: 'hidden',

  wrapGap: 1,
  wrapGapAuto: true,
  wrapGrow: 0,
  wrapEdges: 'sharp',
  wrapVersion: 0,
  wrapView: 'wrap',

  boolOp: 'subtract',
  boolSolids: [],

  trimSolid: null,
  trimOffset: 0,
  trimDepth: DEFAULT_BREAK_DEPTH,
  trimFlip: false,
  trimView: 'break',
  trimFinds: 0,
  trimVersion: 0,

  // The Boolean opens with nothing in hand: the solids of the last one were
  // used up by it, and a second operation is a new choice.
  setTool: (tool) =>
    set((s) => ({ tool, confirming: false, ...(tool === 'boolean' && s.tool !== 'boolean' ? { boolSolids: [] } : {}) })),

  begin: () => set({ status: 'running', message: null }),

  resolve: (report) =>
    set((s) => ({ status: 'ready', message: null, report, resultVersion: s.resultVersion + 1 })),

  // A failed reduction leaves the one before it standing — it is still a
  // true measurement of the mesh on screen.
  fail: (message) => set((s) => ({ status: s.report ? 'ready' : 'idle', message })),

  // The scan comes back in the parts list if the reduced mesh stood in for
  // it there.
  dropResult: () =>
    set((s) => ({ status: 'idle', report: null, resultVersion: s.resultVersion + 1, shownReduced: false, shownScan: s.shownScan || s.shownReduced })),

  setTolerance: (tolerance) => set({ tolerance: Math.max(1e-4, tolerance), toleranceAuto: false }),

  setMaxTriangles: (v) => set({ maxTriangles: Math.max(4, Math.round(v)) }),

  setView: (view) => set({ view }),

  setPieceSize: (v) => set({ pieceSize: Math.max(1e-3, v), pieceSizeAuto: false, confirming: false }),

  setSurvey: (survey) => set((s) => ({ survey, surveyVersion: s.surveyVersion + 1, confirming: false })),

  setSurveyFailed: (surveyFailed) => set({ surveyFailed }),

  retrySurvey: () => set((s) => ({ surveyFailed: null, surveyAttempt: s.surveyAttempt + 1 })),

  setConfirming: (confirming) => set({ confirming }),

  setEditing: (editing, text) => set({ editing, editingText: editing ? (text ?? null) : null }),

  addEdit: (edit) => set((s) => ({ edits: [...s.edits, edit] })),

  // A stretch made leaves nothing more to stretch: the amount goes back to
  // nothing, the cut stays where it was — in the same step as the edit, so
  // an undo brings the stretch back to the panel with the mesh.
  addPending: (edit) =>
    set((s) => ({
      pending: [...s.pending, edit],
      ...(edit.kind === 'stretch' ? { stretchAmount: 0, stretchAt: edit.at, stretchAtAuto: false } : {}),
      // The part searched again: the cut where the new search puts it.
      ...(edit.kind === 'pattern' ? { patternCount: 0, patternAtAuto: true, patternPreview: null } : {}),
    })),

  takePending: () => set((s) => ({ edits: [...s.edits, ...s.pending], pending: [] })),

  clearPending: () => set({ pending: [] }),

  setCopy: (copyTriangles) =>
    set((s) => ({ copyTriangles, copyVersion: s.copyVersion + 1, copyDeviationStats: null, confirming: false })),

  setCopyDeviation: (copyDeviation) => set({ copyDeviation }),

  setCopyDeviationStats: (copyDeviationStats) =>
    set((s) => ({ copyDeviationStats, copyDeviationVersion: s.copyDeviationVersion + 1 })),

  setCutRef: (cutRef) => set({ cutRef, cutOffset: 0, cutOffsetAuto: true }),

  setCutOffset: (v) => set({ cutOffset: Number.isFinite(v) ? v : 0, cutOffsetAuto: false }),

  setCutKeep: (cutKeep) => set({ cutKeep }),

  setCutCap: (cutCap) => set({ cutCap }),

  setCutPreview: (cutPreview) => set({ cutPreview }),

  setMirrorRef: (mirrorRef) => set({ mirrorRef, mirrorOffset: 0, mirrorOffsetAuto: true }),

  setMirrorOffset: (v) => set({ mirrorOffset: Number.isFinite(v) ? v : 0, mirrorOffsetAuto: false }),

  setMirrorKeep: (mirrorKeep) => set({ mirrorKeep }),

  setMirrorMode: (mirrorMode) => set({ mirrorMode }),

  setStretchRef: (stretchRef) => set({ stretchRef, stretchAtAuto: true, stretchPiece: null }),

  setStretchAt: (v) => set(Number.isFinite(v) ? { stretchAt: v, stretchAtAuto: false } : {}),

  setStretchAmount: (v) => set({ stretchAmount: Number.isFinite(v) ? v : 0 }),

  setStretchScope: (stretchScope) => set({ stretchScope }),

  setStretchPiece: (stretchPiece) => set({ stretchPiece }),

  setStretchPreview: (stretchPreview, stretchError) => set({ stretchPreview, stretchError }),

  setPatternAlong: (patternAlong) => set({ patternAlong, patternAtAuto: true, patternCount: 0 }),

  setPatternAt: (v) => set(Number.isFinite(v) ? { patternAt: v, patternAtAuto: false } : {}),
  resetPatternAt: () => set({ patternAtAuto: true }),

  setPatternCount: (n) => set({ patternCount: Number.isFinite(n) ? Math.round(n) : 0 }),

  setPatternSurvey: (patternSurvey, patternStatus, error = null) => set({ patternSurvey, patternStatus, patternError: error }),

  setPatternPreview: (patternPreview, patternError) => set({ patternPreview, patternError, patternPending: false }),

  setHoleSize: (v) => set({ holeSize: Math.max(1e-3, v), holeSizeAuto: false }),

  setFillMode: (fillMode) => set({ fillMode }),

  setHoleSurvey: (holeSurvey) => set((s) => ({ holeSurvey, holeSurveyVersion: s.holeSurveyVersion + 1 })),

  setSmoothScope: (smoothScope) => set({ smoothScope }),

  setSmoothSize: (v) => set({ smoothSize: Math.max(1e-3, v), smoothSizeAuto: false }),

  setSmoothLimit: (v) => set({ smoothLimit: Math.max(1e-4, v), smoothLimitAuto: false }),

  setSmoothEdges: (smoothEdges) => set({ smoothEdges }),
  setDensifyEdge: (v) => set({ densifyEdge: Math.max(1e-3, v), densifyEdgeAuto: false }),

  setBoreSurvey: (boreSurvey) => set((s) => ({ boreSurvey, boreSurveyVersion: s.boreSurveyVersion + 1 })),

  chooseBore: (boreAt) => set({ boreAt, boreDiameter: null }),

  setBoreDiameter: (v) => set({ boreDiameter: v === null || !Number.isFinite(v) ? null : Math.max(1e-3, v) }),

  setBoreMode: (boreMode) => set({ boreMode }),

  setOffsetScope: (offsetScope) => set({ offsetScope }),

  setOffsetDirection: (offsetDirection) => set({ offsetDirection }),

  setOffsetDistance: (v) => set({ offsetDistance: Math.max(1e-4, Math.abs(v)) }),

  setBoolOp: (boolOp) => set({ boolOp }),

  toggleBoolSolid: (key) =>
    set((s) => ({ boolSolids: s.boolSolids.includes(key) ? s.boolSolids.filter((k) => k !== key) : [...s.boolSolids, key] })),

  setBoolSolids: (boolSolids) => set({ boolSolids }),

  setBoolClosed: (boolClosed) => set({ boolClosed }),

  setTrimSolid: (trimSolid) => set({ trimSolid }),

  toggleTrimSolid: (key) => set((s) => ({ trimSolid: s.trimSolid === key ? null : key })),

  setTrimOffset: (v) => set({ trimOffset: Number.isFinite(v) ? Math.max(0, v) : 0 }),

  setTrimDepth: (v) => set({ trimDepth: Number.isFinite(v) ? Math.max(1e-3, v) : DEFAULT_BREAK_DEPTH }),

  setTrimFlip: (trimFlip) => set({ trimFlip }),

  setTrimView: (trimView) => set({ trimView }),

  setTrimBreak: (trimBreak, trimBreakError) => set({ trimBreak, trimBreakError }),

  findTrimBreakAgain: () => set((s) => ({ trimFinds: s.trimFinds + 1 })),

  trimBegin: () => set({ trimStatus: 'running', trimMessage: null }),

  // A fresh piece is shown as it lands, and in the parts list once the tool
  // is put away.
  trimResolve: (trimMade) =>
    set((s) => ({ trimStatus: 'ready', trimMessage: null, trimMade, trimView: 'piece', trimVersion: s.trimVersion + 1, shownPiece: true })),

  // A failed attempt leaves the piece before it standing.
  trimFail: (trimMessage) => set((s) => ({ trimStatus: s.trimMade ? 'ready' : 'idle', trimMessage })),

  dropTrim: () => set((s) => ({ trimStatus: 'idle', trimMade: null, trimView: 'break', trimVersion: s.trimVersion + 1 })),

  setPartShown: (part, shown) =>
    set(
      part === 'scan'
        ? { shownScan: shown, ...(shown ? { shownReduced: false } : {}) }
        : part === 'reduced'
          ? { shownReduced: shown, ...(shown ? { shownScan: false } : {}) }
          : { shownPiece: shown },
    ),

  toggleBodyShown: (key) =>
    set((s) => ({ shownBodies: s.shownBodies.includes(key) ? s.shownBodies.filter((k) => k !== key) : [...s.shownBodies, key] })),

  setShellThickness: (v) => set({ shellThickness: Math.max(1e-3, v), shellThicknessAuto: false }),

  setShellSide: (shellSide) => set({ shellSide }),

  setShellSurvey: (shellSurvey) => set({ shellSurvey }),

  setScaleFactor: (v) => set({ scaleFactor: Number.isFinite(v) ? Math.min(SCALE_MOST, Math.max(SCALE_LEAST, v)) : 1 }),

  setScaleMinWall: (v) => set({ scaleMinWall: Number.isFinite(v) ? Math.max(0, v) : 0 }),

  setScaleMinTopBottom: (v) => set({ scaleMinTopBottom: Number.isFinite(v) ? Math.max(0, v) : 0 }),

  setScaleGrow: (scaleGrow) => set({ scaleGrow }),

  setScaleSize: (scaleSize) => set({ scaleSize }),

  setWrapGap: (v) => set({ wrapGap: Math.max(1e-3, v), wrapGapAuto: false }),

  setWrapGrow: (v) => set({ wrapGrow: Number.isFinite(v) ? Math.max(0, v) : 0 }),

  setWrapEdges: (wrapEdges) => set({ wrapEdges }),

  setWrapView: (wrapView) => set({ wrapView }),

  wrapBegin: () => set({ wrapStatus: 'running', wrapStage: null, wrapMessage: null }),

  wrapProgress: (wrapStage) => set({ wrapStage }),

  // A fresh wrap is shown as it lands.
  wrapResolve: (wrapMade) => set((s) => ({ wrapStatus: 'ready', wrapStage: null, wrapMessage: null, wrapMade, wrapView: 'wrap', wrapVersion: s.wrapVersion + 1 })),

  // A wrap that failed, or was cancelled, leaves the one before it standing.
  wrapFail: (wrapMessage) => set((s) => ({ wrapStatus: s.wrapMade ? 'ready' : 'idle', wrapStage: null, wrapMessage })),

  dropWrap: () => set((s) => ({ wrapStatus: 'idle', wrapStage: null, wrapMade: null, wrapVersion: s.wrapVersion + 1 })),

  setWrapOpen: (wrapOpen) => set({ wrapOpen }),

  suggestForPart: (bboxDiagonal, edgeLength) =>
    set((s) => ({
      ...(s.toleranceAuto ? { tolerance: defaultTolerance(bboxDiagonal) } : {}),
      ...(s.pieceSizeAuto ? { pieceSize: defaultMinPiece(bboxDiagonal) } : {}),
      ...(s.holeSizeAuto ? { holeSize: defaultHoleSize(bboxDiagonal) } : {}),
      ...(s.smoothSizeAuto ? { smoothSize: defaultSmoothSize(bboxDiagonal, edgeLength) } : {}),
      ...(s.smoothLimitAuto ? { smoothLimit: defaultSmoothLimit(bboxDiagonal) } : {}),
      ...(s.densifyEdgeAuto ? { densifyEdge: densifyEdgeFor(bboxDiagonal) } : {}),
      ...(s.shellThicknessAuto ? { shellThickness: defaultWallThickness(bboxDiagonal) } : {}),
      ...(s.wrapGapAuto ? { wrapGap: defaultWrapGap(bboxDiagonal) } : {}),
    })),

  clear: () =>
    set((s) => ({
      ...CLEARED,
      trimView: 'break' as TrimView,
      trimVersion: s.trimVersion + 1,
      wrapVersion: s.wrapVersion + 1,
      surveyVersion: s.surveyVersion + 1,
      holeSurveyVersion: s.holeSurveyVersion + 1,
      boreSurveyVersion: s.boreSurveyVersion + 1,
      copyVersion: s.copyVersion + 1,
      copyDeviationVersion: s.copyDeviationVersion + 1,
      // An element the plane was taken across belonged to the last scan.
      ...(typeof s.cutRef === 'number' ? { cutRef: 'z' as const } : {}),
      ...(typeof s.mirrorRef === 'number' ? { mirrorRef: 'x' as const } : {}),
      ...(typeof s.stretchRef === 'number' ? { stretchRef: 'x' as const } : {}),
    })),
}))

type SettingsFields = Pick<MeshState, 'tolerance' | 'maxTriangles'>

/** The panel's settings, as the reduction takes them. */
export function reduceSettingsOf(s: SettingsFields): ReduceSettings {
  return { tolerance: s.tolerance, maxTriangles: s.maxTriangles }
}

/** The result on hand was made with other settings than the panel shows —
 *  it still stands, and is still what an export writes, but it is not what
 *  the panel asks for. */
export function reductionStale(s: SettingsFields & Pick<MeshState, 'report'>): boolean {
  if (!s.report) return false
  const made = s.report.settings
  return made.tolerance !== s.tolerance || made.maxTriangles !== s.maxTriangles
}

/** A reduction has been applied, to the copy or to the scan in use: Reduce
 *  mesh has done its job, and no hint asks for it. */
export function reductionApplied(s: Pick<MeshState, 'pending' | 'edits'>): boolean {
  return s.pending.some((e) => e.kind === 'reduce') || s.edits.some((e) => e.kind === 'reduce')
}

/** The wrap on hand was made with other settings than the panel shows — it
 *  still stands, and is still what Apply takes. */
export function wrapStale(s: Pick<MeshState, 'wrapMade' | 'wrapGap' | 'wrapGrow' | 'wrapEdges'>): boolean {
  const made = s.wrapMade?.report.settings
  if (!made) return false
  return made.gap !== s.wrapGap || made.grow !== s.wrapGrow || made.edges !== s.wrapEdges
}

/** The piece on hand was made with other settings, or of another body, than
 *  the panel shows — it still stands, and is still what an export writes. */
export function trimStale(s: Pick<MeshState, 'trimMade' | 'trimSolid' | 'trimOffset' | 'trimDepth' | 'trimFlip'>): boolean {
  const made = s.trimMade
  if (!made) return false
  return made.solid !== s.trimSolid || made.report.offset !== s.trimOffset || made.depth !== s.trimDepth || made.flip !== s.trimFlip
}

const count = (n: number) => n.toLocaleString('en-US')

/** A scale factor as written, to four figures: ×0.25, ×0.3333. */
export const factorText = (factor: number) => `×${Number(factor.toPrecision(4))}`

/** Where a cut was made, in `units`. The plane is kept as it was named, in
 *  mm, its figure last ("XY plane, Z 0.5 mm"), so for inches that figure is
 *  named again. */
function cutPlaneText(plane: string, units: DisplayUnits): string {
  if (units === 'mm') return plane
  // String() writes a very small or very large offset in exponent form
  // ("1e-7"), and the whole figure has to be read, not just its exponent.
  return plane.replace(/(\d+(?:\.\d+)?(?:e[+-]?\d+)?) mm$/, (_, v: string) => typedLen(Number(v), units))
}

/** One line of the list of edits, as the panel shows it — its lengths in
 *  `units`, mm unless asked, as a command answers. Words to be said: the
 *  panel in the language on screen, a command in English. */
export function scanEditText(e: ScanEdit, units: DisplayUnits = 'mm'): Words {
  const len = (mm: number) => typedLen(mm, units)
  switch (e.kind) {
    case 'pieces':
      return msg('mesh.copy.edit.pieces', { n: e.pieces, size: len(e.minSize) })
    case 'delete':
      return msg('mesh.copy.edit.delete')
    case 'flip':
      return msg(e.region ? 'mesh.copy.edit.flip.region' : 'mesh.copy.edit.flip')
    case 'cut':
      return msg(e.capped > 0 ? 'mesh.copy.edit.cut.capped' : 'mesh.copy.edit.cut', { plane: cutPlaneText(e.plane, units) })
    case 'mirror':
      return msg(e.mode === 'whole' ? 'mesh.copy.edit.mirror' : 'mesh.copy.edit.mirror.symmetric', { plane: cutPlaneText(e.plane, units) })
    case 'stretch': {
      const values = { amount: len(Math.abs(e.amount)), axis: e.axis, at: len(e.at) }
      return e.amount >= 0
        ? msg(e.piece ? 'mesh.copy.edit.stretch.in.piece' : 'mesh.copy.edit.stretch.in', values)
        : msg(e.piece ? 'mesh.copy.edit.stretch.out.piece' : 'mesh.copy.edit.stretch.out', values)
    }
    case 'pattern':
      return msg('mesh.copy.edit.pattern', { sign: e.count > 0 ? '+' : '−', n: Math.abs(e.count), axis: e.axis, pitch: len(e.pitch) })
    case 'fill':
      return msg(e.mode === 'flat' ? 'mesh.copy.edit.fill.flat' : 'mesh.copy.edit.fill', { n: e.holes, size: len(e.maxSize) })
    case 'smooth':
      return msg(e.region ? 'mesh.copy.edit.smooth.region' : 'mesh.copy.edit.smooth', { size: len(e.size), limit: len(e.limit) })
    case 'densify':
      return msg('mesh.copy.edit.densify', { size: len(e.maxEdge) })
    case 'bore':
      return msg(
        e.mode === 'boolean' ? (e.bore === 'hole' ? 'mesh.copy.edit.bore.hole.boolean' : 'mesh.copy.edit.bore.boss.boolean') : e.bore === 'hole' ? 'mesh.copy.edit.bore.hole' : 'mesh.copy.edit.bore.boss',
        { from: fmtLen(e.from, units, 2), to: fmtLen(e.to, units, 2) },
      )
    case 'boolean':
      return msg(`mesh.copy.edit.boolean.${e.op}`, { solid: e.solid })
    case 'offset': {
      const distance = len(Math.abs(e.distance))
      return e.distance > 0
        ? msg(e.region ? 'mesh.copy.edit.expand.region' : 'mesh.copy.edit.expand', { distance })
        : msg(e.region ? 'mesh.copy.edit.shrink.region' : 'mesh.copy.edit.shrink', { distance })
    }
    case 'shell':
      return e.mode === 'hollow'
        ? msg('mesh.copy.edit.hollow', { wall: len(e.thickness) })
        : msg('mesh.copy.edit.thicken', { side: e.side ?? 'in', wall: len(e.thickness) })
    case 'scale':
      return msg('mesh.copy.edit.scale', { factor: factorText(e.factor), wall: len(e.minWall), topBottom: len(e.minTopBottom) })
    case 'reduce':
      return msg('mesh.copy.edit.reduce', { tolerance: e.held ? len(e.tolerance) : fmtLen(e.p999, units, 3) })
    case 'wrap':
      return e.grow > 0 ? msg('mesh.copy.edit.wrap.grown', { gap: len(e.gap), grow: len(e.grow) }) : msg('mesh.copy.edit.wrap', { gap: len(e.gap) })
  }
}

/** What the edit's line says on its right: the triangles it took or made,
 *  or how far it moved the surface — in `units`, mm unless asked. */
export function scanEditFigure(e: ScanEdit, units: DisplayUnits = 'mm'): string {
  switch (e.kind) {
    case 'pieces':
    case 'delete':
      return `−${count(e.triangles)} △`
    case 'flip':
      return `⇅ ${count(e.triangles)} △`
    case 'cut':
      return `−${count(e.removed)} △`
    case 'mirror':
      return `⇋ ${count(e.triangles)} △`
    case 'stretch':
      return `${e.amount >= 0 ? '+' : '−'}${fmtLen(Math.abs(e.amount), units, 3)}`
    case 'pattern':
      return `${e.count > 0 ? '+' : '−'}${fmtLen(Math.abs(e.count) * e.pitch, units, 2)}`
    case 'fill':
      return `+${count(e.triangles)} △`
    case 'smooth':
      return `≤ ${fmtLen(e.maxMove, units, 3)}`
    case 'densify':
      return `${count(e.triangles)} △`
    case 'bore':
      return `Ø ${e.to >= e.from ? '+' : '−'}${fmtLen(Math.abs(e.to - e.from), units, 2)}`
    case 'boolean':
      return `${e.volume >= 0 ? '+' : '−'}${fmtVol(Math.abs(e.volume), units, 1)}`
    case 'offset':
      return `${e.distance > 0 ? '+' : '−'}${fmtLen(Math.abs(e.distance), units, 3)}`
    case 'shell':
      return e.mode === 'hollow' && e.volume !== undefined ? `−${fmtVol(e.volume, units, 1)}` : `+${count(e.triangles)} △`
    case 'scale':
      return factorText(e.factor)
    case 'reduce':
      return `−${count(e.triangles)} △`
    case 'wrap':
      return `${count(e.triangles)} △`
  }
}

/** The bore the panel has chosen, by its place in the survey — −1 for none,
 *  or none of the survey's. */
export function chosenBore(s: Pick<MeshState, 'boreSurvey' | 'boreAt'>): number {
  return s.boreSurvey && s.boreAt ? pickBore(s.boreSurvey, s.boreAt) : -1
}
