// SPDX-License-Identifier: AGPL-3.0-only
import { afterEach, describe, expect, it } from 'vitest'
import { BASE_PLANES } from '../src/core/basePlanes'
import { english } from '../src/i18n'
import { WORLD_AXES, type SectionPlaneRef } from '../src/core/section/frame'
import { defaultMethod } from '../src/state/elementModel'
import { emptyPlaneSlot, originPickOf } from '../src/state/originPick'
import { anyPlaneShown, basePlaneAxis, basePlaneIdOf, shownPlaneAxes, useOrigin } from '../src/state/originStore'

const origin = () => useOrigin.getState()

afterEach(() => {
  origin().setPlanes(true)
  origin().setAxes(false)
  origin().setOpen(false)
})

describe('the coordinate frame’s switches', () => {
  it('start with the three planes up and the arrows down, the group folded', () => {
    expect(origin().planes).toEqual({ x: true, y: true, z: true })
    expect(origin().axes).toBe(false)
    expect(origin().open).toBe(false)
  })

  it('switch each plane on its own, and all three at once', () => {
    origin().setPlane('z', false)
    expect(shownPlaneAxes(origin().planes)).toEqual(['x', 'y'])
    expect(anyPlaneShown(origin().planes)).toBe(true)
    origin().setPlanes(false)
    expect(anyPlaneShown(origin().planes)).toBe(false)
    origin().setPlanes({ x: false, y: true, z: false })
    expect(shownPlaneAxes(origin().planes)).toEqual(['y'])
  })

  it('name each plane by the axis it zeroes, both ways', () => {
    for (const axis of WORLD_AXES) expect(basePlaneAxis(basePlaneIdOf(axis))).toBe(axis)
    expect(BASE_PLANES.find((p) => p.id === basePlaneIdOf('z'))?.name).toBe('XY plane')
    expect(basePlaneAxis(5)).toBeUndefined()
  })
})

describe('a plane row clicked while a plane is asked for', () => {
  const threePlanes = () => ({ kind: 'point' as const, method: 'point-three-planes', refs: [null, null, null] as (number | null)[] })

  it('fills the first empty plane slot of a construction, and empties it on a second click', () => {
    const draft = threePlanes()
    const calls: [number, number | null][] = []
    const act = { setDraftRef: (slot: number, id: number | null) => void calls.push([slot, id]), setSectionDraftRef: () => {} }
    const pick = originPickOf({ draft, sectionDraft: null }, act)!
    expect(pick.takes('z')).toBe(true)
    expect(pick.picked('z')).toBe(false)
    expect(english(pick.title('z'))).toBe('Take the XY plane as Plane A')
    pick.pick('z')
    expect(calls).toEqual([[0, basePlaneIdOf('z')]])

    draft.refs = [basePlaneIdOf('z'), 7, 8]
    const full = originPickOf({ draft, sectionDraft: null }, act)!
    expect(emptyPlaneSlot(draft)).toBe(-1)
    // Every slot taken: the plane in one lets go, the others take nothing.
    expect(full.picked('z')).toBe(true)
    expect(full.takes('x')).toBe(false)
    full.pick('z')
    expect(calls.at(-1)).toEqual([0, null])
  })

  it('offers nothing to a fit, or to a construction with no plane to take', () => {
    const act = { setDraftRef: () => {}, setSectionDraftRef: () => {} }
    const fit = { kind: 'plane' as const, method: defaultMethod('plane', true), refs: [] }
    expect(originPickOf({ draft: fit, sectionDraft: null }, act)).toBeNull()
    const between = { kind: 'point' as const, method: 'point-center', refs: [null] }
    expect(originPickOf({ draft: between, sectionDraft: null }, act)).toBeNull()
    expect(originPickOf({ draft: null, sectionDraft: null }, act)).toBeNull()
  })

  it('cuts a section along the plane, and lets it go clicked again', () => {
    const refs: (SectionPlaneRef | null)[] = []
    const act = { setDraftRef: () => {}, setSectionDraftRef: (r: SectionPlaneRef | null) => void refs.push(r) }
    originPickOf({ draft: null, sectionDraft: { ref: null } }, act)!.pick('x')
    const again = originPickOf({ draft: null, sectionDraft: { ref: 'x' } }, act)!
    expect(again.picked('x')).toBe(true)
    again.pick('x')
    expect(refs).toEqual(['x', null])
  })
})
