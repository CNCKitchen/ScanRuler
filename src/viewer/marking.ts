// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Surface marking: the brush, the window and the lasso, and the footprint and
 * rubber band drawn for them.
 *
 * The marking itself — which vertices are covered, what colour they wear — is
 * the compositor's (see regionColors); this module owns the gestures that lay
 * it down. It talks to the rest of the viewport only through the context it is
 * handed: the mesh and its colour attribute, the pick ray, the part group's
 * frame, and the drag claim on the camera.
 */
import * as THREE from 'three'
import { INTERSECTED, NOT_INTERSECTED } from 'three-mesh-bvh'
import { growFace } from '../core/geometry/faceGrow'
import { smartMesh, type SmartMesh } from '../core/geometry/smartPatch'
import { SmartPatches } from '../core/geometry/smartPatches'
import { triangleAdjacency } from '../core/geometry/triangleAdjacency'
import { PatchPreview } from './patchPreview'
import type { RegionColors } from './regionColors'
import { DEFAULT_THEME, type ViewTheme } from './viewThemes'
import { frontSurface } from './frontSurface'
import { modHeld } from '../ui/platform'

/** How a marking gesture takes surface: dragged over it with a round brush,
 *  swept with a rectangular window, ringed with a freehand lasso, or a face
 *  or a smart patch at a click. Window and lasso are screen-space and take everything they
 *  enclose in one go, which is what makes excluding a whole riser or a run
 *  of spray practical; a face is read off the mesh — the surface round the
 *  triangle clicked, up to where it turns away (see faceGrow). So is a smart
 *  patch: the plane, cylinder, cone, sphere, torus or smooth freeform surface
 *  the triangle lies on (see SmartPatches), lit under the cursor before the
 *  click. */
export type MarkGesture = 'brush' | 'window' | 'lasso' | 'face' | 'smart'

/** The angle a face ends at when a marker never said: the one Smooth and
 *  Sharp edges take an edge at. */
export const DEFAULT_FACE_ANGLE = 30

/** The surface marking: a fit is measured on exactly what it covers, instead
 *  of on a region grown from a click or on the whole scan. */
export interface PaintBrush {
  /** Tint of the marked surface — the colour the pending element will get. */
  color: string
  /** Width of the brush on the surface, in the scan's own units (mm). */
  diameter: number
  /** Left-drag rubs the marking out instead of laying it down. Alt inverts
   *  whichever way the switch is set. The right button is the camera's
   *  wherever the control scheme uses it — see handlePointerDown. */
  erase: boolean
  /** Which gesture marks. Defaults to the brush.
   *
   *  Explicitly null means armed but idle: the marking stays on the part and
   *  keeps its tint, no gesture takes or gives back surface, and the camera
   *  keeps the plain left-drag. That is the state both marking sessions — a
   *  hand-marked element and the local fine fit — open in and return to
   *  between markings; a tool that quietly held the mouse buttons hostage for
   *  as long as its panel was open would be a trap. */
  gesture?: MarkGesture | null
  /** Go through the part: take triangles facing away from the camera, and a
   *  window or lasso takes surface hidden behind nearer surface as well. Off
   *  by default, because a window dragged over a part would otherwise mark the
   *  far wall and whatever a rib hides along with what is in front — and on a
   *  scan that is surface that cannot be seen to judge. */
  backfaces?: boolean
  /** The brush draws a straight line from press to release instead of following
   *  the cursor. The platform's modifier held at the press inverts this for that
   *  one drag, the way Alt does the erase switch. */
  straight?: boolean
  /** Where a face ends: how far the surface may turn away and still be the
   *  face, in degrees. */
  faceAngle?: number
  /** The angle is from each triangle to the next, not against the spot
   *  clicked: a face follows a curved surface all the way — see faceGrow. */
  faceFollow?: boolean
}

/** A window, lasso or straight brush line being dragged: where it started, the
 *  outline so far, and which way it will go — decided when the button went down,
 *  so that letting go of Alt half way through does not turn a rub-out into a
 *  marking. */
interface Marquee {
  gesture: 'window' | 'lasso' | 'line'
  erase: boolean
  /** Container-local pixels, the same frame the outline is drawn in. */
  points: { x: number; y: number }[]
  /** Where the container sat when the drag began, so client coordinates can be
   *  converted without asking the layout engine on every move. */
  origin: { left: number; top: number }
}

/** A colour string as the compositor's byte triple. */
export function colorToRgb(color: string): [number, number, number] {
  const c = new THREE.Color(color)
  return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)]
}

/** The four corners of the window, from the two the user dragged between. */
function rectanglePoints(
  a: { x: number; y: number },
  b: { x: number; y: number },
): { x: number; y: number }[] {
  return [
    { x: a.x, y: a.y },
    { x: b.x, y: a.y },
    { x: b.x, y: b.y },
    { x: a.x, y: b.y },
  ]
}

/** The outline of a straight brush line: the swath a round brush of this radius
 *  covers between two points, so the rubber band shows what the line will take. */
export function capsulePoints(
  a: { x: number; y: number },
  b: { x: number; y: number },
  radius: number,
): { x: number; y: number }[] {
  const heading = Math.atan2(b.y - a.y, b.x - a.x)
  const out: { x: number; y: number }[] = []
  for (const [end, from] of [[b, heading - Math.PI / 2], [a, heading + Math.PI / 2]] as const) {
    for (let i = 0; i <= 12; i++) {
      const angle = from + (i / 12) * Math.PI
      out.push({ x: end.x + radius * Math.cos(angle), y: end.y + radius * Math.sin(angle) })
    }
  }
  return out
}

/** How many steps a straight brush line of this length takes, for a brush this
 *  wide, both in pixels. An eighth of the brush apart: a line lands in one go and
 *  has no later pass to fill a gap, and a surface turned away from the camera
 *  stretches the same step on the screen to several times that on the part. */
export function lineSteps(lengthPx: number, brushPx: number): number {
  return Math.ceil(lengthPx / Math.max(brushPx / 8, 1))
}

/** Point-in-polygon by crossing number, with the outline's bounding box in
 *  front of it. The box rejects the great majority of a part's triangles for
 *  four comparisons, which matters when the test runs once per triangle of a
 *  million-triangle scan. A lasso that crosses itself is filled by the
 *  odd-even rule — the same thing every drawing program does with one. */
function polygonTester(outline: { x: number; y: number }[]): (x: number, y: number) => boolean {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const p of outline) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x)
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y)
  }
  const n = outline.length
  return (x, y) => {
    if (x < minX || x > maxX || y < minY || y > maxY) return false
    let inside = false
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const yi = outline[i].y
      const yj = outline[j].y
      if (yi > y === yj > y) continue
      const xi = outline[i].x
      if (x < ((outline[j].x - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
    }
    return inside
  }
}

/** A triangle's raw (unnormalised) normal from its winding — the one edge
 *  cross product both the facing test and the brush's face check run on. */
function rawFaceNormal(
  pos: Float32Array,
  a: number,
  b: number,
  c: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2]
  const ux = pos[b * 3] - ax, uy = pos[b * 3 + 1] - ay, uz = pos[b * 3 + 2] - az
  const vx = pos[c * 3] - ax, vy = pos[c * 3 + 1] - ay, vz = pos[c * 3 + 2] - az
  return out.set(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx)
}

/** Scratch for the facing test, which runs once per triangle of the scan and
 *  must not allocate. */
const facingScratch = new THREE.Vector3()

/** Whether a triangle's front side is the one being looked at, from its
 *  winding and the view direction in the same (part-local) frame. */
function facesCamera(
  pos: Float32Array,
  a: number,
  b: number,
  c: number,
  view: THREE.Vector3,
): boolean {
  return rawFaceNormal(pos, a, b, c, facingScratch).dot(view) < 0
}

/**
 * How many millimetres a pixel spans where the outline marks. A parallel
 * camera spans the same everywhere. In perspective it grows with depth, so it
 * is taken at the mean depth of what is drawn inside the outline's box.
 */
function pixelSpan(
  camera: THREE.OrthographicCamera | THREE.PerspectiveCamera,
  h: number,
  sx: Float32Array,
  sy: Float32Array,
  sz: Float32Array,
  clipped: Uint8Array,
  box: { minX: number; minY: number; maxX: number; maxY: number },
): number {
  if (!(camera instanceof THREE.PerspectiveCamera)) return (camera.top - camera.bottom) / camera.zoom / h
  let sum = 0
  let n = 0
  for (let v = 0; v < sz.length; v++) {
    if (clipped[v] || sx[v] < box.minX || sx[v] > box.maxX || sy[v] < box.minY || sy[v] > box.maxY) continue
    sum += sz[v]
    n++
  }
  const depth = n > 0 ? sum / n : camera.position.length()
  return (2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / camera.zoom / h
}

/**
 * Every triangle of `mesh` whose centre the outline encloses and that can be
 * seen, handed to `visit` by its three corners as the mesh indexes them.
 *
 * A triangle counts when its centre falls inside — the resolution of a scan
 * is far finer than anything drawn by hand, so where exactly the boundary
 * cuts a single triangle is below the noise of the gesture itself.
 *
 * Seen means two things. The triangle faces the camera, so a window over a
 * closed part does not take its far wall; and it is the surface in front,
 * not one hidden behind a nearer wall that faces the same way — both sides
 * of a fold, a rib and the face behind it (see frontSurface). Facing is
 * kept as well as depth because it is what keeps the inside of a part cut
 * open by a section off it: that surface faces away, and nothing in front of
 * it is drawn where the cap closes the cut.
 *
 * With `through`, neither holds and everything enclosed is taken. What a
 * section has cut away is never taken: it is not there to be seen through
 * either. `outline` is in pixels of `container`, the viewport's box.
 */
export function seenInOutline(
  mesh: THREE.Mesh,
  camera: THREE.OrthographicCamera | THREE.PerspectiveCamera,
  container: { clientWidth: number; clientHeight: number },
  outline: { x: number; y: number }[],
  through: boolean,
  visit: (a: number, b: number, c: number) => void,
): void {
  if (outline.length < 3) return
  const geometry = mesh.geometry as THREE.BufferGeometry
  const index = geometry.getIndex()
  if (!index) return
  const pos = (geometry.getAttribute('position') as THREE.BufferAttribute).array as Float32Array
  const idx = index.array as ArrayLike<number>
  const vertexCount = pos.length / 3

  const w = container.clientWidth || 1
  const h = container.clientHeight || 1
  mesh.updateWorldMatrix(true, false)
  const frame = mesh.matrixWorld
  camera.updateMatrixWorld()
  const toView = new THREE.Matrix4().multiplyMatrices(camera.matrixWorldInverse, frame)
  const toClip = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, toView)
  // A section's planes, in world space like the material holds them.
  const material = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.Material | undefined
  const planes = material?.clippingPlanes?.length ? material.clippingPlanes : []

  // Every vertex projected once, rather than three times per triangle: at a
  // million triangles that is the difference between a gesture that lands
  // and one that stalls the frame. A parallel projection is affine, so a
  // triangle's centre on screen is the mean of its corners'; in perspective
  // that is near enough for triangles a few pixels across.
  const sx = new Float32Array(vertexCount)
  const sy = new Float32Array(vertexCount)
  const sz = new Float32Array(vertexCount)
  const clipped = new Uint8Array(vertexCount)
  const planeDistance = planes.map(() => new Float32Array(vertexCount))
  const p = new THREE.Vector3()
  const inView = new THREE.Vector3()
  for (let v = 0; v < vertexCount; v++) {
    p.set(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2])
    if (planes.length > 0) {
      const world = worldScratch.copy(p).applyMatrix4(frame)
      for (let k = 0; k < planes.length; k++) planeDistance[k][v] = planes[k].distanceToPoint(world)
    }
    // Depth away from the camera in world units, taken before the
    // projection: clip-space depth is linear only for a parallel camera.
    sz[v] = -inView.copy(p).applyMatrix4(toView).z
    p.applyMatrix4(toClip)
    sx[v] = ((p.x + 1) / 2) * w
    sy[v] = ((1 - p.y) / 2) * h
    // Outside the depth range is behind a clipping plane, so it is not on
    // screen and must not be marked from here.
    clipped[v] = p.z < -1 || p.z > 1 ? 1 : 0
  }
  // A triangle a section cuts through is drawn in part; it counts as there
  // when its centre is on the kept side, which is where the shader keeps it.
  const dropped = (t: number): boolean => {
    const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2]
    if (clipped[a] || clipped[b] || clipped[c]) return true
    for (const d of planeDistance) if (d[a] + d[b] + d[c] < -3e-6) return true
    return false
  }

  // The view direction in the part's own coordinates, so the facing test is
  // a dot product against the triangle's own normal with no per-triangle
  // matrix work.
  const viewLocal = new THREE.Vector3(0, 0, -1)
    .applyQuaternion(camera.quaternion)
    .applyMatrix3(new THREE.Matrix3().setFromMatrix4(frame).invert())
  const anyFacing = through

  let minX = w, minY = h, maxX = 0, maxY = 0
  for (const q of outline) {
    minX = Math.min(minX, q.x); maxX = Math.max(maxX, q.x)
    minY = Math.min(minY, q.y); maxY = Math.max(maxY, q.y)
  }
  // Only what lies on the screen inside the outline can be marked, so that
  // is all the depth buffer has to cover.
  const box = { minX: Math.max(0, minX), minY: Math.max(0, minY), maxX: Math.min(w, maxX), maxY: Math.min(h, maxY) }
  if (box.minX > box.maxX || box.minY > box.maxY) return
  const inFront = anyFacing
    ? null
    : frontSurface({ index: idx, sx, sy, sz, dropped }, box, pixelSpan(camera, h, sx, sy, sz, clipped, box))

  const test = polygonTester(outline)
  for (let f = 0; f < idx.length; f += 3) {
    const a = idx[f], b = idx[f + 1], c = idx[f + 2]
    if (!test((sx[a] + sx[b] + sx[c]) / 3, (sy[a] + sy[b] + sy[c]) / 3)) continue
    if (dropped(f / 3)) continue
    if (!anyFacing && !facesCamera(pos, a, b, c, viewLocal)) continue
    if (inFront && !inFront(f / 3)) continue
    visit(a, b, c)
  }
}

/** Scratch for seenInOutline's per-vertex section test. */
const worldScratch = new THREE.Vector3()

/** Everything the marking is allowed to touch outside itself. */
export interface MarkingContext {
  container: HTMLDivElement
  /** The camera the view is drawn through, parallel or in perspective. */
  camera(): THREE.OrthographicCamera | THREE.PerspectiveCamera
  /** How many millimetres a pixel spans: everywhere for a parallel camera,
   *  at the orbit target's depth in perspective (OrthoViewport.worldPerPixel). */
  worldPerPixel(): number
  partGroup: THREE.Group
  raycaster: THREE.Raycaster
  regions: RegionColors
  setPickRay(clientX: number, clientY: number): void
  mesh(): THREE.Mesh | null
  /** The mesh's paint-mask attribute — flagged dirty after every gesture that
   *  moved the marking. */
  paintAttr(): THREE.BufferAttribute | null
  /** The scan's own vertex behind an index off the render mesh: a corner
   *  split for sharp shading names a copy, and the marking is kept on the
   *  vertex it was cut from — see core/geometry/crease.ts. */
  graphVertex(v: number): number
  /** The colour the shader lays the marking down in — a uniform, so a recolour
   *  costs nothing per vertex. */
  setPaintColor(rgb: [number, number, number]): void
  invalidate(): void
  /** Run the viewport's frames again, if they had stopped: a stroke's
   *  positions are queued for the next frame to land, and a stroke carried
   *  off the canvas wakes nothing there. */
  wake(): void
  /** Take the plain left-drag off the camera while a gesture is live. */
  claimDrag(on: boolean): void
  /** Whether a press is a camera gesture under the scheme in force: a modifier
   *  chord the scheme uses stays the camera's. */
  navigates(e: PointerEvent): boolean
  /** Ask for a hover pass on the next frame (the footprint follows settings
   *  even if the cursor never moves again). */
  requestHover(): void
  /** How many vertices the marking covers, reported when a gesture ends. */
  onPaintChange(count: number): void
}

/** How many dabs a stroke may hold for a tree still being built — see
 *  SurfaceMarking.dab. A couple of seconds of a fast stroke. */
const HELD_DABS_MAX = 4096

/** How long, ms, the cursor rests on a triangle before the patch it lies on
 *  is looked for: a sweep across the part asks for none on the way. */
const PATCH_REST = 60

/** How far, in pixels, a right press may wander and still be a click rather
 *  than the camera drag it otherwise is — what a pick allows as well. */
const RIGHT_CLICK_SLOP = 6

export class SurfaceMarking {
  private paint: PaintBrush | null = null
  /** The scheme's colours for the footprint and the marquee — marks drawn on
   *  the bare surface, so they are the theme's to choose, not the marking's. */
  private accents: ViewTheme['accents'] = DEFAULT_THEME.accents
  private painting = false
  /** The stroke under way was begun with the right button, which rubs out. */
  private rightStroke = false
  /** Where a right press the camera has as well went down, for as long as it
   *  may still turn out a click — see handlePointerDown. */
  private rightClick: { x: number; y: number } | null = null
  private paintLast: { x: number; y: number } | null = null
  /** The opening dab of a touch stroke, held back until the finger proves it
   *  meant to mark — see handlePointerDown. */
  private pendingDab: { x: number; y: number; erase: boolean } | null = null
  /** Pointer positions a stroke has covered since the last frame. Dabs are
   *  laid from here once per frame rather than per pointermove: a gaming mouse
   *  reports up to a thousand moves a second, each dab is a raycast plus a BVH
   *  sweep, and nothing between two frames is ever seen anyway. */
  private strokeQueue: { x: number; y: number; erase: boolean }[] = []
  /** Dabs laid while the scan's tree was still on its way from off the
   *  thread, as the rays they were cast along — laid when it lands; see
   *  dab and treeLanded. */
  private heldDabs: { ray: THREE.Ray; erase: boolean }[] = []
  /** The scan as the surface a face is grown over — its triangles by the
   *  scan's own vertices, and the triangle across each edge — per geometry,
   *  made at the first face taken on it. */
  private surfaces = new WeakMap<THREE.BufferGeometry, { from: ArrayLike<number>; indices: Uint32Array; across: Int32Array }>()
  /** The same surface made ready for the smart gesture, at its first patch,
   *  and the patches found on what the section named by `cut` leaves of it. */
  private smartMeshes = new WeakMap<THREE.BufferGeometry, { from: ArrayLike<number>; mesh: SmartMesh; cut: string; patches: SmartPatches }>()
  /** The patch lit under the cursor and the triangle it was looked for from;
   *  while it is looked for, the triangle by itself (`sought`). */
  private lit: { geometry: THREE.BufferGeometry; seed: number; triangles: ArrayLike<number>; has: Set<number>; sought: boolean } | null = null
  private patchPreview: PatchPreview | null = null
  private patchTimer: ReturnType<typeof setTimeout> | undefined
  private paintSphere = new THREE.Sphere()
  /** Scratch for the per-triangle brush test, which runs thousands of times
   *  per stroke and must not allocate. */
  private scratchA = new THREE.Vector3()
  private scratchB = new THREE.Vector3()
  private scratchC = new THREE.Vector3()
  /** Scratch carrying a hit point into the part's frame. Separate from the
   *  trio above so a dab can hold its centre while the brush test churns
   *  through those. */
  private scratchD = new THREE.Vector3()
  /** Whether the brush would rub out right now — from the switch, from Alt, or
   *  from a stroke of the right button. Drives the ring colour. */
  private paintErasing = false
  /** Footprint of the brush on the surface: a ring the size of a stroke, laid
   *  flat on the face under the cursor. Rides in the part's group, so it stays
   *  put on the scan whatever the alignment does. */
  private brushRing: THREE.LineLoop
  private brushRingMaterial: THREE.LineBasicMaterial
  /** The window or lasso in flight, and the outline drawn for it. An SVG over
   *  the canvas rather than a line in the scene: the gesture is a screen-space
   *  one, and a rubber band that swung about with the part would be unusable. */
  private marquee: Marquee | null = null
  private marqueeSvg: SVGSVGElement
  private marqueeShape: SVGPolygonElement

  constructor(private ctx: MarkingContext) {
    const NS = 'http://www.w3.org/2000/svg'
    this.marqueeSvg = document.createElementNS(NS, 'svg')
    this.marqueeSvg.setAttribute('class', 'marquee')
    this.marqueeShape = document.createElementNS(NS, 'polygon')
    this.marqueeSvg.append(this.marqueeShape)
    this.marqueeSvg.style.display = 'none'
    ctx.container.appendChild(this.marqueeSvg)

    // Unit circle in XY, turned to lie on whatever face it is over. Drawn over
    // the part rather than into it: a ring that lost the depth test against
    // the very surface it is lying on would flicker with every wobble of the
    // scan.
    const ringPoints: THREE.Vector3[] = []
    for (let i = 0; i < 96; i++) {
      const a = (i / 96) * Math.PI * 2
      ringPoints.push(new THREE.Vector3(Math.cos(a), Math.sin(a), 0))
    }
    this.brushRingMaterial = new THREE.LineBasicMaterial({
      color: 0xffffff,
      depthTest: false,
      transparent: true,
      opacity: 0.95,
    })
    this.brushRing = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(ringPoints),
      this.brushRingMaterial,
    )
    this.brushRing.renderOrder = 5
    this.brushRing.visible = false
    ctx.partGroup.add(this.brushRing)

    // A stroke that runs off the edge of the viewport keeps painting, and one
    // released outside it still ends — same reasoning as the navigator's. A
    // cancelled pointer (a finger the system takes back) ends it too, or the
    // brush would keep laying marking down after the hand has left.
    document.addEventListener('pointermove', this.onPaintMove)
    document.addEventListener('pointerup', this.onPaintUp)
    document.addEventListener('pointercancel', this.onPaintUp)
  }

  /** Whether the brush is armed at all — footprint updates hang off this. */
  armed(): boolean {
    return this.paint !== null
  }

  /** Whether a gesture is armed, never mind the scan's visibility — this is
   *  what decides whether a grip may light up under the cursor. */
  gestureArmed(): boolean {
    return this.paint !== null && this.gestureOf(this.paint) !== null
  }

  /** The gesture a pointerdown would start. Nothing is marked on a scan that
   *  is switched off: a gesture over a hidden part would take surface the user
   *  cannot see to judge, and the window and lasso do not raycast, so nothing
   *  else would stop them. */
  pointerGesture(): MarkGesture | null {
    return this.paint && this.ctx.mesh()?.visible ? this.gestureOf(this.paint) : null
  }

  /**
   * A pointerdown while a gesture is live. With the brush armed, a plain
   * left-drag is a stroke — the navigator has stepped that binding aside for
   * exactly this. The right button moves the view as it does with nothing
   * armed; with face and smart, which mark at a click, a right-click that
   * moved nothing rubs out. A scheme that leaves the right button free has it
   * rub out whatever the gesture.
   * Shift still belongs to the camera, being the way to orbit under a live
   * gesture. The platform's modifier turns a brush stroke straight, unless the
   * scheme drives the camera with that chord; with window, lasso and face it is
   * the camera's too. Returns whether the event was taken.
   */
  handlePointerDown(e: PointerEvent): boolean {
    const gesture = this.pointerGesture()
    if (!gesture) return false
    if ((e.button !== 0 && e.button !== 2) || e.shiftKey) return false
    const mod = modHeld(e)
    // Clicks add up with every gesture; with smart patches the modifier that
    // adds to a selection elsewhere is let through as well.
    if (mod && ((gesture !== 'brush' && gesture !== 'smart') || this.ctx.navigates(e))) return false
    if (e.button === 2 && this.ctx.navigates(e)) {
      if (gesture === 'face' || gesture === 'smart') this.rightClick = { x: e.clientX, y: e.clientY }
      return false
    }
    const erase = this.eraseFor(e.button === 2, e.altKey)
    this.painting = true
    this.rightStroke = e.button === 2
    if (gesture === 'brush' || gesture === 'face' || gesture === 'smart') {
      if (gesture === 'brush' && (this.paint?.straight ?? false) !== mod) {
        this.paintErasing = erase
        this.updateRingColor()
        this.beginMarquee('line', erase, e.clientX, e.clientY)
        return true
      }
      this.paintLast = null
      // A finger that has just landed cannot yet say whether it is a stroke or
      // the first half of a pinch, so its opening dab waits: it lands on the
      // first move, or on the release if the tap never moved, and a second
      // finger arriving before either calls the whole gesture off with nothing
      // marked. A mouse has no such ambiguity and dabs at once.
      if (e.pointerType === 'touch') this.pendingDab = { x: e.clientX, y: e.clientY, erase }
      else this.stroke(e.clientX, e.clientY, erase)
    } else {
      this.beginMarquee(gesture, erase, e.clientX, e.clientY)
    }
    return true
  }

  /** Land the held-back opening dab of a touch stroke, if there is one. */
  private flushPendingDab(): void {
    if (!this.pendingDab) return
    this.strokeQueue.push(this.pendingDab)
    this.pendingDab = null
  }

  /**
   * Arm the brush, change what it does, or (with null) put it away.
   *
   * Re-arming keeps whatever is already marked: the panel calls this on every
   * change of radius or of the erase switch, and a stroke the user has already
   * laid down must survive reaching for the slider.
   */
  setPaintBrush(brush: PaintBrush | null): void {
    this.paint = brush
    this.rightClick = null
    // Only a live gesture takes the left-drag away from the camera. Idle —
    // and that is the state both marking sessions open in — the camera keeps
    // everything it normally has.
    const gesture = brush && this.gestureOf(brush)
    this.ctx.claimDrag(gesture !== null)
    if (!brush) {
      this.painting = false
      this.paintLast = null
      this.pendingDab = null
      this.strokeQueue.length = 0
      this.heldDabs.length = 0
      this.paintErasing = false
      this.brushRing.visible = false
      this.unlight()
      this.endMarquee()
      this.clearPaint()
      return
    }
    // Switching gesture mid-session leaves the marking alone but takes the
    // footprint of the old one off the part, and abandons anything in flight.
    if (gesture !== 'brush') {
      this.brushRing.visible = false
      // Dabs held for a tree still on its way were laid by the brush: another
      // gesture, or none, does not lay them later at whatever size is set then.
      this.heldDabs.length = 0
    }
    if (gesture !== 'smart') this.unlight()
    if (gesture === null) {
      this.painting = false
      this.paintLast = null
      this.strokeQueue.length = 0
      this.endMarquee()
    }
    // The footprint follows the settings even if the cursor never moves again.
    this.ctx.requestHover()
    this.paintErasing = brush.erase
    this.updateRingColor()
    // A uniform write: a recolour shows on whatever is already marked without
    // a pass over the mask.
    this.ctx.setPaintColor(colorToRgb(brush.color))
    this.ctx.invalidate()
  }

  /** Which gesture a marker is set to, with the brush standing in for a caller
   *  that never said. Null is a deliberate idle, not an omission. */
  private gestureOf(brush: PaintBrush): MarkGesture | null {
    return brush.gesture === undefined ? 'brush' : brush.gesture
  }

  /**
   * Put a marking back on the part — the surface an element was measured on,
   * when that element is re-opened for editing.
   *
   * Called before the brush itself is armed (the panel does that on its next
   * render), so it sets up the mask and the colour the same way arming would;
   * setPaintBrush then finds both in place and leaves them alone.
   */
  setPaintedVertices(vertices: Uint32Array, colorHex: string): void {
    if (!this.ctx.mesh()) return
    this.heldDabs.length = 0
    this.ctx.setPaintColor(colorToRgb(colorHex))
    if (!this.ctx.regions.setPaintedVertices(vertices)) return
    const attr = this.ctx.paintAttr()
    if (!attr) return
    attr.needsUpdate = true
    this.ctx.invalidate()
  }

  /** Rub out the whole marking. */
  clearPaint(): void {
    this.heldDabs.length = 0
    if (!this.ctx.regions.clearPaint()) return
    const attr = this.ctx.paintAttr()
    if (attr) attr.needsUpdate = true
    this.ctx.invalidate()
  }

  /** Turn the marking inside out — see RegionColors.invertPaint. Reported like
   *  the end of a gesture, so whatever follows the marking (an element that
   *  re-fits on it, a region being measured) takes the new one up the same way
   *  it would a stroke. Only a marking session's marking is turned. */
  invertPaint(): void {
    const mesh = this.ctx.mesh()
    const attr = this.ctx.paintAttr()
    if (!this.paint || !mesh || !attr) return
    const index = (mesh.geometry as THREE.BufferGeometry).getIndex()
    if (!index || !this.ctx.regions.invertPaint(index.array)) return
    attr.needsUpdate = true
    this.ctx.invalidate()
    this.ctx.onPaintChange(this.ctx.regions.paintCount)
  }

  /** Take the marking a row of triangles further out, or (−1) back in — see
   *  RegionColors.growPaint. Reported like the end of a gesture, as an
   *  inversion is, and like it only a marking session's marking is moved. */
  growPaint(by: 1 | -1): void {
    const mesh = this.ctx.mesh()
    const attr = this.ctx.paintAttr()
    if (!this.paint || !mesh || !attr) return
    const index = (mesh.geometry as THREE.BufferGeometry).getIndex()
    if (!index || !this.ctx.regions.growPaint(index.array, by)) return
    attr.needsUpdate = true
    this.ctx.invalidate()
    this.ctx.onPaintChange(this.ctx.regions.paintCount)
  }

  /** The scan as growFace walks it — see surfaces. */
  private surfaceOf(geometry: THREE.BufferGeometry): { indices: Uint32Array; across: Int32Array } | null {
    const index = geometry.getIndex()
    if (!index) return null
    const pos = (geometry.getAttribute('position') as THREE.BufferAttribute).array
    const held = this.surfaces.get(geometry)
    if (held && held.from === pos) return held
    const drawn = index.array
    const indices = new Uint32Array(drawn.length)
    for (let i = 0; i < drawn.length; i++) indices[i] = this.ctx.graphVertex(drawn[i])
    const surface = { from: pos, indices, across: triangleAdjacency(pos, indices).across }
    this.surfaces.set(geometry, surface)
    return surface
  }

  /** The triangle under a client point, on what a section leaves of the
   *  part: the scan's own surface, or null. */
  private triangleAt(clientX: number, clientY: number, planes: THREE.Plane[]): number | null {
    const mesh = this.ctx.mesh()
    if (!mesh) return null
    this.ctx.setPickRay(clientX, clientY)
    const hit = this.ctx.raycaster
      .intersectObject(mesh, false)
      .find((h) => planes.every((pl) => pl.distanceToPoint(h.point) >= -3e-6))
    return hit?.faceIndex ?? null
  }

  /** The planes a section cuts the scan by, in the world's frame. */
  private sectionPlanes(mesh: THREE.Mesh): THREE.Plane[] {
    const material = mesh.material as THREE.Material
    return material?.clippingPlanes?.length ? material.clippingPlanes : []
  }

  /** Whether a triangle's middle is on the side a section cuts away; undefined
   *  with nothing cut. */
  private cutAwayBy(planes: THREE.Plane[], pos: Float32Array, indices: Uint32Array): ((t: number) => boolean) | undefined {
    if (planes.length === 0) return undefined
    this.ctx.partGroup.updateWorldMatrix(true, false)
    const toLocal = new THREE.Matrix4().copy(this.ctx.partGroup.matrixWorld).invert()
    const localPlanes = planes.map((pl) => pl.clone().applyMatrix4(toLocal))
    const middle = this.scratchA
    return (t) => {
      const a = 3 * indices[3 * t], b = 3 * indices[3 * t + 1], c = 3 * indices[3 * t + 2]
      middle.set(
        (pos[a] + pos[b] + pos[c]) / 3,
        (pos[a + 1] + pos[b + 1] + pos[c + 1]) / 3,
        (pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3,
      )
      return !localPlanes.every((pl) => pl.distanceToPoint(middle) >= -3e-6)
    }
  }

  /** The smart patch a triangle is part of — see SmartPatches. */
  private patchFrom(geometry: THREE.BufferGeometry, seed: number, planes: THREE.Plane[]): Uint32Array {
    const surface = this.surfaceOf(geometry)
    if (!surface) return new Uint32Array()
    const pos = (geometry.getAttribute('position') as THREE.BufferAttribute).array as Float32Array
    // A section moves, or the part does under it: other triangles are there.
    if (planes.length > 0) this.ctx.partGroup.updateWorldMatrix(true, false)
    const cut = planes.length === 0 ? '' : [...this.ctx.partGroup.matrixWorld.elements, ...planes.flatMap((p) => [...p.normal.toArray(), p.constant])].join()
    let ready = this.smartMeshes.get(geometry)
    if (!ready || ready.from !== pos || ready.cut !== cut) {
      const mesh = ready?.from === pos ? ready.mesh : smartMesh(pos, surface.indices, surface.across)
      ready = { from: pos, mesh, cut, patches: new SmartPatches(mesh, { skip: this.cutAwayBy(planes, pos, surface.indices) }) }
      this.smartMeshes.set(geometry, ready)
    }
    return ready.patches.at(seed)?.triangles ?? new Uint32Array()
  }

  /**
   * The smart gesture's hover: the triangle under the cursor is lit at once,
   * and the patch it lies on once the cursor has rested there. A patch lit
   * stays while the cursor is on it, until the one looked for from where the
   * cursor now is takes its place.
   */
  private lightPatch(at: { x: number; y: number } | null): void {
    const mesh = this.ctx.mesh()
    // Without the tree the ray would go through every triangle, each frame.
    if (!at || !mesh?.visible || !(mesh.geometry as THREE.BufferGeometry).boundsTree || this.painting) {
      // A press keeps what it is taking lit until the button is let go.
      if (!this.painting) this.unlight()
      return
    }
    const geometry = mesh.geometry as THREE.BufferGeometry
    const planes = this.sectionPlanes(mesh)
    const seed = this.triangleAt(at.x, at.y, planes)
    if (seed === null) {
      this.unlight()
      return
    }
    if (this.lit?.geometry === geometry && this.lit.seed === seed) return
    clearTimeout(this.patchTimer)
    if (this.lit?.geometry === geometry && !this.lit.sought && this.lit.has.has(seed)) this.lit.seed = seed
    else this.light({ geometry, seed, triangles: [seed], has: new Set([seed]), sought: true })
    this.patchTimer = setTimeout(() => {
      if (this.lit?.geometry !== geometry || this.lit.seed !== seed || this.painting) return
      const triangles = this.patchFrom(geometry, seed, planes)
      if (triangles.length > 0) this.light({ geometry, seed, triangles, has: new Set(triangles), sought: false })
    }, PATCH_REST)
  }

  private light(lit: NonNullable<SurfaceMarking['lit']>): void {
    this.lit = lit
    const surface = this.surfaceOf(lit.geometry)
    const mesh = this.ctx.mesh()
    if (!surface || !mesh) return
    if (!this.patchPreview) {
      this.patchPreview = new PatchPreview(this.ctx.partGroup)
      this.updateRingColor()
    }
    const pos = (lit.geometry.getAttribute('position') as THREE.BufferAttribute).array
    this.patchPreview.show(pos, surface.indices, surface.across, lit.triangles, (t) => lit.has.has(t), this.sectionPlanes(mesh))
    this.ctx.invalidate()
  }

  private unlight(): void {
    clearTimeout(this.patchTimer)
    if (!this.lit) return
    this.lit = null
    this.patchPreview?.hide()
    this.ctx.invalidate()
  }

  /**
   * Mark (or unmark) the face or the smart patch under the cursor: the
   * triangle the pick ray meets and, for a face, every triangle reached from
   * it over surface that has not turned away by more than the marker's angle
   * — see growFace; for a patch, what is lit there. Marked by its corners,
   * as every gesture marks.
   *
   * Along a drag, a triangle already as the gesture would leave it is passed
   * over: the face it has just taken is not grown again on every move. The
   * click itself always takes its face — from a triangle the brush marked,
   * too.
   * What a section cuts away is neither clicked nor grown into, as with the
   * brush.
   */
  private markFace(clientX: number, clientY: number, erase: boolean): void {
    const mesh = this.ctx.mesh()
    const brush = this.paint
    const attr = this.ctx.paintAttr()
    if (!mesh || !brush || !attr) return
    const geometry = mesh.geometry as THREE.BufferGeometry
    // Without the tree the ray goes through every triangle: worth it for
    // the click, not for every move of a drag after it.
    if (!geometry.boundsTree && this.paintLast) return
    const planes = this.sectionPlanes(mesh)
    const seed = this.triangleAt(clientX, clientY, planes)
    if (seed === null) return
    const surface = this.surfaceOf(geometry)
    if (!surface) return
    const { indices, across } = surface
    const regions = this.ctx.regions
    // The triangles as drawn: the marking is laid on their corners, the
    // copies a sharp edge was split into each for itself — a face ends at
    // such an edge, and the face beside it is not marked along it.
    const drawn = geometry.getIndex()!.array
    const mask = attr.array as ArrayLike<number>
    const marked = mask[drawn[3 * seed]] + mask[drawn[3 * seed + 1]] + mask[drawn[3 * seed + 2]]
    if (this.paintLast && marked === (erase ? 0 : 3)) return

    const pos = (geometry.getAttribute('position') as THREE.BufferAttribute).array as Float32Array
    const cutAway = this.cutAwayBy(planes, pos, indices)
    let face: ArrayLike<number>
    if (this.gestureOf(brush) === 'smart') {
      // What is lit is what is taken — less what a section moved since has
      // cut away.
      const lit = this.lit?.geometry === geometry && !this.lit.sought && this.lit.has.has(seed) ? this.lit.triangles : null
      face = lit ? Array.from(lit).filter((t) => !cutAway?.(t)) : this.patchFrom(geometry, seed, planes)
    } else {
      const angle = Math.min(Math.max(brush.faceAngle ?? DEFAULT_FACE_ANGLE, 0), 180)
      face = growFace(pos, indices, across, seed, Math.cos((angle * Math.PI) / 180), {
        follow: brush.faceFollow === true,
        skip: cutAway,
      })
    }
    const before = regions.paintVersion
    for (let i = 0; i < face.length; i++) {
      const f = 3 * face[i]
      regions.markVertex(drawn[f], erase)
      regions.markVertex(drawn[f + 1], erase)
      regions.markVertex(drawn[f + 2], erase)
    }
    if (regions.paintVersion === before) return
    attr.needsUpdate = true
    this.ctx.invalidate()
  }

  /** One dab per few pixels along the segment the pointer covered, so a fast
   *  drag paints a stroke rather than a dotted line. */
  private stroke(x: number, y: number, erase: boolean): void {
    const gesture = this.paint && this.gestureOf(this.paint)
    if (gesture === 'face' || gesture === 'smart') {
      // A face is taken where the cursor is, not along the way there: what
      // lies between two faces dragged over is not asked for.
      this.markFace(x, y, erase)
      this.paintLast = { x, y }
      return
    }
    const last = this.paintLast
    const steps = last
      ? Math.min(24, Math.max(1, Math.round(Math.hypot(x - last.x, y - last.y) / 5)))
      : 1
    for (let i = 1; i <= steps; i++) {
      const t = i / steps
      this.dab(last ? last.x + (x - last.x) * t : x, last ? last.y + (y - last.y) * t : y, erase)
    }
    this.paintLast = { x, y }
    const attr = this.ctx.paintAttr()
    if (attr) attr.needsUpdate = true
    this.ctx.invalidate()
  }

  /**
   * Mark (or unmark) every triangle the brush touches, by marking its corners.
   *
   * Triangles rather than corners on their own, because a triangle is what the
   * user sees change colour: the shader tints exactly the triangles with all
   * three corners marked, so a vertex-only rule would show nothing until the
   * brush happened to cover a whole triangle, while handing the fit the two or
   * three corners that fell inside it. What is marked has to be what is
   * measured — and what is measured has to show. The corners are the
   * triangle's own as it is drawn: where a sharp edge was split for shading,
   * the triangles on the other side of it keep theirs, and stay bare.
   *
   * A ball around the hit point would also reach straight through a thin wall
   * and mark the far side, which is invisible from here and would quietly
   * corrupt the fit — so a triangle has to face roughly the way the surface
   * under the cursor does. That same test keeps a stroke near an edge from
   * spilling onto the face around the corner.
   */
  private dab(clientX: number, clientY: number, erase: boolean): void {
    const mesh = this.ctx.mesh()
    if (!mesh || !this.paint || !this.ctx.paintAttr()) return
    const geometry = mesh.geometry as THREE.BufferGeometry
    this.ctx.setPickRay(clientX, clientY)
    if (!geometry.getIndex()) return
    // The sweep needs the tree; without it — still being built off the
    // thread — the ray would go through every triangle for nothing. The dab
    // is held instead, as the ray it is cast along, and laid when the tree
    // lands (treeLanded): a view turned meanwhile does not move it.
    if (!geometry.boundsTree) {
      if (this.heldDabs.length < HELD_DABS_MAX) this.heldDabs.push({ ray: this.ctx.raycaster.ray.clone(), erase })
      return
    }
    // A tree that came by another way than landing — the scan laid out
    // again over a tree of its own — lays what was held first.
    if (this.heldDabs.length > 0) this.layHeldDabs()
    this.dabAlongRay(erase)
  }

  /** The scan's tree has landed from off the thread: lay the dabs held for
   *  it, and report them as a gesture's end would if the gesture is over. */
  treeLanded(): void {
    if (this.heldDabs.length === 0) return
    const geometry = this.ctx.mesh()?.geometry as THREE.BufferGeometry | undefined
    // Another part's tree, the scan's still out.
    if (!geometry?.boundsTree) return
    this.layHeldDabs()
    const attr = this.ctx.paintAttr()
    if (attr) attr.needsUpdate = true
    this.ctx.invalidate()
    if (!this.painting) this.ctx.onPaintChange(this.ctx.regions.paintCount)
  }

  private layHeldDabs(): void {
    const held = this.heldDabs
    this.heldDabs = []
    const ray = this.ctx.raycaster.ray
    const was = ray.clone()
    for (const d of held) {
      ray.copy(d.ray)
      this.dabAlongRay(d.erase)
    }
    ray.copy(was)
  }

  /** The dab along the pick ray as it is set — see dab. */
  private dabAlongRay(erase: boolean): void {
    const mesh = this.ctx.mesh()
    const brush = this.paint
    if (!mesh || !brush) return
    const geometry = mesh.geometry as THREE.BufferGeometry
    const bvh = geometry.boundsTree
    const index = geometry.getIndex()
    if (!bvh || !index) return

    // What the section view cuts away is not there to mark, as window and
    // lasso already knew: the ray takes the first surface on the kept side,
    // and the dab only triangles whose middle is on it (issue 34). The
    // planes are the scan material's, in the world's frame.
    const material = mesh.material as THREE.Material
    const planes = material?.clippingPlanes?.length ? material.clippingPlanes : []
    const kept = (world: THREE.Vector3) => planes.every((pl) => pl.distanceToPoint(world) >= -3e-6)
    const hit = this.ctx.raycaster.intersectObject(mesh, false).find((h) => kept(h.point))
    if (!hit || hit.faceIndex === undefined || hit.faceIndex === null) return
    const idx = index.array as ArrayLike<number>
    const pos = (geometry.getAttribute('position') as THREE.BufferAttribute).array as Float32Array

    // The hit arrives in world space, which is the reference's frame once the
    // scan has been aligned; everything below is in the scan's own. scratchD
    // holds the centre across the sweep — the trio below is the sweep's.
    this.ctx.partGroup.updateWorldMatrix(true, false)
    const toLocal = new THREE.Matrix4().copy(this.ctx.partGroup.matrixWorld).invert()
    const localPlanes = planes.map((pl) => pl.clone().applyMatrix4(toLocal))
    const middle = new THREE.Vector3()
    const centre = this.ctx.partGroup.worldToLocal(this.scratchD.copy(hit.point))
    const f = hit.faceIndex * 3
    const face = this.faceNormal(pos, idx[f], idx[f + 1], idx[f + 2])
    if (!face) return

    const radius = Math.max(brush.diameter / 2, 1e-6)
    this.paintSphere.center.copy(centre)
    this.paintSphere.radius = radius
    const sphere = this.paintSphere
    const regions = this.ctx.regions
    const near = this.scratchA
    const edge1 = this.scratchB
    const edge2 = this.scratchC
    // With back faces allowed the brush marks straight through: the test that
    // keeps a stroke on the face under the cursor is the same one that keeps
    // it off the far wall, so switching it off does both.
    const anyFacing = brush.backfaces === true

    bvh.shapecast({
      intersectsBounds: (box) => (sphere.intersectsBox(box) ? INTERSECTED : NOT_INTERSECTED),
      intersectsTriangle: (tri, triIndex) => {
        // The box the BVH pruned by is not the triangle: check the triangle
        // itself before taking it.
        tri.closestPointToPoint(centre, near)
        if (near.distanceToSquared(centre) > radius * radius) return false
        if (localPlanes.length > 0) {
          middle.copy(tri.a).add(tri.b).add(tri.c).multiplyScalar(1 / 3)
          if (!localPlanes.every((pl) => pl.distanceToPoint(middle) >= -3e-6)) return false
        }
        // Same winding convention as the face under the cursor, so the two
        // normals can be compared at all.
        if (!anyFacing) {
          edge1.subVectors(tri.b, tri.a)
          edge2.subVectors(tri.c, tri.a)
          edge1.cross(edge2)
          if (edge1.dot(face) <= 0) return false
        }
        const f = triIndex * 3
        regions.markVertex(idx[f], erase)
        regions.markVertex(idx[f + 1], erase)
        regions.markVertex(idx[f + 2], erase)
        return false
      },
    })
  }

  /** A triangle's unit normal, or null for a degenerate sliver that has no
   *  direction to compare anything against. */
  private faceNormal(
    pos: Float32Array,
    a: number,
    b: number,
    c: number,
  ): THREE.Vector3 | null {
    const n = rawFaceNormal(pos, a, b, c, new THREE.Vector3())
    if (n.lengthSq() < 1e-24) return null
    return n.normalize()
  }

  // ---- window and lasso ----------------------------------------------------

  private beginMarquee(
    gesture: Marquee['gesture'],
    erase: boolean,
    clientX: number,
    clientY: number,
  ): void {
    const box = this.ctx.container.getBoundingClientRect()
    const origin = { left: box.left, top: box.top }
    this.marquee = {
      gesture,
      erase,
      origin,
      points: [{ x: clientX - origin.left, y: clientY - origin.top }],
    }
    this.marqueeShape.setAttribute('class', erase ? 'erase' : '')
    this.marqueeSvg.style.display = ''
    this.drawMarquee()
  }

  private extendMarquee(clientX: number, clientY: number): void {
    const m = this.marquee
    if (!m) return
    const p = { x: clientX - m.origin.left, y: clientY - m.origin.top }
    if (m.gesture !== 'lasso') {
      // A window is its two corners and a line its two ends, and nothing else,
      // however the cursor got from one to the other.
      m.points[1] = p
    } else {
      // Thinning the trail keeps the point-in-polygon test — which runs once
      // per vertex of the scan — from carrying a thousand edges for a gesture
      // a hundred would describe.
      const last = m.points[m.points.length - 1]
      if (Math.hypot(p.x - last.x, p.y - last.y) < 4) return
      m.points.push(p)
    }
    this.drawMarquee()
  }

  private drawMarquee(): void {
    const m = this.marquee
    if (!m) return
    const end = m.points[1] ?? m.points[0]
    const outline =
      m.gesture === 'window'
        ? rectanglePoints(m.points[0], end)
        : m.gesture === 'line'
          ? capsulePoints(m.points[0], end, Math.max(this.brushPixels() / 2, 1.5))
          : m.points
    this.marqueeShape.setAttribute('points', outline.map((p) => `${p.x},${p.y}`).join(' '))
  }

  /** The brush's width on the screen. A parallel camera keeps it the same
   *  anywhere on the part; in perspective it holds at the orbit target. */
  private brushPixels(): number {
    return (this.paint?.diameter ?? 0) / this.ctx.worldPerPixel()
  }

  /** Lay a straight line down in one go, as a tap if the cursor never left.
   *  Dabbed along the screen, so it is straight as seen and lies on whatever
   *  surface is under it. */
  private markLine(m: Marquee): void {
    const a = m.points[0]
    const b = m.points[1] ?? a
    const steps = lineSteps(Math.hypot(b.x - a.x, b.y - a.y), this.brushPixels())
    for (let i = 0; i <= steps; i++) {
      const t = steps === 0 ? 0 : i / steps
      this.dab(m.origin.left + a.x + (b.x - a.x) * t, m.origin.top + a.y + (b.y - a.y) * t, m.erase)
    }
    const attr = this.ctx.paintAttr()
    if (attr) attr.needsUpdate = true
    this.ctx.invalidate()
  }

  private endMarquee(): void {
    this.marquee = null
    this.marqueeSvg.style.display = 'none'
  }

  /** Take every triangle the outline encloses that can be seen — see
   *  seenInOutline. With "through" on the gesture takes everything it
   *  encloses: the switch is there for a whole rib or a run of spray in one
   *  sweep, and for a scan whose normals came out inverted. */
  private markMarquee(outline: { x: number; y: number }[], erase: boolean): void {
    const mesh = this.ctx.mesh()
    const marker = this.paint
    if (!mesh || !marker || !this.ctx.paintAttr() || outline.length < 3) return
    const regions = this.ctx.regions
    const before = regions.paintVersion
    this.ctx.partGroup.updateWorldMatrix(true, false)
    seenInOutline(mesh, this.ctx.camera(), this.ctx.container, outline, marker.backfaces === true, (a, b, c) => {
      regions.markVertex(a, erase)
      regions.markVertex(b, erase)
      regions.markVertex(c, erase)
    })
    if (regions.paintVersion !== before) {
      this.ctx.paintAttr()!.needsUpdate = true
      this.ctx.invalidate()
    }
  }

  /** Whether the brush takes marking away rather than laying it down: the
   *  right button does, the switch says what the left one does, and Alt
   *  turns whichever of those applies around. */
  private eraseFor(rightButton: boolean, alt: boolean): boolean {
    if (!this.paint) return false
    return rightButton ? !alt : this.paint.erase !== alt
  }

  private onPaintMove = (e: PointerEvent): void => {
    if (!this.paint || this.gestureOf(this.paint) === null) return
    if (this.marquee) {
      this.extendMarquee(e.clientX, e.clientY)
      return
    }
    const from = this.rightClick
    // Once it has been a drag it stays one, wherever it ends.
    if (from && Math.abs(e.clientX - from.x) + Math.abs(e.clientY - from.y) > RIGHT_CLICK_SLOP) this.rightClick = null
    const erasing = this.eraseFor(this.painting && this.rightStroke, e.altKey)
    if (erasing !== this.paintErasing) {
      this.paintErasing = erasing
      this.updateRingColor()
    }
    if (!this.painting) return
    // Buffered, not painted here: pointermove can outrun the display several
    // times over, and each dab is a raycast plus a BVH sweep. The rAF loop
    // drains the buffer once per frame — the same coalescing the hover path
    // gets.
    this.flushPendingDab()
    this.strokeQueue.push({ x: e.clientX, y: e.clientY, erase: erasing })
    this.ctx.wake()
  }

  /** Whether a stroke has positions buffered for the next frame to land. */
  strokePending(): boolean {
    return this.strokeQueue.length > 0
  }

  /** Land the dabs for every position a stroke buffered since the last frame.
   *  Positions that have not covered a dab's worth of ground are folded into
   *  the segment their successor draws — the stroke stays continuous, the work
   *  stays proportional to distance covered rather than to the mouse's report
   *  rate. The last position is always dabbed: it is where the cursor is, and
   *  where the stroke must end. */
  drainStroke(): void {
    const queue = this.strokeQueue
    if (queue.length === 0) return
    this.strokeQueue = []
    for (let i = 0; i < queue.length; i++) {
      const p = queue[i]
      const last = this.paintLast
      if (i < queue.length - 1 && last && Math.hypot(p.x - last.x, p.y - last.y) < 4) continue
      this.stroke(p.x, p.y, p.erase)
    }
  }

  private onPaintUp = (e: PointerEvent): void => {
    const click = this.rightClick
    this.rightClick = null
    if (click && e.type !== 'pointercancel' && e.button === 2 && !this.painting && this.pointerGesture()) {
      this.painting = true
      this.paintLast = null
      this.stroke(click.x, click.y, true)
      this.endStroke()
      return
    }
    if (!this.painting || (e.button !== 0 && e.button !== 2)) return
    this.endStroke()
  }

  /**
   * Abandon the live gesture: a second finger has landed, so the hand is
   * navigating and never meant to mark at all.
   *
   * Dropped rather than finished — the opening dab is still being held, the
   * marquee is thrown away instead of committed, and anything the finger did
   * manage to lay down in the moment before its partner arrived stays, because
   * marking has no undo finer than the rub-out brush.
   */
  endGesture(): void {
    this.pendingDab = null
    if (!this.painting) return
    this.strokeQueue.length = 0
    this.painting = false
    this.paintLast = null
    this.endMarquee()
    this.ctx.onPaintChange(this.ctx.regions.paintCount)
  }

  private endStroke(): void {
    // A tap that never moved still marks: its dab has been waiting for exactly
    // this. A short fast stroke can likewise end with its tail still buffered
    // for the next frame — land both now, or the mark stops short of where the
    // gesture got to.
    this.flushPendingDab()
    this.drainStroke()
    this.painting = false
    this.paintLast = null
    const m = this.marquee
    if (m?.gesture === 'line') {
      this.endMarquee()
      this.markLine(m)
    } else if (m) {
      // A window needs its second corner and a lasso needs enough of a loop to
      // enclose anything; either way an accidental click marks nothing rather
      // than sweeping the whole part.
      const outline =
        m.gesture === 'window'
          ? m.points.length > 1
            ? rectanglePoints(m.points[0], m.points[1])
            : []
          : m.points
      this.endMarquee()
      if (outline.length >= 3) this.markMarquee(outline, m.erase)
    }
    // One report per gesture: the fit behind it is worth running when the user
    // lifts the button, not sixty times a second while they draw.
    this.ctx.onPaintChange(this.ctx.regions.paintCount)
  }

  /**
   * Lay the brush footprint on the surface under the cursor — or, with the
   * smart gesture, light the patch there.
   *
   * The ring is flat and the scan is not, so it is a reading of where a stroke
   * would land rather than a tracing of it — the same bargain every CAD brush
   * cursor makes, and at a brush width that is small against the feature being
   * marked the difference does not show.
   */
  updateBrushRing(at: { x: number; y: number } | null): void {
    // Runs at most once per frame, and only because the cursor (or the brush's
    // settings) moved — either way the ring is worth redrawing, even when the
    // change is just the ring going away.
    this.ctx.invalidate()
    const mesh = this.ctx.mesh()
    if (this.paint && this.gestureOf(this.paint) === 'smart') this.lightPatch(at)
    if (!this.paint || this.gestureOf(this.paint) !== 'brush' || !at || !mesh?.visible) {
      this.brushRing.visible = false
      return
    }
    this.ctx.setPickRay(at.x, at.y)
    const hit = this.ctx.raycaster.intersectObject(mesh, false)[0]
    if (!hit || hit.faceIndex === undefined || hit.faceIndex === null) {
      this.brushRing.visible = false
      return
    }
    const geometry = mesh.geometry as THREE.BufferGeometry
    const index = geometry.getIndex()
    if (!index) {
      this.brushRing.visible = false
      return
    }
    const pos = (geometry.getAttribute('position') as THREE.BufferAttribute).array as Float32Array
    const f = hit.faceIndex * 3
    const normal = this.faceNormal(pos, index.getX(f), index.getX(f + 1), index.getX(f + 2))
    if (!normal) {
      this.brushRing.visible = false
      return
    }
    this.ctx.partGroup.updateWorldMatrix(true, false)
    const centre = this.ctx.partGroup.worldToLocal(this.scratchD.copy(hit.point))
    this.brushRing.position.copy(centre)
    this.brushRing.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal)
    this.brushRing.scale.setScalar(Math.max(this.paint.diameter / 2, 1e-6))
    this.brushRing.visible = true
  }

  /** Dress the footprint and the marquee in the scheme's accents. The window
   *  and lasso outlines are CSS, so the theme lands on them as custom
   *  properties — the stylesheet's own values are the default scheme's. */
  setTheme(theme: ViewTheme): void {
    this.accents = theme.accents
    const s = this.marqueeSvg.style
    s.setProperty('--marquee-stroke', theme.accents.marqueeStroke)
    s.setProperty('--marquee-fill', theme.accents.marqueeFill)
    s.setProperty('--marquee-erase-stroke', theme.accents.marqueeEraseStroke)
    s.setProperty('--marquee-erase-fill', theme.accents.marqueeEraseFill)
    this.updateRingColor()
  }

  /** Erasing shows in the ring's own colour, so the mode is visible where the
   *  user is looking rather than only in the panel. */
  private updateRingColor(): void {
    if (!this.paint) return
    const color = this.paintErasing ? this.accents.brushErase : this.accents.brushRing ?? this.paint.color
    this.brushRingMaterial.color.set(color)
    this.patchPreview?.setColor(color)
    this.ctx.invalidate()
  }

  /** Abandon whatever gesture is in flight — the mesh it was marking is gone.
   *  The mask itself is the compositor's to drop. */
  meshDisposed(): void {
    this.painting = false
    this.paintLast = null
    this.strokeQueue.length = 0
    this.heldDabs.length = 0
    this.unlight()
    this.endMarquee()
  }

  dispose(): void {
    document.removeEventListener('pointermove', this.onPaintMove)
    document.removeEventListener('pointerup', this.onPaintUp)
    document.removeEventListener('pointercancel', this.onPaintUp)
    clearTimeout(this.patchTimer)
    this.patchPreview?.dispose()
    this.brushRing.geometry.dispose()
    this.brushRingMaterial.dispose()
    this.marqueeSvg.remove()
  }
}
