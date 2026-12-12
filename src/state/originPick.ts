// SPDX-License-Identifier: AGPL-3.0-only
// A coordinate plane's row in the Origin group, clicked while something being
// made asks for a plane: a construction's plane slot (Offset from plane and
// the others that stand on one) or the plane a section is cut along. The row
// then fills it as a click on a plane element in the viewport does, and a
// second click on the row that filled it lets it go again.

import { creationMethod } from '../core/elements/construct'
import { roleOf } from '../core/elements/refs'
import type { SectionPlaneRef, WorldAxis } from '../core/section/frame'
import { msg, type Message } from '../i18n'
import type { Draft } from './elementModel'
import { basePlaneAxis, basePlaneIdOf } from './originStore'

/** What a plane row offers while something being made asks for a plane. */
export interface OriginPick {
  /** Whether a click on the plane's row would fill (or empty) something. */
  takes(axis: WorldAxis): boolean
  /** Whether the plane already stands in what is being made. */
  picked(axis: WorldAxis): boolean
  /** What the click does, in a few words, for the row's title. */
  title(axis: WorldAxis): Message
  pick(axis: WorldAxis): void
}

/** The first empty slot of a construction that takes a plane — -1 with none,
 *  or with no construction open. */
export function emptyPlaneSlot(draft: Pick<Draft, 'kind' | 'method' | 'refs'> | null): number {
  if (!draft) return -1
  const method = creationMethod(draft.kind, draft.method)
  if (method.mode !== 'construct') return -1
  return method.slots.findIndex((sl, i) => draft.refs[i] === null && sl.role === roleOf('plane') && (!sl.kinds || sl.kinds.includes('plane')))
}

/**
 * What the Origin rows offer now: a construction's empty plane slot first,
 * else the plane of a section being set up; null while nothing asks for a
 * plane.
 */
export function originPickOf(
  s: {
    draft: Pick<Draft, 'kind' | 'method' | 'refs'> | null
    sectionDraft: { ref: SectionPlaneRef | null } | null
  },
  act: {
    setDraftRef: (slot: number, id: number | null) => void
    setSectionDraftRef: (ref: SectionPlaneRef | null) => void
  },
): OriginPick | null {
  const { draft, sectionDraft } = s
  if (draft) {
    const method = creationMethod(draft.kind, draft.method)
    if (method.mode !== 'construct') return null
    const slot = emptyPlaneSlot(draft)
    const usedSlot = (axis: WorldAxis) => draft.refs.indexOf(basePlaneIdOf(axis))
    if (slot < 0 && !draft.refs.some((r) => r !== null && basePlaneAxis(r) !== undefined)) return null
    return {
      takes: (axis) => usedSlot(axis) >= 0 || slot >= 0,
      picked: (axis) => usedSlot(axis) >= 0,
      title: (axis) =>
        usedSlot(axis) >= 0
          ? msg('origin.pick.takeOut', { plane: msg(`plane.${axis}`), slot: method.slots[usedSlot(axis)].label })
          : msg('origin.pick.takeAs', { plane: msg(`plane.${axis}`), slot: method.slots[slot].label }),
      pick: (axis) => {
        const used = usedSlot(axis)
        if (used >= 0) act.setDraftRef(used, null)
        else if (slot >= 0) act.setDraftRef(slot, basePlaneIdOf(axis))
      },
    }
  }
  if (sectionDraft) {
    return {
      takes: () => true,
      picked: (axis) => sectionDraft.ref === axis,
      title: (axis) => msg(sectionDraft.ref === axis ? 'origin.pick.letGo' : 'origin.pick.cutAlong', { plane: msg(`plane.${axis}`) }),
      pick: (axis) => act.setSectionDraftRef(sectionDraft.ref === axis ? null : axis),
    }
  }
  return null
}
