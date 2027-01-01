// SPDX-License-Identifier: AGPL-3.0-only
// The Mesh Tools workspace in the 3D viewport: the scan reduced for CAD, the
// wrap Wrap made with its bridges tinted, the
// islands Remove islands would take, the rims Fill holes would close — a
// click on a hole's ring fills that hole — the round holes and bosses Hole
// size found, a click choosing one, the cap a cut would close the
// part with, the part's mirror image Mirror would make, the part as Stretch
// would leave it, the units Magic extend found tinted on the part, the solids Boolean and Trim to scan are offered, and the piece
// Trim to scan made. One layer of the SceneManager (src/viewer/sceneLayers.ts),
// first in line: the rings are drawn through the part, so picked through it,
// ahead of everything behind.

import * as THREE from 'three'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js'
import type { SceneManager } from '../../../src/viewer/SceneManager'
import type { SceneLayer, SceneLayerHost } from '../../../src/viewer/sceneLayers'
import { rigidApplyToPoints } from '../../../src/core/deviation/rigid'
import { applyFinish, setSurfaceColor, type ViewTheme } from '../../../src/viewer/viewThemes'
import { patchWireframe, setSurfaceOpacity } from '../../../src/viewer/surfaceModes'
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js'
import { CAP_SLOT, CapSet, cutColor, type CapPart } from '../../../src/viewer/sliceCap'
import { clipTree } from '../../../src/viewer/clipTree'
import { refitAfterRigid } from '../../../src/viewer/bvh'
import { paintField, type Colormap, type FieldScale } from '../../../src/core/field/colormap'
import type { SectionFrame } from '../../../src/core/section/frame'
import type { Vec3 } from '../../../src/core/types'
import { unstretch } from '../core/stretch'
import type { Bore } from '../core/bores'
import { t as onScreen } from '../../../src/i18n'
import { msg } from '../words'

/** The islands a removal would take: a warning orange, unlit, so it stands
 *  off the scan's grey under every scheme. */
const ISLAND_COLOR = 0xff5a1f
/** Across the ring each island is marked with, on screen, px: a speck a
 *  pixel across is still found by it with the whole part in view. */
const ISLAND_RING_PX = 26
/** How strongly a ring shows through the part, for an island behind it or
 *  inside it. */
const ISLAND_RING_THROUGH = 0.35
/** A rim Fill holes leaves open: a slate that reads as seen, not as a
 *  warning. */
const OPEN_RIM_COLOR = 0x6b7a90
/** The solid a boolean is set up with, in the colour of what it will do:
 *  red what is taken out, green what is added, blue what is kept of both —
 *  and the body Trim to scan cuts, in the teal its break is marked in. */
const BOOLEAN_COLORS = { subtract: 0xe5484d, add: 0x30a46c, intersect: 0x3b8cff, trim: 0x12a594 } as const
/** The piece's mating face: the break's teal, the rest of it the colour a
 *  model for CAD has. */
const PIECE_MATING_COLOR = 0x12a594
/** The solids on offer that are not in hand: a slate that reads as there to
 *  be taken, not as an operation. */
const SOLID_OFFER_COLOR = 0x8b95a3
/** The mirror image Mirror would make, and the plane it is made across: a
 *  violet none of the boolean's colours nor the markings' are. */
const MIRROR_COLOR = 0x8e6bd8
/** The band Stretch stretches, and its ends: a magenta none of the other
 *  tools' colours nor the markings' are, and far from the surface's own
 *  blue-grey under every scheme. */
const STRETCH_COLOR = 0xd6409f
/** How much of that magenta the section put in takes on. */
const STRETCH_TINT = 0.5
/** The outline of the cut on the part, px: where it is in view, and where
 *  it is drawn faintly through the part. */
const STRETCH_RIM_PX = 3
const STRETCH_RIM_THROUGH_PX = 1.5
/** Magic extend's units, in Stretch's magenta: the units of the repeating
 *  stretch in two shades of it by turns — far enough apart that each unit
 *  stands out from the next — the unit copied, or the units put in,
 *  stronger, and the places a cut may go faintly while the cut is dragged.
 *  How much of the magenta each takes on. */
const PATTERN_SHADES = [0.08, 0.42] as const
const PATTERN_STRONG = 0.75
const PATTERN_VALID = 0.22
/** How far Magic extend's + and − on the stage stand off the middle of the
 *  cut, across the arrows on it, px. */
const PATTERN_STEP_PX = 40
/** At most this many stretches where a cut may go are drawn. */
const PATTERN_VALID_MAX = 8

/** Hole size's bores: a strong green that stands off the scan's grey-blue
 *  under every scheme, nearly opaque — and the one under the cursor or
 *  chosen in orange, solid, the tag beside it the same. */
const BORE_COLOR = 0x00c853
const BORE_TINT = 0.9
const BORE_LIT_COLOR = 0xff6d00
/** How near a bore's wall, on screen, a click still takes it, px. */
const BORE_PICK_PX = 6

/** Where the wrap bridges an opening rather than lying on the part: an amber
 *  that reads as surface made, not as a warning — and none of the
 *  markings' colours. */
const WRAP_BRIDGE_COLOR = 0xd9a441
/** The wrap see-through, to show what of the part is inside it. */
const WRAP_INSIDE_OPACITY = 0.28

type BooleanOpColor = keyof typeof BOOLEAN_COLORS

/** A solid on offer as drawn: see-through over the part, faintly through it,
 *  and its edges. */
interface DrawnSolid {
  key: string
  group: THREE.Group
  fill: THREE.Mesh
  through: THREE.Mesh
  edges: THREE.LineSegments
}

export class MeshScene {
  private host: SceneLayerHost
  /** The scan reduced for CAD — see setReducedMesh. */
  private reducedMesh: THREE.Mesh | null = null
  /** The piece Trim to scan made, and its mating face's gap to the part at
   *  each vertex — see setTrimmedPiece. */
  private piece: THREE.Mesh | null = null
  private pieceGap: Float32Array | null = null
  /** Its edges are the point of it, so its mesh mode is always on. */
  private reducedWire = { uWire: { value: 1 } }
  /** The wrap Wrap made, and which of its vertices bridge an opening — see
   *  setWrapMesh. */
  private wrap: THREE.Mesh | null = null
  private wrapBridge: Uint8Array | null = null
  /** The islands Remove islands would take — see setIslands. */
  private islands: THREE.Group | null = null
  /** The rims Fill holes would close, and those it would leave — see
   *  setHoles. */
  private holes: THREE.Group | null = null
  /** The middle of each hole, where its ring is, and the ring under the
   *  cursor, drawn larger — a click on it fills that hole, see onHolePick. */
  private holeCentres: Float32Array | null = null
  private hoveredHole: number | null = null
  private holeHighlight: THREE.Points | null = null
  /** Hole size's bores, each wall drawn tinted, and the tag naming the
   *  diameter of the one under the cursor or chosen — see setBores. */
  private bores: {
    list: Bore[]
    group: THREE.Group
    walls: THREE.Mesh[]
    label: (index: number) => string
    tag: CSS2DObject
  } | null = null
  private hoveredBore = -1
  private chosenBore = -1
  /** The cap a cut would close the part with, and the stretches of it that
   *  would stay open — see setCutCap. */
  private cutCap: THREE.Group | null = null
  /** The part's mirror image Mirror would make, and the plane — see
   *  setMirrorPreview. */
  private mirror: THREE.Group | null = null
  private mirrorImage: THREE.Mesh | null = null
  private mirrorSymmetric = false
  /** What setMirrorPreview asked for, and the mesh on show it was drawn
   *  from: drawn again whenever another mesh is on show (see tick). */
  private mirrorWanted: { frame: SectionFrame; symmetric: boolean } | null = null
  private mirrorSource: Float32Array | null = null
  /** The part as Stretch would leave it, and how a point picked on it is
   *  taken back to where it was — see setStretchPreview. */
  private stretch: THREE.Group | null = null
  private stretchMesh: THREE.Mesh | null = null
  private stretchShown: StretchShown | null = null
  /** The outline's line materials, sized to the canvas on every frame. */
  private stretchLines: LineMaterial[] = []
  /** The part as Magic extend shows it — as it is, or as the edit would
   *  leave it — its units tinted by where they lie along the direction, and
   *  the outlines of the cuts or joints: see setPatternView. */
  private pattern: THREE.Group | null = null
  private patternMesh: THREE.Mesh | null = null
  private patternSource: Float32Array | null = null
  private patternLines: LineMaterial[] = []
  private patternRim: Float32Array | null = null
  private patternUniforms = {
    uPatOrigin: { value: new THREE.Vector3() },
    uPatDir: { value: new THREE.Vector3(1, 0, 0) },
    uPatPitch: { value: 1 },
    uPatCut: { value: 0 },
    uPatFrom: { value: 0 },
    uPatTo: { value: 0 },
    uPatStrongFrom: { value: 0 },
    uPatStrongTo: { value: -1 },
    uPatValid: { value: Array.from({ length: PATTERN_VALID_MAX }, () => new THREE.Vector2(0, -1)) },
    uPatColor: { value: new THREE.Color(STRETCH_COLOR) },
  }
  /** The outline alone while the cut is dragged — see setStretchGuide. */
  private stretchGuide: THREE.Group | null = null
  private guideLines: LineMaterial[] = []
  /** The solids Boolean can make one with the mesh, those in hand and the
   *  one under the cursor — see setBooleanSolids. */
  private booleanSolids: DrawnSolid[] = []
  private booleanChoice: { keys: readonly string[]; op: BooleanOpColor } = { keys: [], op: 'subtract' }
  private hoveredSolid: string | null = null
  private raycaster = new THREE.Raycaster()
  /** The sprite the rings are drawn with, made on first use. */
  private islandRing: THREE.Texture | null = null
  private removeLayer: () => void
  private scratch = new THREE.Vector3()
  /** The section view's planes while it cuts the part, whether what is
   *  drawn here was dressed for them, and the caps closing the reduced mesh
   *  and the piece — see dressSection. */
  private sectionPlanes: THREE.Plane[] | null = null
  private sectionDressed = false
  private caps = new CapSet()

  /** A click on a hole's ring — see setHoles — by its place in the list of
   *  middles the holes were marked with. */
  onHolePick: ((index: number) => void) | null = null
  /** A click on one of Hole size's bores — see setBores — by its place in
   *  the list. */
  onBorePick: ((index: number) => void) | null = null
  /** A click on one of the solids Boolean is offered, by its key. */
  onSolidPick: ((key: string) => void) | null = null
  /** A click on the part as Stretch would leave it: the point clicked, taken
   *  back to where it is on the mesh before the stretch, in its frame. */
  onStretchPick: ((at: Vec3) => void) | null = null
  /** A click on the part as Magic extend shows it: the point clicked, in
   *  the mesh's frame. */
  onPatternPick: ((at: Vec3) => void) | null = null
  /** Where reach puts a part's sphere in world coordinates. */
  private reachSphere = new THREE.Sphere()
  private reachPart = new THREE.Sphere()
  /** Magic extend's + or − on the stage clicked: one unit more, or fewer. */
  onPatternStep: ((by: 1 | -1) => void) | null = null
  /** Those two buttons, beside the arrows on the cut — see setPatternSteps. */
  private patternSteps: {
    group: THREE.Group
    at: THREE.Vector3
    dir: THREE.Vector3
    buttons: { by: 1 | -1; label: CSS2DObject; button: HTMLButtonElement; placed: string }[]
  } | null = null

  /** The viewport, for the mesh on show — see setMirrorPreview. */
  private manager: SceneManager

  constructor(scene: SceneManager) {
    this.manager = scene
    this.host = scene.layerHost()
    this.removeLayer = scene.addLayer(this.layer())
  }

  private layer(): SceneLayer {
    return {
      order: 10,
      click: (x, y) => {
        if (this.patternMesh && this.onPatternPick) {
          const at = this.patternAt(x, y)
          if (at) {
            this.onPatternPick(at)
            return true
          }
        }
        if (this.stretchMesh && this.onStretchPick) {
          const at = this.stretchAt(x, y)
          if (at) {
            this.onStretchPick(at)
            return true
          }
        }
        const hole = this.holeAt(x, y)
        if (hole !== null) {
          this.onHolePick?.(hole)
          return true
        }
        if (this.bores) {
          const bore = this.boreAt(x, y)
          if (bore < 0) return false
          this.onBorePick?.(bore)
          return true
        }
        if (!this.onSolidPick) return false
        const solid = this.solidAt(x, y)
        if (solid === null) return false
        this.onSolidPick(solid)
        return true
      },
      // A hole's ring lights under the cursor, a click on it filling that
      // hole alone — and a solid Boolean is offered, a click taking it. A
      // body only shown, from the parts list, is not there to be taken.
      hover: (at) => {
        if (this.holeCentres) {
          const hole = at ? this.holeAt(at.x, at.y) : null
          if (hole !== this.hoveredHole) {
            this.hoveredHole = hole
            this.showHoveredHole()
            this.host.setCursor(hole !== null ? 'pointer' : '')
          }
          return hole !== null
        }
        // A bore's wall lights under the cursor, its diameter beside it.
        if (this.bores) {
          const bore = at ? this.boreAt(at.x, at.y) : -1
          if (bore !== this.hoveredBore) {
            this.hoveredBore = bore
            this.dressBores()
            this.host.setCursor(bore >= 0 ? 'pointer' : '')
          }
          return bore >= 0
        }
        if (this.booleanSolids.length === 0 || !this.onSolidPick) return false
        const solid = at ? this.solidAt(at.x, at.y) : null
        if (solid !== this.hoveredSolid) {
          this.hoveredSolid = solid
          this.dressBooleanSolids()
          this.host.setCursor(solid !== null ? 'pointer' : '')
        }
        return solid !== null
      },
      themeChanged: (theme) => {
        if (this.mirrorImage && this.mirrorSymmetric) this.dressMirrorImage(this.mirrorImage.material as THREE.MeshStandardMaterial, theme)
        if (this.stretchMesh) this.dressStretch(this.stretchMesh.material as THREE.MeshStandardMaterial[], theme)
        if (this.patternMesh) this.dressPattern(this.patternMesh.material as THREE.MeshStandardMaterial, theme)
        for (const child of this.cutCap?.children ?? []) {
          if (child instanceof THREE.Mesh) this.dressCutCap(child.material as THREE.MeshStandardMaterial, theme)
        }
        if (this.reducedMesh) {
          const material = this.reducedMesh.material as THREE.MeshStandardMaterial
          material.color.setHex(theme.nominal)
          applyFinish(material, theme)
        }
        if (this.piece) {
          const [skins, mating] = this.piece.material as THREE.MeshStandardMaterial[]
          skins.color.setHex(theme.nominal)
          applyFinish(skins, theme)
          applyFinish(mating, theme)
        }
        if (this.wrap) {
          applyFinish(this.wrap.material as THREE.MeshStandardMaterial, theme)
          this.paintWrap(theme.nominal)
        }
      },
      opacityChanged: (opacity) => {
        if (this.reducedMesh) setSurfaceOpacity(this.reducedMesh.material as THREE.MeshStandardMaterial, opacity)
      },
      // The section view cuts all that is drawn here, as it lies on the part;
      // a cut's own preview is the cut tool's, and stands in front of it.
      clippingChanged: (planes, section) => {
        this.sectionPlanes = section ? planes : null
        this.dressSection()
      },
      tick: (width, height) => {
        for (const m of this.stretchLines) m.resolution.set(width, height)
        for (const m of this.patternLines) m.resolution.set(width, height)
        for (const m of this.guideLines) m.resolution.set(width, height)
        this.placePatternSteps(width, height)
        this.dressSection()
        // The mesh on show changed under the mirror image — an edit landed,
        // another scan opened: drawn again from the one now on show.
        if (this.mirrorWanted && (this.manager.scanMesh()?.positions ?? null) !== this.mirrorSource) this.drawMirror()
      },
      // The reduced mesh was made in the scan's frame and stays in it: it
      // moves with the scan, and the deviation measured between them is a
      // distance no rigid move changes. So do the islands marked on it.
      partMoved: (m) => {
        // Moved in place: the mirror image is drawn again on the next frame,
        // and the stretch asked for again in the new place.
        this.mirrorSource = null
        this.disposeStretch()
        this.disposePattern()
        this.disposePatternSteps()
        for (const made of [this.reducedMesh, this.piece, this.wrap]) {
          if (!made) continue
          const geometry = made.geometry as THREE.BufferGeometry
          const at = geometry.getAttribute('position') as THREE.BufferAttribute
          rigidApplyToPoints(m, at.array as Float32Array)
          at.needsUpdate = true
          if (geometry.getAttribute('normal')) geometry.computeVertexNormals()
          refitAfterRigid(geometry)
        }
        const solids = new Set(this.booleanSolids.flatMap((d) => [d.fill.geometry, d.edges.geometry]))
        for (const geometry of [...this.islandGeometries(), ...solids]) {
          const at = geometry.getAttribute('position') as THREE.BufferAttribute
          rigidApplyToPoints(m, at.array as Float32Array)
          at.needsUpdate = true
          if (geometry.getAttribute('normal')) geometry.computeVertexNormals()
          geometry.computeBoundingSphere()
        }
      },
      // A reduction belongs to the scan it was made from, and so do the
      // islands, the rims and the cut marked on it, and a piece cut to it.
      scanReplaced: () => {
        this.disposeReduced()
        this.disposeWrap()
        this.disposePiece()
        this.disposeIslands()
        this.disposeHoles()
        this.disposeBores()
        this.disposeCutCap()
        this.disposeMirror()
        this.disposeStretch()
        this.disposeStretchGuide()
        this.disposePattern()
        this.disposePatternSteps()
        this.disposeBooleanSolids()
      },
      // An orbit pivots on the reduced mesh while it stands in for the scan,
      // and on the piece while it is shown.
      // The part Stretch or Magic extend shows lengthened reaches past the
      // scan: the clip range takes it in.
      reach: () => {
        let reach: THREE.Sphere | null = null
        for (const part of [this.stretchMesh, this.patternMesh]) {
          const sphere = part ? (part.geometry as THREE.BufferGeometry).boundingSphere : null
          if (!part || !sphere) continue
          part.updateWorldMatrix(true, false)
          const world = this.reachPart.copy(sphere).applyMatrix4(part.matrixWorld)
          reach = reach ? reach.union(world) : this.reachSphere.copy(world)
        }
        return reach
      },
      // So on the part Stretch or Magic extend draws in the scan's place —
      // its tree built at the first turn, as at the first pick.
      navTargets: () => {
        const targets = [this.reducedMesh, this.piece, this.wrap].filter((m): m is THREE.Mesh => m?.visible === true)
        for (const part of [this.stretchMesh, this.patternMesh]) {
          if (!part) continue
          const geometry = part.geometry as THREE.BufferGeometry
          if (!geometry.boundsTree) geometry.computeBoundsTree()
          targets.push(part)
        }
        return targets
      },
      dispose: () => {
        this.disposeReduced()
        this.disposeWrap()
        this.disposePiece()
        this.disposeIslands()
        this.disposeHoles()
        this.disposeCutCap()
        this.disposeMirror()
        this.disposeStretch()
        this.disposeStretchGuide()
        this.disposePattern()
        this.disposePatternSteps()
        this.disposeBooleanSolids()
        this.caps.dispose()
        this.islandRing?.dispose()
      },
    }
  }

  /** What is drawn here cut by the section view — and the reduced mesh and
   *  the piece, the parts among it, closed where they are closed. Walked
   *  every frame while it cuts, as what is drawn comes and goes with the
   *  tools; once more when it stops, to take the clip off. */
  private dressSection(): void {
    const planes = this.sectionPlanes
    if (!planes && !this.sectionDressed) return
    this.sectionDressed = planes !== null
    const roots = [this.reducedMesh, this.piece, this.wrap, this.islands, this.holes, this.holeHighlight, this.cutCap, this.pattern, ...this.booleanSolids.map((d) => d.group)]
    for (const root of roots) if (root) clipTree(root, planes)
    const parts: CapPart[] = []
    // The reduced mesh stands in for the scan, and is cut in its colour.
    if (this.reducedMesh?.visible) parts.push({ mesh: this.reducedMesh, slot: CAP_SLOT.layers, color: cutColor(CAP_SLOT.scan) })
    if (this.piece?.visible) parts.push({ mesh: this.piece, slot: CAP_SLOT.layers + 1, color: cutColor(CAP_SLOT.layers) })
    // The wrap stands for the part too, closed: cut in the scan's colour.
    if (this.wrap?.visible && !(this.wrap.material as THREE.Material).transparent) {
      parts.push({ mesh: this.wrap, slot: CAP_SLOT.layers + 2, color: cutColor(CAP_SLOT.scan) })
    }
    this.caps.update(planes, parts, this.host.theme())
  }

  /** Take the layer out of the viewport. */
  dispose(): void {
    this.removeLayer()
  }

  /**
   * The scan reduced for CAD, or null to take it away. Drawn in the scan's
   * frame — it rides the scan's group, so a best-fit pose or an alignment
   * preview carries it along with the scan it was made from — with every
   * triangle edge on and each facet flat-shaded: the triangles are what is
   * being judged here, and a smooth shading would hide the very facets that
   * will be flat faces in CAD. Coloured like the reference part, the other
   * mesh in this tool that stands for CAD. Hidden until asked for.
   */
  setReducedMesh(mesh: { positions: Float32Array; indices: Uint32Array; wireSlots: Uint8Array } | null): void {
    this.disposeReduced()
    if (mesh) {
      const theme = this.host.theme()
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3))
      geometry.setAttribute('wireSlot', new THREE.BufferAttribute(mesh.wireSlots, 1))
      geometry.setIndex(new THREE.BufferAttribute(mesh.indices, 1))
      geometry.computeBoundingBox()
      geometry.computeBoundingSphere()
      // An orbit is pivoted on it — see navTargets — and a limit of half a
      // million triangles is a lot to raycast without a tree.
      geometry.computeBoundsTree()
      const material = new THREE.MeshStandardMaterial({
        color: theme.nominal,
        flatShading: true,
        side: THREE.DoubleSide,
      })
      applyFinish(material, theme)
      patchWireframe(material, this.reducedWire)
      setSurfaceOpacity(material, this.host.scanOpacity())
      this.reducedMesh = new THREE.Mesh(geometry, material)
      this.reducedMesh.visible = false
      this.host.partGroup.add(this.reducedMesh)
    }
    this.host.invalidate()
  }

  setReducedVisible(visible: boolean): void {
    if (this.reducedMesh) this.reducedMesh.visible = visible
    this.host.invalidate()
  }

  /**
   * The wrap Wrap made, or null to take it away: in the scan's frame like
   * the reduced mesh, moving with it, smooth-shaded in the colour a model
   * for CAD has — and where it bridges an opening, the vertices `bridge`
   * marks, in amber, so the openings it closed show at a glance. Hidden
   * until asked for (setWrapView).
   */
  setWrapMesh(mesh: { positions: Float32Array; indices: Uint32Array; bridge: Uint8Array } | null): void {
    this.disposeWrap()
    if (mesh) {
      const theme = this.host.theme()
      const geometry = new THREE.BufferGeometry()
      // Its own copy: the scene moves what it draws with every alignment.
      geometry.setAttribute('position', new THREE.BufferAttribute(mesh.positions.slice(), 3))
      geometry.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(mesh.bridge.length * 3), 3, true))
      geometry.setIndex(new THREE.BufferAttribute(mesh.indices.slice(), 1))
      geometry.computeVertexNormals()
      geometry.computeBoundingBox()
      geometry.computeBoundingSphere()
      geometry.computeBoundsTree()
      const material = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, side: THREE.DoubleSide })
      applyFinish(material, theme)
      this.wrap = new THREE.Mesh(geometry, material)
      this.wrapBridge = mesh.bridge.slice()
      this.paintWrap(theme.nominal)
      this.wrap.visible = false
      this.host.partGroup.add(this.wrap)
    }
    this.host.invalidate()
  }

  /** Show the wrap — solid, or see-through over the part to show what is
   *  inside it — or hide it with null. */
  setWrapView(view: 'wrap' | 'inside' | null): void {
    const wrap = this.wrap
    if (!wrap) return
    wrap.visible = view !== null
    const material = wrap.material as THREE.MeshStandardMaterial
    const through = view === 'inside'
    if (material.transparent !== through) {
      material.transparent = through
      material.opacity = through ? WRAP_INSIDE_OPACITY : 1
      material.depthWrite = !through
      material.needsUpdate = true
    }
    this.host.invalidate()
  }

  /** The wrap's colours: the part's, and amber where it bridges. */
  private paintWrap(nominal: number): void {
    const wrap = this.wrap
    const bridge = this.wrapBridge
    if (!wrap || !bridge) return
    const color = (wrap.geometry as THREE.BufferGeometry).getAttribute('color') as THREE.BufferAttribute
    const rgb = color.array as Uint8Array
    const on = new THREE.Color(nominal)
    const off = new THREE.Color(WRAP_BRIDGE_COLOR)
    for (let v = 0; v < bridge.length; v++) {
      const c = bridge[v] ? off : on
      rgb[v * 3] = Math.round(c.r * 255)
      rgb[v * 3 + 1] = Math.round(c.g * 255)
      rgb[v * 3 + 2] = Math.round(c.b * 255)
    }
    color.needsUpdate = true
    this.host.invalidate()
  }

  private disposeWrap(): void {
    this.wrapBridge = null
    if (!this.wrap) return
    const geometry = this.wrap.geometry as THREE.BufferGeometry
    geometry.disposeBoundsTree?.()
    geometry.dispose()
    ;(this.wrap.material as THREE.Material).dispose()
    this.host.partGroup.remove(this.wrap)
    this.wrap = null
  }

  /** The reduced mesh as it now stands — every datum alignment made since it
   *  was reduced baked in, like the scan's — for the export. */
  reducedGeometry(): THREE.BufferGeometry | null {
    return (this.reducedMesh?.geometry as THREE.BufferGeometry) ?? null
  }

  /**
   * The piece Trim to scan made, or null to take it away: in the scan's
   * frame like the reduced mesh, moving with it, each facet flat-shaded as a
   * model for CAD is — its skins the body's, in the colour a reference part
   * has, and its mating face, the triangles `mating` marks, in the break's
   * teal. Hidden until asked for.
   */
  setTrimmedPiece(piece: { positions: Float32Array; indices: Uint32Array; mating: Uint8Array; gap: Float32Array } | null): void {
    this.disposePiece()
    if (piece) {
      this.pieceGap = piece.gap
      const theme = this.host.theme()
      // The skins' triangles first, then the mating face's, a material each.
      let skins = 0
      for (const m of piece.mating) if (!m) skins += 3
      const order = new Uint32Array(piece.indices.length)
      let onSkin = 0
      let onMating = skins
      for (let t = 0; t < piece.mating.length; t++) {
        const at = piece.mating[t] ? onMating : onSkin
        order.set(piece.indices.subarray(t * 3, t * 3 + 3), at)
        if (piece.mating[t]) onMating += 3
        else onSkin += 3
      }
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.BufferAttribute(piece.positions, 3))
      geometry.setIndex(new THREE.BufferAttribute(order, 1))
      geometry.addGroup(0, skins, 0)
      geometry.addGroup(skins, order.length - skins, 1)
      geometry.computeBoundingBox()
      geometry.computeBoundingSphere()
      geometry.computeBoundsTree()
      const dress = (color: number) => {
        const material = new THREE.MeshStandardMaterial({ color, flatShading: true, side: THREE.DoubleSide })
        applyFinish(material, theme)
        return material
      }
      this.piece = new THREE.Mesh(geometry, [dress(theme.nominal), dress(PIECE_MATING_COLOR)])
      this.piece.visible = false
      this.host.partGroup.add(this.piece)
    }
    this.host.invalidate()
  }

  setTrimmedVisible(visible: boolean): void {
    if (this.piece) this.piece.visible = visible
    this.host.invalidate()
  }

  /** The piece's mating face coloured by its gap to the part, through
   *  `scale` and `map` as every map is painted — grey where it was not read,
   *  past the break's rim — or, with null, in the break's teal again. */
  setTrimmedGap(paint: { scale: FieldScale; map: Colormap } | null): void {
    const piece = this.piece
    if (!piece || !this.pieceGap) return
    const mating = (piece.material as THREE.MeshStandardMaterial[])[1]
    const geometry = piece.geometry as THREE.BufferGeometry
    if (paint) {
      // One colour attribute for the piece's life, painted over in place:
      // three frees an attribute's GPU buffer only for those the geometry
      // still holds when it is disposed, so one replaced on every repaint
      // would stay uploaded until the context goes.
      let color = geometry.getAttribute('color') as THREE.BufferAttribute | undefined
      if (!color) {
        color = new THREE.BufferAttribute(new Uint8Array(this.pieceGap.length * 3), 3, true)
        geometry.setAttribute('color', color)
      }
      paintField(this.pieceGap, paint.scale, paint.map, color.array as Uint8Array)
      color.needsUpdate = true
      mating.vertexColors = true
      mating.color.setHex(0xffffff)
    } else {
      mating.vertexColors = false
      mating.color.setHex(PIECE_MATING_COLOR)
    }
    mating.needsUpdate = true
    this.host.invalidate()
  }

  /** The piece as it now stands — every datum alignment made since it was
   *  cut baked in, like the scan's — for the export. */
  trimmedGeometry(): THREE.BufferGeometry | null {
    return (this.piece?.geometry as THREE.BufferGeometry) ?? null
  }

  private disposePiece(): void {
    this.pieceGap = null
    if (!this.piece) return
    const geometry = this.piece.geometry as THREE.BufferGeometry
    geometry.disposeBoundsTree?.()
    geometry.dispose()
    for (const material of this.piece.material as THREE.Material[]) material.dispose()
    this.host.partGroup.remove(this.piece)
    this.piece = null
  }

  private disposeReduced(): void {
    if (!this.reducedMesh) return
    const geometry = this.reducedMesh.geometry as THREE.BufferGeometry
    geometry.disposeBoundsTree?.()
    geometry.dispose()
    ;(this.reducedMesh.material as THREE.Material).dispose()
    this.host.partGroup.remove(this.reducedMesh)
    this.reducedMesh = null
  }

  /**
   * Mark the scan's islands on it — their triangles, nine floats apiece, and
   * the middle of each island, three floats apiece, in scan coordinates — or
   * take the marks away with nulls. Each island is tinted where it lies and
   * ringed besides, the ring a fixed size on screen: islands are specks, and
   * a speck tinted is still a speck at any zoom that shows the whole part.
   * The ring shows faintly through the part as well, so an island behind it
   * or inside it is marked too — the removal takes those just the same.
   */
  setIslands(triangles: Float32Array | null, centres: Float32Array | null): void {
    this.disposeIslands()
    if (triangles && triangles.length >= 9 && centres && centres.length >= 3) {
      const fill = new THREE.BufferGeometry()
      fill.setAttribute('position', new THREE.BufferAttribute(triangles, 3))
      const middles = new THREE.BufferGeometry()
      middles.setAttribute('position', new THREE.BufferAttribute(centres, 3))
      const ring = (through: boolean) => {
        const points = new THREE.Points(
          middles,
          new THREE.PointsMaterial({
            color: ISLAND_COLOR,
            map: this.islandRingTexture(),
            size: ISLAND_RING_PX,
            sizeAttenuation: false,
            transparent: true,
            depthWrite: false,
            depthTest: !through,
            opacity: through ? ISLAND_RING_THROUGH : 1,
          }),
        )
        // Over the bodies, which draw over the scan.
        points.renderOrder = 4
        return points
      }
      const group = new THREE.Group()
      group.add(
        new THREE.Mesh(
          fill,
          // Drawn over the scan triangles it coincides with.
          new THREE.MeshBasicMaterial({
            color: ISLAND_COLOR,
            side: THREE.DoubleSide,
            polygonOffset: true,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -2,
          }),
        ),
        ring(true),
        ring(false),
      )
      this.islands = group
      this.host.partGroup.add(group)
    }
    this.host.invalidate()
  }

  /** The islands' geometries on show, each once — the two ring passes
   *  share theirs. */
  private islandGeometries(): Set<THREE.BufferGeometry> {
    const children = (this.islands?.children ?? []) as (THREE.Mesh | THREE.Points)[]
    return new Set(children.map((child) => child.geometry))
  }

  /** A ring, drawn white to take the island colour, on a dark rim that holds
   *  it off a light background and a dark one alike. */
  private islandRingTexture(): THREE.Texture {
    if (this.islandRing) return this.islandRing
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 64
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.beginPath()
      ctx.arc(32, 32, 25, 0, 2 * Math.PI)
      ctx.lineWidth = 10
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)'
      ctx.stroke()
      ctx.lineWidth = 5.5
      ctx.strokeStyle = '#fff'
      ctx.stroke()
    }
    this.islandRing = new THREE.CanvasTexture(canvas)
    return this.islandRing
  }

  private disposeIslands(): void {
    if (!this.islands) return
    for (const geometry of this.islandGeometries()) geometry.dispose()
    for (const child of this.islands.children as (THREE.Mesh | THREE.Points)[]) (child.material as THREE.Material).dispose()
    this.host.partGroup.remove(this.islands)
    this.islands = null
  }

  /**
   * Mark the scan's rims on it for Fill holes — the holes to fill as line
   * segments, six floats an edge, with the middle of each, and the rims left
   * open the same way, in scan coordinates — or take the marks away with
   * nulls. A hole is drawn in the islands' orange and ringed as an island
   * is, because most holes are specks too: a pinhole a scanner left is found
   * by its ring at any zoom. A rim left open — a border as large as the part,
   * or a hole past the size — is drawn faint and unringed, to say it was
   * seen and is not being filled. A click on a ring is reported through
   * onHolePick, the ring under the cursor drawn larger.
   */
  setHoles(holes: Float32Array | null, centres: Float32Array | null, open: Float32Array | null): void {
    this.disposeHoles()
    this.holeCentres = holes && holes.length >= 6 && centres && centres.length >= 3 ? centres : null
    this.host.requestHover()
    const group = new THREE.Group()
    const lines = (segments: Float32Array, color: number, opacity: number, through: boolean) => {
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.BufferAttribute(segments, 3))
      const line = new THREE.LineSegments(
        geometry,
        new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity, depthTest: !through, depthWrite: false }),
      )
      line.renderOrder = 4
      return line
    }
    if (open && open.length >= 6) group.add(lines(open, OPEN_RIM_COLOR, 0.7, false))
    if (holes && holes.length >= 6) {
      group.add(lines(holes, ISLAND_COLOR, 1, false), lines(holes, ISLAND_COLOR, ISLAND_RING_THROUGH, true))
      if (centres && centres.length >= 3) {
        const middles = new THREE.BufferGeometry()
        middles.setAttribute('position', new THREE.BufferAttribute(centres, 3))
        for (const through of [true, false]) {
          const points = new THREE.Points(
            middles,
            new THREE.PointsMaterial({
              color: ISLAND_COLOR,
              map: this.islandRingTexture(),
              size: ISLAND_RING_PX,
              sizeAttenuation: false,
              transparent: true,
              depthWrite: false,
              depthTest: !through,
              opacity: through ? ISLAND_RING_THROUGH : 1,
            }),
          )
          points.renderOrder = 4
          group.add(points)
        }
        // The ring under the cursor, over the rest and larger.
        const lit = new THREE.BufferGeometry()
        lit.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3))
        this.holeHighlight = new THREE.Points(
          lit,
          new THREE.PointsMaterial({
            color: ISLAND_COLOR,
            map: this.islandRingTexture(),
            size: ISLAND_RING_PX * 1.5,
            sizeAttenuation: false,
            transparent: true,
            depthWrite: false,
            depthTest: false,
          }),
        )
        this.holeHighlight.renderOrder = 5
        this.holeHighlight.visible = false
        group.add(this.holeHighlight)
      }
    }
    if (group.children.length > 0) {
      this.holes = group
      this.host.partGroup.add(group)
    }
    this.host.invalidate()
  }

  /** The hole whose ring is under a client point, if any: the nearest ring on
   *  screen within a little more than its radius. Rings are drawn through
   *  the part, so a ring behind it is picked as well as one in front. */
  private holeAt(clientX: number, clientY: number): number | null {
    const centres = this.holeCentres
    if (!centres) return null
    const rect = this.host.canvas.getBoundingClientRect()
    const x = clientX - rect.left
    const y = clientY - rect.top
    this.host.partGroup.updateMatrixWorld(true)
    const m = this.host.partGroup.matrixWorld
    const camera = this.host.camera()
    const p = this.scratch
    const reach = ISLAND_RING_PX / 2 + 4
    let best: number | null = null
    let bestD = reach * reach
    for (let i = 0; i < centres.length / 3; i++) {
      p.set(centres[i * 3], centres[i * 3 + 1], centres[i * 3 + 2]).applyMatrix4(m).project(camera)
      const dx = ((p.x + 1) / 2) * rect.width - x
      const dy = ((1 - p.y) / 2) * rect.height - y
      const d = dx * dx + dy * dy
      if (d < bestD) {
        bestD = d
        best = i
      }
    }
    return best
  }

  private showHoveredHole(): void {
    const lit = this.holeHighlight
    const centres = this.holeCentres
    if (!lit || !centres) return
    const i = this.hoveredHole
    lit.visible = i !== null
    if (i !== null) {
      const at = lit.geometry.getAttribute('position') as THREE.BufferAttribute
      at.setXYZ(0, centres[i * 3], centres[i * 3 + 1], centres[i * 3 + 2])
      at.needsUpdate = true
      lit.geometry.computeBoundingSphere()
    }
    this.host.invalidate()
  }

  private disposeHoles(): void {
    this.holeCentres = null
    this.holeHighlight = null
    if (this.hoveredHole !== null) {
      this.hoveredHole = null
      this.host.setCursor('')
    }
    if (!this.holes) return
    const children = this.holes.children as (THREE.LineSegments | THREE.Points)[]
    for (const geometry of new Set(children.map((child) => child.geometry))) geometry.dispose()
    for (const child of children) (child.material as THREE.Material).dispose()
    this.host.partGroup.remove(this.holes)
    this.holes = null
  }

  /**
   * Tint Hole size's bores on the part — `walls`, nine floats a triangle in
   * scan coordinates, `offsets` saying where each bore's triangles start —
   * or take them away with null. The one under the cursor and the one
   * chosen are drawn strong, the tag beside them naming the diameter as
   * `label` writes it; a click on one is reported through onBorePick.
   */
  setBores(bores: { bores: Bore[]; walls: Float32Array; offsets: Uint32Array; label: (index: number) => string } | null): void {
    this.disposeBores()
    if (bores && bores.bores.length > 0) {
      const group = new THREE.Group()
      const walls = bores.bores.map((_, k) => {
        const geometry = new THREE.BufferGeometry()
        geometry.setAttribute('position', new THREE.BufferAttribute(bores.walls.slice(bores.offsets[k] * 9, bores.offsets[k + 1] * 9), 3))
        const wall = new THREE.Mesh(
          geometry,
          // Over the scan triangles it lies on.
          new THREE.MeshBasicMaterial({
            color: BORE_COLOR,
            side: THREE.DoubleSide,
            transparent: true,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -2,
          }),
        )
        wall.renderOrder = 4
        group.add(wall)
        return wall
      })
      const holder = document.createElement('div')
      holder.className = 'bore-tag'
      holder.dataset.test = 'bore-tag'
      const tag = new CSS2DObject(holder)
      tag.visible = false
      group.add(tag)
      this.bores = { list: bores.bores, group, walls, label: bores.label, tag }
      this.host.partGroup.add(group)
      this.dressBores()
    }
    this.host.requestHover()
    this.host.invalidate()
  }

  /** The bore chosen in the panel, by its place in the list — −1 for none. */
  setBoreChoice(index: number): void {
    if (index === this.chosenBore) return
    this.chosenBore = index
    this.dressBores()
  }

  /** Each wall as strong as it is wanted, and the tag at the one under the
   *  cursor — else the one chosen. */
  private dressBores(): void {
    const b = this.bores
    if (!b) return
    b.walls.forEach((wall, k) => {
      const lit = k === this.hoveredBore || k === this.chosenBore
      const material = wall.material as THREE.MeshBasicMaterial
      material.color.setHex(lit ? BORE_LIT_COLOR : BORE_COLOR)
      material.opacity = lit ? 1 : BORE_TINT
      // The lit one over the others where they meet: a counterbore's floor
      // edge, a hole in a boss.
      wall.renderOrder = lit ? 5 : 4
    })
    const shown = this.hoveredBore >= 0 ? this.hoveredBore : this.chosenBore
    const bore = shown >= 0 && shown < b.list.length ? b.list[shown] : null
    b.tag.visible = bore !== null
    if (bore) {
      // At the end of the wall the axis points to: where it meets the face
      // round it, beside the opening rather than inside the part.
      const [cx, cy, cz] = bore.center
      const [ax, ay, az] = bore.axis
      const h = bore.length / 2
      b.tag.position.set(cx + ax * h, cy + ay * h, cz + az * h)
      b.tag.element.textContent = b.label(shown)
    }
    this.host.invalidate()
  }

  /**
   * The bore under a client point, −1 for none: the one whose wall the
   * part is clicked on, within a few pixels of it — else, a click into an
   * opening, the narrowest bore the ray passes through before it meets the
   * part, so a click into a counterbore's hole takes the hole, not the
   * counterbore round it.
   */
  private boreAt(clientX: number, clientY: number): number {
    const b = this.bores
    if (!b) return -1
    const pad = BORE_PICK_PX * this.host.worldPerPixel()
    const hit = this.host.pickScan(clientX, clientY)
    if (hit) {
      let best = -1
      let bestOff = Infinity
      b.list.forEach((bore, k) => {
        const [px, py, pz] = hit.point
        const dx = px - bore.center[0], dy = py - bore.center[1], dz = pz - bore.center[2]
        const z = dx * bore.axis[0] + dy * bore.axis[1] + dz * bore.axis[2]
        const rho = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - z * z))
        const off = Math.abs(rho - bore.radius)
        if (off < Math.max(pad, 0.05 * bore.radius) && Math.abs(z) <= bore.length / 2 + pad && off < bestOff) {
          best = k
          bestOff = off
        }
      })
      if (best >= 0) return best
    }
    // The ray in the scan's frame.
    this.host.setPickRay(clientX, clientY)
    this.host.partGroup.updateMatrixWorld(true)
    const inverse = this.host.partGroup.matrixWorld.clone().invert()
    const ray = this.host.raycaster.ray.clone().applyMatrix4(inverse)
    ray.direction.normalize()
    const far = this.host.scanDistanceAt(clientX, clientY)
    let best = -1
    let bestR = Infinity
    b.list.forEach((bore, k) => {
      const t = enterCylinder(ray, bore, pad)
      if (t === null || (far !== null && t > far + pad)) return
      if (bore.radius < bestR) {
        best = k
        bestR = bore.radius
      }
    })
    return best
  }

  private disposeBores(): void {
    if (this.hoveredBore >= 0) this.host.setCursor('')
    this.hoveredBore = -1
    const b = this.bores
    if (!b) return
    for (const wall of b.walls) {
      wall.geometry.dispose()
      ;(wall.material as THREE.Material).dispose()
    }
    b.tag.element.remove()
    this.host.partGroup.remove(b.group)
    this.bores = null
  }

  /**
   * The cap a cut would close the part with — nine floats a triangle, from
   * the worker's own cut (core/cut cutPreview) — and the stretches of the cut
   * it would leave open, six floats an edge, in scan coordinates; nulls take
   * them away. Drawn with the slice's own stencil cap turned off
   * (setSliceCapped): that one is only right on a closed scan, and through an
   * open one it closes whatever the eye looks through. This one is the
   * cut's, exactly, open where the cut will be open.
   */
  setCutCap(cap: Float32Array | null, open: Float32Array | null): void {
    this.disposeCutCap()
    const group = new THREE.Group()
    if (cap && cap.length >= 9) {
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.BufferAttribute(cap, 3))
      geometry.computeVertexNormals()
      const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide })
      this.dressCutCap(material, this.host.theme())
      group.add(new THREE.Mesh(geometry, material))
    }
    if (open && open.length >= 6) {
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.BufferAttribute(open, 3))
      const line = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: OPEN_RIM_COLOR, depthWrite: false }))
      line.renderOrder = 4
      group.add(line)
    }
    if (group.children.length > 0) {
      this.cutCap = group
      this.host.partGroup.add(group)
    }
    this.host.invalidate()
  }

  /**
   * The part as Mirror would leave it, shown over the part on screen — the
   * scan, or the edited copy in its place: its mirror image across the plane
   * through `frame`, and the plane itself, outlined. The mirror image is the
   * mesh on show drawn again through a reflection — its own arrays, no copy
   * of them — so it is the mesh the mirror will be made of. For the whole part
   * it is drawn see-through over it. `symmetric` draws it solid, only on the
   * side `frame`'s normal points to, the side to be replaced — which the
   * slice cuts away from the part (SceneManager.setSlicePlane). Null takes it
   * away. In scan coordinates, like a cut; set again after the part moves.
   */
  setMirrorPreview(frame: SectionFrame | null, symmetric = false): void {
    this.mirrorWanted = frame ? { frame, symmetric } : null
    this.drawMirror()
  }

  private drawMirror(): void {
    this.disposeMirror()
    const wanted = this.mirrorWanted
    const shown = wanted ? this.manager.scanMesh() : null
    this.mirrorSource = shown?.positions ?? null
    if (!wanted || !shown) {
      this.host.invalidate()
      return
    }
    const { frame, symmetric } = wanted
    const len = Math.hypot(...frame.normal)
    if (!(len > 0)) return
    const [nx, ny, nz] = frame.normal.map((c) => c / len)
    const o = frame.origin
    const d2 = 2 * (nx * o[0] + ny * o[1] + nz * o[2])
    // p − 2((p − o)·n)n: a reflection, which the renderer draws with its
    // winding turned round, so the image faces out as the part does.
    const reflect = new THREE.Matrix4().set(
      1 - 2 * nx * nx, -2 * nx * ny, -2 * nx * nz, d2 * nx,
      -2 * ny * nx, 1 - 2 * ny * ny, -2 * ny * nz, d2 * ny,
      -2 * nz * nx, -2 * nz * ny, 1 - 2 * nz * nz, d2 * nz,
      0, 0, 0, 1,
    )
    const group = new THREE.Group()

    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(shown.positions, 3))
    geometry.setAttribute('normal', new THREE.BufferAttribute(shown.normals, 3))
    geometry.setIndex(new THREE.BufferAttribute(shown.indices, 1))
    let material: THREE.MeshStandardMaterial
    if (symmetric) {
      // Shaded by its faces: the normals on hand are the welded surface's,
      // smoothed across the sharp edges the scan itself is drawn split at.
      material = new THREE.MeshStandardMaterial({ flatShading: true })
      this.dressMirrorImage(material, this.host.theme())
      // Only on the side replaced: what lies in front of the plane, in world
      // coordinates as every clipping plane is.
      this.host.partGroup.updateMatrixWorld(true)
      const world = this.host.partGroup.matrixWorld
      const n = new THREE.Vector3(nx, ny, nz).transformDirection(world)
      const at = new THREE.Vector3(...o).applyMatrix4(world)
      material.clippingPlanes = [new THREE.Plane().setFromNormalAndCoplanarPoint(n, at)]
    } else {
      // Over the part, and through where the two coincide.
      material = new THREE.MeshStandardMaterial({
        color: MIRROR_COLOR,
        flatShading: true,
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    }
    const image = new THREE.Mesh(geometry, material)
    image.matrixAutoUpdate = false
    image.matrix.copy(reflect)
    image.renderOrder = symmetric ? 0 : 3
    // Not a part of the scan to be picked.
    image.raycast = () => {}
    group.add(image)

    // The plane, a square a little wider than the part, about the point of
    // it nearest the part's middle.
    const c = this.host.modelCenter()
    const off = (c[0] - o[0]) * nx + (c[1] - o[1]) * ny + (c[2] - o[2]) * nz
    const mid = new THREE.Vector3(c[0] - off * nx, c[1] - off * ny, c[2] - off * nz)
    const r = 1.15 * this.host.modelRadius()
    const u = new THREE.Vector3(...frame.basisU).normalize().multiplyScalar(r)
    const v = new THREE.Vector3(...frame.basisV).normalize().multiplyScalar(r)
    const corners = [
      mid.clone().sub(u).sub(v),
      mid.clone().add(u).sub(v),
      mid.clone().add(u).add(v),
      mid.clone().sub(u).add(v),
    ]
    const fill = new THREE.Mesh(
      new THREE.BufferGeometry().setFromPoints([corners[0], corners[1], corners[2], corners[0], corners[2], corners[3]]),
      new THREE.MeshBasicMaterial({ color: MIRROR_COLOR, transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide }),
    )
    fill.renderOrder = 4
    fill.raycast = () => {}
    group.add(fill)
    const rim = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(corners),
      new THREE.LineBasicMaterial({ color: MIRROR_COLOR, transparent: true, opacity: 0.8 }),
    )
    rim.renderOrder = 4
    rim.raycast = () => {}
    group.add(rim)

    this.mirror = group
    this.mirrorImage = image
    this.mirrorSymmetric = symmetric
    this.host.partGroup.add(group)
    this.host.invalidate()
  }

  /**
   * The part as Stretch would leave it, drawn in the scan's place — the
   * workspace hides the scan while it is shown: the mesh the worker worked
   * out (core/stretch), the stretch's very result, the section put in tinted
   * magenta, and the outline of the cut drawn on the part — and,
   * lengthening, where the section put in ends: bold where it is in view,
   * faint through the part. `shown` says how a point
   * picked on it goes back to where it was before the stretch (see
   * onStretchPick). Null takes it away. In scan coordinates; taken away when
   * the part moves, for the workspace to ask for it again.
   */
  setStretchPreview(
    mesh: { positions: Float32Array; indices: Uint32Array; slab: Uint8Array; rim: Float32Array } | null,
    shown: StretchShown | null = null,
  ): void {
    this.disposeStretch()
    if (!mesh || !shown) {
      this.host.invalidate()
      return
    }
    const triangles = mesh.slab.length
    // The band's triangles drawn in a group of their own, after the rest:
    // `order` says which triangle each drawn one is.
    const order = new Uint32Array(triangles)
    const indices = new Uint32Array(mesh.indices.length)
    let at = 0
    for (const inBand of [false, true]) {
      for (let t = 0; t < triangles; t++) {
        if ((mesh.slab[t] === 2) !== inBand) continue
        order[at] = t
        indices.set(mesh.indices.subarray(t * 3, t * 3 + 3), at * 3)
        at++
      }
    }
    let rest = 0
    for (let t = 0; t < triangles; t++) if (mesh.slab[t] !== 2) rest++
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3))
    geometry.setIndex(new THREE.BufferAttribute(indices, 1))
    geometry.addGroup(0, rest * 3, 0)
    geometry.addGroup(rest * 3, (triangles - rest) * 3, 1)
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    const materials = [0, 1].map(() => new THREE.MeshStandardMaterial({ flatShading: true, side: THREE.DoubleSide }))
    this.dressStretch(materials, this.host.theme())
    const part = new THREE.Mesh(geometry, materials)
    part.userData.order = order
    part.userData.slab = mesh.slab

    const group = new THREE.Group()
    group.add(part)
    if (mesh.rim.length > 0) for (const lines of this.outline(mesh.rim, this.stretchLines)) group.add(lines)
    this.stretch = group
    this.stretchMesh = part
    this.stretchShown = shown
    this.host.partGroup.add(group)
    this.host.invalidate()
  }

  /**
   * The part as Magic extend shows it, drawn in the scan's place — the
   * workspace hides the scan meanwhile: the mesh on show at rest, or the
   * edit's very result with a count. Its units are tinted by where each
   * point lies along the direction, worked out in the shader: a mesh from
   * CAD has long triangles that span several units, and a colour per
   * triangle would smear across them. `rim` is drawn on it, bold where in
   * view and faint through the part: the cuts, or the joints. A mesh given
   * again (the same positions) is kept and only tinted afresh — a cut
   * dragged moves the tint frame by frame. Null takes it all away.
   */
  setPatternView(mesh: { positions: Float32Array; indices: Uint32Array } | null, shown: PatternShown | null = null, rim: Float32Array | null = null): void {
    if (!mesh || !shown) {
      this.disposePattern()
      this.host.invalidate()
      return
    }
    if (mesh.positions !== this.patternSource || !this.patternMesh) {
      this.disposePattern()
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3))
      // A copy of the triangles: a pick's tree reorders them in place, and
      // the mesh on show lends its own.
      geometry.setIndex(new THREE.BufferAttribute(mesh.indices.slice(), 1))
      geometry.computeBoundingBox()
      geometry.computeBoundingSphere()
      const material = new THREE.MeshStandardMaterial({ flatShading: true, side: THREE.DoubleSide })
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, this.patternUniforms)
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vPatPos;') // i18n-ok: shader source
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPatPos = position;')
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>', // i18n-ok: shader source
            `#include <common>
varying vec3 vPatPos;
uniform vec3 uPatOrigin;
uniform vec3 uPatDir;
uniform float uPatPitch;
uniform float uPatCut;
uniform float uPatFrom;
uniform float uPatTo;
uniform float uPatStrongFrom;
uniform float uPatStrongTo;
uniform vec2 uPatValid[${PATTERN_VALID_MAX}];
uniform vec3 uPatColor;`,
          )
          .replace(
            '#include <color_fragment>', // i18n-ok: shader source
            `#include <color_fragment>
{
  float s = dot(vPatPos - uPatOrigin, uPatDir);
  float tint = 0.0;
  if (s >= uPatFrom && s <= uPatTo) tint = mod(floor((s - uPatCut) / uPatPitch), 2.0) < 0.5 ? ${PATTERN_SHADES[1].toFixed(3)} : ${PATTERN_SHADES[0].toFixed(3)};
  if (s >= uPatStrongFrom && s <= uPatStrongTo) tint = ${PATTERN_STRONG.toFixed(3)};
  for (int i = 0; i < ${PATTERN_VALID_MAX}; i++) {
    if (s >= uPatValid[i].x && s <= uPatValid[i].y) tint = max(tint, ${PATTERN_VALID.toFixed(3)});
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, uPatColor, tint);
}`,
          )
      }
      // One program for every pattern view: the uniforms change, not the
      // code.
      material.customProgramCacheKey = () => 'mesh-tools-pattern'
      this.dressPattern(material, this.host.theme())
      const part = new THREE.Mesh(geometry, material)
      const group = new THREE.Group()
      group.add(part)
      this.pattern = group
      this.patternMesh = part
      this.patternSource = mesh.positions
      this.host.partGroup.add(group)
    }
    const u = this.patternUniforms
    const n = new THREE.Vector3(...shown.dir).normalize()
    u.uPatOrigin.value.set(...shown.origin)
    u.uPatDir.value.copy(n)
    u.uPatPitch.value = shown.pitch
    u.uPatCut.value = shown.cut
    u.uPatFrom.value = shown.repeat.from
    u.uPatTo.value = shown.repeat.to
    u.uPatStrongFrom.value = shown.strong ? shown.strong.from : 0
    u.uPatStrongTo.value = shown.strong ? shown.strong.to : -1
    for (let i = 0; i < PATTERN_VALID_MAX; i++) {
      const band = shown.valid?.[i]
      u.uPatValid.value[i].set(band ? band[0] : 0, band ? band[1] : -1)
    }
    if (rim !== this.patternRim) {
      const group = this.pattern!
      const old = group.children.filter((child) => child !== this.patternMesh) as LineSegments2[]
      // The two outlines, in view and through the part, share a geometry.
      old[0]?.geometry.dispose()
      for (const lines of old) {
        ;(lines.material as THREE.Material).dispose()
        group.remove(lines)
      }
      this.patternLines = []
      if (rim && rim.length > 0) for (const lines of this.outline(rim, this.patternLines)) group.add(lines)
      this.patternRim = rim
    }
    this.host.invalidate()
  }

  /**
   * Magic extend's + and − on the stage: at `at`, the middle of the cut, one
   * either side of the arrows on it — + towards the top of the screen —
   * each standing off as far as the view turns. `less` and `more` say
   * whether a unit can be taken out or put in. Null takes them away.
   */
  setPatternSteps(steps: { at: Vec3; dir: Vec3; less: boolean; more: boolean } | null): void {
    if (!steps) {
      this.disposePatternSteps()
      return
    }
    if (!this.patternSteps) {
      const group = new THREE.Group()
      const buttons = ([1, -1] as const).map((by) => {
        const holder = document.createElement('div')
        holder.className = 'pattern-step'
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = by > 0 ? '+' : '−'
        button.title = onScreen.words(msg(by > 0 ? 'mesh.view.pattern.more' : 'mesh.view.pattern.less'))
        button.dataset.test = by > 0 ? 'pattern-stage-more' : 'pattern-stage-less'
        // The label layer takes no pointer events, and a press on the
        // button is not one on the stage beneath it.
        button.style.pointerEvents = 'auto'
        const stop = (e: Event) => {
          e.stopPropagation()
          e.preventDefault()
        }
        button.addEventListener('pointerdown', stop)
        button.addEventListener('pointerup', (e) => e.stopPropagation())
        button.addEventListener('click', (e) => {
          e.stopPropagation()
          this.onPatternStep?.(by)
        })
        holder.append(button)
        const label = new CSS2DObject(holder)
        group.add(label)
        return { by, label, button, placed: '' }
      })
      this.host.partGroup.add(group)
      this.patternSteps = { group, at: new THREE.Vector3(), dir: new THREE.Vector3(1, 0, 0), buttons }
    }
    const p = this.patternSteps
    p.at.set(...steps.at)
    p.dir.set(...steps.dir).normalize()
    for (const b of p.buttons) {
      b.label.position.copy(p.at)
      b.button.disabled = b.by > 0 ? !steps.more : !steps.less
    }
    this.host.invalidate()
  }

  /** The + and − across the arrows on the screen as the view now turns:
   *  the arrows run along the direction, so the buttons stand off square to
   *  it, + on the side towards the top. */
  private placePatternSteps(width: number, height: number): void {
    const p = this.patternSteps
    if (!p) return
    const camera = this.host.camera()
    this.host.partGroup.updateMatrixWorld()
    const a = this.host.partGroup.localToWorld(p.at.clone()).project(camera)
    const b = this.host.partGroup.localToWorld(p.at.clone().add(p.dir)).project(camera)
    const dx = ((b.x - a.x) * width) / 2
    const dy = (-(b.y - a.y) * height) / 2
    const l = Math.hypot(dx, dy)
    // Square to the direction on the screen; looked at end on, straight up.
    let ux = 0
    let uy = -1
    if (l > 1e-6) {
      ux = -dy / l
      uy = dx / l
      if (uy > 1e-6 || (Math.abs(uy) <= 1e-6 && ux < 0)) {
        ux = -ux
        uy = -uy
      }
    }
    for (const s of p.buttons) {
      const x = Math.round(s.by * ux * PATTERN_STEP_PX)
      const y = Math.round(s.by * uy * PATTERN_STEP_PX)
      const placed = `translate(-50%, -50%) translate(${x}px, ${y}px)` // i18n-ok: a CSS transform
      if (placed !== s.placed) {
        s.button.style.transform = placed
        s.placed = placed
      }
    }
  }

  private disposePatternSteps(): void {
    const p = this.patternSteps
    if (!p) return
    for (const b of p.buttons) {
      p.group.remove(b.label)
      b.label.element.remove()
    }
    this.host.partGroup.remove(p.group)
    this.patternSteps = null
    this.host.invalidate()
  }

  /** The part's surface as the scan's: the tint is the shader's. */
  private dressPattern(material: THREE.MeshStandardMaterial, theme: ViewTheme): void {
    setSurfaceColor(material.color, theme)
    applyFinish(material, theme)
    material.needsUpdate = true
  }

  /** The point of the part Magic extend shows under a client point, in the
   *  mesh's frame — null off it. */
  private patternAt(clientX: number, clientY: number): Vec3 | null {
    const part = this.patternMesh
    if (!part) return null
    const geometry = part.geometry as THREE.BufferGeometry
    // Built on the first pick, not with every view: most are never clicked.
    if (!geometry.boundsTree) geometry.computeBoundsTree()
    const rect = this.host.canvas.getBoundingClientRect()
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1)
    this.host.partGroup.updateMatrixWorld(true)
    this.raycaster.setFromCamera(ndc, this.host.camera())
    const hit = this.raycaster.intersectObject(part, false)[0]
    if (!hit) return null
    const p = this.host.partGroup.worldToLocal(hit.point.clone())
    return [p.x, p.y, p.z]
  }

  private disposePattern(): void {
    if (!this.pattern) return
    const geometries = new Set<THREE.BufferGeometry>()
    for (const child of this.pattern.children as (THREE.Mesh | LineSegments2)[]) {
      geometries.add(child.geometry as THREE.BufferGeometry)
      for (const m of ([] as THREE.Material[]).concat(child.material as THREE.Material | THREE.Material[])) m.dispose()
    }
    for (const geometry of geometries) {
      geometry.disposeBoundsTree?.()
      geometry.dispose()
    }
    this.patternLines = []
    this.host.partGroup.remove(this.pattern)
    this.pattern = null
    this.patternMesh = null
    this.patternSource = null
    this.patternRim = null
    this.host.invalidate()
  }

  /**
   * The outline of the cut alone, on the part as it is, while the cut is
   * dragged: where the plane meets the mesh on show, worked out frame by
   * frame as the hand moves (core/stretch cutOutline) — the stretch itself is
   * worked out once the hand lets go. The same lines in place each frame,
   * on new points. Null takes it away.
   */
  setStretchGuide(segments: Float32Array | null): void {
    if (!segments || segments.length === 0) {
      this.disposeStretchGuide()
      this.host.invalidate()
      return
    }
    if (!this.stretchGuide) {
      const group = new THREE.Group()
      for (const lines of this.outline(segments, this.guideLines)) group.add(lines)
      this.stretchGuide = group
      this.host.partGroup.add(group)
    } else {
      const geometry = new LineSegmentsGeometry()
      geometry.setPositions(segments)
      const lines = this.stretchGuide.children as LineSegments2[]
      lines[0].geometry.dispose()
      for (const l of lines) l.geometry = geometry
    }
    this.host.invalidate()
  }

  private disposeStretchGuide(): void {
    if (!this.stretchGuide) return
    const lines = this.stretchGuide.children as LineSegments2[]
    lines[0]?.geometry.dispose()
    for (const l of lines) (l.material as THREE.Material).dispose()
    this.host.partGroup.remove(this.stretchGuide)
    this.stretchGuide = null
    this.guideLines = []
  }

  /** An outline on the part, segments six floats each: bold where it is in
   *  view, faint through the part — its materials kept in `materials` to be
   *  sized to the canvas. */
  private outline(segments: Float32Array, materials: LineMaterial[]): LineSegments2[] {
    const geometry = new LineSegmentsGeometry()
    geometry.setPositions(segments)
    const size = this.host.canvas
    return [true, false].map((inView) => {
      const material = new LineMaterial({
        color: STRETCH_COLOR,
        linewidth: inView ? STRETCH_RIM_PX : STRETCH_RIM_THROUGH_PX,
        transparent: true,
        opacity: inView ? 1 : 0.35,
        depthTest: inView,
        depthWrite: false,
        worldUnits: false,
      })
      // Over the surface it lies on, not into it.
      material.polygonOffset = true
      material.polygonOffsetFactor = -4
      material.polygonOffsetUnits = -4
      material.resolution.set(size.width, size.height)
      materials.push(material)
      const lines = new LineSegments2(geometry, material)
      lines.renderOrder = inView ? 5 : 4
      lines.raycast = () => {}
      return lines
    })
  }

  /** The part's surface as the scan's, and the band's with the stretch's
   *  magenta in it. */
  private dressStretch(materials: THREE.MeshStandardMaterial[], theme: ViewTheme): void {
    materials.forEach((material, i) => {
      setSurfaceColor(material.color, theme)
      if (i === 1) material.color.lerp(new THREE.Color(STRETCH_COLOR), STRETCH_TINT)
      applyFinish(material, theme)
      material.needsUpdate = true
    })
  }

  /** The point of the stretched part under a client point, taken back to
   *  where it lies on the mesh before the stretch — null off it. */
  private stretchAt(clientX: number, clientY: number): Vec3 | null {
    const part = this.stretchMesh
    const shown = this.stretchShown
    if (!part || !shown) return null
    const geometry = part.geometry as THREE.BufferGeometry
    // Built on the first pick, not with every preview: most are never
    // clicked.
    if (!geometry.boundsTree) geometry.computeBoundsTree()
    const rect = this.host.canvas.getBoundingClientRect()
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1)
    this.host.partGroup.updateMatrixWorld(true)
    this.raycaster.setFromCamera(ndc, this.host.camera())
    const hit = this.raycaster.intersectObject(part, false)[0]
    if (!hit || hit.faceIndex == null) return null
    const order = part.userData.order as Uint32Array
    const slab = (part.userData.slab as Uint8Array)[order[hit.faceIndex]]
    const p = this.host.partGroup.worldToLocal(hit.point.clone())
    const n = new THREE.Vector3(...shown.dir).normalize()
    const s = p.clone().sub(new THREE.Vector3(...shown.origin)).dot(n)
    const was = unstretch(s, slab, shown.at, shown.amount)
    p.addScaledVector(n, was - s)
    return [p.x, p.y, p.z]
  }

  private disposeStretch(): void {
    if (!this.stretch) return
    const geometries = new Set<THREE.BufferGeometry>()
    for (const child of this.stretch.children as (THREE.Mesh | LineSegments2)[]) {
      geometries.add(child.geometry as THREE.BufferGeometry)
      for (const m of ([] as THREE.Material[]).concat(child.material as THREE.Material | THREE.Material[])) m.dispose()
    }
    for (const geometry of geometries) {
      geometry.disposeBoundsTree?.()
      geometry.dispose()
    }
    this.stretchLines = []
    this.host.partGroup.remove(this.stretch)
    this.stretch = null
    this.stretchMesh = null
    this.stretchShown = null
    this.host.invalidate()
  }

  /** The mirror image made solid, for Symmetric: the surface's colour with a
   *  touch of the mirror's violet in it, to say it is not the part's yet. */
  private dressMirrorImage(material: THREE.MeshStandardMaterial, theme: ViewTheme): void {
    setSurfaceColor(material.color, theme)
    material.color.lerp(new THREE.Color(MIRROR_COLOR), 0.25)
    applyFinish(material, theme)
    material.needsUpdate = true
  }

  private disposeMirror(): void {
    if (!this.mirror) return
    for (const child of this.mirror.children as (THREE.Mesh | THREE.Line)[]) {
      child.geometry.dispose()
      ;(child.material as THREE.Material).dispose()
    }
    this.host.partGroup.remove(this.mirror)
    this.mirror = null
    this.mirrorImage = null
  }

  /** The cut face in the surface's colour, a shade under it — a cut face is
   *  not the skin of the part — as the slice's cap has it. */
  private dressCutCap(material: THREE.MeshStandardMaterial, theme: ViewTheme): void {
    setSurfaceColor(material.color, theme)
    material.color.multiplyScalar(0.82)
    applyFinish(material, theme)
    material.needsUpdate = true
  }

  /**
   * The solids Boolean is offered, an empty list to take them away: in the
   * scan's frame, see-through over the part and faintly through it as well,
   * with their edges, so a cylinder pushed down a bore is in view all the
   * way to its end. Those in hand wear the colour of what the boolean will
   * do with them, the others a plain slate; a click puts one in hand or
   * takes it out again (see onSolidPick). The bodies the parts list shows
   * are drawn the same, all slate, and none to be clicked.
   */
  setBooleanSolids(solids: readonly { key: string; name: string; positions: Float32Array; indices: Uint32Array }[], chosen: readonly string[], op: BooleanOpColor): void {
    this.disposeBooleanSolids()
    for (const solid of solids) {
      if (solid.indices.length < 3) continue
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.BufferAttribute(solid.positions, 3))
      geometry.setIndex(new THREE.BufferAttribute(solid.indices, 1))
      geometry.computeVertexNormals()
      geometry.computeBoundingSphere()
      const pass = (through: boolean) => {
        const m = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, depthTest: !through, side: THREE.DoubleSide }))
        m.renderOrder = through ? 5 : 3
        m.userData.key = solid.key
        return m
      }
      const fill = pass(false)
      const through = pass(true)
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 30), new THREE.LineBasicMaterial({ transparent: true, depthTest: false }))
      edges.renderOrder = 6
      const group = new THREE.Group()
      group.add(fill, through, edges)
      this.host.partGroup.add(group)
      this.booleanSolids.push({ key: solid.key, group, fill, through, edges })
    }
    this.booleanChoice = { keys: chosen, op }
    this.dressBooleanSolids()
  }

  /** The solids in hand and the operation, from the panel or a click. */
  setBooleanChoice(chosen: readonly string[], op: BooleanOpColor): void {
    this.booleanChoice = { keys: chosen, op }
    this.dressBooleanSolids()
  }

  /** Each solid in its colour: those in hand the operation's, strongest;
   *  one under the cursor the operation's too, lighter — in hand or out of
   *  it, a click changes it; the rest slate. */
  private dressBooleanSolids(): void {
    const { keys, op } = this.booleanChoice
    for (const d of this.booleanSolids) {
      const hovered = d.key === this.hoveredSolid
      const chosen = keys.includes(d.key) && !hovered
      const lit = chosen || hovered
      const color = lit ? BOOLEAN_COLORS[op] : SOLID_OFFER_COLOR
      const dress = (m: THREE.MeshStandardMaterial | THREE.LineBasicMaterial, opacity: number) => {
        m.color.setHex(color)
        m.opacity = opacity
      }
      dress(d.fill.material as THREE.MeshStandardMaterial, chosen ? 0.45 : lit ? 0.32 : 0.22)
      dress(d.through.material as THREE.MeshStandardMaterial, chosen ? 0.16 : lit ? 0.12 : 0.06)
      dress(d.edges.material as THREE.LineBasicMaterial, chosen ? 0.85 : lit ? 0.75 : 0.4)
    }
    this.host.invalidate()
  }

  /** The solid under a client point, if any — the nearest along the ray.
   *  The solids are drawn through the part, so one inside it is taken as
   *  well as one in front. */
  private solidAt(clientX: number, clientY: number): string | null {
    if (this.booleanSolids.length === 0) return null
    const rect = this.host.canvas.getBoundingClientRect()
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1)
    this.host.partGroup.updateMatrixWorld(true)
    this.raycaster.setFromCamera(ndc, this.host.camera())
    const hits = this.raycaster.intersectObjects(this.booleanSolids.map((d) => d.fill), false)
    return hits.length > 0 ? (hits[0].object.userData.key as string) : null
  }

  private disposeBooleanSolids(): void {
    for (const d of this.booleanSolids) {
      d.fill.geometry.dispose()
      d.edges.geometry.dispose()
      for (const m of [d.fill, d.through, d.edges]) (m.material as THREE.Material).dispose()
      this.host.partGroup.remove(d.group)
    }
    this.booleanSolids = []
    if (this.hoveredSolid !== null) {
      this.hoveredSolid = null
      this.host.setCursor('')
    }
    this.host.invalidate()
  }

  private disposeCutCap(): void {
    if (!this.cutCap) return
    for (const child of this.cutCap.children as (THREE.Mesh | THREE.LineSegments)[]) {
      child.geometry.dispose()
      ;(child.material as THREE.Material).dispose()
    }
    this.host.partGroup.remove(this.cutCap)
    this.cutCap = null
  }
}

const scenes = new WeakMap<SceneManager, MeshScene>()

/** The workspace's part of a viewport — made on first use, one per viewport;
 *  none before there is a viewport. */
export function meshSceneOf(scene: SceneManager): MeshScene
export function meshSceneOf(scene: SceneManager | null): MeshScene | null
export function meshSceneOf(scene: SceneManager | null): MeshScene | null {
  if (!scene) return null
  let mesh = scenes.get(scene)
  if (!mesh) {
    mesh = new MeshScene(scene)
    scenes.set(scene, mesh)
  }
  return mesh
}

/** Magic extend's tint as the scene draws it: the direction, through
 *  `origin`, the pitch and the cut the units are counted from, mm along it;
 *  the repeating stretch on the mesh shown, the units by turns in two
 *  shades; the stretch drawn stronger — the unit copied, or the units put
 *  in — and the places a cut may go, drawn faintly while it is dragged. */
export interface PatternShown {
  origin: Vec3
  dir: Vec3
  pitch: number
  cut: number
  repeat: { from: number; to: number }
  strong: { from: number; to: number } | null
  valid?: readonly (readonly [number, number])[] | null
}

/** A stretch as the scene draws it: the direction, through `origin`, the
 *  place it is cut, mm along it, and the length put in there (negative,
 *  taken out) — what takes a point back to where it was. */
export interface StretchShown {
  origin: Vec3
  dir: Vec3
  at: number
  amount: number
}

/** How far along `ray` — its direction a unit — it enters the solid
 *  cylinder of a bore, grown by `pad` all round; null where it misses. */
function enterCylinder(ray: THREE.Ray, bore: Bore, pad: number): number | null {
  const [ax, ay, az] = bore.axis
  const o = ray.origin, d = ray.direction
  const wx = o.x - bore.center[0], wy = o.y - bore.center[1], wz = o.z - bore.center[2]
  const wa = wx * ax + wy * ay + wz * az
  const da = d.x * ax + d.y * ay + d.z * az
  const px = wx - wa * ax, py = wy - wa * ay, pz = wz - wa * az
  const qx = d.x - da * ax, qy = d.y - da * ay, qz = d.z - da * az
  const r = bore.radius + pad
  const h = bore.length / 2 + pad
  let lo = -Infinity, hi = Infinity
  // Between its ends.
  if (Math.abs(da) < 1e-12) {
    if (Math.abs(wa) > h) return null
  } else {
    const t1 = (-h - wa) / da, t2 = (h - wa) / da
    lo = Math.min(t1, t2)
    hi = Math.max(t1, t2)
  }
  // Within its round.
  const A = qx * qx + qy * qy + qz * qz
  const B = 2 * (px * qx + py * qy + pz * qz)
  const C = px * px + py * py + pz * pz - r * r
  if (A < 1e-12) {
    if (C > 0) return null
  } else {
    const disc = B * B - 4 * A * C
    if (disc < 0) return null
    const root = Math.sqrt(disc)
    lo = Math.max(lo, (-B - root) / (2 * A))
    hi = Math.min(hi, (-B + root) / (2 * A))
  }
  if (lo > hi || hi < 0) return null
  return Math.max(lo, 0)
}
