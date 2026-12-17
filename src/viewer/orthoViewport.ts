// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The chassis both orthographic viewports share: renderer and label renderer,
 * scene, camera and lights, the hand-driven navigation, render-on-demand, the
 * part-framing camera maths, and the click-versus-drag pointer test. The main
 * viewport (SceneManager) and the split picker's halves (PickScene) each
 * compose one of these and hang their own content off its scene.
 */
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js'
import { spreadLabels } from './labelSpread'
import { placeCallouts } from './pinCallout'
import type { LinkedView } from './cameraLink'
import { FrameLoop } from './frameLoop'
import { setWirePixelRatio } from './surfaceModes'
import type { ControlScheme } from './navSchemes'
import { OrthoNavigator, type ClipSphere } from './orthoNav'
import {
  aimSpaceMouse,
  listenForSpaceMouse,
  readSpaceMouse,
  releaseSpaceMouse,
  spaceMouseAttached,
  watchSpaceMouse,
} from './spaceMouse'
import type { ViewTheme } from './viewThemes'

/** Breathing room around a framed part. One value for every viewport: the
 *  split picker used to frame at 1.1 while the main view sat at 1.08, which
 *  was drift, not intent. */
const FRAME_MARGIN = 1.08

/** How a picture of the view (capture) is lit, beside the screen: the key
 *  a share weaker and lifted over the camera's shoulder, up and to the
 *  left, by these shares of the line of sight — about 25° — and the fill
 *  that much stronger. A key on the line of sight puts the whole of its
 *  light, and the whole of a glossy finish's highlight, on every face
 *  square to the camera at once: on the screen a turn of the part sweeps
 *  it off, in a still picture of a standard view such a face is a white
 *  sheet. Lit from off the line it keeps its shading, and faces at other
 *  angles read apart. */
const PICTURE_KEY_SHARE = 0.8
const PICTURE_KEY_UP = 0.4
const PICTURE_KEY_LEFT = 0.25
const PICTURE_FILL_MORE = 0.3

/** How the view is drawn: in parallel — the default, and what measuring
 *  wants: no foreshortening, equal features the same size wherever they
 *  sit — or in perspective, the way the eye sees the part. */
export type Projection = 'orthographic' | 'perspective'

/** The perspective view's vertical angle: a long lens, so the part keeps
 *  its proportions and only gains depth. */
const PERSPECTIVE_FOV = 30

/** The named camera poses: the six axis-aligned views and the four
 *  three-quarter ones from above, keyed the way PrusaSlicer keys them (0 iso,
 *  1 top, 2 bottom, 3 front, 4 rear, 5 left, 6 right) with the other three
 *  corners on the keys left over (7 front-left, 8 rear-left, 9 rear-right —
 *  round the part from 0). Z up throughout, the pose a part standing on the
 *  floor plane looks upright in — the same convention the datum stage is read
 *  in. Top and bottom cannot hold Z up, so they take Y: the top view has +Y at
 *  the top of the screen, and the bottom view is that view with the part
 *  turned over about X, which puts −Y there instead. */
export type StandardView =
  | 'iso'
  | 'iso-front-left'
  | 'iso-rear-left'
  | 'iso-rear-right'
  | 'top'
  | 'bottom'
  | 'front'
  | 'rear'
  | 'left'
  | 'right'

export const STANDARD_VIEWS: Record<StandardView, { dir: THREE.Vector3; up: THREE.Vector3 }> = {
  /** Front-top-right: the pose the datum stage is framed in. The other
   *  corners are this one mirrored, the part seen from as high up. */
  iso: { dir: new THREE.Vector3(0.72, -0.95, 0.55), up: new THREE.Vector3(0, 0, 1) },
  'iso-front-left': { dir: new THREE.Vector3(-0.72, -0.95, 0.55), up: new THREE.Vector3(0, 0, 1) },
  'iso-rear-left': { dir: new THREE.Vector3(-0.72, 0.95, 0.55), up: new THREE.Vector3(0, 0, 1) },
  'iso-rear-right': { dir: new THREE.Vector3(0.72, 0.95, 0.55), up: new THREE.Vector3(0, 0, 1) },
  top: { dir: new THREE.Vector3(0, 0, 1), up: new THREE.Vector3(0, 1, 0) },
  bottom: { dir: new THREE.Vector3(0, 0, -1), up: new THREE.Vector3(0, -1, 0) },
  front: { dir: new THREE.Vector3(0, -1, 0), up: new THREE.Vector3(0, 0, 1) },
  rear: { dir: new THREE.Vector3(0, 1, 0), up: new THREE.Vector3(0, 0, 1) },
  left: { dir: new THREE.Vector3(-1, 0, 0), up: new THREE.Vector3(0, 0, 1) },
  right: { dir: new THREE.Vector3(1, 0, 0), up: new THREE.Vector3(0, 0, 1) },
}

/**
 * The half-extents on the screen plane a framing keeps in view: the box's
 * eight corners as seen from the camera (`toCamera` takes the world into
 * its frame; an orthographic view's x and y do not depend on depth, so
 * this frames the box exactly), with a margin. With `across`, a square
 * exactly that many millimetres on a side whatever the box, fitted in the
 * view: the view's shorter side is `across`, the longer follows its shape
 * — a cube seen in iso spans about 1.6 times its side, so a size asked
 * for is not a box's.
 */
export function frameExtent(box: THREE.Box3, toCamera: THREE.Matrix4, across?: number): { halfW: number; halfH: number } {
  if (across !== undefined && across > 0) return { halfW: across / 2, halfH: across / 2 }
  const corner = new THREE.Vector3()
  let halfW = 1e-3
  let halfH = 1e-3
  for (let i = 0; i < 8; i++) {
    corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(toCamera)
    halfW = Math.max(halfW, Math.abs(corner.x))
    halfH = Math.max(halfH, Math.abs(corner.y))
  }
  return { halfW: halfW * FRAME_MARGIN, halfH: halfH * FRAME_MARGIN }
}

/** The frustum's half-height that keeps a framing's extent in a view of
 *  this shape (width over height): the extent's height, or its width
 *  where the view is too narrow for it. */
export const viewHalfHeight = (extent: { halfW: number; halfH: number }, aspect: number): number => Math.max(extent.halfH, extent.halfW / aspect)

/** What a view of this shape spans with that extent at that zoom: width
 *  and height, millimetres. */
export const viewAcross = (extent: { halfW: number; halfH: number }, aspect: number, zoom = 1): [number, number] => {
  const h = viewHalfHeight(extent, aspect) / (zoom > 0 ? zoom : 1)
  return [2 * h * aspect, 2 * h]
}

export interface OrthoViewportOptions {
  /** Stage and lights — see viewThemes. One scheme across every viewport: two
   *  halves of a split view lit differently would read as two instruments. */
  theme: ViewTheme
  /** Meshes an orbit is allowed to pivot on, re-asked at every drag. */
  navTargets: () => THREE.Object3D[]
  /** A left press-and-release that stayed within the drag threshold — a click,
   *  not a rotation. The event rides along for owners that care about
   *  modifier keys; most ignore it. */
  onClick: (clientX: number, clientY: number, e?: PointerEvent) => void
  /** First look at every pointerdown, before the click machinery records it.
   *  Return true to take the event (a brush stroke, a grip grab). */
  onPointerDown?: (e: PointerEvent) => boolean
  /** A second finger has landed: whatever one-finger gesture was live is over,
   *  because the hand has moved on to navigating. */
  onMultiTouch?: () => void
  /** Runs on every frame the loop runs, rendered or not — this is where the
   *  owner drains its per-frame queues and decides whether to invalidate.
   *  Not every animation tick: the loop sleeps while nothing changes (see
   *  FrameLoop), so state polled here must, when it changes, wake the loop
   *  — invalidate, or the owner's requestHover — or it is not looked at
   *  until something else does. */
  onTick?: () => void
  /** Runs after the scene render, before the labels — a corner gizmo drawn
   *  into the same canvas goes here. */
  onAfterRender?: (width: number, height: number) => void
  /** Whether the owner has something under way that wants frames although
   *  nothing is marked for drawing yet — a stroke still queued, a motion
   *  playing. Asked before the loop goes to sleep; see FrameLoop. */
  keepAwake?: () => boolean
  /** A see-through canvas with no stage of its own: what a viewport laid
   *  over another one is — the sketch sheet over the 3D view. */
  transparent?: boolean
  /** Pixels at the top and bottom of the canvas that something is laid
   *  over — the hint above the part, the bar of view keys below it. A part
   *  framed to the whole canvas would run under them; framing keeps clear
   *  of the deeper of the two, top and bottom alike, so the part stays in
   *  the middle. */
  chrome?: { top: number; bottom: number }
}

/**
 * `into` set to show what `ortho` shows, in perspective: looking the same way,
 * from far enough back along that line that at `target`'s depth the frame
 * spans what the parallel one spans, with the same clip range about the
 * target. A point at that depth lands on the same pixel in both.
 */
export function perspectiveFrom(ortho: THREE.OrthographicCamera, target: THREE.Vector3, into: THREE.PerspectiveCamera): THREE.PerspectiveCamera {
  const halfH = (ortho.top - ortho.bottom) / 2 / ortho.zoom
  const back = halfH / Math.tan(THREE.MathUtils.degToRad(into.fov / 2))
  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(ortho.quaternion)
  const targetDepth = new THREE.Vector3().subVectors(target, ortho.position).dot(forward)
  into.position.copy(target).addScaledVector(forward, -back)
  into.quaternion.copy(ortho.quaternion)
  into.up.copy(ortho.up)
  into.aspect = (ortho.right - ortho.left) / (ortho.top - ortho.bottom)
  into.near = Math.max(back * 1e-3, back + ortho.near - targetDepth)
  into.far = Math.max(into.near * 2, back + ortho.far - targetDepth)
  into.updateProjectionMatrix()
  into.updateMatrixWorld(true)
  return into
}

/** What a pixel spans at `at`, seen through `view`, given what it spans at
 *  `target`'s depth (`flat`): the same everywhere in parallel, growing with
 *  the depth in perspective. */
export function perPixelAt(view: THREE.Camera, target: THREE.Vector3, at: THREE.Vector3, flat: number): number {
  if (!(view as THREE.PerspectiveCamera).isPerspectiveCamera) return flat
  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(view.quaternion)
  const targetDepth = new THREE.Vector3().subVectors(target, view.position).dot(forward)
  const depth = new THREE.Vector3().subVectors(at, view.position).dot(forward)
  return targetDepth > 0 && depth > 0 ? (flat * depth) / targetDepth : flat
}

export class OrthoViewport {
  readonly renderer: THREE.WebGLRenderer
  readonly labelRenderer: CSS2DRenderer
  readonly scene = new THREE.Scene()
  /** The camera the view is held and navigated with. In perspective it is
   *  still the one turned, panned and zoomed; the view is drawn and picked
   *  through `perspective`, set from it each frame (see view). */
  readonly camera: THREE.OrthographicCamera
  private readonly perspective = new THREE.PerspectiveCamera(PERSPECTIVE_FOV, 1, 0.01, 4000)
  private projection: Projection = 'orthographic'
  /** Only the target and the per-frame lookAt: rotation, pan and zoom are all
   *  driven by hand from the active control scheme, because which button does
   *  what is not OrbitControls' to decide. */
  readonly controls: OrbitControls
  /** Orbit / pan / zoom, bound to whichever CAD tool's buttons the user picked. */
  readonly nav: OrthoNavigator
  /** The three lights, kept so the colour scheme can be swapped without
   *  rebuilding the scene: sky-and-bounce, flat fill, and the key that rides
   *  on the camera. */
  readonly keyLight: THREE.DirectionalLight
  private hemiLight: THREE.HemisphereLight
  private ambientLight: THREE.AmbientLight
  readonly raycaster = new THREE.Raycaster()
  /** Sphere enclosing everything drawn, handed to the navigator by reference so
   *  re-framing a new model just writes to it. */
  readonly clipSphere: ClipSphere = { center: new THREE.Vector3(), radius: 1, aboutOrigin: 0 }
  /** Skips rendering entirely while the viewport is hidden (behind the
   *  split-screen picker, or kept alive behind `hidden` after its split or 2D
   *  view was closed); everything loaded stays loaded. A paused viewport asks
   *  for no frames at all — its loop winds down and nothing wakes it — and
   *  lets go of the SpaceMouse; shown again, it wakes. */
  get paused(): boolean {
    return this.isPaused
  }
  set paused(paused: boolean) {
    if (paused === this.isPaused) return
    this.isPaused = paused
    if (paused) releaseSpaceMouse(this)
    else this.wake()
  }
  private isPaused = false
  /** The container's size in CSS pixels as of the last resize — what the
   *  frame, the frustum and worldPerPixel read rather than asking the layout
   *  engine, which after any DOM write is a forced layout pass on the spot.
   *  The ResizeObserver keeps it current. Never 1 × 1 past a real size: a
   *  viewport put away behind `hidden` keeps the size it was last shown at
   *  (see resize). */
  readonly size = { w: 1, h: 1 }
  /** Whether the container has a size on the page now, as of the last
   *  resize: false while it is put away behind `hidden`, where `size` still
   *  holds the size it was shown at. */
  get shown(): boolean {
    return this.isShown
  }
  private isShown = false
  /** Half-extents of the model on the screen plane at the framing camera
   *  orientation; the frustum is rebuilt from these on every resize so the
   *  user's zoom survives. */
  private fitExtent = { halfW: 1, halfH: 1 }
  private resizeObserver: ResizeObserver
  /** Whether the container has ever had a size — see resize. */
  private sized = false
  /** The frame loop, asleep whenever there is nothing to draw — see
   *  FrameLoop. What could change the picture wakes it: invalidate, a hand
   *  on the canvas or the keyboard, a resize, the tab shown again, a puck
   *  attached. */
  private loop: FrameLoop
  /** Told on every invalidate — a view linked to this one, which has to
   *  look whether this one moved (see CameraLink). */
  private invalidateWatchers = new Set<() => void>()
  /** What dispose takes down besides the canvas's own listeners. */
  private unlisten: (() => void)[] = []
  private pointerDown: { x: number; y: number } | null = null
  /** Fingers down on the canvas, and whether this touch has been more than one
   *  of them at any point. A tap picks, but the moment a second finger lands
   *  the whole touch belongs to the navigator: a pinch that happens to start
   *  and end within the drag threshold must not also fit a sphere. */
  private touchIds = new Set<number>()
  private multiTouch = false
  /** Render-on-demand: the scene is only drawn on frames something marked,
   *  and once nothing has been marked for a while the loop stops asking for
   *  frames at all. A missed mark shows as a stale image, so every path that
   *  could change what is on screen calls invalidate — an extra repaint
   *  costs nothing — and invalidate wakes the loop. */
  private needsRender = true
  /** A turn of the camera under way — see animateLook. `from` is how far
   *  along the eased way the pose q0, t0, zoom0 was taken: 0 for a turn
   *  started there, more for one whose goal moved under way (retarget). */
  private flight: {
    start: number
    ms: number
    from: number
    q0: THREE.Quaternion
    q1: THREE.Quaternion
    t0: THREE.Vector3
    t1: THREE.Vector3
    zoom0: number
    zoom1: number
    dist: number
  } | null = null

  invalidate = (): void => {
    this.needsRender = true
    this.wake()
    for (const fn of this.invalidateWatchers) fn()
  }

  /** Run frames again, if the loop had gone to sleep. A paused viewport
   *  stays asleep: it draws nothing, and showing it wakes it. */
  wake = (): void => {
    if (!this.isPaused) this.loop?.wake()
  }

  constructor(private container: HTMLDivElement, private opts: OrthoViewportOptions) {
    // Built first: everything below may already invalidate.
    this.loop = new FrameLoop(() => this.frame())
    // A stencil buffer, for the cap that closes a part cut open at a plane
    // — three.js leaves it out unless asked.
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', alpha: Boolean(opts.transparent), stencil: true })
    if (opts.transparent) this.renderer.setClearColor(0x000000, 0)
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.container.appendChild(this.renderer.domElement)

    this.labelRenderer = new CSS2DRenderer()
    const labelDom = this.labelRenderer.domElement
    labelDom.style.position = 'absolute'
    labelDom.style.top = '0'
    labelDom.style.left = '0'
    labelDom.style.pointerEvents = 'none'
    this.container.appendChild(labelDom)

    // Parallel projection: metrology views should not foreshorten, and equal
    // features must read the same size wherever they sit in the frame.
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 4000)
    this.camera.position.set(0, 0, 100)

    this.hemiLight = new THREE.HemisphereLight(0xffffff, 0xffffff, 1)
    this.ambientLight = new THREE.AmbientLight(0xffffff, 1)
    this.keyLight = new THREE.DirectionalLight(0xffffff, 1)
    this.scene.add(this.hemiLight)
    this.scene.add(this.ambientLight)
    this.scene.add(this.keyLight)
    this.scene.add(this.keyLight.target)
    this.setTheme(opts.theme)

    // A hand on the canvas wakes the loop before anything else hears of it —
    // capture, and ahead of the navigator's own listeners — so the hover
    // pass, the stroke queue and the drag it starts all find frames running.
    // A pointer leaving wakes it too: the hover it lit has to go out.
    const canvas = this.renderer.domElement
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointerleave', 'pointercancel', 'wheel', 'touchstart', 'touchmove'])
      canvas.addEventListener(type, this.wake, { capture: true, passive: true })
    // Keys move the view and step what is lit under the cursor, whichever
    // element has the focus; a modifier held changes what a click would do.
    window.addEventListener('keydown', this.wake)
    window.addEventListener('keyup', this.wake)
    // Shown again, the tab draws whatever was marked while it was not.
    const visible = (): void => {
      if (document.visibilityState === 'visible') this.wake()
    }
    document.addEventListener('visibilitychange', visible)
    this.unlisten.push(
      () => window.removeEventListener('keydown', this.wake),
      () => window.removeEventListener('keyup', this.wake),
      () => document.removeEventListener('visibilitychange', visible),
      // A puck has no events to wake on: attached, it is read every frame,
      // so the loop stays awake while one is there.
      watchSpaceMouse(this.wake),
    )

    // OrbitControls owns the target and the per-frame lookAt, nothing else:
    // its own rotate/pan/zoom are off because the control scheme decides which
    // buttons do what, and because orbiting has to happen about the point
    // under the cursor rather than about a fixed target. No polar clamping
    // either — the free orbit rotates about the camera's own axes and carries
    // `up` with it, so it never lands on a pole.
    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enableRotate = false
    this.controls.enableZoom = false
    this.controls.enablePan = false

    this.nav = new OrthoNavigator(
      this.camera,
      this.controls,
      this.renderer.domElement,
      opts.navTargets,
      this.clipSphere,
      () => this.size.h,
    )
    this.scene.add(this.nav.pivotMarker)
    this.nav.pickCamera = () => (this.projection === 'perspective' ? this.view : null)
    // The navigator says when a gesture changed the view; the controls'
    // 'change' event is the safety net behind it, fired by update() whenever
    // the camera turns out to have moved since the last frame.
    this.nav.onChange = this.invalidate
    this.controls.addEventListener('change', this.invalidate)

    // A SpaceMouse drives one viewport at a time: the one the mouse is over,
    // and until it has been over one, the one that opened last — see
    // spaceMouse.ts.
    listenForSpaceMouse()
    aimSpaceMouse(this)
    this.renderer.domElement.addEventListener('pointermove', () => aimSpaceMouse(this))

    const rc = this.raycaster as THREE.Raycaster & { firstHitOnly?: boolean }
    rc.firstHitOnly = true

    this.renderer.domElement.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') {
        this.touchIds.add(e.pointerId)
        if (this.touchIds.size > 1 && !this.multiTouch) {
          this.multiTouch = true
          this.pointerDown = null
          this.opts.onMultiTouch?.()
        }
      }
      // A hand on the canvas takes the camera back from a turn under way.
      this.flight = null
      // Two fingers are the navigator's, whole: no pick, no stroke, no grip
      // comes out of the second one landing or of anything after it.
      if (this.multiTouch) return
      if (this.opts.onPointerDown?.(e)) return
      if (e.button !== 0) return
      this.pointerDown = { x: e.clientX, y: e.clientY }
    })
    this.renderer.domElement.addEventListener('pointerup', (e) => {
      const down = this.pointerDown
      const wasMulti = this.multiTouch
      this.pointerDown = null
      this.endTouch(e)
      if (!down || e.button !== 0 || wasMulti) return
      // A drag is a rotation, not a pick.
      if (Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y) > 6) return
      this.opts.onClick(e.clientX, e.clientY, e)
    })
    // A cancelled pointer never reports up; without this the canvas would stay
    // convinced a finger was still down on it.
    this.renderer.domElement.addEventListener('pointercancel', (e) => {
      this.pointerDown = null
      this.endTouch(e)
    })

    this.resizeObserver = new ResizeObserver(() => {
      this.resize()
      this.wake()
    })
    this.resizeObserver.observe(this.container)
    this.resize()

    this.renderer.domElement.addEventListener('wheel', () => {
      this.flight = null
    })

    // Scheduled, not run inline: the owner composing this viewport is still
    // mid-constructor here, and its tick hooks reach for modules it has not
    // built yet. The first frame is one rAF away either way.
    this.wake()
  }

  /** One frame drawn now, out of the browser's turn — while the tab is
   *  hidden and it draws none, a wait for the stage to follow the stores
   *  draws its own (see commands' nextFrame). */
  pump(): void {
    this.frame()
  }

  /** One frame; whether it had anything to do — drew, or has something
   *  under way that wants the next frame — which is what keeps the loop
   *  from going to sleep. */
  private frame(): boolean {
    if (spaceMouseAttached()) this.stepSpaceMouse()
    if (this.isPaused) return false
    // These run every tick, rendered or not: a turn under way moves the
    // camera a step, the clip planes track the camera (and let the
    // navigator drop its cached canvas rect), update() is what notices
    // camera motion and fires 'change', and the owner's tick is what
    // decides whether this frame has anything new to show at all.
    this.stepFlight()
    this.nav.updateClipPlanes()
    this.controls.update()
    this.opts.onTick?.()
    if (!this.needsRender) return this.flight !== null || spaceMouseAttached() || this.opts.keepAwake?.() === true
    this.needsRender = false
    const { w, h } = this.size
    this.keyLight.position.copy(this.camera.position)
    this.keyLight.target.position.copy(this.controls.target)
    this.renderer.setViewport(0, 0, w, h)
    const view = this.view
    setWirePixelRatio(this.renderer.getPixelRatio())
    this.renderer.render(this.scene, view)
    this.opts.onAfterRender?.(w, h)
    this.labelRenderer.render(this.scene, view)
    spreadLabels(this.labelRenderer.domElement)
    placeCallouts(this.labelRenderer.domElement, w, h)
    return true
  }

  /** One frame of the SpaceMouse. A viewport that is paused or hidden — the 3D
   *  view behind the 2D workspace — lets go of it, so it passes to one in
   *  view. The puck takes the camera back from a turn under way, as a hand on
   *  the canvas does. */
  private stepSpaceMouse(): void {
    const m = readSpaceMouse(this, !this.isPaused && this.shown)
    if (m) this.flight = null
    this.nav.stepSpaceMouse(m)
  }

  /** A finger leaving the glass. The multi-touch latch only lifts once the last
   *  one has gone, so releasing a pinch one finger at a time cannot let the
   *  straggler's release through as a tap. */
  private endTouch(e: PointerEvent): void {
    if (e.pointerType !== 'touch') return
    this.touchIds.delete(e.pointerId)
    if (this.touchIds.size === 0) this.multiTouch = false
  }

  /** Swap the pointer-button control scheme (dropdown in the settings dialog). */
  setNavScheme(scheme: ControlScheme): void {
    this.nav.setScheme(scheme)
    this.invalidate()
  }

  /** Swap the colour scheme: the stage behind the parts and the lights on them.
   *  What the parts are made of is their owner's — see applyFinish. */
  setTheme(theme: ViewTheme): void {
    this.scene.background = this.opts.transparent ? null : new THREE.Color(theme.stage)
    const { sky, ground, hemisphere, ambient, key } = theme.lights
    this.hemiLight.color.setHex(sky)
    this.hemiLight.groundColor.setHex(ground)
    this.hemiLight.intensity = hemisphere
    this.ambientLight.intensity = ambient
    this.keyLight.intensity = key
    this.invalidate()
  }

  /** Whether a drag is moving the view right now — see
   *  OrthoNavigator.navigating. */
  navigating(): boolean {
    return this.nav.navigating()
  }

  /** The canvas's box on the page, read of the layout once a frame or a
   *  task at most — what a hit test that runs on every hover pass measures
   *  client points against. */
  canvasRect(): DOMRect {
    return this.nav.canvasRect()
  }

  /** How the view is drawn — see Projection. */
  getProjection(): Projection {
    return this.projection
  }

  setProjection(projection: Projection): void {
    if (projection === this.projection) return
    this.projection = projection
    this.invalidate()
  }

  /**
   * The camera the view is drawn and picked through: the orthographic one,
   * or in perspective one set from it — looking the same way, from far
   * enough back along that line that at the orbit target's depth a pixel
   * spans what it spans in parallel. So switching keeps the part the size
   * it was, and everything sized by worldPerPixel holds at that depth.
   */
  get view(): THREE.OrthographicCamera | THREE.PerspectiveCamera {
    if (this.projection === 'orthographic') return this.camera
    return perspectiveFrom(this.camera, this.controls.target, this.perspective)
  }

  /** Aim the shared raycaster through the cursor. */
  setPickRay(clientX: number, clientY: number): void {
    this.nav.setPickRay(this.raycaster, clientX, clientY)
  }

  /** How many millimetres one pixel of the canvas spans at the current zoom.
   *  What anything that has to keep its size on *screen* rather than on the
   *  part — a picked-point marker — is scaled by. In parallel the figure is
   *  the same everywhere in the frame and at every depth; in perspective it
   *  holds at the depth of the orbit target. */
  worldPerPixel(): number {
    // The cached size: this runs every frame and on every grip and marker
    // re-scale, and a read of the layout here after any DOM write was a
    // whole forced layout pass, most of what a tap cost.
    return (this.camera.top - this.camera.bottom) / this.camera.zoom / this.size.h
  }

  /** What one pixel spans at a point in world space: worldPerPixel in
   *  parallel; in perspective, scaled by the point's depth over the orbit
   *  target's. */
  worldPerPixelAt(at: THREE.Vector3): number {
    return perPixelAt(this.view, this.controls.target, at, this.worldPerPixel())
  }

  /**
   * Point the camera at the bounding-box centre, then size the frustum to the
   * box's actual on-screen extents.
   *
   * With an axis given, the view direction is the three-quarter-ish one that
   * is still perpendicular to the part's long axis — an end-on view would hide
   * most of an elongated part. The split picker passes null and keeps the
   * plain three-quarter view: its parts sit in arbitrary poses and each half
   * is about to be turned by hand anyway. Either way a rolled camera makes
   * orbiting feel inverted, so screen-up stays world-up.
   *
   * A `view` overrides both choices at once: the datum stage frames its
   * coordinate corner from the front-top-right with Z up, the way the target
   * frame is meant to be read, and that intent beats the part's long axis.
   */
  frameCamera(
    box: THREE.Box3,
    axis: THREE.Vector3 | null,
    view?: { dir: THREE.Vector3; up: THREE.Vector3 },
    across?: number,
  ): void {
    const center = box.getCenter(new THREE.Vector3())
    const radius = Math.max(box.getSize(new THREE.Vector3()).length() / 2, 1e-3)

    const dir = view ? view.dir.clone().normalize() : new THREE.Vector3(0.62, 0.42, 1).normalize()
    if (axis && !view) {
      dir.addScaledVector(axis, -dir.dot(axis))
      if (dir.lengthSq() < 1e-6) dir.set(-axis.y, axis.x, 0)
      if (dir.lengthSq() < 1e-6) dir.set(1, 0, 0)
      dir.normalize()
    }

    // A framing is a pose of its own: a turn under way would write over it.
    this.flight = null
    if (view) this.camera.up.copy(view.up)
    else this.camera.up.set(0, 1, 0)
    this.controls.target.copy(center)
    const dist = radius * 4 + 1
    this.camera.position.copy(center).addScaledVector(dir, dist)
    this.camera.zoom = 1
    // The clip planes are re-derived per frame from here, because orbiting
    // about the cursor moves the camera off any distance fixed now.
    this.clipSphere.center.copy(center)
    this.clipSphere.radius = radius
    this.camera.lookAt(center)
    this.camera.updateMatrixWorld(true)

    const extent = frameExtent(box, new THREE.Matrix4().copy(this.camera.matrixWorld).invert(), across)
    // A size asked for in millimetres is that size; a fit keeps clear of
    // what is laid over the canvas.
    this.fitExtent = across !== undefined && across > 0 ? extent : { halfW: extent.halfW, halfH: extent.halfH * this.chromeScale() }
    this.applyFrustum()
    this.controls.update()
    this.invalidate()
  }

  /**
   * Fit the part back on screen without turning it — or, with `across`,
   * centre the box in a view whose shorter side is that many millimetres.
   *
   * The way out of a lost model: orbiting about the cursor and zooming into a
   * corner can leave the part off the frame entirely, and re-framing it from
   * the standard three-quarter view would answer that by throwing away the
   * viewpoint the user was working from. So the camera keeps the direction it
   * is looking from and its up vector, and only the centre and the zoom are
   * taken back — which is what every CAD tool's zoom-to-fit does.
   */
  fitCamera(box: THREE.Box3, across?: number): void {
    const dir = new THREE.Vector3().subVectors(this.camera.position, this.controls.target)
    // Nothing to preserve if the camera has somehow ended up on its own target;
    // the default three-quarter direction is as good an answer as any.
    if (dir.lengthSq() < 1e-12) dir.set(0.62, 0.42, 1)
    this.frameCamera(box, null, { dir, up: this.camera.up.clone() }, across)
  }

  /**
   * Turn the camera to one of the standard views, about whatever sits at the
   * centre of the screen.
   *
   * Only the orientation changes: the zoom stays, and so does what is under
   * the screen centre, so the part keeps its size and its place and merely
   * shows another face — the way the number keys work in PrusaSlicer. A part
   * that has been zoomed into is a part the user is looking at closely, and
   * re-framing on every turn would keep throwing that away; fit-to-view is
   * one key away when the whole part is wanted.
   *
   * The pivot is the surface under the screen centre when the part is there,
   * as the free orbit pivots on the surface under the cursor; a turn about a
   * point floating off the surface would swing the feature being looked at
   * across the screen. With empty stage at the centre the pivot is that
   * screen point at the depth of the model's centre — the same thing the
   * orbit target is, brought level with the part so the turn stays close.
   */
  viewFrom(view: StandardView): void {
    const { dir, up } = STANDARD_VIEWS[view]
    this.lookFrom(dir, up)
  }

  /**
   * Turn the camera to look from `dir` (the direction from the target to the
   * camera) with `up` up the screen, about whatever sits at the centre of
   * the screen — what the standard views do, for any pose: the 2D sheet is
   * mirrored by looking at it from behind this way, in place.
   */
  lookFrom(dir: THREE.Vector3, up: THREE.Vector3): void {
    this.flight = null
    this.controls.target.copy(this.nav.centrePivot())
    // Where along the new axis the camera sits makes no difference to a
    // parallel projection; the clip planes are re-derived from the model each
    // frame. The framing distance is as good a place as any.
    const dist = this.clipSphere.radius * 4 + 1
    this.camera.up.copy(up)
    this.camera.position.copy(this.controls.target).addScaledVector(dir.clone().normalize(), dist)
    this.camera.lookAt(this.controls.target)
    this.camera.updateMatrixWorld(true)
    this.controls.update()
    this.invalidate()
  }

  /** The pose a look is asked for: the direction from the target to the
   *  camera, what is up the screen, what the screen centre is on, and the
   *  zoom — or the zoom as it is. */
  private poseOf(dir: THREE.Vector3, up: THREE.Vector3, target: THREE.Vector3, zoom?: number) {
    const dist = this.clipSphere.radius * 4 + 1
    const eye = target.clone().addScaledVector(dir.clone().normalize(), dist)
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, target, up))
    return { q, target: target.clone(), zoom: zoom ?? this.camera.zoom, dist }
  }

  /**
   * Turn the camera over `ms` milliseconds to look from `dir` (target to
   * camera) with `up` up the screen, at `target`, at `zoom` — the way CAD
   * turns to a sketch plane: the part swings round under the eye rather
   * than jumping, so it is plain where the plane sits on it and which way
   * the sheet reads. A press or a wheel on the canvas cuts the turn short
   * where it is; `ms` of 0 lands at once. A turn already under way is
   * restarted from where it has got to.
   *
   * The camera turns about its target, and the target may lie anywhere
   * along the line of sight — orbits about the cursor leave it in front of
   * the part or far behind it. Turned about a point a long way off, the part
   * would swing out across the screen and back. So the turn sets out from
   * the target slid along the line of sight level with where it lands —
   * which changes nothing on screen, the projection being parallel — and
   * the part turns about a point at its own depth.
   */
  animateLook(dir: THREE.Vector3, up: THREE.Vector3, target: THREE.Vector3, ms = 500, zoom?: number): void {
    const goal = this.poseOf(dir, up, target, zoom)
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion)
    const t0 = this.controls.target.clone()
    t0.addScaledVector(forward, forward.dot(new THREE.Vector3().subVectors(goal.target, t0)))
    this.flight = {
      start: performance.now(),
      ms,
      from: 0,
      q0: this.camera.quaternion.clone(),
      q1: goal.q,
      t0,
      t1: goal.target,
      zoom0: this.camera.zoom,
      zoom1: goal.zoom,
      dist: goal.dist,
    }
    // The turn plays over frames the loop may have stopped asking for.
    this.wake()
    this.stepFlight()
  }

  /**
   * Frame a box over `ms` milliseconds as the camera looks now — or turned
   * to `view` — by the zoom alone, the frustum kept as it is: flown to where
   * it fits the screen with the margin frameCamera leaves. What takes in a
   * part that has grown past the screen, or a sheet whose content moved,
   * without the jump of a fresh framing.
   */
  flyToFit(box: THREE.Box3, ms = 450, view?: { dir: THREE.Vector3; up: THREE.Vector3 }): void {
    if (box.isEmpty()) return
    const center = box.getCenter(new THREE.Vector3())
    // The clip planes take in the box as well as what they did, so nothing
    // is cut away on the way.
    const clip = new THREE.Sphere(this.clipSphere.center.clone(), this.clipSphere.radius).union(box.getBoundingSphere(new THREE.Sphere()))
    this.clipSphere.center.copy(clip.center)
    this.clipSphere.radius = clip.radius
    const dir = view ? view.dir.clone() : new THREE.Vector3().subVectors(this.camera.position, this.controls.target)
    if (dir.lengthSq() < 1e-12) dir.set(0.62, 0.42, 1)
    const up = view ? view.up.clone() : this.camera.up.clone()
    const q = this.poseOf(dir, up, center).q
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(q)
    const screenUp = new THREE.Vector3(0, 1, 0).applyQuaternion(q)
    const corner = new THREE.Vector3()
    let halfW = 1e-3
    let halfH = 1e-3
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(center)
      halfW = Math.max(halfW, Math.abs(corner.dot(right)))
      halfH = Math.max(halfH, Math.abs(corner.dot(screenUp)))
    }
    const zoom = Math.min((this.camera.right - this.camera.left) / 2 / (halfW * FRAME_MARGIN), (this.camera.top - this.camera.bottom) / 2 / (halfH * FRAME_MARGIN * this.chromeScale()))
    this.animateLook(dir, up, center, ms, zoom)
  }

  /** Whether the whole of a box is on screen as the camera stands — or as
   *  it will once a turn under way lands. */
  boxOnScreen(box: THREE.Box3): boolean {
    if (box.isEmpty()) return true
    const f = this.flight
    const q = f ? f.q1 : this.camera.quaternion
    const target = f ? f.t1 : this.controls.target
    const zoom = f ? f.zoom1 : this.camera.zoom
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(q)
    const screenUp = new THREE.Vector3(0, 1, 0).applyQuaternion(q)
    const halfW = (this.camera.right - this.camera.left) / 2 / zoom
    const halfH = (this.camera.top - this.camera.bottom) / 2 / zoom
    const corner = new THREE.Vector3()
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(target)
      if (Math.abs(corner.dot(right)) > halfW || Math.abs(corner.dot(screenUp)) > halfH) return false
    }
    return true
  }

  /**
   * Look from `dir` with `up`, at `target`, at `zoom`, now — or, while a
   * turn is under way, make that where the turn lands, without restarting
   * it: what a view that follows another one calls on every change of it.
   * The turn bends towards the new goal from where it has got to, on the
   * same clock, rather than jumping by the share of the way already gone.
   */
  retarget(dir: THREE.Vector3, up: THREE.Vector3, target: THREE.Vector3, zoom?: number): void {
    const goal = this.poseOf(dir, up, target, zoom)
    const f = this.flight
    if (f) {
      f.from = this.flightShare(f)
      f.q0 = this.camera.quaternion.clone()
      f.t0 = this.controls.target.clone()
      f.zoom0 = this.camera.zoom
      f.q1 = goal.q
      f.t1 = goal.target
      f.zoom1 = goal.zoom
      f.dist = goal.dist
      return
    }
    this.applyPose(goal.q, goal.target, goal.zoom, goal.dist)
  }

  /** Whether a turn is under way. */
  turning(): boolean {
    return this.flight !== null
  }

  /** The pose the camera holds — or lands in, while a turn is under way —
   *  as animateLook takes one: the direction from the target to the camera,
   *  what is up the screen, the target, the zoom. */
  pose(): { dir: THREE.Vector3; up: THREE.Vector3; target: THREE.Vector3; zoom: number } {
    const f = this.flight
    const q = f ? f.q1 : this.camera.quaternion
    return {
      dir: new THREE.Vector3(0, 0, 1).applyQuaternion(q),
      up: new THREE.Vector3(0, 1, 0).applyQuaternion(q),
      target: (f ? f.t1 : this.controls.target).clone(),
      zoom: f ? f.zoom1 : this.camera.zoom,
    }
  }

  /** How far along its eased way a turn is now, 0 to 1. */
  private flightShare(f: { start: number; ms: number }): number {
    const k = f.ms > 0 ? Math.min(1, (performance.now() - f.start) / f.ms) : 1
    // Eased both ends: a turn that starts and stops dead reads as a jump
    // with frames in it.
    return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2
  }

  private applyPose(q: THREE.Quaternion, target: THREE.Vector3, zoom: number, dist: number): void {
    // The controls re-aim the camera at its target from `up` every frame,
    // so the pose is written as a position and an up that re-aim to it.
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(q)
    this.camera.up.copy(new THREE.Vector3(0, 1, 0).applyQuaternion(q))
    this.controls.target.copy(target)
    this.camera.position.copy(target).addScaledVector(forward, -dist)
    this.camera.lookAt(target)
    if (this.camera.zoom !== zoom) {
      this.camera.zoom = zoom
      this.camera.updateProjectionMatrix()
    }
    this.camera.updateMatrixWorld(true)
    this.invalidate()
  }

  private stepFlight(): void {
    const f = this.flight
    if (!f) return
    const eased = this.flightShare(f)
    // The rest of the way from the pose the turn last set out from.
    const s = f.from < 1 ? Math.max(0, (eased - f.from) / (1 - f.from)) : 1
    const q = f.q0.clone().slerp(f.q1, s)
    const target = f.t0.clone().lerp(f.t1, s)
    // The zoom eases on a log scale: a zoom is a ratio, and halving reads
    // as far as doubling.
    const zoom = Math.exp(Math.log(f.zoom0) * (1 - s) + Math.log(f.zoom1) * s)
    if (eased >= 1) this.flight = null
    this.applyPose(q, target, zoom, f.dist)
  }

  /**
   * Roll the view about its own axis to a new screen-up: the same direction
   * looked from, the same zoom, the same spot under the screen centre — only
   * which way is up changes. The 2D sheet rolls this way when an alignment
   * lands, so the part turns square under the eye instead of jumping back
   * to a full-sheet framing the way a quarter turn does.
   */
  rollTo(up: THREE.Vector3): void {
    this.flight = null
    this.camera.up.copy(up)
    this.camera.lookAt(this.controls.target)
    this.camera.updateMatrixWorld(true)
    this.controls.update()
    this.invalidate()
  }

  /** Adopt another viewport's framing extents. What makes two halves of a split
   *  view read at one scale: same extents and same pixel size means the same
   *  millimetres per pixel, so a feature is the same size in both. */
  setExtents(halfW: number, halfH: number): void {
    this.fitExtent = { halfW, halfH }
    this.applyFrustum()
    this.invalidate()
  }

  /** This viewport as one half of a linked pair — see cameraLink.ts. */
  viewLink(): LinkedView {
    return {
      camera: this.camera,
      target: this.controls.target,
      extents: () => this.fitExtent,
      setExtents: (halfW, halfH) => this.setExtents(halfW, halfH),
      invalidate: this.invalidate,
      wake: this.wake,
      watch: (fn) => {
        this.invalidateWatchers.add(fn)
        return () => this.invalidateWatchers.delete(fn)
      },
    }
  }

  /** How much taller a framing has to be than the part for the part to
   *  clear what is laid over the canvas top and bottom (options.chrome):
   *  1 where nothing is. Never more than double, however short the canvas. */
  private chromeScale(): number {
    const chrome = this.opts.chrome
    const h = this.container.clientHeight
    if (!chrome || h <= 0) return 1
    const clear = h - 2 * Math.max(chrome.top, chrome.bottom, 0)
    return h / Math.max(clear, h / 2)
  }

  /** Rebuild the orthographic frustum for the current viewport aspect,
   *  leaving camera.zoom (the user's zoom) alone. */
  private applyFrustum(): void {
    const aspect = this.size.w / this.size.h
    const h = viewHalfHeight(this.fitExtent, aspect)
    this.camera.top = h
    this.camera.bottom = -h
    this.camera.right = h * aspect
    this.camera.left = -h * aspect
    this.camera.updateProjectionMatrix()
  }

  /**
   * The view as it stands, drawn once at `width` × `height` pixels into a
   * PNG — a picture of the part for someone who cannot see the screen. The
   * camera keeps where it looks and its zoom; a turn under way is landed
   * first. It is lit a little otherwise than the screen: see
   * PICTURE_KEY_SHARE. The labels are HTML laid over the canvas and are not in it, nor
   * is a viewport laid over this one. The canvas is back at its own size
   * before the picture is encoded: the bitmap is copied as toBlob is called.
   */
  capture(width: number, height: number): Promise<Blob> {
    const canvas = this.renderer.domElement
    const ratio = this.renderer.getPixelRatio()
    if (this.flight) {
      this.flight.start = -Infinity
      this.stepFlight()
    }
    this.controls.update()
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(width, height, false)
    const aspect = width / height
    const h = viewHalfHeight(this.fitExtent, aspect)
    this.camera.top = h
    this.camera.bottom = -h
    this.camera.right = h * aspect
    this.camera.left = -h * aspect
    this.camera.updateProjectionMatrix()
    this.camera.updateMatrixWorld(true)
    // Lit for a still picture — see PICTURE_KEY_SHARE — and back as the
    // scheme has it once drawn.
    const key = this.keyLight.intensity
    const fill = this.ambientLight.intensity
    const toCamera = new THREE.Vector3().subVectors(this.camera.position, this.controls.target)
    const reach = toCamera.length()
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0)
    const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1)
    this.keyLight.position.copy(this.controls.target).add(toCamera).addScaledVector(up, PICTURE_KEY_UP * reach).addScaledVector(right, -PICTURE_KEY_LEFT * reach)
    this.keyLight.target.position.copy(this.controls.target)
    this.keyLight.intensity = key * PICTURE_KEY_SHARE
    this.ambientLight.intensity = fill + PICTURE_FILL_MORE
    this.renderer.setViewport(0, 0, width, height)
    setWirePixelRatio(1)
    this.renderer.render(this.scene, this.view)
    this.opts.onAfterRender?.(width, height)
    const blob = new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The view could not be encoded as a PNG.'))), 'image/png'),
    )
    this.keyLight.intensity = key
    this.ambientLight.intensity = fill
    this.renderer.setPixelRatio(ratio)
    this.resize()
    return blob
  }

  resize(): void {
    const cw = this.container.clientWidth
    const ch = this.container.clientHeight
    this.isShown = cw > 0 && ch > 0
    // A viewport kept alive behind `hidden` reports 0 × 0, and resizing to that
    // would reallocate both buffers for a size nobody sees; it keeps the last
    // one, and the real size arrives with the first resize after it is shown.
    // So does the cached size: a 0 × 0 is never written over a real one.
    if (cw === 0 && ch === 0 && this.sized) return
    if (cw > 0 && ch > 0) this.sized = true
    const w = cw || 1
    const h = ch || 1
    this.size.w = w
    this.size.h = h
    this.renderer.setSize(w, h)
    this.labelRenderer.setSize(w, h)
    this.applyFrustum()
    this.invalidate()
  }

  dispose(): void {
    this.loop.stop()
    releaseSpaceMouse(this)
    this.resizeObserver.disconnect()
    for (const off of this.unlisten) off()
    this.invalidateWatchers.clear()
    // The navigator listens on the document so drags can leave the canvas;
    // nothing else takes those down with the container.
    this.nav.dispose()
    this.controls.dispose()
    this.renderer.dispose()
    // Dropping the renderer leaves its context to the garbage collector, and
    // the browser counts it against its cap on live contexts until then. The
    // split and 2D viewports now live as long as their geometry does, so one
    // replaced under a long session must give its context back at once.
    this.renderer.forceContextLoss()
    // Only what this viewport put there. Emptying the container instead would
    // also take out whatever React had rendered into it — the fit-to-view
    // button — and React, having not been told, would never put it back. Which
    // is exactly what happens on every mount under StrictMode, where the first
    // effect is torn down again immediately.
    this.renderer.domElement.remove()
    this.labelRenderer.domElement.remove()
  }
}
