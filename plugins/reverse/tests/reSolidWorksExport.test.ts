// SPDX-License-Identifier: AGPL-3.0-only
// Export for SolidWorks on a built part: the ZIP holds the bodies' STEP
// turned Y up — the box turned, the volume kept, the file reading back
// against the bodies turned alike — the macro that rebuilds the features,
// and the report; a fillet's edges are selected where the build had them.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { strFromU8, unzipSync } from 'fflate'
import { run, startHeadless, type Headless } from '../../../tests/commandKit'
import { lit, solidWorksMatrix } from '../../../src/core/solidworks'
import { createReverseSession, installReverseSession, type ReverseSession } from '../app/reSession'
import { ReClient } from '../core/reClient'
import { useReverse } from '../state/reStore'
import plugin from '../plugin'
import { localKernel } from './reLocal'
import { resetReverse } from './reReset'

vi.setConfig({ testTimeout: 180_000 })

let headless: Headless
let session: ReverseSession
const stops: (() => void)[] = []

beforeAll(async () => {
  plugin.install?.()
  headless = await startHeadless()
  session = createReverseSession({ sceneRef: { current: null }, kernel: () => new ReClient(localKernel()) })
  stops.push(installReverseSession(session), session.watch())
}, 120_000)
afterAll(() => {
  for (const stop of stops) stop()
  headless.stop()
})
beforeEach(resetReverse)

interface Told {
  file: { name: string; bytes: Uint8Array }
  translated: { feature: string; kind: string; as: string }[]
  untranslated: { feature: string; why: string }[]
  fallbackAt: string | null
  macroSteps: number
  status: string
}

/** The box of a STEP file's Cartesian points. */
function stepBox(text: string): { min: number[]; max: number[] } {
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (const m of text.matchAll(/CARTESIAN_POINT\('[^']*',\(([^)]*)\)\)/g)) {
    const p = m[1].split(',').map(Number)
    if (p.length !== 3) continue
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], p[k])
      max[k] = Math.max(max[k], p[k])
    }
  }
  return { min, max }
}

describe('Export for SolidWorks', () => {
  it('writes the STEP turned Y up, the macro and the report in one ZIP', async () => {
    await run('reverse.feature.add', {
      features: [
        { kind: 'sketch', name: 'Plate section', plane: { kind: 'world', axis: 'z' }, sketch: { shapes: [{ kind: 'rectangle', id: 1, center: [0, 0], size: [40, 20], fixed: true }] } },
        { kind: 'extrude', name: 'Plate', sketchId: 'Plate section', extent: { kind: 'distance', from: 0, to: 10 }, op: 'new' },
        { kind: 'sketch', name: 'Bore', plane: { kind: 'world', axis: 'z' }, sketch: { shapes: [{ kind: 'circle', center: [10, 0], radius: 3, fixed: true }] } },
        { kind: 'extrude', name: 'Bore cut', sketchId: 'Bore', regions: 'all', op: 'cut', extent: { kind: 'toLast', from: 0 } },
      ],
      detail: 'none',
    })
    await run('reverse.feature.add', { feature: { kind: 'fillet', name: 'Round', body: 'Plate', edges: [{ box: { min: [-21, -11, 9.9], max: [21, 11, 10.1] }, kind: 'line' }], radius: 1 }, detail: 'none' })
    const fillet = Object.values(useReverse.getState().results).find((r) => r.edges && r.edges.length > 0)
    expect(fillet?.status).toBe('ok')

    const told = await run<Told>('reverse.export.solidworks', {})
    expect(told.file.name).toMatch(/-solidworks\.zip$/)
    expect(told.fallbackAt).toBeNull()
    expect(told.translated.map((r) => r.feature)).toEqual(['Plate section', 'Plate', 'Bore', 'Bore cut', 'Round'])
    expect(told.status).toMatch(/5 of 5 features as SolidWorks features/)

    const files = unzipSync(told.file.bytes)
    const names = Object.keys(files)
    const step = strFromU8(files[names.find((n) => n.endsWith('-bodies.step'))!])
    const macro = strFromU8(files[names.find((n) => n.endsWith('-features.swb'))!], true)
    expect(names.some((n) => n.endsWith('-solidworks.txt'))).toBe(true)

    // ScanRuler's box x ±20, y ±10, z 0 to 10 stands in SolidWorks as x
    // ±20, y 0 to 10, z ±10.
    const box = stepBox(step)
    expect(box.min[1]).toBeCloseTo(0, 6)
    expect(box.max[1]).toBeCloseTo(10, 6)
    expect(box.min[2]).toBeCloseTo(-10, 6)
    expect(box.max[2]).toBeCloseTo(10, 6)
    expect(box.max[0]).toBeCloseTo(20, 6)

    // The fillet's edges: four on the top, each selected at its middle,
    // turned — the top at ScanRuler Z 10 is SolidWorks Y 0.01.
    const round = macro.slice(macro.indexOf("' Round\r\n"))
    const picks = [...round.slice(0, round.indexOf('Done')).matchAll(/SelEdge\(([^,]+), ([^,]+), ([^,]+),/g)]
    expect(picks.length).toBe(4)
    for (const p of picks) expect(Number(p[2])).toBeCloseTo(0.01, 9)
    expect(round).toContain('FeatureFillet3(195, 0.001,')

    // The volume the macro holds the part against is the body's.
    const bodies = useReverse.getState().bodies
    expect(bodies.length).toBe(1)
    expect(macro).toContain(`Abs(v - ${lit(bodies[0].volume)})`)
  })

  it('reads the turned file back as the bodies turned alike, its volume kept', async () => {
    await run('reverse.feature.add', {
      features: [
        { kind: 'sketch', name: 'Bar section', plane: { kind: 'world', axis: 'y' }, sketch: { shapes: [{ kind: 'rectangle', id: 1, center: [5, 15], size: [10, 30], fixed: true }] } },
        { kind: 'extrude', name: 'Bar', sketchId: 'Bar section', extent: { kind: 'distance', from: 0, to: 20 }, op: 'new' },
      ],
      detail: 'none',
    })
    const body = useReverse.getState().bodies[0]
    const { check } = await session.client()!.exportStepChecked([body.id], [{ name: body.name }], true, solidWorksMatrix(true))
    expect(check?.ok).toBe(true)
    const [inMemory, inFile] = check!.bodies[0].volume as unknown as [number, number]
    expect(inFile).toBeCloseTo(inMemory, 3)
    expect(inFile).toBeCloseTo(body.volume, 3)
  })
})
