// SPDX-License-Identifier: AGPL-3.0-only
// The workspace through its commands alone, as an agent drives it: a cube
// scanned with a speck beside it cleaned up — the speck off, the top face
// deleted and the hole filled again, cut, expanded and hollowed, a step of
// the history each — every step walked back, and the copy taken into use;
// then a body trimmed to a block's top, a peg taken out of it and the block
// reduced. The mesh worker runs in this thread under the app's own headless
// session (tests/commandKit.ts).
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ManifoldToplevel } from 'manifold-3d'
import { listCommands } from '../../../src/commands/registry'
import { SCHEMA_BUDGET, schemaWeight } from '../../../src/commands/schema'
import { buildMeshGraph } from '../../../src/core/geometry/buildGraph'
import { offerSolids } from '../../../src/app/solids'
import { useHistory } from '../../../src/state/historyStore'
import { useShell } from '../../../src/state/shellStore'
import { useStore } from '../../../src/state/store'
import { boxMesh } from '../../../tests/helpers'
import { refused, run, startHeadless, stlBytes, undoLabels, type Headless } from '../../../tests/commandKit'
import { createMeshToolsSession, installMeshToolsSession } from '../app/meshToolsSession'
import { reductionApplied, useMeshTools } from '../state/meshStore'
import plugin from '../plugin'

// Kernel builds and real-scan fits run long, and longer on a slow machine.
vi.setConfig({ testTimeout: 180_000 })

// The worker loads Manifold's WebAssembly from the address the page serves
// it at; under Node, Manifold finds it beside itself.
vi.mock('../core/manifold', async () => {
  const { default: Module } = await import('manifold-3d')
  let loading: Promise<ManifoldToplevel> | null = null
  return {
    loadManifold: () =>
      (loading ??= Module().then((wasm) => {
        wasm.setup()
        return wasm
      })),
  }
})

type Vec3 = [number, number, number]
interface Figures { working: string; vertices: number; triangles: number; bounds: { min: Vec3; max: Vec3 }; open: number; bad: number; volume: number | null; edits: string[] }
interface EditAnswer { edit: { kind: string; text: string }; status: string; report: Record<string, number>; mesh: Figures }

/** A box from `min` to `max` as a triangle soup, `grid` triangles' pairs a
 *  side. */
function cuboid(min: Vec3, max: Vec3, grid = 8): Float32Array {
  const unit = boxMesh(2, grid)
  const out = new Float32Array(unit.length)
  for (let i = 0; i < unit.length; i++) {
    const k = i % 3
    out[i] = min[k] + ((unit[i] + 1) / 2) * (max[k] - min[k])
  }
  return out
}

const joined = (...soups: Float32Array[]): Float32Array => {
  const out = new Float32Array(soups.reduce((n, s) => n + s.length, 0))
  let at = 0
  for (const s of soups) {
    out.set(s, at)
    at += s.length
  }
  return out
}

/** A solid offered as another workspace offers its bodies. */
function offer(...solids: { key: string; name: string; soup: Float32Array }[]) {
  offerSolids(
    'test',
    solids.map((s) => ({
      key: s.key,
      name: s.name,
      source: 'Test',
      version: 1,
      mesh: async () => {
        const g = buildMeshGraph({ kind: 'soup', positions: s.soup })
        return { positions: g.positions, indices: g.indices }
      },
    })),
  )
}

let headless: Headless
const stops: (() => void)[] = []

beforeAll(async () => {
  plugin.install?.()
  headless = await startHeadless()
  const s = headless.session
  const session = createMeshToolsSession({
    clientRef: s.clientRef,
    sceneRef: { current: null },
    sources: s.sources,
    imports: s.imports,
    swapScan: s.swap.swapScan,
    remapScan: s.swap.remapScan,
    remeasureScan: s.swap.remeasureScan,
  })
  stops.push(installMeshToolsSession(session), session.watch())
}, 120_000)
afterAll(() => {
  for (const stop of stops) stop()
  offerSolids('test', [])
  headless.stop()
})
beforeEach(() => {
  offerSolids('test', [])
  useMeshTools.setState({ editing: false })
})

const open = (name: string, soup: Float32Array) => run('scan.open', { bytes: stlBytes(soup), name, discard: true })

describe('cleaning a scan up through the commands', () => {
  it('refuses with no scan, and lists every command within the schema budget', async () => {
    expect((await refused('mesh.cut', { plane: 'XY', offset: 0, keep: 'plus' })).code).toBe('no_scan')
    expect((await refused('mesh.inspect')).code).toBe('no_scan')
    const mesh = listCommands().filter((c) => c.name.startsWith('mesh.'))
    expect(mesh.map((c) => c.name)).toEqual(
      expect.arrayContaining(['mesh.parts', 'mesh.inspect', 'mesh.find_patterns', 'mesh.magic_extend', 'mesh.remove_islands', 'mesh.delete_marked', 'mesh.flip_normals', 'mesh.cut', 'mesh.fill_holes', 'mesh.find_bores', 'mesh.resize_bore', 'mesh.smooth', 'mesh.densify', 'mesh.offset', 'mesh.boolean', 'mesh.shell', 'mesh.wrap', 'mesh.apply_wrap', 'mesh.reduce', 'mesh.trim', 'mesh.use_edited', 'mesh.discard_edited', 'mesh.export']),
    )
    for (const c of mesh) {
      const w = schemaWeight(c.input)
      expect(w.bytes, c.name).toBeLessThanOrEqual(SCHEMA_BUDGET.bytes)
      expect(w.depth, c.name).toBeLessThanOrEqual(SCHEMA_BUDGET.depth)
    }
  })

  it('takes a speck off, deletes the top face, fills it, cuts, expands and hollows — a step each, all undone', async () => {
    await open('cube.stl', joined(cuboid([-10, -10, -10], [10, 10, 10], 10), cuboid([30, 0, 0], [30.5, 0.5, 0.5], 1)))
    useHistory.setState({ past: [], future: [] })
    const cubeTriangles = 6 * 10 * 10 * 2

    const seen = await run<{ working: string; open: number; volume: number; islands: { pieces: number; islands: number; centres: Vec3[] } }>('mesh.inspect', { pieceSize: 2 })
    expect(seen.working).toBe('scan')
    expect(seen.open).toBe(0)
    expect(seen.islands).toMatchObject({ pieces: 2, islands: 1 })
    expect(seen.islands.centres[0][0]).toBeCloseTo(30.25, 2)

    const islands = await run<EditAnswer>('mesh.remove_islands', { size: 2 })
    expect(islands.edit.kind).toBe('pieces')
    expect(islands.mesh).toMatchObject({ working: 'edited copy', triangles: cubeTriangles, open: 0 })
    expect(islands.mesh.volume).toBeCloseTo(8000, 0)

    // The top face by a box and the direction it faces: the rim's corners
    // face along the sides too, so the triangles touching it stay.
    const top = await run<EditAnswer>('mesh.delete_marked', { region: { box: { min: [-11, -11, 9.5], max: [11, 11, 11] }, facing: [0, 0, 1] } })
    expect(top.edit.kind).toBe('delete')
    expect(top.report.triangles).toBeGreaterThan(100)
    expect(top.mesh.open).toBeGreaterThan(0)
    expect(top.mesh.volume).toBeNull()

    const holes = await run<{ holes: { holes: number; centres: Vec3[] } }>('mesh.inspect', { holeSize: 25 })
    expect(holes.holes.holes).toBe(1)
    expect(holes.holes.centres[0][2]).toBeCloseTo(10, 1)
    const filled = await run<EditAnswer>('mesh.fill_holes', { size: 25, patch: 'flat', at: [0, 0, 10] })
    expect(filled.mesh.open).toBe(0)
    expect(filled.mesh.volume).toBeCloseTo(8000, -1)

    const preview = await run<{ cuts: boolean; capped: number; open: number }>('mesh.cut_preview', { plane: 'XY', offset: 5, keep: 'minus' })
    expect(preview).toMatchObject({ cuts: true, capped: 1, open: 0 })
    const cut = await run<EditAnswer>('mesh.cut', { plane: 'XY', offset: 5, keep: 'minus' })
    expect(cut.mesh.bounds.max[2]).toBeCloseTo(5, 3)
    expect(cut.mesh.open).toBe(0)
    expect(cut.mesh.volume).toBeCloseTo(20 * 20 * 15, -1)

    const grown = await run<EditAnswer>('mesh.offset', { direction: 'expand', distance: 0.5 })
    expect(grown.mesh.bounds.min[0]).toBeCloseTo(-10.5, 2)
    expect(grown.mesh.bounds.max[2]).toBeCloseTo(5.5, 2)

    const hollow = await run<EditAnswer>('mesh.shell', { thickness: 2 })
    expect(hollow.edit.kind).toBe('shell')
    expect(hollow.report.cavities).toBe(1)
    // The cavity is the part 2 mm in all round: 17 × 17 × 12.
    expect(hollow.mesh.volume!).toBeCloseTo(21 * 21 * 16 - 17 * 17 * 12, -2)

    expect(undoLabels()).toEqual([
      'Agent: remove islands',
      'Agent: delete surface',
      'Agent: fill a hole',
      'Agent: cut at XY plane, Z 5 mm',
      'Agent: expand by 0.5 mm',
      'Agent: hollow',
    ])
    expect(useMeshTools.getState().pending.map((e) => e.kind)).toEqual(['pieces', 'delete', 'fill', 'cut', 'offset', 'shell'])

    // Back through every step to the scan as it was opened.
    const back: number[] = []
    for (let i = 0; i < 6; i++) {
      await run('history.undo')
      back.push(useMeshTools.getState().copyTriangles ?? -1)
    }
    expect(back.slice(0, 5)).toEqual([grown.mesh.triangles, cut.mesh.triangles, filled.mesh.triangles, top.mesh.triangles, islands.mesh.triangles])
    expect(back[5]).toBe(-1)
    expect((await run<Figures & { working: string }>('mesh.inspect')).working).toBe('scan')

    // Forward again to the expanded part, taken into use.
    for (let i = 0; i < 5; i++) await run('history.redo')
    expect(useMeshTools.getState().copyTriangles).toBe(grown.mesh.triangles)
    const file = await run<{ file: { name: string; bytes: Uint8Array } }>('mesh.export', { part: 'edited' })
    expect(file.file.name).toBe('cube-edited.stl')
    expect(file.file.bytes.length).toBe(84 + 50 * grown.mesh.triangles)
    const used = await run<{ scan: { triangles: number; edits: { kind: string }[] } }>('mesh.use_edited')
    expect(used.scan.triangles).toBe(grown.mesh.triangles)
    expect(used.scan.edits.map((e) => e.kind)).toEqual(['pieces', 'delete', 'fill', 'cut', 'offset'])
    expect(useMeshTools.getState().copyTriangles).toBeNull()
    expect(undoLabels().at(-1)).toBe('Agent: use the edited mesh for analysis')
  }, 120_000)

  it('densifies a CAD box of long triangles to an edge length, its volume and closure kept, one step', async () => {
    await open('cad.stl', cuboid([-10, -10, -10], [10, 10, 10], 1))
    useHistory.setState({ past: [], future: [] })
    const qa = await run<{ tessellation?: { sparse: boolean; densifyTo?: number } }>('scan.qa', { axis: 'z' })
    expect(qa.tessellation?.sparse).toBe(true)
    // A hundredth of the cube's 35 mm across, on a round number.
    const to = qa.tessellation!.densifyTo!
    expect(to).toBe(0.2)
    const dense = await run<EditAnswer>('mesh.densify', { maxEdge: to })
    expect(dense.edit).toMatchObject({ kind: 'densify', text: 'Densified to edges under 0.2 mm' })
    expect(dense.report.longest).toBeLessThanOrEqual(to + 1e-9)
    expect(dense.mesh).toMatchObject({ working: 'edited copy', open: 0, bad: 0 })
    expect(dense.mesh.triangles).toBeGreaterThan(6 * 2 * 100 * 100)
    expect(dense.mesh.volume).toBeCloseTo(8000, 3)
    expect(useMeshTools.getState().tool).toBe('densify')
    expect(undoLabels()).toEqual(['Agent: densify'])
  })

  it('finds a plate’s hole, opens it up to a new diameter and refuses one through the plate’s side, one step', async () => {
    const { default: Module } = await import('manifold-3d')
    const wasm = await Module()
    wasm.setup()
    const solid = wasm.Manifold.cube([40, 20, 6], true).translate([0, 0, 3]).subtract(wasm.Manifold.cylinder(10, 4, 4, 48).translate([0, 0, -2]))
    const g = solid.getMesh()
    const soup = new Float32Array(g.triVerts.length * 3)
    for (let i = 0; i < g.triVerts.length; i++) for (let k = 0; k < 3; k++) soup[i * 3 + k] = g.vertProperties[g.triVerts[i] * g.numProp + k]
    await open('plate.stl', soup)
    useHistory.setState({ past: [], future: [] })
    type Found = { bores: { kind: string; at: Vec3; diameter: number; length: number; sweep: number }[] }
    const found = await run<Found>('mesh.find_bores')
    expect(found.bores).toHaveLength(1)
    expect(found.bores[0]).toMatchObject({ kind: 'hole', diameter: expect.closeTo(8, 4), length: expect.closeTo(6, 4) })
    const at = found.bores[0].at
    expect(at[2]).toBeCloseTo(3, 4)
    const resized = await run<EditAnswer>('mesh.resize_bore', { at, diameter: 9 })
    expect(resized.edit).toMatchObject({ kind: 'bore', bore: 'hole', from: expect.closeTo(8, 4), to: 9 })
    expect(resized.edit.text).toMatch(/^Hole Ø8\.00 mm made Ø9\.00 mm$/)
    expect(resized.mesh).toMatchObject({ working: 'edited copy', open: 0, bad: 0 })
    // The 48-gon's area grows by its own share of π(R² − r²), through 6 mm.
    const ngon = (r: number) => 24 * r * r * Math.sin((2 * Math.PI) / 48)
    expect(resized.mesh.volume).toBeCloseTo(40 * 20 * 6 - ngon(4.5) * 6, 2)
    const again = await run<Found>('mesh.find_bores')
    expect(again.bores[0].diameter).toBeCloseTo(9, 4)
    // 6 mm of wall to the plate's long sides at 8 across: 25 runs through.
    const through = await refused('mesh.resize_bore', { at, diameter: 25 })
    expect(through.message).toMatch(/largest it can be made/)
    expect(useMeshTools.getState().tool).toBe('bore')
    expect(undoLabels()).toEqual(['Agent: resize a hole'])
    // The same hole cut out to 10 by a boolean: still a 48-gon, still closed.
    const cut = await run<EditAnswer>('mesh.resize_bore', { at, diameter: 10, mode: 'boolean' })
    expect(cut.edit).toMatchObject({ kind: 'bore', bore: 'hole', from: expect.closeTo(9, 4), to: 10, mode: 'boolean' })
    expect(cut.edit.text).toMatch(/^Hole Ø9\.00 mm made Ø10\.00 mm by a boolean$/)
    expect(cut.mesh).toMatchObject({ open: 0, bad: 0 })
    expect(cut.mesh.volume).toBeCloseTo(40 * 20 * 6 - ngon(5) * 6, 2)
    expect(useMeshTools.getState().boreMode).toBe('boolean')
    expect((await run<Found>('mesh.find_bores')).bores[0].diameter).toBeCloseTo(10, 4)
    expect(undoLabels()).toEqual(['Agent: resize a hole', 'Agent: resize a hole'])
  })

  it('flips a part inside-out and back, the whole of it and a face, a step each', async () => {
    await open('cube.stl', cuboid([-10, -10, -10], [10, 10, 10], 4))
    useHistory.setState({ past: [], future: [] })
    const triangles = 6 * 4 * 4 * 2

    const all = await run<EditAnswer>('mesh.flip_normals', {})
    expect(all.edit).toMatchObject({ kind: 'flip', text: 'Flipped the normals' })
    expect(all.report.triangles).toBe(triangles)
    expect(all.mesh).toMatchObject({ working: 'edited copy', triangles, open: 0, bad: 0 })
    expect(all.mesh.volume).toBeCloseTo(-8000, 0)
    expect(useMeshTools.getState().tool).toBe('flip')

    // The top face by the way it faces now — down, the part inside-out —
    // turned back alone.
    const top = await run<EditAnswer>('mesh.flip_normals', { region: { box: { min: [-11, -11, 9.5], max: [11, 11, 11] }, facing: [0, 0, -1] } })
    expect(top.edit).toMatchObject({ kind: 'flip', text: 'Flipped the normals of a marked region' })
    expect(top.report.triangles).toBeGreaterThan(0)
    expect(top.report.triangles).toBeLessThan(4 * 4 * 2)
    expect(top.mesh.triangles).toBe(triangles)

    expect(undoLabels()).toEqual(['Agent: flip the normals', 'Agent: flip the normals of a region'])
    await run('history.undo')
    expect((await run<Figures>('mesh.inspect')).volume).toBeCloseTo(-8000, 0)
    await run('history.undo')
    const back = await run<Figures>('mesh.inspect')
    expect(back.working).toBe('scan')
    expect(back.volume).toBeCloseTo(8000, 0)
  })

  it('mirrors a part across a plane, and makes one symmetric, a step each', async () => {
    await open('block.stl', cuboid([0, -10, -10], [20, 10, 10], 4))
    useHistory.setState({ past: [], future: [] })

    const whole = await run<EditAnswer>('mesh.mirror', { plane: 'YZ', offset: 0 })
    expect(whole.edit).toMatchObject({ kind: 'mirror', text: 'Mirrored across YZ plane, X 0 mm' })
    expect(whole.mesh.bounds.min[0]).toBeCloseTo(-20, 3)
    expect(whole.mesh.bounds.max[0]).toBeCloseTo(0, 3)
    // Still facing out.
    expect(whole.mesh.volume).toBeCloseTo(8000, 0)
    expect(useMeshTools.getState().tool).toBe('mirror')

    // The side from x −20 to −5 kept, and mirrored onto the rest: −20 to 10.
    const sym = await run<EditAnswer>('mesh.mirror', { plane: 'YZ', offset: -5, mode: 'symmetric', keep: 'minus' })
    expect(sym.edit).toMatchObject({ kind: 'mirror', text: 'Made symmetric about YZ plane, X -5 mm' })
    expect(sym.mesh).toMatchObject({ open: 0, bad: 0 })
    expect(sym.mesh.bounds.min[0]).toBeCloseTo(-20, 3)
    expect(sym.mesh.bounds.max[0]).toBeCloseTo(10, 3)
    expect(sym.mesh.volume).toBeCloseTo(30 * 20 * 20, 0)

    expect(undoLabels()).toEqual(['Agent: mirror across YZ plane, X 0 mm', 'Agent: make symmetric about YZ plane, X -5 mm'])
    expect(useMeshTools.getState().pending.map((e) => e.kind)).toEqual(['mirror', 'mirror'])
    await run('history.undo')
    await run('history.undo')
    expect((await run<Figures>('mesh.inspect')).working).toBe('scan')
  })

  it('stretches a part at a cut and shortens it again, a step each, and says first what it would do', async () => {
    await open('block.stl', cuboid([0, -10, -10], [20, 10, 10], 4))
    useHistory.setState({ past: [], future: [] })

    // Asked without a place: through the middle — and nothing is changed for
    // asking.
    const seen = await run<{ report: { at: number; newExtent: { min: number; max: number } }; outOfRound: string[] }>('mesh.stretch', {
      along: 'X',
      amount: 4,
      preview: true,
    })
    expect(seen.report.at).toBe(10)
    expect(seen.report.newExtent.max).toBeCloseTo(24, 4)
    expect(seen.outOfRound).toEqual([])
    expect(undoLabels()).toEqual([])
    expect((await run<Figures>('mesh.inspect')).working).toBe('scan')

    // Cut at 5 and 4 put in: the far end out by 4, every cross-section
    // 20 × 20.
    const longer = await run<EditAnswer>('mesh.stretch', { along: 'X', at: 5, amount: 4 })
    expect(longer.edit).toMatchObject({ kind: 'stretch', text: 'Put 4 mm in at X 5 mm' })
    expect(longer.mesh).toMatchObject({ working: 'edited copy', open: 0, bad: 0 })
    expect(longer.mesh.bounds.min[0]).toBeCloseTo(0, 3)
    expect(longer.mesh.bounds.max[0]).toBeCloseTo(24, 3)
    expect(longer.mesh.volume).toBeCloseTo(24 * 20 * 20, 0)
    expect(useMeshTools.getState()).toMatchObject({ tool: 'stretch', stretchAmount: 0, stretchAt: 5 })

    // 6 taken out past 12: back to 18 long, closed.
    const shorter = await run<EditAnswer>('mesh.stretch', { along: 'x', at: 12, amount: -6 })
    expect(shorter.edit.text).toBe('Took 6 mm out at X 12 mm')
    expect(shorter.mesh).toMatchObject({ open: 0, bad: 0 })
    expect(shorter.mesh.bounds.max[0]).toBeCloseTo(18, 3)
    expect(shorter.mesh.volume).toBeCloseTo(18 * 20 * 20, 0)

    // A cut off the part is refused, and leaves no step.
    expect((await refused('mesh.stretch', { along: 'X', at: 40, amount: 1 })).code).toBe('invalid_input')

    expect(undoLabels()).toEqual(['Agent: stretch along X', 'Agent: stretch along X'])
    expect(useMeshTools.getState().pending.map((e) => e.kind)).toEqual(['stretch', 'stretch'])
    await run('history.undo')
    await run('history.undo')
    expect((await run<Figures>('mesh.inspect')).working).toBe('scan')
  })

  it('finds the unit a block of bores repeats, puts two in and takes one out, a step each', async () => {
    // A block 104 long with four columns of three blind bores, 24 apart.
    const { default: Module } = await import('manifold-3d')
    const wasm = await Module()
    wasm.setup()
    const bores = []
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) bores.push(wasm.Manifold.cylinder(36, 9, 9, 32).translate([16 + 24 * i, 15 + 22 * j, 5]))
    const block = wasm.Manifold.cube([104, 74, 40]).subtract(wasm.Manifold.union(bores))
    const mesh = block.getMesh()
    const soup = new Float32Array(mesh.triVerts.length * 3)
    mesh.triVerts.forEach((v, i) => soup.set(mesh.vertProperties.subarray(v * mesh.numProp, v * mesh.numProp + 3), i * 3))
    await open('bores.stl', soup)
    useHistory.setState({ past: [], future: [] })

    const seen = await run<{ searched: string[]; found: { along: string; pitch: number; units: number; cut: number; validCuts: [number, number][]; mostRemovable: number }[] }>('mesh.find_patterns')
    expect(seen.searched.slice(0, 3)).toEqual(['X', 'Y', 'Z'])
    expect(seen.found.map((f) => f.along)).toEqual(['X', 'Y'])
    expect(seen.found[0]).toMatchObject({ units: 4, mostRemovable: 3 })
    expect(seen.found[0].pitch).toBeCloseTo(24, 2)

    // Asked first: nothing changes.
    const asked = await run<{ report: { newExtent: { min: number; max: number }; volumeBefore: number; volumeAfter: number } }>('mesh.magic_extend', { count: 2, preview: true })
    expect(asked.report.newExtent.max - asked.report.newExtent.min).toBeCloseTo(152, 3)
    expect(undoLabels()).toEqual([])

    const longer = await run<EditAnswer>('mesh.magic_extend', { along: 'x', count: 2 })
    expect(longer.edit).toMatchObject({ kind: 'pattern', text: '+2 units along X (24 mm pitch)' })
    expect(longer.mesh).toMatchObject({ working: 'edited copy', open: 0, bad: 0 })
    expect(longer.mesh.bounds.max[0] - longer.mesh.bounds.min[0]).toBeCloseTo(152, 3)
    expect(longer.mesh.volume).toBeCloseTo(asked.report.volumeAfter, 0)
    // The units in, the tool is put down.
    expect(useMeshTools.getState()).toMatchObject({ tool: null, patternCount: 0 })

    // A cut where the part is not the same a pitch on is refused, with the
    // nearest place it can go; so is taking out more than there is.
    const off = await refused('mesh.magic_extend', { count: 1, at: 145 })
    expect(off.code).toBe('invalid_input')
    expect(off.message).toMatch(/nearest place it can go is/)
    expect((await refused('mesh.magic_extend', { count: -6 })).code).toBe('invalid_input')
    expect((await refused('mesh.magic_extend', { along: 'Z', count: 1 })).code).toBe('invalid_input')

    const shorter = await run<EditAnswer>('mesh.magic_extend', { count: -1 })
    expect(shorter.edit.text).toBe('−1 unit along X (24 mm pitch)')
    expect(shorter.mesh).toMatchObject({ open: 0, bad: 0 })
    expect(shorter.mesh.bounds.max[0] - shorter.mesh.bounds.min[0]).toBeCloseTo(128, 3)

    expect(undoLabels()).toEqual(['Agent: magic extend along X', 'Agent: magic extend along X'])
    expect(useMeshTools.getState().pending.map((e) => e.kind)).toEqual(['pattern', 'pattern'])
    await run('history.undo')
    await run('history.undo')
    expect((await run<Figures>('mesh.inspect')).working).toBe('scan')
  })

  it('refuses what the panel would not do, and leaves the settings as they were when an edit fails', async () => {
    await open('box.stl', cuboid([-10, -10, -10], [10, 10, 10], 6))
    useHistory.setState({ past: [], future: [] })
    const holeSize = useMeshTools.getState().holeSize

    // A closed box has no hole: the fill fails, its size goes back, and no
    // step is left.
    const none = await refused('mesh.fill_holes', { size: 3 })
    expect(none.code).toBe('failed')
    expect(none.message).toMatch(/No hole/)
    expect(useMeshTools.getState().holeSize).toBe(holeSize)
    expect(undoLabels()).toEqual([])

    expect((await refused('mesh.delete_marked', { region: { box: { min: [50, 50, 50], max: [60, 60, 60] } } })).code).toBe('invalid_input')
    expect((await refused('mesh.delete_marked', { region: { box: { min: [0, 0, 0], max: [1, 1, 1] }, sphere: { center: [0, 0, 0], radius: 1 } } })).code).toBe('invalid_input')
    expect((await refused('mesh.delete_marked', { region: 'marked' })).code).toBe('unavailable')
    // A vertex number past 32 bits is refused, not wrapped onto vertex 1.
    expect((await refused('mesh.delete_marked', { region: { vertices: [2 ** 32 + 1] } })).code).toBe('invalid_input')
    expect(undoLabels()).toEqual([])
    expect((await refused('mesh.mark', { region: { sphere: { center: [0, 0, 10], radius: 3 } } })).code).toBe('unavailable')
    expect((await refused('mesh.boolean', { op: 'subtract', solids: ['Peg'] })).code).toBe('not_found')
    expect((await refused('mesh.cut', { plane: 'Plane 9', offset: 0, keep: 'plus' })).code).toBe('not_found')
    expect((await refused('mesh.use_edited')).code).toBe('invalid_state')
    expect((await refused('mesh.export', { part: 'reduced' })).code).toBe('unavailable')
    expect((await refused('mesh.shell', { mode: 'thicken' })).code).toBe('invalid_state')

    // Open, a boolean is refused; closed but for a small hole, a hollow asks
    // for it to be filled first.
    await run('mesh.delete_marked', { region: { sphere: { center: [0, 0, 10], radius: 5 }, facing: [0, 0, 1] } })
    useMeshTools.getState().setHoleSize(10)
    offer({ key: 'test:peg', name: 'Peg', soup: cuboid([-3, -3, -12], [3, 3, 12], 4) })
    const openMesh = await refused('mesh.boolean', { op: 'subtract', solids: ['Peg'] })
    expect(openMesh.code).toBe('invalid_state')
    expect(openMesh.message).toMatch(/fill_holes/)
    const holes = await refused('mesh.shell', { thickness: 1 })
    expect(holes.code).toBe('invalid_state')
    expect(holes.message).toMatch(/fill_holes/)

    // Busy while an edit is in flight.
    useMeshTools.setState({ editing: true })
    expect((await refused('mesh.fill_holes')).code).toBe('busy')
    useMeshTools.setState({ editing: false })

    // The discard is a step, and its undo brings the copy back.
    const copy = useMeshTools.getState().copyTriangles
    const gone = await run<{ mesh: Figures }>('mesh.discard_edited')
    expect(gone.mesh.working).toBe('scan')
    await run('history.undo')
    expect(useMeshTools.getState().copyTriangles).toBe(copy)
  }, 60_000)
})

describe('what the viewport shows', () => {
  it('shows and hides the parts without a step of the history, and colours only a copy there is', async () => {
    await open('cube.stl', cuboid([-10, -10, -10], [10, 10, 10], 4))
    useHistory.setState({ past: [], future: [] })
    expect((await refused('mesh.show', { deviation: true })).code).toBe('invalid_state')
    expect((await refused('mesh.show', { bodies: ['Nothing'] })).code).toBe('not_found')
    type Shown = { shown: { scan: boolean; reduced: boolean; piece: boolean; bodies: string[] }; deviation: boolean; workspace: string; back?: string; note?: string }
    // From another workspace it says it put Mesh Tools on screen, and how
    // to go back; from its own, nothing of the kind.
    useShell.getState().setWorkspace('measure')
    const hidden = await run<Shown>('mesh.show', { scan: false })
    expect(hidden.workspace).toBe('mesh')
    expect(hidden.back).toBe('measure')
    expect(hidden.note).toMatch(/Mesh Tools is on screen in place of measure.*workspace\.set \{ workspace: "measure" \}/)
    expect(useShell.getState().workspace).toBe('mesh')
    expect(hidden.shown.scan).toBe(false)
    expect(useMeshTools.getState().shownScan).toBe(false)
    const back = await run<Shown>('mesh.show', { scan: true, bodies: [] })
    expect(back.shown).toMatchObject({ scan: true, bodies: [] })
    expect(back.back).toBeUndefined()
    expect(back.deviation).toBe(false)
    expect(useHistory.getState().past).toHaveLength(0)
  })
})

describe('beside the scan, and with solids', () => {
  it('trims a body to a block’s top, takes a peg out of it and reduces it', async () => {
    // Half a millimetre across, as a scan is: the break runs to within that
    // of the block's edges, where the cap overhangs it.
    await open('block.stl', cuboid([-10, -10, -10], [10, 10, 10], 40))
    useHistory.setState({ past: [], future: [] })
    offer(
      { key: 'test:cap', name: 'Cap', soup: cuboid([-10.2, -10.2, 8], [10.2, 10.2, 18], 6) },
      { key: 'test:peg', name: 'Peg', soup: cuboid([-3, -3, -12], [3, 3, 12], 4) },
    )
    const parts = await run<{ solids: { key: string; name: string }[]; piece: unknown }>('mesh.parts')
    expect(parts.solids.map((s) => s.name)).toEqual(['Cap', 'Peg'])
    expect(parts.piece).toBeNull()

    // The break is the block's top, 2 mm into the cap; the piece is the cap
    // above it.
    const trimmed = await run<{ piece: { body: string; volume: number; matingArea: number; gap: { median: number } } }>('mesh.trim', { body: 'Cap' })
    expect(trimmed.piece.body).toBe('Cap')
    expect(trimmed.piece.volume).toBeCloseTo(20.4 * 20.4 * 8, -1)
    expect(trimmed.piece.matingArea).toBeGreaterThan(390)
    expect(Math.abs(trimmed.piece.gap.median)).toBeLessThan(0.05)
    expect((await refused('mesh.export', { part: 'piece' })).code).toBe('unavailable')

    const peg = await run<EditAnswer>('mesh.boolean', { op: 'subtract', solids: ['test:peg'] })
    expect(peg.edit.kind).toBe('boolean')
    expect(peg.mesh.volume).toBeCloseTo(8000 - 6 * 6 * 20, -1)
    expect(peg.mesh.open).toBe(0)
    // The boolean puts its tool away, as the panel's does.
    expect(useMeshTools.getState().tool).toBeNull()
    // The piece was cut to the block before it.
    expect((await run<{ piece: unknown }>('mesh.parts')).piece).toBeNull()

    const reduced = await run<{ reduced: { triangles: number; fromTriangles: number; tolerance: number; held: boolean } }>('mesh.reduce', { tolerance: 0.02, maxTriangles: 5000 })
    expect(reduced.reduced.fromTriangles).toBe(peg.mesh.triangles)
    expect(reduced.reduced.triangles).toBeLessThan(peg.mesh.triangles)
    expect(reduced.reduced).toMatchObject({ tolerance: 0.02, held: true })
    expect(undoLabels()).toEqual(['Agent: trim Cap to the break', 'Agent: subtract Peg', 'Agent: reduce the mesh'])
  }, 120_000)
})

describe('a reduction applied', () => {
  type Reduced = { reduced: { triangles: number; fromTriangles: number; held: boolean } }

  it('is a preview until applied, then the edited copy: undone, and taken into use', async () => {
    await open('block.stl', cuboid([-10, -10, -10], [10, 10, 10], 20))
    useHistory.setState({ past: [], future: [] })
    const triangles = 6 * 20 * 20 * 2
    expect((await refused('mesh.apply_reduced')).code).toBe('invalid_state')
    const face = await run<{ element: { id: number; fit: { center: Vec3 } | null } }>('element.fit', { kind: 'plane', at: { point: [0, 0, 10] } })
    expect(face.element.fit!.center[2]).toBeCloseTo(10, 3)

    // The preview leaves the mesh as it is.
    const coarse = await run<Reduced>('mesh.reduce', { tolerance: 0.05 })
    expect(coarse.reduced.triangles).toBeLessThan(triangles)
    let seen = await run<Figures>('mesh.inspect')
    expect(seen).toMatchObject({ working: 'scan', triangles })

    // Applied, it is the copy; the reduction it was has gone from beside it.
    const applied = await run<EditAnswer>('mesh.apply_reduced')
    expect(applied.edit).toMatchObject({ kind: 'reduce', triangles: triangles - coarse.reduced.triangles })
    expect(applied.edit.text).toMatch(/Reduced to within 0\.05 mm/)
    expect(applied.mesh).toMatchObject({ working: 'edited copy', triangles: coarse.reduced.triangles, open: 0 })
    expect(applied.mesh.volume).toBeCloseTo(8000, 0)
    expect(useMeshTools.getState().report).toBeNull()
    expect(undoLabels().at(-1)).toBe('Agent: apply the reduction')
    expect((await refused('mesh.apply_reduced')).code).toBe('invalid_state')

    // The copy's numbering lines up with the map: every point the map keeps
    // is measured against the scan, none left grey.
    const measured = await run<{ deviation: { added: number; max: number } }>('mesh.inspect', { deviation: true })
    expect(measured.deviation.added).toBe(0)
    expect(measured.deviation.max).toBeLessThan(0.05)

    // Back to the whole mesh, and forward again.
    await run('history.undo')
    seen = await run<Figures>('mesh.inspect')
    expect(seen).toMatchObject({ working: 'scan', triangles })
    expect(useMeshTools.getState().pending).toEqual([])
    await run('history.redo')
    expect(useMeshTools.getState().copyTriangles).toBe(coarse.reduced.triangles)
    expect(useMeshTools.getState().pending.map((e) => e.kind)).toEqual(['reduce'])

    // Taken into use: the scan every workspace measures, the face fitted on it.
    const used = await run<{ scan: { triangles: number; edits: { kind: string }[] } }>('mesh.use_edited')
    expect(used.scan.triangles).toBe(coarse.reduced.triangles)
    expect(used.scan.edits.map((e) => e.kind)).toEqual(['reduce'])
    const refit = useStore.getState().elements.find((e) => e.id === face.element.id)
    expect((refit?.fit as { center: Vec3 } | null)?.center[2]).toBeCloseTo(10, 3)
    expect(reductionApplied(useMeshTools.getState())).toBe(true)
  }, 120_000)

  it('lands where the part now stands when it was aligned after the reduction', async () => {
    await open('block.stl', cuboid([-10, -10, -10], [10, 10, 10], 20))
    useHistory.setState({ past: [], future: [] })
    const top = await run<{ element: { id: number } }>('element.fit', { kind: 'plane', at: { point: [0, 0, 10] } })
    await run<Reduced>('mesh.reduce', { tolerance: 0.05 })
    await run('align.datum', { primary: { element: top.element.id } })
    const moved = await run<Figures>('mesh.inspect')
    expect(moved.working).toBe('scan')
    const applied = await run<EditAnswer>('mesh.apply_reduced')
    for (const k of [0, 1, 2]) {
      expect(applied.mesh.bounds.min[k]).toBeCloseTo(moved.bounds.min[k], 3)
      expect(applied.mesh.bounds.max[k]).toBeCloseTo(moved.bounds.max[k], 3)
    }
  }, 60_000)

  it('builds on the copy there is, and carries the scan’s numbering through both', async () => {
    await open('block.stl', joined(cuboid([-10, -10, -10], [10, 10, 10], 10), cuboid([30, 0, 0], [30.5, 0.5, 0.5], 1)))
    useHistory.setState({ past: [], future: [] })
    await run<EditAnswer>('mesh.remove_islands', { size: 2 })
    const reduced = await run<Reduced>('mesh.reduce', { tolerance: 0.05 })
    expect(reduced.reduced.fromTriangles).toBe(6 * 10 * 10 * 2)
    const applied = await run<EditAnswer>('mesh.apply_reduced')
    expect(useMeshTools.getState().pending.map((e) => e.kind)).toEqual(['pieces', 'reduce'])
    expect(applied.mesh.triangles).toBe(reduced.reduced.triangles)
    const measured = await run<{ deviation: { added: number } }>('mesh.inspect', { deviation: true })
    expect(measured.deviation.added).toBe(0)
    await run('history.undo')
    expect(useMeshTools.getState().pending.map((e) => e.kind)).toEqual(['pieces'])
    expect(useMeshTools.getState().copyTriangles).toBe(6 * 10 * 10 * 2)
  }, 60_000)
})

describe('a wrap', () => {
  type Wrapped = { wrap: { shells: number; triangles: number; fromTriangles: number; dropped: number; volume: number; volumeBefore: number | null; cell: number; bridgedArea: number } }

  it('is a preview until applied, then the edited copy: one closed shell, undone', async () => {
    // A box with a second box inside it, and a third overlapping it.
    const soup = joined(cuboid([-10, -10, -10], [10, 10, 10], 6), cuboid([-4, -4, -4], [4, 4, 4], 2), cuboid([5, 5, 5], [15, 15, 15], 4))
    await open('assembly.stl', soup)
    useHistory.setState({ past: [], future: [] })
    const triangles = soup.length / 9
    expect((await refused('mesh.apply_wrap')).code).toBe('invalid_state')

    // The preview leaves the mesh as it is.
    const made = await run<Wrapped>('mesh.wrap', { gap: 1 })
    expect(made.wrap).toMatchObject({ shells: 1, fromTriangles: triangles })
    // The inner box, and the faces of the overlapping two inside each other.
    expect(made.wrap.dropped).toBeGreaterThan(2 * 6 * 2 * 2)
    expect(made.wrap.volume).toBeGreaterThan((8000 + 1000 - 125) * 0.995)
    expect(made.wrap.volume).toBeLessThan((8000 + 1000 - 125) * 1.001)
    expect(made.wrap.cell).toBeCloseTo(1 / 6, 6)
    // Before, each closed box counts on its own, the overlap twice and the
    // box inside as well.
    expect(made.wrap.volumeBefore).toBeCloseTo(8000 + 512 + 1000, 3)
    const seen = await run<Figures>('mesh.inspect')
    expect(seen).toMatchObject({ working: 'scan', triangles })
    expect(undoLabels()).toEqual(['Agent: wrap the mesh'])

    // Applied, it is the copy, closed.
    const applied = await run<EditAnswer>('mesh.apply_wrap')
    expect(applied.edit).toMatchObject({ kind: 'wrap', gap: 1, grow: 0, shells: 1, triangles: made.wrap.triangles })
    expect(applied.edit.text).toMatch(/Wrapped, gaps under 1 mm closed/)
    expect(applied.mesh).toMatchObject({ working: 'edited copy', triangles: made.wrap.triangles, open: 0, bad: 0 })
    expect(applied.mesh.volume).toBeCloseTo(made.wrap.volume, 0)
    expect(useMeshTools.getState().wrapMade).toBeNull()
    expect(undoLabels().at(-1)).toBe('Agent: apply the wrap')

    // Back to the mesh as it was.
    await run('history.undo')
    expect(await run<Figures>('mesh.inspect')).toMatchObject({ working: 'scan', triangles })

    // Applied at once: one step.
    const once = await run<Wrapped & EditAnswer>('mesh.wrap', { gap: 1, grow: 0.5, preview: false })
    expect(once.edit).toMatchObject({ kind: 'wrap', grow: 0.5 })
    expect(once.mesh).toMatchObject({ working: 'edited copy', open: 0, bad: 0 })
    expect(once.mesh.volume!).toBeGreaterThan(made.wrap.volume)
  }, 120_000)

  it('refuses an open sheet unless grown, and grow past the gap, leaving no step', async () => {
    const top: number[] = []
    const box = cuboid([-10, -10, -1], [10, 10, 1], 4)
    for (let t = 0; t < box.length; t += 9) if (box[t + 2] === 1 && box[t + 5] === 1 && box[t + 8] === 1) for (let k = 0; k < 9; k++) top.push(k % 3 === 2 ? 0 : box[t + k])
    await open('sheet.stl', Float32Array.from(top))
    useHistory.setState({ past: [], future: [] })
    const sheet = await refused('mesh.wrap', { gap: 1, grow: 0 })
    expect(sheet.code).toBe('failed')
    expect(sheet.message).toMatch(/open surface .* Grow it/)
    expect((await refused('mesh.wrap', { gap: 1, grow: 2 })).message).toMatch(/at most the gap/)
    expect(undoLabels()).toEqual([])
    const grown = await run<Wrapped>('mesh.wrap', { gap: 1, grow: 0.5 })
    expect(grown.wrap.shells).toBe(1)
  }, 60_000)
})

describe('a region "marked" on screen', () => {
  it('is taken off the edited copy only while the copy is what is on screen', async () => {
    await open('box.stl', cuboid([-10, -10, -10], [10, 10, 10], 6))
    useHistory.setState({ past: [], future: [] })
    // The first edit makes the copy.
    await run('mesh.delete_marked', { region: { sphere: { center: [0, 0, 10], radius: 5 }, facing: [0, 0, 1] } })
    expect(useMeshTools.getState().copyTriangles).not.toBeNull()
    const steps = undoLabels().length

    // A stand-in for the viewport: a marking of three vertices, on whichever
    // mesh is in the scan's place.
    let onCopy = false
    const scene = { showingEdited: () => onCopy, paintedVertices: () => Uint32Array.of(0, 1, 2), paintedTriangles: () => Uint32Array.of(0, 1, 2) }
    const ref = headless.session.sceneRef as { current: unknown }
    ref.current = scene
    try {
      // Another workspace on screen shows the scan in use: its vertex
      // numbers would land on other vertices of the copy.
      const wrong = await refused('mesh.delete_marked', { region: 'marked' })
      expect(wrong.code).toBe('invalid_state')
      expect(wrong.message).toMatch(/scan in use, not on the edited copy/)
      expect(undoLabels().length).toBe(steps)

      onCopy = true
      await run('mesh.delete_marked', { region: 'marked' })
      expect(undoLabels().length).toBe(steps + 1)
    } finally {
      ref.current = null
    }
  }, 60_000)
})
