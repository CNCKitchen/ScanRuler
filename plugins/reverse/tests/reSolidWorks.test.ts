// SPDX-License-Identifier: AGPL-3.0-only
// The feature list written as a SolidWorks macro: which of SolidWorks'
// planes a sketch goes on, with the part turned Y up and without; the
// points in the part's frame, turned and in metres; a sketch taken as it
// is where SolidWorks reads the same regions from it, and a sketch of the
// picked regions where it would not; a revolve about a centre line; and
// the STEP bodies opened from the first feature that cannot be said in
// SolidWorks' terms on.

import { describe, expect, it } from 'vitest'
import type { WorldAxis } from '../../../src/core/section/frame'
import type { Vec2 } from '../../../src/core/flat/types'
import type { Constraint, SketchEntity } from '../core/sketch'
import type { ExtrudeExtent, ExtrudeFeature, Feature, ResolveContext, RevolveFeature, SketchFeature } from '../core/features'
import { findRegions } from '../core/regions'
import { resolvePlaneFrame } from '../core/resolve'
import { macroBytes } from '../../../src/core/solidworks'
import { defaultRegions, solidWorksFeatures, type SolidWorksInput } from '../core/solidworksFeatures'

const ctx: ResolveContext = { sections: [], elements: [], modelCenter: [0, 0, 0] }

function sketch(id: number, name: string, axis: WorldAxis, offset: number, entities: SketchEntity[], constraints: Constraint[] = []): SketchFeature {
  const plane = { kind: 'world' as const, axis, offset }
  const frame = resolvePlaneFrame(plane, ctx)!
  return { id, kind: 'sketch', name, plane, frame, sketch: { entities, constraints, nextId: 100 }, visible: true }
}

/** A rectangle's four sides from corner `a` to corner `b`, ids from `id`,
 *  joined at the corners and level and upright. */
function rectangle(id: number, a: Vec2, b: Vec2): { entities: SketchEntity[]; constraints: Constraint[] } {
  const c: Vec2[] = [a, [b[0], a[1]], b, [a[0], b[1]]]
  const entities: SketchEntity[] = c.map((p, i) => ({ id: id + i, kind: 'line', a: p, b: c[(i + 1) % 4] }))
  const constraints: Constraint[] = [
    ...c.map((_, i): Constraint => ({ id: id + 10 + i, kind: 'coincident', p: { entity: id + i, at: 'b' }, q: { entity: id + ((i + 1) % 4), at: 'a' } })),
    { id: id + 20, kind: 'horizontal', entity: id },
    { id: id + 21, kind: 'vertical', entity: id + 1 },
    { id: id + 22, kind: 'length', entity: id, value: Math.abs(b[0] - a[0]) },
  ]
  return { entities, constraints }
}

const regionsOf = (s: SketchFeature) => findRegions(s.sketch)

function extrude(id: number, s: SketchFeature, extent: ExtrudeExtent, op: ExtrudeFeature['op'], regions = regionsOf(s).map((r) => r.key)): ExtrudeFeature {
  return { id, kind: 'extrude', name: `Extrude ${id}`, sketchId: s.id, regions, extent, op, visible: true }
}

function translate(features: Feature[], upY = true, more: Partial<SolidWorksInput> = {}) {
  return solidWorksFeatures({ features, ctx, regionsOf, upY, stepName: 'part-bodies.step', volume: 1000, ...more })
}

/** The lines of the macro step labelled so. */
function stepOf(macro: string, label: string): string {
  const at = macro.indexOf(`    ' ${label}\r\n`)
  expect(at, label).toBeGreaterThanOrEqual(0)
  return macro.slice(at, macro.indexOf('Done', at))
}

describe('the planes a sketch goes on', () => {
  const on = (axis: WorldAxis, upY: boolean) => {
    const s = sketch(1, 'S', axis, 0, [{ id: 1, kind: 'circle', c: [0, 0], r: 5 }])
    return stepOf(translate([s], upY).macro, 'Sketch S')
  }
  it('takes ScanRuler XY to Top and XZ to Front with Y up', () => {
    expect(on('z', true)).toContain('StdPlane(1).Select2(False, 0)')
    expect(on('y', true)).toContain('StdPlane(0).Select2(False, 0)')
    expect(on('x', true)).toContain('StdPlane(2).Select2(False, 0)')
  })
  it('takes XY to Front and XZ to Top when not turned', () => {
    expect(on('z', false)).toContain('StdPlane(0).Select2(False, 0)')
    expect(on('y', false)).toContain('StdPlane(1).Select2(False, 0)')
    expect(on('x', false)).toContain('StdPlane(2).Select2(False, 0)')
  })
  it('lays an offset plane through three points, turned and in metres', () => {
    const s = sketch(1, 'High', 'z', 20, [{ id: 1, kind: 'circle', c: [3, 4], r: 5 }])
    const t = translate([s], true)
    const plane = stepOf(t.macro, 'Plane for High')
    // Z = 20 in ScanRuler is Y = 0.02 in SolidWorks.
    expect(plane).toContain('CreatePoint(0, 0.02, 0)')
    expect(plane).toContain('InsertRefPlane(4, 0, 4, 0, 4, 0)')
    // The circle's centre: sheet (3, 4) on the XY plane at Z 20 is part
    // (3, 4, 20), SolidWorks (0.003, 0.02, -0.004).
    expect(stepOf(t.macro, 'Sketch High')).toContain('SkCircle(xf2, 0.003, 0.02, -0.004, 0.005)')
    expect(translate([s], false).macro).toContain('SkCircle(xf2, 0.003, 0.004, 0.02, 0.005)')
  })
})

describe('a plate with a hole', () => {
  const rect = rectangle(1, [-20, -10], [20, 10])
  const plate = sketch(1, 'Plate', 'z', 0, [...rect.entities, { id: 5, kind: 'circle', c: [8, 0], r: 3 }], rect.constraints)
  const regions = regionsOf(plate)
  const outer = regions.find((r) => r.holes.length === 1)!

  it('reads which regions SolidWorks takes from the sketch untold', () => {
    expect(regions.length).toBe(2)
    expect([...defaultRegions(plate.sketch, regions)!]).toEqual([outer.key])
  })

  it('extrudes the sketch itself when the plate around the hole is picked, and cuts through all', () => {
    const bore = sketch(3, 'Bore', 'z', 0, [{ id: 1, kind: 'circle', c: [-8, 0], r: 2 }])
    const t = translate([plate, extrude(2, plate, { kind: 'distance', from: 0, to: 6 }, 'new', [outer.key]), bore, extrude(4, bore, { kind: 'toLast', from: 0 }, 'cut')])
    expect(t.untranslated).toEqual([])
    expect(t.fallbackAt).toBeNull()
    expect(t.translated.map((r) => r.kind)).toEqual(['sketch', 'extrude', 'sketch', 'extrude'])
    const sk = stepOf(t.macro, 'Sketch Plate')
    // Every point is a point of the part, turned: sheet (-20, -10) on the
    // XY plane is SolidWorks (-0.02, 0, 0.01).
    expect(sk).toContain('SkLine(xf1, -0.02, 0, 0.01, 0.02, 0, 0.01)')
    expect(sk).toContain('SkCircle(xf1, 0.008, 0, 0, 0.003)')
    expect(sk).toContain('HVOn(e1(1), xf1, 1, 0, 0)')
    expect(sk).toContain('HVOn(e1(2), xf1, 0, 0, -1)')
    expect(sk).toContain('RelOn("sgMERGEPOINTS"')
    expect(sk).toContain('DimOn(e1(1), Nothing,')
    expect(sk).toContain(', 0.04)')
    const ex = stepOf(t.macro, 'Extrude 2')
    expect(ex).toContain('sk1.Select2(False, 0)')
    // The way up is ScanRuler's +Z, SolidWorks' +Y.
    expect(ex).toContain('flip = SkDir(xf1, 0, 1, 0) * 1 < 0')
    expect(ex).toMatch(/FeatureExtrusion3\(True, False, flip, 0, 0, 0\.006, 0, .*, False, True, True, 0, 0, False\)/)
    const cut = stepOf(t.macro, 'Extrude 4')
    expect(cut).toMatch(/FeatureCut4\(True, False, flip, 1, 0, 0, 0,/)
    expect(t.macro).toContain('VolumeOf(Part)')
    expect(t.macro).toContain('Format(Abs(v - 1000) / 1000 * 100')
  })

  it('draws the picked regions alone when SolidWorks would take others', () => {
    const disc = regions.find((r) => r.holes.length === 0)!
    const t = translate([plate, extrude(2, plate, { kind: 'distance', from: -2, to: 5 }, 'new', [disc.key])])
    const profile = stepOf(t.macro, 'Sketch Extrude 2 profile')
    expect(profile).toContain('SkCircle(xf2, 0.008, 0, 0, 0.003)')
    expect(profile).not.toContain('SkLine')
    const ex = stepOf(t.macro, 'Extrude 2')
    expect(ex).toContain('sk2.Select2(False, 0)')
    // Both ways, unequal: which is direction 1 is the sketch's to say.
    expect(ex).toContain('d1 = 0.005: d2 = 0.002')
    expect(ex).toContain('d1 = 0.002: d2 = 0.005')
    expect(ex).toContain('FeatureExtrusion3(False, False, False, 0, 0, d1, d2,')
    // The plate's own sketch, taken by nothing, is put out of sight.
    expect(stepOf(t.macro, 'Hide the sketches no feature took')).toContain('HideFeature sk1')
  })

  it('moves the profile to where an extrusion starts off its plane', () => {
    const t = translate([plate, extrude(2, plate, { kind: 'distance', from: 3, to: 8 }, 'new', [outer.key])])
    expect(stepOf(t.macro, 'Plane for Extrude 2 profile')).toContain('CreatePoint(0, 0.003, 0)')
    expect(stepOf(t.macro, 'Extrude 2')).toMatch(/FeatureExtrusion3\(True, False, flip, 0, 0, 0\.005, 0,/)
  })
})

describe('a revolve', () => {
  it('turns a profile about a centre line of its sketch', () => {
    const rect = rectangle(1, [5, 0], [10, 20])
    const s = sketch(1, 'Section', 'y', 0, rect.entities, rect.constraints)
    const r: RevolveFeature = { id: 2, kind: 'revolve', name: 'Ring', sketchId: 1, regions: regionsOf(s).map((x) => x.key), axis: { kind: 'world', axis: 'z' }, angleDeg: 360, op: 'new', visible: true }
    const t = translate([s, r])
    expect(t.untranslated).toEqual([])
    const profile = stepOf(t.macro, 'Sketch Ring profile')
    // The Z axis is SolidWorks' Y: a centre line along it.
    expect(profile).toMatch(/SkCenterLine\(xf2, 0, -?[\d.]+, 0, 0, [\d.]+, 0\)/)
    expect(stepOf(t.macro, 'Ring')).toContain(`FeatureRevolve2(True, True, False, False, False, False, 0, 0, ${(2 * Math.PI).toFixed(12).replace(/0+$/, '')}`)
  })
  it('falls back on less than a full turn', () => {
    const rect = rectangle(1, [5, 0], [10, 20])
    const s = sketch(1, 'Section', 'y', 0, rect.entities, rect.constraints)
    const r: RevolveFeature = { id: 2, kind: 'revolve', name: 'Half', sketchId: 1, regions: regionsOf(s).map((x) => x.key), axis: { kind: 'world', axis: 'z' }, angleDeg: 180, op: 'new', visible: true }
    const t = translate([s, r])
    expect(t.fallbackAt).toBe('Half')
    expect(t.macro).not.toContain('FeatureRevolve2')
    expect(t.macro).not.toContain('Sketch Half profile')
  })
})

describe('what cannot be translated', () => {
  it('opens the STEP bodies from the first feature on, and lists every one after it', () => {
    const rect = rectangle(1, [0, 0], [10, 10])
    const s = sketch(1, 'Base', 'z', 0, rect.entities, rect.constraints)
    const features: Feature[] = [
      s,
      extrude(2, s, { kind: 'distance', from: 0, to: 5 }, 'new'),
      { id: 3, kind: 'shell', name: 'Shell 3', body: 2, faces: [], thickness: 1, visible: true },
      extrude(4, s, { kind: 'distance', from: 0, to: 9 }, 'join'),
      { ...extrude(5, s, { kind: 'distance', from: 0, to: 9 }, 'join'), suppressed: true },
    ]
    const t = translate(features)
    expect(t.translated.map((r) => r.feature)).toEqual(['Base', 'Extrude 2'])
    expect(t.fallbackAt).toBe('Shell 3')
    expect(t.untranslated.map((r) => r.feature)).toEqual(['Shell 3', 'Extrude 4'])
    expect(t.untranslated[1].why).toMatch(/after Shell 3/)
    const open = stepOf(t.macro, 'Open the bodies from part-bodies.step (from Shell 3 on)')
    expect(open).toContain('swApp.LoadFile4(Beside("part-bodies.step"), "r", swApp.GetImportFileData(Beside("part-bodies.step")), fbErr)')
    expect(t.macro).toContain('VolumeOf(fb)')
    expect(t.macro).not.toContain('Extrude 4')
  })
  it('leaves out a feature the build failed on, as the build did', () => {
    const rect = rectangle(1, [0, 0], [10, 10])
    const s = sketch(1, 'Base', 'z', 0, rect.entities, rect.constraints)
    const t = translate([s, extrude(2, s, { kind: 'distance', from: 0, to: 5 }, 'new')], true, { results: { 2: { id: 2, status: 'failed', message: 'no' } } })
    expect(t.fallbackAt).toBeNull()
    expect(t.untranslated[0].why).toMatch(/did not build/)
  })
  it('does not draw a sketch with a spline, nor stop for it', () => {
    const s = sketch(1, 'Curvy', 'z', 0, [{ id: 1, kind: 'spline', pts: [[0, 0], [5, 3], [10, 0]] }])
    const t = translate([s])
    expect(t.fallbackAt).toBeNull()
    expect(t.untranslated[0].why).toMatch(/spline/)
    expect(t.macro).not.toContain('Sketch Curvy')
  })
})

describe('the macro file', () => {
  it('is Windows-1252, a character it lacks a question mark', () => {
    expect([...macroBytes('a – b ’ ä € ✓')]).toEqual([97, 32, 150, 32, 98, 32, 146, 32, 228, 32, 128, 32, 63])
  })
  it('names each SolidWorks call once in a helper, and ends every line with CRLF', () => {
    const rect = rectangle(1, [0, 0], [10, 10])
    const s = sketch(1, 'Base', 'z', 0, rect.entities, rect.constraints)
    const t = translate([s, extrude(2, s, { kind: 'symmetric', total: 4 }, 'new')])
    expect(t.macro.split('Function SkLine(').length).toBe(2)
    const main = t.macro.slice(0, t.macro.indexOf('End Sub'))
    const helper = t.macro.slice(t.macro.indexOf('Function SkLine('), t.macro.indexOf('End Function', t.macro.indexOf('Function SkLine(')))
    for (const part of [main, helper]) expect(part.replace(/\r\n/g, '')).not.toMatch(/\n/)
    expect(stepOf(t.macro, 'Extrude 2')).toContain('FeatureExtrusion3(True, False, False, 6, 0, 0.004, 0,')
    // The steps that make something: Prepare, Finish and Show the notes are
    // housekeeping, run and reported on failure but not counted.
    expect(t.macroSteps).toBe(t.macro.split('On Error GoTo Fail').length - 1 - 3)
    expect(t.macroSteps).toBe(2)
    expect(t.macro).toContain('" of 2 steps built. Not built:"')
  })
})

/** Regions as the build finds them while the features are resolved, and a
 *  TypeError once the translation asks again. */
function throwsWhileWriting(): SolidWorksInput['regionsOf'] {
  let calls = 0
  return (s) => {
    if (++calls > RESOLVE_CALLS) throw new TypeError('boom')
    return regionsOf(s)
  }
}
const RESOLVE_CALLS = 1

describe('what the review found', () => {
  it('merges the corner a coincidence does not hold, where two pieces meet at both ends', () => {
    // A D: a line and a half circle meeting at both ends, a coincidence on
    // one corner only. The other corner must still be merged, or the
    // profile is open in SolidWorks.
    const entities: SketchEntity[] = [
      { id: 1, kind: 'line', a: [5, 0], b: [-5, 0] },
      { id: 2, kind: 'arc', c: [0, 0], r: 5, start: 0, sweep: Math.PI },
    ]
    const constraints: Constraint[] = [{ id: 10, kind: 'coincident', p: { entity: 2, at: 'b' }, q: { entity: 1, at: 'b' } }]
    const s = sketch(1, 'D', 'z', 0, entities, constraints)
    const sk = stepOf(translate([s]).macro, 'Sketch D')
    // The held corner (−5, 0) is merged by the coincidence, the other
    // (5, 0) by the merge of ends: one each, not the held one alone.
    expect(sk.split('junk = RelOn("sgMERGEPOINTS"').length - 1).toBe(1)
    expect(sk).toMatch(/junk = RelOn\("sgMERGEPOINTS", EndOf\(e1\(1\), xf1, 0\.005, 0, 0\)/)
    expect(sk).toMatch(/miss = miss \+ RelOn\("sgMERGEPOINTS", EndOf\(e1\(2\), xf1, -0\.005, 0, 0\)/)
  })

  it('falls back rather than failing the export when a feature throws', () => {
    const rect = rectangle(1, [0, 0], [10, 10])
    const s = sketch(1, 'Base', 'z', 0, rect.entities, rect.constraints)
    // The regions are asked for again while the extrude is written; a
    // TypeError there stands for any slip the translation did not foresee.
    const t = translate([s, extrude(2, s, { kind: 'distance', from: 0, to: 5 }, 'new')], true, { regionsOf: throwsWhileWriting() })
    expect(t.fallbackAt).toBe('Extrude 2')
    expect(t.untranslated).toEqual([{ feature: 'Extrude 2', kind: 'extrude', why: 'it could not be written (boom)' }])
    expect(t.macro).toContain('LoadFile4')
  })

  it('holds the bodies opened on a fallback against the bodies in the file', () => {
    const rect = rectangle(1, [0, 0], [10, 10])
    const s = sketch(1, 'Base', 'z', 0, rect.entities, rect.constraints)
    const bad = { regionsOf: throwsWhileWriting() }
    const finish = stepOf(translate([s, extrude(2, s, { kind: 'distance', from: 0, to: 5 }, 'new')], true, { volume: 1000, stepVolume: 400, ...bad }).macro, 'Finish and check the volume')
    expect(finish).toContain('VolumeOf(fb)')
    expect(finish).toContain('in ScanRuler 400:')
    // Rebuilt whole, the part is held against every body.
    const whole = stepOf(translate([s, extrude(2, s, { kind: 'distance', from: 0, to: 5 }, 'new')], true, { volume: 1000, stepVolume: 400 }).macro, 'Finish and check the volume')
    expect(whole).toContain('in ScanRuler 1000:')
  })

  it('hides the loose sketches before the STEP file takes the focus', () => {
    const rect = rectangle(1, [0, 0], [10, 10])
    const s = sketch(1, 'Base', 'z', 0, rect.entities, rect.constraints)
    const m = translate([s, extrude(2, s, { kind: 'distance', from: 0, to: 5 }, 'new')], true, { regionsOf: throwsWhileWriting() }).macro
    expect(m.indexOf("' Hide the sketches no feature took")).toBeGreaterThan(0)
    expect(m.indexOf("' Hide the sketches no feature took")).toBeLessThan(m.indexOf('LoadFile4'))
  })

  it('closes a 3D sketch with its own toggle', () => {
    const m = translate([sketch(1, 'High', 'z', 20, [{ id: 1, kind: 'circle', c: [3, 4], r: 5 }])]).macro
    const end = m.slice(m.indexOf('Sub EndSketch()'), m.indexOf('End Sub', m.indexOf('Sub EndSketch()')))
    expect(end).toContain('ActiveSketch.Is3D')
    expect(end).toContain('Insert3DSketch True')
  })
})

describe('what the second review found', () => {
  const base = () => {
    const rect = rectangle(1, [0, 0], [10, 10])
    return sketch(1, 'Base', 'z', 0, rect.entities, rect.constraints)
  }

  it('selects a plane by its feature, and its points from the closed sketch', () => {
    const t = translate([sketch(1, 'High', 'z', 20, [{ id: 1, kind: 'circle', c: [3, 4], r: 5 }])])
    const plane = stepOf(t.macro, 'Plane for High')
    expect(plane).toContain('Need SelectSketchPoints(feat)')
    expect(plane).not.toContain('SelMark(q0')
    expect(plane).toMatch(/Need Not Part\.FeatureManager\.InsertRefPlane\(4, 0, 4, 0, 4, 0\) Is Nothing/)
    expect(plane).toMatch(/Set pl\d+ = Part\.FeatureByPositionReverse\(0\)/)
    expect(t.macro).toContain('Function SelectSketchPoints(')
  })

  it('mirrors one body into a body of its own, whatever the finished part holds', () => {
    const s = base()
    const mirror: Feature = { id: 3, kind: 'mirror', name: 'Mirror 3', body: 2, plane: { kind: 'world', axis: 'x', offset: 0 }, join: false, visible: true }
    const t = translate([s, extrude(2, s, { kind: 'distance', from: 0, to: 5 }, 'new'), mirror])
    expect(t.fallbackAt).toBeNull()
    expect(t.translated.map((r) => r.feature)).toContain('Mirror 3')
    expect(stepOf(t.macro, 'Mirror 3')).toContain('InsertMirrorFeature2(True, False, False, False, 0)')
  })

  it('shows the notes in a step of their own, after a volume that may not be there', () => {
    const m = translate([base(), extrude(2, base(), { kind: 'distance', from: 0, to: 5 }, 'new')]).macro
    expect(stepOf(m, 'Show the notes')).toContain('MsgBox "ScanRuler:" & notes')
    expect(stepOf(m, 'Finish and check the volume')).not.toContain('MsgBox')
    expect(stepOf(m, 'Finish and check the volume')).toContain('If v < 0 Then')
    const vol = m.slice(m.indexOf('Function VolumeOf('), m.indexOf('End Function', m.indexOf('Function VolumeOf(')))
    expect(vol).toContain('On Error Resume Next')
  })

  it('names features as SolidWorks takes them', () => {
    const t = translate([sketch(1, 'A/B: "x"@1', 'z', 0, [{ id: 1, kind: 'circle', c: [0, 0], r: 5 }])])
    expect(t.macro).toContain('"A-B- -x--1"')
  })
})
