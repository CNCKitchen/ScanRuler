// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The measured results drawn on the part: element shells and their pins,
 * distance lines and angle arcs, white selection strokes, the translucent
 * ghost of a pending fit, and the pinned deviation readings and alignment
 * markers. Pure FitData-to-Object3D construction — everything here rides in
 * the part's group and is rebuilt wholesale when the data changes.
 */
import * as THREE from 'three'
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js'
import type { ExtendSide } from '../core/elements/extend'
import type { FitData, Vec3 } from '../core/types'
import type { PickMarker } from './PickScene'
import { DEFAULT_THEME, type ViewTheme } from './viewThemes'
import { frameQuaternion } from './frameBasis'
import { unclip } from './clipTree'
import { calloutLabel } from './pinCallout'
import { pinLabel, pinValue, type PinVerdict } from './pinLabel'
export { pinLabel, type PinVerdict } from './pinLabel'

/** Radius of a picked-point marker, in pixels of the canvas.
 *
 *  In pixels rather than in millimetres because a pick is a thing on the
 *  screen, not a feature of the part: sized to the model it is a speck on a
 *  casting and a boulder on a set screw, and either way it grows and shrinks
 *  under zoom — exactly when the operator is zooming *in* to place it
 *  precisely. Held at one size on screen it stays the same handle at every
 *  magnification, and the surface under the next click is never buried by the
 *  last one. */
const PICK_MARKER_PX = 14

/** What else is drawn at a size of its own rather than the size of anything
 *  measured, in pixels of the canvas, for the same reason: sized to the model,
 *  these buried a small feature on a large scan as soon as it was zoomed in on,
 *  and went to specks on the way out. What was measured keeps its true size.
 *  Radii, but for the stroke's width and the angle's reach. */
const POINT_PX = 6
const LINE_PX = 2.5
const CENTRE_PX = 4
const OUTLINE_PX = 2
const ANGLE_REACH_PX = 64
/** How far a point's or a line's pin stands clear of the ball or rod, up
 *  the screen, and the height a pin is taken for until it has been laid
 *  out — two lines of text and its padding. Lifted by a fixed 18 px along
 *  the part's Y, a pin sat on its point whenever the view looked down Y,
 *  and its lower half covered the point from any other (issue 47). */
const LABEL_GAP_PX = 6
const LABEL_HEIGHT_PX = 36
/** The tube of a circle element, and of the rims on the ends of a cylinder's
 *  ghost, as radii. As a share of the circle's radius, a poor first fit metres
 *  across drew rims wider than the feature being measured. */
const CIRCLE_TUBE_PX = 2
const RIM_TUBE_PX = 1

/** How solid the ghost of a pending fit is, and how solid while the brush is in
 *  hand: the fit of a first stroke can be far larger than what is being brushed,
 *  and it keeps its true size, so it is what must stand back. */
const GHOST_OPACITY = 0.4
const GHOST_BRUSHING_OPACITY = 0.1

/** Pulls a filled element a step toward the camera in the depth test only.
 *  A plane fitted to a flat scan lies exactly on it, and the two would fight
 *  for each pixel and stripe in bands; with this the filled element wins
 *  there. Nothing moves: the fitted vertices and the depth test stay as they
 *  are. The committed shell and the ghost of a pending fit both take it. */
const ON_SURFACE = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 } as const

export interface OverlayElement {
  id: number
  name: string
  color: string
  fit: FitData
  /**
   * How it is drawn, and with it what a click on it means.
   *
   * A **shell** is the translucent body — right on bare scan, and the only form
   * a click can reasonably be aimed at, so shells are what element picking
   * resolves through.
   *
   * An **outline** is just the border. It is for the element a deviation map is
   * measured against: that one lies exactly on the surface it was fitted to, so
   * a shell there would both fight the depth buffer along that surface and wash
   * the colour of the reading underneath — and on a map the colour *is* the
   * measurement. It is also, deliberately, not clickable: it already is the
   * element in use, and a click on the surface it covers is a reading to pin.
   */
  style?: 'shell' | 'outline'
  /** Faded back: an element on offer rather than the one in use. */
  muted?: boolean
  /** The figure its pin carries, written by the caller in the units shown —
   *  the diameter in millimetres when left out. */
  value?: string
}

export interface OverlayPair extends PinVerdict {
  a: Vec3
  b: Vec3
  title: string
  value: string
}

/** An angle dimension in the viewport: two rays from a vertex and the arc
 *  between them, labelled with the value. */
export interface OverlayAngle extends PinVerdict {
  vertex: Vec3
  dirA: Vec3
  dirB: Vec3
  title: string
  value: string
}

/** A reading with no line or arc to hang on — a diameter, a form tolerance,
 *  a coaxiality: a pin beside the feature it is about, floated off it the
 *  way the feature's own name tag is and stacked over that by the label
 *  spreader. */
export interface OverlayTag extends PinVerdict {
  at: Vec3
  /** The feature, for the offset the pin floats off it by. */
  fit: FitData
  title: string
  value: string
}

/** A reading pinned to the part: the value alone, in a callout set off its
 *  spot — the map it was read off is the one on screen. */
export interface ProbeMarker {
  id: number
  point: Vec3
  label: string
}

/** How far short of a pin the first surface along the ray may be for the pin
 *  still to count as seen, as a fraction of the part's radius: the pin sits
 *  on that surface, and the hit on its own triangle lands a rounding error
 *  in front of it. */
const OCCLUSION_SLACK = 0.004

const _pinWorld = new THREE.Vector3()
const _pinNdc = new THREE.Vector3()
const _pinCoords = new THREE.Vector2()
const _viewUp = new THREE.Vector3()
const _partTurn = new THREE.Quaternion()

/** The geometry a shape mesh had built for itself alone — the unit shapes are
 *  shared and long-lived, but a cone's frustum is per-element and must go when
 *  its mesh does. */
function ownedGeometry(mesh: THREE.Mesh): THREE.BufferGeometry | undefined {
  return mesh.userData.ownedGeometry as THREE.BufferGeometry | undefined
}

/** The surface of a paraboloid fit about +Y, from its vertex at the origin to
 *  the fitted region's rim, moved `grow` off the surface along its normal —
 *  the way away from the focus — for the stroke round it. */
function paraboloidLathe(fit: { focalLength: number; diameter: number }, grow: number): THREE.LatheGeometry {
  const f = Math.max(fit.focalLength, 1e-9)
  const rim = Math.max(fit.diameter / 2, 1e-5)
  const pts: THREE.Vector2[] = []
  const steps = 40
  for (let i = 0; i <= steps; i++) {
    const rho = (rim * i) / steps
    const h = (rho * rho) / (4 * f)
    // The unit normal there, (ρ/2f, −1) over its length.
    const k = rho / (2 * f)
    const len = Math.hypot(k, 1)
    pts.push(new THREE.Vector2(rho + (grow * k) / len, h - grow / len))
  }
  return new THREE.LatheGeometry(pts, 64)
}

/** What one element's marks are drawn with, kept for as long as the element
 *  exists, drawn or not. A material let go takes its shader program with it
 *  once nothing else holds that program, and the next one drawn compiles it
 *  again in the middle of whatever tap asked for it. So a rebuild sets the
 *  colour and the opacity of what it finds here and makes only what is
 *  missing. Nothing else about these materials ever changes — the flags that
 *  pick a program are fixed where they are made — so none of this needs a new
 *  program. */
interface ElementMaterials {
  shell?: THREE.MeshStandardMaterial
  dot?: THREE.MeshBasicMaterial
  guide?: THREE.LineBasicMaterial
  outline?: THREE.LineBasicMaterial
}

/** Everything updateOverlays reads, kept to tell whether the next call would
 *  draw the same thing. */
interface OverlayInput {
  elements: readonly OverlayElement[]
  pairs: readonly OverlayPair[]
  angles: readonly OverlayAngle[]
  tags: readonly OverlayTag[]
  visible: boolean
}

/** Whether two plain values — numbers, strings, flags, and arrays and objects
 *  of them — say the same. The overlay input is built afresh on every
 *  update, so what matters is what it says and not which object says it. A
 *  difference this cannot see (a NaN, a key held as undefined) reads as a
 *  change, which only costs a rebuild. Plain data only: a Map, a Set or a
 *  Date has no keys to read and would always pass for the same. */
function sameData(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const x = a as Record<string, unknown>
  const y = b as Record<string, unknown>
  const keys = Object.keys(x)
  if (keys.length !== Object.keys(y).length) return false
  for (const k of keys) if (!(k in y) || !sameData(x[k], y[k])) return false
  return true
}

/** What the overlays need from the viewport around them. */
export interface OverlaysContext {
  partGroup: THREE.Group
  /** Half the scan's bounding-box diagonal: what a pixel is taken to be worth
   *  until the first frame says, at about 400 pixels from the middle to it. */
  modelRadius(): number
  invalidate(): void
  /** The camera the viewport is drawn through, and its raycaster, for asking
   *  whether a pin's spot can be seen from where the camera stands. */
  camera(): THREE.Camera
  raycaster: THREE.Raycaster
  /** What can stand between the camera and a pin: the scan, while it is
   *  shown. Null puts every pin in view. */
  occluder(): THREE.Mesh | null
}

/** A pinned reading on the part: its dot, its chip, and where it is in the
 *  part's own coordinates. */
interface ProbePin {
  label: CSS2DObject
  point: THREE.Vector3
}

export class Overlays {
  private overlayGroup = new THREE.Group()
  /** White selection strokes, rebuilt whenever the selection or the overlays
   *  change. Kept beside the overlays so clearing one never orphans the other. */
  private selectionGroup = new THREE.Group()
  private previewGroup = new THREE.Group()
  private probeGroup = new THREE.Group()
  private pickMarkerGroup = new THREE.Group()
  private overlayCleanup: (() => void)[] = []
  private selectionCleanup: (() => void)[] = []
  private probeCleanup: (() => void)[] = []
  private pickMarkerCleanup: (() => void)[] = []
  /** The pick-marker dots alone, so a change of zoom can re-scale them without
   *  rebuilding anything. */
  private pickMarkerDots: THREE.Mesh[] = []
  /** Millimetres per pixel at the current zoom, from the viewport. Zero until
   *  the first frame has reported one. */
  private worldPerPixel = 0
  /** What sizes the marks held in pixels on screen, called as the zoom changes,
   *  kept per group so a group rebuilt takes its own along. */
  private overlayHeld: (() => void)[] = []
  /** The pins lifted up the screen, placed again as the view turns. */
  private overlayLifted: (() => void)[] = []
  /** Up the screen, in the part's frame: what overlayLifted lift along. */
  private viewUp = new THREE.Vector3(0, 1, 0)
  /** The factor on every size held in pixels (Settings → Points and
   *  grips; markSize.ts). */
  private markScale = 1
  private previewHeld: (() => void)[] = []
  /** The pinned readings on the part, kept so a turn of the camera can put
   *  away the ones it can no longer see. */
  private probePins: ProbePin[] = []
  private hideOccludedProbes = false
  /** The view the pins were last tested from — camera, projection and the
   *  part's pose — so a frame that moved none of them tests nothing. Null
   *  when the pins or the setting have changed since. */
  private occlusionView: Float64Array | null = null
  private viewNow = new Float64Array(48)
  /** Overlay meshes that can stand in for their element in a click, and the
   *  materials to restyle when that element is selected. */
  private overlayPickables: THREE.Mesh[] = []
  private shellMaterials = new Map<number, { material: THREE.MeshStandardMaterial; color: string }>()
  /** The materials of every element that exists — see ElementMaterials. */
  private elementMaterials = new Map<number, ElementMaterials>()
  /** The same for the marks that are alike for every element: the callout
   *  lines, and the white strokes of a selection, which are rebuilt on every
   *  hover and every change of zoom. */
  private calloutMaterial: THREE.LineBasicMaterial | null = null
  private strokeMaterials: { hull?: THREE.MeshBasicMaterial; frame?: THREE.MeshBasicMaterial } = {}
  /** What was last drawn, and whether something has moved the overlays since
   *  without going through updateOverlays — see setShown. */
  private lastInput: OverlayInput | null = null
  private touched = false
  /** The scheme's colours for the marks that carry no reading of their own —
   *  callout lines, the ghost of a pending fit. Element tints, and the labels'
   *  CSS, are not the theme's to touch. */
  private accents: ViewTheme['accents'] = DEFAULT_THEME.accents
  private highlightIds = new Set<number>()
  private lastOverlayElements: OverlayElement[] = []
  private previewShape: THREE.Mesh | null = null
  private previewBrushing = false
  /** The ends of the ghost, drawn apart from its body: a ghost is translucent
   *  so the scan shows through it, and inside a bore that leaves nothing to
   *  say where a tube being pulled shorter actually stops. Two thin rims,
   *  always; a near-solid cap on the end the user has hold of. */
  private previewEnds = new THREE.Group()
  private previewEndCleanup: (() => void)[] = []
  private previewFit: FitData | null = null
  private previewActiveSide: ExtendSide | null = null
  /** The colour the element being made will get — its grips wear it, and so
   *  do the marks on the ends they sit on. */
  private previewColor = '#ffffff'
  /** A rim is a thin ring, built for its radius and the zoom (see ringOf), and
   *  the cap a disc, which lies in XY about the origin and is scaled to the
   *  tube's radius. */
  private unitDisc = new THREE.CircleGeometry(1, 96)
  private unitSphere = new THREE.SphereGeometry(1, 48, 32)
  /** Open-ended so the scan surface stays visible through the tube. */
  private unitCylinder = new THREE.CylinderGeometry(1, 1, 1, 64, 1, true)
  private unitPlane = new THREE.PlaneGeometry(1, 1)
  /** Just the borders of the two shapes that have any: the four edges of a
   *  plane patch, the two rims of a tube. Built off the same unit geometries the
   *  shells are, so an outline can never disagree with the body it outlines.
   *  A sphere is smooth all over and has none — its label and centre marker say
   *  where it is instead. */
  private unitPlaneEdges = new THREE.EdgesGeometry(this.unitPlane)
  private unitCylinderEdges = new THREE.EdgesGeometry(this.unitCylinder)
  private probeGeometry = new THREE.SphereGeometry(1, 18, 12)

  constructor(private ctx: OverlaysContext) {
    ctx.partGroup.add(this.overlayGroup)
    ctx.partGroup.add(this.selectionGroup)
    ctx.partGroup.add(this.previewGroup)
    this.previewGroup.add(this.previewEnds)
    ctx.partGroup.add(this.probeGroup)
    ctx.partGroup.add(this.pickMarkerGroup)
  }

  /** Whether the element overlays are on screen. */
  shown(): boolean {
    return this.overlayGroup.visible
  }

  /** Put the element overlays away, or back — for a picture of the part on
   *  its own — and with them the selection strokes and the ghost of a
   *  pending fit, which are elements too. The next updateOverlays sets it
   *  again as the workspace has it. */
  setShown(on: boolean): void {
    // What is on screen no longer says what the last update asked for, so the
    // next update must be drawn even if it asks for the same again.
    this.touched = true
    this.overlayGroup.visible = on
    this.selectionGroup.visible = on
    this.previewGroup.visible = on
  }

  /** The overlay meshes a click may resolve to an element through — a fresh
   *  array the caller may extend, empty while the overlays are switched off. */
  pickTargets(): THREE.Object3D[] {
    return this.overlayGroup.visible ? [...this.overlayPickables] : []
  }

  /**
   * Draw the elements, the dimensions between them and the pins of both, or
   * put them away.
   *
   * `existing` names every element that still exists, drawn or not: the
   * materials of those are kept for the next time they are drawn (see
   * ElementMaterials), and only an element's own going releases its
   * materials. Left out, the elements given are all that exist.
   *
   * An update that would draw what is already drawn is not drawn again.
   * Returns whether it drew. The arrays must not be changed afterwards.
   */
  updateOverlays(
    elements: OverlayElement[],
    pairs: OverlayPair[],
    angles: OverlayAngle[],
    tags: OverlayTag[],
    visible: boolean,
    existing?: ReadonlySet<number>,
  ): boolean {
    const keep = new Set(existing)
    for (const el of elements) keep.add(el.id)
    this.releaseMaterials(keep)
    const input: OverlayInput = { elements, pairs, angles, tags, visible }
    if (!this.touched && this.lastInput && sameData(this.lastInput, input)) return false
    this.lastInput = input
    this.touched = false
    this.ctx.invalidate()
    for (const fn of this.overlayCleanup) fn()
    this.overlayCleanup = []
    this.overlayHeld = []
    this.overlayLifted = []
    this.overlayGroup.clear()
    this.overlayPickables = []
    this.shellMaterials.clear()
    this.overlayGroup.visible = visible
    this.selectionGroup.visible = true
    this.previewGroup.visible = true
    this.lastOverlayElements = visible ? elements : []
    if (!visible) {
      this.rebuildSelectionOutlines()
      return true
    }

    for (const el of elements) {
      const mats = this.materialsOf(el.id)
      if (el.style === 'outline') {
        const outline = this.buildOutline(el.fit, el.color, el.muted === true, mats)
        if (outline) this.overlayGroup.add(outline)
      } else {
        // The fitted element itself stays on screen — translucent and without
        // depth writes so the scan surface, centre marker and distance lines
        // stay readable through it, and offset so it does not stripe on the
        // surface it was fitted to (ON_SURFACE).
        const shell = (mats.shell ??= new THREE.MeshStandardMaterial({
          transparent: true,
          depthWrite: false,
          ...ON_SURFACE,
          roughness: 0.4,
          metalness: 0,
          side: THREE.DoubleSide,
        }))
        unclip(shell)
        shell.color.set(el.color)
        shell.opacity = el.muted ? 0.22 : 0.3
        const shape = this.buildShape(el.fit, shell)
        this.holdShape(this.overlayHeld, shape, el.fit)
        shape.userData.elementId = el.id
        this.overlayGroup.add(shape)
        this.overlayPickables.push(shape)
        const entry = { material: shell, color: el.color }
        this.shellMaterials.set(el.id, entry)
        this.applyHighlight(el.id, entry)
        this.overlayCleanup.push(() => ownedGeometry(shape)?.dispose())
      }

      const dotMat = (mats.dot ??= new THREE.MeshBasicMaterial())
      unclip(dotMat).color.set(el.color)
      const marker = new THREE.Mesh(this.unitSphere, dotMat)
      marker.position.set(...el.fit.center)
      this.hold(this.overlayHeld, () => marker.scale.setScalar(this.px(CENTRE_PX)))
      marker.userData.elementId = el.id
      this.overlayGroup.add(marker)
      this.overlayPickables.push(marker)

      // The line a cylinder is measured along, and the direction a plane
      // faces, are results in their own right — both get drawn.
      const guide = this.buildGuide(el.fit, el.color, mats)
      if (guide) {
        this.overlayGroup.add(guide.line)
        this.overlayCleanup.push(guide.dispose)
      }

      const label = pinLabel('element-label', el.name, el.value ?? pinValue(el.fit), el.color)
      this.placeLabel(label, el.fit.center, el.fit)
      this.overlayGroup.add(label)
      this.overlayCleanup.push(() => label.element.remove())
    }

    for (const p of pairs) {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(...p.a),
        new THREE.Vector3(...p.b),
      ])
      this.overlayGroup.add(new THREE.Line(geo, this.calloutMaterialOf()))
      this.overlayCleanup.push(() => geo.dispose())

      const label = pinLabel('distance-label', p.title, p.value, undefined, p)
      label.position.set((p.a[0] + p.b[0]) / 2, (p.a[1] + p.b[1]) / 2, (p.a[2] + p.b[2]) / 2)
      this.overlayGroup.add(label)
      this.overlayCleanup.push(() => label.element.remove())
    }

    for (const a of angles) this.addAngle(a)
    for (const t of tags) this.addTag(t)
    this.rebuildSelectionOutlines()
    return true
  }

  /** What an element's marks are drawn with: the one set it has had since it
   *  was first drawn, or a new one. */
  private materialsOf(id: number): ElementMaterials {
    let mats = this.elementMaterials.get(id)
    if (!mats) this.elementMaterials.set(id, (mats = {}))
    return mats
  }

  /** Let go of the materials of every element not in `keep`. */
  private releaseMaterials(keep: ReadonlySet<number>): void {
    for (const [id, mats] of this.elementMaterials) {
      if (keep.has(id)) continue
      for (const m of Object.values(mats)) m.dispose()
      this.elementMaterials.delete(id)
    }
  }

  /** The callout lines are alike, so every one of them wears the same
   *  material: the scheme's colour. */
  private calloutMaterialOf(): THREE.LineBasicMaterial {
    this.calloutMaterial ??= new THREE.LineBasicMaterial({
      color: this.accents.callout,
      transparent: true,
      opacity: 0.8,
    })
    return unclip(this.calloutMaterial)
  }

  /** The white of a selection's stroke, the same for every element it
   *  surrounds: the hull of a volume, or the frame of a flat patch. */
  private strokeMaterialOf(kind: 'hull' | 'frame'): THREE.MeshBasicMaterial {
    this.strokeMaterials[kind] ??=
      kind === 'hull'
        ? new THREE.MeshBasicMaterial({
            color: 0xffffff,
            side: THREE.BackSide,
            transparent: true,
            opacity: 0.9,
            depthWrite: false,
          })
        : new THREE.MeshBasicMaterial({
            color: 0xffffff,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.9,
            depthWrite: false,
            depthTest: false,
          })
    return unclip(this.strokeMaterials[kind]!)
  }

  /** A pin beside the feature, floated off it the way its name tag is; the
   *  label spreader stacks the two. */
  private addTag(t: OverlayTag): void {
    const label = pinLabel('distance-label', t.title, t.value, undefined, t)
    this.placeLabel(label, t.at, t.fit)
    this.overlayGroup.add(label)
    this.overlayCleanup.push(() => label.element.remove())
  }

  /** Two rays out of the vertex and the arc swept between them. */
  private addAngle(a: OverlayAngle): void {
    const vertex = new THREE.Vector3(...a.vertex)
    const dirA = new THREE.Vector3(...a.dirA).normalize()
    const dirB = new THREE.Vector3(...a.dirB).normalize()
    const mat = this.calloutMaterialOf()

    // Drawn out to 1 about the vertex, and scaled to its reach on the screen.
    const fan = new THREE.Group()
    fan.position.copy(vertex)
    this.overlayGroup.add(fan)
    const ray = (dir: THREE.Vector3) => {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), dir])
      fan.add(new THREE.Line(geo, mat))
      this.overlayCleanup.push(() => geo.dispose())
    }
    ray(dirA)
    ray(dirB)

    // Sweep dirA onto dirB around their common normal. Opposite directions
    // have no unique normal — any perpendicular gives a valid half-circle.
    const sweep = Math.acos(Math.max(-1, Math.min(1, dirA.dot(dirB))))
    let axis = new THREE.Vector3().crossVectors(dirA, dirB)
    if (axis.lengthSq() < 1e-12) {
      axis = new THREE.Vector3(0, 1, 0).cross(dirA)
      if (axis.lengthSq() < 1e-12) axis = new THREE.Vector3(1, 0, 0).cross(dirA)
    }
    axis.normalize()

    const mid = dirA.clone().applyAxisAngle(axis, sweep / 2)
    if (sweep > 1e-3) {
      const points: THREE.Vector3[] = []
      const steps = Math.max(8, Math.ceil(sweep / 0.12))
      for (let i = 0; i <= steps; i++) {
        points.push(dirA.clone().applyAxisAngle(axis, (sweep * i) / steps).multiplyScalar(0.72))
      }
      const geo = new THREE.BufferGeometry().setFromPoints(points)
      fan.add(new THREE.Line(geo, mat))
      this.overlayCleanup.push(() => geo.dispose())
    }

    const label = pinLabel('distance-label', a.title, a.value, undefined, a)
    this.hold(this.overlayHeld, () => {
      const reach = this.px(ANGLE_REACH_PX)
      fan.scale.setScalar(reach)
      label.position.copy(vertex).addScaledVector(mid, reach * 0.95)
    })
    this.overlayGroup.add(label)
    this.overlayCleanup.push(() => label.element.remove())
  }

  /** Recolour the marks the scheme owns — callout lines and the pending
   *  ghost — in place: a scheme switch must land on what is already on
   *  screen, not wait for the next rebuild. */
  setTheme(theme: ViewTheme): void {
    this.accents = theme.accents
    this.calloutMaterial?.color.setHex(theme.accents.callout)
    if (this.previewShape)
      (this.previewShape.material as THREE.MeshStandardMaterial).color.setHex(theme.accents.ghost)
    this.rebuildPreviewEnds()
    this.ctx.invalidate()
  }

  /** Make the given elements read as selected: their translucent shells get
   *  denser, glow in their own colour, and wear a white stroke. */
  setHighlightedElements(ids: readonly number[]): void {
    this.highlightIds = new Set(ids)
    for (const [id, entry] of this.shellMaterials) this.applyHighlight(id, entry)
    this.rebuildSelectionOutlines()
    this.ctx.invalidate()
  }

  private applyHighlight(id: number, entry: { material: THREE.MeshStandardMaterial; color: string }): void {
    const on = this.highlightIds.has(id)
    entry.material.opacity = on ? 0.55 : 0.3
    entry.material.emissive.set(on ? entry.color : 0x000000)
    entry.material.emissiveIntensity = 0.45
  }

  private rebuildSelectionOutlines(): void {
    for (const fn of this.selectionCleanup) fn()
    this.selectionCleanup = []
    this.selectionGroup.clear()
    if (!this.overlayGroup.visible) return
    for (const el of this.lastOverlayElements) {
      if (this.highlightIds.has(el.id)) this.addOutline(el.fit)
    }
  }

  /** The white stroke itself. Volumes get an inverted hull — the same shape
   *  grown by the stroke width, showing only its back faces, so a white rim
   *  stands out past the silhouette. A plane patch is flat and has no
   *  silhouette to grow, so it gets a white frame drawn around the patch,
   *  on top of everything, since the patch hugs the noisy scan surface. */
  private addOutline(fit: FitData): void {
    const t = this.px(OUTLINE_PX)

    if (fit.kind === 'plane') {
      const U = Math.max(fit.extentU, 1e-5)
      const V = Math.max(fit.extentV, 1e-5)
      const shape = new THREE.Shape()
      shape.moveTo(-(U + t), -(V + t))
      shape.lineTo(U + t, -(V + t))
      shape.lineTo(U + t, V + t)
      shape.lineTo(-(U + t), V + t)
      shape.closePath()
      const hole = new THREE.Path()
      hole.moveTo(-U, -V)
      hole.lineTo(U, -V)
      hole.lineTo(U, V)
      hole.lineTo(-U, V)
      hole.closePath()
      shape.holes.push(hole)
      const geo = new THREE.ShapeGeometry(shape)
      const mesh = new THREE.Mesh(geo, this.strokeMaterialOf('frame'))
      mesh.quaternion.copy(frameQuaternion(fit))
      mesh.position.set(...fit.center)
      mesh.renderOrder = 3
      this.selectionGroup.add(mesh)
      this.selectionCleanup.push(() => geo.dispose())
      return
    }

    const mat = this.strokeMaterialOf('hull')

    if (fit.kind === 'cone') {
      // The stroke has to grow both radii by the same margin, which no scale
      // of the exact frustum can do — so the hull is a frustum of its own.
      const geo = new THREE.CylinderGeometry(
        Math.max(fit.radius2, 1e-5) + t,
        Math.max(fit.radius1, 1e-5) + t,
        Math.max(fit.length, 1e-5) + 2 * t,
        64,
        1,
        true,
      )
      const mesh = new THREE.Mesh(geo, mat)
      mesh.position.set(...fit.center)
      mesh.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(...fit.axis).normalize(),
      )
      this.selectionGroup.add(mesh)
      this.selectionCleanup.push(() => geo.dispose())
      return
    }

    if (fit.kind === 'torus') {
      // The stroke grows the tube, not the ring — a hull of its own, as the
      // cone's.
      const geo = new THREE.TorusGeometry(Math.max(fit.majorRadius, 1e-5), Math.max(fit.minorRadius, 1e-5) + t, 32, 96)
      const mesh = new THREE.Mesh(geo, mat)
      mesh.position.set(...fit.center)
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...fit.axis).normalize())
      this.selectionGroup.add(mesh)
      this.selectionCleanup.push(() => geo.dispose())
      return
    }

    if (fit.kind === 'paraboloid') {
      // Grown along the profile's normals, as the torus's tube is: a scale of
      // the paraboloid would move its rim and its vertex by different margins.
      const geo = paraboloidLathe(fit, t)
      const mesh = new THREE.Mesh(geo, mat)
      mesh.position.set(...fit.center)
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...fit.axis).normalize())
      this.selectionGroup.add(mesh)
      this.selectionCleanup.push(() => geo.dispose())
      return
    }

    const mesh = this.buildShape(fit, mat)
    if (fit.kind === 'sphere' || fit.kind === 'circle') {
      mesh.scale.setScalar(Math.max(fit.radius, 1e-5) + t)
    } else if (fit.kind === 'point') {
      mesh.scale.setScalar(this.px(POINT_PX) + t)
    } else if (fit.kind === 'cylinder') {
      const r = Math.max(fit.radius, 1e-5) + t
      mesh.scale.set(r, Math.max(fit.length, 1e-5) + 2 * t, r)
    } else {
      const r = this.px(LINE_PX) + t
      mesh.scale.set(r, Math.max(fit.length * 1.05, 1e-5) + 2 * t, r)
    }
    this.selectionGroup.add(mesh)
    this.selectionCleanup.push(() => ownedGeometry(mesh)?.dispose())
  }

  /** A ring of unit radius about Z, to be scaled to `radius`, whose tube is
   *  `tubePx` on the screen at this zoom. A shape of its own, as a share of
   *  the radius differs from ring to ring. */
  private ringOf(radius: number, tubePx: number, tubeSides: number, sides: number): THREE.TorusGeometry {
    return new THREE.TorusGeometry(1, this.px(tubePx) / Math.max(radius, 1e-5), tubeSides, sides)
  }

  /** What `pixels` of a mark's size are worth on the part at this zoom, the
   *  operator's factor on them taken. */
  private px(pixels: number): number {
    return this.screenPx(pixels * this.markScale)
  }

  /** What `pixels` of the screen are worth on the part at this zoom, as
   *  they are: for the text a pin holds, which the factor does not grow. */
  private screenPx(pixels: number): number {
    return Math.max(pixels * (this.worldPerPixel || this.ctx.modelRadius() / 400), 1e-5)
  }

  /** Size a mark held in pixels now, and again whenever the zoom changes. */
  private hold(list: (() => void)[], size: () => void): void {
    size()
    list.push(size)
  }

  /** A point's ball and a line's rod have no thickness of their own to draw: it
   *  is held in pixels, a line's length being its own. */
  private holdShape(list: (() => void)[], mesh: THREE.Object3D, fit: FitData): void {
    if (fit.kind === 'point') this.hold(list, () => mesh.scale.setScalar(this.px(POINT_PX)))
    else if (fit.kind === 'circle') {
      list.push(() => {
        const ring = mesh as THREE.Mesh
        ownedGeometry(ring)?.dispose()
        ring.geometry = this.ringOf(fit.radius, CIRCLE_TUBE_PX, 12, 96)
        ring.userData.ownedGeometry = ring.geometry
      })
    } else if (fit.kind === 'line') {
      this.hold(list, () => {
        const r = this.px(LINE_PX)
        mesh.scale.set(r, Math.max(fit.length * 1.05, 1e-5), r)
      })
    }
  }

  /** Float a pin off the spot it is about, by its feature's offset. A
   *  point or a line has no size to be lifted by: its pin goes up the
   *  screen, its lower edge clear of the ball or rod, at every zoom and
   *  every turn of the view. */
  private placeLabel(label: CSS2DObject, at: Vec3, fit: FitData): void {
    if (fit.kind === 'point' || fit.kind === 'line') {
      const place = () => {
        const half = (label.element.offsetHeight || LABEL_HEIGHT_PX) / 2
        const lift = this.px(fit.kind === 'point' ? POINT_PX : LINE_PX) + this.screenPx(LABEL_GAP_PX + half)
        label.position.set(at[0] + this.viewUp.x * lift, at[1] + this.viewUp.y * lift, at[2] + this.viewUp.z * lift)
      }
      this.hold(this.overlayHeld, place)
      this.overlayLifted.push(place)
      return
    }
    const off = this.labelOffset(fit)
    label.position.set(at[0] + off[0], at[1] + off[1], at[2] + off[2])
  }

  /** Follow the view's turn: the pins lifted up the screen (placeLabel)
   *  are placed again when up the screen points another way across the
   *  part. Called every frame; a no-op on the frames the view did not
   *  turn. */
  followView(): void {
    const { partGroup } = this.ctx
    _viewUp.set(0, 1, 0).applyQuaternion(this.ctx.camera().quaternion)
    _viewUp.applyQuaternion(partGroup.getWorldQuaternion(_partTurn).invert())
    if (_viewUp.distanceToSquared(this.viewUp) < 1e-12) return
    this.viewUp.copy(_viewUp)
    if (this.overlayLifted.length === 0) return
    for (const place of this.overlayLifted) place()
    this.ctx.invalidate()
  }

  /** The operator's factor on every mark held at a size on the screen. */
  setMarkSize(scale: number): void {
    if (!(scale > 0) || scale === this.markScale) return
    this.markScale = scale
    this.resized()
  }

  /** Shell mesh of an element: a sphere, a tube along the axis, the measured
   *  patch of a plane, a small ball for a point, a thin rod for a line — in
   *  the pose the geometry reports. A point's and a line's thickness goes with
   *  the zoom: see holdShape, for one that stays on the screen. */
  private buildShape(fit: FitData, material: THREE.Material): THREE.Mesh {
    if (fit.kind === 'sphere') {
      const mesh = new THREE.Mesh(this.unitSphere, material)
      mesh.position.set(...fit.center)
      mesh.scale.setScalar(Math.max(fit.radius, 1e-5))
      return mesh
    }
    if (fit.kind === 'point') {
      const mesh = new THREE.Mesh(this.unitSphere, material)
      mesh.position.set(...fit.center)
      mesh.scale.setScalar(this.px(POINT_PX))
      return mesh
    }
    if (fit.kind === 'line') {
      const mesh = new THREE.Mesh(this.unitCylinder, material)
      mesh.position.set(...fit.center)
      mesh.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(...fit.dir).normalize(),
      )
      const r = this.px(LINE_PX)
      mesh.scale.set(r, Math.max(fit.length * 1.05, 1e-5), r)
      return mesh
    }
    if (fit.kind === 'cylinder') {
      const mesh = new THREE.Mesh(this.unitCylinder, material)
      mesh.position.set(...fit.center)
      mesh.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(...fit.axis).normalize(),
      )
      const r = Math.max(fit.radius, 1e-5)
      mesh.scale.set(r, Math.max(fit.length, 1e-5), r)
      return mesh
    }
    if (fit.kind === 'cone') {
      // Two independent radii cannot come out of a scaled unit shape, so the
      // frustum gets a geometry of its own — the mesh carries it for whoever
      // must dispose it (see ownedGeometry).
      const geo = new THREE.CylinderGeometry(
        Math.max(fit.radius2, 1e-5),
        Math.max(fit.radius1, 1e-5),
        Math.max(fit.length, 1e-5),
        64,
        1,
        true,
      )
      const mesh = new THREE.Mesh(geo, material)
      mesh.position.set(...fit.center)
      mesh.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(...fit.axis).normalize(),
      )
      mesh.userData.ownedGeometry = geo
      return mesh
    }
    if (fit.kind === 'torus') {
      // The whole ring, as the cylinder is drawn whole: the measured round is
      // a stretch of it. Its own geometry, the mesh carrying it for disposal.
      const geo = new THREE.TorusGeometry(Math.max(fit.majorRadius, 1e-5), Math.max(fit.minorRadius, 1e-5), 32, 96)
      const mesh = new THREE.Mesh(geo, material)
      mesh.position.set(...fit.center)
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...fit.axis).normalize())
      mesh.userData.ownedGeometry = geo
      return mesh
    }
    if (fit.kind === 'paraboloid') {
      // The surface out to the fitted region's rim, as the cylinder is drawn
      // whole; its own geometry, the mesh carrying it for disposal.
      const geo = paraboloidLathe(fit, 0)
      const mesh = new THREE.Mesh(geo, material)
      mesh.position.set(...fit.center)
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...fit.axis).normalize())
      mesh.userData.ownedGeometry = geo
      return mesh
    }
    if (fit.kind === 'circle') {
      const geo = this.ringOf(fit.radius, CIRCLE_TUBE_PX, 12, 96)
      const mesh = new THREE.Mesh(geo, material)
      mesh.userData.ownedGeometry = geo
      mesh.position.set(...fit.center)
      mesh.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 0, 1),
        new THREE.Vector3(...fit.normal).normalize(),
      )
      mesh.scale.setScalar(Math.max(fit.radius, 1e-5))
      return mesh
    }
    const mesh = new THREE.Mesh(this.unitPlane, material)
    // The unit quad lies in XY, so its own axes are mapped onto the patch's.
    mesh.quaternion.copy(frameQuaternion(fit))
    mesh.position.set(...fit.center)
    mesh.scale.set(Math.max(2 * fit.extentU, 1e-5), Math.max(2 * fit.extentV, 1e-5), 1)
    return mesh
  }

  /** The border of an element rather than its body: the rectangle a plane patch
   *  covers, the two rims of a cylinder. Drawn ahead of the depth buffer, so it
   *  stays a crisp line even where it lies exactly on the surface it was fitted
   *  to — which, for the element a map is measured against, is everywhere.
   *
   *  It is placed by reusing buildShape's own transform, so the outline is the
   *  edge of the very shape the shell would have drawn. Null for the kinds with
   *  no border to trace.
   *
   *  Muted is an element merely on offer rather than the one in use: the same
   *  border, drawn back, so which of them the reading is measured against is
   *  still legible at a glance. */
  private buildOutline(fit: FitData, color: string, muted: boolean, mats: ElementMaterials): THREE.LineSegments | null {
    const edges =
      fit.kind === 'plane'
        ? this.unitPlaneEdges
        : fit.kind === 'cylinder'
          ? this.unitCylinderEdges
          : null
    if (!edges) return null
    const material = (mats.outline ??= new THREE.LineBasicMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
    }))
    unclip(material)
    material.color.set(color)
    material.opacity = muted ? 0.5 : 0.95
    const line = new THREE.LineSegments(edges, material)
    const placed = this.buildShape(fit, material)
    line.position.copy(placed.position)
    line.quaternion.copy(placed.quaternion)
    line.scale.copy(placed.scale)
    line.renderOrder = 3
    return line
  }

  /** How far off the element's centre its label should float.
   *
   *  A sphere is the same in every direction, so straight up is as good as
   *  anywhere. A cylinder is not: lifting its label along world Y walks it out
   *  along the axis of an upright cylinder, leaving the pin hanging a radius
   *  and a half off the end of the tube with nothing under it. The offset has
   *  to be across the axis, so the label always sits just off the wall of the
   *  piece of surface that was measured. */
  private labelOffset(fit: FitData): Vec3 {
    if (fit.kind === 'sphere') return [0, fit.radius * 1.35, 0]
    if (fit.kind === 'cylinder' || fit.kind === 'cone') {
      const out = this.acrossAxis(fit.axis)
      const lift = fit.radius * 1.15
      return [out.x * lift, out.y * lift, out.z * lift]
    }
    if (fit.kind === 'circle') {
      // Just outside the ring, across its axis — the same reasoning as the
      // cylinder: the label belongs beside the curve that was measured.
      const out = this.acrossAxis(fit.normal)
      const lift = fit.radius * 1.2
      return [out.x * lift, out.y * lift, out.z * lift]
    }
    if (fit.kind === 'torus') {
      const out = this.acrossAxis(fit.axis)
      const lift = (fit.majorRadius + fit.minorRadius) * 1.1
      return [out.x * lift, out.y * lift, out.z * lift]
    }
    if (fit.kind === 'paraboloid') {
      const out = this.acrossAxis(fit.axis)
      const lift = (fit.diameter / 2) * 1.1
      return [out.x * lift, out.y * lift, out.z * lift]
    }
    // A point's and a line's pin goes up the screen instead (placeLabel).
    if (fit.kind === 'point' || fit.kind === 'line') return [0, 0, 0]
    const lift = Math.max(fit.extentU, fit.extentV) * 0.12
    return [fit.normal[0] * lift, fit.normal[1] * lift, fit.normal[2] * lift]
  }

  /** The direction across the given axis that points as far up the screen as
   *  it can — an upright label beside the feature, not one buried behind it. */
  private acrossAxis(axis: Vec3): THREE.Vector3 {
    const a = new THREE.Vector3(...axis).normalize()
    const out = new THREE.Vector3(0, 1, 0)
    out.addScaledVector(a, -out.dot(a))
    // The axis itself is vertical: any direction across it is as good.
    if (out.lengthSq() < 1e-8) out.set(1, 0, 0).addScaledVector(a, -a.x)
    if (out.lengthSq() < 1e-8) out.set(0, 0, 1)
    return out.normalize()
  }

  /** A cylinder's axis, or a plane's or circle's normal, drawn as a line from
   *  the centre. */
  private buildGuide(fit: FitData, color: string, mats: ElementMaterials): { line: THREE.Line; dispose: () => void } | null {
    if (fit.kind === 'sphere' || fit.kind === 'point' || fit.kind === 'line') return null
    const center = new THREE.Vector3(...fit.center)
    let a: THREE.Vector3
    let b: THREE.Vector3
    if (fit.kind === 'cylinder' || fit.kind === 'cone') {
      const dir = new THREE.Vector3(...fit.axis).normalize()
      const over = fit.kind === 'cone' ? fit.radius2 : fit.radius
      const half = fit.length / 2 + over * 0.6
      a = center.clone().addScaledVector(dir, -half)
      b = center.clone().addScaledVector(dir, half)
    } else if (fit.kind === 'torus') {
      const dir = new THREE.Vector3(...fit.axis).normalize()
      const half = fit.minorRadius * 1.6
      a = center.clone().addScaledVector(dir, -half)
      b = center.clone().addScaledVector(dir, half)
    } else if (fit.kind === 'paraboloid') {
      // From a little behind the vertex to past the rim's plane, along the
      // way the paraboloid opens.
      const dir = new THREE.Vector3(...fit.axis).normalize()
      a = center.clone().addScaledVector(dir, -fit.depth * 0.15)
      b = center.clone().addScaledVector(dir, fit.depth * 1.3)
    } else if (fit.kind === 'circle') {
      const dir = new THREE.Vector3(...fit.normal).normalize()
      a = center
      b = center.clone().addScaledVector(dir, fit.radius * 0.6)
    } else {
      const dir = new THREE.Vector3(...fit.normal).normalize()
      a = center
      b = center.clone().addScaledVector(dir, Math.max(fit.extentU, fit.extentV) * 0.35)
    }
    const geo = new THREE.BufferGeometry().setFromPoints([a, b])
    const mat = (mats.guide ??= new THREE.LineBasicMaterial({ transparent: true, opacity: 0.9 }))
    unclip(mat).color.set(color)
    return { line: new THREE.Line(geo, mat), dispose: () => geo.dispose() }
  }

  /** Translucent ghost of the element a pending fit produced. */
  setPreview(fit: FitData | null): void {
    this.ctx.invalidate()
    if (this.previewShape) {
      this.previewGroup.remove(this.previewShape)
      ;(this.previewShape.material as THREE.Material).dispose()
      ownedGeometry(this.previewShape)?.dispose()
      this.previewShape = null
    }
    this.previewHeld = []
    this.previewFit = fit
    this.rebuildPreviewEnds()
    if (!fit) return
    const mat = new THREE.MeshStandardMaterial({
      color: this.accents.ghost,
      transparent: true,
      opacity: this.previewBrushing ? GHOST_BRUSHING_OPACITY : GHOST_OPACITY,
      depthWrite: false,
      ...ON_SURFACE,
      roughness: 0.4,
      metalness: 0,
      side: THREE.DoubleSide,
    })
    this.previewShape = this.buildShape(fit, mat)
    this.holdShape(this.previewHeld, this.previewShape, fit)
    this.previewGroup.add(this.previewShape)
  }

  /** Whether the brush is in hand, for the ghost to stand back. Called every
   *  frame; a no-op unless it changed. */
  setPreviewBrushing(on: boolean): void {
    if (this.previewBrushing === on) return
    this.previewBrushing = on
    if (this.previewShape) {
      ;(this.previewShape.material as THREE.Material).opacity = on ? GHOST_BRUSHING_OPACITY : GHOST_OPACITY
      this.ctx.invalidate()
    }
  }

  /** The end of the ghost the user has hold of, or null for none. */
  setPreviewActiveSide(side: ExtendSide | null): void {
    if (this.previewActiveSide === side) return
    this.previewActiveSide = side
    this.rebuildPreviewEnds()
    this.ctx.invalidate()
  }

  /** The draft's own colour, which the cap on the end in hand wears; the
   *  rims wear the scheme's grip ink, which stands out on any surface. */
  setPreviewColor(color: string): void {
    if (this.previewColor === color) return
    this.previewColor = color
    this.rebuildPreviewEnds()
    this.ctx.invalidate()
  }

  /** The two rims of a cylinder ghost, and the cap on the end in hand. Drawn
   *  ahead of the depth buffer, like the grips: the whole point is to be seen
   *  from outside a bore, through its wall. Under the grips in draw order, so
   *  the arrow stays on top of the cap it sits on. Only a cylinder has ends
   *  to mark — a plane's edges are the bars of its grips already. */
  private rebuildPreviewEnds(): void {
    for (const fn of this.previewEndCleanup) fn()
    this.previewEndCleanup = []
    this.previewEnds.clear()
    const fit = this.previewFit
    if (!fit || fit.kind !== 'cylinder') return

    const axis = new THREE.Vector3(...fit.axis).normalize()
    const centre = new THREE.Vector3(...fit.center)
    const r = Math.max(fit.radius, 1e-5)
    const half = Math.max(fit.length, 1e-5) / 2
    // The ring and the disc lie in XY with Z as their normal; turn Z onto
    // the axis.
    const pose = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis)

    const ends: [ExtendSide, number][] = [
      ['start', -1],
      ['end', 1],
    ]
    for (const [side, sign] of ends) {
      const held = side === this.previewActiveSide
      const at = centre.clone().addScaledVector(axis, sign * half)

      // The rim, in the grips' ink: in the draft's own colour a blue
      // element's rims vanished into the blue scan.
      const rimMat = new THREE.MeshBasicMaterial({
        color: this.accents.grip,
        transparent: true,
        opacity: 0.85,
        depthTest: false,
        depthWrite: false,
      })
      const rimShape = this.ringOf(r, RIM_TUBE_PX, 8, 128)
      const rim = new THREE.Mesh(rimShape, rimMat)
      rim.position.copy(at)
      rim.quaternion.copy(pose)
      rim.scale.setScalar(r)
      rim.renderOrder = 5
      this.previewEnds.add(rim)
      this.previewEndCleanup.push(() => {
        rimMat.dispose()
        rimShape.dispose()
      })
      if (!held) continue

      // The cap: an almost solid disc across the end in hand, so where the
      // tube stops reads as a surface — one that can be seen moving.
      const capMat = new THREE.MeshBasicMaterial({
        color: this.previewColor,
        transparent: true,
        opacity: 0.9,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
      const cap = new THREE.Mesh(this.unitDisc, capMat)
      cap.position.copy(at)
      cap.quaternion.copy(pose)
      cap.scale.setScalar(r)
      cap.renderOrder = 4
      this.previewEnds.add(cap)
      this.previewEndCleanup.push(() => capMat.dispose())
    }
  }

  /** Pin readings to the part: each a callout whose pointer ends on its
   *  spot, with no mark of its own there to hide the surface it reads. */
  setProbes(probes: ProbeMarker[]): void {
    for (const dispose of this.probeCleanup) dispose()
    this.probeCleanup = []
    this.probeGroup.clear()
    this.probePins = []
    this.occlusionView = null
    for (const probe of probes) {
      const label = calloutLabel(probe.label, 'probe reading')
      label.position.set(...probe.point)
      this.probeGroup.add(label)
      this.probePins.push({ label, point: new THREE.Vector3(...probe.point) })
      this.probeCleanup.push(() => label.element.remove())
    }
    this.ctx.invalidate()
  }

  /** Put away the pins whose spot cannot be seen from where the camera
   *  stands — on the far side of the part, or behind a feature of it — until
   *  the part turns to show them. Off, every pin shows through the part, as
   *  the dots always have. */
  setProbeOcclusion(on: boolean): void {
    if (on === this.hideOccludedProbes) return
    this.hideOccludedProbes = on
    this.occlusionView = null
    if (!on) for (const pin of this.probePins) pin.label.visible = true
    this.ctx.invalidate()
  }

  /** Test the pins again on the next frame though the view has not moved:
   *  what stands between them and the camera has — a cut opened the part,
   *  or moved through it. */
  retestOcclusion(): void {
    this.occlusionView = null
  }

  /** Everything drawn here that lies on the part, for the section view to
   *  cut — the elements and their dimensions, the selection, the fit being
   *  made, the pins and the picked points. See SceneManager.dressClipped. */
  clipRoots(): THREE.Object3D[] {
    return [this.overlayGroup, this.selectionGroup, this.previewGroup, this.probeGroup, this.pickMarkerGroup]
  }

  /** Once a frame, from the viewport, before it draws: test the pins against
   *  the part again if the view has changed since they were last tested. A
   *  hover frame that moved nothing tests nothing.
   *
   *  A pin is seen when the first surface along the ray from the camera to
   *  its spot is the spot itself, give or take OCCLUSION_SLACK; anything
   *  nearer is the part in the way. The ray is set up from the spot's place
   *  on screen, exactly as a click there would be, so the test agrees with
   *  what a click would hit. */
  updateProbeOcclusion(): void {
    if (!this.hideOccludedProbes || this.probePins.length === 0) return
    const { partGroup, raycaster } = this.ctx
    const camera = this.ctx.camera()
    // The controls have moved the camera this frame; its matrices follow only
    // at render time, which is after this.
    camera.updateMatrixWorld()
    partGroup.updateMatrixWorld(true)
    const view = this.viewNow
    view.set(camera.matrixWorld.elements, 0)
    view.set(camera.projectionMatrix.elements, 16)
    view.set(partGroup.matrixWorld.elements, 32)
    const last = this.occlusionView
    if (last && view.every((v, i) => v === last[i])) return
    this.occlusionView = last ? (last.set(view), last) : view.slice()

    const occluder = this.ctx.occluder()
    const slack = this.ctx.modelRadius() * OCCLUSION_SLACK
    for (const pin of this.probePins) {
      let seen = true
      if (occluder) {
        _pinWorld.copy(pin.point).applyMatrix4(partGroup.matrixWorld)
        _pinNdc.copy(_pinWorld).project(camera)
        raycaster.setFromCamera(_pinCoords.set(_pinNdc.x, _pinNdc.y), camera)
        const hit = raycaster.intersectObject(occluder, false)[0]
        seen = !hit || hit.distance >= raycaster.ray.origin.distanceTo(_pinWorld) - slack
      }
      pin.label.visible = seen
    }
  }

  /** Millimetres per pixel at the current zoom, reported every frame by the
   *  viewport: what the marks held in pixels ride on — see PICK_MARKER_PX and
   *  POINT_PX — and only a real change is worth a re-scale and a repaint. */
  setPixelScale(worldPerPixel: number): void {
    if (!(worldPerPixel > 0) || worldPerPixel === this.worldPerPixel) return
    this.worldPerPixel = worldPerPixel
    this.resized()
  }

  /** Every mark held in pixels sized again — for a new zoom, or a new
   *  factor on the sizes. */
  private resized(): void {
    const r = this.pickMarkerRadius()
    for (const dot of this.pickMarkerDots) dot.scale.setScalar(r)
    for (const list of [this.overlayHeld, this.previewHeld]) for (const size of list) size()
    // A stroke and a rim are geometry of their own, built again for the new zoom.
    if (this.highlightIds.size > 0) this.rebuildSelectionOutlines()
    if (this.previewFit?.kind === 'cylinder') this.rebuildPreviewEnds()
    if (this.previewFit || this.pickMarkerDots.length + this.overlayHeld.length > 0) this.ctx.invalidate()
  }

  /** A pick marker's radius in millimetres: PICK_MARKER_PX pixels' worth at the
   *  current zoom, falling back to a fraction of the part before the first
   *  frame has said what a pixel is worth. */
  private pickMarkerRadius(): number {
    const r = this.worldPerPixel * PICK_MARKER_PX * this.markScale
    return r > 0 ? r : Math.max(this.ctx.modelRadius() * 0.009, 1e-5)
  }

  /** Mark the points picked for an alignment slot or for the element being
   *  fitted on the part, labelled with what they are for. They ride in the
   *  part's group like everything else measured on the scan. */
  setPickMarkers(markers: PickMarker[]): void {
    for (const dispose of this.pickMarkerCleanup) dispose()
    this.pickMarkerCleanup = []
    this.pickMarkerGroup.clear()
    this.pickMarkerDots = []
    const radius = this.pickMarkerRadius()
    for (const marker of markers) {
      const material = new THREE.MeshBasicMaterial({ color: marker.color, depthTest: false })
      const dot = new THREE.Mesh(this.probeGeometry, material)
      dot.position.set(...marker.point)
      dot.scale.setScalar(radius)
      dot.renderOrder = 4
      this.pickMarkerGroup.add(dot)
      this.pickMarkerDots.push(dot)

      const label = pinLabel('probe', marker.label, '', marker.color)
      label.position.set(...marker.point)
      this.pickMarkerGroup.add(label)

      this.pickMarkerCleanup.push(() => {
        material.dispose()
        label.element.remove()
      })
    }
    this.ctx.invalidate()
  }

  dispose(): void {
    this.lastInput = null
    this.updateOverlays([], [], [], [], false)
    this.calloutMaterial?.dispose()
    this.calloutMaterial = null
    for (const m of Object.values(this.strokeMaterials)) m.dispose()
    this.strokeMaterials = {}
    this.setPreview(null)
    this.setProbes([])
    this.setPickMarkers([])
    this.probeGeometry.dispose()
    this.unitSphere.dispose()
    this.unitCylinder.dispose()
    this.unitPlane.dispose()
    this.unitDisc.dispose()
  }
}
