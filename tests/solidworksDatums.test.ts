// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest'
import { buildStepFile } from '../src/core/exportStep'
import { macroBytes, SolidWorksMacro } from '../src/core/solidworks'
import { buildDatumsMacro, type DatumElement } from '../src/core/solidworksDatums'
import type { Vec3 } from '../src/core/types'
import { cross, dot, sub } from '../src/core/vec'

const NO_STATS = { sigma: 0, usedPoints: 0, regionSize: 0 }
const STAMP = '2026-12-04T12:00:00'

const ELEMENTS: DatumElement[] = [
  {
    name: 'Plane 1',
    fit: { kind: 'plane', center: [5, -8, 2], normal: [0, -1, 0], basisU: [1, 0, 0], basisV: [0, 0, 1], extentU: 7, extentV: 3, ...NO_STATS },
  },
  { name: 'Line 1', fit: { kind: 'line', center: [0, 0, 7], dir: [0, 1, 0], length: 30, ...NO_STATS } },
  { name: 'Bore "A"', fit: { kind: 'cylinder', center: [0, 0, 10], axis: [0, 0, 1], radius: 4, length: 20, coverage: 360, ...NO_STATS } },
  {
    name: 'Cone 1',
    fit: { kind: 'cone', center: [20, 0, 5], axis: [0, 0, 1], halfAngle: 10, radius: 5, radius1: 4, radius2: 6, length: 10, coverage: 360, ...NO_STATS },
  },
  { name: 'Circle 1', fit: { kind: 'circle', center: [10, 1, 7], normal: [0, 0, 1], radius: 4, ...NO_STATS } },
  {
    name: 'Torus 1',
    fit: { kind: 'torus', center: [0, 40, 0], axis: [0, 1, 0], majorRadius: 20, minorRadius: 3, tubeCoverage: 90, spineCoverage: 360, ...NO_STATS },
  },
  { name: 'Sphere 1', fit: { kind: 'sphere', center: [1, 2, 3], radius: 12.5, ...NO_STATS } },
  { name: 'Point 1', fit: { kind: 'point', center: [-1.5, 4, 2], ...NO_STATS } },
]

/** Every call of a helper in main, with its name and numbers. */
function calls(text: string, fn: string): { name: string; at: number[] }[] {
  const re = new RegExp(`^    ok = ${fn}\\("((?:[^"]|"")*)", ([^)]*)\\)\\r$`, 'gm')
  return [...text.matchAll(re)].map((m) => ({ name: m[1].replace(/""/g, '"'), at: m[2].split(', ').map(Number) }))
}

const triples = (at: number[]): Vec3[] => {
  const out: Vec3[] = []
  for (let i = 0; i < at.length; i += 3) out.push([at[i], at[i + 1], at[i + 2]])
  return out
}

describe('the datums macro', () => {
  const { text, datums, skipped } = buildDatumsMacro(ELEMENTS, true, 'scan.stl')

  it('makes a datum of every element, named after it', () => {
    expect(skipped).toEqual([])
    // Plane, line, cylinder and cone one each; a circle and a torus an axis
    // and a centre; a sphere and a point a point.
    expect(datums).toBe(10)
    expect(calls(text, 'RefPlane3').map((c) => c.name)).toEqual(['Plane 1'])
    expect(calls(text, 'RefAxis2').map((c) => c.name)).toEqual(['Line 1', 'Bore -A-', 'Cone 1', 'Circle 1', 'Torus 1'])
    expect(calls(text, 'Point3D').map((c) => c.name)).toEqual(['Circle 1 centre', 'Torus 1 centre', 'Sphere 1', 'Point 1'])
    // SolidWorks refuses a quote in a feature's name: it becomes a dash.
    expect(text).toContain('ok = RefAxis2("Bore -A-", ')
  })

  it('builds them through the SolidWorks API', () => {
    expect(text).toContain('Part.FeatureManager.InsertRefPlane(4, 0, 4, 0, 4, 0)')
    expect(text).toContain('swRefPlaneReferenceConstraint_Coincident')
    expect(text).toContain('Part.InsertAxis2(True)')
    expect(text).toContain('Part.SketchManager.Insert3DSketch True')
    expect(text).toContain('Part.SketchManager.CreatePoint(x1, y1, z1)')
    expect(text).toContain('Part.SketchManager.CreateLine(x1, y1, z1, x2, y2, z2)')
    expect(text).toContain('Part.BlankSketch')
    // Each helper written once, however many steps call it.
    for (const fn of ['Function RefPlane3(', 'Function RefAxis2(', 'Function Point3D(', 'Sub CloseSketch(']) {
      expect(text.split(fn).length, fn).toBe(2)
    }
    // A sketch a failed step left open is closed before the next.
    expect(text.match(/^Done\d+:\r\n {4}On Error GoTo 0\r\n {4}Part\.ClearSelection2 True\r\n {4}CloseSketch\r$/gm)).toHaveLength(datums)
    expect(text.endsWith('\r\n')).toBe(true)
  })

  it('writes metres, turned Y up', () => {
    // The plane faced the front (−Y), 8 behind the origin; Y up it faces +Z
    // at z = 8 (metres: 0.008), whichever corners are taken.
    const [plane] = calls(text, 'RefPlane3')
    const [a, b, c] = triples(plane.at)
    for (const p of [a, b, c]) expect(p[2]).toBeCloseTo(0.008, 12)
    // The three corners in the order that puts SolidWorks' normal on the
    // element's side.
    const n = cross(sub(b, a), sub(c, a))
    expect(dot(n, [0, 0, 1])).toBeGreaterThan(0)
    // The 30 long line along Y lies along −Z, at height 7.
    const line = calls(text, 'RefAxis2')[0]
    expect(line.at).toEqual([0, 0.007, 0.015, 0, 0.007, -0.015])
    // And in ScanRuler's own frame nothing turns.
    const flat = buildDatumsMacro(ELEMENTS, false, 'scan.stl').text
    expect(calls(flat, 'RefAxis2')[0].at).toEqual([0, -0.015, 0.007, 0, 0.015, 0.007])
    expect(flat).toContain('Z up as in ScanRuler')
  })

  it('puts every datum where the STEP file beside it puts its element', () => {
    for (const upY of [true, false]) {
      const macro = buildDatumsMacro(ELEMENTS, upY, 'scan.stl').text
      const step = buildStepFile(ELEMENTS, 'scan.stl', STAMP, 'surfaces', [], upY)
      const stepPoint = (label: string) =>
        step
          .match(new RegExp(`CARTESIAN_POINT\\('${label}',\\(([^)]*)\\)\\)`))![1]
          .split(',')
          .map(Number)
      const point = calls(macro, 'Point3D').find((c) => c.name === 'Point 1')!
      stepPoint('Point 1').forEach((v, k) => expect(point.at[k] * 1000).toBeCloseTo(v, 9))
      // A cylinder's surface stands on its axis at its foot: the axis's
      // first end.
      const bore = calls(macro, 'RefAxis2').find((c) => c.name === 'Bore -A-')!
      const id = step.match(/RECTANGULAR_TRIMMED_SURFACE\('Bore "A"',#(\d+)/)![1]
      const surface = step.match(new RegExp(`^#${id}=CYLINDRICAL_SURFACE\\('',#(\\d+),`, 'm'))![1]
      const origin = step.match(new RegExp(`^#${surface}=AXIS2_PLACEMENT_3D\\('',#(\\d+),`, 'm'))![1]
      const foot = step.match(new RegExp(`^#${origin}=CARTESIAN_POINT\\('',\\(([^)]*)\\)\\)`, 'm'))![1].split(',').map(Number)
      foot.forEach((v, k) => expect(bore.at[k] * 1000).toBeCloseTo(v, 9))
    }
  })

  it('leaves out what has no direction, and says so', () => {
    const r = buildDatumsMacro(
      [
        { name: 'Line 2', fit: { kind: 'line', center: [0, 0, 0], dir: [0, 0, 0], length: 10, ...NO_STATS } },
        { name: 'Point 2', fit: { kind: 'point', center: [0, 0, 0], ...NO_STATS } },
      ],
      true,
      'scan.stl',
    )
    expect(r.skipped).toEqual(['Line 2'])
    expect(r.datums).toBe(1)
  })

  it('a macro that asks for no clean-up is written as before', () => {
    const t = new SolidWorksMacro('Test').step('First', ['x = 1']).text()
    expect(t).not.toContain('CloseSketch')
    expect(t).toMatch(/^Done0:\r\n {4}On Error GoTo 0\r\n {4}Part\.ClearSelection2 True\r\n\r\n {4}Part\.ViewZoomtofit2\r$/m)
  })

  it('goes to file in Windows-1252, as the Basic editor reads it', () => {
    expect([...macroBytes('a"Ø—€ü\r\n')]).toEqual([0x61, 0x22, 0xd8, 0x97, 0x80, 0xfc, 0x0d, 0x0a])
    // What the code page has not, a question mark: one per character, not per
    // UTF-16 unit.
    expect([...macroBytes('中😀x')]).toEqual([0x3f, 0x3f, 0x78])
  })
})
