// SPDX-License-Identifier: AGPL-3.0-only
// The coordinate planes as a construction's sources: an offset plane taken
// off the XY plane, as off a measured face — with a scan or with none, where
// only what is built from elements and numbers can be made. It stays with
// the coordinate frame, saves with its source's id, and is named by it.
import { beforeEach, describe, expect, it } from 'vitest'
import { scanFreeMethods } from '../src/core/elements/construct'
import { buildSummary } from '../src/core/summary'
import { validateManifest } from '../src/core/project/manifest'
import { collectProject } from '../src/app/project'
import { fresh, sources } from './projectKit'
import { defaultMethod, reevaluateConstructions } from '../src/state/elementModel'
import { basePlaneRefs } from '../src/state/sectionModel'
import { NO_SCAN_SIZE, useStore, type Element } from '../src/state/store'

/** A plane 12 mm off the XY plane, made as the panel makes it. */
function offsetFromXY(offset = 12): number | null {
  useStore.getState().startDraft('plane')
  useStore.getState().setDraftMethod('plane-offset')
  useStore.getState().setDraftRef(0, -1)
  useStore.getState().setDraftParam(0, offset)
  return useStore.getState().commitDraft()
}

describe('a coordinate plane in a construction', () => {
  beforeEach(() => useStore.setState(useStore.getInitialState(), true))

  it('is offset from, with no scan loaded, at a size to see', () => {
    expect(useStore.getState().fileName).toBeNull()
    expect(useStore.getState().modelSize).toBe(NO_SCAN_SIZE)
    const id = offsetFromXY()
    expect(id).not.toBeNull()
    const el = useStore.getState().elements.find((e) => e.id === id)!
    expect(el.source).toMatchObject({ type: 'constructed', method: 'plane-offset', refs: [-1] })
    if (el.fit?.kind !== 'plane') throw new Error('not a plane')
    expect(el.fit.center).toEqual([0, 0, 12])
    expect(el.fit.normal).toEqual([0, 0, 1])
    expect(el.fit.extentU).toBe(NO_SCAN_SIZE / 2)
  })

  it('stays with the coordinate frame when the rest is rebuilt', () => {
    const id = offsetFromXY(-4)!
    const els = useStore.getState().elements
    const again = reevaluateConstructions(els, 20, basePlaneRefs(20))
    const fit = again.find((e) => e.id === id)?.fit
    if (fit?.kind !== 'plane') throw new Error('not a plane')
    expect(fit.center[2]).toBeCloseTo(-4)
    // With nothing standing in for it, it has no source.
    expect(reevaluateConstructions(els, 20, []).find((e) => e.id === id)?.fit).toBeUndefined()
  })

  it('is named by its source', () => {
    const id = offsetFromXY()!
    const el = useStore.getState().elements.find((e) => e.id === id) as Element
    expect(buildSummary('part.stl', [el], [])).toContain('offset from XY plane')
  })

  it('saves in a project, and an id that is no coordinate plane does not', () => {
    const manifest = (refs: number[]) => {
      fresh()
      const m = JSON.parse(JSON.stringify(collectProject(sources(), null, 'test').manifest))
      m.scan.elements = [{ id: 1, kind: 'plane', name: 'Plane 1', color: '#123456', status: 'done', visible: true, source: { type: 'constructed', method: 'plane-offset', refs, params: [12] } }]
      return m
    }
    const message = (refs: number[]) => {
      try {
        validateManifest(manifest(refs))
        return null
      } catch (e) {
        return (e as Error).message
      }
    }
    expect(message([-1])).toBeNull()
    expect(message([-7])).toContain('element.refs')
  })
})

describe('making an element with no scan', () => {
  it('offers only what is built from elements and numbers', () => {
    expect(scanFreeMethods('sphere')).toEqual([])
    const plane = scanFreeMethods('plane').map((m) => m.id)
    expect(plane).toContain('plane-offset')
    expect(plane).not.toContain('fit')
    // The symmetry search measures the scan.
    expect(plane).not.toContain('plane-symmetry')
    expect(scanFreeMethods('point').map((m) => m.id)).not.toContain('point-centroid')
  })

  it('opens a plane on an offset, a point and a circle on typed numbers', () => {
    expect(defaultMethod('plane', false)).toBe('plane-offset')
    expect(defaultMethod('point', false)).toBe('point-coords')
    expect(defaultMethod('circle', false)).toBe('circle-coords')
    expect(defaultMethod('line', false)).toBe('line-two-points')
    // Over a scan, as before.
    expect(defaultMethod('plane')).toBe('fit')
  })

  it('opens the box on the scan-free method, and on the fit once a scan is in', () => {
    useStore.setState(useStore.getInitialState(), true)
    useStore.getState().startDraft('plane')
    expect(useStore.getState().draft?.method).toBe('plane-offset')
    useStore.getState().beginLoad('part.stl')
    useStore.getState().finishLoad(100, 50, 20, [0, 0, 0])
    useStore.getState().startDraft('plane')
    expect(useStore.getState().draft?.method).toBe('fit')
  })
})
