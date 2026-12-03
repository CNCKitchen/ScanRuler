// SPDX-License-Identifier: AGPL-3.0-only
// Mouse navigation for an orthographic viewport: orbit about the point under
// the cursor, screen-space 1:1 pan, and cursor-centric zoom — with WHICH
// buttons do what coming from the active ControlScheme (navSchemes.ts).
//
// Touch drives the same three gestures through a separate reading of the
// pointer stream (see "touch gestures" below): a finger has no buttons, so no
// control scheme could describe it, and the tablet convention — one finger
// turns, two fingers pan and pinch — is the same in every CAD tool that has an
// iPad client. A SpaceMouse drives them too, from the frame loop rather than
// from events (see stepSpaceMouse).
//
// Ported from meshStep (github.com/CNCKitchen/meshStep) so that both tools
// navigate identically. Shared by the main viewport and the split-screen point
// picker, because a navigation habit that only holds in one of them is worse
// than no setting at all.

import * as THREE from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import {
  LMB,
  MMB,
  RMB,
  SCHEMES,
  type ControlScheme,
  type NavBinding,
  type NavAction,
} from './navSchemes'
import { spaceMouseBusy, type SpaceMouseMotion } from './spaceMouse'
import { sparingRays, treeAwaited } from './bvh'

// SpaceMouse speeds at full deflection, BumpMesh's.
const PUCK_TURN_RAD_PER_S = 2.4
/** View heights per second. */
const PUCK_PAN_PER_S = 1.2
/** e-folds of zoom per second. */
const PUCK_ZOOM_PER_S = 2.5
/** How long the puck must stop turning before its pivot is let go: a puck has
 *  no button to release, so this is the end of its gesture. */
const PUCK_SETTLE_MS = 250

/** Sphere enclosing everything drawn. Held by reference and re-read every
 *  frame, so the owner can re-frame its model without re-registering it. */
export interface ClipSphere {
  center: THREE.Vector3
  radius: number
  /** A radius about the origin the clip range takes in as well — the
   *  coordinate planes drawn at zero, which a part standing away from the
   *  origin does not enclose. 0 or absent for none. */
  aboutOrigin?: number
  /** What is drawn past the part, asked every frame — a part a plugin shows
   *  lengthened before the edit is made — taken in by the clip range as
   *  well. Null for nothing. */
  beyond?: () => THREE.Sphere | null
}

export class OrthoNavigator {
  /** Marks the live orbit centre. The owner adds it to its own scene. */
  readonly pivotMarker: THREE.Mesh

  /** Fires whenever a gesture here changes what is on screen — the camera
   *  moving, the pivot marker coming or going — so an owner that only renders
   *  on demand knows the frame is worth drawing. */
  onChange: (() => void) | null = null
  /** The camera the view is drawn through when it is not this one — a
   *  perspective view set from it (OrthoViewport.view) — for picks to aim
   *  through what is on the screen; null while the view is drawn in parallel. */
  pickCamera: (() => THREE.Camera | null) | null = null

  private scheme: ControlScheme = SCHEMES[0]
  /** The active scheme's bindings, with plain left-drag handed over to the
   *  brush while the user is painting a surface (see setPaintMode). */
  private bindings: NavBinding[] = SCHEMES[0].bindings
  private paintMode = false
  /** Paint mode taking the claimed buttons whole, Shift and all — see
   *  setPaintMode. */
  private paintWhole = false
  /** A flat document has no third dimension to turn into: every orbit binding
   *  pans instead, and a single finger drags the sheet. See setPlanar. */
  private planar = false
  private action: NavAction | null = null
  /** Last seen `buttons` bitmask, so a chord change can be spotted. */
  private mask = 0
  private last: { x: number; y: number } | null = null
  /** Drag-zoom keeps zooming toward where the gesture started. */
  private zoomAnchor: { x: number; y: number } | null = null
  /** CATIA tick-zoom: when the second button of the chord went down. */
  private chordDown: { t: number; x: number; y: number } | null = null
  private catiaZoomLatch = false
  private pivot: THREE.Vector3 | null = null
  /** Reused when a drag starts off the part, so orbiting past the silhouette
   *  keeps turning about the same place instead of jumping to the view centre. */
  private lastPivot: THREE.Vector3 | null = null
  private orbitStart: { x: number; y: number } | null = null
  private orbitLast: { x: number; y: number } | null = null
  private orbiting = false
  /** Whether a drag — a mouse chord or fingers on the glass — has moved the
   *  camera since it began: past the orbit's threshold, or a pan or a zoom
   *  that went somewhere. Not the wheel, which is no drag. */
  private moving = false
  private orbitRaycaster = new THREE.Raycaster()
  /** What a SpaceMouse turn pivots on, held from its first frame until the
   *  puck settles — see stepSpaceMouse. */
  private puckPivot: THREE.Vector3 | null = null
  private puckTurned = 0

  /** Fingers currently down on the canvas, in the order they landed — the
   *  first two are the ones a two-finger gesture is read from, so resting a
   *  third on the glass mid-pinch changes nothing. */
  private touches = new Map<number, { x: number; y: number }>()
  /** Midpoint and spacing of the live two-finger gesture: the next move reads
   *  the midpoint's travel as a pan and the change in spacing as a pinch. */
  private pinch: { x: number; y: number; dist: number } | null = null
  /** Whether the single finger down is turning the model. Separate from
   *  `action`, which only ever describes a mouse chord. */
  private touchOrbit = false
  /** Where the single planar-mode finger last was — it drags the sheet. */
  private touchPan: { x: number; y: number } | null = null

  // Scratch: this maths runs per pointer event.
  private right = new THREE.Vector3()
  private up = new THREE.Vector3()
  private tmp = new THREE.Vector3()
  private tmp2 = new THREE.Vector3()
  private q1 = new THREE.Quaternion()
  private q2 = new THREE.Quaternion()
  private q3 = new THREE.Quaternion()
  private pickNdc = new THREE.Vector2()
  /** Scratch for surfaceAt's test of a part still waiting for its tree. */
  private waitingBox = new THREE.Box3()
  private waitingHit = new THREE.Vector3()
  /** The canvas rect, asked of the layout engine at most once per frame or
   *  task: getBoundingClientRect can force a layout pass, and setPickRay runs
   *  for every dab of a brush stroke. Cleared in updateClipPlanes, which the
   *  owner already calls once per frame, and at the end of the task that
   *  read it — see canvasRect. */
  private rect: DOMRect | null = null

  constructor(
    private camera: THREE.OrthographicCamera,
    /** Owns the target and the per-frame lookAt only: its own rotate/pan/zoom
     *  must be off, because everything here drives the camera by hand. */
    private controls: OrbitControls,
    private canvas: HTMLCanvasElement,
    /** Meshes an orbit is allowed to pivot on, re-asked at every drag so
     *  hiding a model takes it out of reach. */
    private orbitTargets: () => THREE.Object3D[],
    private clipSphere: ClipSphere,
    /** The canvas's height in CSS pixels: the viewport's cached size, so a
     *  pan step reads no layout. */
    private canvasHeight: () => number = () => canvas.clientHeight,
  ) {
    this.pivotMarker = new THREE.Mesh(
      new THREE.SphereGeometry(1, 16, 10),
      // Drawn over the part, so the pivot stays visible even when it sits on a
      // surface facing away.
      new THREE.MeshBasicMaterial({ color: 0xff2222, depthTest: false }),
    )
    this.pivotMarker.renderOrder = 10
    this.pivotMarker.visible = false

    const rc = this.orbitRaycaster as THREE.Raycaster & { firstHitOnly?: boolean }
    rc.firstHitOnly = true

    canvas.addEventListener('pointerdown', this.onDown)
    // Middle-click autoscroll (Windows) would swallow every middle-drag scheme.
    canvas.addEventListener('mousedown', this.onMouseDown)
    // A right-drag is navigation in most schemes (pan in the default, orbit in
    // Onshape/Tinkercad/Rhino), and the viewport has no menu of its own.
    canvas.addEventListener('contextmenu', this.onContextMenu)
    canvas.addEventListener('wheel', this.onWheel, { passive: false })
    // Move and release on the document, so a drag that leaves the canvas — off
    // the edge of the viewport, over the panel — still tracks the pointer.
    document.addEventListener('pointermove', this.onMove)
    document.addEventListener('pointerup', this.onUp)
    // A pointer the system takes back never sends pointerup: an iPadOS edge
    // swipe or a palm landing on the glass would otherwise leave the gesture
    // latched and the model turning under a finger that has already gone.
    document.addEventListener('pointercancel', this.onUp)
  }

  /** Swap the pointer-button control scheme (dropdown in the settings dialog). */
  setScheme(scheme: ControlScheme): void {
    this.scheme = scheme
    this.rebuildBindings()
    this.cancelGesture()
  }

  /**
   * Hand both plain left-drag and plain right-drag to the caller (the surface
   * brush, which marks with one and rubs out with the other) for as long as it
   * is painting.
   *
   * Most schemes drive the camera with at least one of those buttons, and a
   * brush that fought it would be unusable. Rather than taking the gesture
   * away, the binding moves out of the way one notch: where left-drag orbits,
   * Shift+left-drag orbits instead, and the same for the right button. Middle-
   * button bindings — pan in most schemes, orbit in several — are untouched
   * either way, so there is always a route to the camera that needs no
   * modifier at all.
   *
   * `whole` takes the claimed buttons with Shift too, and the plain binding
   * goes instead of moving: for a sheet's selection box, which Shift adds to
   * the selection, as Shift does a click.
   */
  setPaintMode(on: boolean, whole = false): void {
    if (this.paintMode === on && this.paintWhole === (on && whole)) return
    this.paintMode = on
    this.paintWhole = on && whole
    this.rebuildBindings()
    this.cancelGesture()
  }

  /** Whether a press is a camera gesture under the bindings in force — for
   *  an owner deciding whether a press is its own or the camera's. */
  navigates(e: PointerEvent): boolean {
    const mask = e.buttons & 7
    return this.bindings.some((b) => b.buttons === mask && !!b.shift === e.shiftKey && !!b.ctrl === e.ctrlKey && !!b.alt === e.altKey)
  }

  /** Whether a drag is turning, panning or zooming the view right now — a
   *  button merely held, which may yet be a click, is not. What lights
   *  under the cursor waits while it is: the view moves under a cursor that
   *  stays put, and testing what is under it every frame is all cost. */
  navigating(): boolean {
    return this.moving
  }

  /** Flatten the navigation for a 2D document: whatever chord a scheme gives
   *  to orbiting drags the sheet instead, so no scheme can turn the image
   *  edge-on, and the buttons still mean what the user's scheme says. */
  setPlanar(on: boolean): void {
    if (this.planar === on) return
    this.planar = on
    this.rebuildBindings()
    this.cancelGesture()
  }

  private rebuildBindings(): void {
    const base = this.planar
      ? this.scheme.bindings.map((b) => (b.action === 'orbit' ? { ...b, action: 'pan' as NavAction } : b))
      : this.scheme.bindings
    // A sheet always pans on a plain right-drag, whatever the scheme gives
    // the button otherwise (many give it nothing): the 2D tools take the
    // left button for picking and region boxes, and a viewport that cannot be
    // moved with the other hand is no viewport. Appended, so a scheme's own
    // plain right-button binding still wins.
    const planarExtra: NavBinding[] = this.planar ? [{ buttons: RMB, action: 'pan' }] : []
    if (!this.paintMode) {
      this.bindings = [...base, ...planarExtra]
      return
    }
    // Only the brush in 3D rubs out with the right button; the 2D region
    // tool claims the left alone, so the right stays the camera's there.
    const claimed = this.planar ? [LMB] : [LMB, RMB]
    if (this.paintWhole) {
      this.bindings = [...base.filter((b) => !(claimed.includes(b.buttons) && !b.ctrl && !b.alt)), ...planarExtra]
      return
    }
    const moved = base.map((b) =>
      claimed.includes(b.buttons) && !b.shift && !b.ctrl && !b.alt ? { ...b, shift: true } : b,
    )
    // A scheme that already used Shift with that button now has two bindings
    // for the same chord (Rhino's Shift+right pan behind its right-drag orbit,
    // say). First match wins, which puts the gesture that was plain — the one
    // the user reaches for without thinking — in front of the one that already
    // asked for a modifier.
    this.bindings = [...moved, ...planarExtra]
  }

  /** Let go of the gesture a press has just started: the navigator reads a
   *  press before the viewport's owner does, and an owner that takes the
   *  press itself — the pin window, on a ⌘ press the bindings cannot tell
   *  from a plain one — hands it back here. The rest of the drag moves
   *  nothing; the next press is read afresh. */
  yieldPress(): void {
    this.cancelGesture()
  }

  /** Drop any in-flight gesture, so stale state cannot leak across a change of
   *  what the buttons mean. Fingers already on the glass are kept — they are
   *  physically still there — and simply re-read under the new rules. */
  private cancelGesture(): void {
    this.endOrbit()
    this.moving = false
    this.action = null
    this.mask = 0
    this.last = null
    this.zoomAnchor = null
    this.chordDown = null
    this.catiaZoomLatch = false
    this.pinch = null
    this.touchOrbit = false
    this.touchPan = null
    this.puckPivot = null
    this.retuneTouch()
  }

  /** Bracket the whole model between the clip planes, wherever orbiting and
   *  panning have carried the camera. Call once per frame.
   *
   *  The bracket is measured along the view axis, not as the straight-line
   *  distance to the model's centre: a camera that has panned off to the side
   *  of the part is further from that centre than the part is deep, and a
   *  near plane set from the distance would then cut into the part.
   *
   *  The near plane is allowed to go negative: an orthographic frustum is a
   *  box, so a plane behind the camera is legal, and it is what keeps a part
   *  from being sliced away after the pivot has walked the camera in. Rays cast
   *  into the scene compensate — see setPickRay. */
  updateClipPlanes(): void {
    // A new frame may mean new layout; the rect is re-read on the next ray.
    this.rect = null
    const axis = this.tmp2.set(0, 0, -1).applyQuaternion(this.camera.quaternion)
    const d = this.tmp.copy(this.clipSphere.center).sub(this.camera.position).dot(axis)
    const r = this.clipSphere.radius * 1.5 + 1e-3
    let near = d - r
    let far = d + r
    // The frame at zero, bracketed too, where it reaches past the part.
    const o = this.clipSphere.aboutOrigin ?? 0
    if (o > 0) {
      const d0 = -this.camera.position.dot(axis)
      near = Math.min(near, d0 - o * 1.05)
      far = Math.max(far, d0 + o * 1.05)
    }
    const beyond = this.clipSphere.beyond?.()
    if (beyond) {
      const d1 = this.tmp.copy(beyond.center).sub(this.camera.position).dot(axis)
      near = Math.min(near, d1 - beyond.radius * 1.05)
      far = Math.max(far, d1 + beyond.radius * 1.05)
    }
    this.camera.near = near
    this.camera.far = far
    this.camera.updateProjectionMatrix()
  }

  /** Aim a raycaster through a client point.
   *
   *  Orthographic trap: setFromCamera puts the ray origin on the *camera
   *  plane*, but updateClipPlanes lets the near plane go negative, so geometry
   *  between the two is drawn yet sits behind the ray start and could never be
   *  hit. Walk the origin back until the whole model is in front of it. */
  setPickRay(raycaster: THREE.Raycaster, clientX: number, clientY: number): void {
    const rect = this.canvasRect()
    const ndc = this.pickNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    )
    // Drawn in perspective, picked in perspective: the ray leaves the eye,
    // which stands behind everything in view, so it needs no walking back.
    const drawnWith = this.pickCamera?.()
    if (drawnWith) {
      raycaster.setFromCamera(ndc, drawnWith)
      return
    }
    raycaster.setFromCamera(ndc, this.camera)
    const ray = raycaster.ray
    const along = this.tmp.copy(this.clipSphere.center).sub(ray.origin).dot(ray.direction)
    let back = along - this.clipSphere.radius * 1.01
    const o = this.clipSphere.aboutOrigin ?? 0
    if (o > 0) back = Math.min(back, -ray.origin.dot(ray.direction) - o * 1.01)
    const beyond = this.clipSphere.beyond?.()
    if (beyond) back = Math.min(back, this.tmp.copy(beyond.center).sub(ray.origin).dot(ray.direction) - beyond.radius * 1.01)
    if (back < 0) ray.recast(back)
  }

  canvasRect(): DOMRect {
    if (!this.rect) {
      this.rect = this.canvas.getBoundingClientRect()
      // And forgotten once this task is done as well: the frames that clear
      // it stop while the view stands still, and the canvas can be moved
      // under a still view — a panel opening beside it — before the next
      // pick, which would aim through where the canvas was.
      queueMicrotask(() => {
        this.rect = null
      })
    }
    return this.rect
  }

  dispose(): void {
    this.canvas.removeEventListener('pointerdown', this.onDown)
    this.canvas.removeEventListener('mousedown', this.onMouseDown)
    this.canvas.removeEventListener('contextmenu', this.onContextMenu)
    this.canvas.removeEventListener('wheel', this.onWheel)
    document.removeEventListener('pointermove', this.onMove)
    document.removeEventListener('pointerup', this.onUp)
    document.removeEventListener('pointercancel', this.onUp)
    this.pivotMarker.geometry.dispose()
    ;(this.pivotMarker.material as THREE.Material).dispose()
  }

  // ---------- chord resolution ----------

  private onDown = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') return this.touchDown(e)
    this.syncButtons(e)
  }

  /** Release, and a cancel taken as a release — see the pointercancel listener. */
  private onUp = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') return this.touchUp(e)
    if (this.mask) this.syncButtons(e)
  }

  private onMouseDown = (e: MouseEvent): void => {
    if (e.button === 1) e.preventDefault()
  }

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault()
  }

  /** Track the pressed-button chord and re-resolve the gesture when it changes.
   *
   *  The spec quirk this exists for: pressing or releasing a SECOND button
   *  while one is already down arrives as pointermove — not pointerdown or
   *  pointerup — so every pointer event funnels through here (via onMove for
   *  the chorded case) before being routed. */
  private syncButtons(e: PointerEvent): void {
    const mask = e.buttons & 7
    if (mask === this.mask) return
    const prev = this.mask
    this.mask = mask
    // CATIA tick-zoom: a second button quickly CLICKED (rather than held, which
    // orbits) while middle stays down flips the rest of the drag from pan to
    // zoom.
    if (this.scheme.catiaZoomTick && prev & MMB && mask & MMB) {
      if (mask & ~MMB & ~prev) {
        this.chordDown = { t: performance.now(), x: e.clientX, y: e.clientY }
      } else if (prev & ~MMB & ~mask && this.chordDown) {
        const d = this.chordDown
        if (performance.now() - d.t < 300 && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) {
          this.catiaZoomLatch = true
        }
        this.chordDown = null
      }
    } else {
      this.chordDown = null
    }
    this.updateAction(e)
  }

  /** Re-resolve the drag action from the current button chord and modifiers.
   *  Called at every press and release, so chords switch mid-gesture. */
  private updateAction(e: PointerEvent): void {
    const mask = e.buttons & 7
    if (!(mask & MMB)) this.catiaZoomLatch = false // chord over
    let action: NavAction | null = null
    if (this.catiaZoomLatch && mask === MMB) {
      action = 'zoom'
    } else if (mask) {
      const b = this.bindings.find(
        (b) =>
          b.buttons === mask &&
          !!b.shift === e.shiftKey &&
          !!b.ctrl === e.ctrlKey &&
          !!b.alt === e.altKey,
      )
      action = b?.action ?? null
    }
    if (action === this.action) return
    this.endOrbit()
    this.moving = false
    this.action = null
    this.last = null
    this.zoomAnchor = null
    if (!action) return
    this.action = action
    if (action === 'orbit') {
      this.beginOrbit(e.clientX, e.clientY)
    } else {
      this.last = { x: e.clientX, y: e.clientY }
      if (action === 'zoom') this.zoomAnchor = { x: e.clientX, y: e.clientY }
    }
  }

  private onMove = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') return this.touchMove(e)
    // Chorded button changes (a second button pressed or released mid-drag)
    // arrive as pointermove — catch them by the mask changing under a gesture.
    if (this.mask && (e.buttons & 7) !== this.mask) {
      this.syncButtons(e)
      return
    }
    if (this.action === 'orbit') this.orbitMove(e.clientX, e.clientY)
    else if (this.action === 'pan') this.onPanMove(e)
    else if (this.action === 'zoom') this.onZoomMove(e)
  }

  // ---------- touch gestures ----------
  //
  // One finger turns the model, two pan and pinch it. The two-finger reading
  // is deliberately one gesture and not a mode: the midpoint's travel is the
  // pan and the fingers' spacing is the zoom, both applied every move, so a
  // hand that pans and spreads at once does both instead of having to pick.

  private touchDown(e: PointerEvent): void {
    this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
    this.retuneTouch()
  }

  private touchUp(e: PointerEvent): void {
    if (!this.touches.delete(e.pointerId)) return
    this.retuneTouch()
  }

  private touchMove(e: PointerEvent): void {
    // Only fingers that landed on the canvas count; one that started on the
    // panel and wandered over the viewport was never ours.
    const touch = this.touches.get(e.pointerId)
    if (!touch) return
    touch.x = e.clientX
    touch.y = e.clientY
    const pair = this.touchPair()
    if (!pair) {
      if (this.touchOrbit) this.orbitMove(e.clientX, e.clientY)
      else if (this.touchPan) {
        this.panByPixels(e.clientX - this.touchPan.x, e.clientY - this.touchPan.y)
        this.touchPan = { x: e.clientX, y: e.clientY }
      }
      return
    }
    const [a, b] = pair
    const x = (a.x + b.x) / 2
    const y = (a.y + b.y) / 2
    const dist = Math.hypot(a.x - b.x, a.y - b.y)
    const prev = this.pinch
    this.pinch = { x, y, dist }
    if (!prev) return
    this.moving = true
    this.panByPixels(x - prev.x, y - prev.y)
    // Below a finger's width apart the spacing is mostly noise, and dividing by
    // it would fling the zoom; a two-finger drag with the fingers together
    // still pans, it just does not scale.
    if (prev.dist > 24 && dist > 24) this.zoomAt(dist / prev.dist, x, y)
  }

  /** The two fingers a two-finger gesture is read from, oldest first. */
  private touchPair(): [{ x: number; y: number }, { x: number; y: number }] | null {
    if (this.touches.size < 2) return null
    const [a, b] = [...this.touches.values()]
    return [a, b]
  }

  /** Settle on the gesture the fingers now on the glass describe. Called at
   *  every touch down and up, so lifting one finger out of a pinch hands the
   *  other straight back to the orbit — re-anchored where it currently is,
   *  which is what keeps the model from jumping as the second finger goes. */
  private retuneTouch(): void {
    const pair = this.touchPair()
    if (pair) {
      if (this.touchOrbit) {
        this.endOrbit()
        this.touchOrbit = false
      }
      this.touchPan = null
      // The datum is where the fingers are now: each is held from its touch
      // down and kept current by every move. Taken on the next move instead,
      // that move's travel was lost, and a two-finger pan lagged the hand.
      const [a, b] = pair
      this.pinch = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, dist: Math.hypot(a.x - b.x, a.y - b.y) }
      return
    }
    this.pinch = null
    const [only] = [...this.touches.values()]
    if (this.touchOrbit) {
      this.endOrbit()
      this.touchOrbit = false
    }
    this.touchPan = null
    // The last finger up ends the drag; one still down carries it on.
    if (!only) this.moving = false
    // A brush or a grip that has claimed the plain drag keeps the single
    // finger; two fingers still navigate, exactly as the middle button does
    // for a mouse.
    if (!only || this.paintMode) return
    // On a flat document the single finger drags the sheet instead of
    // turning it — there is nothing to turn.
    if (this.planar) {
      this.touchPan = { x: only.x, y: only.y }
      return
    }
    this.beginOrbit(only.x, only.y)
    this.touchOrbit = true
  }

  // ---------- the three gestures ----------

  private beginOrbit(clientX: number, clientY: number): void {
    // Turn about the surface under the cursor; fall back to the previous pivot
    // and then to the view centre, so a drag that starts off the part still
    // rotates about something sensible.
    const pivot = this.surfaceAt(clientX, clientY) ?? this.lastPivot ?? this.controls.target.clone()
    this.pivot = pivot.clone()
    this.lastPivot = pivot.clone()
    this.orbitStart = { x: clientX, y: clientY }
    this.orbitLast = { x: clientX, y: clientY }
    this.orbiting = false // promoted once the drag passes the threshold
  }

  /** The point on the model under a client position, if the model is there.
   *  A pivot has somewhere to fall back to, so a part whose tree is still on
   *  its way is not run through triangle by triangle to find one — see
   *  bvh.ts sparingRays. Skipped outright, though, it would let the ray
   *  through to whatever lies behind it: so the parts with a tree are tested,
   *  and a hit on them stands only where no waiting part's box comes nearer
   *  along the ray. */
  surfaceAt(clientX: number, clientY: number): THREE.Vector3 | null {
    const targets = this.orbitTargets()
    if (!targets.length) return null
    const waiting = (t: THREE.Object3D) => (t as THREE.Mesh).isMesh === true && treeAwaited((t as THREE.Mesh).geometry)
    const ready = targets.filter((t) => !waiting(t))
    if (!ready.length) return null
    this.setPickRay(this.orbitRaycaster, clientX, clientY)
    const hit = sparingRays(() => this.orbitRaycaster.intersectObjects(ready, false))[0]
    if (!hit) return null
    const ray = this.orbitRaycaster.ray
    for (const t of targets) {
      if (!waiting(t)) continue
      const geometry = (t as THREE.Mesh).geometry
      if (!geometry.boundingBox) geometry.computeBoundingBox()
      this.waitingBox.copy(geometry.boundingBox!).applyMatrix4(t.matrixWorld)
      const at = ray.intersectBox(this.waitingBox, this.waitingHit)
      if (at && ray.origin.distanceTo(at) < hit.distance) return null
    }
    return hit.point.clone()
  }

  /**
   * What the screen centre is on: the surface there when the part is, and over
   * empty stage the point on the view axis level with the model's centre, so a
   * turn about it stays close to the part. What a turn with no cursor to go by
   * pivots on: the standard views, and the SpaceMouse.
   */
  centrePivot(): THREE.Vector3 {
    const rect = this.canvas.getBoundingClientRect()
    const hit = this.surfaceAt(rect.left + rect.width / 2, rect.top + rect.height / 2)
    if (hit) return hit
    const axis = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion)
    const depth = new THREE.Vector3().subVectors(this.clipSphere.center, this.camera.position).dot(axis)
    return this.camera.position.clone().addScaledVector(axis, depth)
  }

  private showPivotMarker(at: THREE.Vector3 | null = this.pivot): void {
    if (!at) return
    this.pivotMarker.position.copy(at)
    // ~1.5% of the visible half-height, so the marker reads the same size at
    // any zoom.
    this.pivotMarker.scale.setScalar((this.camera.top / this.camera.zoom) * 0.015)
    this.pivotMarker.visible = true
  }

  private orbitMove(clientX: number, clientY: number): void {
    if (!this.pivot || !this.orbitLast || !this.orbitStart) return
    if (!this.orbiting) {
      const moved = Math.hypot(clientX - this.orbitStart.x, clientY - this.orbitStart.y)
      if (moved < 3) return // tolerate a click without flashing the marker
      this.orbiting = true
      this.moving = true
      this.showPivotMarker()
    }
    const dx = clientX - this.orbitLast.x
    const dy = clientY - this.orbitLast.y
    this.orbitLast = { x: clientX, y: clientY }
    if (dx === 0 && dy === 0) return

    const pivot = this.pivot
    const rotSpeed = 0.005
    // Free trackball orbit: yaw about the camera's own up axis, pitch about its
    // right axis — both screen-relative, so there is no fixed world up, no
    // polar clamp and no pole to get stuck at. camera.up follows the same
    // rotation, so OrbitControls' per-frame lookAt reproduces this orientation
    // exactly at any tilt (up is never parallel to the view direction).
    this.camera.updateMatrixWorld()
    this.right.setFromMatrixColumn(this.camera.matrixWorld, 0).normalize()
    this.up.setFromMatrixColumn(this.camera.matrixWorld, 1).normalize()

    this.q1.setFromAxisAngle(this.up, -dx * rotSpeed)
    this.q2.setFromAxisAngle(this.right, -dy * rotSpeed)
    this.q1.premultiply(this.q2)
    this.swingAbout(pivot, this.q1)
    this.onChange?.()
  }

  /** Turn the camera by `q` about `pivot`, carrying `up` along. The orbit
   *  target swings with it, so the target OrbitControls still owns stays
   *  consistent with the new pose. */
  private swingAbout(pivot: THREE.Vector3, q: THREE.Quaternion): void {
    this.tmp.copy(this.camera.position).sub(pivot).applyQuaternion(q)
    this.camera.position.copy(pivot).add(this.tmp)
    this.tmp2.copy(this.controls.target).sub(pivot).applyQuaternion(q)
    this.controls.target.copy(pivot).add(this.tmp2)
    this.camera.up.applyQuaternion(q)
    this.camera.quaternion.premultiply(q)
    this.camera.updateMatrixWorld()
  }

  private endOrbit(): void {
    if (!this.pivot) return
    this.pivot = null
    this.orbitStart = null
    this.orbitLast = null
    this.orbiting = false // the free orbit keeps its tilt — no re-levelling
    this.pivotMarker.visible = false
    // The marker leaving the screen is a visible change of its own, even
    // though the camera stays put.
    this.onChange?.()
  }

  private onPanMove(e: PointerEvent): void {
    if (!this.last) return
    const dx = e.clientX - this.last.x
    const dy = e.clientY - this.last.y
    this.last = { x: e.clientX, y: e.clientY }
    this.panByPixels(dx, dy)
  }

  /** Screen-space pan: translate camera and target along the view plane, so the
   *  model follows the cursor — or the middle of the two fingers — exactly
   *  1:1. */
  private panByPixels(dx: number, dy: number): void {
    if (dx === 0 && dy === 0) return
    // Every pan is a drag's: a mouse chord's, one finger on a sheet, two.
    this.moving = true
    const h = Math.max(1, this.canvasHeight())
    const worldPerPx = (this.camera.top - this.camera.bottom) / this.camera.zoom / h
    this.camera.updateMatrixWorld()
    this.right.setFromMatrixColumn(this.camera.matrixWorld, 0).normalize()
    this.up.setFromMatrixColumn(this.camera.matrixWorld, 1).normalize()
    this.tmp
      .copy(this.right)
      .multiplyScalar(-dx * worldPerPx)
      .addScaledVector(this.up, dy * worldPerPx)
    this.camera.position.add(this.tmp)
    this.controls.target.add(this.tmp)
    this.controls.update()
    this.onChange?.()
  }

  /** Drag-zoom (Shift+middle in SolidWorks, the CATIA chord, …): drag up to
   *  zoom in, about the point where the gesture started. */
  private onZoomMove(e: PointerEvent): void {
    if (!this.last || !this.zoomAnchor) return
    const dy = e.clientY - this.last.y
    this.last = { x: e.clientX, y: e.clientY }
    if (dy === 0) return
    this.moving = true
    this.zoomAt(Math.exp(-dy * 0.005), this.zoomAnchor.x, this.zoomAnchor.y)
  }

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault()
    // Emulated by the 3Dconnexion driver while the puck is pushed — see
    // spaceMouseBusy.
    if (spaceMouseBusy()) return
    const factor = wheelZoomFactor(e.deltaY, e.deltaMode, this.scheme.wheelZoomsOut ?? false)
    if (factor !== 1) this.zoomAt(factor, e.clientX, e.clientY)
  }

  /** Cursor-centric zoom: scale the frustum, then shift the camera so the world
   *  point under (clientX, clientY) re-projects to the same screen position. */
  private zoomAt(factor: number, clientX: number, clientY: number): void {
    const rect = this.canvasRect()
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1
    this.camera.updateMatrixWorld()
    this.tmp.set(ndcX, ndcY, 0).unproject(this.camera)
    this.camera.zoom = Math.max(0.02, Math.min(2000, this.camera.zoom * factor))
    this.camera.updateProjectionMatrix()
    this.tmp2.set(ndcX, ndcY, 0).unproject(this.camera)
    this.tmp.sub(this.tmp2)
    this.camera.position.add(this.tmp)
    this.controls.target.add(this.tmp)
    this.controls.update()
    if (this.orbiting) this.showPivotMarker()
    this.onChange?.()
  }

  // ---------- SpaceMouse ----------

  /**
   * One frame of SpaceMouse motion (see spaceMouse.ts), or null for a frame in
   * which the puck is at rest or is driving another viewport.
   *
   * The mouse's three gestures at BumpMesh's speeds, each scaled to what is on
   * screen so it feels the same at every zoom: slide pans in the screen plane,
   * push and pull zoom about the screen centre, tilt, roll and twist turn the
   * part. The turn is the free orbit the mouse turns with, about the screen's
   * own horizontal and vertical and the line of sight, with `up` carried
   * along, where BumpMesh turns a Z-up turntable: a turntable about world Z
   * would fight a view the mouse has tipped over, and the two have to hand a
   * pose back and forth. A sheet does not turn: in planar mode the turns do
   * nothing.
   *
   * The turn pivots on what the screen centre is on (centrePivot), taken on its
   * first frame and held until the puck settles — the mouse's orbit about the
   * point under the cursor, with the screen centre for the cursor. Picked anew
   * every frame it would jump from surface to surface as the part turned. A
   * pan carries it along, so it stays on the screen centre.
   */
  stepSpaceMouse(m: SpaceMouseMotion | null): void {
    const now = performance.now()
    const turning = m !== null && (m.rx !== 0 || m.ry !== 0 || m.rz !== 0) && !this.planar
    if (this.puckPivot && !turning && now - this.puckTurned > PUCK_SETTLE_MS) {
      this.puckPivot = null
      // A mouse orbit under way keeps its own marker.
      if (this.orbiting) this.showPivotMarker()
      else this.pivotMarker.visible = false
      this.onChange?.()
    }
    if (!m) return

    this.camera.updateMatrixWorld()
    this.right.setFromMatrixColumn(this.camera.matrixWorld, 0).normalize()
    this.up.setFromMatrixColumn(this.camera.matrixWorld, 1).normalize()

    if (m.tx || m.tz) {
      const step = ((this.camera.top - this.camera.bottom) / this.camera.zoom) * PUCK_PAN_PER_S * m.dt
      this.tmp.copy(this.right).multiplyScalar(m.tx * step).addScaledVector(this.up, m.tz * step)
      this.camera.position.add(this.tmp)
      this.controls.target.add(this.tmp)
      this.puckPivot?.add(this.tmp)
    }

    // Push the puck forward, away from the operator, to zoom in.
    if (m.ty) {
      const zoom = this.camera.zoom * Math.exp(m.ty * PUCK_ZOOM_PER_S * m.dt)
      this.camera.zoom = Math.max(0.02, Math.min(2000, zoom))
      this.camera.updateProjectionMatrix()
    }

    if (turning) {
      if (!this.puckPivot) {
        // The pivot ray is cast from where the pan has just put the camera.
        this.camera.updateMatrixWorld()
        this.puckPivot = this.centrePivot()
      }
      this.puckTurned = now
      const turn = PUCK_TURN_RAD_PER_S * m.dt
      this.q1.setFromAxisAngle(this.up, m.rz * turn)
      this.q2.setFromAxisAngle(this.right, m.rx * turn)
      // The line of sight, into the screen.
      this.tmp.crossVectors(this.up, this.right)
      this.q3.setFromAxisAngle(this.tmp, m.ry * turn)
      this.q1.premultiply(this.q2).premultiply(this.q3)
      this.swingAbout(this.puckPivot, this.q1)
    }
    // Moved by a pan, re-sized after a zoom.
    if (this.puckPivot) this.showPivotMarker(this.puckPivot)
    this.camera.updateMatrixWorld()
    this.onChange?.()
  }
}

/** One notch of a mouse wheel, as Chrome and Edge report it, in pixels. */
const NOTCH_PX = 100
/** What a notch zooms by. */
const NOTCH_ZOOM = 1.1
/** The most one wheel event moves, in pixels: a page-sized jump, or a burst
 *  a driver reports as one, takes three notches' worth at most. */
const MAX_WHEEL_PX = 3 * NOTCH_PX

/**
 * The zoom one wheel event makes: by how far it scrolled, so a mouse notch
 * zooms 1.1× as it always has and a trackpad's run of small deltas zooms
 * smoothly instead of a full step each — it jumped. A scroll with no
 * vertical part (a trackpad swiped sideways, a tilt wheel) zooms nothing; it
 * read as a zoom out (issue 34). `zoomsOut`: the SolidWorks, Autodesk and NX
 * schemes zoom out on scroll up.
 */
export function wheelZoomFactor(deltaY: number, deltaMode: number, zoomsOut: boolean): number {
  if (deltaY === 0 || !Number.isFinite(deltaY)) return 1
  // Lines (Firefox: three a notch) and pages, in pixels.
  const px = deltaMode === 1 ? deltaY * (NOTCH_PX / 3) : deltaMode === 2 ? deltaY * MAX_WHEEL_PX : deltaY
  const clamped = Math.max(-MAX_WHEEL_PX, Math.min(MAX_WHEEL_PX, px))
  const steps = -clamped / NOTCH_PX
  return NOTCH_ZOOM ** (zoomsOut ? -steps : steps)
}
