// SPDX-License-Identifier: AGPL-3.0-only
// The 3D viewport the app talks to: the scan, the reference and everything
// measured on them, in one scene. The scan and its elements hang in a group
// that carries the alignment, while the reference stays put as the datum.
// The work lives in neighbouring modules — the viewport chassis, the colour
// compositor, the marking, the grips, the overlays — and is wired together
// here; plugins draw and pick through layers (addLayer, see sceneLayers.ts).
// Importing it installs three-mesh-bvh on three.js's prototypes, for the
// whole app: a mesh whose geometry has a bounds tree is raycast through it.

import * as THREE from 'three'
import type { LinkedView } from './cameraLink'
import { OrthoViewport, STANDARD_VIEWS, viewAcross, type Projection, type StandardView } from './orthoViewport'
import { AxisGizmo, type GizmoAxis } from './axisGizmo'
import { DatumStage } from './datumStage'
import { RegionColors } from './regionColors'
import { SurfaceMarking, colorToRgb, seenInOutline, type PaintBrush } from './marking'
import { ExtendGrips, isPluginSide, isSectionSide, type GripSide, type PluginGrip } from './extendGrips'
import { liftPoint } from '../core/section/lift'
import { modHeld } from '../ui/platform'
import { LAYER_ORDER, type SceneLayer, type SceneLayerHost } from './sceneLayers'
import {
  Overlays,
  type OverlayElement,
  type OverlayPair,
  type OverlayAngle,
  type OverlayTag,
  type ProbeMarker,
} from './overlays'
import { SectionOverlay, type SectionOverlayItem } from './sections'
import { frameKey, type SectionFrame, type WorldAxis } from '../core/section/frame'
import type { SectionCut } from '../core/section/slice'
import type { ControlScheme } from './navSchemes'
import type { PickMarker } from './PickScene'
import { computeBoundsTree, disposeBoundsTree } from 'three-mesh-bvh'
import { forgetTree, refitAfterRigid, sparingRays, treeAwaited, treeOffThread } from './bvh'
import type { SerializedTree } from '../core/workerProtocol'
import type { FitData, Vec3 } from '../core/types'
import { rigidApplyToPoints, rigidRotate, rigidRotateVectors, type Rigid } from '../core/deviation/rigid'
import { deflectionFactor, deflectionStartPhase } from '../core/deviation/deflection'
import { applyFinish, DEFAULT_THEME, setSurfaceColor, type ViewTheme } from './viewThemes'
import {
  backfaceUniforms,
  spliceBackfaceTint,
} from './backfaceTint'
import {
  surfaceUniform,
  type SurfaceOwnUniform,
  type SurfaceUniform,
} from './regionTint'
import {
  paintUniform,
  setPaintUniform,
  type PaintUniform,
} from './paintTint'
import {
  DEFLECTION_PERIOD_MS,
  type DeflectionUniform,
} from './deflection'
import {
  SEE_THROUGH_OPACITY,
  setSurfaceOpacity,
  spliceWireframe,
  wireUniforms,
} from './surfaceModes'
import { principalAxis } from './scanLayout'
import { patchScanShader } from './scanShader'
import { CloudLayer } from './cloudLayer'
import { pickCloud } from './cloudPick'
import { PointGrid } from '../core/geometry/pointGrid'
import { CAP_SLOT, closedPartOf, cutColor, primeClosedPart, SliceCap, type ClosedPart } from './sliceCap'
import { clippedRaycast } from './clipRaycast'
import { clipTree } from './clipTree'
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js'
import { VolumeLayer } from './volumeLayer'
import { ExtremeWindow, type WindowExtreme } from './extremeWindow'
import { clusterIndices, MotionLatch, SlowMotion } from './lod'
import type { VolumeDeviation } from '../core/deviation/volume'

declare module 'three' {
  interface BufferGeometry {
    computeBoundsTree: typeof computeBoundsTree
    disposeBoundsTree: typeof disposeBoundsTree
  }
}

THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree
// Through the bounds tree, and never onto what a clip plane cuts away.
THREE.Mesh.prototype.raycast = clippedRaycast

/** A cap the cut wants on a part — see SceneManager.updateCaps. */
interface CapWish {
  mesh: THREE.Mesh
  slot: number
  color: number | null
  flat: boolean
  /** The part's closed shells, which alone are closed; null for the whole. */
  closed: ClosedPart | null
}

/** A cap in place, with what it was made from — kept while that holds. */
interface HeldCap {
  cap: SliceCap
  wish: CapWish
  geometry: THREE.BufferGeometry
  index: THREE.BufferAttribute | null
  theme: ViewTheme
}

/** A program to warm before it is wanted — see SceneManager.warmPrograms:
 *  the name its material is kept under, what that material was made from
 *  (a live material, or a name for one made the same way every time), and
 *  how to dress a throwaway scene with it, giving back what is to be kept. */
interface WarmJob {
  key: string
  from: object | string
  make: (scene: THREE.Scene) => { dispose(): void }
}

/** How much of an idle period has to be left for another program to be
 *  warmed in it, ms: one usually takes the whole period and more. */
const WARM_SLACK_MS = 10

/** A turn of idle time for `run` — or half a second on, where the browser
 *  has no idle callbacks; the returned function takes it back. */
function inIdle(run: (deadline: IdleDeadline | null) => void): () => void {
  if (typeof requestIdleCallback === 'function') {
    const handle = requestIdleCallback((deadline) => run(deadline))
    return () => cancelIdleCallback(handle)
  }
  const handle = setTimeout(() => run(null), 500)
  return () => clearTimeout(handle)
}

/** Three corners at the origin, with every attribute `geometry` has — the
 *  program drawn with is chosen by them as well as by the material — and
 *  nothing to draw: what a program is warmed on (see warmPrograms). */
function warmGeometry(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const tiny = new THREE.BufferGeometry()
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    if (!(attribute instanceof THREE.BufferAttribute)) continue
    const array = new (attribute.array.constructor as THREE.TypedArrayConstructor)(3 * attribute.itemSize)
    tiny.setAttribute(name, new THREE.BufferAttribute(array, attribute.itemSize, attribute.normalized))
  }
  return tiny
}

/** The map on the reference's material — see setReferenceMap. Matte,
 *  whatever the scheme's finish: a CAD face square to the view takes the
 *  whole highlight, and a map is read by its colours. */
function referenceMapMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, side: THREE.DoubleSide, roughness: 1, metalness: 0 })
}

/** The overlay data and the marking brush are defined beside the modules that
 *  draw them; consumers keep importing everything from here. */
export type { OverlayElement, OverlayPair, OverlayAngle, OverlayTag, ProbeMarker } from './overlays'
export type { MarkGesture, PaintBrush } from './marking'
export type { GripSide, PluginGrip } from './extendGrips'
export type { SectionOverlayItem } from './sections'

/** Where a ray met the scan. The barycentric weights come along so a caller
 *  holding a per-vertex field — the deviation map — can read its value at the
 *  exact point clicked rather than at the nearest vertex. */
export interface PickHit {
  vertices: [number, number, number]
  weights: [number, number, number]
  /** The triangle the ray met, as the scan's index numbers it — the same
   *  triangle in scanMesh(). With the weights it anchors a point to the
   *  surface itself. -1 on a point cloud: no triangle, the three vertices are
   *  the one point hit and the weight is all on the first. */
  faceIndex: number
  /** Where the ray met the scan, in scan coordinates (the alignment is not
   *  applied) — for a cloud, the picked point itself. */
  point: Vec3
  /** Which way the scanned surface faces at the hit (unit vector, scan
   *  coordinates, the scan frame) — what tells an alignment which side of a picked face is
   *  outside. */
  normal: Vec3
  /** Cursor position that produced the hit, so a readout can follow it. */
  clientX: number
  clientY: number
  /** Ctrl was held for the click — a pick that takes away instead of
   *  adding, where a pick can do both. */
  ctrlKey: boolean
  /** Set where the hit is on the deviation map painted on the reference
   *  rather than on the scan: `vertices` and `faceIndex` are then the finer
   *  reference mesh's (see setReferenceMap), `point` is still in scan
   *  coordinates, and `normal` is the reference's there. */
  onReference?: true
}

/** A point picked on the scan while setting up an alignment — the same marker
 *  the split picker's scenes place, so it is defined once, in PickScene. */
export type { PickMarker }

/** Owns the Three.js scene: mesh display, BVH picking, per-vertex region
 *  tinting, the fitted-sphere / distance-line overlays, and the translucent
 *  preview of a fit the user has not confirmed yet.
 *
 *  A coordinator these days: the viewport chassis, the vertex-colour
 *  compositor, the marking gestures, the extend grips, the overlay drawing
 *  and the axis gizmo each live in their own module, and this class wires
 *  them to each other and keeps the public face the app talks to. */
/** The view the datum stage is read from: front-top-right with Z up — the
 *  pose a part standing on the floor plane looks upright in, and the same
 *  pose the iso key turns to. */
const STAGE_VIEW = STANDARD_VIEWS.iso

/** How see-through the reference's ghost is while it is being fitted. */
const GHOST_OPACITY = 0.5
/** A cloud pick's reach on screen, pixels: about a splat. */
const CLOUD_PICK_PIXELS = 3
const pickToLocal = new THREE.Matrix4()
const pickWorld = new THREE.Vector3()

/** The scan's marking, as another viewport needs it: the compositor that owns
 *  the mask, the attribute it is stored in, and the tint. See markingChannel. */
export interface MarkingChannel {
  regions: RegionColors
  paintAttr: () => THREE.BufferAttribute | null
  setPaintColor: (rgb: [number, number, number]) => void
  /** The scan's own vertex behind a render index — see graphVertex. */
  graphVertex: (v: number) => number
  /** Hear when a part's tree lands from off the thread (see bvh.ts
   *  treeOffThread): what was under the cursor is to be looked at again.
   *  The returned function stops it. */
  onTreeLanded?: (heard: () => void) => () => void
}

/** A mesh laid out for the scan's place in the viewport: its geometry, the
 *  channels painted on it, their compositor, and how it is framed — the
 *  scan's, or an edited copy's. See SceneManager.showEdited. */
interface SlotLayout {
  geometry: THREE.BufferGeometry
  colorAttr: THREE.BufferAttribute
  tintAttr: THREE.BufferAttribute
  paintAttr: THREE.BufferAttribute
  scanVertices: number
  copyOf: Uint32Array
  regions: RegionColors
  modelRadius: number
  axis: THREE.Vector3
}

/** A mesh made ready beside the one on show: `commit` puts it in place, once;
 *  `dispose` lets it go if it never was. */
function preparedHandle(geometry: THREE.BufferGeometry, material: THREE.Material, what: string, onCommit: () => void): { commit(): void; dispose(): void } {
  let owned = true
  return {
    dispose: () => {
      if (!owned) return
      owned = false
      geometry.disposeBoundsTree?.()
      geometry.dispose()
      material.dispose()
    },
    commit: () => {
      if (!owned) throw new Error(`The prepared ${what} has already been used.`)
      owned = false
      onCommit()
    },
  }
}

/** A direction the rigid motion turns, kept a unit vector. */
function rotatedDirection(m: Rigid, a: THREE.Vector3): THREE.Vector3 {
  const out = new Float64Array(3)
  rigidRotate(m, a.x, a.y, a.z, out)
  return new THREE.Vector3(out[0], out[1], out[2]).normalize()
}

export class SceneManager {
  private viewport: OrthoViewport
  private gizmo: AxisGizmo
  /** The div the canvas lives in, kept so the corner the gizmo takes can be
   *  published to CSS — see drawGizmo. */
  private container!: HTMLDivElement
  /** Last gizmo corner published, so the style is written when it changes
   *  rather than on every frame. */
  private gizmoCorner = 0
  /** The target coordinate frame, shown while an alignment is being set up. */
  private stage: DatumStage
  /** The alignment editor is open: the stage stands whole and the camera is
   *  framed around it. */
  private stageAligning = false
  /** Which parts of the stage the person has switched on, at the part's
   *  zero, apart from the editor — as the origin store has them (see
   *  setFrameShown): each plane by the axis it zeroes, X first, and the
   *  arrows. */
  private stageShown: { planes: [boolean, boolean, boolean]; axes: boolean } = { planes: [true, true, true], axes: false }
  /** A layer has sized the stage with no scan loaded (sizeStage): there is a
   *  part to draw the frame for. A scan is one by itself. */
  private layerStaged = false
  /** Stage, lights and surface colours — see viewThemes. Held here as well as
   *  in the viewport because a scan or a reference loaded later has to be
   *  dressed in whatever scheme is current. */
  private theme: ViewTheme = DEFAULT_THEME
  /** Who owns each vertex's colour, and every tint layered over it. */
  private regions = new RegionColors(DEFAULT_THEME.surface)
  private marking: SurfaceMarking
  /** The window that pins the highest or lowest reading it encloses — see
   *  extremeWindow.ts and pinWindow. */
  private pinWindowGesture: ExtremeWindow
  private pinContainer: HTMLDivElement
  private grips: ExtendGrips
  private overlays: Overlays
  private sections: SectionOverlay
  /**
   * Everything that lives in the scan's own coordinates: the scan itself, the
   * fitted elements, the pending preview and any pinned readings.
   *
   * The alignment is carried here, on the group, because the reference is the
   * datum — a nominal part is the thing a measurement is *against*, so it does
   * not move. Moving the scan means moving everything measured on it too, and
   * a group is what keeps a fitted sphere on the ball it was fitted to.
   */
  private partGroup = new THREE.Group()
  /** The two things that can move the scan's group: the best fit onto a
   *  reference, and the live preview of a datum alignment still being set up.
   *  Held apart so either can be lifted without disturbing the other. */
  private alignMatrix = new THREE.Matrix4()
  private previewMatrix = new THREE.Matrix4()
  /** The scan on screen: its mesh, or for a point cloud the cloud's points
   *  (see cloudLayer.ts), held in `cloud` as well. The same attributes under
   *  the same names either way, so what writes colours, tints, marking and
   *  deflection onto the geometry needs no second path. */
  private mesh: THREE.Mesh | THREE.Points | null = null
  private cloud: CloudLayer | null = null
  /** The cloud's points indexed for picking; built on the first pick and
   *  dropped whenever the points move or change (see cloudGridFor). */
  private cloudGrid: PointGrid | null = null
  private colorAttr: THREE.BufferAttribute | null = null
  /** Which vertices wear a tint of their own, one byte per vertex beside the
   *  colours: thresholded in the scan's shader so a region's border falls on
   *  triangle edges instead of fading across the ring around it — see
   *  regionTint.ts. Moves with the colour attribute, never alone. */
  private tintAttr: THREE.BufferAttribute | null = null
  /** The hand-marking's own channel: one byte per vertex, thresholded in the
   *  scan's shader so exactly the fully marked triangles wear the tint. Kept
   *  out of the colour attribute on purpose — vertex colours are interpolated,
   *  and an interpolated marking has a blurred border. */
  private paintAttr: THREE.BufferAttribute | null = null
  /** The scan's own vertex count. The render arrays may run on past it with
   *  the copies its sharp edges were split into for shading (see
   *  core/geometry/crease.ts); `copyOf` names the vertex behind each. Every
   *  region, field and marking is keyed by the scan's own vertices, so a
   *  render index is put through graphVertex before it means anything. */
  private scanVertices = 0
  private copyOf: Uint32Array = new Uint32Array(0)
  /** The attribute versions the copies were last brought level with — see
   *  syncCopies. */
  private synced = { color: -1, tint: -1, paint: -1 }
  /** An edited copy of the scan, laid out to take the scan's place — see
   *  setEditedMesh — or, while it is shown there, the scan's own layout,
   *  waiting. Null with no edited copy. */
  private other: SlotLayout | null = null
  private editedShown = false
  private nominalMesh: THREE.Mesh | null = null
  /** The deviation map on the reference — see setReferenceMap — and
   *  whether its colours were laid on it: 'unfit' when they were not one a
   *  vertex of it. */
  private referenceMapMesh: THREE.Mesh | null = null
  /** The deviation as volumes, its regions over the parts. */
  private volumeLayer = new VolumeLayer()
  private referenceMapColored: 'painted' | 'unfit' | null = null
  /** The plane a tool cuts the part open at — see setSlicePlane — its cap's
   *  colour, and whether the cut is closed with one (setSliceCapped). */
  private slice: SectionFrame | null = null
  private sliceCapColor: number | null = null
  private sliceCapped = true
  /** The operator's section view, behind a tool's slice — see
   *  setSectionView. */
  private sectionView: SectionFrame | null = null
  /** The one plane every clipped material holds, in world coordinates, moved
   *  in place — so a drag of the plane is a write to it, not a pass over the
   *  materials — the list they hold it in, and that list while something is
   *  cut, null while nothing is. */
  private clipPlane = new THREE.Plane()
  private clipList: THREE.Plane[] = [this.clipPlane]
  private slicePlanes: THREE.Plane[] | null = null
  /** Whether what cuts is the section view, which cuts everything. */
  private sectioned = false
  /** What is drawn on the part wants dressing for the cut before the next
   *  frame — see dressClipped — and whether it was dressed for one. */
  private clipDirty = false
  private dressedClipped = false
  /** The gizmo a section plane wears: the section being made's, and the
   *  section view's — see applyPlaneHandles. */
  private draftHandles: { frame: SectionFrame; color: string; slides: boolean } | null = null
  /** The grips on the element being made, as last handed in — put on again
   *  in the new scheme's ink when it changes. */
  private extendHandles: { fit: FitData | null; color: string } | null = null
  private viewHandles: { frame: SectionFrame; color: string } | null = null
  /** A 2D sheet laid over this view, which it follows: the sheet's frame,
   *  what lies under its screen centre and its scale — see followSheet. The
   *  size the follow was last applied at, so a viewport shown again after
   *  being put away catches up. */
  private sheetFollow: { frame: SectionFrame; centre: readonly [number, number]; unitsPerPx: number } | null = null
  private followedSize = { w: 0, h: 0 }
  /** The view as it was when the sheet was first followed — see
   *  stopFollowingSheet. */
  private beforeSheet: ReturnType<OrthoViewport['pose']> | null = null
  /** The caps that close the scan and the reference where they are cut open
   *  — see updateCaps — and the unit sheet they are scaled from. */
  private scanCap: HeldCap | null = null
  private referenceCap: HeldCap | null = null
  private capGeometry = new THREE.PlaneGeometry(1, 1)
  /** The materials the programs were warmed with — see warmPrograms — by
   *  the kind of program, with what each was made from. Kept until this
   *  viewport goes, a part of another make warms its kind again, or the
   *  stage no longer has that kind to warm: a program goes with the last
   *  material that used it. */
  private warmKeepers = new Map<string, { from: object | string; keep: { dispose(): void } }>()
  /** The warming run in hand, and the way to take its next turn back. */
  private warmToken = 0
  private warmCancel: (() => void) | null = null
  /** Where the closed shells of a part loaded are found off the main thread
   *  — the mesh worker, wired by the app — for the section view's caps (see
   *  sliceCap primeClosedPart). Without it, a cut finds them itself. */
  closedShellsFrom: ((which: 'scan' | 'nominal') => Promise<Uint8Array>) | null = null
  /** Where a scan's bounds tree is built off the main thread — the mesh
   *  worker, wired by the app — from copies of its positions and index; see
   *  bvh.ts treeOffThread. Without it, the tree is built here as the scan is
   *  prepared. */
  boundsTreeFrom: ((positions: Float32Array, indices: Uint32Array) => Promise<SerializedTree>) | null = null
  /** Who else looks again when a tree lands — the split picker's brush
   *  footprint; see MarkingChannel.onTreeLanded. */
  private treeHeard = new Set<() => void>()
  /** Elements lit because something being built refers to them, and
   *  elements lit because a picker's option is hovered — two reasons, one
   *  look; the overlays hear the union. */
  private highlightedElements: readonly number[] = []
  private hintedElements: readonly number[] = []
  /** What the plugins draw and pick in this viewport — see sceneLayers.ts. */
  private layers: SceneLayer[] = []
  /** Long axis of the scan, kept so the camera can be re-framed later without
   *  walking the vertices again. */
  private scanAxis = new THREE.Vector3(1, 0, 0)
  private modelRadius = 1
  /** What frameCamera last enclosed, kept so an alignment preview can bound
   *  "the framed scene plus the moved scan" absolutely each call instead of
   *  ratcheting clipSphere up and never back down. */
  private framedClip = { center: new THREE.Vector3(), radius: 1 }
  /** Where the layers' reaches are put together — see clipSphere.beyond. */
  private beyondSphere = new THREE.Sphere()
  /** Last cursor position, and whether it has been raycast yet. Hover testing
   *  happens once per frame rather than once per pointermove: a mouse can emit
   *  hundreds of moves a second and only the latest one is on screen. */
  private hoverAt: { x: number; y: number } | null = null
  private hoverDirty = false
  /** Hover put out for a drag that is moving the view — see updateHover. */
  private hoverHeld = false
  private hoverEnabled = false
  private hoverWasHit = false
  /** While on, a click resolves to the element under the cursor (overlay
   *  shape or painted region) before falling back to a plain surface pick. */
  private elementPickEnabled = false
  /** Whether a click on a finished section's cut picks it — see
   *  setSectionPickEnabled. */
  private sectionPickEnabled = false
  /** The only elements a click may resolve to, or null for any. The others
   *  are not there for the pick: a click on one goes through it to the scan
   *  beneath — a point slot of a construction that asks for a point takes a
   *  point element, and a click anywhere else on the part a new one. */
  private elementPickOnly: ReadonlySet<number> | null = null
  /** Whether the element under the cursor lights while element picking is
   *  on — for a pick that asks for an element, or a click that selects one —
   *  and which one is lit. The Measure workspace's pickers say what is
   *  pickable by other means and leave this off. */
  private elementHoverLights = false
  private hoveredElement: number | null = null
  /** Whether each layer was covered under the cursor at the last hover —
   *  where a first arrow-key step starts from (cycleUnderCursor). */
  private hoverCovered = new WeakMap<SceneLayer, boolean>()

  /** Back-face tinting of the scan — see backfaceTint.ts. The reference
   *  has a pair of its own, as it has a key of its own on the view bar. */
  private backface = backfaceUniforms(DEFAULT_THEME.backface)
  private referenceBackface = backfaceUniforms(DEFAULT_THEME.backface)
  /** Whether the reference's back faces are asked to be tinted: they are
   *  while it is solid, never while it is a ghost — see setNominalGhost. */
  private referenceBackfaces = false

  /** The marking's tint, as a uniform: recolouring what is marked is one write
   *  here rather than a pass over the mask — see paintTint.ts. */
  private uPaintColor: PaintUniform = paintUniform()

  /** The bare surface colour the shader paints under a region's border, kept
   *  in step with the scheme — see regionTint.ts. */
  private uSurfaceColor: SurfaceUniform = surfaceUniform(DEFAULT_THEME)
  /** 1 while bare surface wears the scan's own colours (the geometry's
   *  surface attribute) — set as the mesh is drawn, from whether the
   *  geometry on screen has them and whether they are to be shown. */
  private uSurfaceOwn: SurfaceOwnUniform = { value: 0 }
  private showScanColors = true

  /** The mesh mode's switches, the scan's and the reference's: the
   *  triangle edges, drawn in the surface shader — see surfaceModes.ts. */
  private wire = wireUniforms()
  private referenceWire = wireUniforms()

  /** The map played as motion — see deflection.ts. Each scan vertex's offset
   *  off the ideal surface, with the geometry it was laid on: the loop plays
   *  only while that geometry is the one on screen. Null at rest. */
  private deflection: { vectors: Float32Array; geometry: THREE.BufferGeometry } | null = null
  /** How many times the deviation is exaggerated at the top of the loop. */
  private deflectScale = 1
  /** When the loop began, in performance.now() time. */
  private deflectStart = 0
  private uDeflect: DeflectionUniform = { value: 0 }
  /** Whether the offsets' buffer stays on the scan at rest — see
   *  setDeflectionHeld. */
  private deflectHeld = false
  /** See-through surfaces, so what is inside the part — the reference, the
   *  fitted elements, the pinned readings — shows: the scan's and the
   *  reference's, each from its own key. Held here as well as on the
   *  materials because a part loaded later has to be dressed the same. */
  private scanSeeThrough = false
  private referenceSeeThrough = false
  private scanGhost = false
  /** Whether the reference is a ghost or a solid part — see setNominalGhost.
   *  A ghost until the workspace says otherwise, which is how it starts. */
  private nominalGhost = true

  /** The scan's coarse stand-in while the camera moves — see lod.ts. */
  private lodLatch = new MotionLatch()
  /** Whether this scan turns slowly enough at full detail to want the proxy. */
  private lodSlow = new SlowMotion()
  private lodCache: { geometry: THREE.BufferGeometry; position: ArrayLike<number>; index: ArrayLike<number>; proxy: THREE.Mesh | null } | null = null
  private lodShown: { proxy: THREE.Mesh; geometry: THREE.BufferGeometry } | null = null

  /** Scratch for picking, which runs every frame the cursor moves: the
   *  barycentric corners and difference vectors, and (in D) the hit point
   *  carried into the part's frame. */
  private scratchA = new THREE.Vector3()
  private scratchB = new THREE.Vector3()
  private scratchC = new THREE.Vector3()
  private scratchD = new THREE.Vector3()
  private scratchE = new THREE.Vector3()

  /** Who currently owns the plain left-drag. The brush and the grips both need
   *  it and must not fight over handing it back — the navigator is told once,
   *  from whether anyone is holding it at all. */
  private dragClaims = new Set<'paint' | 'handle' | 'gizmo' | 'layer'>()

  onPick: ((hit: PickHit) => void) | null = null
  /** A pin window let go of (see setPinWindowEnabled): the vertices of each
   *  map on the stage that it encloses and that can be seen — the scan's by
   *  its own vertices, the map on the reference's by its finer mesh's — and
   *  which end of the map it asks for. vertexPoint says where each is. */
  onPinWindow: ((extreme: WindowExtreme, found: { onReference: boolean; vertices: Uint32Array }[]) => void) | null = null
  onHover: ((hit: PickHit | null) => void) | null = null
  /** A click on an element while element picking is on — with where the
   *  click was, for a chip bar to stand by. */
  onElementPick: ((id: number, clientX: number, clientY: number) => void) | null = null
  /** A click on one of the coordinate planes offered to a section. */
  onWorldPlanePick: ((axis: WorldAxis) => void) | null = null
  /** How many vertices the brush has marked, reported when a stroke ends. */
  onPaintChange: ((count: number) => void) | null = null
  /** A grip being dragged: which side, and how many millimetres it has been
   *  pulled out (negative in) since the drag began — or, for a section plane's
   *  grip, how far along its normal it has been moved. */
  onExtendDrag: ((side: GripSide, delta: number, phase: 'start' | 'move' | 'end') => void) | null =
    null
  /** The text typed into the field on a plugin's grip and entered, or the
   *  field closed with Escape — see setGripField. */
  onGripFieldCommit: ((side: GripSide, text: string) => void) | null = null
  onGripFieldClose: (() => void) | null = null

  constructor(container: HTMLDivElement) {
    this.viewport = new OrthoViewport(container, {
      theme: this.theme,
      // The hint over the top of the stage and the view keys along its foot.
      chrome: { top: 40, bottom: 52 },
      // An orbit pivots on whichever part is actually on screen: in the
      // deviation workspace the scan can be hidden behind the reference, or
      // the other way round, and turning about a surface nobody can see reads
      // as a glitch. Whatever a plugin shows in the scan's place counts too.
      navTargets: () => {
        const targets: THREE.Object3D[] = []
        if (this.mesh?.visible) targets.push(this.mesh)
        if (this.nominalMesh?.visible) targets.push(this.nominalMesh)
        // The map on the reference stands in its place while shown, and the
        // volume regions over it: both can be turned about.
        if (this.referenceMapMesh?.visible) targets.push(this.referenceMapMesh)
        targets.push(...this.volumeLayer.meshes())
        for (const layer of this.layers) targets.push(...(layer.navTargets?.() ?? []))
        return targets
      },
      onPointerDown: (e) => this.handlePointerDown(e),
      // A pan or a pinch beginning under a live brush stroke: the stroke keeps
      // what it took and ends there, rather than being dragged across the part
      // by a hand that has started navigating.
      onMultiTouch: () => this.marking.endGesture(),
      onClick: (x, y, e) => this.handleClick(x, y, modHeld(e)),
      // The stroke and hover queues are what decide whether this frame has
      // anything new to show at all.
      onTick: () => {
        this.marking.drainStroke()
        // Grips held at a size on the screen are scaled to the zoom ahead
        // of the hover pass, which has to find them where they are drawn.
        this.grips.followView()
        this.grips.putAwayWhile(this.marking.gestureArmed())
        this.overlays.setPreviewBrushing(this.marking.gestureArmed())
        // The pointer tests a frame makes skip a scan whose tree is still on
        // its way, rather than run through its every triangle.
        sparingRays(() => this.updateHover())
        this.stepLod()
        // Anything held at a fixed size on screen — the picked-point markers —
        // has to be re-scaled when the zoom changes. A no-op on the frames it
        // has not.
        const pixel = this.viewport.worldPerPixel()
        this.overlays.setPixelScale(pixel)
        this.sections.setPixelScale(pixel)
        // A point's pin stands up the screen, so it follows a turn too.
        this.overlays.followView()
        // Pins on the far side of the part go away as it turns, if asked to;
        // a no-op unless the view moved.
        sparingRays(() => this.overlays.updateProbeOcclusion())
        // The section curves are fat lines sized in pixels and need the
        // canvas's size: the viewport's cached one, since a read of the
        // layout every frame is a forced layout pass after any DOM write.
        const { w, h } = this.viewport.size
        this.sections.setResolution(w, h)
        for (const layer of this.layers) layer.tick?.(w, h)
        // A viewport that follows a sheet re-reads its scale when its own
        // size changes — shown again after being put away, or the window
        // resized — since the scale is millimetres per pixel.
        if (this.sheetFollow && this.viewport.shown && (w !== this.followedSize.w || h !== this.followedSize.h)) {
          this.applyFollow(0)
        }
        this.stepDeflection()
        // What changed on the part since, cut as the section view cuts.
        if (this.clipDirty) {
          this.clipDirty = false
          this.dressClipped()
        }
        // Last, after everything above that may have written a vertex
        // attribute, and before the frame that uploads it.
        this.syncCopies()
      },
      onAfterRender: (w, h) => this.drawGizmo(w, h),
      // What wants frames although nothing is marked yet: the motion of the
      // deviation map, a stroke's positions still queued, and what is drawn
      // on the part waiting to be dressed for the section view's cut. The
      // last two are belt and braces: the tick above has drained the queue
      // and dressed the cut by the time this is asked, and what sets them
      // wakes the loop itself (the marking's wake, invalidate). The motion
      // invalidates every frame it plays as well; it is named here so the
      // loop's reasons to stay up are read in one place. And the scan's
      // light proxy while the view moves (stepLod): it is put back for the
      // whole scan by a frame some time after the camera stops, which the
      // loop must still be running for, however slow its frames.
      keepAwake: () => this.deflectionPlaying() || this.marking.strokePending() || this.clipDirty || this.lodShown !== null,
    })
    this.container = container
    // What a layer draws past the part — a part shown lengthened before the
    // edit is made — the clip range takes in too, or its far end is cut off.
    this.clipSphere.beyond = () => {
      let reach: THREE.Sphere | null = null
      for (const layer of this.layers) {
        const r = layer.reach?.()
        if (!r) continue
        reach = reach ? this.beyondSphere.copy(reach).union(r) : r
      }
      return reach
    }
    this.gizmo = new AxisGizmo()
    this.stage = new DatumStage(this.scene)
    // A material may carry a clip plane of its own — the slice through the
    // part at a sketch plane. Nothing is clipped until one is set.
    this.viewport.renderer.localClippingEnabled = true

    this.partGroup.matrixAutoUpdate = false
    this.scene.add(this.partGroup)
    this.scene.add(this.volumeLayer.group)

    this.marking = new SurfaceMarking({
      container,
      camera: () => this.viewport.view,
      worldPerPixel: () => this.viewport.worldPerPixel(),
      partGroup: this.partGroup,
      raycaster: this.raycaster,
      regions: this.regions,
      setPickRay: (x, y) => this.setPickRay(x, y),
      mesh: () => this.scanAsMesh(),
      cloud: () => {
        const cloud = this.cloud
        if (!cloud || this.mesh !== cloud.object) return null
        return {
          object: cloud.object,
          grid: this.cloudGridFor(cloud),
          normals: cloud.object.geometry.getAttribute('normal').array as Float32Array,
          spacing: cloud.spacing,
        }
      },
      paintAttr: () => this.paintAttr,
      graphVertex: this.graphVertex,
      setPaintColor: (rgb) => {
        setPaintUniform(this.uPaintColor, rgb)
        this.invalidate()
      },
      invalidate: this.invalidate,
      wake: this.viewport.wake,
      claimDrag: (on) => this.claimDrag('paint', on),
      navigates: (e) => this.viewport.nav.navigates(e),
      requestHover: this.requestHover,
      onPaintChange: (count) => this.onPaintChange?.(count),
    })
    this.pinContainer = container
    this.pinWindowGesture = new ExtremeWindow({
      container,
      navigates: (e) => this.viewport.nav.navigates(e),
      onWindow: (outline, extreme) => this.pinWindow(outline, extreme),
    })
    this.overlays = new Overlays({
      partGroup: this.partGroup,
      modelRadius: () => this.modelRadius,
      invalidate: this.invalidate,
      camera: () => this.viewport.view,
      raycaster: this.raycaster,
      // Only the scan stands between the camera and a pin: the pins are
      // readings on the scan, and the reference is a translucent ghost a pin
      // shows through. A hidden scan hides nothing.
      // The map on the reference stands in for the scan put away under it,
      // and the pins taken off it hide behind it the same way. A cloud is
      // raycast through its own pick (cloudRaycast), whose radius the test
      // allows for.
      occluder: () => (this.mesh?.visible ? this.mesh : this.referenceMapMesh?.visible ? this.referenceMapMesh : null),
      cloudPickRadius: (at) => (this.cloud ? this.cloudPickRadius(this.cloud, this.viewport.worldPerPixelAt(at)) : null),
    })
    this.sections = new SectionOverlay({
      partGroup: this.partGroup,
      modelRadius: () => this.modelRadius,
      modelCenter: () => this.modelCenter(),
      invalidate: this.invalidate,
    })
    this.grips = new ExtendGrips({
      partGroup: this.partGroup,
      raycaster: this.raycaster,
      camera: this.camera,
      worldPerPixel: () => this.viewport.worldPerPixel(),
      canvas: this.viewport.renderer.domElement,
      setPickRay: (x, y) => this.setPickRay(x, y),
      modelRadius: () => this.modelRadius,
      invalidate: this.invalidate,
      claimDrag: (on) => this.claimDrag('handle', on),
      requestHover: this.requestHover,
      onExtendDrag: (side, delta, phase) => this.onExtendDrag?.(side, delta, phase),
      // Only an element's ghost has ends to mark; a section plane's gizmo
      // stands on a sheet that is its own mark, and a plugin's grips are on
      // something of its own.
      onActiveSide: (side) =>
        this.overlays.setPreviewActiveSide(isSectionSide(side) || isPluginSide(side) ? null : side),
      onFieldCommit: (side, value) => this.onGripFieldCommit?.(side, value),
      onFieldClose: () => this.onGripFieldClose?.(),
    })
    this.viewport.renderer.domElement.addEventListener('pointermove', (e) => {
      this.hoverAt = { x: e.clientX, y: e.clientY }
      this.hoverDirty = true
    })
    this.viewport.renderer.domElement.addEventListener('pointerleave', () => {
      this.hoverAt = null
      this.hoverDirty = true
    })
  }

  // The chassis pieces the methods below keep reaching for — one instance
  // each, owned by the viewport.
  private get camera(): THREE.OrthographicCamera {
    return this.viewport.camera
  }
  private get controls() {
    return this.viewport.controls
  }
  private get scene(): THREE.Scene {
    return this.viewport.scene
  }
  private get raycaster(): THREE.Raycaster {
    return this.viewport.raycaster
  }
  private get clipSphere() {
    return this.viewport.clipSphere
  }
  /** A frame is wanted — and whatever asked for it may have put something
   *  on the part for the section view to cut. */
  private invalidate = (): void => {
    this.clipDirty = true
    this.viewport.invalidate()
  }

  /** What is under the cursor is to be looked at again on the next frame —
   *  which the loop may have stopped asking for. */
  private requestHover = (): void => {
    this.hoverDirty = true
    this.viewport.wake()
  }

  /** Swap the pointer-button control scheme (dropdown in the settings dialog). */
  setNavScheme(scheme: ControlScheme): void {
    this.viewport.setNavScheme(scheme)
  }

  /** Draw the view in parallel or in perspective — see Projection. */
  setProjection(projection: Projection): void {
    this.viewport.setProjection(projection)
  }

  /**
   * Swap the colour scheme (dropdown in the settings dialog): stage, lights, the
   * finish the parts are seen under, and the colours of everything that is not
   * itself a reading.
   *
   * Element tints, the deviation ramp and the unmeasured grey of a map are left
   * exactly where they are. They are what has been measured, and a measurement
   * that changed colour with the lighting would be worth nothing.
   */
  setViewTheme(theme: ViewTheme): void {
    this.theme = theme
    this.viewport.setTheme(theme)
    this.marking.setTheme(theme)
    this.pinWindowGesture.setTheme(theme)
    this.overlays.setTheme(theme)
    if (this.extendHandles?.fit) this.setExtendHandles(this.extendHandles.fit, this.extendHandles.color)
    this.backface.uBackfaceColor.value.setHex(theme.backface)
    this.referenceBackface.uBackfaceColor.value.setHex(theme.backface)
    setSurfaceColor(this.uSurfaceColor.value, theme)
    if (this.regions.setBaseColor(theme.surface)) this.surfaceRepainted()
    // The layout waiting out of sight is flagged when it comes back.
    this.other?.regions.setBaseColor(theme.surface)
    const scanMesh = this.scanAsMesh()
    if (scanMesh) applyFinish(scanMesh.material as THREE.MeshStandardMaterial, theme)
    // The caps wear the finish of the scheme, and a tool's the surface colour.
    this.updateCaps()
    if (this.nominalMesh) {
      const material = this.nominalMesh.material as THREE.MeshStandardMaterial
      material.color.setHex(theme.nominal)
      applyFinish(material, theme)
    }
    for (const layer of this.layers) layer.themeChanged?.(theme)
    this.invalidate()
  }

  /** This viewport as the scan half of the deviation split view (cameraLink.ts).
   *  The pose travels in world coordinates, which are the reference's — the fit
   *  carries the scan into them, so one camera between the halves is what puts a
   *  feature and its counterpart in the same place on both screens. */
  viewLink(): LinkedView {
    return this.viewport.viewLink()
  }

  /** With the brush armed, a plain press starts a stroke or a marquee; a grip
   *  under the cursor takes the plain left-drag — the navigator has stepped
   *  aside for both. While a marking gesture is live the grips never get a
   *  look-in: that one asked first. */
  private handlePointerDown(e: PointerEvent): boolean {
    // The gizmo corner is a button before it is anything else: tested here
    // rather than read off the hover, because a finger has no hover.
    if (e.button === 0 && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
      const axis = this.gizmoAt(e.clientX, e.clientY)
      if (axis !== null) {
        this.viewAlong(axis)
        return true
      }
    }
    if (this.marking.pointerGesture() !== null) return this.marking.handlePointerDown(e)
    if (this.pinWindowGesture.handlePointerDown(e)) {
      this.viewport.nav.yieldPress()
      return true
    }
    if (this.grips.handlePointerDown(e)) return true
    for (const layer of this.sortedLayers()) if (layer.pointerDown?.(e)) return true
    return false
  }

  /** The gizmo arrow under a client point, if any. */
  private gizmoAt(clientX: number, clientY: number): GizmoAxis | null {
    const rect = this.viewport.canvasRect()
    return this.gizmo.hitTest(clientX - rect.left, clientY - rect.top)
  }

  /** Look down a gizmo arrow: the view from the positive end of that axis,
   *  or, when the camera is already there, from the negative end — so a
   *  second click on the same arrow turns the part over. */
  viewAlong(axis: GizmoAxis): void {
    const [near, far]: [StandardView, StandardView] =
      axis === 'x' ? ['right', 'left'] : axis === 'y' ? ['rear', 'front'] : ['top', 'bottom']
    const dir = new THREE.Vector3().subVectors(this.camera.position, this.controls.target).normalize()
    const there = dir.dot(STANDARD_VIEWS[near].dir) > 0.999
    this.viewFrom(there ? far : near)
  }

  /** The layers in their order — see sceneLayers.ts. */
  private sortedLayers(): SceneLayer[] {
    return [...this.layers].sort((a, b) => a.order - b.order)
  }

  /** What a click is offered to, in order: the layers' picks, and the
   *  viewport's own — a measured element while element picking is on, then
   *  a coordinate plane on offer. An element comes before a plane: the planes
   *  are drawn through the part and would otherwise take every click on
   *  whatever lies behind them. */
  private clickSteps(): ((x: number, y: number, additive: boolean) => boolean)[] {
    const steps: { order: number; click: (x: number, y: number, additive: boolean) => boolean }[] = [
      {
        order: LAYER_ORDER.elements,
        click: (x, y) => {
          if (!this.elementPickEnabled) return false
          const id = this.elementAt(x, y)
          if (id === null) return false
          this.onElementPick?.(id, x, y)
          return true
        },
      },
      {
        order: LAYER_ORDER.worldPlanes,
        click: (x, y) => {
          const plane = this.worldPlaneAt(x, y)
          if (plane === null) return false
          this.onWorldPlanePick?.(plane)
          return true
        },
      },
      ...this.layers.flatMap((layer) => (layer.click ? [{ order: layer.order, click: layer.click }] : [])),
    ]
    return steps.sort((a, b) => a.order - b.order).map((step) => step.click)
  }

  /** A click that survived the drag threshold: whatever of the layers' and
   *  the viewport's own takes it, else a surface pick. */
  private handleClick(x: number, y: number, ctrlKey = false): void {
    // What the arrow keys stepped to under the cursor takes the click first.
    const stepped = this.cyclingLayer({ x, y })
    if (stepped?.click?.(x, y, ctrlKey)) return
    for (const click of this.clickSteps()) if (click(x, y, ctrlKey)) return
    // Nothing selectable was there: the scan, or empty space.
    if (!ctrlKey) for (const layer of this.layers) layer.clickedAway?.(x, y)
    const hit = this.pickShown(x, y)
    if (hit) this.onPick?.({ ...hit, ctrlKey })
  }

  /** What lights under the cursor, in order: the layers' and the viewport's
   *  own — the grips, which never light while a marking gesture is armed
   *  (both plain drags are the brush's then), and a measured element on
   *  offer. */
  private hoverSteps(): { covers: boolean; layer?: SceneLayer; hover: (at: { x: number; y: number } | null, covered: boolean) => boolean }[] {
    const steps: { order: number; covers: boolean; layer?: SceneLayer; hover: (at: { x: number; y: number } | null, covered: boolean) => boolean }[] = [
      {
        order: LAYER_ORDER.grips,
        covers: true,
        hover: (at, covered) => {
          this.grips.updateHover(covered ? null : at, this.marking.gestureArmed())
          return this.grips.isHovered()
        },
      },
      { order: LAYER_ORDER.elements, covers: false, hover: (at, covered) => this.hoverElement(covered ? null : at) },
      ...this.layers.flatMap((layer) => (layer.hover ? [{ order: layer.order, covers: Boolean(layer.covers), layer, hover: layer.hover }] : [])),
    ]
    return steps.sort((a, b) => a.order - b.order)
  }

  /** The layer holding a step the arrow keys took under the cursor at
   *  `at`, if one does — see SceneLayer.cycling. */
  private cyclingLayer(at: { x: number; y: number } | null): SceneLayer | null {
    return this.layers.find((layer) => layer.cycling?.(at)) ?? null
  }

  /**
   * The arrow keys over the part: step to the next of what lies under the
   * cursor — the face behind the one in front, the edge behind a body, a
   * body behind another — or back, as CAD's "select other" does. The
   * layers are asked in their order; the first that has more than one thing
   * there takes the step. True when one did.
   */
  cycleUnderCursor(step: 1 | -1): boolean {
    const at = this.hoverAt
    if (!at) return false
    // A measured element before the layer would take the click: the
    // layer's first is then a step behind it, not the start.
    const element = this.elementPickEnabled && this.elementAt(at.x, at.y) !== null
    const layers = [...this.layers].sort((a, b) => a.order - b.order)
    for (const layer of layers) {
      if (!layer.cycle) continue
      const behind = (this.hoverCovered.get(layer) ?? false) || (element && LAYER_ORDER.elements < layer.order)
      if (layer.cycle(at, step, behind)) {
        this.hoverDirty = true
        this.invalidate()
        return true
      }
    }
    return false
  }

  /** An element on offer lights under the cursor the way a sketch region
   *  does, so the part says what a click would take. */
  private hoverElement(at: { x: number; y: number } | null): boolean {
    if (this.elementHoverLights) {
      const id = at && this.elementPickEnabled ? this.elementAt(at.x, at.y) : null
      if (id !== this.hoveredElement) {
        this.hoveredElement = id
        this.applyElementHighlight()
        // Off an element onto a coordinate plane: that one keeps the pointer.
        this.viewport.renderer.domElement.style.cursor =
          id !== null || this.sections.worldPlaneLit() ? 'pointer' : ''
      }
    } else if (this.hoveredElement !== null) {
      this.hoveredElement = null
      this.applyElementHighlight()
    }
    return false
  }

  /** One pointer test per frame, and only when the answer could have changed:
   *  the hover readout when a map is showing, the brush footprint when the
   *  brush is armed. A mouse can emit hundreds of moves a second and only the
   *  last of them is on screen.
   *
   *  None while a drag turns, pans or zooms the view: what was lit goes out
   *  at its first move, and the cursor is tested again where the drag ends.
   *  Lit along the way, a face or an edge would flicker past under a cursor
   *  that is steering the camera, not pointing at anything — and the test,
   *  several rays a frame over everything pickable, would be paid on every
   *  frame of the turn. */
  private updateHover(): void {
    if (this.viewport.navigating()) {
      if (!this.hoverHeld) {
        this.hoverHeld = true
        this.hoverUnder(null)
      }
      return
    }
    if (this.hoverHeld) {
      this.hoverHeld = false
      this.hoverDirty = true
    }
    if (!this.hoverDirty) return
    this.hoverDirty = false
    this.hoverUnder(this.hoverAt)
  }

  /** Light what is under a client point — or, with null, nothing. */
  private hoverUnder(at: { x: number; y: number } | null): void {
    // The gizmo's arrows light under the cursor and take the plain left-drag
    // off the camera while one is under it, the way the grips do: a press on
    // an arrow is a click on a button, not the start of an orbit.
    const axis = at ? this.gizmoAt(at.x, at.y) : null
    if (this.gizmo.setHovered(axis)) {
      this.viewport.renderer.domElement.style.cursor = axis !== null ? 'pointer' : ''
      this.claimDrag('gizmo', axis !== null)
      this.invalidate()
    }
    // A coordinate plane on offer lights under the cursor the way an element
    // does — except under the gizmo corner, which is a button first, and
    // where an element is: that one would take the click.
    const plane = at && axis === null ? this.worldPlaneUnder(at.x, at.y) : null
    if (this.sections.setHoveredWorldPlane(plane)) {
      this.viewport.renderer.domElement.style.cursor = plane !== null ? 'pointer' : ''
    }
    if (this.marking.armed()) this.marking.updateBrushRing(at)
    // Then everything that lights under the cursor, in order: what lights
    // covers what comes after it where it says so — a grip, or a sketch
    // region, over what lies behind — and nothing lights under the gizmo
    // corner, which is a button first.
    let covered = axis !== null
    // While a part's tree is still on its way the frame's rays skip it (see
    // bvh.ts sparingRays), and it would hide nothing behind it: an element
    // or a face of a layer's would light through the part. Nothing lights
    // until the tree lands and the cursor is looked at again.
    const over = this.partTreeAwaited() ? null : at
    // A step the arrow keys took lights alone: every other layer is covered.
    const stepped = this.cyclingLayer(over)
    for (const step of this.hoverSteps()) {
      const under = stepped ? step.layer !== stepped : covered
      if (step.layer) this.hoverCovered.set(step.layer, under)
      if (step.hover(over, under) && step.covers) covered = true
    }
    if (!this.hoverEnabled) return
    const hit = over ? this.pickShown(over.x, over.y) : null
    // Silence is worth reporting once, not every frame the cursor spends off
    // the part.
    if (!hit && !this.hoverWasHit) return
    this.hoverWasHit = hit !== null
    this.onHover?.(hit)
  }

  /** Whether a part on the stage — the scan, or a reference shown — is
   *  still waiting for its tree from off the thread. */
  private partTreeAwaited(): boolean {
    const scan = this.mesh?.geometry as THREE.BufferGeometry | undefined
    const reference = this.nominalMesh?.visible ? (this.nominalMesh.geometry as THREE.BufferGeometry) : undefined
    const mapped = this.referenceMapMesh?.visible ? (this.referenceMapMesh.geometry as THREE.BufferGeometry) : undefined
    return Boolean((scan && treeAwaited(scan)) || (reference && treeAwaited(reference)) || (mapped && treeAwaited(mapped)))
  }

  setHoverEnabled(enabled: boolean): void {
    if (this.hoverEnabled === enabled) return
    this.hoverEnabled = enabled
    this.hoverDirty = true
    this.invalidate()
    if (!enabled && this.hoverWasHit) {
      this.hoverWasHit = false
      this.onHover?.(null)
    }
  }

  /** Replace the displayed mesh. Synchronous and heavy (includes the BVH
   *  build where no worker builds it — see boundsTreeFrom) — callers should
   *  show a status message and yield a frame first.
   *  `copyOf` names the scan vertex behind each render vertex past the
   *  scan's own — the copies its sharp edges were split into for shading. */
  setMesh(
    positions: Float32Array,
    indices: Uint32Array,
    normals: Float32Array,
    wireSlots?: Uint8Array,
    copyOf: Uint32Array = new Uint32Array(0),
    surface: Uint8Array | null = null,
  ): void {
    this.prepareMesh(positions, indices, normals, wireSlots, copyOf, surface).commit()
  }

  /** Allocate and index a replacement before releasing the current mesh.
   *  `surface` is the part's own colour at each of the scan's vertices,
   *  sRGB bytes — a textured scan's — worn by bare surface. `cloud` makes
   *  it a point cloud with that typical spacing: drawn as splats (see
   *  cloudLayer.ts), with no triangles and so no tree. */
  prepareMesh(
    positions: Float32Array,
    indices: Uint32Array,
    normals: Float32Array,
    wireSlots?: Uint8Array,
    copyOf: Uint32Array = new Uint32Array(0),
    surface: Uint8Array | null = null,
    cloud?: { spacing: number },
  ): { commit(): void; dispose(): void } {
    if (cloud) return this.prepareCloud(positions, normals, cloud.spacing, surface)
    const geometry = new THREE.BufferGeometry()
    const { colors, paint, tint } = this.layOutScan(
      geometry,
      positions,
      indices,
      normals,
      wireSlots,
      copyOf,
      null,
      false,
      surface,
    )
    // A scan's tree is the longest single task in opening it: built in the
    // worker once the part is in place, where the app has wired one — the
    // part is on screen and turns meanwhile — and here otherwise.
    const offThread = this.boundsTreeFrom
    if (!offThread) {
      try { geometry.computeBoundsTree() } catch (e) { geometry.dispose(); throw e }
    }
    const axis = principalAxis(positions)

    // Scans have holes; double-sided rendering keeps interior surfaces
    // visible instead of culling them to black.
    const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
    })
    applyFinish(material, this.theme)
    patchScanShader(material, { backface: this.backface, paintColor: this.uPaintColor, surfaceColor: this.uSurfaceColor, surfaceOwn: this.uSurfaceOwn, deflect: this.uDeflect, wire: this.wire })
    setSurfaceOpacity(material, this.scanOpacity())
    const mesh = new THREE.Mesh(geometry, material)
    // The geometry under the mesh changes hands (an edited copy, a resplit),
    // so whether it has colours of its own is asked as it is drawn.
    mesh.onBeforeRender = () => {
      this.uSurfaceOwn.value = this.showScanColors && mesh.geometry.getAttribute('surface') ? 1 : 0
    }
    return preparedHandle(geometry, material, 'scan', () => {
      this.disposeMesh()
      this.setPreview(null)
      this.mesh = mesh
      this.adoptScanLayout(geometry, copyOf)
      this.partGroup.add(this.mesh)
      this.applySlice()
      // A new scan is not aligned to anything yet, and nothing is being
      // previewed on it.
      this.previewMatrix.identity()
      this.setAlignment(null)
      this.regions.attach(colors, paint, tint, this.scanVertices, copyOf)

      this.modelRadius = Math.max(
        geometry.boundingBox!.min.distanceTo(geometry.boundingBox!.max) / 2,
        1e-4,
      )
      this.scanAxis = axis
      this.syncStage()
      this.frameCamera(geometry.boundingBox!, this.scanAxis)
      // Asked for before the closed shells, which only a cut needs: a pick
      // needs the tree.
      if (offThread) this.treeFrom(offThread, geometry)
      this.primeClosedShells('scan', geometry)
      this.warmPrograms()
    })
  }

  /** A point cloud in the scan's place — prepareMesh's other half. Laid
   *  out with the scan's own attributes, so the regions, the marking and
   *  the maps write to it as to a mesh; not raycast (see cloudLayer.ts). */
  private prepareCloud(
    positions: Float32Array,
    normals: Float32Array,
    spacing: number,
    surface: Uint8Array | null,
  ): { commit(): void; dispose(): void } {
    const layer = new CloudLayer(positions, normals, spacing, {
      paintColor: this.uPaintColor,
      surfaceColor: this.uSurfaceColor,
      surfaceOwn: this.uSurfaceOwn,
      deflect: this.uDeflect,
    })
    const points = layer.object
    points.raycast = (raycaster, out) => this.cloudRaycast(raycaster, out)
    const geometry = points.geometry
    const none = new Uint32Array(0)
    const { colors, paint, tint } = this.layOutScan(geometry, positions, none, normals, undefined, none, null, false, surface)
    const axis = principalAxis(positions)
    layer.setOpacity(this.scanOpacity())
    const own = points.onBeforeRender
    points.onBeforeRender = (...args) => {
      own.apply(points, args)
      this.uSurfaceOwn.value = this.showScanColors && points.geometry.getAttribute('surface') ? 1 : 0
    }
    return preparedHandle(geometry, points.material as THREE.Material, 'scan', () => {
      this.disposeMesh()
      this.setPreview(null)
      this.mesh = points
      this.cloud = layer
      this.cloudGrid = null
      this.cloudGridFor(layer) // built now, not on the first hover
      this.adoptScanLayout(geometry, none)
      this.partGroup.add(points)
      this.applySlice()
      this.previewMatrix.identity()
      this.setAlignment(null)
      this.regions.attach(colors, paint, tint, this.scanVertices)
      this.modelRadius = Math.max(geometry.boundingBox!.min.distanceTo(geometry.boundingBox!.max) / 2, 1e-4)
      this.scanAxis = axis
      this.frameCamera(geometry.boundingBox!, this.scanAxis)
      this.warmPrograms()
    })
  }

  /** Have a part's tree built off the thread (see bvh.ts treeOffThread), and
   *  when it lands, look again at what the frames skipped while it was out:
   *  what is under the cursor, and the pins' line of sight. The loop may be
   *  asleep by then. */
  private treeFrom(build: NonNullable<SceneManager['boundsTreeFrom']>, geometry: THREE.BufferGeometry): void {
    treeOffThread(geometry, build, () => {
      this.overlays.retestOcclusion()
      this.requestHover()
      // A stroke laid while it was out is laid now.
      this.marking.treeLanded()
      this.invalidate()
      for (const heard of this.treeHeard) heard()
    })
  }

  /**
   * Fill a geometry with the scan's arrays and fresh colour, tint and paint
   * buffers, sized to the render vertex count. `keep` is the previous
   * buffers when the same scan is being laid out again: their first
   * `scanVertices` entries — the scan's own vertices — are carried over, and
   * the copies take theirs from them on the next tick.
   */
  private layOutScan(
    geometry: THREE.BufferGeometry,
    positions: Float32Array,
    indices: Uint32Array,
    normals: Float32Array,
    wireSlots: Uint8Array | undefined,
    copyOf: Uint32Array,
    keep: { colors: Uint8Array; paint: Uint8Array; tint: Uint8Array } | null,
    adopt = true,
    surface: Uint8Array | null = null,
  ): { colors: Uint8Array; paint: Uint8Array; tint: Uint8Array } {
    const vertexCount = positions.length / 3
    const own = vertexCount - copyOf.length
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
    // The part's own colours, the copies wearing their vertex's.
    if (surface && surface.length === own * 3) {
      const rgb = new Uint8Array(vertexCount * 3)
      rgb.set(surface)
      for (let i = 0; i < copyOf.length; i++) {
        const from = copyOf[i] * 3
        const to = (own + i) * 3
        rgb[to] = surface[from]
        rgb[to + 1] = surface[from + 1]
        rgb[to + 2] = surface[from + 2]
      }
      geometry.setAttribute('surface', new THREE.BufferAttribute(rgb, 3, true))
    } else geometry.deleteAttribute('surface')
    const colors = new Uint8Array(vertexCount * 3)
    if (keep) colors.set(keep.colors.subarray(0, own * 3))
    else {
      const base = this.theme.surface
      for (let i = 0; i < vertexCount; i++) {
        colors[i * 3] = base[0]
        colors[i * 3 + 1] = base[1]
        colors[i * 3 + 2] = base[2]
      }
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3, true))
    const tint = new Uint8Array(vertexCount)
    if (keep) tint.set(keep.tint.subarray(0, own))
    geometry.setAttribute('tint', new THREE.BufferAttribute(tint, 1))
    const paint = new Uint8Array(vertexCount)
    if (keep) paint.set(keep.paint.subarray(0, own))
    geometry.setAttribute('paint', new THREE.BufferAttribute(paint, 1))
    // The corner slots the mesh mode draws the edges from. Without them the
    // shader sees one slot everywhere and draws no edges, and nothing else
    // minds.
    if (wireSlots) geometry.setAttribute('wireSlot', new THREE.BufferAttribute(wireSlots, 1))
    else geometry.deleteAttribute('wireSlot')
    // A cloud has no triangles, and an empty index would draw no points.
    geometry.setIndex(indices.length > 0 ? new THREE.BufferAttribute(indices, 1) : null)
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    if (adopt) this.adoptScanLayout(geometry, copyOf)
    return { colors, paint, tint }
  }

  private adoptScanLayout(geometry: THREE.BufferGeometry, copyOf: Uint32Array): void {
    this.colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute
    this.tintAttr = geometry.getAttribute('tint') as THREE.BufferAttribute
    this.paintAttr = geometry.getAttribute('paint') as THREE.BufferAttribute
    this.scanVertices = geometry.getAttribute('position').count - copyOf.length
    this.copyOf = copyOf
    // Whatever the copies held is gone with the old arrays; the first tick
    // fills them from their vertices.
    this.synced = { color: -1, tint: -1, paint: -1 }
  }

  /**
   * The same scan, laid out again with its sharp edges split differently —
   * the shading setting changed under it. The mesh, its material and the
   * geometry object stay, so every view sharing the geometry (the split
   * view, the point picker) sees the new arrays on its next frame; only the
   * GPU buffers are let go — dispose() is just that event, and the renderer
   * uploads afresh. Ownership, the deviation map and the marking are keyed
   * by the scan's own vertices and carry straight across.
   */
  resplitScan(
    positions: Float32Array,
    indices: Uint32Array,
    normals: Float32Array,
    wireSlots: Uint8Array | undefined,
    copyOf: Uint32Array,
  ): void {
    // Laid out on the scan: the copy, if it is showing, steps aside for it.
    const shown = this.editedShown
    if (shown) this.swapSlots()
    try {
      this.resplitShown(positions, indices, normals, wireSlots, copyOf)
    } finally {
      if (shown) this.swapSlots()
    }
  }

  /** The edited copy's render geometry laid out again — its sharp edges
   *  split as the setting now says — as resplitScan lays out the scan's,
   *  whether the copy is on screen or waiting. Nothing without a copy. */
  resplitEdited(
    positions: Float32Array,
    indices: Uint32Array,
    normals: Float32Array,
    wireSlots: Uint8Array | undefined,
    copyOf: Uint32Array,
  ): void {
    const shown = this.editedShown
    if (!shown && !this.other) return
    if (!shown) this.swapSlots()
    try {
      this.resplitShown(positions, indices, normals, wireSlots, copyOf)
    } finally {
      if (!shown) this.swapSlots()
    }
  }

  private resplitShown(
    positions: Float32Array,
    indices: Uint32Array,
    normals: Float32Array,
    wireSlots: Uint8Array | undefined,
    copyOf: Uint32Array,
  ): void {
    if (!this.mesh || !this.colorAttr || !this.tintAttr || !this.paintAttr) return
    const geometry = this.mesh.geometry as THREE.BufferGeometry
    const keep = {
      colors: this.colorAttr.array as Uint8Array,
      tint: this.tintAttr.array as Uint8Array,
      paint: this.paintAttr.array as Uint8Array,
    }
    const own = geometry.getAttribute('surface')?.array as Uint8Array | undefined
    const surface = own ? own.slice(0, this.scanVertices * 3) : null
    // A tree still on its way is for the layout going: this one builds its
    // own below.
    forgetTree(geometry)
    geometry.disposeBoundsTree?.()
    geometry.dispose()
    const { colors, paint, tint } = this.layOutScan(
      geometry,
      positions,
      indices,
      normals,
      wireSlots,
      copyOf,
      keep,
      true,
      surface,
    )
    this.regions.rebind(colors, paint, tint, this.scanVertices, copyOf)
    // The offsets are the scan's own, laid out again over the new copies.
    // A buffer kept at rest is the old layout's, and the geometry was just
    // disposed: it goes, and the next play lays a new one.
    if (this.deflection?.geometry === geometry) this.layOutDeflection()
    else geometry.deleteAttribute('deflect')
    geometry.computeBoundsTree()
    // The tree is here at once: strokes held for the one that was on its way
    // are laid on it now rather than at the next dab.
    this.marking.treeLanded()
    // A cap over the closed shells alone is cut from the old triangles.
    this.applySlice()
    this.invalidate()
  }

  /** How many vertices the scan itself has — the render arrays may carry
   *  shading copies past this many; see core/geometry/crease.ts. */
  scanVertexCount(): number {
    return this.editedShown && this.other ? this.other.scanVertices : this.scanVertices
  }

  /** The scan's own vertex behind a render index: a corner split for sharp
   *  shading names a copy, and every region, field and marking is keyed by
   *  the vertex it was cut from. */
  private graphVertex = (v: number): number =>
    v < this.scanVertices ? v : this.copyOf[v - this.scanVertices]

  /**
   * Bring the shading copies level with their vertices. Colour, tint and
   * paint are written per scan vertex by everything that paints the surface
   * — none of which knows about the copies — so the copies take their values
   * here, once per frame that changed an attribute (its version moves when
   * a writer flags it), before the renderer uploads it.
   */
  private syncCopies(): void {
    const copies = this.copyOf.length
    if (copies === 0) return
    const n = this.scanVertices
    const c = this.copyOf
    const level = (attr: THREE.BufferAttribute | null, key: keyof typeof this.synced, size: 1 | 3) => {
      if (!attr || attr.version === this.synced[key]) return
      const a = attr.array as Uint8Array
      if (size === 1) {
        for (let k = 0; k < copies; k++) a[n + k] = a[c[k]]
      } else {
        for (let k = 0; k < copies; k++) {
          const d = (n + k) * 3, s = c[k] * 3
          a[d] = a[s]
          a[d + 1] = a[s + 1]
          a[d + 2] = a[s + 2]
        }
      }
      this.synced[key] = attr.version
    }
    level(this.colorAttr, 'color', 3)
    level(this.tintAttr, 'tint', 1)
  }

  /** The compositor moved colours: the colour buffer and the tint mask that
   *  goes with it both need uploading — see regionColors. */
  private surfaceRepainted(): void {
    if (this.colorAttr) this.colorAttr.needsUpdate = true
    if (this.tintAttr) this.tintAttr.needsUpdate = true
  }

  /**
   * See through the scan: it goes translucent, so the reference sitting
   * inside it, the fitted elements and the pinned readings show instead of
   * being hidden by the surface in front of them. Picking is untouched — a
   * click still lands on the nearest surface, which is the one the cursor is
   * visibly over.
   */
  setScanSeeThrough(on: boolean): void {
    if (this.scanSeeThrough === on) return
    this.scanSeeThrough = on
    this.dressScanOpacity()
    for (const layer of this.layers) layer.opacityChanged?.(this.scanOpacity())
    // A see-through part is cut but not capped: a solid face would hide what
    // seeing through it is for.
    this.updateCaps()
    this.invalidate()
  }

  /** See through the reference, while it is a solid part — the ghost is
   *  see-through in its own right. */
  setReferenceSeeThrough(on: boolean): void {
    if (this.referenceSeeThrough === on) return
    this.referenceSeeThrough = on
    if (this.nominalMesh) {
      setSurfaceOpacity(this.nominalMesh.material as THREE.MeshStandardMaterial, this.nominalOpacity())
    }
    this.updateCaps()
    this.invalidate()
  }

  /** Show the scan's own colours on bare surface, or the stage's scan
   *  colour — for a scan that has colours. A uniform write. */
  setScanColors(on: boolean): void {
    this.showScanColors = on
    this.invalidate()
  }

  /** Draw the triangle edges on the scan — see surfaceModes.ts. A uniform
   *  write, like the back-face flag. */
  setScanMesh(on: boolean): void {
    this.wire.uWire.value = on ? 1 : 0
    this.invalidate()
  }

  /** And on the reference. */
  setReferenceMesh(on: boolean): void {
    this.referenceWire.uWire.value = on ? 1 : 0
    this.invalidate()
  }

  /** The cloud's splats read their opacity from a uniform of their own. */
  private dressScanOpacity(): void {
    if (this.cloud) this.cloud.setOpacity(this.scanOpacity())
    else if (this.mesh) setSurfaceOpacity(this.mesh.material as THREE.MeshStandardMaterial, this.scanOpacity())
  }

  private scanOpacity(): number {
    return this.scanSeeThrough || this.scanGhost ? SEE_THROUGH_OPACITY : 1
  }

  /** The scan as a see-through reference over something modelled on it:
   *  what is being designed is what is solid, the scan a veil over it that
   *  says where the part still stands proud or shy. Picking is untouched. */
  setScanGhost(on: boolean): void {
    if (this.scanGhost === on) return
    this.scanGhost = on
    this.dressScanOpacity()
    for (const layer of this.layers) layer.opacityChanged?.(this.scanOpacity())
    this.updateCaps()
    this.invalidate()
  }

  /** The ghost is see-through in its own right; the see-through mode only
   *  changes what a solid reference looks like. */
  private nominalOpacity(): number {
    if (this.nominalGhost) return GHOST_OPACITY
    return this.referenceSeeThrough ? SEE_THROUGH_OPACITY : 1
  }

  /** Show which way the scan faces: the far side of every triangle gets a
   *  colour of its own, so holes and flipped normals stop reading as part. */
  setBackfaceTint(on: boolean): void {
    this.backface.uBackfaceTint.value = on ? 1 : 0
    this.invalidate()
  }

  /** And the reference — while it is solid. Through a ghost every far wall
   *  is a back face, and the ghost would read as the warning colour. */
  setReferenceBackfaceTint(on: boolean): void {
    this.referenceBackfaces = on
    this.referenceBackface.uBackfaceTint.value = on && !this.nominalGhost ? 1 : 0
    this.invalidate()
  }

  /** The gizmo, plus the one thing about it the DOM needs to know: how tall a
   *  corner it is taking, so the fit-to-view button can sit exactly above it
   *  at every viewport size. A custom property rather than a React state,
   *  because this is decided per rendered frame and nothing else depends on
   *  it. */
  private drawGizmo(w: number, h: number): void {
    const size = this.gizmo.render(this.viewport.renderer, this.camera, this.controls.target, w, h)
    if (size === this.gizmoCorner) return
    this.gizmoCorner = size
    this.container.style.setProperty('--gizmo-size', `${Math.round(size)}px`)
  }

  /**
   * Bring everything on screen back into the frame, from wherever the camera
   * has wandered to.
   *
   * Only what is actually being shown counts: with the scan switched off it is
   * the reference that has to be fitted, and fitting the pair of them would
   * leave the one being looked at small and off to one side. The datum
   * stage counts too while it is out, because an alignment being set up is read
   * against it.
   */
  fitToView(): void {
    const box = new THREE.Box3()
    const moved = this.movedScanBox()
    if (moved && this.mesh?.visible) box.union(moved)
    if (this.nominalMesh?.visible && this.nominalMesh.geometry.boundingBox) {
      box.union(this.nominalMesh.geometry.boundingBox)
    }
    if (this.stageAligning) {
      const e = this.stage.extent()
      box.union(new THREE.Box3(new THREE.Vector3(-e, -e, -e), new THREE.Vector3(e, e, e)))
    }
    // No scan: what a layer stands in its place is the part, as frameAll
    // has it.
    if (!this.mesh) {
      this.partGroup.updateMatrixWorld(true)
      for (const layer of this.layers) {
        const b = layer.frameBox?.()
        if (b) box.union(b.clone().applyMatrix4(this.partGroup.matrixWorld))
      }
    }
    // Nothing visible to fit — a hidden scan with no reference beside it. The
    // part is still loaded, so fit that rather than doing nothing at all.
    if (box.isEmpty() && moved) box.union(moved)
    if (box.isEmpty()) return
    this.viewport.fitCamera(box)
    this.framedClip.center.copy(this.clipSphere.center)
    this.framedClip.radius = this.clipSphere.radius
  }

  /** Whether the stage draws any surface — the scan (a cloud's points
   *  included), the reference, a layer's body or an element — and not lines and marks alone: a picture
   *  of none is an empty frame. */
  drawsSurface(): boolean {
    let found = false
    this.scene.traverseVisible((o) => {
      if (found) return
      if (o.userData.cloudSurface) {
        const m = (o as THREE.Points).material as THREE.ShaderMaterial
        found = m.visible && (m.uniforms?.uOpacity?.value ?? 1) > 0
        return
      }
      if (!(o as THREE.Mesh).isMesh) return
      const m = (o as THREE.Mesh).material
      found = (Array.isArray(m) ? m : [m]).some((x) => x.visible && x.opacity > 0)
    })
    return found
  }

  /** Turn to one of the standard views — top, front, iso and so on — about
   *  the point the camera is looking at, keeping the zoom. */
  viewFrom(view: StandardView): void {
    this.viewport.viewFrom(view)
  }

  /** The canvas's size on screen, in CSS pixels. */
  /** One frame drawn now — the viewport's tick and, when anything has
   *  changed, its render — for a wait on the stage while the tab is hidden
   *  and the browser draws none (commands' nextFrame). */
  pumpFrame(): void {
    this.viewport.pump()
  }

  /** Have the viewport's next frame asked for now, if its loop had gone to
   *  sleep — ahead of a wait on the browser's next frame (commands'
   *  nextFrame), so the frame waited for is one the stage is drawn in. */
  wakeFrame(): void {
    this.viewport.wake()
  }

  viewSize(): { width: number; height: number } {
    return { width: this.viewport.size.w, height: this.viewport.size.h }
  }

  /** What a picture of the view as it stands spans at `width` × `height`
   *  pixels — the viewport's own shape by default: millimetres across and
   *  down. */
  viewAcross(width?: number, height?: number): [number, number] {
    const size = this.viewSize()
    const link = this.viewport.viewLink()
    return viewAcross(link.extents(), (width ?? size.width) / (height ?? size.height), link.camera.zoom)
  }

  /** The view as it stands as the bytes of a PNG, `width` × `height` pixels
   *  — the canvas's own size by default. See OrthoViewport.capture. */
  async capture(width?: number, height?: number): Promise<Uint8Array> {
    const size = this.viewSize()
    const blob = await this.viewport.capture(Math.round(width ?? size.width), Math.round(height ?? size.height))
    return new Uint8Array(await blob.arrayBuffer())
  }

  /**
   * Follow a 2D sheet laid over this viewport: look at the sheet's plane
   * face on, from the side its normal points to with its V up the screen,
   * with the sheet point under the sheet's screen centre under this one and
   * the sheet's millimetres per pixel as this view's — so a line drawn on
   * the sheet lies exactly on the part beneath it. With `ms` the camera
   * swings there from wherever it was, the way CAD turns to a sketch plane,
   * so it is plain where the plane sits; with 0 it is there at once, or —
   * during a swing — the swing lands there instead. The view the follow
   * starts from is kept, to go back to when the sheet is put away.
   */
  followSheet(frame: SectionFrame, centre: readonly [number, number], unitsPerPx: number, ms = 0): void {
    if (!this.sheetFollow) this.beforeSheet = this.viewport.pose()
    this.sheetFollow = { frame, centre, unitsPerPx }
    this.applyFollow(ms)
  }

  /** The sheet's frame changed under the follow — Align turned it: swing
   *  round to the new frame with the sheet's view as it is. The same frame
   *  asked for again changes nothing but where the swing lands. */
  reframeSheet(frame: SectionFrame, ms = 400): void {
    if (!this.sheetFollow) return
    const same = frameKey(frame) === frameKey(this.sheetFollow.frame)
    this.sheetFollow = { ...this.sheetFollow, frame }
    this.applyFollow(same ? 0 : ms)
  }

  /** The sheet put away: the camera swings back to the view it was
   *  followed from — the part as it was looked at before the sketch, now
   *  with what the sketch made — and is the operator's again. */
  stopFollowingSheet(): void {
    if (!this.sheetFollow) return
    this.sheetFollow = null
    const back = this.beforeSheet
    this.beforeSheet = null
    if (back) this.viewport.animateLook(back.dir, back.up, back.target, 450, back.zoom)
  }

  private applyFollow(ms: number): void {
    const f = this.sheetFollow
    if (!f) return
    // Put away: nothing to size by until it is shown again — the tick
    // applies it then.
    if (!this.viewport.shown) return
    const { w, h } = this.viewport.size
    this.followedSize = { w, h }
    this.partGroup.updateMatrixWorld(true)
    const m = this.partGroup.matrixWorld
    const n = new THREE.Vector3(...f.frame.normal).transformDirection(m)
    const v = new THREE.Vector3(...f.frame.basisV).transformDirection(m)
    const target = new THREE.Vector3(...liftPoint(f.frame, f.centre)).applyMatrix4(m)
    // Millimetres per pixel is (top − bottom) / zoom / height.
    const cam = this.camera
    const zoom = (cam.top - cam.bottom) / (h * f.unitsPerPx)
    if (ms > 0) this.viewport.animateLook(n, v, target, ms, zoom)
    else this.viewport.retarget(n, v, target, zoom)
  }

  /** Whether the camera is still swinging round — see followSheet. */
  turning(): boolean {
    return this.viewport.turning()
  }

  /** Whether the part is cut open — by a tool's slice or the section view.
   *  A plane that misses the part cuts nothing, so this can be false with a
   *  plane set. */
  sliced(): boolean {
    return this.slicePlanes !== null
  }

  /**
   * Cut the part open at a plane for a tool, taking away the half on the
   * side its normal points to — the side the camera faces it from, so the
   * slice is the face in view; null puts the part back together. Nothing is
   * cut where the plane misses the part: a plane beside it would take all or
   * none. The scan is cut, and so is whatever a plugin's layer cuts with it;
   * the elements and the sections are drawn whole, being lines on the part
   * the tool works against. While it is set it stands in front of the
   * section view, which comes back when it goes.
   */
  setSlicePlane(frame: SectionFrame | null): void {
    this.slice = frame
    this.applySlice()
  }

  /** The colour the cut face is filled with, flat and unlit — for a face
   *  something is drawn over: a lit cap seen face on comes out near white,
   *  which no line reads against. Null for the surface's own colour, lit. */
  setSliceCapColor(color: number | null): void {
    if (this.sliceCapColor === color) return
    this.sliceCapColor = color
    if (this.slice) this.applySlice()
  }

  /** Whether the part is closed where it is cut open — on by default; off
   *  for a cut whose cap is drawn by something else, or left open. */
  setSliceCapped(on: boolean): void {
    if (this.sliceCapped === on) return
    this.sliceCapped = on
    if (this.slice) this.applySlice()
  }

  /**
   * The operator's section view: everything on the stage cut open at a
   * plane to see inside — the scan, the reference, the elements, the
   * sections, the pins and their labels, and whatever a plugin's layer cuts
   * with them — taking away the half `frame`'s normal points to. A part is
   * closed where it is cut only where it is closed itself: the shells of it
   * that have no hole get a cap in its cut colour, and an open scan stays a
   * shell looked into. A see-through part is cut but never capped.
   *
   * `frame` is in the scan's frame, like a section's; `gizmo` is the frame
   * the plane's gizmo stands on — its arrow along the direction the offset
   * counts positive in, whichever half is taken away — or null for none. A
   * section being made keeps the gizmo while it is open, and a tool's slice
   * stands in front of the whole view while one is set. Null puts the parts
   * back together.
   */
  setSectionView(frame: SectionFrame | null, gizmo: SectionFrame | null = null, color = '#2e6fd0'): void {
    this.sectionView = frame
    this.viewHandles = frame && gizmo ? { frame: gizmo, color } : null
    this.applyPlaneHandles()
    this.applySlice()
  }

  /** The plane the section view cuts at, in world coordinates — for another
   *  viewport showing the same parts — or null while it cuts nothing. */
  sectionClip(): THREE.Plane | null {
    return this.sectioned ? this.clipPlane : null
  }

  /** The middle of what is on the stage, in the scan's frame: the scan's,
   *  or with no scan the reference's and whatever a layer stands in its
   *  place — what the section view lays a coordinate plane through. */
  stageCentre(): Vec3 {
    if (this.mesh) return this.modelCenter()
    const box = this.cutBox()
    if (!box) return [0, 0, 0]
    this.partGroup.updateMatrixWorld(true)
    const c = box.getCenter(new THREE.Vector3()).applyMatrix4(new THREE.Matrix4().copy(this.partGroup.matrixWorld).invert())
    return [c.x, c.y, c.z]
  }

  /** Which way the camera looks, as a unit vector in the scan's frame. */
  viewDirection(): Vec3 {
    const dir = new THREE.Vector3().subVectors(this.controls.target, this.camera.position)
    this.partGroup.updateMatrixWorld(true)
    const toPart = new THREE.Matrix4().copy(this.partGroup.matrixWorld).invert()
    dir.transformDirection(toPart)
    return [dir.x, dir.y, dir.z]
  }

  /** The gizmo a section plane wears: the one being made's while one is
   *  open, the section view's otherwise. */
  private applyPlaneHandles(): void {
    const h = this.draftHandles ?? this.viewHandles
    this.grips.setPlaneHandles(h?.frame ?? null, h?.color ?? '#ffffff', this.draftHandles?.slides ?? true)
  }

  /** Lay the cut where the tool's slice or the section view puts it, and
   *  dress everything it cuts. */
  private applySlice(): void {
    const tool = this.slice
    const frame = tool ?? this.sectionView
    let planes: THREE.Plane[] | null = null
    if (frame) {
      this.partGroup.updateMatrixWorld(true)
      const m = this.partGroup.matrixWorld
      const n = new THREE.Vector3(...frame.normal).transformDirection(m)
      const o = new THREE.Vector3(...frame.origin).applyMatrix4(m)
      // Kept: what lies behind the plane, seen from its normal's side. Moved
      // in place — every clipped material holds this one plane.
      this.clipPlane.setFromNormalAndCoplanarPoint(n.negate(), o)
      const box = tool ? this.toolCutBox() : this.cutBox()
      if (box && box.intersectsPlane(this.clipPlane)) planes = this.clipList
    }
    const sectioned = planes !== null && !tool
    this.slicePlanes = planes
    this.sectioned = sectioned
    // Dressed only when that changes: the plane itself moves in place.
    const dress = (mesh: THREE.Mesh | THREE.Points | null, by: THREE.Plane[] | null) => {
      if (!mesh) return
      const material = mesh.material as THREE.Material
      if (material.clippingPlanes === by) return
      material.clippingPlanes = by
      material.needsUpdate = true
    }
    dress(this.mesh, planes)
    dress(this.nominalMesh, sectioned ? planes : null)
    // The map on the reference and the volume regions are the reference's
    // and cut with it (issue 34).
    dress(this.referenceMapMesh, sectioned ? planes : null)
    this.volumeLayer.setClipping(sectioned ? planes : null)
    for (const layer of this.layers) layer.clippingChanged?.(planes, sectioned)
    this.updateCaps()
    // The labels and the pins on the side cut away go with it.
    this.clipDirty = true
    this.overlays.retestOcclusion()
    this.invalidate()
  }

  /** What a tool's slice can cut, in world coordinates: the scan wherever it
   *  is held, and what the layers draw — a plane through a part modelled
   *  with no scan, or past the scan's end, cuts that part. Null with
   *  nothing on the stage. */
  private toolCutBox(): THREE.Box3 | null {
    const box = new THREE.Box3()
    const scan = this.movedScanBox()
    if (scan) box.union(scan)
    this.partGroup.updateMatrixWorld(true)
    for (const layer of this.layers) {
      const b = layer.frameBox?.()
      if (b) box.union(b.clone().applyMatrix4(this.partGroup.matrixWorld))
    }
    return box.isEmpty() ? null : box
  }

  /** What the section view can cut, in world coordinates: the scan wherever
   *  it is held, the reference, and with no scan whatever a layer stands in
   *  its place. Null with nothing on the stage. */
  private cutBox(): THREE.Box3 | null {
    const box = new THREE.Box3()
    const scan = this.movedScanBox()
    if (scan) box.union(scan)
    const reference = (this.nominalMesh?.geometry as THREE.BufferGeometry | undefined)?.boundingBox
    if (reference) box.union(reference)
    if (!this.mesh) {
      this.partGroup.updateMatrixWorld(true)
      for (const layer of this.layers) {
        const b = layer.frameBox?.()
        if (b) box.union(b.clone().applyMatrix4(this.partGroup.matrixWorld))
      }
    }
    return box.isEmpty() ? null : box
  }

  /**
   * Close what the cut opens: for a tool's slice, the scan as the tool asks
   * (see setSliceCapped); for the section view, the closed shells of the
   * scan and of the reference, each in its own cut colour, while it is
   * drawn solid. A cap is kept while what it is cut from stays the same —
   * a move of the plane only lays its sheet on the plane again.
   */
  private updateCaps(): void {
    const planes = this.slicePlanes
    const tool = this.slice !== null
    const want = (mesh: THREE.Mesh | null, slot: number, solid: boolean): CapWish | null => {
      if (!planes || !mesh) return null
      // A tool's cap is the tool's to ask for, see-through scan or not.
      if (tool) {
        if (slot !== CAP_SLOT.scan || !this.sliceCapped) return null
        return { mesh, slot, color: this.sliceCapColor, flat: this.sliceCapColor !== null, closed: null }
      }
      if (!solid) return null
      const closed = closedPartOf(mesh.geometry as THREE.BufferGeometry)
      if (closed.count === 0) return null
      return { mesh, slot, color: cutColor(slot), flat: true, closed }
    }
    // A cloud has no inside to close: it is cut, never capped.
    this.scanCap = this.keepCap(this.scanCap, want(this.scanAsMesh(), CAP_SLOT.scan, this.scanOpacity() === 1))
    this.referenceCap = this.keepCap(
      this.referenceCap,
      want(this.nominalMesh, CAP_SLOT.reference, this.sectioned && this.nominalOpacity() === 1),
    )
    // The sheets on the plane as it now stands, wide enough to cross the
    // whole part.
    const across = (held: HeldCap | null, box: THREE.Box3 | null | undefined) => {
      if (held && box) held.cap.place(box.getCenter(new THREE.Vector3()), (box.min.distanceTo(box.max) / 2) * 1.3)
    }
    across(this.scanCap, this.movedScanBox())
    across(this.referenceCap, (this.nominalMesh?.geometry as THREE.BufferGeometry | undefined)?.boundingBox)
  }

  /** The cap in hand if it is still the one wanted, a new one if not. */
  private keepCap(held: HeldCap | null, wish: CapWish | null): HeldCap | null {
    const same =
      held !== null &&
      wish !== null &&
      held.wish.mesh === wish.mesh &&
      held.geometry === wish.mesh.geometry &&
      held.index === (wish.mesh.geometry as THREE.BufferGeometry).getIndex() &&
      held.wish.color === wish.color &&
      held.wish.flat === wish.flat &&
      held.wish.closed === wish.closed &&
      held.theme === this.theme
    if (same) return held
    held?.cap.dispose()
    if (!wish) return null
    const cap = new SliceCap(wish.mesh, this.clipList, this.capGeometry, {
      slot: wish.slot,
      color: wish.color,
      flat: wish.flat,
      theme: this.theme,
      closed: wish.closed ?? undefined,
    })
    const geometry = wish.mesh.geometry as THREE.BufferGeometry
    return { cap, wish, geometry, index: geometry.getIndex(), theme: this.theme }
  }

  /**
   * Compile, in idle time, the programs a tap would otherwise compile in its
   * own frame: the scan and the reference cut by the section view and seen
   * through, the cap that closes a cut, the gizmo on the plane, and the map
   * on the reference. A program is linked the first time something is drawn
   * with it — hundreds of milliseconds on a phone for the six the section
   * view's first tap used to ask for — and three.js keeps it for as long as
   * a material that used it lives, so each is drawn once here with a
   * material of the same make, which is then kept (warmKeepers) for the
   * live ones to find the program in the cache when their turn comes.
   *
   * three.js's own compile() does not do: it never sets the clipping state,
   * so a cut material's program is not among what it compiles. Here each is
   * really drawn, a corner-less triangle in a one-pixel scissor, into a
   * throwaway scene. A program is chosen by the scene as well as by the
   * material — the lights, by kind and number, the fog, the environment —
   * so the throwaway scene is given copies of the stage's lights and the
   * same fog and environment: drawing the stage itself instead would draw
   * the whole scan again for each program. The renderer is the stage's, so
   * its clipping, tone mapping and output colour space are the same too.
   *
   * One kind of program at a time, as idle time comes, and not under a hand
   * moving the view; each call starts over, the run before it dropped —
   * which is what a scan or a reference loaded, replaced or taken away does.
   * The live materials are never touched.
   */
  private warmPrograms(): void {
    this.cancelWarm()
    const token = this.warmToken
    let jobs: WarmJob[] | null = null
    const step = (deadline: IdleDeadline | null): void => {
      this.warmCancel = null
      if (token !== this.warmToken) return
      if (!this.viewport.navigating()) {
        jobs ??= this.warmJobs()
        if (jobs.length === 0) return
        try {
          do this.warmOne(jobs.shift()!)
          while (jobs.length > 0 && deadline !== null && deadline.timeRemaining() > WARM_SLACK_MS)
        } finally {
          // The pixel drawn into is the canvas's, whose other pixels are not
          // kept from the last frame once it was shown: the whole frame is
          // drawn again before this task ends, so none of that is ever seen
          // — a job that threw after the pixel was cleared included.
          this.viewport.invalidate()
          this.viewport.pump()
        }
        if (jobs.length === 0) return
      }
      this.warmCancel = inIdle(step)
    }
    this.warmCancel = inIdle(step)
  }

  /** Drop a warming run that has not finished — see warmPrograms. */
  private cancelWarm(): void {
    this.warmToken++
    this.warmCancel?.()
    this.warmCancel = null
  }

  /** What there is to warm on the stage as it now stands, the section
   *  view's first, less one already warm from the same material. A job
   *  compiles one program at most, so that one idle turn costs one: a
   *  see-through surface drawn both sides is drawn by three.js in two
   *  passes — the back faces, then the front, a program each — and a
   *  material made one-sided with a pass's side is given that pass's
   *  program; a cap is three meshes, warmed one by one. */
  private warmJobs(): WarmJob[] {
    const jobs: WarmJob[] = []
    // A cloud's one program is compiled as it is first drawn.
    const scan = this.scanAsMesh()
    const nominal = this.nominalMesh
    /** A part's own material, cut or whole, solid or see-through. */
    const part = (name: string, mesh: THREE.Mesh | null, cut: boolean, seeThrough: boolean) => {
      if (!mesh) return
      const live = mesh.material as THREE.MeshStandardMaterial
      const geometry = mesh.geometry as THREE.BufferGeometry
      const sides = seeThrough && live.side === THREE.DoubleSide ? [THREE.BackSide, THREE.FrontSide] : [live.side]
      for (const side of sides) {
        jobs.push({
          key: `${name}:${cut ? 'cut' : 'whole'}:${seeThrough ? 'see-through' : 'solid'}:${side}`,
          from: live,
          make: (scene) => {
            const m = live.clone()
            // The amendments, by reference: a copy does not carry them, and
            // the program is known by their text.
            m.onBeforeCompile = live.onBeforeCompile
            m.customProgramCacheKey = live.customProgramCacheKey
            setSurfaceOpacity(m, seeThrough ? SEE_THROUGH_OPACITY : 1)
            m.clippingPlanes = cut ? this.clipList : null
            m.side = side
            scene.add(new THREE.Mesh(warmGeometry(geometry), m))
            return m
          },
        })
      }
    }
    part('scan', scan, true, false)
    if (scan || nominal) {
      // The section view's cap, as updateCaps makes it: flat, in a cut
      // colour, its counting passes cut by the plane — the passes up and
      // down and the sheet, one at a time, the others put out of the way.
      const source = (scan ?? nominal)!.geometry as THREE.BufferGeometry
      for (const pass of [0, 1, 2]) {
        jobs.push({
          key: `cap:${pass}`,
          from: 'cap',
          make: (scene) => {
            const target = new THREE.Mesh(warmGeometry(source), new THREE.MeshBasicMaterial({ visible: false }))
            const cap = new SliceCap(target, this.clipList, this.capGeometry, { slot: CAP_SLOT.scan, color: cutColor(CAP_SLOT.scan), flat: true, theme: this.theme })
            target.children.forEach((mesh, i) => {
              mesh.visible = i === pass
            })
            scene.add(target)
            return {
              dispose: () => {
                cap.dispose()
                ;(target.material as THREE.Material).dispose()
              },
            }
          },
        })
      }
      // The plane's gizmo, as ExtendGrips draws its grips: unlit and
      // see-through, the arrow both sides — two passes, as above — and a
      // ring the front pass's.
      for (const side of [THREE.FrontSide, THREE.BackSide]) {
        jobs.push({
          key: `grips:${side}`,
          from: 'grips',
          make: (scene) => {
            const m = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthTest: false, depthWrite: false, side })
            scene.add(new THREE.Mesh(warmGeometry(this.capGeometry), m))
            return m
          },
        })
      }
    }
    part('reference', nominal, false, false)
    if (nominal) {
      // The map on the reference — never cut and never see-through, so the
      // one program; made before the map is, from the material it will have.
      jobs.push({
        key: 'referenceMap',
        from: 'referenceMap',
        make: (scene) => {
          const geometry = new THREE.BufferGeometry()
          geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3))
          geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(9), 3))
          geometry.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(9), 3, true))
          const m = referenceMapMaterial()
          scene.add(new THREE.Mesh(geometry, m))
          return m
        },
      })
    }
    part('reference', nominal, true, false)
    for (const cut of [false, true]) {
      part('scan', scan, cut, true)
      part('reference', nominal, cut, true)
    }
    part('scan', scan, false, false)
    // A kind the stage no longer has — the reference cleared, the scan
    // closed — lets its keeper go, and with it a program nothing draws with
    // any more; a kind still wanted keeps its keeper until a new one is in.
    const wanted = new Set(jobs.map((job) => job.key))
    for (const [key, held] of this.warmKeepers) {
      if (wanted.has(key)) continue
      this.warmKeepers.delete(key)
      held.keep.dispose()
    }
    return jobs.filter((job) => this.warmKeepers.get(job.key)?.from !== job.from)
  }

  /** Draw one job's throwaway scene into a pixel, keep its material, and
   *  let go of the rest — all of it, the material too, if the job throws. */
  private warmOne(job: WarmJob): void {
    const renderer = this.viewport.renderer
    const scene = new THREE.Scene()
    const lights: THREE.Light[] = []
    let keep: { dispose(): void } | null = null
    let kept = false
    try {
      this.scene.traverseVisible((o) => {
        if (!(o as THREE.Light).isLight) return
        const light = (o as THREE.Light).clone(false)
        lights.push(light)
        scene.add(light)
      })
      scene.environment = this.scene.environment
      scene.fog = this.scene.fog
      keep = job.make(scene)
      // The triangles have no size: kept from the frustum test, which would
      // otherwise be all that decides whether they are drawn.
      scene.traverse((o) => {
        o.frustumCulled = false
      })
      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10)
      camera.position.set(0, 0, 5)
      const viewport = renderer.getViewport(new THREE.Vector4())
      const scissor = renderer.getScissor(new THREE.Vector4())
      const scissorTest = renderer.getScissorTest()
      renderer.setScissorTest(true)
      renderer.setScissor(0, 0, 1, 1)
      renderer.setViewport(0, 0, 1, 1)
      try {
        renderer.render(scene, camera)
      } finally {
        renderer.setViewport(viewport)
        renderer.setScissor(scissor)
        renderer.setScissorTest(scissorTest)
      }
      // The program stays referenced throughout: the new keeper holds it
      // before the old one lets go.
      const held = this.warmKeepers.get(job.key)
      this.warmKeepers.set(job.key, { from: job.from, keep })
      kept = true
      held?.keep.dispose()
    } finally {
      // The geometries are this job's own but for the cap's sheet, which is
      // the stage's.
      scene.traverse((o) => {
        const geometry = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined
        if (geometry && geometry !== this.capGeometry) geometry.dispose()
      })
      for (const light of lights) light.dispose()
      if (!kept) keep?.dispose()
    }
  }

  /** Have the closed shells of a part just put in place found off the main
   *  thread (see closedShellsFrom), for its first cut to find ready. An
   *  answer is kept only for the geometry it was asked about, still the
   *  part's and laid out as it was: one that comes back for a part since
   *  replaced, or split again for shading, is dropped, and that part's cut
   *  finds its own. */
  private primeClosedShells(which: 'scan' | 'nominal', geometry: THREE.BufferGeometry): void {
    const index = geometry.getIndex()
    this.closedShellsFrom?.(which).then(
      (vertices) => {
        const mesh = which === 'scan' ? this.mesh : this.nominalMesh
        if (mesh?.geometry === geometry && geometry.getIndex() === index) primeClosedPart(geometry, vertices)
      },
      // Not found off the thread: found on it, if a cut comes to need them.
      () => {},
    )
  }

  /**
   * Cut what is drawn on the part with the section view: the elements, the
   * dimensions, the sections and the pins — their meshes and lines clipped
   * by the plane, and their labels, which no plane clips, put away when what
   * they label lies on the side cut away. Run before a frame whenever
   * anything may have changed, as overlays are rebuilt at will.
   */
  private dressClipped(): void {
    const planes = this.sectioned ? this.slicePlanes : null
    if (planes === null && !this.dressedClipped) return
    this.dressedClipped = planes !== null
    this.partGroup.updateMatrixWorld(true)
    const at = new THREE.Vector3()
    const label = (o: THREE.Object3D) => {
      if (!(o instanceof CSS2DObject)) return
      const away = planes !== null && planes[0].distanceToPoint(o.getWorldPosition(at)) < 0
      o.element.classList.toggle('cut-away', away)
    }
    for (const root of [...this.overlays.clipRoots(), ...this.sections.clipRoots()]) clipTree(root, planes, label)
  }

  /** Frame the part broadside, and remember what was framed so the alignment
   *  preview can bound its clip range absolutely. */
  private frameCamera(
    box: THREE.Box3,
    axis: THREE.Vector3 | null,
    view?: { dir: THREE.Vector3; up: THREE.Vector3 },
  ): void {
    this.viewport.frameCamera(box, axis, view)
    this.framedClip.center.copy(this.clipSphere.center)
    this.framedClip.radius = this.clipSphere.radius
  }

  /** The scan's bounding box in world coordinates — wherever the alignment
   *  preview currently holds the part. Null with no scan loaded. */
  private movedScanBox(): THREE.Box3 | null {
    const geometry = this.mesh?.geometry as THREE.BufferGeometry | undefined
    if (!geometry?.boundingBox) return null
    this.partGroup.updateMatrixWorld(true)
    return geometry.boundingBox.clone().applyMatrix4(this.partGroup.matrixWorld)
  }

  /**
   * Show or hide the datum stage — the coordinate planes and origin axes an
   * alignment is aimed at. Turning it on frames the camera front-top-right,
   * Z up, around both the stage and wherever the part currently sits, so the
   * target frame and the part are on screen together; while it stays on, the
   * camera is the operator's.
   */
  setDatumStage(on: boolean): void {
    if (on === this.stageAligning) return
    this.stageAligning = on
    this.syncStage()
    if (on) {
      const e = this.stage.extent()
      const box = new THREE.Box3(
        new THREE.Vector3(-e, -e, -e),
        new THREE.Vector3(e, e, e),
      )
      const moved = this.movedScanBox()
      if (moved) box.union(moved)
      this.frameCamera(box, null, STAGE_VIEW)
    }
    this.invalidate()
  }

  /** Make the stage what the editor and the person's own switches ask: the
   *  editor takes it whole; otherwise only the parts switched on, at the
   *  size of the part now loaded. Cheap to repeat — safe after a scan or
   *  size change. */
  private syncStage(): void {
    const claimed = this.layers.some((layer) => layer.drawsCoordinatePlanes?.() ?? false)
    // What is switched on stands only with a part to stand by.
    const part = this.mesh !== null || this.layerStaged
    const wanted = this.stageShown.planes
    const planes = wanted.map((on) => this.stageAligning || (part && on && !claimed)) as [boolean, boolean, boolean]
    const axes = this.stageAligning || (part && this.stageShown.axes)
    const anyPlane = planes.some(Boolean)
    this.stage.set(anyPlane || axes ? this.modelRadius : null)
    this.stage.setParts(planes, axes)
    // The clip range takes in whatever stands at zero, the stage or a
    // layer's planes (never larger than the stage's), wherever the part is:
    // framed on a part away from the origin, it would slice them.
    const atZero = anyPlane || axes || (claimed && wanted.some(Boolean))
    this.clipSphere.aboutOrigin = atZero ? DatumStage.extentFor(this.modelRadius) * Math.SQRT2 : 0
  }

  /** What of the coordinate frame at zero is switched on — each plane by the
   *  axis it zeroes, and the arrows — as the origin store has it. A layer
   *  that draws the planes itself (SceneLayer.drawsCoordinatePlanes) draws
   *  them from the same store; the viewport's own then stand down. */
  setFrameShown(planes: Record<WorldAxis, boolean>, axes: boolean): void {
    const next: [boolean, boolean, boolean] = [planes.x, planes.y, planes.z]
    const now = this.stageShown
    if (now.axes === axes && now.planes.every((on, i) => on === next[i])) return
    this.stageShown = { planes: next, axes }
    this.syncStage()
    this.invalidate()
  }

  /** Whether a client point is over the gizmo's corner — where its menu
   *  opens. */
  overGizmo(clientX: number, clientY: number): boolean {
    const rect = this.viewport.canvasRect()
    return this.gizmo.contains(clientX - rect.left, clientY - rect.top)
  }

  /** Frame the part the way the datum stage was read — front-top-right, Z up —
   *  after an alignment has been applied, so the pose just chosen is the pose
   *  on screen. */
  frameAligned(): void {
    const moved = this.movedScanBox()
    if (moved) this.frameCamera(moved, null, STAGE_VIEW)
  }

  private setPickRay(clientX: number, clientY: number): void {
    this.viewport.setPickRay(clientX, clientY)
  }

  /** The scan under a client point, whatever is drawn over it — for a click
   *  an element took that wants the spot on the part as well. */
  scanHitAt(clientX: number, clientY: number): PickHit | null {
    return this.pick(clientX, clientY)
  }

  /** The cloud's index over its points, built when first wanted. */
  private cloudGridFor(cloud: CloudLayer): PointGrid {
    if (!this.cloudGrid) {
      const positions = cloud.object.geometry.getAttribute('position').array as Float32Array
      this.cloudGrid = new PointGrid(positions, 2 * cloud.spacing)
    }
    return this.cloudGrid
  }

  /** The point of the cloud under a world-space ray, in scan coordinates —
   *  the alignment is not baked into the points, so the ray and the clip
   *  planes are taken into the scan's frame and the hit stays there. The
   *  radius is a splat's worth on screen, never under 1.5 spacings. */
  private pickOnCloud(ray: THREE.Ray, hitOut?: { world: THREE.Vector3; distance: number }): PickHit | null {
    const cloud = this.cloud
    if (!cloud) return null
    this.partGroup.updateWorldMatrix(true, false)
    const toLocal = pickToLocal.copy(this.partGroup.matrixWorld).invert()
    const local = new THREE.Ray().copy(ray).applyMatrix4(toLocal)
    const material = cloud.object.material as THREE.Material
    const planes = (material.clippingPlanes ?? []).map((pl) => pl.clone().applyMatrix4(toLocal))
    const radiusAt = (perPixel: number) => this.cloudPickRadius(cloud, perPixel)
    const normals = cloud.object.geometry.getAttribute('normal').array as Float32Array
    const radius = radiusAt(this.viewport.worldPerPixel())
    let found = pickCloud(this.cloudGridFor(cloud), normals, local, radius, planes)
    // In perspective a pixel spans more behind the orbit target and less in
    // front of it: the radius sized there is sized again at the depth of the
    // point found, and the pick made once more when that differs much.
    if (found) {
      const at = pickWorld.set(...found.point).applyMatrix4(this.partGroup.matrixWorld)
      const sized = radiusAt(this.viewport.worldPerPixelAt(at))
      if (sized > radius * 1.25 || sized < radius * 0.8) found = pickCloud(this.cloudGrid!, normals, local, sized, planes) ?? found
    }
    if (found && hitOut) {
      hitOut.world.set(...found.point).applyMatrix4(this.partGroup.matrixWorld)
      hitOut.distance = hitOut.world.distanceTo(ray.origin)
    }
    return found
  }

  /** How far from a ray a cloud's point may lie and be picked by it, at
   *  `perPixel` world units to the pixel: a splat's worth on screen, never
   *  under 1.5 spacings. */
  private cloudPickRadius(cloud: CloudLayer, perPixel: number): number {
    return Math.max(CLOUD_PICK_PIXELS * perPixel, 1.5 * cloud.spacing)
  }

  /** The cloud's Points.raycast: its one point per ray, nearest the eye,
   *  with the point's normal in world space — what the pins' line of sight
   *  reads the angle it is seen at off (pinOcclusion.ts). */
  private cloudRaycast(raycaster: THREE.Raycaster, out: THREE.Intersection[]): void {
    const cloud = this.cloud
    if (!cloud) return
    const at = { world: new THREE.Vector3(), distance: 0 }
    const found = this.pickOnCloud(raycaster.ray, at)
    if (!found || at.distance < raycaster.near || at.distance > raycaster.far) return
    const normal = new THREE.Vector3(...found.normal).transformDirection(this.partGroup.matrixWorld)
    out.push({ distance: at.distance, point: at.world, object: cloud.object, index: found.vertices[0], normal })
  }

  private pick(clientX: number, clientY: number): PickHit | null {
    // Raycasting ignores visibility, so gate by hand — a hidden scan must not
    // swallow clicks meant for whatever is shown in its place.
    if (!this.mesh?.visible) return null
    this.setPickRay(clientX, clientY)
    if (this.cloud) {
      const found = this.pickOnCloud(this.raycaster.ray)
      return found && { ...found, clientX, clientY }
    }
    const hits = this.raycaster.intersectObject(this.mesh, false)
    const hit = hits[0]
    if (!hit || hit.faceIndex === undefined || hit.faceIndex === null) return null
    this.pickDistance = hit.distance
    const index = (this.mesh.geometry as THREE.BufferGeometry).getIndex()!
    const f = hit.faceIndex * 3
    // The corners as drawn, which may be shading copies; what goes back is
    // the scan's own vertices behind them, at the same places.
    const corners: [number, number, number] = [
      index.getX(f),
      index.getX(f + 1),
      index.getX(f + 2),
    ]
    const vertices: [number, number, number] = [
      this.graphVertex(corners[0]),
      this.graphVertex(corners[1]),
      this.graphVertex(corners[2]),
    ]
    // hit.point is in world space, which is the *reference's* frame once the
    // scan has been aligned. Everything a caller does with it — pinning a
    // reading, reading a per-vertex field — belongs to the scan, so hand back
    // scan coordinates. Scratch, not a clone: this runs every frame while the
    // hover readout is on.
    this.partGroup.updateWorldMatrix(true, false)
    const local = this.partGroup.worldToLocal(this.scratchD.copy(hit.point))
    const weights = this.barycentric(corners, local)
    // The surface direction at the hit, interpolated the same way the fields
    // are read — off the corners as drawn, so on a split edge it is the
    // face's own side. The normal attribute lives in scan coordinates, like
    // the point handed back. Scratch registers are free again after
    // barycentric().
    const normalAttr = (this.mesh.geometry as THREE.BufferGeometry).getAttribute(
      'normal',
    ) as THREE.BufferAttribute
    const n = this.scratchA.set(0, 0, 0)
    for (let i = 0; i < 3; i++) {
      n.addScaledVector(this.scratchB.fromBufferAttribute(normalAttr, corners[i]), weights[i])
    }
    if (n.lengthSq() < 1e-12) n.set(0, 0, 1)
    n.normalize()
    return {
      vertices,
      weights,
      faceIndex: hit.faceIndex,
      point: [local.x, local.y, local.z],
      normal: [n.x, n.y, n.z],
      clientX,
      clientY,
      ctrlKey: false,
    }
  }

  /** How far along the ray the last hit pick() returned lay. */
  private pickDistance = Infinity

  /** What a reading is taken off under a client point: the scan, or the
   *  deviation map painted on the reference where that is drawn — whichever
   *  the ray meets first. With the map on the reference the scan is usually
   *  put away, and the hover reading and the pins must not go with it. */
  private pickShown(clientX: number, clientY: number): PickHit | null {
    const scan = this.pick(clientX, clientY)
    const ref = this.referenceMapMesh
    if (!ref?.visible) return scan
    const scanDistance = scan ? this.pickDistance : Infinity
    this.setPickRay(clientX, clientY)
    const hit = this.raycaster.intersectObject(ref, false)[0]
    if (!hit || hit.faceIndex === undefined || hit.faceIndex === null || hit.distance >= scanDistance) return scan
    const geometry = ref.geometry as THREE.BufferGeometry
    const index = geometry.getIndex()!
    const f = hit.faceIndex * 3
    const vertices: [number, number, number] = [index.getX(f), index.getX(f + 1), index.getX(f + 2)]
    // The finer reference stands in the world frame, the reference's; the
    // weights are read there, and the point handed back in the scan's like
    // every other pick, so a pin stands where it was put.
    const weights = this.barycentric(vertices, hit.point, geometry)
    const normalAttr = geometry.getAttribute('normal') as THREE.BufferAttribute
    const n = this.scratchA.set(0, 0, 0)
    for (let i = 0; i < 3; i++) n.addScaledVector(this.scratchB.fromBufferAttribute(normalAttr, vertices[i]), weights[i])
    if (n.lengthSq() < 1e-12) n.set(0, 0, 1)
    n.normalize()
    this.partGroup.updateWorldMatrix(true, false)
    const local = this.partGroup.worldToLocal(this.scratchD.copy(hit.point))
    return {
      vertices,
      weights,
      faceIndex: hit.faceIndex,
      point: [local.x, local.y, local.z],
      normal: [n.x, n.y, n.z],
      clientX,
      clientY,
      ctrlKey: false,
      onReference: true,
    }
  }

  /** Let Shift- and Ctrl/⌘-drags on the stage draw a pin window, or give
   *  them back. Only while a map is up to be read and nothing else is
   *  taking presses on the part. */
  setPinWindowEnabled(on: boolean): void {
    this.pinWindowGesture.setEnabled(on)
  }

  /** What a pin window encloses, on whatever map is on the stage: the scan,
   *  the map on the reference, or both, each judged for what can be seen on
   *  it as the marking window judges it (seenInOutline). */
  private pinWindow(outline: { x: number; y: number }[], extreme: WindowExtreme): void {
    const found: { onReference: boolean; vertices: Uint32Array }[] = []
    const camera = this.viewport.view
    const container = this.pinContainer
    const take = (mesh: THREE.Mesh, onReference: boolean, own: (v: number) => number) => {
      const seen = new Set<number>()
      seenInOutline(mesh, camera, container, outline, false, (a, b, c) => {
        seen.add(own(a))
        seen.add(own(b))
        seen.add(own(c))
      })
      if (seen.size > 0) found.push({ onReference, vertices: Uint32Array.from(seen) })
    }
    // A cloud has no triangles to window: its pins are picked one by one.
    if (this.mesh?.visible && this.mesh instanceof THREE.Mesh) {
      this.partGroup.updateWorldMatrix(true, false)
      take(this.mesh, false, this.graphVertex)
    }
    if (this.referenceMapMesh?.visible) take(this.referenceMapMesh, true, (v) => v)
    this.onPinWindow?.(extreme, found)
  }

  /** Where a vertex a pin window found stands, in the scan's coordinates
   *  as every pin is kept: a scan vertex where it is, a vertex of the map on
   *  the reference carried there from the reference's frame. */
  vertexPoint(v: number, onReference: boolean): Vec3 | null {
    const mesh = onReference ? this.referenceMapMesh : this.mesh
    if (!mesh) return null
    const pos = (mesh.geometry as THREE.BufferGeometry).getAttribute('position') as THREE.BufferAttribute
    if (v >= pos.count) return null
    const p = this.scratchD.fromBufferAttribute(pos, v)
    if (onReference) {
      this.partGroup.updateWorldMatrix(true, false)
      this.partGroup.worldToLocal(p)
    }
    return [p.x, p.y, p.z]
  }

  /** Where a hit sits inside its triangle, as the three corner weights, so a
   *  per-vertex field can be read at the point rather than at a corner.
   *  Runs on scratch vectors (p itself is left alone): it is on the per-frame
   *  hover path and must not allocate. */
  private barycentric(
    vertices: [number, number, number],
    p: THREE.Vector3,
    geometry: THREE.BufferGeometry = this.mesh!.geometry as THREE.BufferGeometry,
  ): [number, number, number] {
    const pos = geometry.getAttribute('position') as THREE.BufferAttribute
    const a = this.scratchA.fromBufferAttribute(pos, vertices[0])
    const v0 = this.scratchB.fromBufferAttribute(pos, vertices[1]).sub(a)
    const v1 = this.scratchC.fromBufferAttribute(pos, vertices[2]).sub(a)
    const v2 = this.scratchE.copy(p).sub(a)
    const d00 = v0.dot(v0)
    const d01 = v0.dot(v1)
    const d11 = v1.dot(v1)
    const d20 = v2.dot(v0)
    const d21 = v2.dot(v1)
    const denom = d00 * d11 - d01 * d01
    // A degenerate sliver has no interior to interpolate over; fall back to one
    // corner rather than dividing by nothing.
    if (Math.abs(denom) < 1e-20) return [1, 0, 0]
    const v = (d11 * d20 - d01 * d21) / denom
    const w = (d00 * d21 - d01 * d20) / denom
    return [1 - v - w, v, w]
  }

  setElementPickEnabled(enabled: boolean): void {
    this.elementPickEnabled = enabled
    this.requestHover()
  }

  /** Narrow element picking to the given elements (null: any) — see
   *  elementPickOnly. */
  setElementPickOnly(ids: ReadonlySet<number> | null): void {
    this.elementPickOnly = ids
    this.requestHover()
  }

  /** Whether the element under the cursor lights while element picking is
   *  on. */
  setElementHoverLights(on: boolean): void {
    if (this.elementHoverLights === on) return
    this.elementHoverLights = on
    this.hoverDirty = true
    this.invalidate()
  }

  /** The selection, the picker's hint and the hover, lit together. */
  private applyElementHighlight(): void {
    this.overlays.setHighlightedElements([
      ...this.highlightedElements,
      ...this.hintedElements,
      ...(this.hoveredElement !== null ? [this.hoveredElement] : []),
    ])
  }

  // ---- the surface brush ---------------------------------------------------

  /** Arm the brush, change what it does, or (with null) put it away. */
  setPaintBrush(brush: PaintBrush | null): void {
    this.marking.setPaintBrush(brush)
  }

  /** The vertices marked so far, as the fitter wants them. */
  paintedVertices(): Uint32Array {
    return this.regions.paintedVertices()
  }

  /** The triangles marked so far — exactly those that show marked — three
   *  of the scan's own vertices each. For what takes triangles: the marking
   *  tells the two sides of a sharp edge apart, which a list of vertices
   *  does not. */
  paintedTriangles(): Uint32Array {
    const index = (this.mesh?.geometry as THREE.BufferGeometry | undefined)?.getIndex()
    return index ? this.regions.paintedTriangles(index.array) : new Uint32Array(0)
  }

  /** Put a marking back on the part — the surface an element was measured on,
   *  when that element is re-opened for editing. */
  setPaintedVertices(vertices: Uint32Array, colorHex: string): void {
    this.marking.setPaintedVertices(vertices, colorHex)
  }

  /** Rub out the whole marking and hand the surface back to whatever was
   *  underneath it. */
  clearPaint(): void {
    this.marking.clearPaint()
  }

  /** Turn the marking inside out — what was bare is marked, what was marked
   *  is bare. Reported through onPaintChange, like a gesture. */
  invertPaint(): void {
    this.marking.invertPaint()
  }

  /** Take the marking one row of triangles further out, or (−1) one row
   *  back in. Reported through onPaintChange, like a gesture. */
  growPaint(by: 1 | -1): void {
    this.marking.growPaint(by)
  }

  /** How far along the pick ray the scan is met, or null off it. */
  private scanDistanceAt(clientX: number, clientY: number): number | null {
    if (!this.mesh?.visible) return null
    this.setPickRay(clientX, clientY)
    const hits = this.raycaster.intersectObject(this.mesh, false)
    return hits[0]?.distance ?? null
  }

  /** The element under the cursor: the nearest hit among the overlay shapes
   *  and the scan, where a scan hit counts as the element whose painted
   *  region it landed on. Null over bare scan or empty space. */
  private elementAt(clientX: number, clientY: number): number | null {
    this.setPickRay(clientX, clientY)
    const targets = this.overlays.pickTargets()
    if (this.mesh?.visible) targets.push(this.mesh)
    const hits = this.raycaster.intersectObjects(targets, false)
    const only = this.elementPickOnly
    const offered = (id: unknown): id is number => typeof id === 'number' && (!only || only.has(id))
    // A section's cut, where sections are on offer: in front of whatever the
    // ray meets first, or on the scan there to within its scatter.
    const section = this.sectionAt(hits.find((h) => h.object === this.mesh)?.distance)
    for (const hit of hits) {
      if (section && section.depth <= hit.distance) return section.id
      if (hit.object !== this.mesh) {
        const id = hit.object.userData.elementId
        if (offered(id)) return id
        continue
      }
      if (section) return section.id
      // On the scan the element is the owner of the nearest triangle corner.
      // Bare scan ends the search: it occludes whatever is behind it.
      if (this.cloud) {
        // A point has an owner of its own: no corners to weigh.
        const owner = hit.index === undefined || !this.regions.ready ? null : this.regions.visibleOwnerAt(hit.index)
        return owner !== null && offered(owner) ? owner : null
      }
      if (hit.faceIndex === undefined || hit.faceIndex === null || !this.regions.ready) return null
      const index = (this.mesh.geometry as THREE.BufferGeometry).getIndex()!
      const f = hit.faceIndex * 3
      const vertices: [number, number, number] = [
        this.graphVertex(index.getX(f)),
        this.graphVertex(index.getX(f + 1)),
        this.graphVertex(index.getX(f + 2)),
      ]
      this.partGroup.updateWorldMatrix(true, false)
      const weights = this.barycentric(
        vertices,
        this.partGroup.worldToLocal(this.scratchD.copy(hit.point)),
      )
      const nearest = weights.indexOf(Math.max(...weights))
      const owner = this.regions.visibleOwnerAt(vertices[nearest])
      if (owner !== null && offered(owner)) return owner
      // Bare scan occludes what is behind it — but not the element lying *on*
      // it. A fitted plane's shell is the scan's own face to within the fit,
      // the ray meets the two at the same distance, and which sorts first is
      // the floating point's say: half the fitted faces of a part could not
      // be clicked. A shell within the scan's scatter behind the hit is on
      // the surface, not inside the part.
      const slack = Math.max(0.05, this.modelRadius * 2e-3)
      for (const next of hits) {
        if (next.object === this.mesh || next.distance > hit.distance + slack) continue
        const id = next.object.userData.elementId
        if (offered(id)) return id
      }
      return null
    }
    return section?.id ?? null
  }

  /** The section cut under the pick ray while sections are on offer — see
   *  setSectionPickEnabled — within a hand's reach of it on screen and not
   *  further along the ray than the scan is met there, give or take the
   *  cut's own lift off the surface. */
  private sectionAt(scanDistance: number | undefined): { id: number; depth: number } | null {
    if (!this.sectionPickEnabled) return null
    const reach = 8 * this.viewport.worldPerPixel()
    const slack = Math.max(3 * reach, this.modelRadius * 0.01)
    return this.sections.cutNear(this.raycaster.ray, reach, scanDistance === undefined ? Infinity : scanDistance + slack)
  }

  /** Offer the finished sections to element picking, as the planes they
   *  were cut on — for a dimension being assembled. */
  setSectionPickEnabled(enabled: boolean): void {
    if (this.sectionPickEnabled === enabled) return
    this.sectionPickEnabled = enabled
    this.requestHover()
  }

  /** Make the given elements read as selected: their translucent shells get
   *  denser, glow in their own colour, and wear a white stroke. */
  setHighlightedElements(ids: readonly number[]): void {
    this.highlightedElements = ids
    this.applyElementHighlight()
  }

  /** Light elements a picker is pointing at — the option under the cursor
   *  in a plane or axis list — without disturbing the selection. */
  setHintedElements(ids: readonly number[]): void {
    this.hintedElements = ids
    this.applyElementHighlight()
  }

  /** Pin readings to the part, each titled with the map it came off. */
  setProbes(probes: ProbeMarker[]): void {
    this.overlays.setProbes(probes)
  }

  /** Put away the pins whose spot the camera cannot see — the far side of the
   *  part, or behind a feature of it — or show every pin through the part. */
  setProbeOcclusion(hideOccluded: boolean): void {
    this.overlays.setProbeOcclusion(hideOccluded)
  }

  /** Mark the points picked for an alignment slot on the part, labelled with
   *  what they are for. */
  setPickMarkers(markers: PickMarker[]): void {
    this.overlays.setPickMarkers(markers)
  }

  applyRegion(elementId: number, colorHex: string, region: Uint32Array): void {
    const regions = this.scanRegions()
    if (!this.mesh || !regions.ready) return
    this.invalidate()
    if (regions.applyRegion(elementId, colorToRgb(colorHex), region)) this.scanRepainted()
  }

  clearElement(elementId: number): void {
    const regions = this.scanRegions()
    if (!this.mesh || !regions.ready) return
    this.invalidate()
    if (regions.clearElement(elementId)) this.scanRepainted()
  }

  clearAllRegions(): void {
    const regions = this.scanRegions()
    if (!this.mesh || !regions.ready) return
    this.invalidate()
    if (regions.clearAllRegions()) this.scanRepainted()
  }

  /** Tint the surfaces a pending fit is using, in the colour the element will
   *  get once it is created. Unlike applyRegion this takes no ownership, so
   *  lifting the preview restores whatever was underneath. */
  setPreviewRegion(region: Uint32Array | null, colorHex?: string): void {
    if (!this.scanRegions().setPreviewRegion(region, colorHex ? colorToRgb(colorHex) : undefined)) return
    this.scanRepainted()
    this.invalidate()
  }

  /** Translucent ghost of the element a pending fit produced. */
  setPreview(fit: FitData | null): void {
    this.overlays.setPreview(fit)
  }

  /** Put grips on the element being made, or take them away with null.
   *  The grips and the ghost's rims wear the scheme's grip ink, which reads
   *  over any surface and the stage; the element's own `color` is what the
   *  grip under the cursor and the end in hand light up in. */
  setExtendHandles(fit: FitData | null, color: string): void {
    this.extendHandles = { fit, color }
    this.overlays.setPreviewColor(color)
    this.grips.setHandles(fit, `#${new THREE.Color(this.theme.accents.grip).getHexString()}`, color)
  }

  /** The finished sections, drawn on the part in their colours. */
  setSections(items: readonly SectionOverlayItem[], visible: boolean): void {
    this.sections.setSections(items, visible)
  }

  /** How large the marks held on the screen are drawn — points, picked
   *  spots, the arrows and bars on an element being made, the section
   *  gizmo — as a factor (Settings → Points and grips). */
  setMarkSize(scale: number): void {
    this.overlays.setMarkSize(scale)
    this.grips.setMarkSize(scale)
  }

  /** How heavy the section cuts are drawn, in pixels (Settings → Lines). */
  setSectionLineWidth(px: number): void {
    this.sections.setLineWidth(px)
    for (const layer of this.layers) layer.lineWidthChanged?.(px)
  }

  // ---- a plugin's grips -------------------------------------------------------

  /** The grips a plugin puts on something of its own being set up — see
   *  PluginGrip. Empty takes them away. */
  setFeatureGrips(grips: readonly PluginGrip[], color: string): void {
    this.grips.setFeatureGrips(grips, color)
  }

  /** A number field on a plugin's grip: the grip's value while it is
   *  dragged, and a field to type into once the hand lets go — Enter
   *  commits through onGripFieldCommit, Escape closes through
   *  onGripFieldClose. Null takes it away. */
  setGripField(field: { side: GripSide; value: number; unit: string; text?: string } | null): void {
    this.grips.setField(field)
  }

  /** Show or put away the name tags and readouts on the part — every label
   *  the CSS2D renderer draws into this viewport — leaving the bodies, the
   *  cuts and the callout lines where they are. A class on the container,
   *  which the stylesheet reads: the label renderer clears each label's
   *  inline display on every frame it is visible, so a rule from outside is
   *  the one thing it cannot undo. */
  setLabelsVisible(on: boolean): void {
    this.container.classList.toggle('nolabels', !on)
  }

  /** The section being made: its plane through the part and the cut it
   *  produces, with the gizmo that slides and tilts the plane. Null frame
   *  takes all three away. A plane that does not `slide` — a shadow's — has
   *  no arrow, only the rings. */
  setSectionPreview(frame: SectionFrame | null, cut: SectionCut | null, color: string, extrude = false, slides = true): void {
    this.sections.setPreview(frame, cut, color, extrude)
    this.draftHandles = frame ? { frame, color, slides } : null
    this.applyPlaneHandles()
  }

  /** The coordinate planes offered to a section that has nothing to cut
   *  across yet, through `centre`; null takes them away. */
  setWorldPlanes(centre: Vec3 | null): void {
    this.sections.setWorldPlanes(centre)
    // The cursor may be over a plane that has just gone, or one that has
    // just arrived under it.
    this.requestHover()
  }

  /** The coordinate plane under a client point, if one is on offer there.
   *  The planes are drawn through the part, so whatever of the part is
   *  behind one does not hide it. */
  private worldPlaneAt(clientX: number, clientY: number): WorldAxis | null {
    if (!this.sections.hasWorldPlanes()) return null
    this.setPickRay(clientX, clientY)
    return this.sections.worldPlaneHit(this.raycaster)
  }

  /** The coordinate plane a click at a client point would take: the one
   *  under it, unless an element is there too — see handleClick. */
  private worldPlaneUnder(clientX: number, clientY: number): WorldAxis | null {
    if (!this.sections.hasWorldPlanes()) return null
    if (this.elementPickEnabled && this.elementAt(clientX, clientY) !== null) return null
    return this.worldPlaneAt(clientX, clientY)
  }

  /** Take the plain left-drag away from the camera, or give it back, for one
   *  reason among several. The navigator only ever hears the total. */
  private claimDrag(reason: 'paint' | 'handle' | 'gizmo' | 'layer', on: boolean): void {
    const had = this.dragClaims.size > 0
    if (on) this.dragClaims.add(reason)
    else this.dragClaims.delete(reason)
    const has = this.dragClaims.size > 0
    if (had !== has) this.viewport.nav.setPaintMode(has)
  }

  /** The measured elements and their dimensions, drawn or put away; whether
   *  that drew anything — see Overlays.updateOverlays. */
  updateOverlays(
    elements: OverlayElement[],
    pairs: OverlayPair[],
    angles: OverlayAngle[],
    tags: OverlayTag[],
    visible: boolean,
    existing?: ReadonlySet<number>,
  ): boolean {
    return this.overlays.updateOverlays(elements, pairs, angles, tags, visible, existing)
  }

  setPaused(paused: boolean): void {
    this.viewport.paused = paused
    if (!paused) this.viewport.resize()
  }

  /** The scan's geometry, BVH and all. Handed to the split-screen picker so it
   *  can draw and raycast the same 1.4-million-triangle mesh without a second
   *  copy or a second tree — three.js keeps per-renderer GPU state, so one
   *  geometry can safely appear in two canvases. */
  scanGeometry(): THREE.BufferGeometry | null {
    if (this.editedShown && this.other) return this.other.geometry
    return (this.mesh?.geometry as THREE.BufferGeometry) ?? null
  }

  /** The scan's own colours from its file, three sRGB bytes a vertex of its
   *  own (no shading copies), or null when it came without any. A copy. */
  scanFileColors(): Uint8Array | null {
    const surface = this.scanGeometry()?.getAttribute('surface')?.array as Uint8Array | undefined
    const own = this.scanVertexCount() * 3
    return surface && surface.length >= own ? surface.slice(0, own) : null
  }

  /** The welded scan, per geometry — see scanMesh. */
  private welded = new WeakMap<
    THREE.BufferGeometry,
    { from: ArrayLike<number>; positions: Float32Array; indices: Uint32Array; normals: Float32Array }
  >()

  /**
   * The scan on screen as one welded surface: its own vertices — without the
   * copies sharp edges were split into for shading — and the triangles in
   * the order a pick's faceIndex counts them, every corner put through
   * graphVertex. For work that walks the surface across its edges on a copy
   * of its own (a worker's, say); positions and normals are views of the
   * render buffers, not clones. The same arrays come back for as long as the
   * scan is the same one, so their identity says whether it changed.
   */
  scanMesh(): { positions: Float32Array; indices: Uint32Array; normals: Float32Array } | null {
    if (!this.mesh) return null
    const g = this.mesh.geometry as THREE.BufferGeometry
    const index = g.getIndex()
    if (!index) return null
    const pos = (g.getAttribute('position') as THREE.BufferAttribute).array as Float32Array
    const held = this.welded.get(g)
    if (held && held.from === pos) return held
    const nrm = (g.getAttribute('normal') as THREE.BufferAttribute).array as Float32Array
    const drawn = index.array
    const indices = new Uint32Array(drawn.length)
    for (let i = 0; i < drawn.length; i++) indices[i] = this.graphVertex(drawn[i])
    const n = this.scanVertices * 3
    const mesh = {
      from: pos,
      positions: pos.length === n ? pos : pos.subarray(0, n),
      indices,
      normals: nrm.length === n ? nrm : nrm.subarray(0, n),
    }
    this.welded.set(g, mesh)
    return mesh
  }

  /**
   * The scan's one marking, for a second viewport to lay down as well.
   *
   * There is only ever one — the mask is a channel of the mesh, and the mesh is
   * shared with the split-screen picker (see scanGeometry) — so the picker
   * marks *this* marking rather than keeping a rival copy: same mask, same
   * count, same answer to paintedVertices, whichever canvas the gesture landed
   * on. Only the gestures themselves are per viewport, because they belong to a
   * camera and a container.
   */
  markingChannel(): MarkingChannel {
    return {
      regions: this.regions,
      paintAttr: () => this.paintAttr,
      graphVertex: this.graphVertex,
      setPaintColor: (rgb) => {
        setPaintUniform(this.uPaintColor, rgb)
        this.invalidate()
      },
      onTreeLanded: (heard) => {
        this.treeHeard.add(heard)
        return () => this.treeHeard.delete(heard)
      },
    }
  }

  /** Half the scan's bounding-box diagonal — the scale hand-made elements
   *  (coordinate planes, picked points) are drawn at. */
  modelSize(): number {
    return this.modelRadius
  }

  /** Where each of a fit's seed triangles sits on the scan, in scan
   *  coordinates. A seed is a triangle rather than a point, so the middle of it
   *  is as close as the record gets to the spot that was clicked — near enough
   *  to mark it on the part when the element is re-opened, which is what an
   *  element's picks are worth remembering for. */
  pickPointsOf(picks: readonly [number, number, number][]): Vec3[] {
    const geometry = this.mesh?.geometry as THREE.BufferGeometry | undefined
    const position = geometry?.getAttribute('position') as THREE.BufferAttribute | undefined
    if (!position) return []
    const out: Vec3[] = []
    for (const [a, b, c] of picks) {
      if (a >= position.count || b >= position.count || c >= position.count) continue
      const p = this.scratchA.fromBufferAttribute(position, a)
      p.add(this.scratchB.fromBufferAttribute(position, b))
      p.add(this.scratchB.fromBufferAttribute(position, c))
      p.divideScalar(3)
      out.push([p.x, p.y, p.z])
    }
    return out
  }

  /** Centre of the scan's bounding box, in scan coordinates — the point a
   *  first alignment centres on the origin. */
  modelCenter(): Vec3 {
    const box = this.scanGeometry()?.boundingBox
    if (!box) return [0, 0, 0]
    const c = box.getCenter(this.scratchA)
    return [c.x, c.y, c.z]
  }

  nominalGeometry(): THREE.BufferGeometry | null {
    return (this.nominalMesh?.geometry as THREE.BufferGeometry) ?? null
  }

  /** Load the reference part. It never moves: a nominal is the datum a
   *  measurement is taken against, so the alignment is applied to the scan and
   *  the world ends up in the reference's coordinates. */
  setNominal(
    positions: Float32Array,
    indices: Uint32Array,
    normals: Float32Array,
    wireSlots?: Uint8Array,
  ): void {
    this.prepareNominal(positions, indices, normals, wireSlots).commit()
  }

  prepareNominal(
    positions: Float32Array,
    indices: Uint32Array,
    normals: Float32Array,
    wireSlots?: Uint8Array,
  ): { commit(): void; dispose(): void } {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
    if (wireSlots) geometry.setAttribute('wireSlot', new THREE.BufferAttribute(wireSlots, 1))
    geometry.setIndex(new THREE.BufferAttribute(indices, 1))
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    // Off the thread once the reference is in place, as a scan's is — see
    // prepareMesh.
    const offThread = this.boundsTreeFrom
    if (!offThread) {
      try { geometry.computeBoundsTree() } catch (e) { geometry.dispose(); throw e }
    }

    const material = new THREE.MeshStandardMaterial({
      color: this.theme.nominal,
      side: THREE.DoubleSide,
    })
    applyFinish(material, this.theme)
    material.onBeforeCompile = (shader) => {
      spliceBackfaceTint(shader, this.referenceBackface)
      spliceWireframe(shader, this.referenceWire)
    }
    setSurfaceOpacity(material, this.nominalOpacity())
    const mesh = new THREE.Mesh(geometry, material)
    return preparedHandle(geometry, material, 'reference', () => {
      this.disposeNominal()
      this.nominalMesh = mesh
      this.nominalMesh.visible = false
      this.nominalMesh.renderOrder = 1
      this.scene.add(this.nominalMesh)
      // Cut with the rest, if the section view is cutting.
      this.applySlice()
      if (offThread) this.treeFrom(offThread, geometry)
      this.primeClosedShells('nominal', geometry)
      this.warmPrograms()
      this.invalidate()
    })
  }

  clearScan(): void {
    this.disposeMesh()
    this.layerStaged = false
    this.syncStage()
    this.setPreview(null)
    this.setAlignment(null)
    // A run under way may hold the scan's material: started again on what
    // is left.
    this.warmPrograms()
    this.invalidate()
  }

  clearNominal(): void {
    this.disposeNominal()
    this.setReferenceMap(null)
    this.warmPrograms()
    this.invalidate()
  }

  /** Bake a datum alignment into the scan's vertices. Vertex order is
   *  untouched, so painted regions, element ownership and the deviation field
   *  all stay valid; only the coordinates (and the BVH built over them)
   *  change. The BVH is refitted, not rebuilt: the triangles are the same, so
   *  only the boxes round them move. */
  applyTransform(m: Rigid): void {
    if (!this.mesh) return
    const geometry = this.mesh.geometry as THREE.BufferGeometry
    const positions = geometry.getAttribute('position') as THREE.BufferAttribute
    const normals = geometry.getAttribute('normal') as THREE.BufferAttribute
    rigidApplyToPoints(m, positions.array as Float32Array)
    rigidRotateVectors(m, normals.array as Float32Array)
    positions.needsUpdate = true
    normals.needsUpdate = true
    // The points moved: the index is of the old places. Built again when a
    // pick next wants it, not here — an alignment may bake several moves in
    // a row, and only the last places are picked on.
    this.cloudGrid = null
    // Also renews the bounding box and sphere. A cloud has no tree to refit.
    if (this.cloud) {
      geometry.computeBoundingBox()
      geometry.computeBoundingSphere()
    } else refitAfterRigid(geometry)
    // The edited copy — or the scan, while the copy is shown — is in the same
    // frame, and moves with it.
    if (this.other) {
      const g = this.other.geometry
      rigidApplyToPoints(m, g.getAttribute('position').array as Float32Array)
      rigidRotateVectors(m, g.getAttribute('normal').array as Float32Array)
      g.getAttribute('position').needsUpdate = true
      g.getAttribute('normal').needsUpdate = true
      refitAfterRigid(g)
      this.other.axis = rotatedDirection(m, this.other.axis)
    }
    // So does whatever the layers keep in the scan's frame.
    for (const layer of this.layers) layer.partMoved?.(m)
    // Keep framing the part broadside: its long axis moved with it.
    this.scanAxis = rotatedDirection(m, this.scanAxis)
    this.frameCamera(geometry.boundingBox!, this.scanAxis)
  }

  /** Column-major 4×4 carrying the scan into the reference's frame, or null
   *  for an unaligned scan sitting in its own. */
  setAlignment(columnMajor: number[] | null): void {
    if (columnMajor) this.alignMatrix.fromArray(columnMajor)
    else this.alignMatrix.identity()
    this.updatePartMatrix()
  }

  /**
   * Show a datum alignment before it is baked: the scan, and everything
   * measured on it, swings onto the axes the draft would put it on. Pass null
   * to put it back.
   *
   * Nothing about the geometry changes — this is a matrix on the group, so it
   * costs a matrix write rather than a pass over a million vertices and a BVH
   * rebuild, and can therefore follow every pick and every axis change. Scan
   * coordinates are unaffected: picking already reads hits back through the
   * group's matrix, so points clicked on the previewed part land where they
   * would have landed on the part sitting still.
   *
   * The camera stays where the operator put it. A preview that re-framed as
   * well would take their zoom away on every pick, and the part is only being
   * tried on for size here — applying the alignment is what re-frames.
   */
  setAlignPreview(columnMajor: number[] | null): void {
    // Filling one slot re-runs this with the pose unchanged; there is nothing
    // to do then, and the scan is the largest thing in the scene.
    const next = columnMajor ? new THREE.Matrix4().fromArray(columnMajor) : new THREE.Matrix4()
    if (next.equals(this.previewMatrix)) return
    this.previewMatrix.copy(next)
    this.updatePartMatrix()

    const geometry = this.mesh?.geometry as THREE.BufferGeometry | undefined
    if (!geometry?.boundingSphere) return
    // The preview turns the part about the picked feature and drops that
    // feature onto the global zero plane, so the clip planes — which follow the
    // scan, not the camera — have to be re-centred on where it now sits, or the
    // far side of a large rotation is sliced off.
    const moved = geometry.boundingSphere.clone().applyMatrix4(this.partGroup.matrix)
    // The smallest sphere holding both the framed scene and the moved scan,
    // written absolutely: clearing the preview or a smaller rotation must
    // shrink the clip range back, not leave it where the largest swing put it.
    const base = this.framedClip
    const d = moved.center.distanceTo(base.center)
    if (moved.radius >= d + base.radius) {
      this.clipSphere.center.copy(moved.center)
      this.clipSphere.radius = moved.radius
    } else if (base.radius >= d + moved.radius) {
      this.clipSphere.center.copy(base.center)
      this.clipSphere.radius = base.radius
    } else {
      const radius = (d + base.radius + moved.radius) / 2
      this.clipSphere.center
        .copy(moved.center)
        .sub(base.center)
        .normalize()
        .multiplyScalar(radius - base.radius)
        .add(base.center)
      this.clipSphere.radius = radius
    }
  }

  private updatePartMatrix(): void {
    this.partGroup.matrix.multiplyMatrices(this.alignMatrix, this.previewMatrix)
    this.partGroup.matrixWorldNeedsUpdate = true
    this.partGroup.updateMatrixWorld(true)
    // The cut is a world plane through a part that just moved.
    if (this.slice || this.sectionView) this.applySlice()
    this.invalidate()
  }

  setNominalVisible(visible: boolean): void {
    if (this.nominalMesh) this.nominalMesh.visible = visible
    this.invalidate()
  }

  /** The deviation map on the reference: the reference cut finer
   *  (core/deviation/onReference.ts), a colour per vertex of it, drawn in
   *  the reference's place while shown. Null takes it away. */
  setReferenceMap(mesh: { positions: Float32Array; normals: Float32Array; indices: Uint32Array } | null): void {
    this.referenceMapColored = null
    if (this.referenceMapMesh) {
      const old = this.referenceMapMesh.geometry as THREE.BufferGeometry
      forgetTree(old)
      old.disposeBoundsTree?.()
      old.dispose()
      ;(this.referenceMapMesh.material as THREE.Material).dispose()
      this.scene.remove(this.referenceMapMesh)
      this.referenceMapMesh = null
    }
    if (mesh) {
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3))
      geometry.setAttribute('normal', new THREE.BufferAttribute(mesh.normals, 3))
      geometry.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(mesh.positions.length).fill(160), 3, true))
      geometry.setIndex(new THREE.BufferAttribute(mesh.indices, 1))
      geometry.computeBoundingBox()
      geometry.computeBoundingSphere()
      this.referenceMapMesh = new THREE.Mesh(geometry, referenceMapMaterial())
      // Cut as the reference is, if the section view is on.
      ;(this.referenceMapMesh.material as THREE.Material).clippingPlanes = this.sectioned ? this.slicePlanes : null
      this.referenceMapMesh.visible = false
      this.referenceMapMesh.renderOrder = 1
      this.scene.add(this.referenceMapMesh)
      // The hover reading and the pins are taken off it (pickShown): up to
      // two million triangles want a tree, built off the thread where the
      // app has wired that, as the reference's own is.
      if (this.boundsTreeFrom) this.treeFrom(this.boundsTreeFrom, geometry)
      else geometry.computeBoundsTree()
      // Its program was warmed with the reference's; a run is cheap when
      // every kind is warm already.
      this.warmPrograms()
    }
    this.invalidate()
  }

  /** The deviation as volumes drawn over the parts (see VolumeLayer), or
   *  none; shown or not; one region lit, by its index in the list. */
  setVolumeRegions(volume: VolumeDeviation | null): void {
    this.volumeLayer.set(volume)
    this.invalidate()
  }

  setVolumeVisible(visible: boolean): void {
    this.volumeLayer.setVisible(visible)
    this.invalidate()
  }

  highlightVolumeRegion(region: number | null): void {
    this.volumeLayer.highlight(region)
    this.invalidate()
  }

  /** The colours of the map on the reference, three bytes a vertex of its
   *  finer mesh. */
  setReferenceMapColors(colors: Uint8Array): void {
    const attr = this.referenceMapMesh?.geometry.getAttribute('color') as THREE.BufferAttribute | undefined
    if (!attr) return
    if (attr.array.length !== colors.length) {
      this.referenceMapColored = 'unfit'
      return
    }
    this.referenceMapColored = 'painted'
    ;(attr.array as Uint8Array).set(colors)
    attr.needsUpdate = true
    this.invalidate()
  }

  /** The map on the reference drawn — and the reference itself not, under
   *  it — or put away. */
  setReferenceMapVisible(visible: boolean): void {
    if (this.referenceMapMesh) this.referenceMapMesh.visible = visible
    this.overlays.retestOcclusion()
    this.requestHover()
    this.invalidate()
  }

  /** What a measured map is painted on now, as the stage draws it — for
   *  an answer that says what a picture shows: the scan's colours (see
   *  RegionColors.fieldState) and whether the scan is drawn; the map on
   *  the reference, its colours, and whether it is drawn; and whether the
   *  reference itself is drawn, a ghost or solid. */
  mapPainted(): { scan: 'painted' | 'unfit' | null; scanShown: boolean; reference: 'painted' | 'unfit' | null; referenceShown: boolean; nominalShown: boolean; nominalGhost: boolean } {
    return {
      scan: this.regions.fieldState,
      scanShown: this.scanShown(),
      reference: this.referenceMapColored,
      referenceShown: Boolean(this.referenceMapMesh?.visible),
      nominalShown: this.nominalShown(),
      nominalGhost: this.nominalGhost,
    }
  }

  setScanVisible(visible: boolean): void {
    if (this.mesh) this.mesh.visible = visible
    this.invalidate()
  }

  /** The scan as a triangle mesh — null for a point cloud, and with none
   *  loaded: what walks, caps or clusters triangles asks for this. */
  private scanAsMesh(): THREE.Mesh | null {
    return this.mesh instanceof THREE.Mesh ? this.mesh : null
  }

  /** Whether the scan is drawn — false with none loaded. */
  scanShown(): boolean {
    return Boolean(this.mesh?.visible)
  }

  /** Whether the reference part is drawn — false with none loaded. */
  nominalShown(): boolean {
    return Boolean(this.nominalMesh?.visible)
  }

  /** The finished sections, and the element overlays, shown or put away as
   *  a whole — what a picture of the part on its own asks for. The
   *  workspace sets them again as it has them on its next update. */
  sectionsShown(): boolean {
    return this.sections.shown()
  }

  setSectionsShown(on: boolean): void {
    this.sections.setShown(on)
    this.invalidate()
  }

  elementsShown(): boolean {
    return this.overlays.shown()
  }

  setElementsShown(on: boolean): void {
    this.overlays.setShown(on)
    this.invalidate()
  }

  labelsShown(): boolean {
    return !this.container.classList.contains('nolabels')
  }

  /** Frame a box, in the frame the part is measured in now — a place on the
   *  part looked at closely, as fitToView frames the whole of it.
   *
   *  A zoom, not a new scene: the camera closes in on the box, but the clip
   *  planes go on taking in everything they did, the box added should it
   *  reach further. Planes bracketing the box alone slice away all in front
   *  of it and behind it, and the view turned or zoomed back out shows the
   *  part cut to a slab round the place. With `across`, a square that many
   *  millimetres on a side fits the view, the box in its middle. */
  fitBox(min: Vec3, max: Vec3, across?: number): void {
    const box = new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max))
    if (box.isEmpty()) return
    const place = box.getBoundingSphere(new THREE.Sphere())
    const clip = new THREE.Sphere(this.clipSphere.center.clone(), this.clipSphere.radius).union(place)
    const framed = new THREE.Sphere(this.framedClip.center.clone(), this.framedClip.radius).union(place)
    this.viewport.fitCamera(box, across)
    this.clipSphere.center.copy(clip.center)
    this.clipSphere.radius = clip.radius
    this.framedClip.center.copy(framed.center)
    this.framedClip.radius = framed.radius
    this.invalidate()
  }

  /**
   * An edited copy of the scan — its render arrays, laid out as a scan's
   * are, in the scan's frame — or null to throw it away. It waits beside the
   * scan until showEdited puts it in the scan's place; a copy replaced while
   * it is shown stays shown.
   */
  setEditedMesh(
    mesh: {
      positions: Float32Array
      indices: Uint32Array
      normals: Float32Array
      wireSlots?: Uint8Array
      copyOf: Uint32Array
    } | null,
  ): void {
    const shown = this.editedShown
    if (shown) this.swapSlots()
    if (this.other) {
      this.other.geometry.disposeBoundsTree?.()
      this.other.geometry.dispose()
      this.other.regions.detach()
      this.other = null
    }
    if (mesh && this.mesh) {
      const geometry = new THREE.BufferGeometry()
      const { colors, paint, tint } = this.layOutScan(
        geometry,
        mesh.positions,
        mesh.indices,
        mesh.normals,
        mesh.wireSlots,
        mesh.copyOf,
        null,
        false,
      )
      geometry.computeBoundsTree()
      const own = mesh.positions.length / 3 - mesh.copyOf.length
      const regions = new RegionColors(this.theme.surface)
      regions.attach(colors, paint, tint, own, mesh.copyOf)
      this.other = {
        geometry,
        colorAttr: geometry.getAttribute('color') as THREE.BufferAttribute,
        tintAttr: geometry.getAttribute('tint') as THREE.BufferAttribute,
        paintAttr: geometry.getAttribute('paint') as THREE.BufferAttribute,
        scanVertices: own,
        copyOf: mesh.copyOf,
        regions,
        modelRadius: Math.max(geometry.boundingBox!.min.distanceTo(geometry.boundingBox!.max) / 2, 1e-4),
        axis: principalAxis(mesh.positions),
      }
      if (shown) this.swapSlots()
    }
    this.invalidate()
  }

  /** Show the edited copy in the scan's place, or the scan again.
   *  Everything that works on the surface on screen works on the copy while
   *  it is shown: the marking, a map painted on it, picking, the slice. The
   *  scan keeps its element tints and its maps out of sight, and has them
   *  back as it was. */
  showEdited(on: boolean): void {
    if (on === this.editedShown || (on && !this.other)) return
    this.swapSlots()
  }

  /** Whether the edited copy is what is on screen in the scan's place. */
  showingEdited(): boolean {
    return this.editedShown
  }

  /** Trade the layout on screen for the one waiting — see showEdited. The
   *  mesh object, its material and everything set on them stay; only the
   *  geometry and the channels painted on it change hands. The compositor
   *  keeps its identity, since the marking holds it, and trades its state. */
  private swapSlots(): void {
    const next = this.other
    const mesh = this.mesh
    if (!next || !mesh || !this.colorAttr || !this.tintAttr || !this.paintAttr) return
    this.marking.meshDisposed()
    this.regions.exchange(next.regions)
    const waiting: SlotLayout = {
      geometry: mesh.geometry as THREE.BufferGeometry,
      colorAttr: this.colorAttr,
      tintAttr: this.tintAttr,
      paintAttr: this.paintAttr,
      scanVertices: this.scanVertices,
      copyOf: this.copyOf,
      regions: next.regions,
      modelRadius: this.modelRadius,
      axis: this.scanAxis,
    }
    mesh.geometry = next.geometry
    this.colorAttr = next.colorAttr
    this.tintAttr = next.tintAttr
    this.paintAttr = next.paintAttr
    this.scanVertices = next.scanVertices
    this.copyOf = next.copyOf
    this.modelRadius = next.modelRadius
    this.syncStage()
    this.scanAxis = next.axis
    this.synced = { color: -1, tint: -1, paint: -1 }
    // Painted while it waited: uploaded afresh.
    this.colorAttr.needsUpdate = true
    this.tintAttr.needsUpdate = true
    this.paintAttr.needsUpdate = true
    this.other = waiting
    this.editedShown = !this.editedShown
    // The slice's cap is cut from the geometry on screen.
    this.applySlice()
    this.hoverDirty = true
    this.invalidate()
  }

  /** The compositor holding the scan's own colouring — its element tints, a
   *  fit's preview — wherever the scan is: on screen, or waiting while the
   *  edited copy is shown. */
  private scanRegions(): RegionColors {
    return this.editedShown && this.other ? this.other.regions : this.regions
  }

  /** The scan's colouring changed: uploaded now if it is on screen, or when
   *  it comes back. */
  private scanRepainted(): void {
    if (!this.editedShown) this.surfaceRepainted()
  }

  /**
   * The scan's geometry replaced by another version of the same scan — an
   * edit of it, or the one before an edit, on undo. The mesh, its material
   * and everything set on them stay: whether it is shown, how it is shaded,
   * the slice through it, the pose its group holds, the camera. The
   * colouring starts over bare, because regions, fields and marks are all
   * keyed by vertex number and the numbers are the new geometry's: whoever
   * changed the scan paints them on again. What the layers made of the old
   * scan goes.
   */
  replaceScan(
    positions: Float32Array,
    indices: Uint32Array,
    normals: Float32Array,
    wireSlots: Uint8Array | undefined,
    copyOf: Uint32Array,
    surface: Uint8Array | null = null,
    cloud?: { spacing: number },
  ): void {
    if (!this.mesh) return
    // A cloud and a mesh are drawn by different objects: a swap from one to
    // the other puts the new one in, held where the old one was and shown or
    // not as it was. The camera frames the new part.
    if (Boolean(cloud) !== Boolean(this.cloud)) {
      const held = this.alignMatrix.toArray()
      const shown = this.mesh.visible
      this.prepareMesh(positions, indices, normals, wireSlots, copyOf, surface, cloud).commit()
      this.setAlignment(held)
      this.setScanVisible(shown)
      return
    }
    if (cloud) this.cloud?.setSpacing(cloud.spacing)
    this.cloudGrid = null
    // A copy of the scan that went is not a copy of this one.
    this.setEditedMesh(null)
    const geometry = this.mesh.geometry as THREE.BufferGeometry
    this.marking.meshDisposed()
    // Keyed by vertex number, like the colouring: whoever moves this scan
    // lays them on again, over its own count of vertices — the buffer kept
    // between plays goes too.
    this.dropDeflection()
    this.releaseDeflect(geometry)
    for (const layer of this.layers) layer.scanReplaced?.()
    forgetTree(geometry)
    geometry.disposeBoundsTree?.()
    geometry.dispose()
    const { colors, paint, tint } = this.layOutScan(geometry, positions, indices, normals, wireSlots, copyOf, null, true, surface)
    this.regions.attach(colors, paint, tint, this.scanVertices, copyOf)
    if (this.cloud) this.cloudGridFor(this.cloud)
    else geometry.computeBoundsTree()
    this.modelRadius = Math.max(geometry.boundingBox!.min.distanceTo(geometry.boundingBox!.max) / 2, 1e-4)
    this.scanAxis = principalAxis(positions)
    this.syncStage()
    // The cap is cut from the geometry.
    this.applySlice()
    this.invalidate()
  }

  /**
   * Whether the reference is a ghost or a solid part.
   *
   * A ghost is right while it is being fitted, where the scan has to be
   * readable through it. It is useless for confirming that the right file was
   * loaded, though: once aligned it lies inside a scan of nearly the same
   * shape, fails the depth test almost everywhere, and simply cannot be seen.
   * Solid — writing depth, fully opaque — is what makes it a part that can be
   * looked at.
   */
  setNominalGhost(ghost: boolean): void {
    this.nominalGhost = ghost
    this.setReferenceBackfaceTint(this.referenceBackfaces)
    if (!this.nominalMesh) return
    setSurfaceOpacity(this.nominalMesh.material as THREE.MeshStandardMaterial, this.nominalOpacity())
    this.updateCaps()
    this.invalidate()
  }

  /** Frame the camera so that both models are on screen, wherever the
   *  reference happens to sit before anything has been fitted. */
  frameAll(): void {
    const box = new THREE.Box3()
    this.partGroup.updateMatrixWorld(true)
    if (this.mesh) {
      const g = this.mesh.geometry as THREE.BufferGeometry
      if (g.boundingBox) box.union(g.boundingBox.clone().applyMatrix4(this.partGroup.matrixWorld))
    } else {
      // No scan: what a layer stands in its place is the part.
      for (const layer of this.layers) {
        const b = layer.frameBox?.()
        if (b) box.union(b.clone().applyMatrix4(this.partGroup.matrixWorld))
      }
    }
    if (this.nominalMesh) {
      const g = this.nominalMesh.geometry as THREE.BufferGeometry
      if (g.boundingBox) box.union(g.boundingBox)
    }
    if (box.isEmpty()) return
    // A scan is framed across its long axis; anything else on a blank stage
    // from the standard three-quarter view, with room round it to work into.
    if (this.mesh || this.nominalMesh) this.frameCamera(box, this.scanAxis)
    else this.frameCamera(box.clone().expandByScalar(box.min.distanceTo(box.max) * 0.3), null)
  }

  /** Paint the scan from a measured map — deviation, wall thickness — or pass
   *  null to hand the surface back to the element colours. The map already on
   *  the surface is not laid on or uploaded again; `repainted` says that the
   *  array was painted afresh since it was last handed over. */
  setFieldColors(colors: Uint8Array | null, repainted = false): void {
    const painted = this.regions.setFieldColors(colors, repainted)
    this.invalidate()
    if (!painted) return
    this.surfaceRepainted()
  }

  /**
   * Play a map as motion, or pass null to put the scan back at rest as
   * measured. `vectors` is each scan vertex's offset off the ideal surface,
   * three floats per vertex — see core/deviation/deflection.ts — for the
   * surface on screen now; a buffer that runs on past the scan's vertices
   * (a map measured over the shading copies too) is read for those only.
   *
   * A new map, or the same one with the search distance moved, carries on
   * from wherever the loop is. A loop that is starting starts from the scan
   * as it is on screen.
   */
  setDeflection(vectors: Float32Array | null): void {
    const geometry = this.mesh?.geometry as THREE.BufferGeometry | undefined
    const fits = vectors !== null && geometry !== undefined && this.scanVertices > 0 &&
      vectors.length >= this.scanVertices * 3
    const running = fits && this.deflection?.geometry === geometry
    if (!running) this.dropDeflection()
    if (fits) {
      this.deflection = { vectors, geometry }
      this.layOutDeflection()
      if (!running) {
        this.deflectStart = performance.now() - deflectionStartPhase(this.deflectScale) * DEFLECTION_PERIOD_MS
      }
      // Bounded by the scan at rest, and the loop carries it past that.
      this.mesh!.frustumCulled = false
    }
    this.invalidate()
  }

  /** How many times the deviation is exaggerated at the top of the loop. */
  setDeflectionScale(scale: number): void {
    if (!(scale > 0) || scale === this.deflectScale) return
    this.deflectScale = scale
    this.invalidate()
  }

  /** Lay the offsets on the geometry they belong to, if it is on screen. The
   *  copies sharp edges were split into take their vertex's: moved apart,
   *  the two sides of a sharp edge would open a crack along it. */
  private layOutDeflection(): void {
    const d = this.deflection
    if (!d || d.geometry !== this.mesh?.geometry) return
    const count = d.geometry.getAttribute('position').count
    const own = this.scanVertices
    let attr = d.geometry.getAttribute('deflect') as THREE.BufferAttribute | undefined
    if (attr && attr.count !== count) {
      this.releaseDeflect(d.geometry)
      attr = undefined
    }
    if (!attr) {
      attr = new THREE.BufferAttribute(new Float32Array(count * 3), 3)
      d.geometry.setAttribute('deflect', attr)
    }
    const a = attr.array as Float32Array
    a.set(d.vectors.subarray(0, own * 3))
    const c = this.copyOf
    for (let k = 0; k < c.length; k++) {
      const dst = (own + k) * 3, src = c[k] * 3
      a[dst] = a[src]
      a[dst + 1] = a[src + 1]
      a[dst + 2] = a[src + 2]
    }
    attr.needsUpdate = true
  }

  /** Back at rest. While held (see setDeflectionHeld) the offsets' buffer
   *  stays on the geometry, drawn with nothing added: letting it go means
   *  disposing the geometry and sending the whole scan to the GPU again, and
   *  while the map is up the loop is stopped and started again often. Not
   *  held, it is taken off the geometry it was laid on. */
  private dropDeflection(): void {
    const d = this.deflection
    this.deflection = null
    this.uDeflect.value = 0
    if (this.mesh) this.mesh.frustumCulled = true
    if (d && !this.deflectHeld) this.releaseDeflect(d.geometry)
  }

  /** Keep the offsets' buffer on the scan between plays — while the
   *  deviation workspace is on screen — or stop keeping it. Let go, it is
   *  released at once from the scan and from an edited copy waiting beside
   *  it, whichever it was laid on, but for a loop still playing, which lets
   *  its own go when it stops. */
  setDeflectionHeld(held: boolean): void {
    this.deflectHeld = held
    if (held) return
    for (const geometry of [this.mesh?.geometry, this.other?.geometry]) {
      if (geometry && geometry !== this.deflection?.geometry) this.releaseDeflect(geometry as THREE.BufferGeometry)
    }
  }

  /** Take the offsets' attribute off a geometry, GPU buffer and all. three.js
   *  lets an attribute's buffer go only when its geometry is disposed, so it
   *  is: the rest of the scan is uploaded again on the next frame it is
   *  drawn — once, the price of not keeping a buffer the size of the
   *  positions once the map is put away. */
  private releaseDeflect(geometry: THREE.BufferGeometry): void {
    if (!geometry.getAttribute('deflect')) return
    geometry.dispose()
    geometry.deleteAttribute('deflect')
  }

  /** Where the loop is this frame. Playing, it draws every frame — that is
   *  what it is for; at rest it costs a comparison. */
  private stepDeflection(): void {
    if (!this.deflectionPlaying()) {
      // Off the geometry on screen, the attribute is not there to be read
      // and the shader must not add anything at all.
      if (this.uDeflect.value !== 0) {
        this.uDeflect.value = 0
        this.invalidate()
      }
      return
    }
    const phase = (performance.now() - this.deflectStart) / DEFLECTION_PERIOD_MS
    this.uDeflect.value = deflectionFactor(phase, this.deflectScale) - 1
    this.invalidate()
  }

  /** Whether the loop is playing: there is motion, laid on the geometry on
   *  screen, and the scan is shown. */
  private deflectionPlaying(): boolean {
    const d = this.deflection
    return d !== null && this.mesh !== null && this.mesh.visible && d.geometry === this.mesh.geometry
  }

  /** Paint a reading on some of the scan's vertices, leaving the rest as
   *  they are, or pass null to lift it. See regionColors.setSparseField. */
  setSparseField(subset: Uint32Array | null, rgb: Uint8Array | null): void {
    if (!this.scanRegions().setSparseField(subset, rgb)) return
    this.scanRepainted()
    this.invalidate()
  }

  /** The scan's own vertices, as the viewport holds them — every datum
   *  alignment baked in — without the shading copies past them. A view
   *  into the live buffer: copy before handing it anywhere. */
  scanPositions(): Float32Array | null {
    const g = this.scanGeometry()
    if (!g) return null
    const a = g.getAttribute('position') as THREE.BufferAttribute | undefined
    if (!a) return null
    return (a.array as Float32Array).subarray(0, this.scanVertexCount() * 3)
  }

  /** The scan's triangles over its own vertices — a shading copy folded
   *  back to the vertex it was cut from — a fresh array, for a worker that
   *  wants the scan as a surface. */
  scanIndices(): Uint32Array | null {
    const g = this.scanGeometry()
    const index = g?.getIndex()
    if (!g || !index) return null
    const src = index.array as Uint32Array
    const out = new Uint32Array(src.length)
    const own = this.scanVertexCount()
    const copyOf = this.editedShown && this.other ? this.other.copyOf : this.copyOf
    for (let i = 0; i < src.length; i++) out[i] = src[i] < own ? src[i] : copyOf[src[i] - own]
    return out
  }

  /** The colour the scan wears at one of its vertices, for the development
   *  hook and the end-to-end checks. */
  scanColorAt(v: number): [number, number, number] | null {
    const a = this.editedShown && this.other ? this.other.colorAttr : this.colorAttr
    if (!a || v < 0 || v >= this.scanVertexCount()) return null
    const c = a.array as Uint8Array
    return [c[v * 3], c[v * 3 + 1], c[v * 3 + 2]]
  }

  /** Switch the surface tint of the given elements off (and everyone else's
   *  back on). Cheap enough to run on every visibility toggle. */
  setHiddenRegions(ids: readonly number[]): void {
    if (!this.scanRegions().setHiddenRegions(ids)) return
    this.scanRepainted()
    this.invalidate()
  }

  private disposeNominal(): void {
    if (!this.nominalMesh) return
    this.referenceCap = this.keepCap(this.referenceCap, null)
    const geometry = this.nominalMesh.geometry as THREE.BufferGeometry
    forgetTree(geometry)
    geometry.disposeBoundsTree?.()
    geometry.dispose()
    ;(this.nominalMesh.material as THREE.Material).dispose()
    this.scene.remove(this.nominalMesh)
    this.nominalMesh = null
  }

  /** Swap the scan for its coarse proxy while the camera moves, and back
   *  once it settles — see lod.ts. The full mesh is kept, only not drawn:
   *  its draw range is emptied, so picks still go through it. */
  private stepLod(): void {
    const now = performance.now()
    const moving = this.lodLatch.update(this.camera.matrixWorld.elements, now)
    // Only once the full scan has been seen to turn slowly: on a machine
    // that keeps up, the swap is a distraction for nothing.
    // A cloud has no triangles to cluster: it is drawn whole.
    const scanMesh = this.scanAsMesh()
    const slow = scanMesh !== null && this.lodSlow.note(now, this.lodLatch.changed)
    const want = moving && slow && scanMesh ? this.lodProxyFor(scanMesh) : null
    // `?? null`: with no proxy shown and none wanted, undefined against null
    // would count as a change and invalidate every frame.
    if (want === (this.lodShown?.proxy ?? null)) return
    this.hideLod()
    if (want && this.mesh) {
      const geometry = this.mesh.geometry as THREE.BufferGeometry
      this.mesh.add(want)
      geometry.setDrawRange(0, 0)
      this.lodShown = { proxy: want, geometry }
    }
    this.invalidate()
  }

  private hideLod(): void {
    if (!this.lodShown) return
    this.lodShown.geometry.setDrawRange(0, Infinity)
    this.lodShown.proxy.removeFromParent()
    this.lodShown = null
  }

  /** The proxy of the scan as it stands, made on first need and kept until
   *  its arrays change hands; null for a scan small enough to draw whole. */
  private lodProxyFor(mesh: THREE.Mesh): THREE.Mesh | null {
    const geometry = mesh.geometry as THREE.BufferGeometry
    const position = geometry.getAttribute('position')
    const index = geometry.index
    if (!index || !position) return null
    const c = this.lodCache
    if (c && c.geometry === geometry && c.position === position.array && c.index === index.array) return c.proxy
    this.dropLod()
    // The normals keep a thin wall's two skins apart — see clusterIndices.
    const normal = geometry.getAttribute('normal')
    const cut = clusterIndices(
      position.array as Float32Array,
      index.array as Uint32Array,
      undefined,
      normal ? (normal.array as Float32Array) : null,
    )
    let proxy: THREE.Mesh | null = null
    if (cut) {
      const shell = new THREE.BufferGeometry()
      shell.setIndex(new THREE.BufferAttribute(cut, 1))
      proxy = new THREE.Mesh(shell, mesh.material)
      proxy.frustumCulled = false
      proxy.raycast = () => {}
      // The scan's attributes are borrowed as drawn, so colours, deviation
      // and paint are whatever the full mesh carries this frame.
      const p = proxy
      p.onBeforeRender = (...args) => {
        const full = mesh.geometry as THREE.BufferGeometry
        for (const name of Object.keys(shell.attributes)) if (!full.getAttribute(name)) shell.deleteAttribute(name)
        for (const [name, attr] of Object.entries(full.attributes)) {
          if (shell.getAttribute(name) !== attr) shell.setAttribute(name, attr)
        }
        p.material = mesh.material
        mesh.onBeforeRender(...args)
      }
    }
    this.lodCache = { geometry, position: position.array, index: index.array, proxy }
    return proxy
  }

  private dropLod(): void {
    this.hideLod()
    this.lodCache?.proxy?.geometry.dispose()
    this.lodCache = null
  }

  private disposeMesh(): void {
    this.dropLod()
    // A new scan is timed afresh.
    this.lodSlow.reset()
    this.setEditedMesh(null)
    this.regions.detach()
    this.marking.meshDisposed()
    this.dropDeflection()
    // What the layers made of the scan goes with it.
    for (const layer of this.layers) layer.scanReplaced?.()
    if (!this.mesh) return
    this.scanCap = this.keepCap(this.scanCap, null)
    const geometry = this.mesh.geometry as THREE.BufferGeometry
    forgetTree(geometry)
    geometry.disposeBoundsTree?.()
    geometry.dispose()
    ;(this.mesh.material as THREE.Material).dispose()
    this.partGroup.remove(this.mesh)
    this.mesh = null
    this.cloud = null
    this.cloudGrid = null
    this.colorAttr = null
    this.tintAttr = null
    this.paintAttr = null
    this.scanVertices = 0
    this.copyOf = new Uint32Array(0)
  }

  dispose(): void {
    this.volumeLayer.dispose()
    this.setReferenceMap(null)
    for (const layer of [...this.layers]) layer.dispose()
    this.layers = []
    this.marking.dispose()
    this.pinWindowGesture.dispose()
    this.grips.dispose()
    this.overlays.dispose()
    this.sections.dispose()
    this.stage.dispose()
    this.gizmo.dispose()
    this.disposeNominal()
    this.disposeMesh()
    this.cancelWarm()
    for (const { keep } of this.warmKeepers.values()) keep.dispose()
    this.warmKeepers.clear()
    this.viewport.dispose()
  }

  // ---- the plugins' layers -----------------------------------------------------

  /** Add a plugin's layer — see sceneLayers.ts. The returned function takes
   *  it away again, disposing it. */
  addLayer(layer: SceneLayer): () => void {
    this.layers.push(layer)
    this.hoverDirty = true
    if (layer.drawsCoordinatePlanes) this.syncStage()
    this.invalidate()
    return () => {
      const i = this.layers.indexOf(layer)
      if (i < 0) return
      this.layers.splice(i, 1)
      layer.dispose()
      if (layer.drawsCoordinatePlanes) this.syncStage()
      this.invalidate()
    }
  }

  /** What a layer is lent of this viewport. */
  layerHost(): SceneLayerHost {
    return {
      scene: this.scene,
      partGroup: this.partGroup,
      raycaster: this.raycaster,
      canvas: this.viewport.renderer.domElement,
      canvasRect: () => this.viewport.canvasRect(),
      container: this.container,
      camera: () => this.viewport.view,
      worldPerPixel: () => this.viewport.worldPerPixel(),
      setPickRay: (x, y) => this.setPickRay(x, y),
      invalidate: this.invalidate,
      requestHover: this.requestHover,
      setCursor: (cursor) => {
        this.viewport.renderer.domElement.style.cursor = cursor
      },
      claimDrag: (on) => this.claimDrag('layer', on),
      theme: () => this.theme,
      modelRadius: () => this.modelRadius,
      modelCenter: () => this.modelCenter(),
      hasScan: () => this.mesh !== null,
      pickScan: (x, y) => this.pick(x, y),
      scanDistanceAt: (x, y) => this.scanDistanceAt(x, y),
      clipPlanes: () => this.slicePlanes,
      scanOpacity: () => this.scanOpacity(),
      click: (x, y, additive) => this.handleClick(x, y, additive),
      sizeStage: (radius, frame) => this.sizeStage(radius, frame),
      takeIn: (part, framing) => this.takeIn(part, framing),
      framedSphere: () => new THREE.Sphere(this.framedClip.center.clone(), this.framedClip.radius),
      coordinatePlanesChanged: () => {
        this.syncStage()
        this.invalidate()
      },
    }
  }

  /** With no scan, open the stage for building on: `radius` as the part's
   *  size, the camera on a cube of it about the origin — what Measure does
   *  for a construction made before any scan. Nothing over a scan, or once
   *  a layer has sized the stage. */
  stageWithoutScan(radius: number): void {
    if (this.mesh || this.layerStaged) return
    const r = radius / Math.sqrt(3)
    this.sizeStage(radius, new THREE.Box3(new THREE.Vector3(-r, -r, -r), new THREE.Vector3(r, r, r)))
  }

  /** With no scan, a layer's size stands in for the part's — what overlays
   *  and elements are drawn at — and, given a box, the camera frames it
   *  from the stage's own view, front-top-right with Z up, as the iso key
   *  turns to. A scan loaded later sizes the stage to itself. */
  private sizeStage(radius: number, frame?: THREE.Box3): void {
    if (this.mesh) return
    this.modelRadius = radius
    this.layerStaged = true
    this.syncStage()
    if (frame) this.frameCamera(frame, null, STAGE_VIEW)
    this.invalidate()
  }

  /** With no scan, a part grown past what the camera last framed: `framing`
   *  becomes what was framed, and should `part` reach off the screen the
   *  camera flies out to take in `framing`, looking from where it looks. A
   *  view that shows it all is the operator's and stays as it is. */
  private takeIn(part: THREE.Box3, framing: THREE.Box3): void {
    if (this.mesh || framing.isEmpty()) return
    const sphere = framing.getBoundingSphere(new THREE.Sphere())
    this.framedClip.center.copy(sphere.center)
    this.framedClip.radius = sphere.radius
    if (this.viewport.boxOnScreen(part)) {
      // The clip planes reach it all the same.
      const clip = new THREE.Sphere(this.clipSphere.center.clone(), this.clipSphere.radius).union(sphere)
      this.clipSphere.center.copy(clip.center)
      this.clipSphere.radius = clip.radius
    } else this.viewport.flyToFit(framing)
    this.invalidate()
  }
}
