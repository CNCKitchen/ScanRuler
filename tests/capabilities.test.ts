// SPDX-License-Identifier: AGPL-3.0-only
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { WorkerRequest, WorkerResponse } from '../src/core/workerProtocol'
import { CLOUD_REFUSAL, OP_CAPS, refusesOnCloud } from '../src/core/capabilities'
import { buildMeshGraph } from '../src/core/geometry/buildGraph'
import { buildPointGraph } from '../src/core/geometry/buildPointGraph'
import { blockWithBoreCloud, planeCloud, writePlyCloud } from './cloudFixtures'
import { boxMesh } from './helpers'

// The request types as the protocol's union spells them.
const protocolTypes = (): string[] => {
  const src = readFileSync(new URL('../src/core/workerProtocol.ts', import.meta.url), 'utf8')
  const union = src.slice(src.indexOf('export type WorkerRequest'), src.indexOf('export type WorkerResponse'))
  return [...new Set([...union.matchAll(/[{\s]type: '([a-z-]+)'/g)].map((m) => m[1]))].sort()
}

type Req = WorkerRequest extends infer R ? (R extends { requestId: number } ? Omit<R, 'requestId'> : never) : never
const ID = { r: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0] } as never
const frame = { origin: [0, 0, 0], normal: [0, 0, 1], basisU: [1, 0, 0], basisV: [0, 1, 0] } as never
const NEEDS: Record<string, Req> = {
  'deviate-reference': { type: 'deviate-reference', transform: ID, facingDeg: null, spacing: 1 },
  'deviate-volume': { type: 'deviate-volume', transform: ID, tolerance: 0.1 },
  thickness: { type: 'thickness', method: 'ray', coneRays: 1, coneAngleDeg: 0, normalDeviationDeg: null, maxThickness: 50 },
  centroid: { type: 'centroid' },
  symmetry: { type: 'symmetry', seed: null },
  curvature: { type: 'curvature' },
  'scan-qa': { type: 'scan-qa', sample: 100, rims: 3 },
  'scan-rim': { type: 'scan-rim', index: 0 },
  'closed-shells': { type: 'closed-shells', which: 'scan' },
  'pre-deform-plan': { type: 'pre-deform-plan', maxEdge: 1 },
  'pre-deform': { type: 'pre-deform', values: new Float32Array(0), directions: new Int8Array(0), maxDistance: 1, smoothing: 0, transform: ID } as never,
}

// Ops meant to succeed on the 12-triangle box, replying `<op>-ok`.
const OK_ON_BOX = ['section', 'shadow', 'centroid', 'curvature', 'heights', 'scan-qa', 'thickness']

const plyMesh = (): ArrayBuffer => {
  const p = boxMesh(10, 2)
  const n = p.length / 3
  const rows = ['ply', 'format ascii 1.0', `element vertex ${n}`, 'property float x', 'property float y', 'property float z',
    `element face ${n / 3}`, 'property list uchar int vertex_indices', 'end_header']
  for (let i = 0; i < n; i++) rows.push(`${p[3 * i]} ${p[3 * i + 1]} ${p[3 * i + 2]}`)
  for (let f = 0; f < n / 3; f++) rows.push(`3 ${3 * f} ${3 * f + 1} ${3 * f + 2}`)
  return new TextEncoder().encode(rows.join('\n') + '\n').buffer as ArrayBuffer
}
const cloudPly = (): ArrayBuffer => writePlyCloud(planeCloud({ size: 5, step: 1 }), 'binary_little_endian')

describe('capabilities', () => {
  it('every worker request type is classified', () => {
    const types = protocolTypes()
    expect(types.length).toBeGreaterThan(30)
    expect(Object.keys(OP_CAPS).sort()).toEqual(types)
  })

  it('refusesOnCloud: only a cloud graph and a triangle op', () => {
    const c = planeCloud({ size: 3, step: 1 })
    const cloud = buildPointGraph({ kind: 'cloud', positions: c.positions, normals: c.normals })
    const mesh = buildMeshGraph({ kind: 'indexed', positions: Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0]), indices: Uint32Array.from([0, 1, 2]) })
    expect(refusesOnCloud('thickness', cloud)).toBe(CLOUD_REFUSAL)
    expect(refusesOnCloud('thickness', mesh)).toBeNull()
    expect(refusesOnCloud('thickness', null)).toBeNull()
    // Read off the points themselves (shadowCloud, cloudFirstHits).
    expect(refusesOnCloud('shadow', cloud)).toBeNull()
    expect(refusesOnCloud('heights', cloud)).toBeNull()
    expect(refusesOnCloud('section', cloud)).toBeNull()
    expect(refusesOnCloud('bounds', cloud)).toBeNull()
    expect(CLOUD_REFUSAL).toBe('Needs a mesh — this scan is a point cloud. Use Mesh this cloud (on the scan’s card, or mesh.mesh_cloud), or mesh it in your scanner software and open the mesh.')
  })
})

describe('worker gate', () => {
  let replies: WorkerResponse[]
  let scope: { onmessage: ((e: { data: WorkerRequest }) => void) | null; postMessage: (m: WorkerResponse) => void }
  const send = (m: Req, id: number): WorkerResponse => {
    replies.length = 0
    scope.onmessage!({ data: { ...m, requestId: id } as WorkerRequest })
    return replies.filter((r) => 'requestId' in r && r.requestId === id).at(-1)!
  }
  const load = (name: string, buffer: ArrayBuffer): void => {
    const r = send({ type: 'load', name, buffer, crease: { mode: 'on', angleDeg: 30 } }, 1)
    if (r.type !== 'loaded') throw new Error(JSON.stringify(r))
  }
  beforeEach(async () => {
    replies = []
    scope = { onmessage: null, postMessage: (msg) => replies.push(msg) }
    vi.stubGlobal('self', scope)
    vi.resetModules()
    await import('../src/core/meshWorker')
  })
  afterEach(() => vi.unstubAllGlobals())

  it('each needsTriangles op refuses a cloud with CLOUD_REFUSAL', () => {
    const wanted = Object.keys(OP_CAPS).filter((k) => OP_CAPS[k as keyof typeof OP_CAPS].needsTriangles).sort()
    expect(Object.keys(NEEDS).sort()).toEqual(wanted)
    load('cloud.ply', cloudPly())
    let id = 10
    for (const [op, req] of Object.entries(NEEDS)) {
      expect(send(req, ++id), op).toMatchObject({ type: 'error', message: CLOUD_REFUSAL })
    }
  })

  it('a cloud still takes the ops that need no triangles; the reference shells are not refused', () => {
    load('cloud.ply', cloudPly())
    expect(send({ type: 'bounds' }, 2).type).toBe('bounds-ok')
    expect(send({ type: 'nearest', vertex: 0 }, 4)).toMatchObject({ type: 'nearest-ok', result: { vertex: 0, triangle: null } })
    expect(send({ type: 'plane-region', vertices: new Uint32Array([0, 1, 2]) }, 5).type).toBe('plane-region-ok')
    expect(send({ type: 'section', origin: [0, 0, 0], normal: [1, 0, 0], minLength: 0 }, 6).type).toBe('section-ok')
    expect(send({ type: 'closed-shells', which: 'nominal' }, 3)).toMatchObject({ type: 'error', message: 'No model loaded.' })
  })

  it('segment and auto-align run on a cloud', () => {
    load('block.ply', writePlyCloud(blockWithBoreCloud({ size: [60, 40, 20], boreRadius: 5, step: 2 }), 'binary_little_endian'))
    const seg = send({ type: 'segment', options: { minArea: 20, maxRms: 0.05, maxDeg: 15 } }, 5)
    expect(seg.type).toBe('segment-ok')
    expect(send({ type: 'auto-align' }, 6).type).toBe('auto-align-ok')
  })

  it('the same ops still run on a small mesh', () => {
    load('box.ply', plyMesh())
    let id = 100
    for (const [op, req] of Object.entries(NEEDS)) {
      const r = send(req, ++id)
      expect(r, op).toBeDefined()
      if (r.type === 'error') expect(r.message, op).not.toMatch(/point cloud/)
      if (OK_ON_BOX.includes(op)) expect(r.type, `${op}: ${r.type === 'error' ? r.message : r.type}`).toBe(op === 'shadow' ? 'section-ok' : `${op}-ok`)
    }
    expect(send({ type: 'section', origin: [0, 0, 0], normal: [0, 0, 1], minLength: 0 }, 99).type).toBe('section-ok')
    // Taken on clouds since, and still read off the triangles on a mesh.
    expect(send({ type: 'shadow', frame, tolerance: 0.1, play: 0, smoothDeg: 0 }, 93).type).toBe('section-ok')
    expect(send({ type: 'heights', grid: { origin: [-6, -6, 10], dir: [0, 0, -1], u: [1, 0, 0], v: [0, 1, 0], cell: 3, cols: 4, rows: 4, far: 30 } as never }, 92).type).toBe('heights-ok')
    expect(send({ type: 'nearest', vertex: 0 }, 98).type).toBe('nearest-ok')
    expect(send({ type: 'plane-region', vertices: new Uint32Array([0, 1, 2]) }, 96).type).toBe('plane-region-ok')
    expect(send({ type: 'centroid' }, 97).type).toBe('centroid-ok')
    // Taken on clouds too, and still run on a mesh.
    expect(send({ type: 'segment', options: { minArea: 5, maxRms: 0.05, maxDeg: 15 } }, 95).type).toBe('segment-ok')
    expect(send({ type: 'auto-align' }, 94).type).toBe('auto-align-ok')
  })
})

describe('surfaceOf', () => {
  afterEach(() => {
    vi.doUnmock('../src/core/workerPlugins')
    vi.unstubAllGlobals()
  })

  it('surfaceOf on a cloud throws CLOUD_REFUSAL', async () => {
    const replies: WorkerResponse[] = []
    const scope = { onmessage: null as ((e: { data: WorkerRequest }) => void) | null, postMessage: (m: WorkerResponse) => replies.push(m) }
    vi.stubGlobal('self', scope)
    vi.resetModules()
    vi.doMock('../src/core/workerPlugins', () => ({
      workerPlugins: [{
        id: 'probe',
        handle: (_op: string, _payload: unknown, ctx: { scan(): never; surfaceOf(g: never, why: string): unknown }) => {
          ctx.surfaceOf(ctx.scan(), 'probe')
          return { result: null }
        },
      }],
    }))
    await import('../src/core/meshWorker')
    scope.onmessage!({ data: { type: 'load', requestId: 1, name: 'cloud.ply', buffer: cloudPly(), crease: { mode: 'on', angleDeg: 30 } } })
    replies.length = 0
    scope.onmessage!({ data: { type: 'plugin', requestId: 2, plugin: 'probe', op: 'x', payload: null } })
    expect(replies.at(-1)).toMatchObject({ type: 'error', message: CLOUD_REFUSAL })
  })
})

describe('plugin gate', () => {
  afterEach(() => {
    vi.doUnmock('../src/core/workerPlugins')
    vi.unstubAllGlobals()
  })
  const setup = async () => {
    const replies: WorkerResponse[] = []
    const scope = { onmessage: null as ((e: { data: WorkerRequest }) => void) | null, postMessage: (m: WorkerResponse) => replies.push(m) }
    vi.stubGlobal('self', scope)
    vi.resetModules()
    const handle = () => ({ result: 'ran' })
    vi.doMock('../src/core/workerPlugins', () => ({
      workerPlugins: [{ id: 'plain', handle }, { id: 'cloudy', acceptsClouds: true, handle }, { id: 'some', acceptsClouds: (op: string) => op === 'x', handle }],
    }))
    await import('../src/core/meshWorker')
    const ask = (plugin: string, id: number, op = 'x') => {
      replies.length = 0
      scope.onmessage!({ data: { type: 'plugin', requestId: id, plugin, op, payload: null } })
      return replies.at(-1)
    }
    const load = (buffer: ArrayBuffer) => scope.onmessage!({ data: { type: 'load', requestId: 1, name: 'a.ply', buffer, crease: { mode: 'on', angleDeg: 30 } } })
    return { ask, load }
  }

  it('a plugin without acceptsClouds is refused on a cloud and runs on a mesh', async () => {
    const { ask, load } = await setup()
    load(cloudPly())
    expect(ask('plain', 2)).toMatchObject({ type: 'error', message: CLOUD_REFUSAL })
    load(plyMesh())
    expect(ask('plain', 3)).toMatchObject({ type: 'plugin-ok', result: 'ran' })
  })

  it('a plugin with acceptsClouds runs on a cloud', async () => {
    const { ask, load } = await setup()
    load(cloudPly())
    expect(ask('cloudy', 2)).toMatchObject({ type: 'plugin-ok', result: 'ran' })
  })

  it('a plugin that accepts clouds for some ops runs those and is refused the rest', async () => {
    const { ask, load } = await setup()
    load(cloudPly())
    expect(ask('some', 2, 'x')).toMatchObject({ type: 'plugin-ok', result: 'ran' })
    expect(ask('some', 3, 'y')).toMatchObject({ type: 'error', message: CLOUD_REFUSAL })
  })
})
