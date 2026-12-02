// SPDX-License-Identifier: AGPL-3.0-only
// The coordinate frame at zero — the XY, XZ and YZ planes and the axis
// arrows — as the person has it shown. One record for every switch of it: the
// Origin rows heading the element and body lists, the corner gizmo's
// right-click menu and the `axes` and `planes` keys of view.set. The viewport
// draws its own frame from it, and a workspace that draws planes of its own
// (Reverse engineer's, to sketch on) reads the same record. Held for the
// session, never saved, no step of the history.

import { create } from 'zustand'
import { WORLD_AXES, type WorldAxis } from '../core/section/frame'
import { BASE_PLANES } from '../core/basePlanes'

export type PlanesShown = Record<WorldAxis, boolean>

interface OriginState {
  /** Each coordinate plane, by the axis it zeroes: X = 0 is the YZ plane. */
  planes: PlanesShown
  /** The X Y Z arrows out of the zero point. */
  axes: boolean
  /** Whether the Origin group in the lists is open on its rows. */
  open: boolean
  setPlane: (axis: WorldAxis, shown: boolean) => void
  /** All three planes at once — the gizmo's menu and view.set's key. */
  setPlanes: (shown: boolean | PlanesShown) => void
  setAxes: (shown: boolean) => void
  setOpen: (open: boolean) => void
}

export const ALL_PLANES: PlanesShown = { x: true, y: true, z: true }
export const NO_PLANES: PlanesShown = { x: false, y: false, z: false }

export const useOrigin = create<OriginState>((set) => ({
  planes: ALL_PLANES,
  axes: false,
  open: false,
  setPlane: (axis, shown) => set((s) => ({ planes: { ...s.planes, [axis]: shown } })),
  setPlanes: (shown) => set({ planes: typeof shown === 'boolean' ? (shown ? ALL_PLANES : NO_PLANES) : { ...shown } }),
  setAxes: (axes) => set({ axes }),
  setOpen: (open) => set({ open }),
}))

/** Whether any of the three planes is shown — what the gizmo's menu ticks. */
export function anyPlaneShown(planes: PlanesShown): boolean {
  return WORLD_AXES.some((a) => planes[a])
}

/** The planes shown, by their axes. */
export function shownPlaneAxes(planes: PlanesShown): WorldAxis[] {
  return WORLD_AXES.filter((a) => planes[a])
}

/** The axis a coordinate plane zeroes, by its id as a reference (BASE_PLANES):
 *  the XY plane is Z = 0. */
export function basePlaneAxis(id: number): WorldAxis | undefined {
  const p = BASE_PLANES.find((b) => b.id === id)
  if (!p) return undefined
  const i = p.normal.indexOf(1)
  return WORLD_AXES[i]
}

/** The coordinate plane's id as a reference, by the axis it zeroes. */
export function basePlaneIdOf(axis: WorldAxis): number {
  const i = WORLD_AXES.indexOf(axis)
  return BASE_PLANES.find((b) => b.normal[i] === 1)!.id
}
