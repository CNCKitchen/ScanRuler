// SPDX-License-Identifier: AGPL-3.0-only
// The surface marking tools, held once for the whole app.
//
// Two things mark scan surface by hand — an element fitted to exactly the
// triangles the user chose, and the local fine fit's "these surfaces really are
// the part" — and there is only ever one marking live, because the scene holds
// a single mask. So the tools live here rather than once per workspace: the
// same three gestures, the same brush, the same erase switch, and above all the
// same way back to the camera, whichever of the two asked for them.
//
// Which session is open is still the business of the workspace that opened it
// (store.selectMode with a fit draft, deviationStore.marking); this is only the
// tool in the user's hand while one is.

import { create } from 'zustand'
import type { MarkGesture } from '../viewer/SceneManager'

/** The angle a face ends at, in degrees, until the user sets another:
 *  surface turned further than this from the spot clicked is past an edge of
 *  the part — the angle Smooth and Sharp edges take one at. */
export const FACE_ANGLE_DEFAULT = 30
/** The range the angle is set over. Under a degree nothing but a flat of a
 *  CAD export is one face; at a right angle everything seen from the side
 *  clicked is. */
export const FACE_ANGLE_RANGE = { min: 1, max: 90 } as const

export type { MarkGesture }

interface MarkState {
  /** Which gesture is armed, or null for plain navigation. Null is the state a
   *  session opens in and the one Escape returns to: a marking gesture takes
   *  both plain mouse drags away from the camera, so it is only ever live
   *  because the user just asked for it. */
  gesture: MarkGesture | null
  /** The gesture takes marking away instead of laying it down. The right button
   *  always does, and Alt inverts either way. */
  erase: boolean
  /** Each brush drag is a straight line from press to release. The platform's
   *  modifier inverts this for one drag. */
  straight: boolean
  /** Take surface facing away from the camera as well. Survives a session, as a
   *  property of the part being marked rather than of the marking. */
  backfaces: boolean
  /** Brush width on the surface, in mm — a diameter, the way a cutter or a
   *  drill is called out. Sized to the part when one is loaded: a brush is only
   *  usable if it is small against what it marks. */
  diameter: number
  /** Where a face ends for the Face gesture: how far the surface may turn
   *  away and still be the face, in degrees. Survives a session, like the
   *  brush's width: it is set to the part's surface. */
  faceAngle: number
  /** The angle is measured from each triangle to the next, so a face
   *  follows a curved surface all the way round, and not against the spot
   *  clicked. Survives a session with the angle. */
  faceFollow: boolean
  /** Vertices marked right now. The marking itself lives in the scene — this is
   *  the one number the panels need from it. */
  count: number
  /** How many times the marking has been asked to turn inside out. A request
   *  rather than a call, because the panels that offer it do not hold the
   *  viewport that holds the marking: whichever does — the main one, or the
   *  split-screen picker's while it is open — watches this and does it. */
  inverts: number
  /** How many times the marking has been asked a row of triangles further
   *  out, and how many times a row back in — requests, as `inverts` is. */
  grows: number
  shrinks: number

  setGesture: (g: MarkGesture | null) => void
  setErase: (v: boolean) => void
  setStraight: (v: boolean) => void
  setBackfaces: (v: boolean) => void
  setDiameter: (mm: number) => void
  setFaceAngle: (deg: number) => void
  setFaceFollow: (v: boolean) => void
  setCount: (n: number) => void
  /** Mark what is bare and rub out what is marked. */
  invert: () => void
  /** Take the marking one row of triangles further out. */
  grow: () => void
  /** Take it one row back in. */
  shrink: () => void
  /** Put the tools back in their opening state — no gesture live, nothing
   *  marked. Called when a session opens and when one workspace hands over to
   *  another, so a gesture can never be live because of something the user did
   *  somewhere else. */
  reset: () => void
  /** Size the brush to the part just loaded: 8% of the scan's radius marks a
   *  feature in a few strokes without swallowing its neighbours, on a
   *  fingertip-sized part as much as on a bumper. */
  sizeToModel: (modelSize: number) => void
}

export const useMark = create<MarkState>((set) => ({
  gesture: null,
  erase: false,
  straight: false,
  backfaces: false,
  diameter: 2,
  faceAngle: FACE_ANGLE_DEFAULT,
  faceFollow: false,
  count: 0,
  inverts: 0,
  grows: 0,
  shrinks: 0,

  setGesture: (gesture) => set({ gesture }),
  setErase: (erase) => set({ erase }),
  setStraight: (straight) => set({ straight }),
  setBackfaces: (backfaces) => set({ backfaces }),
  setDiameter: (diameter) => set({ diameter: Math.max(diameter, 2e-4) }),
  setFaceAngle: (deg) =>
    set({ faceAngle: Math.min(Math.max(Number.isFinite(deg) ? deg : FACE_ANGLE_DEFAULT, FACE_ANGLE_RANGE.min), FACE_ANGLE_RANGE.max) }),
  setFaceFollow: (faceFollow) => set({ faceFollow }),
  setCount: (count) => set({ count }),
  invert: () => set((s) => ({ inverts: s.inverts + 1 })),
  grow: () => set((s) => ({ grows: s.grows + 1 })),
  shrink: () => set((s) => ({ shrinks: s.shrinks + 1 })),
  reset: () => set({ gesture: null, erase: false, straight: false, count: 0 }),
  sizeToModel: (modelSize) => set({ diameter: Math.max(modelSize * 0.08, 2e-3) }),
}))

/** The brush spans a fraction of the part: fine enough for a small boss or to
 *  work along an edge, wide enough to sweep a face in a couple of strokes. */
export function brushRange(modelSize: number): { min: number; max: number } {
  const min = Math.max(modelSize * 0.008, 2e-4)
  return { min, max: Math.max(modelSize * 0.6, min * 2) }
}
