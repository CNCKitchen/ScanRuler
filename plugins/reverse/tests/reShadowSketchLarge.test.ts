// SPDX-License-Identifier: AGPL-3.0-only
// A sketch on the shadow of a large scan, through the agent's command: the
// shadow of a 650 mm headlight read one outline of 736 pieces round 78 holes
// the scanner saw through, and the sketch on it — the whole shadow projected,
// or its outline fitted with project: false — held the page for minutes.
// Each must come back in a moment, and the sketch can take the outer loop
// alone, or only the holes wide enough to be the part's.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ShadowShape } from '../../../src/core/section/shadow'
import { useStore } from '../../../src/state/store'
import { boxMesh } from '../../../tests/helpers'
import { run, startHeadless, stlBytes, type Headless } from '../../../tests/commandKit'
import { createReverseSession, installReverseSession, type ReverseSession } from '../app/reSession'
import { ReClient } from '../core/reClient'
import { localKernel } from './reLocal'
import { useReverse } from '../state/reStore'
import plugin from '../plugin'
import { resetReverse } from './reReset'

vi.setConfig({ testTimeout: 180_000 })

type V2 = [number, number]
interface Brief {
  feature: { id: number; name: string; status: string }
  fitted?: { pieces: { id: number }[] }[]
}

let headless: Headless
let session: ReverseSession
const stops: (() => void)[] = []

beforeAll(async () => {
  plugin.install?.()
  headless = await startHeadless()
  session = createReverseSession({ sceneRef: { current: null }, kernel: () => new ReClient(localKernel()) })
  stops.push(installReverseSession(session), session.watch())
  await run('scan.open', { bytes: stlBytes(boxMesh(40, 40)), name: 'box.stl', discard: true })
}, 120_000)
afterAll(() => {
  for (const stop of stops) stop()
  headless.stop()
})
beforeEach(resetReverse)

/** The headlight's shadow, as the section's: an outline of `nOuter` lines
 *  round a wavy ellipse and `nHoles` small polygon holes of 8 mm. */
function bigShadow(frame: ShadowShape['frame'], nOuter: number, nHoles: number): ShadowShape {
  const r = (t: number) => 250 + 20 * Math.sin(7 * t)
  const at = (t: number): V2 => [r(t) * Math.cos(t), 0.6 * r(t) * Math.sin(t)]
  const loops: ShadowShape['loops'] = [
    { hole: false, pieces: Array.from({ length: nOuter }, (_, i) => ({ kind: 'line' as const, from: at((i / nOuter) * 2 * Math.PI), to: at(((i + 1) / nOuter) * 2 * Math.PI) })) },
  ]
  for (let h = 0; h < nHoles; h++) {
    const cx = -180 + (h % 13) * 28
    const cy = -60 + Math.floor(h / 13) * 22
    const n = 6 + (h % 15)
    const p = (i: number): V2 => [cx + 4 * Math.cos((-i / n) * 2 * Math.PI), cy + 4 * Math.sin((-i / n) * 2 * Math.PI)]
    loops.push({ hole: true, pieces: Array.from({ length: n }, (_, i) => ({ kind: 'line' as const, from: p(i), to: p(i + 1) })) })
  }
  return { loops, area: 1, play: 0, tolerance: 0.3, smoothDeg: 30, margin: { min: 0, max: 0.6 }, cell: 0.16, widened: false, extent: { min: -20, max: 20 }, frame }
}

/** A shadow section of the box, its outline swapped for the headlight's —
 *  the loops, and the outer one sampled as the section's chain, 12 000
 *  points as the real one had. */
async function headlightShadow(): Promise<number> {
  const made = await run<{ section: { id: number } }>('section.cut', { across: 'XY', kind: 'shadow', play: 0, name: 'Plan shadow', extrude: false })
  const id = made.section.id
  useStore.setState((s) => ({
    sections: s.sections.map((sec) => {
      if (sec.id !== id || !sec.cut?.shadow) return sec
      const frame = sec.cut.shadow.frame
      const shadow = bigShadow(frame, 736, 78)
      const n = 12_000
      const points = new Float32Array(3 * n)
      for (let i = 0; i < n; i++) {
        const t = (i / n) * 2 * Math.PI
        const rr = 250 + 20 * Math.sin(7 * t)
        const u = rr * Math.cos(t)
        const v = 0.6 * rr * Math.sin(t)
        for (let k = 0; k < 3; k++) points[3 * i + k] = frame.origin[k] + u * frame.basisU[k] + v * frame.basisV[k]
      }
      return { ...sec, cut: { ...sec.cut, shadow, points, offsets: Uint32Array.from([0, n]) } }
    }),
  }))
  return id
}

const sketchNamed = (name: string) => useReverse.getState().features.find((f) => f.kind === 'sketch' && f.name === name)

describe('a sketch on the shadow of a large scan', () => {
  it('starts with the whole shadow — 1732 pieces — in a moment', async () => {
    const id = await headlightShadow()
    const t = performance.now()
    const made = await run<Brief>('reverse.feature.add', { feature: { kind: 'sketch', name: 'Whole shadow', plane: { kind: 'section', id }, sketch: {} } })
    expect(made.feature.status).toBe('ok')
    expect(performance.now() - t).toBeLessThan(15_000)
    const f = sketchNamed('Whole shadow')
    expect(f?.kind === 'sketch' && f.sketch.entities.length).toBe(1732)
  })

  it('takes the outer loop alone, or only the holes wide enough', async () => {
    const id = await headlightShadow()
    await run('reverse.feature.add', { feature: { kind: 'sketch', name: 'Outline', plane: { kind: 'section', id }, sketch: { shadow: { holes: false } } } })
    const outline = sketchNamed('Outline')
    expect(outline?.kind === 'sketch' && outline.sketch.entities.length).toBe(736)
    // The holes are 8 mm across: wider than 7, short of 9.
    await run('reverse.feature.add', { feature: { kind: 'sketch', name: 'Wide holes', plane: { kind: 'section', id }, sketch: { shadow: { minHole: 9 } } } })
    const wide = sketchNamed('Wide holes')
    expect(wide?.kind === 'sketch' && wide.sketch.entities.length).toBe(736)
    await run('reverse.feature.add', { feature: { kind: 'sketch', name: 'All holes', plane: { kind: 'section', id }, sketch: { shadow: { minHole: 7 } } } })
    const all = sketchNamed('All holes')
    expect(all?.kind === 'sketch' && all.sketch.entities.length).toBe(1732)
  })

  it('fits the outline alone with project: false in a moment', async () => {
    const id = await headlightShadow()
    const t = performance.now()
    const made = await run<Brief>('reverse.feature.add', { feature: { kind: 'sketch', name: 'Fitted outline', plane: { kind: 'section', id }, sketch: { project: false, fit: { chains: [0], detail: 0.3 } } } })
    expect(made.feature.status).toBe('ok')
    expect(made.fitted?.[0].pieces.length).toBeGreaterThan(20)
    expect(performance.now() - t).toBeLessThan(30_000)
    const f = sketchNamed('Fitted outline')
    // No piece of the shadow's own: the fit alone.
    expect(f?.kind === 'sketch' && f.sketch.entities.length).toBe(made.fitted![0].pieces.length)
  })
})
